import { newScene } from "./production.mjs";

export function localCopy(project, lines, target, models, name) {
  const model = models.find((m) => m.languages.includes(target));
  if (lines.length !== project.scenes.length || lines.some((s) => !s.trim()))
    throw Error("Complete every line first.");
  return {
    kind: "localization",
    title: project.title.slice(0, 90) + " · " + name,
    scenes: project.scenes.map((s, i) => ({
      ...newScene(
        s.title,
        lines[i].trim(),
        s.voice_id,
        target,
        model?.id || "manual",
      ),
      gain: s.gain ?? 0,
      pause: s.pause,
    })),
  };
}

export function captionCues(scenes, limit = 36) {
  const cues = [];
  let start = 0;
  for (const scene of scenes) {
    const chunks = [];
    for (const word of scene.script.trim().split(/\s+/u)) {
      let rest = Array.from(word);
      if (
        chunks.length &&
        Array.from(chunks.at(-1)).length + 1 + rest.length <= limit
      ) {
        chunks[chunks.length - 1] += " " + word;
        continue;
      }
      while (rest.length) chunks.push(rest.splice(0, limit).join(""));
    }
    const total = chunks.reduce((n, c) => n + c.length, 0);
    let offset = 0;
    for (const text of chunks) {
      const from = start + (scene.seconds * offset) / total;
      offset += text.length;
      cues.push({ text, from, to: start + (scene.seconds * offset) / total });
    }
    start += scene.seconds + Number(scene.pause || 0);
  }
  return cues;
}
