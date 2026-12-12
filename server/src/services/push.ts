import { createECDH, ECDH, randomUUID } from 'node:crypto';
import { closeSync, fstatSync, openSync, readFileSync } from 'node:fs';
import { and, eq } from 'drizzle-orm';
import webPush, { type VapidKeys } from 'web-push';
import type { PushSubscriptionInput } from '@product-rating/shared';
import { ConfigError, type AppConfig } from '../config/index.js';
import type { AppDatabase } from '../db/index.js';
import { pushSettings, pushSubscriptions } from '../db/schema.js';
import { NotFoundError, ServiceError, ValidationError } from './errors.js';

export interface PushCredentials extends VapidKeys {
  subject: string;
  authorizations: Map<string, { header: string; expiresAt: number }>;
}

type StoredSubscription = typeof pushSubscriptions.$inferSelect;

// Only send to known browser push services. The client supplies the URL, so
// permitting arbitrary destinations would give it access to the server's network.
function validatedEndpoint(value: string): string {
  const url = new URL(value);
  const knownProvider =
    url.hostname.endsWith('.push.apple.com') ||
    url.hostname === 'fcm.googleapis.com' ||
    url.hostname === 'updates.push.services.mozilla.com';

  if (
    !knownProvider ||
    url.protocol !== 'https:' ||
    url.port !== '' ||
    url.username !== '' ||
    url.password !== '' ||
    url.hash !== ''
  ) {
    throw new ValidationError('unsupported push endpoint');
  }
  return url.href;
}

function readPrivateKey(path: string): Buffer {
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 128 || (stat.mode & 0o077) !== 0) {
      throw new Error('expected a small regular file with mode 0600');
    }
    const value = readFileSync(fd, 'utf8').trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
      throw new Error('expected a base64url-encoded P-256 private key');
    }
    return Buffer.from(value, 'base64url');
  } finally {
    closeSync(fd);
  }
}

export function readPushCredentials(config: AppConfig): PushCredentials | null {
  if (!config.push.enabled) return null;

  const url = new URL(config.server.base_url);
  if (url.protocol !== 'https:' || url.hostname === 'localhost') {
    throw new ConfigError('Web Push requires an HTTPS server.base_url other than localhost');
  }

  try {
    const privateKey = readPrivateKey(config.push.secret_file);
    const key = createECDH('prime256v1');
    key.setPrivateKey(privateKey);
    return {
      subject: url.origin,
      publicKey: key.getPublicKey().toString('base64url'),
      privateKey: privateKey.toString('base64url'),
      authorizations: new Map(),
    };
  } catch (error) {
    throw new ConfigError(`Push secret file is not usable: ${config.push.secret_file}`, [
      error instanceof Error ? error.message : String(error),
    ]);
  }
}

export function pushIsEnabled(db: AppDatabase): boolean {
  return db.select().from(pushSettings).where(eq(pushSettings.id, 1)).get()?.enabled === true;
}

export function setPushEnabled(db: AppDatabase, enabled: boolean): void {
  db.insert(pushSettings)
    .values({ id: 1, enabled })
    .onConflictDoUpdate({ target: pushSettings.id, set: { enabled } })
    .run();
}

export function deviceSubscriptions(db: AppDatabase, sessionId: string) {
  return db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      vapidPublicKey: pushSubscriptions.vapidPublicKey,
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.sessionId, sessionId))
    .all();
}

export function saveSubscription(db: AppDatabase, sessionId: string, input: PushSubscriptionInput) {
  const endpoint = validatedEndpoint(input.endpoint);
  const { p256dh, auth } = input.keys;
  try {
    ECDH.convertKey(p256dh, 'prime256v1', 'base64url');
  } catch {
    throw new ValidationError('invalid push encryption key');
  }

  const stored = db
    .insert(pushSubscriptions)
    .values({
      id: randomUUID(),
      sessionId,
      endpoint,
      p256dh,
      auth,
      vapidPublicKey: input.vapidPublicKey,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { p256dh, auth, vapidPublicKey: input.vapidPublicKey },
      setWhere: eq(pushSubscriptions.sessionId, sessionId),
    })
    .returning({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint })
    .get();

  if (stored === undefined) {
    throw new ServiceError(
      409,
      'push_subscription_in_use',
      'push endpoint belongs to another session',
    );
  }
  return stored;
}

export function getSubscription(db: AppDatabase, sessionId: string, id: string) {
  return db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.id, id), eq(pushSubscriptions.sessionId, sessionId)))
    .get();
}

export function removeSubscription(db: AppDatabase, sessionId: string, id: string): void {
  const result = db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.id, id), eq(pushSubscriptions.sessionId, sessionId)))
    .run();
  // Only confirm removal to the browser that owns this registration.
  if (result.changes === 0) throw new NotFoundError('push subscription not found');
}

function pushAuthorization(credentials: PushCredentials, audience: string): string {
  const now = Math.floor(Date.now() / 1000);
  const cached = credentials.authorizations.get(audience);
  if (cached && cached.expiresAt > now + 60) return cached.header;

  // Apple asks senders to reuse a VAPID token for at least an hour.
  const expiresAt = now + 12 * 60 * 60;
  const { Authorization: header } = webPush.getVapidHeaders(
    audience,
    credentials.subject,
    credentials.publicKey,
    credentials.privateKey,
    'aes128gcm',
    expiresAt,
  );
  for (const [origin, value] of credentials.authorizations) {
    if (value.expiresAt <= now) credentials.authorizations.delete(origin);
  }
  credentials.authorizations.set(audience, { header, expiresAt });
  return header;
}

export async function sendTestPush(
  db: AppDatabase,
  subscription: StoredSubscription,
  credentials: PushCredentials,
): Promise<void> {
  const endpoint = validatedEndpoint(subscription.endpoint);
  let statusCode: number;
  try {
    const details = webPush.generateRequestDetails(
      { endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify({ type: 'test' }),
      { TTL: 60, urgency: 'high' },
    );
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        ...details.headers,
        Authorization: pushAuthorization(credentials, new URL(endpoint).origin),
      },
      body: Uint8Array.from(details.body),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    statusCode = response.status;
    await response.body?.cancel();
  } catch {
    // Transport errors can include the endpoint and must not reach logs.
    throw new ServiceError(502, 'push_delivery_failed', 'unable to reach push service');
  }

  if (statusCode === 404 || statusCode === 410) {
    // A late response must not delete a newer registration for this endpoint.
    const result = db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.id, subscription.id),
          eq(pushSubscriptions.p256dh, subscription.p256dh),
          eq(pushSubscriptions.auth, subscription.auth),
          eq(pushSubscriptions.vapidPublicKey, subscription.vapidPublicKey),
        ),
      )
      .run();
    if (result.changes === 0) {
      // The client uses 410 to unsubscribe locally. Its current subscription
      // may already belong to a newer registration or a different session.
      throw new ServiceError(409, 'push_subscription_changed', 'push subscription changed');
    }
    throw new ServiceError(410, 'push_subscription_expired', 'push subscription expired');
  }

  if (statusCode < 200 || statusCode >= 300) {
    throw new ServiceError(502, 'push_delivery_failed', 'push service rejected the message', {
      upstreamStatus: statusCode,
    });
  }
}
