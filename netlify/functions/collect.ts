import { collect } from '../../server/lib/analytics-collect.ts';

export const config = {
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

export default async function handler(request: Request, context: { geo?: { country?: { code?: string } } }) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (Number(request.headers.get('content-length')) > 4096) return new Response(null, { status: 413 });
  const status = await collect(await request.text(), request.headers, context.geo?.country?.code);
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } });
}
