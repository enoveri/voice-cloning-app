"use client";
import { useEffect, useRef, useState } from "react";
import { toWav } from "@/lib/audio";

const MAX = 30, MIN = 5;

export default function Recorder({ disabled, onReady, onStart }) {
  const [state, setState] = useState("idle");
  const [seconds, setSeconds] = useState(0);
  const [msg, setMsg] = useState("");
  const rec = useRef(null), timer = useRef(null), gone = useRef(false);

  const stop = () => { clearInterval(timer.current); if (rec.current?.state === "recording") rec.current.stop(); };
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop(); }; }, []);

  async function start() {
    setMsg("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return setMsg("This browser can't record. Upload a file instead.");
    setState("asking");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
      setState("idle");
      return setMsg(e.name === "NotFoundError" ? "No microphone was found." : "Allow the microphone for this site in your browser, then try again.");
    }
    if (gone.current) return stream.getTracks().forEach((t) => t.stop());
    onStart();
    const parts = [], r = new MediaRecorder(stream);
    rec.current = r;
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = async () => {
      clearInterval(timer.current);
      stream.getTracks().forEach((t) => t.stop());
      if (gone.current) return;
      setState("saving");
      try {
        const wav = await toWav(new Blob(parts, { type: r.mimeType }));
        if (wav.seconds < MIN) setMsg(`That was too short. Record at least ${MIN} seconds; 10 to 30 is best.`);
        else onReady(wav.file);
      } catch { setMsg("The recording could not be read. Please try again."); }
      setState("idle");
    };
    r.start();
    const t0 = Date.now();
    setSeconds(0); setState("recording");
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      setSeconds(s);
      if (s >= MAX) stop();
    }, 250);
  }

  const on = state === "recording";
  return (
    <>
      <button type="button" className={on ? "rec on" : "rec"} disabled={disabled || state === "asking" || state === "saving"} onClick={on ? stop : start}>
        {on ? `Stop recording (${seconds}s of ${MAX}s)` : state === "asking" ? "Waiting for the microphone…" : state === "saving" ? "Preparing…" : "Record now"}
      </button>
      <p role="status" className="bad">{msg}</p>
    </>
  );
}
