"use client";
import { useEffect, useRef, useState } from "react";
import { Bloom, petal } from "@/components/bloom";
import { openMic } from "@/components/mic";
import { Mic, Stop } from "@/components/icons";
import { encode, printOf, readRecording } from "@/lib/audio";
import { addVoice } from "@/lib/cloud";
import { CONSENT_VERSION, readingScript, WHO } from "@/lib/consent";
import { MAX_SECONDS, MIN_SECONDS, PETALS } from "@/lib/config";
import { useStudio } from "../context";

const EMPTY = Array(PETALS).fill(0);
export default function AddVoice({ onClose, onDone }) {
  const { engine } = useStudio();
  const [who, setWho] = useState("self");
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [stage, setStage] = useState("details");
  const [secs, setSecs] = useState(0);
  const [take, setTake] = useState(null);
  const [msg, setMsg] = useState("");
  const svg = useRef(null), mic = useRef(null), rec = useRef(null), gone = useRef(false), head = useRef(null);
  const option = WHO.find((w) => w.id === who);
  const ready = name.trim() && agreed;

  const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); };
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop(); mic.current?.close(); }; }, []);
  useEffect(() => { head.current?.focus(); }, [stage === "details"]);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);

  async function keep(blob, method) {
    setStage("reading");
    try {
      const { samples, rate, seconds } = await readRecording(blob);
      if (seconds < MIN_SECONDS) throw new Error(`That was ${Math.round(seconds)} seconds. Aim for the whole passage, and at least ${MIN_SECONDS} seconds.`);
      const cut = samples.subarray(0, Math.round(rate * MAX_SECONDS));
      if (!cut.some((x) => Math.abs(x) > 0.02)) throw new Error("We couldn't hear anything. Check your microphone and try again.");
      const wav = encode(cut, rate, "sample.wav");
      setTake({ wav, url: URL.createObjectURL(wav), print: printOf(cut, PETALS), method });
      setStage("check");
    } catch (e) { setMsg(e.message); setStage("record"); }
  }
  async function start() {
    setMsg(""); setTake(null); setStage("asking");
    const levels = [...EMPTY];
    let t0 = Infinity;
    try {
      const m = await openMic((v) => {
        const s = (performance.now() - t0) / 1000;
        if (s < 0) return;
        const i = Math.min(PETALS - 1, Math.floor((s / MAX_SECONDS) * PETALS));
        levels[i] = Math.max(levels[i], 0.12, v);
        svg.current?.querySelectorAll("path")[i]?.setAttribute("d", petal(levels[i]));
        setSecs(Math.floor(s));
        if (s >= MAX_SECONDS) stop();
      });
      if (gone.current) return m.close();
      mic.current = m;
      const parts = [], r = new MediaRecorder(m.stream);
      rec.current = r;
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => { m.close(); if (!gone.current) keep(new Blob(parts, { type: r.mimeType }), who === "child" ? "ticked" : "spoken"); };
      r.start(); t0 = performance.now();
      setSecs(0); setStage("recording");
    } catch (e) { setMsg(e.message); setStage("record"); }
  }
  async function save() {
    setMsg(""); setStage("saving");
    try { await onDone(await addVoice({ name: name.trim(), who, method: take.method, consentText: `${option.consent} Speech model provider: ${engine.provider}.`, consentVersion: CONSENT_VERSION, print: take.print, wav: take.wav })); }
    catch (e) { if (!gone.current) { setMsg(e.message); setStage("check"); } }
  }

  if (stage === "details") return (
    <form className="add-voice" onSubmit={(e) => { e.preventDefault(); if (ready) setStage("record"); }}>
      <h1 ref={head} tabIndex="-1">Add a voice</h1>
      <fieldset className="who"><legend>Whose voice is it?</legend>{WHO.map((w) => <label key={w.id}><input type="radio" name="who" checked={who === w.id} onChange={() => { setWho(w.id); setAgreed(false); }} />{w.label}</label>)}</fieldset>
      <label htmlFor="name">{who === "self" ? "Your name" : "Speaker's name"}</label>
      <input id="name" value={name} maxLength={80} autoComplete="off" required onChange={(e) => setName(e.target.value)} />
      <label className="tick"><input type="checkbox" checked={agreed} required onChange={(e) => setAgreed(e.target.checked)} /><span>{option.consent} The provider is currently {engine.provider}.</span></label>
      <div className="row"><button className="btn" disabled={!ready}>Continue to recording</button><button type="button" className="btn plain" onClick={onClose}>Cancel</button></div>
    </form>
  );
  const live = stage === "recording";
  return (
    <div className="booth">
      <div className="booth-words">
        <h1 ref={head} tabIndex="-1">{stage === "check" || stage === "saving" ? "Listen back" : "Read this aloud"}</h1>
        {stage === "check" || stage === "saving"
          ? <><p>Clear, with no other voices or noise? Save it. If not, record it again.</p><audio controls src={take.url} aria-label="Your recording" /></>
          : <p className="reading">{readingScript(who, name.trim())}</p>}
      </div>
      <div className="booth-mic">
        <Bloom svgRef={svg} key={stage === "asking" || live ? "live" : take ? "take" : "rest"} values={take ? take.print : EMPTY}>
          {stage === "check" || stage === "saving" ? <b>{name.trim().slice(0, 1).toUpperCase()}</b>
            : <button type="button" onClick={live ? stop : start} disabled={stage === "asking" || stage === "reading"}>{live ? <Stop /> : <Mic />}<span>{live ? `${secs}s` : stage === "asking" ? "Allow mic" : stage === "reading" ? "Checking" : "Record"}</span></button>}
        </Bloom>
        <p role="status" className="bad">{msg}</p>
        {(stage === "check" || stage === "saving")
          ? <div className="row"><button className="btn lime" disabled={stage === "saving"} onClick={save}>{stage === "saving" ? "Saving…" : "Save voice"}</button><button className="btn ghost" disabled={stage === "saving"} onClick={() => { setTake(null); setMsg(""); setStage("record"); }}>Record again</button></div>
          : stage === "record" && <div className="row"><button className="btn ghost" onClick={() => { setMsg(""); setStage("details"); }}>Back</button>{who === "self" && <label className="btn ghost">Upload a file instead<input type="file" accept="audio/*" className="sr" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; setMsg(""); if (f.size > 25e6) setMsg("Choose a file under 25 MB."); else keep(f, "ticked"); }} /></label>}</div>}
      </div>
    </div>
  );
}
