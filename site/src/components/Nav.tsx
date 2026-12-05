import { useEffect, useState } from "react";
import { JOIN, NAV_LINKS } from "../content";
import { Brand } from "./Brand";
import { ButtonLink } from "./Button";
import styles from "./Nav.module.css";
import { homeHref } from "../lib/href";

export function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener("scroll", on, { passive: true });
    document.documentElement.style.setProperty("--navh", "58px");
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={styles.nav} data-scrolled={scrolled ? "" : undefined}>
      <div className={`wrap ${styles.inner}`}>
        <Brand />
        <nav className={styles.links} aria-label="Main">
          {NAV_LINKS.map((l) => (
            <a key={l.label} href={homeHref(l.href)}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className={styles.cta}>
          <ButtonLink tone="white" href={JOIN.demo.href}>
            {JOIN.demo.label}
          </ButtonLink>
          <button type="button" className={styles.burger} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <i data-open={open ? "" : undefined} />
          </button>
        </div>
      </div>
      <div className={styles.sheet} data-open={open ? "" : undefined} onClick={() => setOpen(false)}>
        {NAV_LINKS.map((l, i) => (
          <a key={l.label} href={homeHref(l.href)} style={{ transitionDelay: open ? `${60 + i * 50}ms` : "0ms" }}>
            <span>{String(i + 1).padStart(2, "0")}</span>
            {l.label}
          </a>
        ))}
      </div>
    </header>
  );
}
