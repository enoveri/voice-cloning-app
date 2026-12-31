import {
  Output,
  BufferTarget,
  WebMOutputFormat,
  Mp4OutputFormat,
  CanvasSource,
  AudioBufferSource,
  Input,
  ALL_FORMATS,
  BlobSource,
  CanvasSink,
  canEncodeVideo,
  canEncodeAudio,
} from "mediabunny";

// Export on the audio timebase. UI refreshes and device load must never drop a caption.
export async function encodeVideo(canvas, mix, movie, draw, signal) {
  const fps = 24,
    frames = Math.ceil(mix.seconds * fps),
    w = canvas.width,
    h = canvas.height;
  const video = { width: w, height: h, bitrate: 3500000 },
    audio = { sampleRate: 48000, numberOfChannels: 1, bitrate: 128000 };
  const mp4 =
    (await canEncodeVideo("avc", video)) &&
    (await canEncodeAudio("aac", audio));
  if (
    !mp4 &&
    !(
      (await canEncodeVideo("vp8", video)) &&
      (await canEncodeAudio("opus", audio))
    )
  )
    throw Error(
      "This device has no compatible video encoder. Try a recent desktop browser.",
    );
  const output = new Output({
    target: new BufferTarget(),
    format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
  });
  const picture = new CanvasSource(canvas, {
    codec: mp4 ? "avc" : "vp8",
    bitrate: video.bitrate,
  });
  const sound = new AudioBufferSource({
    codec: mp4 ? "aac" : "opus",
    bitrate: audio.bitrate,
  });
  output.addVideoTrack(picture, { frameRate: fps });
  output.addAudioTrack(sound);
  let input,
    iterator,
    started = false;
  try {
    signal.throwIfAborted();
    if (movie) {
      input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(movie),
      });
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode()))
        throw Error("Cannot decode this clip. Try a different MP4 or WebM.");
      const first = await track.getFirstTimestamp();
      iterator = new CanvasSink(track, { poolSize: 3 }).canvasesAtTimestamps(
        Array.from({ length: frames }, (_, i) => first + i / fps),
      );
    }
    const ac = new OfflineAudioContext(
      1,
      Math.ceil(mix.seconds * 48000),
      48000,
    );
    const source = ac.createBufferSource();
    source.buffer = ac.createBuffer(1, mix.samples.length, mix.rate);
    source.buffer.copyToChannel(mix.samples, 0);
    source.connect(ac.destination);
    source.start();
    const pcm = await ac.startRendering();
    await output.start();
    started = true;
    let last;
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      if (iterator) last = (await iterator.next()).value?.canvas || last;
      if (iterator && !last)
        throw Error("Could not read the first frame of your video.");
      const t = i / fps;
      draw(t, last);
      await picture.add(t, Math.min(1 / fps, mix.seconds - t));
      if (i % 12 === 0) {
        const from = i * 2000,
          to = Math.min(from + 24000, pcm.length);
        const part = new AudioBuffer({
          length: to - from,
          sampleRate: 48000,
          numberOfChannels: 1,
        });
        part.copyToChannel(pcm.getChannelData(0).subarray(from, to), 0);
        await sound.add(part);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    signal.throwIfAborted();
    await output.finalize();
    const ext = mp4 ? "mp4" : "webm";
    return {
      blob: new Blob([output.target.buffer], { type: "video/" + ext }),
      ext,
    };
  } catch (e) {
    if (started) await output.cancel().catch(() => {});
    throw e;
  } finally {
    input?.dispose();
  }
}
