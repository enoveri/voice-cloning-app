"use client";
import { useState, useEffect } from "react";
import { casting } from "@/lib/cloud";
import { useStudio } from "../context";
import { Sheet } from "@/components/sheet";
import { Mic, Plus, Back, Globe } from "@/components/icons";
import Link from "next/link";
export default function Casting() {
  const { voices, say } = useStudio();
  const mine = voices.filter((v) => v.relationship === "self");
  const [{ listings, briefs }, set] = useState({ listings: [], briefs: [] }),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [tab, pick] = useState("Find talent"),
    [form, show] = useState(null),
    [q, search] = useState("");
  async function run(op = "list", args = {}) {
    wait(true);
    fail("");
    try {
      if (op !== "list") {
        await casting(op, args);
        show(null);
        if (op === "publish") pick("My listings");
        if (op === "request") pick("Briefs");
        search("");
        say(
          op === "request"
            ? "Brief sent"
            : op === "publish"
              ? "Voice listed"
              : "Saved",
        );
      }
      set(await casting());
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run();
    if(new URLSearchParams(location.search).get("list")==="1")show({});
  }, []);
  const found = listings.filter(
    (l) =>
      (tab === "My listings" ? l.mine : true) &&
      [l.alias, l.locale, l.bio]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  function submit(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(
      form.id ? "request" : "publish",
      form.id ? { ...fields, id: form.id } : fields,
    );
  }
  return (
    <div className="production">
      <Link href="/studio/voices" className="text-btn">
        <Back />
        My voices
      </Link>
      <header className="prod-hero">
        <div>
          <h1>Voice casting</h1>
          <p>
            Find native speakers for narration or localization. Send a private
            brief and agree on scope before recording.
          </p>
        </div>
        <button
          className="btn lime"
          disabled={busy}
          onClick={() => {
            fail("");
            show({});
          }}
        >
          <Plus />
          List my voice
        </button>
      </header>
      <Link className="vv-talent" href="/studio/licensing"><Mic/><div><b>Voice licensing</b><small>License audio, review scripts and manage earnings.</small></div></Link>
      <p className="quiet-line">
        Casting profiles are private to members. A brief does not grant rights or start a payment. Open Voice licensing for approved audio.
      </p>
      <div className="mode-switch">
        {["Find talent", "My listings", "Briefs"].map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => {
              pick(t);
              search("");
            }}
          >
            {t}
            {t === "Briefs" &&
            briefs.some((b) => b.inbox && b.state === "pending")
              ? " (" +
                briefs.filter((b) => b.inbox && b.state === "pending").length +
                ")"
              : ""}
          </button>
        ))}
      </div>
      {busy && !form && (
        <p role="status" className="quiet-line">
          Updating casting…
        </p>
      )}
      {error && !form && (
        <p className="note">
          {error}{" "}
          <button className="text-btn" onClick={() => run()}>
            Refresh
          </button>
        </p>
      )}
      {tab !== "Briefs" ? (
        <>
          <input
            aria-label="Search talent"
            placeholder="Search by language, accent or style"
            type="search"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="vv-cast">
            {found.map((l) => (
              <article key={l.id}>
                <Mic />
                <h2>{l.alias}</h2>
                <small>{l.locale}</small>
                <p>{l.bio}</p>
                <b>From ${l.rate} per project</b>
                {l.mine&&<Link className="btn small" href="/studio/licensing">Manage licences</Link>}
                {l.mine ? (
                  <button
                    className="btn plain small"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Remove this listing, its briefs and stop new licence sales? Active licences remain valid.",
                        )
                      )
                        run("remove", { id: l.id });
                    }}
                  >
                    Remove listing
                  </button>
                ) : (
                  <button
                    disabled={busy}
                    className="btn small"
                    onClick={() => {
                      fail("");
                      show(l);
                    }}
                  >
                    Send a brief
                  </button>
                )}
              </article>
            ))}
          </div>
          {!found.length && !busy && (
            <div className="prod-empty">
              <Globe />
              <p>
                {listings.length
                  ? "No matching listings yet."
                  : "No speakers have opted in yet."}
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="vv-cast">
            {briefs.map((b) => (
              <article key={b.id}>
                <small>
                  {b.inbox ? "Received for" : "Sent to"} {b.alias}
                </small>
                <b>
                  ${b.budget} · {b.state}
                </b>
                <p>{b.details}</p>
                {b.inbox && b.state === "pending" && (
                  <>
                    <button
                      disabled={busy}
                      className="btn small"
                      onClick={() => run("interested", { id: b.id })}
                    >
                      Interested
                    </button>
                    <button
                      disabled={busy}
                      className="btn small plain"
                      onClick={() => run("declined", { id: b.id })}
                    >
                      Decline
                    </button>
                  </>
                )}
                {!b.inbox && ["pending", "interested"].includes(b.state) && (
                  <button
                    disabled={busy}
                    className="btn small plain"
                    onClick={() => run("withdraw", { id: b.id })}
                  >
                    Withdraw
                  </button>
                )}
              </article>
            ))}
          </div>
          {!briefs.length && !busy && (
            <p className="prod-empty">
              Your incoming and outgoing briefs will appear here.
            </p>
          )}
          <button className="text-btn" disabled={busy} onClick={() => run()}>
            Refresh briefs
          </button>
        </>
      )}
      {form && (
        <Sheet
          open
          title={form.id ? "Brief for " + form.alias : "List my voice"}
          onClose={() => {
            if (!busy) {
              show(null);
              fail("");
            }
          }}
        >
          {!form.id && !mine.length ? (
            <div className="script-form">
              <p>Only a recording marked as your own can be listed.</p>
              <Link className="btn" href="/studio/voices?add=1">
                Record my voice
              </Link>
            </div>
          ) : (
            <form className="script-form" onSubmit={submit}>
              {form.id ? (
                <>
                  <label>
                    Scope, intended usage, dates and a business contact
                    <textarea
                      name="details"
                      minLength={12}
                      maxLength={1000}
                      required
                    />
                  </label>
                  <p>
                    Only the listing owner can read your brief with you. Share
                    contact details only if you agree to be contacted.
                  </p>
                  <label>
                    Budget in USD
                    <input
                      type="number"
                      min="1"
                      max="1000000"
                      required
                      name="budget"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    My recording
                    <select name="id">
                      {mine.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Display name
                    <input required minLength={2} maxLength={50} name="alias" />
                  </label>
                  <label>
                    Languages and accents
                    <input
                      required
                      minLength={2}
                      maxLength={60}
                      name="locale"
                      placeholder="Luganda, Ugandan English"
                    />
                  </label>
                  <label>
                    Narration style and experience
                    <textarea
                      minLength={10}
                      maxLength={360}
                      required
                      name="bio"
                    />
                  </label>
                  <label>
                    Starting rate per project in USD
                    <input
                      name="rate"
                      required
                      type="number"
                      min="1"
                      max="100000"
                    />
                  </label>
                  <label className="vv-check">
                    <input
                      type="checkbox"
                      name="consent"
                      required
                      value="casting-v1"
                    />
                    I am 18 or older and this is my own voice. I agree to show
                    my display name, languages, description and rate to
                    signed-in members and receive briefs. My recording stays
                    private.
                  </label>
                </>
              )}
              {error && (
                <p className="note" role="alert">
                  {error}
                </p>
              )}
              <button className="btn" disabled={busy}>
                {form.id ? "Send private brief" : "Publish listing"}
              </button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
}
