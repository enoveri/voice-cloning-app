"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStudio } from "../context";
import { Bloom } from "@/components/bloom";
import { Bin, Plus } from "@/components/icons";
import Player from "@/components/player";
import AddVoice from "./add-voice";
import { addVoice, removeVoice, voiceSample } from "@/lib/cloud";
import { PETALS } from "@/lib/config";
import { encode, printOf, readRecording } from "@/lib/audio";
import { deviceVoices, forgetDeviceVoice } from "@/lib/device";

export default function Voices({ adding }) {
  const { voices, plan, refresh, setVoiceId } = useStudio();
  const router = useRouter();
  const [open, setOpen] = useState(adding);
  const [old, setOld] = useState([]);
  const [busy, setBusy] = useState("");
  const [sure, setSure] = useState("");
  const [msg, setMsg] = useState("");
  const full = voices.length >= plan.max_voices;
  useEffect(() => { deviceVoices().then(setOld); }, []);

  async function act(id, fn) { setBusy(id); setMsg(""); try { await fn(); await refresh(); } catch (e) { setMsg(e.message); } finally { setBusy(""); setSure(""); } }
  const bring = (o) => act(o.id, async () => {
    const { samples, rate } = await readRecording(o.sample);
    await addVoice({ name: o.name, who: "self", method: "ticked", consentText: `${o.consentText} (Agreed on ${o.agreedAt}.)`, consentVersion: o.consentVersion, print: printOf(samples, PETALS), wav: encode(samples, rate, "sample.wav") });
    await forgetDeviceVoice(o.id);
    setOld((all) => all.filter((x) => x.id !== o.id));
  });
  if (open && !full) return <AddVoice onClose={() => { setOpen(false); router.replace("/studio/voices"); }} onDone={async (v) => { setVoiceId(v.id); await refresh(); router.push("/studio"); }} />;
  return (
    <>
      <div className="page-head"><h1>Voices</h1><button className="btn" disabled={full} onClick={() => setOpen(true)}><Plus />Add voice</button></div>
      <p className="lede">{voices.length} of {plan.max_voices} on your {plan.name} plan.{full && " Delete one to add another."}</p>
      <p role="status" className="bad">{msg}</p>
      {old.length > 0 && !full && <section className="old"><h2>Found on this device</h2><p>You made {old.length === 1 ? "this voice" : "these voices"} in the test version. Save your own to your account to keep using it.</p>{old.map((o) => <div className="row" key={o.id}><strong>{o.name}</strong><span>{new Date(o.agreedAt).toLocaleString()}</span><button className="btn plain small" disabled={!!busy} onClick={() => bring(o)}>{busy === o.id ? "Saving…" : "Save to account"}</button></div>)}</section>}
      <ul className="voices">{voices.map((v) => (
        <li key={v.id}>
          <Bloom values={v.print} label={`Voiceprint of ${v.name}`} />
          <div>
            <h2>{v.name}</h2>
            <p>{v.consent_method === "spoken" ? "Consent spoken in the recording" : "Consent given in writing"}, {new Date(v.consented_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</p>
            <Player load={() => voiceSample(v)} seconds={0} title={`${v.name}'s recording`} />
            {sure === v.id
              ? <div className="row"><span>Erase this recording for good?</span><button className="btn danger small" disabled={!!busy} onClick={() => act(v.id, () => removeVoice(v))}>{busy === v.id ? "Deleting…" : "Delete voice"}</button><button className="btn plain small" onClick={() => setSure("")}>Keep it</button></div>
              : <button className="text-btn" onClick={() => setSure(v.id)}><Bin />Delete</button>}
          </div>
        </li>))}</ul>
      {!voices.length && <div className="empty small"><Bloom /><p>No voices yet. Add yours to start making voiceovers.</p></div>}
    </>
  );
}
