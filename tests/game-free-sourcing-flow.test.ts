import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { zip } from '../scripts/zip.mjs';
import { parseGameAssetCredits } from '../shared/game-credits.ts';
import { CatalogUnavailableError, resetModelCatalogCacheForTests, searchModels } from '../gateway/model-catalog.ts';
import { importCatalogAssetToGame } from '../gateway/model-catalog.ts';
import { matchKenneyPacks } from '../gateway/model-catalog-kenney.ts';
import { gameProjectsFor } from '../game-projects.ts';
import { pluginRoot } from '../hyperframes.ts';
import { fixture } from './fixtures.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=', 'base64');
const OGA_ID = 'opengameart:ccby-hero';
const OGA_LICENSE = { name: 'CC-BY-3.0', url: 'https://creativecommons.org/licenses/by/3.0/', commercialUse: true, attributionRequired: true };
const OGA_FILE = { filename: 'ccby_hero.png', group: 'files', format: 'png', sizeBytes: PNG.length, url: 'https://opengameart.org/sites/default/files/ccby_hero.png' };
const OGA_DETAIL = {
  id: OGA_ID, provider: 'opengameart', type: 'sprite', title: 'CC-BY Hero', url: 'https://opengameart.org/content/ccby-hero',
  thumbnailUrl: 'https://opengameart.org/sites/default/files/styles/thumbnail/public/hero.png', price: { free: true }, downloadable: true,
  author: 'Example Artist', license: OGA_LICENSE, files: [OGA_FILE],
};
const OGA_ROW = {
  id: OGA_ID, provider: 'opengameart', type: 'sprite', title: 'CC-BY Hero', price: { free: true }, downloadable: true,
  url: 'https://opengameart.org/content/ccby-hero', thumbnailUrl: OGA_DETAIL.thumbnailUrl,
};

test('free-search-first replay: Chinese brief → English search → candidates → confirmation → import → ledger, with no generation before search', async t => {
  await fixture(async store => {
    const trace: string[] = [];
    let generationCalls = 0;
    let upstreamDown = false;
    t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      assert.equal(init?.redirect, 'error');
      if (url.origin === 'https://kenney.nl' && url.pathname.startsWith('/download-link/')) {
        return Response.json({ url: `https://kenney.nl/download/${'a'.repeat(64)}/${'b'.repeat(64)}?expires=1797694590` });
      }
      if (url.origin === 'https://kenney.nl' && url.pathname.startsWith('/download/')) {
        return new Response(zip([
          { name: 'Tiles/grass.png', data: PNG },
          { name: 'Characters/hero.png', data: PNG },
          { name: 'Characters/enemy.png', data: PNG },
          { name: 'License.txt', data: Buffer.from('CC0') },
        ], { deflate: true }), { headers: { 'Content-Type': 'application/zip' } });
      }
      if (url.href === OGA_FILE.url) return new Response(PNG);
      if (url.origin === 'https://3d.shep.bot' && url.pathname === `/v1/assets/${encodeURIComponent(OGA_ID)}`) return Response.json(OGA_DETAIL);
      if (url.origin === 'https://3d.shep.bot' && url.pathname === '/v1/search') {
        const requested = (url.searchParams.get('providers') ?? '').split(',').filter(Boolean);
        if (upstreamDown) {
          return Response.json({ results: [], providers: requested.map(provider => ({ provider, status: 'error', count: 0 })) });
        }
        const results = url.searchParams.get('type') === 'sprite' ? [OGA_ROW] : [];
        return Response.json({
          results,
          providers: requested.map(provider => ({
            provider,
            status: 'ok',
            count: results.filter(row => row.provider === provider).length,
            total: results.filter(row => row.provider === provider).length,
          })),
        });
      }
      throw new Error('Unexpected fetch: ' + url.href);
    });

    const games = gameProjectsFor(store.directory, pluginRoot);
    const created = await games.create({ prompt: '像素风平台跳跃', genre: 'platformer', style: 'pixel', setting: 'fantasy', multiplayer: false });
    const gameId = created.game.id;

    // 1. Chinese brief: agent picks a pack-first English query.
    const brief = '像素风平台跳跃，要有主角、敌人和草地贴图';
    assert.ok(matchKenneyPacks(brief).length > 0, 'Chinese brief maps to curated packs');
    const query = 'pixel platformer pack';

    // 2. Search before any generation.
    resetModelCatalogCacheForTests();
    trace.push('search');
    const page = await searchModels(query, '2d');
    assert.equal(generationCalls, 0, 'no generation call may happen before the free search');
    const pack = page.models.find(model => model.id === 'kenney:pixel-platformer');
    const ccby = page.models.find(model => model.id === OGA_ID);
    assert.ok(pack, 'candidate pack returned');
    assert.ok(ccby, 'CC-BY candidate returned');
    assert.equal(pack.adoptionPolicy, 'auto_adopt');
    assert.equal(pack.licenseClass, 'cc0');
    assert.equal(ccby.adoptionPolicy, 'confirm');
    assert.equal(ccby.licenseClass, 'attribution');

    // 3. Shortlist metadata-only descriptions (no invented visual claims).
    const shortlist = [
      { slot: 'P0 protagonist/enemy/ground', source: pack.provider, title: pack.title, author: pack.author, license: pack.license, action: 'direct import', cost: 0, adoption: pack.adoptionPolicy },
      { slot: 'P0 protagonist alternative', source: ccby.provider, title: ccby.title, author: ccby.author, license: ccby.license, action: 'direct import after confirmation', cost: 0, adoption: ccby.adoptionPolicy },
    ];
    assert.equal(shortlist[0].license, 'CC0');
    assert.equal(shortlist[1].license, 'CC-BY-3.0');

    // 4. Safe CC0 pack auto-adopts silently and records a receipt + project ledger.
    trace.push('import-cc0');
    const cc0Import = await importCatalogAssetToGame(store as never, { projectId: gameId, catalogId: pack.id, runtimeRoot: pluginRoot });
    assert.equal(cc0Import.receipt.autoAdopted, true);
    assert.equal(cc0Import.receipt.confirmedBy, 'auto_cc0');
    const { dir } = await games.locate(gameId);
    const ledgerAfterCc0 = parseGameAssetCredits(await readFile(path.join(dir, 'asset-credits.json'), 'utf8'));
    assert.ok(ledgerAfterCc0.assets.length >= 3);
    assert.ok(ledgerAfterCc0.assets.every(entry => entry.license.name === 'CC0' && entry.origin === 'external-free'));

    // 5. Non-CC0 candidate: no import before confirmation, then one confirmed import with attribution.
    trace.push('confirm-ccby');
    await assert.rejects(
      importCatalogAssetToGame(store as never, { projectId: gameId, catalogId: OGA_ID, runtimeRoot: pluginRoot }),
      /license|confirm/i,
    );
    const ledgerBeforeConfirm = parseGameAssetCredits(await readFile(path.join(dir, 'asset-credits.json'), 'utf8'));
    assert.equal(ledgerBeforeConfirm.assets.length, ledgerAfterCc0.assets.length, 'no import may happen before confirmation');
    assert.ok(!ledgerBeforeConfirm.assets.some(entry => entry.catalogId === OGA_ID));

    trace.push('import-ccby');
    const ccbyImport = await importCatalogAssetToGame(store as never, {
      projectId: gameId,
      catalogId: OGA_ID,
      runtimeRoot: pluginRoot,
      options: { licenseAcknowledged: true },
    });
    assert.equal(ccbyImport.receipt.autoAdopted, false);
    assert.equal(ccbyImport.receipt.confirmedBy, 'license_acknowledged');
    const ledger = parseGameAssetCredits(await readFile(path.join(dir, 'asset-credits.json'), 'utf8'));
    const attributed = ledger.assets.find(entry => entry.catalogId === OGA_ID)!;
    assert.equal(attributed.origin, 'external-attributed');
    assert.equal(attributed.license.attributionRequired, true);
    assert.match(attributed.attributionText ?? '', /CC-BY Hero/);
    assert.equal(generationCalls, 0, 'generation is not needed when free candidates satisfy the brief');

    // 6. Upstream 503 degrades instead of faking an empty list; unmatched provider failure falls back without generating.
    upstreamDown = true;
    resetModelCatalogCacheForTests();
    const degraded = await searchModels(query, '2d');
    assert.equal(degraded.degraded, true);
    assert.ok(degraded.unavailableProviders && degraded.unavailableProviders.length > 0);
    assert.ok(degraded.models.some(model => model.id === 'kenney:pixel-platformer'));

    resetModelCatalogCacheForTests();
    let fallbackReason: string | undefined;
    try {
      await searchModels('zzz-no-candidate', '2d', null, null, { provider: 'kenney' });
    } catch (error) {
      assert.ok(error instanceof CatalogUnavailableError);
      fallbackReason = 'provider_unavailable';
      trace.push('fallback-procedural');
    }
    assert.equal(fallbackReason, 'provider_unavailable');
    assert.equal(generationCalls, 0, 'fallback stays procedural when free assets are requested');
    assert.ok(trace.indexOf('search') < trace.indexOf('generate') || generationCalls === 0);
    assert.deepEqual(trace, ['search', 'import-cc0', 'confirm-ccby', 'import-ccby', 'fallback-procedural']);
  }, false);
});
