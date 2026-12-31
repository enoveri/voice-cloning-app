"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStudio } from "../context";
import { Bin, Mic, Next, More, Pen, Play, Plus, Shield } from "@/components/icons";
import { Mark } from "@/components/mark";
import { Sheet } from "@/components/sheet";
import Showcase from "@/components/showcase";
import AddVoice from "./add-voice";
import { addVoice, removeVoice, renameVoice, voiceSample } from "@/lib/cloud";
import { PETALS } from "@/lib/config";
import { encode, printOf, readRecording } from "@/lib/audio";
import { dropDraft, getDraft } from "@/lib/drafts";
import { deviceVoices, forgetDeviceVoice } from "@/lib/device";

export default function Voices({ adding }) {
  const { voices, plan, refresh, setVoiceId, play, track, setTrack, say, job, email, userId } = useStudio();
  const router = useRouter();
  const [open, setOpen] = useState(adding), [old, setOld] = useState([]), [busy, setBusy] = useState(""), [more, setMore] = useState(null), [sure, setSure] = useState(false), [msg, setMsg] = useState(""), [draft, setDraft] = useState(null), [from, setFrom] = useState(null), [title, setTitle] = useState("");
  const full = voices.length >= plan.max_voices;
  useEffect(() => { deviceVoices().then(setOld); }, []);
  useEffect(() => { if (!open) getDraft(userId).then(setDraft); }, [open, userId]);
  useEffect(() => { setOpen(adding); }, [adding]);

  async function act(id, fn) { setBusy(id); setMsg(""); try { await fn(); await refresh(); setMore(null); setSure(false); } catch (e) { setMsg(e.message); } finally { setBusy(""); } }
  const bring = (o) => act(o.id, async () => {
    const { samples, rate } = await readRecording(o.sample);
    await addVoice({ name: o.name, who: "self", method: "ticked", consentText: `${o.consentText} (Agreed on ${o.agreedAt}.)`, consentVersion: o.consentVersion, print: printOf(samples, PETALS), wav: encode(samples, rate, "sample.wav") });
    await forgetDeviceVoice(o.id);
    setOld((all) => all.filter((x) => x.id !== o.id));
  });
  if (open && !full) return <AddVoice userId={userId} draft={from} onClose={() => { setOpen(false); setFrom(null); router.replace("/studio/voices"); }} onDone={async (v) => { setVoiceId(v.id); await refresh(); say(`${v.name} is ready`); router.push("/studio"); }} />;
  const use = (v) => { setVoiceId(v.id); router.push("/studio"); };
  return (
    <div className="pane">
      <header className="pane-head"><div><h1>Voices</h1><p>{voices.length} of {plan.max_voices} used, saved to {email}</p></div>{full ? <Link className="btn small plain" href="/studio/account?plan=1">Get more voices</Link> : <button className="btn small" onClick={() => setOpen(true)}><Plus />Add voice</button>}</header>
      {msg && !more && <p role="alert" className="note">{msg}</p>}
      {draft && !full && <section className="found"><h2>You have an unsaved recording</h2><p>“{draft.title}” was recorded {new Date(draft.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} but never reached your account.</p><div className="row"><button className="btn small" onClick={() => { setFrom(draft); setOpen(true); }}>Finish saving</button><button className="btn small plain" onClick={() => { dropDraft(userId); setDraft(null); }}>Throw away</button></div></section>}
      {old.length > 0 && !full && <section className="found"><h2>Found on this device</h2><p>You made {old.length === 1 ? "this voice" : "these voices"} in the test version. Save your own to your account to keep using it.</p>{old.map((o) => <div className="row" key={o.id}><strong>{o.name}</strong><button className="btn small" disabled={!!busy} onClick={() => bring(o)}>{busy === o.id ? "Saving…" : "Save to account"}</button></div>)}</section>}
      <Link className="licence-banner" href="/studio/licensing"><Shield/><div><b>Voice licensing</b><span>Set usage rights, approve scripts or license a clip.</span></div><Next/></Link>
      <div className="voice-options">
        <Link className="casting-link" href="/studio/narrators"><Play/><span><b>Preset narrators</b>Compare English and Luganda voices.</span><Next/></Link>
        <Link className="casting-link" href="/studio/casting"><Mic/><span><b>Voice casting</b>Hire a narrator or list your own voice.</span><Next/></Link>
      </div>
      <ul className="cast-list">
        {voices.map((v) => (
          <li key={v.id}>
            <button className="face" aria-label={`Play ${v.name}'s recording`} onClick={() => play({ id: `s-${v.id}`, title: v.name, sub: "Original recording", voice: v, sample: true, load: () => voiceSample(v) })}><Mark voice={v} /><i><Play /></i></button>
            <div><h2>{v.name}</h2><p><Shield />{v.consent_method === "spoken" ? "Consent spoken" : "Consent in writing"}</p></div>
            <div className="cast-do"><button className="btn small plain" disabled={!!job} onClick={() => use(v)}><Pen />Use</button><button className="ib" aria-label={`More for ${v.name}`} onClick={() => { setMore(v); setTitle(v.name); setSure(false); setMsg(""); }}><More /></button></div>
          </li>))}
        {!full && <li className="cast-add"><button onClick={() => setOpen(true)}><i><Mic /></i><span><b>{voices.length ? "Add another voice" : "Add your voice"}</b><small>Takes about a minute</small></span></button></li>}
      </ul>
      <div className="voices-demo"><Showcase compact beforePlay={()=>setTrack(null)}/></div>
      <Sheet open={!!more} title={more?.name || ""} onClose={() => { setMore(null); setSure(false); }}>
        {more && <>
          <form className="retitle" onSubmit={(e) => { e.preventDefault(); act(more.id, async () => { await renameVoice(more.id, title); say("Title saved"); }); }}><label className="field" htmlFor="title">Voice title</label><div className="row"><input id="title" value={title} maxLength={60} autoComplete="off" onChange={(e) => setTitle(e.target.value)} /><button className="btn small" disabled={!!busy || !title.trim() || title.trim() === more.name}>Save</button></div></form>
          <dl className="facts"><div><dt>Speaker</dt><dd>{more.speaker}</dd></div><div><dt>Consent</dt><dd>{more.consent_method === "spoken" ? "Spoken in the recording" : "Given in writing"}</dd></div><div><dt>Agreed</dt><dd>{new Date(more.consented_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</dd></div></dl>
          {msg && <p role="alert" className="note">{msg}</p>}
          <ul className="acts"><li>{sure ? <div className="sure"><span>Delete this recording and stop new sales? Existing licences and approved deliveries remain.</span><button className="btn danger small" disabled={!!busy} onClick={() => act(more.id, async () => { await removeVoice(more); if (track?.id === `s-${more.id}`) setTrack(null); say("Voice deleted"); })}>{busy ? "Deleting…" : "Delete voice"}</button><button className="btn plain small" onClick={() => setSure(false)}>Keep it</button></div> : <button className="red" onClick={() => setSure(true)}><Bin />Delete voice</button>}</li></ul></>}
      </Sheet>
    </div>
  );
}
