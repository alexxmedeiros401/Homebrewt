import {
  Gamepad2,
  Terminal,
  CodeXml,
  Box,
  AudioLines,
  Cpu,
  PanelsTopLeft,
  Rocket,
  MessagesSquare,
  Boxes,
  Bot,
  Orbit,
  Blocks,
  Layers3,
  Cog,
  Store,
  Smartphone,
  Play,
  Grid2X2,
  Joystick,
  ChartLine,
  LayoutGrid,
  Globe,
  Monitor,
} from 'lucide-react';
import { guideSlug, type Discussion } from '../../shared/discussions';

export const guidePath = '/t/' + guideSlug;
export const platforms = ['Browser', 'Mobile', 'Computer', 'Console'];
export const platformIcons = [LayoutGrid, Globe, Smartphone, Monitor, Gamepad2];

// One topic routes to one existing forum. Its label is stored alongside the
// other thread tags so no migration, copies or changes to permissions are needed.
export const sections = [
  {
    title: 'Game design',
    description: 'Mechanics, narrative & levels',
    icon: Gamepad2,
    tone: '#f7ad7c',
    boards: [
      { id: 'loop', name: 'Core loops & balance', forum: 'game-design' },
      { id: 'world', name: 'Story & worldbuilding', forum: 'game-design' },
      { id: 'level', name: 'Level design', forum: 'game-design' },
      { id: 'native', name: 'AI-native mechanics', forum: 'game-design' },
      { id: 'ui', name: 'Interface & accessibility', forum: 'game-design' },
      { id: 'plan', name: 'Planning & scope', forum: 'game-design' },
    ],
  },
  {
    title: 'AI coding & tools',
    description: 'Agents, models, prompts & MCP',
    icon: Terminal,
    tone: '#c79cf6',
    boards: [
      { id: 'agents', name: 'Coding assistants', forum: 'ai-coding-agents' },
      { id: 'context', name: 'Context & project rules', forum: 'ai-coding-agents' },
      { id: 'mcp', name: 'Editor agents & MCP', forum: 'ai-coding-agents' },
      { id: 'review', name: 'Code review & tests', forum: 'ai-coding-agents' },
      { id: 'eval', name: 'Model comparisons', forum: 'ai-coding-agents' },
      { id: 'prompt', name: 'Prompt engineering', forum: 'ai-coding-agents' },
      { id: 'batch', name: 'Pipeline automation', forum: 'ai-coding-agents' },
      { id: 'local', name: 'Local tool setup', forum: 'ai-coding-agents' },
    ],
  },
  {
    title: 'Programming & builds',
    description: 'Physics, exports & networking',
    icon: CodeXml,
    tone: '#87c0fb',
    boards: [
      { id: 'setup', name: 'Choosing an engine', forum: 'godot-bevy-web' },
      { id: 'game', name: 'Gameplay scripting', forum: 'godot-bevy-web' },
      { id: 'save', name: 'Save systems & state', forum: 'godot-bevy-web' },
      { id: 'physics', name: 'Physics & controls', forum: 'godot-bevy-web' },
      { id: 'net', name: 'Networking & servers', forum: 'godot-bevy-web' },
      { id: 'perf', name: 'Profiling & optimization', forum: 'godot-bevy-web' },
      { id: 'export', name: 'Builds & ports', forum: 'godot-bevy-web' },
      { id: 'plug', name: 'Engine extensions', forum: 'godot-bevy-web' },
    ],
  },
  {
    title: 'Art & animation',
    description: 'Sprites, 3D, rigs & VFX',
    icon: Box,
    tone: '#ef96c5',
    boards: [
      { id: 'look', name: 'Art direction & consistency', forum: '2d-art-shaders' },
      { id: 'sprite', name: 'Pixel art & sprites', forum: '2d-art-shaders' },
      { id: 'model', name: '3D generation', forum: '3d-generation' },
      { id: 'rig', name: 'Retopology & rigging', forum: '3d-generation' },
      { id: 'surf', name: 'Textures & materials', forum: '3d-generation' },
      { id: 'vfx', name: 'Shaders & effects', forum: '2d-art-shaders' },
      { id: 'motion', name: 'Animation & mocap', forum: 'animation-cinematics' },
      { id: 'scene', name: 'Environments & lighting', forum: '2d-art-shaders' },
      { id: 'cinema', name: 'Cinematics & video', forum: 'animation-cinematics' },
    ],
  },
  {
    title: 'Music, sound & voice',
    description: 'Adaptive scores, SFX & speech',
    icon: AudioLines,
    tone: '#6ed8cb',
    boards: [
      { id: 'music', name: 'Music & stems', forum: 'ai-audio' },
      { id: 'fx', name: 'Sound design', forum: 'ai-audio' },
      { id: 'tts', name: 'Voice generation', forum: 'ai-audio' },
      { id: 'speech', name: 'Speech recognition', forum: 'ai-audio' },
      { id: 'mix', name: 'Interactive audio', forum: 'ai-audio' },
      { id: 'dub', name: 'Dubbing & localization', forum: 'ai-audio' },
    ],
  },
  {
    title: 'In-game AI',
    description: 'NPCs, behavior & live models',
    icon: Cpu,
    tone: '#83c6fa',
    boards: [
      { id: 'memory', name: 'NPC dialogue & memory', forum: 'ingame-ai-npcs' },
      { id: 'behavior', name: 'Behavior & navigation', forum: 'ingame-ai-npcs' },
      { id: 'runtime', name: 'On-device inference', forum: 'ingame-ai-npcs' },
      { id: 'live', name: 'APIs, latency & cost', forum: 'ingame-ai-npcs' },
      { id: 'safe', name: 'Boundaries & fallbacks', forum: 'ingame-ai-npcs' },
      { id: 'train', name: 'Training & simulation', forum: 'ingame-ai-npcs' },
      { id: 'proc', name: 'World generation', forum: 'ingame-ai-npcs' },
    ],
  },
  {
    title: 'Projects & playtests',
    description: 'Devlogs, builds & teams',
    icon: PanelsTopLeft,
    tone: '#c4ed6d',
    boards: [
      { id: 'log', name: 'Project devlogs', forum: 'my-ai-game-journey' },
      { id: 'wip', name: 'Prototype feedback', forum: 'showcase-playtest' },
      { id: 'test', name: 'Playtesting & requests', forum: 'showcase-playtest' },
      { id: 'qa', name: 'Bug testing & QA', forum: 'showcase-playtest' },
      { id: 'show', name: 'Finished games', forum: 'showcase-playtest' },
      { id: 'jam', name: 'Jams & challenges', forum: 'game-jams' },
      { id: 'team', name: 'Team formation', forum: 'game-jams' },
      { id: 'retro', name: 'Postmortems', forum: 'my-ai-game-journey' },
    ],
  },
  {
    title: 'Launch & growth',
    description: 'Stores, pricing & promotion',
    icon: Rocket,
    tone: '#ffd484',
    boards: [
      { id: 'store', name: 'Store pages & wishlists', forum: 'steam-marketing' },
      { id: 'launch', name: 'Demos & festivals', forum: 'steam-marketing' },
      { id: 'press', name: 'Trailers & outreach', forum: 'steam-marketing' },
      { id: 'disclose', name: 'AI disclosure', forum: 'legal-disclosure' },
      { id: 'rights', name: 'Licenses & consent', forum: 'legal-disclosure' },
      { id: 'money', name: 'Pricing & revenue', forum: 'monetization' },
      { id: 'data', name: 'Analytics & retention', forum: 'monetization' },
      { id: 'patch', name: 'Updates & support', forum: 'steam-marketing' },
    ],
  },
  {
    title: 'Community',
    description: 'Welcome, news & forum feedback',
    icon: MessagesSquare,
    tone: '#adb0c1',
    boards: [
      { id: 'notice', name: 'News & rules', forum: 'announcements' },
      { id: 'hello', name: 'Introductions', forum: 'introductions' },
      { id: 'lounge', name: 'Developer lounge', forum: 'lounge' },
      { id: 'feedback', name: 'Forum feedback', forum: 'feedback' },
    ],
  },
];
export const topics = sections.flatMap((section, group) => section.boards.map((b) => ({ ...b, group })));
export const channels = [
  {
    id: 'unity',
    type: 'engine',
    name: 'Unity',
    label: 'Unity',
    icon: Boxes,
    tint: '#e0e3ef',
    aliases: 'C# Unity 6',
    platforms: ['Browser', 'Mobile', 'Computer', 'Console'],
  },
  {
    id: 'godot',
    type: 'engine',
    name: 'Godot',
    label: 'Godot',
    icon: Bot,
    tint: '#79bdff',
    aliases: 'GDScript',
    platforms: ['Browser', 'Mobile', 'Computer', 'Console'],
  },
  {
    id: 'unreal',
    type: 'engine',
    name: 'Unreal Engine',
    label: 'Unreal Engine',
    icon: Orbit,
    tint: '#c0adff',
    aliases: 'UE5 C++ Unreal Engine 5',
    platforms: ['Mobile', 'Computer', 'Console'],
  },
  {
    id: 'roblox',
    type: 'engine',
    name: 'Roblox Studio',
    label: 'Roblox Studio',
    icon: Blocks,
    tint: '#71d4fb',
    aliases: 'Luau',
    platforms: ['Mobile', 'Computer', 'Console'],
  },
  {
    id: 'three',
    type: 'engine',
    name: 'Three.js',
    label: 'Three.js',
    icon: Box,
    tint: '#7be6c4',
    aliases: 'ThreeJS JavaScript WebGL',
    platforms: ['Browser', 'Mobile'],
  },
  {
    id: 'gpu',
    type: 'tools',
    name: 'WebGPU',
    label: 'WebGPU',
    icon: Cpu,
    tint: '#ffb784',
    aliases: 'WGSL browser graphics rendering',
    platforms: ['Browser', 'Mobile'],
  },
  {
    id: 'bevy',
    type: 'engine',
    name: 'Bevy',
    label: 'Bevy',
    icon: Layers3,
    tint: '#cdd2e1',
    aliases: 'Rust',
    platforms: ['Computer'],
  },
  {
    id: 'arcade',
    type: 'outlets',
    name: 'Homebrew Arcade',
    label: 'Homebrew Arcade',
    icon: Gamepad2,
    tint: '#c2f538',
    aliases: 'Homebrewt Arcade',
    platforms: ['Browser', 'Mobile', 'Computer'],
  },
  {
    id: 'steam',
    type: 'outlets',
    name: 'Steam',
    label: 'Steam',
    icon: Cog,
    tint: '#91bcff',
    aliases: 'PC Windows Linux Steam Deck',
    platforms: ['Computer'],
  },
  {
    id: 'itch',
    type: 'outlets',
    name: 'itch.io',
    label: 'itch.io',
    icon: Store,
    tint: '#ff8e88',
    aliases: 'itchio indie',
    platforms: ['Browser', 'Computer'],
  },
  {
    id: 'apple',
    type: 'outlets',
    name: 'App Store',
    label: 'App Store · iOS',
    icon: Smartphone,
    tint: '#9fd8ff',
    aliases: 'Apple iPhone iPad iOS',
    platforms: ['Mobile'],
  },
  {
    id: 'google',
    type: 'outlets',
    name: 'Google Play',
    label: 'Google Play',
    icon: Play,
    tint: '#69d6be',
    aliases: 'Android Google Play Store',
    platforms: ['Mobile'],
  },
  {
    id: 'windows',
    type: 'outlets',
    name: 'Microsoft Store',
    label: 'Microsoft Store · Windows',
    icon: Grid2X2,
    tint: '#89cbff',
    aliases: 'Windows PC',
    platforms: ['Computer'],
  },
  {
    id: 'xbox',
    type: 'outlets',
    name: 'Xbox',
    label: 'Xbox',
    icon: Gamepad2,
    tint: '#b5e984',
    aliases: 'Microsoft Xbox',
    platforms: ['Console'],
  },
  {
    id: 'switch',
    type: 'outlets',
    name: 'Nintendo Switch',
    label: 'Nintendo Switch',
    icon: Joystick,
    tint: '#ff9795',
    aliases: 'Switch Nintendo',
    platforms: ['Console'],
  },
  {
    id: 'ps',
    type: 'outlets',
    name: 'PlayStation',
    label: 'PlayStation',
    icon: Gamepad2,
    tint: '#8daffa',
    aliases: 'PS4 PS5 Sony',
    platforms: ['Console'],
  },
  {
    id: 'price',
    type: 'outlets',
    name: 'Pricing & revenue',
    label: 'Pricing & revenue',
    icon: ChartLine,
    tint: '#ffd37c',
    aliases: 'monetization ads sales in-app purchases IAP business',
    platforms: ['Browser', 'Mobile', 'Computer', 'Console'],
  },
];

const legacy: Record<string, string> = {
  'game-design': 'native',
  'ai-coding-agents': 'agents',
  'unreal-engine': 'game',
  unity: 'game',
  'godot-bevy-web': 'export',
  '2d-art-shaders': 'sprite',
  '3d-generation': 'model',
  'animation-cinematics': 'motion',
  'ai-audio': 'music',
  'ingame-ai-npcs': 'behavior',
  'showcase-playtest': 'test',
  'game-jams': 'jam',
  'steam-marketing': 'store',
  'legal-disclosure': 'disclose',
  monetization: 'money',
};

export function forumFor(topic: (typeof topics)[number], engine: string) {
  if (topic.group === 2 && /unity/i.test(engine)) return 'unity';
  if (topic.group === 2 && /unreal/i.test(engine)) return 'unreal-engine';
  return topic.forum;
}

export function topicFor(t: Pick<Discussion, 'forum_slug' | 'tags'>) {
  const original = t.forum_slug;
  const tag = t.tags[0];
  const selected = topics.find(
    (b) =>
      b.name === tag &&
      (b.forum === original || (b.group === 2 && ['unity', 'unreal-engine'].includes(original))),
  );
  const fallback =
    original === 'unity' && t.tags.includes('voice-commands')
      ? 'speech'
      : original === 'unreal-engine' && t.tags.includes('biomes')
        ? 'scene'
        : legacy[original];
  return selected ?? topics.find((b) => b.id === fallback) ?? topics.find((b) => b.forum === original);
}

const keys: Record<string, RegExp> = {
  unity: /\bunity\b/i,
  godot: /\bgodot\b/i,
  unreal: /\b(?:unreal|ue[45])/i,
  roblox: /\broblox\b/i,
  three: /three[. ]?js/i,
  gpu: /webgpu/i,
  bevy: /\bbevy\b/i,
  arcade: /homebrewt? arcade/i,
  steam: /\bsteam\b/i,
  itch: /itch\.io/i,
  apple: /app store/i,
  google: /google play/i,
  windows: /microsoft store/i,
  xbox: /\bxbox\b/i,
  switch: /nintendo switch/i,
  ps: /playstation/i,
  price: /monetiz|pricing|revenue/i,
};
const devices = [
  /browser|webgpu|html5|three[. ]?js|webgl|web game/i,
  /mobile|android|\bios\b|iphone|ipad|app store|google play/i,
  /computer|windows|desktop|\bpc\b|macos|linux|steam|microsoft store/i,
  /console|playstation|xbox|nintendo switch|\bps[45]\b/i,
];
export function classify(t: Discussion) {
  const words = [t.engine, t.title, ...t.tags, ...t.ai_stack].join(' ');
  const selected = platforms.filter((x) => t.tags.includes(x));
  return {
    ...t,
    topic: topicFor(t),
    platforms: selected.length ? selected : platforms.filter((_, i) => devices[i].test(words)),
    channels: channels.filter((c) => keys[c.id].test(words)).map((c) => c.id),
  };
}
export type Entry = ReturnType<typeof classify>;
export const hubURL = (id: string, p = '') => '/explore/' + id + (p ? '?platform=' + p : '');
export const byTopic = (id: string) => '/boards/' + id;
export function suggestTopic(title: string) {
  const rules: [RegExp, string][] = [
    [/save (?:game|file)|save system|loading a save/i, 'save'],
    [/npc|dialogue/i, 'memory'],
    [/multiplayer|netcode/i, 'net'],
    [/optimization|profil|frame time|fps/i, 'perf'],
    [/export|build error|porting|web build/i, 'export'],
    [/physics|jump|collision/i, 'physics'],
    [/playtest/i, 'test'],
    [/devlog/i, 'log'],
    [/sprite|pixel art/i, 'sprite'],
    [/rigging|retopology/i, 'rig'],
    [/steam|store page|wishlist/i, 'store'],
    [/price|revenue|monetiz/i, 'money'],
    [/agent|copilot|codex/i, 'agents'],
    [/shader/i, 'vfx'],
    [/music|soundtrack/i, 'music'],
    [/mocap|animation/i, 'motion'],
    [/choos.*engine|unity or godot/i, 'setup'],
  ];
  const id = rules.find(([re]) => re.test(title))?.[1];
  return topics.find((t) => t.id === id);
}
