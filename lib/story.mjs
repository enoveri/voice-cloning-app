export const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
export function duration(s) {
  return [
    Math.floor(s / 3600) || null,
    Math.floor((s % 3600) / 60),
    Math.floor(s % 60),
  ]
    .filter((x) => x !== null)
    .map((x, i) => String(x).padStart(i ? 2 : 1, "0"))
    .join(":");
}
export function sections(raw, title) {
  if (raw.length > 1700000)
    throw Error(
      "Split this book into volumes of under 1.7 million characters.",
    );
  const list = [];
  let lines = [],
    name = title;
  function finish() {
    const text = lines.join("\n").trim();
    if (text && /[\p{L}\p{N}]/u.test(text))
      list.push({ title: name.slice(0, 130), text });
    lines = [];
  }
  for (const line of raw
    .replace(/^\uFEFF/, "")
    .replaceAll("\r", "")
    .split("\n")) {
    const s = line.trim().replace(/[ \t]+/g, " ");
    if (
      s.length < 125 &&
      /^(?:chapter|part|book|section)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b|^(?:prologue|epilogue|introduction|preface|foreword|afterword|appendix)\b|^#{1,3}\s+\S/i.test(
        s,
      )
    ) {
      finish();
      name = s.replace(/^#+\s+/, "");
      lines.push(name);
    } else if (s) lines.push(s);
  }
  finish();
  if (!list.length)
    throw Error("No readable text found. Try a book with selectable text.");
  if (list.length > 1500)
    throw Error("Too many sections. Import a smaller volume.");
  return list;
}
// Bound each synthesis task, even for long chapters without paragraph breaks.
export function passages(text, limit = 1250) {
  const result = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + limit);
    if (end < text.length) {
      const part = text.slice(start, end);
      const stops = [...part.matchAll(/(?:[.?!][”"’]?\s|\n)/g)];
      const last = stops.at(-1);
      let cut = last ? last.index + last[0].length : 0;
      if (cut < limit * 0.45) cut = part.lastIndexOf(" ");
      if (cut > limit * 0.3) end = start + cut;
      else if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    const slice = text.slice(start, end).trim();
    if (slice && /[\p{L}\p{N}]/u.test(slice)) result.push(slice);
    start = end;
  }
  return result;
}
export function breaks(seconds, samples, pace) {
  const result = [0];
  let start = 0;
  while (seconds - start > pace * 1.35) {
    const target = start + pace;
    const candidates = samples.filter(
      (x) =>
        x.time >= start + pace * 0.65 &&
        x.time <= Math.min(seconds - 3, target + pace * 0.35),
    );
    const score = (x) => x.change - Math.abs(x.time - target) * 0.025;
    const cut = candidates.sort((a, b) => score(b) - score(a))[0];
    start = cut?.change > 0.085 ? cut.time : target;
    result.push(start);
  }
  result.push(seconds);
  return result.slice(1).map((end, i) => ({ from: result[i], to: end }));
}
export function cleanCaption(line) {
  const s = line
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/(?:[.,!]+)$/, "")
    .trim();
  return s ? s[0].toUpperCase() + s.slice(1) + "." : "";
}
export function repeated(a, b) {
  const set = (s) =>
    new Set(
      s
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu)
        ?.filter(
          (w) =>
            !["a", "an", "the", "of", "is", "in", "on", "and", "to"].includes(
              w,
            ),
        ) || [],
    );
  const x = set(a),
    y = set(b);
  return (
    x.size > 0 &&
    [...x].filter((w) => y.has(w)).length / Math.max(x.size, y.size) >= 0.8
  );
}
export function cuesFor(shots) {
  return shots.flatMap((s) => {
    if (!s.text.trim() || s.muted) return [];
    const lines = [];
    for (let word of s.text.trim().split(/\s+/)) {
      if (lines.length && lines.at(-1).length + word.length < 40)
        lines[lines.length - 1] += " " + word;
      else lines.push(word);
    }
    if (lines.length > 1) {
      const k = lines.length - 1;
      while (
        lines[k].length + 8 < lines[k - 1].length &&
        lines[k - 1].includes(" ")
      ) {
        const left = lines[k - 1].split(" "),
          right = left.pop() + " " + lines[k];
        if (right.length > 40) break;
        lines[k] = right;
        lines[k - 1] = left.join(" ");
      }
    }
    const total = lines.reduce((v, line) => v + line.length, 0);
    let pos = s.from;
    return lines.map((text) => {
      const from = pos;
      pos +=
        (Math.min(s.seconds || s.to - s.from, s.to - s.from) * text.length) /
        total;
      return { from, to: pos, text };
    });
  });
}
export function srt(cues) {
  const stamp = (t) =>
    new Date(Math.round(t * 1000))
      .toISOString()
      .slice(11, 23)
      .replace(".", ",");
  return cues
    .map(
      (c, i) =>
        i +
        1 +
        "\n" +
        stamp(c.from) +
        " --> " +
        stamp(c.to) +
        "\n" +
        c.text +
        "\n",
    )
    .join("\n");
}
