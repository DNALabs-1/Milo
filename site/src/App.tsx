import { useLayoutEffect, useRef } from "react";
import { Faq } from "./components/Faq";
import { Remote } from "./components/Remote";
import { Footer } from "./components/Footer";
import { Join } from "./components/Join";
import { Pricing } from "./components/Pricing";
import { Problem } from "./components/Problem";
import { Stage } from "./components/Stage";
import { startSmoothScroll } from "./lib/smoothScroll";

export function App() {
  const footer = useRef<HTMLElement>(null);
  // before the stage's effects, so Lenis sees a wheel first (one that stops "Watch Demo" doesn't scroll)
  useLayoutEffect(() => startSmoothScroll(), []);
  return (
    <>
      <Stage />
      <Problem />
      <Pricing />
      <Faq />
      <Remote />
      <Join footer={footer} />
      <Footer ref={footer} />
    </>
  );
}
