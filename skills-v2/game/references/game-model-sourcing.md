# 2D & 3D Game Asset & Model Sourcing

Apply this guide when searching free asset libraries, importing reusable 2D sprite packs, audio clips, or 3D GLB props/characters into a game project.

## 1. Single free-first decision chain & licensing discipline

Asset decision order (one rule shared by every entry point):

`explicit user request (pure code / free only / no third-party / generate directly / use my own assets) > platform & license red lines > safe external free assets passing fit, rights, and importability gates > generation (only when needed and permitted; missing generation access never blocks safe free/procedural delivery — mention upgrade only as a non-blocking option) > procedural / WebAudio / built-in CC0 picks`

1. **Free-first: free reusable libraries are the default candidate pool, not a KPI:** Check existing assets first (user uploads/template assets, built-in CC0 characters and white-box kits), then search free open-licensed 2D/3D catalogs (CC0, CC-BY, MIT) before proposing paid generation. If every candidate fails the gates, use generation when allowed or procedural/WebAudio instead of forcing weak matches.
2. **Never fabricate asset URLs or invent missing catalog hits:** Report only genuinely retrieved candidates with their real source title, format (`.glb`, `.png`, `.wav`/`.mp3`), and license/attribution requirement.
3. **Report gaps honestly without unsolicited spend:** clearly list matched free items and flag gaps — never trigger paid image/3D/audio generation unless the user approves spend or authorized generation is enabled. Never claim visual/audio validation from metadata: the Agent cannot see catalog thumbnails or hear previews; mark them unverified until checked in the UI or in-game captures.
4. **Audio stays generation (when allowed), curated CC0 packs, or procedural WebAudio:** there is no live external audio search.
5. **Never create a game project during pure lookup:** If the user only asks to search, list, or preview candidate assets, stay strictly in read-only catalog search & preview without creating or editing any game project.

**Before writing art code:** For a new game without an explicit user pure-code/procedural/own-assets request, the first asset action is a free visual catalog search (not canvas/SVG/WebAudio code). Record the 6-line art contract, P0/P1 slots, search queries, candidates, and adopt/skip decision in `asset-sourcing.json` at the project root before authoring art/sprite/audio code (explicit user skip: `{"version":1,"skip":{"requestedByUser":true,"reason":"..."}}`). Game validation warns when procedural art lacks a valid record.

## 2. Art contract, slots, and bounded search

1. Write a 6-line art contract before searching: projection/camera; grid or scale (16/32 px tile, integer scaling; 3D units & character height); palette & value hierarchy including reserved danger/pickup signal colors; outline/medium/lighting; animation frame rate & frame count; audio timbre & loudness. Pick defaults yourself — no style questionnaire.
2. List slots: P0 (≤5: protagonist, core enemy/hazard, ground/platform, core SFX/BGM, key UI) and P1; each with dimension (`2d`|`texture`|`3d`|`audio`), size/format/animation needs, commercial-use requirement, and direct-import vs manual-download.
3. Bounded pack-first search: English keywords first (`pack`, `tileset`, `sprite sheet`, `kit`), then one synonym/ZH retry. Examples: protagonist `player character sprite sheet` / `pixel hero sprite` / `16x16 character`; enemy `pixel enemy sprite`; 2D grass `grass tileset 16x16` / `platformer tiles tileset`; use `texture` only for 3D/HD (`seamless grass PBR`); audio `retro jump sfx` / `loopable chiptune bgm`. Budget: ≤2 queries per P0 slot, ≤2 pages per query, ≤12 catalog calls total; stop a slot after 2 consecutive no-new-candidate searches.
4. When arriving from a resource card, use its provider filter: only that provider's results are returned (no built-in kits or curated packs), unknown providers error, and unavailable upstreams are reported rather than shown as an empty list. Mappings: `kenney` (2D, site-wide CC0 packs), `opengameart` (2D/3D, per-item license), `itchio` (2D, per-item/account), `polyhaven` (3D/texture, CC0), `ambientcg` (texture, CC0), `polyfork` (3D, per-item). The resource directory is optional and only queried by source name or media tag, never the full brief.

## 3. Three gates, scorecard, and adoption

1. Gates: fit (style/projection/grid/scale/format/size/anim/tiling/cohesion), rights (license matrix), importable (direct import vs source page only).
2. Score 0–2 per dimension — art-contract match, pack/cohesion, player readability, craft quality, integration cost; adopt only total ≥7/10 with art-contract and readability not 0. Prefer one pack covering multiple P0 slots. Limits: ≤2 external sources per 2D dimension, ≤4 total, ≤2 audio packs. Allowed light normalization: palette map, nearest-neighbor scale, anchor alignment, silence trim, loudness normalize, loop fade; forbid big redraw/patching.
3. Server-gated safe CC0 assets (`adoptionPolicy: "auto_adopt"` / `canAutoAdopt`) may auto-adopt silently. Everything else (CC-BY/attribution, share-alike, NC, per-item, account/manual download) is never auto-adopted.
4. One-time batch confirmation for non-auto candidates or manual downloads: recommended option + 1 alternative (≤2 per gap) in one message — slot, source, author, license, action (direct import / manual download), restrictions (attribution/NC/account), cost, and how gaps are covered. Skip the question only when the user this turn explicitly pre-authorized free assets.
5. Non-CC0 acquisitions need explicit acknowledgement; unknown/proprietary/missing licenses are blocked. Unknown/account-gated sources get an official source link and manual-download steps (format, page, license hint, where to put the file); never invent an Agent download task for login-gated sites.
6. Export credits: `zip` and `cloud_web` exports include a readable `credits.json` and an in-game Credits view reachable from `index.html` for attribution-required assets; single-HTML `playable` channels block attribution-required assets until inline credits exist.

## 4. Importing & verifying 3D models (`.glb`)

Before wiring an imported or generated `.glb` model into a Three.js / WebGL game:
For built-in 3D props, search `models_3d` for `opengame-kits`, then acquire the returned catalog ID with the target project ID and optional palette. Register existing mounted game assets with the import action and the project-relative path.

1. **Place inside `assets/` and load via relative path:** Save verified assets under the game's `assets/` directory (e.g., `assets/models/knight.glb`) and never depend on external unverified CDN URLs.
2. **Inspect geometry, scale & pivot:** Verify bounding box proportions, upright Y-up orientation, grounded pivot (feet/base at `y = 0`), embedded textures, and animation clip names if rigged.
3. **Keep bundle footprint lean:** Prefer clean low-poly/stylized GLB props and compressed textures so total project size stays well inside web-game loading and snapshot budgets (especially for offline minigame channels).
4. **Preserve provenance & license notices:** Acquisitions return a receipt and update the project-level `asset-credits.json` ledger (file, SHA-256, source, author, license, attribution, modification notes); keep the original license files. Record license attribution when importing CC-BY or third-party catalog assets so commercial release checks remain accurate.

## 5. In-game check

After integrating adopted assets, run the game's real playtest at 1280×720 and 390×844 and inspect the contact sheet: protagonist/enemy/ground/hazard readability, signal colors not misused, no blurry scaling/misalignment/404, audio non-blocking. Switch candidate or fall back on failure; allow at most 1 focused visual polish pass. Report which assets came from external free sources (source/author/license/attribution) and which were generated/procedural/built-in.
