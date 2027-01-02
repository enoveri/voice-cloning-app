import { db } from "@/lib/cloud";
import { encode } from "@/lib/audio";

async function ask(provider, body, signal) {
  const { data } = await db.auth.getSession();
  if (!data.session) throw Error("Sign in to use the free studio models.");
  const audio = provider === "groq";
  const res = await fetch("/api/studio", {
    method: "POST",
    signal,
    cache: "no-store",
    redirect: "error",
    headers: {
      "Content-Type": audio ? "audio/wav" : "application/json",
      Authorization: "Bearer " + data.session.access_token,
      "x-studio-provider": provider,
      "x-studio-consent": "approved",
    },
    body: audio ? body : JSON.stringify({ ...body, provider }),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result?.model)
    throw Error(
      result?.error || "The free model is unavailable. Try on-device analysis.",
    );
  return result;
}
export async function writeScenes(
  rows,
  provider,
  style,
  context,
  language,
  signal,
  tell,
) {
  const lines = [];
  const size = provider === "gemini" ? 12 : 4;
  let model;
  if (rows.length > size * 12)
    throw Error(
      "Choose wider scene spacing or a shorter clip to fit the shared allowance.",
    );
  for (let i = 0; i < rows.length; i += size) {
    signal.throwIfAborted();
    const scenes = rows
      .slice(i, i + size)
      .map((r) => ({
        image: r.image,
        words: Math.min(90, Math.max(3, Math.floor((r.to - r.from) * 1.85))),
      }));
    tell(
      "Writing scenes " +
        (i + 1) +
        "–" +
        (i + scenes.length) +
        " of " +
        rows.length,
    );
    const start = Date.now();
    const result = await ask(
      provider,
      { style, context, language, previous: lines.slice(-2).join(" "), scenes },
      signal,
    );
    lines.push(...result.lines);
    model = result.model;
    if (lines.length < rows.length)
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(0, 1300 - Date.now() + start)),
      );
  }
  return { lines, model };
}
async function extract(file, seconds, signal) {
  const { Input, ALL_FORMATS, BlobSource, AudioBufferSink } =
    await import("mediabunny");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode()))
      throw Error("No readable audio. Choose a visual script writer instead.");
    const start = await (
      await input.getPrimaryVideoTrack()
    ).getFirstTimestamp();
    const context = new OfflineAudioContext(
      1,
      Math.ceil(seconds * 16000),
      16000,
    );
    const rate = await track.getSampleRate();
    const mono = context.createBuffer(1, Math.ceil(seconds * rate), rate);
    const samples = mono.getChannelData(0);
    for await (const { timestamp, buffer } of new AudioBufferSink(
      track,
    ).buffers()) {
      signal.throwIfAborted();
      const pos = Math.round((timestamp - start) * rate);
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const channel = buffer.getChannelData(c);
        for (
          let i = Math.max(0, -pos);
          i < channel.length && pos + i < samples.length;
          i++
        )
          samples[pos + i] += channel[i] / buffer.numberOfChannels;
      }
    }
    const source = context.createBufferSource();
    source.buffer = mono;
    source.connect(context.destination);
    source.start();
    return (await context.startRendering()).getChannelData(0);
  } finally {
    input.dispose();
  }
}
export async function transcribe(file, seconds, signal, tell) {
  tell("Extracting mono speech on this device");
  const pcm = await extract(file, seconds, signal);
  const segments = [];
  let model,
    offset = 0;
  while (offset < pcm.length) {
    signal.throwIfAborted();
    let end = Math.min(pcm.length, offset + 104 * 16000);
    // Prefer a quiet break before the function upload limit.
    if (end < pcm.length) {
      let best = Infinity,
        endChoice = end;
      for (let j = end - 4 * 16000; j < end - 1600; j += 1600) {
        let power = 0;
        for (let i = j; i < j + 1600; i += 4) power += pcm[i] * pcm[i];
        if (power < best) {
          best = power;
          endChoice = j + 800;
        }
      }
      end = endChoice;
    }
    tell(
      "Transcribing source audio · " +
        Math.round(offset / 16000) +
        "–" +
        Math.round(end / 16000) +
        "s",
    );
    const result = await ask(
      "groq",
      encode(pcm.subarray(offset, end), 16000, "audio.wav"),
      signal,
    );
    model = result.model;
    segments.push(
      ...result.segments.map((s) => ({
        ...s,
        start: s.start + offset / 16000,
        end: s.end + offset / 16000,
      })),
    );
    offset = end;
  }
  return { model, segments };
}
