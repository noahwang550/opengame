/** WeChat Mini Game credit carrier: readable credits.json plus an in-game CommonJS helper. Browser-safe. */
import { buildExportCredits, type GameAssetCreditsFile } from './game-credits.ts';

export const WECHAT_CREDITS_FILE = 'credits.json';
export const WECHAT_CREDITS_SCRIPT_FILE = 'credits.js';
export const WECHAT_CREDITS_REQUIRE_MARKER_START = '/* credits:start */';
export const WECHAT_CREDITS_REQUIRE_MARKER_END = '/* credits:end */';

export interface WechatCreditsCarrier {
  hash: string;
  attributionRequired: boolean;
  /** Package-relative files to place in the WeChat main package root. */
  files: Array<{ path: string; content: string }>;
}

function creditPlainTitle(entry: GameAssetCreditsFile['assets'][number]): string {
  return entry.title || entry.file.split('/').pop() || entry.file;
}

function creditPlainText(credits: ReturnType<typeof buildExportCredits>, gameTitle?: string): string {
  const lines: string[] = [];
  if (gameTitle) lines.push(gameTitle, '');
  for (const entry of credits.assets) {
    const title = creditPlainTitle(entry);
    const author = entry.author || entry.provider || 'Unknown';
    const license = entry.license?.name || 'Unknown license';
    const licenseUrl = entry.license?.url ? ` (${entry.license.url})` : '';
    const source = entry.sourceUrl || '—';
    const changes = entry.modifications?.length ? entry.modifications.join('; ') : 'none';
    lines.push(`${title} — ${author}`);
    lines.push(`Source: ${source}`);
    lines.push(`License: ${license}${licenseUrl}`);
    lines.push(`Changes: ${changes}`);
    lines.push(`File: ${entry.file}`);
    lines.push('');
  }
  return lines.join('\n').trim();
}

function stableCreditsHash(creditsJson: string): string {
  const payload = JSON.parse(creditsJson) as { gameTitle?: string; assets?: unknown[] };
  const text = JSON.stringify({ gameTitle: payload.gameTitle, assets: payload.assets });
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Build the WeChat credit carrier for a game ledger. Returns null when the project has no external assets. */
export function buildWechatCreditsCarrier(
  ledger: GameAssetCreditsFile | null | undefined,
  options: { gameTitle?: string } = {},
): WechatCreditsCarrier | null {
  if (!ledger || ledger.assets.length === 0) return null;
  const credits = buildExportCredits(ledger, options);
  if (credits.assets.length === 0) return null;
  const hash = stableCreditsHash(credits.creditsJson);
  const text = creditPlainText(credits, options.gameTitle);
  const data = JSON.parse(credits.creditsJson) as unknown;
  const attributionRequired = credits.required.length > 0;
  const script = [
    "/* Generated from asset-credits.json. Do not edit. */",
    "'use strict';",
    `var DATA = ${JSON.stringify(data)};`,
    `var TEXT = ${JSON.stringify(text)};`,
    `var HASH = ${JSON.stringify(hash)};`,
    'function show() {',
    "  if (typeof wx !== 'undefined' && wx && typeof wx.showModal === 'function') {",
    "    try { wx.showModal({ title: 'Credits', content: TEXT, showCancel: false, confirmText: 'OK' }); } catch (e) {}",
    '  }',
    '  return TEXT;',
    '}',
    'var carrier = { data: DATA, text: TEXT, hash: HASH, show: show };',
    "if (typeof module !== 'undefined' && module.exports) module.exports = carrier;",
    "if (typeof GameGlobal !== 'undefined') GameGlobal.GameCredits = carrier;",
    'try {',
    `  if (${attributionRequired ? 'true' : 'false'} && typeof wx !== 'undefined' && wx && typeof wx.showModal === 'function') {`,
    "    var key = 'credits_shown_' + HASH;",
    '    var shown = false;',
    "    try { shown = typeof wx.getStorageSync === 'function' && !!wx.getStorageSync(key); } catch (e) {}",
    '    if (!shown) {',
    "      try { if (typeof wx.setStorageSync === 'function') wx.setStorageSync(key, '1'); } catch (e) {}",
    '      show();',
    '    }',
    '  }',
    '} catch (e) {}',
    '',
  ].join('\n');
  return {
    hash,
    attributionRequired,
    files: [
      { path: WECHAT_CREDITS_FILE, content: credits.creditsJson },
      { path: WECHAT_CREDITS_SCRIPT_FILE, content: script },
    ],
  };
}

/** Expose the credit module from the game entry so WeChat loads it with game.js. */
export function injectWechatCreditsRequire(gameJs: string): string {
  const markerPattern = new RegExp(`\\n?${WECHAT_CREDITS_REQUIRE_MARKER_START}[\\s\\S]*?${WECHAT_CREDITS_REQUIRE_MARKER_END}\\n?`, 'g');
  const base = gameJs.replace(markerPattern, '\n').replace(/\s*$/, '');
  return [
    base,
    WECHAT_CREDITS_REQUIRE_MARKER_START,
    `require('./${WECHAT_CREDITS_SCRIPT_FILE}');`,
    WECHAT_CREDITS_REQUIRE_MARKER_END,
    '',
  ].join('\n');
}
