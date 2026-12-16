import { maintain } from '../../server/lib/analytics-store.ts';

export default async function scheduled() {
  await maintain();
}
export const config = { schedule: '15 1 * * *' };
