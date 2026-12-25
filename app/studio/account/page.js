"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStudio } from "../context";
import { closeAccount, db } from "@/lib/cloud";
import { InstallApp } from "@/components/install";
import Upgrade from "./upgrade";

export default function Account() {
  const { email, plan, usage } = useStudio();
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
      <Upgrade />
      <InstallApp />
      <section className="row"><button className="btn plain" onClick={() => db.auth.signOut()}>Sign out</button></section>
      <section><h2>Close your account</h2><p>This erases your voices, recordings, voiceovers and consent records, and ends any paid plan. It can&apos;t be undone.</p>
        <details><summary>Close my account</summary><label htmlFor="close">Type your email to confirm</label><input id="close" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /><button className="btn danger" disabled={typed.trim().toLowerCase() !== email.toLowerCase() || !!busy} onClick={() => act("close", async () => { await closeAccount(); router.replace("/"); })}>{busy === "close" ? "Closing…" : "Erase everything and close"}</button></details>
      </section>
    </div>
  );
}
