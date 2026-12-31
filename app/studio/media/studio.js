"use client";
import Link from "next/link";
import { useRef, useState, useEffect, useMemo } from "react";
import {
  Arrow,
  Back,
  Book,
  Down,
  Headphones,
  Mic,
  Next,
  Play,
  Screen,
  Shield,
  Sound,
  Stop,
  Tick,
} from "@/components/icons";
import { useStudio } from "../context";
import Preview from "./preview";
import { encode, toMp3 } from "@/lib/audio";
import { saveFile, fileName } from "@/lib/save";
import { duration, words, srt } from "@/lib/story.mjs";
import {
  instruments,
  reader,
  plan,
  usable,
  mp3,
  localData,
  archiveBook,
} from "./session";
import "./media.css";

function useUrl(blob) {
  const [url, set] = useState("");
  useEffect(() => {
    if (!blob) {
      set("");
      return;
    }
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
function VoiceSelect({ options, value, change, inherit = false, disabled }) {
  return (
    <select
      aria-label={inherit ? "Section narrator" : "Narrator"}
      disabled={disabled}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      {inherit && <option value="">Use main narrator</option>}
      {["My recordings", "English", "Luganda"].map((group) => {
        const items = options.filter(
          (v) =>
            (v.owner
              ? "My recordings"
              : v.lang === "lg"
                ? "Luganda"
                : "English") === group,
        );
        return items.length ? (
          <optgroup key={group} label={group}>
            {items.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.owner ? "Personal" : v.model.name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </select>
  );
}
function Reading({ row, take, autoplay, next, bookmark, locationKey }) {
  const ref = useRef(null);
  const blob = useMemo(() => (take?.parts.length ? mp3(take) : null), [take]);
  const url = useUrl(blob);
  useEffect(() => {
    if (!url || !ref.current) return;
    const a = ref.current;
    if (autoplay) a.play().catch(() => {});
  }, [url]);
  if (!url) return null;
  return (
    <div className="read-track">
      <audio
        ref={ref}
        controls
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          if (
            !autoplay &&
            bookmark?.id === row.id &&
            bookmark.time > 0 &&
            bookmark.time < e.target.duration - 1
          )
            e.target.currentTime = bookmark.time;
        }}
        onTimeUpdate={(e) => {
          try {
            localStorage.setItem(
              locationKey,
              JSON.stringify({ id: row.id, time: e.target.currentTime }),
            );
          } catch {}
        }}
        onEnded={next}
      />
      <button
        className="ib"
        aria-label="Download section MP3"
        title="Download section MP3"
        onClick={() => saveFile(blob, fileName(row.title || "Scene", "mp3"))}
      >
        <Down />
      </button>
    </div>
  );
}
const base = {
  voice: "kit-eleanor",
  speed: 1,
  dictionary: "",
  pace: 9,
  style: "documentary",
  context: "",
  level: 0,
  captions: true,
};
export default function Studio({ film }) {
  const { voices, userId, setTrack } = useStudio();
  const options = useMemo(() => instruments(voices), [voices]),
    prefix = userId + (film ? "/video/" : "/book/"),
    locationKey = "vv-read-" + prefix;
  const [loaded, ready] = useState(false),
    [doc, show] = useState(null),
    [file, setFile] = useState(null),
    [settings, configure] = useState({ ...base, film }),
    [cache, store] = useState({}),
    [index, select] = useState(0),
    [busy, wait] = useState(""),
    [progress, report] = useState(""),
    [error, fail] = useState(""),
    [saved, status] = useState(""),
    [rights, agree] = useState(false),
    [cloud, mode] = useState(false),
    [key, credential] = useState(""),
    [review, hold] = useState(false),
    [auto, playNext] = useState(false),
    [mark, bookmark] = useState(null),
    [sample, sampleSet] = useState(null),
    [mixPreview, preview] = useState(null),
    [movie, finish] = useState(null),
    [drag, hover] = useState(false),
    [search, query] = useState("");
  const control = useRef(null),
    input = useRef(null),
    player = useRef(null),
    editor = useRef(null),
    meta = useRef(null),
    alive = useRef(true),
    lock = useRef(false),
    broken = useRef(false);
  const src = useUrl(film ? file : null),
    output = useUrl(movie?.blob),
    demo = useUrl(sample);
  const voice = options.find((v) => v.id === settings.voice),
    row = doc?.rows[index];
  const active = doc?.rows.filter((r) => !r.muted && r.text.trim()) || [];
  const take = (r) => usable(r, settings, cache);
  const done = (r) => !!take(r)?.complete;
  const completed = active.filter(done).length,
    all = !!active.length && completed === active.length;
  const noun = film ? "Scene" : "Chapter",
    title = film ? "Video voiceover" : "Audiobook";
  const totalWords = active.reduce((t, r) => t + words(r.text), 0);
  const wordBudget = (r) =>
    Math.max(3, Math.floor((r.to - r.from) * 2.2 * settings.speed));
  const elapsed = (r) => take(r)?.seconds || 0;
  const busyNow = !!busy;
  function savedError() {
    broken.current = true;
    status("Local save unavailable. Download your results before leaving.");
  }
  async function write(op, k, v) {
    try {
      await localData(prefix, op, k, v);
      if (!broken.current && alive.current) status("Saved on this device");
    } catch {
      savedError();
    }
  }
  useEffect(() => {
    alive.current = true;
    let disposed = false;
    localData(prefix, "read")
      .then(({ meta: record, movie, ...audio }) => {
        if (disposed || !record) return;
        show(record.doc);
        configure(record.settings);
        setFile(movie || null);
        store(audio);
        agree(true);
        status("Saved on this device");
        try {
          const m = JSON.parse(localStorage.getItem(locationKey));
          const target = record.doc.rows.findIndex((r) => r.id === m?.id);
          if (target >= 0) {
            select(target);
            bookmark(m);
          }
        } catch {}
      })
      .catch(savedError)
      .finally(() => {
        if (!disposed) ready(true);
      });
    return () => {
      disposed = true;
      alive.current = false;
      control.current?.abort();
      clearTimeout(meta.current);
    };
  }, [prefix]);
  useEffect(() => {
    if (!doc) return;
    clearTimeout(meta.current);
    const flush = () => {
      clearTimeout(meta.current);
      write("put", "meta", { doc, settings });
    };
    meta.current = setTimeout(flush, 320);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(meta.current);
      window.removeEventListener("pagehide", flush);
    };
  }, [doc, settings]);
  function update(patch) {
    configure((s) => ({ ...s, ...patch }));
    finish(null);
    preview(null);
    sampleSet(null);
    fail("");
  }
  function edit(patch) {
    show((d) => ({
      ...d,
      rows: d.rows.map((r, i) => (index === i ? { ...r, ...patch } : r)),
    }));
    finish(null);
    preview(null);
    fail("");
    playNext(false);
  }
  function splitChapter() {
    const cursor = editor.current.selectionStart;
    const first = row.text.slice(0, cursor).trim(),
      second = row.text.slice(cursor).trim();
    if (!first || !second) {
      fail("Put the cursor between two passages in the chapter text first.");
      return;
    }
    const rows = [...doc.rows];
    rows.splice(
      index,
      1,
      { ...row, text: first },
      {
        ...row,
        id: crypto.randomUUID(),
        text: second,
        title: second.split("\n")[0].slice(0, 72),
      },
    );
    show({ ...doc, rows });
    select(index + 1);
    fail("");
    playNext(false);
  }
  function boundary(t) {
    const rows = [...doc.rows];
    rows[index] = { ...row, to: t };
    rows[index + 1] = { ...rows[index + 1], from: t };
    show({ ...doc, rows });
    finish(null);
    preview(null);
    fail("");
    player.current.pause();
    player.current.currentTime = t;
  }
  function choose(i, auto = false) {
    select(i);
    playNext(auto);
    bookmark(null);
    if (film && player.current) {
      player.current.pause();
      player.current.currentTime = doc.rows[i].from;
    }
  }
  function pick(f) {
    if (!f || busyNow) return;
    fail("");
    setFile(f);
    agree(false);
    finish(null);
    preview(null);
  }
  async function reset() {
    if (
      busyNow ||
      !confirm(
        "Remove this local project and its narration from this device? Download any files you want to keep first.",
      )
    )
      return;
    clearTimeout(meta.current);
    try {
      await localData(prefix, "erase");
    } catch {
      savedError();
      fail("Could not clear local storage. Check your browser settings.");
      return;
    }
    try {
      localStorage.removeItem(locationKey);
    } catch {}
    show(null);
    setFile(null);
    agree(false);
    store({});
    select(0);
    finish(null);
    preview(null);
    sampleSet(null);
    fail("");
    status("");
    report("");
    query("");
    playNext(false);
    configure({ ...base, film });
    credential("");
    mode(false);
  }
  async function job(name, action) {
    if (lock.current) return;
    if (doc && name !== "Previewing voice")
      document
        .querySelector(".media-meter")
        ?.scrollIntoView({ block: "start", behavior: "instant" });
    lock.current = true;
    const ctrl = new AbortController();
    control.current = ctrl;
    wait(name);
    report(name);
    fail("");
    setTrack(null);
    document.querySelectorAll("audio,video").forEach((a) => a.pause());
    let wake;
    try {
      wake = await navigator.wakeLock?.request("screen").catch(() => null);
      await action(ctrl.signal);
    } catch (e) {
      if (alive.current)
        fail(
          ctrl.signal.aborted
            ? "Stopped. Finished sections remain available."
            : e.message || "Could not finish this task.",
        );
    } finally {
      wake?.release().catch(() => {});
      lock.current = false;
      if (alive.current) {
        wait("");
        report("");
      }
    }
  }
  async function render(d, rows, signal) {
    const speech = reader(options, signal);
    try {
      for (const [i, r] of rows.entries()) {
        signal.throwIfAborted();
        if (r.muted || !r.text.trim()) continue;
        const spec = plan(r, settings);
        let entry = usable(r, settings, cache) || {
          signature: spec.signature,
          seconds: 0,
          parts: [],
        };
        if (entry.complete) continue;
        if (!spec.parts.length)
          throw Error("Check the words in " + (r.title || "this scene") + ".");
        select(d.rows.indexOf(r));
        playNext(false);
        for (let j = entry.parts.length; j < spec.parts.length; j++) {
          const label =
            noun +
            " " +
            (i + 1) +
            "/" +
            rows.length +
            (spec.parts.length > 1
              ? " · Passage " + (j + 1) + "/" + spec.parts.length
              : "");
          const tell = (s) => report(label + " · " + s);
          tell("Preparing speech");
          const p = await speech.run(
            spec.parts[j],
            spec.id,
            settings.speed,
            tell,
          );
          signal.throwIfAborted();
          entry = {
            ...entry,
            seconds: entry.seconds + p.seconds,
            parts: [...entry.parts, p],
            complete: j === spec.parts.length - 1,
          };
          store((old) => ({ ...old, [r.id]: entry }));
          await write("put", r.id, entry);
        }
      }
      if (rows.length > 1)
        select(
          Math.max(
            0,
            d.rows.findIndex((r) => !r.muted),
          ),
        );
    } finally {
      speech.stop();
    }
  }
  function start() {
    if (!file || !rights) return;
    job(film ? "Reading footage" : "Opening book", async (signal) => {
      let d;
      if (film) {
        const { analyse } = await import("./vision");
        d = await analyse(
          file,
          {
            ...settings,
            cloud,
            key,
            lang: voice?.lang === "lg" ? "Luganda" : "English",
          },
          signal,
          report,
        );
        d.rows.forEach((r, i) => (r.title = "Scene " + (i + 1)));
      } else
        d = await (await import("./read-book")).readBook(file, report, signal);
      signal.throwIfAborted();
      await write("replace", null, {
        meta: { doc: d, settings },
        movie: film ? file : null,
      });
      show(d);
      window.scrollTo({ top: 0, behavior: "instant" });
      select(0);
      store({});
      credential("");
      sampleSet(null);
      if (!review) await render(d, d.rows, signal);
    });
  }
  function listen() {
    job("Previewing voice", async (signal) => {
      const s = reader(options, signal);
      try {
        const p = await s.run(
          voice.lang === "lg"
            ? "Oli otya? Tukwanirizza."
            : "Every story starts with a voice. This one is yours.",
          voice.id,
          settings.speed,
          report,
        );
        sampleSet(p.blob);
      } finally {
        s.stop();
      }
    });
  }
  function download(type) {
    job("Preparing export", async (signal) => {
      if (!film) {
        if (type === "zip")
          return archiveBook(doc, active, cache, signal, report);
        const full = new Blob(
          active.map((r) => mp3(cache[r.id])),
          { type: "audio/mpeg" },
        );
        saveFile(full, fileName(doc.title, "mp3"));
        return;
      }
      const filmTools = await import("./film");
      const clips = new Map(active.map((r) => [r.id, mp3(cache[r.id])]));
      const mix = await filmTools.soundtrack(
        doc,
        file,
        clips,
        type === "movie" || type === "preview" ? settings.level : 0,
        signal,
      );
      if (type === "preview") {
        preview({
          cues: mix.cues,
          blob: encode(mix.samples, mix.rate, "preview.wav"),
        });
        return;
      }
      if (type === "movie") {
        preview(null);
        const result = await filmTools.renderMovie(
          doc,
          mix,
          file,
          settings.captions,
          signal,
          report,
        );
        finish(result);
        saveFile(result.blob, fileName(doc.title, result.ext));
      }
      if (type === "audio")
        saveFile(
          await toMp3(mix.samples, mix.rate),
          fileName(doc.title, "mp3"),
        );
      if (type === "srt")
        saveFile(
          new Blob([srt(mix.cues)], { type: "application/x-subrip" }),
          fileName(doc.title, "srt"),
        );
    });
  }
  const buttons = (
    <div className="media-actions">
      {film ? (
        <>
          <button
            className="btn lime"
            disabled={!all || busyNow}
            onClick={() => download("movie")}
          >
            <Down />
            Export video
          </button>
          <button
            className="btn plain small"
            disabled={!all || busyNow}
            onClick={() => download("srt")}
          >
            SRT
          </button>
        </>
      ) : (
        <button
          className="btn lime"
          disabled={!all || busyNow}
          onClick={() => download("zip")}
        >
          <Down />
          Chapter ZIP
        </button>
      )}
      <button
        className="btn plain small"
        disabled={!all || busyNow}
        onClick={() => download("audio")}
      >
        {film ? "Voice MP3" : "Full MP3"}
      </button>
    </div>
  );
  const voicePanel = (
    <fieldset className="media-stack" disabled={busyNow}>
      <label>
        Narrator
        <VoiceSelect
          options={options}
          value={settings.voice}
          change={(voice) => update({ voice })}
        />
      </label>
      {voice ? (
        <>
          <div className="media-between">
            <small>
              {voice.lang === "lg" ? "Luganda" : "English"} · {voice.mb} MB
              first use
            </small>
            <button className="text-btn" onClick={listen}>
              <Headphones />
              Listen
            </button>
          </div>
          {demo && <audio src={demo} controls autoPlay />}
        </>
      ) : (
        <p role="alert">
          Choose a new narrator. This recording is unavailable.
        </p>
      )}
      {!voice?.owner && (
        <label>
          <span className="media-between">
            Reading pace <b>{Number(settings.speed).toFixed(2)}×</b>
          </span>
          <input
            type="range"
            min=".75"
            max="1.35"
            step=".05"
            value={settings.speed}
            onChange={(e) => update({ speed: +e.target.value })}
          />
        </label>
      )}
      <details>
        <summary>Pronunciation guide</summary>
        <label>
          One substitution per line
          <textarea
            value={settings.dictionary}
            maxLength={700}
            onChange={(e) => update({ dictionary: e.target.value })}
            placeholder={"Dr. = Doctor\nCEO = C E O"}
          />
        </label>
        <small>Changes speech only. Matching is case sensitive.</small>
      </details>
    </fieldset>
  );
  const feedback = (
    <>
      {busy && (
        <div className="media-progress">
          <i className="spin" />
          <span role="status">{progress}</span>
          <button
            className="btn small plain"
            onClick={() => control.current?.abort()}
          >
            <Stop />
            Stop
          </button>
        </div>
      )}
      {error && (
        <p className="media-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
  if (!loaded)
    return (
      <div className="media">
        <p>Opening local studio…</p>
      </div>
    );
  return (
    <div className={"media " + (film ? "film" : "book")}>
      <div className="media-between">
        <Link href="/studio/projects" className="text-btn">
          <Back />
          Projects
        </Link>
        <Link
          href={film ? "/studio/audiobook" : "/studio/video"}
          className="text-btn"
        >
          {film ? <Book /> : <Screen />}
          {film ? "Audiobook" : "Video voiceover"}
          <Next />
        </Link>
      </div>
      {!doc ? (
        <>
          <header className="media-intro">
            <div>
              <small>{film ? "VIDEO STUDIO" : "AUDIOBOOK STUDIO"}</small>
              <h1>
                {film ? (
                  <>
                    Give your footage <em>a voice.</em>
                  </>
                ) : (
                  <>
                    Turn pages into <em>sound.</em>
                  </>
                )}
              </h1>
              <p>
                {film
                  ? "Upload a video. We’ll find the scenes, write narration from the visuals and time the voice to the footage."
                  : "Upload a book, choose a narrator and listen chapter by chapter. Pause and resume on this device."}
              </p>
            </div>
            <Art film={film} />
          </header>
          <div className="media-grid">
            <section className="media-card">
              <h2>{film ? "Your footage" : "Your manuscript"}</h2>
              <input
                hidden
                type="file"
                ref={input}
                accept={film ? "video/*" : ".epub,.pdf,.txt,.docx,.md"}
                onChange={(e) => {
                  pick(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              {!file ? (
                <button
                  disabled={busyNow}
                  className={"media-drop" + (drag ? " hover" : "")}
                  onClick={() => input.current.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    hover(true);
                  }}
                  onDragLeave={() => hover(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    hover(false);
                    pick(e.dataTransfer.files[0]);
                  }}
                >
                  <i>{film ? <Screen /> : <Book />}</i>
                  <b>{film ? "Choose video" : "Choose book"}</b>
                  <p>or drop it here</p>
                  <small>
                    {film
                      ? "MP4 or WebM · Up to 5 min / 400 MB"
                      : "EPUB, text PDF, DOCX, TXT or MD · Up to 80 MB"}
                  </small>
                </button>
              ) : (
                <>
                  {film ? (
                    <video controls playsInline src={src || undefined} />
                  ) : (
                    <div className="media-binding">
                      <Book />
                      <b>{file.name}</b>
                      <small>{(file.size / 1000000).toFixed(2)} MB</small>
                    </div>
                  )}
                  <div className="media-between">
                    <b>{file.name}</b>
                    <button
                      disabled={busyNow}
                      className="text-btn"
                      onClick={() => input.current.click()}
                    >
                      Replace
                    </button>
                  </div>
                </>
              )}
              <small>
                <Shield />{" "}
                {film
                  ? "Original footage stays in this browser."
                  : "Text extraction and narration run locally. Use a DRM-free book with selectable text."}{" "}
                One project per tool on this device.
              </small>
            </section>
            <section className="media-card">
              <h2>Direction</h2>
              {film && (
                <fieldset className="media-stack" disabled={busyNow}>
                  <label>
                    Script writer
                    <select
                      value={cloud ? "cloud" : "local"}
                      onChange={(e) => {
                        mode(e.target.value === "cloud");
                        agree(false);
                        credential("");
                      }}
                    >
                      <option value="local">
                        On device · Visual description
                      </option>
                      <option value="cloud">Gemini · Directed script</option>
                    </select>
                  </label>
                  {cloud ? (
                    <>
                      <label>
                        Gemini API key
                        <input
                          type="password"
                          autoComplete="off"
                          value={key}
                          onChange={(e) => credential(e.target.value)}
                          placeholder="Used only for this run"
                        />
                      </label>
                      <small>
                        Two frames per scene and your instructions go directly
                        to Google. Your key stays out of project storage.
                        Provider charges may apply.
                      </small>
                      <label>
                        Style
                        <select
                          value={settings.style}
                          onChange={(e) => update({ style: e.target.value })}
                        >
                          {[
                            "Documentary",
                            "Product demonstration",
                            "Storytelling",
                            "Tutorial",
                            "Social media",
                          ].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Creative direction
                        <textarea
                          maxLength={400}
                          value={settings.context}
                          onChange={(e) => update({ context: e.target.value })}
                          placeholder="Optional audience, product or context"
                        />
                      </label>
                    </>
                  ) : (
                    <small>
                      English descriptions · About 245 MB on first use. Reads
                      still frames, without listening to dialogue. Repeated
                      shots are muted.
                    </small>
                  )}
                  <label>
                    Scene spacing
                    <select
                      value={settings.pace}
                      onChange={(e) => update({ pace: +e.target.value })}
                    >
                      <option value="6">Quick · 6 seconds</option>
                      <option value="9">Balanced · 9 seconds</option>
                      <option value="15">Spacious · 15 seconds</option>
                    </select>
                  </label>
                </fieldset>
              )}
              {voicePanel}
              {film && !cloud && voice?.lang === "lg" && (
                <p>
                  Use an English voice for local descriptions or switch to
                  Gemini for a Luganda script.
                </p>
              )}
              <label className="media-check">
                <input
                  type="checkbox"
                  checked={review}
                  disabled={busyNow}
                  onChange={(e) => hold(e.target.checked)}
                />
                Review {film ? "script" : "chapters"} before generating speech
              </label>
              <label className="media-check">
                <input
                  type="checkbox"
                  disabled={busyNow}
                  checked={rights}
                  onChange={(e) => agree(e.target.checked)}
                />
                I have permission to narrate this {film ? "video" : "book"}
                {film && cloud ? " and share selected frames with Google" : ""}.
              </label>
              <button
                className="btn lime"
                disabled={
                  !file ||
                  !rights ||
                  !voice ||
                  busyNow ||
                  (film && (cloud ? !key.trim() : voice.lang === "lg"))
                }
                onClick={start}
              >
                {review
                  ? film
                    ? "Write scene script"
                    : "Import chapters"
                  : film
                    ? "Generate voiceover"
                    : "Narrate book"}
                <Arrow />
              </button>
              {feedback}
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="media-between">
            <div>
              <small>
                {title} · {saved}
              </small>
              <h1>{doc.title}</h1>
            </div>
            <button disabled={busyNow} className="text-btn" onClick={reset}>
              Clear & start over
            </button>
          </div>
          {doc.note && <p className="media-error">{doc.note}</p>}
          <section className="media-meter">
            <div className="media-between">
              <b>
                {completed} of {active.length} {film ? "scenes" : "chapters"}{" "}
                ready
              </b>
              <span>
                {totalWords.toLocaleString()} words ·{" "}
                {film
                  ? duration(doc.seconds)
                  : "≈ " + duration(totalWords / 2.45 / settings.speed)}
              </span>
            </div>
            <progress value={completed} max={active.length || 1} />
            {feedback}
          </section>
          <div className="media-grid">
            <section className="media-card">
              {film ? (
                <>
                  <Preview
                    player={player}
                    src={output || src}
                    mix={mixPreview}
                    captions={settings.captions}
                  />
                  {all && !movie && (
                    <button
                      className="btn small plain"
                      disabled={busyNow}
                      onClick={() =>
                        mixPreview ? preview(null) : download("preview")
                      }
                    >
                      <Play />
                      {mixPreview ? "Switch to original" : "Preview mix"}
                    </button>
                  )}
                  <small>
                    {movie
                      ? "Narrated export · " + movie.ext.toUpperCase()
                      : mixPreview
                        ? "Mix ready · Press play to hear the narration with the video."
                        : "Source video · Select a scene to jump to it."}
                  </small>
                  {movie && (
                    <a download={fileName(doc.title, movie.ext)} href={output}>
                      Save video again
                    </a>
                  )}
                </>
              ) : (
                <div className="media-binding">
                  <Book />
                  <small>
                    CHAPTER {index + 1} / {doc.rows.length}
                  </small>
                  <b>{row.title}</b>
                  <small>
                    {words(row.text)} words ·{" "}
                    {elapsed(row)
                      ? duration(elapsed(row))
                      : "≈ " + duration(words(row.text) / 2.45)}
                  </small>
                </div>
              )}
              <div className="media-between">
                <button
                  className="text-btn"
                  disabled={busyNow || !index}
                  onClick={() => choose(index - 1)}
                >
                  <Back />
                  Previous
                </button>
                <small>
                  {noun} {index + 1} / {doc.rows.length}
                </small>
                <button
                  className="text-btn"
                  disabled={busyNow || index === doc.rows.length - 1}
                  onClick={() => choose(index + 1)}
                >
                  Next
                  <Next />
                </button>
              </div>
              {take(row) && (
                <Reading
                  key={row.id}
                  row={row}
                  take={take(row)}
                  autoplay={auto}
                  bookmark={mark}
                  locationKey={locationKey}
                  next={() => {
                    const n = doc.rows.findIndex(
                      (r, i) => i > index && !r.muted && done(r),
                    );
                    if (!film && n >= 0 && !busyNow) choose(n, true);
                  }}
                />
              )}
              <fieldset className="media-stack" disabled={busyNow}>
                {film ? (
                  <small>
                    {duration(row.from)} – {duration(row.to)} · Target{" "}
                    {wordBudget(row)} words · {words(row.text)} written
                  </small>
                ) : (
                  <label>
                    Chapter name
                    <input
                      value={row.title}
                      maxLength={130}
                      onChange={(e) => edit({ title: e.target.value })}
                    />
                  </label>
                )}
                <label>
                  {film ? "Narration" : "Chapter text"}
                  <textarea
                    ref={editor}
                    rows={film ? 4 : 9}
                    maxLength={film ? 550 : 1700000}
                    value={row.text}
                    onChange={(e) =>
                      edit({ text: e.target.value, muted: false })
                    }
                  />
                </label>
                {!film && (
                  <button
                    type="button"
                    className="text-btn"
                    onClick={splitChapter}
                  >
                    Split chapter at cursor
                  </button>
                )}
                {film && index < doc.rows.length - 1 && (
                  <label>
                    Cut to next scene at {row.to.toFixed(1)}s
                    <input
                      type="range"
                      min={row.from + 1.5}
                      max={doc.rows[index + 1].to - 1.5}
                      step=".1"
                      value={row.to}
                      onChange={(e) => boundary(+e.target.value)}
                    />
                  </label>
                )}
                {film && elapsed(row) > (row.to - row.from - 0.08) * 1.8 && (
                  <p className="media-error">
                    This take is too long. Shorten the line or increase the
                    voice speed.
                  </p>
                )}
                <VoiceSelect
                  inherit
                  options={options}
                  value={row.voice || ""}
                  change={(voice) => edit({ voice })}
                />
                <div className="media-between">
                  <label className="media-check">
                    <input
                      type="checkbox"
                      checked={!!row.muted}
                      onChange={(e) => edit({ muted: e.target.checked })}
                    />
                    {film ? "Leave silent" : "Skip chapter"}
                  </label>
                  <button
                    className="btn small plain"
                    disabled={row.muted || !row.text.trim() || done(row)}
                    onClick={() =>
                      job("Recording", (signal) => render(doc, [row], signal))
                    }
                  >
                    <Mic />
                    {done(row) ? "Ready" : "Render " + noun.toLowerCase()}
                  </button>
                </div>
              </fieldset>
              <h2>{film ? "Storyboard" : "Contents"}</h2>
              <input
                type="search"
                aria-label="Search sections"
                placeholder={
                  film ? "Search narration" : "Find chapter or passage"
                }
                value={search}
                onChange={(e) => query(e.target.value)}
              />
              <div className="media-list">
                {doc.rows.map((r, i) =>
                  search &&
                  !(r.title + " " + r.text)
                    .toLowerCase()
                    .includes(search.toLowerCase()) ? null : (
                    <button
                      key={r.id}
                      disabled={busyNow}
                      aria-current={index === i ? "true" : undefined}
                      onClick={() => choose(i)}
                    >
                      {r.image ? <img src={r.image} alt="" /> : <i>{i + 1}</i>}
                      <span>
                        <b>
                          {film ? duration(r.from) + " · " + r.text : r.title}
                        </b>
                        <small>
                          {r.muted
                            ? "Skipped"
                            : done(r)
                              ? duration(elapsed(r))
                              : take(r)
                                ? "Partially narrated"
                                : words(r.text) + " words"}
                        </small>
                      </span>
                      {done(r) && !r.muted ? <Tick /> : <Next />}
                    </button>
                  ),
                )}
              </div>
            </section>
            <section className="media-card">
              <h2>Main voice</h2>
              {voicePanel}
              <button
                disabled={busyNow || !active.length || all || !voice}
                className="btn lime"
                onClick={() =>
                  job("Recording", (signal) => render(doc, active, signal))
                }
              >
                <Sound />
                {all
                  ? "Narration ready"
                  : completed || active.some(take)
                    ? "Resume narration"
                    : "Generate narration"}
              </button>
              <small>
                Keep this tab open while generating. Use Stop to pause. Changes
                to voice or pace require a new take.
              </small>
              <hr />
              <h2>Export</h2>
              {film && (
                <fieldset disabled={busyNow} className="media-stack">
                  <label>
                    Original sound · {settings.level}%
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={settings.level}
                      onChange={(e) => update({ level: +e.target.value })}
                    />
                  </label>
                  <small>
                    The original track softens during speech. Video keeps its
                    aspect ratio, up to 1080p. Output is MP4 or WebM depending
                    on your browser.
                  </small>
                  <label className="media-check">
                    <input
                      type="checkbox"
                      checked={settings.captions}
                      onChange={(e) => update({ captions: e.target.checked })}
                    />
                    Burn in captions
                  </label>
                </fieldset>
              )}
              {buttons}
              {!all && (
                <small>
                  Render all included sections to unlock the full export.
                </small>
              )}
              {film && (
                <button
                  className="text-btn"
                  onClick={() =>
                    saveFile(
                      new Blob(
                        [
                          active
                            .map((r) => duration(r.from) + "  " + r.text)
                            .join("\n\n"),
                        ],
                        { type: "text/plain" },
                      ),
                      fileName(doc.title, "txt"),
                    )
                  }
                >
                  Save script <Down />
                </button>
              )}
            </section>
          </div>
        </>
      )}
      <small>
        Generated speech can contain mistakes. Review before sharing.{" "}
        <a href="/speech/credits.txt" target="_blank" rel="noreferrer">
          Model credits
        </a>
      </small>
    </div>
  );
}
function Art({ film }) {
  return (
    <div className="media-art" aria-hidden="true">
      {film ? (
        <div className="media-reel">
          <span />
          <span />
          <span />
          <i>
            <Play />
          </i>
        </div>
      ) : (
        <div className="media-book">
          <i />
          <i />
          <i />
          <b>V</b>
        </div>
      )}
      <div className="media-bars">
        {Array.from({ length: 47 }, (_, i) => (
          <i
            key={i}
            style={{
              height:
                12 + Math.abs(Math.sin(i / 4) * Math.cos(i * 2.3)) * 85 + "%",
            }}
          />
        ))}
      </div>
    </div>
  );
}
