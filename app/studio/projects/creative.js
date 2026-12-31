"use client";
import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { LANGUAGES, languageName } from "@/lib/config";
import { newScene } from "@/lib/production.mjs";
import { parseScript } from "@/lib/production-tools.mjs";
import { localCopy } from "@/lib/creative.mjs";

export function Writer({ close, defaults, limit, busy, create, error }) {
  const [topic, setTopic] = useState(""),
    [audience, who] = useState(""),
    [kind, choose] = useState("campaign"),
    [text, write] = useState(""),
    [loading, wait] = useState(false),
    [note, report] = useState("");
  const outlines = {
    campaign: [
      "Looking for a better way to [solve a problem]?",
      "Meet " + topic + ". [Show one benefit in action.]",
      "[Give one specific next step.]",
    ],
    course: [
      "Today we’ll explore " + topic + ".",
      "[Explain one idea with an example.]",
      "[Ask the listener to try it.]",
      "[Summarize the takeaway.]",
    ],
    story: [
      "It all began with " + topic + ".",
      "[Introduce the person and what they want.]",
      "[Describe the unexpected turn.]",
      "[Reveal what changed.]",
    ],
  };
  async function draft(ai) {
    if (text && !confirm("Replace your current draft?")) return;
    report("");
    if (!ai) {
      write(outlines[kind].join("\n"));
      return;
    }
    let session;
    wait(true);
    try {
      if (
        !globalThis.LanguageModel ||
        (await LanguageModel.availability()) === "unavailable"
      )
        throw Error();
      session = await LanguageModel.create();
      const result = await session.prompt(
        "Write a concise 60-second English " +
          kind +
          " narration for " +
          (audience || "a general audience") +
          ". Use only supplied facts. No headings, markup or stage directions. Give four paragraphs, one scene per line. Topic and notes: " +
          topic,
      );
      if (!result.trim()) throw Error();
      write(result.trim());
      report("Review names, facts and pronunciation before recording.");
    } catch {
      report(
        "On-device AI is unavailable here. Try the editable outline or write directly.",
      );
    } finally {
      session?.destroy();
      wait(false);
    }
  }
  function save() {
    try {
      const parts = parseScript(text, false, limit);
      create({
        kind,
        title: topic.trim().slice(0, 90) || "Studio draft",
        scenes: parts.map((p, i) =>
          newScene(
            "Scene " + (i + 1),
            p.text,
            defaults.voice,
            "en",
            defaults.model,
          ),
        ),
      });
    } catch (e) {
      report(e.message);
    }
  }
  return (
    <Sheet open title="Script writer" onClose={close}>
      <div className="script-form">
        <label>
          Topic and key facts
          <textarea
            rows={3}
            maxLength={1500}
            value={topic}
            placeholder="A new Luganda podcast for first-time founders"
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        <label>
          Audience for AI draft
          <input
            value={audience}
            onChange={(e) => who(e.target.value)}
            maxLength={120}
          />
        </label>
        <label>
          Format
          <select value={kind} onChange={(e) => choose(e.target.value)}>
            {Object.keys(outlines).map((k) => (
              <option key={k} value={k}>
                {k[0].toUpperCase() + k.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <p>
          English AI drafts use a compatible browser’s local model. The first
          use may download a large model. Outlines work offline.
        </p>
        <div className="row">
          <button
            className="btn small"
            disabled={busy || loading || !topic.trim()}
            onClick={() => draft(true)}
          >
            {loading ? "Preparing draft…" : "Draft with AI"}
          </button>
          <button
            className="btn plain small"
            disabled={busy || loading || !topic.trim()}
            onClick={() => draft(false)}
          >
            Use outline
          </button>
        </div>
        {note && <p role="status">{note}</p>}
        <label>
          Script · one scene per line
          <textarea
            rows={7}
            value={text}
            disabled={loading}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        {text.trim() && (
          <p>
            {text.trim().split(/\s+/).length} words · about{" "}
            {Math.ceil((text.trim().split(/\s+/).length * 60) / 145)} seconds at
            145 words per minute
          </p>
        )}
        {error && <p className="note">{error}</p>}
        <button
          className="btn"
          disabled={loading || busy || !text.trim()}
          onClick={save}
        >
          Create from draft
        </button>
      </div>
    </Sheet>
  );
}

export function Localize({
  project,
  models,
  close,
  busy,
  error,
  limit,
  create,
}) {
  const [target, pick] = useState(
      project.scenes[0].language === "sw" ? "en" : "sw",
    ),
    [lines, edit] = useState(project.scenes.map(() => "")),
    [loading, wait] = useState(false),
    [note, report] = useState("");
  const canSpeak = models.some((m) => m.languages.includes(target));
  async function translate() {
    wait(true);
    report("");
    const next = [...lines],
      sessions = new Map();
    try {
      for (const [i, s] of project.scenes.entries()) {
        if (lines[i].trim() || !s.script.trim()) continue;
        if (s.language === target) {
          next[i] = s.script;
          continue;
        }
        const opts = { sourceLanguage: s.language, targetLanguage: target };
        if (!sessions.has(s.language)) {
          if (
            !globalThis.Translator ||
            (await Translator.availability(opts)) === "unavailable"
          )
            throw Error();
          sessions.set(s.language, await Translator.create(opts));
        }
        next[i] = await sessions.get(s.language).translate(s.script);
      }
      report("Check each line with a fluent speaker before recording.");
    } catch {
      report(
        "Your browser could not translate this language pair. Enter any remaining lines manually.",
      );
    } finally {
      edit(next);
      sessions.forEach((s) => s.destroy());
      wait(false);
    }
  }
  return (
    <Sheet open wide title="Localize a copy" onClose={close}>
      <div className="script-form">
        <label>
          New language
          <select
            value={target}
            disabled={loading || busy}
            onChange={(e) => {
              if (
                lines.some(Boolean) &&
                !confirm("Clear translated lines to change language?")
              )
                return;
              pick(e.target.value);
              edit(lines.map(() => ""));
              report("");
            }}
          >
            {LANGUAGES.map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <p>
          Keep the original project and speaker choices. Record new takes with
          permission for this language.{" "}
          {canSpeak
            ? "A compatible speech model is available."
            : "Use your own recording for this language."}
        </p>
        <p>
          Browser translation may download language files. Only blank lines are
          filled.
        </p>
        <button
          className="btn plain"
          disabled={busy || loading || lines.every((s) => s.trim())}
          onClick={translate}
        >
          {loading ? "Translating…" : "Translate blank lines"}
        </button>
        {note && <p role="status">{note}</p>}
        {project.scenes.map((s, i) => (
          <div className="vv-pair" key={s.id}>
            <div>
              <b>
                {i + 1} · {languageName(s.language)}
              </b>
              <p dir="auto">{s.script}</p>
            </div>
            <label>
              {languageName(target)} · {i + 1}
              <textarea
                dir="auto"
                rows={3}
                disabled={loading || busy}
                value={lines[i]}
                onChange={(e) =>
                  edit(lines.map((l, j) => (i === j ? e.target.value : l)))
                }
              />
              <small>
                {lines[i].length} / {limit}
              </small>
            </label>
          </div>
        ))}
        {error && <p className="note">{error}</p>}
        <button
          className="btn"
          disabled={
            loading || busy || lines.some((s) => !s.trim() || s.length > limit)
          }
          onClick={() =>
            create(
              localCopy(project, lines, target, models, languageName(target)),
            )
          }
        >
          Create language version
        </button>
      </div>
    </Sheet>
  );
}
