"use client";
import { useEffect, useRef, useState } from "react";
import { Close, Down, Pause, Play, Share } from "@/components/icons";
import { Mark } from "@/components/mark";
import { printOf, readRecording } from "@/lib/audio";
import { canShare, clock, fileName, saveFile, shareFile } from "@/lib/save";
import { useStudio } from "./context";

const FLAT = Array(120).fill(0.18);
// The one player for the whole studio. It stays put while people move between pages.
export default function Deck() {
  const { track, setTrack, say } = useStudio();
  const el = useRef(null), blob = useRef(null), url = useRef(""), was = useRef("");
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false), [at, setAt] = useState(0);
  const [total, setTotal] = useState(0), [wave, setWave] = useState(FLAT), [bad, setBad] = useState(""), [share, setShare] = useState(false);
  useEffect(() => { setShare(canShare()); return () => URL.revokeObjectURL(url.current); }, []);

  useEffect(() => {
    const a = el.current;
    if (!track) { a?.pause(); was.current = ""; return; }
    if (was.current === track.id) { if (a.paused) a.play().catch(() => {}); else a.pause(); return; }
    was.current = track.id;
    let live = true;
    a.pause(); setAt(0); setBad(""); setTotal(track.seconds || 0); setWave(track.wave || FLAT); setBusy(true);
    (async () => {
      try {
        const b = await track.load();
        if (!live) return;
        blob.current = b; URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(b); a.src = url.current;
        await a.play().catch(() => {});
        if (!track.wave) { const r = await readRecording(b); if (live) { setWave(printOf(r.samples, 120)); setTotal(r.seconds); } }
      } catch { if (live) setBad("This audio couldn't be opened."); } finally { if (live) setBusy(false); }
    })();
    return () => { live = false; };
  }, [track]); // eslint-disable-line react-hooks/exhaustive-deps

  // The space bar plays and pauses, unless someone is typing or on a control.
  useEffect(() => {
    if (!track) return;
    const key = (e) => { if (e.code !== "Space" || e.target.closest("input,textarea,button,a,select,dialog,summary")) return; e.preventDefault(); toggle(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function toggle() { const a = el.current; if (a.paused) a.play().catch(() => setBad("This audio couldn't be played.")); else a.pause(); }
  const seek = (v) => { setAt(v); if (el.current.src) el.current.currentTime = v; };
  const part = total ? at / total : 0;
  return (
    <>
      <audio ref={el} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setAt(0)} onTimeUpdate={(e) => setAt(e.target.currentTime)} />
      {track && (
        <section className="deck" aria-label="Player">
          <button type="button" className="deck-play" onClick={toggle} disabled={busy} aria-label={on ? "Pause" : "Play"}>{busy ? <i className="spin" /> : on ? <Pause /> : <Play />}</button>
          <div className="deck-name"><Mark voice={track.voice} /><div><strong>{track.title}</strong><span role="status" className={bad || track.saved === false ? "warn" : ""}>{bad || (track.saved === false ? "Not saved to your library. Download it now." : track.fresh ? "Ready, and saved to your library" : track.sub)}</span></div></div>
          <div className="deck-wave">
            <span aria-hidden="true">{wave.map((v, i) => <i key={i} className={i / wave.length < part ? "past" : ""} style={{ "--h": `${10 + v * 90}%` }} />)}</span>
            <input type="range" min="0" max={total || 0.01} step="0.05" value={Math.min(at, total)} onChange={(e) => seek(Number(e.target.value))} aria-label="Position" aria-valuetext={clock(at)} />
          </div>
          <span className="deck-time">{clock(at)}<em> / {clock(total)}</em></span>
          <div className="deck-do">
            {!track.sample && <>{share && <button type="button" className="ib" disabled={busy} aria-label="Share" onClick={() => shareFile(blob.current, fileName(track.title, "mp3"))}><Share /></button>}
              {track.wav && <button type="button" className="deck-wav" onClick={async () => { saveFile(await track.wav(), fileName(track.title, "wav")); say("WAV downloaded"); }}>WAV</button>}
              <button type="button" className="deck-get" disabled={busy || !!bad} onClick={() => { saveFile(blob.current, fileName(track.title, "mp3")); say("MP3 downloaded"); }}><Down /><span>Download MP3</span></button></>}
            <button type="button" className="ib" aria-label="Close player" onClick={() => setTrack(null)}><Close /></button>
          </div>
        </section>
      )}
    </>
  );
}
