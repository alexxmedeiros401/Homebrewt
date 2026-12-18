import type { UserSummary } from './types.ts';

export const PART_BYTES = 8 * 1024 * 1024;
export const mediaTypes = [
  'image/png',
  'image/webp',
  'image/gif',
  'image/jpeg',
  'video/mp4',
  'video/webm',
  'video/quicktime',
];
export function newcomer(u: UserSummary) {
  return (
    u.role === 'member' &&
    (u.post_count < 3 ||
      Date.now() - Date.parse(u.created_at.replace(' ', 'T') + (u.created_at.endsWith('Z') ? '' : 'Z')) < 86400000)
  );
}
export function allowance(u: UserSummary) {
  const [image, video, daily, attachments] = newcomer(u)
    ? [5, 15, 30, 2]
    : {
        member: [10, 50, 150, 6],
        verified_studio: [15, 100, 500, 10],
        jr_vip: [20, 150, 750, 12],
        exec_vip: [25, 250, 1024, 20],
        moderator: [25, 250, 1024, 20],
        admin: [25, 250, 1024, 20],
      }[u.role];
  return { image, video, daily, attachments };
}

export function mediaMatches(bytes: Uint8Array, type: string) {
  const text = String.fromCharCode(...bytes.subarray(0, 32));
  switch (type) {
    case 'image/png':
      return text.startsWith('\x89PNG\r\n\x1a\n');
    case 'image/jpeg':
      return text.startsWith('\xff\xd8\xff');
    case 'image/webp':
      return text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP';
    case 'image/gif':
      return /^GIF8[79]a/.test(text);
    case 'video/webm':
      return text.startsWith('\x1a\x45\xdf\xa3');
    case 'video/mp4':
    case 'video/quicktime':
      return (
        text.slice(4, 8) === 'ftyp' && /^(isom|iso[2-9]|mp4[12]|avc1|M4V |qt  |dash|MSNV)/.test(text.slice(8))
      );
    default:
      return false;
  }
}
