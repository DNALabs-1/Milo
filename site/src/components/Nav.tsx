import { JOIN, NAV_LINKS } from "../content";
import { Brand } from "./Brand";
import { ButtonLink } from "./Button";
import styles from "./Nav.module.css";

export function Nav() {
  return (
    <header className={styles.nav}>
      <div className={`wrap ${styles.inner}`}>
        <Brand />
        <nav className={styles.links} aria-label="Main">
          {NAV_LINKS.map((l) => (
            <a key={l.label} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className={styles.cta}>
          <ButtonLink tone="dark" className={styles.login} href={JOIN.login.href}>
            {JOIN.login.label}
          </ButtonLink>
          <ButtonLink tone="white" href={JOIN.demo.href}>
            {JOIN.demo.label}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
