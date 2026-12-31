"use client";
import { useState } from "react";
import { useStudio } from "../context";
import { closeAccount, db } from "@/lib/cloud";
import { Bin, Clock, Exit, Shield, Sound, Text } from "@/components/icons";
import { InstallApp } from "@/components/install";
import { Sheet } from "@/components/sheet";
import Upgrade from "./upgrade";

const Dial = ({ Icon, label, used, max }) => (
  <li><svg viewBox="0 0 64 64" role="img" aria-label={`${label}: ${Number(used).toLocaleString()} of ${max.toLocaleString()} used`}><circle cx="32" cy="32" r="27" /><circle cx="32" cy="32" r="27" pathLength="100" strokeDasharray={`${Math.max(0, 1 - used / max) * 100} 100`} opacity={used >= max ? 0 : 1} /></svg><i><Icon /></i><b>{Math.max(0, max - used).toLocaleString()}</b><span>{label}</span></li>
);
export default function Account({ showPlans }) {
  const { email, plan, planUntil, usage } = useStudio();
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [typed, setTyped] = useState(""), [closing, setClosing] = useState(false);
  async function close() { setBusy(true); setMsg(""); try { await closeAccount(); window.location.replace("/"); } catch (e) { setMsg(e.message); setBusy(false); } }
  return (
    <div className="pane account">
      <header className="pane-head"><div><h1>Account</h1><p>{email}</p></div><span className="badge">{plan.name} plan</span></header>
      <a href="/studio/business" className="licence-banner"><Shield/><div><b>Business studio</b><span>Agency portal, API, speech data and orders</span></div></a>
      <section><h2>What you have left</h2>
        <ul className="dials"><Dial Icon={Text} label="characters this month" used={usage.chars_used} max={plan.chars_per_month} /><Dial Icon={Clock} label="voiceovers today" used={usage.scripts_today} max={plan.scripts_per_day} /><Dial Icon={Sound} label={plan.max_voices - usage.voices === 1 ? "voice to add" : "voices to add"} used={usage.voices} max={plan.max_voices} /></ul>
        {planUntil && <p className="quiet-line">Paid until {new Date(planUntil).toLocaleDateString(undefined, { dateStyle: "long" })}. It won&apos;t renew by itself.</p>}
      </section>
      <Upgrade show={showPlans} />
      <InstallApp />
      <section><h2>More</h2><ul className="acts">
        <li><a href="/privacy"><Shield />Privacy and your data</a></li>
        <li><button onClick={() => db.auth.signOut({ scope: "local" })}><Exit />Sign out</button></li>
        <li><button className="red" onClick={() => setClosing(true)}><Bin />Close my account</button></li>
      </ul></section>
      <Sheet open={closing} title="Close your account" onClose={() => setClosing(false)}>
        <p>This deletes your private studio content and ends your plan. Existing licences, approved deliveries and transaction records remain. Settle outstanding payments first. It can&apos;t be undone.</p>
        <label className="field" htmlFor="close">Type your email to confirm</label><input id="close" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
        {msg && <p role="alert" className="note">{msg}</p>}
        <button className="btn danger wide" disabled={typed.trim().toLowerCase() !== email.toLowerCase() || busy} onClick={close}>{busy ? "Closing…" : "Close my account permanently"}</button>
      </Sheet>
    </div>
  );
}
