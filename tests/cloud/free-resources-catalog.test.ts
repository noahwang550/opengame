import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CLOUD_API_PREFIX, LEGACY_API_PREFIX } from '../../shared/api-paths.ts';
import { InMemoryAuthCache, InMemoryAuthStore } from '../../src/auth/index.ts';
import { createApiApp } from '../../src/entrypoints/api.ts';
import { parseConfig } from '../../src/infra/config.ts';
import { createLogger } from '../../src/infra/logger.ts';
import { freeResourceCatalogVersion, queryFreeResources } from '../../shared/free-resources/query.ts';

/** Read-only catalog routes do not touch the database, storage or queues. */
function createTestApp() {
  const { app } = createApiApp({
    config: parseConfig({
      APP_PRODUCT: 'opengame',
      NODE_ENV: 'test',
      WORKER_ROLE: 'api',
      APP_PUBLIC_ORIGIN: 'https://motion.example.test',
      AUTH_MODE: 'oidc',
      OIDC_ISSUER: 'https://idp.example.test',
      OIDC_CLIENT_ID: 'openmotion-cloud',
      SESSION_SECRET: '0'.repeat(32),
      MODEL_GATEWAY_MODE: 'mock',
      DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:5432/openmotion',
      REDIS_URL: 'redis://127.0.0.1:6379',
    }),
    db: {} as never,
    storage: {} as never,
    queues: {} as never,
    eventBus: {} as never,
    authStore: new InMemoryAuthStore(),
    authCache: new InMemoryAuthCache(),
    disableWelcomeBootstrap: true,
    logger: createLogger({ level: 'error' }),
  });
  return app;
}

describe('cloud free-resource catalog HTTP routes', () => {
  it('serves versioned lists, details, 404s and CURSOR_STALE from both public prefixes', async () => {
    const app = createTestApp();
    const expected = queryFreeResources({ query: 'pixel', limit: 10 });
    for (const prefix of [LEGACY_API_PREFIX, CLOUD_API_PREFIX]) {
      const list = await app.request(`${prefix}/free-resources?q=pixel&limit=10`);
      assert.equal(list.status, 200);
      assert.equal(list.headers.get('etag'), `"${freeResourceCatalogVersion()}"`);
      assert.equal(list.headers.get('cache-control'), 'public, max-age=300');
      const page = await list.json() as { items: Array<{ id: string }>; total: number; nextCursor: string | null };
      assert.deepEqual(page.items.map(item => item.id), expected.items.map(item => item.id));
      assert.equal(page.total, expected.total);
      assert.equal(page.nextCursor, expected.nextCursor);

      const detail = await app.request(`${prefix}/free-resources/pixelfx`);
      assert.equal(detail.status, 200);
      assert.equal(detail.headers.get('etag'), `"${freeResourceCatalogVersion()}"`);
      const body = await detail.json() as { resource: { id: string; license: { components: unknown[] } } };
      assert.equal(body.resource.id, 'pixelfx');
      assert.ok(body.resource.license.components.length > 0);

      const missing = await app.request(`${prefix}/free-resources/unknown-resource`);
      assert.equal(missing.status, 404);
      assert.equal(((await missing.json()) as { error: { code: string } }).error.code, 'NOT_FOUND');

      const firstPage = await (await app.request(`${prefix}/free-resources?limit=5`)).json() as { nextCursor: string };
      const stale = await app.request(`${prefix}/free-resources?q=pixel&cursor=${encodeURIComponent(firstPage.nextCursor)}`);
      assert.equal(stale.status, 409);
      assert.equal(((await stale.json()) as { error: { code: string } }).error.code, 'CURSOR_STALE');
    }
  });
});
