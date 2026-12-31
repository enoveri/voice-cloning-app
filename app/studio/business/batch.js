"use client";
import { useState, useEffect, useRef } from "react";
import { narrators } from "@/lib/engines/narrators.mjs";
import { narrate } from "@/lib/engines/narrate";
import { encode } from "@/lib/audio";
import { saveFile } from "@/lib/save";
import { lines } from "@/lib/business.mjs";
import { business } from "@/lib/cloud";
import { prepare } from "../licensing/audio";
import { Down, Play, Stop } from "@/components/icons";

const options = narrators
  .filter((m) => !m.remote)
  .flatMap((model) =>
    model.voices.map(([voice, name]) => ({
      model,
      voice,
      label:
        (model.lang === "lg" ? "Luganda" : "English") +
        " · " +
        name +
        " · " +
        model.name,
    })),
  );
export default function Batch({ jobs, refresh, onBusy }) {
  const [text, set] = useState(""),
    [ix, select] = useState(0),
    [status, tell] = useState(""),
    [error, fail] = useState(""),
    [files, show] = useState([]),
    [busy, work] = useState(false),
    [packing, pack] = useState(false);
  const current = useRef(null),
    urls = useRef([]);
  const { voice, model, label } = options[ix];
  const clear = () => {
    urls.current.forEach(URL.revokeObjectURL);
    urls.current = [];
  };
  useEffect(
    () => () => {
      current.current?.abort();
      clear();
    },
    [],
  );
  const [reviewed, mark] = useState([]);
  const queue = jobs.filter((j) => !j.finished);
  const approved = queue.filter((j) => reviewed.includes(j.id));
  async function start(api) {
    if (busy) return;
    let uploaded = false;
    const ctrl = new AbortController();
    current.current = ctrl;
    try {
      const tasks = api ? approved : lines(text).map((script) => ({ script }));
      if (!tasks.length) return;
      work(true);
      onBusy(true);
      fail("");
      clear();
      show([]);
      for (const [i, task] of tasks.entries()) {
        const progress = (s) => tell(i + 1 + " / " + tasks.length + " · " + s);
        const { samples, rate } = await narrate({
          voice,
          model,
          text: task.script,
          signal: ctrl.signal,
          progress,
          speed: 1,
        });
        ctrl.signal.throwIfAborted();
        const name = String(i + 1).padStart(3, "0") + ".wav";
        const wav = encode(samples, rate, name);
        const url = URL.createObjectURL(wav);
        urls.current.push(url);
        show((old) => [...old, { url, wav, script: task.script, name, label }]);
        if (api) {
          const audio = await prepare(wav, false);
          ctrl.signal.throwIfAborted();
          await business("finish", { id: task.id, narrator: label, audio });
          uploaded = true;
        }
      }
      tell(
        tasks.length +
          " files ready" +
          (api ? " · Available through the requesting keys" : ""),
      );
    } catch (e) {
      tell("");
      fail(
        ctrl.signal.aborted
          ? "Stopped. Completed files are still available."
          : e.message,
      );
    } finally {
      if (uploaded) await refresh();
      work(false);
      onBusy(false);
    }
  }
  async function download() {
    pack(true);
    try {
      const { zipSync, strToU8 } = await import("fflate");
      const data = {
        "manifest.json": strToU8(
          JSON.stringify(
            files.map(({ script, label, name }) => ({ script, label, name })),
            null,
            2,
          ),
        ),
      };
      for (const f of files)
        data[f.name] = new Uint8Array(await f.wav.arrayBuffer());
      saveFile(
        new Blob([zipSync(data, { level: 0 })], { type: "application/zip" }),
        "narration.zip",
      );
    } catch (e) {
      fail("Could not package the batch. Download takes individually.");
    } finally {
      pack(false);
    }
  }
  return (
    <div className="biz-grid">
      <section className="biz-card">
        <h2>Batch narration</h2>
        <p>
          One script per line, up to 200 lines of 350 characters. Paste text or
          load a plain text file. Keep this tab open.
        </p>
        <label>
          Voice pack
          <select
            disabled={busy}
            value={ix}
            onChange={(e) => select(+e.target.value)}
          >
            {options.map(({ label }, i) => (
              <option key={i} value={i}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <small>
          Runs locally · {model.size} MB on first use ·{" "}
          <a href="/speech/credits.txt" target="_blank" rel="noreferrer">
            Model credits
          </a>
        </small>
        <label>
          Scripts
          <textarea
            rows={6}
            value={text}
            disabled={busy}
            onChange={(e) => set(e.target.value)}
            placeholder={"Welcome to our service.\nPress one for support."}
          />
        </label>
        <input
          aria-label="Load scripts"
          type="file"
          disabled={busy}
          accept=".txt,text/plain"
          onChange={async (e) => {
            const f = e.target.files[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 300000)
              return fail("Choose a text file under 300 KB.");
            set(await f.text());
            fail("");
          }}
        />
        {busy ? (
          <button className="btn" onClick={() => current.current.abort()}>
            <Stop />
            Stop batch
          </button>
        ) : (
          <button
            className="btn lime"
            disabled={!text.trim() || packing}
            onClick={() => start(false)}
          >
            <Play />
            Generate WAV files
          </button>
        )}
        <p role="status">{status}</p>
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        <small>
          Save files before leaving this tab. Large batches need more device
          memory.
        </small>
      </section>
      <section className="biz-card">
        <h2>API inbox · {queue.length}</h2>
        <p>
          Select the scripts you approve. Processing sends the resulting MP3s to
          the corresponding key holders using the selected narrator.
        </p>
        <div className="biz-scroll">
          {queue.map((j) => (
            <article key={j.id}>
              <label className="biz-check">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={reviewed.includes(j.id)}
                  onChange={(e) =>
                    mark(
                      e.target.checked
                        ? [...reviewed, j.id]
                        : reviewed.filter((id) => id !== j.id),
                    )
                  }
                />
                <span>
                  <b>{j.label}</b>
                  <br />
                  {j.script}
                </span>
              </label>
            </article>
          ))}
        </div>
        {queue.length > 0 ? (
          <button
            className="btn"
            disabled={busy || packing || !approved.length}
            onClick={() => start(true)}
          >
            Render and release {approved.length} selected
          </button>
        ) : (
          <small>Submit a job from the Developers tab.</small>
        )}
        <h2>Generated files · {files.length}</h2>
        {files.length > 0 && (
          <>
            <button
              className="btn plain"
              disabled={packing || busy}
              onClick={download}
            >
              <Down />
              Download ZIP
            </button>
            <div className="biz-scroll">
              {files.map((f) => (
                <article key={f.url}>
                  <a download={f.name} href={f.url}>
                    {f.name}
                  </a>
                  <p>{f.script}</p>
                  <audio controls preload="none" src={f.url} />
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
