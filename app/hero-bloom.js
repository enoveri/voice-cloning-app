"use client";
import { useEffect, useRef, useState } from "react";
import { Bloom, REST, petal } from "@/components/bloom";
import { openMic } from "@/components/mic";
import { Mic, Stop } from "@/components/icons";

export default function HeroBloom() {
  const svg = useRef(null), mic = useRef(null), timer = useRef(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState("");
  const draw = (levels) => svg.current?.querySelectorAll("path").forEach((p, i) => p.setAttribute("d", petal(levels[i])));

  function stop() { clearTimeout(timer.current); mic.current?.close(); mic.current = null; setOn(false); }
  useEffect(() => stop, []);

  async function start() {
    setMsg("");
    const levels = REST.map(() => 0.05);
    let at = 0, last = 0;
    try {
      const m = await openMic((v) => {
        const now = performance.now();
        if (now - last > 90) { at = (at + 1) % levels.length; last = now; levels[at] = v; }
        levels[at] = Math.max(levels[at], v);
        draw(levels);
      });
      mic.current = m;
      setOn(true);
      timer.current = setTimeout(stop, 20000);
    } catch (e) { setMsg(e.message); }
  }
  return (
    <div className="hero-bloom">
      <Bloom svgRef={svg}>
        <button type="button" onClick={on ? stop : start} aria-pressed={on}>{on ? <Stop /> : <Mic />}<span>{on ? "Stop" : "Say something"}</span></button>
      </Bloom>
      <p role="status">{msg || (on ? "That's your voice, drawn as you speak. Nothing is recorded." : "")}</p>
    </div>
  );
}
