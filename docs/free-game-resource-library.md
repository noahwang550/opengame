# Free Game Resource Library

The resource library is a curated, versioned directory of asset sites, authoring tools, code packs, engine references, publishing services, and non-downloadable reference material. It is separate from the live 2D, 3D, texture, and audio asset catalog: resources describe where a developer can work or obtain material, while the existing catalog searches and downloads concrete assets.

The default Game Studio asset order is free-first: explicit user request > platform and license red lines > safe external free assets passing fit, rights, and importability gates > generation (when needed and permitted; upgrade notes stay non-blocking) > procedural/WebAudio/built-in CC0 picks. Resource cards jump into the in-app catalog only when a reviewed provider mapping exists.

## Architecture

- `shared/free-resources/schema.ts` owns the browser-safe types, role taxonomy, license component model, and derived capability rules. `FREE_RESOURCE_SCHEMA_VERSION` is `2`.
- `shared/free-resources/providers.ts` is the canonical provider registry: provider ids, supported dimensions, display names, official hosts, download capability, and resource-library mappings. Catalog search, validation, and Studio UI share it. Supported mappings: `kenney→2d`, `opengameart→2d+3d`, `itch-io-free-assets→itchio/2d`, `poly-haven→polyhaven/3d+texture`, `ambientcg→texture`, `polyfork→3d`. `audio` has no live external provider.
- `shared/free-resources/data.json` is the single canonical catalog data source (49 deduplicated entries from 12 attachment sections). `catalogVersion` is a content hash of the resource array.
- `shared/free-resources/query.ts` implements pure search, filtering, local pagination, versioned cursors, and review-expiry handling without network access. Default page size is 20, maximum 50.
- Local Studio, cloud MCP, and Studio HTTP call the same query module. The resource catalog never uses the remote model-search cache.
- `opendesign_catalog(kind="free_resources", ...)` is the MCP entry point on both kernels. It is a routed kind, not another Kernel tool or a `CatalogDimension`.
- `studio/src/super-agent/GameResourceBrowser.tsx` keeps the two modes of the existing "get game resources" entry separate; `FreeResourceLibraryView.tsx` renders the resource directory independently of `ModelCatalogView`.

## Resource Policy

- `tier: "formal"` requires an HTTPS official URL and traceable license evidence. `tier: "reference"` is used for incomplete, unclear, or non-asset material.
- License obligations are stored as components. Code, documentation, fonts, demo assets, dependencies, and generated outputs must not be collapsed into one site-level claim.
- `review.status` and `nextReviewAt` are part of the public response. Expired verified records are downgraded to `needs_review` and never presented as verified, while their last verified date stays visible.
- Search and detail responses report what the catalog knows. They do not infer legal permission, automatic download ability, or arbitrary Agent execution.
- `access.nativeCatalogs` is an optional array of `{ dimension, provider, seedQuery }` omitted for unmapped resources. `canJumpToNativeCatalog` and `resourceAgentActions` apply the same gate: formal, verified, not expired, `asset_source` role, allowlisted provider, supported dimension (never `audio`), and a bounded non-empty `seedQuery`. Expired reviews remove the mapping from list items, detail search calls, and agent actions.
- A valid mapping shows a "Search in-app assets" action on the resource card; it switches to the in-app assets mode with the mapped dimension, provider, and seed query, and displays a removable provider filter chip. Unmapped resources only show "Open official source".
- The primary action for a formal resource is opening its canonical HTTPS official source. The UI repeats the credential-free, standard-port HTTPS check before rendering any official or evidence link and uses `target="_blank"` with `rel="noopener noreferrer"`. There are no remote thumbnails, page-body scrapes, or fake "send to Agent" download actions.
- The detail view fetches `get` for license components, evidence URLs, review dates, provenance sections, derived `searchCalls`, and localized notes. Its feedback entry copies a structured draft for a broken link, license change, or content error, carrying the resource id, revision, official source, and last reviewed date.

## Provider-filtered catalog search

`searchModels` accepts an optional `provider` (2D, 3D, and texture only) at every entry point: local MCP `opendesign_catalog`, HTTP `/motion-api/model-catalog/search`, `/cloud-api/model-catalog/search`, `/api/model-catalog/search`, legacy `search_models`, and the cloud MCP catalog dispatcher. Validation uses the canonical registry: unknown or dimension-mismatched providers return `400`/tool-input errors, and `audio` with a provider is rejected explicitly.

Provider filtering skips built-in kit seeding, CMS seeding, multi-topic expansion, and home fallbacks; the cache key, request key, and cursor binding include the provider, so changing provider invalidates the previous cursor and cache entry. Upstream rows are checked client-side against the requested provider. Upstream failure with a provider returns `503` with `code: "CATALOG_UNAVAILABLE"` and `unavailableProviders` instead of a fake empty list; partial multi-provider failure returns the available rows with `degraded: true` and `unavailableProviders`. Search results no longer sort downloadable items first or force a downloadable filter.

## License classes and adoption gate

`CatalogModel` and search responses expose optional structured license fields: `licenseUrl`, `commercialUse`, `attributionRequired`, `licenseClass` (`cc0 | attribution | share_alike | noncommercial | proprietary | unknown`), `adoptionPolicy` (`auto_adopt | confirm | link_only | blocked`), `attributionText`, `sourceVerified`, `reviewExpiresAt`, and evidence metadata. `shared/catalog-license.ts` owns classification and the server-side `canAutoAdopt` gate.

Auto-adoption is allowed only when an item is verified, unexpired, downloadable, from a supported download provider, licensed CC0/Public Domain with `commercialUse === true` and `attributionRequired === false`, requires no account or payment, fits format/size limits, and is recorded with its SHA-256 in the project ledger. Missing booleans never default permissive. Acquisition re-verifies license details before download; non-CC0 items require `params.licenseAcknowledged=true` (plus `params.nonCommercialAcknowledged=true` for non-commercial), and unknown/proprietary/missing licenses are blocked.

## Kenney 2D pack adapter

`gateway/model-catalog-kenney.ts` exposes curated Kenney CC0 2D packs as downloadable `kenney:<slug>` entries in 2D search results (for example `kenney:pixel-platformer`). Downloads use the official `https://kenney.nl/download-link/<hex>` signed-link endpoint with the pack page as Referer, restricted to `kenney.nl`, 8-second request timeouts, bounded link and zip sizes, and zip-slip-safe extraction with file-count/size caps. Extracted assets and provenance land under `assets/catalog/<folder>/` with a CC0 receipt and real SHA-256 digests.

## Provenance ledger and export credits

- Server-side catalog imports (`importCatalogAssetToGame`, both local project storage and Shelf-backed cloud storage) atomically copy files into `assets/catalog/<folder>/`, keep `provenance.json`, compute real SHA-256 values, and update the single project-level ledger `asset-credits.json` (outside `design/`; root `provenance.json` remains reserved for clean-room remake audits).
- `GameAssetManifest` / `opendesign_project_read(includeAssetManifest=true)` enrich local entries with ledger source/license fields and a `provenance` summary (`recorded`, `unrecorded`, `unknownLicense`, `attributionRequired`, `byOrigin`, `byProvider`).
- `opendesign_verify(validate)` emits warnings (not failures) for unrecorded assets or unknown/missing licenses so old projects stay green; `params.requireProvenance=true` promotes those warnings to diagnostics and fails validation. Attribution-required assets emit a warning that zip/cloud_web exports include credits while single-HTML playable exports are blocked.
- `zip` and `cloud_web` exports include a readable `credits.json`, a `credits.html` page with title/author/source URL/license name and URL/modification note, and a visible Credits link injected into `index.html`. Single-HTML `playable` exports reject attribution-required assets with `GAME_EXPORT_ATTRIBUTION_REQUIRED` until inline credits are supported. Other publishing channels remain out of scope.

## API

Studio and cloud HTTP expose:

- `GET /motion-api/free-resources?q=&role=&license=&media=&locale=&cursor=&limit=` (also `/cloud-api/free-resources` in the cloud app)
- `GET /motion-api/free-resources/:id` (also `/cloud-api/free-resources/:id`)
- `GET /motion-api/model-catalog/search?q=&dimension=&cursor=&locale=&provider=` (also `/cloud-api/model-catalog/search` and `/api/model-catalog/search`)

MCP exposes:

- `opendesign_catalog(kind="free_resources", action="list"|"search"|"get", query?, id?, limit?, cursor?)`
- `opendesign_catalog(kind="models_2d"|"models_3d"|"textures"|"audio", action="list"|"search", query?, provider?, limit?, cursor?)`
- `opendesign_asset_write(action="acquire_catalog", catalogId, params={ projectId?, conversationId?, dimension?, licenseAcknowledged?, nonCommercialAcknowledged? })`

List responses contain summaries. `get` responses contain full license components, evidence URLs, review dates, `nativeCatalogs`, `searchCalls`, and derived actions. Public reads send `Cache-Control: public, max-age=300` and `ETag: "<catalogVersion>"`. Unknown ids return `404 NOT_FOUND`. Cursors are stateless and tied to the schema, catalog version, and normalized query; a catalog update or query change returns `409 CURSOR_STALE`. Local and cloud dispatch use the same query core, so ids, ordering, pagination, and license conclusions match for the same request and work offline.

Cloud MCP catalog search uses the same `searchModels` core (with kits/CMS/offline fallback only for non-provider failures), and cloud `acquire_catalog` imports ordinary catalog assets into mounted Shelf-backed games through the shared license gate, receipt, and ledger path.

## Maintaining Data

Run the offline validator:

```sh
npm run resources:check
```

To add a resource, append a record to `shared/free-resources/data.json` with a stable lowercase id, a `revision`, `title` and `summary` in both `en` and `zh-CN`, roles, form, availability, tier, a canonical official URL for formal entries, license components with commercial/attribution values and evidence URLs, review status and dates, `provenanceRefs`, and bilingual `searchTerms`. `access.nativeCatalogs` entries require a formal verified `asset_source` resource, a canonical allowlisted provider, a supported non-audio dimension, and a non-empty `seedQuery` of at most 80 characters.

After editing data, bump the affected resource `revision`, update its review dates, then regenerate the content hash:

```sh
npm run resources:version
```

The validator checks unique IDs, required fields, HTTPS URLs without credentials or non-standard ports, formal-tier evidence, attachment-section coverage, review dates, mapping allowlists/dimensions/expiry, and high-risk license samples (Aseprite, lemo-animi, lemo-opuscar, Freesound). Online link checking is intentionally a manual maintenance task, not part of CI, so external outages do not fail product builds.
