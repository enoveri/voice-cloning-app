"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useStudio } from "../context";
import { mp3, prepare, generate } from "./audio";
import {
  VERSION,
  kinds,
  sectors,
  money,
  share,
  rules,
  date,
} from "@/lib/licensing.mjs";
import { Mic, Sound, Shield, Arrow } from "@/components/icons";

export function Listen({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!value) return;
    const url = URL.createObjectURL(mp3(value));
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [value]);
  return value ? (
    <audio
      controls
      ref={ref}
      preload="metadata"
      onPlay={(e) =>
        document.querySelectorAll("audio").forEach((a) => {
          if (a !== e.currentTarget) a.pause();
        })
      }
    />
  ) : null;
}

function AudioField({
  demo = false,
  voice,
  script,
  language = "English",
  onChange,
}) {
  const [audio, set] = useState(""),
    [busy, work] = useState(""),
    [error, fail] = useState(""),
    [source, choose] = useState("recorded");
  const studio = useStudio(),
    field = useRef(null),
    capture = useRef(null),
    alive = useRef(true);
  const [seconds, countdown] = useState(null);
  async function recordTake() {
    if (capture.current) return capture.current.stop();
    if (busy) return;
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error(
          "This browser cannot record here. Choose an audio file instead.",
        );
      work("Opening microphone…");
      fail("");
      set("");
      onChange(null);
      studio.setTrack(null);
      document.querySelectorAll("audio").forEach((a) => a.pause());
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const close = () => stream.getTracks().forEach((track) => track.stop());
      if (!alive.current) return close();
      const recorder = new MediaRecorder(stream),
        parts = [],
        duration = demo ? 8 : 58;
      let timer, limit;
      function stop() {
        clearInterval(timer);
        clearTimeout(limit);
        if (recorder.state !== "inactive") recorder.stop();
        close();
        capture.current = null;
      }
      recorder.ondataavailable = (event) => parts.push(event.data);
      recorder.onstop = () => {
        stop();
        if (!alive.current) return;
        countdown(null);
        run(new Blob(parts, { type: recorder.mimeType }), "recorded");
      };
      recorder.start();
      capture.current = { stop };
      countdown(duration);
      work("Recording…");
      timer = setInterval(() => countdown((s) => Math.max(0, s - 1)), 1000);
      limit = setTimeout(stop, duration * 1000);
    } catch (e) {
      stream?.getTracks().forEach((track) => track.stop());
      work("");
      fail(
        e.name === "NotAllowedError"
          ? "Allow the microphone or choose an audio file."
          : e.message,
      );
    }
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      capture.current?.stop();
    };
  }, []);
  async function run(file, origin = "recorded") {
    if (busy) return;
    work("Preparing audio…");
    fail("");
    set("");
    onChange(null);
    const kind = file ? origin : "synthetic";
    try {
      studio.setTrack(null);
      const b = file
        ? await prepare(file, demo)
        : await generate(voice, script, work);
      if (alive.current) {
        set(b);
        choose(kind);
        onChange({ clip: b, source: kind });
      }
    } catch (e) {
      fail(e.message || "Audio could not be loaded.");
    } finally {
      work("");
    }
  }
  return (
    <fieldset className="lic-audio">
      <legend>{demo ? "Listening sample" : "Finished audio"}</legend>
      <p>
        {demo
          ? "Record or upload a separate demo, without your consent statement. Signed-in listeners can hear the first eight seconds."
          : "Deliver only the approved words, in your own voice. Maximum 59 seconds."}
      </p>
      <div className="row">
        <input
          ref={field}
          type="file"
          hidden
          accept="audio/*"
          onChange={(e) => {
            const f = e.target.files[0];
            e.target.value = "";
            if (f) run(f);
          }}
        />
        <button
          type="button"
          className="btn plain small"
          disabled={!!busy}
          onClick={() => field.current.click()}
        >
          Choose audio
        </button>
        <button
          className="btn small"
          type="button"
          onClick={recordTake}
          disabled={!!busy && seconds === null}
        >
          <Mic />
          {seconds === null ? "Record" : "Stop · " + seconds + "s"}
        </button>
        {!demo && voice && /english|^en$/i.test(language) && (
          <button
            type="button"
            className="btn small"
            disabled={!!busy || !script.trim()}
            onClick={() => run()}
          >
            <Sound />
            Generate on device
          </button>
        )}
      </div>
      {!demo && voice && /english|^en$/i.test(language) && (
        <small>
          Pocket runs in your browser. English only, about 175 MB on first use.
        </small>
      )}
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
      <Listen value={audio} />
      {!demo && audio && (
        <label>
          How was this made?
          <select
            value={source}
            onChange={(e) => {
              choose(e.target.value);
              onChange({ clip: audio, source: e.target.value });
            }}
          >
            <option value="recorded">Human recording</option>
            <option value="synthetic">AI-generated speech</option>
          </select>
        </label>
      )}
    </fieldset>
  );
}

export function Terms({ o }) {
  return (
    <div className="lic-terms">
      <h3>
        {o.alias} · {o.language}
      </h3>
      <p>
        {o.kind} · {o.sector} · {o.days} days · {o.uses} placement
        {o.uses === 1 ? "" : "s"}
      </p>
      <p>
        <b>Where</b> {o.channels}
      </p>
      {o.restrictions && (
        <p>
          <b>Limits</b> {o.restrictions}
        </p>
      )}
      {o.kind === "Exclusive" && (
        <p>
          Exclusive for this saved voice on Vetella during the licence period.
        </p>
      )}
      <strong>
        {money(o.price)} {o.price > 0 ? "once" : ""}
      </strong>
    </div>
  );
}
function Consent({ children }) {
  return (
    <label className="lic-confirm">
      <input required type="checkbox" />
      <span>
        {children} I accept the{" "}
        <a href="/terms#licensing" target="_blank" rel="noreferrer">
          licence terms
        </a>
        .
      </span>
    </label>
  );
}

export function OfferForm({ sources, send, busy }) {
  const { voices } = useStudio();
  const [lid, setLid] = useState(sources[0]?.id),
    [instant, mode] = useState(false),
    [preset, script] = useState(""),
    [price, cost] = useState(""),
    [kind, type] = useState(kinds[0]),
    [lang, language] = useState("English"),
    [clip, setClip] = useState(null),
    [preview, demo] = useState(null);
  const selected = sources.find((s) => s.id === lid),
    voice = voices.find((v) => v.id === selected?.voice);
  if (!sources.length)
    return (
      <div className="lic-form">
        <h2>Start with your own voice</h2>
        <p>
          Only adults can license their own recording with spoken consent.
          Publish your casting profile, then come back to set a price and
          permissions.
        </p>
        {voices.some(
          (v) => v.relationship === "self" && v.consent_method === "spoken",
        ) ? (
          <Link className="btn" href="/studio/casting?list=1">
            List my voice <Arrow />
          </Link>
        ) : (
          <Link className="btn" href="/studio/voices?add=1">
            Record my voice <Mic />
          </Link>
        )}
      </div>
    );
  function submit(e) {
    e.preventDefault();
    if (!preview || (instant && !clip)) return;
    send("publish", {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      id: lid,
      consent: VERSION,
      preview: preview.clip,
      ...(instant ? { preset, ...clip } : {}),
    });
  }
  return (
    <form className="lic-form" onSubmit={submit}>
      <label>
        Casting profile
        <select
          value={lid}
          onChange={(e) => {
            setLid(e.target.value);
            setClip(null);
            demo(null);
          }}
        >
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.alias} · {s.locale}
            </option>
          ))}
        </select>
      </label>
      <AudioField key={"demo" + lid} demo onChange={demo} />
      <div className="lic-pair">
        <label>
          Usage
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              type(e.target.value);
              if (e.target.value === "Exclusive") {
                mode(false);
                setClip(null);
              }
            }}
          >
            {kinds.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Allowed sector
          <select name="sector">
            {sectors.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Language
        <input
          required
          name="language"
          value={lang}
          onChange={(e) => {
            language(e.target.value);
            setClip(null);
          }}
          minLength={2}
          maxLength={60}
        />
      </label>
      <label>
        Channels and territory
        <input
          name="channels"
          required
          minLength={3}
          maxLength={200}
          placeholder="Podcasts in Uganda and Kenya"
        />
      </label>
      <label>
        Additional restrictions
        <textarea
          name="restrictions"
          maxLength={400}
          placeholder="For example, no betting or alcohol promotions"
        />
      </label>
      <div className="lic-pair">
        <label>
          Days from activation
          <input
            name="days"
            type="number"
            required
            defaultValue={30}
            min={1}
            max={365}
          />
        </label>
        <label>
          Placements
          <input
            name="uses"
            type="number"
            required
            defaultValue={1}
            min={1}
            max={1000}
          />
        </label>
      </div>
      <label>
        One-time fee in UGX
        <input
          type="number"
          name="price"
          required
          value={price}
          onChange={(e) => cost(e.target.value)}
          min={Number(price) > 0 ? 1000 : 0}
          max={5000000}
          placeholder="0 or 1,000 to 5,000,000"
        />
      </label>
      {price > 0 ? (
        <div className="lic-terms">
          Your 70% share · {money(share(price))}
          <br />
          Vetella 30% · {money(price - share(price))}
          <p>Our team verifies payouts manually using your account email.</p>
        </div>
      ) : (
        <small>
          Enter zero to grant licences for free. The casting rate is separate.
        </small>
      )}
      <label>
        Script permissions
        <select
          value={instant ? "instant" : "review"}
          onChange={(e) => {
            mode(e.target.value === "instant");
            setClip(null);
          }}
        >
          <option value="review">Review each client script</option>
          {kind !== "Exclusive" && (
            <option value="instant">
              Automatically license one fixed clip
            </option>
          )}
        </select>
      </label>
      {instant ? (
        <>
          <label>
            Pre-approved words
            <textarea
              required
              value={preset}
              minLength={3}
              maxLength={500}
              onChange={(e) => {
                script(e.target.value);
                setClip(null);
              }}
            />
          </label>
          <AudioField
            key={JSON.stringify([lid, preset, lang])}
            voice={voice}
            language={lang}
            script={preset}
            onChange={setClip}
          />
          <p>
            Every qualifying client can license the same clip. No further
            approval is required.
          </p>
        </>
      ) : (
        <p>
          You review each exact script and deliver the audio before a buyer can
          pay. Exclusive offers reserve this saved voice during checkout and the
          licence term.
        </p>
      )}
      <p>{rules}</p>
      <Consent>
        I am 18 or older. This is my voice, I own these clips, and I authorise
        the selected uses and fee split.
      </Consent>
      <button
        className="btn lime"
        disabled={busy || !preview || (instant && !clip)}
      >
        Publish offer <Arrow />
      </button>
    </form>
  );
}

export function RequestForm({ o, send, busy }) {
  return (
    <form
      className="lic-form"
      onSubmit={(e) => {
        e.preventDefault();
        send("request", {
          ...Object.fromEntries(new FormData(e.currentTarget)),
          id: o.id,
          accept: VERSION,
        });
      }}
    >
      <Terms o={o} />
      <label>
        Your name or organisation
        <input name="client" required minLength={2} maxLength={90} />
      </label>
      <label>
        Project title
        <input name="project" required minLength={3} maxLength={160} />
      </label>
      <label>
        How and where will it be used?
        <textarea
          name="scope"
          minLength={8}
          maxLength={500}
          required
          placeholder="Describe your audience, platforms and release plans."
        />
      </label>
      {o.preset ? (
        <div className="lic-terms">
          <b>Fixed {o.source === "synthetic" ? "AI" : "recorded"} clip</b>
          <p>{o.preset}</p>
        </div>
      ) : (
        <label>
          Exact script in {o.language}
          <textarea
            name="script"
            required
            minLength={3}
            maxLength={500}
            placeholder="Up to 500 characters. Keep private information out."
          />
        </label>
      )}
      <p>{rules}</p>
      <p>
        {o.preset
          ? "This exact clip is already approved."
          : "The owner must approve and supply the audio. It may be AI-generated."}{" "}
        {o.price > 0
          ? "You have 48 hours to pay after approval. No charge now."
          : "Use starts at activation."}
      </p>
      <Consent>
        I have rights to this script and will register each placement.
      </Consent>
      <button disabled={busy} className="btn lime">
        {o.preset
          ? o.price
            ? "Reserve for checkout"
            : "Activate free licence"
          : "Send for approval"}
      </button>
    </form>
  );
}

export function Review({ g, o, send, busy }) {
  const { voices } = useStudio(),
    [clip, set] = useState(null);
  return (
    <form
      className="lic-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (clip) send("approve", { id: g.id, ...clip, consent: VERSION });
      }}
    >
      <Terms o={o} />
      <h3>
        {g.client} · {g.project}
      </h3>
      <p>{g.scope}</p>
      <div className="lic-terms">
        <b>Requested script</b>
        <p>{g.script}</p>
      </div>
      <AudioField
        voice={voices.find((v) => v.id === o.voice)}
        language={o.language}
        script={g.script}
        onChange={set}
      />
      <Consent>
        I reviewed these words, the use and the audio. I approve this delivery
        for {g.client}.
      </Consent>
      <button className="btn lime" disabled={busy || !clip}>
        <Shield />
        Approve and deliver
      </button>
    </form>
  );
}

export function Checkout({ g, o, busy, pay }) {
  return (
    <form
      className="lic-form"
      onSubmit={(e) => {
        e.preventDefault();
        pay("start", g.id, new FormData(e.currentTarget).get("phone"));
      }}
    >
      <Terms o={o} />
      <p>
        {g.project} ·{" "}
        {g.source === "synthetic" ? "AI speech" : "Human recording"}
      </p>
      <p>
        Pay by MTN MoMo or Airtel Money in Uganda before{" "}
        {date(new Date(Date.parse(g.approved) + 172800000))}. Approve the prompt
        only on your own phone. Never enter a PIN here.
      </p>
      <label>
        Mobile money number
        <input
          name="phone"
          type="tel"
          required
          placeholder="0772 123 456"
          maxLength={18}
        />
      </label>
      <button className="btn lime" disabled={busy}>
        Request payment · {money(o.price)}
      </button>
    </form>
  );
}
