import { MAPPABLE_PROVIDER_IDS, providerSupportsDimension } from './providers.ts';

export const FREE_RESOURCE_SCHEMA_VERSION = 2;
export const FREE_RESOURCE_CATALOG_PATH = '/free-resources';

export const freeResourceRoles = [
  'asset_source',
  'authoring_tool',
  'code_skill',
  'workbench',
  'publish_platform',
  'example_reference',
  'reference_doc',
] as const;

export type FreeResourceRole = (typeof freeResourceRoles)[number];

export const freeResourceTaskGroups = [
  { id: 'all', roles: [], label: 'All resources' },
  { id: 'assets', roles: ['asset_source'], label: 'Ready-made assets' },
  { id: 'tools', roles: ['authoring_tool'], label: 'Creation tools' },
  { id: 'code', roles: ['code_skill'], label: 'Code & Agent skills' },
  { id: 'examples', roles: ['example_reference', 'workbench'], label: 'Examples & engineering' },
  { id: 'publishing', roles: ['publish_platform', 'reference_doc'], label: 'Publishing & operations' },
] as const;

export type FreeResourceTaskGroup = (typeof freeResourceTaskGroups)[number]['id'];

export const freeResourceForms = [
  'website',
  'desktop_app',
  'cli',
  'code_repository',
  'platform',
  'document',
] as const;

export type FreeResourceForm = (typeof freeResourceForms)[number];

export const freeResourceAvailabilityValues = ['public', 'account_required', 'paid', 'unknown'] as const;
export type FreeResourceAvailability = (typeof freeResourceAvailabilityValues)[number];

export const freeResourceTiers = ['formal', 'reference'] as const;
export type FreeResourceTier = (typeof freeResourceTiers)[number];

export const licenseScopes = ['site_wide', 'per_item', 'repository_root', 'mixed', 'proprietary', 'unknown', 'not_applicable'] as const;
export type LicenseScope = (typeof licenseScopes)[number];

export const licenseCommercialValues = ['allowed', 'conditional', 'forbidden', 'per_item', 'unknown', 'not_applicable'] as const;
export type LicenseCommercial = (typeof licenseCommercialValues)[number];

export const licenseAttributionValues = ['none', 'required', 'per_item', 'unknown', 'not_applicable'] as const;
export type LicenseAttribution = (typeof licenseAttributionValues)[number];

export const reviewStatusValues = ['verified', 'needs_review', 'unclear'] as const;
export type ReviewStatus = (typeof reviewStatusValues)[number];

export type LicenseCommercialSummary = LicenseCommercial | 'mixed';

export interface LocalizedText {
  en: string;
  'zh-CN': string;
}

export interface NativeCatalogMapping {
  dimension: '2d' | '3d' | 'texture';
  provider: string;
  seedQuery?: string;
}

export interface FreeResourceAccess {
  officialUrl?: string;
  documentationUrl?: string;
  nativeCatalogs?: NativeCatalogMapping[];
}

export interface FreeResourceLicenseComponent {
  id: string;
  subject: string;
  license: string;
  spdx?: string;
  commercial: LicenseCommercial;
  attribution: LicenseAttribution;
  evidenceUrl?: string;
  notes?: string;
  notesZh?: string;
}

export interface FreeResourceReview {
  status: ReviewStatus;
  verifiedAt?: string;
  nextReviewAt?: string;
}

export interface FreeResource {
  id: string;
  revision: number;
  title: LocalizedText;
  summary: LocalizedText;
  roles: FreeResourceRole[];
  form: FreeResourceForm;
  availability: FreeResourceAvailability;
  tier: FreeResourceTier;
  access: FreeResourceAccess;
  license: {
    scope: LicenseScope;
    components: FreeResourceLicenseComponent[];
  };
  review: FreeResourceReview;
  provenanceRefs: string[];
  searchTerms: {
    en: string[];
    'zh-CN': string[];
  };
}

export interface FreeResourceDataFile {
  schemaVersion: number;
  catalogVersion: string;
  resources: FreeResource[];
}

export interface FreeResourceLicenseSummary {
  scope: LicenseScope;
  commercial: LicenseCommercialSummary;
  attribution: LicenseAttribution | 'mixed';
  names: string[];
}

export interface FreeResourceListItem {
  id: string;
  revision: number;
  title: string;
  summary: string;
  roles: FreeResourceRole[];
  form: FreeResourceForm;
  availability: FreeResourceAvailability;
  tier: FreeResourceTier;
  officialUrl?: string;
  documentationUrl?: string;
  nativeCatalogs?: NativeCatalogMapping[];
  licenseSummary: FreeResourceLicenseSummary;
  review: {
    status: ReviewStatus;
    verifiedAt?: string;
    nextReviewAt?: string;
    expires: boolean;
  };
}

export interface FreeResourceListResponse {
  schemaVersion: number;
  catalogVersion: string;
  total: number;
  items: FreeResourceListItem[];
  nextCursor: string | null;
}

export interface FreeResourceSearchCall {
  kind: 'models_2d' | 'models_3d' | 'textures';
  provider: string;
  query: string;
}

export interface FreeResourceDetailResponse {
  schemaVersion: number;
  catalogVersion: string;
  resource: FreeResource;
  derived: {
    licenseSummary: FreeResourceLicenseSummary;
    canOpenOfficialSource: boolean;
    canJumpToNativeCatalog: boolean;
    nativeCatalogs: NativeCatalogMapping[];
    searchCalls: FreeResourceSearchCall[];
    review: { status: ReviewStatus; verifiedAt?: string; nextReviewAt?: string; expires: boolean };
    availableAgentActions: string[];
  };
}

export function summarizeResourceLicense(resource: Pick<FreeResource, 'license'>): FreeResourceLicenseSummary {
  const components = resource.license.components;
  const commercialValues = new Set(components.map(component => component.commercial));
  let commercial: LicenseCommercialSummary;
  if (!components.length || resource.license.scope === 'not_applicable') commercial = 'not_applicable';
  else if (resource.license.scope === 'per_item') commercial = 'per_item';
  else if (resource.license.scope === 'mixed') commercial = 'mixed';
  else if (resource.license.scope === 'unknown') commercial = 'unknown';
  else if (commercialValues.has('per_item')) commercial = 'per_item';
  else if (commercialValues.size === 1) commercial = components[0].commercial;
  else if ([...commercialValues].every(value => value === 'allowed' || value === 'conditional')) commercial = 'conditional';
  else if (commercialValues.has('unknown')) commercial = 'unknown';
  else commercial = 'mixed';

  const attributionValues = new Set(components.map(component => component.attribution));
  let attribution: FreeResourceLicenseSummary['attribution'];
  if (!components.length || resource.license.scope === 'not_applicable') attribution = 'not_applicable';
  else if (attributionValues.has('per_item')) attribution = 'per_item';
  else if (attributionValues.size === 1) attribution = components[0].attribution;
  else if (attributionValues.has('unknown')) attribution = 'unknown';
  else attribution = 'mixed';

  return {
    scope: resource.license.scope,
    commercial,
    attribution,
    names: [...new Set(components.map(component => component.license).filter(Boolean))],
  };
}

/** Valid jump mappings share one gating rule for cards, details, and agent actions. */
export function validNativeCatalogs(
  resource: Pick<FreeResource, 'tier' | 'roles' | 'review' | 'access'>,
  now: string = new Date().toISOString().slice(0, 10),
): NativeCatalogMapping[] {
  if (resource.tier !== 'formal' || resource.review.status !== 'verified') return [];
  if (!resource.review.nextReviewAt || resource.review.nextReviewAt < now) return [];
  const mappings = resource.access.nativeCatalogs ?? [];
  return mappings.filter(mapping =>
    resource.roles.includes('asset_source')
    && MAPPABLE_PROVIDER_IDS.includes(mapping.provider)
    && providerSupportsDimension(mapping.provider, mapping.dimension)
    && typeof mapping.seedQuery === 'string'
    && mapping.seedQuery.trim().length > 0
    && mapping.seedQuery.length <= 80,
  );
}

export function nativeCatalogSearchCalls(mappings: NativeCatalogMapping[]): FreeResourceSearchCall[] {
  return mappings.map(mapping => ({
    kind: mapping.dimension === '2d' ? 'models_2d' : mapping.dimension === '3d' ? 'models_3d' : 'textures',
    provider: mapping.provider,
    query: mapping.seedQuery?.trim() ?? '',
  }));
}

export function resourceAgentActions(
  resource: Pick<FreeResource, 'tier' | 'roles' | 'review' | 'access'>,
  now: string = new Date().toISOString().slice(0, 10),
): string[] {
  const actions: string[] = ['explain_license'];
  if (resource.tier === 'formal' && resource.review.status === 'verified' && !(resource.review.nextReviewAt && resource.review.nextReviewAt < now)) {
    if (resource.roles.some(role => role === 'asset_source' || role === 'authoring_tool' || role === 'code_skill')) {
      actions.push('suggest_next_step');
    }
    if (validNativeCatalogs(resource, now).length > 0) actions.push('search_registered_catalog');
  }
  return actions;
}
