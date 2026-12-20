import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { CLOUD_API_PREFIX, LEGACY_API_PREFIX } from '../../shared/api-paths.ts';
import { InMemoryAuthCache, InMemoryAuthStore } from '../../src/auth/index.ts';
import { createApiApp } from '../../src/entrypoints/api.ts';
import type { AuthContext } from '../../src/contracts/auth.ts';
import { CloudError } from '../../src/contracts/errors.ts';
import type { PilotTurnClaims } from '../../src/auth/pilot-turn-token.ts';
import { parseConfig } from '../../src/infra/config.ts';
import { createLogger } from '../../src/infra/logger.ts';
import { ToolInputError } from '../../shared/tool-input-error.ts';
import { dispatchCloudCatalog } from '../../src/mcp/pilot-motion-kernel.ts';
import { handlePilotAssetWrite } from '../../src/mcp/pilot-kernel-extras.ts';
import { resetModelCatalogCacheForTests, searchModels } from '../../gateway/model-catalog-search.ts';
import { importShelfCatalogAsset } from '../../gateway/cloud/shelf/game-asset-credits.ts';
import { parseGameAssetCredits } from '../../shared/game-credits.ts';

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

const polyhavenRow = {
  id: 'polyhaven:Chair', provider: 'polyhaven', title: 'Chair', type: 'model', formats: ['gltf'], price: { free: true }, downloadable: false,
  thumbnailUrl: 'https://cdn.polyhaven.com/asset_img/thumbs/Chair.png', url: 'https://polyhaven.com/a/Chair', license: { name: 'CC0' },
};
const grabRow = {
  id: 'grab3d:chair', provider: 'grab3d', title: 'Grab Chair', type: 'model', formats: ['glb'], price: { free: true }, downloadable: false,
  thumbnailUrl: 'https://grab3d.com/m/chair.png', url: 'https://grab3d.com/models/furniture/chair/', license: { name: 'CC0' },
};

function mockUpstream(t: any) {
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://3d.shep.bot');
    const query = url.searchParams.get('q');
    const requested = (url.searchParams.get('providers') ?? '').split(',').filter(Boolean);
    const results = query === 'offline' ? [] : [polyhavenRow, grabRow];
    return Response.json({
      results,
      providers: requested.map(provider => query === 'offline'
        ? { provider, status: 'error', count: 0 }
        : { provider, status: 'ok', count: results.filter(row => row.provider === provider).length, total: results.filter(row => row.provider === provider).length }),
    });
  });
}

describe('cloud catalog search parity and provider filtering', () => {
  it('cloud HTTP routes pass provider and match local searchModels IDs/order and 400/503 semantics', async t => {
    resetModelCatalogCacheForTests();
    mockUpstream(t);
    const app = createTestApp();
    for (const prefix of [LEGACY_API_PREFIX, CLOUD_API_PREFIX]) {
      resetModelCatalogCacheForTests();
      const local = await searchModels('chair', '3d', null, 'en', { provider: 'polyhaven' });
      const response = await app.request(`${prefix}/model-catalog/search?q=chair&dimension=3d&provider=polyhaven&locale=en`);
      assert.equal(response.status, 200);
      const body = await response.json() as { models: Array<{ id: string; provider: string }> };
      assert.deepEqual(body.models.map(row => row.id), local.models.map(row => row.id));
      assert.ok(body.models.every(row => row.provider === 'polyhaven'));

      const bad = await app.request(`${prefix}/model-catalog/search?q=chair&dimension=3d&provider=nope`);
      assert.equal(bad.status, 400);
      const audio = await app.request(`${prefix}/model-catalog/search?q=chair&dimension=audio&provider=kenney`);
      assert.equal(audio.status, 400);

      resetModelCatalogCacheForTests();
      const unavailable = await app.request(`${prefix}/model-catalog/search?q=offline&dimension=3d&provider=polyhaven`);
      assert.equal(unavailable.status, 503);
      const unavailableBody = await unavailable.json() as { code: string; unavailableProviders: string[] };
      assert.equal(unavailableBody.code, 'CATALOG_UNAVAILABLE');
      assert.deepEqual(unavailableBody.unavailableProviders, ['polyhaven']);
    }
  });

  it('dispatchCloudCatalog uses the shared search core for models/textures/audio and reports provider failures structurally', async t => {
    resetModelCatalogCacheForTests();
    mockUpstream(t);
    for (const [kind, dimension] of [['models_2d', '2d'], ['models_3d', '3d'], ['textures', 'texture']] as const) {
      resetModelCatalogCacheForTests();
      const provider = dimension === '2d' ? 'opengameart' : 'polyhaven';
      const local = await searchModels('chair', dimension, null, 'en', { provider });
      resetModelCatalogCacheForTests();
      const cloud = await dispatchCloudCatalog({} as never, {} as never, {
        kind, action: 'search', query: 'chair', provider,
      });
      assert.deepEqual((cloud.models as Array<{ id: string }>).map(row => row.id), local.models.map(row => row.id), kind);
      assert.ok((cloud.models as Array<{ provider: string }>).every(row => row.provider === provider));
    }

    resetModelCatalogCacheForTests();
    await assert.rejects(
      dispatchCloudCatalog({} as never, {} as never, { kind: 'models_3d', action: 'search', query: 'chair', provider: 'nope' }),
      (error: unknown) => error instanceof ToolInputError,
    );
    await assert.rejects(
      dispatchCloudCatalog({} as never, {} as never, { kind: 'models_3d', action: 'search', query: 'chair', dimension: '3d', provider: 'kenney' }),
      (error: unknown) => error instanceof ToolInputError,
    );
    await assert.rejects(
      dispatchCloudCatalog({} as never, {} as never, { kind: 'audio', action: 'search', query: 'jump', provider: 'kenney' }),
      (error: unknown) => error instanceof ToolInputError,
    );

    resetModelCatalogCacheForTests();
    await assert.rejects(
      dispatchCloudCatalog({} as never, {} as never, { kind: 'models_3d', action: 'search', query: 'offline', provider: 'polyhaven' }),
      (error: unknown) => error instanceof CloudError
        && error.status === 503
        && Array.isArray((error.details as { unavailableProviders?: unknown })?.unavailableProviders)
        && ((error.details as { unavailableProviders: string[] }).unavailableProviders).includes('polyhaven'),
    );

    // Audio still serves curated local/CMS packs without external providers.
    resetModelCatalogCacheForTests();
    t.mock.method(globalThis, 'fetch', async () => { throw new Error('audio search must stay local'); });
    const audio = await dispatchCloudCatalog({} as never, {} as never, { kind: 'audio', action: 'search', query: 'ui' });
    assert.equal(audio.kind, 'audio');
    assert.ok(Array.isArray(audio.models));
  });

  it('cloud acquire_catalog supports ordinary catalog assets through the Shelf import port with license gates', async () => {
    const calls: Array<{ name: string; args: Record<string, unknown>; write: boolean }> = [];
    const auth: AuthContext = {
      workspaceId: 'ws-1', userId: 'user-1', role: 'editor', authMode: 'oidc', authMethod: 'pat',
      scopes: ['mcp:tools', 'assets:read', 'assets:write', 'projects:write'], effectiveWriteAccess: 'writable',
    };
    const claims = { workspaceId: 'ws-1', userId: 'user-1', chatId: 'chat-1', turnId: 'turn-1' } as PilotTurnClaims;
    const ports = {
      pilotGames: {
        callGameTool: async (_claims: PilotTurnClaims, call: { name: string; args: Record<string, unknown>; write: boolean }) => {
          calls.push({ name: call.name, args: call.args, write: call.write });
          return {
            projectId: 'game-1', catalogId: call.args.catalogId, folder: 'pack-test',
            ledgerPath: 'asset-credits.json', ledgerEntries: 3,
            receipt: { catalogId: call.args.catalogId, attributionText: 'CC0' },
            imported: ['assets/catalog/pack-test/Tiles/grass.png'], revision: 'rev-2',
          };
        },
      },
    } as never;
    const ctx = { auth, supportsMcpAppsUi: false, shelfRevisions: { byProject: { 'shelf-game-1': 'rev-2' } } } as never;
    const identity = (error: unknown) => error;
    const result = await handlePilotAssetWrite(ctx, ports, {
      action: 'acquire_catalog',
      catalogId: 'kenney:pixel-platformer',
      params: { projectId: 'game-1', licenseAcknowledged: true },
    }, claims, identity);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].name, 'openmotion_game_import_catalog_asset');
    assert.equal(calls[0].write, true);
    assert.equal(calls[0].args.catalogId, 'kenney:pixel-platformer');
    assert.equal(calls[0].args.licenseAcknowledged, true);
    assert.equal((result.result as any).ledgerPath, 'asset-credits.json');
    assert.equal(result.workId, 'game-1');

    await assert.rejects(
      handlePilotAssetWrite(ctx, ports, { action: 'acquire_catalog', catalogId: 'kenney:pixel-platformer', params: {} }, claims, identity),
      (error: unknown) => error instanceof ToolInputError,
    );
  });
});

function fakeShelf(initial: Record<string, Buffer> = {}) {
  const files = new Map(Object.entries(initial));
  let revision = 'rev-1';
  return {
    files,
    getRevision: async () => ({ revision }),
    read: async ({ path: filePath }: { path: string }) => {
      const body = files.get(filePath);
      if (!body) throw Object.assign(new Error('not found'), { code: 'not_found' });
      return { status: 'ok', body, revision };
    },
    commit: async ({ puts, baseRevision }: { puts: Array<{ path: string; body: Buffer }>; baseRevision: string }) => {
      if (baseRevision !== revision) throw Object.assign(new Error('conflict'), { code: 'conflict', status: 409 });
      for (const put of puts) files.set(put.path, put.body);
      revision = 'rev-2';
      return { revision };
    },
  };
}

describe('cloud Shelf catalog import ledger', () => {
  it('commits files + merged asset-credits.json, skips identical files, and conflicts on differing bytes', async () => {
    const credit = {
      file: 'assets/catalog/pack-1/Tiles/grass.png',
      sha256: createHash('sha256').update('grass').digest('hex'),
      bytes: 5,
      kind: 'image',
      origin: 'external-free' as const,
      title: 'Pixel Platformer',
      author: 'Kenney',
      sourceUrl: 'https://kenney.nl/assets/pixel-platformer',
      provider: 'kenney',
      catalogId: 'kenney:pixel-platformer',
      license: { name: 'CC0', licenseClass: 'cc0', commercialUse: true, attributionRequired: false },
      attributionText: '《Pixel Platformer》 by Kenney',
      attributionRequired: false,
      acquiredVia: 'acquire_catalog',
      acquiredAt: new Date().toISOString(),
      confirmedBy: 'auto_cc0',
    };
    const shelf = fakeShelf();
    const first = await importShelfCatalogAsset(
      shelf as never,
      'shelf-game-1',
      [{ path: 'assets/catalog/pack-1/Tiles/grass.png', data: Buffer.from('grass') }],
      [credit],
      'rev-1',
    );
    assert.deepEqual(first.imported, ['assets/catalog/pack-1/Tiles/grass.png']);
    assert.equal(first.ledgerEntries, 1);
    assert.equal(first.revision, 'rev-2');
    const ledger = parseGameAssetCredits(shelf.files.get('asset-credits.json')!.toString('utf8'));
    assert.equal(ledger.assets.length, 1);
    assert.equal(ledger.assets[0].sha256, credit.sha256);

    // Re-import at the new revision skips byte-identical files; the ledger stays single-entry.
    const second = await importShelfCatalogAsset(
      shelf as never,
      'shelf-game-1',
      [{ path: 'assets/catalog/pack-1/Tiles/grass.png', data: Buffer.from('grass') }],
      [credit],
      'rev-2',
    );
    assert.deepEqual(second.imported, []);
    assert.deepEqual(second.skipped, ['assets/catalog/pack-1/Tiles/grass.png']);
    assert.equal(second.ledgerEntries, 1);

    // A differing existing file conflicts instead of overwriting author edits.
    await assert.rejects(
      importShelfCatalogAsset(
        shelf as never,
        'shelf-game-1',
        [{ path: 'assets/catalog/pack-1/Tiles/grass.png', data: Buffer.from('different') }],
        [credit],
        'rev-2',
      ),
      (error: unknown) => (error as { code?: string }).code === 'CATALOG_ASSET_CONFLICT' && (error as { status?: number }).status === 409,
    );

    // A stale pinned revision is rejected.
    await assert.rejects(
      importShelfCatalogAsset(shelf as never, 'shelf-game-1', [], [], 'rev-1'),
      (error: unknown) => (error as { code?: string }).code === 'revision_conflict',
    );
  });
});
