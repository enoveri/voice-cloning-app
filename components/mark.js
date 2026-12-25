import { Bloom } from "./bloom";
// Each voice keeps one colour everywhere, so it can be recognised before its name is read.
const TINTS = [["#2447cc", "#e4ebff"], ["#0b7a75", "#d9f3f0"], ["#7a35c9", "#efe4fd"], ["#c2410c", "#ffe8dc"], ["#b01e68", "#fde2ef"], ["#8a6100", "#fdf0c8"]];
export function tint(id = "") { let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0; return TINTS[n % TINTS.length]; }
export function Mark({ voice, className = "" }) {
  const [ink, wash] = voice ? tint(voice.id) : ["#4b5b7c", "#e9eef7"];
  return <span className={`mark ${className}`} style={{ "--ink-v": ink, "--wash-v": wash }}><Bloom values={voice?.print} /></span>;
}
