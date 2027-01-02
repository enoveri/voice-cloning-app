import { placement } from "@/lib/director.mjs";

export default function Timeline({
  row,
  levels,
  seconds,
  quiet,
  edit,
  busy,
  map,
  seek,
}) {
  const span = row.to - row.from;
  const start = placement(row, seconds, levels, quiet);
  const length = Math.min(span - 0.08, seconds);
  const max = Math.max(0, span - 0.08 - length);
  const bars = Array.from({ length: 72 }, (_, i) => {
    if (!levels) return 0;
    const a = Math.floor((row.from + (i * span) / 72) * 10);
    const b = Math.ceil((row.from + ((i + 1) * span) / 72) * 10);
    return Math.max(0, ...levels.slice(a, b));
  });
  return (
    <fieldset className="media-stack timeline" disabled={busy}>
      <div className="media-between">
        <b>
          {row.offset != null
            ? "Manual timing"
            : quiet
              ? "Quietest fit"
              : "Scene start"}
        </b>
        <button type="button" className="text-btn" onClick={map}>
          {quiet ? "Use scene starts" : "Find quiet moments"}
        </button>
      </div>
      <div className="time-bed">
        <div aria-hidden="true" className="time-bars">
          {bars.map((n, i) => (
            <i key={i} style={{ height: Math.max(5, n) + "%" }} />
          ))}
        </div>
        {!!seconds && (
          <button
            type="button"
            title="Jump to voice start"
            aria-label="Jump to voice start"
            onClick={() => seek(row.from + start)}
            style={{
              left: (start / span) * 100 + "%",
              width: (length / span) * 100 + "%",
            }}
          />
        )}
        <div className="media-between">
          <span>{row.from.toFixed(1)}s</span>
          <span>{row.to.toFixed(1)}s</span>
        </div>
      </div>
      {seconds > 0 && (
        <label>
          <span className="media-between">
            Voice starts at {(row.from + start).toFixed(1)}s{" "}
            {seconds > length && <b>Fit ×{(seconds / length).toFixed(2)}</b>}
          </span>
          <input
            aria-label="Voice offset"
            type="range"
            min={0}
            max={max}
            step=".1"
            value={start}
            disabled={max < 0.1}
            onChange={(e) => {
              const offset = Number(e.target.value);
              edit({ offset });
              seek(row.from + offset);
            }}
          />
        </label>
      )}
      {row.offset != null && (
        <button
          type="button"
          className="text-btn"
          onClick={() => edit({ offset: null })}
        >
          Reset this scene
        </button>
      )}
      <small>
        {quiet
          ? "Uses original volume to find the quietest space in each scene. Speech and other sounds both count. Manual timings stay fixed. Raise Original sound in Export to hear the source."
          : "Find quieter spaces across the video or drag the slider to delay a line. Captions follow the voice."}
      </small>
    </fieldset>
  );
}
