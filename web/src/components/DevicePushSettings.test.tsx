import { afterEach, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DevicePushSettings } from '@/components/DevicePushSettings';
import { strings } from '@/lib/strings';
import { mockFetch } from '@/testing/fetchMock';
import { renderWithProviders } from '@/testing/render';

const endpoint = 'https://web.push.apple.com/example';
const publicKey = 'A'.repeat(87);

afterEach(() => {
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
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', { permission: 'default' });
  vi.stubGlobal('navigator', {
    serviceWorker: {
      ready: Promise.resolve({ pushManager: { getSubscription: () => null, subscribe } }),
    },
  });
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
