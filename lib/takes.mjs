import { passages } from "./story.mjs";

// Balanced double quotes only. A stray quote must never re-cast the rest of a chapter.
export function roles(text, voice, dialogue) {
  if (!dialogue || dialogue === voice) return [{ text, voice }];
  const runs = [];
  let cursor = 0;
  function add(body, id) {
    if (!/[\p{L}\p{N}]/u.test(body)) return;
    runs.push({ text: body.trim(), voice: id });
  }
  for (const hit of text.matchAll(/“([^“”]+)”|"([^"\n]+)"|«([^«»]+)»/gu)) {
    add(text.slice(cursor, hit.index), voice);
    add(hit[1] || hit[2] || hit[3], dialogue);
    cursor = hit.index + hit[0].length;
  }
  add(text.slice(cursor), voice);
  return runs;
}
export function signature(row, settings) {
  const fields = [
    row.text,
    row.voice || settings.voice,
    settings.speed,
    settings.dictionary,
  ];
  if (!settings.film && settings.dialogue) fields.push(settings.dialogue);
  return JSON.stringify(fields);
}
export function plan(row, settings) {
  const main = row.voice || settings.voice;
  let text = row.text.trim();
  for (const line of settings.dictionary.split("\n")) {
    const [find, as] = line.split("=").map((s) => s.trim());
    if (!find || !as || !text.includes(find)) continue;
    const limit = Math.min(1800000, row.text.length * 4 + 100);
    if (as.length > find.length) {
      let size = text.length;
      for (let i = 0; (i = text.indexOf(find, i)) >= 0; i += find.length) {
        size += as.length - find.length;
        if (size > limit)
          throw Error("Shorten your pronunciation substitutions.");
      }
    }
    text = text.replaceAll(find, () => as);
  }
  const parts = roles(text, main, !settings.film && settings.dialogue).flatMap(
    ({ text, voice }) =>
      (settings.film
        ? [text]
        : passages(text, row.legacyPassages ? 1250 : 650)
      ).map((line) => ({
        text: line,
        voice,
        key: JSON.stringify([1, voice, settings.speed, line]),
      })),
  );
  return { signature: signature(row, settings), parts };
}
export function usable(row, settings, cache) {
  const entry = cache[row.id];
  return entry?.signature === signature(row, settings) ? entry : null;
}
export function savedTake(spec, clips) {
  const parts = [];
  let seconds = 0;
  for (const part of spec.parts) {
    const found = clips.get(part.key);
    if (!found) break;
    parts.push(found);
    seconds += found.seconds;
  }
  return {
    signature: spec.signature,
    parts,
    seconds,
    complete: parts.length > 0 && parts.length === spec.parts.length,
  };
}
export function restore(rows, settings, audio, clips) {
  const takes = {};
  for (const [id, p] of Object.entries(audio))
    if (id.startsWith("clip/")) clips.set(p.key, p);
  for (const row of rows) {
    // Import earlier checkpoints without rewriting the old audio.
    const legacy = usable(row, settings, audio);
    if (legacy?.complete) {
      takes[row.id] = legacy;
      continue;
    }
    try {
      const spec = plan(row, settings);
      if (row.legacyPassages && legacy?.parts) {
        for (const [i, p] of legacy.parts.entries()) {
          const key = spec.parts[i]?.key;
          if (key && !clips.has(key)) clips.set(key, { ...p, key });
        }
      }
      const entry = savedTake(spec, clips);
      if (entry.parts.length) takes[row.id] = entry;
    } catch {
      /* Keep the editable text available even with a malformed dictionary. */
    }
  }
  return takes;
}
