// Studio workflows: ready-made creative pipelines (a game character from idea to rigged 3D model, a week of
// Instagram posts, a YouTube video…). Each step picks the tool that does it (Higgsfield, Tripo 3D, Blender, an image
// AI, Milo's own video tools…), the AI that drives it, how much effort to put in, and whether an AI or you check it.
// Using one makes a normal Milo project in your Milo folder, so it runs, checks and hands off like any other, and
// it can be attached to the end of another workflow (the character pipeline feeding the game build).
import * as store from './store.js';
import * as engines from './engines.js';
import * as projects from './projects.js';
import * as home from './home.js';
import * as connections from './connections.js';
import * as powers from './powers.js';
import fs from 'node:fs';
import path from 'node:path';
import { TOOLS, EFFORT } from './creative.js';
export { TOOLS };

// tool key -> how it's reached. conn: a Milo connector; power: an AI superpower (needs that company's key);
// local: on this computer already.

const S = (t, goal, tools, o = {}) => ({ t, goal, tools, audit: o.audit || '', you: !!o.you, effort: o.effort || 'balanced', d: o.d || null, swarm: !!o.swarm });
// Kinds of workflow, each with its own icon. Studio is one kind among many.
export const KINDS = {
  studio: { name: 'Studio', blurb: 'Images, video, 3D, voice and design' },
  research: { name: 'Research', blurb: 'A lead AI hands questions to researcher AIs, then checks and writes it up' },
  build: { name: 'Build', blurb: 'Apps, sites, games and fixes' },
  business: { name: 'Business', blurb: 'Leads, sales, orders and admin' },
  content: { name: 'Content', blurb: 'Posts, articles, newsletters' },
  data: { name: 'Data & reports', blurb: 'Collect numbers, analyse, chart, explain' },
  thinking: { name: 'Think & decide', blurb: 'Several AIs argue it out, one decides' },
  support: { name: 'Support', blurb: 'Messages sorted, answered and checked' },
  watch: { name: 'Watch & alert', blurb: 'Keep an eye on something and tell you' },
  personal: { name: 'Personal', blurb: 'Trips, studying, plans and life admin' }
};
export const FLOWS = {
  'game-character': { name: 'Video game character', blurb: 'From an idea to a rigged 3D character, ready for your game.', cat: 'studio', sub: '3D & games', steps: [
    S('Describe the character', 'Write a character sheet from the brief: look, personality, outfit, colours, proportions, and 5 short image prompts (front, side, back, close-up, action pose). Save it to 03_research/character.md.', ['write', 'any']),
    S('Concept art & reference sheet', 'Make the reference images from the character sheet: a clean front/side/back turnaround on a plain background, plus a close-up. Keep the design consistent across every image. Save them to 05_assets/concept/.', ['openai_img', 'gemini_img', 'higgsfield', 'comfy'], { audit: 'ai', you: true }),
    S('Build the 3D model', 'Turn the approved turnaround into a 3D model. Keep the proportions and colours of the concept. Save the model (GLB or FBX) to 06_builds/model/.', ['tripo', 'blender'], { audit: 'ai', you: true, effort: 'best' }),
    S('Rig it', 'Add a skeleton so the character can move (humanoid rig if it’s a person). Test a walk and an idle pose. Save the rigged model to 06_builds/rigged/.', ['tripo', 'blender'], { audit: 'ai' }),
    S('Export for the game', 'Export the rigged character for the game engine named in the brief (Unreal or Unity: correct scale, up axis and textures). Save to 07_exports/ with a short how-to-import note.', ['blender', 'any'])
  ] },
  'instagram-week': { name: 'A week of Instagram posts', blurb: 'Research, 7 posts with images, captions and hashtags.', cat: 'content', sub: 'Social media', steps: [
    S('Find what’s working', 'Find what’s trending in this account’s niche right now and what similar accounts post that does well. Save to 03_research/trends.md.', ['any']),
    S('Plan 7 posts', 'Plan 7 posts for the week: idea, format (photo, carousel, reel), hook and why it fits. Save to 03_research/plan.md.', ['write'], { you: true }),
    S('Make the images', 'Make the image (or carousel slides) for each approved post, in the brand’s look. Square 1080×1080 or 4:5. Save to 05_assets/posts/.', ['higgsfield', 'openai_img', 'gemini_img', 'canva'], { audit: 'ai' }),
    S('Captions & hashtags', 'Write the caption, a call to action and 15 relevant hashtags for each post. Save to 07_exports/captions.md.', ['write']),
    S('Final check', 'Check every post: spelling, brand fit, image matches caption. List anything to fix.', ['any'], { you: true })
  ] },
  'youtube-video': { name: 'YouTube video', blurb: 'Idea, script, voice, visuals, thumbnail and Shorts.', cat: 'studio', sub: 'Video', steps: [
    S('Pick the idea', 'Find 10 video ideas in this channel’s niche that are getting views now, and pick the strongest with a reason.', ['any']),
    S('Write the script', 'Write the full script with a hook in the first 10 seconds, chapters and a call to action. Save to 03_research/script.md.', ['write'], { audit: 'ai', you: true }),
    S('Voiceover', 'Record the voiceover from the approved script. Save to 05_assets/voice/.', ['elevenlabs', 'any']),
    S('Visuals & b-roll', 'Make the visuals for each part of the script (images or short clips). Save to 05_assets/visuals/ with a shot list.', ['higgsfield', 'runway', 'openai_img', 'comfy'], { audit: 'ai' }),
    S('Edit plan & thumbnail', 'Write the edit plan (which visual goes where, music, captions) and make 3 thumbnail options. Save to 07_exports/.', ['video', 'openai_img', 'canva'], { you: true }),
    S('Shorts', 'Cut 3 Shorts under 60 seconds from the best moments, with captions. Save to 07_exports/shorts/.', ['video'])
  ] },
  'video-ad': { name: 'AI video ad (15–30 s)', blurb: 'Storyboard, keyframes, animation, music and voice.', cat: 'studio', sub: 'Video', steps: [
    S('Brief & storyboard', 'Write a 15–30 second ad: the message, 4–6 shots, what’s on screen and what’s said in each. Save to 03_research/storyboard.md.', ['write'], { you: true }),
    S('Keyframes', 'Make one keyframe image per shot, all in the same style. Save to 05_assets/keyframes/.', ['higgsfield', 'openai_img', 'gemini_img'], { audit: 'ai' }),
    S('Animate the shots', 'Turn each keyframe into a short clip. Save to 05_assets/clips/.', ['higgsfield', 'runway'], { effort: 'best', audit: 'ai' }),
    S('Voice & music', 'Make the voiceover and pick music that fits. Save to 05_assets/audio/.', ['elevenlabs', 'any']),
    S('Put it together', 'Join the clips with the voice and music, add captions and the end card. Save the finished ad to 07_exports/.', ['video'], { you: true })
  ] },
  'product-photos': { name: 'Product photos', blurb: 'Clean cut-outs, lifestyle shots and every store size.', cat: 'studio', sub: 'Images', steps: [
    S('Clean up the photos', 'Remove the background from each product photo in 04_refs, fix the light and colour. Save to 05_assets/clean/.', ['photo', 'comfy', 'any'], { audit: 'ai' }),
    S('Lifestyle shots', 'Make 3 lifestyle scenes per product that fit the brand. Save to 05_assets/lifestyle/.', ['openai_img', 'gemini_img', 'higgsfield'], { you: true }),
    S('Every size', 'Export each image in the sizes for the stores and socials named in the brief. Save to 07_exports/.', ['video', 'any'])
  ] },
  'picture-book': { name: 'Illustrated picture book', blurb: 'Story, one consistent character, every page illustrated.', cat: 'studio', sub: 'Images', steps: [
    S('Write the story', 'Write the story in 12–16 short pages for the age in the brief. Save to 03_research/story.md.', ['write'], { you: true }),
    S('Design the characters', 'Design the main characters with a reference sheet so they look the same on every page. Save to 05_assets/characters/.', ['openai_img', 'gemini_img', 'higgsfield'], { audit: 'ai', you: true }),
    S('Illustrate every page', 'Illustrate each page in the same style, matching the reference sheet. Save to 05_assets/pages/.', ['openai_img', 'gemini_img', 'higgsfield', 'comfy'], { audit: 'ai', effort: 'best' }),
    S('Lay out the book', 'Put the text and pictures together as a print-ready PDF. Save to 07_exports/.', ['canva', 'any'], { you: true })
  ] },
  'brand-kit': { name: 'Logo & brand kit', blurb: 'Name ideas, logo options, colours, fonts and templates.', cat: 'studio', sub: 'Design', steps: [
    S('Brand direction', 'From the brief: 3 brand directions (personality, colours, type feel, references). Save to 03_research/directions.md.', ['write'], { you: true }),
    S('Logo concepts', 'Make 6 logo concepts in the chosen direction, on light and dark backgrounds. Save to 05_assets/logos/.', ['openai_img', 'gemini_img', 'figma', 'canva'], { audit: 'ai', you: true }),
    S('Brand kit', 'Final logo files, colour codes, fonts and a one-page brand guide. Save to 07_exports/brand/.', ['figma', 'canva', 'any']),
    S('Social templates', 'Make post and story templates in the brand. Save to 07_exports/templates/.', ['canva', 'figma', 'openai_img'])
  ] },
  '3d-print': { name: '3D printable model', blurb: 'From an idea or photo to a print-ready STL.', cat: 'studio', sub: '3D & games', steps: [
    S('Reference image', 'Make a clear reference image of the object from the brief (or use the photo in 04_refs).', ['openai_img', 'gemini_img', 'higgsfield']),
    S('3D model', 'Turn the reference into a 3D model. Save to 06_builds/.', ['tripo', 'blender'], { audit: 'ai', you: true }),
    S('Make it printable', 'Make the model watertight, a solid size for printing (size in the brief), with no thin walls under 1.2 mm. Export an STL to 07_exports/.', ['blender'], { effort: 'best', audit: 'ai' })
  ] },
  'podcast-clips': { name: 'Podcast or stream clips', blurb: 'Find the best moments and cut captioned clips.', cat: 'studio', sub: 'Video', steps: [
    S('Find the best moments', 'From the recording or transcript in 04_refs, find the 8 best moments for short clips, with start and end times. Save to 03_research/moments.md.', ['any'], { you: true }),
    S('Cut the clips', 'Cut each moment as a vertical 9:16 clip. Save to 07_exports/clips/.', ['video']),
    S('Captions & titles', 'Add burned-in captions and write a title and description for each clip.', ['video', 'write'], { audit: 'ai' })
  ] },
  'research-team': { name: 'Research team', blurb: 'A lead AI splits the question; three researchers dig in at once; a fact-checker checks; one writes it up.', cat: 'research', steps: [
    S('Lead: split the question', 'Read the question in the brief. Split it into 3 separate research questions that together answer it, and say what a good answer looks like. Save to 03_research/plan.md.', ['any'], { effort: 'best' }),
    S('Researcher 1', 'Answer research question 1 from 03_research/plan.md with sources (links). Save to 03_research/r1.md.', ['any'], { d: [0] }),
    S('Researcher 2', 'Answer research question 2 from 03_research/plan.md with sources (links). Save to 03_research/r2.md.', ['any'], { d: [0] }),
    S('Researcher 3', 'Answer research question 3 from 03_research/plan.md with sources (links). Save to 03_research/r3.md.', ['any'], { d: [0] }),
    S('Fact-checker', 'Check every claim in r1–r3 against its source. Mark anything wrong or unsupported, and fix it. Save to 03_research/checked.md.', ['any'], { d: [1, 2, 3], effort: 'best' }),
    S('Write it up', 'Write the final answer from checked.md: short summary first, then details, then sources. Save to 07_exports/report.md.', ['write'], { you: true })
  ] },
  'compare-options': { name: 'Compare options', blurb: 'Research every option side by side, score them and recommend one.', cat: 'research', steps: [
    S('List the options', 'List the options to compare and the things that matter (price, quality, fit…) from the brief.', ['any']),
    S('Research each one', 'Research every option on each thing that matters, with sources.', ['any'], { swarm: true }),
    S('Score them', 'Make a side-by-side scorecard.', ['any'], { audit: 'ai' }),
    S('Recommend', 'Recommend one, say why, and when another would be better. Save to 07_exports/.', ['write'], { you: true })
  ] },
  'app-build': { name: 'Build an app or site', blurb: 'Plan, build the parts at once, test, review and ship.', cat: 'build', steps: [
    S('Plan it', 'Write the plan: screens, data, how it works, what “done” means. Save to 03_research/spec.md.', ['any'], { effort: 'best', you: true }),
    S('Build the back end', 'Build the server, data and logic from the spec.', ['any'], { audit: 'ai' }),
    S('Build the front end', 'Build the screens from the spec.', ['any'], { audit: 'ai', d: [1] }),
    S('Test it', 'Write and run tests for the main things it does. Fix what fails.', ['any'], { d: [2, 3] }),
    S('Review the code', 'Review everything for bugs, security and clarity. Fix what you find.', ['any'], { effort: 'best' }),
    S('Ship it', 'Deploy it (where the brief says) and check it works live.', ['any'], { you: true })
  ] },
  'bug-hunt': { name: 'Find and fix a bug', blurb: 'Reproduce, find the cause, fix, test, review.', cat: 'build', steps: [
    S('Reproduce it', 'Make the bug in the brief happen and write down exactly how.', ['any']),
    S('Find the cause', 'Find the real cause (not just the symptom).', ['any'], { effort: 'best' }),
    S('Fix it', 'Fix the cause with the smallest safe change.', ['any'], { audit: 'ai' }),
    S('Test it', 'Show the bug is gone and nothing else broke.', ['any'], { you: true })
  ] },
  'lead-followups': { name: 'Lead follow-ups', blurb: 'Collect leads, research each, write follow-ups for your OK.', cat: 'business', steps: [
    S('Collect new leads', 'Gather every new lead from the files in 04_refs into one list.', ['any']),
    S('Research each lead', 'For each lead, find who they are and what they likely need.', ['any'], { swarm: true }),
    S('Write follow-ups', 'Write a short, friendly follow-up message for each lead.', ['write'], { you: true }),
    S('Daily summary', 'Summarise today’s leads and which follow-ups are ready to send.', ['write'])
  ] },
  'quote-writer': { name: 'Quotes and proposals', blurb: 'From a job request to a checked, ready-to-send quote.', cat: 'business', steps: [
    S('Read the request', 'Read the customer request in 04_refs: what they need, sizes, dates.', ['any']),
    S('Price it', 'Price it from the price sheet in 04_refs, line by line.', ['any'], { audit: 'ai' }),
    S('Write the quote', 'Write the quote in your format with terms. Save to 07_exports/.', ['write'], { you: true })
  ] },
  'blog-post': { name: 'Blog article', blurb: 'Keywords, outline, draft, edit and images.', cat: 'content', steps: [
    S('Find the topic', 'Find a topic people search for in this niche, and the key phrases.', ['any']),
    S('Outline', 'Outline the article with headings.', ['write'], { you: true }),
    S('Write it', 'Write the full article from the outline.', ['write']),
    S('Edit', 'Make it clearer, check facts, fix mistakes.', ['write'], { audit: 'ai' }),
    S('Images', 'Make a header image and 2 inline images.', ['openai_img', 'gemini_img', 'higgsfield'], { d: [2] })
  ] },
  'newsletter': { name: 'Newsletter', blurb: 'What happened, what’s worth sharing, written and checked.', cat: 'content', steps: [
    S('Gather the news', 'Gather what happened this week from the files in 04_refs and the topics in the brief.', ['any']),
    S('Pick the best', 'Pick the 3–5 things readers care about most.', ['any'], { you: true }),
    S('Write it', 'Write the newsletter in the brand’s voice.', ['write'], { audit: 'ai' })
  ] },
  'weekly-report': { name: 'Weekly numbers report', blurb: 'Collect the numbers, find what changed, chart it, explain it.', cat: 'data', steps: [
    S('Collect the numbers', 'Collect this week’s numbers from the files or sources in the brief.', ['any']),
    S('Find what changed', 'Compare with last week: what went up, down, and why that might be.', ['any'], { effort: 'best' }),
    S('Charts', 'Make simple charts of the important numbers. Save to 07_exports/.', ['any'], { d: [0] }),
    S('Write the report', 'Write a one-page report: the headline, what changed, what to do. Save to 07_exports/.', ['write'], { d: [1, 2], you: true })
  ] },
  'debate': { name: 'Decision panel', blurb: 'Three AIs argue different sides, a critic pokes holes, a judge decides.', cat: 'thinking', steps: [
    S('Frame the question', 'Write the decision to make, the options and what matters. Save to 03_research/question.md.', ['any']),
    S('The optimist', 'Make the strongest case for going ahead.', ['any'], { d: [0] }),
    S('The skeptic', 'Make the strongest case against, and what could go wrong.', ['any'], { d: [0] }),
    S('The expert', 'Answer as an expert in this field would: what usually works, real numbers.', ['any'], { d: [0] }),
    S('The critic', 'Find the weak spots in all three arguments.', ['any'], { d: [1, 2, 3], effort: 'best' }),
    S('The judge', 'Weigh everything and decide, with the reasons and the main risk. Save to 07_exports/decision.md.', ['any'], { you: true, effort: 'best' })
  ] },
  'support-inbox': { name: 'Support inbox', blurb: 'Sort new messages, draft replies, you OK them.', cat: 'support', steps: [
    S('Read new messages', 'Read the new customer messages listed in 00_brief/INBOX.md.', ['any']),
    S('Sort them', 'Sort by urgency and topic. Flag anything angry or urgent.', ['any']),
    S('Draft replies', 'Draft a kind, clear reply to each.', ['write'], { swarm: true, audit: 'ai', you: true })
  ] },
  'competitor-watch': { name: 'Competitor watch', blurb: 'Check what competitors changed and tell you what matters.', cat: 'watch', steps: [
    S('Check each competitor', 'Visit each competitor in the brief: prices, offers, new products, reviews.', ['any'], { swarm: true }),
    S('What changed', 'Compare with last time (03_research/last.md) and list only what changed.', ['any']),
    S('Tell me', 'Write a short alert: what changed and what it means for you.', ['write'])
  ] },
  'trip-plan': { name: 'Plan a trip', blurb: 'Your likes, options, a day-by-day plan and a booking list.', cat: 'personal', steps: [
    S('What you like', 'From the brief: dates, budget, who’s going, what you love and hate.', ['any']),
    S('Find options', 'Find places to stay, things to do and where to eat that fit.', ['any'], { swarm: true }),
    S('Day-by-day plan', 'Make a day-by-day plan with times and travel between places.', ['write'], { you: true }),
    S('Booking list', 'List everything to book, with links and deadlines.', ['write'])
  ] },
  'study-plan': { name: 'Learn something', blurb: 'A plan, lessons, flashcards and quizzes.', cat: 'personal', steps: [
    S('Make the plan', 'Make a learning plan for the topic in the brief, step by step.', ['any'], { you: true }),
    S('Lessons', 'Write short lessons for each step.', ['write'], { swarm: true }),
    S('Flashcards and quizzes', 'Make flashcards and a quiz for each lesson.', ['write'], { audit: 'ai' })
  ] },
  'music-video': { name: 'Music video', blurb: 'Visual concept, scenes and an edit to the beat.', cat: 'studio', sub: 'Video', steps: [
    S('Visual concept', 'Listen to the song notes in 04_refs and write a visual concept with a scene list timed to the song. Save to 03_research/concept.md.', ['write'], { you: true }),
    S('Scenes', 'Make each scene as a short clip in one consistent style. Save to 05_assets/scenes/.', ['higgsfield', 'runway', 'comfy'], { audit: 'ai', effort: 'best' }),
    S('Edit to the beat', 'Cut the scenes to the beat of the song and export the music video. Save to 07_exports/.', ['video'], { you: true })
  ] }
};


// Which tools are ready on this computer right now.
export function toolStatus(userId) {
  const added = new Set(); try { for (const c of connections.view().presets) if (c.added) added.add(c.key); } catch {}
  let pw = []; try { pw = powers.status(userId); } catch {}
  const powerOn = (id) => pw.some((x) => x.id === id && x.on);
  const out = {};
  for (const [k, t] of Object.entries(TOOLS)) out[k] = { name: t.name, ready: !!(t.local || (t.conn && added.has(t.conn)) || (t.power && powerOn(t.power))), how: t.conn || t.install ? 'Connect it in Studio › Studio connectors' : t.power ? 'Needs an OpenAI or Google key (Settings › Engines)' : '' };
  return out;
}

export const mine = (userId) => store.get().projects.filter((p) => p.userId === userId && !p.archived && p.kind === 'workflow');
export function list(userId) {
  const av = engines.available(userId).map((e) => ({ id: e.id, name: e.name, agent: engines.isAgent(e.id) }));
  return { kinds: KINDS, flows: Object.entries(FLOWS).map(([key, f]) => ({ key, ...f })), tools: toolStatus(userId), engines: av,
    mine: mine(userId).map((p) => ({ id: p.id, name: p.name, steps: p.tasks.length, at: p.updatedAt || p.createdAt || '', about: p.about || '', cat: p.flowCat || 'custom' })) };
}

// Copy every step of one board onto another, keeping the branches. `after`: the step(s) the copy hangs off (a branch of
// that step), or none (a separate tree further down the same board).
function copySteps(userId, src, dst, after) {
  const map = {}; const baseY = dst.tasks.reduce((m, t) => Math.max(m, (t.y || 0) + 170), 0);
  const minX = Math.min(0, ...src.tasks.map((t) => t.x || 0)), minY = Math.min(...src.tasks.map((t) => t.y || 0), 0);
  const anchor = after && after.length ? dst.tasks.find((t) => t.id === after[0]) : null;
  const ox = anchor ? (anchor.x || 0) + 290 : 40, oy = anchor ? (anchor.y || 0) : baseY + 40;
  const order = []; const seen = new Set(); const visit = (t) => { if (seen.has(t.id)) return; seen.add(t.id); for (const d of t.dependsOn || []) { const x = src.tasks.find((y) => y.id === d); if (x) visit(x); } order.push(t); };
  src.tasks.forEach(visit);
  for (const t of order) {
    const deps = (t.dependsOn || []).map((d) => map[d]).filter(Boolean);
    const roots = !deps.length && anchor ? after : [];
    const r = projects.addTask(userId, dst.id, { title: t.title, goal: t.goal, engine: t.kind === 'approve' ? '' : (engines.valid(t.engine, userId) ? t.engine : (engines.available(userId)[0] || {}).id), kind: t.kind, icon: t.icon || '', tool: t.tool || '', effort: t.effort || '',
      review: t.review && t.review.on ? t.review : null, swarm: t.swarm && t.swarm.on ? t.swarm : null, swarmSoft: true, dependsOn: [...deps, ...roots], x: ox + ((t.x || 0) - minX), y: oy + ((t.y || 0) - minY) });
    if (!r.error) map[t.id] = r.task.id;
  }
  store.save(); return Object.keys(map).length;
}

// A new workflow board: blank, from one of the examples (everything editable), or a copy of one of yours.
export function create(userId, b) {
  const av = engines.available(userId); if (!av.length) return { error: 'Connect an AI first (Settings › Engines).' };
  const best = (av.find((e) => engines.isAgent(e.id)) || av[0]).id;
  const f = b.key ? FLOWS[b.key] : null; const from = b.copyOf ? projects.get(userId, String(b.copyOf)) : null;
  const parent = home.dir(userId, b.asProject ? 'Projects' : 'Workflows') || (store.get().folders.find((x) => x.userId === userId && x.access === 'rw') || {}).path;
  if (!parent) return { error: 'Set up your Milo folder first.' };
  fs.mkdirSync(parent, { recursive: true });
  const taken = store.get().projects.filter((x) => x.userId === userId && !x.archived).map((x) => x.name);
  const name = String(b.name || '').trim().slice(0, 60) || (from ? store.nextName(from.name + ' copy', taken, false) : f ? store.nextName(f.name, taken, false) : store.nextName('Workflow', taken));
  const r = projects.create(userId, name, parent); if (r.error) return r; const p = r.project;
  if (!b.asProject) p.kind = 'workflow'; p.flowCat = (f && f.cat) || (from && from.flowCat) || String(b.cat || '') || 'custom'; p.about = String(b.about || (f && f.blurb) || (from && from.about) || '').slice(0, 300);
  if (from) copySteps(userId, from, p, null);
  else if (f) {
    // steps can branch: `d` lists the steps it waits for (default: the one before). Columns follow the branches.
    const endOf = []; const colOf = []; const rows = {};
    f.steps.forEach((st, i) => {
      const deps = (st.d || (i ? [i - 1] : [])).map((k) => endOf[k]).filter(Boolean);
      const col = (st.d || (i ? [i - 1] : [])).reduce((m, k) => Math.max(m, (colOf[k] || 0) + 1), 0); const row = rows[col] = (rows[col] ?? -1) + 1;
      const audit = st.audit && st.you ? 'both' : st.audit || (st.you ? 'you' : '');
      const t = projects.addTask(userId, p.id, { title: st.t, goal: st.goal, engine: best, kind: 'task', tool: st.tools[0] === 'write' || st.tools[0] === 'any' ? '' : st.tools[0], effort: st.effort, dependsOn: deps, swarm: st.swarm ? { on: true, helpers: 4 } : null, swarmSoft: true, review: audit === 'ai' || audit === 'both' ? { on: true, rounds: st.effort === 'best' ? 3 : 2 } : null, x: 40 + col * 290, y: 60 + row * 150 });
      if (t.error) return; colOf[i] = col; endOf[i] = t.task.id;
      if (audit === 'you' || audit === 'both') { const c2 = col + 1; const r2 = rows[c2] = (rows[c2] ?? -1) + 1; const a = projects.addTask(userId, p.id, { title: `You check: ${st.t.toLowerCase()}`, kind: 'approve', dependsOn: [t.task.id], x: 40 + c2 * 290, y: 60 + r2 * 150 }); if (!a.error) { endOf[i] = a.task.id; colOf[i] = c2; } }
    });
  } else projects.addTask(userId, p.id, { title: 'First step', goal: 'Say what this step should do.', engine: best, kind: 'task', x: 60, y: 60 });
  store.save(); return { ok: true, id: p.id };
}

// Put a workflow onto a project's board: as a branch after one of its steps, or as its own tree on the same board.
export function attach(userId, b) {
  const src = projects.get(userId, String(b.from || '')); if (!src || src.kind !== 'workflow') return { error: 'Pick one of your workflows.' };
  const dst = projects.get(userId, String(b.to || '')); if (!dst) return { error: 'Pick a project.' };
  const after = b.after && dst.tasks.some((t) => t.id === b.after) ? [String(b.after)] : null;
  const n = copySteps(userId, src, dst, after);
  try { projects.memoryLog(dst, `Added the workflow “${src.name}” (${n} steps)${after ? ' as a branch after ' + after[0] : ' as its own tree'}.`); } catch {}
  return { ok: true, id: dst.id, steps: n };
}

// Run a workflow (yours or a preset) as a new project, for something else: a Brain it fills, a Mini it works for.
export function runFor(userId, { workflow, preset, name, brief, link }) {
  const r = create(userId, { name, key: preset || '', copyOf: workflow || '', asProject: true });
  if (r.error) return r; const p = projects.get(userId, r.id);
  try { fs.writeFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), `# ${p.name}\n\n## Goal\n${String(brief || '').slice(0, 6000)}\n\nSave everything you find or make as readable files (Markdown) in 03_research/ and 07_exports/.\n`); } catch {}
  Object.assign(p, link || {}); p.allDoneAt = null; store.save();
  const run = projects.runWorkflow(userId, p.id);
  return { ok: true, id: p.id, started: !(run && run.error) };
}
