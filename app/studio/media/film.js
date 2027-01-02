import { placement } from "@/lib/director.mjs";
import { decode } from "@/lib/audio";
import { cuesFor } from "@/lib/story.mjs";
// Shorten overlong speech with overlapping grains aligned on nearby waveform peaks.
export function fit(samples, limit, rate) {
  if (samples.length <= limit) return samples;
  const ratio = samples.length / limit,
    hop = Math.round(rate * 0.038),
    fade = Math.round(rate * 0.011),
    range = Math.round(rate * 0.005);
  const out = new Float32Array(limit);
  for (let start = 0; start < limit; start += hop) {
    const ideal = Math.round(start * ratio);
    let pos = ideal,
      best = -Infinity;
    if (start)
      for (
        let k = Math.max(0, ideal - range);
        k < Math.min(samples.length - fade, ideal + range);
        k += 4
      ) {
        let score = 0,
          energy = 0;
        for (let n = 0; n < fade && start + n < limit; n += 5) {
          const v = samples[k + n];
          score += v * out[start + n];
          energy += v * v;
        }
        score /= Math.sqrt(energy + 1e-8);
        if (score > best) {
          pos = k;
          best = score;
        }
      }
    for (
      let i = 0;
      i < hop + fade && start + i < limit && pos + i < samples.length;
      i++
    ) {
      const w = start && i < fade ? i / fade : 1;
      out[start + i] = out[start + i] * (1 - w) + samples[pos + i] * w;
    }
  }
  return out;
}
export async function soundtrack(doc, movie, clips, level, signal, quiet) {
  const rate = 44100,
    samples = new Float32Array(Math.ceil(doc.seconds * rate)),
    rows = [];
  for (const row of doc.rows) {
    signal.throwIfAborted();
    if (row.muted || !row.text.trim()) continue;
    const {
      parts: [pcm],
    } = await decode([clips.get(row.id)]);
    const max = Math.floor((row.to - row.from - 0.08) * rate);
    if (pcm.length > max * 1.8)
      throw Error(
        "Shorten the line in scene " +
          (doc.rows.indexOf(row) + 1) +
          " or increase the pace before export.",
      );
    const take = fit(pcm, max, rate);
    const from =
      row.from + placement(row, take.length / rate, doc.levels, quiet);
    samples.set(take, Math.floor(from * rate));
    rows.push({ ...row, from, seconds: take.length / rate });
  }
  if (+level) {
    let original;
    try {
      original = (await decode([movie])).parts[0];
    } catch {
      throw Error(
        "No decodable soundtrack found. Set original sound to zero to continue.",
      );
    }
    let j = 0;
    for (let i = 0; i < Math.min(original.length, samples.length); i++) {
      const t = i / rate;
      while (rows[j] && t > rows[j].from + rows[j].seconds + 0.25) j++;
      const r = rows[j],
        duck = r
          ? Math.max(
              0,
              Math.min(
                1,
                (t - r.from + 0.15) / 0.15,
                (r.from + r.seconds + 0.25 - t) / 0.25,
              ),
            )
          : 0;
      samples[i] = Math.max(
        -1,
        Math.min(
          1,
          samples[i] + original[i] * (level / 100) * (1 - 0.74 * duck),
        ),
      );
    }
  }
  return { samples, rate, seconds: doc.seconds, cues: cuesFor(rows) };
}
export async function renderMovie(doc, mix, file, subtitles, signal, tell) {
  if (!subtitles) {
    const { copyPicture } = await import("@/lib/copy-picture");
    const original = await copyPicture(file, mix, signal, tell);
    if (original) return original;
    signal.throwIfAborted();
  }
  const { encodeVideo } = await import("@/lib/encode-video");
  const scale = Math.min(
    1,
    1920 / Math.max(doc.width, doc.height),
    1080 / Math.min(doc.width, doc.height),
  );
  const canvas = document.createElement("canvas"),
    w = (canvas.width = 2 * Math.round((doc.width * scale) / 2)),
    h = (canvas.height = 2 * Math.round((doc.height * scale) / 2));
  const ctx = canvas.getContext("2d"),
    font = Math.round(Math.max(14, Math.min(w * 0.047, h * 0.062)));
  const draw = (t, frame) => {
    ctx.drawImage(frame, 0, 0, w, h);
    if (Math.round(t * 24) % 12 === 0)
      tell("Encoding video · " + Math.floor((t / doc.seconds) * 100) + "%");
    if (!subtitles) return;
    const cue = mix.cues.find((c) => t >= c.from && t < c.to);
    if (!cue) return;
    ctx.font = "600 " + font + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const length = Math.min(w * 0.92, ctx.measureText(cue.text).width + font);
    ctx.fillStyle = "rgba(8,8,8,.77)";
    ctx.fillRect((w - length) / 2, h * 0.84 - font * 0.8, length, font * 1.6);
    ctx.fillStyle = "white";
    ctx.fillText(cue.text, w / 2, h * 0.84, w * 0.86);
  };
  return encodeVideo(canvas, mix, file, draw, signal);
}
