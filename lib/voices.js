// Voices (name, consent record, sample) stay in this browser's IndexedDB.
function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open("vetella-voices", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("voices", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function run(mode, act) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction("voices", mode);
      const req = act(tx.objectStore("voices"));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}
export const listVoices = async () => (await run("readonly", (s) => s.getAll())).sort((a, b) => b.agreedAt.localeCompare(a.agreedAt));
export const saveVoice = (v) => run("readwrite", (s) => s.add(v));
export const deleteVoice = (id) => run("readwrite", (s) => s.delete(id));
