import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AtelierAgents } from "./components/AtelierAgents";
import "./styles/tokens.css";
import "./styles/global.css";
import "./styles/atelier.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AtelierAgents />
  </StrictMode>,
);
