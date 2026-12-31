"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bolt, Chip, Clock, Crown, Down, Globe, Lock, Phone, Shield, Sound, Tick } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { allowed } from "@/lib/engines";
import { pocketSaved, POCKET_MB, preparePocket } from "@/lib/engines/pocket";
import { languageName } from "@/lib/config";
import { useStudio } from "./context";

const FACE = { zonos:Chip, chatterbox: Sound, pocket: Phone, voxcpm: Globe, qwen: Chip, turbo: Bolt, elevenlabs: Crown, fal: Bolt };
export const ModelIcon = ({ id }) => { const I = FACE[id]; return <I />; };
const KNOWN = "vetella-known-models";
const known = () => { try { return JSON.parse(localStorage.getItem(KNOWN)) || ["chatterbox"]; } catch { return ["chatterbox"]; } };

// `need` is a language the chosen model must speak. `onPick` is used when a stopped voiceover is switched to another model.
export default function ModelSheet({ open, onClose, need, now, onPick }) {
  const { models, plan, say } = useStudio();
  const router = useRouter();
  const [ask, setAsk] = useState(""), [load, setLoad] = useState(null), [msg, setMsg] = useState("");
  useEffect(() => { if (open) { setAsk(""); setMsg(""); } }, [open]);
  const done = (m) => { try { localStorage.setItem(KNOWN, JSON.stringify([...new Set([...known(), m.id])])); } catch {} onPick(m); };
  function tap(m) {
    setMsg("");
    if (m.id === now.id) return onClose();
    if (m.device ? pocketSaved() : allowed(m, plan) && known().includes(m.id)) return done(m);
    setAsk(ask === m.id ? "" : m.id);
  }
  async function fetchPocket(m) {
    setLoad(0);
    try { await preparePocket((p) => setLoad(Math.min(99, Math.round((p.got / p.all) * 100)))); say("Pocket is ready"); done(m); }
    catch (e) { setMsg(e.message); } finally { setLoad(null); }
  }
  const row = (m) => {
    const locked = m.tier === "premium" && !allowed(m, plan), wrong = need && !m.languages.includes(need), on = m.id === now.id;
    return (
      <li key={m.id} className={`model${on ? " on" : ""}${ask === m.id ? " asking" : ""}`}>
        <button disabled={load !== null || wrong} aria-pressed={on} aria-expanded={ask === m.id} onClick={() => tap(m)}>
          <i className={m.tier === "premium" ? "gold" : ""}><ModelIcon id={m.id} /></i>
          <span><b>{m.name}</b><small>{wrong ? `Doesn't speak ${languageName(need)}` : m.blurb}</small>
            <em>{m.languages.length === 1 ? "English only" : `${m.languages.length} languages`}{m.device ? <u className="free">No daily limit</u> : m.daily && <u><Clock />Daily limit</u>}</em></span>
          {on ? <Tick /> : locked && (m.on ? <Lock /> : <u className="soon">Soon</u>)}
        </button>
        {ask === m.id && <div className="model-ask">
          {locked ? (m.on ? <><p>Included with the Creator and Business plans.</p><button className="btn small" onClick={() => router.push("/studio/account?plan=1")}><Crown />See plans</button></> : <p>This model isn&apos;t open yet. It will come with the Creator and Business plans.</p>)
            : m.device ? <><p><Shield />Your recording never leaves this device. First, the model needs to download, about {POCKET_MB} MB. Wi-Fi is best. Slower phones may take a while to speak.</p>
              {load === null ? <button className="btn small" onClick={() => fetchPocket(m)}><Down />Download and use</button> : <div className="loadbar" role="status"><i style={{ width: `${load}%` }} /><span>{load}%, keep this page open</span></div>}</>
            : <><p><Shield />With this model, your script and the voice recording go to <strong>{m.sends}</strong>, under their own terms.{m.tier === "free" && " Don't use private recordings or scripts."}</p><button className="btn small" onClick={() => done(m)}><Tick />Use {m.name}</button></>}
          {msg && <p role="alert" className="note">{msg}</p>}
        </div>}
      </li>
    );
  };
  return (
    <Sheet open={open} title="Speech model" onClose={() => { if (load === null) onClose(); }}>
      {!need&&<button className="btn plain wide" onClick={()=>router.push("/studio/narrators")}><Sound/>Compare preset narrators</button>}
      <h3 className="model-head">Free voice cloning</h3><ul>{models.filter((m) => m.tier === "free").map(row)}</ul>
      <h3 className="model-head"><Crown />Premium</h3><ul>{models.filter((m) => m.tier === "premium").map(row)}</ul>
      <p className="credit">Pocket is Pocket TTS by Kyutai, prepared for browsers by KevinAHM, used under CC BY 4.0.</p>
    </Sheet>
  );
}
