"use client";
import { useEffect, useRef, useState } from "react";
import { CONSENT_TEXT, CONSENT_VERSION, LANGUAGES, MAX_FILE_BYTES, MAX_TEXT } from "@/lib/consent";
import { deleteVoice, listVoices, saveVoice } from "@/lib/voices";
import { generate } from "@/lib/tts";
import { join, toWav } from "@/lib/audio";
import { split } from "@/lib/split";
import Recorder from "./recorder";

export default function Home() {
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [adding, setAdding] = useState(false);
  const [addMsg, setAddMsg] = useState(null);
  const [voices, setVoices] = useState([]);
  const [voiceId, setVoiceId] = useState("");
  const [language, setLanguage] = useState("en");
  const [text, setText] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [step, setStep] = useState("");
  const done = useRef({ key: "", clips: [], seed: 0 });
  const [speakMsg, setSpeakMsg] = useState("");
  const [audio, setAudio] = useState("");
  const fileInput = useRef(null);
  const ready = name.trim() && consent;
  const voice = voices.find((v) => v.id === voiceId);

  useEffect(() => {
    listVoices().then((found) => { setVoices(found); setVoiceId(found[0]?.id || ""); })
      .catch(() => setAddMsg({ bad: true, text: "This browser is blocking storage, so voices can't be saved. Try a normal (not private) window." }));
  }, []);

  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio); }, [audio]);

  async function add(e) {
    e.preventDefault();
    if (!ready || !file) return;
    if (file.size > MAX_FILE_BYTES) return setAddMsg({ bad: true, text: "The file must be 10 MB or smaller." });
    setAdding(true);
    try {
      const sample = await toWav(file).then((w) => w.file, () => file);
      const v = { id: crypto.randomUUID(), name: name.trim(), agreedAt: new Date().toISOString(), consentVersion: CONSENT_VERSION, consentText: CONSENT_TEXT, sample };
      await saveVoice(v);
      setVoices((now) => [v, ...now]);
      setVoiceId(v.id);
      setAudio("");
      setAddMsg({ text: `${v.name}'s voice is ready. Try it below.` });
      setName(""); setConsent(false); setFile(null);
      fileInput.current.value = "";
    } catch { setAddMsg({ bad: true, text: "The voice could not be saved in this browser." }); } finally { setAdding(false); }
  }

  async function remove() {
    try {
      await deleteVoice(voice.id);
      const left = voices.filter((v) => v.id !== voice.id);
      setVoices(left); setVoiceId(left[0]?.id || ""); setAudio("");
    } catch { setSpeakMsg("The voice could not be deleted."); }
  }

  async function speak(e) {
    e.preventDefault();
    setSpeaking(true); setSpeakMsg(""); setAudio("");
    const parts = split(text);
    // Finished parts are kept if one fails, so trying again carries on from there.
    const key = JSON.stringify([voice.id, language, parts]);
    if (done.current.key !== key) done.current = { key, clips: [], seed: 1 + Math.floor(Math.random() * 1e6) };
    const { clips, seed } = done.current;
    try {
      while (clips.length < parts.length) {
        setStep(parts.length > 1 ? `Generating part ${clips.length + 1} of ${parts.length}…` : "Generating, this can take a minute…");
        clips.push(await generate({ text: parts[clips.length].text, sample: voice.sample, language, seed }));
      }
      setStep("Joining the audio…");
      setAudio(URL.createObjectURL(await join(clips, parts.map((p) => p.pause))));
      done.current = { key: "", clips: [], seed: 0 };
    } catch (err) {
      setSpeakMsg(clips.length ? `${err.message.replace(/[^.!?]$/, "$&.")} ${clips.length} of ${parts.length} parts are done. Press Generate again to carry on.` : err.message);
    } finally { setSpeaking(false); }
  }

  return (
    <main>
      <header><p>Vetella</p><h1>Voice cloning</h1></header>

      <form onSubmit={add}>
        <h2>Clone a voice</h2>
        <label htmlFor="name">Speaker&apos;s name</label>
        <input id="name" value={name} maxLength={80} autoComplete="off" onChange={(e) => setName(e.target.value)} required />
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          <span>{CONSENT_TEXT}</span>
        </label>
        <p className="label">Voice sample</p>
        <Recorder disabled={!ready} onStart={() => { setFile(null); setAddMsg(null); fileInput.current.value = ""; }} onReady={setFile} />
        <label htmlFor="file" className="or">Or upload a file</label>
        <input id="file" ref={fileInput} type="file" accept="audio/*" disabled={!ready} onChange={(e) => setFile(e.target.files[0] || null)} aria-describedby="hint" />
        <p id="hint" className="hint">{ready ? "10 to 30 seconds of one person speaking clearly in a quiet room. Files up to 10 MB." : "Enter the name and tick the box to record or choose a file."}</p>
        {preview && <audio controls src={preview} aria-label="Listen to the sample" />}
        <button disabled={!ready || !file || adding}>{adding ? "Saving…" : "Clone voice"}</button>
        <p role="status" className={addMsg?.bad ? "bad" : "good"}>{addMsg?.text}</p>
      </form>

      <form onSubmit={speak}>
        <h2>Make it speak</h2>
        <label htmlFor="voice">Voice</label>
        <select id="voice" value={voiceId} disabled={!voices.length || speaking} onChange={(e) => { setVoiceId(e.target.value); setAudio(""); }}>
          {!voices.length && <option value="">No voices yet</option>}
          {voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        {voice && <p className="hint">Consent given {new Date(voice.agreedAt).toLocaleString()}. <button type="button" className="link" disabled={speaking} onClick={remove}>Delete this voice</button></p>}
        <label htmlFor="language">Language</label>
        <select id="language" value={language} disabled={speaking} onChange={(e) => setLanguage(e.target.value)}>
          {LANGUAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <label htmlFor="text">Text</label>
        <textarea id="text" rows={8} disabled={speaking} value={text} maxLength={MAX_TEXT} onChange={(e) => setText(e.target.value)} />
        <p className="hint">{text.length} / {MAX_TEXT}. Long scripts are made in parts and joined into one file. Start a new line for a longer pause.</p>
        <button disabled={!voice || !text.trim() || speaking}>{speaking ? step : "Generate speech"}</button>
        <p role="status" className="bad">{speakMsg}</p>
        {audio && <><audio controls autoPlay src={audio} /><a href={audio} download={`${voice?.name || "voice"} voiceover.wav`}>Download the audio (WAV)</a></>}
      </form>
      <p className="hint">Voices are kept only in this browser on this device.</p>
    </main>
  );
}
