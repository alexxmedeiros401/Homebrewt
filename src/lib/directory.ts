import {
  BadgeCheck, Binary, Blocks, Bone, BookMarked, BookOpen, Bot,
  Box, Boxes, ChartLine, ChartNoAxesCombined, CirclePlay, Cloud, Code2,
  Cog, Compass, Cpu, Dices, Eye, FileText, FolderOpen,
  Gamepad2, Gauge, Gem, Globe, Grid2X2, Headphones, Heart,
  Image, Joystick, Layers, Layers3, LayoutGrid, Mail, MessageSquare,
  Monitor, Music, Orbit, Palette, PanelsTopLeft, PenLine, PenTool,
  Play, Puzzle, Rocket, Search, Settings, Share2, ShoppingBag,
  Smartphone, Sparkles, Star, Store, Sun, Target, Terminal,
  UsersRound, Zap,
  type LucideIcon,
} from 'lucide-react';
import { guideSlug } from '../../shared/discussions';
import { forumMap, platforms } from '../../shared/forum-map';
import { channelBoards, topics } from '../../shared/board-routing';

export { platforms, supportsPlatform } from '../../shared/forum-map';
export { boardById, classify, forumFor, inBoard, topicFor, topics, type Entry, type Board } from '../../shared/board-routing';
export const guidePath = '/t/' + guideSlug;
export const platformIcons = [LayoutGrid, Globe, Smartphone, Monitor, Gamepad2];
export const boardIcons: Record<string, LucideIcon> = {
  BadgeCheck, Binary, Blocks, Bone, BookMarked, BookOpen, Bot,
  Box, Boxes, ChartLine, ChartNoAxesCombined, CirclePlay, Cloud, Code2,
  Cog, Compass, Cpu, Dices, Eye, FileText, FolderOpen,
  Gamepad2, Gauge, Gem, Globe, Grid2X2, Headphones, Heart,
  Image, Joystick, Layers, Layers3, LayoutGrid, Mail, MessageSquare,
  Monitor, Music, Orbit, Palette, PanelsTopLeft, PenLine, PenTool,
  Play, Puzzle, Rocket, Search, Settings, Share2, ShoppingBag,
  Smartphone, Sparkles, Star, Store, Sun, Target, Terminal,
  UsersRound, Zap,
};

export const sections = forumMap.map(section => ({ ...section, icon: boardIcons[section.icon] }));
const channelNames: Record<string, string> = { apple: 'App Store', windows: 'Microsoft Store' };
const aliases: Record<string, string> = {
  unreal: 'UE5 C++ Unreal Engine 5', unity: 'C# Unity 6', godot: 'GDScript', roblox: 'Luau',
  apple: 'Apple iPhone iPad iOS', google: 'Android', steam: 'PC Windows Linux Steam Deck',
  ps: 'Sony PS5 PS4', arcade: 'Homebrewt Arcade', three: 'ThreeJS JavaScript WebGL',
};
export const channels = channelBoards.map(b => ({
  id: b.id === 'money' ? 'price' : b.id,
  type: b.section === 'distribution' ? 'outlets' : b.id === 'gpu' ? 'tools' : 'engine',
  name: channelNames[b.id] || b.name, label: b.name, tint: b.tint, icon: boardIcons[b.icon],
  aliases: aliases[b.id] || b.aliases || '', platforms: b.platforms || platforms,
}));

function scoped(path: string, platform = '', subject = '') {
  const search = new URLSearchParams();
  if (platform) search.set('platform', platform);
  if (subject) search.set('subject', subject);
  return path + (search.size ? '?' + search : '');
}
export const byTopic = (id: string, p = '', subject = '') => scoped('/boards/' + id, p, subject);
export const bySection = (id: string, p = '') => scoped('/boards/category/' + id, p);
export const forumsPath = (p = '', group = '') => scoped('/', p) + '#' + (group ? 'group-' + group : 'forums');
export const hubURL = (id: string, p = '') => id === 'all' ? scoped('/explore/all', p) : byTopic(id === 'price' ? 'money' : id, p);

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
