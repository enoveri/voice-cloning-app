import { MAX_SCENES, readyTake, spokenText } from "./production.mjs";

// Parse only explicit speaker labels. Plain-text mode preserves all punctuation.
export function parseScript(text, dialogue, limit) {
  const parts = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const label =
      dialogue &&
      line.match(/^\s*([\p{L}][\p{L}\p{M}\d .'’_-]{0,39}):\s+(.+)$/u);
    const role = label ? label[1].trim() : "Narrator";
    let remaining = (label ? label[2] : line).trim();
    while (remaining) {
      if (parts.length >= MAX_SCENES)
        throw Error(
          "This script needs more than 24 scenes. Import a shorter section.",
        );
      let end = remaining.length;
      if (end > limit) {
        const prefix = remaining.slice(0, limit + 1);
        const sentences = [...prefix.matchAll(/[.!?…؟。！？]\s/gu)];
        end = sentences.length
          ? sentences.at(-1).index + 1
          : prefix.lastIndexOf(" ");
        if (end < 1) end = limit;
        if (/[\uD800-\uDBFF]/.test(remaining[end - 1])) end--;
        if (end < 1)
          throw Error("The character limit is too small for this script.");
      }
      parts.push({ role, text: remaining.slice(0, end).trim() });
      remaining = remaining.slice(end).trim();
    }
  }
  return parts;
}

export function renderPlan(
  scenes,
  takes,
  voices,
  models,
  plan,
  usage,
  force = false,
) {
  const queue = [],
    issues = [],
    providers = new Set();
  let chars = 0;
  scenes.forEach((s, i) => {
    if (!force && readyTake(s, takes.get(s.take?.id))) return;
    const voice = voices.find((v) => v.id === s.voice_id);
    const engine = models.find((m) => m.id === s.model_id);
    const n = spokenText(s).length;
    const problem = !n
      ? "Add a script"
      : n > plan.chars_per_script
        ? "Shorten the script"
        : !voice
          ? "Choose a voice"
          : engine?.id === "zonos" && voice.relationship !== "self"
            ? "Select your own voice for ZONOS"
            : !engine?.languages.includes(s.language)
              ? s.model_id === "manual"
                ? "Record your narration first"
                : "Choose a compatible model"
              : "";
    if (problem) issues.push("Scene " + (i + 1) + " · " + problem);
    else {
      queue.push({ scene: s, voice, engine, index: i + 1 });
      chars += n;
      providers.add(
        engine.device
          ? "Pocket generates speech on this device. The first download is about 175 MB."
          : engine.sends +
              (engine.tier === "free"
                ? " · Public demo. Do not use private material."
                : ""),
      );
    }
  });
  const left = Math.max(0, plan.chars_per_month - usage.chars_used);
  const slots = Math.max(0, plan.scripts_per_day - (usage.scripts_today || 0));
  if (chars > left)
    issues.push(
      "You have " + left.toLocaleString() + " characters left this month.",
    );
  if (queue.length > slots)
    issues.push(
      "You have " +
        slots +
        " renders left in the current 24-hour window. Render individual scenes or wait for your allowance to reset.",
    );
  return { queue, issues, chars, slots, left, providers: [...providers] };
}

export function mixLevels(parts, levels, rate, pauses) {
  const total = parts.reduce(
    (n, p, i) =>
      n +
      p.length +
      (i === parts.length - 1
        ? 0
        : Math.round(rate * Math.min(5, Math.max(0, Number(pauses[i]) || 0)))),
    0,
  );
  if (total > rate * 1202)
    throw Error("This mix is over 20 minutes. Export a shorter project.");
  const samples = new Float32Array(total);
  let offset = 0;
  parts.forEach((p, i) => {
    const gain = Math.pow(
      10,
      Math.min(6, Math.max(-12, Number(levels[i]) || 0)) / 20,
    );
    let peak = 0;
    for (const x of p) peak = Math.max(peak, Math.abs(x));
    const safeGain = Math.min(gain, 1 / (peak || 1e-8));
    for (let j = 0; j < p.length; j++) samples[offset + j] = p[j] * safeGain;
    offset +=
      p.length +
      Math.round(rate * Math.min(5, Math.max(0, Number(pauses[i]) || 0)));
  });
  return { samples, rate, seconds: total / rate };
}
