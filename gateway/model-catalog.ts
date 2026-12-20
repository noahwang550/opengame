import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { canAutoAdopt, type CatalogAcquireOptions } from '../shared/catalog-license.ts';
import type { GameAssetCredit, GameAssetOrigin } from '../shared/game-credits.ts';
import type { CatalogDimension } from '../shared/model-catalog.ts';
import { ToolInputError } from '../shared/tool-input-error.ts';
import type { SuperAgentChat } from '../shared/super-agent.ts';
import type { WorkspaceStore } from '../workspace.ts';
import { openTaskWorkspaceFile, resolveBrowsableRoots } from './super-agent-workspace.ts';
import { KENNEY_PACK_ID, kenneyPackBundle } from './model-catalog-kenney.ts';
import {
  cmsId,
  cmsTextureBundle,
  directGlbId,
  kitId,
  modelBundle,
  modelId,
  ogaId,
  pngBundle,
} from './model-catalog-search.ts';

export {
  CatalogUnavailableError,
  catalogDimension,
  catalogQuery,
  configureModelCatalogCursorSecret,
  getBuiltInKitMeta,
  readBuiltInKitPreview,
  resetModelCatalogCacheForTests,
  resolveCatalogProvider,
  searchModels,
} from './model-catalog-search.ts';

export interface CatalogBundleReceipt {
  catalogId: string;
  provider: string;
  title?: string;
  author?: string;
  sourceUrl?: string;
  license: {
    licenseName: string;
    licenseUrl?: string;
    licenseClass: string;
    commercialUse: boolean;
    attributionRequired: boolean;
    attributionText: string;
    evidenceUrl?: string;
    checkedAt: string;
  };
  attributionText: string;
  evidenceUrl?: string;
  checkedAt: string;
  sourceVerified?: boolean;
  reviewExpiresAt?: string;
  file: { path: string; sha256: string; sizeBytes: number };
  files?: Array<{ path: string; sha256: string; sizeBytes: number }>;
  packZipSha256?: string;
  packZipBytes?: number;
  acquiredAt: string;
}

export interface CatalogBundle {
  contents: Map<string, Buffer>;
  folder: string;
  name: string;
  receipt?: CatalogBundleReceipt;
}

export function isAcquirableCatalogId(id: unknown): id is string {
  return typeof id === 'string' && (kitId.test(id) || KENNEY_PACK_ID.test(id) || cmsId.test(id) || modelId.test(id) || directGlbId.test(id) || ogaId.test(id));
}

export function catalogBundle(id: string, options: CatalogAcquireOptions & { signal?: AbortSignal } = {}): Promise<CatalogBundle> {
  const signal = options.signal ?? AbortSignal.timeout(60_000);
  return (
    KENNEY_PACK_ID.test(id) ? kenneyPackBundle(id, signal)
      : cmsId.test(id) ? cmsTextureBundle(id, signal)
        : ogaId.test(id) ? pngBundle(id, signal, options)
          : modelBundle(id, signal, options)
  ) as Promise<CatalogBundle>;
}

async function downloadModel(store: WorkspaceStore, chat: SuperAgentChat, id: string, options: CatalogAcquireOptions = {}) {
  const roots = await resolveBrowsableRoots(store.directory, chat);
  const root = roots.find(item => item.key === (chat.workingDir ? `custom:${chat.workingDir}` : `workspace:${chat.id}`));
  if (!root) throw new Error('Conversation workspace unavailable');
  if (!chat.workingDir) await store.safePath(`super-agent/work/${chat.id}`, store.directory);
  const cwd = await realpath(root.dir);
  const { contents, folder, name, receipt } = await catalogBundle(id, { ...options, signal: AbortSignal.timeout(60_000) });
  if (await realpath(root.dir) !== cwd) throw new Error('Conversation workspace changed during download');
  const stage = await mkdtemp(join(cwd, '.model-download-'));
  try {
    for (const [relative, body] of contents) {
      const filename = join(stage, relative);
      await mkdir(dirname(filename), { recursive: true, mode: 0o700 });
      if (await realpath(dirname(filename)) !== dirname(filename)) throw new Error('Invalid model destination');
      await writeFile(filename, body, { flag: 'wx', mode: 0o600 });
    }
    try { await rename(stage, join(cwd, folder)); }
    catch (error) {
      if (!['ENOTEMPTY', 'EEXIST', 'EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      for (const [name, body] of contents) {
        const target = join(cwd, folder, name);
        if (await realpath(target) !== target) throw new Error('Invalid model destination');
        const existing = await openTaskWorkspaceFile([root], root.key, `${folder}/${name}`, { storeDir: store.directory });
        try {
          if (existing.sizeBytes !== body.length || !(await existing.handle.readFile()).equals(body)) throw new Error('Existing model files have changed');
        } finally { await existing.handle.close(); }
      }
    }
    return { path: `${folder}/${name}`, receipt };
  } finally { await rm(stage, { recursive: true, force: true }); }
}

const downloads = new Map<string, Promise<{ path: string; receipt?: unknown }>>();

export function acquireCatalogFile(store: WorkspaceStore, chat: SuperAgentChat, id: unknown, options: CatalogAcquireOptions = {}) {
  if (!isAcquirableCatalogId(id)) throw new ToolInputError('Choose a downloadable catalog model, texture, or OpenGameArt PNG ID', 'id', 'invalid_format');
  const key = JSON.stringify([store.directory, chat.id, chat.workingDir, id]);
  const existing = downloads.get(key);
  if (existing) return existing;
  if (downloads.size >= 4) throw new Error('Too many model downloads in progress');
  const pending = downloadModel(store, chat, id, options).finally(() => downloads.delete(key));
  downloads.set(key, pending);
  return pending;
}

function assetKindForPath(filePath: string): string {
  const ext = filePath.toLowerCase().split('.').pop() ?? '';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'].includes(ext)) return 'image';
  if (['glb', 'gltf'].includes(ext)) return 'model3d';
  if (['mp3', 'wav', 'ogg', 'm4a', 'flac', 'opus'].includes(ext)) return 'audio';
  if (['txt', 'md', 'json', 'xml', 'csv', 'tmx', 'tsx'].includes(ext)) return 'document';
  return 'other';
}

function dimensionForFormat(filePath: string): CatalogDimension {
  const ext = filePath.toLowerCase().split('.').pop() ?? '';
  if (['glb', 'gltf'].includes(ext)) return '3d';
  if (['zip'].includes(ext)) return '2d';
  return '2d';
}

export interface PreparedCatalogImport {
  catalogId: string;
  folder: string;
  files: Array<{ path: string; data: Buffer }>;
  assetFiles: Array<{ path: string; sha256: string; sizeBytes: number }>;
  credits: GameAssetCredit[];
  receipt: CatalogBundleReceipt;
  autoAdopted: boolean;
  confirmedBy: 'auto_cc0' | 'license_acknowledged';
}

export function prepareCatalogImport(bundle: CatalogBundle, input: {
  catalogId: string;
  options?: CatalogAcquireOptions;
  dimension?: CatalogDimension;
  pathPrefix?: string;
}): PreparedCatalogImport {
  const receipt = bundle.receipt;
  if (!receipt) throw new ToolInputError('This catalog item has no license receipt and cannot be imported into a game', 'catalogId', 'invalid_combination');
  const options = input.options ?? {};
  const obligations = receipt.license;
  const primaryFormat = (receipt.file?.path.split('.').pop() ?? '').toLowerCase();
  const dimension = input.dimension ?? dimensionForFormat(receipt.file?.path ?? '');
  const autoAdopt = canAutoAdopt({
    id: input.catalogId,
    title: receipt.title ?? input.catalogId,
    provider: receipt.provider,
    sourceUrl: receipt.sourceUrl,
    author: receipt.author,
    license: obligations.licenseName,
    licenseUrl: obligations.licenseUrl,
    commercialUse: obligations.commercialUse,
    attributionRequired: obligations.attributionRequired,
    licenseClass: obligations.licenseClass as never,
    downloadable: true,
    accountRequired: false,
    paid: false,
    sourceVerified: receipt.sourceVerified === true,
    evidenceUrl: obligations.evidenceUrl,
    reviewExpiresAt: receipt.reviewExpiresAt,
    format: primaryFormat,
    sizeBytes: receipt.file?.sizeBytes ?? receipt.packZipBytes,
    dimension,
  }, {
    now: obligations.checkedAt,
    sha256Recorded: true,
    ledgerUpdated: true,
  });
  if (!autoAdopt.ok && options.licenseAcknowledged !== true) {
    throw new ToolInputError(
      'This catalog item needs explicit license confirmation before import (' + autoAdopt.reasons.join(', ') + '). Confirm with params.licenseAcknowledged=true' + (obligations.commercialUse === false || obligations.licenseClass === 'noncommercial' ? ' and params.nonCommercialAcknowledged=true' : '') + '. Obligations: ' + obligations.attributionText,
      'params',
      'invalid_format',
    );
  }
  const folder = bundle.folder;
  if (!/^[a-z0-9][a-z0-9-]{1,80}$/i.test(folder)) throw new ToolInputError('Invalid catalog bundle folder', 'catalogId', 'invalid_format');
  const prefix = (input.pathPrefix ?? 'assets/catalog').replace(/\/+$/, '');
  const projectFiles: Array<{ path: string; data: Buffer }> = [];
  const assetFiles: Array<{ path: string; sha256: string; sizeBytes: number }> = [];
  const credits: GameAssetCredit[] = [];
  const now = new Date().toISOString();
  const origin: GameAssetOrigin = obligations.licenseClass === 'cc0' ? 'external-free' : 'external-attributed';
  for (const [relative, data] of bundle.contents) {
    const cleaned = relative.replace(/\\/g, '/');
    if (!cleaned || cleaned.length > 200 || cleaned.startsWith('/') || cleaned.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.'))) {
      throw new ToolInputError('Invalid catalog bundle file path', 'catalogId', 'invalid_format');
    }
    const projectPath = `${prefix}/${folder}/${cleaned}`;
    projectFiles.push({ path: projectPath, data });
    if (cleaned === 'provenance.json') continue;
    const sha256 = createHash('sha256').update(data).digest('hex');
    assetFiles.push({ path: projectPath, sha256, sizeBytes: data.length });
    credits.push({
      file: projectPath,
      sha256,
      bytes: data.length,
      kind: assetKindForPath(cleaned),
      origin,
      title: receipt.title ?? cleaned,
      ...(receipt.author ? { author: receipt.author } : {}),
      ...(receipt.sourceUrl ? { sourceUrl: receipt.sourceUrl } : {}),
      ...(receipt.provider ? { provider: receipt.provider } : {}),
      catalogId: input.catalogId,
      license: {
        name: obligations.licenseName,
        ...(obligations.licenseUrl ? { url: obligations.licenseUrl } : {}),
        licenseClass: obligations.licenseClass,
        commercialUse: obligations.commercialUse,
        attributionRequired: obligations.attributionRequired,
        ...(obligations.evidenceUrl ? { evidenceUrl: obligations.evidenceUrl } : {}),
        checkedAt: obligations.checkedAt,
      },
      ...(obligations.attributionText ? { attributionText: obligations.attributionText } : {}),
      attributionRequired: obligations.attributionRequired,
      acquiredVia: 'acquire_catalog',
      acquiredAt: receipt.acquiredAt ?? now,
      confirmedBy: autoAdopt.ok ? 'auto_cc0' : 'license_acknowledged',
      modifications: [],
    });
  }
  if (!credits.length) throw new ToolInputError('Catalog bundle contains no importable asset files', 'catalogId', 'invalid_format');
  return {
    catalogId: input.catalogId,
    folder,
    files: projectFiles,
    assetFiles,
    credits,
    receipt,
    autoAdopted: autoAdopt.ok,
    confirmedBy: autoAdopt.ok ? 'auto_cc0' : 'license_acknowledged',
  };
}

/**
 * Atomically download a catalog asset and import it into a game project:
 * copies real bytes under assets/catalog/<folder>/, keeps the provenance sidecar, computes
 * real SHA-256 digests, updates the single project ledger asset-credits.json, and returns a receipt.
 * Server-side auto-adopt gate: only verified CC0 assets with complete metadata may import silently;
 * everything else requires explicit confirmation (params.licenseAcknowledged / nonCommercialAcknowledged).
 */
export async function importCatalogAssetToGame(store: WorkspaceStore, input: {
  projectId: string;
  catalogId: unknown;
  options?: CatalogAcquireOptions;
  runtimeRoot?: string;
  dimension?: CatalogDimension;
}) {
  if (typeof input.projectId !== 'string' || !input.projectId.trim()) throw new ToolInputError('projectId is required to import a catalog asset into a game', 'projectId', 'missing');
  if (!isAcquirableCatalogId(input.catalogId)) throw new ToolInputError('Choose a downloadable catalog model, texture, OGA PNG, or Kenney pack ID', 'catalogId', 'invalid_format');
  if (kitId.test(input.catalogId)) throw new ToolInputError('Built-in game kits are installed with a game-kit:<id> catalogId', 'catalogId', 'invalid_combination');
  const catalogId = input.catalogId;
  const bundle = await catalogBundle(catalogId, input.options ?? {});
  const prepared = prepareCatalogImport(bundle, {
    catalogId,
    options: input.options,
    dimension: input.dimension,
  });
  const { gameProjectsFor } = await import('../game-projects.ts');
  const imported = await gameProjectsFor(store.directory, input.runtimeRoot).importCatalogAsset(input.projectId.trim(), {
    files: prepared.files,
    credits: prepared.credits,
    receipt: prepared.receipt,
  });
  return {
    projectId: input.projectId.trim(),
    catalogId,
    folder: prepared.folder,
    files: prepared.files.map(file => file.path),
    ledgerPath: 'asset-credits.json',
    receipt: {
      ...prepared.receipt,
      autoAdopted: prepared.autoAdopted,
      confirmedBy: prepared.confirmedBy,
      projectFiles: prepared.assetFiles.map(file => file.path),
      ...(imported?.revision ? { revision: imported.revision } : {}),
    },
  };
}
