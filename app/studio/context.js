"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { db, failVoiceover, loadAccount, saveVoiceover, startVoiceover, voiceSample } from "@/lib/cloud";
import { loadEngine } from "@/lib/engines";
import { encode, join, printOf, toMp3 } from "@/lib/audio";
import { languageName } from "@/lib/config";
import { split } from "@/lib/split";

const Studio = createContext(null);
export const useStudio = () => useContext(Studio);
const keep = { get: (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

export function StudioProvider({ children }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [voiceId, pickVoice] = useState("");
  const [language, pickLanguage] = useState("en");
  const [script, writeScript] = useState("");
  const [track, setTrack] = useState(null);
  const [toast, setToast] = useState("");
  const setVoiceId = useCallback((id) => { pickVoice(id); keep.set("vetella-voice-id", id); }, []);
  const setLanguage = (id) => { pickLanguage(id); keep.set("vetella-voice-language", id); };
  const setScript = (t) => { writeScript(t); keep.set("vetella-voice-draft", t); };
  useEffect(() => { pickVoice(keep.get("vetella-voice-id")); pickLanguage(keep.get("vetella-voice-language") || "en"); writeScript(keep.get("vetella-voice-draft")); }, []);
  const say = useCallback((text) => setToast({ text, at: Date.now() }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);

  const refresh = useCallback(async () => {
    try {
      const [account, engine] = await Promise.all([loadAccount(), loadEngine()]);
      setData({ ...account, engine }); setError("");
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    db.auth.getSession().then(({ data: d }) => {
      if (!d.session) return router.replace("/sign-in");
      setEmail(d.session.user.email);
      refresh();
    });
    const { data: sub } = db.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") router.replace("/sign-in"); });
    return () => sub.subscription.unsubscribe();
  }, [refresh, router]);

  // Opens a sound in the player. `load` returns the audio the first time it is needed.
  const play = useCallback((t) => setTrack((now) => (now?.id === t.id ? { ...now, ping: Date.now() } : { ...t, ping: Date.now() })), []);
  const maker = useMaker({ data, refresh, play });
  const voice = data && (data.voices.find((v) => v.id === voiceId) || data.voices[0]);
  const lang = data && !data.engine.languages.includes(language) ? "en" : language;
  return <Studio.Provider value={{ ...data, ready: !!data, error, email, refresh, voice, setVoiceId, language: lang, setLanguage, script, setScript, track, setTrack, play, toast, say, ...maker }}>{children}</Studio.Provider>;
}

// Lives above the pages, so a voiceover carries on while someone looks at another tab.
function useMaker({ data, refresh, play }) {
  const [step, setStep] = useState(null);
  const [job, setJob] = useState(null);
  const [msg, setMsg] = useState("");
  const running = useRef(false);
  useEffect(() => {
    if (!step) return;
    const hold = (e) => e.preventDefault();
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [step]);

  // A job keeps its finished parts, so a failed one can carry on where it stopped.
  async function make(j, ask) {
    if (running.current) return;
    running.current = true; setMsg("");
    try {
      if (!j) {
        setStep({ text: "Getting ready", at: 0 });
        const parts = split(ask.script, data.engine.maxChars);
        const row = await startVoiceover(ask.voice.id, ask.script, ask.language);
        j = { row, engine: data.engine, parts, clips: [], voice: ask.voice, seed: 1 + Math.floor(Math.random() * 1e6) };
        setJob(j);
      }
      const { row, parts, clips } = j;
      const many = parts.length > 1;
      setStep({ text: "Loading the voice", at: clips.length / parts.length, done: clips.length, of: parts.length });
      const sample = j.engine.server ? null : await voiceSample(j.voice);
      while (clips.length < parts.length) {
        setStep({ text: many ? `Speaking part ${clips.length + 1} of ${parts.length}` : "Speaking your script", at: clips.length / parts.length, done: clips.length, of: parts.length });
        clips.push(await j.engine.generate({ row, index: clips.length, text: parts[clips.length].text, sample, language: row.language, seed: j.seed }));
      }
      setStep({ text: "Finishing the audio", at: 0.97, done: parts.length, of: parts.length });
      const { samples, rate, seconds } = await join(clips, parts.map((p) => p.pause));
      const mp3 = await toMp3(samples, rate);
      let saved = true;
      try { await saveVoiceover(row, mp3, seconds); } catch { saved = false; }
      play({ id: row.id, title: row.title, sub: `${j.voice.name}, ${languageName(row.language)}`, voice: j.voice, seconds, load: async () => mp3, wav: async () => encode(samples, rate, "voiceover.wav"), wave: printOf(samples, 120), saved, fresh: true });
      setJob(null);
    } catch (e) { setMsg(e.message); } finally { running.current = false; setStep(null); refresh(); }
  }
  async function drop() { const id = job.row.id; setJob(null); setMsg(""); await failVoiceover(id).catch(() => {}); refresh(); }
  return { step, job, msg, setMsg, make, drop };
}
