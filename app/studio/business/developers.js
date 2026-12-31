import { useState } from "react";
import { date } from "@/lib/licensing.mjs";
import { Copy } from "@/components/icons";
import { useStudio } from "../context";
export function CopyButton({ value }) {
  const { say } = useStudio();
  return (
    <button
      className="btn small plain"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          say("Copied");
        } catch {
          say("Select the text and copy it manually.");
        }
      }}
    >
      <Copy />
      Copy
    </button>
  );
}
const base = "https://voice.vetelladata.com/api/v1/voice",
  auth = '-H "Authorization: Bearer $VOICE_KEY"';
const examples = {
  "Send script":
    "curl " +
    auth +
    " " +
    base +
    " -H 'Content-Type: application/json' -d '" +
    JSON.stringify({ script: "Welcome to our service." }) +
    "'",
  "Get result": "curl " + auth + ' "' + base + '?id=$JOB_ID" -i',
  "Fetch clip": "curl --fail " + auth + " " + base + " -o clip.mp3",
};
export default function Developers({ data, open, navigate }) {
  const [example, pick] = useState("Send script");
  return (
    <div className="biz-grid">
      <div className="biz-stack">
        <div className="biz-row">
          <h2>Access keys</h2>
          <button className="btn small" onClick={() => open("key")}>
            Create key
          </button>
        </div>
        {!data.keys.length && (
          <div className="biz-card">
            <h3>Connect your product</h3>
            <p>
              Create a separate key for each client or integration. Never put
              keys in public code. Revocation deletes associated jobs.
            </p>
          </div>
        )}
        {data.keys.map((k) => (
          <div className="biz-card" key={k.id}>
            <div className="biz-row">
              <h3>{k.label}</h3>
              <span className="biz-tag">
                {Date.parse(k.expires) <= Date.now()
                  ? "Expired"
                  : k.purchase
                    ? data.brands.some((b) => b.id === k.purchase)
                      ? "Licensed clip"
                      : "Clip unavailable"
                    : "Script queue"}
              </span>
            </div>
            {k.purchase && (
              <small>
                {data.brands.find((b) => b.id === k.purchase)?.project} ·{" "}
                {k.purchase}
              </small>
            )}
            <p>
              {k.today} / 1,000 calls today · {k.total} total
            </p>
            <progress value={k.today} max="1000" />
            <small>
              Expires {date(k.expires)} · Last used {date(k.last_used)}
            </small>
            <button className="text-btn" onClick={() => open("revoke", k)}>
              Revoke key
            </button>
          </div>
        ))}
        {data.jobs.length > 0 && (
          <section className="biz-card">
            <h3>Job history</h3>
            <button className="btn small" onClick={() => navigate("Batch")}>
              Review in Batch
            </button>
            {data.jobs.map((j) => (
              <article key={j.id}>
                <b>
                  {j.label} · {j.finished ? j.narrator : "Waiting"}
                </b>
                <p>{j.script}</p>
                <small>{j.id}</small>
                <button className="text-btn" onClick={() => open("remove", j)}>
                  Delete job
                </button>
              </article>
            ))}
          </section>
        )}
      </div>
      <div className="biz-card biz-code">
        <small>DEVELOPER GUIDE · V1</small>
        <h2>Voice API</h2>
        <p>
          Set VOICE_KEY on your server. Script queues and licensed audio use
          separate keys.
        </p>
        <div className="biz-actions">
          {Object.keys(examples).map((key) => (
            <button
              className="btn small"
              aria-pressed={example === key}
              key={key}
              onClick={() => pick(key)}
            >
              {key}
            </button>
          ))}
        </div>
        <pre>{examples[example]}</pre>
        <CopyButton value={examples[example]} />
        <p>
          {example === "Fetch clip"
            ? "GET returns MP3 audio for one licensed project with a registered placement. Suspension and expiry block access."
            : "POST accepts 2–350 characters and returns a job ID. A studio operator reviews and renders scripts in Batch. GET with that ID returns 202 while queued or 200 with MP3 audio when ready."}
        </p>
        <small>
          25 saved jobs per key · 1,000 calls per UTC day · 30-day keys. Delete
          finished jobs to free capacity.
        </small>
        <p>
          401 invalid key · 403 rights or scope · 404 unknown job · 429 limit
          reached
        </p>
      </div>
    </div>
  );
}
