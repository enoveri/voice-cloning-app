import { PublicHeader, PublicFooter } from "@/components/public-shell";
import {
  Mic,
  Globe,
  Sound,
  Shield,
  Arrow,
  Pair,
  File,
} from "@/components/icons";
import "./business.css";
export const metadata = {
  title: "Voice for business",
  description:
    "Commission East African voices, manage approved commercial clips, and request speech datasets with separate speaker consent.",
};
const services = [
  [
    Mic,
    "Brand voices",
    "License a finished clip for a named project or commission your own script.",
    "Brand voices",
  ],
  [
    Sound,
    "Batch production",
    "Turn up to 200 lines into individual WAV files using English and Luganda preset narrators.",
    "Batch",
  ],
  [
    Globe,
    "Voice API",
    "Fetch an approved clip or submit scripts for review and rendering by your studio operator.",
    "Developers",
  ],
  [
    Pair,
    "Agency portal",
    "Collect private client briefs with a shareable form in your agency’s name and colours.",
    "Agency",
  ],
  [
    Shield,
    "Speech datasets",
    "Request evaluation or speech recognition training data with separate, project-specific permission.",
    "Datasets",
  ],
  [
    File,
    "Procurement",
    "Review USD quotes, attach purchase order numbers, and collect invoices and delivery files.",
    "Orders",
  ],
];
export default function Business() {
  return (
    <>
      <PublicHeader />
      <main className="enterprise">
        <header>
          <div>
            <small>VETELLA VOICE FOR BUSINESS</small>
            <h1>
              A voice for <br />
              <em>your brand.</em>
            </h1>
            <p>
              Find local voices, produce multilingual audio and connect licensed
              recordings to your product.
            </p>
            <a className="btn lime" href="/studio/business">
              Open business studio <Arrow />
            </a>
          </div>
        </header>
        <section>
          <h2>
            From the first brief to <em>delivery.</em>
          </h2>
          <div>
            {services.map(([Icon, title, copy, tab]) => (
              <a
                href={"/studio/business?view=" + encodeURIComponent(tab)}
                key={title}
              >
                <Icon />
                <h3>{title}</h3>
                <p>{copy}</p>
                <Arrow />
              </a>
            ))}
          </div>
        </section>
        <aside>
          <div>
            <h2>Have a brief ready?</h2>
            <p>
              Tell us the languages, volume and intended use. Our team will
              prepare a quote.
            </p>
          </div>
          <a className="btn" href="/studio/business?view=Orders">
            Start a project <Arrow />
          </a>
        </aside>
      </main>
      <PublicFooter />
    </>
  );
}
