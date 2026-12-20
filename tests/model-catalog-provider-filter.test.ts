import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { handler } from '../server.ts';
import { dispatchCatalogQuery } from '../catalog-service.ts';
import { assetManage } from '../gateway/capability-center.ts';
import { resetModelCatalogCacheForTests, searchModels } from '../gateway/model-catalog.ts';
import { pluginRoot } from '../hyperframes.ts';
import { fixture } from './fixtures.ts';

const polyhavenRow = {
  id: 'polyhaven:Chair', provider: 'polyhaven', title: 'Chair', type: 'model', formats: ['gltf'], price: { free: true }, downloadable: false,
  thumbnailUrl: 'https://cdn.polyhaven.com/asset_img/thumbs/Chair.png', url: 'https://polyhaven.com/a/Chair', license: { name: 'CC0' },
};
const grabRow = {
  id: 'grab3d:chair', provider: 'grab3d', title: 'Grab Chair', type: 'model', formats: ['glb'], price: { free: true }, downloadable: false,
  thumbnailUrl: 'https://grab3d.com/m/chair.png', url: 'https://grab3d.com/models/furniture/chair/', license: { name: 'CC0' },
};

function mockUpstream(t: test.TestContext) {
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://3d.shep.bot');
    assert.equal(url.pathname, '/v1/search');
    const query = url.searchParams.get('q');
    const requested = (url.searchParams.get('providers') ?? '').split(',').filter(Boolean);
    const results = query === 'partial' ? [polyhavenRow] : query === 'offline' ? [] : [polyhavenRow, grabRow];
    const providers = requested.map(provider => {
      if (query === 'offline') return { provider, status: 'error', count: 0 };
      if (query === 'partial' && provider === 'grab3d') return { provider, status: 'error', count: 0 };
      return { provider, status: 'ok', count: results.filter(row => row.provider === provider).length, total: results.filter(row => row.provider === provider).length };
    });
    return Response.json({ results, providers });
  });
}

test('provider filter is enforced across HTTP, catalog dispatch, and legacy MCP search with cache isolation', async t => {
  const local = globalThis.fetch;
  resetModelCatalogCacheForTests();
  await fixture(async store => {
    mockUpstream(t);
    const server = createServer((req, res) => { void handler(req, res, store, { runtimeRoot: pluginRoot }); });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
    const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    try {
      const poly = await (await local(`${origin}/motion-api/model-catalog/search?q=chair&dimension=3d&provider=polyhaven`)).json() as any;
      assert.equal(poly.error, undefined);
      assert.ok(poly.models.length > 0);
      assert.ok(poly.models.every((row: any) => row.provider === 'polyhaven'), 'client-side filter drops mismatched rows');
      assert.ok(!poly.models.some((row: any) => row.id === 'grab3d:chair'));

      // A second provider in the same process must not reuse the first provider's cache.
      const grab = await (await local(`${origin}/motion-api/model-catalog/search?q=chair&dimension=3d&provider=grab3d`)).json() as any;
      assert.ok(grab.models.length > 0);
      assert.ok(grab.models.every((row: any) => row.provider === 'grab3d'));

      // Local catalog dispatch (opendesign_catalog) matches HTTP IDs and order.
      const viaCatalog = await dispatchCatalogQuery(
        store,
        { kind: 'models_3d', action: 'search', query: 'chair', provider: 'polyhaven' },
        { origin, importAssets: async () => ({}) },
      ) as any;
      assert.deepEqual(viaCatalog.models.map((row: any) => row.id), poly.models.map((row: any) => row.id));
      assert.ok(viaCatalog.models.every((row: any) => row.provider === 'polyhaven'));

      // Legacy MCP search_models passes provider through the shared core.
      const legacy = await assetManage(store, { action: 'search_models', query: 'chair', dimension: '3d', provider: 'grab3d' }, undefined, origin) as any;
      assert.ok(legacy.models.length > 0);
      assert.ok(legacy.models.every((row: any) => row.provider === 'grab3d'));

      // Invalid provider / dimension combinations return HTTP 400.
      for (const url of [
        `${origin}/motion-api/model-catalog/search?q=chair&dimension=3d&provider=nope`,
        `${origin}/motion-api/model-catalog/search?q=chair&dimension=audio&provider=kenney`,
        `${origin}/motion-api/model-catalog/search?q=chair&dimension=texture&provider=kenney`,
        `${origin}/motion-api/model-catalog/search?q=chair&dimension=3d&provider=`,
      ]) {
        const bad = await local(url);
        assert.equal(bad.status, 400, url);
        const body = await bad.json() as any;
        assert.match(String(body.error), /provider|Audio search/i);
      }

      // Provider upstream failure returns structured 503 with unavailableProviders, never a fake empty list.
      resetModelCatalogCacheForTests();
      const failed = await local(`${origin}/motion-api/model-catalog/search?q=offline&dimension=3d&provider=polyhaven`);
      assert.equal(failed.status, 503);
      const failedBody = await failed.json() as any;
      assert.equal(failedBody.code, 'CATALOG_UNAVAILABLE');
      assert.deepEqual(failedBody.unavailableProviders, ['polyhaven']);

      // Partial multi-provider failure keeps successful results with degraded metadata.
      resetModelCatalogCacheForTests();
      const partial = await local(`${origin}/motion-api/model-catalog/search?q=partial&dimension=3d`);
      assert.equal(partial.status, 200);
      const partialBody = await partial.json() as any;
      assert.ok(partialBody.models.some((row: any) => row.provider === 'polyhaven'));
      assert.equal(partialBody.degraded, true);
      assert.ok(partialBody.unavailableProviders.includes('grab3d'));
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  }, false);
});

test('provider cursor is scoped to the provider and cache keys include provider', async t => {
  resetModelCatalogCacheForTests();
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = new URL(String(input));
    const providers = (url.searchParams.get('providers') ?? '').split(',').filter(Boolean);
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Number(url.searchParams.get('limit') || 24);
    const count = Math.max(0, Math.min(limit, 30 - offset));
    const results = providers.flatMap(provider => Array.from({ length: count }, (_, index) => provider === 'polyhaven'
      ? { ...polyhavenRow, id: `polyhaven:Chair-${offset + index}`, url: `https://polyhaven.com/a/Chair-${offset + index}` }
      : { ...grabRow, id: `grab3d:chair-${offset + index}`, url: `https://grab3d.com/models/furniture/chair-${offset + index}/` }));
    return Response.json({ results, providers: providers.map(provider => ({ provider, status: 'ok', count, total: 30 })) });
  });
  const first = await searchModels('chair', '3d', null, null, { provider: 'polyhaven' });
  assert.ok(first.nextCursor);
  await assert.rejects(searchModels('chair', '3d', first.nextCursor, null, { provider: 'grab3d' }), /cursor expired or invalid/i);
  const second = await searchModels('chair', '3d', first.nextCursor, null, { provider: 'polyhaven' });
  assert.ok(second.models.every(row => row.provider === 'polyhaven'));
});
