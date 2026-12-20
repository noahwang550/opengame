import rawData from './data.json' with { type: 'json' };
import {
  FREE_RESOURCE_SCHEMA_VERSION,
  freeResourceTaskGroups,
  nativeCatalogSearchCalls,
  resourceAgentActions,
  summarizeResourceLicense,
  validNativeCatalogs,
  type FreeResource,
  type FreeResourceDataFile,
  type FreeResourceDetailResponse,
  type FreeResourceListResponse,
  type FreeResourceListItem,
  type FreeResourceRole,
  type FreeResourceTaskGroup,
} from './schema.ts';

const catalog = rawData as FreeResourceDataFile;
const resources = catalog.resources;
const resourceIndex = new Map(resources.map((resource, index) => [resource.id, { resource, index }]));

export class FreeResourceCursorError extends Error {
  readonly code = 'CURSOR_STALE';

  constructor(message = 'The resource catalog changed or this cursor belongs to another query. Restart the search.') {
    super(message);
    this.name = 'FreeResourceCursorError';
  }
}

export interface FreeResourceQueryInput {
  query?: string;
  locale?: string;
  role?: string;
  license?: string;
  media?: string;
  cursor?: string;
  limit?: number;
  now?: string;
}

interface NormalizedQuery {
  query: string;
  locale: 'en' | 'zh-CN';
  role: FreeResourceTaskGroup;
  license: string;
  media: string;
}

export function freeResourceCatalogVersion(): string {
  return catalog.catalogVersion;
}

export function freeResourceSchemaVersion(): number {
  return catalog.schemaVersion;
}

export function listAllFreeResources(): readonly FreeResource[] {
  return resources;
}

/** Only zh-CN and en carry catalog content; other UI locales explicitly fall back to English. */
const CONTENT_LOCALES: Record<string, 'en' | 'zh-CN'> = { en: 'en', 'zh-CN': 'zh-CN' };

function localized(locale: string | undefined): 'en' | 'zh-CN' {
  return CONTENT_LOCALES[locale ?? ''] ?? 'en';
}

function taskGroup(input: string | undefined): FreeResourceTaskGroup {
  const value = typeof input === 'string' ? input.trim() : 'all';
  return freeResourceTaskGroups.some(group => group.id === value) ? value as FreeResourceTaskGroup : 'all';
}

function normalizeQuery(input: FreeResourceQueryInput): NormalizedQuery {
  return {
    query: String(input.query ?? '').trim().toLowerCase().slice(0, 200),
    locale: localized(input.locale),
    role: taskGroup(input.role),
    license: String(input.license ?? '').trim().toLowerCase().slice(0, 64),
    media: String(input.media ?? '').trim().toLowerCase().slice(0, 64),
  };
}

function groupRoles(group: FreeResourceTaskGroup): readonly FreeResourceRole[] | undefined {
  const entry = freeResourceTaskGroups.find(item => item.id === group);
  return entry && entry.roles.length ? entry.roles as readonly FreeResourceRole[] : undefined;
}

function queryHaystack(resource: FreeResource): string {
  return [
    resource.id,
    resource.title.en,
    resource.title['zh-CN'],
    resource.summary.en,
    resource.summary['zh-CN'],
    ...resource.roles,
    resource.form,
    resource.availability,
    resource.tier,
    resource.license.scope,
    ...resource.license.components.flatMap(component => [
      component.subject,
      component.license,
      component.spdx ?? '',
      component.notes ?? '',
      component.notesZh ?? '',
    ]),
    ...resource.searchTerms.en,
    ...resource.searchTerms['zh-CN'],
    ...resource.provenanceRefs,
  ].join(' ').toLowerCase();
}

function matchesQuery(resource: FreeResource, normalized: NormalizedQuery): boolean {
  const roles = groupRoles(normalized.role);
  if (roles && !roles.some(role => resource.roles.includes(role))) return false;

  const license = summarizeResourceLicense(resource);
  if (normalized.license && normalized.license !== 'all') {
    if (license.commercial !== normalized.license && license.scope !== normalized.license) return false;
  }

  const haystack = queryHaystack(resource);
  if (normalized.media && normalized.media !== 'all' && !haystack.includes(normalized.media)) return false;
  if (!normalized.query) return true;
  return normalized.query.split(/\s+/).every(token => haystack.includes(token));
}

function reviewView(resource: FreeResource, now: string) {
  const expires = Boolean(resource.review.nextReviewAt && resource.review.nextReviewAt < now);
  return {
    ...resource.review,
    status: expires && resource.review.status === 'verified' ? 'needs_review' as const : resource.review.status,
    expires,
  };
}

function listItem(resource: FreeResource, locale: 'en' | 'zh-CN', now: string): FreeResourceListItem {
  return {
    id: resource.id,
    revision: resource.revision,
    title: resource.title[locale],
    summary: resource.summary[locale],
    roles: resource.roles,
    form: resource.form,
    availability: resource.availability,
    tier: resource.tier,
    ...(resource.access.officialUrl ? { officialUrl: resource.access.officialUrl } : {}),
    ...(resource.access.documentationUrl ? { documentationUrl: resource.access.documentationUrl } : {}),
    ...(validNativeCatalogs(resource, now).length ? { nativeCatalogs: validNativeCatalogs(resource, now) } : {}),
    licenseSummary: summarizeResourceLicense(resource),
    review: reviewView(resource, now),
  };
}

function cursorKey(normalized: NormalizedQuery): string {
  const serialized = JSON.stringify([
    FREE_RESOURCE_SCHEMA_VERSION,
    catalog.catalogVersion,
    normalized,
  ]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function encodeCursor(normalized: NormalizedQuery, offset: number): string {
  return `v1:${catalog.schemaVersion}:${catalog.catalogVersion}:${cursorKey(normalized)}:${offset}`;
}

function decodeCursor(cursor: string, normalized: NormalizedQuery): number {
  const parts = cursor.split(':');
  if (parts.length !== 5 || parts[0] !== 'v1' || Number(parts[1]) !== catalog.schemaVersion) {
    throw new FreeResourceCursorError();
  }
  if (parts[2] !== catalog.catalogVersion || parts[3] !== cursorKey(normalized)) {
    throw new FreeResourceCursorError();
  }
  const offset = Number(parts[4]);
  if (!Number.isSafeInteger(offset) || offset <= 0 || offset > resources.length) {
    throw new FreeResourceCursorError();
  }
  return offset;
}

export function queryFreeResources(input: FreeResourceQueryInput = {}): FreeResourceListResponse {
  const normalized = normalizeQuery(input);
  const now = String(input.now ?? new Date().toISOString()).slice(0, 10);
  const offset = input.cursor ? decodeCursor(String(input.cursor), normalized) : 0;
  const requestedLimit = Number.isFinite(input.limit) ? Math.floor(Number(input.limit)) : 20;
  const limit = Math.max(1, Math.min(50, requestedLimit));
  const matched = resources
    .map((resource, index) => ({ resource, index }))
    .filter(({ resource }) => matchesQuery(resource, normalized))
    .sort((left, right) => {
      if (left.resource.tier !== right.resource.tier) return left.resource.tier === 'formal' ? -1 : 1;
      return left.index - right.index;
    })
    .map(({ resource }) => resource);
  const items = matched.slice(offset, offset + limit).map(resource => listItem(resource, normalized.locale, now));
  const nextOffset = offset + items.length;
  return {
    schemaVersion: catalog.schemaVersion,
    catalogVersion: catalog.catalogVersion,
    total: matched.length,
    items,
    nextCursor: nextOffset < matched.length ? encodeCursor(normalized, nextOffset) : null,
  };
}

export function getFreeResource(id: string, options: { locale?: string; now?: string } = {}): FreeResourceDetailResponse | undefined {
  const entry = resourceIndex.get(id.trim());
  if (!entry) return undefined;
  const now = String(options.now ?? new Date().toISOString()).slice(0, 10);
  const review = reviewView(entry.resource, now);
  const resource = { ...entry.resource, review };
  const nativeCatalogs = validNativeCatalogs(resource, now);
  return {
    schemaVersion: catalog.schemaVersion,
    catalogVersion: catalog.catalogVersion,
    resource,
    derived: {
      licenseSummary: summarizeResourceLicense(entry.resource),
      canOpenOfficialSource: Boolean(entry.resource.access.officialUrl),
      canJumpToNativeCatalog: nativeCatalogs.length > 0,
      nativeCatalogs,
      searchCalls: nativeCatalogSearchCalls(nativeCatalogs),
      review,
      availableAgentActions: resourceAgentActions(resource, now),
    },
  };
}
