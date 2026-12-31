"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { admin } from "@/lib/cloud";
import { Find, Next, Shield } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { useStudio } from "../context";

const n = (x) => Number(x).toLocaleString("en"), ugx = (x) => `UGX ${n(x)}`;
const day = (t) => (t ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never");
const when = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const size = (b) => (b < 1e6 ? `${Math.ceil(b / 1e3)} KB` : b < 1e9 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e9).toFixed(2)} GB`);
const PAID = { paid: ["Paid", "good"], pending: ["Waiting", "wait"], failed: ["Didn't go through", "bad"] };
const WHO = { self: "Their own voice", child: "Their child", present: "Another adult, present" };
const TABS = [["overview", "Overview"], ["people", "People"], ["payments", "Payments"], ["plans", "Plans"], ["history", "History"]];

export default function Admin() {
  const { isAdmin } = useStudio();
  const [tab, setTab] = useState("overview"), [person, setPerson] = useState(null), [turn, setTurn] = useState(0);
  if (!isAdmin) return <div className="nothing"><i className="blank-ico"><Shield /></i><h2>This page is for admins</h2><p>Sign in with the admin account to open it.</p></div>;
  const View = { overview: Overview, people: People, payments: Payments, plans: Plans, history: History }[tab];
  return (
    <div className="pane admin">
      <header className="pane-head"><h1>Admin</h1><a className="btn small plain" href="/studio/business?view=Orders">Business orders</a><a className="btn small" href="/studio/licensing">Licence settlements</a></header>
      <div className="tabs" role="tablist" aria-label="Admin">{TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      <View key={`${tab}${turn}`} open={setPerson} go={setTab} />
      <Sheet open={!!person} title={person?.email || "Account"} onClose={() => setPerson(null)}>{person && <Person id={person.id} changed={() => setTurn((t) => t + 1)} />}</Sheet>
    </div>
  );
}

function useLoad(load) {
  const [data, setData] = useState(null), [error, setError] = useState(""), last = useRef(0);
  const again = useCallback(async () => {
    const mine = ++last.current; setError("");
    try { const d = await load(); if (mine === last.current) setData(d); } catch (e) { if (mine === last.current) setError(e.message); }
  }, [load]);
  useEffect(() => { again(); }, [again]);
  return { data, setData, error, again };
}
const Wait = ({ error, again }) => (error ? <div className="blank"><p>{error}</p><button className="btn small" onClick={again}>Try again</button></div> : <div className="bones" role="status" aria-label="Loading">{[70, 92, 80].map((w) => <i key={w} style={{ width: `${w}%` }} />)}</div>);

function Overview({ go }) {
  const { plans } = useStudio();
  const { data: d, error, again } = useLoad(admin.overview);
  if (!d) return <Wait error={error} again={again} />;
  const made = d.days.reduce((s, x) => s + x.made, 0), lost = d.days.reduce((s, x) => s + x.lost, 0), top = Math.max(4, ...d.days.map((x) => x.made + x.lost));
  const asked = plans.filter((p) => d.interest[p.id]);
  return (<>
    <dl className="figures">
      <div><dt>Received this month</dt><dd>{ugx(d.money_month)}</dd><small>{ugx(d.money_all)} in total</small></div>
      <div><dt>Paying customers</dt><dd>{n(d.paying)}</dd><small>{d.waiting ? <button onClick={() => go("payments")}>{n(d.waiting)} payment{d.waiting === 1 ? "" : "s"} waiting</button> : "No payments waiting"}</small></div>
      <div><dt>Accounts</dt><dd>{n(d.people)}</dd><small>{n(d.people_week)} new in 7 days</small></div>
      <div><dt>Active in 30 days</dt><dd>{n(d.active)}</dd><small>Tried at least one voiceover</small></div>
    </dl>
    <section className="made"><h2>Voiceovers, last 14 days</h2>
      <p className="keys"><span><i />{n(made)} finished</span><span><i className="lost" />{n(lost)} not finished</span></p>
      <div className="days" role="img" aria-label={`${made} voiceovers finished and ${lost} not finished in the last 14 days`}>{d.days.map((x, i) => (
        <div key={x.day} title={`${day(x.day)}: ${x.made} finished, ${x.lost} not finished`}><b>{x.made + x.lost || ""}</b><span>{x.lost > 0 && <i className="lost" style={{ height: `${(x.lost / top) * 100}%` }} />}{x.made > 0 && <i style={{ height: `${(x.made / top) * 100}%` }} />}</span><small className={i % 3 === 1 ? "" : "off"}>{new Date(x.day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</small></div>))}</div>
    </section>
    <section className="extra"><dl className="facts"><div><dt>Voices saved</dt><dd>{n(d.voices)}</dd></div><div><dt>Audio stored</dt><dd>{size(d.bytes)} of 1 GB</dd></div>{asked.map((p) => <div key={p.id}><dt>Asked about {p.name}</dt><dd>{n(d.interest[p.id])}</dd></div>)}</dl></section>
  </>);
}

function Choices({ all, now, pick }) { return <div className="pills">{all.map(([id, label]) => <button key={id} aria-pressed={now === id} onClick={() => pick(id)}>{label}</button>)}</div>; }
// Lists come 50 at a time.
function useList(ask) {
  const { data, setData, error, again } = useLoad(ask), [busy, setBusy] = useState(false), [miss, setMiss] = useState(""), now = useRef(ask);
  now.current = ask;
  async function more() {
    setBusy(true); setMiss("");
    try { const d = await ask(data.rows.length); if (now.current === ask) setData((x) => ({ total: d.total, rows: [...x.rows, ...d.rows.filter((r) => !x.rows.some((y) => y.id === r.id))] })); } catch (e) { setMiss(e.message); } finally { setBusy(false); }
  }
  const foot = data && (<>{miss && <p role="alert" className="note">{miss}</p>}{data.rows.length < data.total && <div className="more"><button className="btn small plain" disabled={busy} onClick={more}>{busy ? "Loading…" : `Show more (${n(data.total - data.rows.length)} left)`}</button></div>}</>);
  return { data, error, again, foot };
}

function People({ open }) {
  const { plans } = useStudio();
  const [q, setQ] = useState(""), [word, setWord] = useState(""), [show, setShow] = useState("all");
  useEffect(() => { const t = setTimeout(() => setWord(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, again, foot } = useList(useCallback((from = 0) => admin.people(word, show, from), [word, show]));
  return (<>
    <div className="seek"><label className="find"><Find /><input type="search" placeholder="Search by email" aria-label="Search accounts by email" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
    <Choices all={[["all", "Everyone"], ["upgraded", "Creator or Business"], ["paused", "Paused"]]} now={show} pick={setShow} />
    {!data || error ? <Wait error={error} again={again} /> : <>
      <ul className="book">{data.rows.map((p) => (
        <li key={p.id}><button onClick={() => open(p)}><span><b>{p.email}</b><small>Joined {day(p.created_at)}, {n(p.voices)} voice{p.voices === 1 ? "" : "s"}, {n(p.made)} voiceover{p.made === 1 ? "" : "s"}</small></span>{p.suspended ? <em className="tag bad">Paused</em> : <em className={`tag${p.plan === "free" ? "" : " good"}`}>{plans.find((x) => x.id === p.plan)?.name}</em>}<Next /></button></li>))}</ul>
      {!data.rows.length && <p className="quiet-line">No accounts match.</p>}{foot}
    </>}
  </>);
}

function Person({ id, changed }) {
  const { plans, say, refresh, userId } = useStudio();
  const { data: p, error, again } = useLoad(useCallback(() => admin.person(id), [id]));
  const [plan, setPlan] = useState(""), [days, setDays] = useState("30"), [busy, setBusy] = useState(""), [msg, setMsg] = useState(""), [sure, setSure] = useState("");
  if (!p) return <Wait error={error} again={again} />;
  const has = plans.find((x) => x.id === p.plan), pick = plan || p.plan, count = Number(days);
  async function act(kind, work, done) {
    setBusy(kind); setMsg("");
    try { await work(); say(done); setSure(""); setPlan(""); changed(); await again(); if (id === userId) refresh(); } catch (e) { setMsg(e.message); } finally { setBusy(""); }
  }
  const label = pick === "free" ? "Move to Free" : pick === p.plan ? "Set new end date" : `Give ${plans.find((x) => x.id === pick)?.name}`;
  return (<div className="person">
    <dl className="facts">
      <div><dt>Plan</dt><dd>{has.name}{p.plan !== "free" && p.plan_until ? `, until ${day(p.plan_until)}` : ""}</dd></div>
      <div><dt>Used this month</dt><dd>{n(p.chars)} of {n(has.chars_per_month)} characters</dd></div>
      <div><dt>Voiceovers</dt><dd>{n(p.made)} finished, {n(p.lost)} not finished</dd></div>
      <div><dt>Joined</dt><dd>{day(p.created_at)}</dd></div><div><dt>Last signed in</dt><dd>{day(p.seen)}</dd></div>
    </dl>
    <h3>Change plan</h3>
    <div className="swap"><label><span>Plan</span><select value={pick} onChange={(e) => { setPlan(e.target.value); setSure(""); }}>{plans.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      {pick !== "free" && <label><span>Days from today</span><input inputMode="numeric" value={days} onChange={(e) => { setDays(e.target.value.replace(/\D/g, "").slice(0, 3)); setSure(""); }} /></label>}</div>
    {pick !== "free" && <p className="quiet-line">No payment is taken.</p>}
    {!(pick === "free" && p.plan === "free") && (sure === "plan"
      ? <div className="ask"><p>{pick === "free" ? "They lose the rest of their paid time now." : `This replaces the current end date with ${day(Date.now() + count * 864e5)}.`}</p><div className="row"><button className="btn small" disabled={!!busy} onClick={() => act("plan", () => admin.setPlan(id, pick, count), "Plan changed")}>{busy === "plan" ? "Saving…" : label}</button><button className="btn small plain" onClick={() => setSure("")}>Cancel</button></div></div>
      : <button className="btn small" disabled={!!busy || (pick !== "free" && !(count >= 1 && count <= 366))} onClick={() => (p.plan === "free" ? act("plan", () => admin.setPlan(id, pick, count), "Plan changed") : setSure("plan"))}>{busy === "plan" ? "Saving…" : label}</button>)}
    {msg && <p role="alert" className="note">{msg}</p>}
    <h3>Voices</h3>
    {p.voices.length ? <ul className="brief">{p.voices.map((v) => <li key={v.id}><b>{v.title}</b><small>Speaker: {v.speaker}. {WHO[v.relationship]}. Consent {v.method} {day(v.at)}.</small></li>)}</ul> : <p className="quiet-line">No voices saved.</p>}
    <h3>Payments</h3>
    {p.payments.length ? <ul className="brief">{p.payments.map((x) => <li key={x.id}><b>{ugx(x.amount_ugx)}, {PAID[x.status][0].toLowerCase()}</b><small>{when(x.at)}{x.reason ? `. ${x.reason}` : ""}</small></li>)}</ul> : <p className="quiet-line">No payments yet.</p>}
    {p.admin ? <p className="quiet-line">This is an admin account, so it can&apos;t be paused.</p> : <><h3>{p.suspended ? "This account is paused" : "Pause account"}</h3>
      <p className="quiet-line">{p.suspended ? "They can sign in and listen, but can't add voices, make voiceovers or pay." : "They could still sign in and listen, but not add voices, make voiceovers or pay."}</p>
      {p.suspended ? <button className="btn small" disabled={!!busy} onClick={() => act("pause", () => admin.pause(id, false), "Account resumed")}>{busy === "pause" ? "Saving…" : "Resume account"}</button>
        : sure === "pause" ? <div className="row"><button className="btn small danger" disabled={!!busy} onClick={() => act("pause", () => admin.pause(id, true), "Account paused")}>{busy === "pause" ? "Pausing…" : "Yes, pause it"}</button><button className="btn small plain" onClick={() => setSure("")}>Cancel</button></div>
          : <button className="btn small plain" disabled={!!busy} onClick={() => setSure("pause")}>Pause account</button>}</>}
  </div>);
}

function Payments({ open }) {
  const { plans } = useStudio();
  const [show, setShow] = useState("all");
  const { data, error, again, foot } = useList(useCallback((from = 0) => admin.payments(show, from), [show]));
  return (<div className="gap">
    <Choices all={[["all", "All"], ["paid", "Paid"], ["pending", "Waiting"], ["failed", "Didn't go through"]]} now={show} pick={setShow} />
    {!data || error ? <Wait error={error} again={again} /> : <>
      <ul className="book">{data.rows.map((x) => (
        <li key={x.id}><button disabled={!x.user_id} onClick={() => open({ id: x.user_id, email: x.email })}><span><b>{ugx(x.amount_ugx)}, {plans.find((p) => p.id === x.plan)?.name}</b><small>{x.email || "Closed account"}, number ending {x.phone_end}</small><small>{when(x.created_at)}{x.reason ? `. ${x.reason}` : ""}{x.provider_id ? `. ioTec ${x.provider_id}` : ""}</small></span><em className={`tag ${PAID[x.status][1]}`}>{PAID[x.status][0]}</em></button></li>))}</ul>
      {!data.rows.length && <p className="quiet-line">Nothing here yet.</p>}{foot}
    </>}
  </div>);
}

const LIMITS = [["price_ugx", "Price for 30 days, UGX"], ["max_voices", "Voices"], ["chars_per_month", "Characters a month"], ["chars_per_script", "Characters in one script"], ["scripts_per_day", "Voiceovers a day"]];
function Plans() {
  const { plans } = useStudio();
  return <div className="plan-edit"><p className="quiet-line">New limits apply to everyone on the plan straight away. A new price applies to the next payment.</p>{plans.map((p) => <PlanForm key={p.id} plan={p} />)}</div>;
}
function PlanForm({ plan }) {
  const { refresh, say } = useStudio();
  const [v, setV] = useState(plan), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const rows = LIMITS.filter(([k]) => k !== "price_ugx" || plan.id !== "free"), dirty = rows.some(([k]) => Number(v[k]) !== plan[k]);
  async function save(e) {
    e.preventDefault(); setBusy(true); setMsg("");
    try { await admin.savePlan(plan.id, plan.id === "free" ? null : Number(v.price_ugx), Number(v.max_voices), Number(v.chars_per_month), Number(v.chars_per_script), Number(v.scripts_per_day)); await refresh(); say(`${plan.name} plan saved`); } catch (x) { setMsg(x.message); } finally { setBusy(false); }
  }
  return (<form onSubmit={save}><h2>{plan.name}</h2><div className="limits">{rows.map(([k, label]) => <label key={k}><span>{label}</span><input inputMode="numeric" value={v[k] === "" || v[k] == null ? "" : n(v[k])} onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 8); setV({ ...v, [k]: d && Number(d) }); }} /></label>)}</div>
    {msg && <p role="alert" className="note">{msg}</p>}
    {dirty && <div className="row"><button className="btn small" disabled={busy}>{busy ? "Saving…" : `Save ${plan.name}`}</button><button type="button" className="btn small plain" onClick={() => { setV(plan); setMsg(""); }}>Undo</button></div>}</form>);
}

function History() {
  const { data, error, again, foot } = useList(useCallback((from = 0) => admin.history(from), []));
  if (!data || error) return <Wait error={error} again={again} />;
  if (!data.rows.length) return <p className="quiet-line">Every change made in this panel is listed here. There are none yet.</p>;
  return <><ul className="book log">{data.rows.map((x) => <li key={x.id}><span><b>{x.action}</b><small>{x.target ? `${x.target}. ` : ""}By {x.admin || "a closed account"}, {when(x.created_at)}</small></span></li>)}</ul>{foot}</>;
}
