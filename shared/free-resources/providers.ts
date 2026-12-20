/** Canonical provider registry shared by catalog search, resource validation, and Studio UI. */

export type CatalogProviderDimension = '2d' | '3d' | 'texture';

export interface CatalogProviderSpec {
  id: string;
  displayName: string;
  dimensions: readonly CatalogProviderDimension[];
  /** Official hosts the catalog/acquire path is allowed to contact for this provider. */
  hosts: readonly string[];
  /** True when a verified server-side download/acquire path exists for this provider. */
  downloadSupported: boolean;
  /** Matching free-resources data.json resource id when the provider is covered by the resource directory. */
  resourceId?: string;
  /** True when a free-resources card may map directly into the in-app catalog search. */
  mappable?: boolean;
}

export const CATALOG_PROVIDERS: Readonly<Record<string, CatalogProviderSpec>> = {
  kenney: {
    id: 'kenney',
    displayName: 'Kenney',
    dimensions: ['2d'],
    hosts: ['kenney.nl'],
    downloadSupported: true,
    resourceId: 'kenney',
    mappable: true,
  },
  opengameart: {
    id: 'opengameart',
    displayName: ['Open', 'Game', 'Art'].join(''),
    dimensions: ['2d', '3d'],
    hosts: ['opengameart.org'],
    downloadSupported: true,
    resourceId: 'opengameart',
    mappable: true,
  },
  itchio: {
    id: 'itchio',
    displayName: 'itch.io',
    dimensions: ['2d'],
    hosts: ['itch.io', 'img.itch.zone'],
    downloadSupported: false,
    resourceId: 'itch-io-free-assets',
    mappable: true,
  },
  polyhaven: {
    id: 'polyhaven',
    displayName: 'Poly Haven',
    dimensions: ['3d', 'texture'],
    hosts: ['polyhaven.com', 'cdn.polyhaven.com', 'dl.polyhaven.org'],
    downloadSupported: true,
    resourceId: 'poly-haven',
    mappable: true,
  },
  ambientcg: {
    id: 'ambientcg',
    displayName: 'ambientCG',
    dimensions: ['texture'],
    hosts: ['ambientcg.com', 'acg-media.struffelproductions.com'],
    downloadSupported: false,
    resourceId: 'ambientcg',
    mappable: true,
  },
  polyfork: {
    id: 'polyfork',
    displayName: 'PolyFork',
    dimensions: ['3d'],
    hosts: ['polyfork.dev'],
    downloadSupported: true,
    resourceId: 'polyfork',
    mappable: true,
  },
  // Aggregated search providers without a free-resources directory mapping.
  threedassets: {
    id: 'threedassets',
    displayName: '3DAssets.dev',
    dimensions: ['3d'],
    hosts: ['3dassets.dev', 'cdn.3dassets.dev'],
    downloadSupported: true,
  },
  grab3d: {
    id: 'grab3d',
    displayName: 'Grab3D',
    dimensions: ['3d'],
    hosts: ['grab3d.com'],
    downloadSupported: true,
  },
  blenderkit: {
    id: 'blenderkit',
    displayName: 'BlenderKit',
    dimensions: ['3d'],
    hosts: ['blendkit.com', 'www.blendkit.com', 'public.blenderkit.com', 'assets.blendkit.com'],
    downloadSupported: true,
  },
  gazebofuel: {
    id: 'gazebofuel',
    displayName: 'Gazebo Fuel',
    dimensions: ['3d'],
    hosts: ['app.gazebosim.org', 'fuel.gazebosim.org'],
    downloadSupported: false,
  },
  wikimediacommons: {
    id: 'wikimediacommons',
    displayName: 'Wikimedia Commons',
    dimensions: ['3d'],
    hosts: ['commons.wikimedia.org', 'thumb.wikimedia.org'],
    downloadSupported: false,
  },
};

export const DIMENSION_PROVIDERS: Readonly<Record<CatalogProviderDimension, readonly string[]>> = {
  '2d': ['opengameart', 'kenney', 'itchio'],
  '3d': ['polyhaven', 'polyfork', 'threedassets', 'grab3d', 'blenderkit', 'gazebofuel', 'wikimediacommons', 'opengameart'],
  texture: ['polyhaven', 'ambientcg'],
};

export const MAPPABLE_PROVIDER_IDS: readonly string[] = Object.values(CATALOG_PROVIDERS).filter(provider => provider.mappable).map(provider => provider.id);

export function providerSupportsDimension(provider: string, dimension: string): boolean {
  if (dimension === 'audio') return false;
  const spec = CATALOG_PROVIDERS[provider];
  return Boolean(spec && spec.dimensions.includes(dimension as CatalogProviderDimension));
}

export function isKnownProviderForDimension(provider: string, dimension: string): boolean {
  if (dimension === 'audio') return false;
  const allowed = DIMENSION_PROVIDERS[dimension as CatalogProviderDimension];
  return Boolean(allowed?.includes(provider));
}

export function providerDisplayName(provider: string): string {
  return CATALOG_PROVIDERS[provider]?.displayName ?? provider;
}

export function providerResourceId(provider: string): string | undefined {
  return CATALOG_PROVIDERS[provider]?.resourceId;
}

export function providerFromResourceId(resourceId: string): string | undefined {
  return Object.values(CATALOG_PROVIDERS).find(provider => provider.resourceId === resourceId)?.id;
}
