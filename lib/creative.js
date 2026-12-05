// The creative tools a workflow step can use, and what each effort level means. Shared by Studio workflows
// and every project's task cards.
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

export const EFFORT = { quick: 'Quick: one good version, fast. Don’t over-polish.', balanced: 'Balanced: good quality; fix anything obviously off before handing off.', best: 'Best: take your time. Make 2–3 versions, compare them against the brief, and keep the strongest. Check your own work carefully.' };
