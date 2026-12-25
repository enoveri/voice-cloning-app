"use client";
import { useState } from "react";
import Link from "next/link";
import { useStudio } from "../context";
import { Bloom } from "@/components/bloom";
import { Bin, Down } from "@/components/icons";
import Player from "@/components/player";
import { removeVoiceover, voiceoverAudio } from "@/lib/cloud";
import { languageName } from "@/lib/config";
import { fileName, saveFile } from "@/lib/save";

export default function Library() {
  const { voiceovers, voices, refresh } = useStudio();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [sure, setSure] = useState("");
  const [msg, setMsg] = useState("");
  const shown = voiceovers.filter((o) => o.script.toLowerCase().includes(q.trim().toLowerCase()));
  async function act(id, fn) { setBusy(id); setMsg(""); try { await fn(); } catch (e) { setMsg(e.message); } finally { setBusy(""); } }
  if (!voiceovers.length) return <div className="empty"><Bloom /><h1>Nothing here yet</h1><p>Every voiceover you make is kept here, ready to play or download again.</p><Link href="/studio" className="btn">Make a voiceover</Link></div>;
  return (
    <>
      <div className="page-head"><h1>Library</h1><input type="search" placeholder="Search scripts" aria-label="Search scripts" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <p role="status" className="bad">{msg}</p>
      <ul className="library">{shown.map((o) => {
        const v = voices.find((x) => x.id === o.voice_id);
        return (
          <li key={o.id}>
            <Bloom values={v?.print} />
            <div><h2>{o.title}</h2><p>{v?.name || "Deleted voice"}, {languageName(o.language)}, {new Date(o.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</p></div>
            <Player load={() => voiceoverAudio(o)} seconds={o.seconds} title={o.title} />
            <div className="row">
              <button className="text-btn" disabled={!!busy} onClick={() => act(o.id, async () => saveFile(await voiceoverAudio(o), fileName(o.title, "mp3")))}><Down />MP3</button>
              {sure === o.id
                ? <><button className="btn danger small" disabled={!!busy} onClick={() => act(o.id, async () => { await removeVoiceover(o); await refresh(); })}>Delete voiceover</button><button className="btn plain small" onClick={() => setSure("")}>Keep it</button></>
                : <button className="text-btn" onClick={() => setSure(o.id)}><Bin />Delete</button>}
            </div>
          </li>);
      })}</ul>
      {!shown.length && <p className="lede">No scripts contain &ldquo;{q}&rdquo;.</p>}
    </>
  );
}
