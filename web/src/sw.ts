import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { pushTestMessage } from '@/lib/strings';

declare const self: ServiceWorkerGlobalScope;

const scope = new URL(self.registration.scope);
const escapedApi = `${scope.pathname}api/`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), {
    denylist: [new RegExp(`^${escapedApi}`)],
  }),
);

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification(pushTestMessage.title, {
      body: pushTestMessage.body,
      icon: new URL('icon-192.png', scope).href,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    // A second installation under the same origin may have its own worker.
    // Only focus windows controlled by this installation.
    self.clients.matchAll({ type: 'window' }).then((clients) => {
      const client = clients.find((candidate) => candidate.url.startsWith(scope.href));
      return client === undefined ? self.clients.openWindow(scope.href) : client.focus();
    }),
  );
});
