import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FREE_RESOURCE_SCHEMA_VERSION,
  freeResourceAvailabilityValues,
  freeResourceForms,
  freeResourceRoles,
  freeResourceTiers,
  licenseAttributionValues,
  licenseCommercialValues,
  licenseScopes,
  reviewStatusValues,
  type FreeResourceDataFile,
} from '../shared/free-resources/schema.ts';
import {
  MAPPABLE_PROVIDER_IDS,
  providerSupportsDimension,
} from '../shared/free-resources/providers.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataArg = process.argv.find(arg => arg.startsWith('--data='))?.slice('--data='.length);
const dataPath = dataArg ? path.resolve(dataArg) : path.join(root, 'shared/free-resources/data.json');
const requiredSections = ['0', '1', '2', '3', '4.1', '4.2', '5', '6', '7', '8', '9', '10'];
const requiredRiskSamples = [
  ['aseprite', 'paid'],
  ['lemo-animi', 'forbidden'],
  ['lemo-opuscar', 'mixed'],
  ['freesound', 'per_item'],
];

function fail(message: string): never {
  throw new Error(`free resource catalog validation failed: ${message}`);
}

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function assertLocalizedText(value: unknown, location: string) {
  if (!isRecord(value) || typeof value.en !== 'string' || !value.en.trim() || typeof value['zh-CN'] !== 'string' || !value['zh-CN'].trim()) {
    fail(`${location} must contain non-empty en and zh-CN text`);
  }
}

function assertHttpsUrl(value: unknown, location: string) {
  if (typeof value !== 'string' || !value.trim()) fail(`${location} is required`);
  let url: URL;
  try { url = new URL(value); } catch { fail(`${location} is not a valid URL`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) fail(`${location} must be a credential-free standard-port HTTPS URL`);
}

function hashResources(resources: unknown): string {
  return createHash('sha256').update(JSON.stringify(resources)).digest('hex').slice(0, 16);
}

async function main() {
  const updateVersion = process.argv.includes('--update-version');
  const data = JSON.parse(await readFile(dataPath, 'utf8')) as FreeResourceDataFile;
  if (data.schemaVersion !== FREE_RESOURCE_SCHEMA_VERSION) fail(`schemaVersion must be ${FREE_RESOURCE_SCHEMA_VERSION}`);
  if (!Array.isArray(data.resources) || data.resources.length < 49) fail('expected at least 49 resources from the reviewed attachment');

  const expectedVersion = hashResources(data.resources);
  if (updateVersion) {
    data.catalogVersion = expectedVersion;
    await writeFile(dataPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  } else if (data.catalogVersion !== expectedVersion) {
    fail(`catalogVersion ${data.catalogVersion} does not match content hash ${expectedVersion}; run with --update-version`);
  }

  const ids = new Set<string>();
  const sections = new Set<string>();
  for (const [index, resource] of data.resources.entries()) {
    const location = `resources[${index}]`;
    if (!isRecord(resource)) fail(`${location} must be an object`);
    if (typeof resource.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,80}$/.test(resource.id)) fail(`${location}.id is invalid`);
    if (ids.has(resource.id)) fail(`duplicate resource id ${resource.id}`);
    ids.add(resource.id);
    if (!Number.isSafeInteger(resource.revision) || resource.revision < 1) fail(`${resource.id}.revision must be a positive integer`);
    assertLocalizedText(resource.title, `${resource.id}.title`);
    assertLocalizedText(resource.summary, `${resource.id}.summary`);
    if (!Array.isArray(resource.roles) || !resource.roles.length || resource.roles.some(role => !freeResourceRoles.includes(role))) fail(`${resource.id}.roles contains an invalid role`);
    if (!freeResourceForms.includes(resource.form)) fail(`${resource.id}.form is invalid`);
    if (!freeResourceAvailabilityValues.includes(resource.availability)) fail(`${resource.id}.availability is invalid`);
    if (!freeResourceTiers.includes(resource.tier)) fail(`${resource.id}.tier is invalid`);
    if (!Array.isArray(resource.provenanceRefs) || !resource.provenanceRefs.length) fail(`${resource.id}.provenanceRefs is empty`);
    for (const ref of resource.provenanceRefs) sections.add(String(ref));
    if (!Array.isArray(resource.searchTerms.en) || !resource.searchTerms.en.length || !Array.isArray(resource.searchTerms['zh-CN']) || !resource.searchTerms['zh-CN'].length) {
      fail(`${resource.id}.searchTerms must include en and zh-CN terms`);
    }

    if (!isRecord(resource.access)) fail(`${resource.id}.access is missing`);
    if (resource.access.officialUrl !== undefined) assertHttpsUrl(resource.access.officialUrl, `${resource.id}.access.officialUrl`);
    if (resource.access.documentationUrl !== undefined) assertHttpsUrl(resource.access.documentationUrl, `${resource.id}.access.documentationUrl`);
    if (resource.tier === 'formal' && !resource.access.officialUrl) fail(`${resource.id} is formal but has no officialUrl`);
    if ((resource.access as Record<string, unknown>).nativeCatalog !== undefined) fail(`${resource.id}.access.nativeCatalog is retired; use the nativeCatalogs array`);
    if (resource.access.nativeCatalogs !== undefined) {
      if (!Array.isArray(resource.access.nativeCatalogs)) fail(`${resource.id}.access.nativeCatalogs must be an array`);
      if (resource.access.nativeCatalogs.length > 2) fail(`${resource.id}.access.nativeCatalogs must contain at most 2 mappings`);
      if (resource.access.nativeCatalogs.length > 0) {
        if (resource.tier !== 'formal') fail(`${resource.id} has native catalog mappings but is not formal`);
        if (!resource.roles.includes('asset_source')) fail(`${resource.id} has native catalog mappings but is not an asset_source`);
        if (resource.review.status !== 'verified') fail(`${resource.id} has native catalog mappings but is not verified`);
        if (!resource.review.nextReviewAt) fail(`${resource.id} has native catalog mappings but no nextReviewAt`);
        if (resource.review.nextReviewAt && resource.review.nextReviewAt < new Date().toISOString().slice(0, 10)) {
          fail(`${resource.id} has expired review and must not expose native catalog mappings`);
        }
      }
      const seenMappings = new Set<string>();
      for (const mapping of resource.access.nativeCatalogs) {
        if (!isRecord(mapping)) fail(`${resource.id}.access.nativeCatalogs entries must be objects`);
        if (mapping.dimension !== '2d' && mapping.dimension !== '3d' && mapping.dimension !== 'texture') {
          fail(`${resource.id} has unsupported native catalog dimension ${String(mapping.dimension)} (audio has no live external search)`);
        }
        if (typeof mapping.provider !== 'string' || !MAPPABLE_PROVIDER_IDS.includes(mapping.provider)) {
          fail(`${resource.id} has unsupported native catalog provider ${String(mapping.provider)}`);
        }
        if (!providerSupportsDimension(mapping.provider, mapping.dimension)) {
          fail(`${resource.id} maps ${mapping.provider} to unsupported dimension ${mapping.dimension}`);
        }
        if (typeof mapping.seedQuery !== 'string' || !mapping.seedQuery.trim() || mapping.seedQuery.length > 80) {
          fail(`${resource.id} native catalog mapping requires a bounded non-empty seedQuery (<= 80 chars)`);
        }
        const key = `${mapping.dimension}:${mapping.provider}`;
        if (seenMappings.has(key)) fail(`${resource.id} has duplicate native catalog mapping ${key}`);
        seenMappings.add(key);
      }
    }

    if (!licenseScopes.includes(resource.license?.scope)) fail(`${resource.id}.license.scope is invalid`);
    if (!Array.isArray(resource.license?.components) || !resource.license.components.length) fail(`${resource.id}.license.components is empty`);
    for (const component of resource.license.components) {
      if (typeof component.id !== 'string' || typeof component.subject !== 'string' || typeof component.license !== 'string' || !component.license.trim()) {
        fail(`${resource.id} has an incomplete license component`);
      }
      if (!licenseCommercialValues.includes(component.commercial)) fail(`${resource.id}/${component.id}.commercial is invalid`);
      if (!licenseAttributionValues.includes(component.attribution)) fail(`${resource.id}/${component.id}.attribution is invalid`);
      if (resource.tier === 'formal' && !component.evidenceUrl) fail(`${resource.id}/${component.id} is formal but has no license evidenceUrl`);
      if (component.evidenceUrl !== undefined) assertHttpsUrl(component.evidenceUrl, `${resource.id}/${component.id}.evidenceUrl`);
    }

    if (!reviewStatusValues.includes(resource.review?.status)) fail(`${resource.id}.review.status is invalid`);
    if (resource.review.verifiedAt !== undefined) assertIsoDate(resource.review.verifiedAt, `${resource.id}.review.verifiedAt`);
    if (resource.review.nextReviewAt !== undefined) assertIsoDate(resource.review.nextReviewAt, `${resource.id}.review.nextReviewAt`);
    if (resource.review.verifiedAt && resource.review.nextReviewAt && resource.review.nextReviewAt <= resource.review.verifiedAt) {
      fail(`${resource.id}.review.nextReviewAt must be after verifiedAt`);
    }
    if (resource.tier === 'formal' && !resource.review.verifiedAt) fail(`${resource.id} is formal but has no verifiedAt`);
  }

  for (const section of requiredSections) {
    if (!sections.has(section)) fail(`attachment section ${section} is not represented in provenanceRefs`);
  }
  for (const [id, expectedScope] of requiredRiskSamples) {
    const resource = data.resources.find(item => item.id === id);
    if (!resource) fail(`required risk sample ${id} is missing`);
    if (expectedScope === 'paid' && resource.availability !== 'paid') fail('Aseprite must remain marked paid');
    if (expectedScope === 'forbidden' && resource.license.components[0]?.commercial !== 'forbidden') fail('lemo-animi must remain non-commercial');
    if (expectedScope === 'mixed' && resource.license.scope !== 'mixed') fail('lemo-opuscar must remain mixed-license');
    if (expectedScope === 'per_item' && resource.license.scope !== 'per_item') fail(`${id} must remain per-item licensed`);
  }

  console.log(`Validated ${data.resources.length} free resources across ${sections.size} attachment sections (catalog ${data.catalogVersion}).`);
}

function assertIsoDate(value: unknown, location: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    fail(`${location} must be an ISO date`);
  }
}

await main();
