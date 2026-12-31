import { useEffect, useRef } from "react";
export default function Preview({ src, player, mix, captions }) {
  const audio = useRef(null);
  useEffect(() => {
    const v = player.current;
    if (!mix || !v) return;
    const url = URL.createObjectURL(mix.blob);
    const a = audio.current;
    a.src = url;
    const sync = () => {
      if (Math.abs(a.currentTime - v.currentTime) > 0.09)
        a.currentTime = v.currentTime;
    };
    const start = () => {
      sync();
      a.playbackRate = v.playbackRate;
      a.play().catch(() => {
        v.pause();
      });
    };
    const pause = () => a.pause();
    const mute = () => {
      if (!v.muted) v.muted = true;
    };
    const events = {
      play: start,
      playing: start,
      timeupdate: sync,
      seeked: sync,
      waiting: pause,
      pause,
      ended: pause,
      volumechange: mute,
      ratechange: () => {
        a.playbackRate = v.playbackRate;
      },
    };
    v.pause();
    v.currentTime = 0;
    v.muted = true;
    const track =
      captions && window.VTTCue
        ? v.addTextTrack("captions", "Narration")
        : null;
    if (track) {
      for (const c of mix.cues)
        track.addCue(new VTTCue(c.from, c.to, c.text.replaceAll("<", "&lt;")));
      track.mode = "showing";
    }
    for (const [e, fn] of Object.entries(events)) v.addEventListener(e, fn);
    return () => {
      for (const [e, fn] of Object.entries(events))
        v.removeEventListener(e, fn);
      if (track) track.mode = "disabled";
      a.pause();
      v.pause();
      v.muted = false;
      a.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [mix, player, captions]);
  return (
    <>
      <video controls playsInline ref={player} src={src || undefined} />
      <audio ref={audio} hidden preload="auto" />
    </>
  );
}
