"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Down } from "./icons";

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
export function InstallApp() {
  const ready = useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => offer, () => null);
  const [where, setWhere] = useState("");
  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) setWhere("installed");
    else if (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) setWhere("ios");
  }, []);
  if (where === "installed" || (!ready && where !== "ios")) return null;
  return (
    <section className="install"><h2>Put it on your home screen</h2><p>Open Vetella Voice like any other app, full screen.</p>
      {ready ? <button className="btn small" onClick={async () => { ready.prompt(); await ready.userChoice; offer = null; tell(); }}><Down />Install app</button> : <p>In Safari, tap the Share button, then <strong>Add to Home Screen</strong>.</p>}
    </section>
  );
}
