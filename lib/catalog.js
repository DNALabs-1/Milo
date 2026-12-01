// Milo's picks: well-known GitHub repos that make Milo and its engines more capable.
// All optional. "app" = it's a full program, so Milo links to its download page instead of
// downloading its source code. Everything else can be installed (downloaded) into Milo's repos folder.
export const CATEGORIES = [
  'Token & cost savings', 'Knowledge & memory', 'Research & web', 'Automation & agents', 'Engine add-ons (MCP)',
  'Animation & motion', 'Video editing', 'YouTube & content', 'Audio & voice', 'Photo & image', '3D & game dev',
  'App & web dev', 'Design', 'Marketing & growth', 'Business & office', 'Files & organization', 'Security & quality', 'Prompts & guides'
];

export const CATALOG = [
  // ---- Token & cost savings ----
  { full: 'yamadashy/repomix', pro: true, cat: 'Token & cost savings', why: 'Packs a whole project into one AI-friendly file and shows how many tokens it costs, so engines read less and you spend less.' },
  { full: 'microsoft/LLMLingua', pro: true, cat: 'Token & cost savings', why: 'Compresses long prompts up to many times smaller while keeping the meaning. Cuts token use on big documents.' },
  { full: 'oraios/serena', pro: true, cat: 'Token & cost savings', why: 'Gives coding engines “find the exact function” tools, so they stop reading whole files. Big token saver on large codebases.' },
  { full: 'zilliztech/claude-context', cat: 'Token & cost savings', why: 'Searches your whole codebase by meaning and hands the engine only the relevant pieces.' },
  { full: 'upstash/context7', pro: true, cat: 'Token & cost savings', why: 'Feeds engines current, exact docs for the libraries they use, so they stop guessing (and re-trying).' },
  { full: 'mufeedvh/code2prompt', cat: 'Token & cost savings', why: 'Turns a code folder into a clean, trimmed prompt with token counts.' },
  { full: 'openai/tiktoken', cat: 'Token & cost savings', why: 'Counts tokens exactly the way OpenAI models do, for budgeting before you send.' },
  { full: 'BerriAI/litellm', pro: true, cat: 'Token & cost savings', why: 'One gateway for 100+ AI services with spend tracking, budgets and automatic fallbacks.' },
  { full: 'ryoppippi/ccusage', cat: 'Token & cost savings', why: 'Shows exactly how many tokens and dollars your Claude Code sessions used, by day and project.' },

  // ---- Knowledge & memory ----
  { full: 'mem0ai/mem0', pro: true, cat: 'Knowledge & memory', why: 'Long-term memory layer: engines remember preferences and facts across sessions.' },
  { full: 'getzep/graphiti', cat: 'Knowledge & memory', why: 'Builds a knowledge graph that updates as things change, for engines that need to remember how facts connect.' },
  { full: 'run-llama/llama_index', cat: 'Knowledge & memory', why: 'Connects AI to your own documents and data (“chat with your files”).' },
  { full: 'microsoft/markitdown', pro: true, cat: 'Knowledge & memory', why: 'Converts PDFs, Word, Excel, PowerPoint and more into clean text engines can read cheaply.' },
  { full: 'docling-project/docling', pro: true, cat: 'Knowledge & memory', why: 'Reads complex PDFs (tables, layouts, scans) into structured text for AI.' },
  { full: 'open-webui/open-webui', cat: 'Knowledge & memory', why: 'A polished chat interface for local and API models, with document upload and memory.', app: 'https://openwebui.com' },

  // ---- Research & web ----
  { full: 'unclecode/crawl4ai', pro: true, cat: 'Research & web', why: 'Turns websites into clean, AI-ready text. Great for research tasks.' },
  { full: 'mendableai/firecrawl', cat: 'Research & web', why: 'Crawls whole sites and returns tidy markdown or structured data.' },
  { full: 'assafelovic/gpt-researcher', cat: 'Research & web', why: 'An autonomous researcher that searches the web and writes a sourced report.' },
  { full: 'stanford-oval/storm', cat: 'Research & web', why: 'Writes Wikipedia-style articles with citations from web research.' },
  { full: 'browser-use/browser-use', pro: true, cat: 'Research & web', why: 'Lets AI use websites like a person: click, type, fill forms.' },
  { full: 'microsoft/playwright-mcp', cat: 'Research & web', why: 'Gives engines a real browser to open and use websites.' },

  // ---- Automation & agents ----
  { full: 'n8n-io/n8n', pro: true, cat: 'Automation & agents', why: 'Visual workflow automation (like Zapier) you can run yourself, with AI steps and 400+ app connections.', app: 'https://n8n.io' },
  { full: 'activepieces/activepieces', cat: 'Automation & agents', why: 'Open-source automation builder with hundreds of app connectors and AI pieces.', app: 'https://www.activepieces.com' },
  { full: 'crewAIInc/crewAI', cat: 'Automation & agents', why: 'Build teams of AI agents with roles that work together on a job.' },
  { full: 'langchain-ai/langgraph', pro: true, cat: 'Automation & agents', why: 'Framework for reliable multi-step AI agents with checkpoints and human approval.' },
  { full: 'microsoft/autogen', cat: 'Automation & agents', why: 'Microsoft’s framework for multi-agent conversations and workflows.' },
  { full: 'All-Hands-AI/OpenHands', cat: 'Automation & agents', why: 'An open-source AI software engineer that writes, runs and fixes code.' },
  { full: 'wshobson/agents', cat: 'Automation & agents', why: 'A large library of ready-made specialist subagents for Claude Code.' },
  { full: 'obra/superpowers', cat: 'Automation & agents', why: 'Skills that make Claude Code plan, test and debug more like a senior engineer.' },

  // ---- Engine add-ons (MCP) ----
  { full: 'modelcontextprotocol/servers', cat: 'Engine add-ons (MCP)', why: 'Official reference add-ons: files, git, fetch, memory, time and more.' },
  { full: 'github/github-mcp-server', pro: true, cat: 'Engine add-ons (MCP)', why: 'GitHub’s official add-on: issues, pull requests, code search from inside any engine.' },
  { full: 'supabase-community/supabase-mcp', cat: 'Engine add-ons (MCP)', why: 'Lets engines manage your Supabase databases, tables and functions.' },
  { full: 'GLips/Figma-Context-MCP', cat: 'Engine add-ons (MCP)', why: 'Gives coding engines your Figma designs so they build screens that match.' },
  { full: 'AB498/computer-control-mcp', cat: 'Engine add-ons (MCP)', why: 'The screen, mouse and keyboard tool Milo uses for computer control.' },
  { full: 'punkpeye/awesome-mcp-servers', cat: 'Engine add-ons (MCP)', why: 'The big directory of add-ons for every app and service. Browse for anything missing here.' },

  // ---- Animation & motion ----
  { full: 'remotion-dev/remotion', pro: true, cat: 'Animation & motion', why: 'Make videos with code. Engines can write and render animated videos, intros and data videos.' },
  { full: 'ManimCommunity/manim', cat: 'Animation & motion', why: 'The animation engine behind 3Blue1Brown-style explainer videos.' },
  { full: 'motion-canvas/motion-canvas', cat: 'Animation & motion', why: 'Code-driven animations with a live editor; great for explainers and motion graphics.' },
  { full: 'theatre-js/theatre', cat: 'Animation & motion', why: 'Animation timeline for the web and 3D scenes, controllable by code.' },
  { full: 'airbnb/lottie-web', cat: 'Animation & motion', why: 'Plays After Effects animations on websites and apps.' },

  // ---- Video editing ----
  { full: 'FFmpeg/FFmpeg', pro: true, cat: 'Video editing', why: 'The tool behind almost all video software: cut, convert, compress, add audio. Engines use it constantly.', app: 'https://ffmpeg.org/download.html' },
  { full: 'Zulko/moviepy', cat: 'Video editing', why: 'Edit videos with simple scripts: cuts, titles, transitions, compositing.' },
  { full: 'WyattBlue/auto-editor', cat: 'Video editing', why: 'Automatically cuts silence and dead air out of videos and podcasts.' },
  { full: 'SYSTRAN/faster-whisper', pro: true, cat: 'Video editing', why: 'Fast, accurate transcription for captions and subtitles, on your own computer.' },
  { full: 'm-bain/whisperX', pro: true, cat: 'Video editing', why: 'Word-level timed transcripts with speaker labels. Perfect for captions.' },
  { full: 'mltframework/shotcut', cat: 'Video editing', why: 'Free, full video editor.', app: 'https://shotcut.org/download/' },
  { full: 'OpenShot/openshot-qt', cat: 'Video editing', why: 'Free, beginner-friendly video editor.', app: 'https://www.openshot.org/download/' },

  // ---- YouTube & content ----
  { full: 'yt-dlp/yt-dlp', pro: true, cat: 'YouTube & content', why: 'Download videos, audio and subtitles from YouTube and 1,000+ sites (for research and your own content).' },
  { full: 'jdepoix/youtube-transcript-api', cat: 'YouTube & content', why: 'Grab the transcript of any YouTube video so an engine can study or summarize it.' },
  { full: 'harry0703/MoneyPrinterTurbo', cat: 'YouTube & content', why: 'Generates short videos from a topic: script, footage, voice-over and captions.' },
  { full: 'SamurAIGPT/AI-Youtube-Shorts-Generator', cat: 'YouTube & content', why: 'Finds the best moments in a long video and cuts them into vertical Shorts.' },
  { full: 'gitroomhq/postiz-app', cat: 'YouTube & content', why: 'Schedule and post to YouTube, TikTok, Instagram, X, LinkedIn and more from one place.', app: 'https://postiz.com' },

  // ---- Audio & voice ----
  { full: 'resemble-ai/chatterbox', pro: true, cat: 'Audio & voice', why: 'Natural text-to-speech with voice cloning and emotion control, free and local.' },
  { full: 'hexgrad/kokoro', cat: 'Audio & voice', why: 'Tiny, fast, high-quality voice generator that runs on almost any computer.' },
  { full: 'myshell-ai/OpenVoice', cat: 'Audio & voice', why: 'Clone a voice from a short sample and speak in many languages.' },
  { full: 'openai/whisper', cat: 'Audio & voice', why: 'OpenAI’s speech-to-text model: transcribe and translate audio.' },
  { full: 'facebookresearch/demucs', cat: 'Audio & voice', why: 'Splits songs into vocals, drums, bass and instruments.' },
  { full: 'audacity/audacity', cat: 'Audio & voice', why: 'Free audio editor for recording and cleaning up voice.', app: 'https://www.audacityteam.org/download/' },

  // ---- Photo & image ----
  { full: 'comfyanonymous/ComfyUI', pro: true, cat: 'Photo & image', why: 'The most powerful image (and video) generation workflow tool, running on your graphics card.' },
  { full: 'lllyasviel/Fooocus', cat: 'Photo & image', why: 'Simple, high-quality image generation: type a prompt, get great pictures.' },
  { full: 'danielgatis/rembg', pro: true, cat: 'Photo & image', why: 'Removes image backgrounds automatically. Great for product photos.' },
  { full: 'xinntao/Real-ESRGAN', cat: 'Photo & image', why: 'Upscales and sharpens images and video frames.' },
  { full: 'Sanster/IOPaint', cat: 'Photo & image', why: 'Erase objects, people or text from photos and fill the gap naturally.' },
  { full: 'ImageMagick/ImageMagick', cat: 'Photo & image', why: 'Batch-edit thousands of images: resize, convert, watermark. Engines use it a lot.', app: 'https://imagemagick.org/script/download.php' },
  { full: 'darktable-org/darktable', cat: 'Photo & image', why: 'Free professional photo editor (like Lightroom).', app: 'https://www.darktable.org/install/' },
  { full: 'GNOME/gimp', cat: 'Photo & image', why: 'Free image editor (like Photoshop).', app: 'https://www.gimp.org/downloads/' },

  // ---- 3D & game dev ----
  { full: 'ahujasid/blender-mcp', pro: true, cat: '3D & game dev', why: 'Lets engines drive Blender: build and edit 3D scenes by description.' },
  { full: 'chongdashu/unreal-mcp', pro: true, cat: '3D & game dev', why: 'Connects engines to the Unreal Engine 5 editor (Unreal 5.9 also ships its own experimental MCP plugin).' },
  { full: 'CoplayDev/unity-mcp', pro: true, cat: '3D & game dev', why: 'Lets engines control the Unity editor: scenes, assets and scripts.' },
  { full: 'Coding-Solo/godot-mcp', cat: '3D & game dev', why: 'Lets engines run and edit Godot projects.' },
  { full: 'Tencent/Hunyuan3D-2', pro: true, cat: '3D & game dev', why: 'Turns images or text into textured 3D models, on your own graphics card.' },
  { full: 'microsoft/TRELLIS', pro: true, cat: '3D & game dev', why: 'High-quality image-to-3D asset generation.' },
  { full: 'VAST-AI-Research/TripoSR', cat: '3D & game dev', why: 'Fast single-image to 3D model, from the makers of Tripo.' },
  { full: 'godotengine/godot', cat: '3D & game dev', why: 'Free, open-source game engine for 2D and 3D.', app: 'https://godotengine.org/download' },
  { full: 'blender/blender', cat: '3D & game dev', why: 'Free 3D creation suite: modeling, animation, rendering.', app: 'https://www.blender.org/download/' },
  { full: 'mrdoob/three.js', cat: '3D & game dev', why: 'The standard library for 3D on websites.' },
  { full: 'phaserjs/phaser', cat: '3D & game dev', why: 'Fast framework for 2D browser and mobile games.' },
  { full: 'bevyengine/bevy', cat: '3D & game dev', why: 'Modern, fast open-source game engine.' },

  // ---- App & web dev ----
  { full: 'vercel/next.js', pro: true, cat: 'App & web dev', why: 'The most popular framework for web apps (what most of your sites run on).' },
  { full: 'shadcn-ui/ui', pro: true, cat: 'App & web dev', why: 'Beautiful, copy-paste UI components engines use to build clean screens fast.' },
  { full: 'tailwindlabs/tailwindcss', cat: 'App & web dev', why: 'The styling system most modern apps use.' },
  { full: 'vercel/ai', cat: 'App & web dev', why: 'Toolkit for adding AI chat and features to your own apps.' },
  { full: 'supabase/supabase', pro: true, cat: 'App & web dev', why: 'Database, sign-in, storage and APIs for your apps.' },
  { full: 'expo/expo', cat: 'App & web dev', why: 'Build iPhone and Android apps from one codebase.' },
  { full: 'tauri-apps/tauri', cat: 'App & web dev', why: 'Turn a web app into a small, fast desktop app for Mac and Windows.' },
  { full: 'withastro/astro', cat: 'App & web dev', why: 'Very fast websites and landing pages.' },
  { full: 'pocketbase/pocketbase', cat: 'App & web dev', why: 'A whole app backend (database, sign-in, files) in one small file.' },
  { full: 'payloadcms/payload', cat: 'App & web dev', why: 'Content management (blog, pages, products) built into your Next.js app.' },
  { full: 'getsentry/sentry', cat: 'App & web dev', why: 'Catches errors in your live apps and shows exactly where they broke.' },
  { full: 'GoogleChrome/lighthouse', cat: 'App & web dev', why: 'Scores websites for speed, SEO and accessibility, with fixes.' },
  { full: 'stackblitz/bolt.new', cat: 'App & web dev', why: 'Prompt-to-full-app builder you can run yourself.' },

  // ---- Design ----
  { full: 'penpot/penpot', cat: 'Design', why: 'Free, open-source design tool (like Figma).', app: 'https://penpot.app' },
  { full: 'excalidraw/excalidraw', cat: 'Design', why: 'Hand-drawn-style whiteboard for diagrams and flows.', app: 'https://excalidraw.com' },
  { full: 'tldraw/tldraw', cat: 'Design', why: 'Infinite canvas for diagrams and sketches, embeddable in apps.' },

  // ---- Marketing & growth ----
  { full: 'PostHog/posthog', pro: true, cat: 'Marketing & growth', why: 'Product analytics, session replays, A/B tests and feature flags in one.' },
  { full: 'umami-software/umami', cat: 'Marketing & growth', why: 'Simple, private website analytics (a Google Analytics alternative).' },
  { full: 'plausible/analytics', cat: 'Marketing & growth', why: 'Lightweight, privacy-friendly website analytics.' },
  { full: 'mautic/mautic', cat: 'Marketing & growth', why: 'Marketing automation: email campaigns, lead scoring, landing pages.' },
  { full: 'knadh/listmonk', cat: 'Marketing & growth', why: 'Fast newsletter and mailing-list manager you can run yourself.' },
  { full: 'twentyhq/twenty', cat: 'Marketing & growth', why: 'Modern open-source CRM (a Salesforce alternative) for leads and deals.' },

  // ---- Business & office ----
  { full: 'anthropics/skills', pro: true, cat: 'Business & office', why: 'Anthropic’s skill packs: make Word docs, spreadsheets, slides and PDFs properly.' },
  { full: 'odoo/odoo', cat: 'Business & office', why: 'Full business suite: CRM, invoicing, inventory, HR, website.', app: 'https://www.odoo.com' },
  { full: 'invoiceninja/invoiceninja', cat: 'Business & office', why: 'Quotes, invoices and payments for small businesses.' },
  { full: 'calcom/cal.com', cat: 'Business & office', why: 'Scheduling and booking pages (a Calendly alternative).' },
  { full: 'documenso/documenso', cat: 'Business & office', why: 'E-signatures for contracts (a DocuSign alternative).' },
  { full: 'nocodb/nocodb', cat: 'Business & office', why: 'Turns any database into a spreadsheet-style app (an Airtable alternative).' },
  { full: 'metabase/metabase', cat: 'Business & office', why: 'Dashboards and charts from your business data, no code needed.' },
  { full: 'AppFlowy-IO/AppFlowy', cat: 'Business & office', why: 'Notes, docs and project boards that stay on your computer (a Notion alternative).', app: 'https://appflowy.com' },

  // ---- Files & organization ----
  { full: 'iyaja/llama-fs', cat: 'Files & organization', why: 'AI that renames and sorts messy folders based on what files actually contain.' },
  { full: 'QiuYannnn/Local-File-Organizer', cat: 'Files & organization', why: 'Private, on-your-computer AI file organizer.' },
  { full: 'tfeldmann/organize', cat: 'Files & organization', why: 'Rule-based file sorting: move, rename and clean up folders automatically.' },
  { full: 'qarmin/czkawka', cat: 'Files & organization', why: 'Finds duplicate files, similar photos and junk to free up space.', app: 'https://github.com/qarmin/czkawka/releases' },
  { full: 'paperless-ngx/paperless-ngx', cat: 'Files & organization', why: 'Scans, reads and files all your paperwork so it’s searchable.' },
  { full: 'rclone/rclone', cat: 'Files & organization', why: 'Sync and back up files to Google Drive, Dropbox, S3 and 70+ storage services.', app: 'https://rclone.org/downloads/' },
  { full: 'syncthing/syncthing', cat: 'Files & organization', why: 'Keeps folders in sync between your PC and Mac, privately.', app: 'https://syncthing.net/downloads/' },

  // ---- Security & quality ----
  { full: 'gitleaks/gitleaks', pro: true, cat: 'Security & quality', why: 'Catches passwords and API keys before they get pushed to GitHub.' },
  { full: 'trufflesecurity/trufflehog', cat: 'Security & quality', why: 'Scans code and history for leaked secrets and checks if they still work.' },
  { full: 'semgrep/semgrep', cat: 'Security & quality', why: 'Finds bugs and security problems in code before you ship.' },

  // ---- Prompts & guides ----
  { full: 'anthropics/anthropic-cookbook', cat: 'Prompts & guides', why: 'Anthropic’s official recipes for getting the best out of Claude.' },
  { full: 'openai/openai-cookbook', cat: 'Prompts & guides', why: 'OpenAI’s official examples and best practices.' },
  { full: 'hesreallyhim/awesome-claude-code', cat: 'Prompts & guides', why: 'Curated list of the best Claude Code commands, workflows and tools.' },
  { full: 'f/awesome-chatgpt-prompts', cat: 'Prompts & guides', why: 'The most popular collection of ready-made prompts for every job.' },

  // ---- High-end picks (added) ----
  { full: 'EpicGames/unreal-engine-skills-for-claude-code-plugin', cat: '3D & game dev', pro: true, why: 'Epic’s official Unreal Engine skills for Claude Code: teaches it how Unreal really works.' },
  { full: 'natfii/unrealclaude', cat: '3D & game dev', pro: true, why: 'Puts Claude Code inside the Unreal Engine 5.7 editor, with 20+ tools for Blueprints, levels and assets.' },
  { full: 'IvanMurzak/Unity-MCP', cat: '3D & game dev', pro: true, why: 'Deep Unity editor control for AI engines: scenes, prefabs, scripts, play mode.' },
  { full: 'hi-godot/godot-ai', cat: '3D & game dev', pro: true, why: 'AI assistant tools built for the Godot engine.' },
  { full: 'Donchitos/Claude-Code-Game-Studios', cat: '3D & game dev', pro: true, why: '49 specialist AI agents (designer, artist, QA, producer…) running as a game studio inside Claude Code.' },
  { full: 'OpenDCAI/GameFactory-3A', cat: '3D & game dev', pro: true, why: 'Research framework for AI-built, high-end (3A-style) game creation.' },
  { full: 'scenario-labs/skills', cat: '3D & game dev', pro: true, why: 'Agent skills for 70+ AI creative tools: game art, textures, 3D, Blender and Unity pipelines.' },
  { full: 'NVlabs/motionbricks', cat: 'Animation & motion', pro: true, why: 'NVIDIA’s real-time AI character movement: generates natural motion for game characters.' },
  { full: 'NVIDIA/Audio2Face-3D-SDK', cat: 'Animation & motion', pro: true, why: 'NVIDIA’s lip sync: give it a voice recording and a 3D face moves along.' },
  { full: 'TokisanGames/Terrain3D', cat: '3D & game dev', pro: true, why: 'Professional terrain system for Godot: huge, detailed landscapes.' },
  { full: 'jrouwe/JoltPhysics', cat: '3D & game dev', pro: true, why: 'AAA-grade physics engine (used in Horizon Forbidden West).' },
  { full: 'guillaumeblanc/ozz-animation', cat: '3D & game dev', pro: true, why: 'Fast, production-grade skeletal animation runtime for games.' },
  { full: 'recastnavigation/recastnavigation', cat: '3D & game dev', pro: true, why: 'The industry-standard navigation mesh: how game characters find paths (used in Unity and Unreal).' },
  { full: 'zeux/meshoptimizer', cat: '3D & game dev', pro: true, why: 'Shrinks and speeds up 3D models for games and the web.' },
  { full: 'o3de/o3de', cat: '3D & game dev', pro: true, why: 'Open 3D Engine: AAA-capable open-source engine from Amazon’s Lumberyard lineage.' },
  { full: 'nerfstudio-project/gsplat', cat: '3D & game dev', pro: true, why: 'Gaussian splatting: turn photos or video of real places into explorable 3D scenes.' },
  { full: 'ACE-Step/ACE-Step-1.5', cat: 'Audio & voice', pro: true, why: 'Makes a full song with vocals from a description of the vibe. Runs on your own graphics card.' },
  { full: 'Stability-AI/stable-audio-tools', cat: 'Audio & voice', pro: true, why: 'Generates sound effects and music loops from text.' },
  { full: 'Wan-Video/Wan2.2', cat: 'Video editing', pro: true, why: 'Top open-source text-to-video and image-to-video model.' },
  { full: 'Lightricks/LTX-Video', cat: 'Video editing', pro: true, why: 'Fast, high-quality AI video generation that runs on consumer graphics cards.' },
  { full: 'Tencent/HunyuanVideo', cat: 'Video editing', pro: true, why: 'Tencent’s large open video generation model, cinematic quality.' },
  { full: 'facebookresearch/sam2', cat: 'Photo & image', pro: true, why: 'Meta’s Segment Anything 2: cut out any object in images and track it through video.' },
  { full: 'black-forest-labs/flux', cat: 'Photo & image', pro: true, why: 'FLUX: one of the best open image-generation models.' },

  // ---- More high-end picks (checked) ----
  { full: 'FunplayAI/funplay-unreal-mcp', cat: '3D & game dev', pro: true, why: 'Unreal Engine 5.3–5.8 control for Claude Code, Codex and Cursor with no C++ compiling: run Python in the editor, Play-In-Editor tests, viewport screenshots.' },
  { full: 'IvanMurzak/Unreal-MCP', cat: '3D & game dev', pro: true, why: 'Editor plugin that connects a live Unreal Editor to AI agents for real-time scene changes.' },
  { full: 'ChiR24/Unreal_mcp', cat: '3D & game dev', why: 'Unreal control through Unreal’s own Automation Bridge: low-level editor and Blueprint work.' },
  { full: 'Leonxlnx/taste-skill', cat: 'Design', pro: true, why: 'Gives coding agents real design taste: art direction and design-system rules so websites don’t look like generic “AI slop”.' },
  { full: 'stablyai/orca', cat: 'Automation & agents', pro: true, why: 'Runs a fleet of coding agents (Claude Code, Codex and more) side by side, each in its own copy of the project.' },
  { full: 'rtk-ai/rtk', cat: 'Token & cost savings', pro: true, why: 'Sits between your coding agent and the terminal and strips noisy output, cutting token use 60–90% on commands.' },
  { full: 'headroomlabs-ai/headroom', cat: 'Token & cost savings', pro: true, why: 'Compresses tool outputs, logs, files and JSON before they reach the AI. Large token savings.' },
  { full: 'ojuschugh1/sqz', cat: 'Token & cost savings', why: 'Context compressor for Claude Code, Cursor and Codex: replaces repeated outputs with tiny references.' },
  { full: 'nadimtuhin/claude-token-optimizer', cat: 'Token & cost savings', why: 'Audits what Claude Code loads at startup and slims CLAUDE.md files so every session starts cheaper.' },
  { full: 'heygen-com/hyperframes', cat: 'Video editing', pro: true, why: 'HeyGen’s open-source video maker for AI agents: they write HTML animations and it renders MP4s with captions and motion graphics.' },
  { full: 'hetpatel-11/Adobe_Premiere_Pro_MCP', cat: 'Video editing', pro: true, why: 'Lets Claude Code or Codex control Adobe Premiere Pro: build timelines, cut clips, edit.' },
  { full: 'jub0t/Concat', cat: 'Video editing', pro: true, why: 'Fast, local video editor engine (a CapCut alternative) that AI agents can drive to assemble timelines.' },
  { full: 'ChaitanyaEswarRajeshJakki/gemini-youtube-automation', cat: 'YouTube & content', why: 'End-to-end pipeline: Gemini scripts an educational video, makes voice and visuals, and uploads to YouTube.' },
  { full: 'frappe/crm', cat: 'Marketing & growth', why: 'Clean, customizable open-source CRM for leads and deals; pairs with ERPNext.' },
  { full: 'monicahq/monica', cat: 'Business & office', why: 'Personal CRM for keeping track of people, conversations and follow-ups.' },
  { full: 'SupercmoHQ/superCMO-skills', cat: 'Marketing & growth', pro: true, why: 'Skills that let Claude plan full marketing campaigns, UGC ad scripts and product visuals.' },
  { full: 'sergebulaev/instagram-skills', cat: 'Marketing & growth', why: 'Agent skills that draft Instagram hooks and carousels in your voice, without the usual AI writing tells.' },
  { full: 'sergebulaev/x-skills', cat: 'Marketing & growth', why: 'The same, for posts and threads on X.' },

  // ---- Engines themselves ----
  { full: 'google-gemini/gemini-cli', cat: 'Automation & agents', why: 'Gemini CLI source and docs.' },
  { full: 'openai/codex', cat: 'Automation & agents', why: 'Codex CLI source and docs.' },
  { full: 'Aider-AI/aider', cat: 'Automation & agents', why: 'Aider, an open-source coding agent Milo can run.' },
  { full: 'ollama/ollama', cat: 'Knowledge & memory', why: 'Ollama, which runs Milo’s free local models.', app: 'https://ollama.com/download' }
];
