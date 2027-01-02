import { sections } from "@/lib/story.mjs";
function xml(text) {
  // Do not create an HTML document, fetch linked resources or execute book scripts.
  if (/<!ENTITY/i.test(text))
    throw Error("This book uses unsupported XML entities.");
  const doc = new DOMParser().parseFromString(
    text.replace(/&nbsp;/g, " "),
    "application/xml",
  );
  if (doc.querySelector("parsererror"))
    throw Error("A book section is damaged. Re-export the book and retry.");
  return doc;
}
const nodes = (doc, name) => Array.from(doc.getElementsByTagNameNS("*", name));
async function archive(file, docx) {
  const { unzipSync, strFromU8 } = await import("fflate");
  let size = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      if (
        !(docx
          ? e.name === "word/document.xml"
          : /\.(?:xml|opf|xhtml|html|htm)$/i.test(e.name))
      )
        return false;
      size += e.originalSize;
      if (size > 45000000 || e.originalSize > 18000000)
        throw Error("Too much document markup. Try exporting as plain text.");
      return true;
    },
  });
  const get = (name) => {
    const bytes = files[name];
    if (!bytes)
      throw Error(
        "Missing book section. Use a DRM-free EPUB or a complete DOCX.",
      );
    return xml(strFromU8(bytes));
  };
  if (docx) {
    const doc = get("word/document.xml");
    return nodes(doc, "p")
      .map((p) => {
        const style = nodes(p, "pStyle")[0]?.getAttribute("w:val") || "";
        const line = nodes(p, "t")
          .map((n) => n.textContent)
          .join("");
        return (/^heading[12]$/i.test(style) ? "# " : "") + line;
      })
      .join("\n");
  }
  const root = nodes(
    get("META-INF/container.xml"),
    "rootfile",
  )[0]?.getAttribute("full-path");
  if (!root) throw Error("Invalid EPUB structure.");
  const opf = get(root),
    manifest = new Map(
      nodes(opf, "item").map((n) => [n.id, n.getAttribute("href")]),
    );
  const lines = [];
  for (const ref of nodes(opf, "itemref")) {
    const href = manifest.get(ref.getAttribute("idref"));
    if (!href || ref.getAttribute("linear") === "no") continue;
    const path = decodeURIComponent(
      new URL(href, new URL(root, "https://book.invalid/")).pathname.slice(1),
    );
    const doc = get(path);
    doc
      .querySelectorAll("script,style,nav,aside,[hidden],svg")
      .forEach((n) => n.remove());
    const parts = Array.from(
      doc.querySelectorAll("h1,h2,h3,p,li,blockquote,div"),
    ).filter((n) => !n.querySelector("p,div,h1,h2,h3,li,blockquote"));
    for (const part of parts) {
      const text = part.textContent.replace(/\s+/g, " ").trim();
      if (text)
        lines.push((/^h[12]$/i.test(part.localName) ? "# " : "") + text);
    }
  }
  return lines.join("\n");
}
async function pdf(file, tell, signal, scan) {
  let reader;
  const api = await import("pdfjs-dist/legacy/build/pdf.mjs");
  api.GlobalWorkerOptions.workerSrc = "/pocket/pdf.worker.min.mjs";
  const task = api.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: true,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 1600)
      throw Error("Split PDFs over 1,600 pages into volumes.");
    const pages = [];
    let missing = 0,
      scans = 0;
    const unsure = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      tell("Reading page " + i + " / " + doc.numPages);
      const p = await doc.getPage(i);
      const content = await p.getTextContent();
      let line = "",
        lines = [],
        last = null;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        if (
          last &&
          Math.abs(last.transform[5] - item.transform[5]) >
            Math.max(3, item.height * 0.6)
        ) {
          if (line.trim()) lines.push(line.trim());
          line = "";
        }
        if (
          line &&
          last &&
          item.transform[4] - last.transform[4] - last.width > 2
        )
          line += " ";
        line += item.str;
        if (item.hasEOL) {
          if (line.trim()) lines.push(line.trim());
          line = "";
        }
        last = item;
      }
      if (line.trim()) lines.push(line.trim());
      if (scan && !lines.some((line) => /\p{L}/u.test(line))) {
        reader ||= (await import("./scan")).scanner(signal, tell);
        const result = await reader.recognise(p, i);
        scans++;
        if (result.confidence < 75) unsure.push(i);
        lines = result.lines;
      }
      if (!lines.length) missing++;
      pages.push(lines);
      p.cleanup();
    }
    const edges = new Map();
    for (const page of pages)
      for (const line of new Set([page[0], page.at(-1)]))
        if (line && line.length < 85)
          edges.set(line, (edges.get(line) || 0) + 1);
    const text = pages
      .map((pg) =>
        pg
          .filter(
            (s, i) =>
              !(
                (i === 0 || i === pg.length - 1) &&
                (/^\d+$/.test(s) ||
                  edges.get(s) >= Math.max(4, pages.length * 0.45))
              ),
          )
          .join("\n"),
      )
      .join("\n")
      .replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1");
    if (!text.trim())
      throw Error(
        scan
          ? "No readable text found. Try a clearer English scan or an EPUB."
          : "No selectable text found. Enable English scan recognition or choose an EPUB.",
      );
    return {
      text,
      note: [
        scans
          ? "English text recognition ran on " +
            scans +
            (scans === 1 ? " page. " : " pages. ") +
            "Check names and punctuation."
          : "",
        unsure.length
          ? "Low confidence on pages " +
            unsure.slice(0, 15).join(", ") +
            (unsure.length > 15 ? " and others." : ".")
          : "",
        missing
          ? missing +
            (missing === 1 ? " page" : " pages") +
            " had no readable text."
          : "",
      ]
        .filter(Boolean)
        .join(" "),
      needsReview: Boolean(unsure.length || missing),
    };
  } finally {
    await reader?.stop();
    await task.destroy();
  }
}
export async function readBook(file, tell, signal, scan = true) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "epub", "docx", "txt", "md"].includes(ext))
    throw Error("Choose PDF, EPUB, DOCX, TXT or Markdown.");
  if (file.size > 80000000) throw Error("Choose a book under 80 MB.");
  let text,
    needsReview = false,
    note = "";
  if (ext === "pdf")
    ({ text, note, needsReview } = await pdf(file, tell, signal, scan));
  else if (ext === "epub" || ext === "docx")
    text = await archive(file, ext === "docx");
  else text = await file.text();
  signal.throwIfAborted();
  if (text.includes("\u0000"))
    throw Error("Save this document in UTF-8 format first.");
  const title = file.name.replace(/\.[^.]+$/, "");
  return {
    title,
    note,
    needsReview,
    rows: sections(text, title).map((r) => ({
      ...r,
      text:
        ext === "pdf"
          ? r.text.replace(/([^.!?:"”\s])\n(?=\p{Ll})/gu, "$1 ")
          : r.text,
      id: crypto.randomUUID(),
    })),
  };
}
