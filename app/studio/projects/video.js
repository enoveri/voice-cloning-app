"use client";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/sheet";
import { saveFile, fileName } from "@/lib/save";
import { captionCues } from "@/lib/creative.mjs";

const sizes = {
  "Vertical 9:16": [720, 1280],
  "Landscape 16:9": [1280, 720],
  "Square 1:1": [900, 900],
};
const colors = {
  Indigo: ["#09143f", "#283edc", "#ceff6f"],
  Forest: ["#062d29", "#027666", "#ffdc92"],
  Ember: ["#330d22", "#b73823", "#ffeec6"],
};
function paint(canvas, mix, theme, asset, cues, t) {
  const c = canvas.getContext("2d"),
    { width: w, height: h } = canvas,
    [dark, light, accent] = colors[theme];
  const grad = c.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, dark);
  grad.addColorStop(1, light);
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);
  if (asset) {
    const aw = asset.videoWidth || asset.naturalWidth || asset.width,
      ah = asset.videoHeight || asset.naturalHeight || asset.height;
    if (aw && ah) {
      const scale = Math.max(w / aw, h / ah);
      c.drawImage(
        asset,
        (w - aw * scale) / 2,
        (h - ah * scale) / 2,
        aw * scale,
        ah * scale,
      );
    }
    const shade = c.createLinearGradient(0, h * 0.35, 0, h);
    shade.addColorStop(0, "#03081900");
    shade.addColorStop(1, "#030819ec");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
  } else {
    c.fillStyle = accent;
    c.textAlign = "center";
    c.font = "bold 32px sans-serif";
    c.fillText(mix.title, w * 0.5, h * 0.18, w * 0.84);
    for (let i = 0; i < 53; i++) {
      const at = Math.max(0, Math.floor(t * mix.rate) + (i - 26) * 400);
      let peak = 0;
      for (let j = 0; j < 400; j += 4)
        peak = Math.max(peak, Math.abs(mix.samples[at + j] || 0));
      const amp = Math.min(1, peak * 3) * h * 0.12 + 3;
      c.fillRect(w * (0.105 + i * 0.015), h * 0.39 - amp, w * 0.008, 2 * amp);
    }
  }
  const cue = cues.find((q) => q.from <= t && t < q.to);
  if (cue) {
    c.textAlign = "center";
    c.font = "bold " + (w > h ? 52 : 46) + "px sans-serif";
    let line = "",
      lines = [];
    for (const word of cue.text.split(" ")) {
      if (line && c.measureText(line + " " + word).width > w * 0.82) {
        lines.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    lines.push(line);
    c.fillStyle = "white";
    c.shadowColor = "#000";
    c.shadowBlur = 12;
    lines.forEach((s, i) =>
      c.fillText(
        s,
        w / 2,
        h * 0.76 + (i - (lines.length - 1) / 2) * 59,
        w * 0.85,
      ),
    );
    c.shadowBlur = 0;
  }
  c.fillStyle = accent;
  c.fillRect(0, h - 8, (w * t) / mix.seconds, 8);
}

export default function Video({ mix, close }) {
  const canvas = useRef(null),
    stop = useRef(null);
  const [shape, resize] = useState(Object.keys(sizes)[0]),
    [theme, color] = useState("Indigo"),
    [asset, attach] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [progress, set] = useState(0),
    [loading, load] = useState(false),
    [file, result] = useState(null);
  const [w, h] = sizes[shape],
    cues = captionCues(mix.scenes, w > h ? 55 : 34);
  const serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
      stop.current?.();
    },
    [],
  );
  useEffect(
    () => () => {
      if (asset) {
        asset.pause?.();
        URL.revokeObjectURL(asset.src);
      }
    },
    [asset],
  );
  useEffect(() => {
    result(null);
    paint(canvas.current, mix, theme, asset, cues, 0);
  }, [shape, theme, asset]);
  async function choose(f) {
    const id = ++serial.current;
    attach(null);
    fail("");
    load(false);
    result(null);
    if (!f) return;
    const url = URL.createObjectURL(f),
      v = f.type.startsWith("video/"),
      el = document.createElement(v ? "video" : "img");
    load(true);
    if (v) el.localFile = f;
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    el[v ? "onloadeddata" : "onload"] = () => {
      if (id !== serial.current) return URL.revokeObjectURL(url);
      attach(el);
      load(false);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      if (id === serial.current) {
        fail("Unsupported media. Try a JPEG, MP4 or WebM.");
        load(false);
      }
    };
    el.src = url;
  }
  const [url, preview] = useState("");
  useEffect(() => {
    if (!file) {
      preview("");
      return;
    }
    const src = URL.createObjectURL(file.blob);
    preview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  async function render() {
    const controller = new AbortController();
    stop.current = () => controller.abort();
    wait(true);
    set(0);
    fail("");
    result(null);
    try {
      const { encodeVideo } = await import("@/lib/encode-video");
      const { blob, ext } = await encodeVideo(
        canvas.current,
        mix,
        asset?.localFile,
        (t, frame) => {
          controller.signal.throwIfAborted();
          paint(canvas.current, mix, theme, frame || asset, cues, t);
          set(Math.floor((t * 100) / mix.seconds));
        },
        controller.signal,
      );
      if (!controller.signal.aborted)
        result({ blob, name: fileName(mix.title, ext) });
    } catch (e) {
      if (!controller.signal.aborted)
        fail(e.message || "Video export failed. Try a different browser.");
    } finally {
      wait(false);
      stop.current = null;
    }
  }
  return (
    <Sheet open wide title="Captioned video" onClose={close}>
      <div className="vv-film">
        {url && (
          <video
            className="vv-review"
            aria-label="Finished video"
            playsInline
            controls
            src={url}
          />
        )}
        <canvas
          hidden={!!url}
          style={url ? { display: "none" } : undefined}
          ref={canvas}
          width={w}
          height={h}
          aria-label="Caption preview"
        />
        <div className="script-form">
          <label>
            Format
            <select
              disabled={busy}
              value={shape}
              onChange={(e) => resize(e.target.value)}
            >
              {Object.keys(sizes).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Palette
            <select
              disabled={busy}
              value={theme}
              onChange={(e) => color(e.target.value)}
            >
              {Object.keys(colors).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Optional image or video you have rights to
            <input
              disabled={busy}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/*"
              onChange={(e) => choose(e.target.files?.[0])}
            />
          </label>
          {asset && (
            <button
              className="text-btn"
              disabled={busy}
              onClick={(e) => {
                e.target.closest(".script-form").querySelector("input").value =
                  "";
                choose(null);
              }}
            >
              Remove media
            </button>
          )}
          <p>
            Media stays on this device. Your mix replaces the original audio.
            Video is cropped to fill, then trimmed or held on the last frame.
            Captions follow approximate scene timing.
          </p>
          <p>
            Duration · {mix.seconds.toFixed(1)}s · {w} × {h} · 24 fps. Keep this
            tab open during export.
          </p>
          {error && (
            <p className="note" role="alert">
              {error}
            </p>
          )}
          {busy ? (
            <button className="btn plain" onClick={() => stop.current?.()}>
              Cancel export · {progress}%
            </button>
          ) : file ? (
            <button
              className="btn"
              onClick={() => saveFile(file.blob, file.name)}
            >
              Download video
            </button>
          ) : (
            <button disabled={loading} className="btn" onClick={render}>
              {loading ? "Reading media…" : "Create video"}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
