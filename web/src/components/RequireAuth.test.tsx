import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { RequireAuth, type RedirectState } from '@/components/RequireAuth';
import { strings } from '@/lib/strings';
import { mockFetch, testUser } from '@/testing/fetchMock';
import { setOnline } from '@/testing/online';
import { renderWithProviders } from '@/testing/render';

/**
 * The gate has to keep three cases apart: not yet known, not logged in, and a
 * server that cannot be asked. Only the middle one may lead to the login form.
 */

function LoginTarget() {
  const state = useLocation().state as RedirectState;
  return <p>{state.from}</p>;
}

function renderGate(route = '/protected') {
  return renderWithProviders(
    <Routes>
      <Route element={<RequireAuth />}>
        <Route path="/protected" element={<p>Geschützter Inhalt</p>} />
      </Route>
      <Route path="/login" element={<LoginTarget />} />
    </Routes>,
    { route },
  );
}

describe('RequireAuth', () => {
  it('waits while the session is being looked up', () => {
    mockFetch([{ path: '/auth/me', body: { user: testUser } }]);

    renderGate();

    expect(screen.getByText(strings.session.checking)).toBeInTheDocument();
  });

  it('shows the screen once the account is known', async () => {
    mockFetch([{ path: '/auth/me', body: { user: testUser } }]);

    renderGate();

    expect(await screen.findByText('Geschützter Inhalt')).toBeInTheDocument();
  });

  it('sends anonymous visitors to the login form', async () => {
    mockFetch([{ path: '/auth/me', status: 401, body: { error: { code: 'unauthorized' } } }]);

    const target = '/protected?source=catalogue#rating';
    renderGate(target);

    expect(await screen.findByText(target)).toBeInTheDocument();
  });

  it('does not log anyone out because the server is unreachable', async () => {
    mockFetch([{ path: '/auth/me', networkError: true }]);

    renderGate();

    expect(await screen.findByText(strings.errors.network)).toBeInTheDocument();
    expect(screen.queryByText('/protected')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.common.retry })).toBeInTheDocument();
  });

  it('blames the missing network rather than the server when the phone is offline', async () => {
    mockFetch([{ path: '/auth/me', networkError: true }]);
    setOnline(false);

    renderGate();

    expect(await screen.findByText(strings.offline.title)).toBeInTheDocument();
    expect(screen.queryByText(strings.errors.network)).not.toBeInTheDocument();
    expect(screen.queryByText('/protected')).not.toBeInTheDocument();
  });
});
