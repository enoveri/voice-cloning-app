"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useStudio } from "../context";
import { business } from "@/lib/cloud";
import { usd } from "@/lib/business.mjs";
import { date } from "@/lib/licensing.mjs";
import {
  Plus,
  Redo,
  Shield,
  Sound,
  Pair,
  File,
  Arrow,
  Mic,
  Globe,
  Next,
} from "@/components/icons";
import { Sheet } from "@/components/sheet";
import Batch from "./batch";
import Developers, { CopyButton } from "./developers";
import Orders from "./orders";
import { Fields, titles } from "./fields";
import "./business.css";
const panels = [
  ["Overview", Globe, "Your business activity"],
  ["Brand voices", Mic, "Manage licensed audio and usage rights"],
  ["Batch", Sound, "Render up to 200 scripts into a ZIP"],
  ["Developers", File, "Issue keys and track API usage"],
  ["Datasets", Shield, "Source speech with explicit permission"],
  ["Agency", Pair, "Collect client briefs on a branded page"],
  ["Orders", File, "Manage quotes, purchase orders and delivery"],
];
export default function Business() {
  const { isAdmin, voices, say } = useStudio();
  const [data, load] = useState(null),
    [tab, select] = useState("Overview"),
    [modal, show] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [rendering, lock] = useState(false),
    [search, find] = useState("");
  const active = useRef(false);
  async function refresh() {
    try {
      load(await business());
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    const view = new URLSearchParams(location.search).get("view");
    if (panels.some(([t]) => t === view)) select(view);
    refresh();
  }, []);
  function navigate(view) {
    if (rendering) return;
    fail("");
    select(view);
    window.history.replaceState(
      null,
      "",
      "/studio/business?view=" + encodeURIComponent(view),
    );
  }
  function open(op, item = null, service = null) {
    fail("");
    if (!data.org && ["request", "key"].includes(op))
      show({ op: "profile", after: { op, item, service } });
    else show({ op, item, service });
  }
  const { op, item, after } = modal || {};
  async function save(e) {
    e.preventDefault();
    if (active.current) return;
    const a = Object.fromEntries(new FormData(e.currentTarget));
    if (item && op !== "key") a.id = item.id;
    if (!a.id) delete a.id;
    if (op === "offer" || op === "authorise") a.consent = "data-v1";
    if (op === "request") {
      if (item) a.service = "Speech dataset";
      else a.purpose = "Services";
    }
    if (op === "paid") {
      a.receipt = a.paid;
      delete a.paid;
    }
    if (op === "accept") {
      a.usd = item.usd;
      a.version = "business-v1";
    }
    fail("");
    wait(true);
    active.current = true;
    try {
      const result = await business(op, a);
      if (after) load(await business());
      show(result.token ? { op: "token", token: result.token } : after || null);
      if (op === "request") navigate("Orders");
      if (op === "offer") navigate("Datasets");
      if (!result.token) say(op === "request" ? "Request submitted" : "Saved");
      if (!after) await refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
      active.current = false;
    }
  }
  function close() {
    if (!busy) {
      show(null);
      fail("");
    }
  }
  const { org, leads, keys, jobs, brands, deals, catalog } = data || {};
  const url =
    org && typeof window !== "undefined"
      ? location.origin + "/brief/" + org.id
      : "";
  return (
    <div className="biz">
      <div className="biz-row">
        <button
          className="text-btn"
          disabled={!data || rendering}
          onClick={() => open("profile")}
        >
          <Globe />
          {org?.company || "Business profile"}
        </button>
        <button
          className="text-btn"
          disabled={busy || rendering}
          onClick={() => {
            fail("");
            refresh();
          }}
        >
          <Redo />
          Refresh
        </button>
      </div>
      <header className={"biz-top" + (tab === "Overview" ? "" : " brief")}>
        <div>
          <small>VETELLA VOICE / BUSINESS</small>
          <h1>{tab === "Overview" ? "Business studio" : tab}</h1>
          {tab === "Overview" && (
            <p>
              Manage your brand’s sound, client requests and production orders.
            </p>
          )}
        </div>
        <button
          className="btn lime"
          disabled={!data || rendering}
          onClick={() => open("request")}
        >
          <Plus />
          Request quote
        </button>
      </header>
      <nav className="biz-tabs" aria-label="Business">
        {panels.map(([name]) => (
          <button
            disabled={rendering}
            aria-current={tab === name ? "page" : undefined}
            key={name}
            onClick={() => navigate(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {!modal && error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Opening business studio…</p>}
      {data && (
        <>
          {tab === "Overview" && (
            <>
              <div className="biz-metrics">
                {[
                  [
                    "Licensed voices",
                    new Set(brands.map((b) => b.alias)).size,
                    "Brand voices",
                  ],
                  [
                    "Queued jobs",
                    jobs.filter((j) => !j.finished).length,
                    "Batch",
                  ],
                  [
                    "API calls today",
                    keys.reduce((n, k) => n + k.today, 0),
                    "Developers",
                  ],
                  [
                    "Invoices due",
                    usd(
                      deals
                        .filter((d) => d.mine && d.state === "ordered")
                        .reduce((n, d) => n + d.usd, 0),
                    ),
                    "Orders",
                  ],
                ].map(([label, value, page]) => (
                  <button key={label} onClick={() => navigate(page)}>
                    <small>{label}</small>
                    <b>{value}</b>
                  </button>
                ))}
              </div>
              {!org && (
                <button className="biz-start" onClick={() => open("profile")}>
                  <Pair />
                  <span>
                    <strong>Set up your company</strong>
                    <small>
                      Create a business profile to request quotes, publish an
                      agency page and connect your software.
                    </small>
                  </span>
                  <Arrow />
                </button>
              )}
              <h2>Tools for your team</h2>
              <div className="biz-tools">
                {panels.slice(1).map(([name, Icon, description]) => (
                  <button key={name} onClick={() => navigate(name)}>
                    <i>
                      <Icon />
                    </i>
                    <Next />
                    <h3>{name}</h3>
                    <p>{description}</p>
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === "Agency" && (
            <div className="biz-grid">
              <section className="biz-card">
                <small>CLIENT PORTAL</small>
                <h2>Your branded brief form</h2>
                {org && (
                  <div
                    className="biz-info"
                    style={{ borderLeft: "6px solid " + org.color }}
                  >
                    <b>{org.company}</b>
                    <p>{org.intro}</p>
                  </div>
                )}
                {org?.live ? (
                  <>
                    <a target="_blank" rel="noreferrer" href={url}>
                      {url}
                    </a>
                    <CopyButton value={url} />
                  </>
                ) : (
                  <p>
                    Private until published. Your clients will see your company
                    name, colour and introduction without a studio login.
                  </p>
                )}
                <button className="btn small" onClick={() => open("profile")}>
                  {org ? "Edit profile and visibility" : "Set up agency"}
                </button>
              </section>
              <section className="biz-card">
                <h2>Client briefs · {leads.length}</h2>
                {!leads.length && (
                  <p>
                    New inquiries will appear here. Refresh to check for
                    updates.
                  </p>
                )}
                {leads.map((l) => (
                  <article key={l.id}>
                    <h3>{l.client}</h3>
                    <small>
                      {date(l.created)} · {l.email}
                    </small>
                    <p>{l.scope}</p>
                    <button
                      className="text-btn"
                      onClick={() => open("forget", l)}
                    >
                      Delete inquiry
                    </button>
                  </article>
                ))}
              </section>
            </div>
          )}
          {tab === "Brand voices" && (
            <>
              <div className="biz-row">
                <h2>Commercial licences</h2>
                <Link className="btn small" href="/studio/licensing">
                  Find voices <Arrow />
                </Link>
              </div>
              <div className="biz-grid">
                {brands.map((b) => (
                  <div className="biz-card" key={b.id}>
                    <span className="biz-tag">
                      {b.kind} · {b.language}
                    </span>
                    <h3>
                      {b.alias} · {b.project}
                    </h3>
                    <p>
                      {b.client} · {b.channels}
                    </p>
                    <p>{b.restrictions}</p>
                    <div className="biz-info">{b.script}</div>
                    <p>
                      {b.registered}/{b.uses} placements · {b.downloads}{" "}
                      downloads
                    </p>
                    <small>Until {date(b.expires)}</small>
                    {b.registered > 0 ? (
                      <button
                        className="btn small"
                        onClick={() => open("key", b)}
                      >
                        Create clip key
                      </button>
                    ) : (
                      <Link
                        className="btn small"
                        href="/studio/licensing?view=Purchases"
                      >
                        Register placement
                      </Link>
                    )}
                  </div>
                ))}
              </div>
              {!brands.length && (
                <div className="biz-card">
                  <h3>Your commercial voice library</h3>
                  <p>
                    License a commercial clip, register where it will play and
                    generate a secure delivery key. For a consistent identity
                    across campaigns, request a brand voice quote.
                  </p>
                  <button className="btn small" onClick={() => open("request")}>
                    Commission a brand voice
                  </button>
                </div>
              )}
            </>
          )}
          {tab === "Batch" && (
            <Batch jobs={jobs} refresh={refresh} onBusy={lock} />
          )}
          {tab === "Developers" && <Developers {...{ data, open, navigate }} />}
          {tab === "Orders" && (
            <Orders {...{ deals, catalog, admin: isAdmin, open, refresh }} />
          )}
          {tab === "Datasets" && (
            <>
              <div className="biz-row">
                <input
                  type="search"
                  aria-label="Search datasets"
                  placeholder="Search language or collection"
                  value={search}
                  onChange={(e) => find(e.target.value)}
                />
                {voices.some(
                  (v) =>
                    v.relationship === "self" && v.consent_method === "spoken",
                ) ? (
                  <button className="btn small" onClick={() => open("offer")}>
                    List my dataset
                  </button>
                ) : (
                  <Link className="btn small" href="/studio/voices?add=1">
                    Record my voice to list data
                  </Link>
                )}
              </div>
              <p>
                Browse separately licensed single-speaker collections. Every
                project requires the speaker’s approval. Listed fees exclude
                production and service costs.
              </p>
              <div className="biz-grid">
                {catalog
                  .filter(
                    (c) =>
                      (c.live || c.mine) &&
                      [c.title, c.language, c.details]
                        .join(" ")
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                  )
                  .map((c) => (
                    <article className="biz-card" key={c.id}>
                      <span className="biz-tag">
                        {c.live
                          ? c.training
                            ? "Evaluation or ASR training"
                            : "Evaluation only"
                          : "Retired"}
                      </span>
                      <h3>{c.title}</h3>
                      <p>
                        {c.language} · {c.minutes} min
                      </p>
                      <p>{c.details}</p>
                      <b>Speaker fee · {usd(c.price)} USD</b>
                      {c.live && (
                        <button
                          className="btn small"
                          onClick={() => open(c.mine ? "retire" : "request", c)}
                        >
                          {c.mine
                            ? "Retire listing"
                            : "Request permission & quote"}
                        </button>
                      )}
                    </article>
                  ))}
                <div className="biz-card">
                  <h3>Need a custom collection?</h3>
                  <p>
                    Tell us the accents, formats, intended use and target hours.
                    Each new speaker must agree separately before data can be
                    supplied.
                  </p>
                  <button
                    className="btn plain small"
                    onClick={() => open("request", null, "Custom collection")}
                  >
                    Request a managed project
                  </button>
                </div>
              </div>
            </>
          )}
          <small>
            USD invoicing for business orders ·{" "}
            <a href="/terms#business" target="_blank" rel="noreferrer">
              Business terms
            </a>{" "}
            · <a href="https://vetelladata.com/contact">Support</a>
          </small>
          <Sheet
            open={!!modal}
            title={titles[op] || "Save your key"}
            onClose={close}
          >
            {modal &&
              (op === "token" ? (
                <div className="biz-stack">
                  <p>
                    This key is shown once. Store it securely and keep it off
                    public websites.
                  </p>
                  <code>{modal.token}</code>
                  <CopyButton value={modal.token} />
                  <button className="btn" onClick={close}>
                    Done
                  </button>
                </div>
              ) : (
                <form className="biz-stack" key={op} onSubmit={save}>
                  {after && (
                    <p>First, set up the organisation making this request.</p>
                  )}
                  <Fields
                    service={modal.service}
                    {...{ op, item, org, brands, voices }}
                  />
                  {error && (
                    <p role="alert" className="bad">
                      {error}
                    </p>
                  )}
                  <button className="btn lime" disabled={busy}>
                    {busy
                      ? "Saving…"
                      : op === "profile"
                        ? after
                          ? "Save and continue"
                          : "Save profile"
                        : titles[op]}
                  </button>
                </form>
              ))}
          </Sheet>
        </>
      )}
    </div>
  );
}
