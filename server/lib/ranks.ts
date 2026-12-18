import type { JrVipEligibility, RankInfo, RoleMeta, UserRole } from '../../shared/types.ts';

export const ACTIVITY_RANKS = [
  { level: 1, title: 'Lurker', minPosts: 0, minReactions: 0, color: '#9ca3af', badgeBg: 'rgba(156,163,175,0.14)' },
  { level: 2, title: 'Newbie Brewer', minPosts: 5, minReactions: 0, color: '#d4d4d8', badgeBg: 'rgba(212,212,216,0.14)' },
  { level: 3, title: 'Apprentice Dev', minPosts: 15, minReactions: 5, color: '#34d399', badgeBg: 'rgba(52,211,153,0.14)' },
  { level: 4, title: 'Indie Builder', minPosts: 40, minReactions: 15, color: '#2dd4bf', badgeBg: 'rgba(45,212,191,0.14)' },
  { level: 5, title: 'Pipeline Architect', minPosts: 100, minReactions: 40, color: '#60a5fa', badgeBg: 'rgba(96,165,250,0.14)' },
  { level: 6, title: 'Master Brewer', minPosts: 250, minReactions: 120, color: '#a78bfa', badgeBg: 'rgba(167,139,250,0.15)' },
  { level: 7, title: 'AI Game Legend', minPosts: 500, minReactions: 300, color: '#c2f538', badgeBg: 'rgba(194,245,56,0.16)' },
] as const;

export const ROLE_HIERARCHY: Record<UserRole | 'guest', number> = {
  guest: 0,
  member: 1,
  verified_studio: 2,
  jr_vip: 3,
  exec_vip: 4,
  moderator: 5,
  admin: 6,
};

export const ROLE_META_MAP: Record<UserRole, RoleMeta> = {
  member: {
    role: 'member',
    label: 'Member',
    shortLabel: 'Member',
    color: '#d4d8e8',
    bgColor: 'rgba(212, 216, 232, 0.1)',
    borderColor: 'rgba(212, 216, 232, 0.2)',
    repPower: 1,
    maxUploadMb: 50,
    canUseSignature: false,
    canAccessJrVip: false,
    canBumpThread: false,
    isStaff: false,
  },
  verified_studio: {
    role: 'verified_studio',
    label: 'Verified Studio',
    shortLabel: 'Studio',
    color: '#c2f538',
    bgColor: 'rgba(194, 245, 56, 0.14)',
    borderColor: 'rgba(194, 245, 56, 0.4)',
    repPower: 2,
    maxUploadMb: 100,
    canUseSignature: true,
    canAccessJrVip: false,
    canBumpThread: true,
    isStaff: false,
  },
  jr_vip: {
    role: 'jr_vip',
    label: 'Jr. VIP',
    shortLabel: 'Jr. VIP',
    color: '#38bdf8',
    bgColor: 'rgba(56, 189, 248, 0.16)',
    borderColor: 'rgba(56, 189, 248, 0.45)',
    repPower: 2,
    maxUploadMb: 150,
    canUseSignature: true,
    canAccessJrVip: true,
    canBumpThread: true,
    isStaff: false,
  },
  exec_vip: {
    role: 'exec_vip',
    label: 'Executive VIP',
    shortLabel: 'Exec VIP',
    color: '#fbbf24',
    bgColor: 'rgba(251, 191, 36, 0.16)',
    borderColor: 'rgba(251, 191, 36, 0.5)',
    repPower: 3,
    maxUploadMb: 250,
    canUseSignature: true,
    canAccessJrVip: true,
    canBumpThread: true,
    isStaff: false,
  },
  moderator: {
    role: 'moderator',
    label: 'Moderator',
    shortLabel: 'Mod',
    color: '#c084fc',
    bgColor: 'rgba(192, 132, 252, 0.18)',
    borderColor: 'rgba(192, 132, 252, 0.5)',
    repPower: 3,
    maxUploadMb: 250,
    canUseSignature: true,
    canAccessJrVip: true,
    canBumpThread: true,
    isStaff: true,
  },
  admin: {
    role: 'admin',
    label: 'Administrator',
    shortLabel: 'Admin',
    color: '#fb7185',
    bgColor: 'rgba(251, 113, 133, 0.18)',
    borderColor: 'rgba(251, 113, 133, 0.55)',
    repPower: 5,
    maxUploadMb: 250,
    canUseSignature: true,
    canAccessJrVip: true,
    canBumpThread: true,
    isStaff: true,
  },
};

export function computeRank(postCount: number, reactionScore: number): RankInfo {
  let currentIdx = 0;
  for (let i = 0; i < ACTIVITY_RANKS.length; i++) {
    const r = ACTIVITY_RANKS[i];
    if (postCount >= r.minPosts && reactionScore >= r.minReactions) {
      currentIdx = i;
    }
  }
  const current = ACTIVITY_RANKS[currentIdx];
  const next = ACTIVITY_RANKS[currentIdx + 1] ?? null;

  let progressPct = 100;
  if (next) {
    const span = Math.max(1, next.minPosts - current.minPosts);
    progressPct = Math.min(99, Math.max(0, Math.round(((postCount - current.minPosts) / span) * 100)));
  }

  return {
    level: current.level,
    title: current.title,
    minPosts: current.minPosts,
    minReactions: current.minReactions,
    color: current.color,
    badgeBg: current.badgeBg,
    nextTitle: next ? next.title : null,
    nextMinPosts: next ? next.minPosts : null,
    progressPct,
  };
}

export function getRoleMeta(role: UserRole): RoleMeta {
  return ROLE_META_MAP[role] ?? ROLE_META_MAP.member;
}

export function computeJrVipEligibility(user: {
  role: UserRole;
  post_count: number;
  reaction_score: number;
  warnings_count: number;
  created_at: string;
}): JrVipEligibility {
  const createdMs = new Date(user.created_at).getTime();
  const daysCurrent = Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));
  const postsRequired = 100;
  const reactionsRequired = 25;
  const daysRequired = 60;
  const maxWarningsAllowed = 0;

  const alreadyVip = ['jr_vip', 'exec_vip', 'moderator', 'admin'].includes(user.role);
  const eligible =
    !alreadyVip &&
    user.post_count >= postsRequired &&
    user.reaction_score >= reactionsRequired &&
    daysCurrent >= daysRequired &&
    user.warnings_count <= maxWarningsAllowed;

  return {
    eligible,
    alreadyVip,
    postsCurrent: user.post_count,
    postsRequired,
    reactionsCurrent: user.reaction_score,
    reactionsRequired,
    daysCurrent,
    daysRequired,
    warningsCurrent: user.warnings_count,
    maxWarningsAllowed,
  };
}

export function hasRoleAccess(userRole: UserRole | 'guest', minRole: UserRole | 'guest'): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[minRole];
}
