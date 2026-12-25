import { LANGUAGES } from "@/lib/config";
import { MODELS } from "@/lib/engines";
export default function Languages() {
  const free = new Set(MODELS.filter((m) => m.tier === "free").flatMap((m) => m.languages));
  const shown = LANGUAGES.filter(([id]) => free.has(id));
  return <><h2>One voice, {shown.length} languages</h2><p className="lang-list">{shown.map(([id, n]) => <span key={id}>{n}</span>)}</p></>;
}
