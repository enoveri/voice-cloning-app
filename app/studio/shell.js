"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/brand";
import { InstallBar } from "@/components/install";
import {
  File,
  Pen,
  Person,
  Pair,
  Headphones,
  Mic,
  Shelf,
  Shield,
  Sound,
  Tick,
} from "@/components/icons";
import { useStudio } from "./context";
import Deck from "./deck";

const TABS = [
  ["/studio", "Create", Pen],
  ["/studio/narrators", "Narrators", Headphones],
  ["/studio/projects", "Projects", File],
  ["/studio/voices", "Voices", Sound],
  ["/studio/casting", "Casting", Pair],
  ["/studio/licensing", "Licensing", Mic],
  ["/studio/library", "Library", Shelf],
  ["/studio/business", "Business", Shield],
  ["/studio/account", "Account", Person],
];
const ADMIN = ["/studio/admin", "Admin", Shield];
const short = (n) => (n >= 1000 ? `${Math.floor(n / 100) / 10}k` : String(n));
export default function Shell({ children }) {
  const at = usePathname();
  const {
    email,
    ready,
    error,
    retry,
    usage,
    plan,
    voices,
    track,
    toast,
    step,
    isAdmin,
  } = useStudio();
  const left = ready ? Math.max(0, plan.chars_per_month - usage.chars_used) : 0,
    part = ready ? left / plan.chars_per_month : 1;
  return (
    <div className={`app${track ? " has-deck" : ""}`}>
      <header className="bar">
        <Brand href="/studio" />
        <span className="rail-title">Workspace</span>
        <nav aria-label="Studio">
          {(isAdmin ? [...TABS, ADMIN] : TABS).map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={at === href || (href === "/studio/projects" && ["/studio/video","/studio/audiobook"].includes(at)) ? "page" : undefined}
            >
              <Icon />
              <span>{label}</span>
              {href === "/studio" && step && at !== href && (
                <i className="busy-dot" aria-label="Voiceover in progress" />
              )}
            </Link>
          ))}
        </nav>
        <Link
          href="/studio/account"
          className="fuel"
          aria-label={
            ready
              ? `${left.toLocaleString()} characters left on your ${plan.name} plan`
              : "Account"
          }
        >
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15" />
            <circle
              cx="18"
              cy="18"
              r="15"
              pathLength="100"
              strokeDasharray={`${part * 100} 100`}
              className={part < 0.1 ? "low" : ""}
            />
          </svg>
          <span>
            <b>{ready ? short(left) : "…"}</b> <small>characters left</small>
          </span>
        </Link>
        <Link
          href="/studio/account"
          className="profile-link"
          aria-label="Account settings"
        >
          <b>{email?.slice(0, 1).toUpperCase() || <Person />}</b>
          <span>
            {email}
            <small>{plan?.name} plan</small>
          </span>
        </Link>
      </header>
      <main>
        {ready &&
          voices.length > 0 &&
          at !== "/studio/account" &&
          at !== ADMIN[0] && <InstallBar />}
        {ready ? (
          children
        ) : error ? (
          <div className="blank">
            <p>{error}</p>
            <button className="btn small" onClick={retry}>
              Try again
            </button>
          </div>
        ) : (
          <Bones />
        )}
      </main>
      <Deck />
      <div className="toast" role="status">
        {toast && (
          <span key={toast.at}>
            <Tick />
            {toast.text}
          </span>
        )}
      </div>
    </div>
  );
}
const Bones = () => (
  <div className="bones" role="status" aria-label="Opening your studio">
    {[38, 92, 80, 64].map((w) => (
      <i key={w} style={{ width: `${w}%` }} />
    ))}
  </div>
);
