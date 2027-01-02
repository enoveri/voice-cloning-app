// Stream decoded packets. A long clip only needs ten numbers per second on disk.
export async function levelsOf(movie, seconds, signal, tell) {
  const { Input, BlobSource, ALL_FORMATS, AudioBufferSink } =
    await import("mediabunny");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(movie),
  });
  const energy = new Float64Array(Math.ceil(seconds * 10)),
    count = new Uint32Array(energy.length);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode()))
      throw Error(
        "No readable original audio. Keep scene timing or position the voice manually.",
      );
    const first = await (
      await input.getPrimaryVideoTrack()
    ).getFirstTimestamp();
    let last = -1;
    for await (const { buffer, timestamp } of new AudioBufferSink(
      track,
    ).buffers()) {
      signal.throwIfAborted();
      const from = timestamp - first;
      if (Math.floor(from) > last) {
        last = Math.floor(from);
        tell(
          "Mapping quiet moments · " +
            Math.min(100, Math.round((from / seconds) * 100)) +
            "%",
        );
      }
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < data.length; i += 4) {
          const n = Math.floor((from + i / buffer.sampleRate) * 10);
          if (n < 0 || n >= energy.length) continue;
          energy[n] += data[i] * data[i];
          count[n]++;
        }
      }
    }
    const peak = Math.max(
      ...energy.map((e, i) => e / Math.max(count[i], 1)),
      1e-9,
    );
    return Array.from(energy, (e, i) =>
      Math.round(Math.sqrt(e / Math.max(count[i], 1) / peak) * 100),
    );
  } finally {
    input.dispose();
  }
}
