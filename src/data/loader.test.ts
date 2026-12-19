import { afterEach, describe, expect, it, vi } from 'vitest';

const res = (status: number, body: string, type = 'application/json') => new Response(body, { status, headers: { 'content-type': type } });

describe('loader', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  it('a missing city file is "no data"; an HTML page in its place too', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u.includes('food/') ? res(404, '') : u.includes('rent/') ? res(200, '<!doctype html>', 'text/html') : res(200, '{"items":{}}'))));
    const { loadCity } = await import('./loader');
    expect(await loadCity('bolu')).toEqual({ food: null, rent: null, utilities: { items: {} } });
  });
  it('a network or server error rejects (so Retry shows) and is not cached', async () => {
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async () => (fail ? res(503, '') : res(200, '{"items":{}}'))));
    const { loadCity } = await import('./loader');
    await expect(loadCity('izmir')).rejects.toThrow();
    fail = false;
    await expect(loadCity('izmir')).resolves.toMatchObject({ rent: { items: {} } });
  });
});
