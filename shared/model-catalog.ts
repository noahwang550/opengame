import type { CatalogAdoptionPolicy, CatalogLicenseClass } from './catalog-license.ts';

export * from './catalog-license.ts';

export type CatalogDimension = '2d' | '3d' | 'texture' | 'audio';

export interface CatalogModel {
  id: string;
  title: string;
  provider: string;
  thumbnailUrl?: string;
  audioPreviewUrl?: string;
  sourceUrl?: string;
  license?: string;
  author?: string;
  downloadable: boolean;
  /** Structured license and adoption metadata (all optional for backward compatibility). */
  licenseUrl?: string;
  commercialUse?: boolean;
  attributionRequired?: boolean;
  licenseClass?: CatalogLicenseClass;
  adoptionPolicy?: CatalogAdoptionPolicy;
  attributionText?: string;
  accountRequired?: boolean;
  paid?: boolean;
  sourceVerified?: boolean;
  evidenceUrl?: string;
  checkedAt?: string;
  reviewExpiresAt?: string;
  format?: string;
  sizeBytes?: number;
  dimension?: CatalogDimension;
  tags?: string[];
}

export function catalogUseInGamePrompt(item: Pick<CatalogModel, 'title'>, context: {
  filePath?: string; locale?: string;
}): string {
  const { filePath, locale } = context;
  if (locale?.startsWith('zh')) {
    return `请把刚加入工作区的「${item.title}」${filePath ? `（路径：${filePath}）` : ''}用到当前游戏里。`;
  }
  return `Use “${item.title}”${filePath ? ` (${filePath})` : ''} that was just added to the workspace in this game.`;
}

const preferredFormats = {
  '2d': { zh: '原始 PNG 或精灵图集', en: 'the original PNG files or sprite atlas' },
  '3d': { zh: 'GLB', en: 'GLB' },
  texture: { zh: 'JPG 或 PNG 无缝贴图', en: 'tileable JPG or PNG textures' },
  audio: { zh: 'OGG、MP3 或 WAV', en: 'OGG, MP3, or WAV' },
} satisfies Record<CatalogDimension, { zh: string; en: string }>;

/**
 * Manual acquisition instructions for source-page-only results. This is guidance for the user,
 * not an Agent "go download" task: login-gated or per-item sites require the user to download and
 * return the file to the workspace.
 */
export function catalogAcquisitionGuide(item: CatalogModel, context: {
  dimension: CatalogDimension; locale?: string;
}): { zh: string; en: string } {
  const format = preferredFormats[context.dimension];
  const source = item.sourceUrl ? ` (${item.sourceUrl})` : '';
  const creditParts = [item.author, item.license].filter(Boolean).join(' · ');
  const credit = creditParts ? ` · ${creditParts}` : '';
  return {
    zh: `获取说明（${item.title}）：请在来源页${source}自行下载（优先 ${format.zh}${credit}）。下载后请放入工作区或拖回对话继续导入，并保留原始许可与署名信息。`,
    en: `How to get it (${item.title}): open the source page${source} and download it yourself (prefer ${format.en}${credit}). After downloading, place the file in the workspace or drag it back into the chat to continue importing, keeping the original license and attribution.`,
  };
}

/** @deprecated Use catalogAcquisitionGuide for source-page-only items; never send an Agent download task for login-gated sources. */
export function catalogDownloadPrompt(item: CatalogModel, context: {
  dimension: CatalogDimension; conversationId?: string; locale?: string;
}): string {
  const guide = catalogAcquisitionGuide(item, context);
  const text = context.locale?.startsWith('zh') ? guide.zh : guide.en;
  const reference = [item.id, context.conversationId && `conversationId=${context.conversationId}`].filter(Boolean).join(' · ');
  return `${text}\n${reference}`;
}
