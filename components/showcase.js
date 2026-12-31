"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { demos } from "@/lib/demos";
import { Arrow, Play, Pause, Sound, Next, Headphones } from "./icons";

const time = (n) => "0:0" + Math.round(n);
export function Portrait({ index }) {
  return <i aria-hidden="true" className={"portrait portrait-" + index} />;
}
export function Signal({ sample, progress = 0 }) {
  return (
    <span className="signal" aria-hidden="true">
      {sample.wave.map((h, i) => (
        <i
          key={i}
          style={{ height: h + "%" }}
          className={i < progress * sample.wave.length ? "lit" : undefined}
        />
      ))}
    </span>
  );
}

export default function Showcase({ compact = false, beforePlay }) {
  const player = useRef(null);
  const [index, select] = useState(0),
    [playing, play] = useState(false),
    [elapsed, stamp] = useState(0),
    [error, warn] = useState("");
  const sample = demos[index];
  function toggle(i) {
    const a = player.current;
    warn("");
    if (a.dataset.voice !== demos[i].id) {
      a.dataset.voice = demos[i].id;
      a.src = "/sessions/" + demos[i].id + ".mp3";
      select(i);
      stamp(0);
    } else if (!a.paused) {
      a.pause();
      return;
    }
    beforePlay?.();
    a.play().catch((e) => {
      if (e.name !== "AbortError") {
        play(false);
        warn("Audio could not load. Check your connection and try again.");
      }
    });
  }
  return (
    <>
      <audio
        ref={player}
        preload="none"
        onTimeUpdate={(e) => stamp(e.currentTarget.currentTime)}
        onPlaying={() => play(true)}
        onPause={() => play(false)}
        onEnded={() => {
          stamp(0);
          play(false);
        }}
      />
      {!compact && (
        <main className="spotlight">
          <img
            className="lead-photo"
            src="/sessions/studio.webp"
            fetchPriority="high"
            alt="A narrator wearing headphones at a studio microphone"
          />
          <div className="lead-copy">
            <div className="kicker">
              <Sound /> AI Voice Studio
            </div>
            <h1>
              Your words.
              <br />
              Your <em>voice.</em>
            </h1>
            <p>
              Clone your voice or choose a narrator. Turn scripts into natural
              speech in English, Luganda and more.
            </p>
            <div className="row">
              <Link className="btn lime" href="/sign-in?new=1">
                Start creating free <Arrow />
              </Link>
              <button className="btn ghost" onClick={() => toggle(index)}>
                {playing ? <Pause /> : <Play />}
                {playing ? "Pause demo" : "Play demo"}
              </button>
            </div>
          </div>
          <div className="spot-player">
            <button
              className="sample-play"
              aria-label={
                (playing ? "Pause " : "Play ") + sample.name + " preview"
              }
              onClick={() => toggle(index)}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <div>
              <div className="sample-time">
                <strong>
                  {sample.name} · {sample.lang}
                </strong>
                <span>
                  {time(elapsed)} / {time(sample.seconds)}
                </span>
              </div>
              <label className="scrub">
                <Signal sample={sample} progress={elapsed / sample.seconds} />
                <input
                  type="range"
                  aria-label="Preview position"
                  min="0"
                  max={sample.seconds}
                  step=".01"
                  value={Math.min(elapsed, sample.seconds)}
                  onChange={(e) => {
                    const a = player.current,
                      t = Number(e.target.value);
                    if (!a.dataset.voice) {
                      a.dataset.voice = sample.id;
                      a.src = "/sessions/" + sample.id + ".mp3";
                    }
                    a.currentTime = t;
                    stamp(t);
                  }}
                />
              </label>
            </div>
            <button
              className="skip-sample"
              aria-label="Next preview"
              onClick={() => toggle((index + 1) % demos.length)}
            >
              <Next />
            </button>
          </div>
        </main>
      )}
      <section className="featured" id="voices">
        <header>
          <h2>{compact ? "Try a voice" : "Featured voices"}</h2>
          <Link href="/studio/narrators">
            Explore all 28 voices <Arrow />
          </Link>
        </header>
        <div className="auditions">
          {demos.map((d, i) => {
            const live = i === index && playing;
            return (
              <article
                key={d.id}
                className={live ? "audition live" : "audition"}
              >
                <button
                  className="hear"
                  onClick={() => toggle(i)}
                  aria-label={(live ? "Pause " : "Play ") + d.name}
                >
                  <Portrait index={d.photo} />
                  <span>
                    <b>{d.name}</b>
                    <small>
                      {d.lang} · {d.model}
                    </small>
                  </span>
                  <i className="sample-play">{live ? <Pause /> : <Play />}</i>
                </button>
                <div className="audition-tail">
                  <Signal
                    sample={d}
                    progress={index === i ? elapsed / d.seconds : 0}
                  />
                  <Link
                    href={"/studio/narrators?preview=" + d.id}
                    aria-label={"Use " + d.name + " in the studio"}
                  >
                    Use voice <Arrow />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
        {error && <p role="alert">{error}</p>}
        <p className="credits">
          <Headphones /> AI-generated samples. Portraits are illustrative.{" "}
          <a href="/speech/credits.txt">Model credits</a>
        </p>
      </section>
    </>
  );
}
