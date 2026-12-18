import serverless from 'serverless-http';
import { randomUUID } from 'node:crypto';
import { append, enabled } from '../../server/lib/analytics-store.ts';
import { loadNetlifyDb, saveNetlifyDbIfDirty } from '../../server/lib/db.ts';
import { createApp } from '../../server/app.ts';

const app = createApp();
const expressHandler = serverless(app, {
  binary: ['image/*', 'video/*', 'application/octet-stream'],
});

// Native Netlify functions provide the uncached Blobs endpoint required for strong reads.
// Bridge the Fetch request to the existing Express adapter, preserving cookies and uploads.
export default async function handler(request: Request, context: { ip: string }) {
  const url = new URL(request.url);
  const event = {
    version: '2.0',
    rawPath: url.pathname,
    rawQueryString: url.search.slice(1),
    headers: { ...Object.fromEntries(request.headers), 'x-hb-client': context.ip },
    body: Buffer.from(await request.arrayBuffer()),
    requestContext: { http: { method: request.method, sourceIp: context.ip } },
  };
  try {
    // A phone may request several video ranges. Public files are served before
    // auth in Express and need only the upload store, never the SQLite snapshot.
    const upload = (request.method === 'GET' || request.method === 'HEAD') &&
      /^\/(?:\.netlify\/functions\/api\/)?uploads\/[\w.-]+$/.test(url.pathname);
    if (!upload) await loadNetlifyDb();
    const response = await expressHandler(event, context) as {
      statusCode: number; headers: Record<string, string>; cookies: string[];
      body: string; isBase64Encoded: boolean;
    };
    if (!upload) await saveNetlifyDbIfDirty();

    if (enabled() && request.method === 'POST' && /\/api\/auth\/register$/.test(url.pathname) &&
        [400, 409].includes(response.statusCode)) {
      await append({ id: randomUUID(), at: Date.now(), signal: 'Failed registration attempts' })
        .catch(() => console.warn('[Analytics] Failed attempt count unavailable'));
    }
    const headers = new Headers(response.headers);
    for (const cookie of response.cookies) headers.append('set-cookie', cookie);
    const noBody = request.method === 'HEAD' || [204, 205, 304].includes(response.statusCode);
    const body = noBody ? null : response.isBase64Encoded ? Buffer.from(response.body, 'base64') : response.body;
    return new Response(body, { status: response.statusCode, headers });
  } catch (error) {
    console.error('[Forum] Request failed', error);
    return Response.json({ error: 'Forum temporarily unavailable. Please retry.' },
      { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
