"use client";
import { useState, useEffect, useRef } from "react";
import { Sheet } from "@/components/sheet";
import { readRecording, toMp3 } from "@/lib/audio";
import { startVoiceover, saveVoiceover, failVoiceover } from "@/lib/cloud";
import { spokenText } from "@/lib/production.mjs";
import { languageName } from "@/lib/config";

export default function Narration({ scene, speaker, save, close, refresh }) {
  const live = useRef(null),
    gone = useRef(false);
  const [status, set] = useState(""),
    [clip, load] = useState(null),
    [url, preview] = useState(""),
    [error, fail] = useState(""),
    [seconds, time] = useState(0);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      live.current?.();
    };
  }, []);
  useEffect(() => {
    if (!clip) {
      preview("");
      return;
    }
    const src = URL.createObjectURL(clip);
    preview(src);
    return () => URL.revokeObjectURL(src);
  }, [clip]);
  async function record() {
    set("request");
    fail("");
    load(null);
    time(0);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (gone.current) return release();
      const rec = new MediaRecorder(stream),
        chunks = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.start();
      const clock = setInterval(() => time((v) => v + 1), 1000);
      const timer = setTimeout(() => live.current?.(), 90000);
      function end() {
        clearTimeout(timer);
        clearInterval(clock);
        release();
        live.current = null;
      }
      live.current = () => {
        if (rec.state !== "inactive") rec.stop();
        end();
      };
      rec.onstop = () => {
        end();
        if (gone.current) return;
        set("");
        if (chunks.length) load(new Blob(chunks, { type: rec.mimeType }));
        else fail("No audio received. Check the microphone.");
      };
      rec.onerror = () => {
        end();
        set("");
        fail("Recording interrupted. Try again.");
      };
      set("record");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      fail("Allow microphone access in a browser with recording support.");
      set("");
    }
  }
  async function submit() {
    set("save");
    fail("");
    let row, saved;
    try {
      const { samples, rate, seconds } = await readRecording(clip);
      if (seconds < 0.4 || !samples.some((x) => Math.abs(x) > 0.005))
        throw Error("Audio too short or silent. Try again.");
      const mp3 = await toMp3(samples, rate);
      row = await startVoiceover(
        scene.voice_id,
        spokenText(scene),
        scene.language,
      );
      saved = await saveVoiceover(row, mp3, seconds);
      await save(saved);
    } catch (e) {
      if (row && !saved) await failVoiceover(row.id).catch(() => {});
      if (saved) load(null);
      fail(
        saved
          ? "Take saved to Library. Reload the project and attach it from there."
          : e.message,
      );
    } finally {
      set("");
      refresh();
    }
  }
  return (
    <Sheet
      open
      title="Record narration"
      onClose={() => {
        if (status !== "save") close();
      }}
    >
      <div className="script-form">
        <b>
          {speaker.name} · {languageName(scene.language)}
        </b>
        <blockquote dir="auto">{spokenText(scene)}</blockquote>
        <p>
          Record only your own voice. Review up to 90 seconds before saving.
          Saving adds one voiceover to your private Library and uses your plan’s
          script and character allowance.
        </p>
        {url && <audio controls src={url} />}
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
        {status === "record" ? (
          <button className="btn danger" onClick={() => live.current?.()}>
            Stop · {seconds}s
          </button>
        ) : (
          <button className="btn plain" disabled={!!status} onClick={record}>
            {clip ? "Record again" : "Start microphone"}
          </button>
        )}
        {clip && (
          <button className="btn" disabled={!!status} onClick={submit}>
            {status === "save" ? "Saving…" : "Save my take"}
          </button>
        )}
      </div>
    </Sheet>
  );
}
