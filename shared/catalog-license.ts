/** Browser-safe license classification, adoption policy, and acquisition gating for catalog items. */

export type CatalogLicenseClass = 'cc0' | 'attribution' | 'share_alike' | 'noncommercial' | 'proprietary' | 'unknown';

export type CatalogAdoptionPolicy = 'auto_adopt' | 'confirm' | 'link_only' | 'blocked';

export interface CatalogLicenseInput {
  name?: string | null;
  url?: string | null;
  commercialUse?: boolean;
  attributionRequired?: boolean;
}

export interface CatalogLicenseObligations {
  licenseName: string;
  licenseUrl?: string;
  licenseClass: CatalogLicenseClass;
  commercialUse: boolean;
  attributionRequired: boolean;
  attributionText: string;
  evidenceUrl?: string;
  checkedAt: string;
}

export interface CatalogAcquireOptions {
  licenseAcknowledged?: boolean;
  nonCommercialAcknowledged?: boolean;
}

export interface CatalogAcquireCheck {
  allowed: boolean;
  code?: 'license_acknowledgement_required' | 'noncommercial_acknowledgement_required' | 'license_blocked' | 'license_unknown';
  message?: string;
  licenseClass: CatalogLicenseClass;
  obligations: CatalogLicenseObligations;
}

/** Providers whose download path is implemented and audited server-side. */
export const AUTO_ADOPT_DOWNLOAD_PROVIDERS: readonly string[] = ['kenney', 'polyhaven', 'ambientcg', 'opengameart', 'polyfork', 'grab3d', 'threedassets', 'blenderkit', 'cms'];

/** Site-wide CC0 providers with a verified resource review record in shared/free-resources/data.json. */
export const TRUSTED_CC0_PROVIDERS: Readonly<Record<string, { evidenceUrl: string; reviewExpiresAt: string }>> = {
  kenney: { evidenceUrl: 'https://kenney.nl', reviewExpiresAt: '2027-06-16' },
  polyhaven: { evidenceUrl: 'https://polyhaven.com', reviewExpiresAt: '2027-06-16' },
  ambientcg: { evidenceUrl: 'https://ambientcg.com', reviewExpiresAt: '2027-06-16' },
};

export const AUTO_ADOPT_MAX_BYTES = 64 * 1024 * 1024;

const ALLOWED_FORMATS: Readonly<Record<string, readonly string[]>> = {
  '2d': ['png', 'jpg', 'jpeg', 'webp', 'zip'],
  texture: ['png', 'jpg', 'jpeg', 'webp'],
  '3d': ['glb', 'gltf'],
  audio: ['ogg', 'mp3', 'wav'],
};

export function classifyCatalogLicense(input: CatalogLicenseInput | string | undefined | null): CatalogLicenseClass {
  const raw = typeof input === 'string' ? input : input?.name;
  const name = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/[_\s]+/g, '-') : '';
  if (!name) return 'unknown';
  if (/^cc0(?:\b|[\s-])|public-?domain|cc0-1\.0|creativecommons\.org\/publicdomain\/zero/.test(name)) return 'cc0';
  if (/\b(?:non-?commercial|nc)\b|by-nc|-nc\b|\bnc-/.test(name)) return 'noncommercial';
  if (/\b(?:sa|share-?alike|gpl|agpl|lgpl|gplv[23])\b|by-sa|-sa\b|\bgpl/.test(name)) return 'share_alike';
  if (/\bcc-?by\b|attribution|\b(?:mit|apache(?:-2\.0)?|bsd(?:-[23]-clause)?|isc|ofl(?:-1\.1)?|zlib|mpl(?:-2\.0)?)\b/.test(name)) return 'attribution';
  if (/proprietary|all-rights-reserved|mixamo|adobe|restricted|no-?ai|royalty-free/.test(name)) return 'proprietary';
  return 'unknown';
}

export function catalogLicenseUrl(name: string | undefined, provided?: string | null): string | undefined {
  if (provided && typeof provided === 'string' && /^https:\/\//i.test(provided)) return provided.split(/[?#]/)[0];
  const cls = classifyCatalogLicense(name);
  if (cls === 'cc0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
  return undefined;
}

export function catalogAttributionText(item: {
  title?: string;
  author?: string;
  provider?: string;
  sourceUrl?: string;
  license?: string;
  licenseUrl?: string;
  modifications?: string;
}): string {
  const title = item.title?.trim() || 'Untitled asset';
  const author = item.author?.trim() || item.provider?.trim() || 'Unknown author';
  const parts = [`《${title}》 by ${author}`];
  if (item.sourceUrl) parts.push(item.sourceUrl);
  const license = item.license?.trim();
  if (license) parts.push(item.licenseUrl ? `${license} (${item.licenseUrl})` : license);
  parts.push(`changes: ${item.modifications?.trim() || 'none'}`);
  return parts.join(', ');
}

export function catalogObligations(input: CatalogLicenseInput & { title?: string; author?: string; provider?: string; sourceUrl?: string; evidenceUrl?: string; checkedAt?: string }): CatalogLicenseObligations {
  const licenseClass = classifyCatalogLicense(input);
  const commercialUse = typeof input.commercialUse === 'boolean'
    ? input.commercialUse
    : licenseClass !== 'noncommercial' && licenseClass !== 'unknown' && licenseClass !== 'proprietary';
  const attributionRequired = typeof input.attributionRequired === 'boolean'
    ? input.attributionRequired
    : licenseClass === 'attribution' || licenseClass === 'share_alike' || licenseClass === 'noncommercial';
  const licenseName = input.name?.trim() || 'Unknown license';
  const licenseUrl = catalogLicenseUrl(input.name ?? undefined, input.url);
  return {
    licenseName,
    ...(licenseUrl ? { licenseUrl } : {}),
    licenseClass,
    commercialUse,
    attributionRequired,
    attributionText: catalogAttributionText({
      title: input.title,
      author: input.author,
      provider: input.provider,
      sourceUrl: input.sourceUrl,
      license: licenseName === 'Unknown license' ? undefined : licenseName,
      licenseUrl,
    }),
    ...(input.evidenceUrl ? { evidenceUrl: input.evidenceUrl } : {}),
    checkedAt: input.checkedAt ?? new Date().toISOString(),
  };
}

export interface CatalogAdoptableItem {
  id: string;
  title: string;
  provider: string;
  sourceUrl?: string;
  author?: string;
  license?: string;
  licenseUrl?: string;
  commercialUse?: boolean;
  attributionRequired?: boolean;
  licenseClass?: CatalogLicenseClass;
  attributionText?: string;
  downloadable: boolean;
  accountRequired?: boolean;
  paid?: boolean;
  sourceVerified?: boolean;
  evidenceUrl?: string;
  reviewExpiresAt?: string;
  format?: string;
  sizeBytes?: number;
  dimension?: string;
}

export interface CatalogAutoAdoptContext {
  now?: string;
  providerAllowed?: boolean;
  resourceFormal?: boolean;
  resourceVerified?: boolean;
  withinLimits?: boolean;
  allowedFormats?: readonly string[];
  sha256Recorded?: boolean;
  ledgerUpdated?: boolean;
  channel?: 'zip' | 'cloud_web' | 'playable' | 'other';
}

export interface CatalogAutoAdoptResult {
  ok: boolean;
  reasons: string[];
  obligations: CatalogLicenseObligations;
}

function itemWithinLimits(item: CatalogAdoptableItem, allowedFormats?: readonly string[]): boolean {
  if (typeof item.sizeBytes === 'number' && (!Number.isFinite(item.sizeBytes) || item.sizeBytes <= 0 || item.sizeBytes > AUTO_ADOPT_MAX_BYTES)) return false;
  if (item.format) {
    const formats = allowedFormats ?? (item.dimension ? ALLOWED_FORMATS[item.dimension] : undefined);
    if (formats && !formats.includes(item.format.toLowerCase())) return false;
  }
  return true;
}

/**
 * Server-side auto-adopt gate. Auto-adoption is allowed only for verified, unexpired,
 * site-wide or item-level CC0/Public-Domain assets from a supported download provider,
 * with commercial use confirmed, attribution explicitly not required, no account or payment,
 * within format/size limits, and with the SHA-256 and project ledger recorded at import time.
 * Missing booleans never default to permissive values.
 */
export function canAutoAdopt(item: CatalogAdoptableItem, context: CatalogAutoAdoptContext = {}): CatalogAutoAdoptResult {
  const reasons: string[] = [];
  const licenseClass = item.licenseClass ?? classifyCatalogLicense(item);
  if (licenseClass !== 'cc0') reasons.push('license_not_cc0');
  if (item.commercialUse !== true) reasons.push('commercial_use_not_confirmed');
  if (item.attributionRequired !== false) reasons.push('attribution_not_cleared');
  if (item.downloadable !== true) reasons.push('not_downloadable');
  if (item.accountRequired === true) reasons.push('account_required');
  if (item.paid === true) reasons.push('paid');
  if (item.sourceVerified !== true) reasons.push('source_not_verified');
  if (context.resourceFormal === false) reasons.push('resource_not_formal');
  if (context.resourceVerified === false) reasons.push('resource_not_verified');
  const nowMs = Date.parse(context.now ?? new Date().toISOString());
  const expiresMs = item.reviewExpiresAt ? Date.parse(item.reviewExpiresAt) : Number.NaN;
  if (!Number.isFinite(expiresMs) || !Number.isFinite(nowMs) || expiresMs <= nowMs) reasons.push('review_expired');
  const providerAllowed = context.providerAllowed ?? AUTO_ADOPT_DOWNLOAD_PROVIDERS.includes(item.provider);
  if (!providerAllowed) reasons.push('provider_not_allowed');
  if (context.withinLimits === false || !itemWithinLimits(item, context.allowedFormats)) reasons.push('outside_limits');
  if (context.sha256Recorded !== true) reasons.push('sha256_not_recorded');
  if (context.ledgerUpdated !== true) reasons.push('ledger_not_updated');
  if (context.channel === 'playable' && item.attributionRequired !== false) reasons.push('channel_requires_attribution');
  return {
    ok: reasons.length === 0,
    reasons,
    obligations: catalogObligations({
      name: item.license,
      url: item.licenseUrl,
      commercialUse: item.commercialUse,
      attributionRequired: item.attributionRequired,
      title: item.title,
      author: item.author,
      provider: item.provider,
      sourceUrl: item.sourceUrl,
      evidenceUrl: item.evidenceUrl,
    }),
  };
}

/** Eligibility shown to people/agents before import. The actual silent auto-adopt still requires SHA-256 + ledger context. */
export function catalogAdoptionPolicy(item: CatalogAdoptableItem, context: CatalogAutoAdoptContext = {}): CatalogAdoptionPolicy {
  const licenseClass = item.licenseClass ?? classifyCatalogLicense(item);
  if (licenseClass === 'unknown' || licenseClass === 'proprietary') {
    return item.downloadable ? 'blocked' : 'link_only';
  }
  if (item.downloadable !== true || item.accountRequired === true || item.paid === true) return 'link_only';
  if (canAutoAdopt(item, { ...context, sha256Recorded: true, ledgerUpdated: true }).ok) return 'auto_adopt';
  if (licenseClass === 'cc0' || licenseClass === 'attribution' || licenseClass === 'share_alike' || licenseClass === 'noncommercial') return 'confirm';
  return 'link_only';
}

/** Gate every catalog acquisition on the re-verified item license before downloading bytes. */
export function checkCatalogAcquireLicense(
  input: CatalogLicenseInput & { title?: string; author?: string; provider?: string; sourceUrl?: string; evidenceUrl?: string; checkedAt?: string },
  options: CatalogAcquireOptions = {},
): CatalogAcquireCheck {
  const obligations = catalogObligations(input);
  const cls = obligations.licenseClass;
  if (cls === 'unknown') {
    return { allowed: false, code: 'license_unknown', message: 'This catalog item has no verifiable license, so it cannot be acquired automatically. Open the source page for details.', licenseClass: cls, obligations };
  }
  if (cls === 'proprietary') {
    return { allowed: false, code: 'license_blocked', message: 'This catalog item uses a proprietary or restricted license and cannot be acquired automatically.', licenseClass: cls, obligations };
  }
  if (cls === 'cc0') return { allowed: true, licenseClass: cls, obligations };
  if (options.licenseAcknowledged !== true) {
    return { allowed: false, code: 'license_acknowledgement_required', message: `This item is licensed ${obligations.licenseName}. Confirm the license (params.licenseAcknowledged=true) before importing; attribution: ${obligations.attributionText}`, licenseClass: cls, obligations };
  }
  if ((cls === 'noncommercial' || obligations.commercialUse === false) && options.nonCommercialAcknowledged !== true) {
    return { allowed: false, code: 'noncommercial_acknowledgement_required', message: 'This item is non-commercial only. Confirm with params.nonCommercialAcknowledged=true before importing.', licenseClass: cls, obligations };
  }
  return { allowed: true, licenseClass: cls, obligations };
}

/** Backfill public listing fields from a verified license record. */
export function catalogLicenseFields(input: CatalogLicenseInput & {
  title?: string;
  author?: string;
  provider: string;
  sourceUrl?: string;
  evidenceUrl?: string;
  checkedAt?: string;
  sourceVerified?: boolean;
  reviewExpiresAt?: string;
  format?: string;
  sizeBytes?: number;
  dimension?: string;
  downloadable?: boolean;
  accountRequired?: boolean;
  paid?: boolean;
}) {
  const obligations = catalogObligations(input);
  const licenseClass = obligations.licenseClass;
  const trusted = TRUSTED_CC0_PROVIDERS[input.provider];
  const trustedCc0 = trusted !== undefined && licenseClass === 'cc0';
  // Missing license booleans never default to permissive values, except facts verified for
  // site-wide CC0 providers in the reviewed resource registry.
  const commercialUse = typeof input.commercialUse === 'boolean' ? input.commercialUse : (trustedCc0 ? true : undefined);
  const attributionRequired = typeof input.attributionRequired === 'boolean' ? input.attributionRequired : (trustedCc0 ? false : undefined);
  const sourceVerified = input.sourceVerified === true || trustedCc0;
  const reviewExpiresAt = input.reviewExpiresAt ?? (trustedCc0 ? trusted.reviewExpiresAt : undefined);
  const base = {
    licenseUrl: obligations.licenseUrl,
    ...(typeof commercialUse === 'boolean' ? { commercialUse } : {}),
    ...(typeof attributionRequired === 'boolean' ? { attributionRequired } : {}),
    licenseClass,
    attributionText: obligations.attributionText,
    sourceVerified,
    ...(reviewExpiresAt ? { reviewExpiresAt } : {}),
    evidenceUrl: input.evidenceUrl ?? trusted?.evidenceUrl,
    checkedAt: input.checkedAt ?? new Date().toISOString(),
  };
  const policy = catalogAdoptionPolicy({
    id: '',
    title: input.title ?? '',
    provider: input.provider,
    downloadable: input.downloadable === true,
    licenseClass,
    commercialUse,
    attributionRequired,
    sourceVerified,
    reviewExpiresAt,
    accountRequired: input.accountRequired === true,
    paid: input.paid === true,
    license: input.name ?? undefined,
    licenseUrl: obligations.licenseUrl,
    sourceUrl: input.sourceUrl,
    author: input.author,
    evidenceUrl: base.evidenceUrl,
    format: input.format,
    sizeBytes: input.sizeBytes,
    dimension: input.dimension,
  });
  return { ...base, adoptionPolicy: policy };
}
