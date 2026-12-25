"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStudio } from "../context";
import { Bin, Copy, Down, Find, More, Pen, Play, Redo, Share, Shelf } from "@/components/icons";
import { Mark } from "@/components/mark";
import { Sheet } from "@/components/sheet";
import { removeVoiceover, voiceoverAudio } from "@/lib/cloud";
import { languageName } from "@/lib/config";
import { canShare, clock, dayOf, fileName, saveFile, shareFile } from "@/lib/save";

export default function Library() {
  const { voiceovers, voices, refresh, play, track, setTrack, say, setScript, setVoiceId, setLanguage, job } = useStudio();
  const router = useRouter();
  const [q, setQ] = useState(""), [who, setWho] = useState(""), [open, setOpen] = useState(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(""), [msg, setMsg] = useState("");
  const voiceOf = (o) => voices.find((x) => x.id === o.voice_id);
  const shown = voiceovers.filter((o) => (!who || o.voice_id === who) && o.script.toLowerCase().includes(q.trim().toLowerCase()));
  const days = Object.entries(Object.groupBy ? Object.groupBy(shown, (o) => dayOf(o.created_at)) : { "": shown });
  const heard = voices.filter((v) => voiceovers.some((o) => o.voice_id === v.id));
  async function act(id, fn) { setBusy(id); setMsg(""); try { await fn(); setOpen(null); setSure(false); } catch (e) { setMsg(e.message); } finally { setBusy(""); } }
  const get = (o) => act(o.id, async () => { saveFile(await voiceoverAudio(o), fileName(o.title, "mp3")); say("MP3 downloaded"); });
  if (!voiceovers.length) return <div className="blank"><i className="blank-ico"><Shelf /></i><h1>Your library is empty</h1><p>Every voiceover you make is kept here, ready to play, share or download again.</p><Link href="/studio" className="btn"><Pen />Make a voiceover</Link></div>;
  return (
    <div className="pane">
      <header className="pane-head"><h1>Library</h1><label className="find"><Find /><input type="search" placeholder="Search scripts" aria-label="Search scripts" value={q} onChange={(e) => setQ(e.target.value)} /></label></header>
      {heard.length > 1 && <div className="pills" role="group" aria-label="Filter by voice"><button aria-pressed={!who} onClick={() => setWho("")}>All voices</button>{heard.map((v) => <button key={v.id} aria-pressed={who === v.id} onClick={() => setWho(who === v.id ? "" : v.id)}><Mark voice={v} />{v.name}</button>)}</div>}
      {msg && !open && <p role="alert" className="note">{msg}</p>}
      {days.map(([day, list]) => (
        <section key={day} className="shelf">{day && <h2>{day}</h2>}
          <ul>{list.map((o) => { const v = voiceOf(o); return (
            <li key={o.id} className={track?.id === o.id ? "on" : ""}>
              <button className="line" onClick={() => play({ id: o.id, title: o.title, sub: `${v?.name || "Deleted voice"}, ${languageName(o.language)}`, voice: v, seconds: o.seconds, load: () => voiceoverAudio(o) })}>
                <span className="cover"><Mark voice={v} /><i><Play /></i></span><span><b>{o.title}</b><small>{v?.name || "Deleted voice"}, {languageName(o.language)}</small></span><time>{clock(o.seconds)}</time>
              </button>
              <button className="ib" disabled={busy === o.id} aria-label={`Download ${o.title}`} onClick={() => get(o)}>{busy === o.id && !open ? <i className="spin" /> : <Down />}</button>
              <button className="ib" aria-label={`More for ${o.title}`} onClick={() => { setOpen(o); setSure(false); setMsg(""); }}><More /></button>
            </li>); })}</ul>
        </section>))}
      {!shown.length && <p className="quiet-line">No scripts match. Try another word.</p>}
      <Sheet open={!!open} title={open?.title || ""} onClose={() => { setOpen(null); setSure(false); }}>
        {open && <>
          <p className="peek">{open.script}</p>
          {msg && <p role="alert" className="note">{msg}</p>}
          <ul className="acts">
            <li><button disabled={!!busy} onClick={() => get(open)}><Down />Download MP3</button></li>
            {canShare() && <li><button disabled={!!busy} onClick={() => act(open.id, async () => shareFile(await voiceoverAudio(open), fileName(open.title, "mp3")))}><Share />Share</button></li>}
            <li><button disabled={!!job} onClick={() => { setScript(open.script); setLanguage(open.language); if (voiceOf(open)) setVoiceId(open.voice_id); router.push("/studio"); }}><Redo />Edit and make again</button></li>
            <li><button onClick={() => act(open.id, async () => { await navigator.clipboard.writeText(open.script); say("Script copied"); })}><Copy />Copy script</button></li>
            <li>{sure ? <div className="sure"><span>Delete it for good?</span><button className="btn danger small" disabled={!!busy} onClick={() => act(open.id, async () => { await removeVoiceover(open); if (track?.id === open.id) setTrack(null); await refresh(); say("Voiceover deleted"); })}>Delete</button><button className="btn plain small" onClick={() => setSure(false)}>Keep it</button></div> : <button className="red" onClick={() => setSure(true)}><Bin />Delete</button>}</li>
          </ul></>}
      </Sheet>
    </div>
  );
}
