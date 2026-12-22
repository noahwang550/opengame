import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { zip } from '../scripts/zip.mjs';
import { readProjectZip } from '../shared/project-zip.ts';
import { parseGameAssetCredits } from '../shared/game-credits.ts';
import { GameError, gameProjectsFor } from '../game-projects.ts';
import { importCatalogAssetToGame } from '../gateway/model-catalog.ts';
import { buildPublishBundle } from '../gateway/web-publish-bundle.ts';
import { pluginRoot } from '../hyperframes.ts';
import { fixture } from './fixtures.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=', 'base64');

function kenneyZip() {
  return zip([
    { name: 'Tiles/grass.png', data: PNG },
    { name: 'Characters/hero.png', data: PNG },
    { name: 'License.txt', data: Buffer.from('CC0 1.0 Universal - Kenney') },
  ], { deflate: true });
}

function mockKenney(t: test.TestContext) {
  return t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(init?.redirect, 'error');
    if (url.origin === 'https://kenney.nl' && url.pathname.startsWith('/download-link/')) {
      return Response.json({ url: `https://kenney.nl/download/${'a'.repeat(64)}/${'b'.repeat(64)}?expires=1797694590` });
    }
    if (url.origin === 'https://kenney.nl' && url.pathname.startsWith('/download/')) {
      return new Response(kenneyZip(), { headers: { 'Content-Type': 'application/zip' } });
    }
    throw new Error('Unexpected fetch in Kenney test: ' + url.href);
  });
}

async function createGame(store: { directory: string }, files: Record<string, string> = {}) {
  const games = gameProjectsFor(store.directory, pluginRoot);
  const created = await games.create({ prompt: 'Provenance test game', genre: 'casual', style: 'pixel', setting: 'retro', multiplayer: false });
  const indexHtml = files['index.html'] ?? '<!doctype html><html><body><canvas id="c"></canvas><script src="./main.js"></script></body></html>';
  await games.write(created.game.id, [
    { path: 'index.html', content: indexHtml },
    { path: 'main.js', content: files['main.js'] ?? 'console.log("ready");\n' },
    { path: 'style.css', content: 'html,body{margin:0;height:100%}\n' },
  ]);
  return { games, gameId: created.game.id };
}

test('catalog import writes real files, SHA-256 ledger entries, sidecar provenance, and manifest provenance summary', async t => {
  await fixture(async store => {
    mockKenney(t);
    const { games, gameId } = await createGame(store, {
      'index.html': '<!doctype html><html><body><img src="./assets/catalog/x/Tiles/grass.png" alt=""><script src="./main.js"></script></body></html>',
    });
    const imported = await importCatalogAssetToGame(store as never, {
      projectId: gameId,
      catalogId: 'kenney:pixel-platformer',
      runtimeRoot: pluginRoot,
    });
    assert.equal(imported.ledgerPath, 'asset-credits.json');
    assert.equal(imported.catalogId, 'kenney:pixel-platformer');
    assert.equal(imported.receipt.autoAdopted, true);
    assert.equal(imported.receipt.confirmedBy, 'auto_cc0');
    assert.ok(imported.files.some(file => file.endsWith('/Tiles/grass.png')));
    assert.ok(imported.files.some(file => file.endsWith('/provenance.json')));

    const { dir } = await games.locate(gameId);
    const grassPath = imported.files.find(file => file.endsWith('/Tiles/grass.png'))!;
    const grassBytes = await readFile(path.join(dir, grassPath));
    assert.deepEqual(grassBytes, PNG);
    assert.equal((await stat(path.join(dir, grassPath))).isFile(), true);
    const sidecarPath = imported.files.find(file => file.endsWith('/provenance.json'))!;
    const sidecar = JSON.parse(await readFile(path.join(dir, sidecarPath), 'utf8'));
    assert.equal(sidecar.provider, 'kenney');
    assert.equal(sidecar.licenseClass, 'cc0');
    assert.equal(sidecar.attributionText.includes('Pixel Platformer'), true);

    const ledger = parseGameAssetCredits(await readFile(path.join(dir, 'asset-credits.json'), 'utf8'));
    assert.equal(ledger.assets.length, 3);
    const grassCredit = ledger.assets.find(entry => entry.file.endsWith('/Tiles/grass.png'))!;
    assert.equal(grassCredit.sha256, createHash('sha256').update(PNG).digest('hex'));
    assert.equal(grassCredit.bytes, PNG.length);
    assert.equal(grassCredit.origin, 'external-free');
    assert.equal(grassCredit.provider, 'kenney');
    assert.equal(grassCredit.author, 'Kenney');
    assert.equal(grassCredit.sourceUrl, 'https://kenney.nl/assets/pixel-platformer');
    assert.equal(grassCredit.catalogId, 'kenney:pixel-platformer');
    assert.equal(grassCredit.license.name, 'CC0');
    assert.equal(grassCredit.license.licenseClass, 'cc0');
    assert.equal(grassCredit.license.commercialUse, true);
    assert.equal(grassCredit.license.attributionRequired, false);
    assert.equal(grassCredit.confirmedBy, 'auto_cc0');

    // Acquiring the same pack again is idempotent and keeps one ledger entry per file.
    const second = await importCatalogAssetToGame(store as never, {
      projectId: gameId,
      catalogId: 'kenney:pixel-platformer',
      runtimeRoot: pluginRoot,
    });
    assert.equal(second.folder, imported.folder);
    const ledgerAgain = parseGameAssetCredits(await readFile(path.join(dir, 'asset-credits.json'), 'utf8'));
    assert.equal(ledgerAgain.assets.length, 3);

    // opendesign_project_read(includeAssetManifest=true) exposes provenance and license info.
    const detail = await games.detail(gameId, { includeAssetManifest: true });
    assert.ok(detail.assetManifest?.provenance);
    assert.equal(detail.assetManifest.provenance.recorded, 3);
    assert.deepEqual(detail.assetManifest.provenance.unknownLicense, []);
    assert.deepEqual(detail.assetManifest.provenance.attributionRequired, []);
    const manifestAsset = detail.assetManifest.assets.find(asset => asset.path?.endsWith('/Tiles/grass.png'));
    assert.ok(manifestAsset, 'manifest should include the imported pack file');
    assert.equal(manifestAsset.license, 'CC0');
    assert.equal(manifestAsset.licenseClass, 'cc0');
    assert.equal(manifestAsset.author, 'Kenney');
    assert.equal(manifestAsset.sourceUrl, 'https://kenney.nl/assets/pixel-platformer');
    assert.equal(manifestAsset.origin, 'external-free');

    // Validate stays green for recorded CC0 assets.
    const validation = await games.validate(gameId);
    assert.equal(validation.passed, true);
    assert.ok(!validation.warnings.some(warning => warning.includes('unknown or missing license')));
    const strict = await games.validate(gameId, { requireProvenance: true });
    assert.equal(strict.passed, true);
  }, false);
});

test('zip and cloud_web exports include credits.json, credits.html, and an index credits link; playable blocks attribution assets', async t => {
  await fixture(async store => {
    const { games, gameId } = await createGame(store, {
      'index.html': '<!doctype html><html><body><canvas id="c"></canvas><script src="./main.js"></script></body></html>',
    });
    const { dir } = await games.locate(gameId);

    // CC0 Kenney import first.
    const kenneyMock = mockKenney(t);
    await importCatalogAssetToGame(store as never, { projectId: gameId, catalogId: 'kenney:pixel-platformer', runtimeRoot: pluginRoot });
    kenneyMock.mock.restore();

    // CC-BY OpenGameArt PNG import with acknowledgement.
    const ogaId = 'opengameart:ccby-hero';
    const ogaFile = { filename: 'ccby_hero.png', group: 'files', format: 'png', sizeBytes: PNG.length, url: 'https://opengameart.org/sites/default/files/ccby_hero.png' };
    const ogaLicense = { name: 'CC-BY-3.0', url: 'https://creativecommons.org/licenses/by/3.0/', commercialUse: true, attributionRequired: true };
    const ogaDetail = {
      id: ogaId, provider: 'opengameart', type: 'sprite', title: 'CC-BY Hero', url: 'https://opengameart.org/content/ccby-hero',
      thumbnailUrl: 'https://opengameart.org/sites/default/files/styles/thumbnail/public/hero.png', price: { free: true }, downloadable: true,
      author: 'Example Artist', license: ogaLicense, files: [ogaFile],
    };
    t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
      const url = String(input);
      if (url === ogaFile.url) return new Response(PNG);
      if (url.endsWith(`/v1/assets/${encodeURIComponent(ogaId)}`)) return Response.json(ogaDetail);
      throw new Error('Unexpected fetch: ' + url);
    });
    await assert.rejects(
      importCatalogAssetToGame(store as never, { projectId: gameId, catalogId: ogaId, runtimeRoot: pluginRoot }),
      /license|confirm/i,
      'CC-BY without acknowledgement must not be imported',
    );
    const ogaImport = await importCatalogAssetToGame(store as never, {
      projectId: gameId,
      catalogId: ogaId,
      runtimeRoot: pluginRoot,
      options: { licenseAcknowledged: true },
    });
    assert.equal(ogaImport.receipt.autoAdopted, false);
    assert.equal(ogaImport.receipt.confirmedBy, 'license_acknowledged');

    const ledger = parseGameAssetCredits(await readFile(path.join(dir, 'asset-credits.json'), 'utf8'));
    const attributed = ledger.assets.find(entry => entry.catalogId === ogaId)!;
    assert.equal(attributed.origin, 'external-attributed');
    assert.equal(attributed.attributionRequired, true);
    assert.match(attributed.attributionText ?? '', /CC-BY Hero/);
    assert.match(attributed.attributionText ?? '', /Example Artist/);
    assert.match(attributed.attributionText ?? '', /CC-BY-3\.0/);

    // Validate warns (not fails) and requireProvenance fails when license info is missing.
    const validation = await games.validate(gameId);
    assert.equal(validation.passed, true);
    assert.ok(validation.warnings.some(warning => warning.includes('Attribution is required')));

    // zip export includes readable credits.json + credits.html + a link from index.html.
    const archive = await games.exportZip(gameId);
    const entries = readProjectZip(archive.data);
    assert.ok(entries.has('credits.json'));
    assert.ok(entries.has('credits.html'));
    const exportedIndex = entries.get('index.html')!.toString('utf8');
    assert.match(exportedIndex, /credits\.html/);
    const exportedCredits = JSON.parse(entries.get('credits.json')!.toString('utf8'));
    assert.equal(exportedCredits.assets.length, ledger.assets.length);
    assert.ok(exportedCredits.assets.some((entry: { file: string }) => entry.file.endsWith('/Tiles/grass.png')));
    assert.ok(exportedCredits.assets.some((entry: { catalogId: string }) => entry.catalogId === ogaId));
    const html = entries.get('credits.html')!.toString('utf8');
    assert.match(html, /CC-BY Hero/);
    assert.match(html, /Example Artist/);
    assert.match(html, /https:\/\/opengameart\.org\/content\/ccby-hero/);
    assert.match(html, /https:\/\/creativecommons\.org\/licenses\/by\/3\.0\//);
    assert.match(html, /Changes:/);
    assert.match(html, /Pixel Platformer/);

    // cloud_web bundle has credits files and entry link too.
    const bundle = await buildPublishBundle({
      kind: 'game',
      targetId: gameId,
      dataDirectory: store.directory,
      sourcePath: dir,
      entryPath: 'index.html',
      title: 'Provenance test game',
      injectWebSdk: false,
    });
    const bundleFiles = new Map(bundle.files.map(file => [file.file, file.data]));
    assert.ok(bundleFiles.has('credits.json'));
    assert.ok(bundleFiles.has('credits.html'));
    assert.match(bundleFiles.get('index.html')!.toString('utf8'), /credits\.html/);
    assert.ok(!bundleFiles.has('asset-credits.json'), 'raw ledger is replaced by readable credits.json');
    const bundleCredits = JSON.parse(bundleFiles.get('credits.json')!.toString('utf8'));
    assert.equal(bundleCredits.assets.length, ledger.assets.length);

    // Single-HTML playable export blocks attribution-required assets.
    await assert.rejects(
      games.exportChannel(gameId, { format: 'playable' }),
      (error: unknown) => error instanceof GameError && error.code === 'GAME_EXPORT_ATTRIBUTION_REQUIRED',
    );

    // Direct validate with requireProvenance fails for unknown-license ledger entries.
    await mkdir(path.join(dir, 'assets'), { recursive: true });
    await writeFile(path.join(dir, 'assets', 'unknown.txt'), 'hand-installed file', 'utf8');
    const ledgerWithUnknown = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      assets: [{ file: 'assets/unknown.txt', sha256: createHash('sha256').update('hand-installed file').digest('hex'), origin: 'user-provided', license: {} }],
    };
    await writeFile(path.join(dir, 'asset-credits.json'), JSON.stringify(ledgerWithUnknown), 'utf8');
    const loose = await games.validate(gameId);
    assert.equal(loose.passed, true);
    assert.ok(loose.warnings.some(warning => warning.includes('unknown or missing license')));
    const strict = await games.validate(gameId, { requireProvenance: true });
    assert.equal(strict.passed, false);
    assert.ok(strict.diagnostics.some(diagnostic => diagnostic.code === 'ASSET_LICENSE_UNKNOWN'));
  }, false);
});

test('taptap H5 export includes credits.json with attribution fields and a reachable credits page', async t => {
  await fixture(async store => {
    const { games, gameId } = await createGame(store, {
      'index.html': '<!doctype html><html><body><canvas id="c"></canvas><script src="./main.js"></script></body></html>',
    });
    const ogaId = 'opengameart:ccby-hero';
    const ogaFile = { filename: 'ccby_hero.png', group: 'files', format: 'png', sizeBytes: PNG.length, url: 'https://opengameart.org/sites/default/files/ccby_hero.png' };
    const ogaLicense = { name: 'CC-BY-3.0', url: 'https://creativecommons.org/licenses/by/3.0/', commercialUse: true, attributionRequired: true };
    const ogaDetail = {
      id: ogaId, provider: 'opengameart', type: 'sprite', title: 'CC-BY Hero', url: 'https://opengameart.org/content/ccby-hero',
      thumbnailUrl: 'https://opengameart.org/sites/default/files/styles/thumbnail/public/hero.png', price: { free: true }, downloadable: true,
      author: 'Example Artist', license: ogaLicense, files: [ogaFile],
    };
    t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
      const url = String(input);
      if (url === ogaFile.url) return new Response(PNG);
      if (url.endsWith(`/v1/assets/${encodeURIComponent(ogaId)}`)) return Response.json(ogaDetail);
      throw new Error('Unexpected fetch: ' + url);
    });
    await importCatalogAssetToGame(store as never, {
      projectId: gameId,
      catalogId: ogaId,
      runtimeRoot: pluginRoot,
      options: { licenseAcknowledged: true },
    });

    const exported = await games.exportChannel(gameId, { format: 'taptap' });
    const entries = readProjectZip(exported.data);
    const folder = exported.fileName.replace(/-taptap\.zip$/, '');
    assert.ok(entries.has(`${folder}/index.html`));
    assert.ok(entries.has(`${folder}/credits.json`));
    assert.ok(entries.has(`${folder}/credits.html`));
    assert.ok(!entries.has(`${folder}/asset-credits.json`), 'raw ledger is replaced by readable credits.json');
    const html = entries.get(`${folder}/index.html`)!.toString('utf8');
    assert.match(html, /href="\.\/credits\.html"/);
    const credits = JSON.parse(entries.get(`${folder}/credits.json`)!.toString('utf8'));
    const attributed = credits.assets.find((entry: { catalogId?: string }) => entry.catalogId === ogaId);
    assert.ok(attributed, 'credits.json keeps the imported CC-BY asset');
    assert.equal(attributed.title, 'CC-BY Hero');
    assert.equal(attributed.author, 'Example Artist');
    assert.equal(attributed.sourceUrl, 'https://opengameart.org/content/ccby-hero');
    assert.equal(attributed.license.name, 'CC-BY-3.0');
    assert.equal(attributed.license.url, 'https://creativecommons.org/licenses/by/3.0/');
    assert.ok(Array.isArray(attributed.modifications));
    const creditsHtml = entries.get(`${folder}/credits.html`)!.toString('utf8');
    assert.match(creditsHtml, /href="\.\/credits\.json"/);
    assert.match(creditsHtml, /CC-BY Hero/);
    assert.match(creditsHtml, /Example Artist/);
    assert.match(creditsHtml, /https:\/\/creativecommons\.org\/licenses\/by\/3\.0\//);
    assert.match(creditsHtml, /Changes:/);
  }, false);
});

test('taptap H5 export without third-party assets has no added credit files', async () => {
  await fixture(async store => {
    const { games, gameId } = await createGame(store);
    const exported = await games.exportChannel(gameId, { format: 'taptap' });
    const entries = readProjectZip(exported.data);
    const folder = exported.fileName.replace(/-taptap\.zip$/, '');
    assert.ok(entries.has(`${folder}/index.html`));
    assert.ok(!entries.has(`${folder}/credits.json`));
    assert.ok(!entries.has(`${folder}/credits.html`));
    assert.ok(!entries.has(`${folder}/asset-credits.json`));
    const html = entries.get(`${folder}/index.html`)!.toString('utf8');
    assert.doesNotMatch(html, /credits\.html/);
  }, false);
});

test('playgama export includes root credits.json with attribution fields and a reachable credits page', async t => {
  await fixture(async store => {
    const { games, gameId } = await createGame(store, {
      'index.html': '<!doctype html><html><head><title>Playgama Credits</title></head><body><canvas id="c"></canvas><script src="./main.js"></script></body></html>',
    });
    const ogaId = 'opengameart:ccby-hero';
    const ogaFile = { filename: 'ccby_hero.png', group: 'files', format: 'png', sizeBytes: PNG.length, url: 'https://opengameart.org/sites/default/files/ccby_hero.png' };
    const ogaLicense = { name: 'CC-BY-3.0', url: 'https://creativecommons.org/licenses/by/3.0/', commercialUse: true, attributionRequired: true };
    const ogaDetail = {
      id: ogaId, provider: 'opengameart', type: 'sprite', title: 'CC-BY Hero', url: 'https://opengameart.org/content/ccby-hero',
      thumbnailUrl: 'https://opengameart.org/sites/default/files/styles/thumbnail/public/hero.png', price: { free: true }, downloadable: true,
      author: 'Example Artist', license: ogaLicense, files: [ogaFile],
    };
    t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
      const url = String(input);
      if (url === ogaFile.url) return new Response(PNG);
      if (url.endsWith(`/v1/assets/${encodeURIComponent(ogaId)}`)) return Response.json(ogaDetail);
      throw new Error('Unexpected fetch: ' + url);
    });
    await importCatalogAssetToGame(store as never, {
      projectId: gameId,
      catalogId: ogaId,
      runtimeRoot: pluginRoot,
      options: { licenseAcknowledged: true },
    });

    const exported = await games.exportChannel(gameId, { format: 'playgama' });
    const entries = readProjectZip(exported.data);
    assert.ok(entries.has('index.html'));
    assert.ok(entries.has('credits.json'));
    assert.ok(entries.has('credits.html'));
    assert.ok(!entries.has('asset-credits.json'), 'raw ledger is replaced by readable credits.json');
    assert.equal(exported.checks.find(check => check.id === 'entry_layout')?.tone, 'ok');
    assert.equal(exported.checks.find(check => check.id === 'ascii_filenames')?.tone, 'ok');
    assert.equal(exported.checks.find(check => check.id === 'external_resources')?.tone, 'ok');
    const html = entries.get('index.html')!.toString('utf8');
    assert.match(html, /href="\.\/credits\.html"/);
    const credits = JSON.parse(entries.get('credits.json')!.toString('utf8'));
    const attributed = credits.assets.find((entry: { catalogId?: string }) => entry.catalogId === ogaId);
    assert.ok(attributed, 'credits.json keeps the imported CC-BY asset');
    assert.equal(attributed.title, 'CC-BY Hero');
    assert.equal(attributed.author, 'Example Artist');
    assert.equal(attributed.sourceUrl, 'https://opengameart.org/content/ccby-hero');
    assert.equal(attributed.license.name, 'CC-BY-3.0');
    assert.equal(attributed.license.url, 'https://creativecommons.org/licenses/by/3.0/');
    assert.ok(Array.isArray(attributed.modifications));
    const creditsHtml = entries.get('credits.html')!.toString('utf8');
    assert.match(creditsHtml, /href="\.\/credits\.json"/);
    assert.match(creditsHtml, /CC-BY Hero/);
    assert.match(creditsHtml, /Example Artist/);
    assert.match(creditsHtml, /https:\/\/creativecommons\.org\/licenses\/by\/3\.0\//);
    assert.match(creditsHtml, /Changes:/);
  }, false);
});

test('playgama export without third-party assets has no added credit files', async () => {
  await fixture(async store => {
    const { games, gameId } = await createGame(store);
    const exported = await games.exportChannel(gameId, { format: 'playgama' });
    const entries = readProjectZip(exported.data);
    assert.ok(entries.has('index.html'));
    assert.ok(!entries.has('credits.json'));
    assert.ok(!entries.has('credits.html'));
    assert.ok(!entries.has('asset-credits.json'));
    const html = entries.get('index.html')!.toString('utf8');
    assert.doesNotMatch(html, /credits\.html/);
  }, false);
});

test('old projects without a ledger stay valid with provenance warnings only', async () => {
  await fixture(async store => {
    const { games, gameId } = await createGame(store);
    const { dir } = await games.locate(gameId);
    await mkdir(path.join(dir, 'assets'), { recursive: true });
    await writeFile(path.join(dir, 'assets', 'legacy.png'), PNG);
    const validation = await games.validate(gameId);
    assert.equal(validation.passed, true);
    assert.ok(validation.warnings.some(warning => /without recorded provenance/i.test(warning)));
    const strict = await games.validate(gameId, { requireProvenance: true });
    assert.equal(strict.passed, false);
    assert.ok(strict.diagnostics.some(diagnostic => diagnostic.code === 'ASSET_PROVENANCE_MISSING'));
  }, false);
});
