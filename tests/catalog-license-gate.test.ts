import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAutoAdopt,
  catalogAdoptionPolicy,
  catalogAttributionText,
  checkCatalogAcquireLicense,
  classifyCatalogLicense,
  type CatalogAdoptableItem,
} from '../shared/catalog-license.ts';

const NOW = '2026-12-19T00:00:00.000Z';
const cc0Item: CatalogAdoptableItem = {
  id: 'kenney:pixel-platformer',
  title: 'Pixel Platformer',
  provider: 'kenney',
  sourceUrl: 'https://kenney.nl/assets/pixel-platformer',
  author: 'Kenney',
  license: 'CC0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  licenseClass: 'cc0',
  commercialUse: true,
  attributionRequired: false,
  downloadable: true,
  sourceVerified: true,
  reviewExpiresAt: '2027-06-16',
  format: 'zip',
  dimension: '2d',
};
const okContext = { now: NOW, sha256Recorded: true, ledgerUpdated: true, channel: 'zip' as const };

test('canAutoAdopt accepts only complete, verified, unexpired CC0 assets with recorded SHA-256 and ledger', () => {
  const result = canAutoAdopt(cc0Item, okContext);
  assert.equal(result.ok, true, result.reasons.join(','));
  assert.deepEqual(result.reasons, []);
  assert.equal(result.obligations.licenseClass, 'cc0');
  assert.equal(result.obligations.attributionRequired, false);

  const blockedCases: Array<[string, Partial<CatalogAdoptableItem>, Record<string, unknown>, string]> = [
    ['missing sha256', {}, { sha256Recorded: false }, 'sha256_not_recorded'],
    ['missing ledger', {}, { ledgerUpdated: false }, 'ledger_not_updated'],
    ['missing sha256 flag entirely', {}, { sha256Recorded: undefined }, 'sha256_not_recorded'],
    ['missing ledger flag entirely', {}, { ledgerUpdated: undefined }, 'ledger_not_updated'],
    ['CC-BY', { license: 'CC-BY-4.0', licenseClass: 'attribution' }, {}, 'license_not_cc0'],
    ['CC-BY-SA', { license: 'CC-BY-SA-4.0', licenseClass: 'share_alike' }, {}, 'license_not_cc0'],
    ['GPL-3.0', { license: 'GPL-3.0', licenseClass: 'share_alike' }, {}, 'license_not_cc0'],
    ['CC-BY-NC', { license: 'CC-BY-NC-4.0', licenseClass: 'noncommercial' }, {}, 'license_not_cc0'],
    ['CC-BY-NC-SA', { license: 'CC-BY-NC-SA-4.0', licenseClass: 'noncommercial' }, {}, 'license_not_cc0'],
    ['unknown license', { license: 'Custom license', licenseClass: 'unknown' }, {}, 'license_not_cc0'],
    ['missing license name', { license: undefined, licenseClass: undefined }, {}, 'license_not_cc0'],
    ['proprietary', { license: 'Mixamo proprietary', licenseClass: 'proprietary' }, {}, 'license_not_cc0'],
    ['commercialUse missing', { commercialUse: undefined }, {}, 'commercial_use_not_confirmed'],
    ['commercialUse false', { commercialUse: false }, {}, 'commercial_use_not_confirmed'],
    ['attributionRequired missing', { attributionRequired: undefined }, {}, 'attribution_not_cleared'],
    ['attributionRequired true', { attributionRequired: true }, {}, 'attribution_not_cleared'],
    ['expired review', { reviewExpiresAt: '2026-01-01' }, {}, 'review_expired'],
    ['missing review date', { reviewExpiresAt: undefined }, {}, 'review_expired'],
    ['not downloadable', { downloadable: false }, {}, 'not_downloadable'],
    ['account required', { accountRequired: true }, {}, 'account_required'],
    ['paid asset', { paid: true }, {}, 'paid'],
    ['unverified source', { sourceVerified: false }, {}, 'source_not_verified'],
    ['missing sourceVerified', { sourceVerified: undefined }, {}, 'source_not_verified'],
    ['provider not allowlisted', {}, { providerAllowed: false }, 'provider_not_allowed'],
    ['resource not formal', {}, { resourceFormal: false }, 'resource_not_formal'],
    ['resource not verified', {}, { resourceVerified: false }, 'resource_not_verified'],
    ['oversize payload', { sizeBytes: 128 * 1024 * 1024 }, {}, 'outside_limits'],
    ['unsupported format', { format: 'exe', dimension: '3d' }, {}, 'outside_limits'],
    ['explicit limit failure', {}, { withinLimits: false }, 'outside_limits'],
  ];
  for (const [label, itemPatch, contextPatch, expectedReason] of blockedCases) {
    const resultBlocked = canAutoAdopt({ ...cc0Item, ...itemPatch }, { ...okContext, ...contextPatch });
    assert.equal(resultBlocked.ok, false, `${label} must not auto-adopt`);
    assert.ok(resultBlocked.reasons.includes(expectedReason), `${label} must report ${expectedReason}, got ${resultBlocked.reasons.join(',')}`);
  }
});

test('catalogAdoptionPolicy separates auto-adopt, confirm, link-only, and blocked', () => {
  assert.equal(catalogAdoptionPolicy(cc0Item, { now: NOW }), 'auto_adopt');
  assert.equal(catalogAdoptionPolicy({ ...cc0Item, reviewExpiresAt: undefined }, { now: NOW }), 'confirm');
  assert.equal(catalogAdoptionPolicy({ ...cc0Item, license: 'CC-BY-4.0', licenseClass: 'attribution', attributionRequired: true }, { now: NOW }), 'confirm');
  assert.equal(catalogAdoptionPolicy({ ...cc0Item, accountRequired: true }, { now: NOW }), 'link_only');
  assert.equal(catalogAdoptionPolicy({ ...cc0Item, downloadable: false }, { now: NOW }), 'link_only');
  assert.equal(catalogAdoptionPolicy({ ...cc0Item, license: 'Custom', licenseClass: 'unknown' }, { now: NOW }), 'blocked');
  assert.equal(catalogAdoptionPolicy({ ...cc0Item, license: 'Mixamo proprietary', licenseClass: 'proprietary', downloadable: false }, { now: NOW }), 'link_only');
});

test('classifyCatalogLicense recognizes cc0, attribution, share-alike, noncommercial, proprietary, and unknown', () => {
  assert.equal(classifyCatalogLicense('CC0'), 'cc0');
  assert.equal(classifyCatalogLicense('Public Domain'), 'cc0');
  assert.equal(classifyCatalogLicense('CC-BY-4.0'), 'attribution');
  assert.equal(classifyCatalogLicense('CC-BY-SA-4.0'), 'share_alike');
  assert.equal(classifyCatalogLicense('GPL-3.0-or-later'), 'share_alike');
  assert.equal(classifyCatalogLicense('CC-BY-NC-4.0'), 'noncommercial');
  assert.equal(classifyCatalogLicense('CC-BY-NC-SA-4.0'), 'noncommercial');
  assert.equal(classifyCatalogLicense('Mixamo proprietary'), 'proprietary');
  assert.equal(classifyCatalogLicense('All rights reserved'), 'proprietary');
  assert.equal(classifyCatalogLicense('Example catalog license'), 'unknown');
  assert.equal(classifyCatalogLicense(undefined), 'unknown');
  assert.equal(classifyCatalogLicense(''), 'unknown');
});

test('catalog acquisition gate requires acknowledgement for non-CC0, NC, and blocks unknown/proprietary', () => {
  const base = { title: 'Pixel Hero', author: 'Artist', provider: 'opengameart', sourceUrl: 'https://opengameart.org/content/hero', evidenceUrl: 'https://opengameart.org/content/hero' };
  const cc0 = checkCatalogAcquireLicense({ ...base, name: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', commercialUse: true, attributionRequired: false });
  assert.equal(cc0.allowed, true);
  assert.equal(cc0.licenseClass, 'cc0');
  assert.equal(cc0.obligations.commercialUse, true);
  assert.equal(cc0.obligations.attributionRequired, false);

  const ccByDetail = { ...base, name: 'CC-BY-3.0', url: 'https://creativecommons.org/licenses/by/3.0/', attributionRequired: true };
  const ccByBlocked = checkCatalogAcquireLicense(ccByDetail);
  assert.equal(ccByBlocked.allowed, false);
  assert.equal(ccByBlocked.code, 'license_acknowledgement_required');
  const ccByAllowed = checkCatalogAcquireLicense(ccByDetail, { licenseAcknowledged: true });
  assert.equal(ccByAllowed.allowed, true);
  assert.match(ccByAllowed.obligations.attributionText, /Pixel Hero/);
  assert.match(ccByAllowed.obligations.attributionText, /Artist/);
  assert.match(ccByAllowed.obligations.attributionText, /https:\/\/opengameart\.org\/content\/hero/);
  assert.match(ccByAllowed.obligations.attributionText, /CC-BY-3\.0/);
  assert.match(ccByAllowed.obligations.attributionText, /changes: none/);
  assert.equal(ccByAllowed.obligations.attributionRequired, true);
  assert.equal(ccByAllowed.obligations.commercialUse, true);

  const ccBySa = checkCatalogAcquireLicense({ ...base, name: 'CC-BY-SA-4.0' });
  assert.equal(ccBySa.allowed, false);
  assert.equal(ccBySa.licenseClass, 'share_alike');
  assert.equal(checkCatalogAcquireLicense({ ...base, name: 'CC-BY-SA-4.0' }, { licenseAcknowledged: true }).allowed, true);

  const nc = checkCatalogAcquireLicense({ ...base, name: 'CC-BY-NC-4.0', commercialUse: false, attributionRequired: true });
  assert.equal(nc.allowed, false);
  assert.equal(nc.licenseClass, 'noncommercial');
  assert.equal(checkCatalogAcquireLicense({ ...base, name: 'CC-BY-NC-4.0', commercialUse: false }, { licenseAcknowledged: true }).code, 'noncommercial_acknowledgement_required');
  assert.equal(checkCatalogAcquireLicense({ ...base, name: 'CC-BY-NC-4.0', commercialUse: false }, { licenseAcknowledged: true, nonCommercialAcknowledged: true }).allowed, true);

  const explicitNonCommercial = checkCatalogAcquireLicense({ ...base, name: 'CC-BY-4.0', commercialUse: false }, { licenseAcknowledged: true });
  assert.equal(explicitNonCommercial.code, 'noncommercial_acknowledgement_required');

  for (const name of ['Unknown license', 'Example catalog license', '']) {
    const unknown = checkCatalogAcquireLicense({ ...base, name }, { licenseAcknowledged: true, nonCommercialAcknowledged: true });
    assert.equal(unknown.allowed, false);
    assert.equal(unknown.code, 'license_unknown');
  }
  const proprietary = checkCatalogAcquireLicense({ ...base, name: 'Mixamo proprietary' }, { licenseAcknowledged: true, nonCommercialAcknowledged: true });
  assert.equal(proprietary.allowed, false);
  assert.equal(proprietary.code, 'license_blocked');
});

test('attribution text keeps title, author, source URL, license URL, and changes', () => {
  const text = catalogAttributionText({
    title: 'Hero', author: 'Artist', sourceUrl: 'https://example.test/hero', license: 'CC-BY-4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', modifications: 'palette swap',
  });
  assert.match(text, /《Hero》 by Artist/);
  assert.match(text, /https:\/\/example\.test\/hero/);
  assert.match(text, /CC-BY-4\.0 \(https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/\)/);
  assert.match(text, /changes: palette swap/);
});
