import { useEffect, useRef, useState } from "react";
import { CAROUSEL, CAROUSEL_SHAPES, DEFAULT_TAB, MAX_IMAGES, PROMPTS, VOICE_LANG, type Tab } from "../data/content";
import { useSwarm } from "../effects/SwarmProvider";
import { useDictation } from "../hooks/useDictation";
import { Mic, Plus } from "../icons";
import { Reveal, SplitText, cx, useTypewriter } from "../motion/index";
import { InfoTile } from "./VideoTile";
import HeroOrbit from "../effects/HeroOrbit";

/*
 * Motion: per-character rise (headline), blur reveal (lead), spring pop (field),
 * typewriter (placeholder), marquee (clips).
 * Swarm: butterflies gather around the field while you type or dictate; on Build they scatter
 * and the prompt itself takes flight — a new butterfly rises from the field in a puff of its letters.
 *
 * The field is a working front end: images can be attached (button, drag and drop, paste)
 * and the microphone dictates into the text. Nothing is sent anywhere — `onBuild`
 * receives the prompt and the files, ready to be wired to a real backend.
 */
interface Attached {
  id: string;
  url: string;
  name: string;
  file: File;
}

// The tile strip under the hero (AIs / Projects / Add-ons / Dashboards). Off to keep the page simple.
const SHOW_CAROUSEL = false as boolean;

export default function Hero({ onBuild }: { onBuild?: (prompt: string, images: File[]) => void }) {
  const swarm = useSwarm();
  const field = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [tab, setTab] = useState<Tab>(DEFAULT_TAB);
  const [switched, setSwitched] = useState(false); // after the first tab change the clips skip the intro delay
  const [images, setImages] = useState<Attached[]>([]);
  const [dropping, setDropping] = useState(false);
  const placeholder = useTypewriter(PROMPTS, !value);

  /* ---- voice ---- */
  const spokenBase = useRef(""); // what was in the field when dictation started
  const voice = useDictation({
    lang: VOICE_LANG,
    onStart: () => {
      spokenBase.current = input.current?.value ?? "";
    },
    onText: (finalText, interimText) => {
      const base = spokenBase.current;
      const gap = base && !/\s$/.test(base) ? " " : "";
      setValue(base + gap + (finalText + interimText).trimStart());
    },
  });

  /* ---- images ---- */
  const addImages = (fileList: FileList | null) => {
    if (!fileList) return;
    const picked = [...fileList].filter((f) => f.type.startsWith("image/"));
    if (!picked.length) return;
    setImages((current) =>
      [
        ...current,
        ...picked.map((file) => ({ id: `${file.name}-${file.size}-${Math.random()}`, url: URL.createObjectURL(file), name: file.name, file })),
      ].slice(0, MAX_IMAGES)
    );
  };
  const removeImage = (id: string) =>
    setImages((current) => {
      const gone = current.find((img) => img.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return current.filter((img) => img.id !== id);
    });
  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(() => () => imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url)), []);

  /* ---- butterflies ---- */
  const centre = (): [number, number] => {
    const r = field.current!.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const gathering = focused || voice.listening;
  useEffect(() => {
    if (!gathering) return;
    const pull = () => swarm.attract(...centre(), { ring: 300 });
    pull();
    window.addEventListener("scroll", pull, { passive: true });
    return () => {
      window.removeEventListener("scroll", pull);
      swarm.release();
    };
  }, [gathering, swarm]);

  const build = () => {
    voice.stop();
    input.current?.blur();
    swarm.release();
    swarm.burst(...centre(), { radius: 1100, force: 1.35 });
    const prompt = value.trim() || PROMPTS[0];
    const r = field.current!.getBoundingClientRect();
    swarm.hatch(r.left + r.width / 2, r.top, { glyphs: prompt });
    onBuild?.(prompt, images.map((img) => img.file));
  };

  const status = voice.error || (voice.listening ? "Listening…" : "");

  return (
    <section className="hero" id="top">
      <div className="hero-inner">
        <div className="hero-copy">
          <Reveal as="p" effect="fade-up" delay={60} className="hero-badge"><i /> Free for now · Mac &amp; Windows</Reveal>
          <h1 className="t-large" data-swarm-quiet>
            <SplitText text="Where all your projects live" effect="rise" stagger={22} delay={150} />
          </h1>
          <Reveal as="p" effect="blur" delay={650} className="t-body1 hero-lead" data-swarm-quiet>
            All your AI in one simple app. Tell Milo what you want, and a team of AI agents gets it done.
          </Reveal>
        </div>

        <div className="hero-stage">
        <HeroOrbit anchor={field} />
        <Reveal effect="pop-glass" delay={850} className="field-wrap">
          <form
            ref={field}
            className={cx("field glass", (focused || voice.listening) && "is-focused", dropping && "is-dropping")}
            onSubmit={(e) => {
              e.preventDefault();
              build();
            }}
            onClick={(e) => {
              if (!(e.target as Element).closest("button")) input.current?.focus();
            }}
            onDragOver={(e) => {
              if (![...e.dataTransfer.types].includes("Files")) return;
              e.preventDefault();
              setDropping(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDropping(false);
              addImages(e.dataTransfer.files);
            }}
          >
            <div className="field-text t-body2">
              <textarea
                ref={input}
                rows={3}
                value={value}
                aria-label="Tell Milo what to do"
                onChange={(e) => setValue(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onPaste={(e) => {
                  if (e.clipboardData.files.length) {
                    e.preventDefault();
                    addImages(e.clipboardData.files);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    build();
                  }
                }}
              />
              {!value && (
                <span className="field-placeholder" aria-hidden="true">
                  {dropping ? "Drop images here" : placeholder}
                  {!dropping && <i className="caret" />}
                </span>
              )}
            </div>

            {images.length > 0 && (
              <ul className="field-files" aria-label="Attached images">
                {images.map((img) => (
                  <li className="field-file" key={img.id}>
                    <img src={img.url} alt={img.name} />
                    <button type="button" aria-label={`Remove ${img.name}`} onClick={() => removeImage(img.id)}>
                      <svg width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true">
                        <path d="M1 1L7 7M7 1L1 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="field-bar">
              <button
                type="button"
                className="icon-btn"
                aria-label="Attach images"
                title="Attach images"
                disabled={images.length >= MAX_IMAGES}
                onClick={() => picker.current?.click()}
              >
                <Plus />
              </button>
              <input
                ref={picker}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  addImages(e.target.files);
                  e.target.value = ""; // so the same file can be picked again
                }}
              />
              <span className={cx("field-status", voice.error && "is-error")} role="status">{status}</span>
              <div className="field-actions">
                <button
                  type="button"
                  className={cx("icon-btn mic", voice.listening && "is-live")}
                  aria-label={voice.listening ? "Stop dictation" : "Dictate"}
                  aria-pressed={voice.listening}
                  title={voice.supported ? "Dictate" : "Voice input is not supported in this browser"}
                  disabled={!voice.supported}
                  onClick={voice.toggle}
                >
                  <Mic />
                </button>
                <button type="submit" className="btn btn-accent">Send</button>
              </div>
            </div>
          </form>
        </Reveal>
        </div>

        {SHOW_CAROUSEL && (<div className="carousel">
          <Reveal effect="fade-up" delay={1050} className="tabs" role="tablist" aria-label="What lives in Milo">
            {(Object.keys(CAROUSEL) as Tab[]).map((name) => (
              <button
                key={name}
                role="tab"
                aria-selected={tab === name}
                className={cx("tab t-tab", tab === name && "is-active")}
                onClick={() => {
                  setTab(name);
                  setSwitched(true);
                }}
              >
                {name}
              </button>
            ))}
          </Reveal>

          <Reveal effect="tiles" delay={1200} className="marquee">
            <div className="marquee-track" key={tab} style={switched ? { "--d": "0ms" } : undefined}>
              {[0, 1, 2].map((copy) =>
                CAROUSEL[tab].map((tile, i) => (
                  <InfoTile
                    key={`${copy}-${i}`}
                    tile={tile}
                    w={CAROUSEL_SHAPES[i][0]}
                    h={CAROUSEL_SHAPES[i][1]}
                    style={{ "--i": i }}
                    aria-hidden={copy !== 1 || undefined}
                  />
                ))
              )}
            </div>
          </Reveal>
        </div>)}
      </div>
    </section>
  );
}
