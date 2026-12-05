import { StrictMode, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Footer } from "./components/Footer";
import { AfterDownload } from "./components/AfterDownload";
import { Hood } from "./components/Hood";
import { startSmoothScroll } from "./lib/smoothScroll";
import { startUi } from "./lib/ui";
import "./styles/tokens.css";
import "./styles/global.css";

function Page() {
  const footer = useRef<HTMLElement>(null);
  useLayoutEffect(() => startSmoothScroll(), []);
  useLayoutEffect(() => startUi(), []);
  return (
    <>
      <Hood />
      <Footer ref={footer} />
      <AfterDownload />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
