"use client";
import { useEffect, useState } from "react";
import { loadEngine } from "@/lib/engines";
export function SpeechProvider() {
  const [e, setE] = useState(null);
  useEffect(() => { loadEngine().then(setE).catch(() => {}); }, []);
  const start = "When you generate speech, your script and the voice recording go to the speech model provider";
  if (!e) return <>{start}. The current provider is named when you add a voice.</>;
  if (!e.server) return <>{start}. During testing this is a public demo of Chatterbox run by Resemble AI on Hugging Face, under their own terms. Don&apos;t use sensitive recordings or scripts while this is the case.</>;
  return <>{start}, which is currently <strong>{e.provider}</strong>. It may keep a copy of the voice so it can speak again, until you delete the voice here.</>;
}
