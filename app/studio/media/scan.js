// Lazily create a single recognizer per book. Only one page bitmap is kept alive.
export function scanner(signal, tell) {
  let worker;
  async function recognise(page, number) {
    const canvas = document.createElement("canvas");
    let timer, abort;
    const stopped = new Promise((_, reject) => {
      abort = () => reject(Error("Text recognition stopped."));
      signal.addEventListener("abort", abort, { once: true });
      timer = setTimeout(
        () => reject(Error("Text recognition timed out. Try a smaller PDF.")),
        120000,
      );
    });
    try {
      signal.throwIfAborted();
      tell("Recognising printed text · Page " + number);
      if (!worker) {
        const { createWorker } = await import("tesseract.js");
        const root = location.origin + "/pocket";
        const loading = createWorker("eng", 1, {
          workerPath: root + "/ocr-worker.js",
          corePath: root,
          langPath: root,
          workerBlobURL: false,
          errorHandler: abort,
        });
        try {
          worker = await Promise.race([loading, stopped]);
        } catch {
          loading.then((w) => w.terminate()).catch(() => {});
          throw Error(
            "Could not open English text recognition. Check your connection or use selectable text only.",
          );
        }
      }
      signal.throwIfAborted();
      const box = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(3, 2300 / Math.max(box.width, box.height)),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const drawing = page.render({
        canvasContext: canvas.getContext("2d"),
        viewport,
      });
      await Promise.race([drawing.promise, stopped]).catch((err) => {
        drawing.cancel();
        throw err;
      });
      const { data } = await Promise.race([worker.recognize(canvas), stopped]);
      return {
        lines: data.text
          .split(/\n/)
          .map((x) => x.trim())
          .filter(Boolean),
        confidence: data.confidence,
      };
    } finally {
      signal.removeEventListener("abort", abort);
      clearTimeout(timer);
      canvas.width = canvas.height = 0;
    }
  }
  return { recognise, stop: () => worker?.terminate() };
}
