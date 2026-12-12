import { afterEach, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DevicePushSettings } from '@/components/DevicePushSettings';
import { strings } from '@/lib/strings';
import { mockFetch } from '@/testing/fetchMock';
import { renderWithProviders } from '@/testing/render';

const endpoint = 'https://web.push.apple.com/example';
const publicKey = 'A'.repeat(87);

const scope = new URL('/', window.location.origin).href;
const enabled = { configured: true, enabled: true, publicKey, subscriptions: [] };
const registered = {
  ...enabled,
  subscriptions: [{ id: 'device-1', endpoint, vapidPublicKey: publicKey }],
};

function mockWorker(ready: Promise<unknown>) {
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', { permission: 'granted' });
  vi.stubGlobal('navigator', { serviceWorker: { ready } });
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('offers device opt-in only after the instance administrator has enabled push', async () => {
  const fetchMock = mockFetch([
    { path: '/push', body: { configured: true, enabled: false, publicKey, subscriptions: [] } },
  ]);
  const { client } = renderWithProviders(<DevicePushSettings userId="anna" />);
  await waitFor(() => {
    expect(client.getQueryState(['push-device', 'anna'])?.status).toBe('success');
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: strings.push.activate })).not.toBeInTheDocument();
});

it('requests a subscription only from the activation button and registers it with the API', async () => {
  const person = userEvent.setup();
  const subscribe = vi.fn(() =>
    Promise.resolve({
      endpoint,
      options: { applicationServerKey: new Uint8Array(65).buffer },
      getKey: (name: string) => new Uint8Array(name === 'auth' ? 16 : 65).buffer,
    }),
  );
  mockWorker(Promise.resolve({ scope, pushManager: { getSubscription: () => null, subscribe } }));
  vi.stubGlobal('Notification', { permission: 'default' });
  const fetchMock = mockFetch([
    { path: '/push', body: { configured: true, enabled: true, publicKey, subscriptions: [] } },
    { path: '/push/subscriptions', method: 'PUT', body: { id: 'device-1', endpoint } },
  ]);
  renderWithProviders(<DevicePushSettings userId="anna" />);

  const button = await screen.findByRole('button', { name: strings.push.activate });
  expect(subscribe).not.toHaveBeenCalled();
  await person.click(button);
  expect(subscribe).toHaveBeenCalledWith({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  await waitFor(() => {
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(new Headers(put?.[1]?.headers).get('x-capture-owner')).toBe('anna');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      endpoint,
      keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) },
      vapidPublicKey: publicKey,
    });
  });
});

it('checks the displayed account on status, test and removal before touching the local subscription', async () => {
  const person = userEvent.setup();
  const unsubscribe = vi.fn();
  const current = {
    endpoint,
    options: { applicationServerKey: new Uint8Array(65).buffer },
    unsubscribe,
  };
  mockWorker(Promise.resolve({ scope, pushManager: { getSubscription: () => current } }));
  const requests = mockFetch([
    { path: '/push', body: registered },
    { path: '/push/subscriptions/device-1/test', method: 'POST', status: 204 },
    { path: '/push/subscriptions/device-1', method: 'DELETE', status: 401 },
  ]);
  renderWithProviders(<DevicePushSettings userId="anna" />);
  await person.click(await screen.findByRole('button', { name: strings.push.sendTest }));
  await screen.findByText(strings.push.testAccepted);
  await person.click(screen.getByRole('button', { name: strings.push.deactivate }));
  await screen.findByRole('alert');
  expect(unsubscribe).not.toHaveBeenCalled();
  expect(requests.mock.calls.map(([, init]) => init.method)).toEqual([
    'GET',
    'POST',
    'DELETE',
    'GET',
  ]);
  for (const [, init] of requests.mock.calls) {
    expect(new Headers(init.headers).get('x-capture-owner')).toBe('anna');
  }
});

it('reloads a renewed browser subscription instead of cancelling it on a stale response', async () => {
  const person = userEvent.setup();
  const unsubscribe = vi.fn();
  const options = { applicationServerKey: new Uint8Array(65).buffer };
  const getSubscription = vi.fn(() => ({ endpoint, options, unsubscribe }));
  mockWorker(Promise.resolve({ scope, pushManager: { getSubscription } }));
  mockFetch([
    { path: '/push', body: registered },
    {
      path: '/push/subscriptions/device-1/test',
      method: 'POST',
      status: 409,
      body: { error: { code: 'push_subscription_changed' } },
    },
  ]);
  renderWithProviders(<DevicePushSettings userId="anna" />);
  await person.click(await screen.findByRole('button', { name: strings.push.sendTest }));
  await screen.findByText(strings.push.subscriptionChanged);
  expect(getSubscription).toHaveBeenCalledTimes(2);
  expect(unsubscribe).not.toHaveBeenCalled();
});

it('does not use a worker that belongs to a different application on the same origin', async () => {
  const getSubscription = vi.fn(() => null);
  mockWorker(Promise.resolve({ scope: scope + 'other/', pushManager: { getSubscription } }));
  mockFetch([{ path: '/push', body: enabled }]);
  renderWithProviders(<DevicePushSettings userId="anna" />);
  await screen.findByRole('alert');
  expect(getSubscription).not.toHaveBeenCalled();
  expect(screen.queryByText(strings.push.loadingWorker)).not.toBeInTheDocument();
});

it('offers a retry instead of waiting forever and recovers when the worker becomes ready', async () => {
  let resolve!: (value: unknown) => void;
  mockWorker(
    new Promise((done) => {
      resolve = done;
    }),
  );
  mockFetch([{ path: '/push', body: enabled }]);
  vi.useFakeTimers();
  renderWithProviders(<DevicePushSettings userId="anna" />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(screen.getByText(strings.push.loadingWorker)).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(15000));
  expect(screen.getByRole('button', { name: strings.common.retry })).toBeInTheDocument();
  expect(screen.queryByText(strings.push.loadingWorker)).not.toBeInTheDocument();
  await act(async () => {
    resolve({ scope, pushManager: { getSubscription: () => null } });
  });
  expect(screen.getByRole('button', { name: strings.push.activate })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
