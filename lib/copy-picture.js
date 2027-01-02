import {
  Input,
  ALL_FORMATS,
  BlobSource,
  Output,
  BufferTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  AudioBufferSource,
  canEncodeAudio,
} from "mediabunny";

// For compatible video streams, replace the audio without touching the compressed frames.
export async function copyPicture(file, mix, signal, tell) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  let output,
    started = false;
  try {
    const track = await input.getPrimaryVideoTrack();
    const codec = await track?.getCodec();
    if (!["avc", "vp8", "vp9"].includes(codec)) return null;
    const mp4 = codec === "avc";
    const config = await track.getDecoderConfig();
    if (
      !config ||
      (!mp4 && ((await track.getRotation()) || (await track.getFlip())))
    )
      return null;
    const audio = { codec: mp4 ? "aac" : "opus", bitrate: 128000 };
    if (
      !(await canEncodeAudio(audio.codec, {
        numberOfChannels: 1,
        sampleRate: mix.rate,
        bitrate: audio.bitrate,
      }))
    )
      return null;
    const first = await track.getFirstTimestamp();
    if (Math.abs(first) > 0.1) return null;
    output = new Output({
      format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target: new BufferTarget(),
    });
    const picture = new EncodedVideoPacketSource(codec),
      sound = new AudioBufferSource(audio);
    output.addVideoTrack(
      picture,
      mp4
        ? { transformationMatrix: await track.getTransformationMatrix() }
        : {},
    );
    output.addAudioTrack(sound);
    await output.start();
    started = true;
    let cursor = 0,
      initial = true,
      percent = -1;
    async function writeAudio(until) {
      while (cursor < mix.samples.length && cursor < mix.rate * until) {
        signal.throwIfAborted();
        const data = mix.samples.subarray(cursor, cursor + mix.rate);
        const block = new AudioBuffer({
          length: data.length,
          numberOfChannels: 1,
          sampleRate: mix.rate,
        });
        block.copyToChannel(data, 0);
        await sound.add(block);
        cursor += data.length;
      }
    }
    for await (const packet of new EncodedPacketSink(track).packets()) {
      signal.throwIfAborted();
      const t = packet.timestamp - first;
      await picture.add(
        packet.clone({ timestamp: t }),
        initial ? { decoderConfig: config } : undefined,
      );
      initial = false;
      await writeAudio(t + 0.05);
      const progress = Math.floor((t / mix.seconds) * 100);
      if (progress > percent) {
        percent = progress;
        tell("Copying original video · " + percent + "%");
      }
    }
    if (initial) throw Error("Empty video track.");
    await writeAudio(Infinity);
    signal.throwIfAborted();
    await output.finalize();
    const ext = mp4 ? "mp4" : "webm";
    return {
      blob: new Blob([output.target.buffer], { type: "video/" + ext }),
      ext,
      copied: true,
    };
  } catch (error) {
    if (started) await output.cancel().catch(() => {});
    signal.throwIfAborted();
    return null;
  } finally {
    input.dispose();
  }
}
