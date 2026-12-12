import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorNotice } from '@/components/Feedback';
import { api, errorMessage, isApiError } from '@/lib/api';
import { strings } from '@/lib/strings';

function encodeKey(key: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(key)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

function subscriptionMatches(subscription: PushSubscription, publicKey: string): boolean {
  const key = subscription.options.applicationServerKey;
  return key !== null && encodeKey(key) === publicKey;
}

export function DevicePushSettings({ userId }: { userId: string }) {
  const supported =
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const status = useQuery({
    queryKey: ['push-device', userId],
    queryFn: () => api.push.status(userId),
    staleTime: 0,
  });
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [workerFailed, setWorkerFailed] = useState(false);
  const [workerAttempt, setWorkerAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const needsWorker = status.data?.enabled === true || (status.data?.subscriptions.length ?? 0) > 0;
  useEffect(() => {
    if (!supported || !needsWorker) return;
    let active = true;
    // ready never rejects. Keep listening after the timeout so a slow first
    // installation can still finish without another tap.
    const timer = window.setTimeout(() => setWorkerFailed(true), 12000);
    void navigator.serviceWorker.ready
      .then(async (worker) => {
        if (!active) return;
        // A parent application's worker may control this subpath during setup.
        const scope = new URL(import.meta.env.BASE_URL, window.location.origin).href;
        if (worker.scope !== scope) throw new Error('unexpected service worker scope');
        const current = await worker.pushManager.getSubscription();
        if (!active) return;
        setSubscription(current);
        setRegistration(worker);
        setWorkerFailed(false);
      })
      .catch(() => {
        if (active) setWorkerFailed(true);
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [needsWorker, supported, workerAttempt]);

  const stored = status.data?.subscriptions.find(
    (entry) => entry.endpoint === subscription?.endpoint,
  );
  const publicKey = status.data?.publicKey ?? null;
  const outdated =
    subscription !== null &&
    publicKey !== null &&
    (!subscriptionMatches(subscription, publicKey) ||
      (stored !== undefined && stored.vapidPublicKey !== publicKey));

  const updateDevice = useMutation({
    networkMode: 'always',
    mutationFn: async (operation: Promise<PushSubscription | null>) => {
      const current = await operation;
      setSubscription(current);
      if (current === null || publicKey === null) return;

      const p256dh = current.getKey('p256dh');
      const auth = current.getKey('auth');
      if (p256dh === null || auth === null) throw new Error('incomplete push subscription');
      await api.push.subscribe(
        {
          endpoint: current.endpoint,
          keys: { p256dh: encodeKey(p256dh), auth: encodeKey(auth) },
          vapidPublicKey: publicKey,
        },
        userId,
      );
    },
    onSettled: async () => {
      await status.refetch();
    },
  });

  const removeDevice = useMutation({
    mutationFn: async () => {
      if (stored) {
        await api.push.unsubscribe(stored.id, userId);
      } else {
        // Even a local-only subscription may have been linked in another tab.
        const latest = await api.push.status(userId);
        if (latest.subscriptions.some((entry) => entry.endpoint === subscription?.endpoint)) return;
      }
      if (subscription) await subscription.unsubscribe();
      setSubscription(null);
    },
    onSettled: async () => {
      await status.refetch();
    },
  });

  const sendTest = useMutation({
    mutationFn: (id: string) => api.push.test(id, userId),
    onSuccess: () => setNotice(strings.push.testAccepted),
    onError: async (error) => {
      if (!isApiError(error)) return;
      if (error.code === 'push_subscription_expired' && subscription) {
        try {
          await subscription.unsubscribe();
          setSubscription(null);
        } catch {
          setNotice(strings.push.replaceSubscription);
        }
      }
      if (error.code === 'push_subscription_changed') setWorkerAttempt((attempt) => attempt + 1);
      if ([403, 404, 409, 410].includes(error.status)) await status.refetch();
    },
  });

  function activate(): void {
    if (registration === null || publicKey === null || outdated) return;
    setNotice(null);
    removeDevice.reset();
    sendTest.reset();
    // Call subscribe in the click itself. Awaiting a fetch first may lose
    // the user activation Safari requires to show the permission prompt.
    const operation = subscription
      ? Promise.resolve(subscription)
      : registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
    updateDevice.mutate(operation);
  }

  if (status.isError && !status.data) {
    return (
      <section className="section">
        <h2 className="section__title">{strings.push.title}</h2>
        <ErrorNotice message={errorMessage(status.error)} onRetry={() => void status.refetch()} />
      </section>
    );
  }
  if (!status.data || !needsWorker || (!status.data.enabled && !stored && !workerFailed))
    return null;

  const isPending = updateDevice.isPending || removeDevice.isPending || sendTest.isPending;
  const permissionDenied = supported && Notification.permission === 'denied';
  const registrationError =
    updateDevice.error && permissionDenied ? strings.push.permissionDenied : null;
  const error = updateDevice.error ?? removeDevice.error ?? sendTest.error;
  const message = registrationError ?? (error ? errorMessage(error) : null);

  return (
    <section className="section">
      <h2 className="section__title">{strings.push.title}</h2>
      {!status.data.enabled && <p>{strings.push.disabled}</p>}
      {status.data.enabled && !supported && <p>{strings.push.unsupported}</p>}
      {workerFailed && (
        <ErrorNotice
          message={strings.push.workerUnavailable}
          onRetry={() => {
            setWorkerFailed(false);
            setWorkerAttempt((attempt) => attempt + 1);
          }}
        />
      )}
      {status.data.enabled && supported && !workerFailed && registration === null && (
        <p role="status">{strings.push.loadingWorker}</p>
      )}
      {!workerFailed && registration !== null && (
        <>
          <p>
            {outdated
              ? strings.push.replaceSubscription
              : stored
                ? strings.push.enabledOnDevice
                : strings.push.disabledOnDevice}
          </p>
          <div className="form__actions">
            {status.data.enabled && !stored && !outdated && (
              <button
                type="button"
                className="button button--primary"
                disabled={isPending || permissionDenied}
                onClick={activate}
              >
                {strings.push.activate}
              </button>
            )}
            {subscription && (
              <button
                type="button"
                className="button button--quiet"
                disabled={isPending}
                onClick={() => {
                  setNotice(null);
                  updateDevice.reset();
                  sendTest.reset();
                  removeDevice.mutate();
                }}
              >
                {stored ? strings.push.deactivate : strings.push.removeLocal}
              </button>
            )}
            {status.data.enabled && stored && !outdated && !permissionDenied && (
              <button
                type="button"
                className="button button--quiet"
                disabled={isPending}
                onClick={() => {
                  setNotice(null);
                  updateDevice.reset();
                  removeDevice.reset();
                  sendTest.mutate(stored.id);
                }}
              >
                {strings.push.sendTest}
              </button>
            )}
          </div>
        </>
      )}
      {permissionDenied && !registrationError && <p>{strings.push.permissionDenied}</p>}
      {message && <ErrorNotice message={message} />}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
