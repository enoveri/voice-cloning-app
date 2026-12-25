// Turns any audio the browser can play into mono 16-bit WAV, which the voice model reads reliably.
export async function toWav(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const a = await ctx.decodeAudioData(await blob.arrayBuffer());
    const chans = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i));
    const view = new DataView(new ArrayBuffer(44 + a.length * 2));
    const str = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    str(0, "RIFF"); view.setUint32(4, 36 + a.length * 2, true); str(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, a.sampleRate, true); view.setUint32(28, a.sampleRate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true); str(36, "data"); view.setUint32(40, a.length * 2, true);
    for (let i = 0; i < a.length; i++) {
      let s = 0;
      for (const c of chans) s += c[i];
      s = Math.max(-1, Math.min(1, s / chans.length));
      view.setInt16(44 + i * 2, s * 32767, true);
    }
    return { file: new File([view], "recording.wav", { type: "audio/wav" }), seconds: a.duration };
  } finally { ctx.close(); }
}
