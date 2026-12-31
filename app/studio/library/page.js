"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStudio } from "../context";
import { Bin, Copy, Down, Find, Mic, More, Pen, Play, Redo, Share, Shelf } from "@/components/icons";
import { Mark } from "@/components/mark";
import { Sheet } from "@/components/sheet";
import { removeVoiceover, voiceoverAudio, voiceSample } from "@/lib/cloud";
import { languageName } from "@/lib/config";
import { canShare, clock, dayOf, fileName, saveFile, shareFile } from "@/lib/save";

export default function Library() {
  const { voiceovers, voices, refresh, play, track, setTrack, say, setScript, setVoiceId, setLanguage, job, email } = useStudio();
  const router = useRouter();
  const [tab, setTab] = useState(null), [q, setQ] = useState(""), [who, setWho] = useState(""), [open, setOpen] = useState(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(""), [msg, setMsg] = useState("");
  const voiceOf = (o) => voices.find((x) => x.id === o.voice_id);
  const shown = voiceovers.filter((o) => (!who || o.voice_id === who) && o.script.toLowerCase().includes(q.trim().toLowerCase()));
  const days = Object.entries(Object.groupBy ? Object.groupBy(shown, (o) => dayOf(o.created_at)) : { "": shown });
  const heard = voices.filter((v) => voiceovers.some((o) => o.voice_id === v.id));
  async function act(id, fn) { setBusy(id); setMsg(""); try { await fn(); setOpen(null); setSure(false); } catch (e) { setMsg(e.message); } finally { setBusy(""); } }
  const get = (o) => act(o.id, async () => { saveFile(await voiceoverAudio(o), fileName(o.title, "mp3")); say("MP3 downloaded"); });
  // Opens on recordings until there is a voiceover to show.
  const now = tab || (voiceovers.length || !voices.length ? "made" : "recorded"), word = q.trim().toLowerCase();
  const takes = voices.filter((v) => `${v.name} ${v.speaker}`.toLowerCase().includes(word));
  return (
    <div className="pane">
      <header className="pane-head"><h1>Library</h1><label className="find"><Find /><input type="search" placeholder={now === "made" ? "Search scripts" : "Search voices"} aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} /></label></header>
      <Link className="licence-banner" href="/studio/licensing?view=Purchases"><Shelf/><div><b>Licensed audio</b><span>Find purchases, downloads and usage rights.</span></div></Link>
      <div className="tabs" role="tablist" aria-label="Library"><button role="tab" aria-selected={now === "made"} onClick={() => { setTab("made"); setQ(""); }}>Voiceovers<i>{voiceovers.length}</i></button><button role="tab" aria-selected={now === "recorded"} onClick={() => { setTab("recorded"); setQ(""); }}>Recorded voices<i>{voices.length}</i></button></div>
      {msg && !open && <p role="alert" className="note">{msg}</p>}
      {now === "recorded" ? <>
        <ul className="shelf">{takes.map((v) => (
          <li key={v.id} className={track?.id === `s-${v.id}` ? "on" : ""}>
            <button className="line" onClick={() => play({ id: `s-${v.id}`, title: v.name, sub: "Original recording", voice: v, sample: true, load: () => voiceSample(v) })}><span className="cover"><Mark voice={v} /><i><Play /></i></span><span><b>{v.name}</b><small>Recorded {new Date(v.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</small></span></button>
            <button className="btn small plain" disabled={!!job} onClick={() => { setVoiceId(v.id); router.push("/studio"); }}><Pen />Use</button>
          </li>))}</ul>
        {!takes.length && (voices.length ? <p className="quiet-line">No voices match. Try another word.</p> : <div className="nothing"><i className="blank-ico"><Mic /></i><h2>No recorded voices in this account</h2><p>You&apos;re signed in as <strong>{email}</strong>. A voice recorded with another email stays in that account.</p><Link href="/studio/voices?add=1" className="btn"><Mic />Record a voice</Link></div>)}
      </> : !voiceovers.length ? <div className="nothing"><i className="blank-ico"><Shelf /></i><h2>No finished voiceovers yet</h2><p>Voiceovers made with your recorded voices are saved here. Download preset narrator takes in Narrator studio.</p><Link href="/studio" className="btn"><Pen />Make a voiceover</Link></div> : <>
      {heard.length > 1 && <div className="pills" role="group" aria-label="Filter by voice"><button aria-pressed={!who} onClick={() => setWho("")}>All voices</button>{heard.map((v) => <button key={v.id} aria-pressed={who === v.id} onClick={() => setWho(who === v.id ? "" : v.id)}><Mark voice={v} />{v.name}</button>)}</div>}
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
      </>}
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
