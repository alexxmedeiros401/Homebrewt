// The public directory groups existing forums. Board and topic names are stored as
// thread tags, so reorganizing the index does not move posts or change access rules.
export const platforms = ['Browser', 'Mobile', 'Computer', 'Console'];

export interface BoardDefinition {
  id: string;
  name: string;
  forum: string;
  icon: string;
  tint: string;
  topics: string[];
  platforms?: string[];
  topicPlatforms?: Record<string, string[]>;
  legacy?: string[];
  fullName?: string;
  summary?: string;
  aliases?: string;
}

interface CategoryDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  tone: string;
  pixel: number | string;
  boards: BoardDefinition[];
}

export const forumMap: CategoryDefinition[] = [
  {
    id: "ai-coding", title: "AI Coding Tools",
    description: "Choose a model, give an agent the right context and review the code it writes.",
    icon: "Terminal", tone: "#f9af81", pixel: "code",
    boards: [
      {
        id: "proprietary-llms", name: "Proprietary LLMs", forum: "ai-coding-agents", icon: "Cloud", tint: "#eebc6f",
        topics: ["Anthropic · Claude", "Google · Gemini", "OpenAI · GPT", "xAI · Grok", "Other providers"],
        summary: "Choose a hosted model for code, debugging and game design. Compare how each one handles the same project.",
        aliases: "proprietary language models closed source paid hosted APIs",
      },
      {
        id: "open-llms", name: "Open LLMs", forum: "ai-coding-agents", icon: "Boxes", tint: "#9fd387",
        topics: ["DeepSeek", "Qwen", "Llama", "Mistral", "Gemma", "Phi", "Other open models"],
        fullName: "Open-source & open-weight LLMs",
        summary: "Compare language models for game development, whether you run them locally or use a hosted API.",
        aliases: "open source LLMs open-source models open weights open-weight Deep Seek",
      },
      {
        id: "agents", name: "Agent harnesses", forum: "ai-coding-agents", icon: "Terminal", tint: "#8bb9fc",
        topics: ["Claude Code", "Codex", "Gemini CLI", "OpenCode", "Aider", "Cline"],
        legacy: ["Coding assistants"],
        summary: "Set up the tool that gives a coding agent access to your project, editor and tests.",
        aliases: "coding assistants CLI agents coding harnesses",
      },
      {
        id: "orchestrators", name: "Orchestrators", forum: "ai-coding-agents", icon: "Layers3", tint: "#e897bd",
        topics: ["T3 Code", "Conductor", "Vibe Kanban", "Parallel agents", "Git worktrees", "Task handoffs"],
        fullName: "Agent orchestrators",
        summary: "Coordinate coding agents and harnesses on one game. Split tasks, isolate changes and bring their work back together.",
        aliases: "harness orchestrators harness orchestration multi-agent T3Code",
      },
      {
        id: "editors", name: "AI editors", forum: "ai-coding-agents", icon: "Code2", tint: "#c4c9df",
        topics: ["Cursor", "Windsurf", "VS Code & Copilot", "Zed", "JetBrains", "Antigravity"],
        summary: "Work with AI inside your editor, from inline completions to changes across files.",
        aliases: "IDEs AI code editors coding assistants",
      },
      {
        id: "ai-builders", name: "AI game builders", forum: "ai-coding-agents", icon: "Gamepad2", tint: "#7fdfef",
        topics: ["Rosebud AI", "Replit", "Lovable", "Bolt", "Browser prototypes", "No-code workflows"],
        topicPlatforms: {"Browser prototypes":["Browser"]},
        summary: "Turn a short game idea into a playable first build with a prompt-based game or app builder.",
      },
      {
        id: "context", name: "Prompts & context", forum: "ai-coding-agents", icon: "FileText", tint: "#a8b7ff",
        topics: ["First prompts", "Design briefs", "Project rules", "Context limits", "Agent skills", "Reusable prompts"],
        legacy: ["Context & project rules","Prompt engineering"],
        summary: "Keep the agent focused on your game’s rules, style and current task.",
        aliases: "prompt engineering context project rules agents.md Claude.md",
      },
      {
        id: "mcp", name: "MCP & plugins", forum: "ai-coding-agents", icon: "Puzzle", tint: "#68cbf6",
        topics: ["Engine bridges", "Blender integration", "Tool servers", "Custom tools", "Setup issues", "Permissions"],
        legacy: ["Editor agents & MCP"],
        summary: "Connect your editor, game engine and art tools to coding agents.",
        aliases: "model context protocol editor agents",
      },
      {
        id: "local", name: "Local AI setup", forum: "ai-coding-agents", icon: "Cpu", tint: "#f9af81",
        topics: ["Ollama", "LM Studio", "llama.cpp", "GPU & VRAM", "Quantization", "Local endpoints"],
        legacy: ["Local tool setup"],
        summary: "Run a development assistant on your own hardware and tune it for your project.",
        aliases: "local models local tool setup",
      },
      {
        id: "eval", name: "Model comparisons", forum: "ai-coding-agents", icon: "Gauge", tint: "#bc9ff3",
        topics: ["Code quality", "Game benchmarks", "Context handling", "Latency", "Token cost", "Model routing"],
        summary: "Compare models on the same game task, from a single shader to an engine upgrade.",
      },
      {
        id: "review", name: "Code review & tests", forum: "ai-coding-agents", icon: "BadgeCheck", tint: "#69dac2",
        topics: ["Diff review", "Regression tests", "Test generation", "Bug reproduction", "Refactors", "Undoing changes"],
        summary: "Check what an agent changed before you bring it into your game.",
        aliases: "debugging ai code testing",
      },
      {
        id: "batch", name: "Automation", forum: "ai-coding-agents", icon: "Zap", tint: "#f48d9e",
        topics: ["Agent workflows", "Asset imports", "Build scripts", "CI checks", "Release notes", "Batch jobs"],
        legacy: ["Pipeline automation"],
        summary: "Automate repetitive steps between a working prototype and a tested build.",
        aliases: "pipeline automation",
      },
    ],
  },
  {
    id: "engines", title: "Game Engines & Tools",
    description: "Choose an engine, connect it to your AI tools and get a playable build running.",
    icon: "Boxes", tone: "#a8b7ff", pixel: 1,
    boards: [
      {
        id: "unity", name: "Unity", forum: "unity", icon: "Boxes", tint: "#e0e3ef",
        topics: ["C# & components", "Scenes & prefabs", "URP & HDRP", "Editor scripting", "AI integrations", "Build errors"],
      },
      {
        id: "godot", name: "Godot", forum: "godot-bevy-web", icon: "Bot", tint: "#79bdff",
        topics: ["GDScript", "C# in Godot", "Nodes & scenes", "Resources", "Editor plugins", "Export templates"],
      },
      {
        id: "unreal", name: "Unreal Engine", forum: "unreal-engine", icon: "Orbit", tint: "#c0adff",
        topics: ["Blueprints", "C++ in Unreal", "Materials", "Niagara", "PCG", "Packaging"],
        platforms: ["Mobile","Computer","Console"],
      },
      {
        id: "roblox", name: "Roblox Studio", forum: "godot-bevy-web", icon: "Blocks", tint: "#71d4fb",
        topics: ["Luau", "Studio assistant", "Experiences", "DataStores", "Remote events", "Publishing"],
        platforms: ["Mobile","Computer","Console"],
      },
      {
        id: "three", name: "Three.js", forum: "godot-bevy-web", icon: "Box", tint: "#7be6c4",
        topics: ["Scene setup", "Loaders", "Materials", "WebGL renderer", "WebGPU renderer", "Post-processing"],
        platforms: ["Browser","Mobile","Computer"],
      },
      {
        id: "gpu", name: "WebGPU", forum: "godot-bevy-web", icon: "Cpu", tint: "#ffb784",
        topics: ["WGSL", "Compute shaders", "Render passes", "GPU buffers", "Fallbacks", "Browser support"],
        platforms: ["Browser","Mobile","Computer"],
        topicPlatforms: {"Browser support":["Browser"]},
      },
      {
        id: "bevy", name: "Bevy", forum: "godot-bevy-web", icon: "Layers", tint: "#cdd2e1",
        topics: ["Rust", "ECS", "Schedules", "Assets", "Plugins", "Rendering"],
        platforms: ["Browser","Computer"],
      },
      {
        id: "phaser", name: "Phaser", forum: "godot-bevy-web", icon: "Zap", tint: "#9fd387",
        topics: ["Scenes", "Tilemaps", "Arcade physics", "Tweens", "Touch input", "Canvas & WebGL"],
        platforms: ["Browser","Mobile"],
        topicPlatforms: {"Touch input":["Browser","Mobile"]},
      },
      {
        id: "gamemaker", name: "GameMaker", forum: "godot-bevy-web", icon: "Gem", tint: "#8bb9fc",
        topics: ["GML", "Objects & events", "Rooms", "Sequences", "Extensions", "Targets"],
      },
      {
        id: "construct", name: "Construct 3", forum: "godot-bevy-web", icon: "Puzzle", tint: "#e897bd",
        topics: ["Event sheets", "Behaviors", "Families", "Layouts", "JavaScript", "Publishing presets"],
        platforms: ["Browser","Mobile","Computer"],
      },
      {
        id: "playcanvas", name: "PlayCanvas", forum: "godot-bevy-web", icon: "Layers3", tint: "#c4c9df",
        topics: ["Editor", "Entities", "Scripts", "Lightmaps", "Asset loading", "WebXR"],
        platforms: ["Browser","Mobile"],
      },
      {
        id: "defold", name: "Defold", forum: "godot-bevy-web", icon: "Dices", tint: "#7fdfef",
        topics: ["Lua", "Collections", "Game objects", "Atlases", "Native extensions", "Bundling"],
      },
      {
        id: "gdevelop", name: "GDevelop", forum: "godot-bevy-web", icon: "Code2", tint: "#a8b7ff",
        topics: ["No-code events", "AI-assisted creation", "Behaviors", "Objects", "Extensions", "Exports"],
        platforms: ["Browser","Mobile","Computer"],
      },
      {
        id: "babylon", name: "Babylon.js", forum: "godot-bevy-web", icon: "Boxes", tint: "#68cbf6",
        topics: ["Playground", "Meshes", "Node materials", "Picking", "GUI", "Optimization"],
        platforms: ["Browser","Mobile","Computer"],
      },
      {
        id: "setup", name: "Engine comparisons", forum: "godot-bevy-web", icon: "Gauge", tint: "#f9af81",
        topics: ["First engine", "2D vs. 3D", "Browser performance", "Mobile builds", "Console plans", "Switching engines"],
        topicPlatforms: {"Browser performance":["Browser"],"Mobile builds":["Mobile"],"Console plans":["Console"]},
        legacy: ["Choosing an engine"],
        summary: "Compare engines for the same game, platform and skill level.",
        aliases: "choosing an engine",
      },
      {
        id: "other-engines", name: "Other engines", forum: "godot-bevy-web", icon: "Blocks", tint: "#bc9ff3",
        topics: ["Cocos Creator", "Ren’Py", "RPG Maker", "Panda3D", "Custom engines", "New engines"],
      },
    ],
  },
  {
    id: "game-design", title: "Game Design",
    description: "Decide what the player does, why it feels good and what keeps them playing.",
    icon: "Gamepad2", tone: "#eebc6f", pixel: 0,
    boards: [
      {
        id: "plan", name: "First prototypes", forum: "game-design", icon: "Rocket", tint: "#eebc6f",
        topics: ["Game ideas", "One-room demos", "Scope", "Paper tests", "Vertical slices", "Design documents"],
        legacy: ["Planning & scope"],
        summary: "Define the smallest playable version of your idea and decide what to build first.",
        aliases: "planning scope prototyping GDD",
      },
      {
        id: "loop", name: "Core loop & balance", forum: "game-design", icon: "Orbit", tint: "#9fd387",
        topics: ["Player goals", "Difficulty curves", "Game feel", "Rewards", "Tuning", "Replayability"],
        legacy: ["Core loops & balance"],
        summary: "Test the actions players repeat and the choices that make those actions interesting.",
        aliases: "core loops balance",
      },
      {
        id: "world", name: "Story & worlds", forum: "game-design", icon: "BookOpen", tint: "#8bb9fc",
        topics: ["Worldbuilding", "Characters", "Narrative arcs", "Quest writing", "Dialogue trees", "Lore bibles"],
        legacy: ["Story & worldbuilding"],
        aliases: "story and worldbuilding",
      },
      {
        id: "level", name: "Level design", forum: "game-design", icon: "Grid2X2", tint: "#e897bd",
        topics: ["Blockouts", "Pacing", "Tutorial levels", "Puzzles", "Player guidance", "Encounters"],
      },
      {
        id: "native", name: "AI-first mechanics", forum: "game-design", icon: "Sparkles", tint: "#c4c9df",
        topics: ["Player prompts", "Emergent rules", "Co-creation", "Social deduction", "Game masters", "Player agency"],
        legacy: ["AI-native mechanics"],
        aliases: "AI native mechanics",
      },
      {
        id: "ui", name: "UI & accessibility", forum: "game-design", icon: "PanelsTopLeft", tint: "#7fdfef",
        topics: ["HUDs", "Menus", "Touch layouts", "Controller navigation", "Readability", "Accessibility settings"],
        topicPlatforms: {"Touch layouts":["Browser","Mobile"]},
        legacy: ["Interface & accessibility"],
        aliases: "interface accessibility UX",
      },
      {
        id: "progression", name: "Progression & economy", forum: "game-design", icon: "ChartLine", tint: "#a8b7ff",
        topics: ["Skill trees", "Unlocks", "Crafting", "Currencies", "Drop rates", "Resource sinks"],
      },
      {
        id: "multiplayer-design", name: "Multiplayer design", forum: "game-design", icon: "UsersRound", tint: "#68cbf6",
        topics: ["Co-op roles", "Match formats", "Party games", "Competitive balance", "Social features", "Player incentives"],
      },
    ],
  },
  {
    id: "art", title: "Art & Animation",
    description: "Generate art and motion, clean up the results and get them running in a game.",
    icon: "Palette", tone: "#bc9ff3", pixel: "palette",
    boards: [
      {
        id: "image", name: "Image generation", forum: "2d-art-shaders", icon: "Image", tint: "#e897bd",
        topics: ["Midjourney", "GPT Image", "Nano Banana", "FLUX", "Stable Diffusion", "Ideogram", "Other image models"],
        summary: "Create concepts, references and game art with image models.",
        aliases: "image AI art",
      },
      {
        id: "cinema", name: "Video generation", forum: "animation-cinematics", icon: "CirclePlay", tint: "#c4c9df",
        topics: ["Kling", "Veo", "Sora", "Runway", "Luma", "Wan", "Pika", "Other video models"],
        legacy: ["Cinematics & video"],
        summary: "Turn storyboards or still frames into motion for cutscenes, trailers and animated backgrounds.",
        aliases: "cinematics video image to video",
      },
      {
        id: "model", name: "3D models", forum: "3d-generation", icon: "Box", tint: "#7fdfef",
        topics: ["Tripo", "Hi3D", "Meshy", "Hunyuan3D", "TRELLIS", "Rodin", "Hitem3D", "Other 3D models"],
        legacy: ["3D generation"],
        summary: "Generate characters, props and environments from images or text. Compare topology and textures before cleanup.",
        aliases: "3d generation text to 3d image to mesh models",
      },
      {
        id: "art-tools", name: "Art tools", forum: "2d-art-shaders", icon: "PenTool", tint: "#a8b7ff",
        topics: ["Blender", "Aseprite", "Krita", "Photoshop", "ComfyUI", "Substance 3D", "Blockbench", "ZBrush"],
        summary: "Set up your art software and share workflows that make generated assets easier to edit.",
        aliases: "tools software",
      },
      {
        id: "sprite", name: "Pixel art & sprites", forum: "2d-art-shaders", icon: "Grid2X2", tint: "#68cbf6",
        topics: ["Sprite sheets", "Tile sets", "Palettes", "Directional poses", "Pixel cleanup", "Export settings"],
        summary: "Keep the same shapes and colors across frames, directions and resolutions.",
        aliases: "2D sprites",
      },
      {
        id: "look", name: "Art direction", forum: "2d-art-shaders", icon: "Palette", tint: "#f9af81",
        topics: ["Style guides", "Character consistency", "Concept sheets", "Reference sets", "Color scripts", "Visual critique"],
        legacy: ["Art direction & consistency"],
        summary: "Keep characters, props and environments looking like they belong to the same game.",
        aliases: "art direction and consistency",
      },
      {
        id: "motion", name: "Animation", forum: "animation-cinematics", icon: "Play", tint: "#bc9ff3",
        topics: ["2D animation", "3D animation", "Walk cycles", "Facial animation", "Blending", "Cutscenes"],
        legacy: ["Animation & mocap"],
        summary: "Make characters and objects move naturally in gameplay and cinematics.",
      },
      {
        id: "mocap", name: "Motion capture", forum: "animation-cinematics", icon: "UsersRound", tint: "#69dac2",
        topics: ["Video to motion", "Rokoko", "Move AI", "DeepMotion", "Facial capture", "Retargeting", "Foot sliding"],
        fullName: "Motion capture",
        summary: "Capture movement from a performance, clean up the mocap data and adapt it to a game character’s skeleton.",
        aliases: "mocap mo-cap motion tracking",
      },
      {
        id: "rig", name: "Mesh cleanup & rigs", forum: "3d-generation", icon: "Bone", tint: "#f48d9e",
        topics: ["Retopology", "Rigging", "Skin weights", "UV mapping", "Baking", "LODs", "GLB & FBX"],
        legacy: ["Retopology & rigging"],
        summary: "Turn a generated mesh into a lightweight asset that deforms correctly in the engine.",
        aliases: "retopology rigging game ready 3D",
      },
      {
        id: "surf", name: "Textures & materials", forum: "3d-generation", icon: "Layers", tint: "#eebc6f",
        topics: ["Seamless textures", "PBR maps", "Stylized materials", "Texture atlases", "Decals", "Compression"],
      },
      {
        id: "vfx", name: "Shaders & VFX", forum: "2d-art-shaders", icon: "Sparkles", tint: "#9fd387",
        topics: ["Particles", "Water", "Dissolves", "Outlines", "Lighting effects", "Post-processing"],
        legacy: ["Shaders & effects"],
        aliases: "shaders effects",
      },
      {
        id: "scene", name: "Environments", forum: "2d-art-shaders", icon: "Sun", tint: "#8bb9fc",
        topics: ["Terrain", "Props", "Foliage", "Modular kits", "Skyboxes", "Lighting"],
        legacy: ["Environments & lighting"],
        aliases: "environments lighting",
      },
    ],
  },
  {
    id: "audio", title: "Music, Sound & Voice",
    description: "Find audio resources, direct performances and make sound react to the player.",
    icon: "Music", tone: "#69dac2", pixel: "music",
    boards: [
      {
        id: "free-audio", name: "Free resources", forum: "ai-audio", icon: "FolderOpen", tint: "#a8b7ff",
        topics: ["Freesound", "OpenGameArt", "Kenney", "Pixabay", "Free sample packs", "Free audio tools", "Credits & attribution"],
        summary: "Share audio libraries, samples and tools you can use without paying. Include the source and license with each find.",
        aliases: "free resources assets music audio sounds",
      },
      {
        id: "paid-audio", name: "Paid resources", forum: "ai-audio", icon: "ShoppingBag", tint: "#68cbf6",
        topics: ["ElevenLabs", "Suno", "Udio", "Soundly", "Artlist", "Epidemic Sound", "Paid sound packs"],
        summary: "Compare subscriptions and paid libraries for voice, music and sound effects. Share the results and what they cost.",
        aliases: "premium resources sound AI Eleven Labs",
      },
      {
        id: "music", name: "Music & stems", forum: "ai-audio", icon: "Music", tint: "#f9af81",
        topics: ["Composing", "Music generation", "Loop points", "Stems", "Boss themes", "Mixing & mastering"],
        summary: "Create a soundtrack that loops cleanly and leaves space for gameplay sounds.",
      },
      {
        id: "fx", name: "Sound design", forum: "ai-audio", icon: "Headphones", tint: "#bc9ff3",
        topics: ["Foley", "Ambience", "UI sounds", "Creatures", "Generated SFX", "Spatial audio"],
        summary: "Create effects that tell players what happened and where it happened.",
        aliases: "audio effects sfx",
      },
      {
        id: "tts", name: "Voice generation", forum: "ai-audio", icon: "MessageSquare", tint: "#69dac2",
        topics: ["Casting", "Character voices", "Delivery & emotion", "Pronunciation", "Consent", "Dialogue batches"],
        summary: "Direct believable character performances and keep the same voice across a whole game.",
        aliases: "voice acting text to speech TTS",
      },
      {
        id: "speech", name: "Speech recognition", forum: "ai-audio", icon: "Binary", tint: "#f48d9e",
        topics: ["Voice commands", "Whisper", "Streaming input", "On-device speech", "Accents", "Noisy rooms"],
        summary: "Turn spoken player input into commands or dialogue.",
        aliases: "speech to text STT",
      },
      {
        id: "mix", name: "Interactive audio", forum: "ai-audio", icon: "Gauge", tint: "#eebc6f",
        topics: ["Adaptive music", "FMOD", "Wwise", "Engine mixers", "Transitions", "Audio performance"],
        summary: "Switch music, mix layers and change effects in response to gameplay.",
        aliases: "dynamic music adaptive audio",
      },
      {
        id: "dub", name: "Dubbing & localization", forum: "ai-audio", icon: "Globe", tint: "#9fd387",
        topics: ["Translated lines", "Dubbing", "Lip sync", "Subtitles", "Timing", "Language QA"],
        summary: "Adapt recorded performances and text to another language without losing timing.",
        aliases: "game localization localizing",
      },
    ],
  },
  {
    id: "distribution", title: "Distribution & Monetization",
    description: "Get builds onto storefronts, manage releases and choose how your game earns money.",
    icon: "Rocket", tone: "#68cbf6", pixel: 3,
    boards: [
      {
        id: "arcade", name: "Homebrew Arcade", forum: "steam-marketing", icon: "Gamepad2", tint: "#c2f538",
        topics: ["Getting listed", "Game packages", "Draft builds", "Playtesting", "Launch issues", "Creator earnings"],
        platforms: ["Browser","Mobile","Computer"],
      },
      {
        id: "steam", name: "Steam", forum: "steam-marketing", icon: "Cog", tint: "#91bcff",
        topics: ["Steamworks setup", "Depots & builds", "Playtest branches", "Achievements", "Steam Deck", "Release reviews"],
        platforms: ["Computer"],
      },
      {
        id: "itch", name: "itch.io", forum: "steam-marketing", icon: "Store", tint: "#ff8e88",
        topics: ["Web embeds", "Butler uploads", "Downloads", "Jam submissions", "Bundles", "Donations"],
        platforms: ["Browser","Mobile","Computer"],
        topicPlatforms: {"Web embeds":["Browser"],"Downloads":["Mobile","Computer"]},
      },
      {
        id: "apple", name: "App Store · iOS", forum: "steam-marketing", icon: "Smartphone", tint: "#9fd8ff",
        topics: ["App Store Connect", "TestFlight", "Signing", "App review", "In-app purchases", "Updates"],
        platforms: ["Mobile"],
      },
      {
        id: "google", name: "Google Play", forum: "steam-marketing", icon: "Play", tint: "#69d6be",
        topics: ["Play Console", "Testing tracks", "App bundles", "Billing", "Store review", "Rollouts"],
        platforms: ["Mobile"],
      },
      {
        id: "windows", name: "Microsoft Store · Windows", forum: "steam-marketing", icon: "Grid2X2", tint: "#89cbff",
        topics: ["Partner Center", "MSIX packaging", "Store submission", "Windows builds", "Updates"],
        platforms: ["Computer"],
      },
      {
        id: "xbox", name: "Xbox", forum: "steam-marketing", icon: "Gamepad2", tint: "#b5e984",
        topics: ["Developer access", "Controller support", "Achievements", "Testing", "Publishing"],
        platforms: ["Console"],
      },
      {
        id: "switch", name: "Nintendo Switch", forum: "steam-marketing", icon: "Joystick", tint: "#ff9795",
        topics: ["Developer program", "Handheld mode", "Docked play", "Controller layouts", "eShop launch"],
        platforms: ["Console"],
      },
      {
        id: "ps", name: "PlayStation", forum: "steam-marketing", icon: "Gamepad2", tint: "#8daffa",
        topics: ["Partner program", "DualSense", "Trophies", "Submission", "Store launch"],
        platforms: ["Console"],
      },
      {
        id: "money", name: "Pricing & revenue", forum: "monetization", icon: "ChartLine", tint: "#ffd37c",
        topics: ["Premium pricing", "Free-to-play", "Ads & rewards", "DLC & IAP", "Subscriptions", "Sales & discounts"],
      },
      {
        id: "epic", name: "Epic Games Store", forum: "steam-marketing", icon: "ShoppingBag", tint: "#68cbf6",
        topics: ["Developer portal", "Product setup", "Build delivery", "Achievements", "Launch offers"],
        platforms: ["Computer"],
      },
      {
        id: "gog", name: "GOG", forum: "steam-marketing", icon: "Store", tint: "#f9af81",
        topics: ["Game submission", "Offline installers", "GALAXY", "Updates", "Bundles"],
        platforms: ["Computer"],
      },
      {
        id: "crazygames", name: "CrazyGames", forum: "steam-marketing", icon: "Gamepad2", tint: "#bc9ff3",
        topics: ["Portal submission", "SDK integration", "Loading times", "Ad breaks", "Quality review"],
        platforms: ["Browser"],
      },
      {
        id: "poki", name: "Poki", forum: "steam-marketing", icon: "Cloud", tint: "#69dac2",
        topics: ["Pitching a game", "Web build", "SDK events", "Monetization", "Release support"],
        platforms: ["Browser"],
      },
    ],
  },
  {
    id: "programming", title: "Programming & Builds",
    description: "Solve implementation problems that span engines, from controls and save files to release builds.",
    icon: "Code2", tone: "#9fd387", pixel: 2,
    boards: [
      {
        id: "game", name: "Gameplay scripting", forum: "godot-bevy-web", icon: "Code2", tint: "#e897bd",
        topics: ["Movement", "Camera", "Interaction systems", "Inventory", "Events", "Components"],
      },
      {
        id: "physics", name: "Physics & controls", forum: "godot-bevy-web", icon: "Gamepad2", tint: "#c4c9df",
        topics: ["Collisions", "Character controllers", "Vehicles", "Touch controls", "Input mapping", "Haptics"],
        topicPlatforms: {"Touch controls":["Browser","Mobile"]},
      },
      {
        id: "save", name: "Save systems & state", forum: "godot-bevy-web", icon: "BookMarked", tint: "#7fdfef",
        topics: ["Save formats", "Cloud saves", "Version migration", "Checkpoints", "Conflict resolution", "Game state"],
      },
      {
        id: "net", name: "Networking & servers", forum: "godot-bevy-web", icon: "Globe", tint: "#a8b7ff",
        topics: ["Lobbies", "Matchmaking", "Replication", "Prediction", "Dedicated servers", "Player accounts", "Voice chat"],
        aliases: "multiplayer netcode backend",
      },
      {
        id: "perf", name: "Performance", forum: "godot-bevy-web", icon: "Gauge", tint: "#68cbf6",
        topics: ["CPU profiling", "GPU profiling", "Memory leaks", "Load times", "Frame pacing", "Mobile budgets"],
        topicPlatforms: {"Mobile budgets":["Mobile"]},
        legacy: ["Profiling & optimization"],
        aliases: "profiling optimization FPS",
      },
      {
        id: "export", name: "Builds & ports", forum: "godot-bevy-web", icon: "Blocks", tint: "#f9af81",
        topics: ["Browser builds", "Android builds", "iOS builds", "Windows & Linux", "macOS", "Console ports", "Cross-play"],
        topicPlatforms: {"Browser builds":["Browser"],"Android builds":["Mobile"],"iOS builds":["Mobile"],"Windows & Linux":["Computer"],"macOS":["Computer"],"Console ports":["Console"]},
        aliases: "platform porting deployment",
      },
      {
        id: "plug", name: "Engine extensions", forum: "godot-bevy-web", icon: "Puzzle", tint: "#bc9ff3",
        topics: ["Editor tools", "Custom importers", "Native plugins", "Scripting bridges", "SDKs", "Package management"],
      },
      {
        id: "git", name: "Source control", forum: "godot-bevy-web", icon: "Layers", tint: "#69dac2",
        topics: ["Git basics", "Branches", "Merge conflicts", "Large files", "Team workflows", "Backups"],
        aliases: "version control GitHub git LFS",
      },
    ],
  },
  {
    id: "growth", title: "Launch & Growth",
    description: "Help players discover a game, measure what brought them in and turn interest into play.",
    icon: "ChartLine", tone: "#8bb9fc", pixel: "growth",
    boards: [
      {
        id: "social-media", name: "Social media", forum: "steam-marketing", icon: "Share2", tint: "#a8b7ff",
        topics: ["Instagram", "TikTok", "X", "Facebook", "YouTube", "Rumble", "Snapchat", "Reddit", "Twitch", "Bluesky", "Threads", "LinkedIn"],
        summary: "Pick a platform to compare game clips, devlogs and campaigns. Share what led to wishlists, downloads or plays.",
        aliases: "social networks Twitter reels shorts organic reach",
      },
      {
        id: "seo", name: "Search engines · SEO", forum: "steam-marketing", icon: "Search", tint: "#68cbf6",
        topics: ["Keyword research", "Game websites", "Technical SEO", "Backlinks", "Dev blogs", "Search Console"],
        fullName: "Search engine optimization",
        summary: "Help players find your game through traditional search results, guides and developer websites.",
        aliases: "search engine optimization search engine optimisation",
      },
      {
        id: "aeo", name: "AI search · AEO", forum: "steam-marketing", icon: "Sparkles", tint: "#f9af81",
        topics: ["AI answers", "Citations", "Game FAQs", "Entity consistency", "Discovery tests", "Referral traffic"],
        fullName: "AI engine optimization",
        summary: "See how AI assistants describe and recommend your game. Compare mentions, sources and visits over time.",
        aliases: "AI engine optimization answer engine optimization generative engine optimization GEO LLM SEO",
      },
      {
        id: "aso", name: "App stores · ASO", forum: "steam-marketing", icon: "Smartphone", tint: "#bc9ff3",
        topics: ["Store keywords", "Titles & descriptions", "Icons", "Screenshots", "Localization tests", "Conversion rates"],
        platforms: ["Mobile"],
        fullName: "App store optimization",
        summary: "Improve how players discover and evaluate your mobile game in the App Store and Google Play.",
        aliases: "app store optimization app store optimisation",
      },
      {
        id: "store", name: "Pages & wishlists", forum: "steam-marketing", icon: "Star", tint: "#69dac2",
        topics: ["Store copy", "Capsule art", "Screenshots", "Wishlist conversion", "Playtest signups", "Landing pages"],
        topicPlatforms: {"Capsule art":["Computer"]},
        legacy: ["Store pages & wishlists"],
        summary: "Turn store page visits into wishlists, playtest signups and downloads.",
        aliases: "store pages and wishlists",
      },
      {
        id: "trailers", name: "Trailers & clips", forum: "steam-marketing", icon: "CirclePlay", tint: "#f48d9e",
        topics: ["Opening hooks", "Gameplay capture", "Editing", "Vertical clips", "Trailer critique", "Calls to action"],
        summary: "Edit footage into a trailer or short clip that shows the game quickly.",
        aliases: "trailers and outreach",
      },
      {
        id: "launch", name: "Demos & festivals", forum: "steam-marketing", icon: "Gamepad2", tint: "#eebc6f",
        topics: ["Demo scope", "Next Fest", "Online showcases", "In-person events", "Demo conversion"],
        topicPlatforms: {"Next Fest":["Computer"]},
      },
      {
        id: "press", name: "Press & creators", forum: "steam-marketing", icon: "Mail", tint: "#9fd387",
        topics: ["Press kits", "Creator lists", "Outreach emails", "Review keys", "Streamer builds", "Coverage"],
        legacy: ["Trailers & outreach"],
      },
      {
        id: "acquisition", name: "Paid acquisition", forum: "steam-marketing", icon: "Target", tint: "#8bb9fc",
        topics: ["Ad creatives", "Meta Ads", "Google Ads", "TikTok Ads", "Campaign tests", "Cost per install", "Attribution"],
        topicPlatforms: {"Cost per install":["Mobile","Computer"]},
        summary: "Compare paid campaigns by audience, spend, installs and player quality.",
        aliases: "customer acquisition user acquisition paid ads CPI CAC",
      },
      {
        id: "audience", name: "Audience building", forum: "steam-marketing", icon: "UsersRound", tint: "#e897bd",
        topics: ["Discord", "Newsletters", "Community events", "Moderation", "Ambassadors", "Referral programs"],
      },
      {
        id: "data", name: "Analytics & retention", forum: "monetization", icon: "ChartNoAxesCombined", tint: "#c4c9df",
        topics: ["Event tracking", "Onboarding", "Funnels", "Cohorts", "Churn", "Returning players"],
        aliases: "player retention metrics",
      },
      {
        id: "launch-plans", name: "Launch plans", forum: "steam-marketing", icon: "Rocket", tint: "#7fdfef",
        topics: ["Pre-launch", "Announcement day", "Release week", "Early access", "Relaunches", "Growth experiments"],
        summary: "Plan the announcement and public launch of a new game, a demo or a major update.",
      },
    ],
  },
  {
    id: "studio", title: "Studio & Publishing",
    description: "Plan the work behind a release, fund production and manage the game after launch.",
    icon: "PanelsTopLeft", tone: "#e897bd", pixel: 6,
    boards: [
      {
        id: "funding", name: "Funding", forum: "monetization", icon: "Gem", tint: "#bc9ff3",
        topics: ["Self-funding", "Grants", "Crowdfunding", "Investors", "Publisher advances"],
      },
      {
        id: "publishers", name: "Publishers", forum: "legal-disclosure", icon: "BookOpen", tint: "#69dac2",
        topics: ["Finding a publisher", "Pitch decks", "Demo pitches", "Milestones", "Self-publishing"],
      },
      {
        id: "budgets", name: "Budgets & costs", forum: "monetization", icon: "ChartLine", tint: "#f48d9e",
        topics: ["AI subscriptions", "Asset budgets", "Hosting", "Production costs", "Break-even planning", "Expense tracking"],
      },
      {
        id: "collaboration", name: "Team workflows", forum: "my-ai-game-journey", icon: "UsersRound", tint: "#eebc6f",
        topics: ["Producer tools", "Task tracking", "Art handoffs", "Code ownership", "Remote teams", "Team routines"],
      },
      {
        id: "rights", name: "Licenses & consent", forum: "legal-disclosure", icon: "FileText", tint: "#9fd387",
        topics: ["Asset licenses", "Dataset sources", "Voice permissions", "Credits", "Third-party code", "Rights records"],
      },
      {
        id: "disclose", name: "AI disclosure", forum: "legal-disclosure", icon: "BadgeCheck", tint: "#8bb9fc",
        topics: ["Store questionnaires", "Generated assets", "Runtime AI", "Player notices", "Production records"],
        aliases: "content disclosure AI policy",
      },
      {
        id: "releases", name: "Release planning", forum: "steam-marketing", icon: "BookMarked", tint: "#e897bd",
        topics: ["Versioning", "Release checklist", "Ratings", "Localization schedule", "Platform reviews", "Rollback plans"],
        summary: "Keep a release organized across builds, languages and stores. For the public announcement, use Launch plans.",
      },
      {
        id: "patch", name: "Updates & support", forum: "steam-marketing", icon: "Settings", tint: "#c4c9df",
        topics: ["Patch notes", "Bug reports", "Player support", "Roadmaps", "Live events", "Game retirement"],
      },
      {
        id: "market-research", name: "Market research", forum: "steam-marketing", icon: "Search", tint: "#7fdfef",
        topics: ["Genre demand", "Comparable games", "Audience interviews", "Positioning", "Platform fit", "Market tests"],
        summary: "Find out who would play your game and which other games compete for their time.",
      },
      {
        id: "assets", name: "Asset tracking", forum: "my-ai-game-journey", icon: "FolderOpen", tint: "#a8b7ff",
        topics: ["File naming", "Prompt history", "Source references", "Asset versions", "Review status", "Replacement lists"],
        summary: "Track an asset from the first generated version to the file that ships in the game.",
      },
      {
        id: "localization", name: "Text localization", forum: "my-ai-game-journey", icon: "Globe", tint: "#68cbf6",
        topics: ["String tables", "Term glossaries", "Translation tools", "Font coverage", "Right-to-left text", "Layout tests"],
        summary: "Fit translated menus, item names and story text into the game. Route spoken performances to Dubbing & localization.",
      },
      {
        id: "privacy", name: "Privacy & data", forum: "legal-disclosure", icon: "Eye", tint: "#f9af81",
        topics: ["Player settings", "Analytics choices", "Chat history", "Voice recordings", "Data retention", "Data deletion"],
        summary: "Discuss the player data your game needs, how you explain it and how players manage it.",
      },
    ],
  },
  {
    id: "in-game-ai", title: "In-Game AI",
    description: "Build intelligence that runs while people play, from enemy decisions to dynamic dialogue.",
    icon: "Cpu", tone: "#f48d9e", pixel: "mind",
    boards: [
      {
        id: "dialogue", name: "NPC dialogue", forum: "ingame-ai-npcs", icon: "MessageSquare", tint: "#bc9ff3",
        topics: ["Character prompts", "Branching dialogue", "Lore grounding", "Intent detection", "Companions", "Voice conversations"],
        summary: "Write conversations that fit the character, the setting and the current quest.",
        aliases: "characters generative dialogue",
      },
      {
        id: "memory", name: "NPC memory", forum: "ingame-ai-npcs", icon: "BookMarked", tint: "#69dac2",
        topics: ["Short-term memory", "Long-term memory", "Relationships", "Quest state", "Retrieval", "Save & load"],
        legacy: ["NPC dialogue & memory"],
        summary: "Decide which events a character remembers, how those memories change and when to forget them.",
        aliases: "RAG npc dialogue and memory",
      },
      {
        id: "behavior", name: "Behavior & navigation", forum: "ingame-ai-npcs", icon: "Orbit", tint: "#f48d9e",
        topics: ["Pathfinding", "Nav meshes", "Behavior trees", "State machines", "Utility AI", "Crowds", "Squad tactics"],
        summary: "Make characters choose what to do, where to go and how to work together.",
        aliases: "behavior navigation movement",
      },
      {
        id: "proc", name: "World generation", forum: "ingame-ai-npcs", icon: "Globe", tint: "#eebc6f",
        topics: ["Maps & seeds", "Biomes", "Dungeon layouts", "Procedural levels", "Items & loot", "World continuity"],
        summary: "Build places and objects at runtime while keeping each world playable.",
        aliases: "procedural generation PCG",
      },
      {
        id: "dynamic", name: "Dynamic gameplay", forum: "ingame-ai-npcs", icon: "Dices", tint: "#9fd387",
        topics: ["Adaptive difficulty", "Quest generation", "AI directors", "Live storytelling", "Puzzle generation", "Player modeling"],
        summary: "Let a game react to player decisions without taking control away from the player.",
        aliases: "AI native mechanics",
      },
      {
        id: "train", name: "Training & simulation", forum: "ingame-ai-npcs", icon: "Bot", tint: "#8bb9fc",
        topics: ["Self-play", "Reinforcement learning", "ML-Agents", "Test bots", "Reward design", "Simulation speed"],
        summary: "Train and evaluate game agents in repeatable scenarios.",
      },
      {
        id: "runtime", name: "On-device AI", forum: "ingame-ai-npcs", icon: "Cpu", tint: "#e897bd",
        topics: ["Offline models", "Mobile inference", "Browser inference", "Memory limits", "Frame budgets", "Model compression"],
        topicPlatforms: {"Mobile inference":["Mobile"],"Browser inference":["Browser"]},
        legacy: ["On-device inference"],
        summary: "Fit a runtime model into the hardware the player already has.",
        aliases: "on-device inference local models in game",
      },
      {
        id: "live", name: "APIs & reliability", forum: "ingame-ai-npcs", icon: "Cloud", tint: "#c4c9df",
        topics: ["API integration", "Streaming responses", "Latency & cost", "Caching", "Content boundaries", "Offline fallbacks", "Evaluation"],
        legacy: ["APIs, latency & cost","Boundaries & fallbacks"],
        summary: "Connect your game to a model and handle slow, unexpected or missing responses.",
        aliases: "boundaries and fallbacks APIs latency cost moderation",
      },
    ],
  },
  {
    id: "projects", title: "Projects & Playtests",
    description: "Show a real project, get a build into players’ hands and learn from the results.",
    icon: "Gamepad2", tone: "#c4c9df", pixel: 5,
    boards: [
      {
        id: "log", name: "Project devlogs", forum: "my-ai-game-journey", icon: "PenLine", tint: "#eebc6f",
        topics: ["First builds", "Weekly progress", "Technical breakdowns", "Art progress", "Milestones", "Long-term projects"],
      },
      {
        id: "wip", name: "Prototype feedback", forum: "showcase-playtest", icon: "Eye", tint: "#9fd387",
        topics: ["Core concept", "Game feel", "Visual critique", "UI critique", "First impressions", "Design questions"],
        summary: "Show work in progress and ask for focused critique. For a playable build, use Playtesting.",
        aliases: "game feedback project feedback",
      },
      {
        id: "test", name: "Playtesting", forum: "showcase-playtest", icon: "Gamepad2", tint: "#8bb9fc",
        topics: ["Looking for testers", "Browser tests", "Mobile tests", "PC tests", "Multiplayer tests", "Playtest reports", "Console tests"],
        topicPlatforms: {"Browser tests":["Browser"],"Mobile tests":["Mobile"],"PC tests":["Computer"],"Console tests":["Console"]},
        legacy: ["Playtesting & requests"],
        summary: "Share a playable build, the device it needs and the feedback you want.",
        aliases: "playtesting and requests",
      },
      {
        id: "qa", name: "Bug testing & QA", forum: "showcase-playtest", icon: "BadgeCheck", tint: "#e897bd",
        topics: ["Reproduction steps", "Device coverage", "Compatibility", "Crash reports", "Regression checks", "Test plans"],
      },
      {
        id: "show", name: "Finished games", forum: "showcase-playtest", icon: "Star", tint: "#c4c9df",
        topics: ["First releases", "Web games", "Mobile games", "Desktop games", "Console games", "Major updates"],
        topicPlatforms: {"Web games":["Browser"],"Mobile games":["Mobile"],"Desktop games":["Computer"],"Console games":["Console"]},
        aliases: "showcase",
      },
      {
        id: "retro", name: "Postmortems", forum: "my-ai-game-journey", icon: "ChartLine", tint: "#7fdfef",
        topics: ["Build timelines", "AI lessons", "Launch results", "Revenue breakdowns", "Abandoned projects", "What changed"],
      },
    ],
  },
  {
    id: "community", title: "Community",
    description: "Meet other developers, find collaborators and help shape Homebrewt.",
    icon: "MessageSquare", tone: "#7fdfef", pixel: 4,
    boards: [
      {
        id: "hello", name: "Introductions", forum: "introductions", icon: "UsersRound", tint: "#e897bd",
        topics: ["New developers", "Solo creators", "Artists & composers", "Programmers", "Teams & studios", "Returning members"],
        summary: "Introduce yourself with the kind of game you want to make and what you are learning.",
      },
      {
        id: "lounge", name: "Developers’ lounge", forum: "lounge", icon: "MessageSquare", tint: "#c4c9df",
        topics: ["Daily discussion", "Tool news", "Studio life", "Game recommendations", "Wins & setbacks", "Off topic"],
        legacy: ["Developer lounge"],
        summary: "Talk shop with other game developers, from the tool you tried today to the game you can’t put down.",
        aliases: "developer lounge developers lounge",
      },
      {
        id: "team", name: "Find teammates", forum: "game-jams", icon: "Puzzle", tint: "#7fdfef",
        topics: ["Looking for a team", "Looking for a collaborator", "Jam partners", "Study groups", "Mentoring"],
        legacy: ["Team formation"],
        summary: "Find a collaborator for a shared game, jam or learning project.",
        aliases: "team formation collaboration",
      },
      {
        id: "jam", name: "Jams & challenges", forum: "game-jams", icon: "Zap", tint: "#a8b7ff",
        topics: ["Upcoming jams", "Challenge rules", "Jam ideas", "Submissions", "Results", "Community votes"],
      },
      {
        id: "feedback", name: "Forum feedback", forum: "feedback", icon: "Heart", tint: "#68cbf6",
        topics: ["Feature ideas", "Site bugs", "Navigation", "Board requests", "Accessibility", "Mobile experience"],
        summary: "Suggest changes to Homebrewt or report a site problem. For feedback on your game, use Prototype feedback.",
        aliases: "site feedback suggestions",
      },
      {
        id: "notice", name: "News & rules", forum: "announcements", icon: "Compass", tint: "#f9af81",
        topics: ["Start here", "Announcements", "Posting rules", "Membership levels", "How to post", "Account help"],
        summary: "Find the beginner guide, community rules and help with your account.",
        aliases: "getting started sticky welcome",
      },
    ],
  },
];

export function supportsPlatform(board: BoardDefinition, platform: string, topic?: string) {
  if (!platform) return true;
  const allowed = topic && board.topicPlatforms?.[topic] || board.platforms || platforms;
  return allowed.includes(platform);
}
