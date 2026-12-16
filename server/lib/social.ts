import { createHash, createPrivateKey, hkdfSync, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, EncryptJWT, jwtDecrypt, jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { IS_NETLIFY } from './db.ts';

const issuers = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    keys: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  },
  apple: {
    authorize: 'https://appleid.apple.com/auth/authorize',
    token: 'https://appleid.apple.com/auth/token',
    issuer: ['https://appleid.apple.com'],
    keys: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
  },
};
export type Provider = keyof typeof issuers;

export function providerConfig(name: string) {
  if (name !== 'google' && name !== 'apple') return null;
  const env = process.env;
  const apple = name === 'apple';
  const origin = env.HOMEBREWT_ORIGIN?.trim().replace(/\/$/, '');
  if (!origin || !URL.canParse(origin)) return null;
  const url = new URL(origin);
  const local = !IS_NETLIFY && env.NODE_ENV !== 'production' && !apple && url.hostname === 'localhost';
  if (origin !== url.origin || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) return null;

  const clientId = (apple ? env.APPLE_CLIENT_ID : env.GOOGLE_CLIENT_ID)?.trim();
  const keyId = env.APPLE_KEY_ID?.trim();
  const teamId = env.APPLE_TEAM_ID?.trim();
  const secret = (apple ? env.APPLE_PRIVATE_KEY?.replaceAll('\\n', '\n') : env.GOOGLE_CLIENT_SECRET)?.trim();
  if (!secret || !clientId || (apple && (!keyId || !teamId))) return null;
  const provider: Provider = name;
  return {
    provider, clientId, keyId, teamId, secret, origin, ...issuers[name],
    redirect: origin + '/api/auth/social/' + name + '/callback',
    secure: url.protocol === 'https:',
  };
}
export type Config = NonNullable<ReturnType<typeof providerConfig>>;

// The state and PKCE verifier must survive a redirect to a different serverless instance.
// Short-lived encrypted cookies bind the transaction to this browser, provider and purpose.
export async function seal(config: Config, purpose: string, claims: JWTPayload) {
  return new EncryptJWT(claims)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setAudience(config.redirect).setIssuedAt().setExpirationTime('10m')
    .encrypt(cookieKey(config, purpose));
}

function cookieKey(config: Config, purpose: string) {
  return new Uint8Array(hkdfSync('sha256', config.secret, config.clientId, 'homebrewt/' + config.provider + '/' + purpose, 32));
}

export async function unseal(config: Config, purpose: string, value: unknown) {
  if (!value || typeof value !== 'string') return null;
  try {
    const { payload } = await jwtDecrypt(value, cookieKey(config, purpose), {
      audience: config.redirect, maxTokenAge: '10m', requiredClaims: ['exp', 'iat'],
      keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'],
    });
    return payload;
  } catch {
    return null;
  }
}

export function authorization(config: Config, returnTo: string) {
  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirect, response_type: 'code',
    scope: config.provider === 'apple' ? 'email' : 'openid email', state, nonce,
  });
  if (config.provider === 'apple') query.set('response_mode', 'form_post');
  else {
    query.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
    query.set('code_challenge_method', 'S256');
  }
  return { url: config.authorize + '?' + query, claims: { state, nonce, verifier, returnTo } };
}

async function clientSecret(config: Config) {
  if (config.provider === 'google') return config.secret;
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: config.keyId })
    .setIssuer(config.teamId!).setAudience('https://appleid.apple.com').setSubject(config.clientId)
    .setIssuedAt().setExpirationTime('5m').sign(createPrivateKey(config.secret));
}

export async function verifyCode(config: Config, code: string, flow: JWTPayload) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code', client_id: config.clientId, client_secret: await clientSecret(config),
    redirect_uri: config.redirect, code,
  });
  if (config.provider === 'google') body.set('code_verifier', String(flow.verifier));
  const response = await fetch(config.token, {
    method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Authorization code rejected');
  const tokens = await response.json() as { id_token?: string };
  if (typeof tokens.id_token !== 'string') throw new Error('Identity token missing');
  const { payload } = await jwtVerify(tokens.id_token, config.keys, {
    algorithms: ['RS256'], issuer: config.issuer, audience: config.clientId,
    requiredClaims: ['sub', 'iat', 'exp', 'nonce'], maxTokenAge: '10m', clockTolerance: 10,
  });
  if (!payload.sub || typeof payload.sub !== 'string' || payload.nonce !== flow.nonce ||
      (payload.azp !== undefined && payload.azp !== config.clientId) ||
      (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== config.clientId)) {
    throw new Error('Invalid identity');
  }
  const verified = payload.email_verified === true || payload.email_verified === 'true';
  const email = verified && typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  return { subject: payload.sub, email };
}
