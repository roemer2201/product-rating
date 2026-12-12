import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import webPush from 'web-push';
import { parseConfig } from '../config/index.js';
import { pushSubscriptions } from '../db/schema.js';
import { readPushCredentials } from '../services/push.js';
import { createUser } from '../services/users.js';
import { createTestApp, sessionCookie, type TestApp } from '../testing/harness.js';

const baseUrl = 'https://products.example.test';
const api = '/api/v1';
const password = 'a-long-enough-password';
const endpoint = 'https://web.push.apple.com/example';
let directory: string;
let keyFile: string;
let harness: TestApp | undefined;
let admin: string;
let user: string;

function headers(cookie?: string) {
  return { origin: baseUrl, ...(cookie === undefined ? {} : { cookie }) };
}

async function setup(configured: boolean) {
  harness = await createTestApp({
    config: { server: { base_url: baseUrl }, push: { enabled: configured, secret_file: keyFile } },
  });
  const { app, config } = harness;
  for (const [username, role] of [
    ['chef', 'admin'],
    ['anna', 'user'],
  ] as const) {
    await createUser(app.db, config, { username, password, role });
  }

  async function login(username: string) {
    return sessionCookie(
      await app.inject({
        method: 'POST',
        url: `${api}/auth/login`,
        headers: headers(),
        payload: { username, password },
      }),
    );
  }

  admin = await login('chef');
  user = await login('anna');
  return app;
}

function subscription(publicKey: string, url = endpoint) {
  return {
    endpoint: url,
    keys: { p256dh: webPush.generateVAPIDKeys().publicKey, auth: 'A'.repeat(22) },
    vapidPublicKey: publicKey,
  };
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'product-rating-push-'));
  keyFile = join(directory, 'vapid.key');
  writeFileSync(keyFile, webPush.generateVAPIDKeys().privateKey, { mode: 0o600 });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await harness?.close();
  harness = undefined;
  rmSync(directory, { recursive: true, force: true });
});

describe('Web Push', () => {
  it('requires server permission and a separate administrator decision', async () => {
    const app = await setup(false);
    const route = `${api}/admin/push`;
    const enable = { method: 'PATCH' as const, url: route, payload: { enabled: true } };
    expect((await app.inject(enable)).statusCode).toBe(401);
    expect((await app.inject({ ...enable, headers: headers(user) })).statusCode).toBe(403);
    expect((await app.inject({ ...enable, headers: headers(admin) })).statusCode).toBe(403);
    expect((await app.inject({ url: route, headers: headers(admin) })).json()).toEqual({
      configured: false,
      enabled: false,
    });
  });

  it('enables opt-in, scopes subscriptions to the device session and removes them on logout', async () => {
    const app = await setup(true);
    const state = () => app.inject({ url: `${api}/push`, headers: headers(user) });
    const initial = (await state()).json();
    expect(initial).toMatchObject({ configured: true, enabled: false, subscriptions: [] });
    expect(initial).not.toHaveProperty('privateKey');
    const request = {
      method: 'PUT' as const,
      url: `${api}/push/subscriptions`,
      headers: headers(user),
      payload: subscription(initial.publicKey),
    };
    expect((await app.inject(request)).statusCode).toBe(403);
    expect(
      (
        await app.inject({
          url: `${api}/admin/push`,
          method: 'PATCH',
          headers: headers(admin),
          payload: { enabled: true },
        })
      ).json(),
    ).toEqual({ configured: true, enabled: true });

    const registered = (await app.inject(request)).json();
    expect(registered).toMatchObject({ id: expect.any(String), endpoint });
    expect((await app.inject(request)).json()).toEqual(registered);
    expect((await state()).json().subscriptions).toHaveLength(1);
    const conflict = await app.inject({ ...request, headers: headers(admin) });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error.code).toBe('push_subscription_in_use');
    expect(
      (await app.inject({ url: `${api}/push`, headers: headers(admin) })).json().subscriptions,
    ).toEqual([]);
    const remove = {
      url: `${api}/push/subscriptions/${registered.id}`,
      method: 'DELETE' as const,
    };
    expect((await app.inject({ ...remove, headers: headers(admin) })).statusCode).toBe(404);
    const staleHeaders = { ...headers(user), 'x-capture-owner': 'another-account' };
    expect((await app.inject({ ...remove, headers: staleHeaders })).statusCode).toBe(401);
    expect((await state()).json().subscriptions).toHaveLength(1);
    const testUrl = `${api}/push/subscriptions/${registered.id}/test`;
    expect(
      (await app.inject({ url: testUrl, method: 'POST', headers: headers(admin) })).statusCode,
    ).toBe(404);

    const send = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 201 })));
    vi.stubGlobal('fetch', send);
    expect(
      (await app.inject({ url: testUrl, method: 'POST', headers: headers(user) })).statusCode,
    ).toBe(204);
    expect(send).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        body: expect.any(Uint8Array),
        headers: expect.objectContaining({
          Authorization: expect.stringMatching(/^vapid /),
          'Content-Encoding': 'aes128gcm',
        }),
      }),
    );

    const previousAuthorization = send.mock.calls[0];
    const second = await app.inject({ url: testUrl, method: 'POST', headers: headers(user) });
    expect(second.statusCode).toBe(204);
    expect(send.mock.calls[1]).toEqual([
      endpoint,
      expect.objectContaining({
        headers: (previousAuthorization?.[1] as RequestInit).headers,
      }),
    ]);

    const disable = {
      url: `${api}/admin/push`,
      method: 'PATCH' as const,
      headers: headers(admin),
      payload: { enabled: false },
    };
    expect((await app.inject(disable)).json().enabled).toBe(false);
    expect(
      (await app.inject({ url: testUrl, method: 'POST', headers: headers(user) })).statusCode,
    ).toBe(403);
    expect(send).toHaveBeenCalledTimes(2);

    await app.inject({ url: `${api}/auth/logout`, method: 'POST', headers: headers(user) });
    expect(app.db.select().from(pushSubscriptions).all()).toEqual([]);
  });

  it('rejects destinations outside the supported push services and drops expired subscriptions', async () => {
    const app = await setup(true);
    await app.inject({
      url: `${api}/admin/push`,
      method: 'PATCH',
      headers: headers(admin),
      payload: { enabled: true },
    });
    const { publicKey } = (await app.inject({ url: `${api}/push`, headers: headers(user) })).json();
    const register = (url: string) =>
      app.inject({
        url: `${api}/push/subscriptions`,
        method: 'PUT',
        headers: headers(user),
        payload: subscription(publicKey, url),
      });
    for (const url of [
      'https://127.0.0.1/push',
      'http://web.push.apple.com/example',
      'https://web.push.apple.com.evil.example/push',
      'https://web.push.apple.com:444/push',
    ]) {
      expect((await register(url)).statusCode).toBe(400);
    }
    const { id } = (await register(endpoint)).json();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 410 }))),
    );
    const result = await app.inject({
      url: `${api}/push/subscriptions/${id}/test`,
      method: 'POST',
      headers: headers(user),
    });
    expect(result.statusCode).toBe(410);
    expect(result.json().error.code).toBe('push_subscription_expired');
    expect(app.db.select().from(pushSubscriptions).all()).toEqual([]);
  });

  it('does not tell the client to unsubscribe when a late expiry refers to replaced keys', async () => {
    const app = await setup(true);
    await app.inject({
      url: `${api}/admin/push`,
      method: 'PATCH',
      headers: headers(admin),
      payload: { enabled: true },
    });
    const { publicKey } = (await app.inject({ url: `${api}/push`, headers: headers(user) })).json();
    const register = (payload: ReturnType<typeof subscription>) =>
      app.inject({
        url: `${api}/push/subscriptions`,
        method: 'PUT',
        headers: headers(user),
        payload,
      });
    const { id } = (await register(subscription(publicKey))).json();
    const renewed = subscription(publicKey);
    vi.stubGlobal('fetch', async () => {
      await register(renewed);
      return new Response(null, { status: 410 });
    });
    const result = await app.inject({
      url: `${api}/push/subscriptions/${id}/test`,
      method: 'POST',
      headers: headers(user),
    });
    expect(result.statusCode).toBe(409);
    expect(result.json().error.code).toBe('push_subscription_changed');
    expect(app.db.select().from(pushSubscriptions).all()).toMatchObject([renewed.keys]);
  });

  it('loads the key only when configured and rejects an exposed secret or HTTP base URL', () => {
    expect(readPushCredentials(parseConfig({}))).toBeNull();
    const push = { enabled: true, secret_file: keyFile };
    expect(() => readPushCredentials(parseConfig({ push }))).toThrow(/requires an HTTPS/);
    const config = parseConfig({ push, server: { base_url: baseUrl } });
    expect(readPushCredentials(config)?.publicKey).toHaveLength(87);

    const exposed = join(directory, 'exposed.key');
    writeFileSync(exposed, webPush.generateVAPIDKeys().privateKey, { mode: 0o640 });
    expect(() =>
      readPushCredentials({ ...config, push: { ...config.push, secret_file: exposed } }),
    ).toThrow(/not usable/);
  });
});
