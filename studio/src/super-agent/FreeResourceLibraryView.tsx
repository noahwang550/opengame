import { useEffect, useRef, useState } from 'react';
import { Button } from 'open-design-ui/button';
import { IconButton } from 'open-design-ui/icon-button';
import type {
  FreeResourceDetailResponse,
  FreeResourceListItem,
  FreeResourceListResponse,
  FreeResourceTaskGroup,
  LicenseCommercial,
} from '../../../shared/free-resources/schema.ts';
import { freeResourceTaskGroups } from '../../../shared/free-resources/schema.ts';
import { useI18n } from '../i18n/I18n';
import { RemixIcon } from '../icons/RemixIcons';
import { motionApi } from '../motion/useWorkspace';
import { Skeleton } from '../components/ui/Skeleton';
import './freeResources.css';

const roleIcons: Record<string, string> = {
  asset_source: 'folder-open-line',
  authoring_tool: 'palette-line',
  code_skill: 'sparkling-line',
  workbench: 'apps-2-line',
  publish_platform: 'global-line',
  example_reference: 'braces-line',
  reference_doc: 'file-text-line',
};

type ResultsState = FreeResourceListItem[] | 'loading' | 'failed';
type Notify = (message: string, tone: 'info' | 'error') => void;
type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Catalog data is validated offline; the UI repeats the canonical HTTPS check before rendering a link. */
function safeHttpsUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? value : undefined;
  } catch {
    // fail-open: an unparsable URL is treated as no link instead of an unsafe link.
    return undefined;
  }
}

/** Content has exactly two locales; every other UI locale explicitly falls back to English. */
const CONTENT_LOCALES: Record<string, 'en' | 'zh-CN'> = { 'zh-CN': 'zh-CN' };

function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : value;
}

function commercialLabel(value: LicenseCommercial | 'mixed', t: Translate) {
  if (value === 'allowed') return { label: t('Commercial use allowed'), tone: 'ok' };
  if (value === 'forbidden') return { label: t('Non-commercial only'), tone: 'danger' };
  return { label: t('Check license before use'), tone: 'warn' };
}

const feedbackIssues = [
  { id: 'broken_link', label: 'Broken link' },
  { id: 'license_changed', label: 'License changed' },
  { id: 'content_error', label: 'Content error' },
] as const;

function licenseStatus(item: FreeResourceListItem, t: Translate) {
  if (item.availability === 'paid') return { label: t('Paid tool'), tone: 'danger' };
  if (item.licenseSummary.commercial === 'not_applicable') return null;
  return commercialLabel(item.licenseSummary.commercial, t);
}

function ResourceDetails({ item, locale, notify }: { item: FreeResourceListItem; locale: string; notify?: Notify }) {
  const { t } = useI18n();
  const [state, setState] = useState<FreeResourceDetailResponse | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const textLocale = CONTENT_LOCALES[locale] ?? 'en';

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    void motionApi<FreeResourceDetailResponse>(`/free-resources/${encodeURIComponent(item.id)}`, { signal: controller.signal })
      .then(detail => { if (!controller.signal.aborted) setState(detail); })
      .catch(() => { if (!controller.signal.aborted) setState('failed'); });
    return () => controller.abort();
  }, [item.id, attempt]);

  async function copyFeedback(issue: string) {
    // Clipboard payload is a structured feedback draft, not a submitted report or a UI string.
    const feedback = [
      'Free resource feedback',
      `Issue: ${issue}`,
      `Resource: ${item.id} (revision ${item.revision})`,
      `Official source: ${item.officialUrl ?? 'not available'}`,
      `Last reviewed: ${item.review.verifiedAt ?? 'not available'}`,
    ].join('\n');
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard?.writeText) throw new Error('Clipboard unavailable');
      await clipboard.writeText(feedback);
      notify?.(t('Copied to clipboard'), 'info');
    } catch {
      notify?.(t('Could not copy to clipboard'), 'error');
    }
  }

  const detail = state === 'loading' || state === 'failed' ? null : state;
  const resource = detail?.resource;
  return <div className="om-free-resource-detail" aria-label={t('License details')}>
    <div className="om-free-resource-detail-head">
      <strong>{item.title}</strong>
      <span className="om-free-resource-review" data-expired={item.review.expires || item.review.status !== 'verified'}>
        <RemixIcon name="shield-check-line" size={13} />
        {item.review.expires || item.review.status !== 'verified' || !item.review.verifiedAt
          ? t('Review pending')
          : t('Last verified {date}', { date: item.review.verifiedAt })}
      </span>
      {item.review.expires && item.review.verifiedAt && <span className="om-free-resource-review">
        {t('Last verified {date}', { date: item.review.verifiedAt })}
      </span>}
    </div>
    {state === 'loading' && <Skeleton style={{ width: '100%', height: 48 }} animated={false} />}
    {state === 'failed' && <div role="status">{t('Could not load assets')}{' '}
      <Button type="button" variant="ghost" onClick={() => setAttempt(value => value + 1)}>{t('Retry')}</Button>
    </div>}
    {resource && <>
      <h4>{t('License components')}</h4>
      <ul className="om-free-resource-components">
        {resource.license.components.map(component => {
          const status = commercialLabel(component.commercial, t);
          const evidence = safeHttpsUrl(component.evidenceUrl);
          const note = textLocale === 'zh-CN' && component.notesZh ? component.notesZh : component.notes;
          return <li key={component.id} className="om-free-resource-component">
            <div className="om-free-resource-component-head">
              <strong>{humanize(component.subject)}</strong>
              <span className="om-free-resource-badge" data-tone={status.tone}>{status.label}</span>
            </div>
            <span className="om-free-resource-license-name">{component.license}{component.spdx ? ` (${component.spdx})` : ''}</span>
            <div className="om-free-resource-component-meta">
              {component.attribution === 'required' && <span>{t('Attribution required')}</span>}
              {note && <span>{note}</span>}
              {evidence && <a className="om-free-resource-link" href={evidence} target="_blank" rel="noopener noreferrer">
                {t('Evidence')}<RemixIcon name="external-link-line" size={13} />
              </a>}
            </div>
          </li>;
        })}
      </ul>
      <div className="om-free-resource-provenance">{t('Source sections')}: {resource.provenanceRefs.join(', ')}</div>
    </>}
    <div className="om-free-resource-feedback" role="group" aria-label={t('Report an issue')}>
      <span>{t('Report an issue')}</span>
      {feedbackIssues.map(issue => <Button key={issue.id} type="button" variant="plain"
        aria-label={`${t('Report an issue')}: ${t(issue.label)}`}
        onClick={() => { void copyFeedback(issue.id); }}>{t(issue.label)}</Button>)}
    </div>
  </div>;
}

function ResourceCard({ item, selected, locale, notify, onSelect, onJumpToAssets }: {
  item: FreeResourceListItem;
  selected: boolean;
  locale: string;
  notify?: Notify;
  onSelect: (id: string | null) => void;
  onJumpToAssets?: (input: { dimension: '2d' | '3d' | 'texture'; provider: string; query: string }) => void;
}) {
  const { t } = useI18n();
  const primaryRole = item.roles[0] ?? 'reference_doc';
  const status = licenseStatus(item, t);
  const group = freeResourceTaskGroups.find(candidate => candidate.id !== 'all' && candidate.roles.some(role => item.roles.includes(role)));
  const href = safeHttpsUrl(item.officialUrl);
  const jump = item.nativeCatalogs?.[0];
  return <li className="om-free-resource-card" data-tier={item.tier}>
    <span className="om-free-resource-icon" data-role={primaryRole} aria-hidden="true">
      <RemixIcon name={roleIcons[primaryRole] ?? 'file-text-line'} size={22} />
    </span>
    <div className="om-free-resource-body">
      <div className="om-free-resource-heading">
        <strong>{item.title}</strong>
        {group && <span className="om-free-resource-role">{t(group.label)}</span>}
      </div>
      <p>{item.summary}</p>
      <div className="om-free-resource-meta">
        {status && <span className="om-free-resource-badge" data-tone={status.tone}>{status.label}</span>}
        {item.licenseSummary.names.slice(0, 2).map(name => <span className="om-free-resource-license" key={name}>{name}</span>)}
      </div>
      <div className="om-free-resource-footer">
        <span className="om-free-resource-review" data-expired={item.review.expires || item.review.status !== 'verified'}>
          <RemixIcon name="shield-check-line" size={13} />
          {item.review.expires || item.review.status !== 'verified' || !item.review.verifiedAt
            ? t('Review pending')
            : t('Last verified {date}', { date: item.review.verifiedAt })}
        </span>
        <div className="om-free-resource-actions">
          {jump && onJumpToAssets && <Button type="button" variant="plain" className="om-free-resource-link"
            onClick={() => onJumpToAssets({ dimension: jump.dimension, provider: jump.provider, query: jump.seedQuery ?? '' })}>{t('Search in-app assets')}</Button>}
          {href
            ? <a className="om-free-resource-link" href={href} target="_blank" rel="noopener noreferrer">
              {t(item.tier === 'formal' ? 'Open official source' : 'Reference only')}
              <RemixIcon name="external-link-line" size={13} />
            </a>
            : <span className="om-free-resource-reference">{t('Reference only')}</span>}
          <Button type="button" variant="plain" aria-expanded={selected}
            onClick={() => onSelect(selected ? null : item.id)}>{t(selected ? 'Hide details' : 'License details')}</Button>
        </div>
      </div>
    </div>
    {selected && <ResourceDetails item={item} locale={locale} notify={notify} />}
  </li>;
}

function ResourcePlaceholders({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => <li key={index} className="om-free-resource-card om-free-resource-placeholder" aria-hidden="true">
    <Skeleton className="om-free-resource-icon" />
    <div className="om-free-resource-body">
      <Skeleton style={{ width: '48%', height: 18 }} animated={false} />
      <Skeleton style={{ width: '100%', height: 36 }} animated={false} />
      <Skeleton style={{ width: '70%', height: 18 }} animated={false} />
    </div>
  </li>);
}

export function FreeResourceLibraryView({ query, locale, reloadKey, onQuery, notify, onJumpToAssets }: {
  query: string;
  locale: string;
  reloadKey: number;
  onQuery: (query: string) => void;
  notify?: Notify;
  onJumpToAssets?: (input: { dimension: '2d' | '3d' | 'texture'; provider: string; query: string }) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(query);
  const [role, setRole] = useState<FreeResourceTaskGroup>('all');
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<ResultsState>('loading');
  const [more, setMore] = useState<'end' | 'ready' | 'loading' | 'failed'>('end');
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const loadMore = useRef<(cursor?: string) => void>(() => {});
  const cursorRef = useRef<string | null>(null);

  useEffect(() => setDraft(query), [query]);

  useEffect(() => {
    const controller = new AbortController();
    const items = new Map<string, FreeResourceListItem>();
    let busy = false;
    let cursor: string | null = null;
    let retriedStale = false;
    setResults('loading');
    setMore('end');
    setTotal(0);
    setSelected(null);
    cursorRef.current = null;

    async function load(first = false) {
      if (busy || controller.signal.aborted) return;
      busy = true;
      if (!first) setMore('loading');
      const params = new URLSearchParams({ q: query, role, locale, limit: '20' });
      if (cursor) params.set('cursor', cursor);
      try {
        const page = await motionApi<FreeResourceListResponse>(`/free-resources?${params}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        items.clear();
        for (const item of page.items) items.set(item.id, item);
        cursor = page.nextCursor;
        cursorRef.current = cursor;
        setResults([...items.values()]);
        setTotal(page.total);
        setMore(cursor ? 'ready' : 'end');
      } catch (error) {
        if (controller.signal.aborted) return;
        if ((error as { status?: number }).status === 409 && !retriedStale) {
          retriedStale = true;
          cursor = null;
          cursorRef.current = null;
          busy = false;
          void load(true);
          return;
        }
        if (first) setResults('failed');
        else setMore('failed');
      } finally {
        busy = false;
      }
    }

    loadMore.current = () => { cursor = cursorRef.current; void load(false); };
    void load(true);
    return () => controller.abort();
  }, [query, role, locale, attempt, reloadKey]);

  function search(term: string) {
    const next = term.trim();
    setDraft(next);
    if (next === query) setAttempt(value => value + 1);
    else onQuery(next);
  }

  return <section className="om-free-resources" aria-label={t('Resource directory')}>
    <header className="om-free-resource-intro">
      <span className="om-free-resource-mark" aria-hidden="true"><RemixIcon name="book-open-line" size={24} /></span>
      <div>
        <h2>{t('Resource directory')}</h2>
        <p>{t('Verified sources and license guidance for game development.')}</p>
      </div>
    </header>
    <div className="om-resource-groups" role="group" aria-label={t('Resource directory')}>
      {freeResourceTaskGroups.map(group => <Button key={group.id} type="button" variant="plain" className="om-button om-filter-pill"
        aria-pressed={role === group.id} onClick={() => setRole(group.id)}>{t(group.label)}</Button>)}
    </div>
    <form className="om-control-row" onSubmit={event => {
      event.preventDefault();
      search(draft);
    }}>
      <div className="om-field om-search-field"><RemixIcon name="search-line" size={16} />
        <input type="search" maxLength={200} value={draft} onChange={event => setDraft(event.target.value)}
          aria-label={t('Search assets')} placeholder={t('Search assets')} />
        {(draft || query) && <IconButton type="button" variant="ghost" size="sm" aria-label={t('Clear search')}
          icon={<RemixIcon name="close-line" size={14} />} onClick={() => search('')} />}
      </div>
      <Button type="submit" variant="primary" size="lg" className="shrink-0">{t('Search')}</Button>
    </form>
    <div className="om-free-resource-summary" role="status">
      {typeof results !== 'string' && !results.length && more === 'end'
        ? t('No assets found')
        : typeof results !== 'string' && total > 0 ? `${total}` : t('Loading…')}
    </div>
    {results === 'failed'
      ? <div role="status">{t('Could not load assets')} <Button type="button" variant="ghost" onClick={() => setAttempt(value => value + 1)}>{t('Retry')}</Button></div>
      : <ul className="om-free-resource-list" aria-busy={results === 'loading' || more === 'loading'}>
        {Array.isArray(results) && results.map(item => <ResourceCard key={item.id} item={item}
          selected={selected === item.id} locale={locale} notify={notify} onSelect={setSelected} onJumpToAssets={onJumpToAssets} />)}
        {results === 'loading' && <ResourcePlaceholders count={4} />}
      </ul>}
    {Array.isArray(results) && more !== 'end' && <div className="om-control-row">
      {more === 'failed' && <span role="status">{t('Could not load assets')}</span>}
      <Button type="button" variant="ghost" aria-disabled={more === 'loading'} onClick={() => {
        if (more !== 'loading') loadMore.current(cursorRef.current ?? undefined);
      }}>{more === 'failed' ? t('Retry') : t('Load more')}</Button>
    </div>}
  </section>;
}
