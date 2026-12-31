"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useStudio } from "../context";
import {
  Back,
  Book,
  Bin,
  Copy,
  Down,
  File,
  Globe,
  Megaphone,
  Mic,
  Next,
  Play,
  Plus,
  Redo,
  Screen,
  Shield,
  Spark,
  Tick,
  Up,
} from "@/components/icons";
import {
  createProject,
  loadProjects,
  loadProjectTakes,
  updateProject,
  removeProject,
  voiceoverAudio,
} from "@/lib/cloud";
import { LANGUAGES, languageName } from "@/lib/config";
import { allowed } from "@/lib/engines";
import { decode, toMp3, encode } from "@/lib/audio";
import { clock, fileName, saveFile } from "@/lib/save";
import {
  MAX_SCENES,
  MAX_EXPORT_SECONDS,
  TEMPLATES,
  fromTemplate,
  newScene,
  moveScene,
  sceneIdentity,
  spokenText,
  readyTake,
  projectStats,
  sceneCaptions,
  transcript,
} from "@/lib/production.mjs";

import { renderPlan, mixLevels } from "@/lib/production-tools.mjs";
import Pronunciation from "./pronunciation";
import ImportScript from "./import-script";
import { Sheet } from "@/components/sheet";
import { Writer, Localize } from "./creative";
import Delivery from "./delivery";
import Video from "./video";
import MediaLinks from "../media/links";
import Narration from "./narration";
const ICONS = [File, Mic, Book, Megaphone, Screen, Globe];
const kindName = (kind) =>
  TEMPLATES.find((t) => t.id === kind)?.name || "Project";

export default function Projects() {
  const {
    voices,
    voiceovers,
    models,
    model,
    voice,
    language,
    plan,
    usage,
    make,
    drop,
    step,
    job,
    msg,
    setMsg,
    play,
    say,
    productionResult,
    refresh,
    setTrack,
  } = useStudio();
  const [projects, setProjects] = useState([]),
    [draft, setDraft] = useState(null),
    [takes, setTakes] = useState(new Map()),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [exporting, setExporting] = useState(""),
    [search, setSearch] = useState("");
  const [modal, show] = useState(""),
    [video, film] = useState(null),
    [mic, record] = useState(null);
  const [guide, setGuide] = useState(false);
  const [importing, setImporting] = useState(false),
    [review, setReview] = useState(null),
    [queue, setQueue] = useState(null),
    [saving, setSaving] = useState(false);
  const stop = useRef(false),
    autosave = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  const defaults = () => ({
    voice: voice?.id || "",
    language,
    model: model?.id || "chatterbox",
  });
  const selectable = models.filter((m) => allowed(m, plan));
  const held = !!step || !!job || busy || !!exporting;
  async function syncTakes(p) {
    const items = await loadProjectTakes(
      p.scenes.map((s) => s.take?.id).filter(Boolean),
    );
    setTakes(new Map(items.map((t) => [t.id, t])));
  }
  async function reload(id) {
    setError("");
    try {
      const all = await loadProjects();
      setProjects(all);
      if (id) {
        const current = all.find((p) => p.id === id);
        if (!current) {
          setDraft(null);
          setDirty(false);
          return;
        }
        setDraft(current);
        setDirty(false);
        await syncTakes(current);
      }
    } catch (e) {
      setError(e.message || "Could not open projects.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    reload();
  }, []);
  useEffect(() => {
    if (!productionResult || !draft) return;
    const { project, take } = productionResult;
    setProjects((all) => [project, ...all.filter((p) => p.id !== project.id)]);
    if (draft?.id === project.id && !dirty) {
      setDraft(project);
      setTakes((prev) => new Map([...prev, [take.id, take]]));
    }
  }, [productionResult]);
  // A slow save must not overwrite typing that happened after the request began.
  useEffect(() => {
    if (!dirty || held || saving || error || !draft?.title.trim() || review)
      return;
    const timer = setTimeout(async () => {
      autosave.current = true;
      setSaving(true);
      try {
        const saved = await updateProject(draft);
        setProjects((all) => [saved, ...all.filter((p) => p.id !== saved.id)]);
        setDraft((current) =>
          current?.id !== draft.id
            ? current
            : current === draft
              ? saved
              : { ...current, revision: saved.revision },
        );
        if (latest.current === draft) setDirty(false);
      } catch (e) {
        setError(e.message);
      } finally {
        autosave.current = false;
        setSaving(false);
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [draft, dirty, held, saving, error, review]);
  const latest = useRef(null);
  latest.current = draft;
  useEffect(() => {
    const guard = (e) => {
      const a = e.target.closest?.("a[href]");
      if (
        !a ||
        a.target === "_blank" ||
        e.ctrlKey ||
        e.metaKey ||
        !(dirty || saving || queue)
      )
        return;
      if (
        !window.confirm(
          queue
            ? "Leave the queue after this scene?"
            : "Leave before your edits have been saved?",
        )
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("click", guard, true);
    return () => document.removeEventListener("click", guard, true);
  }, [dirty, saving, queue]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function open(p) {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    setBusy(true);
    setError("");
    setDraft(p);
    setDirty(false);
    setTakes(new Map());
    try {
      await syncTakes(p);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function start(kind, source) {
    setBusy(true);
    setError("");
    try {
      const p = await createProject(source || fromTemplate(kind, defaults()));
      setImporting(false);
      show("");
      setProjects((all) => [p, ...all]);
      setDraft(p);
      if (!source?.scenes.some((s) => s.take)) setTakes(new Map());
      setDirty(false);
      say("Project created");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function edit(next) {
    setDraft(next);
    setDirty(true);
    setError("");
  }
  function change(id, patch) {
    edit({
      ...draft,
      scenes: draft.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  }
  async function persist(p = draft, quiet = false) {
    if (!p.title.trim()) throw new Error("Give your project a name.");
    const saved = await updateProject(p);
    setDraft(saved);
    setProjects((all) => [saved, ...all.filter((x) => x.id !== saved.id)]);
    setDirty(false);
    if (!quiet) say("Project saved");
    return saved;
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      await persist();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function exit() {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    setDraft(null);
    setDirty(false);
    setError("");
  }
  async function erase() {
    if (
      !window.confirm(
        "Delete this project? Its generated voiceovers will remain in the Library.",
      )
    )
      return;
    setBusy(true);
    try {
      await removeProject(draft.id);
      setProjects((a) => a.filter((p) => p.id !== draft.id));
      setDraft(null);
      setDirty(false);
      say("Project deleted");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function prepare(scene) {
    setReview(
      renderPlan(
        scene ? [scene] : draft.scenes,
        takes,
        voices,
        selectable,
        plan,
        usage,
        !!scene,
      ),
    );
  }
  async function runQueue() {
    if (
      autosave.current ||
      held ||
      !review?.queue.length ||
      review.issues.length
    )
      return;
    const jobs = review.queue;
    setReview(null);
    setBusy(true);
    setError("");
    setMsg("");
    setTrack(null);
    stop.current = false;
    try {
      const p = dirty ? await persist(draft, true) : draft;
      for (let i = 0; i < jobs.length; i++) {
        if (stop.current) break;
        const { scene, voice, engine } = jobs[i];
        setQueue({ at: i + 1, total: jobs.length, title: scene.title });
        const linked = await make(null, {
          script: spokenText(scene),
          voice,
          language: scene.language,
          model: engine,
          production: {
            projectId: p.id,
            sceneId: scene.id,
            identity: sceneIdentity(scene),
            batch: jobs.length > 1,
          },
        });
        if (!linked) return;
        const changed = jobs.slice(i + 1).some((j) => {
          const current = linked.project.scenes.find(
            (s) => s.id === j.scene.id,
          );
          return (
            !current ||
            sceneIdentity(current) !== sceneIdentity(j.scene) ||
            current.take?.id !== j.scene.take?.id
          );
        });
        if (changed)
          throw Error(
            "The project changed elsewhere. Review the remaining scenes to continue.",
          );
      }
      say(
        stop.current
          ? "Queue stopped. Completed scenes are saved."
          : "Audio ready",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setQueue(null);
      setBusy(false);
    }
  }
  async function attach(scene, id) {
    const take = voiceovers.find((t) => t.id === id);
    if (
      !take ||
      take.script.trim() !== spokenText(scene) ||
      take.voice_id !== scene.voice_id ||
      take.language !== scene.language
    )
      return;
    const next = {
      ...draft,
      scenes: draft.scenes.map((s) =>
        s.id === scene.id
          ? {
              ...s,
              take: { id, identity: sceneIdentity(s), source: "library" },
            }
          : s,
      ),
    };
    setBusy(true);
    setError("");
    try {
      await persist(next, true);
      setTakes((prev) => new Map([...prev, [id, take]]));
      say("Library audio attached");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function bundle(format) {
    const p = draft;
    setExporting(format);
    setError("");
    try {
      if (format === "txt") {
        saveFile(
          new Blob([transcript(p)], { type: "text/plain" }),
          fileName(p.title, "txt"),
        );
        return;
      }
      const items = await loadProjectTakes(
        p.scenes.map((s) => s.take?.id).filter(Boolean),
      );
      const fresh = new Map(items.map((t) => [t.id, t]));
      setTakes(fresh);
      const stats = projectStats(p.scenes, fresh);
      if (stats.ready !== p.scenes.length || !p.scenes.length)
        throw Error("Generate a current saved take for every scene first.");
      if (format === "srt") {
        saveFile(
          new Blob([sceneCaptions(p.scenes, fresh)], {
            type: "application/x-subrip",
          }),
          fileName(p.title, "srt"),
        );
        return;
      }
      if (format === "video" && stats.seconds > 180)
        throw Error("Split your video into sections under three minutes.");
      if (stats.seconds > MAX_EXPORT_SECONDS)
        throw Error(
          "For reliable mobile exports, split projects longer than 20 minutes into smaller projects.",
        );
      const clips = [];
      for (const s of p.scenes)
        clips.push(await voiceoverAudio(fresh.get(s.take.id)));
      const decoded = await decode(clips);
      const { samples, rate, seconds } = mixLevels(
        decoded.parts,
        p.scenes.map((s) => s.gain),
        decoded.rate,
        p.scenes.map((s) => s.pause),
      );
      if (format === "video") {
        setTrack(null);
        film({
          title: p.title,
          samples,
          rate,
          seconds,
          scenes: p.scenes.map((s, i) => ({
            script: s.script,
            pause: s.pause,
            seconds: decoded.parts[i].length / rate,
          })),
        });
        return;
      }
      if (format === "listen") {
        const audio = await toMp3(samples, rate);
        play({
          id: crypto.randomUUID(),
          title: p.title,
          sub: "Full mix · " + p.scenes.length + " scenes",
          seconds,
          load: async () => audio,
        });
        return;
      }
      const audio =
        format === "wav"
          ? encode(samples, rate, fileName(p.title, "wav"))
          : await toMp3(samples, rate);
      saveFile(audio, fileName(p.title, format));
      say("Project exported");
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting("");
    }
  }
  if (loading)
    return (
      <div className="production">
        <div className="prod-empty">
          <i className="spin" />
          <p>Opening your projects…</p>
        </div>
      </div>
    );
  if (!draft)
    return (
      <div className="production">
        <header className="prod-hero vv-hero">
          <div className="vv-wave" aria-hidden>
            {Array.from({ length: 54 }, (_, i) => (
              <i
                key={i}
                style={{
                  height:
                    10 +
                    75 *
                      Math.sin(i / 17) ** 2 *
                      (0.4 + 0.6 * Math.cos(i * 4) ** 2) +
                    "%",
                }}
              />
            ))}
          </div>
          <div>
            <p className="prod-kicker">VETELLA VOICE STUDIO</p>
            <h1>Productions</h1>
            <p>
              Write, direct and record your story. Make a version for each
              audience, from audio to captioned video.
            </p>
          </div>
          <div className="row">
            <button
              className="btn lime"
              disabled={held}
              onClick={() => {
                setError("");
                setImporting(true);
              }}
            >
              <File />
              Import script
            </button>
            <button
              className="btn ghost"
              disabled={held}
              onClick={() => {
                setError("");
                show("write");
              }}
            >
              <Spark />
              Script writer
            </button>
          </div>
        </header>
        <MediaLinks/>
        {modal === "write" && (
          <Writer
            defaults={defaults()}
            limit={Math.min(10000, plan.chars_per_script)}
            busy={busy}
            error={error}
            close={() => show("")}
            create={(p) => start(p.kind, p)}
          />
        )}
        {importing && (
          <ImportScript
            close={() => setImporting(false)}
            create={(p) => start(p.kind, p)}
            voices={voices}
            defaults={defaults()}
            limit={Math.min(10000, plan.chars_per_script)}
            busy={busy}
            error={error}
          />
        )}
        {error && (
          <p role="alert" className="note">
            {error}{" "}
            <button className="text-btn" onClick={() => reload()}>
              Retry
            </button>
          </p>
        )}
        {job && (
          <div className="prod-running">
            <p>{step?.text || msg || "A voiceover is waiting to resume."}</p>
            <Link href="/studio" className="btn small plain">
              Open generator
              <Next />
            </Link>
          </div>
        )}
        <Link className="vv-talent" href="/studio/casting">
          <Mic />
          <span>
            <b>Voice casting</b>
            <small>Find a native speaker or offer your voice</small>
          </span>
          <Next />
        </Link>
        <section className="prod-section prod-presets">
          <div className="prod-section-head">
            <h2>Start with a workflow</h2>
          </div>
          <div className="prod-templates">
            {TEMPLATES.map((t, i) => {
              const Icon = ICONS[i];
              return (
                <button
                  key={t.id}
                  disabled={held}
                  className="prod-template"
                  onClick={() => start(t.id)}
                >
                  <i>
                    <Icon />
                  </i>
                  <b>{t.name}</b>
                  <small>{t.detail}</small>
                  <Next />
                </button>
              );
            })}
          </div>
        </section>
        <section
          className={"prod-section" + (projects.length ? " has-projects" : "")}
        >
          <div className="prod-section-head">
            <h2>
              My projects <small>{projects.length}</small>
            </h2>
            <input
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {!projects.length ? (
            <div className="prod-empty">
              <File />
              <h3>Nothing in production yet</h3>
              <p>Choose a workflow above to start your first project.</p>
            </div>
          ) : (
            <div className="prod-list">
              {!projects.some((p) =>
                p.title.toLowerCase().includes(search.trim().toLowerCase()),
              ) && <p className="quiet-line">No projects match your search.</p>}
              {projects
                .filter((p) =>
                  p.title.toLowerCase().includes(search.trim().toLowerCase()),
                )
                .map((p) => (
                  <button
                    className="prod-list-item"
                    key={p.id}
                    disabled={held}
                    onClick={() => open(p)}
                  >
                    <i>
                      <File />
                    </i>
                    <span>
                      <b>{p.title}</b>
                      <small>
                        {kindName(p.kind)} · {p.scenes.length} scenes ·{" "}
                        {new Date(p.updated_at).toLocaleDateString()}
                      </small>
                    </span>
                    <Next />
                  </button>
                ))}
            </div>
          )}
        </section>
      </div>
    );
  const stats = projectStats(draft.scenes, takes),
    complete = stats.ready === draft.scenes.length && stats.ready > 0;
  return (
    <div className="production">
      <div className="prod-top">
        <button className="text-btn" disabled={held || saving} onClick={exit}>
          <Back />
          All projects
        </button>
        <span>
          {saving
            ? "Saving…"
            : dirty
              ? "Unsaved changes"
              : "Saved to your account"}
        </span>
        <button
          className="btn small"
          disabled={held || saving || !dirty}
          onClick={save}
        >
          <Tick />
          Save
        </button>
      </div>
      <header className="prod-editor-head">
        <div>
          <span className="prod-kicker">{kindName(draft.kind)}</span>
          <input
            aria-label="Project title"
            maxLength={120}
            value={draft.title}
            disabled={held}
            onChange={(e) => edit({ ...draft, title: e.target.value })}
          />
        </div>
        <button
          className="ib"
          title="Make a copy"
          aria-label="Duplicate project"
          disabled={held || saving || dirty}
          onClick={() =>
            start(draft.kind, {
              ...draft,
              title: (draft.title + " (copy)").slice(0, 120),
            })
          }
        >
          <Copy />
        </button>
        <button
          className="ib"
          aria-label="Delete project"
          disabled={held || saving}
          onClick={erase}
        >
          <Bin />
        </button>
      </header>
      <div className="prod-metrics">
        <div>
          <small>Scenes ready</small>
          <strong>
            {stats.ready}/{draft.scenes.length}
          </strong>
          <meter min={0} max={draft.scenes.length || 1} value={stats.ready} />
        </div>
        <div>
          <small>Script characters</small>
          <strong>{stats.characters.toLocaleString()}</strong>
        </div>
        <div>
          <small>Rendered length</small>
          <strong>{clock(stats.seconds)}</strong>
        </div>
      </div>
      {!voices.length && (
        <div className="prod-note">
          <Mic />
          <div>
            <b>Record a voice to render audio.</b>
            <p>You can plan the project now and add a voice when ready.</p>
          </div>
          <Link href="/studio/voices?add=1" className="btn small">
            Record
          </Link>
        </div>
      )}
      {error && (
        <p className="note" role="alert">
          {error}{" "}
          <button
            className="text-btn"
            disabled={held}
            onClick={() => {
              if (!dirty || window.confirm("Reload and discard unsaved edits?"))
                reload(draft.id);
            }}
          >
            Reload saved project
          </button>
        </p>
      )}
      <nav className="vv-tools" aria-label="Production tools">
        <button
          disabled={held || dirty || saving}
          onClick={() => {
            setError("");
            show("local");
          }}
        >
          <Globe />
          Localize
        </button>
        <button disabled={held || dirty || saving} onClick={() => show("api")}>
          <Shield />
          Project API
        </button>
        <a href="#exports">
          <Down />
          Export
        </a>
      </nav>
      {modal === "local" && (
        <Localize
          project={draft}
          models={selectable}
          limit={Math.min(10000, plan.chars_per_script)}
          close={() => show("")}
          busy={busy}
          error={error}
          create={(p) => start(p.kind, p)}
        />
      )}
      {modal === "api" && (
        <Delivery project={draft} plan={plan} close={() => show("")} />
      )}
      {video && <Video mix={video} close={() => film(null)} />}
      {mic && (
        <Narration
          {...mic}
          close={() => record(null)}
          refresh={refresh}
          save={async (t) => {
            const scene = { ...mic.scene, model_id: "manual" };
            await persist(
              {
                ...draft,
                scenes: draft.scenes.map((s) =>
                  s.id === scene.id
                    ? {
                        ...scene,
                        take: {
                          id: t.id,
                          identity: sceneIdentity(scene),
                          source: "narration",
                        },
                      }
                    : s,
                ),
              },
              true,
            );
            setTakes((old) => new Map([...old, [t.id, t]]));
            record(null);
            say("Narration saved");
          }}
        />
      )}
      <div className="prod-session">
        <div className="prod-mixhead">
          <div>
            <b>{complete ? "Ready to listen" : "Production timeline"}</b>
            <small>
              {complete
                ? "Preview includes volume and pauses."
                : "Select a scene to edit it. Timing is estimated until rendered."}
            </small>
          </div>
          <button
            className="btn lime small"
            disabled={held || saving}
            onClick={() => (complete ? bundle("listen") : prepare())}
          >
            {complete ? <Play /> : <Spark />}
            {complete
              ? exporting === "listen"
                ? "Mixing…"
                : "Play full mix"
              : "Render remaining"}
          </button>
        </div>
        <div className="prod-timeline">
          {draft.scenes.map((s, i) => {
            const t = takes.get(s.take?.id),
              ready = readyTake(s, t),
              duration = ready
                ? t.seconds
                : Math.max(1, spokenText(s).length / 14);
            return (
              <button
                key={s.id}
                className={ready ? "cut ready" : "cut"}
                style={{ flexGrow: duration }}
                title={s.title}
                onClick={() =>
                  document
                    .getElementById("cut-" + i)
                    ?.scrollIntoView({ block: "start" })
                }
              >
                <span>
                  {i + 1} · {s.title || "Scene"}
                </span>
                <small>
                  {ready ? "" : "~"}
                  {clock(Math.round(duration))}
                </small>
              </button>
            );
          })}
        </div>
      </div>
      {complete && (
        <button
          className="btn plain jump-export"
          onClick={() =>
            document
              .getElementById("exports")
              ?.scrollIntoView({ block: "start" })
          }
        >
          <Down />
          Go to exports
        </button>
      )}
      {review && (
        <Sheet open title="Review generation" onClose={() => setReview(null)}>
          <div className="script-form">
            <b>
              {review.queue.length} scenes · {review.chars.toLocaleString()}{" "}
              characters
            </b>
            <p>
              {review.slots} renders available · {review.left.toLocaleString()}{" "}
              characters remaining this month
            </p>
            {review.issues.map((x) => (
              <p className="note" key={x}>
                {x}
              </p>
            ))}
            {review.queue.map(({ scene, voice, engine, index }) => (
              <div className="review-row" key={scene.id}>
                <b>
                  {index}. {scene.title}
                </b>
                <small>
                  {voice.name} · {languageName(scene.language)} · {engine.name}
                </small>
              </div>
            ))}
            {review.providers.length > 0 && (
              <>
                <strong>Voice and script processing</strong>
                <p>
                  Online models receive the selected recordings and scripts.
                  Only proceed with each speaker’s permission.
                </p>
                {review.providers.map((x) => (
                  <p key={x}>{x}</p>
                ))}
              </>
            )}
            {review.issues.length ? (
              <button className="btn plain" onClick={() => setReview(null)}>
                Back to editing
              </button>
            ) : (
              <button
                className="btn"
                disabled={held || saving || !review.queue.length}
                onClick={runQueue}
              >
                <Spark />
                Start rendering
              </button>
            )}
          </div>
        </Sheet>
      )}
      {queue && (
        <div className="queue-progress" role="status">
          <span>
            <b>
              {queue.at} / {queue.total} · {queue.title}
            </b>
            <small>
              {step?.text || "Preparing scene"} · Keep this tab open
            </small>
          </span>
          {queue.total > 1 && (
            <button
              className="btn plain small"
              disabled={queue.stopping}
              onClick={() => {
                stop.current = true;
                setQueue({ ...queue, stopping: true });
              }}
            >
              {queue.stopping ? "Stopping…" : "Stop after scene"}
            </button>
          )}
        </div>
      )}
      {!queue && (msg || job) && (
        <div className="prod-running" role="status">
          <div>
            <b>{step?.text || "Voiceover status"}</b>
            <p>{msg || "The scene is being rendered. Keep this tab open."}</p>
          </div>
          {job && !step && (
            <div className="row">
              <button className="btn small" onClick={() => make(job)}>
                Retry
              </button>
              <button className="btn small plain" onClick={drop}>
                Discard
              </button>
            </div>
          )}
        </div>
      )}
      <div className="prod-workspace">
        <section className="prod-scenes">
          <div className="prod-section-head">
            <button
              className="text-btn"
              disabled={held}
              onClick={() => setGuide(true)}
            >
              <Book />
              Pronunciation guide
              {draft.scenes[0]?.pronunciations?.length
                ? " (" + draft.scenes[0].pronunciations.length + ")"
                : ""}
            </button>
            {guide && (
              <Pronunciation
                scenes={draft.scenes}
                close={() => setGuide(false)}
                apply={(pronunciations) => {
                  edit({
                    ...draft,
                    scenes: draft.scenes.map((s) => ({ ...s, pronunciations })),
                  });
                  setGuide(false);
                }}
              />
            )}
            <button
              className="btn small plain"
              disabled={held || draft.scenes.length >= MAX_SCENES}
              onClick={() =>
                edit({
                  ...draft,
                  scenes: [
                    ...draft.scenes,
                    {
                      ...newScene(
                        `Scene ${draft.scenes.length + 1}`,
                        "",
                        voice?.id || "",
                        language,
                        model?.id,
                      ),
                      pronunciations: draft.scenes[0]?.pronunciations,
                    },
                  ],
                })
              }
            >
              <Plus />
              Scene
            </button>
          </div>
          {draft.scenes.map((s, i) => {
            const take = takes.get(s.take?.id),
              good = readyTake(s, take);
            const engine = selectable.find((m) => m.id === s.model_id),
              speaker = voices.find((v) => v.id === s.voice_id);
            const matching = voiceovers.filter(
              (t) =>
                t.script.trim() === spokenText(s) &&
                t.voice_id === s.voice_id &&
                t.language === s.language &&
                t.id !== s.take?.id,
            );
            return (
              <article className="prod-scene" id={"cut-" + i} key={s.id}>
                <header>
                  <span className="prod-num">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <input
                    aria-label={`Scene ${i + 1} title`}
                    value={s.title}
                    maxLength={100}
                    disabled={held}
                    onChange={(e) => change(s.id, { title: e.target.value })}
                  />
                  <span className={good ? "prod-status ready" : "prod-status"}>
                    {good ? "Ready" : s.take ? "Needs render" : "Draft"}
                  </span>
                </header>
                <textarea
                  aria-label={`Scene ${i + 1} script`}
                  placeholder="Write this scene's narration…"
                  value={s.script}
                  maxLength={10000}
                  disabled={held}
                  onChange={(e) => change(s.id, { script: e.target.value })}
                />
                {spokenText(s) !== s.script.trim() && (
                  <p className="spoken-preview">
                    <b>Read as</b> {spokenText(s)}
                  </p>
                )}
                <div className="prod-controls">
                  <label>
                    Voice
                    <select
                      value={s.voice_id}
                      disabled={held}
                      onChange={(e) =>
                        change(s.id, { voice_id: e.target.value })
                      }
                    >
                      <option value="">Choose a voice</option>
                      {s.voice_id && !speaker && (
                        <option value={s.voice_id}>Unavailable voice</option>
                      )}
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Language
                    <select
                      value={s.language}
                      disabled={held}
                      onChange={(e) =>
                        change(s.id, {
                          language: e.target.value,
                          model_id: engine?.languages.includes(e.target.value)
                            ? s.model_id
                            : selectable.find((m) =>
                                m.languages.includes(e.target.value),
                              )?.id || "manual",
                        })
                      }
                    >
                      {LANGUAGES.map(([id, n]) => (
                        <option key={id} value={id}>
                          {n}
                          {selectable.some((m) => m.languages.includes(id))
                            ? ""
                            : " · record"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Speech model
                    <select
                      value={s.model_id}
                      disabled={held}
                      onChange={(e) =>
                        change(s.id, { model_id: e.target.value })
                      }
                    >
                      <option value="manual">Record yourself</option>
                      {!engine && s.model_id !== "manual" && (
                        <option value={s.model_id}>Unavailable model</option>
                      )}
                      {selectable.map((m) => (
                        <option
                          key={m.id}
                          value={m.id}
                          disabled={!m.languages.includes(s.language)}
                        >
                          {m.name}
                          {m.languages.includes(s.language)
                            ? ""
                            : " (language unsupported)"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Pause after scene
                    <select
                      value={s.pause}
                      disabled={held}
                      onChange={(e) =>
                        change(s.id, { pause: Number(e.target.value) })
                      }
                    >
                      {[0, 0.25, 0.5, 1, 1.5, 2, 3, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}s
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="prod-gain">
                  Mix volume
                  <input
                    type="range"
                    min="-12"
                    max="6"
                    step="1"
                    value={s.gain || 0}
                    onChange={(e) =>
                      change(s.id, { gain: Number(e.target.value) })
                    }
                    disabled={held}
                  />
                  <span>
                    {s.gain > 0 ? "+" : ""}
                    {s.gain || 0} dB
                  </span>
                </label>
                <div className="prod-scene-info">
                  {spokenText(s).length > plan.chars_per_script && (
                    <span className="bad">
                      Over the {plan.chars_per_script} character limit for this
                      scene
                    </span>
                  )}
                  <span>
                    {spokenText(s).length.toLocaleString()} characters ·{" "}
                    {good
                      ? clock(take.seconds)
                      : "~" + clock(Math.round(spokenText(s).length / 14))}
                  </span>
                  {engine && !engine.languages.includes(s.language) && (
                    <span className="bad">
                      Choose a model that speaks {languageName(s.language)}
                    </span>
                  )}
                  {s.model_id === "manual" && !good && (
                    <span>
                      {speaker?.relationship === "self"
                        ? "Record your own narration for this scene."
                        : "Choose your own saved voice to record this scene."}
                    </span>
                  )}
                  {s.take?.source === "narration" && good && (
                    <span>Original narration</span>
                  )}
                  {s.take?.source === "library" && good && (
                    <span>Library take · original model not recorded</span>
                  )}
                </div>
                <div className="prod-scene-actions">
                  <div className="row">
                    {speaker?.relationship === "self" && (
                      <button
                        className={
                          "btn small " +
                          (s.model_id === "manual" ? "" : "plain")
                        }
                        disabled={
                          held ||
                          dirty ||
                          saving ||
                          !s.script.trim() ||
                          spokenText(s).length > plan.chars_per_script
                        }
                        onClick={() => {
                          setTrack(null);
                          record({ scene: s, speaker });
                        }}
                      >
                        <Mic />
                        Record line
                      </button>
                    )}
                    {s.model_id !== "manual" && (
                      <button
                        className="btn small"
                        disabled={
                          held ||
                          saving ||
                          !speaker ||
                          !engine?.languages.includes(s.language) ||
                          !s.script.trim() ||
                          spokenText(s).length > plan.chars_per_script
                        }
                        onClick={() => prepare(s)}
                      >
                        {good ? <Redo /> : <Spark />}
                        {good ? "Render again" : "Render"}
                      </button>
                    )}
                    {good && (
                      <>
                        <button
                          className="btn small plain"
                          onClick={() =>
                            play({
                              id: take.id,
                              title: s.title || "Scene",
                              sub: `${speaker?.name || "Voice"}, ${languageName(s.language)}`,
                              voice: speaker,
                              seconds: take.seconds,
                              load: () => voiceoverAudio(take),
                            })
                          }
                        >
                          <Play />
                          Listen
                        </button>
                        <button
                          className="ib"
                          aria-label="Download scene"
                          onClick={async () => {
                            try {
                              saveFile(
                                await voiceoverAudio(take),
                                fileName(s.title || "scene", "mp3"),
                              );
                            } catch (e) {
                              setError(e.message);
                            }
                          }}
                        >
                          <Down />
                        </button>
                      </>
                    )}
                  </div>
                  <div className="row move">
                    <button
                      className="ib"
                      disabled={held || i === 0}
                      aria-label="Move scene up"
                      onClick={() =>
                        edit({
                          ...draft,
                          scenes: moveScene(draft.scenes, i, -1),
                        })
                      }
                    >
                      <Up />
                    </button>
                    <button
                      className="ib"
                      disabled={held || i === draft.scenes.length - 1}
                      aria-label="Move scene down"
                      onClick={() =>
                        edit({
                          ...draft,
                          scenes: moveScene(draft.scenes, i, 1),
                        })
                      }
                    >
                      <Down />
                    </button>
                    <button
                      className="ib"
                      disabled={held || draft.scenes.length <= 1}
                      aria-label="Remove scene"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Remove this scene from the project? Its audio remains in your Library.",
                          )
                        )
                          edit({
                            ...draft,
                            scenes: draft.scenes.filter((x) => x.id !== s.id),
                          });
                      }}
                    >
                      <Bin />
                    </button>
                  </div>
                </div>
                {!good && matching.length > 0 && (
                  <div className="prod-reuse">
                    <label>
                      Reuse matching audio from Library
                      <select
                        disabled={held || saving}
                        value=""
                        onChange={(e) => attach(s, e.target.value)}
                      >
                        <option value="">
                          Choose previously generated take…
                        </option>
                        {matching.map((t) => (
                          <option key={t.id} value={t.id}>
                            {new Date(t.created_at).toLocaleString()} ·{" "}
                            {clock(t.seconds)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </article>
            );
          })}
        </section>
        <aside className="prod-export" id="exports">
          <div className="prod-export-card">
            <i className="prod-export-icon">
              <Down />
            </i>
            <h2>Export production</h2>
            <p>
              The full mix includes pauses and volume adjustments. Individual
              downloads keep the original levels.
            </p>
            <meter min={0} max={draft.scenes.length || 1} value={stats.ready} />
            <small>
              {complete
                ? "All scenes are ready"
                : `${stats.ready} of ${draft.scenes.length} scenes ready`}
            </small>
            <button
              className="btn plain wide"
              disabled={held || !complete}
              onClick={() => bundle("video")}
            >
              <Screen />
              {exporting === "video" ? "Preparing…" : "Captioned video"}
            </button>
            <button
              className="btn lime wide"
              disabled={held || !complete}
              onClick={() => bundle("mp3")}
            >
              <Down />
              {exporting === "mp3" ? "Exporting…" : "Full audio · MP3"}
            </button>
            <button
              className="btn plain wide"
              disabled={held || !complete}
              onClick={() => bundle("wav")}
            >
              {exporting === "wav" ? "Exporting…" : "Full audio · WAV"}
            </button>
            <button
              className="btn plain wide"
              disabled={held || !complete}
              onClick={() => bundle("srt")}
            >
              Scene captions · SRT
            </button>
            <button
              className="btn plain wide"
              disabled={held}
              onClick={() => bundle("txt")}
            >
              Script · TXT
            </button>
            <p className="prod-small">
              MP3 and WAV assembly runs on your device. Keep projects under 20
              minutes for reliable mobile exports.
            </p>
          </div>
          <div className="prod-trust">
            <Shield />
            <p>
              Use only voices you have permission to use. Review the speech
              provider before rendering.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
