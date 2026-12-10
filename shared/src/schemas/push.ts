import { z } from 'zod';

export const pushToggleSchema = z.strictObject({ enabled: z.boolean() });

export const pushSubscriptionSchema = z.strictObject({
  endpoint: z.string().max(2048).pipe(z.url()),
  keys: z.strictObject({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  }),
  vapidPublicKey: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export interface PushAvailability {
  configured: boolean;
  enabled: boolean;
}

export interface PushDeviceSubscription {
  id: string;
  endpoint: string;
  vapidPublicKey: string;
}

export interface PushDeviceState extends PushAvailability {
  publicKey: string | null;
  subscriptions: PushDeviceSubscription[];
}
