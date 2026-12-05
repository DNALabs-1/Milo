import { useEffect, useState } from "react";
import styles from "./AfterDownload.module.css";

/** Pops up the moment someone downloads Milo: the few steps to open it, with a picture of exactly what their
 *  computer will show and which button to press. Macs and Windows both warn about apps that aren't from their
 *  store, and nobody would know what to do without being told. Listens for any link to the downloads, site-wide. */
type Os = "mac" | "windows" | "linux";
export function AfterDownload() {
  const [os, setOs] = useState<Os | null>(null);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      const href = a?.getAttribute("href") ?? "";
      if (/\/download\/Milo\.dmg|\/download\/Milo-mac\.zip/i.test(href)) setOs("mac");
      else if (/\/download\/Milo-Setup\.exe/i.test(href)) setOs("windows");
      else if (/\/download\/Milo-linux\.tar\.gz/i.test(href)) setOs("linux");
    };
    document.addEventListener("click", on);
    return () => document.removeEventListener("click", on);
  }, []);
  useEffect(() => {
    if (!os) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOs(null);
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [os]);
  if (!os) return null;
  return (
    <div className={styles.back} onClick={(e) => e.target === e.currentTarget && setOs(null)}>
      <div className={styles.box} role="dialog" aria-modal="true" aria-labelledby="adTitle">
        <button type="button" className={styles.x} onClick={() => setOs(null)} aria-label="Close">×</button>
        <span className={styles.kick}>Your download has started</span>
        <h2 id="adTitle">Three steps to open Milo</h2>
        {os === "mac" ? <Mac /> : os === "linux" ? <Linux /> : <Windows />}
        <p className={styles.foot}>
          You only do this once. After that Milo opens like any other app.{" "}
          {(["mac", "windows", "linux"] as Os[]).filter((x) => x !== os).map((x, i) => (
            <span key={x}>{i ? " · " : ""}<button type="button" className={styles.link} onClick={() => setOs(x)}>Steps for {x === "mac" ? "Mac" : x === "windows" ? "Windows" : "Linux"}</button></span>
          ))}
        </p>
      </div>
    </div>
  );
}

function Mac() {
  return (
    <ol className={styles.steps}>
      <li>
        <b>Open Milo.dmg and drag Milo into Applications.</b>
        <span>It’s in your Downloads. A window called “Install Milo” opens.</span>
      </li>
      <li>
        <b>Open Milo. Your Mac says it can’t check it: press Done.</b>
        <span>This happens with every app that isn’t from the App Store. Don’t press Move to Trash.</span>
        <div className={styles.shot} aria-hidden="true">
          <div className={styles.macAlert}>
            <i className={styles.warnIco} />
            <b>“Milo” Not Opened</b>
            <small>Apple could not verify “Milo” is free of malware…</small>
            <span className={styles.macBtnGhost}>Move to Trash</span>
            <span className={`${styles.macBtn} ${styles.hit}`}>Done</span>
          </div>
        </div>
      </li>
      <li>
        <b>Open System Settings › Privacy &amp; Security, scroll down, press Open Anyway.</b>
        <span>Then type your Mac’s password. Milo opens.</span>
        <div className={styles.shot} aria-hidden="true">
          <div className={styles.macPane}>
            <small>Security</small>
            <div className={styles.row}>
              <span>“Milo” was blocked to protect your Mac.</span>
              <span className={`${styles.macBtn} ${styles.hit}`}>Open Anyway</span>
            </div>
          </div>
        </div>
      </li>
    </ol>
  );
}

function Windows() {
  return (
    <ol className={styles.steps}>
      <li>
        <b>Open Milo-Setup.exe from your Downloads.</b>
        <span>If your browser asks whether to keep it, press Keep.</span>
      </li>
      <li>
        <b>If a blue “Windows protected your PC” box shows, press More info.</b>
        <span>Windows shows this for new apps it hasn’t seen many times yet.</span>
        <div className={styles.shot} aria-hidden="true">
          <div className={styles.winBox}>
            <b>Windows protected your PC</b>
            <small>Microsoft Defender SmartScreen prevented an unrecognized app from starting…</small>
            <span className={`${styles.winLink} ${styles.hit}`}>More info</span>
            <span className={styles.winBtn}>Don’t run</span>
          </div>
        </div>
      </li>
      <li>
        <b>Press Run anyway, then Install.</b>
        <span>Milo opens in its own window and walks you through setup.</span>
        <div className={styles.shot} aria-hidden="true">
          <div className={styles.winBox}>
            <b>Windows protected your PC</b>
            <small>App: Milo-Setup.exe</small>
            <span className={`${styles.winBtn} ${styles.hit}`}>Run anyway</span>
            <span className={styles.winBtn}>Don’t run</span>
          </div>
        </div>
      </li>
    </ol>
  );
}

function Linux() {
  return (
    <ol className={styles.steps}>
      <li>
        <b>Unpack Milo-linux.tar.gz.</b>
        <span>Double-click it in your Downloads (or right-click › Extract Here). A Milo folder appears.</span>
      </li>
      <li>
        <b>Open the Milo folder and run install.sh.</b>
        <span>Double-click it and choose Run, or right-click › Run as a Program. No admin password needed.</span>
      </li>
      <li>
        <b>Milo is in your apps menu and opens.</b>
        <span>The first time it gets its engine, about a minute. Works on Ubuntu, Debian, Fedora, Mint and most others.</span>
      </li>
    </ol>
  );
}
