// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18n';
import { apiUrl } from '../../../shared/api-paths';
import { FreeResourceLibraryView } from './FreeResourceLibraryView';
import { GameResourceBrowser } from './GameResourceBrowser';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => vi.unstubAllGlobals());

const resource = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  revision: 1,
  title: id === 'paid-tool' ? 'Paid tool' : 'Kenney',
  summary: 'A verified game-development source.',
  roles: ['asset_source'],
  form: 'website',
  availability: 'public',
  tier: 'formal',
  officialUrl: `https://example.com/${id}`,
  licenseSummary: { scope: 'site_wide', commercial: 'allowed', attribution: 'none', names: ['CC0'] },
  review: { status: 'verified', verifiedAt: '2026-12-18', nextReviewAt: '2027-06-16', expires: false },
  ...overrides,
});

function page(items: unknown[], nextCursor: string | null = null) {
  return Response.json({ schemaVersion: 1, catalogVersion: 'test', total: items.length, items, nextCursor });
}

it('renders license guidance, official-source links, task groups, and reloads when a group changes', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('role=tools')) {
      return page([
        resource('paid-tool', {
          title: 'Aseprite',
          roles: ['authoring_tool'],
          availability: 'paid',
          licenseSummary: { scope: 'proprietary', commercial: 'conditional', attribution: 'none', names: ['Paid Aseprite license'] },
        }),
      ]);
    }
    return page([resource('kenney')]);
  });
  vi.stubGlobal('fetch', fetch);
  try {
    await act(async () => root.render(<I18nProvider initialLocale="en">
      <FreeResourceLibraryView query="" locale="en" reloadKey={0} onQuery={() => {}} />
    </I18nProvider>));
    expect(host.querySelector('.om-free-resources h2')?.textContent).toBe('Resource directory');
    expect(host.textContent).toContain('Kenney');
    expect(host.textContent).toContain('Commercial use allowed');
    expect(host.textContent).toContain('Last verified 2026-12-18');
    const link = host.querySelector<HTMLAnchorElement>('.om-free-resource-link')!;
    expect(link.href).toBe('https://example.com/kenney');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(fetch.mock.calls[0][0]).toBe(apiUrl('/free-resources?q=&role=all&locale=en&limit=20'));

    await act(async () => Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Creation tools')!.click());
    expect(host.textContent).toContain('Aseprite');
    expect(host.textContent).toContain('Paid tool');
    expect(host.textContent).toContain('Paid Aseprite license');
    expect(fetch.mock.calls.some(([url]) => String(url).includes('role=tools'))).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('opens license details with evidence and copies feedback carrying the resource id and last review date', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const detail = {
    schemaVersion: 1,
    catalogVersion: 'test',
    resource: {
      id: 'kenney', revision: 3,
      title: { en: 'Kenney', 'zh-CN': 'Kenney 素材' },
      summary: { en: 'A verified game-development source.', 'zh-CN': '已核验的游戏开发来源。' },
      roles: ['asset_source'], form: 'website', availability: 'public', tier: 'formal',
      access: { officialUrl: 'https://kenney.nl' },
      license: { scope: 'site_wide', components: [
        { id: 'assets', subject: 'asset_packs', license: 'CC0', spdx: 'CC0-1.0', commercial: 'allowed', attribution: 'none', evidenceUrl: 'https://kenney.nl/license' },
        { id: 'third-party', subject: 'external_links', license: 'Verify terms', commercial: 'unknown', attribution: 'unknown', evidenceUrl: 'http://insecure.example/terms' },
      ] },
      review: { status: 'verified', verifiedAt: '2026-12-18', nextReviewAt: '2027-06-16' },
      provenanceRefs: ['0', '1'],
      searchTerms: { en: ['kenney'], 'zh-CN': ['素材'] },
    },
    derived: {
      licenseSummary: { scope: 'site_wide', commercial: 'mixed', attribution: 'mixed', names: ['CC0', 'Verify terms'] },
      canOpenOfficialSource: true, canJumpToNativeCatalog: false, availableAgentActions: ['explain_license'],
    },
  };
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes('/free-resources/kenney')) return Response.json(detail);
    return page([resource('kenney', {
      revision: 3,
      review: { status: 'needs_review', verifiedAt: '2026-12-18', nextReviewAt: '2027-06-16', expires: true },
    })]);
  });
  vi.stubGlobal('fetch', fetch);
  const writeText = vi.fn(async () => {});
  const previousClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const notify = vi.fn();
  try {
    await act(async () => root.render(<I18nProvider initialLocale="en">
      <FreeResourceLibraryView query="" locale="en" reloadKey={0} onQuery={() => {}} notify={notify} />
    </I18nProvider>));
    expect(host.textContent).toContain('Review pending');
    await act(async () => Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'License details')!.click());
    expect(host.textContent).toContain('Asset packs');
    expect(host.textContent).toContain('CC0 (CC0-1.0)');
    expect(host.textContent).toContain('Last verified 2026-12-18');
    expect(host.textContent).toContain('Check license before use');
    const evidence = host.querySelector<HTMLAnchorElement>('.om-free-resource-detail .om-free-resource-link')!;
    expect(evidence.href).toBe('https://kenney.nl/license');
    expect(evidence.rel).toContain('noopener');
    expect(host.querySelector('.om-free-resource-detail [href^="http://"]')).toBeNull();
    expect(host.textContent).toContain('Source sections');

    await act(async () => Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Broken link')!.click());
    expect(writeText).toHaveBeenCalledTimes(1);
    const feedback = writeText.mock.calls[0][0] as string;
    expect(feedback).toContain('Issue: broken_link');
    expect(feedback).toContain('Resource: kenney (revision 3)');
    expect(feedback).toContain('Last reviewed: 2026-12-18');
    expect(notify).toHaveBeenCalledWith('Copied to clipboard', 'info');
  } finally {
    if (previousClipboard) Object.defineProperty(navigator, 'clipboard', previousClipboard);
    else delete (navigator as { clipboard?: unknown }).clipboard;
    await act(async () => root.unmount());
    host.remove();
  }
});

it('retries once with a fresh query when the catalog version invalidates a cursor', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ error: { code: 'CURSOR_STALE', message: 'changed' } }, { status: 409 }))
    .mockResolvedValueOnce(page([resource('kenney')]));
  vi.stubGlobal('fetch', fetch);
  try {
    await act(async () => root.render(<I18nProvider initialLocale="en">
      <FreeResourceLibraryView query="kenney" locale="en" reloadKey={0} onQuery={() => {}} />
    </I18nProvider>));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('Kenney');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('keeps the existing asset catalog and resource directory in separate modes', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/free-resources')) return page([resource('kenney')]);
    return Response.json({ models: [], nextCursor: null });
  }));
  const onModeChange = vi.fn();
  const render = (mode: 'assets' | 'resources') => act(async () => root.render(<I18nProvider initialLocale="en">
    <GameResourceBrowser mode={mode} onModeChange={onModeChange} catalogKey="catalog" reloadKey={0}
      assetQuery="" assetDimension="3d" onAssetQuery={() => {}} onAssetDimension={() => {}}
      resourceQuery="" onResourceQuery={() => {}} acquire={async () => {}} />
  </I18nProvider>));
  try {
    await render('assets');
    expect(host.querySelector('.om-model-catalog')).toBeTruthy();
    expect(host.querySelector('.om-free-resources')).toBeNull();
    await act(async () => Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Resource directory')!.click());
    expect(onModeChange).toHaveBeenCalledWith('resources');

    await render('resources');
    expect(host.querySelector('.om-free-resources')).toBeTruthy();
    expect(host.querySelector('.om-model-catalog')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('shows the in-app search jump only for valid native catalog mappings and forwards dimension/provider/query', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/free-resources/kenney')) return Response.json({ schemaVersion: 2, catalogVersion: 'test', resource: { id: 'kenney' }, derived: {} });
    return page([
      resource('kenney', { nativeCatalogs: [{ dimension: '2d', provider: 'kenney', seedQuery: 'platformer pack' }] }),
      resource('expired-source', { review: { status: 'needs_review', verifiedAt: '2026-12-18', nextReviewAt: '2027-06-16', expires: true } }),
    ]);
  }));
  const onJumpToAssets = vi.fn();
  try {
    await act(async () => root.render(<I18nProvider initialLocale="en">
      <FreeResourceLibraryView query="" locale="en" reloadKey={0} onQuery={() => {}} onJumpToAssets={onJumpToAssets} />
    </I18nProvider>));
    const jumpButtons = [...host.querySelectorAll('button')].filter(button => button.textContent === 'Search in-app assets');
    expect(jumpButtons).toHaveLength(1);
    expect(host.querySelectorAll('.om-free-resource-card')[1]?.textContent).not.toContain('Search in-app assets');
    await act(async () => jumpButtons[0].click());
    expect(onJumpToAssets).toHaveBeenCalledWith({ dimension: '2d', provider: 'kenney', query: 'platformer pack' });
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
