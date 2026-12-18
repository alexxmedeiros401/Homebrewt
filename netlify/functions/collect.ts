import type { Network } from '../../server/lib/visit-profile.ts';
import { collect } from '../../server/lib/analytics-collect.ts';

export const config = {
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

export default async function handler(request: Request, context: Network) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (Number(request.headers.get('content-length')) > 8192) return new Response(null, { status: 413 });
  const status = await collect(await request.text(), request.headers, context);
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } });
}
