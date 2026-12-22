/**
 * Auditable free-first asset sourcing record (`asset-sourcing.json`) stored at a
 * Game Studio project root.
 *
 * The default new-game flow records the 6-line art contract and the bounded
 * external free-catalog searches (with candidates and adopt/skip decision)
 * before authoring procedural Canvas/WebAudio art. When the user explicitly
 * asks for pure code / procedural / own assets, a recorded skip explains why.
 * Validation reports non-blocking warnings; it never blocks an existing game.
 */

export const ASSET_SOURCING_FILENAME = 'asset-sourcing.json';

export const ASSET_SOURCING_SEARCH_KINDS = ['models_2d', 'models_3d', 'textures'] as const;

export type AssetSourcingSearchKind = typeof ASSET_SOURCING_SEARCH_KINDS[number];

export type GameAssetSourcingSearch = {
  kind: AssetSourcingSearchKind;
  query: string;
  provider?: string;
  resultCount?: number;
  decision: string | Record<string, unknown>;
  reason?: string;
};

export type GameAssetSourcingRecord = {
  version: 1;
  brief?: string;
  artContract?: string | string[] | Record<string, unknown>;
  slots?: Array<{ id?: string; tier?: 'P0' | 'P1'; dimension?: string; [key: string]: unknown }>;
  searches?: GameAssetSourcingSearch[];
  skip?: { requestedByUser: true; reason: string };
};

export type GameAssetSourcingInspection = {
  ok: boolean;
  issues: string[];
  skipped: boolean;
  searchCount: number;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function decisionRecorded(value: unknown): boolean {
  return nonEmptyString(value)
    || (isPlainObject(value) && (nonEmptyString(value.action) || nonEmptyString(value.decision) || nonEmptyString(value.reason)));
}

/** Inspect an `asset-sourcing.json` document for audit completeness. */
export function inspectGameAssetSourcingRecord(raw: string): GameAssetSourcingInspection {
  const issues: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { ok: false, issues: [`invalid JSON: ${(error as Error).message}`], skipped: false, searchCount: 0 };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, issues: ['record must be a JSON object'], skipped: false, searchCount: 0 };
  }

  if (parsed.skip !== undefined) {
    if (!isPlainObject(parsed.skip)) {
      issues.push('skip must be an object with requestedByUser=true and a non-empty reason');
      return { ok: false, issues, skipped: false, searchCount: 0 };
    }
    if (parsed.skip.requestedByUser !== true) {
      issues.push('skip.requestedByUser must be true (the skip path is only for explicit user requests for pure code/procedural/own assets)');
    }
    if (!nonEmptyString(parsed.skip.reason)) {
      issues.push('skip.reason must record the user\'s explicit pure-code/procedural/own-assets request');
    }
    return { ok: issues.length === 0, issues, skipped: issues.length === 0, searchCount: 0 };
  }

  const contract = parsed.artContract;
  const contractValid = nonEmptyString(contract)
    || (Array.isArray(contract) && contract.some(nonEmptyString))
    || (isPlainObject(contract) && Object.values(contract).some(nonEmptyString));
  if (!contractValid) {
    issues.push('artContract must record the 6-line art contract (projection/camera, grid/scale, palette, outline/lighting, animation, audio)');
  }

  if (!Array.isArray(parsed.searches) || parsed.searches.length === 0) {
    issues.push('searches must include at least one opendesign_catalog search (models_2d|models_3d|textures), unless skip.requestedByUser is true');
    return { ok: false, issues, skipped: false, searchCount: 0 };
  }

  let searchCount = 0;
  parsed.searches.forEach((entry, index) => {
    const label = `searches[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push(`${label} must be an object`);
      return;
    }
    if (!ASSET_SOURCING_SEARCH_KINDS.includes(entry.kind as AssetSourcingSearchKind)) {
      issues.push(`${label}.kind must be one of ${ASSET_SOURCING_SEARCH_KINDS.join(', ')}`);
    }
    if (!nonEmptyString(entry.query)) issues.push(`${label}.query must be a non-empty catalog search query`);
    if (!decisionRecorded(entry.decision)) issues.push(`${label}.decision must record adopt or skip with a reason`);
    if (entry.resultCount !== undefined && (typeof entry.resultCount !== 'number' || !Number.isFinite(entry.resultCount) || entry.resultCount < 0)) {
      issues.push(`${label}.resultCount must be a non-negative number`);
    }
    searchCount += 1;
  });

  return { ok: issues.length === 0, issues, skipped: false, searchCount };
}

/** Detect procedural Canvas/WebGL/WebAudio art authoring in game source. */
export function sourceHasProceduralArt(source: string): boolean {
  return /getContext\s*\(\s*['"](?:2d|webgl2?|bitmaprenderer)['"]/.test(source)
    || /\bnew\s+(?:window\.)?(?:[A-Za-z_$][\w$]*\s*\.\s*)?(?:AudioContext|webkitAudioContext)\b/.test(source)
    || /\bcreateOscillator\b/.test(source);
}
