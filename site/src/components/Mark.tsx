import { useId } from "react";

/** The Milo "M" cut-out, on a 32 × 32 tile (x 4–28, y 6.3–25) */
const FLY =
  "M6.5 25 L6.5 7.5 L11 7.5 L16 14.6 L21 7.5 L25.5 7.5 L25.5 25 L21.4 25 L21.4 14.2 L17.6 19.6 L14.4 19.6 L10.6 14.2 L10.6 25Z";

/** The same cut-out offset by (5.5, 4.125), for the orange tile drawn with room for its glow */
const FLY_O =
  "M12 29.125 L12 11.625 L16.5 11.625 L21.5 18.725 L26.5 11.625 L31 11.625 L31 29.125 L26.9 29.125 L26.9 18.325 L23.1 23.725 L19.9 23.725 L16.1 18.325 L16.1 29.125Z";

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
