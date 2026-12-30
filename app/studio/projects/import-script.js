"use client";
import { useMemo, useState } from "react";
import { Sheet } from "@/components/sheet";
import { File, Next } from "@/components/icons";
import { parseScript } from "@/lib/production-tools.mjs";
import { newScene } from "@/lib/production.mjs";

export default function ImportScript({
  close,
  create,
  voices,
  defaults,
  limit,
  busy,
  error,
}) {
  const [title, setTitle] = useState(""),
    [text, setText] = useState(""),
    [dialogue, setDialogue] = useState(true),
    [cast, setCast] = useState({}),
    [fileError, setFileError] = useState("");
  const parsed = useMemo(() => {
    try {
      return { parts: parseScript(text, dialogue, limit) };
    } catch (e) {
      return { parts: [], error: e.message };
    }
  }, [text, dialogue, limit]);
  const roles = [...new Set(parsed.parts.map((p) => p.role))];
  function assigned(name) {
    return Object.hasOwn(cast, name) ? cast[name] : defaults.voice;
  }
  async function upload(file) {
    if (!file) return;
    try {
      if (file.size > 240000) throw Error("Choose a text file up to 240 KB.");
      const content = await file.text();
      if (content.includes("\0"))
        throw Error("Save the script as plain text first.");
      setText(content);
      setFileError("");
    } catch (e) {
      setFileError(e.message);
    }
  }
  return (
    <Sheet
      open
      title="Import a script"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="script-form">
        <label>
          Project title
          <input
            maxLength={120}
            placeholder="Untitled production"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="mode-switch">
          {["Dialogue", "Narration"].map((name, i) => (
            <button
              key={name}
              aria-pressed={dialogue === (i === 0)}
              onClick={() => setDialogue(i === 0)}
            >
              {name}
            </button>
          ))}
        </div>
        <p>
          {dialogue
            ? "Start each line with a speaker’s name and a colon. Unlabelled lines go to the narrator."
            : "Each non-empty line becomes a scene. Long lines split at your plan limit."}
        </p>
        <textarea
          aria-label="Script to import"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFileError("");
          }}
          placeholder={
            dialogue
              ? "Host: Welcome back to Kampala.\nGuest: It’s good to be here."
              : "Paste your narration here…"
          }
        />
        <div className="row">
          <label className="btn small plain">
            <File />
            Open text file
            <input
              className="sr"
              type="file"
              accept=".txt,.md,text/plain"
              onChange={(e) => {
                upload(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </label>
          <span>{parsed.parts.length} / 24 scenes</span>
        </div>
        {roles.length > 0 && (
          <>
            <h3>Assign voices</h3>
            {roles.map((role) => (
              <label key={role}>
                {role}
                <select
                  value={assigned(role)}
                  onChange={(e) => setCast({ ...cast, [role]: e.target.value })}
                >
                  <option value="">Choose later</option>
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </>
        )}
        {(error || parsed.error || fileError) && (
          <p role="alert" className="note">
            {fileError || parsed.error || error}
          </p>
        )}
        <button
          className="btn"
          disabled={busy || !parsed.parts.length || !!fileError}
          onClick={() =>
            create({
              title: title.trim() || "Untitled production",
              kind: dialogue ? "podcast" : "custom",
              scenes: parsed.parts.map((p) =>
                newScene(
                  p.role,
                  p.text,
                  assigned(p.role),
                  defaults.language,
                  defaults.model,
                ),
              ),
            })
          }
        >
          Create project
          <Next />
        </button>
      </div>
    </Sheet>
  );
}
