"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "./icons";
import { clock } from "@/lib/save";

// `load` returns the audio Blob the first time play is pressed.
export default function Player({ load, seconds, title, wave }) {
  const el = useRef(null), url = useRef("");
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState(0);
  const [msg, setMsg] = useState("");
  const [known, setKnown] = useState(seconds || 0);
  const total = known || 0.01;
  useEffect(() => () => { el.current?.pause(); URL.revokeObjectURL(url.current); }, []);

  async function toggle() {
    if (on) return el.current.pause();
    setMsg("");
    try {
      if (!url.current) { setBusy(true); url.current = URL.createObjectURL(await load()); el.current.src = url.current; }
      document.querySelectorAll("audio").forEach((a) => a !== el.current && a.pause());
      await el.current.play();
    } catch { setMsg("This audio couldn't be played. Try again."); } finally { setBusy(false); }
  }
  const seek = (v) => { setAt(v); if (url.current) el.current.currentTime = v; };
  return (
    <div className="player">
      <button type="button" className="round" onClick={toggle} disabled={busy} aria-label={`${on ? "Pause" : "Play"} ${title}`}>{on ? <Pause /> : <Play />}</button>
      <div className="track">
        {wave && <span className="wave" aria-hidden="true">{wave.map((v, i) => <i key={i} className={i / wave.length < at / total ? "past" : ""} style={{ height: `${8 + v * 92}%` }} />)}</span>}
        <input type="range" min="0" max={total} step="0.1" value={Math.min(at, total)} onChange={(e) => seek(Number(e.target.value))} aria-label={`Position in ${title}`} aria-valuetext={clock(at)} style={{ "--at": `${(at / total) * 100}%` }} />
      </div>
      <span className="time">{known ? clock(on || at ? at : total) : ""}</span>
      <audio ref={el} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setAt(0)} onDurationChange={(e) => { if (!seconds && Number.isFinite(e.target.duration)) setKnown(e.target.duration); }} onTimeUpdate={(e) => setAt(e.target.currentTime)} />
      {msg && <p role="status" className="bad">{msg}</p>}
    </div>
  );
}
