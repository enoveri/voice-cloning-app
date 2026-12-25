// Audio helpers. Everything is handled as mono samples and saved as 16-bit WAV.
export async function decode(blobs) {
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  try {
    const out = [];
    for (const blob of blobs) {
      const a = await ctx.decodeAudioData(await blob.arrayBuffer());
      const mono = new Float32Array(a.length);
      for (let c = 0; c < a.numberOfChannels; c++) {
        const d = a.getChannelData(c);
        for (let i = 0; i < d.length; i++) mono[i] += d[i] / a.numberOfChannels;
      }
      out.push(mono);
    }
    return { parts: out, rate: ctx.sampleRate };
  } catch { throw new Error("That audio could not be read. Try a different file."); }
}

export function encode(samples, rate, name) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  str(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); str(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new File([view], name, { type: "audio/wav" });
}

// Loudness of a recording in `n` steps, 0 to 1. This is what a voice's flower is drawn from.
export function printOf(samples, n) {
  const step = samples.length / n;
  const levels = Array.from({ length: n }, (_, k) => {
    const from = Math.floor(k * step), to = Math.floor((k + 1) * step);
    let sum = 0;
    for (let i = from; i < to; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / Math.max(1, to - from));
  });
  const top = Math.max(...levels, 0.0001);
  return levels.map((v) => Math.round((v / top) * 1000) / 1000);
}

export async function readRecording(blob) {
  const { parts: [samples], rate } = await decode([blob]);
  return { samples, rate, seconds: samples.length / rate };
}

// Joins clips in order, with a silence (in seconds) after each one except the last.
export async function join(clips, pauses) {
  const { parts, rate } = await decode(clips);
  const gaps = parts.map((_, i) => (i < parts.length - 1 ? Math.round(pauses[i] * rate) : 0));
  const samples = new Float32Array(parts.reduce((n, p, i) => n + p.length + gaps[i], 0));
  let at = 0;
  parts.forEach((p, i) => { samples.set(p, at); at += p.length + gaps[i]; });
  return { samples, rate, seconds: samples.length / rate };
}

export async function toMp3(samples, rate) {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const enc = new Mp3Encoder(1, rate, 128);
  const out = [];
  for (let i = 0; i < samples.length; i += 1152 * 20) {
    const slice = samples.subarray(i, i + 1152 * 20);
    const pcm = new Int16Array(slice.length);
    for (let k = 0; k < slice.length; k++) pcm[k] = Math.max(-1, Math.min(1, slice[k])) * 32767;
    const buf = enc.encodeBuffer(pcm);
    if (buf.length) out.push(new Uint8Array(buf));
    if (i % (1152 * 200) === 0) await new Promise((r) => setTimeout(r));
  }
  const end = enc.flush();
  if (end.length) out.push(new Uint8Array(end));
  return new Blob(out, { type: "audio/mpeg" });
}
