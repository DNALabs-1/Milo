// Milo Guide: the part of Milo that works with no AI at all.
// A built-in set of answers about setting Milo up and using it, matched by keywords. It answers instantly,
// offline, for free. It can't think or write. For that Milo needs an AI: a sign-in (Claude Code, Codex,
// Antigravity), an API key, or the free starter brain that runs on this computer.
// Also used as background knowledge for real AIs, so even a tiny local model gets the app facts right.

const T = [
  { k: 'what is milo about who are you what can you do help start begin hello hi hey',
    a: 'I’m Milo. I’m the one place your AIs live and work: projects with workflows, AI agents and swarms, the Think Tank, chats, reports, routines, and your phone as a remote. Right now I can answer setup questions. To think, plan and build, I need an AI connected.',
    go: [['Connect an AI', 'settings/engines']] },
  { k: 'no ai subscription free cost pay money cheap without account nothing connected brain think dumb work at all',
    a: 'You don’t need a paid plan. Three free ways: 1) the starter brain, a small AI that runs on this computer (Milo scans your computer and suggests the right size, no account); 2) Antigravity CLI with any free Google account; 3) a free API key from Google AI Studio, Groq or OpenRouter. The starter brain is fine for questions and talk. For real project work, connect a bigger one.',
    go: [['Get the starter brain', 'starter'], ['See free options', 'settings/engines']] },
  { k: 'starter brain mini small local llm offline ollama model download private',
    a: 'The starter brain is a small AI that runs on this computer through Ollama, a free app. Private, no account, works offline. Milo scans your computer and suggests one of three sizes: Lite, Standard or Plus. It handles questions, talk mode, summaries and short writing. It’s too small for big builds.',
    go: [['Get the starter brain', 'starter'], ['Local models', 'settings/local']] },
  { k: 'claude code anthropic connect sign in install login',
    a: 'Claude Code: go to Settings, Engines, press Install next to Claude Code, then Sign in. A window opens; sign in with your Claude account and close it. Milo finds it on its own.',
    go: [['Open Engines', 'settings/engines']] },
  { k: 'codex chatgpt openai gpt connect sign in install',
    a: 'Codex uses your ChatGPT account. Settings, Engines, press Install next to Codex, then Sign in. Your browser opens to sign in. That’s it.',
    go: [['Open Engines', 'settings/engines']] },
  { k: 'gemini google antigravity agy connect sign in',
    a: 'Google’s agents: Antigravity CLI or Gemini CLI. Settings, Engines, Install, then Sign in with any Google account. Both have a free tier.',
    go: [['Open Engines', 'settings/engines']] },
  { k: 'api key keys grok groq openrouter mistral deepseek paste',
    a: 'API keys: Settings, Engines, scroll to API keys, pick the provider and paste the key. It’s stored encrypted on this computer and never leaves it except to talk to that provider.',
    go: [['Add a key', 'settings/engines']] },
  { k: 'phone mobile pair remote iphone android away qr code',
    a: 'Phone: on this computer open Settings, Phone and turn it on. Scan the QR code with your phone. Your phone talks to this computer through an encrypted link, so everything still runs and lives here.',
    go: [['Phone settings', 'settings/phone']] },
  { k: 'talk voice speak mic microphone jarvis listen out loud speakers',
    a: 'Talk mode: on your phone press Talk to Milo. Your phone is the microphone, and this computer shows and says the answers. If this computer has no speakers or its voice is off, your phone says them instead. Talk needs an AI connected; the starter brain is enough.',
    go: [['Open talk mode', 'talk']] },
  { k: 'project new create start idea build make',
    a: 'Start a project: press New project, give it a name and your idea. Milo makes a folder on this computer and suggests a game plan. You can run the idea through the Think Tank first.',
    go: [['New project', 'projects/new']] },
  { k: 'think tank brainstorm ideas debate compare opinions',
    a: 'The Think Tank asks several AIs the same question, lets them see and challenge each other, then writes one combined answer. Good for picking a direction before a project.',
    go: [['Open Think Tank', 'thinktank']] },
  { k: 'workflow steps boxes edit rename change retask flow add step',
    a: 'Workflow: open a project. Each box is a step. Click a box to change what it does or which AI does it. Drag between boxes to set order. Or tell me what to change in plain words and I’ll propose the edits.',
    go: [['Projects', 'projects']] },
  { k: 'swarm swarms helpers parallel agents split many at once',
    a: 'A swarm splits one big step into pieces. A lead AI plans the pieces, helpers do them at the same time, the lead checks each one and sends weak ones back, then merges the result. Turn it on for a step in the workflow: Run as a swarm.',
    go: [['Projects', 'projects']] },
  { k: 'routine routines schedule automate every day daily hourly weekly recurring',
    a: 'Routines run a project’s workflow on a schedule: every hour, day, weekday or week. Open a project, Routines tab, add one.',
    go: [['Projects', 'projects']] },
  { k: 'sync google drive another computer mac pc continue laptop power backup',
    a: 'Sync: Settings, Sync & devices. Pick your Google Drive folder. Milo checkpoints your projects there. If this computer goes off, open Milo on another one and press Continue here.',
    go: [['Sync & devices', 'settings/sync']] },
  { k: 'report reports audit results output files',
    a: 'Each project has a Reports tab with what the AIs wrote and each step’s handoff, including swarm checks.',
    go: [['Projects', 'projects']] },
  { k: 'github repo repos git clone curated downloaded our',
    a: 'GitHub repos: Settings, GitHub repos. Our repos are tools the Milo team recommends: press Download. Downloaded repos lists what you have: turn each on or off for your AIs, update it, make your own copy to improve, or remove it. Your GitHub lists repos you built.',
    go: [['GitHub repos', 'settings/repos']] },
  { k: 'look theme color colour classic night day dark light mode appearance',
    a: 'Appearance: Settings, Appearance. Pick Milo or Classic (like ChatGPT and Claude), day or night, and a colour.',
    go: [['Appearance', 'settings/look']] },
  { k: 'safe secure privacy data files where stored cloud local',
    a: 'Everything lives on this computer. AIs only work inside your project folders. Keys are encrypted here. Nothing goes to the cloud unless you turn on Drive sync, and Milo asks before deleting, publishing or spending.',
    go: [['Guardrails', 'settings/guard']] },
  { k: 'usage limits spend budget tokens cost how much',
    a: 'Usage shows what each AI has done and spent. Set caps in Settings, Guardrails. Milo stops and asks before going past them.',
    go: [['Usage', 'usage']] },
  { k: 'chat chats talk to ai ask question conversation',
    a: 'Chats: pick any connected AI and talk. Chats are saved here. Needs an AI connected; the starter brain works for simple ones.',
    go: [['Chats', 'chats']] },
  { k: 'migrate migration move bring import existing old projects chats chatgpt claude code codex transfer continue',
    a: 'Bring projects in: Projects, Bring projects in. Milo lists folders your AIs worked in, or add a web chat by name. For web chats, Milo gives you a message that asks the chat to pack everything into one zip with an index; drop the zip in and Milo files it all into the right folders. One project at a time, Milo makes the project, gets the handoff, writes the brief and tasks, backs it up to Drive and makes its GitHub repo. Originals are never changed.',
    go: [['Bring projects in', 'migrate']] },
  { k: 'web internet browse search online look up permission permissions access research',
    a: 'Milo’s own AI (starter brain, local models, cloud GPUs, API keys) can search the web and read public pages. Choose Ask me each time, Always allow or Off in Settings, Permissions. Pages it reads are saved in Milo/Research so you can check its sources.',
    go: [['Permissions', 'settings/web']] },
  { k: 'cloud gpu rent runpod vast server graphics card remote together fireworks deepinfra',
    a: 'Cloud GPU: rent a graphics card by the hour (RunPod, Vast.ai) or use a pay-per-use GPU cloud, and Milo uses it like any other AI. Settings, Cloud GPU, pick the provider and follow the steps. Milo reminds you when a rented server sits idle so you can stop paying.',
    go: [['Cloud GPU', 'settings/cloud']] },
  { k: 'update updates version new latest upgrade',
    a: 'Milo checks for updates every few hours and shows a banner when one is ready. Press Update now: Milo backs up this version, installs the new one and restarts. Your projects, chats and settings aren’t touched. Settings, Admin has Check now and Go back a version.',
    go: [['Updates', 'settings/admin']] },
  { k: 'folder milo folder file structure inbox where files saved layout',
    a: 'Your Milo folder holds your work: Projects (one folder per project, same layout every time), Inbox (drop files for Milo), Research (web pages Milo’s AI read) and Migrations (notes from moving projects in). Set it up in Settings, Permissions.',
    go: [['Permissions', 'settings/web']] },
  { k: 'voice sound speak accent audio tts milo voice ears talk back',
    a: 'Milo’s voice: Settings, Milo’s voice. Get Milo’s own voice once (about 100 MB): a natural voice made on your computer, free and offline, and your phone hears it too. Or use OpenAI’s voices with your OpenAI key, or this device’s built-in voice. Pick the voice and speed, and how simply or technically Milo talks to you.',
    go: [['Milo’s voice', 'settings/voice']] },
  { k: 'desktop orb clippy paperclip helper float floating always on top buddy assistant corner',
    a: 'The desktop orb is a little Milo that floats over every app. Turn it on in Settings, Milo’s voice, Milo on your desktop. Click it to ask, drag it anywhere, right-click for options, and press Ctrl+Shift+Space (Cmd on a Mac) from any app to talk to it.',
    go: [['Set it up', 'settings/voice']] },
  { k: 'sales traffic metrics numbers revenue visitors stats analytics stripe pulse live',
    a: 'Live numbers: open a project, Live numbers tab. Turn on Milo Pulse so apps Milo builds report visitors, sign-ups, orders and sales to your Milo only (a locked, read-only link you can switch off), or connect Stripe with a read-only key. Then ask: how are sales this week?',
    go: [['Projects', 'projects']] },
  { k: 'language spanish español french deutsch idioma langue sprache translate',
    a: 'Language: Settings, Milo’s voice, Language. Milo answers, talks and listens in your language and translates the app as you use it.',
    go: [['Language', 'settings/voice']] },
  { k: 'phone install home screen app download iphone android mobile',
    a: 'Milo on your phone: turn on Phone in Settings and scan the code. Then put it on your home screen: on iPhone tap Share, Add to Home Screen; on Android tap Install. You can share links from any app to Milo.',
    go: [['Phone settings', 'settings/phone']] },
  { k: 'playbook report card best which ai good at job learn suggest switch',
    a: 'The Playbook is Milo’s report card on your AIs. It watches every project step, sorts it by kind of job (code, writing, research, design, numbers, planning) and learns which of your AIs finishes each kind first time, fastest and cheapest. Then it suggests who to put on upcoming steps. Nothing changes until you press Apply.',
    go: [['Open the Playbook', 'playbook']] },
  { k: 'problem problems failed fail error broken wrong why fix not working crash',
    a: 'Problems: Settings, Problems. Every failure is written down there with what failed, why in plain words and how to fix it. Milo also pops up a card the moment something fails: press Fix it with Milo and it walks you through it, or Try again.',
    go: [['See problems', 'settings/problems']] },
  { k: 'suggestion suggestions feedback idea request feature tell makers',
    a: 'Suggestions: press Suggestions in the sidebar, write your idea or problem and send it. It goes straight to the people who make Milo. You can send it without your name.',
    go: [['Send a suggestion', 'suggestions']] },
  { k: 'connector connectors github drive vercel supabase stripe figma linear notion accounts apps',
    a: 'Connectors: Settings, Connectors. See GitHub, Google Drive, Vercel, Supabase, Stripe, Figma, Notion and more in one place, with one-click Connect. Each signs in with its own sign-in, so Milo never sees your passwords.',
    go: [['Connectors', 'settings/connectors']] },
  { k: 'devices device mac mini macbook ipad iphone computers list another',
    a: 'Settings, Sync & devices lists every computer and phone using your Milo. Add a Windows PC or MacBook, a Mac mini as an always-on hub for overnight routines, or pair an iPhone, Android or iPad as a remote.',
    go: [['Sync & devices', 'settings/sync']] },
  { k: 'new computer move sell old pc transfer same milo add computer link another device id ssd usb',
    a: 'Same Milo on more computers: Settings, Sync & devices, Add a computer. Moving to a new one: Move to a new computer copies your whole Milo and your projects onto a drive, sealed with a code. On the new computer press "I already have Milo: bring it here", pick the folder and type the code. Then on the old one press Remove Milo from this computer.',
    go: [['Sync & devices', 'settings/sync']] },
  { k: 'secure security genuine tamper modified hacked safe repair changed files',
    a: 'Milo checks its own files against the official ones from the Milo website every day and only installs updates that pass the same check. If anything was changed, it tells you and Repair puts the official files back. See Settings, Admin.',
    go: [['Genuine check', 'settings/admin']] },
  { k: 'studio research report sources deep hand off handoff task folder browser photo photos coffee meeting record notes listen audio tool calculator watcher watch price news',
    a: 'Studio holds the bigger jobs: Deep research (a sourced report), Hand-off tasks (Milo works in a folder you pick, optionally with its own web browser), Photo finder (every photo of something and where you took it), Meeting notes, Listen (spoken briefings), Make a tool (a small app as a tab) and Watchers (alerts when a page, news or posts on X change).',
    go: [['Open Studio', 'studio']] },
  { k: 'minis mini helper assistant custom gpt gem',
    a: 'Milo Minis are little Milos for one job each, with their own instructions, knowledge and files. Press Milo Minis in the sidebar, start from a template or make your own, then just ask it.',
    go: [['Milo Minis', 'minis']] },
  { k: 'memory remember forget know about me',
    a: 'Milo memory: Milo remembers you and your work, and every AI you use through Milo gets it. Say “remember that…” anytime. See, edit or forget anything in Settings, Memory.',
    go: [['Memory', 'settings/memory']] },
  { k: 'notification notifications push briefing morning alert phone',
    a: 'Notifications: on your phone open Settings, Notifications and turn them on. Then pick a time for your morning briefing. Watchers and finished jobs notify you too.',
    go: [['Notifications', 'settings/alerts']] },
  { k: 'sidebar hide collapse expand pin pinned chats menu dots',
    a: 'The button at the top of the sidebar hides or expands it. Your recent chats sit below Settings. Hover a chat or a pinned project and press ⋯ for its usage report, Pin, Add to project, Rename or Delete.' },
  { k: 'point click edit target pick select element',
    a: 'Press the target button in this panel, then click anything in the app. I’ll know what you mean, and you can tell me what to change about it.' }
];

const STOP = new Set('the a an and or to of in on for is it my me i you your how do does can what where why with this that be at are was get use using'.split(' '));
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));

function score(q) {
  const ws = words(q);
  return T.map((t) => {
    const keys = t.k.split(' ');
    let s = 0;
    for (const w of ws) for (const k of keys) { if (w === k) s += 3; else if (w.length > 3 && (k.startsWith(w) || w.startsWith(k))) s += 1; }
    return { t, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
}

// Best answer for a question, or a friendly "here's what I can help with".
export function answer(q) {
  const hits = score(q);
  if (hits.length && hits[0].s >= 3) return { text: hits[0].t.a, actions: (hits[0].t.go || []).map(([label, to]) => ({ label, to })) };
  return { text: 'I can’t think freely yet because no AI is connected, but I can walk you through setup. Ask me about: free options, the starter brain, connecting Claude Code or Codex, your phone, talk mode, projects, swarms, routines or sync.', actions: [{ label: 'Get the starter brain', to: 'starter' }, { label: 'Connect an AI', to: 'settings/engines' }] };
}

// Short facts to give a real AI so it gets Milo's own features right.
export function context(q) {
  return score(q).slice(0, 2).map((x) => x.t.a).join('\n');
}
