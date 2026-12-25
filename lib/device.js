// Voices saved by the first test version, which lived only in the browser.
function run(mode, act) {
  return new Promise((ok, no) => {
    const r = indexedDB.open("vetella-voices", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("voices", { keyPath: "id" });
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction("voices", mode), q = act(tx.objectStore("voices"));
      tx.oncomplete = () => { ok(q.result); db.close(); };
      tx.onerror = tx.onabort = () => { no(tx.error); db.close(); };
    };
  });
}
export const deviceVoices = () => run("readonly", (s) => s.getAll()).catch(() => []);
export const forgetDeviceVoice = (id) => run("readwrite", (s) => s.delete(id));
