import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { GOOGLE_PROMPT_SCRIPT } from '@/domain/auth/google-prompt';

/**
 * UX-SI-18 (ADR-0034): Google's own prompt on the sign-in screen is Google's script, approved
 * for sign-in only (Q30). It is loaded by the sign-in screen and nowhere else, it signs nobody
 * in without a press, the policy allows it only where Google sign-in is configured, and what it
 * hands over is read on the server by the same rule as "Continue with Google".
 */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
  });
}

const files = sourceFiles('src').map((file) => ({ file, text: readFileSync(file, 'utf8') }));
const prompt = join('src', 'app', '(auth)', 'sign-in', 'GooglePrompt.tsx');

async function policy(settings: Record<string, string>): Promise<string> {
  vi.stubEnv('NODE_ENV', 'production');
  for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
  vi.resetModules();
  try {
    const config = (await import('../../next.config')).default;
    const rules = (await config.headers?.()) ?? [];
    const everywhere = rules.find((rule) => rule.source === '/:path*');
    return everywhere?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
  } finally {
    vi.unstubAllEnvs();
  }
}

describe('UX-SI-18: Google’s sign-in script runs on the sign-in screen and nowhere else', () => {
  it('names the script’s address in one place, and loads it in one place', () => {
    const named = files.filter(({ text }) => text.includes('accounts.google.com/gsi/client'));
    expect(named.map(({ file }) => file)).toEqual([
      join('src', 'domain', 'auth', 'google-prompt.ts'),
    ]);
    expect(GOOGLE_PROMPT_SCRIPT).toBe('https://accounts.google.com/gsi/client');
    const loaders = files.filter(({ text }) => /script\.src = GOOGLE_PROMPT_SCRIPT/.test(text));
    expect(loaders.map(({ file }) => file)).toEqual([prompt]);
    // Nothing else puts a script from anywhere but Gaff on a page, but DocuSeal's, which only the
    // pages a lease is signed on are let run (src/lib/signing-pages.ts).
    const docuSeal = join('src', 'app', '_lease', 'DocuSeal.tsx');
    const others = files.filter(
      ({ file, text }) =>
        file !== prompt && file !== docuSeal && /createElement\(\s*['"]script['"]\s*\)/.test(text),
    );
    expect(others.map(({ file }) => file)).toEqual([]);
  });

  it('is drawn by the sign-in screen alone', () => {
    const users = files.filter(({ text }) => /from '\.\/GooglePrompt'/.test(text));
    expect(users.map(({ file }) => file)).toEqual([
      join('src', 'app', '(auth)', 'sign-in', 'SignInScreen.tsx'),
    ]);
  });

  it('never signs anyone in without a press, and goes when the screen does', () => {
    const text = readFileSync(prompt, 'utf8');
    expect(text).toMatch(/auto_select: false/);
    expect(text).not.toMatch(/auto_select: true/);
    expect(text).toMatch(/shown\?\.cancel\(\)/);
    // The credential comes back for this screen's own try.
    expect(text).toMatch(/\bnonce,\n/);
  });

  it('asks Google for nothing but who it is: no other Google service, and no tracker', () => {
    const text = readFileSync(prompt, 'utf8');
    expect(text).not.toMatch(/oauth2|initTokenClient|initCodeClient|scope/i);
    expect(text).not.toMatch(/google-analytics|googletagmanager|gtag\(|doubleclick/i);
  });

  it('is allowed by the policy only where Google sign-in is configured', async () => {
    const without = await policy({ MAP_PROVIDER: 'none' });
    expect(without).not.toContain('accounts.google.com');
    const withGoogle = await policy({
      MAP_PROVIDER: 'none',
      GOOGLE_CLIENT_ID: 'gaff-client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'a-made-up-secret',
    });
    expect(withGoogle).toContain(
      "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client;",
    );
    expect(withGoogle).toContain("frame-src 'self' https://accounts.google.com/gsi/ ");
    expect(withGoogle).toContain("connect-src 'self' https://accounts.google.com/gsi/;");
    // Only Google's sign-in paths: none of its other hosts.
    expect(withGoogle).not.toMatch(/googleapis|gstatic|\*\.google\.com/);
  });

  it('is read on the server, by the rule “Continue with Google” goes through', () => {
    const plugin = readFileSync(join('src', 'server', 'auth', 'plugin.ts'), 'utf8');
    const own = plugin.slice(plugin.indexOf('async function signInGooglePerson'));
    expect(own).toContain('handleOAuthUserInfo(ctx, {');
    // Q30: no token of Google's is handed on to be kept.
    const account = own.slice(own.indexOf('account: {'), own.indexOf('source: {'));
    expect(account).not.toMatch(/idToken|accessToken|refreshToken|scope/);
    // The browser never calls the reading itself: the route is closed to it (AU12).
    const open = readFileSync(join('src', 'domain', 'auth', 'browser-routes.ts'), 'utf8');
    expect(open).not.toContain('/gaff/sign-in/google');
  });
});
