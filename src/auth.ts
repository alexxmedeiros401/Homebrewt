// Signs in to Homebrew Arcade (Supabase Auth) and keeps the session in ~/.homebrewt/session.json.
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

export const DEFAULT_SUPABASE_URL = 'https://pxbaimmyshveerxtemdb.supabase.co';

export const hbHome = () => process.env.HOMEBREWT_HOME ?? join(homedir(), '.homebrewt');

type Settings = { supabaseUrl?: string; supabaseKey?: string };
type Session = { access_token: string; refresh_token: string; expires_at: number; email: string };

async function readJson<T>(path: string): Promise<T | null> {
  if (!existsSync(path)) return null;
  return JSON.parse(await readFile(path, 'utf8')) as T;
}
async function writePrivate(path: string, data: unknown) {
  await mkdir(hbHome(), { recursive: true });
  await writeFile(path, JSON.stringify(data, null, 2) + '\n');
  await chmod(path, 0o600).catch(() => {});
}

export async function settings() {
  const s = (await readJson<Settings>(join(hbHome(), 'config.json'))) ?? {};
  const url = process.env.HOMEBREWT_SUPABASE_URL ?? s.supabaseUrl ?? DEFAULT_SUPABASE_URL;
  const key = process.env.HOMEBREWT_SUPABASE_KEY ?? s.supabaseKey;
  if (!key) {
    throw new Error(
      'Homebrewt needs the arcade\'s public Supabase key once. Run:\n  hb config supabase-key <EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the homebrew-arcade .env>',
    );
  }
  return { url: url.replace(/\/$/, ''), key };
}

export async function setSetting(name: 'supabase-key' | 'supabase-url', value: string) {
  const path = join(hbHome(), 'config.json');
  const s = (await readJson<Settings>(path)) ?? {};
  if (name === 'supabase-key') s.supabaseKey = value;
  else s.supabaseUrl = value;
  await writePrivate(path, s);
}

async function authCall(path: string, body: unknown) {
  const { url, key } = await settings();
  const res = await fetch(`${url}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(data.msg ?? data.error_description ?? data.message ?? `Sign-in failed (${res.status}).`));
  return data;
}

function toSession(d: Record<string, unknown>, email: string): Session {
  const expiresIn = Number(d.expires_in ?? 3600);
  return {
    access_token: String(d.access_token),
    refresh_token: String(d.refresh_token),
    expires_at: Number(d.expires_at ?? Math.floor(Date.now() / 1000) + expiresIn),
    email,
  };
}

const sessionPath = () => join(hbHome(), 'session.json');

/** Asks a question on the terminal. Hidden answers (passwords) aren't echoed. */
export async function ask(question: string, hidden = false): Promise<string> {
  if (!hidden || !process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const a = await rl.question(question);
    rl.close();
    return a.trim();
  }
  process.stdout.write(question);
  return new Promise((resolve) => {
    let value = '';
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      if (ch === '\r' || ch === '\n') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') process.exit(130);
      else if (ch === '\u007f') value = value.slice(0, -1);
      else value += ch;
    };
    stdin.on('data', onData);
  });
}

export async function login(emailArg?: string) {
  const email = emailArg || (await ask('Homebrew Arcade email: '));
  const password = await ask('Password (or press Enter to get a 6-digit code by email): ', true);
  let d: Record<string, unknown>;
  if (password) d = await authCall('token?grant_type=password', { email, password });
  else {
    await authCall('otp', { email, create_user: false });
    const code = await ask('Code from the email: ');
    d = await authCall('verify', { type: 'email', email, token: code });
  }
  const s = toSession(d, email);
  await writePrivate(sessionPath(), s);
  return s.email;
}

export async function logout() {
  if (existsSync(sessionPath())) await writeFile(sessionPath(), '{}\n');
}

/** A valid access token, refreshed when it's about to expire. */
export async function accessToken(): Promise<string> {
  const s = await readJson<Session>(sessionPath());
  if (!s?.refresh_token) throw new Error('Not signed in. Run "hb login" first.');
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  const d = await authCall('token?grant_type=refresh_token', { refresh_token: s.refresh_token });
  const next = toSession(d, s.email);
  await writePrivate(sessionPath(), next);
  return next.access_token;
}

export async function whoami() {
  const s = await readJson<Session>(sessionPath());
  return s?.email ?? null;
}
