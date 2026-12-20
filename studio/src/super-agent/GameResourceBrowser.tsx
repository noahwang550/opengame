import type { CatalogDimension } from '../../../shared/model-catalog.ts';
import { Button } from 'open-design-ui/button';
import { useI18n } from '../i18n/I18n';
import { FreeResourceLibraryView } from './FreeResourceLibraryView';
import { ModelCatalogView } from './ModelCatalogView';

export type GameResourceBrowserMode = 'assets' | 'resources';

export function GameResourceBrowser({
  mode,
  assetProvider,
  onAssetProvider,
  onJumpToAssets,
  onModeChange,
  catalogKey,
  reloadKey,
  conversationId,
  onAskAgent,
  assetQuery,
  assetDimension,
  onAssetQuery,
  onAssetDimension,
  resourceQuery,
  onResourceQuery,
  acquire,
  notify,
}: {
  mode: GameResourceBrowserMode;
  onModeChange: (mode: GameResourceBrowserMode) => void;
  assetProvider?: string;
  onAssetProvider?: (provider: string | undefined) => void;
  onJumpToAssets?: (input: { dimension: CatalogDimension; provider: string; query: string }) => void;
  catalogKey: string;
  reloadKey: number;
  conversationId?: string;
  onAskAgent?: (conversationId: string, prompt: string) => void;
  assetQuery: string;
  assetDimension: CatalogDimension;
  onAssetQuery: (query: string) => void;
  onAssetDimension: (dimension: CatalogDimension) => void;
  resourceQuery: string;
  onResourceQuery: (query: string) => void;
  acquire: (id: string) => Promise<{ filePath?: string } | void>;
  notify?: (message: string, tone: 'info' | 'error') => void;
}) {
  const { t, locale } = useI18n();
  return <div className="om-game-resource-browser">
    <div className="om-resource-modebar">
      <div className="om-segmented om-resource-modes" role="tablist" aria-label={t('Game asset catalog')}>
        <Button type="button" variant="plain" className="om-nav-item" role="tab" aria-selected={mode === 'assets'}
          onClick={() => { if (mode !== 'assets') onModeChange('assets'); }}>{t('In-app assets')}</Button>
        <Button type="button" variant="plain" className="om-nav-item" role="tab" aria-selected={mode === 'resources'}
          onClick={() => { if (mode !== 'resources') onModeChange('resources'); }}>{t('Resource directory')}</Button>
      </div>
    </div>
    <div className="om-resource-mode-panel" role="tabpanel">
      {mode === 'resources'
        ? <FreeResourceLibraryView query={resourceQuery} locale={locale} reloadKey={reloadKey} onQuery={onResourceQuery} notify={notify} onJumpToAssets={onJumpToAssets} />
        : <ModelCatalogView key={catalogKey} reloadKey={reloadKey} conversationId={conversationId}
          onAskAgent={onAskAgent} query={assetQuery} dimension={assetDimension} provider={assetProvider}
          onProviderChange={onAssetProvider}
          onQuery={onAssetQuery} onDimension={onAssetDimension}
          acquire={acquire} notify={notify} />}
    </div>
  </div>;
}
