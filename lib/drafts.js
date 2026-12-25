// A finished recording is kept on this device until it is safely saved to the account, so a lost connection or closed page can't lose it.
// Drafts belong to one account, and are cleared once saved, thrown away or a week old.
const WEEK = 6048e5;
function run(mode, act) {
  return new Promise((ok, no) => {
    const r = indexedDB.open("vetella-drafts", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("drafts", { keyPath: "user" });
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction("drafts", mode), q = act(tx.objectStore("drafts"));
      tx.oncomplete = () => { ok(q.result); db.close(); };
      tx.onerror = tx.onabort = () => { no(tx.error); db.close(); };
    };
  });
}
export const keepDraft = (user, d) => run("readwrite", (s) => s.put({ ...d, user, at: Date.now() })).catch(() => {});
export const dropDraft = (user) => run("readwrite", (s) => s.delete(user)).catch(() => {});
export async function getDraft(user) {
  const d = await run("readonly", (s) => s.get(user)).catch(() => null);
  if (d && Date.now() - d.at > WEEK) { await dropDraft(user); return null; }
  return d || null;
}
