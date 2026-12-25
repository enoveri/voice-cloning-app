"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { askForPlan, checkPayment, startPayment } from "@/lib/cloud";
import { useStudio } from "../context";
import { Phone, Shield, Tick } from "@/components/icons";
import { Sheet } from "@/components/sheet";

const money = (n) => `UGX ${n.toLocaleString()}`;
const NETWORKS = [["MTN MoMo", /^(76|77|78|79)/, "mtn"], ["Airtel Money", /^(70|74|75)/, "airtel"]];
const network = (n) => { const d = n.replace(/\D/g, "").replace(/^(256|0)/, ""); return d.length >= 2 ? NETWORKS.find(([, r]) => r.test(d)) : null; };
export default function Upgrade({ show }) {
  const { plans, plan, interest, pending, refresh, say } = useStudio();
  const [open, setOpen] = useState("");
  const [phone, setPhone] = useState("");
  const [pay, setPay] = useState(pending?.id || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const alive = useRef(true), top = useRef(null);
  useEffect(() => { if (show) top.current?.scrollIntoView({ block: "start" }); }, [show]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const follow = useCallback(async (id, tries) => {
    setBusy(true);
    try {
      for (let i = 0; i < tries; i++) {
        const r = await checkPayment(id);
        if (!alive.current) return;
        if (r.status === "paid") { setPay(""); setOpen(""); setMsg({ text: "Payment received. Your new plan is ready." }); say("Your new plan is ready"); return refresh(); }
        if (r.status === "failed") { setPay(""); setMsg({ bad: true, text: `The payment didn't go through${r.reason ? `: ${r.reason}` : ""}. You can try again.` }); return refresh(); }
        if (i < tries - 1) await new Promise((ok) => setTimeout(ok, 5000));
        if (!alive.current) return;
      }
      setMsg({ text: "We haven't had confirmation yet. If you approved it, wait a minute and check again. Don't pay twice." });
    } catch (e) { if (alive.current) setMsg({ bad: true, text: e.message }); } finally { if (alive.current) setBusy(false); }
  }, [refresh, say]);
  useEffect(() => { if (pending) follow(pending.id, 1); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function start(e, id) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try { const r = await startPayment(id, phone); setPay(r.id); follow(r.id, 24); } catch (err) { setMsg({ bad: true, text: err.message }); setBusy(false); }
  }
  const free = plans[0], buying = plans.find((p) => p.id === open), net = network(phone);
  const tried = async (p) => { try { await askForPlan(p.id); await refresh(); } catch (e) { setMsg({ bad: true, text: e.message }); } };
  const waiting = pay && <div className="waiting-pay"><i className="spin" hidden={!busy} /><div><strong>{busy ? "Approve the payment on your phone" : "Payment not confirmed yet"}</strong><p>Enter your mobile money PIN on your phone only. Vetella will never ask for it.</p></div><button className="btn small plain" disabled={busy} onClick={() => { setMsg(null); follow(pay, 1); }}>{busy ? "Waiting…" : "Check again"}</button></div>;
  return (
    <section ref={top} className="plans-in"><h2>Plans</h2>
      <p className="quiet-line">Pay with MTN MoMo or Airtel Money. Each payment covers 30 days and never renews by itself.</p>
      {!open && msg && <p role="status" className={msg.bad ? "note" : "note fine"}>{msg.text}</p>}
      {!open && waiting}
      <ul className="tiers">{plans.map((p) => { const mine = p.id === plan.id; return (
        <li key={p.id} className={p.id === "creator" ? "lead" : ""}>
          <h3>{p.name}{mine && <span className="badge">Your plan</span>}</h3>
          <p className="price">{p.id === free.id ? "UGX 0" : p.price_ugx ? money(p.price_ugx) : "Opening soon"}{p.price_ugx && <small> / 30 days</small>}</p>
          <ul>{[`${p.max_voices} voices`, `${p.chars_per_month.toLocaleString()} characters a month`, `Scripts up to ${p.chars_per_script.toLocaleString()} characters`, `${p.scripts_per_day} voiceovers a day`].map((t) => <li key={t}><Tick />{t}</li>)}</ul>
          {p.id !== free.id && (!p.price_ugx ? (interest.includes(p.id) ? <span className="good">You&apos;re on the list</span> : <button className="btn small plain wide" onClick={() => tried(p)}>Tell me when it opens</button>)
            : (mine || p.sort > plan.sort) && <button className="btn small wide" disabled={!!pay} onClick={() => { setOpen(p.id); setMsg(null); }}>{mine ? "Add 30 days" : `Get ${p.name}`}</button>)}
        </li>); })}</ul>
      <Sheet open={!!open} title={buying ? `${buying.name} plan` : ""} onClose={() => setOpen("")}>
        {buying && (pay ? waiting : (
          <form className="pay" onSubmit={(e) => start(e, buying.id)}>
            <p className="price">{money(buying.price_ugx)}<small> for 30 days</small></p>
            <label className="field" htmlFor="phone">Mobile money number</label>
            <div className="phone-in"><Phone /><input id="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0772 123 456" required value={phone} onChange={(e) => setPhone(e.target.value)} />{net && <span className={`net ${net[2]}`}>{net[0]}</span>}</div>
            <button className="btn wide go" disabled={busy}>{busy ? "Sending…" : `Pay ${money(buying.price_ugx)}`}</button>
            <p className="safe"><Shield />You approve it with your PIN on your own phone.</p>
          </form>))}
        {msg && <p role="status" className={msg.bad ? "note" : "note fine"}>{msg.text}</p>}
      </Sheet>
    </section>
  );
}
