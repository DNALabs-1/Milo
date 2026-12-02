// Under the Hood: how Milo works, in depth, without the parts that would let someone copy it.

export type Card = { t: string; d: string; soon?: boolean };
export type Chapter = { id: string; kicker: string; title: string; lead: string; cards: Card[]; diagram?: "engines" | "tank" | "phone" | "handoff" | "loop" };

export const HOOD_INTRO = {
  title: "Under the Hood",
  lead: "Milo is an operator. It lives on your main computer, holds the keys to every AI you use, and runs your projects like a well-run team. Here's how it all fits together.",
};

export const CHAPTERS: Chapter[] = [
  {
    id: "core",
    kicker: "The core",
    title: "One operator, many engines",
    lead: "Milo is a small app that runs on your main computer. You use it from your browser, or from your phone. It doesn't replace your AIs: it conducts them.",
    diagram: "engines",
    cards: [
      { t: "Bring the AIs you already pay for", d: "Claude Code, Codex, Gemini, Antigravity, ChatGPT and Grok sign in with your own accounts. No second subscription, no middleman marking up your usage." },
      { t: "Free AI on your own machine", d: "Local models run right on your computer at no cost. They're great for bulk work, private files and first drafts." },
      { t: "High-end AI, one click", d: "Milo scans your computer and lists the local models it can run, from small starter brains to high-end models close to the paid AIs. Each one shows how well it will run on your machine. Download with one click." },
      { t: "Free swarms on your own computer", d: "With a strong graphics card or a big Mac, Milo suggests a local team: one strong model leads, several small copies do the pieces at the same time, and the lead checks their work. A whole swarm, at no cost per use." },
      { t: "Rent a graphics card", d: "No big graphics card? Connect a rented cloud GPU, a pay-per-use GPU cloud, or the gaming PC in the next room, and Milo uses it like any other AI. It reminds you when a rented server sits idle, so you stop paying." },
      { t: "Looks things up, with your OK", d: "Milo's own AI can search the web and read public pages. You choose: ask each time, always, or never. It never signs in or fills in forms, and every page it reads is saved so you can check its sources." },
      { t: "Works before you connect anything", d: "No AI yet? Milo's built-in guide still answers setup questions and walks you through each sign-in. One click adds a starter brain: a small free AI that runs on your computer, so Milo can chat and talk right away. Bigger work goes to the big AIs once you connect them." },
      { t: "The right engine for each job", d: "Writing, code, images, video, research and bulk work each go to the engine best at it. You can always pick a different one." },
      { t: "Add any engine", d: "Got an API key or another command-line AI? Add it as a custom engine and it works everywhere in Milo." },
    ],
  },
  {
    id: "connect",
    kicker: "Connections",
    title: "Plug in anything",
    lead: "Connections give your AIs hands: make videos, build 3D models, edit docs, browse the web. Connect a tool once and every engine can use it.",
    cards: [
      { t: "One-click plug-ins", d: "Higgsfield for video and images, Tripo for 3D, Blender, Notion, a real web browser, and more being added all the time." },
      { t: "Any MCP tool", d: "MCP is the open standard AI tools use to talk to each other. Paste any MCP server's address and Milo sets it up for Claude, Codex, Gemini and Antigravity at the same time." },
      { t: "Sign in where it belongs", d: "When a tool needs you to log in, Milo opens that tool's own sign-in. Milo never sees your passwords." },
      { t: "Each project gets only what it needs", d: "You decide which tools a project can use. A store project doesn't need your 3D tools, so it doesn't get them." },
    ],
  },
  {
    id: "projects",
    kicker: "Projects",
    title: "Every project is a folder and a repo",
    lead: "Projects are real folders on your computer, not trapped in someone's cloud. Each one has its own history, so nothing gets lost and anything can be undone.",
    cards: [
      { t: "Your folder, your files", d: "Point Milo at a folder you already have, or let it create a tidy one with plans, work and reports." },
      { t: "Saved like code", d: "Each project is its own Git repo. Every step an agent takes is saved, so you can see what changed and roll back." },
      { t: "Private GitHub in one click", d: "Push a project to your own private GitHub to back it up, share it, or pick it up on another computer." },
      { t: "Fenced in", d: "Agents can only touch files inside that project's folder. The rest of your computer is off-limits." },
      { t: "Start from a repo", d: "Pull in any GitHub repo you want, or start from our curated list of starter projects." },
      { t: "Bring your projects with you", d: "Projects started in ChatGPT, Claude, Codex or anywhere else move in one at a time. Milo asks the chat that built each one for a full handoff. Projects that only live in a web chat get packed into one zip with an index of every file, and Milo files each file where it belongs. Then it turns the handoff into a plan, backs it up and gives it its own private repo. The originals stay exactly as they were." },
      { t: "One tidy Milo folder", d: "Projects, an inbox for files, research and notes all live in one Milo folder on your computer, laid out the same way every time." },
    ],
  },
  {
    id: "plan",
    kicker: "Idea to plan",
    title: "Think it through before you build",
    lead: "Most projects fail at the idea, not the build. Milo slows down at the start so the work that follows is aimed right.",
    diagram: "tank",
    cards: [
      { t: "Milo asks first", d: "Share an idea and Milo asks a few short questions until it has enough to work with. Then choose 'Send now' or 'Think more first'." },
      { t: "The Think Tank", d: "Pick the AIs you want on the panel. Each reviews the idea on its own. Then they audit each other's thinking. Then they agree on a verdict." },
      { t: "One easy report", d: "You get the bottom line, what each AI said differently, what they all agreed on, a game plan and the biggest risks. It's saved to the project." },
      { t: "Plans or just ideas", d: "Have a clear goal? Milo builds a plan for it. Just a hunch? It tells you whether it's worth chasing, and the smallest way to test it." },
    ],
  },
  {
    id: "workflows",
    kicker: "Workflows",
    title: "A board you can see and change",
    lead: "The game plan becomes a workflow board: every task is a card, arrows show what comes first, and you can reshape it any time.",
    cards: [
      { t: "Suggested or your own", d: "Start from Milo's suggested workflow, a ready-made one for YouTube, a store or a business, or draw your own. Edit any of them." },
      { t: "Your OK built in", d: "Drop 'Your OK' cards anywhere. Milo stops there and waits for you before going on." },
      { t: "As big or small as you like", d: "Three steps or three hundred. Run the whole board, one card, or let it keep going on its own." },
      { t: "Pick the AI per card", d: "Every card can use a different engine and different tools. Mix free local AI with the big models." },
    ],
  },
  {
    id: "agents",
    kicker: "Agents & swarms",
    title: "Teams that check their own work",
    lead: "Each task gets a main agent. Big tasks get a swarm of helpers. Everything they make is checked before it reaches you.",
    diagram: "loop",
    cards: [
      { t: "Main agents", d: "Each task gets one agent in charge of it. It plans the task, breaks it into smaller jobs and owns the result." },
      { t: "Swarms for the heavy lifting", d: "120 product listings or 60 emails? The main agent hands small pieces to a swarm of helpers working at the same time." },
      { t: "The audit loop", d: "Finished pieces go back to the main agent or a stronger AI to be checked. Anything that isn't right goes back to be fixed." },
      { t: "Fastest, best or cheapest", d: "Pick a team mode for each project. Cap how many helpers can run at once and how much a step can spend." },
    ],
  },
  {
    id: "review",
    kicker: "You're in charge",
    title: "Audit reports and steering",
    lead: "Milo doesn't disappear and come back with a surprise. It reports at every step and asks before anything that matters.",
    cards: [
      { t: "Reports at every step", d: "What was done, what was checked, what was fixed and what needs you, in plain words. Every report is kept with the project." },
      { t: "Steer as much as you want", d: "Approve, ask for changes, or give new direction from your computer or your phone. Or let it run." },
      { t: "Always asks first", d: "Milo stops and asks before it deletes or overwrites files, spends past your limits, goes live, or messages anyone as you." },
      { t: "Usage you can see", d: "See which AIs did what and what it cost, project by project." },
      { t: "Milo in the corner", d: "On every page there’s a Milo orb. Ask it about what you’re looking at, or tell it how to change a workflow: add steps, rename them, hand them to another AI. You approve the changes first. Or press the target, click anything in the app, and say what should change about it." },
      { t: "Milo on top of everything", d: "Pop Milo out into a small window that stays above every app. Say \"Hey Milo\", share your screen and ask what you're looking at, or have it watch a video with you and then walk you through the steps. It only sees your screen while you share it." },
      { t: "A little Milo on your desktop", d: "Like the old Office helper, but useful: a small Milo orb floats over every app. Click it, or press a shortcut from anywhere, and ask. It can look at your screen when you ask, watch a video with you, and tells you when your projects need you." },
      { t: "Like Jarvis", d: "Say hello and ask what's on today, how far the work got last night, or how sales are this week. Talk an idea through, say \"let's do this\", and Milo saves the conversation to the project, plans it and starts the work." },
      { t: "Knows your numbers", d: "Apps Milo builds report visitors, sign-ups, orders and sales to your Milo only, through a locked, read-only link you can see and switch off. Stripe sales can be read directly." },
      { t: "Speaks your language", d: "Milo answers, talks and listens in more than 20 languages, and translates the whole app as you use it." },
      { t: "Its own voice", d: "Milo speaks in its own natural voice, made right on your computer, free and offline. Your phone hears the same voice in Talk mode." },
      { t: "Talks at your level", d: "Pick how Milo talks to you, from caveman-simple to advanced engineer, seven levels in all, and pick its voice. Every answer, typed or spoken, follows it." },
    ],
  },
  {
    id: "publish",
    kicker: "Finish line",
    title: "Publish, then walk-through",
    lead: "When the work is done, Milo ships it. Anything it can't do for you, it walks you through.",
    cards: [
      { t: "Published on your behalf", d: "Push the code, deploy the site, upload the drafts, post the update: with your OK, using the accounts you connected." },
      { t: "Walked through the rest", d: "Some steps need a human, like a bank check or an app store form. Milo gives you a short checklist with the exact links and what to type." },
      { t: "Then make it a routine", d: "Turn any workflow into a routine: every hour, every day, weekdays or once a week. Each run starts fresh and still stops for your OK where you put one." },
    ],
  },
  {
    id: "phone",
    kicker: "Remote",
    title: "Your phone is the remote",
    lead: "Milo lives on your computer, but you don't have to sit at it. Pair your phone once and run everything from anywhere.",
    diagram: "phone",
    cards: [
      { t: "Pair once", d: "Open Milo on your computer, scan the code with your phone, done. No account with us needed." },
      { t: "Sealed end to end", d: "Your phone and computer talk through a relay that only passes sealed messages. The relay can't read them, and neither can we." },
      { t: "Everything that matters", d: "Chat with Milo, start projects, watch agents work live, read reports and approve steps." },
      { t: "Sensitive stuff stays home", d: "Some settings, like adding connections and keys, can only be changed on the computer itself." },
      { t: "Talk mode", d: "Press Talk on your phone and it becomes a giant Milo orb you speak into. Your computer shows what you say as you say it, and Milo answers out loud, like a real Jarvis. No speakers on the computer? Your phone answers instead." },
    ],
  },
  {
    id: "security",
    kicker: "Your data",
    title: "Local first. Cloud when you want it.",
    lead: "Your work lives where you put it. By default that's your own computer.",
    diagram: "handoff",
    cards: [
      { t: "Nothing on our servers", d: "Your projects, chats, files and keys stay on your computer. There's no Milo account holding your data." },
      { t: "Keys in a vault", d: "API keys and secrets are encrypted on your computer and only unlocked when an engine needs them. They never sync, and neither do passwords, chats or .env files." },
      { t: "Checkpoints in your Google Drive", d: "Point Milo at your Google Drive. Synced projects save a checkpoint there after every step: files, steps and progress. Code can also go to its GitHub repo." },
      { t: "Continue on another computer", d: "PC goes down? Open Milo on your Mac and press 'Continue here'. It picks up from the last checkpoint, and only one computer drives a project at a time." },
      { t: "Always up to date", d: "Milo tells you when a new version is out and installs it with one click. It checks the download first, backs up the version you have, and never touches your projects or settings." },
    ],
  },
];

