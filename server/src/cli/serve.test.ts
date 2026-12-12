import os from 'node:os';
import { expect, it, vi } from 'vitest';
import { createTestApp } from '../testing/harness.js';
import { listen } from './serve.js';

it('serves requests and closes the wildcard listener when interface enumeration is unavailable', async () => {
  const { app, close } = await createTestApp();
  const interfaces = vi.spyOn(os, 'networkInterfaces').mockImplementation(() => {
    throw new Error('interface enumeration is unavailable');
  });
  try {
    await listen(app, '0.0.0.0', 0);
    const address = app.server.address();
    if (!address || typeof address === 'string') throw new Error('expected a TCP listener');
    expect(address.address).toBe('0.0.0.0');
    const response = await fetch(`http://127.0.0.1:${address.port}/healthz`);
    expect(response.status).toBe(200);
    await response.text();
  } finally {
    interfaces.mockRestore();
    await close();
  }
  expect(app.server.listening).toBe(false);
});
