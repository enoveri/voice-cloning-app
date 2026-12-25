// Opens the microphone and reports its loudness (0 to 1) on every frame.
export async function openMic(onLevel) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the microphone. Try Chrome or Safari.");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
    throw new Error(e.name === "NotFoundError" ? "No microphone was found on this device." : "Allow the microphone for this site in your browser, then try again.");
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
  const an = ctx.createAnalyser();
  an.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  let frame, open = true;
  const tick = () => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const x of buf) sum += x * x;
    onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 5));
    if (open) frame = requestAnimationFrame(tick);
  };
  tick();
  return { stream, close() { if (!open) return; open = false; cancelAnimationFrame(frame); stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
}
