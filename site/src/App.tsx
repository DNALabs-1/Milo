import { useLayoutEffect, useRef } from "react";
import { Faq } from "./components/Faq";
import { Footer } from "./components/Footer";
import { Join } from "./components/Join";
import { Pricing } from "./components/Pricing";
import { Problem } from "./components/Problem";
import { Stage } from "./components/Stage";
import { startSmoothScroll } from "./lib/smoothScroll";
import { startUi } from "./lib/ui";
import { Pillars } from "./components/Pillars";
import { Marquee } from "./components/Marquee";
import { Features } from "./components/Features";
import { AfterDownload } from "./components/AfterDownload";
import { Fleet } from "./components/Fleet";

export function App() {
  const footer = useRef<HTMLElement>(null);
  // before the stage's effects, so Lenis sees a wheel first (one that stops "Watch Demo" doesn't scroll)
  useLayoutEffect(() => startSmoothScroll(), []);
  useLayoutEffect(() => startUi(), []);
  return (
    <>
      <Stage />
      <Problem />
      <Pillars />
      <Features />
      <Fleet />
      <Marquee />
      <Pricing />
      <Faq />
      <Join footer={footer} />
      <Footer ref={footer} />
      <AfterDownload />
    </>
  );
}
