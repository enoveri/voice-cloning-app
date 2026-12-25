"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Close, Down } from "./icons";

let offer = null;
const watchers = new Set();
const tell = () => watchers.forEach((w) => w());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e; tell(); });
  window.addEventListener("appinstalled", () => { offer = null; tell(); });
}
export function ServiceWorker() {
  useEffect(() => { if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {}); }, []);
  return null;
}
function useInstall() {
  const ready = useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => offer, () => null);
  const [where, setWhere] = useState("");
  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) setWhere("installed");
    else if (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) setWhere("ios");
  }, []);
  const install = async () => { ready.prompt(); const { outcome } = await ready.userChoice; offer = null; tell(); return outcome === "accepted"; };
  return { show: where !== "installed" && (!!ready || where === "ios"), ready: !!ready, install };
}
const IOS = <>In Safari, tap Share, then <strong>Add to Home Screen</strong>.</>;
export function InstallApp() {
  const { show, ready, install } = useInstall();
  if (!show) return null;
  return <section className="install"><h2>Install the app</h2><p>{ready ? "Open Vetella Voice from your home screen or desktop, full screen." : IOS}</p>{ready && <button className="btn small" onClick={install}><Down />Install app</button>}</section>;
}
// A one-line offer inside the studio. Closing it hides it for 30 days. It stays available in Account.
const LATER = "vetella-install-later";
export function InstallBar() {
  const { show, ready, install } = useInstall();
  const [shut, setShut] = useState(true);
  useEffect(() => { try { setShut(Date.now() - Number(localStorage.getItem(LATER) || 0) < 2.592e9); } catch { setShut(false); } }, []);
  const close = () => { setShut(true); try { localStorage.setItem(LATER, String(Date.now())); } catch {} };
  if (!show || shut) return null;
  return <aside className="install-bar" aria-label="Install the app"><img src="/icons/burst-192.png" alt="" width="40" height="40" /><p><b>Get the app</b><span>{ready ? "Opens faster, full screen" : IOS}</span></p>{ready && <button className="btn small" onClick={async () => { if (!(await install())) close(); }}>Install</button>}<button className="ib" aria-label="Not now" onClick={close}><Close /></button></aside>;
}
