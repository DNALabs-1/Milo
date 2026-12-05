/** The right download for this computer: a setup wizard on Windows, the Milo app on a Mac, the zip otherwise. */
export type Dl = { os: "windows" | "mac" | "linux" | "other"; href: string; label: string; steps: string };
export const DOWNLOADS = {
  windows: { os: "windows", href: "/download/Milo-Setup.exe", label: "Download for Windows", steps: "Open Milo-Setup.exe and click Install. Milo opens in its own window and walks you through setup. If Windows says it protected your PC, click More info, then Run anyway." },
  mac: { os: "mac", href: "/download/Milo.dmg", label: "Download for Mac", steps: "Open Milo.dmg and drag Milo into Applications, then open Milo. The first time, your Mac may ask: go to System Settings › Privacy & Security and click Open Anyway." },
  linux: { os: "linux", href: "/download/Milo-linux.tar.gz", label: "Download for Linux", steps: "Unpack Milo-linux.tar.gz, open the Milo folder and run install.sh. Milo appears in your apps menu and opens." },
  other: { os: "other", href: "/#join", label: "Download Milo", steps: "Milo runs on Windows, Mac and Linux. Open this page on your computer to download it." },
} satisfies Record<string, Dl>;
export function detect(): Dl {
  if (typeof navigator === "undefined") return DOWNLOADS.other;
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return DOWNLOADS.windows;
  if (/Macintosh|Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua) && !("ontouchend" in document)) return DOWNLOADS.mac;
  if (/Linux|X11|CrOS/i.test(ua) && !/Android/i.test(ua)) return DOWNLOADS.linux;
  return DOWNLOADS.other;
}
