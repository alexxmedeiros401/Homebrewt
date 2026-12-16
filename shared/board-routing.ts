import { forumMap, platforms, supportsPlatform } from './forum-map';
import type { Discussion } from './discussions';

export const topics = forumMap.flatMap((category, group) =>
  category.boards.map(board => ({ ...board, group, section: category.id })),
);
export type Board = typeof topics[number];
const byId = new Map(topics.map(b => [b.id, b]));
const renamed = new Map([['prompt', 'context'], ['safe', 'live'], ['price', 'money']]);
export function boardById(id?: string | null) {
  return id ? byId.get(renamed.get(id) || id) : undefined;
}

export function forumFor(board: Board, engine: string) {
  if (board.section === 'programming' && /unity/i.test(engine)) return 'unity';
  if (board.section === 'programming' && /unreal/i.test(engine)) return 'unreal-engine';
  return board.forum;
}

const originalBoards: Record<string, string> = {
  'game-design': 'native', 'ai-coding-agents': 'agents', 'unreal-engine': 'unreal',
  unity: 'unity', 'godot-bevy-web': 'export', '2d-art-shaders': 'sprite', '3d-generation': 'model',
  'animation-cinematics': 'motion', 'ai-audio': 'music', 'ingame-ai-npcs': 'behavior',
  'showcase-playtest': 'test', 'game-jams': 'jam', 'steam-marketing': 'store',
  'legal-disclosure': 'disclose', monetization: 'money', 'my-ai-game-journey': 'log',
};

// The first tag is the explicit board on both the old and new thread composer.
// Older seeded threads predate board tags and keep their original forum as a fallback.
export function topicFor(t: Pick<Discussion, 'forum_slug' | 'tags'>) {
  const forum = t.forum_slug;
  const tag = t.tags[0];
  const selected = topics.find(b =>
    (b.name === tag || b.legacy?.includes(tag)) &&
    (b.forum === forum || ((b.section === 'programming' || b.id === 'setup') && ['unity', 'unreal-engine'].includes(forum))),
  );
  if (selected) return selected;
  if (forum === 'unity' && t.tags.includes('voice-commands')) return boardById('speech');
  if (forum === 'unreal-engine' && t.tags.includes('biomes')) return boardById('scene');
  if (forum === 'animation-cinematics' && t.tags.includes('mocap')) return boardById('mocap');
  if (forum === 'godot-bevy-web' && t.tags.includes('webgpu')) return boardById('gpu');
  return byId.get(originalBoards[forum]) || topics.find(b => b.forum === forum);
}

export const channelBoards = topics.filter(b =>
  b.section === 'distribution' || (b.section === 'engines' && !['setup', 'other-engines'].includes(b.id)),
);
const clues: Record<string, RegExp> = {
  unity: /\bunity\b/i, godot: /\bgodot\b/i, unreal: /\b(?:unreal|ue[45])/i, roblox: /\broblox\b/i,
  three: /three[. ]?js/i, gpu: /webgpu/i, bevy: /\bbevy\b/i, phaser: /\bphaser\b/i,
  gamemaker: /\bgame ?maker\b/i, construct: /\bconstruct ?3\b/i, playcanvas: /\bplaycanvas\b/i,
  defold: /\bdefold\b/i, gdevelop: /\bgdevelop\b/i, babylon: /babylon[. ]?js/i,
  arcade: /homebrewt? arcade/i, steam: /\bsteam\b/i, itch: /itch\.?io/i,
  apple: /\b(?:apple )?app store\b/i, google: /google play/i, windows: /microsoft store/i,
  xbox: /\bxbox\b/i, switch: /nintendo switch/i, ps: /playstation|\bps[45]\b/i,
  money: /monetiz|pricing|revenue/i, epic: /epic games store/i, gog: /\bgog\b/i,
  crazygames: /crazy ?games/i, poki: /\bpoki\b/i,
};

const deviceHints = [
  /\bbrowser\b|html5|webgl|web game|web build/i,
  /\bmobile\b|android|\bios\b|iphone|ipad/i,
  /\bcomputer\b|windows|desktop|\bpc\b|macos|linux/i,
  /\bconsole(?:s)?\b|playstation|xbox|nintendo switch|\bps[45]\b/i,
];

export function classify<T extends Pick<Discussion, 'forum_slug' | 'engine' | 'title' | 'tags' | 'ai_stack'>>(t: T) {
  const topic = topicFor(t);
  const words = [t.engine, t.title, ...t.tags, ...t.ai_stack].join(' ');
  const related = channelBoards.filter(c => c.id === topic?.id || clues[c.id]?.test(words));
  const selected = platforms.filter(p => t.tags.includes(p));
  const subject = topic?.topics.find(s => t.tags.includes(s));
  const allowed = platforms.filter(p => !topic || supportsPlatform(topic, p, subject));
  // A dedicated store takes precedence over general tools (e.g. a Godot game on Steam).
  // Shared discussions without a platform restriction remain available on every platform.
  const stores = related.filter(c => c.section === 'distribution' && c.platforms);
  const engines = related.filter(c => c.section === 'engines');
  // Catalog labels carry their own scope. “Search Console” is an SEO topic.
  const freeText = [t.title, ...t.tags.filter(tag => tag !== subject && tag !== topic?.name)].join(' ');
  const inferred = platforms.filter((_, i) => deviceHints[i].test(freeText));
  const relevant = allowed.filter(p => {
    if (selected.length) return selected.includes(p);
    if (stores.length && !stores.some(c => supportsPlatform(c, p))) return false;
    if (inferred.length && !inferred.includes(p)) return false;
    return !engines.length || engines.some(c => supportsPlatform(c, p));
  });
  return {
    ...t, topic, subject, platforms: relevant,
    channels: related.map(c => c.id === 'money' ? 'price' : c.id),
  };
}
export type Entry = ReturnType<typeof classify<Discussion>>;

export function inBoard(t: Entry, board: Board) {
  return t.topic?.id === board.id || t.channels.includes(board.id === 'money' ? 'price' : board.id);
}
