import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  pushSubscriptionSchema,
  pushToggleSchema,
  type PushAvailability,
  type PushDeviceState,
} from '@product-rating/shared';
import { currentUser } from '../plugins/auth.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
} from '../services/errors.js';
import {
  deviceSubscriptions,
  getSubscription,
  pushIsEnabled,
  removeSubscription,
  saveSubscription,
  sendTestPush,
  setPushEnabled,
  type PushCredentials,
} from '../services/push.js';
import { RateLimiter } from '../services/rateLimit.js';

const deviceParams = z.strictObject({ id: z.uuid() });

function sessionId(request: FastifyRequest): string {
  if (request.session === null) throw new UnauthorizedError();
  return request.session.id;
}

export function registerPushRoutes(
  app: FastifyInstance,
  credentials: PushCredentials | null,
): void {
  const testLimiter = new RateLimiter(3);
  const requireUser = { preHandler: app.requireUser };
  const requireAdmin = { preHandler: app.requireAdmin };

  const status = (): PushAvailability => ({
    configured: credentials !== null,
    enabled: credentials !== null && pushIsEnabled(app.db),
  });

  function requireEnabled(): PushCredentials {
    if (credentials === null || !pushIsEnabled(app.db)) {
      throw new ForbiddenError('push notifications are disabled');
    }
    return credentials;
  }

  app.get('/api/v1/admin/push', requireAdmin, async () => status());

  app.patch('/api/v1/admin/push', requireAdmin, async (request) => {
    const { enabled } = pushToggleSchema.parse(request.body);
    if (enabled && credentials === null) throw new ForbiddenError('web push is not configured');
    setPushEnabled(app.db, enabled);
    request.log.info({ enabled, by: currentUser(request).id }, 'push notification setting changed');
    return status();
  });

  app.get('/api/v1/push', requireUser, async (request, reply): Promise<PushDeviceState> => {
    reply.header('Cache-Control', 'no-store');
    return {
      ...status(),
      publicKey: credentials?.publicKey ?? null,
      subscriptions: deviceSubscriptions(app.db, sessionId(request)),
    };
  });

  app.put('/api/v1/push/subscriptions', requireUser, async (request, reply) => {
    const { publicKey } = requireEnabled();
    const input = pushSubscriptionSchema.parse(request.body);
    if (input.vapidPublicKey !== publicKey) throw new ConflictError('push credentials changed');
    reply.header('Cache-Control', 'no-store');
    return saveSubscription(app.db, sessionId(request), input);
  });

  app.delete('/api/v1/push/subscriptions/:id', requireUser, async (request, reply) => {
    const { id } = deviceParams.parse(request.params);
    removeSubscription(app.db, sessionId(request), id);
    return reply.code(204).send();
  });

  app.post('/api/v1/push/subscriptions/:id/test', requireUser, async (request, reply) => {
    const activeCredentials = requireEnabled();
    const { id } = deviceParams.parse(request.params);
    const subscription = getSubscription(app.db, sessionId(request), id);
    if (subscription === undefined) throw new NotFoundError('push subscription not found');
    if (subscription.vapidPublicKey !== activeCredentials.publicKey) {
      throw new ConflictError('push credentials changed');
    }

    testLimiter.sweep();
    const userId = currentUser(request).id;
    const decision = testLimiter.check(userId);
    if (!decision.allowed) throw new RateLimitError(decision.retryAfterSeconds);
    testLimiter.consume(userId);

    await sendTestPush(app.db, subscription, activeCredentials);
    return reply.code(204).send();
  });
}
