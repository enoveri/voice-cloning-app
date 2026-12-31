"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { demos } from "@/lib/demos";
import { Portrait, Signal } from "@/components/showcase";
import { useEffect, useRef, useState } from "react";

import {
  Open,
  Chip,
  Globe,
  Sound,
  Down,
  Tick,
  Bin,
  Swap,
  Phone,
  Shield,
} from "@/components/icons";
import { useStudio } from "../context";
import { narrators, recommend, alternate } from "@/lib/engines/narrators.mjs";
import { narrate, cachedFiles, removePack } from "@/lib/engines/narrate";
import { files } from "@/public/speech/packs.mjs";
import { languageName } from "@/lib/config";
import { encode, toMp3 } from "@/lib/audio";
import { fileName, saveFile, clock } from "@/lib/save";
import "./narrators.css";

const examples = {
  en: "Welcome to Kampala. Today we meet the people building the next generation of African businesses.",
  lg: "Oli otya? Tukwanirizza mu kibuga Kampala.",
};
function Take({ take, remove, reuse }) {
  const [src, set] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(take.wav);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [take]);
  async function mp3() {
    wait(true);
    try {
      saveFile(
        await toMp3(take.samples, take.rate),
        fileName(take.title, "mp3"),
      );
    } catch {
      fail("Could not encode MP3. Try WAV.");
    } finally {
      wait(false);
    }
  }
  return (
    <article className="nr-take">
      <div className="nr-meta">
        <strong>{take.title}</strong>
        <button
          className="ib"
          aria-label={"Remove " + take.title}
          onClick={remove}
        >
          <Bin />
        </button>
      </div>
      <small>
        {take.model.name} · {take.seconds.toFixed(1)}s · {take.speed}×
      </small>
      <audio
        controls
        preload="metadata"
        aria-label={"Listen to " + take.title}
        src={src || undefined}
        onPlay={(e) =>
          document.querySelectorAll("audio").forEach((a) => {
            if (a !== e.currentTarget) a.pause();
          })
        }
      />
      <div className="nr-actions">
        <button className="btn small plain" disabled={busy} onClick={mp3}>
          <Down />
          {busy ? "Encoding…" : "MP3"}
        </button>
        <button
          className="btn small plain"
          onClick={() => saveFile(take.wav, fileName(take.title, "wav"))}
        >
          <Down /> WAV
        </button>
        <button className="text-btn" onClick={reuse}>
          Reuse script
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}

export default function Narrators() {
  return (
    <Suspense fallback={<p role="status">Opening narrators…</p>}>
      <NarratorPage />
    </Suspense>
  );
}
function NarratorPage() {
  const key = useSearchParams().get("preview");
  return <Editor key={key} preview={demos.find((d) => d.id === key)} />;
}
function Editor({ preview }) {
  const studio = useStudio();
  const [expanded, setExpanded] = useState(false);
  const [lang, language] = useState(
      preview
        ? preview.lang === "Luganda"
          ? "lg"
          : "en"
        : studio.language === "lg"
          ? "lg"
          : "en",
    ),
    [goal, preference] = useState("light"),
    [id, select] = useState(
      preview ? (preview.model === "Kitten" ? "kit" : "tiny") : "",
    ),
    [chosen, pick] = useState(preview?.id || ""),
    [speed, pace] = useState(1),
    [script, write] = useState(studio.script || ""),
    [takes, save] = useState([]),
    [status, tell] = useState(""),
    [error, fail] = useState(""),
    [saved, synced] = useState(() => new Set()),
    [consent, agree] = useState(false);
  const current = useRef(null),
    player = useRef(null),
    box = useRef(null);
  const stored = narrators
    .filter(
      (m) => !m.remote && saved.has(files(m.id, m.lang, m.voices[0][0])[0]),
    )
    .map((m) => m.id);
  const suggested = recommend(lang, goal, stored);
  const model =
    narrators.find((m) => m.id === id && m.lang === lang) || suggested;
  const voice = model.voices.find(([key]) => key === chosen) || model.voices[0];
  const featured = demos.find((d) => d.id === voice[0]);
  const ready =
    !model.remote &&
    files(model.id, lang, voice[0]).every((url) => saved.has(url));
  const other = alternate(model, stored);
  const busy = !!status,
    limit = model.remote ? 180 : Math.min(studio.plan.chars_per_script, 1500),
    over = script.trim().length > limit;
  function change(next) {
    select(next);
    pick("");
    pace(1);
    agree(false);
    fail("");
  }
  function switchLang(l) {
    if (script === examples[lang]) write(examples[l]);
    setExpanded(false);
    language(l);
    change("");
  }
  function setText(t) {
    write(t);
    agree(false);
    fail("");
  }
  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    let valid = true;
    if (!busy)
      cachedFiles().then((urls) => {
        if (valid) synced(urls);
      });
    return () => {
      valid = false;
    };
  }, [busy]);
  async function generate() {
    if (current.current || !script.trim() || over || (model.remote && !consent))
      return;
    const controller = new AbortController();
    current.current = controller;
    studio.setTrack(null);
    select(model.id);
    tell("Preparing…");
    fail("");
    const timeout = model.remote
      ? setTimeout(() => controller.abort("timed"), 150000)
      : null;
    try {
      const audio = await narrate({
        model,
        voice: voice[0],
        speed,
        signal: controller.signal,
        text: script.trim(),
        progress: tell,
      });
      controller.signal.throwIfAborted();
      const wav = encode(audio.samples, audio.rate, "narration.wav");
      const take = {
        ...audio,
        key: crypto.randomUUID(),
        title: voice[1] + " · " + languageName(lang),
        wav,
        script,
        voice: voice[0],
        model,
        speed,
      };
      save((old) => [take, ...old].slice(0, 4));
      setTimeout(
        () => player.current?.scrollIntoView({ block: "nearest" }),
        100,
      );
    } catch (e) {
      if (!controller.signal.aborted)
        fail(e.message || "Could not finish. Try a different voice.");
      else if (controller.signal.reason === "timed")
        fail("This demo took too long. Choose another narrator.");
    } finally {
      clearTimeout(timeout);
      current.current = null;
      agree(false);
      tell("");
    }
  }
  async function remove() {
    try {
      await removePack(model);

      synced(await cachedFiles());
      studio.say("Pack removed");
    } catch {
      fail("Could not clear browser storage.");
    }
  }
  return (
    <div className="production nr">
      <header className="nr-head">
        <div>
          <small className="kicker">
            <Sound /> Preset voices
          </small>
          <h1>Narrator studio</h1>
          <p>Compare voices on the same script. No microphone needed.</p>
        </div>
        <div className="mode-switch" aria-label="Narration language">
          {["en", "lg"].map((l) => (
            <button
              key={l}
              disabled={busy}
              aria-pressed={l === lang}
              onClick={() => switchLang(l)}
            >
              {languageName(l)}
            </button>
          ))}
        </div>
      </header>
      <div className="nr-grid">
        <div className="nr-left">
          <section className="nr-paper">
            <div className="nr-meta">
              <label htmlFor="nr-script">
                <b>Your script</b>
              </label>
              <button
                className="text-btn"
                disabled={busy}
                onClick={() => {
                  if (
                    !script.trim() ||
                    script === examples[lang] ||
                    confirm("Replace the current script with an example?")
                  )
                    setText(examples[lang]);
                }}
              >
                Try an example
              </button>
            </div>
            <textarea
              ref={box}
              id="nr-script"
              placeholder={examples[lang]}
              lang={lang}
              value={script}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="nr-meta">
              <small className={over ? "bad" : ""}>
                {script.trim().length.toLocaleString()} /{" "}
                {limit.toLocaleString()} characters
              </small>
              <small>
                {script.trim()
                  ? "~" +
                    clock(
                      Math.max(
                        1,
                        Math.round(
                          (script.trim().split(/\s+/).length * 60) /
                            (145 * speed),
                        ),
                      ),
                    )
                  : "New draft"}
              </small>
            </div>
          </section>
          <section className={"nr-panel" + (expanded ? " expanded" : "")}>
            <button
              type="button"
              className="nr-disclose"
              aria-expanded={expanded}
              aria-controls="nr-options"
              onClick={() => setExpanded(!expanded)}
            >
              <Chip />
              <span>
                <small>Speech model</small>
                <b>{model.name}</b>
              </span>
              <Open />
            </button>
            <div id="nr-options">
              <div className="nr-meta">
                <h2>Choose a model</h2>
                <button
                  className="text-btn"
                  disabled={busy}
                  onClick={() => change("")}
                >
                  <Swap />
                  Smart select
                </button>
              </div>
              {lang === "en" && (
                <div className="mode-switch">
                  {[
                    ["light", "Save data"],
                    ["quality", "Storytelling"],
                  ].map(([v, label]) => (
                    <button
                      key={v}
                      disabled={busy}
                      aria-pressed={goal === v && !id}
                      onClick={() => {
                        preference(v);
                        change("");
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {narrators
                .filter((m) => m.lang === lang)
                .map((m) => (
                  <button
                    key={m.id}
                    disabled={busy}
                    className="nr-model"
                    aria-pressed={m === model}
                    onClick={() => {
                      change(m.id);
                      setExpanded(false);
                    }}
                  >
                    <i>
                      {m.remote ? (
                        <Globe />
                      ) : m.id === "kok" ? (
                        <Chip />
                      ) : (
                        <Phone />
                      )}
                    </i>
                    <span>
                      <b>{m.name}</b>
                      <small>
                        {m.remote
                          ? "Public demo"
                          : stored.includes(m.id)
                            ? "Model saved"
                            : "Local · ~" + m.size + " MB"}{" "}
                        · {m.voices.length}{" "}
                        {m.voices.length === 1 ? "voice" : "voices"}
                      </small>
                    </span>
                    {m === model && <Tick />}
                  </button>
                ))}
            </div>
          </section>
        </div>
        <div className="nr-right">
          <section className="nr-console">
            <div className="nr-meta">
              <small>{id ? "SELECTED" : "RECOMMENDED"}</small>
              <Sound />
            </div>
            <div className="nr-lead">
              {featured ? (
                <Portrait index={featured.photo} />
              ) : (
                <i>
                  <Sound />
                </i>
              )}
              <h2>{model.name}</h2>
            </div>
            <p>{model.detail}</p>
            {featured && (
              <Sample key={featured.id} sample={featured} busy={busy} />
            )}
            <label>
              Narrator
              <select
                value={voice[0]}
                disabled={busy}
                onChange={(e) => {
                  pick(e.target.value);
                  select(model.id);
                  agree(false);

                  fail("");
                }}
              >
                {model.voices.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {!model.remote && (
              <label>
                Speaking speed · {speed.toFixed(2)}×
                <input
                  type="range"
                  min=".8"
                  max="1.25"
                  step=".05"
                  disabled={busy}
                  value={speed}
                  onChange={(e) => pace(+e.target.value)}
                />
              </label>
            )}
            {model.remote ? (
              <label className="nr-agree">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={busy}
                  onChange={(e) => agree(e.target.checked)}
                />
                I agree to send this text to {model.provider}. I have removed
                private information. Shared demos may be busy.
              </label>
            ) : (
              <p>
                <Shield /> Speech runs on this device.{" "}
                {ready
                  ? "Model and voice saved in this browser."
                  : stored.includes(model.id)
                    ? "Model saved. Only the selected voice file will download."
                    : "Download from Hugging Face on first use. Allow another 14 MB for shared tools."}
              </p>
            )}
            {over && (
              <p role="alert">
                Shorten the script by {script.trim().length - limit} characters.
              </p>
            )}
            {busy ? (
              <>
                <p role="status">{status}</p>
                <button
                  className="btn ghost"
                  onClick={() => current.current?.abort()}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                className="btn lime"
                onClick={generate}
                disabled={!script.trim() || over || (model.remote && !consent)}
              >
                <Sound />
                {model.remote || ready
                  ? "Generate narration"
                  : "Download & generate"}
              </button>
            )}
            {stored.includes(model.id) && !busy && (
              <button className="nr-clear" onClick={remove}>
                Remove downloaded pack
              </button>
            )}
          </section>
          {error && (
            <div role="alert" className="note">
              {error}{" "}
              {other && (
                <button className="text-btn" onClick={() => change(other.id)}>
                  Try {other.name}
                </button>
              )}
            </div>
          )}
          <div ref={player} className="nr-takes">
            <h2>Compare takes · {takes.length}/4</h2>
            <p>
              Only the four latest takes stay here. Download before leaving this
              page.
            </p>
            {takes.map((t) => (
              <Take
                key={t.key}
                take={t}
                remove={() => save((all) => all.filter((a) => a !== t))}
                reuse={() => {
                  if (!busy) {
                    language(t.model.lang);
                    change(t.model.id);
                    pick(t.voice);
                    pace(t.speed);
                    setText(t.script);
                    box.current?.focus();
                  }
                }}
              />
            ))}
          </div>
        </div>
      </div>
      <footer className="nr-footer">
        Check pronunciation before publishing. Avoid impersonation.{" "}
        {lang === "lg" && (
          <>
            Tiny Voca LG by Henry Hale uses WaxalNLP recordings from Makerere
            University and Loud and Clear, under{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">
              CC BY-SA 4.0
            </a>
            .{" "}
          </>
        )}
        <a href="/speech/credits.txt" target="_blank" rel="noreferrer">
          Credits and licences
        </a>
      </footer>
    </div>
  );
}

function Sample({ sample, busy }) {
  const track = useRef(null),
    studio = useStudio();
  const [on, set] = useState(false),
    [progress, update] = useState(0);
  useEffect(() => {
    if (busy || studio.track) track.current?.pause();
  }, [busy, studio.track]);
  return (
    <div className="try-sample">
      <button
        disabled={busy}
        onClick={() => {
          const el = track.current;
          if (!el.paused) return el.pause();
          studio.setTrack(null);
          document.querySelectorAll("audio").forEach((a) => {
            if (a !== el) a.pause();
          });
          el.play().catch(() => studio.say("Could not load preview."));
        }}
      >
        {on ? "Pause" : "Preview"}
      </button>
      <Signal sample={sample} progress={progress} />
      <audio
        ref={track}
        src={"/sessions/" + sample.id + ".mp3"}
        preload="none"
        onPlay={() => set(true)}
        onPause={() => set(false)}
        onTimeUpdate={(e) => update(e.target.currentTime / sample.seconds)}
        onEnded={() => update(0)}
      />
    </div>
  );
}
