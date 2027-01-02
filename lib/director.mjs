// Compare tiny RGB thumbnails, with a local difference guard for changing slide text.
export function compare(a, b) {
  if (!a || !b) return { change: 0, same: false };
  let sum = 0,
    different = 0;
  for (let i = 0; i < a.length; i += 4) {
    const delta =
      Math.abs(a[i] - b[i]) +
      Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2]);
    sum += delta;
    if (delta > 54) different++;
  }
  const change = sum / ((a.length / 4) * 765);
  return { change, same: change < 0.008 && different < 3 };
}
export function frameDetail(pixels) {
  let edges = 0;
  for (let i = 4; i < pixels.length; i += 4) {
    if (i % 128) edges += Math.abs(pixels[i + 1] - pixels[i - 3]);
    if (i >= 128) edges += Math.abs(pixels[i + 1] - pixels[i - 127]);
  }
  return edges / (pixels.length / 4);
}
export function keyframes(row, samples) {
  const length = row.to - row.from;
  const rank = (p) =>
    Math.min(30, p.detail) -
    12 * Math.abs((p.time - row.from) / length - 0.5) -
    Math.min(p.change, 0.5) * 6;
  const candidates = samples
    .filter((s) => s.time >= row.from + 0.15 && s.time <= row.to - 0.15)
    .sort((x, y) => rank(y) - rank(x));
  const first = candidates[0];
  if (!first) return [{ time: (row.to + row.from) / 2 }];
  const other = candidates.find(
    (x) =>
      x.detail >= first.detail * 0.35 &&
      Math.abs(first.time - x.time) >= length * 0.24 &&
      !compare(first.px, x.px).same,
  );
  return (other ? [first, other] : [first]).sort((x, y) => x.time - y.time);
}
// Audio energy in 100ms windows. Place speech in a contiguous interval, never across a cut.
export function placement(row, seconds, levels, quiet) {
  const length = Math.min(seconds, Math.max(0, row.to - row.from - 0.08));
  const slack = Math.max(0, row.to - row.from - 0.08 - length);
  if (row.offset != null) return Math.min(slack, Math.max(0, row.offset));
  if (!quiet || !levels?.length || !length || slack < 0.1) return 0;
  const start = Math.round(row.from * 10),
    n = Math.max(1, Math.ceil(length * 10));
  let total = 0;
  const power = (i) => (levels[i] || 0) ** 2;
  for (let k = 0; k < n; k++) total += power(start + k);
  let best = total,
    at = 0;
  for (let j = 1; j <= Math.floor(slack * 10); j++) {
    total += power(start + j + n - 1) - power(start + j - 1);
    if (total < best - 1e-8) {
      best = total;
      at = j;
    }
  }
  return at / 10;
}
export function cloudWriter(models, tier) {
  const compatible = models.filter(
    (m) =>
      /^models\/gemini-\d+(?:\.\d+)*-flash(?:-lite)?$/.test(m.name) &&
      m.supportedGenerationMethods?.includes("generateContent"),
  );
  const matches = compatible.filter(
    (m) => m.name.endsWith("-lite") === (tier === "lite"),
  );
  return matches.sort((a, b) =>
    b.name.localeCompare(a.name, "en", { numeric: true }),
  )[0];
}

// Keep the start of a spoken phrase on the video clock. Join fragments that
// are too close for a separate clip and leave the original silence intact.
export function dialogueRows(segments, seconds) {
  const rows = [];
  for (const s of segments) {
    if (!Number.isFinite(s.start) || s.start >= seconds || !s.text?.trim())
      continue;
    const last = rows.at(-1);
    if (last && (s.start - last.from < 1.5 || seconds - s.start < 1.5)) {
      last.text += " " + s.text.trim();
      if (last.text.length > 550)
        throw Error("A spoken section is too long. Try a shorter clip.");
      continue;
    }
    const from = Math.min(Math.max(0, s.start), Math.max(0, seconds - 1.5));
    if (last) last.to = from;
    rows.push({ from, to: seconds, text: s.text.trim() });
  }
  if (!rows.length)
    throw Error("No clear speech found. Try a visual script instead.");
  return rows;
}
