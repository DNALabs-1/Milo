import { useEffect, useState } from "react";
import { NAV, WEB_APP_URL } from "../data/content";
import { cx } from "../motion/index";

export default function Header() {
  // The bar is clear at the top of the page and turns to dark glass once content slides under it.
  const [scrolled, setScrolled] = useState(false);
  // Tablet and mobile: the links move into a menu behind the burger.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 40);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  const close = () => setOpen(false);

  return (
    <header className={cx("header", (scrolled || open) && "is-scrolled", open && "is-open")}>
      <a className="logo" href="#top" onClick={close}>MILO</a>
      <nav className="header-nav" aria-label="Primary">
        {NAV.map((item) => (
          <a key={item.label} href={item.href}>{item.label}</a>
        ))}
      </nav>
      <div className="header-actions">
        <a className="header-login" href={WEB_APP_URL}>Use on your phone</a>
        <a className="btn btn-light" href="#download" onClick={close}>Download free</a>
        <button
          type="button"
          className="header-burger"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path className="burger-top" d="M4 9H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path className="burger-bottom" d="M4 15H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <nav className="header-menu" aria-label="Menu" hidden={!open}>
        {[...NAV, { label: "Use on your phone", href: WEB_APP_URL }].map((item, i) => (
          <a key={item.label} href={item.href} style={{ "--i": i }} onClick={close}>
            {item.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
