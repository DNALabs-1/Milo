import type { IconName } from "../components/icons";
import type { NodeId } from "./layout";

/** The words. The workflow, its data and the log are fictional. */
export const DESCRIPTION =
  "A workflow you build yourself in Milo: a new YouTube video triggers a Claude script writer with memory and trend search; you approve the scripts; the Higgsfield plug-in makes the Shorts and they post to YouTube. A test run checks every step and the workflow is switched on.";

/** Top bar */
export const CRUMB = "Workflows";
export const WORKFLOW = new URLSearchParams(location.search).has("auto") ? "YouTube Shorts · built by Milo" : "YouTube Shorts · built by you";
export const VERSION = "v3";
export const ACTIVE_LABEL = "Active";
export const HISTORY = "History";
export const SAVE = "Save";

/** Left rail, the first item current */
export const RAIL: IconName[] = ["workflow", "layout-grid", "key-round", "history", "settings-2"];

/** Nodes: icon, title, subtitle (mono), and the result shown under it once it has run */
export const NODE_COPY: Record<NodeId, { icon: IconName; title: string; sub: string; result?: string }> = {
  trig: { icon: "play", title: "New video uploaded", sub: "Trigger · YouTube", result: "1 video" },
  ai: { icon: "bot", title: "Script writer", sub: "Claude Sonnet 5.5", result: "5 scripts" },
  iff: { icon: "split", title: "You approve?", sub: "Your OK", result: "approved" },
  crm: { icon: "sparkles", title: "Make the Shorts", sub: "Higgsfield · plug-in", result: "5 rendered" },
  nur: { icon: "file-text", title: "Save as draft", sub: "Back to you" },
  ntf: { icon: "bell", title: "Post to YouTube", sub: "Shorts · plug-in", result: "scheduled" },
};

/** The agent's sub-nodes */
export const SUB_COPY: { icon: IconName; label: string }[] = [
  { icon: "brain", label: "Claude" },
  { icon: "history", label: "Memory" },
  { icon: "search", label: "Trends" },
];

/** The node picker: what's typed, its section, and the rows (the first is picked) */
export const QUERY = "AI ag";
export const PICKER_SECTION = "AI";
export const PICKER_ROWS: { icon: IconName; name: string; desc: string }[] = [
  { icon: "bot", name: "AI Agent", desc: "Claude, GPT-5, Gemini or free local AI" },
  { icon: "sparkles", name: "Higgsfield", desc: "Plug-in · video & images" },
  { icon: "brain", name: "Tripo 3D", desc: "Plug-in · 3D models" },
];

/** The run button */
export const RUN = "Test run";
export const RUNNING = "Running…";

/** The branch labels */
export const TRUE_LABEL = "✓ approved";
export const FALSE_LABEL = "✕ not needed · skipped";

/** The execution log: heading, meta, and one line per step, written "<at> <step> → <result>" (one space apart) */
export const LOG_TITLE = "Test run worked";
export const LOG_META = "3 AIs · 2 plug-ins · 5 steps";
export const LOG: { at: string; step: string; result: string }[] = [
  { at: "09:41:02", step: "New video uploaded", result: "1 video" },
  { at: "09:41:09", step: "Script writer", result: "5 scripts" },
  { at: "09:41:31", step: "You approve?", result: "approved" },
  { at: "09:43:12", step: "Make the Shorts", result: "5 rendered" },
  { at: "09:43:15", step: "Post to YouTube", result: "scheduled" },
];
