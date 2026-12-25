"use client";
import { useEffect } from "react";
import { db } from "@/lib/cloud";
import { SUPABASE_URL } from "@/lib/config";

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const load = () => new Promise((yes, no) => {
  if (window.google?.accounts?.id) return yes();
  const s = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", async: true, onload: yes, onerror: no });
  document.head.append(s);
});
// Google's One Tap prompt, for people who aren't signed in. If any step fails nothing shows, and the normal sign-in still works.
export function OneTap({ onProblem }) {
  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await db.auth.getSession();
      if (!live || data.session || /access_token|error_code|type=recovery/.test(location.hash)) return;
      const { id } = await (await fetch(`${SUPABASE_URL}/functions/v1/google-id`)).json();
      if (!live || !id) return;
      await load();
      // Google signs the hashed value and Supabase checks it against the original, so a stolen token can't be used again.
      const nonce = hex(crypto.getRandomValues(new Uint8Array(24)));
      const hashed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)));
      let last;
      try { last = localStorage.getItem("vetella-last-email") || undefined; } catch {}
      if (!live) return;
      google.accounts.id.initialize({
        client_id: id, nonce: hashed, login_hint: last, use_fedcm_for_prompt: true, itp_support: true, cancel_on_tap_outside: false, context: "signin",
        callback: async ({ credential }) => {
          const { error } = await db.auth.signInWithIdToken({ provider: "google", token: credential, nonce });
          if (error) { console.error("one tap", error.code || error.message); onProblem?.(); } else location.assign("/studio");
        },
      });
      google.accounts.id.prompt();
    })().catch(() => {});
    return () => { live = false; window.google?.accounts?.id?.cancel(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
