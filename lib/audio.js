// Audio helpers. Everything is handled as mono samples and saved as 16-bit WAV.
export async function decode(blobs) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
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
  } finally { ctx.close(); }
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

export async function toWav(blob) {
  const { parts: [mono], rate } = await decode([blob]);
  return { file: encode(mono, rate, "recording.wav"), seconds: mono.length / rate };
}

// Joins clips in order, with a silence (in seconds) after each one except the last.
export async function join(clips, pauses) {
  const { parts, rate } = await decode(clips);
  const gaps = parts.map((_, i) => (i < parts.length - 1 ? Math.round(pauses[i] * rate) : 0));
  const all = new Float32Array(parts.reduce((n, p, i) => n + p.length + gaps[i], 0));
  let at = 0;
  parts.forEach((p, i) => { all.set(p, at); at += p.length + gaps[i]; });
  return encode(all, rate, "voiceover.wav");
}
