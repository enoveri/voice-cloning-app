"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStudio } from "../context";
import { askForPlan, closeAccount, db } from "@/lib/cloud";

export default function Account() {
  const { email, plan, plans, usage, interest, refresh } = useStudio();
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [typed, setTyped] = useState("");
  async function act(id, fn) { setBusy(id); setMsg(""); try { await fn(); } catch (e) { setMsg(e.message); } finally { setBusy(""); } }
  const Use = ({ label, used, max }) => <div className="use"><span>{label}</span><span>{Number(used).toLocaleString()} of {max.toLocaleString()}</span><meter min="0" max={max} value={used} aria-label={label} /></div>;
  return (
    <div className="account">
      <h1>Account</h1>
      <p className="lede">Signed in as {email}</p>
      <p role="status" className="bad">{msg}</p>
      <section><h2>{plan.name} plan</h2><Use label="Characters this month" used={usage.chars_used} max={plan.chars_per_month} /><Use label="Voiceovers in the last 24 hours" used={usage.scripts_today} max={plan.scripts_per_day} /><Use label="Voices" used={usage.voices} max={plan.max_voices} /></section>
      <section><h2>Need more?</h2><p>These plans open soon. Join the list and we&apos;ll email you first.</p>
        <ul className="upgrades">{plans.filter((p) => p.sort > plan.sort).map((p) => <li key={p.id}><div><h3>{p.name}</h3><p>{p.max_voices} voices, {p.chars_per_month.toLocaleString()} characters a month, scripts up to {p.chars_per_script.toLocaleString()}</p></div>{interest.includes(p.id) ? <span className="good">You&apos;re on the list</span> : <button className="btn small" disabled={!!busy} onClick={() => act(p.id, async () => { await askForPlan(p.id); await refresh(); })}>Join the list</button>}</li>)}</ul>
      </section>
      <section className="row"><button className="btn plain" onClick={() => db.auth.signOut()}>Sign out</button></section>
      <section><h2>Close your account</h2><p>This erases your voices, recordings, voiceovers and consent records. It can&apos;t be undone.</p>
        <details><summary>Close my account</summary><label htmlFor="close">Type your email to confirm</label><input id="close" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /><button className="btn danger" disabled={typed.trim().toLowerCase() !== email.toLowerCase() || !!busy} onClick={() => act("close", async () => { await closeAccount(); router.replace("/"); })}>{busy === "close" ? "Closing…" : "Erase everything and close"}</button></details>
      </section>
    </div>
  );
}
