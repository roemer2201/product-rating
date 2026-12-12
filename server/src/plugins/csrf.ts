import type { FastifyInstance, FastifyRequest } from 'fastify';
import { OriginRejectedError } from '../services/errors.js';
import { SESSION_COOKIE } from '../services/sessions.js';

/**
 * Origin check for every writing request.
 *
 * `SameSite=Lax` already keeps the session cookie away from cross-site POSTs
 * in current browsers, but it is one setting away from being the only defence.
 * The second lock is cheap: a writing request has to carry an `Origin` (or at
 * least a `Referer`) that belongs to this instance. No token round trip is
 * needed, which suits an API the PWA talks to with `fetch`.
 *
 * Allowed are `server.base_url` and everything in `server.trusted_origins` —
 * the latter exists for the Vite dev server, which sends its own origin
 * through the proxy.
 */

const WRITING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Normalises to scheme://host[:port], or `null` if unparsable. */
export function originOf(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** Every origin considered part of this instance. */
export function allowedOrigins(baseUrl: string, trusted: readonly string[]): Set<string> {
  const origins = new Set<string>();

  const base = originOf(baseUrl);
  if (base !== null) origins.add(base);

  for (const entry of trusted) {
    const origin = originOf(entry);
    if (origin !== null) origins.add(origin);
  }

  return origins;
}

// Fastify applies the configured proxy policy to both fields. The resulting
// address is a diagnostic hint only and never grants access.
function requestOrigin({ host, protocol }: FastifyRequest): string | null {
  if (protocol !== 'http' && protocol !== 'https') return null;
  if (!host || host.length > 260 || !/^[a-zA-Z0-9.:[\]_-]+$/.test(host)) return null;
  return originOf(`${protocol}://${host}`);
}

const MISMATCH_HINT_LIMIT = 8;

export function registerCsrfGuard(app: FastifyInstance): void {
  const origins = allowedOrigins(app.config.server.base_url, app.config.server.trusted_origins);

  // Use a one-based position here. An ignored URL can contain credentials,
  // query parameters or an opaque payload that must stay out of the log.
  for (const [index, entry] of app.config.server.trusted_origins.entries()) {
    if (originOf(entry) === null) {
      app.log.warn(
        { event: 'csrf.ignored_origin', position: index + 1 },
        'server.trusted_origins entry ignored, only http and https origins are allowed',
      );
    }
  }

  const expected = [...origins];
  const reported = new Set<string>();

  function reportMismatch(request: FastifyRequest): void {
    if (reported.size >= MISMATCH_HINT_LIMIT || request.routeOptions.url === '/healthz') return;
    const arrived = requestOrigin(request);
    if (arrived === null || origins.has(arrived) || reported.has(arrived)) return;
    reported.add(arrived);
    request.log.warn(
      { event: 'csrf.address_mismatch', arrived, expected },
      'unexpected request address, check the public URL in server.base_url and proxy settings',
    );
  }

  app.addHook('onRequest', async (request) => {
    reportMismatch(request);
    if (!WRITING_METHODS.has(request.method)) return;

    const header = request.headers.origin ?? request.headers.referer;
    if (header === undefined) {
      // Browsers send `Origin` on every writing fetch; its absence points at a
      // non-browser client, which has no ambient cookie to abuse.
      if (request.cookies[SESSION_COOKIE] === undefined) return;
      request.log.warn(
        { event: 'csrf.reject', reason: 'no_origin', expected },
        'session request without Origin or Referer, check whether a proxy removes these headers',
      );
      throw new OriginRejectedError('missing Origin and Referer on a writing request', {
        reason: 'no_origin',
      });
    }

    const origin = originOf(header);
    if (origin === null || !origins.has(origin)) {
      // A Referer may include a private path or query. Never log the raw header.
      request.log.warn(
        { event: 'csrf.reject', reason: 'unknown_origin', received: origin, expected },
        'request origin is not allowed, check the public URL in server.base_url',
      );
      throw new OriginRejectedError('request origin is not allowed', { reason: 'unknown_origin' });
    }
  });
}
