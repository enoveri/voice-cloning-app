import Link from "next/link";
import HeroBloom from "./hero-bloom";
import { Bloom } from "@/components/bloom";
import { OneTap } from "@/components/one-tap";
import { PublicFooter, PublicHeader } from "@/components/public-shell";
import Languages from "@/components/languages";
import { SUPABASE_URL } from "@/lib/config";
import { Bin, Book, Clock, Down, Megaphone, Mic, Pen, Person, Play, Shield, Spark, Text } from "@/components/icons";

const WAVE = Array.from({ length: 72 }, (_, i) => 12 + 74 * Math.abs(Math.sin(i * 0.42) * Math.sin(i * 0.11 + 0.6)) + 10 * Math.abs(Math.sin(i * 2.3)));
const ROWS = [
  ["Cloned voices", "2", "10", "50"], ["Characters a month", "10,000", "100,000", "500,000"], ["Characters per script", "1,000", "5,000", "10,000"],
  ["Voiceovers a day", "5", "50", "200"], ["MP3 and WAV downloads", "Yes", "Yes", "Yes"], ["Production projects", "Yes", "Yes", "Yes"], ["Project script API", "—", "—", "Yes"],
];
const FAQ = [
  ["Can I make audio without recording my voice?", "Yes. Open Preset narrators in the studio to compare English or Luganda voices and download MP3 or WAV. Choose a local pack to keep your text on your device."],
  ["Can I use the voiceovers in my videos?", "Yes. Download the MP3 or WAV and add it to any video editor. When a cloned voice could mislead people, tell them it is AI-generated. Many platforms and ad policies ask for this."],
  ["Will it sound exactly like me?", "It gets close. A clear recording in a quiet room makes the biggest difference. Accents can drift a little, so listen before you publish and generate again if a line sounds off."],
  ["Can I clone a celebrity or someone I know?", "Only with their agreement, and they need to be there to record it themselves. We remove voices and close accounts that break this rule."],
  ["Can I create a podcast or a course with several voices?", "Yes. The production workspace lets you write separate scenes, choose recorded voices and supported languages, render each scene, and export the assembled production. Every voice must have the speaker’s consent."],
  ["What happens when I delete a voice?", "The recording is erased and nobody can generate with it again. We keep a short record that consent was given and when."],
];

// Opening the installed app, an old home screen shortcut or the bare address while signed in goes straight to the studio.
// Links from our own pages still reach this page.
const OPEN_STUDIO = `try{var o=location.origin;if(!location.hash&&document.referrer.indexOf(o)!==0&&(matchMedia("(display-mode: standalone)").matches||navigator.standalone||localStorage.getItem("sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token")))location.replace("/studio")}catch(e){}`;

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: OPEN_STUDIO }} />
      <div className="hero">
        <PublicHeader dark />
        <OneTap />
        <main className="hero-body">
          <div className="hero-words">
            <h1>Your voice. An entire production.</h1>
            <p>Clone your voice with consent, create multi-scene productions in different languages, and deliver finished audio for your content, courses and campaigns.</p>
            <div className="row"><Link href="/sign-in?new=1" className="btn lime"><Mic />Start free</Link><Link href="#how" className="btn ghost">See how it works</Link></div>
            <ul className="hero-facts"><li><Clock />Create at your pace</li><li><Shield />Your consent, on record</li><li><Down />MP3 and WAV</li></ul>
          </div>
          <HeroBloom />
        </main>
      </div>

      <section className="how" id="how">
        <h2>From one reading to a finished voiceover</h2>
        <ol>
          <li>
            <div><i className="ico"><Mic /></i><h3>Read a short passage</h3><p>We put the words on screen. Each second you speak grows a petal, so you always know how much is left.</p></div>
            <div className="demo demo-read"><Bloom /><p>I am speaking at my normal pace, in a quiet room. <span>Some mornings I wake before the sun and listen to the birds.</span></p></div>
          </li>
          <li>
            <div><i className="ico"><Pen /></i><h3>Write what you want to say</h3><p>Paste a full script. Long ones are split at the ends of sentences and joined back together, with natural pauses.</p></div>
            <div className="demo demo-write"><p>Welcome back to the channel. Today I&apos;m showing you three ways to save on data.</p><p>First, open your settings.<i /></p><small>108 characters, about 8 seconds</small></div>
          </li>
          <li>
            <div><i className="ico"><Down /></i><h3>Download it</h3><p>Take the MP3 or WAV into CapCut, Premiere or whatever you edit with. Every voiceover stays in your library.</p></div>
            <div className="demo demo-get"><span className="round" aria-hidden="true"><Play /></span><span className="wave" aria-hidden="true">{WAVE.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</span><span className="round line" aria-hidden="true"><Down /></span></div>
          </li>
        </ol>
      </section>

      <section className="production-marketing" id="studio">
        <div className="production-intro"><div><h2>Go beyond the voiceover.</h2><p>Draft a script, direct multiple speakers and record in your own accent. Turn the mix into a captioned video or create a version in another language.</p><Link href="/studio/projects" className="btn lime"><Spark />Open production studio</Link></div><div className="production-illustration" aria-label="Illustrative project editor showing three scenes"><div className="prod-illus-head"><span>Campaign launch</span><small>Production overview</small></div>{[["01","Opening hook","English"],["02","Product story","Swahili"],["03","Call to action","English"]].map(([n,t,l],i)=><div className="prod-illus-scene" key={n}><b>{n}</b><span>{t}<small>{l}</small></span><span className="prod-illus-wave">{WAVE.slice(i*10,i*10+20).map((h,j)=><i key={j} style={{height:h+"%"}}/>)}</span></div>)}<div className="prod-illus-foot"><Down/>Export audio · captions · video</div></div></div>
        <div className="production-usecases">{[[Megaphone,"Marketing & brands","Produce campaign voiceovers, product demos and announcements."],[Book,"Educators & trainers","Turn lesson scripts into narration and export them by chapter."],[Mic,"Podcasts & stories","Cast multiple consented voices and assemble scenes into finished audio."],[Text,"Localization","Review translations line by line and record a local version in your own voice."]].map(([Icon,t,d])=><article key={t}><Icon/><h3>{t}</h3><p>{d}</p></article>)}</div>
      </section>
      <section className="langs">
        <Languages />
        <p>Supply the script in your chosen language. Available languages vary by speech model.</p>
      </section>

      <section className="consent" id="consent">
        <div><h2>No voice without its owner</h2><p>A voice is as personal as a face. So consent here is part of making the clone, not a box at the end of a form.</p></div>
        <dl>
          <div><i className="ico"><Mic /></i><dt>Said out loud</dt><dd>When adults record here, they agree in their own voice, inside the recording itself.</dd></div>
          <div><i className="ico"><Shield /></i><dt>Kept on record</dt><dd>Who agreed, when, and the exact words they saw are stored with every voice.</dd></div>
          <div><i className="ico"><Person /></i><dt>Private to you</dt><dd>Recordings are locked to your account. Other people using Vetella Voice can&apos;t find or use them.</dd></div>
          <div><i className="ico"><Bin /></i><dt>Gone when you say</dt><dd>Delete a voice, or your whole account, whenever you like.</dd></div>
        </dl>
      </section>

      <section className="plans" id="plans">
        <h2>Start free, grow when it pays</h2>
        <div className="table-wrap" tabIndex="0" role="region" aria-label="Plans compared">
          <table>
            <thead><tr><td /><th scope="col">Free<small>Open now</small></th><th scope="col">Creator<small>UGX 50,000 for 30 days</small></th><th scope="col">Business<small>UGX 200,000 for 30 days</small></th></tr></thead>
            <tbody>{ROWS.map(([k, ...v], r) => { const Icon = [Mic, Text, Pen, Spark, Down, Book, Shield][r]; return <tr key={k}><th scope="row"><span><Icon />{k}</span></th>{v.map((x, i) => <td key={i}>{x}</td>)}</tr>; })}</tbody>
          </table>
        </div>
        <div className="plans-end"><Link href="/sign-in?new=1" className="btn">Start free</Link><p>Upgrade from your account with MTN or Airtel Money. Plans don&apos;t renew by themselves.</p></div>
      </section>

      <section className="faq">
        <h2>Questions people ask</h2>
        <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <PublicFooter />
    </>
  );
}
