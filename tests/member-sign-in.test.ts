import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { exportJWK, generateKeyPair, jwtVerify, SignJWT, type JWTPayload } from 'jose';
import serverless from 'serverless-http';

// Run in a disposable process so neither the real SQLite file nor provider credentials are used.
if (!process.env.HB_MEMBER_FIXTURE) {
  test('Google and Apple sign-up, linking, returning members and private Following feeds', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'homebrewt-members-'));
    try {
      const result = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_MEMBER_FIXTURE: dir },
      });
      assert.equal(result.status, 0, result.stderr);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
} else {
  process.chdir(process.env.HB_MEMBER_FIXTURE);
  const origin = 'https://homebrewt.com';
  const following = '/?order=following';
  const appleKey = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  Object.assign(process.env, {
    HB_ANALYTICS: '1', NODE_ENV: 'production',
    HOMEBREWT_ORIGIN: origin, GOOGLE_CLIENT_ID: 'test.google', GOOGLE_CLIENT_SECRET: '',
    APPLE_CLIENT_ID: 'test.apple', APPLE_KEY_ID: 'kid', APPLE_TEAM_ID: 'team', APPLE_PRIVATE_KEY: '',
  });
  const { db, initLocalDb, initSchema, setSetting } = await import('../server/lib/db.ts');
  const { createApp } = await import('../server/app.ts');
  await initLocalDb();
  initSchema();
  const invoke = serverless(createApp());
  async function request(url: string, cookie = '', body?: object, from = origin) {
    const [pathname, search] = url.split('?');
    const form = body instanceof URLSearchParams;
    const result = await invoke({
      httpMethod: body ? 'POST' : 'GET',
      path: pathname,
      headers: { host: 'homebrewt.com', origin: from, cookie,
        'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: form ? String(body) : JSON.stringify(body),
      requestContext: {},
      queryStringParameters: Object.fromEntries(new URLSearchParams(search)),
    }, {});
    const cookies: string[] = result.multiValueHeaders?.['set-cookie'] ?? [result.headers['set-cookie']].flat().filter(Boolean);
    return {
      status: result.statusCode, location: result.headers.location, headers: result.headers, cookies,
      json: () => JSON.parse(result.body),
      cookie(name: string) {
        const line = cookies.find(c => c.startsWith(name + '='));
        assert.ok(line && !line.startsWith(name + '=;'), 'Missing cookie ' + name);
        assert.match(line, /HttpOnly/);
        assert.match(line, /Secure/);
        return line.split(';')[0];
      },
    };
  }
  const base = '/api/auth/social/';
  const me = async (session = '') => (await request('/api/auth/me', session)).json();
  assert.deepEqual((await me()).site.social_providers, []);
  assert.equal((await request(base + 'google/start')).status, 404);
  process.env.GOOGLE_CLIENT_SECRET = 'test-only-google-secret';
  assert.deepEqual((await me()).site.social_providers, ['google']);
  process.env.APPLE_PRIVATE_KEY = appleKey.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString().replaceAll('\n', '\\n');
  assert.deepEqual((await me()).site.social_providers, ['google', 'apple']);
  assert.equal((await request('/api/discussions?order=following')).status, 401);
  assert.equal((await request('/api/discussions?order=trending')).status, 200);
  assert.equal((await request('/api/users/Author/follow', '', {})).status, 401);

  // Only the provider's remote endpoints are simulated. Use real signatures and the app's JWT verification.
  const keys = await generateKeyPair('RS256');
  const wrongKey = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(keys.publicKey), kid: 'test-key', alg: 'RS256', use: 'sig' };
  type Provider = 'google' | 'apple';
  const issuer = { google: 'https://accounts.google.com', apple: 'https://appleid.apple.com' };
  let tokenRequests = 0;
  let challenge = '';
  let claims: JWTPayload = {};
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (['https://www.googleapis.com/oauth2/v3/certs', 'https://appleid.apple.com/auth/keys'].includes(url)) {
      return Response.json({ keys: [jwk] });
    }
    assert.ok(['https://oauth2.googleapis.com/token', 'https://appleid.apple.com/auth/token'].includes(url));
    tokenRequests++;
    const params = new URLSearchParams(String(init?.body));
    assert.equal(params.get('code'), 'test-code');
    const apple = url.includes('appleid.apple.com');
    const provider = apple ? 'apple' : 'google';
    assert.equal(params.get('redirect_uri'), origin + base + provider + '/callback');
    assert.equal(params.get('client_id'), 'test.' + provider);
    if (apple) {
      const secret = await jwtVerify(params.get('client_secret')!, appleKey.publicKey, {
        algorithms: ['ES256'], audience: issuer.apple, issuer: 'team', subject: 'test.apple',
      });
      assert.equal(secret.protectedHeader.kid, 'kid');
    } else {
      assert.equal(createHash('sha256').update(params.get('code_verifier')!).digest('base64url'), challenge);
      assert.equal(params.get('client_secret'), 'test-only-google-secret');
    }
    const id_token = await new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
      .setIssuedAt().setExpirationTime('5m').sign(claims.sub === 'bad-signature' ? wrongKey.privateKey : keys.privateKey);
    return Response.json({ id_token });
  };

  async function authorize(provider: Provider, overrides: JWTPayload = {}, fields = {}, returnTo = following) {
    const start = await request(base + provider + '/start?returnTo=' + encodeURIComponent(returnTo));
    assert.equal(start.status, 303);
    const url = new URL(start.location);
    assert.equal(url.origin, issuer[provider]);
    const args = url.searchParams;
    assert.ok(args.get('nonce') && args.get('state'));
    challenge = args.get('code_challenge') ?? '';
    const cookie = start.cookie('__Host-hb_' + provider + '_flow');
    assert.match(start.cookies[0], provider === 'apple' ? /SameSite=None/ : /SameSite=Lax/);
    assert.equal(args.get('redirect_uri'), origin + base + provider + '/callback');
    claims = {
      iss: issuer[provider], aud: 'test.' + provider, nonce: args.get('nonce'), sub: 'user-1',
      email: provider + '@example.org', email_verified: provider === 'apple' ? 'true' : true, ...overrides,
    };
    const form = new URLSearchParams({ code: 'test-code', state: args.get('state')!, ...fields });
    const callback = base + provider + '/callback';
    if (provider === 'apple') {
      assert.equal(args.get('response_mode'), 'form_post');
      return request(callback, cookie, form, issuer.apple);
    }
    assert.equal(args.get('code_challenge_method'), 'S256');
    return request(callback + '?' + form, cookie);
  }

  assert.match((await authorize('google', {}, { state: 'wrong' })).location, /hbAuth=expired/);
  assert.match((await authorize('apple', {}, { error: 'user_cancelled_authorize' })).location, /hbAuth=cancelled/);
  assert.equal(tokenRequests, 0);
  for (const bad of [{ sub: 'bad-signature' }, { nonce: 'wrong' }, { aud: 'wrong' }, { iss: issuer.apple }, { azp: 'wrong' }]) {
    assert.match((await authorize('google', bad)).location, /hbAuth=failed/);
  }
  assert.match((await authorize('google', { email_verified: false })).location, /hbAuth=email/);
  const sessions = { google: '', apple: '' };
  for (const provider of ['google', 'apple'] as const) {
    const result = await authorize(provider);
    assert.equal(result.location, origin + following + '&hbAuth=' + provider);
    const finish = base + provider + '/finish';
    const pending = result.cookie('__Host-hb_' + provider + '_pending');
    assert.equal((await request(finish, pending + 'x')).status, 401);
    assert.deepEqual((await request(finish, pending)).json(), { linking: false });
    assert.equal((await request(finish, pending, { username: 'Bad name' })).status, 400);
    setSetting('registration_open', 'false');
    assert.equal((await request(finish, pending, { username: 'AllowedName' })).status, 403);
    setSetting('registration_open', 'true');
    const username = provider + '_dev';
    assert.equal((await request(finish, pending, { username }, 'https://unrelated.example')).status, 403);
    const created = await request(finish, pending, { username });
    assert.equal(created.status, 200);
    assert.equal((await me(created.cookie('hb_session'))).user.username, username);
    assert.equal((await request(finish, pending, { username })).status, 409);
    assert.equal((await request('/api/auth/login', '', { identifier: username, password: '' })).status, 401);
    const back = await authorize(provider, { email: undefined, email_verified: undefined });
    assert.equal(back.location, origin + following);
    sessions[provider] = back.cookie('hb_session');
    assert.equal((await me(sessions[provider])).user.username, username);
  }
  assert.equal((await authorize('apple', {}, {}, '//outside.example')).location, origin + '/');
  assert.match((await authorize('apple', { sub: 'new', email: 'google@example.org' })).location, /hbAuth=existing/);
  const existing = { username: 'Author', email: 'dev@example.org', password: 'test-password' };
  const member = await request('/api/auth/register', '', existing);
  assert.equal(member.status, 201);
  const owner = member.json().user.id;
  const link = await authorize('google', { sub: 'other', email: existing.email });
  const pending = link.cookie('__Host-hb_google_pending');
  const finish = base + 'google/finish';
  assert.deepEqual((await request(finish, pending)).json(), { linking: true });
  assert.equal((await request(finish, pending, { password: 'wrong' })).status, 403);
  const linked = await request(finish, pending, { password: existing.password });
  assert.equal((await me(linked.cookie('hb_session'))).user.id, owner);
  assert.equal((await request('/api/auth/login', '', existing)).status, 200);
  assert.deepEqual(db.prepare('SELECT method FROM member_acquisition ORDER BY user_id').all().map(r => r.method),
    ['google', 'apple', 'password'], 'Count only new accounts, never links or returning sessions');
  assert.equal((await request('/api/admin/analytics')).status, 403);
  db.prepare("UPDATE users SET role='moderator' WHERE id=?").run(owner);
  assert.equal((await request('/api/admin/analytics', member.cookie('hb_session'))).status, 403);
  db.prepare("UPDATE users SET role='admin' WHERE id=?").run(owner);
  const metrics = await request('/api/admin/analytics', member.cookie('hb_session'));
  assert.equal(metrics.status, 200);
  assert.match(metrics.headers['cache-control'], /no-store/);
  assert.equal(metrics.json().total.signups, 3);
  assert.equal(metrics.json().missing, 3);
  assert.equal((await request('/api/admin/analytics?days=300', member.cookie('hb_session'))).status, 400);
  db.prepare("UPDATE users SET role='member' WHERE id=?").run(owner);

  const feed = async (session: string) => {
    const result = await request('/api/discussions?order=following', session);
    assert.equal(result.status, 200);
    assert.match(result.headers['cache-control'], /no-store/);
    return result.json().threads.map((thread: { id: number }) => thread.id);
  };
  db.exec("INSERT INTO categories (id,name,slug,min_role_read) VALUES (1,'Public','public','guest')");
  db.exec("INSERT INTO forums (id,category_id,name,slug,min_role_read,is_marketplace) VALUES " +
    "(1,1,'Unity','unity','guest',0),(2,1,'Hidden','hidden','guest',1),(3,1,'Staff','staff','admin',0)");
  const googleId = (await me(sessions.google)).user.id;
  for (const [id, forum, author] of [[1, 1, owner], [2, 2, owner], [3, 1, googleId], [4, 3, owner]]) {
    db.prepare('INSERT INTO threads (id,forum_id,user_id,slug,title) VALUES (?,?,?,?,?)')
      .run(id, forum, author, 'test-' + id, 'Thread ' + id);
    db.prepare("INSERT INTO posts (thread_id,post_number,user_id,content) VALUES (?,1,?,'Post')").run(id, author);
  }
  assert.deepEqual(await feed(sessions.google), []);
  await request('/api/users/Author/follow', sessions.google, {});
  await request('/api/users/google_dev/follow', sessions.apple, {});
  assert.deepEqual(await feed(sessions.google), [1]);
  assert.deepEqual(await feed(sessions.apple), [3]);
  const homeFollowing = '/api/discussions?home=1&order=following';
  assert.equal((await request(homeFollowing)).status, 401);
  const privateHome = (await request(homeFollowing, sessions.google)).json();
  assert.deepEqual(privateHome.threads.map((t: { id: number }) => t.id), [1]);
  assert.equal(privateHome.threads[0].following_author, true);
  assert.equal(privateHome.counts.unity, 2);
  assert.equal((await request(homeFollowing, sessions.apple)).json().threads[0].id, 3);
  await request('/api/users/Author/follow', sessions.google, {});
  assert.deepEqual(await feed(sessions.google), []);
  setSetting('registration_open', 'false');
  assert.match((await authorize('apple', { sub: 'another', email: 'new@example.org' })).location, /hbAuth=closed/);
  assert.equal((await authorize('google')).location, origin + following);
  db.prepare('UPDATE users SET is_banned=1 WHERE id=?').run(googleId);
  assert.match((await authorize('google')).location, /hbAuth=suspended/);
  db.prepare('UPDATE sessions SET expires_at=?').run(new Date(Date.now() - 60_000).toISOString());
  assert.equal((await request('/api/discussions?order=following', sessions.apple)).status, 401);
}
