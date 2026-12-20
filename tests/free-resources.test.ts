import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { dispatchCatalogQuery } from '../catalog-service.ts';
import { handler } from '../server.ts';
import { dispatchCloudCatalog } from '../src/mcp/pilot-motion-kernel.ts';
import {
  FreeResourceCursorError,
  freeResourceCatalogVersion,
  getFreeResource,
  listAllFreeResources,
  queryFreeResources,
} from '../shared/free-resources/query.ts';
import { summarizeResourceLicense } from '../shared/free-resources/schema.ts';
import { pluginRoot } from '../hyperframes.ts';
import { fixture } from './fixtures.ts';

test('free resource catalog covers the reviewed attachment and preserves license risk policy', () => {
  const resources = listAllFreeResources();
  assert.equal(resources.length, 49);
  assert.equal(new Set(resources.map(resource => resource.id)).size, resources.length);
  const sections = new Set(resources.flatMap(resource => resource.provenanceRefs));
  for (const section of ['0', '1', '2', '3', '4.1', '4.2', '5', '6', '7', '8', '9', '10']) {
    assert.ok(sections.has(section), `missing attachment section ${section}`);
  }

  const byId = new Map(resources.map(resource => [resource.id, resource]));
  assert.equal(byId.get('aseprite')?.availability, 'paid');
  assert.equal(summarizeResourceLicense(byId.get('lemo-animi')!).commercial, 'forbidden');
  assert.equal(summarizeResourceLicense(byId.get('lemo-opuscar')!).commercial, 'mixed');
  assert.equal(summarizeResourceLicense(byId.get('freesound')!).commercial, 'per_item');
  assert.equal(byId.get('ironvale')?.tier, 'reference');
  assert.equal(summarizeResourceLicense(byId.get('ironvale')!).commercial, 'unknown');
  assert.equal(byId.get('open-source-ai-games-index')?.access.officialUrl, undefined);
});

test('high-risk license components stay explicit and never become a site-wide commercial claim', () => {
  const byId = new Map(listAllFreeResources().map(resource => [resource.id, resource]));
  assert.equal(summarizeResourceLicense(byId.get('itch-io-free-assets')!).commercial, 'per_item');
  assert.equal(summarizeResourceLicense(byId.get('opengameart')!).commercial, 'per_item');
  assert.equal(byId.get('mixamo')!.availability, 'account_required');
  assert.match(byId.get('mixamo')!.license.components[0].notes ?? '', /Adobe account/);
  assert.ok(byId.get('pixelfx')!.license.components.some(component => component.id === 'font' && component.commercial === 'conditional'));
  assert.equal(summarizeResourceLicense(byId.get('pixelfx')!).commercial, 'mixed');
  assert.ok(byId.get('mg-styles-15')!.license.components.some(component => /Remotion licensing terms/.test(component.license) && component.commercial === 'conditional'));
  for (const resource of listAllFreeResources()) {
    const summary = summarizeResourceLicense(resource);
    if (resource.license.scope === 'mixed') assert.equal(summary.commercial, 'mixed');
    if (resource.license.scope === 'unknown') assert.equal(summary.commercial, 'unknown');
    if (resource.tier === 'reference') assert.notEqual(summary.commercial, 'allowed');
    if (resource.license.components.some(component => component.commercial === 'unknown')) {
      assert.notEqual(summary.commercial, 'allowed');
    }
  }
});

test('free resources support bilingual search, task groups, deterministic pagination, and stale cursors', () => {
  assert.ok(queryFreeResources({ query: 'pixelcore' }).items.some(item => item.id === 'pixelcore'));
  assert.ok(queryFreeResources({ query: '像素画', locale: 'zh-CN' }).items.some(item => item.id === 'pixelorama'));
  assert.ok(queryFreeResources({ query: 'pixel' }).total >= 10);

  const assets = queryFreeResources({ role: 'assets', limit: 50 });
  assert.ok(assets.items.length > 0);
  assert.ok(assets.items.every(item => item.roles.includes('asset_source')));
  const tools = queryFreeResources({ role: 'tools', limit: 50 });
  const code = queryFreeResources({ role: 'code', limit: 50 });
  const examples = queryFreeResources({ role: 'examples', limit: 50 });
  assert.ok(assets.items.some(item => item.id === 'mixamo'));
  assert.ok(tools.items.some(item => item.id === 'mixamo'));
  assert.ok(code.items.some(item => item.id === 'three-js'));
  assert.ok(examples.items.some(item => item.id === 'three-js'));
  assert.ok(assets.items.every(item => !('components' in item)));
  assert.deepEqual(queryFreeResources({ license: 'forbidden', limit: 50 }).items.map(item => item.id), ['lemo-animi']);

  const seen = new Set<string>();
  let cursor: string | null | undefined;
  do {
    const page = queryFreeResources({ limit: 17, cursor: cursor ?? undefined });
    assert.equal(page.total, 49);
    for (const item of page.items) seen.add(item.id);
    cursor = page.nextCursor;
  } while (cursor);
  assert.equal(seen.size, 49);

  const first = queryFreeResources({ limit: 5 });
  assert.ok(first.nextCursor);
  assert.throws(
    () => queryFreeResources({ query: 'pixel', cursor: first.nextCursor! }),
    (error: unknown) => error instanceof FreeResourceCursorError && error.code === 'CURSOR_STALE',
  );

  const expired = queryFreeResources({ query: 'kenney', now: '2027-07-01' }).items[0];
  assert.equal(expired?.review.expires, true);
  assert.equal(expired?.review.status, 'needs_review');
});

test('free resource details expose license components without inventing automation capability', () => {
  const detail = getFreeResource('pixelfx');
  assert.ok(detail);
  assert.equal(detail.resource.license.scope, 'mixed');
  assert.ok(detail.resource.license.components.some(component => component.id === 'font'));
  assert.deepEqual(detail.derived.availableAgentActions, ['explain_license', 'suggest_next_step']);
  assert.equal(detail.derived.canJumpToNativeCatalog, false);
  assert.equal(detail.derived.review.expires, false);
  const expired = getFreeResource('pixelfx', { now: '2027-07-01' })!;
  assert.equal(expired.resource.review.status, 'needs_review');
  assert.equal(expired.derived.review.status, 'needs_review');
  assert.equal(expired.derived.review.expires, true);
  assert.deepEqual(expired.derived.availableAgentActions, ['explain_license']);
  assert.equal(getFreeResource('missing-resource'), undefined);
});

test('native catalog mappings cover six reviewed providers and share one review-expiry gate', () => {
  const resources = listAllFreeResources();
  const mapped = resources.filter(resource => (resource.access.nativeCatalogs ?? []).length > 0);
  assert.deepEqual(mapped.map(resource => resource.id).sort(), ['ambientcg', 'itch-io-free-assets', 'kenney', 'opengameart', 'poly-haven', 'polyfork']);
  const mappingPairs = mapped.flatMap(resource => (resource.access.nativeCatalogs ?? []).map(mapping => resource.id + ':' + mapping.dimension + ':' + mapping.provider)).sort();
  assert.deepEqual(mappingPairs, [
    'ambientcg:texture:ambientcg',
    'itch-io-free-assets:2d:itchio',
    'kenney:2d:kenney',
    'opengameart:2d:opengameart',
    'opengameart:3d:opengameart',
    'poly-haven:3d:polyhaven',
    'poly-haven:texture:polyhaven',
    'polyfork:3d:polyfork',
  ]);
  assert.ok(mapped.every(resource => resource.tier === 'formal' && resource.review.status === 'verified' && resource.roles.includes('asset_source')));

  const kenney = getFreeResource('kenney')!;
  assert.equal(kenney.derived.canJumpToNativeCatalog, true);
  assert.deepEqual(kenney.derived.nativeCatalogs, [{ dimension: '2d', provider: 'kenney', seedQuery: 'platformer pack' }]);
  assert.deepEqual(kenney.derived.searchCalls, [{ kind: 'models_2d', provider: 'kenney', query: 'platformer pack' }]);
  assert.deepEqual(kenney.derived.availableAgentActions, ['explain_license', 'suggest_next_step', 'search_registered_catalog']);

  const expired = getFreeResource('kenney', { now: '2027-07-01' })!;
  assert.equal(expired.derived.canJumpToNativeCatalog, false);
  assert.deepEqual(expired.derived.nativeCatalogs, []);
  assert.deepEqual(expired.derived.searchCalls, []);
  assert.deepEqual(expired.derived.availableAgentActions, ['explain_license']);
  const expiredList = queryFreeResources({ query: 'kenney', now: '2027-07-01' }).items[0];
  assert.equal(expiredList.review.expires, true);
  assert.equal(expiredList.nativeCatalogs, undefined);
  const freshList = queryFreeResources({ query: 'kenney' }).items[0];
  assert.deepEqual(freshList.nativeCatalogs, kenney.derived.nativeCatalogs);

  const unmapped = getFreeResource('pixelfx')!;
  assert.equal(unmapped.derived.canJumpToNativeCatalog, false);
  assert.deepEqual(unmapped.derived.nativeCatalogs, []);
  assert.ok(!unmapped.derived.availableAgentActions.includes('search_registered_catalog'));
});

test('free resource validator rejects invalid native catalog mappings and expired reviews', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const pathModule = await import('node:path');
  const base = JSON.parse(await readFile(new URL('../shared/free-resources/data.json', import.meta.url), 'utf8'));
  const dir = await mkdtemp(pathModule.join(os.tmpdir(), 'free-resources-validator-'));
  const script = new URL('../scripts/validate-free-resources.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  try {
    const cases: Array<[string, (data: any) => void, RegExp]> = [
      ['audio mapping', data => { data.resources[0].access.nativeCatalogs = [{ dimension: 'audio', provider: 'kenney', seedQuery: 'jump' }]; }, /unsupported native catalog dimension audio|not an asset_source/],
      ['unknown provider', data => { data.resources.find((item: any) => item.id === 'kenney').access.nativeCatalogs = [{ dimension: '2d', provider: 'example', seedQuery: 'pack' }]; }, /unsupported native catalog provider/],
      ['dimension mismatch', data => { data.resources.find((item: any) => item.id === 'kenney').access.nativeCatalogs = [{ dimension: '3d', provider: 'kenney', seedQuery: 'pack' }]; }, /unsupported dimension 3d/],
      ['expired review', data => { const item = data.resources.find((entry: any) => entry.id === 'kenney'); item.review.nextReviewAt = '2020-01-01'; }, /expired review/],
      ['missing seed query', data => { data.resources.find((item: any) => item.id === 'kenney').access.nativeCatalogs = [{ dimension: '2d', provider: 'kenney' }]; }, /seedQuery/],
      ['legacy single mapping', data => { data.resources.find((item: any) => item.id === 'kenney').access.nativeCatalog = { dimension: '2d', provider: 'kenney', seedQuery: 'pack' }; }, /nativeCatalog is retired/],
      ['reference tier mapping', data => { const item = data.resources.find((entry: any) => entry.tier === 'reference'); item.access.nativeCatalogs = [{ dimension: '2d', provider: 'kenney', seedQuery: 'pack' }]; }, /not formal|not an asset_source/],
    ];
    for (const [label, mutate, expected] of cases) {
      const copy = structuredClone(base);
      mutate(copy);
      copy.catalogVersion = createHash('sha256').update(JSON.stringify(copy.resources)).digest('hex').slice(0, 16);
      const file = pathModule.join(dir, label.replace(/[^a-z0-9]+/gi, '-') + '.json');
      await writeFile(file, JSON.stringify(copy));
      const result = spawnSync(process.execPath, ['--experimental-strip-types', script, '--data=' + file], { encoding: 'utf8' });
      assert.notEqual(result.status, 0, label + ' must be rejected');
      assert.match(result.stderr + result.stdout, expected, label + ' error message');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('local and cloud catalog dispatch return the same free resource results', async () => {
  const local = await dispatchCatalogQuery(
    {} as never,
    { kind: 'free_resources', action: 'search', query: 'pixel', limit: 50 },
    { origin: 'http://127.0.0.1:4173', importAssets: async () => ({}) },
  ) as { items: Array<{ id: string }>; total: number; catalogVersion: string };
  const cloud = await dispatchCloudCatalog(
    {} as never,
    {} as never,
    { kind: 'free_resources', action: 'search', query: 'pixel', limit: 50 },
  ) as { items: Array<{ id: string }>; total: number; catalogVersion: string };
  assert.deepEqual(local.items.map(item => item.id), cloud.items.map(item => item.id));
  assert.equal(local.total, cloud.total);
  assert.equal(local.catalogVersion, cloud.catalogVersion);
  assert.ok(local.items.every(item => !('components' in item)));

  const detail = await dispatchCloudCatalog({} as never, {} as never, {
    kind: 'free_resources',
    action: 'get',
    id: 'pixelfx',
  });
  assert.equal((detail.resource as { id: string }).id, 'pixelfx');
});

test('local Studio free-resource REST endpoints return ETags and CURSOR_STALE responses', async t => {
  await fixture(async store => {
    const server = createServer((req, res) => { void handler(req, res, store, { runtimeRoot: pluginRoot }); });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
    const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const local = globalThis.fetch;
    const firstResponse = await local(`${origin}/motion-api/free-resources?q=pixelfx&locale=zh-CN`);
    assert.equal(firstResponse.status, 200);
    assert.equal(firstResponse.headers.get('etag'), `"${freeResourceCatalogVersion()}"`);
    assert.equal(firstResponse.headers.get('cache-control'), 'public, max-age=300');
    const page = await firstResponse.json() as { items: Array<{ id: string; title: string }> };
    assert.deepEqual(page.items.map(item => item.id), ['pixelfx']);
    assert.equal(page.items[0].title, 'pixelfx');

    const detailResponse = await local(`${origin}/motion-api/free-resources/pixelfx`);
    assert.equal(detailResponse.status, 200);
    assert.equal(detailResponse.headers.get('etag'), `"${freeResourceCatalogVersion()}"`);
    const detail = await detailResponse.json() as { resource: { id: string }; derived: { licenseSummary: { commercial: string } } };
    assert.equal(detail.resource.id, 'pixelfx');
    assert.equal(detail.derived.licenseSummary.commercial, 'mixed');

    const missing = await local(`${origin}/motion-api/free-resources/unknown-resource`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json() as { error: { code: string } }).error.code, 'NOT_FOUND');

    const fullPage = await (await local(`${origin}/motion-api/free-resources?limit=5`)).json() as { nextCursor: string };
    const stale = await local(`${origin}/motion-api/free-resources?q=pixel&cursor=${encodeURIComponent(fullPage.nextCursor)}`);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json() as { error: { code: string } }).error.code, 'CURSOR_STALE');
  }, false);
});
