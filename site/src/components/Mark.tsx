import { useId } from "react";

/** The Milo mark cut-out: a core with three engines in orbit, on a 32 × 32 tile (x 4–28, y 6.3–25) */
const FLY =
  "M11.9 16A4.1 4.1 0 1 0 20.1 16A4.1 4.1 0 1 0 11.9 16ZM13.65 7.4A2.35 2.35 0 1 0 18.35 7.4A2.35 2.35 0 1 0 13.65 7.4ZM21.098 20.3A2.35 2.35 0 1 0 25.798 20.3A2.35 2.35 0 1 0 21.098 20.3ZM6.202 20.3A2.35 2.35 0 1 0 10.902 20.3A2.35 2.35 0 1 0 6.202 20.3ZM19.909 7.617A9.25 9.25 0 0 1 25.215 16.806L23.92 16.693A7.95 7.95 0 0 0 19.36 8.795ZM21.306 23.577A9.25 9.25 0 0 1 10.694 23.577L11.44 22.512A7.95 7.95 0 0 0 20.56 22.512ZM6.785 16.806A9.25 9.25 0 0 1 12.091 7.617L12.64 8.795A7.95 7.95 0 0 0 8.08 16.693Z";

/** The same cut-out offset by (5.5, 4.125), for the orange tile drawn with room for its glow */
const FLY_O =
  "M17.4 20.125A4.1 4.1 0 1 0 25.6 20.125A4.1 4.1 0 1 0 17.4 20.125ZM19.15 11.525A2.35 2.35 0 1 0 23.85 11.525A2.35 2.35 0 1 0 19.15 11.525ZM26.598 24.425A2.35 2.35 0 1 0 31.298 24.425A2.35 2.35 0 1 0 26.598 24.425ZM11.702 24.425A2.35 2.35 0 1 0 16.402 24.425A2.35 2.35 0 1 0 11.702 24.425ZM25.409 11.742A9.25 9.25 0 0 1 30.715 20.931L29.42 20.818A7.95 7.95 0 0 0 24.86 12.92ZM26.806 27.702A9.25 9.25 0 0 1 16.194 27.702L16.94 26.637A7.95 7.95 0 0 0 26.06 26.637ZM12.285 20.931A9.25 9.25 0 0 1 17.591 11.742L18.14 12.92A7.95 7.95 0 0 0 13.58 20.818Z";

type Props = { className?: string };

/** a unique, url()-safe prefix for one mark's gradient ids */
function useMarkId() {
  return "m" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
}

/** White glass tile with a dark firefly: the nav, footer and Glow plan mark */
export function MarkWhite({ className }: Props) {
  const id = useMarkId();
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="8" fill={`url(#${id}a)`} />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" stroke={`url(#${id}b)`} strokeOpacity="0.5" />
      <use href={`#${id}p`} fill={`url(#${id}c)`} />
      <mask id={`${id}m`} fill="white">
        <use href={`#${id}p`} />
      </mask>
      <path d={FLY} strokeWidth="1.6" stroke={`url(#${id}d)`} strokeOpacity="0.5" mask={`url(#${id}m)`} />
      <defs>
        <linearGradient id={`${id}a`} x1="16" y1="0" x2="16" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0.8" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="16" y1="0" x2="16" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="16.0003" y1="7" x2="16.0003" y2="24.9998" gradientUnits="userSpaceOnUse">
          <stop />
          <stop offset="1" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id={`${id}d`} x1="16.0003" y1="24.9998" x2="16.0003" y2="7" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <path id={`${id}p`} d={FLY} fillRule="evenodd" clipRule="evenodd" />
      </defs>
    </svg>
  );
}

/** Orange app icon with a white firefly and a warm drop shadow: the hero, sidebar, Swarm plan and problem tile */
export function MarkOrange({ className }: Props) {
  const id = useMarkId();
  return (
    <svg className={className} aria-hidden="true" viewBox="5.5 4.125 32 32" overflow="visible" fill="none">
      <g filter={`url(#${id}f)`}>
        <rect x="5.5" y="4.125" width="32" height="32" rx="8" fill={`url(#${id}a)`} />
        <rect x="6" y="4.625" width="31" height="31" rx="7.5" stroke={`url(#${id}b)`} strokeOpacity="0.5" />
        <use href={`#${id}p`} fill={`url(#${id}c)`} />
        <mask id={`${id}m`} fill="white">
          <use href={`#${id}p`} />
        </mask>
        <path d={FLY_O} strokeWidth="1.6" stroke={`url(#${id}d)`} strokeOpacity="0.9" mask={`url(#${id}m)`} />
      </g>
      <defs>
        <filter id={`${id}f`} x="0" y="0" width="43" height="43" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feFlood floodOpacity="0" result="BackgroundImageFix" />
          <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
          <feOffset dy="1.375" />
          <feGaussianBlur stdDeviation="2.75" />
          <feComposite in2="hardAlpha" operator="out" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.898039 0 0 0 0 0.541438 0 0 0 0 0.207843 0 0 0 0.333333 0" />
          <feBlend mode="normal" in2="BackgroundImageFix" result="shadow" />
          <feBlend mode="normal" in="SourceGraphic" in2="shadow" result="shape" />
        </filter>
        <linearGradient id={`${id}a`} x1="21.5" y1="4.125" x2="21.5" y2="36.125" gradientUnits="userSpaceOnUse">
          <stop offset="0.262986" stopColor="#FF7700" />
          <stop offset="1" stopColor="#FAF564" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="21.5" y1="4.125" x2="21.5" y2="36.125" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="21.5003" y1="11.125" x2="21.5003" y2="29.1248" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" />
          <stop offset="0.578888" stopColor="white" stopOpacity="0.7" />
        </linearGradient>
        <linearGradient id={`${id}d`} x1="21.5003" y1="11.125" x2="21.5003" y2="29.1248" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <path id={`${id}p`} d={FLY_O} fillRule="evenodd" clipRule="evenodd" />
      </defs>
    </svg>
  );
}

/** The bare firefly in ink: the Spark plan mark */
export function MarkGlyph({ className }: Props) {
  return (
    <svg className={className} viewBox="3 5 26 22" aria-hidden="true">
      <path fill="#111" fillRule="evenodd" d={FLY} />
    </svg>
  );
}
