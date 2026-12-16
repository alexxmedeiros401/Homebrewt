import serverless from 'serverless-http';
import { randomUUID } from 'node:crypto';
import { append, enabled } from '../../server/lib/analytics-store.ts';
import { connectLambda } from '@netlify/blobs';
import { loadNetlifyDb, saveNetlifyDbIfDirty } from '../../server/lib/db.ts';
import { seedIfEmpty } from '../../server/lib/seed.ts';
import { createApp } from '../../server/app.ts';

const app = createApp();
const expressHandler = serverless(app, {
  binary: ['image/*', 'video/*', 'application/octet-stream'],
});

export const handler = async (event: any, context: any) => {
  // Bind Netlify Blobs environment for Functions v1 Lambda context
  connectLambda(event);

  // Hydrate persistent SQLite database from Netlify Blobs (or seed on first boot)
  await loadNetlifyDb(seedIfEmpty);

  // Execute Express route
  const response = await expressHandler(event, context);

  // Persist SQLite changes back to Netlify Blobs before completing response
  await saveNetlifyDbIfDirty();

  if (enabled() && event.httpMethod === 'POST' && /\/api\/auth\/register$/.test(event.path) &&
      'statusCode' in response && [400, 409].includes(Number(response.statusCode))) {
    await append({ id: randomUUID(), at: Date.now(), signal: 'Failed registration attempts' })
      .catch(() => console.warn('[Analytics] Failed attempt count unavailable'));
  }

  return response;
};
