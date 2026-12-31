// Only replay known studio entry points. Never store scripts, tokens or arbitrary URLs.
export function studioDestination(path, query) {
  const q = new URLSearchParams(query);
  if (path === "/studio/business") {
    const view = q.get("view");
    return [
      "Brand voices",
      "Batch",
      "Developers",
      "Datasets",
      "Agency",
      "Orders",
    ].includes(view)
      ? path + "?view=" + encodeURIComponent(view)
      : path;
  }
  if (path === "/studio/narrators") {
    const id = q.get("preview");
    return ["F2", "M2", "eleanor", "vincent"].includes(id)
      ? path + "?preview=" + id
      : path;
  }
  if (path === "/studio/voices" && q.get("add") === "1") return path + "?add=1";
  if (path === "/studio/account" && q.get("plan") === "1")
    return path + "?plan=1";
  return [
    "/studio/projects",
    "/studio/video",
    "/studio/audiobook",
    "/studio/casting",
    "/studio/licensing",
    "/studio/voices",
    "/studio/library",
    "/studio/account",
    "/studio/admin",
  ].includes(path)
    ? path
    : "";
}
const key = "vetella-studio-return";
export function rememberPath() {
  try {
    const path = studioDestination(location.pathname, location.search);
    if (path) sessionStorage.setItem(key, JSON.stringify([path, Date.now()]));
    else sessionStorage.removeItem(key);
  } catch {}
}
export function consumePath() {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!value || location.pathname !== "/studio") return "";
    const [href, at] = JSON.parse(value);
    const [path, search] = href.split("?");
    return Date.now() - at < 1800000 ? studioDestination(path, search) : "";
  } catch {
    return "";
  }
}
