# Milo v1

Your new AI dashboard. Milo runs on your own computer and sends tasks to the AI engines you already pay for (Claude Code and Codex), inside project folders you choose.

## Start it

Easiest: get the installer from the Milo website instead of this zip.
- **Windows:** run `Milo-Setup.exe` and click Install. Milo is added to your desktop and Start menu.
- **Mac:** open `Milo-mac.zip` and double-click Milo. The first time, go to System Settings › Privacy & Security and click **Open Anyway**.

From this zip (for people comfortable with it):
1. Install **Node.js 22 or newer** from https://nodejs.org (the LTS button).
2. **Mac:** double-click `start-mac.command`. **Windows:** double-click `start-windows.bat`.
3. Your browser opens at http://localhost:4777.

## First sign-in

- Create an account with your email and a password. It's stored only on this computer.
- The **first account becomes the admin**.
- A short setup follows, then the Home checklist walks you through the rest.

## Use it from your phone

1. In Milo on your computer: **Settings › Phone**, turn on phone access.
2. Scan the QR code with your phone and open the link.
3. Sign in with the same email and password. On iPhone, tap **Share › Add to Home Screen**.

Your computer must be on with Milo running. Phone and computer talk through an encrypted relay:
messages are sealed with a key only your devices have, and nothing is stored on the relay.

## Connect your engines

Milo uses the coding agents on this computer, signed in with your own plans:

- **Claude Code**: install from https://code.claude.com/docs/en/setup, run `claude` once and sign in.
- **Codex**: install from https://developers.openai.com/codex/cli, run `codex` once and sign in.

Then press **Check again** in Settings › Engines.

## How a project works

Each project is a folder with this layout:

```
00_brief/     BRIEF.md, HANDBOOK.md
01_tasks/     board.json, cards/T1.md …
02_handoffs/  T1.md … (written by the engine when a task is finished)
03_research/  04_refs/  05_assets/  06_builds/  07_exports/  08_reports/
CLAUDE.md, AGENTS.md   shared rules every engine reads
```

When you run a task, Milo writes its card, starts the engine you picked inside the folder, and shows the live log in Workers. When the engine writes its handoff note, Milo marks the task done and starts any task waiting on it.

## Where your data lives

Everything stays on this computer:

- **Mac:** `~/Library/Application Support/Milo`
- **Windows:** `%APPDATA%\Milo`

API keys are encrypted with a key stored only there. Export or delete your data in Settings › Your data.

## Options

| Setting | How |
|---|---|
| Different port | set `MILO_PORT=5000` before starting |
| Different data folder | set `MILO_DATA=/path/to/folder` |

Milo only listens on this computer (127.0.0.1); other devices can't reach it.

## Coming next

- API-key engines in chats and tasks, the visual workflow board, one-click installers.
