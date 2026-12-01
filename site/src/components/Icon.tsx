// 20 × 20 line icons (round caps and joins, currentColor)

const ICONS = {
  panel: (
    <>
      <rect x="3.5" y="4" width="13" height="12" rx="2.5" />
      <path d="M12 4v12" />
    </>
  ),
  dashboard: (
    <>
      <path d="M4 8.5 10 4l6 4.5V15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15z" />
      <path d="M8.5 13.5h3" />
    </>
  ),
  signals: (
    <>
      <circle cx="10" cy="10" r="1.6" />
      <path d="M6.6 6.6a4.8 4.8 0 0 0 0 6.8M13.4 6.6a4.8 4.8 0 0 1 0 6.8M4.3 4.3a8 8 0 0 0 0 11.4M15.7 4.3a8 8 0 0 1 0 11.4" />
    </>
  ),
  companies: (
    <>
      <rect x="4" y="3.5" width="8" height="13" rx="1.2" />
      <path d="M12 8h3a1 1 0 0 1 1 1v7.5H4M6.8 6.5h2.4M6.8 9.5h2.4M6.8 12.5h2.4" />
    </>
  ),
  outreach: <path d="M16.5 3.5 9 11M16.5 3.5 11.8 16.5 9 11 3.5 8.2z" />,
  reports: <path d="M4 16V9M8.5 16V5M13 16v-4.5M16.5 16H3" />,
  rising: <path d="m5 11.5 5-4.5 5 4.5M5 15.5 10 11l5 4.5" />,
  chevron: <path d="m8.5 6 4 4-4 4" />,
  help: (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M8.2 8.1a1.9 1.9 0 0 1 3.6.8c0 1.3-1.8 1.6-1.8 2.6M10 13.6h.01" />
    </>
  ),
  settings: (
    <>
      <path d="M6 3.5v4M6 11v5.5M14 3.5v6M14 13v3.5M10 3.5v1.5M10 8.5v8" />
      <circle cx="6" cy="9.2" r="1.7" />
      <circle cx="14" cy="11.3" r="1.7" />
      <circle cx="10" cy="6.8" r="1.7" />
    </>
  ),
  search: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="m13 13 3.5 3.5" />
    </>
  ),
  feature: (
    <>
      <path d="M4 5v4.5A3.5 3.5 0 0 0 7.5 13H16" />
      <path d="M12.5 9.5 16 13l-3.5 3.5" />
    </>
  ),
} as const;

export type IconName = keyof typeof ICONS;

/** stroke widths differ per use in the design: 1.5 (app), 1.6 (plan features), 1.7 (chevrons), 1.8 (new signal) */
export function Icon({ name, stroke = 1.5, className }: { name: IconName; stroke?: number; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
