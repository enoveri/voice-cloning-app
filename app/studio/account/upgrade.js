"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { askForPlan, checkPayment, startPayment } from "@/lib/cloud";
import { useStudio } from "../context";

const money = (n) => `UGX ${n.toLocaleString()}`;
export default function Upgrade() {
  const { plans, plan, planUntil, interest, pending, refresh } = useStudio();
  const [open, setOpen] = useState("");
  const [phone, setPhone] = useState("");
  const [pay, setPay] = useState(pending?.id || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const follow = useCallback(async (id, tries) => {
    setBusy(true);
    try {
      for (let i = 0; i < tries; i++) {
        const r = await checkPayment(id);
        if (!alive.current) return;
        if (r.status === "paid") { setPay(""); setOpen(""); setMsg({ text: "Payment received. Your new plan is ready." }); return refresh(); }
        if (r.status === "failed") { setPay(""); setMsg({ bad: true, text: `The payment didn't go through${r.reason ? `: ${r.reason}` : ""}. You can try again.` }); return refresh(); }
        if (i < tries - 1) await new Promise((ok) => setTimeout(ok, 5000));
        if (!alive.current) return;
      }
      setMsg({ text: "We haven't had confirmation yet. If you approved it, wait a minute and check again. Don't pay twice." });
    } catch (e) { if (alive.current) setMsg({ bad: true, text: e.message }); } finally { if (alive.current) setBusy(false); }
  }, [refresh]);
  useEffect(() => { if (pending) follow(pending.id, 1); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function start(e, id) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try { const r = await startPayment(id, phone); setPay(r.id); follow(r.id, 24); } catch (err) { setMsg({ bad: true, text: err.message }); setBusy(false); }
  }
  const shown = plans.filter((p) => p.sort > plan.sort || (p.id === plan.id && p.price_ugx));
  if (!shown.length) return null;
  const selling = shown.some((p) => p.price_ugx);
  return (
    <section><h2>{plan.sort > 1 ? "Your plan" : "Need more?"}</h2>
      <p>{planUntil ? `Paid until ${new Date(planUntil).toLocaleDateString(undefined, { dateStyle: "long" })}. It won't renew by itself.` : selling ? "Pay with MTN MoMo or Airtel Money. Each payment covers 30 days and never renews by itself." : "These plans open soon. Join the list and we'll email you first."}</p>
      <p role="status" className={msg?.bad ? "bad" : "good"}>{msg?.text}</p>
      {pay && <div className="waiting-pay"><strong>{busy ? "Approve the payment on your phone" : "Payment not confirmed yet"}</strong><p>Enter your mobile money PIN on your phone only. Vetella will never ask for it.</p><button className="btn small" disabled={busy} onClick={() => { setMsg(null); follow(pay, 1); }}>{busy ? "Waiting for approval…" : "Check payment"}</button></div>}
      <ul className="upgrades">{shown.map((p) => (
        <li key={p.id}>
          <div><h3>{p.name}{p.price_ugx && <span>{money(p.price_ugx)} for 30 days</span>}</h3><p>{p.max_voices} voices, {p.chars_per_month.toLocaleString()} characters a month, scripts up to {p.chars_per_script.toLocaleString()}</p></div>
          {!p.price_ugx ? (interest.includes(p.id) ? <span className="good">You&apos;re on the list</span> : <button className="btn small" disabled={busy} onClick={async () => { try { await askForPlan(p.id); await refresh(); } catch (e) { setMsg({ bad: true, text: e.message }); } }}>Join the list</button>)
            : open !== p.id && !pay && <button className="btn small" onClick={() => { setOpen(p.id); setMsg(null); }}>{p.id === plan.id ? "Add 30 days" : `Get ${p.name}`}</button>}
          {open === p.id && !pay && <form onSubmit={(e) => start(e, p.id)}><label htmlFor="phone">MTN or Airtel Money number</label><div className="row"><input id="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0772 123 456" required value={phone} onChange={(e) => setPhone(e.target.value)} /><button className="btn" disabled={busy}>{busy ? "Sending…" : `Pay ${money(p.price_ugx)}`}</button><button type="button" className="btn plain" onClick={() => setOpen("")}>Cancel</button></div></form>}
        </li>))}</ul>
    </section>
  );
}
