import { createHash } from 'node:crypto';
import {
  GAME_ASSET_CREDITS_FILE,
  parseGameAssetCredits,
  upsertGameAssetCredits,
  type GameAssetCredit,
  type GameAssetCreditsFile,
} from '../../../shared/game-credits.ts';
import { verifyShelfRevision, type ShelfClient } from './client.ts';

export type ShelfCatalogImportResult = {
  files: string[];
  imported: string[];
  skipped: string[];
  ledgerPath: string;
  ledgerEntries: number;
  revision: string;
};

/**
 * Writes downloaded catalog asset files plus the merged asset-credits.json ledger into a Shelf-backed
 * game project at the pinned revision. Byte-identical existing files are skipped; differing files conflict.
 */
export async function importShelfCatalogAsset(
  shelf: ShelfClient,
  projectId: string,
  files: ReadonlyArray<{ path: string; data: Buffer }>,
  credits: ReadonlyArray<GameAssetCredit>,
  pinnedRevision?: string,
): Promise<ShelfCatalogImportResult> {
  const latestRevision = (await shelf.getRevision({ projectId })).revision;
  if (pinnedRevision && pinnedRevision !== latestRevision) {
    throw Object.assign(
      new Error(`Game Shelf revision changed since ${pinnedRevision} (current: ${latestRevision}). Refresh the revision and retry.`),
      { status: 409, code: 'revision_conflict' },
    );
  }
  const baseRevision = pinnedRevision ?? latestRevision;
  const puts: Array<{ path: string; body: Buffer }> = [];
  const skipped: string[] = [];

  for (const item of files) {
    try {
      const existing = await shelf.read({
        projectId,
        path: item.path,
        revision: baseRevision,
        range: `bytes=0-${Math.max(item.data.length, 1)}`,
      });
      verifyShelfRevision(baseRevision, existing.revision ?? '');
      if (existing.status !== 'ok' || !item.data.equals(existing.body ?? Buffer.alloc(0))) {
        throw Object.assign(
          new Error(`An existing file at ${item.path} differs from the catalog asset.`),
          { status: 409, code: 'CATALOG_ASSET_CONFLICT' },
        );
      }
      skipped.push(item.path);
    } catch (error) {
      if ((error as { code?: string }).code !== 'not_found') throw error;
      puts.push({ path: item.path, body: item.data });
    }
  }

  let ledgerRaw: Buffer | null = null;
  try {
    const existing = await shelf.read({ projectId, path: GAME_ASSET_CREDITS_FILE, revision: baseRevision });
    verifyShelfRevision(baseRevision, existing.revision ?? '');
    if (existing.status === 'ok' && existing.body) ledgerRaw = existing.body;
  } catch (error) {
    if ((error as { code?: string }).code !== 'not_found') throw error;
  }
  const currentLedger: GameAssetCreditsFile = parseGameAssetCredits(ledgerRaw ? ledgerRaw.toString('utf8') : undefined);
  if (ledgerRaw) {
    try {
      const parsed = JSON.parse(ledgerRaw.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid ledger');
    } catch {
      throw Object.assign(new Error('Existing asset-credits.json is invalid; repair it before importing assets'), { status: 409, code: 'CATALOG_ASSET_LEDGER_INVALID' });
    }
  }
  const nextLedger = upsertGameAssetCredits(currentLedger, credits);
  const ledgerText = Buffer.from(JSON.stringify(nextLedger, null, 2) + '\n', 'utf8');
  if (!ledgerRaw || !ledgerRaw.equals(ledgerText)) puts.push({ path: GAME_ASSET_CREDITS_FILE, body: ledgerText });

  let revision = baseRevision;
  if (puts.length > 0) {
    const requestId = 'og-catalog:' + createHash('sha256')
      .update(JSON.stringify([projectId, baseRevision, puts.map(put => [put.path, createHash('sha256').update(put.body).digest('hex')])]))
      .digest('hex');
    try {
      revision = (await shelf.commit({ projectId, requestId, baseRevision, puts })).revision;
    } catch (error) {
      if ((error as { code?: string; status?: number }).code === 'conflict' || (error as { status?: number }).status === 409) {
        throw Object.assign(new Error('Game Shelf revision changed while importing catalog assets. Refresh the revision and retry.'), { status: 409, code: 'revision_conflict' });
      }
      throw error;
    }
  }
  return {
    files: files.map(file => file.path),
    imported: puts.filter(put => put.path !== GAME_ASSET_CREDITS_FILE).map(put => put.path),
    skipped,
    ledgerPath: GAME_ASSET_CREDITS_FILE,
    ledgerEntries: nextLedger.assets.length,
    revision,
  };
}
