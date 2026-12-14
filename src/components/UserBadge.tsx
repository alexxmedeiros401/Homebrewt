import { Link } from 'react-router-dom';
import { BadgeCheck, Crown, Shield, ShieldCheck, Sparkles } from 'lucide-react';
import type { UserRole } from '../../shared/types';

export const ROLE_STYLES: Record<
  UserRole,
  { label: string; short: string; color: string; bg: string; border: string }
> = {
  member: {
    label: 'Member',
    short: 'Member',
    color: '#d4d8e8',
    bg: 'rgba(148,163,184,0.12)',
    border: 'rgba(148,163,184,0.22)',
  },
  verified_studio: {
    label: 'Verified Studio',
    short: 'Studio',
    color: '#c2f538',
    bg: 'rgba(194,245,56,0.14)',
    border: 'rgba(194,245,56,0.45)',
  },
  jr_vip: {
    label: 'Jr. VIP',
    short: 'Jr. VIP',
    color: '#38bdf8',
    bg: 'rgba(56,189,248,0.16)',
    border: 'rgba(56,189,248,0.5)',
  },
  exec_vip: {
    label: 'Executive VIP',
    short: 'Exec VIP',
    color: '#fbbf24',
    bg: 'rgba(251,191,36,0.16)',
    border: 'rgba(251,191,36,0.5)',
  },
  moderator: {
    label: 'Moderator',
    short: 'Mod',
    color: '#c084fc',
    bg: 'rgba(192,132,252,0.18)',
    border: 'rgba(192,132,252,0.5)',
  },
  admin: {
    label: 'Administrator',
    short: 'Admin',
    color: '#fb7185',
    bg: 'rgba(251,113,133,0.18)',
    border: 'rgba(251,113,133,0.55)',
  },
};

export function UserAvatar({
  username,
  role,
  size = 'md',
  isOnline,
}: {
  username: string;
  role: UserRole;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
}) {
  const style = ROLE_STYLES[role] || ROLE_STYLES.member;
  const initials = username.slice(0, 2).toUpperCase();
  const dims =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
        ? 'w-8 h-8 text-xs'
        : size === 'lg'
          ? 'w-14 h-14 text-lg'
          : size === 'xl'
            ? 'w-20 h-20 text-2xl'
            : 'w-10 h-10 text-sm';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${dims} rounded-lg font-extrabold flex items-center justify-center select-none border`}
        style={{
          color: style.color,
          backgroundColor: style.bg,
          borderColor: style.border,
        }}
      >
        {initials}
      </div>
      {isOnline && (
        <span
          title="Online now"
          className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#c2f538] border-2 border-[#17171a]"
        />
      )}
    </div>
  );
}

export function RolePill({ role, compact = false }: { role: UserRole; compact?: boolean }) {
  if (role === 'member' && compact) return null;
  const s = ROLE_STYLES[role] || ROLE_STYLES.member;
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border leading-none"
      style={{ color: s.color, backgroundColor: s.bg, borderColor: s.border }}
    >
      {role === 'admin' && <ShieldCheck className="w-2.5 h-2.5" />}
      {role === 'moderator' && <Shield className="w-2.5 h-2.5" />}
      {(role === 'jr_vip' || role === 'exec_vip') && <Crown className="w-2.5 h-2.5" />}
      {role === 'verified_studio' && <Sparkles className="w-2.5 h-2.5" />}
      {compact ? s.short : s.label}
    </span>
  );
}

export function UsernameLink({
  username,
  role,
  isVerifiedDev,
  showRole = false,
  className = '',
}: {
  username: string;
  role: UserRole;
  isVerifiedDev?: boolean;
  showRole?: boolean;
  className?: string;
}) {
  const s = ROLE_STYLES[role] || ROLE_STYLES.member;
  return (
    <span className={`inline-flex items-center gap-1.5 flex-wrap ${className}`}>
      <Link
        to={`/u/${username}`}
        className="font-bold hover:underline decoration-1 underline-offset-2 transition-opacity hover:opacity-90"
        style={{ color: s.color }}
      >
        {username}
      </Link>
      {isVerifiedDev && (
        <span title="Verified AI Game Developer">
          <BadgeCheck className="w-3.5 h-3.5 text-[#c2f538]" />
        </span>
      )}
      {showRole && <RolePill role={role} compact />}
    </span>
  );
}
