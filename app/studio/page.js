"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStudio } from "./context";
import { Bloom } from "@/components/bloom";
import { Down, Plus } from "@/components/icons";
import Player from "@/components/player";
import { encode, join, printOf, toMp3 } from "@/lib/audio";
import { failVoiceover, saveVoiceover, startVoiceover, voiceSample } from "@/lib/cloud";
import { LANGUAGES } from "@/lib/config";
import { fileName, saveFile } from "@/lib/save";
import { split } from "@/lib/split";

const DRAFT = "vetella-voice-draft";
export default function Create() {
  const { voices, voice, setVoiceId, plan, usage, refresh, engine } = useStudio();
  const [script, setScript] = useState("");
  const [language, setLanguage] = useState("en");
  const [step, setStep] = useState(null);
  const [msg, setMsg] = useState("");
  const [job, setJob] = useState(null);
  const [result, setResult] = useState(null);
  const done = useRef(null);

  useEffect(() => { try { setScript(localStorage.getItem(DRAFT) || ""); } catch {} }, []);
  const write = (t) => { setScript(t); setMsg(""); try { localStorage.setItem(DRAFT, t); } catch {} };
  useEffect(() => { if (result) done.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [result]);
  useEffect(() => {
    if (!step) return;
    const hold = (e) => e.preventDefault();
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [step]);

  // A job keeps its finished parts, so a failed one can carry on where it stopped.
  async function run(j) {
    setMsg(""); setResult(null);
    try {
      if (!j) {
        setStep({ text: "Starting…", at: 0 });
        const parts = split(script, engine.maxChars);
        const row = await startVoiceover(voice.id, script, language);
        j = { row, engine, parts, clips: [], voice, seed: 1 + Math.floor(Math.random() * 1e6) };
        setJob(j);
      }
      const { row, parts, clips } = j;
      setStep({ text: "Loading the voice…", at: 0 });
      const sample = j.engine.server ? null : await voiceSample(j.voice);
      while (clips.length < parts.length) {
        setStep({ text: parts.length > 1 ? `Speaking part ${clips.length + 1} of ${parts.length}…` : "Speaking your script…", at: clips.length / parts.length });
        clips.push(await j.engine.generate({ row, index: clips.length, text: parts[clips.length].text, sample, language: row.language, seed: j.seed }));
      }
      setStep({ text: "Finishing the audio…", at: 0.95 });
      const { samples, rate, seconds } = await join(clips, parts.map((p) => p.pause));
      const mp3 = await toMp3(samples, rate);
      let saved = true;
      try { await saveVoiceover(row, mp3, seconds); } catch { saved = false; }
      setResult({ id: row.id, title: row.title, seconds, mp3, wav: encode(samples, rate, "voiceover.wav"), wave: printOf(samples, 96), saved });
      setJob(null);
    } catch (e) { setMsg(e.message); } finally { setStep(null); refresh(); }
  }
  async function drop() { const id = job.row.id; setJob(null); setMsg(""); await failVoiceover(id).catch(() => {}); refresh(); }

  if (!voices.length) return (
    <div className="empty"><Bloom /><h1>Start with your voice</h1><p>Read a short passage out loud and we&apos;ll build a voice you can write for. It takes about a minute.</p><Link href="/studio/voices?add=1" className="btn">Add your voice</Link></div>
  );
  const n = script.trim().length, left = plan.chars_per_month - usage.chars_used;
  const over = n > plan.chars_per_script ? `This script is ${(n - plan.chars_per_script).toLocaleString()} characters over your plan's limit.` : n > left ? `You have ${left.toLocaleString()} characters left this month.` : "";
  const busy = !!step;
  return (
    <div className="create">
      <h1 className="sr">Create a voiceover</h1>
      <fieldset className="cast" disabled={busy || !!job}>
        <legend>Voice</legend>
        <div>
          {voices.map((v) => <label key={v.id}><input type="radio" name="voice" checked={v.id === voice.id} onChange={() => setVoiceId(v.id)} /><Bloom values={v.print} /><span>{v.name}</span></label>)}
          <Link href="/studio/voices?add=1"><span className="add"><Plus /></span><span>Add voice</span></Link>
        </div>
      </fieldset>
      <div className="sheet">
        <div className="sheet-top"><label htmlFor="script">Script</label><span><label htmlFor="language">Language</label><select id="language" value={language} disabled={busy || !!job} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.filter(([id]) => engine.languages.includes(id)).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></span></div>
        <textarea id="script" value={script} readOnly={busy || !!job} onChange={(e) => write(e.target.value)} placeholder={`Write what ${voice.name} should say. Start a new line for a longer pause.`} aria-describedby="count" />
        <p id="count" className={over ? "bad" : ""}>{over || `${n.toLocaleString()} of ${plan.chars_per_script.toLocaleString()} characters${n ? `, about ${Math.max(1, Math.round(n / 14))} seconds` : ""}`}</p>
      </div>
      <div className="go">
        {job && !busy
          ? <><button className="btn" onClick={() => run(job)}>Carry on</button><button className="btn plain" onClick={drop}>Discard</button></>
          : <button className="btn" disabled={busy || !n || !!over} onClick={() => run(null)}>{busy ? step.text : "Generate voiceover"}</button>}
        {busy && <progress max="1" value={step.at} aria-label="Progress" />}
        <p role="status" className="bad">{msg}{job && !busy && job.clips.length > 0 && ` ${job.clips.length} of ${job.parts.length} parts are finished and kept while this page is open.`}</p>
      </div>
      {result && (
        <section className="result" ref={done} aria-label="Your voiceover">
          <h2>{result.title}</h2>
          <Player key={result.id} load={async () => result.mp3} seconds={result.seconds} title="voiceover" wave={result.wave} />
          <div className="row"><button className="btn lime" onClick={() => saveFile(result.mp3, fileName(result.title, "mp3"))}><Down />Download MP3</button><button className="btn ghost" onClick={() => saveFile(result.wav, fileName(result.title, "wav"))}><Down />WAV</button><span role="status">{result.saved ? "Saved to your library" : "Not saved to your library. Download it before you leave."}</span></div>
        </section>
      )}
    </div>
  );
}
