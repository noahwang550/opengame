import assert from 'node:assert/strict';
import test from 'node:test';
import { zip } from '../scripts/zip.mjs';
import {
  CatalogUnavailableError,
  resetModelCatalogCacheForTests,
  searchModels,
} from '../gateway/model-catalog.ts';
import {
  KENNEY_MAX_ZIP_BYTES,
  KENNEY_PACKS,
  kenneyPackBundle,
  matchKenneyPacks,
} from '../gateway/model-catalog-kenney.ts';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=', 'base64');

function packZip(entries: Array<{ name: string; data: Buffer }> = [
  { name: 'Tiles/grass.png', data: png },
  { name: 'Characters/hero.png', data: png },
  { name: 'License.txt', data: Buffer.from('CC0 1.0 Universal - Kenney (kenney.nl)') },
  { name: 'Construct 3/Project.c3p', data: Buffer.from('binary project') },
]) {
  return zip(entries, { deflate: true });
}

function mockKenneyFetch(t: test.TestContext, options: {
  zip?: Buffer;
  linkResponse?: () => Response;
  downloadHeaders?: Record<string, string>;
  upstream?: 'ok' | 'error' | 'partial';
  upstreamResults?: unknown[];
} = {}) {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.href);
    assert.equal(init?.redirect, 'error');
    if (url.origin === 'https://kenney.nl' && url.pathname.startsWith('/download-link/')) {
      if (options.linkResponse) return options.linkResponse();
      assert.match(url.pathname, /^\/download-link\/[a-f0-9]+$/);
      return Response.json({ url: `https://kenney.nl/download/${'a'.repeat(64)}/${'b'.repeat(64)}?expires=1797694590` });
    }
    if (url.origin === 'https://kenney.nl' && url.pathname.startsWith('/download/')) {
      return new Response(options.zip ?? packZip(), { headers: { 'Content-Type': 'application/zip', ...options.downloadHeaders } });
    }
    assert.equal(url.origin, 'https://3d.shep.bot');
    if (options.upstream === 'error') {
      return Response.json({ results: [], providers: (url.searchParams.get('providers')?.split(',') ?? ['kenney']).map(name => ({ provider: name, status: 'error', count: 0 })) });
    }
    return Response.json({
      results: options.upstreamResults ?? [],
      providers: (url.searchParams.get('providers')?.split(',') ?? ['kenney']).map(name => ({ provider: name, status: 'ok', count: 0, total: 0 })),
    });
  });
  return calls;
}

test('curated Kenney packs map the pixel platformer brief to official CC0 pack entries', () => {
  assert.ok(KENNEY_PACKS.length >= 4);
  const matched = matchKenneyPacks('pixel platformer');
  assert.ok(matched.some(pack => pack.slug === 'pixel-platformer'));
  const chinese = matchKenneyPacks('像素风平台跳跃 主角 敌人 草地贴图');
  assert.ok(chinese.some(pack => pack.slug === 'pixel-platformer'));
  assert.ok(matchKenneyPacks('zzzznonexistent').length === 0);
});

test('searchModels 2D results include downloadable Kenney pack entries with license/auto-adopt metadata', async t => {
  resetModelCatalogCacheForTests();
  mockKenneyFetch(t);
  const page = await searchModels('pixel platformer', '2d');
  const pack = page.models.find(model => model.id === 'kenney:pixel-platformer');
  assert.ok(pack, 'expected the pixel-platformer pack in 2D results');
  assert.equal(pack.provider, 'kenney');
  assert.equal(pack.downloadable, true);
  assert.equal(pack.license, 'CC0');
  assert.equal(pack.licenseClass, 'cc0');
  assert.equal(pack.commercialUse, true);
  assert.equal(pack.attributionRequired, false);
  assert.equal(pack.adoptionPolicy, 'auto_adopt');
  assert.equal(pack.sourceVerified, true);
  assert.equal(pack.reviewExpiresAt, '2027-06-16');
  assert.equal(pack.format, 'zip');
  assert.equal(pack.sourceUrl, 'https://kenney.nl/assets/pixel-platformer');
  assert.match(pack.attributionText ?? '', /Pixel Platformer/);
});

test('provider filter returns only Kenney results, excludes kits/CMS, and isolates cursors and cache', async t => {
  resetModelCatalogCacheForTests();
  const upstreamRow = {
    id: 'kenney:game-icons', provider: 'kenney', type: 'ui', title: 'Game Icons', price: { free: true }, downloadable: false,
    url: 'https://kenney.nl/assets/game-icons', thumbnailUrl: 'https://kenney.nl/media/pages/assets/game-icons/preview.png',
    license: { name: 'CC0' },
  };
  mockKenneyFetch(t, {
    upstreamResults: [upstreamRow],
  });
  const page = await searchModels('icons', '2d', null, null, { provider: 'kenney' });
  assert.ok(page.models.length > 0);
  assert.ok(page.models.every(model => model.provider === 'kenney'));
  assert.ok(page.models.every(model => !model.id.startsWith('cms:') && model.provider !== 'opengame-kits'));

  // Other providers are rejected or return only their own rows.
  const other = await searchModels('icons', '2d', null, null, { provider: 'opengameart' });
  assert.ok(other.models.every(model => model.provider === 'opengameart'));

  await assert.rejects(searchModels('icons', '2d', null, null, { provider: 'nope' }), /Unsupported provider/);
  await assert.rejects(searchModels('icons', 'audio', null, null, { provider: 'kenney' }), /Audio search is local-only/);
  await assert.rejects(searchModels('icons', 'texture', null, null, { provider: 'kenney' }), /Unsupported provider/);

  // Cursor and cache are bound to the provider.
  resetModelCatalogCacheForTests();
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.origin !== 'https://3d.shep.bot') throw new Error('unexpected fetch ' + url.href);
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Number(url.searchParams.get('limit') || 24);
    const count = Math.max(0, Math.min(limit, 30 - offset));
    return Response.json({
      results: Array.from({ length: count }, (_, index) => ({
        ...upstreamRow,
        id: `kenney:icon-${offset + index}`,
        url: `https://kenney.nl/assets/icon-${offset + index}`,
      })),
      providers: [{ provider: 'kenney', status: 'ok', count, total: 30 }],
    });
  });
  const first = await searchModels('icon', '2d', null, null, { provider: 'kenney' });
  assert.ok(first.nextCursor, 'expected a provider-scoped next cursor');
  await assert.rejects(
    searchModels('icon', '2d', first.nextCursor, null, { provider: 'opengameart' }),
    /Catalog cursor expired or invalid/,
  );
  const secondPage = await searchModels('icon', '2d', first.nextCursor, null, { provider: 'kenney' });
  assert.ok(secondPage.models.every(model => model.provider === 'kenney'));
  const ids = [...first.models, ...secondPage.models].map(model => model.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('provider upstream failure returns structured degraded results with local Kenney packs or 503 when nothing matches', async t => {
  resetModelCatalogCacheForTests();
  mockKenneyFetch(t, { upstream: 'error' });
  const degraded = await searchModels('pixel platformer', '2d', null, null, { provider: 'kenney' });
  assert.equal(degraded.degraded, true);
  assert.deepEqual(degraded.unavailableProviders, ['kenney']);
  assert.ok(degraded.models.some(model => model.id === 'kenney:pixel-platformer'));

  resetModelCatalogCacheForTests();
  mockKenneyFetch(t, { upstream: 'error' });
  await assert.rejects(
    searchModels('zzzznonexistent', '2d', null, null, { provider: 'kenney' }),
    (error: unknown) => error instanceof CatalogUnavailableError && error.unavailableProviders.includes('kenney'),
  );
});

test('Kenney pack download extracts assets safely, records provenance, and returns a CC0 receipt', async t => {
  mockKenneyFetch(t, { zip: packZip() });
  const bundle = await kenneyPackBundle('kenney:pixel-platformer');
  assert.match(bundle.folder, /^pack-[a-f0-9]{32}$/);
  assert.equal(bundle.name, 'Tiles/grass.png');
  assert.ok(bundle.contents.has('Tiles/grass.png'));
  assert.ok(bundle.contents.has('Characters/hero.png'));
  assert.ok(bundle.contents.has('License.txt'));
  assert.ok(!bundle.contents.has('Construct 3/Project.c3p'), 'unsupported project files are not extracted');
  const provenance = JSON.parse(bundle.contents.get('provenance.json')!.toString('utf8'));
  assert.equal(provenance.provider, 'kenney');
  assert.equal(provenance.licenseClass, 'cc0');
  assert.equal(provenance.packZipSha256.length, 64);
  assert.ok(provenance.files.some((file: { path: string }) => file.path === 'Tiles/grass.png'));
  const receipt = bundle.receipt;
  assert.equal(receipt.catalogId, 'kenney:pixel-platformer');
  assert.equal(receipt.provider, 'kenney');
  assert.equal(receipt.license.licenseClass, 'cc0');
  assert.equal(receipt.license.commercialUse, true);
  assert.equal(receipt.license.attributionRequired, false);
  assert.equal(receipt.author, 'Kenney');
  assert.equal(receipt.file.path, 'Tiles/grass.png');
  assert.equal(receipt.file.sha256.length, 64);
  assert.ok(receipt.files.length >= 3);
});

test('Kenney pack adapter rejects unknown packs, untrusted hosts, bad links, oversized downloads, and zip-slip archives', async t => {
  await assert.rejects(kenneyPackBundle('kenney:not-in-curated-list'), /supported Kenney pack ID/);
  await assert.rejects(kenneyPackBundle('https://kenney.nl/assets/pixel-platformer'), /supported Kenney pack ID/);

  for (const [label, linkResponse] of [
    ['untrusted host', () => Response.json({ url: 'https://evil.example/download/abc/def' })],
    ['http url', () => Response.json({ url: 'http://kenney.nl/download/abc/def' })],
    ['bad path', () => Response.json({ url: 'https://kenney.nl/assets/pixel-platformer' })],
    ['invalid json', () => new Response('not-json')],
    ['missing url', () => Response.json({})],
    ['http error', () => new Response('forbidden', { status: 403 })],
  ] as const) {
    const mock = t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
      const url = String(input);
      if (url.includes('/download-link/')) {
        const res = linkResponse();
        return res;
      }
      throw new Error('unexpected fetch ' + label);
    });
    try {
      await assert.rejects(kenneyPackBundle('kenney:pixel-platformer'));
    } finally {
      mock.mock.restore();
    }
  }

  // Zip-slip archive is rejected before extraction.
  let mock = t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = String(input);
    if (url.includes('/download-link/')) return Response.json({ url: `https://kenney.nl/download/${'a'.repeat(64)}/${'b'.repeat(64)}` });
    return new Response(zip([{ name: '../evil.png', data: png }]));
  });
  try {
    await assert.rejects(kenneyPackBundle('kenney:pixel-platformer'), /Invalid or unsupported ZIP/);
  } finally {
    mock.mock.restore();
  }

  // Oversized downloads are rejected by Content-Length and by streamed bytes.
  for (const headers of [{ 'Content-Length': String(KENNEY_MAX_ZIP_BYTES + 1) }]) {
    mock = t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
      const url = String(input);
      if (url.includes('/download-link/')) return Response.json({ url: `https://kenney.nl/download/${'a'.repeat(64)}/${'b'.repeat(64)}` });
      return new Response(Buffer.alloc(1), { headers });
    });
    try {
      await assert.rejects(kenneyPackBundle('kenney:pixel-platformer'), /exceeds size limit/);
    } finally {
      mock.mock.restore();
    }
  }

  // A zip with no supported assets is rejected.
  mock = t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = String(input);
    if (url.includes('/download-link/')) return Response.json({ url: `https://kenney.nl/download/${'a'.repeat(64)}/${'b'.repeat(64)}` });
    return new Response(zip([{ name: 'Project.c3p', data: Buffer.from('binary') }]));
  });
  try {
    await assert.rejects(kenneyPackBundle('kenney:pixel-platformer'), /no supported asset files/);
  } finally {
    mock.mock.restore();
  }
});
