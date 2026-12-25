"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/brand";
import { Bloom } from "@/components/bloom";
import { db } from "@/lib/cloud";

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
  const router = useRouter();
  const [mode, setMode] = useState(start);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    const recovering = /type=recovery/.test(window.location.hash);
    if (/error_code=/.test(window.location.hash)) setMsg({ bad: true, text: "That link has expired or was already used. Ask for a new one." });
    if (recovering) setMode("fresh");
    db.auth.getSession().then(({ data }) => { if (data.session && !recovering) router.replace("/studio"); });
    const { data } = db.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setMode("fresh"); });
    return () => data.subscription.unsubscribe();
  }, [router]);

  const go = (m) => { setMode(m); setMsg(null); setPassword(""); };
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === "in") {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/studio");
      } else if (mode === "up") {
        const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/studio` } });
        if (error) throw error;
        if (data.session) router.replace("/studio");
        else setMsg({ text: `We sent a link to ${email}. Open it to finish creating your account. If you already have an account, sign in instead.` });
      } else if (mode === "reset") {
        const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/sign-in` });
        if (error) throw error;
        setMsg({ text: `If ${email} has an account, a reset link is on its way.` });
      } else {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        router.replace("/studio");
      }
    } catch (err) { setMsg({ bad: true, text: explain(err) }); } finally { setBusy(false); }
  }
  const [title, action] = TEXT[mode];
  return (
    <div className="door">
      <aside aria-hidden="true"><Bloom /></aside>
      <main>
        <Brand />
        <form onSubmit={submit}>
          <h1>{title}</h1>
          {mode === "up" && <p>Two voices and five voiceovers a day, free.</p>}
          {mode !== "fresh" && <><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></>}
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
