"use client";
import { use, useEffect, useState } from "react";
import { portal } from "@/lib/cloud";
import "./brief.css";
export default function Brief({ params }) {
  const { id } = use(params);
  const [org, set] = useState(null),
    [error, fail] = useState(""),
    [sent, done] = useState(false),
    [busy, wait] = useState(false);
  useEffect(() => {
    portal(id)
      .then((r) => (r ? set(r) : fail("This form is no longer available.")))
      .catch(() => fail("This form could not be opened."));
  }, [id]);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    fail("");
    try {
      const answer = await portal(
        id,
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      if (!answer?.accepted) throw Error("This form is closed.");
      done(true);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main
      className="client-brief"
      style={{ "--accent": org?.color || "#ff8656" }}
    >
      <section>
        {!org ? (
          <p>{error || "Opening brief…"}</p>
        ) : (
          <>
            <header>
              <b>{org.company}</b>
              <i />
            </header>
            {sent ? (
              <>
                <h1>Brief received</h1>
                <p>
                  Thank you. Your project details have been sent to{" "}
                  {org.company}.
                </p>
              </>
            ) : (
              <>
                <h1>Start a project</h1>
                <p>{org.intro}</p>
                <form onSubmit={submit}>
                  <label>
                    Your name or company
                    <input
                      name="client"
                      autoComplete="name"
                      required
                      minLength="2"
                      maxLength="90"
                    />
                  </label>
                  <label>
                    Work email
                    <input
                      type="email"
                      name="email"
                      required
                      maxLength="160"
                      autoComplete="email"
                    />
                  </label>
                  <label>
                    Project brief
                    <textarea
                      rows={5}
                      name="scope"
                      required
                      minLength="15"
                      maxLength="1600"
                      placeholder="Language, audience, deliverables and timing"
                    />
                  </label>
                  <small>
                    Independent agency form. Leave out confidential information,
                    passwords and payment details.
                  </small>
                  <label className="accept">
                    <input
                      type="checkbox"
                      required
                      name="consent"
                      value="contact"
                    />
                    I agree to share my brief and contact details with{" "}
                    {org.company} for follow-up.
                  </label>
                  {error && <p role="alert">{error}</p>}
                  <button className="btn" disabled={busy}>
                    {busy ? "Sending…" : "Send brief"}
                  </button>
                  <a href="/privacy" target="_blank" rel="noreferrer">
                    Privacy
                  </a>
                </form>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
