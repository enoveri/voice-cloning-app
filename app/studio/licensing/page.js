"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useStudio } from "../context";
import { licensing, licenseCheckout } from "@/lib/cloud";
import {
  money,
  share,
  date,
  record,
  totals,
  states,
  kinds,
  sectors,
} from "@/lib/licensing.mjs";
import { fileName, saveFile } from "@/lib/save";
import {
  Sound,
  Shield,
  Play,
  Plus,
  Down,
  Redo,
  Next,
  Mic,
  Clock,
  Arrow,
} from "@/components/icons";
import { Sheet } from "@/components/sheet";
import {
  OfferForm,
  RequestForm,
  Review,
  Checkout,
  Listen,
  Terms,
} from "./forms";
import { mp3 } from "./audio";
import "./licensing.css";

function Offer({ o, busy, open, send, canPay }) {
  const [sample, set] = useState(""),
    [loading, work] = useState(false),
    [error, fail] = useState("");
  async function demo() {
    if (sample) return set("");
    work(true);
    fail("");
    try {
      set((await licensing("preview", { id: o.id })).audio);
    } catch (e) {
      fail(e.message);
    } finally {
      work(false);
    }
  }
  return (
    <article className="lic-card">
      <div className="lic-row">
        <i className="lic-symbol">
          <Sound />
        </i>
        <span className="lic-status">
          {o.mine && !o.enabled
            ? "Paused"
            : o.preset
              ? "Instant clip"
              : "Script approval"}
        </span>
      </div>
      <div>
        <h3>{o.alias}</h3>
        <p>
          {o.locale} · {o.language}
        </p>
      </div>
      <p>{o.bio}</p>
      <div className="lic-tags">
        <span>{o.kind}</span>
        <span>{o.sector}</span>
        <span>{o.days} days</span>
      </div>
      <p>
        {o.channels} · {o.uses} placement{o.uses === 1 ? "" : "s"}
      </p>
      {o.restrictions && <p>{o.restrictions}</p>}
      {o.preset && <blockquote>{o.preset}</blockquote>}
      <div className="lic-row foot-price">
        <b>{money(o.price)}</b>
        {o.listing && (
          <button disabled={loading} className="text-btn" onClick={demo}>
            <Play />
            {loading ? "Loading…" : sample ? "Hide sample" : "Preview"}
          </button>
        )}
      </div>
      <Listen value={sample} />
      {error && <p className="bad">{error}</p>}
      {o.mine ? (
        <>
          <small>
            {o.price ? "Your share · " + money(share(o.price)) : "Free licence"}
          </small>
          {o.listing ? (
            <button
              className="btn plain small"
              disabled={busy}
              onClick={() =>
                o.enabled ? open("pause", o) : send("resume", { id: o.id })
              }
            >
              {o.enabled ? "Pause offer" : "Resume offer"}
            </button>
          ) : (
            <small>Profile removed</small>
          )}
        </>
      ) : (
        <button
          className="btn small"
          disabled={busy || (!!o.price && !canPay)}
          onClick={() => open("request", o)}
        >
          {o.price && !canPay
            ? "Checkout offline"
            : o.preset
              ? "License this clip"
              : "Request licence"}{" "}
          <Arrow />
        </button>
      )}
    </article>
  );
}

function Order({ o, g, send, open, busy, pay, marks, canPay }) {
  const own = o.mine,
    active = g.state === "active",
    pending = g.state === "requested",
    ready = g.state === "ready";
  return (
    <article className="lic-card order-card">
      <div className="lic-row">
        <small>
          {own ? "For " + g.client : "From " + o.alias} · {date(g.created)}
        </small>
        <span className={"lic-status " + g.state}>{states[g.state]}</span>
      </div>
      <h3>{g.project}</h3>
      <p>{g.scope}</p>
      <blockquote>{g.script}</blockquote>
      <div className="lic-row">
        <b>
          {money(o.price)}
          {own && o.price > 0 ? " · " + money(g.ownerShare) + " to you" : ""}
        </b>
        {g.source && (
          <small>{g.source === "synthetic" ? "AI speech" : "Recorded"}</small>
        )}
      </div>
      {ready && (
        <p>Pay by {date(new Date(Date.parse(g.approved) + 172800000))}</p>
      )}
      {g.state === "paying" && (
        <p>
          Waiting for mobile money confirmation. Do not pay twice. Check the
          payment again after approving it on your phone.
        </p>
      )}
      {g.expires && (
        <p>
          {g.state === "expired" ? "Expired" : "Term ends"} {date(g.expires)} ·{" "}
          {g.downloads} downloads
        </p>
      )}
      {g.reason && <p>{g.reason}</p>}
      {g.state === "review" && (
        <p>
          Download access is suspended. Contact Vetella with the licence ID for
          refund review.
        </p>
      )}
      {own && g.paidOut && (
        <p>
          Payout recorded {date(g.paidOut)} · {g.payout}
        </p>
      )}
      {g.refund && <p>Refund reference · {g.refund}</p>}
      <div className="row">
        {own && pending && (
          <button
            className="btn small"
            disabled={busy}
            onClick={() => open("review", o, g)}
          >
            Review & deliver
          </button>
        )}
        {!own && ready && (
          <button
            className="btn small lime"
            disabled={busy || !canPay}
            onClick={() => open("checkout", o, g)}
          >
            {canPay ? "Pay " + money(o.price) : "Checkout offline"}
          </button>
        )}
        {(pending || ready) && (
          <button
            className="btn small plain"
            disabled={busy}
            onClick={() => open(own ? "decline" : "withdraw", o, g)}
          >
            {own ? "Decline" : "Withdraw"}
          </button>
        )}
        {!own && g.state === "paying" && (
          <button
            className="btn small"
            disabled={busy}
            onClick={() => pay("check", g.id)}
          >
            Check payment
          </button>
        )}
        {active && !own && (
          <button
            className="btn small"
            disabled={busy}
            onClick={() => send("download", { id: g.id }, g.project)}
          >
            <Down />
            Download MP3
          </button>
        )}
        {active && (
          <button
            className="btn small plain"
            onClick={() =>
              saveFile(
                new Blob([record(o, g)], { type: "text/plain" }),
                "licence-" + g.id + ".txt",
              )
            }
          >
            Save licence
          </button>
        )}
      </div>
      <details>
        <summary>
          Licence details · {marks.length}/{o.uses} placements
        </summary>
        <Terms o={o} />
        <small>Licence ID · {g.id}</small>
        <p>Buyer · {g.client}</p>
        {g.approved && <p>Approved {date(g.approved)}</p>}
        {g.paid && <p>Payment verified {date(g.paid)}</p>}
        {g.lastDownload && <p>Last download {date(g.lastDownload)}</p>}
        {marks.map((m) => (
          <p key={m.label}>
            {m.label} · {date(m.at)}
          </p>
        ))}
        {active && (
          <button
            className="text-btn"
            disabled={busy}
            onClick={() => open(own ? "revoke" : "dispute", o, g)}
          >
            {own ? "Suspend licence" : "Report a problem and suspend"}
          </button>
        )}
      </details>
      {active &&
        !own &&
        (marks.length < o.uses ? (
          <button className="text-btn" onClick={() => open("place", o, g)}>
            <Plus />
            Register a placement
          </button>
        ) : (
          <small>All placements registered</small>
        ))}
    </article>
  );
}

const titles = {
  publish: "License my voice",
  request: "Request a licence",
  review: "Review script",
  checkout: "Mobile money checkout",
  place: "Register a placement",
  decline: "Decline request",
  withdraw: "Withdraw request",
  pause: "Pause this offer",
  dispute: "Report a problem",
  revoke: "Suspend licence",
  payout: "Record a completed payout",
  refund: "Record a completed refund",
};

function Confirm({ op, o, g, busy, send }) {
  const reason = ["revoke", "dispute"].includes(op),
    finance = ["payout", "refund"].includes(op);
  return (
    <form
      className="lic-form"
      onSubmit={(e) => {
        e.preventDefault();
        send(op, {
          id: g?.id || o.id,
          ...Object.fromEntries(new FormData(e.currentTarget)),
        });
      }}
    >
      {reason ? (
        <>
          <p>
            This stops new downloads and use. Previously downloaded files cannot
            be recalled. Paid orders go to manual refund review.
          </p>
          <label>
            Reason shared with the other party
            <textarea name="reason" required minLength={5} maxLength={300} />
          </label>
        </>
      ) : finance ? (
        <>
          <p>
            Only record a completed external transfer. This action does not move
            money. Verify the recipient and{" "}
            {money(op === "payout" ? g.ownerShare : g.amount)} first.
          </p>
          <label>
            Verified transaction reference
            <input required name="reference" minLength={6} maxLength={100} />
          </label>
        </>
      ) : op === "place" ? (
        <>
          <p>
            Register each distinct publication or ad before use. Registrations
            count toward your licence limit.
          </p>
          <label>
            Publication name or URL
            <input name="label" required minLength={3} maxLength={160} />
          </label>
        </>
      ) : (
        <p>
          {op === "pause"
            ? "This closes unpaid requests and stops new orders. Payments already started and active licences are unaffected."
            : "This will close the request for both parties."}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {titles[op]}
      </button>
    </form>
  );
}

export default function Licensing() {
  const { isAdmin, say } = useStudio(),
    [tab, pick] = useState("Discover"),
    [query, search] = useState(""),
    [kind, filter] = useState(""),
    [sector, industry] = useState("");
  const [{ offers, orders, sources, placements }, set] = useState({
      offers: [],
      orders: [],
      sources: [],
      placements: [],
    }),
    [finance, admin] = useState([]),
    [busy, work] = useState(true),
    [error, fail] = useState(""),
    [modal, show] = useState(null),
    [canPay, enable] = useState(false);
  const locked = useRef(false);
  async function refresh() {
    const [data, status] = await Promise.all([
      licensing(),
      licenseCheckout("status").catch(() => null),
    ]);
    set(data);
    enable(!!status?.configured);
    if (isAdmin) admin(await licensing("admin"));
  }
  async function job(action) {
    if (locked.current) return;
    locked.current = true;
    work(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail(e.message || "Could not finish. Refresh and retry.");
    } finally {
      locked.current = false;
      work(false);
    }
  }
  const reload = () => job(refresh);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("view") === "Purchases")
      pick("Purchases");
    reload();
  }, [isAdmin]);
  function open(op, o, g) {
    fail("");
    show({ op, o, g });
  }
  function send(op, args, title) {
    return job(async () => {
      const r = await licensing(op, args);
      if (op === "download") saveFile(mp3(r.audio), fileName(title, "mp3"));
      show(null);
      say(
        {
          publish: "Offer published",
          request: "Request saved",
          approve: "Audio approved",
          download: "Download started",
          place: "Placement registered",
        }[op] || "Saved",
      );
      if (op === "request") pick("Purchases");
      if (op === "publish") pick("My offers");
      await refresh();
    });
  }
  function pay(action, id, phone) {
    return job(async () => {
      let result;
      try {
        result = await licenseCheckout(action, id, phone);
      } catch (e) {
        show(null);
        await refresh();
        throw e;
      }
      show(null);
      say(
        result.status === "paid"
          ? "Payment verified"
          : result.status === "failed"
            ? "Payment failed"
            : "Waiting for mobile money confirmation",
      );
      await refresh();
    });
  }
  const mine = offers.filter((o) => o.mine),
    byId = new Map(offers.map((o) => [o.id, o])),
    sales = orders.filter((g) => byId.get(g.offer)?.mine),
    inbox = sales.filter((g) => g.state === "requested").length;
  // Check pending mobile money receipts while the buyer is here. Never restart a collection.
  const waiting = orders
    .filter((g) => g.state === "paying" && !byId.get(g.offer)?.mine)
    .map((g) => g.id)
    .join(",");
  useEffect(() => {
    if (!waiting || !canPay) return;
    let closed = false,
      timer,
      attempts = 0;
    const ids = waiting.split(",");
    async function check() {
      if (!document.hidden && !locked.current) {
        const id = ids[attempts++ % ids.length];
        try {
          const r = await licenseCheckout("check", id);
          if (
            !closed &&
            !locked.current &&
            ["paid", "failed"].includes(r.status)
          ) {
            say(r.status === "paid" ? "Payment verified" : "Payment failed");
            await job(refresh);
          }
        } catch {
          /* The manual check remains available after a network failure. */
        }
      }
      if (!closed && attempts < 12) timer = setTimeout(check, 9000);
    }
    timer = setTimeout(check, 8000);
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [waiting, canPay, isAdmin]);
  const shown =
    tab === "Discover"
      ? offers.filter(
          (o) =>
            !o.mine &&
            o.enabled &&
            o.listing &&
            (!kind || kind === o.kind) &&
            (!sector || sector === o.sector) &&
            [o.alias, o.locale, o.language, o.bio]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
        )
      : mine;
  const rows =
    tab === "Purchases"
      ? orders.filter((g) => !byId.get(g.offer)?.mine)
      : sales;
  const cash = totals(sales);
  return (
    <div className="production lic">
      <div className="lic-row">
        <Link href="/studio/casting" className="text-btn">
          <Mic /> Voice casting
        </Link>
        <Link href="/studio/business" className="text-btn">Business studio <Arrow/></Link>
        <button className="text-btn" disabled={busy} onClick={reload}>
          <Redo />
          {busy ? "Updating…" : "Refresh"}
        </button>
      </div>
      <header className="prod-hero">
        <div>
          <p className="prod-kicker">Voice marketplace</p>
          <h1>Voice licensing</h1>
          <p>
            Buy a finished clip or commission a script. Voice owners keep their
            original recordings private.
          </p>
        </div>
        <button
          className="btn lime"
          disabled={busy}
          onClick={() => open("publish")}
        >
          <Plus />
          License my voice
        </button>
      </header>
      <nav className="lic-nav" aria-label="Licensing">
        {[
          "Discover",
          "My offers",
          "Requests",
          "Purchases",
          "Earnings",
          ...(isAdmin ? ["Settlement"] : []),
        ].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              pick(t);
              fail("");
            }}
          >
            {t}
            {t === "Requests" && inbox > 0 ? " (" + inbox + ")" : ""}
          </button>
        ))}
      </nav>
      {error && !modal && (
        <p role="alert" className="note">
          {error}
        </p>
      )}
      {tab === "Discover" && (
        <div className="lic-search">
          <input
            type="search"
            aria-label="Search voices"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Language, accent or name"
          />
          <select
            aria-label="Usage"
            value={kind}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Any usage</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="Industry"
            value={sector}
            onChange={(e) => industry(e.target.value)}
          >
            <option value="">All sectors</option>
            {sectors.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      )}
      {["Discover", "My offers"].includes(tab) && (
        <>
          {shown.length ? (
            <div className="lic-grid">
              {shown.map((o) => (
                <Offer key={o.id} {...{ o, busy, open, send, canPay }} />
              ))}
            </div>
          ) : (
            !busy &&
            !error && (
              <div className="prod-empty">
                <Sound />
                <h2>
                  {tab === "My offers"
                    ? "Set your first licence"
                    : query || sector || kind
                      ? "No matching voices"
                      : "No offers from other speakers yet"}
                </h2>
                <p>
                  {tab === "My offers"
                    ? "Choose the permitted uses, price and approval process."
                    : "Only speakers who choose to license their voices appear here."}
                </p>
                {tab === "My offers" ? (
                  <button className="btn small" onClick={() => open("publish")}>
                    Create offer
                  </button>
                ) : (
                  <Link className="btn plain small" href="/studio/casting">
                    Browse casting profiles <Next />
                  </Link>
                )}
              </div>
            )
          )}
        </>
      )}
      {tab === "Earnings" && (
        <>
          <div className="lic-stats">
            {[
              ["Awaiting payout", cash.due],
              ["Paid out", cash.paid],
              ["Under review", cash.review],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <b>UGX {value.toLocaleString("en-US")}</b>
              </div>
            ))}
          </div>
          <p className="quiet-line">
            You earn 70% of verified sales. Vetella retains 30%. Our team
            verifies your payout details separately by account email and records
            completed transfers. Reviews may include a previous payout.
          </p>
        </>
      )}
      {["Purchases", "Requests", "Earnings"].includes(tab) && (
        <div className="lic-grid">
          {rows
            .filter((g) => tab !== "Earnings" || g.paid)
            .map((g) => (
              <Order
                key={g.id}
                {...{
                  o: byId.get(g.offer),
                  g,
                  busy,
                  send,
                  pay,
                  open,
                  canPay,
                  marks: placements.filter((p) => p.order === g.id),
                }}
              />
            ))}
          {!busy &&
            !error &&
            !rows.some((g) => tab !== "Earnings" || g.paid) && (
              <div className="prod-empty">
                <Clock />
                <h2>
                  {tab === "Earnings"
                    ? "No verified sales yet"
                    : tab === "Requests"
                      ? "No client requests yet"
                      : "No purchases yet"}
                </h2>
                <button
                  className="text-btn"
                  onClick={() =>
                    pick(tab === "Purchases" ? "Discover" : "My offers")
                  }
                >
                  {tab === "Purchases" ? "Discover voices" : "Manage offers"}{" "}
                  <Arrow />
                </button>
              </div>
            )}
        </div>
      )}
      {isAdmin && tab === "Settlement" && (
        <div className="lic-grid">
          {!finance.length && <p>No pending or settled payments.</p>}
          {finance.map((g) => (
            <article className="lic-card" key={g.id}>
              <h3>
                {g.alias} · {money(g.amount)}
              </h3>
              <small>{g.id}</small>
              <p>
                {states[g.state]} · {g.reference || "Awaiting confirmation"}
              </p>
              <p>
                Owner · {g.owner || "Account closed"} · {money(g.ownerShare)}
              </p>
              <p>Client · {g.buyer || "Account closed"}</p>
              {g.reason && <p>{g.reason}</p>}
              {g.payout && <p>Paid out · {g.payout}</p>}
              {g.refund && <p>Refunded · {g.refund}</p>}
              {g.state === "paying" && (
                <button
                  className="btn small"
                  disabled={busy}
                  onClick={() => pay("check", g.id)}
                >
                  Check payment
                </button>
              )}
              {g.state === "active" && !g.payout && (
                <button
                  className="btn small"
                  onClick={() => open("payout", null, g)}
                >
                  Record payout
                </button>
              )}
              {g.state === "review" && (
                <button
                  className="btn small"
                  onClick={() => open("refund", null, g)}
                >
                  Record refund
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      <footer className="lic-end">
        <Shield />{" "}
        <span>
          Only approved audio is delivered.{" "}
          <Link href="/terms#licensing">Read licensing terms</Link> ·{" "}
          <a href="https://vetelladata.com/contact">Get support</a>
        </span>
      </footer>
      {modal && (
        <Sheet
          wide
          open
          title={titles[modal.op]}
          onClose={() => {
            if (!busy) {
              show(null);
              fail("");
            }
          }}
        >
          <div className="lic-dialog">
            {modal.op === "publish" ? (
              <OfferForm {...{ sources, busy, send }} />
            ) : modal.op === "request" ? (
              <RequestForm {...{ ...modal, busy, send }} />
            ) : modal.op === "review" ? (
              <Review {...{ ...modal, busy, send }} />
            ) : modal.op === "checkout" ? (
              <Checkout {...{ ...modal, busy, pay }} />
            ) : (
              <Confirm {...{ ...modal, busy, send }} />
            )}
            {busy && <p role="status">Saving…</p>}
            {error && (
              <p role="alert" className="note">
                {error}
              </p>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
