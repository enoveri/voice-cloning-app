"use client";
import { useEffect, useState } from "react";
import { CORE_LANGUAGES, LANGUAGES } from "@/lib/config";
import { loadEngine } from "@/lib/engines";
export default function Languages() {
  const [ids, setIds] = useState(CORE_LANGUAGES);
  useEffect(() => { loadEngine().then((e) => setIds(e.languages)).catch(() => {}); }, []);
  const shown = LANGUAGES.filter(([id]) => ids.includes(id));
  return <><h2>One voice, {shown.length} languages</h2><p className="lang-list">{shown.map(([id, n]) => <span key={id}>{n}</span>)}</p></>;
}
