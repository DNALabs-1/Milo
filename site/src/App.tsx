import { useState } from "react";
import { SwarmProvider } from "./effects/SwarmProvider";
import { reducedMotion } from "./motion/index";
import Capabilities from "./sections/Capabilities";
import Closing from "./sections/Closing";
import Header from "./sections/Header";
import Hero from "./sections/Hero";
import Impact from "./sections/Impact";
import Preloader from "./sections/Preloader";
import Pricing from "./sections/Pricing";
import Process from "./sections/Process";
import Swarms from "./sections/Swarms";

export default function App() {
  // Bumped on every "Build" — restarts the scripted build in the product window.
  const [run, setRun] = useState(0);
  const [asked, setAsked] = useState("");

  // The page mounts when the preloader hands over, so every entrance animation starts then.
  // With reduced motion there is no intro: the page is simply there.
  const [intro] = useState(() => !reducedMotion());
  const [ready, setReady] = useState(!intro);

  // prompt: the text from the field; images: the attached File objects. Send them to your backend here
  // (they are prefixed with _ only because nothing reads them yet).
  const build = (prompt: string, _images: File[]) => {
    setAsked(prompt);
    setRun((n) => n + 1);
    // let the butterflies scatter first, then bring the product window into view
    setTimeout(() => {
      document.getElementById("product")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 520);
  };

  // reveal: after the intro the butterflies dim, and the cursor lights them up within this radius (px).
  // Set it to 0 to keep them always visible.
  return (
    <SwarmProvider options={{ count: 14, quietLevel: 0.3, intro, reveal: 560 }}>
      {!ready && <Preloader onDone={() => setReady(true)} />}
      {ready && (
        <>
          <Header />
          <main>
            <Hero onBuild={build} />
            <Process runKey={run} prompt={asked} />
            <Swarms />
            <Capabilities />
            <Impact />
            <Pricing />
            <Closing />
          </main>
        </>
      )}
    </SwarmProvider>
  );
}
