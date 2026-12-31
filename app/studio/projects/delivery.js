"use client";
import { useState, useEffect } from "react";
import { Sheet } from "@/components/sheet";
import { deliveryKey } from "@/lib/cloud";
import Link from "next/link";

export default function Delivery({ project, plan, close }) {
  const [data, set] = useState({}),
    [busy, wait] = useState(true),
    [error, fail] = useState("");
  const [copied, mark] = useState(false);
  async function run(op) {
    mark(false);
    if (
      op === "issue" &&
      !confirm(
        "Anyone with this key can read the latest script, including future edits. Replace any existing key?",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      set(await deliveryKey(project.id, op));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run("status");
  }, []);
  return (
    <Sheet open title="Project API" onClose={close}>
      <div className="script-form">
        <b>{project.title}</b>
        <p>
          Read the latest saved scene text, language, pauses and revision from
          your own server. No recordings or voice identifiers are included.
        </p>
        <code className="vv-code">
          {
            "GET https://voice.vetelladata.com/api/v1/project\nAuthorization: Bearer YOUR_PROJECT_KEY"
          }
        </code>
        <p>
          Business plan · 1,000 reads per project per 24 hours. Keys expire in
          30 days. Keep keys out of websites and client apps.
        </p>
        {data.expires && (
          <p>
            Expires {new Date(data.expires).toLocaleString()} · {data.calls}{" "}
            reads this period
          </p>
        )}
        {data.key && (
          <label>
            Copy now. This key is shown once.
            <input
              readOnly
              value={data.key}
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        {data.key && (
          <button
            className="btn plain"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(data.key);
                mark(true);
              } catch {
                fail("Select and copy the key above.");
              }
            }}
          >
            {copied ? "Copied" : "Copy key"}
          </button>
        )}
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
        {plan.id === "business" ? (
          <button className="btn" disabled={busy} onClick={() => run("issue")}>
            {data.expires ? "Replace key" : "Create read-only key"}
          </button>
        ) : (
          <Link className="btn plain" href="/studio/account?plan=1">
            View plans
          </Link>
        )}
        {data.expires && (
          <button
            className="btn danger"
            disabled={busy}
            onClick={() => run("revoke")}
          >
            Revoke key
          </button>
        )}
      </div>
    </Sheet>
  );
}
