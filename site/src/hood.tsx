import { StrictMode, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Footer } from "./components/Footer";
import { Hood } from "./components/Hood";
import { startSmoothScroll } from "./lib/smoothScroll";
import "./styles/tokens.css";
import "./styles/global.css";

function Page() {
  const footer = useRef<HTMLElement>(null);
  useLayoutEffect(() => startSmoothScroll(), []);
  return (
    <>
      <Hood />
      <Footer ref={footer} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
