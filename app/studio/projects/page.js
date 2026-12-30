"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useStudio } from "../context";
import { Back, Book, Bin, Clock, Down, File, Globe, Megaphone, Mic, Next, Play, Plus, Redo, Screen, Shield, Spark, Tick, Up } from "@/components/icons";
import { createProject, loadProjects, loadProjectTakes, updateProject, removeProject, voiceoverAudio } from "@/lib/cloud";
import { LANGUAGES, languageName } from "@/lib/config";
import { allowed } from "@/lib/engines";
import { join, toMp3, encode } from "@/lib/audio";
import { clock, fileName, saveFile } from "@/lib/save";
import { MAX_SCENES, MAX_EXPORT_SECONDS, TEMPLATES, fromTemplate, newScene, moveScene, sceneIdentity, readyTake, projectStats, sceneCaptions, transcript } from "@/lib/production.mjs";

const ICONS = [File, Mic, Book, Megaphone, Screen, Globe];
const kindName = (kind) => TEMPLATES.find(t=>t.id===kind)?.name || 'Project';

export default function Projects() {
  const { voices, voiceovers, models, model, voice, language, plan, usage, make, drop, step, job, msg, setMsg, play, say, productionVersion } = useStudio();
  const [projects,setProjects]=useState([]),[draft,setDraft]=useState(null),[takes,setTakes]=useState(new Map()),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[error,setError]=useState(""),[exporting,setExporting]=useState(""),[search,setSearch]=useState("");
  const defaults=()=>({voice:voice?.id||"",language,model:model?.id||"chatterbox"});
  const selectable=models.filter(m=>allowed(m,plan));
  const held=!!step||!!job||busy||!!exporting;
  async function syncTakes(p){
    const items=await loadProjectTakes(p.scenes.map(s=>s.take?.id).filter(Boolean));
    setTakes(new Map(items.map(t=>[t.id,t])));
  }
  async function reload(id){
    setError("");
    try {
      const all=await loadProjects();setProjects(all);
      if(id){const current=all.find(p=>p.id===id);if(!current){setDraft(null);setDirty(false);return;}setDraft(current);setDirty(false);await syncTakes(current);}
    }catch(e){setError(e.message||"Could not open projects.");}finally{setLoading(false);}
  }
  useEffect(()=>{reload();},[]);
  useEffect(()=>{if(productionVersion && draft&&!dirty)reload(draft.id);},[productionVersion]);
  useEffect(()=>{
    if(!dirty)return;
    const warn=e=>e.preventDefault();window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  async function open(p){
    if(dirty&&!window.confirm("Discard your unsaved changes?"))return;
    setBusy(true);setError("");setDraft(p);setDirty(false);setTakes(new Map());
    try{await syncTakes(p);}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function start(kind){
    if(dirty&&!window.confirm("Discard your unsaved changes?"))return;
    setBusy(true);setError("");
    try{const p=await createProject(fromTemplate(kind,defaults()));setProjects(all=>[p,...all]);setDraft(p);setTakes(new Map());setDirty(false);say("Project created");}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function edit(next){setDraft(next);setDirty(true);setError("");}
  function change(id,patch){edit({...draft,scenes:draft.scenes.map(s=>s.id===id?{...s,...patch}:s)});}
  async function persist(p=draft, quiet=false){
    if(!p.title.trim())throw new Error("Give your project a name.");
    const saved=await updateProject(p);setDraft(saved);setProjects(all=>[saved,...all.filter(x=>x.id!==saved.id)]);setDirty(false);
    if(!quiet)say("Project saved");return saved;
  }
  async function save(){setBusy(true);setError("");try{await persist();}catch(e){setError(e.message);}finally{setBusy(false);}}
  function exit(){if(dirty&&!window.confirm("Discard your unsaved changes?"))return;setDraft(null);setDirty(false);setError("");}
  async function erase(){
    if(!window.confirm("Delete this project? Its generated voiceovers will remain in the Library."))return;
    setBusy(true);try{await removeProject(draft.id);setProjects(a=>a.filter(p=>p.id!==draft.id));setDraft(null);setDirty(false);say("Project deleted");}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function generate(scene){
    const engine=selectable.find(m=>m.id===scene.model_id),speaker=voices.find(v=>v.id===scene.voice_id);
    if(!engine||!speaker||!engine.languages.includes(scene.language))return setError("Choose a recorded voice and a model that supports this language.");
    if(!scene.script.trim()||scene.script.trim().length>plan.chars_per_script||scene.script.trim().length>plan.chars_per_month-usage.chars_used)return setError("This scene is empty or exceeds your plan’s remaining allowance.");
    const disclosure=engine.device?"This runs on your device and may need a 175 MB download.":`Your script and recording will be sent to ${engine.sends}. ${engine.tier==="free"?"This is a shared public demo. Do not send private recordings or scripts. ":""}`;
    if(!window.confirm(`${disclosure}\n\nGenerate this scene using the selected consented voice?`))return;
    setBusy(true);setError("");setMsg("");
    try{
      const p=dirty?await persist(draft,true):draft;
      await make(null,{script:scene.script,voice:speaker,language:scene.language,model:engine,production:{projectId:p.id,sceneId:scene.id,identity:sceneIdentity(scene)}});
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function attach(scene,id){
    const take=voiceovers.find(t=>t.id===id);
    if(!take||take.script.trim()!==scene.script.trim()||take.voice_id!==scene.voice_id||take.language!==scene.language)return;
    const next={...draft,scenes:draft.scenes.map(s=>s.id===scene.id?{...s,take:{id,identity:sceneIdentity(s),source:"library"}}:s)};
    setBusy(true);setError("");
    try{await persist(next,true);setTakes(prev=>new Map([...prev,[id,take]]));say("Library audio attached");}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function bundle(format){
    const p=draft;
    setExporting(format);setError("");
    try{
      if(format==="txt"){saveFile(new Blob([transcript(p)],{type:"text/plain"}),fileName(p.title,"txt"));return;}
      const items=await loadProjectTakes(p.scenes.map(s=>s.take?.id).filter(Boolean));const fresh=new Map(items.map(t=>[t.id,t]));setTakes(fresh);
      const stats=projectStats(p.scenes,fresh);
      if(stats.ready!==p.scenes.length||!p.scenes.length)throw Error("Generate a current saved take for every scene first.");
      if(format==="srt"){saveFile(new Blob([sceneCaptions(p.scenes,fresh)],{type:"application/x-subrip"}),fileName(p.title,"srt"));return;}
      if(stats.seconds>MAX_EXPORT_SECONDS)throw Error("For reliable mobile exports, split projects longer than 20 minutes into smaller projects.");
      const clips=[];for(const s of p.scenes)clips.push(await voiceoverAudio(fresh.get(s.take.id)));
      const {samples,rate}=await join(clips,p.scenes.map(s=>Number(s.pause)||0));
      const audio=format==="wav"?encode(samples,rate,fileName(p.title,"wav")):await toMp3(samples,rate);
      saveFile(audio,fileName(p.title,format));say("Project exported");
    }catch(e){setError(e.message);}finally{setExporting("");}
  }
  if(loading)return <div className="production"><div className="prod-empty"><i className="spin"/><p>Opening your projects…</p></div></div>;
  if(!draft)return <div className="production">
    <header className="prod-hero"><div><p className="prod-kicker">VETELLA VOICE STUDIO</p><h1>Productions</h1><p>Bring entire stories, campaigns and lessons to life. Plan scenes, cast your voices, render and deliver.</p></div><button className="btn lime" disabled={held} onClick={()=>start("custom")}><Plus/>New project</button></header>
    {error&&<p role="alert" className="note">{error} <button className="text-btn" onClick={()=>reload()}>Retry</button></p>}
    {job&&<div className="prod-running"><p>{step?.text||msg||"A voiceover is waiting to resume."}</p><Link href="/studio" className="btn small plain">Open generator<Next/></Link></div>}
    <section className="prod-section"><div className="prod-section-head"><h2>Start with a workflow</h2><span>Build faster with templates</span></div><div className="prod-templates">{TEMPLATES.map((t,i)=>{const Icon=ICONS[i];return <button key={t.id} disabled={held} className="prod-template" onClick={()=>start(t.id)}><i><Icon/></i><b>{t.name}</b><small>{t.detail}</small><Next/></button>;})}</div></section>
    <section className="prod-section"><div className="prod-section-head"><h2>My projects <small>{projects.length}</small></h2><input type="search" aria-label="Search projects" placeholder="Search projects" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {!projects.length?<div className="prod-empty"><File/><h3>Nothing in production yet</h3><p>Choose a workflow above to start your first project.</p></div>:<div className="prod-list">{projects.filter(p=>p.title.toLowerCase().includes(search.trim().toLowerCase())).map(p=><button className="prod-list-item" key={p.id} disabled={held} onClick={()=>open(p)}><i><File/></i><span><b>{p.title}</b><small>{kindName(p.kind)} · {p.scenes.length} scenes · {new Date(p.updated_at).toLocaleDateString()}</small></span><Next/></button>)}</div>}
    </section>
  </div>;
  const stats=projectStats(draft.scenes,takes),complete=stats.ready===draft.scenes.length&&stats.ready>0;
  return <div className="production">
    <div className="prod-top"><button className="text-btn" disabled={held} onClick={exit}><Back/>All projects</button><span>{dirty?"Unsaved changes":"Saved to your account"}</span><button className="btn small" disabled={held||!dirty} onClick={save}><Tick/>Save</button></div>
    <header className="prod-editor-head"><div><span className="prod-kicker">{kindName(draft.kind)}</span><input aria-label="Project title" maxLength={120} value={draft.title} disabled={held} onChange={e=>edit({...draft,title:e.target.value})}/></div><button className="ib" aria-label="Delete project" disabled={held} onClick={erase}><Bin/></button></header>
    <div className="prod-metrics"><div><small>Scenes ready</small><strong>{stats.ready}/{draft.scenes.length}</strong><meter min={0} max={draft.scenes.length||1} value={stats.ready}/></div><div><small>Script characters</small><strong>{stats.characters.toLocaleString()}</strong></div><div><small>Rendered length</small><strong>{clock(stats.seconds)}</strong></div></div>
    {!voices.length&&<div className="prod-note"><Mic/><div><b>Record a voice to render audio.</b><p>You can plan the project now and add a voice when ready.</p></div><Link href="/studio/voices?add=1" className="btn small">Record</Link></div>}
    {error&&<p className="note" role="alert">{error} <button className="text-btn" disabled={held} onClick={()=>reload(draft.id)}>Reload saved project</button></p>}
    {(msg||job)&&<div className="prod-running" role="status"><div><b>{step?.text||"Voiceover status"}</b><p>{msg||"The scene is being rendered. Keep this tab open."}</p></div>{job&&!step&&<div className="row"><button className="btn small" onClick={()=>make(job)}>Retry</button><button className="btn small plain" onClick={drop}>Discard</button></div>}</div>}
    <div className="prod-workspace"><section className="prod-scenes">
      <div className="prod-section-head"><h2>Scene timeline</h2><button className="btn small plain" disabled={held||draft.scenes.length>=MAX_SCENES} onClick={()=>edit({...draft,scenes:[...draft.scenes,newScene(`Scene ${draft.scenes.length+1}`,"",voice?.id||"",language,model?.id)]})}><Plus/>Scene</button></div>
      {draft.scenes.map((s,i)=>{
        const take=takes.get(s.take?.id),good=readyTake(s,take);
        const engine=selectable.find(m=>m.id===s.model_id), speaker=voices.find(v=>v.id===s.voice_id);
        const matching=voiceovers.filter(t=>t.script.trim()===s.script.trim()&&t.voice_id===s.voice_id&&t.language===s.language&&t.id!==s.take?.id);
        return <article className="prod-scene" key={s.id}>
          <header><span className="prod-num">{String(i+1).padStart(2,"0")}</span><input aria-label={`Scene ${i+1} title`} value={s.title} maxLength={100} disabled={held} onChange={e=>change(s.id,{title:e.target.value})}/><span className={good?"prod-status ready":"prod-status"}>{good?"Ready":s.take?"Needs render":"Draft"}</span></header>
          <textarea aria-label={`Scene ${i+1} script`} placeholder="Write this scene's narration…" value={s.script} maxLength={10000} disabled={held} onChange={e=>change(s.id,{script:e.target.value})}/>
          <div className="prod-controls"><label>Voice<select value={s.voice_id} disabled={held} onChange={e=>change(s.id,{voice_id:e.target.value})}><option value="">Choose a voice</option>{s.voice_id&&!speaker&&<option value={s.voice_id}>Unavailable voice</option>}{voices.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          <label>Language<select value={s.language} disabled={held} onChange={e=>change(s.id,{language:e.target.value})}>{LANGUAGES.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
          <label>Speech model<select value={s.model_id} disabled={held} onChange={e=>change(s.id,{model_id:e.target.value})}>{!engine&&<option value={s.model_id}>Unavailable model</option>}{selectable.map(m=><option key={m.id} value={m.id}>{m.name}{m.languages.includes(s.language)?"":" (language unsupported)"}</option>)}</select></label>
          <label>Pause after scene<select value={s.pause} disabled={held} onChange={e=>change(s.id,{pause:Number(e.target.value)})}>{[0,0.25,0.5,1,1.5,2,3,5].map(n=><option key={n} value={n}>{n}s</option>)}</select></label></div>
          <div className="prod-scene-info"><span>{s.script.trim().length.toLocaleString()} characters · {good?clock(take.seconds):"~"+clock(Math.round(s.script.trim().length/14))}</span>{engine&&!engine.languages.includes(s.language)&&<span className="bad">Choose a model that speaks {languageName(s.language)}</span>}{s.take?.source==="library"&&good&&<span>Library take · original model not recorded</span>}</div>
          <div className="prod-scene-actions"><div className="row">
            <button className="btn small" disabled={held||!speaker||!engine?.languages.includes(s.language)||!s.script.trim()||s.script.trim().length>plan.chars_per_script} onClick={()=>generate(s)}>{good?<Redo/>:<Spark/>}{good?"Render again":"Render"}</button>
            {good&&<><button className="btn small plain" onClick={()=>play({id:take.id,title:s.title||"Scene",sub:`${speaker?.name||"Voice"}, ${languageName(s.language)}`,voice:speaker,seconds:take.seconds,load:()=>voiceoverAudio(take)})}><Play/>Listen</button><button className="ib" aria-label="Download scene" onClick={async()=>{try{saveFile(await voiceoverAudio(take),fileName(s.title||"scene","mp3"));}catch(e){setError(e.message);}}}><Down/></button></>}
          </div><div className="row move"><button className="ib" disabled={held||i===0} aria-label="Move scene up" onClick={()=>edit({...draft,scenes:moveScene(draft.scenes,i,-1)})}><Up/></button><button className="ib" disabled={held||i===draft.scenes.length-1} aria-label="Move scene down" onClick={()=>edit({...draft,scenes:moveScene(draft.scenes,i,1)})}><Down/></button><button className="ib" disabled={held||draft.scenes.length<=1} aria-label="Remove scene" onClick={()=>{if(window.confirm("Remove this scene from the project? Its audio remains in your Library."))edit({...draft,scenes:draft.scenes.filter(x=>x.id!==s.id)});}}><Bin/></button></div></div>
          {!good&&matching.length>0&&<div className="prod-reuse"><label>Reuse matching audio from Library<select disabled={held} value="" onChange={e=>attach(s,e.target.value)}><option value="">Choose previously generated take…</option>{matching.map(t=><option key={t.id} value={t.id}>{new Date(t.created_at).toLocaleString()} · {clock(t.seconds)}</option>)}</select></label></div>}
        </article>;
      })}
    </section><aside className="prod-export"><div className="prod-export-card"><i className="prod-export-icon"><Down/></i><h2>Export production</h2><p>Get one audio file in scene order, with your chosen pauses. Captions are timed to whole scenes.</p><meter min={0} max={draft.scenes.length||1} value={stats.ready}/><small>{complete?"All scenes are ready":`${stats.ready} of ${draft.scenes.length} scenes ready`}</small>
      <button className="btn lime wide" disabled={held||!complete} onClick={()=>bundle("mp3")}><Down/>{exporting==="mp3"?"Exporting…":"Full audio · MP3"}</button>
      <button className="btn plain wide" disabled={held||!complete} onClick={()=>bundle("wav")}>{exporting==="wav"?"Exporting…":"Full audio · WAV"}</button>
      <button className="btn plain wide" disabled={held||!complete} onClick={()=>bundle("srt")}>Scene captions · SRT</button><button className="btn plain wide" disabled={held} onClick={()=>bundle("txt")}>Script · TXT</button><p className="prod-small">MP3 and WAV assembly runs on your device. Keep projects under 20 minutes for reliable mobile exports.</p></div>
      <div className="prod-trust"><Shield/><p>All voices remain private to your account. Use only a voice with the speaker's consent. Selected speech providers receive the relevant script and recording.</p></div>
    </aside></div>
  </div>;
}
