"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db, loadAccount } from "@/lib/cloud";
import { loadEngine } from "@/lib/engines";

const Studio = createContext(null);
export const useStudio = () => useContext(Studio);
export function StudioProvider({ children }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [voiceId, setVoiceId] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [account, engine] = await Promise.all([loadAccount(), loadEngine()]);
      setData({ ...account, engine }); setError("");
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    db.auth.getSession().then(({ data: d }) => {
      if (!d.session) return router.replace("/sign-in");
      setEmail(d.session.user.email);
      refresh();
    });
    const { data: sub } = db.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") router.replace("/sign-in"); });
    return () => sub.subscription.unsubscribe();
  }, [refresh, router]);

  if (!data) return <div className="waiting" role="status">{error ? <><p>{error}</p><button className="btn" onClick={refresh}>Try again</button></> : <p>Opening your studio…</p>}</div>;
  const voice = data.voices.find((v) => v.id === voiceId) || data.voices[0];
  return <Studio.Provider value={{ ...data, email, refresh, voice, setVoiceId }}>{children}</Studio.Provider>;
}
