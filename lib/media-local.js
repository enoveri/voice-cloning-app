let opening;
function connect() {
  return (opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open("vetella-media-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  }));
}
export async function localData(prefix, op, key, value) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
        "files",
        op === "read" ? "readonly" : "readwrite",
      ),
      s = tx.objectStore("files");
    const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
    const result = {};
    if (op === "read") {
      const c = s.openCursor(range);
      c.onsuccess = () => {
        if (c.result) {
          result[c.result.key.slice(prefix.length)] = c.result.value;
          c.result.continue();
        }
      };
    } else if (op === "prune") {
      for (const id of key) if (id.startsWith("clip/")) s.delete(prefix + id);
    } else if (op === "erase") s.delete(range);
    else if (op === "replace") {
      s.delete(range);
      s.put(value.meta, prefix + "meta");
      if (value.movie) s.put(value.movie, prefix + "movie");
    } else s.put(value, prefix + key);
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
  });
}
