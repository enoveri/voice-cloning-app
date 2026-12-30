"use client";
import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { Bin, Plus, Tick } from "@/components/icons";
import { spokenText } from "@/lib/production.mjs";

export default function Pronunciation({ scenes, apply, close }) {
  const [rules, setRules] = useState(
    scenes[0]?.pronunciations?.length ? scenes[0].pronunciations : [["", ""]],
  );
  const cleaned = rules
    .map(([a, b]) => [a.trim(), b.trim()])
    .filter(([a, b]) => a || b);
  const incomplete = cleaned.some(([a, b]) => !a || !b);
  const duplicates = new Set(cleaned.map((r) => r[0])).size !== cleaned.length;
  const affected = scenes
    .map((s, i) => ({
      text: spokenText({ ...s, pronunciations: cleaned }),
      original: s.script.trim(),
      i,
    }))
    .filter((s) => s.text !== s.original);
  return (
    <Sheet open title="Pronunciation guide" onClose={close}>
      <div className="script-form">
        <p>
          Use a phonetic spelling or expand an acronym. Matches are
          case-sensitive and apply to whole words across this project. Your
          captions keep the original text.
        </p>
        {rules.map(([name, sound], i) => (
          <div key={i} className="sound-rule">
            <label>
              Written
              <input
                maxLength={60}
                placeholder="UGX"
                value={name}
                onChange={(e) =>
                  setRules(
                    rules.map((pair, j) =>
                      i === j ? [e.target.value, sound] : pair,
                    ),
                  )
                }
              />
            </label>
            <label>
              Read as
              <input
                maxLength={100}
                placeholder="Ugandan shillings"
                value={sound}
                onChange={(e) =>
                  setRules(
                    rules.map((pair, j) =>
                      i === j ? [name, e.target.value] : pair,
                    ),
                  )
                }
              />
            </label>
            <button
              aria-label="Remove pronunciation"
              className="ib"
              onClick={() => setRules(rules.filter((_, j) => i !== j))}
            >
              <Bin />
            </button>
          </div>
        ))}
        <button
          className="btn plain small"
          disabled={rules.length >= 24}
          onClick={() => setRules([...rules, ["", ""]])}
        >
          <Plus />
          Add word
        </button>
        {incomplete || duplicates ? (
          <p role="alert" className="note">
            {duplicates
              ? "Each written term must be unique."
              : "Fill in both boxes for each word."}
          </p>
        ) : (
          <>
            <b>Spoken text · {affected.length} matching scenes</b>
            {affected.map((s) => (
              <p className="review-row" key={s.i}>
                {s.i + 1}. {s.text}
              </p>
            ))}
          </>
        )}
        <button
          className="btn"
          disabled={incomplete || duplicates}
          onClick={() => apply(cleaned)}
        >
          <Tick />
          Apply to project
        </button>
      </div>
    </Sheet>
  );
}
