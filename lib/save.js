export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const fileName = (title, ext) => `${(title || "voiceover").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 50) || "voiceover"}.${ext}`;
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const canShare = () => { try { return !!navigator.canShare?.({ files: [new File(["x"], "x.mp3", { type: "audio/mpeg" })] }); } catch { return false; } };
export async function shareFile(blob, name) {
  try { await navigator.share({ files: [new File([blob], name, { type: "audio/mpeg" })] }); } catch (e) { if (e.name !== "AbortError") saveFile(blob, name); }
}
export function dayOf(iso) {
  const d = new Date(iso), now = new Date(), days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}
