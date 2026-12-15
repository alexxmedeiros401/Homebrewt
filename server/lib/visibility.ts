import { MARKETPLACE_RELEASED } from '../../shared/marketplace.ts';
import type { UserRole } from '../../shared/types.ts';
import { queryAll } from './db.ts';
import { hasRoleAccess } from './ranks.ts';

// SQL fragments only contain source-controlled constants. All public forum queries,
// including thread destinations, must exclude children of hidden categories.
export const visibleCategories = MARKETPLACE_RELEASED
  ? 'categories'
  : '(SELECT * FROM categories WHERE is_marketplace = 0)';
export const visibleForums = MARKETPLACE_RELEASED
  ? 'forums'
  : `(SELECT * FROM forums WHERE is_marketplace = 0 AND category_id IN (SELECT id FROM ${visibleCategories}))`;

export function readableForumIds(role: UserRole | 'guest') {
  return queryAll<{
    id: number;
    min_role_read: UserRole | 'guest';
    category_role: UserRole | 'guest';
  }>(
    `SELECT f.id, f.min_role_read, c.min_role_read AS category_role
     FROM ${visibleForums} f JOIN categories c ON c.id=f.category_id`,
  )
    .filter((f) => hasRoleAccess(role, f.min_role_read) && hasRoleAccess(role, f.category_role))
    .map((f) => f.id);
}

// Existing installations have this exact welcome copy in SQLite. Project it at
// read time so the deployment never needs to rewrite a member's post or profile.
const launchCallout = `[CALLOUT]
**Marketplace Status: Built & Staged (NOT LIVE YET)**
Our BHW-style moderated Marketplace (with mandatory staff review copies, Escrow protection, and Seller Verification) is completely built under the hood, but **intentionally locked in Pre-Launch Vault mode** while we grow our founding community. Apply for the Founding Seller Waitlist on the Marketplace page!
[/CALLOUT]`;

const introEdits = [
  [', the private Jr. VIP Lounge, and Founding Marketplace Seller status.', ' and the private Jr. VIP Lounge.'],
  [launchCallout, ''],
  [" outside the Marketplace (which isn't live yet)", ''],
] as const;

export function publicPost(text: string): string {
  if (MARKETPLACE_RELEASED || !text.includes('Marketplace')) return text;
  for (const [before, after] of introEdits) text = text.replace(before, after);
  return text.replace(launchCallout.replaceAll('\n', '\r\n'), '');
}

// Search the same text readers see, including on databases seeded on Windows.
const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";
export const searchBody = MARKETPLACE_RELEASED ? 'sp.content' : introEdits.reduce<string>(
  (sql, [before, after]) => `replace(${sql}, ${literal(before)}, ${literal(after)})`,
  "replace(sp.content, char(13), '')",
);

export const visibleProfilePosts = MARKETPLACE_RELEASED ? 'profile_posts' :
  `(SELECT * FROM profile_posts WHERE content <> 'Huge props for putting the Marketplace through proper staff review before flipping it live. Quality over spam every time!')`;

export function publicNotice(text: string) {
  return MARKETPLACE_RELEASED ? text : text.replace(
    ' Our BHW-grade Marketplace is built and staged in Pre-Launch Vault mode; apply for Founding Seller status or level up toward Jr. VIP before launch!', '',
  );
}
export function publicSignature(text: string | null) {
  return !MARKETPLACE_RELEASED && text === '⚡ Homebrewt.com Founder | Read the AI Game Dev Manifesto & Marketplace Pre-Launch Roadmap → /marketplace'
    ? '⚡ Homebrewt.com Founder' : text;
}
export function publicDescription(text: string) {
  return !MARKETPLACE_RELEASED && text === 'Official Homebrewt.com news, feature drops, membership changes, and Marketplace launch updates.'
    ? 'Official Homebrewt.com news, feature drops and membership changes.' : text;
}
