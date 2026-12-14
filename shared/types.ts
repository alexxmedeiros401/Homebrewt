export type UserRole =
  | 'member'
  | 'jr_vip'
  | 'exec_vip'
  | 'verified_studio'
  | 'moderator'
  | 'admin';

export type ThreadType =
  | 'discussion'
  | 'devlog'
  | 'showcase'
  | 'question'
  | 'playtest'
  | 'bounty'
  | 'resource'
  | 'poll';

export type ReactionType =
  | 'like'
  | 'helpful'
  | 'fire'
  | 'mindblown'
  | 'code'
  | 'shipit';

export type MediaType = 'image' | 'video' | 'embed' | 'before_after';

export interface RankInfo {
  level: number;
  title: string;
  minPosts: number;
  minReactions: number;
  color: string;
  badgeBg: string;
  nextTitle: string | null;
  nextMinPosts: number | null;
  progressPct: number;
}

export interface RoleMeta {
  role: UserRole;
  label: string;
  shortLabel: string;
  color: string;
  bgColor: string;
  borderColor: string;
  repPower: number;
  maxUploadMb: number;
  canUseSignature: boolean;
  canAccessJrVip: boolean;
  canBumpThread: boolean;
  isStaff: boolean;
}

export interface JrVipEligibility {
  eligible: boolean;
  alreadyVip: boolean;
  postsCurrent: number;
  postsRequired: number;
  reactionsCurrent: number;
  reactionsRequired: number;
  daysCurrent: number;
  daysRequired: number;
  warningsCurrent: number;
  maxWarningsAllowed: number;
}

export interface UserSummary {
  id: number;
  username: string;
  role: UserRole;
  custom_title: string | null;
  avatar_url: string | null;
  bio: string | null;
  signature: string | null;
  location: string | null;
  website: string | null;
  github_url: string | null;
  itch_url: string | null;
  steam_url: string | null;
  engine_tags: string[];
  ai_stack_tags: string[];
  post_count: number;
  thread_count: number;
  reaction_score: number;
  reputation_score: number;
  trophy_points: number;
  solutions_count: number;
  media_count: number;
  warnings_count: number;
  is_banned: boolean;
  is_verified_dev: boolean;
  created_at: string;
  last_active_at: string;
  is_online?: boolean;
  rank: RankInfo;
  role_meta: RoleMeta;
  jr_vip_eligibility?: JrVipEligibility;
}

export interface PrefixItem {
  id: number;
  name: string;
  slug: string;
  color: string;
  bg_color: string;
  category_scope: string | null;
}

export interface ForumNode {
  id: number;
  category_id: number;
  parent_forum_id: number | null;
  name: string;
  slug: string;
  description: string;
  icon: string;
  sort_order: number;
  min_role_read: UserRole | 'guest';
  min_role_post: UserRole;
  is_locked: boolean;
  is_marketplace: boolean;
  thread_count: number;
  post_count: number;
  can_read: boolean;
  can_post: boolean;
  subforums?: ForumNode[];
  last_post?: {
    post_id: number;
    thread_id: number;
    thread_title: string;
    thread_slug: string;
    prefix_name: string | null;
    prefix_color: string | null;
    prefix_bg: string | null;
    author_id: number;
    author_username: string;
    author_role: UserRole;
    author_avatar: string | null;
    created_at: string;
  } | null;
}

export interface CategoryGroup {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_marketplace: boolean;
  min_role_read: UserRole | 'guest';
  forums: ForumNode[];
}

export interface MediaItem {
  id: number;
  post_id: number;
  thread_id: number;
  user_id: number;
  post_number?: number;
  thread_title?: string;
  thread_slug?: string;
  forum_name?: string;
  forum_slug?: string;
  author_username?: string;
  author_role?: UserRole;
  media_type: MediaType;
  url: string;
  secondary_url: string | null;
  thumbnail_url: string | null;
  caption: string | null;
  title: string | null;
  width: number | null;
  height: number | null;
  duration_sec: number | null;
  mime_type: string | null;
  file_size: number | null;
  sort_order: number;
  views_count: number;
  created_at: string;
}

export interface PromptBlueprint {
  id: number;
  post_id: number | null;
  thread_id: number | null;
  user_id: number;
  author_username?: string;
  author_role?: UserRole;
  thread_title?: string;
  thread_slug?: string;
  title: string;
  tool_name: string;
  category: string;
  model_version: string | null;
  prompt_text: string;
  negative_prompt: string | null;
  parameters: Record<string, string | number | boolean>;
  output_notes: string | null;
  copies_count: number;
  forks_count: number;
  created_at: string;
}

export interface ThreadListItem {
  id: number;
  forum_id: number;
  forum_name?: string;
  forum_slug?: string;
  user_id: number;
  author: UserSummary;
  prefix: PrefixItem | null;
  title: string;
  slug: string;
  thread_type: ThreadType;
  is_pinned: boolean;
  is_locked: boolean;
  is_featured: boolean;
  is_solved: boolean;
  solved_post_id: number | null;
  view_count: number;
  reply_count: number;
  media_count: number;
  video_count?: number;
  image_count?: number;
  reaction_count: number;
  tags: string[];
  ai_stack: string[];
  engine: string | null;
  progress_pct: number | null;
  build_url: string | null;
  repo_url: string | null;
  bounty_points: number;
  excerpt?: string;
  preview_media?: MediaItem | null;
  last_post_at: string;
  bumped_at: string;
  created_at: string;
  last_poster?: {
    id: number;
    username: string;
    role: UserRole;
    avatar_url: string | null;
  } | null;
}

export interface PostItem {
  id: number;
  thread_id: number;
  user_id: number;
  post_number: number;
  content: string;
  is_op_update: boolean;
  is_solution: boolean;
  edit_count: number;
  edited_at: string | null;
  edit_reason: string | null;
  reaction_count: number;
  created_at: string;
  author: UserSummary;
  media: MediaItem[];
  blueprints: PromptBlueprint[];
  reactions: Record<ReactionType, number>;
  my_reaction: ReactionType | null;
  is_bookmarked?: boolean;
}

export interface PollData {
  id: number;
  thread_id: number;
  question: string;
  allow_multiple: boolean;
  is_closed: boolean;
  total_votes: number;
  user_votes: number[];
  options: {
    id: number;
    label: string;
    votes: number;
    pct: number;
  }[];
}

export interface PlaytestReport {
  id: number;
  thread_id: number;
  user_id: number;
  author_username: string;
  author_role: UserRole;
  platform: string;
  fps_avg: number | null;
  controls_score: number;
  ai_behavior_score: number;
  visuals_score: number;
  fun_score: number;
  summary: string;
  bugs_found: string | null;
  created_at: string;
}

export interface MarketplaceListing {
  id: number;
  forum_id: number;
  seller_id: number;
  seller?: UserSummary;
  title: string;
  slug: string;
  category: string;
  summary: string;
  description: string;
  price_usd: number;
  pricing_model: string;
  delivery_time: string;
  review_copies_total: number;
  review_copies_left: number;
  demo_url: string | null;
  tags: string[];
  media: string[];
  status: 'draft' | 'pending_review' | 'approved_staged' | 'live' | 'rejected' | 'paused';
  mod_review_notes: string | null;
  rating_avg: number;
  sales_count: number;
  created_at: string;
}

export interface ToolRadarItem {
  id: number;
  name: string;
  slug: string;
  category: string;
  website: string;
  pricing_model: string;
  description: string;
  best_for: string;
  rating_avg: number;
  votes_count: number;
  featured_thread_id: number | null;
  featured_thread_slug?: string | null;
  my_vote?: number | null;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  actor_id: number | null;
  actor_username: string | null;
  actor_avatar: string | null;
  type: string;
  title: string;
  message: string;
  link: string;
  is_read: boolean;
  created_at: string;
}
