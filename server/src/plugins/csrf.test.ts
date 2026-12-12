import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUser } from '../services/users.js';
import { createTestApp, sessionCookie, TEST_ORIGIN, type TestApp } from '../testing/harness.js';
import { allowedOrigins, originOf } from './csrf.js';

/**
 * The origin check is the second lock next to `SameSite=Lax`: a writing
 * request carrying the session cookie has to come from this instance.
 */

const PASSWORD = 'a-long-enough-password';

let harness: TestApp;
let cookie: string;

async function signIn(): Promise<string> {
  await createUser(harness.app.db, harness.config, { username: 'anna', password: PASSWORD });
  const response = await harness.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { origin: TEST_ORIGIN },
    payload: { username: 'anna', password: PASSWORD },
  });
  return sessionCookie(response);
}

beforeEach(async () => {
  harness = await createTestApp();
  cookie = await signIn();
});

afterEach(async () => {
  await harness.close();
});

describe('originOf', () => {
  it('reduces a URL to its origin and reports garbage', () => {
    expect(originOf('https://rating.example.org/app?x=1')).toBe('https://rating.example.org');
    expect(originOf('http://127.0.0.1:8080')).toBe('http://127.0.0.1:8080');
    expect(originOf('not a url')).toBeNull();
  });
});

describe('origin diagnostics', () => {
  it.each([false, true])(
    'respects trust_proxy=%s without trusting the address for writes',
    async (trust_proxy) => {
      const logs: string[] = [];
      const other = await createTestApp({
        config: { server: { trust_proxy } },
        logger: {
          level: 'warn',
          stream: {
            write: (line: string) => {
              logs.push(line);
            },
          },
        },
      });
      try {
        const headers = {
          host: 'internal.test:8080',
          'x-forwarded-host': 'public.test',
          'x-forwarded-proto': 'https',
        };
        await other.app.inject({ url: '/healthz', headers: { host: 'probe.test' } });
        await other.app.inject({ url: '/api/v1/auth/me', headers });
        for (const referer of ['https://public.test/path?private=123', 'invalid?private=456']) {
          const response = await other.app.inject({
            method: 'POST',
            url: '/api/v1/auth/logout',
            headers: { ...headers, referer },
          });
          expect(response.statusCode).toBe(403);
        }
        const warnings = logs.map((line) => JSON.parse(line) as { event: string });
        expect(warnings.filter((w) => w.event === 'csrf.address_mismatch')).toEqual([
          expect.objectContaining({
            arrived: trust_proxy ? 'https://public.test' : 'http://internal.test:8080',
          }),
        ]);
        expect(warnings.filter((w) => w.event === 'csrf.reject')).toEqual([
          expect.objectContaining({ received: 'https://public.test', reason: 'unknown_origin' }),
          expect.objectContaining({ received: null, reason: 'unknown_origin' }),
        ]);
        expect(logs.join('')).not.toContain('private=');
      } finally {
        await other.close();
      }
    },
  );

  it('identifies ignored origins by position without logging private URL data', async () => {
    const logs: string[] = [];
    const other = await createTestApp({
      config: {
        server: {
          trusted_origins: [
            'capacitor://localhost',
            'http://localhost:5173',
            'ftp://user:private-password@files.test/private-path?private-token=42#private-fragment',
          ],
        },
      },
      logger: {
        level: 'warn',
        stream: {
          write: (line: string) => {
            logs.push(line);
          },
        },
      },
    });
    try {
      const warnings = logs.map((line) => JSON.parse(line) as { event: string });
      expect(warnings.filter((w) => w.event === 'csrf.ignored_origin')).toEqual([
        expect.objectContaining({ position: 1 }),
        expect.objectContaining({ position: 3 }),
      ]);
      expect(logs.join('')).not.toContain('private-');
    } finally {
      await other.close();
    }
  });
});

describe('allowedOrigins', () => {
  it('always contains base_url and adds the trusted ones', () => {
    const origins = allowedOrigins('https://rating.example.org', ['http://localhost:5173']);

    expect([...origins]).toEqual(['https://rating.example.org', 'http://localhost:5173']);
  });
});

describe('origin check', () => {
  it('rejects a writing request from a foreign origin', async () => {
    const response = await harness.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { origin: 'https://evil.example.com', cookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().error.message).toContain('origin');
  });

  it('separates a rejected origin from a missing permission', async () => {
    // The interface shows a different sentence for each: one is a wrong
    // server.base_url, the other an account that may not do this.
    const response = await harness.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { origin: 'https://evil.example.com', cookie },
    });

    expect(response.json().error.code).toBe('origin_rejected');
    expect(response.json().error.details.reason).toBe('unknown_origin');
  });

  it('rejects a cookie carrying request without any origin information', async () => {
    const response = await harness.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { cookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('origin_rejected');
    expect(response.json().error.details.reason).toBe('no_origin');
  });

  it('accepts the configured base_url', async () => {
    const response = await harness.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { origin: TEST_ORIGIN, cookie },
    });

    expect(response.statusCode).toBe(200);
  });

  it('falls back to the Referer when no Origin is sent', async () => {
    const response = await harness.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { referer: `${TEST_ORIGIN}/settings`, cookie },
    });

    expect(response.statusCode).toBe(200);
  });

  it('leaves reading requests alone', async () => {
    const response = await harness.app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { origin: 'https://evil.example.com', cookie },
    });

    expect(response.statusCode).toBe(200);
  });

  it('lets a client without any cookie through, e.g. curl or the CLI', async () => {
    const response = await harness.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'anna', password: 'wrong' },
    });

    expect(response.statusCode).toBe(401);
  });

  it('accepts an additionally configured origin', async () => {
    const other = await createTestApp({
      config: { server: { trusted_origins: ['http://localhost:5173'] } },
    });

    try {
      await createUser(other.app.db, other.config, { username: 'anna', password: PASSWORD });
      const response = await other.app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: 'http://localhost:5173' },
        payload: { username: 'anna', password: PASSWORD },
      });

      expect(response.statusCode).toBe(200);
    } finally {
      await other.close();
    }
  });
});
