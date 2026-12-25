// Splits a script into pieces the model accepts, breaking at paragraphs, then sentences, then commas, then words.
export function split(text, max = 280) {
  const out = [];
  for (const para of text.split(/\n+/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean)) {
    const units = para.split(/(?<=[.!?…]["'”’)]*)\s+|(?<=[。！？।؟])/).flatMap((s) => shrink(s, max));
    let cur = "";
    for (const u of units) {
      if (cur && cur.length + 1 + u.length > max) { out.push({ text: cur, pause: 0.25 }); cur = u; }
      else cur = cur ? `${cur} ${u}` : u;
    }
    if (cur) out.push({ text: cur, pause: 0.6 });
  }
  return out;
}
function shrink(s, max) {
  const out = [];
  while (s.length > max) {
    const head = s.slice(0, max);
    const comma = Math.max(...[",", ";", ":", "，", "、", "،"].map((c) => head.lastIndexOf(c))) + 1;
    const cut = comma > max / 3 ? comma : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : max;
    out.push(s.slice(0, cut).trim());
    s = s.slice(cut).trim();
  }
  return s ? [...out, s] : out;
}
