/** Project-level asset provenance ledger and export credit generation. Browser-safe. */

export const GAME_ASSET_CREDITS_FILE = 'asset-credits.json';
export const GAME_ASSET_CREDITS_SCHEMA_VERSION = 1;

export type GameAssetOrigin =
  | 'external-free'
  | 'external-attributed'
  | 'user-provided'
  | 'original-generated-ai'
  | 'builtin'
  | 'procedural'
  | 'unknown';

export interface GameAssetCreditLicense {
  name?: string;
  url?: string;
  licenseClass?: string;
  commercialUse?: boolean;
  attributionRequired?: boolean;
  evidenceUrl?: string;
  checkedAt?: string;
}

export interface GameAssetCredit {
  file: string;
  sha256: string;
  bytes?: number;
  kind?: string;
  origin: GameAssetOrigin;
  title?: string;
  author?: string;
  sourceUrl?: string;
  provider?: string;
  catalogId?: string;
  license: GameAssetCreditLicense;
  attributionText?: string;
  attributionRequired?: boolean;
  acquiredVia?: string;
  acquiredAt?: string;
  confirmedBy?: string;
  modifications?: string[];
  model?: string;
  tool?: string;
}

export interface GameAssetCreditsFile {
  schemaVersion: number;
  updatedAt: string;
  assets: GameAssetCredit[];
}

export interface GameAssetCreditsSummary {
  recorded: number;
  attributionRequired: string[];
  unknownLicense: string[];
  byOrigin: Record<string, number>;
  byProvider: Record<string, number>;
  origins: GameAssetOrigin[];
}

function asString(value: unknown, max = 400): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function normalizeGameAssetCreditEntry(raw: unknown): GameAssetCredit | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entry = raw as Record<string, any>;
  const file = asString(entry.file, 400);
  const sha256 = asString(entry.sha256, 80);
  if (!file || !sha256) return null;
  const licenseRaw = entry.license && typeof entry.license === 'object' ? entry.license : {};
  const license: GameAssetCreditLicense = {
    ...(asString(licenseRaw.name, 120) ? { name: asString(licenseRaw.name, 120) } : {}),
    ...(asString(licenseRaw.url, 500) ? { url: asString(licenseRaw.url, 500) } : {}),
    ...(asString(licenseRaw.licenseClass, 40) ? { licenseClass: asString(licenseRaw.licenseClass, 40) } : {}),
    ...(asBoolean(licenseRaw.commercialUse) !== undefined ? { commercialUse: asBoolean(licenseRaw.commercialUse) } : {}),
    ...(asBoolean(licenseRaw.attributionRequired) !== undefined ? { attributionRequired: asBoolean(licenseRaw.attributionRequired) } : {}),
    ...(asString(licenseRaw.evidenceUrl, 500) ? { evidenceUrl: asString(licenseRaw.evidenceUrl, 500) } : {}),
    ...(asString(licenseRaw.checkedAt, 60) ? { checkedAt: asString(licenseRaw.checkedAt, 60) } : {}),
  };
  const origins: readonly GameAssetOrigin[] = ['external-free', 'external-attributed', 'user-provided', 'original-generated-ai', 'builtin', 'procedural', 'unknown'];
  const origin = origins.includes(entry.origin) ? entry.origin as GameAssetOrigin : (licenseRaw.attributionRequired === true ? 'external-attributed' : licenseRaw.name ? 'external-free' : 'unknown');
  return {
    file,
    sha256,
    ...(Number.isSafeInteger(entry.bytes) && entry.bytes >= 0 ? { bytes: entry.bytes } : {}),
    ...(asString(entry.kind, 20) ? { kind: asString(entry.kind, 20) } : {}),
    origin,
    ...(asString(entry.title, 200) ? { title: asString(entry.title, 200) } : {}),
    ...(asString(entry.author, 200) ? { author: asString(entry.author, 200) } : {}),
    ...(asString(entry.sourceUrl, 500) ? { sourceUrl: asString(entry.sourceUrl, 500) } : {}),
    ...(asString(entry.provider, 80) ? { provider: asString(entry.provider, 80) } : {}),
    ...(asString(entry.catalogId, 200) ? { catalogId: asString(entry.catalogId, 200) } : {}),
    license,
    ...(asString(entry.attributionText, 1000) ? { attributionText: asString(entry.attributionText, 1000) } : {}),
    ...(asBoolean(entry.attributionRequired) !== undefined ? { attributionRequired: asBoolean(entry.attributionRequired) } : {}),
    ...(asString(entry.acquiredVia, 60) ? { acquiredVia: asString(entry.acquiredVia, 60) } : {}),
    ...(asString(entry.acquiredAt, 60) ? { acquiredAt: asString(entry.acquiredAt, 60) } : {}),
    ...(asString(entry.confirmedBy, 60) ? { confirmedBy: asString(entry.confirmedBy, 60) } : {}),
    ...(Array.isArray(entry.modifications) ? { modifications: entry.modifications.map((item: unknown) => asString(item, 300)).filter((item: string | undefined): item is string => Boolean(item)) } : {}),
    ...(asString(entry.model, 120) ? { model: asString(entry.model, 120) } : {}),
    ...(asString(entry.tool, 80) ? { tool: asString(entry.tool, 80) } : {}),
  };
}

export function parseGameAssetCredits(raw: unknown): GameAssetCreditsFile {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return { schemaVersion: GAME_ASSET_CREDITS_SCHEMA_VERSION, updatedAt: new Date(0).toISOString(), assets: [] };
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { schemaVersion: GAME_ASSET_CREDITS_SCHEMA_VERSION, updatedAt: new Date(0).toISOString(), assets: [] };
  }
  const record = value as Record<string, any>;
  const list = Array.isArray(record.assets) ? record.assets : [];
  const assets = list.map(normalizeGameAssetCreditEntry).filter((entry: GameAssetCredit | null): entry is GameAssetCredit => Boolean(entry));
  return {
    schemaVersion: GAME_ASSET_CREDITS_SCHEMA_VERSION,
    updatedAt: asString(record.updatedAt, 60) ?? new Date(0).toISOString(),
    assets,
  };
}

function creditKey(entry: Pick<GameAssetCredit, 'file' | 'sha256'>): string {
  return `${entry.file.toLowerCase()}\u0000${entry.sha256.toLowerCase()}`;
}

/** Replace matching file+sha256 records and append new ones; deterministic order by file then sha256. */
export function upsertGameAssetCredits(
  existing: GameAssetCreditsFile | null | undefined,
  entries: readonly GameAssetCredit[],
  now: string = new Date().toISOString(),
): GameAssetCreditsFile {
  const map = new Map<string, GameAssetCredit>();
  for (const entry of existing?.assets ?? []) map.set(creditKey(entry), entry);
  for (const entry of entries) map.set(creditKey(entry), entry);
  const assets = [...map.values()].sort((a, b) => a.file.localeCompare(b.file) || a.sha256.localeCompare(b.sha256));
  return { schemaVersion: GAME_ASSET_CREDITS_SCHEMA_VERSION, updatedAt: now, assets };
}

export function gameAssetCreditsSummary(ledger: GameAssetCreditsFile | null | undefined): GameAssetCreditsSummary {
  const assets = ledger?.assets ?? [];
  const byOrigin: Record<string, number> = {};
  const byProvider: Record<string, number> = {};
  const attributionRequired: string[] = [];
  const unknownLicense: string[] = [];
  const origins = new Set<GameAssetOrigin>();
  for (const entry of assets) {
    origins.add(entry.origin);
    byOrigin[entry.origin] = (byOrigin[entry.origin] ?? 0) + 1;
    const provider = entry.provider ?? 'unknown';
    byProvider[provider] = (byProvider[provider] ?? 0) + 1;
    if (entry.license?.attributionRequired === true || entry.attributionRequired === true) attributionRequired.push(entry.file);
    if (!entry.license?.name || !entry.license?.licenseClass || entry.license.licenseClass === 'unknown') unknownLicense.push(entry.file);
  }
  return { recorded: assets.length, attributionRequired, unknownLicense, byOrigin, byProvider, origins: [...origins].sort() as GameAssetOrigin[] };
}

export function escapeCreditsHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function creditDisplayTitle(entry: GameAssetCredit): string {
  return entry.title || entry.file.split('/').pop() || entry.file;
}

/** Build the readable credits.json and credits.html shipped with zip/cloud_web exports. */
export function buildExportCredits(ledger: GameAssetCreditsFile | null | undefined, options: { gameTitle?: string } = {}) {
  const assets = (ledger?.assets ?? []).filter(entry => entry.origin !== 'builtin' && entry.origin !== 'procedural');
  const required = assets.filter(entry => entry.license?.attributionRequired === true || entry.attributionRequired === true);
  const others = assets.filter(entry => !required.includes(entry));
  const creditsJson = `${JSON.stringify({
    schemaVersion: GAME_ASSET_CREDITS_SCHEMA_VERSION,
    gameTitle: options.gameTitle,
    generatedAt: new Date().toISOString(),
    assets,
  }, null, 2)}\n`;
  const renderRows = (entries: GameAssetCredit[]) => entries.map(entry => {
    const title = creditDisplayTitle(entry);
    const author = entry.author || entry.provider || 'Unknown';
    const source = entry.sourceUrl ? `<a href="${escapeCreditsHtml(entry.sourceUrl)}" rel="noopener noreferrer">${escapeCreditsHtml(entry.sourceUrl)}</a>` : '—';
    const licenseName = entry.license?.name || (entry.origin === 'original-generated-ai' ? 'AI generated' : 'Unknown license');
    const license = entry.license?.url
      ? `<a href="${escapeCreditsHtml(entry.license.url)}" rel="noopener noreferrer">${escapeCreditsHtml(licenseName)}</a>`
      : escapeCreditsHtml(licenseName);
    const changes = entry.modifications?.length ? entry.modifications.join('; ') : 'none';
    return `<li><strong>${escapeCreditsHtml(title)}</strong> by ${escapeCreditsHtml(author)}<br>Source: ${source} · License: ${license} · Changes: ${escapeCreditsHtml(changes)}<br><small>${escapeCreditsHtml(entry.file)}</small></li>`;
  }).join('\n');
  const creditsHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Credits${options.gameTitle ? ` · ${escapeCreditsHtml(options.gameTitle)}` : ''}</title>
<style>body{margin:0 auto;padding:24px;max-width:820px;font:15px/1.5 system-ui,sans-serif;color:#1d1d1f;background:#fff}h1{font-size:24px}h2{font-size:17px;margin-top:28px}li{margin:0 0 14px}small{color:#666;word-break:break-all}a{color:#0b57d0}</style>
</head>
<body>
<h1>Credits${options.gameTitle ? ` — ${escapeCreditsHtml(options.gameTitle)}` : ''}</h1>
<h2>Attribution-required assets</h2>
${required.length ? `<ul>${renderRows(required)}</ul>` : '<p>No attribution-required third-party assets were recorded for this game.</p>'}
${others.length ? `<h2>Other third-party and generated assets</h2><ul>${renderRows(others)}</ul>` : ''}
<p><a href="./credits.json">credits.json</a></p>
</body>
</html>
`;
  return { creditsJson, creditsHtml, required, assets };
}

/** Ensure exported HTML exposes a visible link to credits.html without replacing existing links. */
export function injectCreditsLink(html: string, href = './credits.html'): string {
  if (!/<\/body>/i.test(html) || /credits\.html/i.test(html)) return html;
  const link = `<a class="om-export-credits-link" href="${escapeCreditsHtml(href)}" target="_blank" rel="noopener noreferrer" style="position:fixed;right:10px;bottom:10px;z-index:2147483647;padding:6px 10px;border-radius:999px;background:rgba(17,17,20,.78);color:#fff;font:12px/1.2 system-ui,sans-serif;text-decoration:none;opacity:.82">Credits</a>`;
  return html.replace(/<\/body>/i, `${link}</body>`);
}
