"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";

import { OneTap } from "@/components/one-tap";
import { db } from "@/lib/cloud";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

const TEXT = {
  in: ["Sign in", "Sign in"], up: ["Create your account", "Create account"],
  reset: ["Reset your password", "Email me a reset link"], fresh: ["Choose a new password", "Save new password"],
};
function explain(e) {
  if (e.code === "invalid_credentials") return "That email and password don't match. Try again or reset your password.";
  if (e.code === "email_not_confirmed") return "Open the confirmation link we emailed you, then sign in.";
  if (e.code === "weak_password") return "Choose a stronger password, with at least 8 characters.";
  if (e.code === "same_password") return "That is already your password. Choose a different one.";
  if (e.code === "email_address_not_authorized") return "Sign-ups are limited to the Vetella team for now.";
  if (/rate_limit/.test(e.code || "")) return "Too many emails were sent just now. Wait an hour and try again.";
  return "That didn't go through. Check your connection and try again.";
}

export default function SignIn({ start }) {
  const [mode, setMode] = useState(start);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [google, setGoogle] = useState(false);

  // The Google button shows once Google is switched on in Supabase.
  useEffect(() => { fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((s) => setGoogle(!!s.external?.google)).catch(() => {}); }, []);
  async function withGoogle() {
    setBusy(true); setMsg(null);
    const { error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/studio` } });
    if (error) { setBusy(false); setMsg({ bad: true, text: explain(error) }); }
  }

  useEffect(() => {
    const recovering = /type=recovery/.test(window.location.hash);
    if (/error_code=/.test(window.location.hash)) setMsg({ bad: true, text: "That link has expired or was already used. Ask for a new one." });
    if (recovering) setMode("fresh");
    db.auth.getSession().then(({ data }) => { if (data.session && !recovering) window.location.replace("/studio"); });
    const { data } = db.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setMode("fresh"); });
    return () => data.subscription.unsubscribe();
  }, []);

  const go = (m) => { setMode(m); setMsg(null); setPassword(""); };
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === "in") {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.replace("/studio");
      } else if (mode === "up") {
        const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/studio` } });
        if (error) throw error;
        if (data.session) window.location.replace("/studio");
        else setMsg({ text: `We sent a link to ${email}. Open it to finish creating your account. If you already have an account, sign in instead.` });
      } else if (mode === "reset") {
        const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/sign-in` });
        if (error) throw error;
        setMsg({ text: `If ${email} has an account, a reset link is on its way.` });
      } else {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        window.location.replace("/studio");
      }
    } catch (err) { setMsg({ bad: true, text: explain(err) }); } finally { setBusy(false); }
  }
  const [title, action] = TEXT[mode];
  return (
    <div className="door">
      {google && mode !== "fresh" && <OneTap onProblem={() => setMsg({ bad: true, text: "Google sign-in didn't go through. Use the button below instead." })} />}
      <aside aria-hidden="true"><p>Your words.<br/>Your <em>voice.</em></p></aside>
      <main>
        <Brand />
        <form onSubmit={submit}>
          <h1>{title}</h1>
          {mode === "up" && <p>Try 28 narrators or record your own voice for free.</p>}
          {google && (mode === "in" || mode === "up") && <><button type="button" className="google" disabled={busy} onClick={withGoogle}><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.100 24.500c0-1.600-.1-2.800-.4-4.100H24v7.500h12.100c-.2 1.900-1.600 4.800-4.500 6.700l6.900 5.400c4.100-3.800 6.600-9.300 6.600-15.500Z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-1.900 14.500-5.300l-6.900-5.400c-1.900 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.500-9.100l-7.100 5.500C8 41.100 15.400 46 24 46Z"/><path fill="#FBBC05" d="M11.500 28.400a13.500 13.500 0 0 1 0-8.700l-7.100-5.600a22 22 0 0 0 0 19.800l7.100-5.500Z"/><path fill="#EA4335" d="M24 10.600c4.100 0 6.900 1.800 8.500 3.300l6.200-6.100C34.900 4.200 29.900 2 24 2 15.400 2 8 6.900 4.400 14.100l7.100 5.600c1.800-5.300 6.700-9.100 12.500-9.100Z"/></svg>Continue with Google</button><p className="or">or use your email</p></>}
          {mode !== "fresh" && <><label htmlFor="email">Email</label><input placeholder="you@example.com" id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></>}
          {mode !== "reset" && <><label htmlFor="password">Password</label><input id="password" type="password" minLength={mode === "in" ? undefined : 8} autoComplete={mode === "in" ? "current-password" : "new-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />{mode !== "in" && <small>At least 8 characters.</small>}</>}
          <button className="btn wide" disabled={busy}>{busy ? "One moment…" : action}</button>
          <p role="status" className={msg?.bad ? "bad" : "good"}>{msg?.text}</p>
          {mode === "up" && <small>By creating an account you agree to the <Link href="/terms">terms</Link> and <Link href="/privacy">privacy notice</Link>, and confirm you are 18 or older.</small>}
        </form>
        <p className="switch">
          {mode === "in" && <><button type="button" onClick={() => go("up")}>Create an account</button><button type="button" onClick={() => go("reset")}>Forgot your password?</button></>}
          {(mode === "up" || mode === "reset") && <button type="button" onClick={() => go("in")}>I have an account</button>}
        </p>
      </main>
    </div>
  );
}
