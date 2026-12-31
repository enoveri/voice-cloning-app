"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import MediaLinks from "./media/links";
import { useRouter } from "next/navigation";
import { useStudio } from "./context";
import { Bell, Book, Arrow, Headphones, Sound, File, Find, Globe, Megaphone, Mic, Next, Open, Paste, Play, Plus, Screen, Shield, Spark, Swap, Tick, Undo } from "@/components/icons";
import { Bloom } from "@/components/bloom";
import { Mark } from "@/components/mark";
import Showcase, {Signal} from "@/components/showcase";
import {demos} from "@/lib/demos";
import ModelSheet, { ModelIcon } from "./models";
import Narration from "./projects/narration";
import { Sheet } from "@/components/sheet";
import { voiceoverAudio, voiceSample } from "@/lib/cloud";
import { LANGUAGES, languageName } from "@/lib/config";
import { clock } from "@/lib/save";

const STARTERS = [
  [Megaphone, "Advert", "Tired of losing time to paperwork? There's a simpler way.\nOpen the app, take one photo, and you're done.\nTry it free today."],
  [Screen, "Video intro", "Welcome back to the channel. Today I'm showing you three simple ways to save on data.\nStay to the end, because the last one surprised even me."],
  [Book, "Story", "The rain had stopped just before sunrise. On the hill above the lake, one small light was still on.\nInside, someone was waiting for a letter."],
  [Bell, "Announcement", "Good morning, everyone. Our office will be closed on Friday for the public holiday.\nWe open again on Monday at eight o'clock. Thank you, and have a restful weekend."],
];
export default function Create() {
  const s = useStudio();
  const { voices, voiceovers, voice, setVoiceId, plan, usage, model, models, setModelId, language, setLanguage, script, setScript, step, job, msg, setMsg, swap, make, drop, play, say } = s;
  const router = useRouter();
  const [sheet, setSheet] = useState("");
  const [last, setLast] = useState(null);
  const [manual, recordIn] = useState("");
  const [need, setNeed] = useState("");
  const box = useRef(null), file = useRef(null), mac = useRef(false);
  useEffect(() => { mac.current = /Mac/.test(navigator.platform); }, []);
  if (!voices.length) return <Welcome />;

  const n = script.trim().length, left = plan.chars_per_month - usage.chars_used;
  const over = n > plan.chars_per_script ? `${(n - plan.chars_per_script).toLocaleString()} characters over your plan's limit per script` : n > left ? `Only ${Math.max(0, left).toLocaleString()} characters left this month` : "";
  const busy = !!step, held = busy || !!job;
  const put = (t) => { setLast(script); setScript(t); setMsg(""); };
  const go = () => {
    if(manual) {
      if(!held && n && !over && voice.relationship==="self"){s.setTrack(null);setSheet("narrate")}
      return;
    }
    if (!busy && !job && n && !over) make(null, { script, voice, language, model }); };
  async function paste() {
    try { const t = await navigator.clipboard.readText(); if (t.trim()) put(script.trim() ? `${script.trimEnd()}\n${t.trim()}` : t.trim()); else say("There's no text to paste"); }
    catch { box.current.focus(); say("Press and hold in the box to paste"); }
  }
  async function fromFile(f) {
    if (!f) return;
    if (f.size > 200000) return setMsg("Choose a text file under 200 KB.");
    const t = (await f.text()).trim();
    if (t.includes("\u0000")) return setMsg("That isn't a plain text file. Save your script as .txt first.");
    put(t);
  }
  return (
    <div className="creator">
      <header className="editor-head"><div><small className="kicker"><Sound/>Voice studio</small><h1>New voiceover</h1></div><Link href="/studio/narrators" className="btn small plain"><Headphones/>Narrators<Next/></Link></header>
      <MediaLinks/><div className="make">
      <section className="paper" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (held || !e.dataTransfer.files[0]) return; e.preventDefault(); fromFile(e.dataTransfer.files[0]); }}>
        <div className="tools">
          <h2>Script</h2>
          <div>
            <button className="tool" aria-label="Paste" title="Paste" disabled={held} onClick={paste}><Paste /><span>Paste</span></button>
            <button className="tool" aria-label="Open file" title="Open file" disabled={held} onClick={() => file.current.click()}><File /><span>Open file</span></button>
            {last !== null ? <button className="tool" aria-label="Undo" title="Undo" disabled={held} onClick={() => { setScript(last); setLast(null); }}><Undo /><span>Undo</span></button>
              : <button className="tool" aria-label="Start fresh" title="Start fresh" disabled={held || !script} onClick={() => put("")}><Plus /><span>Start fresh</span></button>}
            <input ref={file} type="file" accept=".txt,.md,text/plain" hidden onChange={(e) => { fromFile(e.target.files[0]); e.target.value = ""; }} />
          </div>
        </div>
        <textarea ref={box} id="script" aria-label="Script" aria-describedby="count" value={script} readOnly={held} placeholder="Type or paste your script here…" onChange={(e) => { setScript(e.target.value); setLast(null); setMsg(""); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }} />
        {!script && <div className="starters"><p>Or start from an example</p><ul>{STARTERS.map(([Icon, name, text]) => <li key={name}><button onClick={() => { put(text); box.current.focus(); }}><Icon /><span>{name}</span></button></li>)}</ul></div>}

        <p id="count" className={over ? "count bad" : "count"}>{over || (n ? <><b>{n.toLocaleString()}</b> of {plan.chars_per_script.toLocaleString()} characters, about <b>{clock(Math.max(1, Math.round(n / 14)))}</b></> : "New line, longer pause")}</p>
      </section>

      <aside className="desk">
        <div className="control-title"><h2>Voice settings</h2><button className="play-my-voice" disabled={busy} title="Preview original recording" aria-label={"Preview "+voice.name} onClick={()=>play({id:"s-"+voice.id,title:voice.name,sub:"Original recording",voice,sample:true,load:()=>voiceSample(voice)})}><Play/><Signal sample={demos[1]}/></button></div>
        <div className="picks">
          <button className="pick" disabled={held} onClick={() => setSheet("voice")}><Mark voice={voice} /><span><small>Voice</small><b>{voice.name}</b></span><Open /></button>
          <button className="pick" disabled={held} onClick={() => setSheet("language")}><i className="pick-ico"><Globe /></i><span><small>Language</small><b>{languageName(manual||language)}</b></span><Open /></button>
          <button className="pick wide-pick" disabled={held} onClick={() => { setNeed(manual); setSheet("model"); }}><i className="pick-ico">{manual?<Mic/>:<ModelIcon id={model.id} />}</i><span><small>Model</small><b>{manual?"Record yourself":model.name}</b></span><Open /></button>
        </div>
        {(msg || (job && !busy)) && <p role="alert" className="note">{msg}{job && !busy && job.clips.length > 0 && ` ${job.clips.length} of ${job.parts.length} parts are done and kept while this page is open.`}</p>}
        {busy ? (
          <div className="making" role="status"><Bloom /><div><b>{step.text}</b><span className="ticks" aria-hidden="true">{Array.from({ length: Math.min(step.of || 1, 40) }, (_, i) => <i key={i} className={i < step.done ? "done" : i === step.done ? "now" : ""} />)}</span><small>You can look around. This keeps going.</small></div></div>
        ) : job ? (
          <div className="row">{swap ? <button className="btn go" onClick={() => setSheet("swap")}><Swap />Try another model</button> : <button className="btn go" onClick={() => make(job)}>Carry on</button>}{swap && <button className="btn plain" onClick={() => make(job)}>Retry</button>}<button className="btn plain" onClick={drop}>Discard</button></div>
        ) : manual ? <>{voice.relationship!=="self" ? <button className="btn plain" onClick={()=>setSheet("voice")}>Choose your own saved voice</button> : <button className="btn go" disabled={!n||!!over} onClick={go}><Mic/>Record in {languageName(manual)}</button>}
        <button className="text-btn" onClick={()=>recordIn("")}>Return to AI speech · {languageName(language)}</button></> : <button className="btn go" disabled={!n || !!over} onClick={go}><Spark />Generate voiceover</button>}
        {over && <Link className="over" href="/studio/account?plan=1">Get a bigger plan<Next /></Link>}
        {voiceovers.length > 0 && (
          <section className="recent"><header><h2>Recent</h2><Link href="/studio/library">See all</Link></header>
            <ul>{voiceovers.slice(0, 5).map((o) => { const v = voices.find((x) => x.id === o.voice_id); return (
              <li key={o.id}><button onClick={() => play({ id: o.id, title: o.title, sub: `${v?.name || "Deleted voice"}, ${languageName(o.language)}`, voice: v, seconds: o.seconds, load: () => voiceoverAudio(o) })}><i className="mini"><Play /></i><span><b>{o.title}</b><small>{v?.name || "Deleted voice"}</small></span><time>{clock(o.seconds)}</time></button></li>); })}</ul>
          </section>
        )}
      </aside></div>

      <Sheet open={sheet === "voice"} title="Choose a voice" onClose={() => setSheet("")}>
        <ul className="choices">{voices.map((v) => (
          <li key={v.id} className={v.id === voice.id ? "on" : ""}>
            <button className="choice" onClick={() => { setVoiceId(v.id); setSheet(""); }}><Mark voice={v} /><span><b>{v.name}</b><small>Added {new Date(v.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</small></span>{v.id === voice.id && <Tick />}</button>
            <button className="ib" aria-label={`Play ${v.name}'s recording`} onClick={() => { setSheet(""); play({ id: `s-${v.id}`, title: v.name, sub: "Original recording", voice: v, sample: true, load: () => voiceSample(v) }); }}><Play /></button>
          </li>))}
        </ul>
        {voices.length < plan.max_voices ? <button className="btn plain wide" onClick={() => router.push("/studio/voices?add=1")}><Plus />Add a voice</button> : <Link className="btn plain wide" href="/studio/account?plan=1">Get more voices</Link>}
      </Sheet>
      {sheet==="narrate"&&<Narration scene={{voice_id:voice.id,language:manual,script}} speaker={voice} refresh={s.refresh} close={()=>setSheet("")} save={t=>{setSheet("");say("Saved to Library");play({id:t.id,title:t.title,sub:voice.name+" · "+languageName(manual),voice,seconds:t.seconds,load:()=>voiceoverAudio(t)})}}/>}
      <Languages open={sheet === "language"} onClose={() => setSheet("")} model={model} models={models} now={manual||language} pick={(id) => { if(!models.some(m=>m.on&&m.languages.includes(id))){recordIn(id);setMsg("");return setSheet("")} recordIn("");setLanguage(id); if (model.languages.includes(id)) return setSheet(""); setNeed(id); setSheet("model"); }} />
      <ModelSheet open={sheet === "model"} now={model} need={need} onClose={() => setSheet("")} onPick={(m) => {recordIn("");setModelId(m.id); if (need) setLanguage(need); setSheet(""); }} />
      {job && <ModelSheet open={sheet === "swap"} now={job.engine} need={job.row.language} onClose={() => setSheet("")} onPick={(m) => { setModelId(m.id); setSheet(""); make(job, null, m); }} />}
    </div>
  );
}

function Languages({ open, onClose, model, models, now, pick }) {
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setQ(""); }, [open]);
  const shown = LANGUAGES.filter(([, l]) => l.toLowerCase().includes(q.trim().toLowerCase()));
  const mine = shown.filter(([id]) => model.languages.includes(id)), rest = shown.filter(([id]) => !model.languages.includes(id));
  return (
    <Sheet open={open} title="Script language" onClose={onClose}>
      <label className="find"><Find /><input type="search" placeholder="Search languages" aria-label="Search languages" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul className="langs-pick">{mine.map(([id, l]) => <li key={id}><button aria-pressed={id === now} onClick={() => pick(id)}><i>{id}</i>{l}{id === now && <Tick />}</button></li>)}</ul>
      {rest.length > 0 && <><h3 className="model-head">More languages</h3><ul className="langs-pick">{rest.map(([id, l]) => { const able = models.filter((m) => m.on && m.languages.includes(id)); return <li key={id}><button onClick={() => pick(id)}><i>{id}</i><span>{l}<small>{!able.length?"Record yourself":able.some((m) => m.tier === "free") ? able.find((m) => m.tier === "free").name : "Premium"}</small></span></button></li>; })}</ul></>}
      {!shown.length && <p className="quiet-line">No language matches “{q}”.</p>}
    </Sheet>
  );
}

function Welcome() {
  const { email,setTrack } = useStudio();
  return (
    <div className="launch">
      <section className="launch-cover">
        <div className="kicker"><Sound/>Voice studio</div>
        <h1>Make it <em>yours.</em></h1>
        <p>Read a short passage to create a personal voice, or start with one of our 28 narrators.</p>
        <div className="row">
          <Link href="/studio/voices?add=1" className="btn lime"><Mic/>Record my voice</Link>
          <Link href="/studio/narrators" className="btn ghost">Try narrators <Arrow/></Link>
        </div>
      </section>
      <MediaLinks/><section className="launch-tasks">
        {[[File,"New project","Plan scenes and mix audio","projects"],[Find,"Find a voice","Browse the casting directory","casting"],[Book,"Your library","Open saved voiceovers","library"]].map(([Icon,title,copy,url])=>
          <Link key={url} href={"/studio/"+url}><i><Icon/></i><div><b>{title}</b><small>{copy}</small></div><Next/></Link>)}
      </section>
      <Showcase compact beforePlay={()=>setTrack(null)}/>
      <div className="welcome-note">
        <Shield/><div><p>Recording takes about 30 seconds and includes spoken consent. By using Vetella Voice you agree to the <a href="/terms">terms</a> and <a href="/privacy">privacy notice</a>, and confirm you are 18 or older.</p>
        <p>Signed in as <strong>{email}</strong>. <Link href="/studio/account">Switch account</Link></p></div>
      </div>
    </div>
  );
}
