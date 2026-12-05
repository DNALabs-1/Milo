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

// tool key -> how it's reached. conn: a Milo connector; power: an AI superpower (needs that company's key);
// local: on this computer already.
export const TOOLS = {
  any: { name: 'Any AI (it picks the best way)', local: true },
  openai_img: { name: 'ChatGPT images (OpenAI)', power: 'image', hint: 'OpenAI image generation through Milo’s image superpower' },
  gemini_img: { name: 'Gemini images (Google)', power: 'image', hint: 'Google’s image model through Milo’s image superpower' },
  higgsfield: { name: 'Higgsfield', conn: 'higgsfield', hint: 'the Higgsfield connector (images and video)' },
  tripo: { name: 'Tripo 3D', conn: 'tripo', hint: 'the Tripo 3D connector (3D models and auto-rigging)' },
  blender: { name: 'Blender (with an AI agent)', conn: 'blender', hint: 'the Blender connector (Blender MCP add-on)' },
  runway: { name: 'Runway', conn: 'runway', hint: 'the Runway connector (video)' },
  elevenlabs: { name: 'ElevenLabs voice', conn: 'elevenlabs', hint: 'the ElevenLabs connector (voice and sound)' },
  canva: { name: 'Canva', conn: 'canva', hint: 'the Canva connector (designs and templates)' },
  figma: { name: 'Figma', conn: 'figma', hint: 'the Figma connector' },
  photo: { name: 'Milo photo editor', power: 'image', hint: 'Milo’s photo editor (Studio › Photo editor)' },
  video: { name: 'Milo video tools (this computer)', local: true, hint: 'Milo’s video tools on this computer (ffmpeg: trim, resize, captions, GIF)' },
  comfy: { name: 'ComfyUI (your graphics card)', install: true, hint: 'ComfyUI on this computer, if it’s installed (Studio › Studio connectors)' },
  write: { name: 'Writing AI', local: true }
};

const S = (t, goal, tools, o = {}) => ({ t, goal, tools, audit: o.audit || '', you: !!o.you, effort: o.effort || 'balanced' });
export const FLOWS = {
  'game-character': { name: 'Video game character', blurb: 'From an idea to a rigged 3D character, ready for your game.', cat: '3D & games', steps: [
    S('Describe the character', 'Write a character sheet from the brief: look, personality, outfit, colours, proportions, and 5 short image prompts (front, side, back, close-up, action pose). Save it to 03_research/character.md.', ['write', 'any']),
    S('Concept art & reference sheet', 'Make the reference images from the character sheet: a clean front/side/back turnaround on a plain background, plus a close-up. Keep the design consistent across every image. Save them to 05_assets/concept/.', ['openai_img', 'gemini_img', 'higgsfield', 'comfy'], { audit: 'ai', you: true }),
    S('Build the 3D model', 'Turn the approved turnaround into a 3D model. Keep the proportions and colours of the concept. Save the model (GLB or FBX) to 06_builds/model/.', ['tripo', 'blender'], { audit: 'ai', you: true, effort: 'best' }),
    S('Rig it', 'Add a skeleton so the character can move (humanoid rig if it’s a person). Test a walk and an idle pose. Save the rigged model to 06_builds/rigged/.', ['tripo', 'blender'], { audit: 'ai' }),
    S('Export for the game', 'Export the rigged character for the game engine named in the brief (Unreal or Unity: correct scale, up axis and textures). Save to 07_exports/ with a short how-to-import note.', ['blender', 'any'])
  ] },
  'instagram-week': { name: 'A week of Instagram posts', blurb: 'Research, 7 posts with images, captions and hashtags.', cat: 'Social media', steps: [
    S('Find what’s working', 'Find what’s trending in this account’s niche right now and what similar accounts post that does well. Save to 03_research/trends.md.', ['any']),
    S('Plan 7 posts', 'Plan 7 posts for the week: idea, format (photo, carousel, reel), hook and why it fits. Save to 03_research/plan.md.', ['write'], { you: true }),
    S('Make the images', 'Make the image (or carousel slides) for each approved post, in the brand’s look. Square 1080×1080 or 4:5. Save to 05_assets/posts/.', ['higgsfield', 'openai_img', 'gemini_img', 'canva'], { audit: 'ai' }),
    S('Captions & hashtags', 'Write the caption, a call to action and 15 relevant hashtags for each post. Save to 07_exports/captions.md.', ['write']),
    S('Final check', 'Check every post: spelling, brand fit, image matches caption. List anything to fix.', ['any'], { you: true })
  ] },
  'youtube-video': { name: 'YouTube video', blurb: 'Idea, script, voice, visuals, thumbnail and Shorts.', cat: 'Video', steps: [
    S('Pick the idea', 'Find 10 video ideas in this channel’s niche that are getting views now, and pick the strongest with a reason.', ['any']),
    S('Write the script', 'Write the full script with a hook in the first 10 seconds, chapters and a call to action. Save to 03_research/script.md.', ['write'], { audit: 'ai', you: true }),
    S('Voiceover', 'Record the voiceover from the approved script. Save to 05_assets/voice/.', ['elevenlabs', 'any']),
    S('Visuals & b-roll', 'Make the visuals for each part of the script (images or short clips). Save to 05_assets/visuals/ with a shot list.', ['higgsfield', 'runway', 'openai_img', 'comfy'], { audit: 'ai' }),
    S('Edit plan & thumbnail', 'Write the edit plan (which visual goes where, music, captions) and make 3 thumbnail options. Save to 07_exports/.', ['video', 'openai_img', 'canva'], { you: true }),
    S('Shorts', 'Cut 3 Shorts under 60 seconds from the best moments, with captions. Save to 07_exports/shorts/.', ['video'])
  ] },
  'video-ad': { name: 'AI video ad (15–30 s)', blurb: 'Storyboard, keyframes, animation, music and voice.', cat: 'Video', steps: [
    S('Brief & storyboard', 'Write a 15–30 second ad: the message, 4–6 shots, what’s on screen and what’s said in each. Save to 03_research/storyboard.md.', ['write'], { you: true }),
    S('Keyframes', 'Make one keyframe image per shot, all in the same style. Save to 05_assets/keyframes/.', ['higgsfield', 'openai_img', 'gemini_img'], { audit: 'ai' }),
    S('Animate the shots', 'Turn each keyframe into a short clip. Save to 05_assets/clips/.', ['higgsfield', 'runway'], { effort: 'best', audit: 'ai' }),
    S('Voice & music', 'Make the voiceover and pick music that fits. Save to 05_assets/audio/.', ['elevenlabs', 'any']),
    S('Put it together', 'Join the clips with the voice and music, add captions and the end card. Save the finished ad to 07_exports/.', ['video'], { you: true })
  ] },
  'product-photos': { name: 'Product photos', blurb: 'Clean cut-outs, lifestyle shots and every store size.', cat: 'Images', steps: [
    S('Clean up the photos', 'Remove the background from each product photo in 04_refs, fix the light and colour. Save to 05_assets/clean/.', ['photo', 'comfy', 'any'], { audit: 'ai' }),
    S('Lifestyle shots', 'Make 3 lifestyle scenes per product that fit the brand. Save to 05_assets/lifestyle/.', ['openai_img', 'gemini_img', 'higgsfield'], { you: true }),
    S('Every size', 'Export each image in the sizes for the stores and socials named in the brief. Save to 07_exports/.', ['video', 'any'])
  ] },
  'picture-book': { name: 'Illustrated picture book', blurb: 'Story, one consistent character, every page illustrated.', cat: 'Images', steps: [
    S('Write the story', 'Write the story in 12–16 short pages for the age in the brief. Save to 03_research/story.md.', ['write'], { you: true }),
    S('Design the characters', 'Design the main characters with a reference sheet so they look the same on every page. Save to 05_assets/characters/.', ['openai_img', 'gemini_img', 'higgsfield'], { audit: 'ai', you: true }),
    S('Illustrate every page', 'Illustrate each page in the same style, matching the reference sheet. Save to 05_assets/pages/.', ['openai_img', 'gemini_img', 'higgsfield', 'comfy'], { audit: 'ai', effort: 'best' }),
    S('Lay out the book', 'Put the text and pictures together as a print-ready PDF. Save to 07_exports/.', ['canva', 'any'], { you: true })
  ] },
  'brand-kit': { name: 'Logo & brand kit', blurb: 'Name ideas, logo options, colours, fonts and templates.', cat: 'Design', steps: [
    S('Brand direction', 'From the brief: 3 brand directions (personality, colours, type feel, references). Save to 03_research/directions.md.', ['write'], { you: true }),
    S('Logo concepts', 'Make 6 logo concepts in the chosen direction, on light and dark backgrounds. Save to 05_assets/logos/.', ['openai_img', 'gemini_img', 'figma', 'canva'], { audit: 'ai', you: true }),
    S('Brand kit', 'Final logo files, colour codes, fonts and a one-page brand guide. Save to 07_exports/brand/.', ['figma', 'canva', 'any']),
    S('Social templates', 'Make post and story templates in the brand. Save to 07_exports/templates/.', ['canva', 'figma', 'openai_img'])
  ] },
  '3d-print': { name: '3D printable model', blurb: 'From an idea or photo to a print-ready STL.', cat: '3D & games', steps: [
    S('Reference image', 'Make a clear reference image of the object from the brief (or use the photo in 04_refs).', ['openai_img', 'gemini_img', 'higgsfield']),
    S('3D model', 'Turn the reference into a 3D model. Save to 06_builds/.', ['tripo', 'blender'], { audit: 'ai', you: true }),
    S('Make it printable', 'Make the model watertight, a solid size for printing (size in the brief), with no thin walls under 1.2 mm. Export an STL to 07_exports/.', ['blender'], { effort: 'best', audit: 'ai' })
  ] },
  'podcast-clips': { name: 'Podcast or stream clips', blurb: 'Find the best moments and cut captioned clips.', cat: 'Video', steps: [
    S('Find the best moments', 'From the recording or transcript in 04_refs, find the 8 best moments for short clips, with start and end times. Save to 03_research/moments.md.', ['any'], { you: true }),
    S('Cut the clips', 'Cut each moment as a vertical 9:16 clip. Save to 07_exports/clips/.', ['video']),
    S('Captions & titles', 'Add burned-in captions and write a title and description for each clip.', ['video', 'write'], { audit: 'ai' })
  ] },
  'music-video': { name: 'Music video', blurb: 'Visual concept, scenes and an edit to the beat.', cat: 'Video', steps: [
    S('Visual concept', 'Listen to the song notes in 04_refs and write a visual concept with a scene list timed to the song. Save to 03_research/concept.md.', ['write'], { you: true }),
    S('Scenes', 'Make each scene as a short clip in one consistent style. Save to 05_assets/scenes/.', ['higgsfield', 'runway', 'comfy'], { audit: 'ai', effort: 'best' }),
    S('Edit to the beat', 'Cut the scenes to the beat of the song and export the music video. Save to 07_exports/.', ['video'], { you: true })
  ] }
};

const EFFORT = { quick: 'Quick: one good version, fast. Don’t over-polish.', balanced: 'Balanced: good quality; fix anything obviously off before handing off.', best: 'Best: take your time. Make 2–3 versions, compare them against the brief, and keep the strongest. Check your own work carefully.' };

// Which tools are ready on this computer right now.
export function toolStatus(userId) {
  const added = new Set(); try { for (const c of connections.view().presets) if (c.added) added.add(c.key); } catch {}
  let pw = []; try { pw = powers.status(userId); } catch {}
  const powerOn = (id) => pw.some((x) => x.id === id && x.on);
  const out = {};
  for (const [k, t] of Object.entries(TOOLS)) out[k] = { name: t.name, ready: !!(t.local || (t.conn && added.has(t.conn)) || (t.power && powerOn(t.power))), how: t.conn || t.install ? 'Connect it in Studio › Studio connectors' : t.power ? 'Needs an OpenAI or Google key (Settings › Engines)' : '' };
  return out;
}

export function list(userId) {
  const av = engines.available(userId).map((e) => ({ id: e.id, name: e.name, agent: engines.isAgent(e.id) }));
  return { flows: Object.entries(FLOWS).map(([key, f]) => ({ key, ...f })), tools: toolStatus(userId), engines: av };
}

// Make the workflow: a new project in Milo folder › Projects (or added to the end of a project you pick).
export function create(userId, b) {
  const f = FLOWS[b.key]; if (!f) return { error: 'Pick a workflow.' };
  const av = engines.available(userId); if (!av.length) return { error: 'Connect an AI first (Settings › Engines).' };
  const best = (av.find((e) => engines.isAgent(e.id)) || av[0]).id;
  let p = b.attachTo ? projects.get(userId, String(b.attachTo)) : null;
  if (!p) {
    const parent = home.dir(userId, 'Projects') || (store.get().folders.find((x) => x.userId === userId && x.access === 'rw') || {}).path;
    if (!parent) return { error: 'Set up your Milo folder first.' };
    fs.mkdirSync(parent, { recursive: true });
    const r = projects.create(userId, String(b.name || f.name).slice(0, 60), parent); if (r.error) return r; p = r.project;
    try { fs.writeFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), `# ${p.name}\n\n## Goal\n${String(b.brief || f.blurb).slice(0, 4000)}\n\n## Workflow\n${f.name}: ${f.steps.map((s) => s.t).join(' → ')}\n`); } catch {}
  } else if (b.brief) { try { fs.appendFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), `\n\n## ${f.name}\n${String(b.brief).slice(0, 4000)}\n`); } catch {} }
  // attach after whatever the project ends with now
  const ends = p.tasks.filter((t) => !p.tasks.some((x) => (x.dependsOn || []).includes(t.id))).map((t) => t.id);
  const baseY = p.tasks.reduce((m, t) => Math.max(m, (t.y || 0) + 170), 0);
  let prev = ends; let col = 0; const made = [];
  f.steps.forEach((st, i) => {
    const pick = (Array.isArray(b.steps) && b.steps[i]) || {};
    const tool = TOOLS[pick.tool] ? pick.tool : st.tools[0]; const T = TOOLS[tool];
    const engine = pick.engine && engines.valid(pick.engine, userId) ? pick.engine : best;
    const effort = EFFORT[pick.effort] ? pick.effort : st.effort;
    const audit = ['ai', 'you', 'both', ''].includes(pick.audit) ? pick.audit : (st.audit && st.you ? 'both' : st.audit || (st.you ? 'you' : ''));
    const goal = `${st.goal}\n\nTool: ${tool === 'any' || tool === 'write' ? 'use whatever works best.' : `use ${T.hint || T.name} for this step. If it isn’t available, say so in your handoff and do the closest thing you can.`}\nEffort: ${EFFORT[effort]}`;
    const r = projects.addTask(userId, p.id, { title: st.t, goal, engine, icon: '', kind: 'task', effort, dependsOn: prev, review: audit === 'ai' || audit === 'both' ? { on: true, rounds: effort === 'best' ? 3 : 2 } : null, x: 40 + col * 290, y: baseY + 40 });
    if (r.error) return; col++; prev = [r.task.id]; made.push(r.task.id);
    if (audit === 'you' || audit === 'both') { const a = projects.addTask(userId, p.id, { title: `You check: ${st.t.toLowerCase()}`, kind: 'approve', dependsOn: prev, x: 40 + col * 290, y: baseY + 40 }); if (!a.error) { col++; prev = [a.task.id]; made.push(a.task.id); } }
  });
  store.save();
  return { ok: true, id: p.id, steps: made.length, attached: !!b.attachTo };
}
