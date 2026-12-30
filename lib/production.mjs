export const MAX_SCENES = 24;
export const MAX_EXPORT_SECONDS = 20 * 60;
export const TEMPLATES = [
  {
    id: "custom",
    name: "Blank project",
    detail: "Build any narration, one scene at a time.",
    scenes: [["Opening", ""]],
  },
  {
    id: "podcast",
    name: "Podcast / interview",
    detail: "Intro, conversation and closing. Use distinct voices.",
    scenes: [
      [
        "Introduction",
        "Welcome to the show. Today, we’re exploring a question that matters.",
      ],
      [
        "Host",
        "Let's get started. What is the first thing our listeners should know?",
      ],
      ["Guest", "The most important thing is to begin with a clear objective."],
      ["Closing", "Thanks for listening. We will see you in our next episode."],
    ],
  },
  {
    id: "course",
    name: "Course / e-learning",
    detail: "Structure a lesson into reusable audio modules.",
    scenes: [
      [
        "Learning objective",
        "By the end of this lesson, you will be able to explain the key concept in your own words.",
      ],
      ["Explanation", "Let's start with a simple example."],
      ["Practice", "Pause and try this exercise on your own."],
      ["Recap", "Here are the main points to remember."],
    ],
  },
  {
    id: "campaign",
    name: "Marketing campaign",
    detail: "Create a hook, product message and call to action.",
    scenes: [
      ["Hook", "What if you could make your day a little easier?"],
      ["Message", "Here is a better way to get things done."],
      ["Call to action", "Discover what is possible. Get started today."],
    ],
  },
  {
    id: "story",
    name: "Story / audiobook",
    detail: "Organize chapters, characters and dialogue.",
    scenes: [
      ["Narrator", "The sun rose over the hills, and a new day began."],
      ["Character", "I have been waiting for this moment."],
      ["Narrator", "With those words, the journey began."],
    ],
  },
  {
    id: "localization",
    name: "Localization",
    detail: "Plan separate versions for different languages.",
    scenes: [
      ["Original message", "Welcome. We are glad you are here."],
      ["Localized version", ""],
    ],
  },
];
export function newScene(
  title = "",
  script = "",
  voice = "",
  language = "en",
  model = "chatterbox",
  id = globalThis.crypto.randomUUID(),
) {
  return {
    id,
    title,
    script,
    voice_id: voice,
    language,
    model_id: model,
    pause: 0.5,
  };
}
export function fromTemplate(template, defaults = {}) {
  const t = TEMPLATES.find((x) => x.id === template) || TEMPLATES[0];
  return {
    title: t.id === "custom" ? "Untitled project" : t.name,
    kind: t.id,
    scenes: t.scenes.map(([title, script]) =>
      newScene(
        title,
        script,
        defaults.voice,
        defaults.language,
        defaults.model,
      ),
    ),
  };
}
export function sceneIdentity(s) {
  return JSON.stringify([spokenText(s), s.voice_id, s.language, s.model_id]);
}
export function readyTake(s, take) {
  return (
    !!take &&
    s.take?.id === take.id &&
    s.take?.identity === sceneIdentity(s) &&
    take.status === "done" &&
    take.script.trim() === spokenText(s) &&
    take.voice_id === s.voice_id &&
    take.language === s.language &&
    Number.isFinite(take.seconds) &&
    take.seconds > 0
  );
}
export function moveScene(scenes, index, direction) {
  const at = index + direction;
  if (at < 0 || at >= scenes.length) return scenes;
  const next = [...scenes];
  [next[index], next[at]] = [next[at], next[index]];
  return next;
}
export function projectStats(scenes, takes) {
  return scenes.reduce(
    (acc, s, i) => {
      const t = takes.get(s.take?.id);
      const good = readyTake(s, t);
      acc.ready += Number(good);
      acc.characters += spokenText(s).length;
      if (good)
        acc.seconds +=
          t.seconds + (i < scenes.length - 1 ? Number(s.pause) || 0 : 0);
      return acc;
    },
    { ready: 0, characters: 0, seconds: 0 },
  );
}
const timestamp = (seconds) => {
  let ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000);
  ms %= 3600000;
  const m = Math.floor(ms / 60000);
  ms %= 60000;
  const s = Math.floor(ms / 1000);
  ms %= 1000;
  return (
    [h, m, s].map((n) => String(n).padStart(2, "0")).join(":") +
    "," +
    String(ms).padStart(3, "0")
  );
};
export function sceneCaptions(scenes, takes) {
  let start = 0;
  return scenes
    .map((scene, i) => {
      const take = takes.get(scene.take?.id);
      if (!readyTake(scene, take))
        throw Error("Every scene must have a current saved take.");
      const end = start + take.seconds;
      const result = `${i + 1}\n${timestamp(start)} --> ${timestamp(end)}\n${scene.script.trim()}\n`;
      start = end + (Number(scene.pause) || 0);
      return result;
    })
    .join("\n");
}
export const transcript = (project) =>
  [
    project.title,
    ...project.scenes.map((s) => `${s.title || "Scene"}\n${s.script.trim()}`),
  ].join("\n\n");

// Use a single substitution pass so a replacement never feeds into another rule.
export function spokenText(scene) {
  const script = scene.script.trim();
  const rules = new Map(
    (scene.pronunciations || [])
      .slice(0, 24)
      .map(([name, sound]) => [
        name.trim().slice(0, 60),
        sound.trim().slice(0, 100),
      ])
      .filter(([name, sound]) => name && sound),
  );
  if (!rules.size) return script;
  const escaped = [...rules.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const word = "[\\p{L}\\p{M}\\p{N}_]";
  const pattern = new RegExp(
    "(?<!" + word + ")(?:" + escaped.join("|") + ")(?!" + word + ")",
    "gu",
  );
  return script.replace(pattern, (name) => rules.get(name));
}
