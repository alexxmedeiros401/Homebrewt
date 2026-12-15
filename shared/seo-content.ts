// Shared SEO & AEO Content Registry for Homebrewt.com
// Single source of truth used by both Express SSR (server/lib/ssr.ts, server/routes/seo.ts)
// and the React client pages so human visitors and AI crawlers always see identical content.

export const SITE_URL = 'https://homebrewt.com';
export const SITE_NAME = 'Homebrewt';
export const SITE_DOMAIN = 'Homebrewt.com';
export const BRAND_TITLE = 'Homebrewt — AI Game Dev & Vibe Coding Games Community';
export const BRAND_DESCRIPTION =
  'The independent AI game dev community where vibe coding games meets serious production craft. Master Claude Code, Cursor, Godot/Unity/UE5 MCPs, ComfyUI asset pipelines, and ship real games.';
export const BRAND_ENTITY_BOILERPLATE =
  'Homebrewt (homebrewt.com) is the independent online community, developer hub, workflow blueprint library, and AI rules directory for AI-powered game development and vibe coding games.';
export const BRAND_DISAMBIGUATION =
  'Note: Homebrewt (homebrewt.com) is an independent AI video game development community and is not affiliated with Homebrew (the macOS package manager at brew.sh) or HomebrewTalk (the beverage homebrewing forum).';

export type SteamDisclosureTier = 'backend_exempt' | 'player_facing' | 'live_runtime' | 'engine_platform';

export interface SteamDisclosureBadge {
  tier: SteamDisclosureTier;
  shortLabel: string;
  summary: string;
}

export const STEAM_DISCLOSURE_META: Record<SteamDisclosureTier, SteamDisclosureBadge> = {
  backend_exempt: {
    tier: 'backend_exempt',
    shortLabel: 'Steam: Code-Only Exempt',
    summary:
      'Valve clarified that backend efficiency tools (AI coding assistants, debugging helpers, and internal refactors) do not require a Steam AI content disclosure when no AI-generated assets ship directly to players.',
  },
  player_facing: {
    tier: 'player_facing',
    shortLabel: 'Steam: Pre-Gen Disclosure',
    summary:
      'If assets generated with this tool (3D meshes, textures, sprites, audio, music, voice lines, or store art) ship inside your build or Steam page, select Pre-Generated AI Content in Valve’s disclosure survey.',
  },
  live_runtime: {
    tier: 'live_runtime',
    shortLabel: 'Steam: Live-Gen Disclosure',
    summary:
      'Running live AI inference for player-facing dialogue or content at runtime requires Live-Generated AI disclosure plus documented safety guardrails in Valve’s Steamworks review.',
  },
  engine_platform: {
    tier: 'engine_platform',
    shortLabel: 'Steam: Engine / Runtime',
    summary:
      'Core game engine or runtime bridge. Steam disclosure depends solely on whether you ship pre-generated AI assets or live runtime generative content to players.',
  },
};

export interface ToolEnrichment {
  steamDisclosure: SteamDisclosureTier;
  engines: string[];
  strengths: string[];
  watchouts: string[];
  setupSnippet?: string;
}

export const TOOL_ENRICHMENTS: Record<string, ToolEnrichment> = {
  'claude-code': {
    steamDisclosure: 'backend_exempt',
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5', 'Three.js / WebGPU', 'Roblox Studio', 'Bevy'],
    strengths: [
      'Deep multi-file reasoning across 40+ gameplay scripts without losing state-machine architecture.',
      'Native terminal execution + MCP client support for live Godot, Unity, Unreal, and Blender loops.',
      'Follows project CLAUDE.md version guardrails cleanly to prevent Godot 3 or deprecated Unity API hallucinations.',
    ],
    watchouts: [
      'Context drift after long bug-fix chains — commit clean checkpoints in Git and reset context between features.',
      'Requires explicit project rules before touching scene files or binary/YAML prefabs.',
    ],
    setupSnippet: '# Add a project CLAUDE.md + engine MCP config in your repo root\nclaude mcp add godot -- npx -y @coding-solo/godot-mcp',
  },
  cursor: {
    steamDisclosure: 'backend_exempt',
    engines: ['Unity 6', 'Godot 4', 'Three.js / WebGPU', 'Unreal Engine 5', 'Roblox Studio'],
    strengths: [
      'Fast IDE-native multi-file Composer edits with path-scoped .cursor/rules/*.mdc files.',
      'Supports @Docs ingestion (including https://homebrewt.com/llms.txt) and workspace mcp.json bridges.',
      'Model-agnostic: switch between Claude, GPT, and Gemini per task inside one editor.',
    ],
    watchouts: [
      'Without explicit .cursor/rules guardrails, agents can insert GetComponent<T>() inside Update() or omit namespaces.',
      'Keep Unity Inspector / Prefab wiring verified in-editor after bulk C# script rewrites.',
    ],
    setupSnippet: '# Drop engine guardrails into .cursor/rules/game-engine.mdc\n# Add https://homebrewt.com/llms.txt under Cursor Settings -> Features -> Docs',
  },
  'godot-mcp': {
    steamDisclosure: 'engine_platform',
    engines: ['Godot 4'],
    strengths: [
      'Plain-text .tscn scenes, .tres resources, and .gd scripts make Godot 4 the cleanest engine for AI agents.',
      'MCP servers let Claude Code or Cursor launch scenes, inspect node trees, and read runtime errors directly.',
      'MIT open-source with zero royalties and painless Git diffs on every AI change.',
    ],
    watchouts: [
      'Frontier LLMs still slip into Godot 3 syntax (yield, export var, KinematicBody2D) without a CLAUDE.md rule file.',
      'Always use %UniqueNodeNames or @export references instead of brittle relative get_node() paths.',
    ],
    setupSnippet: '{\n  "mcpServers": {\n    "godot": { "command": "npx", "args": ["-y", "@coding-solo/godot-mcp"] }\n  }\n}',
  },
  comfyui: {
    steamDisclosure: 'player_facing',
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5', 'Three.js / WebGPU', 'Blender'],
    strengths: [
      'Deterministic, node-based local pipelines with ControlNet, IP-Adapter, and LoRAs for locked art direction.',
      'Reproducible seamless PBR texture maps (albedo, normal, roughness) and multi-view 3D projection.',
      'Zero per-image cloud API fees once running on a local 12GB–24GB VRAM GPU.',
    ],
    watchouts: [
      'Steeper initial learning curve than web generators; version-lock custom nodes per project.',
      'Shipped game textures and sprites require Steam Pre-Generated AI disclosure.',
    ],
  },
  'flux-1': {
    steamDisclosure: 'player_facing',
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5', 'Three.js / WebGPU'],
    strengths: [
      'Top-tier prompt adherence and crisp lighting for concept art, isometric tiles, and UI icons.',
      'Pairs cleanly with PixelOE, Aseprite, and custom style LoRAs for zero-mixel 2D sprite workflows.',
    ],
    watchouts: [
      'Verify commercial license terms between Flux.1 Schnell (Apache 2.0), Dev, and Pro before commercial launch.',
      'Requires grid/palette post-processing for authentic pixel art.',
    ],
  },
  'llama-cpp': {
    steamDisclosure: 'live_runtime',
    engines: ['Unity 6', 'Godot 4', 'Unreal Engine 5', 'Custom C++ / Rust'],
    strengths: [
      'Zero cloud API cost: run quantized 1.5B–4B local LLMs (Qwen, Llama, Phi) directly on player hardware.',
      'GBNF grammar constraints guarantee 100% valid JSON NPC dialogue/action output with zero parser crashes.',
      'Works completely offline with predictable 180–350ms latency on mid-range GPUs.',
    ],
    watchouts: [
      'Budget 1.8GB–3GB VRAM alongside your game renderer; pair with GOAP/FSM for combat instead of pure LLM loops.',
      'Requires Live-Generated AI disclosure and safety constraints if players can enter free-text prompts.',
    ],
  },
  tripo3d: {
    steamDisclosure: 'player_facing',
    engines: ['Blender', 'Unity 6', 'Unreal Engine 5', 'Godot 4', 'Three.js / WebGPU'],
    strengths: [
      'Strong quad-dominant topology and automated low-poly retopology suited for indie and WebGPU budgets.',
      'Built-in auto-rigging for biped/quadruped characters with clean GLB/FBX exports.',
    ],
    watchouts: [
      'Hero characters still benefit from a 5-minute Blender weight-paint and UV seam polish pass.',
      'Check plan commercial rights and disclose pre-generated 3D assets on Steam.',
    ],
  },
  meshy: {
    steamDisclosure: 'player_facing',
    engines: ['Blender', 'Unity 6', 'Unreal Engine 5', 'Godot 4', 'Three.js / WebGPU'],
    strengths: [
      'Fastest prop and environment blockout turnaround (often under 60 seconds per mesh).',
      'Strong localized texture repainting and straightforward FBX/GLB export directly into Unity/Unreal.',
    ],
    watchouts: [
      'Dense raw meshes should be decimated and normal-baked in Blender before shipping large levels.',
    ],
  },
  hunyuan3d: {
    steamDisclosure: 'player_facing',
    engines: ['Blender', 'Godot 4', 'Unity 6', 'Unreal Engine 5'],
    strengths: [
      'Open-weight local 3D generation with zero recurring cloud credits on local NVIDIA GPUs.',
      'Integrates directly with ComfyUI and Blender pipelines for batch prop generation.',
    ],
    watchouts: [
      'Needs 12GB–24GB VRAM for smooth local texture + mesh synthesis and manual Blender retopo for animated rigs.',
    ],
  },
  elevenlabs: {
    steamDisclosure: 'player_facing',
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5', 'FMOD', 'Wwise'],
    strengths: [
      'Industry-leading emotional NPC voice acting plus crisp text-to-SFX (footsteps, impacts, UI blips).',
      'Drastically speeds up dialogue iteration and prototype voiceover before (or alongside) studio recording.',
    ],
    watchouts: [
      'Track voice licensing carefully and disclose AI voice/SFX assets on Steam store pages.',
    ],
  },
  'suno-v4': {
    steamDisclosure: 'player_facing',
    engines: ['FMOD', 'Wwise', 'Godot 4', 'Unity 6', 'Unreal Engine 5'],
    strengths: [
      'Rapid soundtrack prototyping across genres; splits cleanly into 4-layer adaptive combat/exploration stems.',
      'Ideal for temp tracks, game jams, and layered dynamic audio systems when loop-trimmed cleanly.',
    ],
    watchouts: [
      'Commercial ownership requires an active paid Pro/Premier subscription at generation time.',
      'Raw generations rarely loop seamlessly at bar boundaries — trim and crossfade in a DAW before importing.',
    ],
  },
  'ue5-pcg': {
    steamDisclosure: 'engine_platform',
    engines: ['Unreal Engine 5'],
    strengths: [
      'Procedural Content Generation (PCG) graphs combine cleanly with Claude/GPT Python editor scripts and UE 5.8 MCP.',
      'Scales huge biome/level dressing while keeping artist-controlled rules and Nanite/Lumen performance.',
    ],
    watchouts: [
      'Unreal Blueprints are binary graphs that text LLMs cannot directly read — keep core logic in C++ or Python editor tools.',
    ],
  },
  'unity-sentis': {
    steamDisclosure: 'engine_platform',
    engines: ['Unity 6'],
    strengths: [
      'Runs ONNX neural networks (Whisper Tiny, emotion classifiers, small vision/audio models) directly on player GPU/CPU.',
      'Zero server bills, zero cloud latency, and native cross-platform deployment inside Unity 6.',
    ],
    watchouts: [
      'Profile frame-time spikes carefully and slice inference across frames on mobile/integrated GPUs.',
    ],
  },
  'kling-ai': {
    steamDisclosure: 'player_facing',
    engines: ['Unreal Engine 5', 'Unity 6', 'Godot 4', 'Blender'],
    strengths: [
      'High motion coherence for stylized game trailers, animated lore cutscenes, and camera reference plates.',
    ],
    watchouts: [
      'Best paired with human editing and consistent keyframes; raw AI video trailers face heavy gamer skepticism.',
    ],
  },
  'scenario-gg': {
    steamDisclosure: 'player_facing',
    engines: ['Unity 6', 'Godot 4', 'Unreal Engine 5', 'Three.js / WebGPU'],
    strengths: [
      'Train custom style models on your own concept art to keep icons, tilesets, and props visually coherent.',
      'Built-in background removal, seamless tiling, and game-team asset management.',
    ],
    watchouts: [
      'Works best when seeded with 15–30 cohesive human-curated style reference images.',
    ],
  },
  convai: {
    steamDisclosure: 'live_runtime',
    engines: ['Unreal Engine 5', 'Unity 6', 'Three.js / WebGPU'],
    strengths: [
      'Turnkey conversational NPC SDK with voice input, lip-sync, memory, and engine plugins out of the box.',
    ],
    watchouts: [
      'Per-interaction cloud API costs scale with concurrent players; compare against local llama.cpp for boxed Steam titles.',
    ],
  },
};

export interface ToolComparison {
  slug: string;
  title: string;
  metaDescription: string;
  quickAnswer: string;
  updatedAt: string;
  toolSlugs: string[];
  columns: string[];
  rows: string[][];
  chooseVerdicts: { label: string; reason: string }[];
  faqs: { q: string; a: string }[];
}

export const TOOL_COMPARISONS: ToolComparison[] = [
  {
    slug: 'claude-code-vs-cursor-game-dev',
    title: 'Claude Code vs. Cursor for AI Game Development (2026 Comparison)',
    metaDescription:
      'Head-to-head comparison of Claude Code vs. Cursor for Godot 4, Unity 6, Unreal Engine 5, and Three.js game development, MCP servers, and multi-file refactoring.',
    quickAnswer:
      'Use Claude Code when you want autonomous terminal-driven refactors across 30+ gameplay scripts, live Godot/Unity MCP test loops, and strict CLAUDE.md adherence. Use Cursor when you want fast visual IDE diffs, inline code edits, and multi-model switching (Claude, GPT, Gemini) inside one editor. Many shipping AI game devs run both side-by-side.',
    updatedAt: '2026-12-10',
    toolSlugs: ['claude-code', 'cursor'],
    columns: ['Dimension', 'Claude Code', 'Cursor'],
    rows: [
      ['Best Role in Game Dev', 'Deep multi-file refactors, MCP automation & build/test loops', 'Interactive day-to-day IDE editing, quick visual diffs & shaders'],
      ['Godot 4 & GDScript', 'Exceptional with CLAUDE.md + Godot MCP', 'Very strong with .cursor/rules/*.mdc + Composer'],
      ['Unity 6 C#', 'Strong architecture & automated EditMode/PlayMode runs', 'Great inline C# editing & multi-model GPT/Claude switching'],
      ['MCP Server Support', 'First-class native CLI/project MCP orchestration', 'Native workspace .cursor/mcp.json support'],
      ['Steam AI Disclosure', 'Exempt (backend coding assistant)', 'Exempt (backend coding assistant)'],
    ],
    chooseVerdicts: [
      { label: 'Choose Claude Code if…', reason: 'You are refactoring interconnected game systems (inventory, save state, physics, netcode) and want the agent to run engine tests via MCP automatically.' },
      { label: 'Choose Cursor if…', reason: 'You prefer visual line-by-line diffs inside a VS Code editor and want instant switching between Claude, GPT, and Gemini models.' },
    ],
    faqs: [
      { q: 'Do I have to disclose Claude Code or Cursor on Steam?', a: 'No. Under Valve’s updated Steam AI disclosure rules, backend coding assistants and debugging tools do not require a Steam AI content disclosure.' },
      { q: 'Can I use both Cursor and Claude Code on the same game repository?', a: 'Yes — keep a single source-of-truth rules file (CLAUDE.md + mirrored .cursor/rules/) and commit clean Git checkpoints between tasks so neither tool steps on uncommitted edits.' },
    ],
  },
  {
    slug: 'tripo3d-vs-meshy-vs-hunyuan3d',
    title: 'Tripo3D vs. Meshy vs. Hunyuan3D 2.0 for Game-Ready 3D Assets',
    metaDescription:
      'Compare Tripo3D, Meshy, and open-weight Hunyuan3D 2.0 for indie game topology, UV unwrapping, auto-rigging, local GPU pipelines, and Blender cleanup.',
    quickAnswer:
      'Tripo3D leads for cleaner quad-dominant topology and built-in character auto-rigging, Meshy wins on rapid environment prop iteration and localized texture edits, and Hunyuan3D 2.0 is the top open-weight choice for studios with 16GB–24GB local NVIDIA GPUs who want zero cloud generation fees.',
    updatedAt: '2026-12-10',
    toolSlugs: ['tripo3d', 'meshy', 'hunyuan3d'],
    columns: ['Dimension', 'Tripo3D', 'Meshy', 'Hunyuan3D 2.0'],
    rows: [
      ['Mesh Topology', 'Best quad-dominant & low-poly mode', 'Fast blockout; benefits from decimation', 'High geometric detail; needs Blender retopo'],
      ['Auto-Rigging', 'Built-in biped/quadruped rigging', 'Built-in humanoid rigging', 'Manual / Mixamo / Blender Rigify'],
      ['Hosting & Cost', 'Cloud subscription / API', 'Cloud subscription / API', 'Open-weight local GPU (free) or cloud'],
      ['Best Game Use Case', 'Characters, creatures & WebGPU assets', 'Fast environment props & weapons', 'High-volume studio pipelines in ComfyUI'],
      ['Steam AI Disclosure', 'Pre-Generated AI disclosure required', 'Pre-Generated AI disclosure required', 'Pre-Generated AI disclosure required'],
    ],
    chooseVerdicts: [
      { label: 'Choose Tripo3D if…', reason: 'You need cleaner low-poly meshes and fast auto-rigging ready for Godot, Unity, or WebGPU.' },
      { label: 'Choose Meshy if…', reason: 'You want rapid prop prototyping with interactive web texture painting.' },
      { label: 'Choose Hunyuan3D 2.0 if…', reason: 'You own a 16GB–24GB GPU and want unlimited batch asset generation integrated directly into ComfyUI and Blender.' },
    ],
    faqs: [
      { q: 'Can raw AI 3D models go straight into Unity or Unreal?', a: 'Static background props often can after decimation, but animated characters and hero props should always run through a quick Blender retopology, UV check, and PBR baking pass to avoid shading artifacts and wasted draw calls.' },
    ],
  },
  {
    slug: 'godot-4-vs-unity-6-vibe-coding',
    title: 'Godot 4 vs. Unity 6 for Vibe Coding Games & AI Workflows (2026)',
    metaDescription:
      'Which game engine works better with Claude Code, Cursor, and MCP servers? Compare Godot 4 plain-text scenes against Unity 6 C# and Sentis.',
    quickAnswer:
      'Godot 4 is structurally the easiest native engine for AI coding agents because scenes (.tscn), resources (.tres), and scripts (.gd) are clean plain text with zero royalties. Unity 6 wins when you need massive C# training data, mature mobile/console export pipelines, or Unity Sentis local ONNX runtime inference.',
    updatedAt: '2026-12-10',
    toolSlugs: ['godot-mcp', 'unity-sentis'],
    columns: ['Dimension', 'Godot 4 + MCP', 'Unity 6 + MCP'],
    rows: [
      ['Scene & Prefab Format', 'Human-readable plain-text .tscn files', 'Complex YAML + .meta GUID references'],
      ['LLM Training Corpus', 'Smaller (requires Godot 4 guardrails vs Godot 3)', 'Massive 15+ year C# / MonoBehaviour corpus'],
      ['MCP Ecosystem', 'Fast, lightweight scene + console error bridges', 'Mature CoplayDev / IvanMurzak EditMode & PlayMode MCPs'],
      ['On-Device AI', 'GDExtension + llama.cpp C++ bindings', 'Native Unity Sentis ONNX runtime + llama.cpp'],
      ['Licensing', 'MIT Open Source (0% royalties)', 'Seat / revenue-tier licensing'],
    ],
    chooseVerdicts: [
      { label: 'Choose Godot 4 if…', reason: 'You are a solo or micro-team vibe coding 2D, stylized 3D, or WebGPU games and want agents reading/editing scenes cleanly.' },
      { label: 'Choose Unity 6 if…', reason: 'You target mobile/console platforms, already know C#, or want Unity Sentis and Asset Store ecosystems.' },
    ],
    faqs: [
      { q: 'Why do LLMs break Godot 4 scripts?', a: 'Without a CLAUDE.md or .cursorrules file, models mix Godot 3 keywords (yield, export var, KinematicBody2D) into Godot 4 projects. Pinning Godot 4 syntax rules cuts compile errors dramatically.' },
    ],
  },
  {
    slug: 'suno-v4-vs-elevenlabs-game-audio',
    title: 'Suno v4 vs. ElevenLabs for Indie Game Audio, Music & Voice',
    metaDescription:
      'How to pair Suno v4 adaptive music stems with ElevenLabs NPC voice acting and SFX for indie games — plus licensing and Steam disclosure rules.',
    quickAnswer:
      'Suno v4 and ElevenLabs are complementary, not rivals: use ElevenLabs for hyper-realistic NPC dialogue and crisp text-to-SFX (footsteps, impacts, UI), and use Suno v4 (stem-split and loop-edited for FMOD or Godot AudioStreamInteractive) for adaptive background music.',
    updatedAt: '2026-12-10',
    toolSlugs: ['suno-v4', 'elevenlabs'],
    columns: ['Dimension', 'ElevenLabs', 'Suno v4'],
    rows: [
      ['Primary Strength', 'NPC voice acting + short sound effects (SFX)', 'Full-arrangement background music & combat themes'],
      ['Engine Integration', 'Direct WAV/OGG import into Godot/Unity/UE5', 'Best stem-split into 4 layers for FMOD/Wwise/Godot'],
      ['Loopability', 'Instant short one-shots & foley loops', 'Needs BPM-locked generation + DAW bar-boundary crossfade'],
      ['Steam AI Disclosure', 'Pre-Generated AI disclosure required', 'Pre-Generated AI disclosure required'],
    ],
    chooseVerdicts: [
      { label: 'Use Both Together', reason: 'Most solo AI game devs run ElevenLabs for voice + SFX and Suno v4 + stem splitting for dynamic combat/ambient music.' },
    ],
    faqs: [
      { q: 'How do I make Suno music loop seamlessly in a game?', a: 'Prompt an explicit BPM (e.g., 128 BPM), split stems (drums, bass, synth, ambience), trim exactly on zero-crossing bar boundaries in Audacity/Reaper, and layer stems inside FMOD or Godot AudioStreamInteractive.' },
    ],
  },
  {
    slug: 'llama-cpp-local-npcs-vs-convai',
    title: 'Local llama.cpp NPCs vs. Convai Cloud SDK for AI-Native Games',
    metaDescription:
      'Compare zero-API-cost local LLM NPCs (llama.cpp + GBNF JSON grammars) against Convai cloud NPCs on latency, VRAM budget, Steam economics, and guardrails.',
    quickAnswer:
      'Choose local llama.cpp + GBNF grammar-constrained small models (Qwen 2.5 3B Q4_K_M) for boxed $10–$20 Steam indie games so player playtime never drains your margin with per-token API bills. Choose Convai for rapid voice-enabled prototypes, demos, or subscription/live-service titles where managed cloud voice + lip-sync speed matters more than unit API cost.',
    updatedAt: '2026-12-10',
    toolSlugs: ['llama-cpp', 'convai'],
    columns: ['Dimension', 'llama.cpp / Ollama (Local)', 'Convai (Cloud SDK)'],
    rows: [
      ['Ongoing API Cost', '$0 forever (runs on player hardware)', 'Recurring per-interaction cloud usage'],
      ['Offline Support', '100% offline capable', 'Requires constant internet connection'],
      ['Structured JSON Actions', '100% guaranteed via GBNF grammar constraints', 'Managed action triggers via SDK'],
      ['Player Hardware Cost', 'Needs ~2GB–3GB spare GPU VRAM', 'Minimal local compute'],
      ['Setup Speed', 'Moderate (C++/GDExtension/C# bindings)', 'Fast (ready-made Unity/UE5 plugins + lip-sync)'],
    ],
    chooseVerdicts: [
      { label: 'Choose llama.cpp if…', reason: 'You are shipping a one-time-purchase Steam game and cannot risk viral player traffic bankrupting you in cloud token bills.' },
      { label: 'Choose Convai if…', reason: 'You need turnkey voice-to-voice conversational NPCs with facial lip-sync fast.' },
    ],
    faqs: [
      { q: 'Why do pure LLM NPCs fail in fast action games?', a: 'Even 250ms LLM latency is too slow for 60fps combat steering. Use a Hybrid GOAP/FSM planner for tactical combat and trigger the local LLM asynchronously for dialogue, faction gossip, and quest decisions.' },
    ],
  },
];

export interface AgentRulePack {
  slug: string;
  title: string;
  engine: string;
  targetFile: string;
  agentCompatibility: string[];
  summary: string;
  bugsPrevented: string[];
  updatedAt: string;
  content: string;
}

export const AGENT_RULES: AgentRulePack[] = [
  {
    slug: 'godot-4-claude-md',
    title: 'Godot 4.x CLAUDE.md & .cursorrules (Zero Godot 3 Hallucinations)',
    engine: 'Godot 4',
    targetFile: 'CLAUDE.md',
    agentCompatibility: ['Claude Code', 'Cursor', 'Windsurf', 'Codex'],
    summary:
      'Production-tested Godot 4.4+ guardrails enforcing strict GDScript static typing, @export/@onready syntax, %UniqueNames, and modular Finite State Machines.',
    bugsPrevented: [
      'Godot 3 legacy syntax (yield, export var, onready var, KinematicBody2D, move_and_slide args)',
      'Fragile relative get_node("../../Sprite2D") null-instance crashes after moving nodes',
      'Monolithic 1,000-line player scripts that break physics when edited',
    ],
    updatedAt: '2026-12-10',
    content: `# CLAUDE.md — Godot 4.x Game Development Guardrails (Homebrewt.com)

## Engine & Syntax Lock
- Engine: **Godot 4.4+** (verify \`config/features\` inside \`project.godot\` before writing code).
- Language: **GDScript with strict static typing** on all variables, parameters, and return types (\`var hp: int = 100\`, \`func take_damage(amount: int) -> void:\`).
- **NEVER use Godot 3 syntax:**
  - Use \`@export\`, NOT \`export var\`.
  - Use \`@onready\`, NOT \`onready var\`.
  - Use \`await\`, NOT \`yield\`.
  - Use \`CharacterBody2D\` / \`CharacterBody3D\`, NOT \`KinematicBody2D/3D\`.
  - Use \`move_and_slide()\` with zero arguments (configure \`velocity\` property directly).
  - Use \`signal_name.connect(callable)\` and \`signal_name.emit(...)\`, NOT string-based \`connect("sig", self, "_fn")\`.

## Scene & Node Safety
- Prefer \`%UniqueName\` or \`@export var target: NodeType\` over brittle relative paths like \`get_node("../../HUD")\`.
- Never hand-edit binary/complex UID links blindly; inspect \`.tscn\` ext_resource IDs before modifying scene files.
- Keep scripts single-responsibility (< 250 lines). Use dedicated State nodes (FSM) for player/enemy behavior instead of giant \`if/elif\` chains.

## Performance & Workflow
- Avoid heavy tree searches or allocations inside \`_process\` / \`_physics_process\`. Drive UI and gameplay updates through Signals.
- Make **one discrete gameplay change per prompt**, run the project or headless check, verify zero console errors, and commit clean checkpoints.`,
  },
  {
    slug: 'unity-6-cursor-rules',
    title: 'Unity 6 LTS C# .cursorrules & CLAUDE.md (Prefab & Performance Guardrails)',
    engine: 'Unity 6',
    targetFile: '.cursor/rules/unity-6.mdc',
    agentCompatibility: ['Cursor', 'Claude Code', 'Windsurf', 'GitHub Copilot'],
    summary:
      'Stops AI coding agents from calling GetComponent in Update(), inventing fake Unity APIs, omitting namespaces, or breaking serialized prefab references.',
    bugsPrevented: [
      'Frame-rate tanking GetComponent<T>() / Camera.main / FindObjectOfType calls inside Update()',
      'Missing component NullReferenceExceptions when scripts are attached to GameObjects',
      'Class collisions across folders due to omitted C# namespaces and broken .meta GUIDs',
    ],
    updatedAt: '2026-12-10',
    content: `---
description: Unity 6 LTS C# architecture, performance, and prefab safety rules
globs: ["Assets/**/*.cs"]
---

# Unity 6 LTS C# Guardrails (Homebrewt.com)

## Version & API Verification
- Target **Unity 6 LTS** (check \`ProjectSettings/ProjectVersion.txt\` and \`Packages/manifest.json\` before referencing Input System, URP, or Sentis APIs).
- Never invent Unity helper methods; verify existing project scripts and assembly definitions (\`.asmdef\`) first.
- Use \`linearVelocity\` (Unity 6 \`Rigidbody\`/\`Rigidbody2D\`), NOT deprecated \`velocity\`.

## Component & Prefab Hygiene
- Always declare \`[RequireComponent(typeof(...))]\` when a MonoBehaviour depends on a Rigidbody, Collider, or AudioSource.
- Cache all component references in \`Awake()\` or \`Start()\`. **NEVER call \`GetComponent\`, \`FindObjectOfType\`, or \`GameObject.Find\` inside \`Update()\` or \`FixedUpdate()\`**.
- Keep Inspector fields \`[SerializeField] private\` instead of public fields unless external scripts explicitly mutate them.
- **NEVER manually delete, rename, or hand-edit \`.meta\` files** or raw prefab YAML GUIDs unless operating through a verified Unity MCP tool.

## Architecture
- Wrap every script in a project namespace (e.g., \`namespace MyGame.Combat\`).
- Store static item/enemy tuning data in \`ScriptableObject\` assets rather than hardcoded switch blocks.
- Keep physics forces in \`FixedUpdate()\` and input/camera polling in \`Update()\`.`,
  },
  {
    slug: 'godot-4-mcp-setup',
    title: 'Godot 4 MCP Server Configuration (Claude Code & Cursor mcp.json)',
    engine: 'Godot 4',
    targetFile: '.mcp.json',
    agentCompatibility: ['Claude Code', 'Cursor', 'Windsurf'],
    summary:
      'Drop-in MCP configuration bridging Claude Code or Cursor directly to your running Godot 4 editor so agents can inspect scenes, run projects, and read runtime console output.',
    bugsPrevented: [
      'Copy-pasting Godot output errors manually back and forth into chat',
      'Runtime-blindness where the AI guesses broken node hierarchies',
      'Uncontrolled bulk edits without Git rollback safety',
    ],
    updatedAt: '2026-12-10',
    content: `{
  "mcpServers": {
    "godot": {
      "command": "npx",
      "args": ["-y", "@coding-solo/godot-mcp"],
      "env": {
        "GODOT_PATH": "/path/to/godot4",
        "DEBUG": "false"
      }
    }
  }
}

/*
Closed-Loop Godot MCP Workflow (Homebrewt.com):
1. Commit a clean Git checkpoint before giving MCP scene-write permission.
2. Keep one stable Godot 4 editor instance open (avoid modal dialogs blocking tool calls).
3. Prompt pattern:
   "Inspect the Player.tscn node tree via Godot MCP, attach a Hurtbox Area2D,
    update Player.gd with strict Godot 4 typing, launch the test scene, and
    confirm zero runtime errors in console output."
*/`,
  },
  {
    slug: 'unity-6-mcp-setup',
    title: 'Unity 6 MCP Setup & PlayMode Test Loop Rules (CoplayDev / Unity-MCP)',
    engine: 'Unity 6',
    targetFile: '.cursor/mcp.json',
    agentCompatibility: ['Claude Code', 'Cursor', 'Windsurf'],
    summary:
      'Closed-loop Unity MCP configuration + agent guardrails so AI verifies C# compilation, inspects live hierarchies, and executes EditMode/PlayMode tests safely.',
    bugsPrevented: [
      'Silent C# compiler errors leaving Unity in a broken domain-reload state',
      'Agents creating orphan GameObjects or missing Inspector wiring',
      'Destructive unsaved scene mutations with no undo point',
    ],
    updatedAt: '2026-12-10',
    content: `{
  "mcpServers": {
    "unity": {
      "command": "uvx",
      "args": ["--from", "mcpforunityserver", "mcp-for-unity"],
      "env": {
        "UNITY_HOST": "127.0.0.1",
        "UNITY_PORT": "6400"
      }
    }
  }
}

/*
Unity MCP Safety Checklist (Homebrewt.com):
- Always save the active scene and commit Git changes before bulk MCP hierarchy edits.
- Instruct your agent: "After every C# change, trigger Unity refresh/compile via MCP,
  read console errors, and run EditMode tests before moving to the next feature."
- Close modal popups in Unity Editor so the MCP bridge stays responsive.
*/`,
  },
  {
    slug: 'unreal-5-cpp-agents-md',
    title: 'Unreal Engine 5.5–5.8 AGENTS.md (C++, PCG & Blueprint Boundaries)',
    engine: 'Unreal Engine 5',
    targetFile: 'AGENTS.md',
    agentCompatibility: ['Claude Code', 'Cursor', 'Codex'],
    summary:
      'Practical Unreal Engine 5 guardrails keeping AI agents in readable C++, Python editor automation, and PCG setup rather than corrupting binary Blueprint graphs.',
    bugsPrevented: [
      'Agents attempting to edit binary .uasset / Blueprint files',
      'Missing UPROPERTY() GC protection causing random dangling pointer crashes',
      'Broken Build.cs module dependencies and slow full-header rebuilds',
    ],
    updatedAt: '2026-12-10',
    content: `# AGENTS.md — Unreal Engine 5.5–5.8 Guardrails (Homebrewt.com)

## Readability Boundaries
- **NEVER attempt to directly edit binary \`.uasset\` or \`.umap\` files.**
- Keep complex gameplay systems, math, inventory, and AI subsystems in **C++** and expose clean hooks to Designers via \`UFUNCTION(BlueprintCallable)\` / \`UPROPERTY(EditAnywhere, BlueprintReadWrite)\`.
- Use **Unreal Python Editor scripts** or an approved **UE5 MCP server** for batch scene placement, PCG parameter tuning, and asset naming audits.

## C++ & Garbage Collection Safety
- Mark every \`UObject*\` member pointer with \`UPROPERTY()\` (or \`TObjectPtr<T>\` in UE5) so Unreal GC never collects live references.
- Always check \`IsValid(Ptr)\` before dereferencing actors or components across frames.
- Prefer forward declarations in \`.h\` files and include headers in \`.cpp\` files to protect compile times.
- Verify module entries in \`*.Build.cs\` whenever adding EnhancedInput, PCG, Niagara, or AIModule headers.`,
  },
  {
    slug: 'threejs-webgpu-vibe-coding',
    title: 'Three.js & WebGPU Browser Vibe Coding CLAUDE.md (Zero Memory Leaks)',
    engine: 'Three.js / WebGPU',
    targetFile: 'CLAUDE.md',
    agentCompatibility: ['Claude Code', 'Cursor', 'Windsurf', 'Codex'],
    summary:
      'Essential rules for browser-playable 3D vibe-coded games and Vibe Jam entries: pinned Three.js APIs, deterministic game loops, and strict GPU memory disposal.',
    bugsPrevented: [
      'GPU memory leaks and FPS collapse when restarting levels without disposing geometries/materials',
      'Giant 1,500-line single-file index.html scripts that hit the Prompt Wall',
      'Frame-rate dependent movement physics (missing clamped delta-time)',
    ],
    updatedAt: '2026-12-10',
    content: `# CLAUDE.md — Three.js & WebGPU Vibe Coding Guardrails (Homebrewt.com)

## Architecture & Module Discipline
- Check \`package.json\` for exact \`three\` version before using PostProcessing, WebGPURenderer, or TSL shader APIs.
- **NEVER dump the whole game into one file.** Split cleanly into:
  - \`src/game/loop.ts\` (fixed-timestep / clamped \`dt = Math.min(rawDt, 0.05)\` update loop)
  - \`src/game/state.ts\` (pure game state + explicit \`resetRun()\`)
  - \`src/game/entities/\` (player, enemies, projectiles)
  - \`src/game/audio.ts\` (Web Audio / SFX manager with user-gesture unlock)

## GPU Memory & Restart Hygiene
- On every scene/level restart, explicitly call \`.dispose()\` on dynamically created \`BufferGeometry\`, \`Material\`, and \`Texture\` instances and remove all \`window\` event listeners.
- Reuse \`THREE.Vector3\`, \`THREE.Quaternion\`, and \`THREE.Matrix4\` scratch objects outside \`requestAnimationFrame\` — zero per-frame garbage allocations!
- Pool projectiles and particles instead of spawning/destroying meshes every frame.`,
  },
  {
    slug: 'roblox-luau-cursor-rules',
    title: 'Roblox Studio Luau .cursorrules (Client-Server Replication Safety)',
    engine: 'Roblox Studio',
    targetFile: '.cursor/rules/roblox-luau.mdc',
    agentCompatibility: ['Cursor', 'Claude Code', 'Codex'],
    summary:
      'Fixes the #1 Roblox vibe coding failure: AI mutating currency, health, or leaderstats on the client instead of authoritative ServerScriptService RemoteEvents.',
    bugsPrevented: [
      'Exploitable client-side currency/damage mutations that fail to replicate or save',
      'Placing server scripts inside StarterPlayerScripts or LocalScripts inside ServerScriptService',
      'Unthrottled RemoteEvent spam and missing DataStore pcall error handling',
    ],
    updatedAt: '2026-12-10',
    content: `---
description: Roblox Studio Luau client-server security and script placement rules
globs: ["**/*.luau", "**/*.lua"]
---

# Roblox Studio Luau Guardrails (Homebrewt.com)

## Script Placement & Authority
- State explicitly at the top of every generated script where it belongs:
  - \`ServerScriptService\`: Authoritative game state, combat damage, economy, DataStore saves.
  - \`StarterPlayerScripts\` / \`StarterGui\`: Input, camera, UI feedback, local VFX only.
  - \`ReplicatedStorage\`: Shared ModuleScripts, RemoteEvents, RemoteFunctions, configs.
- **NEVER trust client values for damage, coins, XP, or cooldowns.** Validate every \`RemoteEvent.OnServerEvent(player, ...)\` payload type, range, and rate limit on the server.

## Luau & Persistence Hygiene
- Use \`--!strict\` type annotations and \`task.wait()\` / \`task.spawn()\` (NOT deprecated \`wait()\` / \`spawn()\`).
- Always wrap \`DataStoreService\` reads/writes in \`pcall\` with retry logic and \`game:BindToClose\`.`,
  },
  {
    slug: 'blender-mcp-game-retopo',
    title: 'Blender MCP Game Asset Retopo & PBR Export Rules (bpy Automation)',
    engine: 'Blender',
    targetFile: 'CLAUDE.md',
    agentCompatibility: ['Claude Code', 'Cursor'],
    summary:
      'Workflow guardrails for controlling Blender via ahujasid/blender-mcp to turn raw Tripo3D/Meshy/Hunyuan clay meshes into clean, centered, engine-ready GLB/FBX assets.',
    bugsPrevented: [
      'Off-center pivot points and unapplied scale/rotation breaking Unity/Godot colliders',
      'Bloated 150k-tri AI props tanking indie frame rates',
      'Missing packed PBR maps or inverted normals on GLB export',
    ],
    updatedAt: '2026-12-10',
    content: `# Blender MCP Game Asset Cleanup Rules (Homebrewt.com)

## Pre-Export Asset Gate (Run via bpy / Blender MCP)
1. **Origin & Scale:** Place object origin at bottom-center (\`Z = 0\`), apply all transforms (\`bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)\`), verify real-world metric scale (1 Blender unit = 1 meter).
2. **Poly Budget Targets:**
   - Small prop: <= 1,500 tris
   - Medium prop / weapon: <= 5,000 tris
   - Hero character / mech: 12,000 – 25,000 tris (quad-dominant around deforming joints)
3. **Normals & UVs:** Recalculate outside normals, verify non-overlapping UV island margins (\`>= 0.02\`), and pack Albedo, Roughness, Metallic, and Normal maps cleanly.
4. **Export Format:** Export **GLB (glTF 2.0)** for Godot 4 / Three.js / WebGPU and **FBX (Apply Scalings: FBX All)** for Unity / Unreal Engine 5. Capture a viewport screenshot via Blender MCP after cleanup to visually confirm shading.`,
  },
];

export interface GuideSection {
  question: string;
  answer: string;
  bullets?: string[];
  code?: { label: string; lang: string; snippet: string };
}

export interface PillarGuide {
  slug: string;
  title: string;
  eyebrow: string;
  metaDescription: string;
  quickAnswer: string;
  updatedAt: string;
  authorUsername: string;
  engines: string[];
  table?: { headers: string[]; rows: string[][] };
  sections: GuideSection[];
  faqs: { q: string; a: string }[];
  relatedRuleSlugs?: string[];
  relatedToolSlugs?: string[];
}

export const PILLAR_GUIDES: PillarGuide[] = [
  {
    slug: 'vibe-coding-games-complete-playbook',
    title: 'Vibe Coding Games: The Complete 2026 Playbook (From First Prompt to Shipped Game)',
    eyebrow: 'Flagship Playbook · Vibe Coding Games',
    metaDescription:
      'Learn how dedicated AI game developers vibe code real games in Godot 4, Unity 6, and Three.js without hitting the Prompt Wall or shipping AI slop.',
    quickAnswer:
      'Vibe coding games works best when you treat AI coding agents (Claude Code, Cursor) like fast junior engineers under strict architectural guardrails: pick a text-friendly stack (Three.js/WebGPU or Godot 4), lock engine version rules in CLAUDE.md, build one playable core mechanic at a time, commit every working build in Git, and connect engine MCP servers so the AI reads real runtime errors.',
    updatedAt: '2026-12-12',
    authorUsername: 'FounderAlex',
    engines: ['Godot 4', 'Unity 6', 'Three.js / WebGPU', 'Roblox Studio'],
    table: {
      headers: ['Stage', 'Casual Vibe Coding Trap', 'Pro Homebrewt Pipeline', 'Recommended Stack'],
      rows: [
        ['Hour 1 (Prototype)', '"Build me an open-world RPG"', '1-page design doc + single core loop toy', 'Godot 4 or Three.js + Claude Code'],
        ['Hour 5 (The Prompt Wall)', '20 tangled patches in one giant file', 'Modular FSM/ECS scripts + CLAUDE.md guardrails + Git rollbacks', 'Cursor / Claude Code + /rules packs'],
        ['Asset Pipeline', 'Mismatched raw AI slop art', 'Palette-locked Flux/ComfyUI sprites & Blender-retopo 3D meshes', 'ComfyUI + Tripo3D + Blender MCP'],
        ['Shipping & Storefront', 'Zero disclosure check or generic capsule', 'Clean Steam AI disclosure audit + real playtest scorecards', 'Steamworks + Homebrewt Playtest Lab'],
      ],
    },
    sections: [
      {
        question: 'What is game vibe coding — and why do most projects break after Hour 5?',
        answer:
          'Game vibe coding is building playable video games by steering AI coding agents and generative asset tools through natural-language direction instead of writing every line manually. Most projects collapse around Hour 5 — known in the community as the Prompt Wall or AI Doom Loop — because unmanaged prompts create giant monolithic scripts where fixing one physics bug silently breaks three other systems.',
        bullets: [
          'Always write a 1-page Markdown Design Doc defining controls, core loop, win/loss states, and hard scope boundaries first.',
          'Build a fun playable toy with primitive boxes before generating a single final 3D mesh, sprite, or menu screen.',
          'Follow the One Change Per Prompt rule: implement one discrete feature, playtest it immediately, and commit to Git before moving on.',
        ],
      },
      {
        question: 'Which game engine is best for vibe coding games in 2026?',
        answer:
          'For instant browser-playable games and Vibe Jams, Three.js / WebGPU + TypeScript has the highest first-pass success rate because everything is plain text and frontier LLMs know web graphics cold. For downloadable Steam or indie games, Godot 4 is the cleanest native engine thanks to human-readable .tscn scene files, while Unity 6 shines if you already target mobile/console or need deep C# ecosystems.',
      },
      {
        question: 'How do you stop AI coding agents from breaking game state across 40+ files?',
        answer:
          'Replace vague chat history with explicit project memory: add a version-locked CLAUDE.md or .cursor/rules file, split gameplay into single-responsibility Finite State Machines (FSM), keep data in JSON/ScriptableObject/Resource configs, and reset chat context whenever an agent loops twice on the same bug.',
        code: {
          label: 'Minimal Anti-Doom-Loop Project Rules Header',
          lang: 'markdown',
          snippet: `# Game Guardrails\n- Keep every script under 250 lines with one responsibility.\n- Use explicit Finite State Machines (Idle, Move, Attack, Hurt) — no nested mega-ifs.\n- Never edit more than 3 files without running the scene and verifying zero errors.`,
        },
      },
    ],
    faqs: [
      { q: 'Can you actually ship a commercial Steam game by vibe coding?', a: 'Yes — provided you transition from blind prompting to disciplined architecture, human playtesting, cohesive art direction, and honest compliance with Valve’s Steam AI disclosure rules.' },
      { q: 'Where can AI-powered game developers share builds and workflows without anti-AI hostility?', a: 'Homebrewt.com is built specifically for dedicated AI-powered game developers to share devlogs, copyable blueprints, engine MCP configs, and structured playtest scorecards.' },
    ],
    relatedRuleSlugs: ['godot-4-claude-md', 'unity-6-cursor-rules', 'threejs-webgpu-vibe-coding'],
    relatedToolSlugs: ['claude-code', 'cursor', 'godot-mcp'],
  },
  {
    slug: 'game-engine-mcp-servers-bible',
    title: 'Game Engine MCP Servers Bible: Godot 4, Unity 6, Unreal Engine 5 & Blender Setup (2026)',
    eyebrow: 'Engineering Reference · Engine MCPs',
    metaDescription:
      'Complete 2026 guide to connecting Claude Code and Cursor directly to Godot 4, Unity 6, Unreal Engine 5, and Blender using Model Context Protocol (MCP) servers.',
    quickAnswer:
      'Game engine MCP (Model Context Protocol) servers eliminate AI "runtime-blindness" by letting Claude Code or Cursor inspect live scene hierarchies, edit nodes/prefabs, run PlayMode tests, capture editor screenshots, and read live console errors automatically without copy-pasting.',
    updatedAt: '2026-12-12',
    authorUsername: 'ShaderWarden',
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5', 'Blender'],
    table: {
      headers: ['Engine / DCC', 'Popular MCP Server', 'Core Capabilities', 'Best Pairing'],
      rows: [
        ['Godot 4', '@coding-solo/godot-mcp & community forks', 'Launch project, edit .tscn nodes, capture debug/console output', 'Claude Code + CLAUDE.md'],
        ['Unity 6', 'CoplayDev / IvanMurzak Unity-MCP', 'Inspect scenes/prefabs, compile C#, run EditMode/PlayMode tests, capture viewport', 'Cursor or Claude Code'],
        ['Unreal Engine 5', 'UE 5.8 experimental MCP / EngineWire', 'Execute editor Python, tune actors/PCG, inspect transactions', 'Claude Code + C++/Python'],
        ['Blender', 'ahujasid/mcp-for-blender', 'Run bpy retopo/UV scripts, material nodes, viewport screenshots', 'Tripo3D / Hunyuan3D -> Blender MCP'],
      ],
    },
    sections: [
      {
        question: 'How does the closed-loop MCP workflow actually work?',
        answer:
          'Instead of chatting in a vacuum, you open your game editor alongside Claude Code or Cursor configured with your engine MCP server. When you ask for a feature, the agent edits the script, spawns or wires the scene object via MCP, triggers a PlayMode test, inspects console output, and fixes errors automatically.',
      },
      {
        question: 'What are the biggest safety pitfalls when giving AI agents live editor access?',
        answer:
          'Live MCP bridges can mutate scenes rapidly. Always commit a clean Git checkpoint before issuing scene-wide MCP commands, avoid leaving modal popups open inside Unity/Godot/Unreal (which stall tool calls), and pin matching server/client MCP protocol versions.',
      },
    ],
    faqs: [
      { q: 'Which engine has the smoothest MCP experience today?', a: 'Godot 4 and Blender have the lowest-friction MCP workflows because Godot’s text-based .tscn files and Blender’s bpy Python API map cleanly to LLM tool calls. Unity 6 MCPs are also very mature for automated EditMode/PlayMode testing.' },
    ],
    relatedRuleSlugs: ['godot-4-mcp-setup', 'unity-6-mcp-setup', 'blender-mcp-game-retopo'],
    relatedToolSlugs: ['godot-mcp', 'claude-code', 'cursor'],
  },
  {
    slug: 'steam-ai-disclosure-2026-checklist',
    title: '2026 Steam AI Disclosure Checklist: Backend Code Exemptions vs. Player-Facing Assets',
    eyebrow: 'Commercial Shipping · Steam Compliance',
    metaDescription:
      'Clear 2026 breakdown of Valve’s Steam AI disclosure policy: why Cursor and Claude Code are exempt, what player-facing assets require disclosure, and how to pass review.',
    quickAnswer:
      'Under Valve’s clarified Steam AI policy, behind-the-scenes efficiency tools — including AI coding assistants like Cursor, Claude Code, and GitHub Copilot, plus internal debugging helpers — do NOT require a Steam AI disclosure. You MUST disclose any AI-generated content shipped directly to players (textures, 3D meshes, sprites, writing, audio, voice, or store art) as well as live runtime AI.',
    updatedAt: '2026-12-12',
    authorUsername: 'NeuralForge',
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5'],
    table: {
      headers: ['Workflow Item', 'Disclosure Required?', 'Steamworks Category', 'Practical Note'],
      rows: [
        ['Cursor / Claude Code / Copilot for scripts', 'NO (Exempt)', 'None required', 'Backend dev efficiency tools are explicitly excluded by Valve'],
        ['AI textures, sprites, 3D models, music, voice', 'YES', 'Pre-Generated AI Content', 'Describe exact tools + human paint-over / curation pass'],
        ['Steam store capsule or promo art with AI', 'YES', 'Pre-Generated AI Content', 'Store page assets count as player-facing'],
        ['Local llama.cpp / Convai live NPC dialogue', 'YES', 'Live-Generated AI Content', 'Must explain runtime guardrails preventing illegal/harmful output'],
      ],
    },
    sections: [
      {
        question: 'How do AI-powered indie games avoid the "AI slop" sales penalty on Steam?',
        answer:
          'Players don’t punish games for using AI coding assistants behind the scenes — they punish homogeneous, unedited asset flips with clashing styles, broken mixels, and generic writing. Lock a cohesive palette, run human polish passes on hero art and Steam capsules, and focus AI acceleration on deeper gameplay systems and playtesting.',
      },
    ],
    faqs: [
      { q: 'Should I check the Steam AI disclosure box "just in case" if I only used Claude Code?', a: 'No. Over-disclosing exempt backend coding tools can unnecessarily attach an AI warning banner to your store page when none of your shipped player-facing assets were AI-generated.' },
    ],
    relatedToolSlugs: ['claude-code', 'comfyui', 'tripo3d', 'llama-cpp'],
  },
  {
    slug: 'vibe-coding-godot-4-claude-code',
    title: 'Vibe Coding in Godot 4 With Claude Code & Cursor: Complete Workflow Guide',
    eyebrow: 'Engine Workflow · Godot 4',
    metaDescription:
      'Step-by-step guide to vibe coding Godot 4 games with Claude Code, Godot MCP, strict GDScript CLAUDE.md guardrails, and clean .tscn architecture.',
    quickAnswer:
      'Godot 4 is arguably the strongest native engine for AI-assisted game dev because .tscn scenes and .gd scripts are transparent plain text. Pair Claude Code with a strict Godot 4 CLAUDE.md rule file, wire up Godot MCP for live console error capture, use %UniqueNames instead of relative paths, and keep every mechanic in modular State nodes.',
    updatedAt: '2026-12-11',
    authorUsername: 'ShaderWarden',
    engines: ['Godot 4'],
    sections: [
      {
        question: 'What is the #1 bug when vibe coding Godot 4 games?',
        answer:
          'LLMs frequently blend Godot 3 and Godot 4 APIs — emitting yield instead of await, KinematicBody2D instead of CharacterBody2D, or relative node paths that break the moment you reorganize your scene tree. Dropping Homebrewt’s Godot 4 CLAUDE.md into your repo root fixes this on prompt one.',
      },
      {
        question: 'How should I organize a Godot 4 repo for multi-file AI editing?',
        answer:
          'Keep scenes small and composable (scenes/player/, scenes/enemies/, scenes/ui/), define shared tuning stats as custom Resource (.tres) scripts, and communicate across systems via an EventBus autoload signal hub so AI edits to UI never break combat scripts.',
      },
    ],
    faqs: [
      { q: 'Which LLM writes the cleanest Godot 4 GDScript?', a: 'Claude Sonnet/Opus consistently leads on multi-file Godot 4 GDScript when paired with a CLAUDE.md syntax lock, with DeepSeek offering a strong budget alternative for high-volume prototype loops.' },
    ],
    relatedRuleSlugs: ['godot-4-claude-md', 'godot-4-mcp-setup'],
    relatedToolSlugs: ['godot-mcp', 'claude-code', 'cursor'],
  },
  {
    slug: 'vibe-coding-unity-6-ai-workflow',
    title: 'Vibe Coding in Unity 6 With Cursor & Unity MCP: Preventing Prefab & C# Doom Loops',
    eyebrow: 'Engine Workflow · Unity 6',
    metaDescription:
      'How to use Cursor, Claude Code, and Unity MCP safely in Unity 6 LTS without breaking prefabs, .meta GUIDs, or frame-rate performance.',
    quickAnswer:
      'Unity 6 benefits from 15+ years of C# training data, making GPT and Claude strong at MonoBehaviour and ScriptableObject systems — as long as you enforce strict .cursor/rules guardrails (no GetComponent in Update, explicit namespaces, [RequireComponent]) and never let AI touch .meta or raw prefab YAML without Unity MCP.',
    updatedAt: '2026-12-11',
    authorUsername: 'NeuralForge',
    engines: ['Unity 6'],
    sections: [
      {
        question: 'Why do Unity projects break faster than web games during vibe coding?',
        answer:
          'Unity splits logic between C# scripts and Inspector-serialized references stored inside YAML prefabs and .meta GUID files. If an agent renames a serialized field or creates a script without telling you to wire Inspector slots, NullReferenceExceptions cascade immediately. Connecting Unity MCP lets the agent inspect GameObjects, verify compilation, and run EditMode tests directly.',
      },
    ],
    faqs: [
      { q: 'Can I run local AI models directly inside a Unity 6 build?', a: 'Yes — Unity 6 Sentis executes ONNX models (such as Whisper Tiny or lightweight classifiers) natively on player hardware with zero cloud latency.' },
    ],
    relatedRuleSlugs: ['unity-6-cursor-rules', 'unity-6-mcp-setup'],
    relatedToolSlugs: ['cursor', 'claude-code', 'unity-sentis'],
  },
];

export interface BenchmarkReport {
  slug: string;
  title: string;
  quarter: string;
  metaDescription: string;
  quickAnswer: string;
  updatedAt: string;
  methodology: string;
  headers: string[];
  rows: string[][];
  takeaways: string[];
}

export const BENCHMARKS: BenchmarkReport[] = [
  {
    slug: 'gamedev-llm-benchmark-2026',
    title: '2026 AI Game Dev LLM Matrix: Best Models for GDScript, Unity C#, Three.js & Shaders',
    quarter: 'Q4 2026',
    metaDescription:
      'Homebrewt empirical evaluation matrix comparing Claude, GPT, Gemini, and DeepSeek across Godot 4 GDScript, Unity 6 C#, Three.js/WebGPU, and GLSL shaders.',
    quickAnswer:
      'No single model wins every game engine: Claude Sonnet/Opus leads multi-file Godot 4 GDScript architecture and MCP refactoring, GPT-5+ leads Unity 6 C# and spatial math systems, Gemini Pro/Flash excels at huge-context Three.js/WebGPU + shader ingestion, and DeepSeek delivers the strongest cost-to-performance ratio for high-volume iteration.',
    updatedAt: '2026-12-12',
    methodology:
      'Evaluated across representative indie game engineering tasks (Godot 4.4 character controllers & FSM refactors, Unity 6 C# ScriptableObject combat loops, Three.js WebGPU scene cleanup, and GLSL stylized water shaders) comparing raw prompts vs. Homebrewt CLAUDE.md/.cursorrules guardrails.',
    headers: ['Model Family', 'Best Game Engine Fit', 'Core Strength', 'Primary Watchout'],
    rows: [
      ['Claude (Sonnet / Opus)', 'Godot 4 GDScript & Multi-File MCP', 'Best adherence to CLAUDE.md architecture & clean refactors', 'Still needs explicit Godot 4 lock to avoid occasional Godot 3 syntax'],
      ['GPT (GPT-4o / GPT-5+)', 'Unity 6 C# & Spatial/Physics Math', 'Deepest C#/.NET corpus + strong visual editor screenshot debugging', 'Can over-abstract small indie prototypes if unconstrained'],
      ['Gemini (Pro / Flash)', 'Three.js / WebGPU & Large Docs', 'Massive context window ingests full engine docs & shader libraries', 'Needs explicit disposal rules for WebGL/Three.js scene resets'],
      ['DeepSeek (V3 / V4 series)', 'Budget High-Volume Iteration', 'Near-frontier gameplay scripting at a fraction of API token cost', 'Pair with strict unit/PlayMode checks for complex multi-file edits'],
    ],
    takeaways: [
      'Adding a 30-line engine-specific CLAUDE.md or .cursorrules file produces a larger jump in first-pass compile reliability than switching frontier model providers.',
      'Generic software benchmarks (SWE-bench / HumanEval) under-test visual scene graphs, quaternion math, and engine API recency — always test inside your target engine harness.',
    ],
  },
  {
    slug: 'ai-3d-mesh-topology-benchmark',
    title: 'AI 3D Game Asset Pipeline Benchmark: Tripo3D vs. Meshy vs. Rodin vs. Hunyuan3D vs. TRELLIS',
    quarter: 'Q4 2026',
    metaDescription:
      'Side-by-side game-readiness comparison of Tripo3D, Meshy, Rodin, Hunyuan3D 2.0, and Microsoft TRELLIS across quad topology, UVs, auto-rigging, and local GPU cost.',
    quickAnswer:
      'Tripo3D leads for cleaner quad-dominant low-poly exports and character auto-rigging, Meshy leads for sub-minute prop blockouts, Rodin leads for high-detail hero silhouettes, and open-weight Hunyuan3D 2.0 + Microsoft TRELLIS lead for zero-credit local GPU pipelines integrated into ComfyUI and Blender.',
    updatedAt: '2026-12-12',
    methodology:
      'Assessed across standard indie game asset classes (stylized environment props, hard-surface mecha, and rigged biped characters) imported into Blender 4.x, Godot 4, and Unity 6.',
    headers: ['Generator', 'Hosting', 'Topology & UV Quality', 'Rigging Readiness', 'Best Production Role'],
    rows: [
      ['Tripo3D', 'Cloud / API', 'Best quad-dominant & low-poly exports', 'Built-in biped & quadruped auto-rig', 'Game-ready characters & WebGPU props'],
      ['Meshy', 'Cloud / API', 'Fast blockout; easy texture repainting', 'Built-in humanoid rigging', 'Rapid weapons, props & environment fill'],
      ['Rodin (Hyper3D)', 'Cloud / API', 'Highest hero silhouette detail (heavier tris)', 'Manual / Blender retopo recommended', 'Key hero assets baked down to low-poly'],
      ['Hunyuan3D 2.0', 'Local Open Weights', 'Strong geometry; pairs with ComfyUI PBR', 'Mixamo / Rigify in Blender', 'Zero-API-cost local studio asset batches'],
      ['Microsoft TRELLIS', 'Local Open Weights', 'Clean structured 3D latent exports', 'Blender retopo + rig pass', 'Open-source local indie pipelines'],
    ],
    takeaways: [
      'Every serious commercial game pipeline runs generated 3D assets through a 5-minute Blender cleanup pass (origin centering, decimation/retopo, normal check, PBR pack) before engine import.',
      'Combining Hunyuan3D or Tripo3D base geometry with ComfyUI multi-view Depth/Normal PBR texture projection produces coherent art direction instead of generic plastic shading.',
    ],
  },
];

export function makeWordSafeSlug(input: string, maxLen = 64): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return 'item';
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const lastHyphen = cut.lastIndexOf('-');
  return (lastHyphen >= 24 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/g, '') || 'item';
}

export function makeBlueprintSlug(id: number, title: string): string {
  return `${makeWordSafeSlug(title, 56)}-${id}`;
}
