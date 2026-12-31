import Link from "next/link";
import Showcase from "@/components/showcase";
import HeroBloom from "./hero-bloom";
import { OneTap } from "@/components/one-tap";
import { PublicFooter, PublicHeader } from "@/components/public-shell";
import Languages from "@/components/languages";
import { SUPABASE_URL } from "@/lib/config";
import {
  Bin,
  Book,
  Tick,
  Down,
  Megaphone,
  Mic,
  Pen,
  Person,
  Shield,
  Spark,
  Text,
} from "@/components/icons";

const WAVE = Array.from(
  { length: 72 },
  (_, i) =>
    12 +
    74 * Math.abs(Math.sin(i * 0.42) * Math.sin(i * 0.11 + 0.6)) +
    10 * Math.abs(Math.sin(i * 2.3)),
);
const ROWS = [
  ["Cloned voices", "2", "10", "50"],
  ["Characters a month", "10,000", "100,000", "500,000"],
  ["Characters per script", "1,000", "5,000", "10,000"],
  ["Voiceovers a day", "5", "50", "200"],
  ["MP3 and WAV downloads", "Yes", "Yes", "Yes"],
  ["Production projects", "Yes", "Yes", "Yes"],
  ["Project script API", "—", "—", "Yes"],
];
const FAQ = [
  [
    "Can I make audio without recording my voice?",
    "Yes. Open Preset narrators in the studio to compare English or Luganda voices and download MP3 or WAV. Choose a local pack to keep your text on your device.",
  ],
  [
    "Can I use the voiceovers in my videos?",
    "For licensed clips, check your agreed channels and register each placement first. Download the MP3 or WAV and add it to any video editor. When a cloned voice could mislead people, tell them it is AI-generated. Many platforms and ad policies ask for this.",
  ],
  [
    "Will it sound exactly like me?",
    "It gets close. A clear recording in a quiet room makes the biggest difference. Accents can drift a little, so listen before you publish and generate again if a line sounds off.",
  ],
  [
    "Can I clone a celebrity or someone I know?",
    "Only with their agreement, and they need to be there to record it themselves. We remove voices and close accounts that break this rule.",
  ],
  [
    "Can I upload a video or a book without writing a script?",
    "Yes. Open Projects and choose Video voiceover to describe footage and time a narration, or Audiobook for an EPUB, selectable-text PDF, DOCX or plain text. You can review each section before exporting.",
  ],
  [
    "Can I create a podcast or a course with several voices?",
    "Yes. The production workspace lets you write separate scenes, choose recorded voices and supported languages, render each scene, and export the assembled production. Every voice must have the speaker’s consent.",
  ],
  [
    "How do I license my voice?",
    "In the studio, open Voices, then Voice licensing. Record and list your own voice with spoken consent. Publish a short demo, set a fee or offer it for free, and choose whether to approve each script or license a finished clip.",
  ],
  [
    "What happens when I delete a voice?",
    "We delete your source recording and stop new sales. Existing licences, approved deliveries and a record of consent remain.",
  ],
];

// Opening the installed app, an old home screen shortcut or the bare address while signed in goes straight to the studio.
// Links from our own pages still reach this page.
const OPEN_STUDIO = `try{var o=location.origin;if(!location.hash&&document.referrer.indexOf(o)!==0&&(matchMedia("(display-mode: standalone)").matches||navigator.standalone||localStorage.getItem("sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token")))location.replace("/studio")}catch(e){}`;

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: OPEN_STUDIO }} />
      <div className="site">
        <PublicHeader dark />
        <OneTap />
        <Showcase />
        <section className="process" id="how">
          <div className="step-art">
            <HeroBloom />
            <small>Try your microphone. Nothing is saved.</small>
          </div>
          <div>
            <span className="kicker">How it works</span>
            <h2>
              From script to <em>sound.</em>
            </h2>
            <ol>
              {[
                [
                  "Choose a voice",
                  "Pick a narrator, or record a 30-second reading with your consent to create a personal voice.",
                ],
                [
                  "Write your script",
                  "Type, paste or import text. Choose a language and listen to the result.",
                ],
                [
                  "Take it with you",
                  "Download the audio as MP3 or WAV, or build a full production with scenes and captions.",
                ],
              ].map(([title, body], i) => (
                <li key={title}>
                  <span>0{i + 1}</span>
                  <div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="production-marketing" id="studio">
          <div className="production-intro">
            <div>
              <h2>
                Direct the <em>whole story.</em>
              </h2>
              <p>
                Draft a script, direct multiple speakers and record in your own
                accent. Turn the mix into a captioned video or create a version
                in another language.
              </p>
              <Link href="/studio/projects" className="btn lime">
                <Spark />
                Open production studio
              </Link>
            </div>
            <div
              className="production-illustration"
              aria-label="Illustrative project editor showing three scenes"
            >
              <div className="prod-illus-head">
                <span>Campaign launch</span>
                <small>Production overview</small>
              </div>
              {[
                ["01", "Opening hook", "English"],
                ["02", "Product story", "Swahili"],
                ["03", "Call to action", "English"],
              ].map(([n, t, l], i) => (
                <div className="prod-illus-scene" key={n}>
                  <b>{n}</b>
                  <span>
                    {t}
                    <small>{l}</small>
                  </span>
                  <span className="prod-illus-wave">
                    {WAVE.slice(i * 10, i * 10 + 20).map((h, j) => (
                      <i key={j} style={{ height: h + "%" }} />
                    ))}
                  </span>
                </div>
              ))}
              <div className="prod-illus-foot">
                <Down />
                Export audio · captions · video
              </div>
            </div>
          </div>
          <div className="production-usecases">
            {[
              [
                Megaphone,
                "Marketing & brands",
                "Produce campaign voiceovers, product demos and announcements.",
              ],
              [
                Book,
                "Educators & trainers",
                "Turn lesson scripts into narration and export them by chapter.",
              ],
              [
                Mic,
                "Podcasts & stories",
                "Cast multiple consented voices and assemble scenes into finished audio.",
              ],
              [
                Text,
                "Localization",
                "Review translations line by line and record a local version in your own voice.",
              ],
            ].map(([Icon, t, d]) => (
              <article key={t}>
                <Icon />
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="langs">
          <Languages />
          <p>
            Supply the script in your chosen language. Available languages vary
            by speech model.
          </p>
        </section>

        <section className="consent" id="consent">
          <div>
            <h2>No voice without its owner</h2>
            <p>
              Choose who can use your voice. Approve each script yourself or
              offer a finished clip with your own price and usage limits.
            </p>
            <a href="/studio/licensing" className="btn lime">License my voice</a>
          </div>
          <dl>
            <div>
              <i className="ico">
                <Mic />
              </i>
              <dt>Said out loud</dt>
              <dd>
                When adults record here, they agree in their own voice, inside
                the recording itself.
              </dd>
            </div>
            <div>
              <i className="ico">
                <Shield />
              </i>
              <dt>Kept on record</dt>
              <dd>
                Who agreed, when, and the exact words they saw are stored with
                every voice.
              </dd>
            </div>
            <div>
              <i className="ico">
                <Person />
              </i>
              <dt>Private to you</dt>
              <dd>
                Recordings are locked to your account. Other people using
                Vetella Voice can&apos;t find or use them.
              </dd>
            </div>
            <div>
              <i className="ico">
                <Bin />
              </i>
              <dt>Gone when you say</dt>
              <dd>Delete a voice, or your whole account, whenever you like.</dd>
            </div>
          </dl>
        </section>

        <section className="plans" id="plans">
          <h2>Choose your plan</h2>
          <div className="mobile-tiers">
            {["Free", "Creator", "Business"].map((name, i) => (
              <article key={name}>
                <h3>{name}</h3>
                <strong>{["UGX 0", "UGX 50,000", "UGX 200,000"][i]}</strong>
                {i > 0 && <small> / 30 days</small>}
                <ul>
                  {ROWS.filter((r) => r[i + 1] !== "—").map((r) => (
                    <li key={r[0]}>
                      <Tick />
                      {r[i + 1] === "Yes"
                        ? r[0]
                        : r[i + 1] + " " + r[0].toLowerCase()}
                    </li>
                  ))}
                </ul>
                <Link
                  href={i ? "/studio/account?plan=1" : "/sign-in?new=1"}
                  className="btn small wide"
                >
                  {i ? "View upgrade options" : "Create free account"}
                </Link>
              </article>
            ))}
          </div>
          <div
            className="table-wrap"
            tabIndex="0"
            role="region"
            aria-label="Plans compared"
          >
            <table>
              <thead>
                <tr>
                  <td />
                  <th scope="col">
                    Free<small>Open now</small>
                  </th>
                  <th scope="col">
                    Creator<small>UGX 50,000 for 30 days</small>
                  </th>
                  <th scope="col">
                    Business<small>UGX 200,000 for 30 days</small>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([k, ...v], r) => {
                  const Icon = [Mic, Text, Pen, Spark, Down, Book, Shield][r];
                  return (
                    <tr key={k}>
                      <th scope="row">
                        <span>
                          <Icon />
                          {k}
                        </span>
                      </th>
                      {v.map((x, i) => (
                        <td key={i}>{x}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="plans-end">
            <Link href="/sign-in?new=1" className="btn">
              Start free
            </Link>
            <p>
              Upgrade from your account with MTN or Airtel Money. Plans
              don&apos;t renew by themselves.
            </p>
          </div>
        </section>

        <section className="faq" id="faq">
          <h2>Common questions</h2>
          <div>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <PublicFooter />
      </div>
    </>
  );
}
