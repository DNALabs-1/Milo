/*
 * Motion kit — small, dependency-free building blocks.
 * Everything is driven by two things: an "is-in" class added when an element
 * scrolls into view, and a --p custom property (0..1) for scroll-scrubbed moves.
 * The actual movement lives in styles.css under "MOTION".
 */
import {
  useEffect,
  useRef,
  useState,
  type AllHTMLAttributes,
  type CSSProperties,
  type ElementType,
  type ReactNode,
  type RefObject,
} from "react";

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

export const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** true once the element is on screen (or, with once=false, while it is). */
export function useInView(
  ref: RefObject<Element | null>,
  { once = true, margin = "0px 0px -12% 0px", threshold = 0.15 }: { once?: boolean; margin?: string; threshold?: number } = {}
) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { rootMargin: margin, threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, once, margin, threshold]);
  return inView;
}

/**
 * Writes scroll progress onto the element as a CSS variable.
 * start/end are viewport fractions for the element's top edge:
 * progress is 0 when the top is at `start` × viewport height, 1 at `end`.
 */
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  { start = 1, end = 0.35, name = "--p" }: { start?: number; end?: number; name?: string } = {}
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) {
      el.style.setProperty(name, "1");
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const top = el.getBoundingClientRect().top;
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (start * vh - top) / ((start - end) * vh)));
      el.style.setProperty(name, p.toFixed(4));
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [ref, start, end, name]);
}

/** Wraps children and plays a CSS effect (m-<effect>) when scrolled into view. */
type RevealProps = Omit<AllHTMLAttributes<HTMLElement>, "as" | "style"> & {
  as?: ElementType;
  effect?: string;
  delay?: number;
  style?: CSSProperties;
  children?: ReactNode;
};

export function Reveal({ as: Tag = "div", effect = "fade-up", delay = 0, className = "", style, children, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);
  return (
    <Tag
      ref={ref}
      className={cx("m", `m-${effect}`, inView && "is-in", className)}
      style={{ "--d": `${delay}ms`, ...style }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * Splits text into characters or words so each can move on its own.
 * effect: "rise" (masked rise), "word-rise" (rise + fade), "blur" (blur resolve).
 */
export function SplitText({
  text,
  by = "char",
  effect = "rise",
  stagger = 18,
  delay = 0,
  className = "",
}: {
  text: string;
  by?: "char" | "word";
  effect?: string;
  stagger?: number;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  let index = 0;
  const words = text.split(" ");
  return (
    <span
      ref={ref}
      className={cx("split", `split-${effect}`, inView && "is-in", className)}
      style={{ "--stagger": `${stagger}ms`, "--d": `${delay}ms` }}
      aria-label={text}
      role="text"
    >
      {words.map((word, w) => (
        <span key={w} aria-hidden="true">
          <span className="split-word">
            {by === "char" ? (
              [...word].map((ch, c) => (
                <span className="split-unit" style={{ "--i": index++ }} key={c}>
                  {ch}
                </span>
              ))
            ) : (
              <span className="split-unit" style={{ "--i": index++ }}>
                {word}
              </span>
            )}
          </span>
          {w < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}

/** Letters start as random code glyphs and lock in from left to right. `delay` (ms) holds the start. */
export function Scramble({
  text,
  duration = 1200,
  delay = 0,
  className = "",
}: {
  text: string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const [shown, setShown] = useState(text);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!inView) return;
    if (reducedMotion()) {
      setStarted(true);
      return;
    }
    const pool = "abcdefghijklmnopqrstuvwxyz{}<>/=;";
    let raf = 0;
    let lastPaint = 0;
    let t0 = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      if (now - lastPaint > 45 || p === 1) {
        lastPaint = now;
        const locked = Math.floor(p * text.length);
        let next = "";
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          next += i < locked || ch === " " ? ch : pool[(Math.random() * pool.length) | 0];
        }
        setShown(next);
      }
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => {
      t0 = performance.now();
      setStarted(true);
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [inView, text, duration, delay]);
  return (
    <span ref={ref} className={cx("scramble", started && "is-in", className)} aria-label={text} role="text">
      <span className="scramble-ghost" aria-hidden="true">{text}</span>
      <span className="scramble-live" aria-hidden="true">{shown}</span>
    </span>
  );
}

/** Counts from zero to `value` when scrolled into view. */
export function CountUp({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  duration = 1700,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const [n, setN] = useState(reducedMotion() ? value : 0);
  useEffect(() => {
    if (!inView || reducedMotion()) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      setN(value * (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, duration]);
  const final = `${prefix}${value.toFixed(decimals)}${suffix}`;
  return (
    <span ref={ref} className="countup" aria-label={final} role="text">
      <span aria-hidden="true">{`${prefix}${n.toFixed(decimals)}${suffix}`}</span>
    </span>
  );
}

/** Digits roll into place like an odometer; other characters stay put. */
export function GlyphRoll({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  return (
    <span ref={ref} className={cx("roll", inView && "is-in", className)} aria-label={text} role="text">
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span className="roll-col" style={{ "--n": Number(ch) + 10, "--i": i }} aria-hidden="true" key={i}>
            <span className="roll-size">{ch}</span>
            <span className="roll-strip">
              {Array.from({ length: 20 }, (_, k) => (
                <span key={k}>{k % 10}</span>
              ))}
            </span>
          </span>
        ) : (
          <span aria-hidden="true" key={i}>{ch}</span>
        )
      )}
    </span>
  );
}

/** Types each phrase, holds, erases, moves to the next. Returns the current string. */
export function useTypewriter(
  phrases: string[],
  active = true,
  { typeMs = 34, eraseMs = 14, holdMs = 2400 }: { typeMs?: number; eraseMs?: number; holdMs?: number } = {}
) {
  const [out, setOut] = useState(reducedMotion() ? phrases[0] : "");
  useEffect(() => {
    if (!active || reducedMotion()) return;
    let phrase = 0;
    let chars = 0;
    let erasing = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const step = () => {
      const full = phrases[phrase];
      if (!erasing) {
        chars++;
        setOut(full.slice(0, chars));
        if (chars === full.length) {
          erasing = true;
          timer = setTimeout(step, holdMs);
          return;
        }
        timer = setTimeout(step, typeMs);
      } else {
        chars -= 2;
        if (chars <= 0) {
          chars = 0;
          erasing = false;
          phrase = (phrase + 1) % phrases.length;
        }
        setOut(full.slice(0, chars));
        timer = setTimeout(step, eraseMs);
      }
    };
    timer = setTimeout(step, 600);
    return () => clearTimeout(timer);
  }, [active, phrases, typeMs, eraseMs, holdMs]);
  return out;
}
