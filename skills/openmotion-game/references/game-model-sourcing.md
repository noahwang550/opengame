# Find and acquire a game model

Choose the source from the request. “Get the lighthouse from this game” calls for the original asset. “Find a low-poly lighthouse for my game” calls for a reusable model. When the user wants both, label originals and alternatives separately. If the distinction affects the result and the wording is ambiguous, ask which they mean.

## From a game or project

1. Start in the supplied installation, asset pack or project directory. If only the game title is known, establish the installation or official mod kit location. Inspect its file listing for the requested object and engine signatures. A game title, archive extension or display name alone may match several formats or variants.
2. Prefer a loose GLB, glTF, FBX or OBJ when available. Copy the chosen file, its dependent buffers, textures, material files and any supplied license into a new folder in the conversation workspace. Preserve relative paths. Keep the source installation intact.
3. For packed assets, use the game's supported exporter or mod kit if available. Otherwise select a compatible installed tool from the evidence below. Inspect its version and actual export options before using it. List matching objects and export the requested mesh or character with its material and skeleton dependencies. Write into a separate export directory.

| Evidence in the supplied files | Extraction route |
| --- | --- |
| Unity `*_Data` directory with serialized assets, or UnityFS bundles | Use `unity-inventory` below. `unity-extract` exports textures through UnityPy or a Unity project through a compatible installed AssetRipper. Use a compatible Unity exporter on the recovered project to obtain an interchange mesh. [AssetRipper](https://github.com/AssetRipper/AssetRipper) |
| Unreal `Content/Paks` with `.pak` or paired `.utoc` and `.ucas` files, or loose cooked packages | Use `unreal-index`, `unreal-search` and `unreal-export` below. Retain companion `.uexp` and `.ubulk` files. FModel is another viewer on compatible hosts. [FModel](https://github.com/4sval/FModel) |
| A confirmed Overwatch installation | Use OWLib DataTool to list heroes and unlocks, then select the requested hero and skin. OW-specific exports can require the OWM Blender importer before GLB export. [DataTool](https://github.com/overtools/OWLib) |

For other engines, identify the documented importer for that title and version. If a reader cannot open the package or the required exporter is unavailable, report the exact input format and missing prerequisite. Ask for an official export or offer a catalog alternative with the user's agreement. Carry the original asset's usage terms separately from the extraction tool's license.

### Run local tools from a filesystem-capable host

Use Python 3.11+ and the [host adapter](../scripts/game_model_tools.py) in the installed `openmotion-game` Skill or source checkout. The commands below assume the Skill directory is the working directory. Use trusted local installations of the indicated versions. The adapter checks the upstream entry script or release executable against its pinned SHA-256 before launching it. Check out Python sources with their original LF endings, including on Windows. Supply a specific, authorized project, fixture or pack. Keep output in a new directory outside the input, under an existing parent. Inspect the exit status, output manifest and emitted files before reporting delivery.

| Tool | Set up the host |
| --- | --- |
| AnimVault | Set `OPENMOTION_ANIMVAULT` to the checkout root at `fc8044b763b2672b3ee2bc9032059ef52e92627d`, or pass `--checkout /path/to/AnimVault`. The identifier scans naming and executable signatures. Inventory groups files by their headers. Manifest validation requires `jsonschema` in the Python environment used to launch the adapter. A missing seed file is a separate upstream warning even when schema validation succeeds. [Source and requirements](https://github.com/Thazzeus-ML/AnimVault/tree/fc8044b763b2672b3ee2bc9032059ef52e92627d) |
| NeoXider Unity extraction | Set `OPENMOTION_UNITY_EXTRACTION` to the checkout root at `479dd8891a47032265b587f3f344a144d53dbad0`, or pass `--checkout /path/to/unity-asset-extraction`. Use the adapter with a Python environment containing UnityPy 1.25.4 for object inventory and texture export. On Windows, `unity-extract --assetripper /path/to/AssetRipper.GUI.Free.exe` selects the upstream SHA-256-pinned GUI v2 backend. Inspect `manifest.json` for classes, output files, coverage and unresolved dependencies. Exit 2 indicates partial results. [Upstream usage, limits and backend pin](https://github.com/NeoXider/unity-asset-extraction/tree/479dd8891a47032265b587f3f344a144d53dbad0) |
| uex | Use the official self-contained **v0.1.0** Linux x64 or Windows x64 executable in a trusted tools directory. Set `OPENMOTION_UEX`, pass `--uex /path/to/uex`, or put `uex` on `PATH`. The adapter recognizes both official binary hashes. Use the project's CUE4Parse engine version, such as `GAME_UE5_4`, and supply a matching local `--mappings file.usmap` when needed. The adapter uses a temporary profile scoped to the supplied directory and passes no keys. Check `data.archives`, file counts and warnings before interpreting an empty search. Stop if the archive remains locked. Use loose authorized packages or request an official export. [Release](https://github.com/3L0935/uex/releases/tag/v0.1.0) · [Command definitions](https://github.com/3L0935/uex/blob/5d04ae88d8ee8a748fdee465f302bc5633790dd8/src/Program.cs) |

```sh
python3 scripts/game_model_tools.py identify /path/to/authorized-project
python3 scripts/game_model_tools.py inventory /path/to/unpacked-assets
python3 scripts/game_model_tools.py validate /path/to/animvault-manifest.json

python3 scripts/game_model_tools.py unity-inventory /path/to/bundle --output /workspace/inventory
python3 scripts/game_model_tools.py unity-extract /path/to/bundle --output /workspace/textures

python3 scripts/game_model_tools.py unreal-index /path/to/Paks --version GAME_UE5_4
python3 scripts/game_model_tools.py unreal-search /path/to/Paks BlueCube --version GAME_UE5_4
python3 scripts/game_model_tools.py unreal-export /path/to/Paks Content/SM_BlueCube.uasset --version GAME_UE5_4 --mappings /path/to/project.usmap --output /workspace/cube
```

`unreal-index` runs upstream `info` to mount and count files. `unreal-search` passes a literal query to upstream regex search and pages 200 paths at a time (`--offset 200` for the next page, `--all` to include non-packages). `unreal-export` requests `--mesh-format Gltf2` for one selected package and collects its files. Non-mesh packages can produce JSON. Inspect `items[].class`, `files`, mesh geometry and dependencies before presenting a model. When opening sidecar-backed packages, point the adapter at the directory containing the package files.

### Fixture verification

- **AnimVault, macOS arm64.** Ran `identify` on a copy of Unity's bundle named `test.unity3d` (Unity guess, low confidence), and `inventory` on AnimVault's `tests/fixtures` (one 1,016-byte binary glTF). With `jsonschema` installed, `validate` accepted an example manifest and rejected an empty JSON object with exit 1 and eight missing fields. Engine inference and schema validation are distinct from inspecting mesh geometry or playback. [AnimVault fixture](https://github.com/Thazzeus-ML/AnimVault/tree/fc8044b763b2672b3ee2bc9032059ef52e92627d/tests/fixtures)
- **NeoXider, macOS arm64, Python 3.12 with UnityPy 1.25.4.** Ran `unity-inventory` and `unity-extract` on UnityDataTools `TestCommon/Data/AssetBundles/2021.3.0f1/assetbundle`. Inventory reported seven Mesh objects, two Texture2D objects and two AnimationClips. Export produced two PNGs decoded at 2048×2048 and 256×256. Both commands returned partial with three unresolved references. This run exercised the real UnityPy backend. Windows AssetRipper execution and Unity project re-import remain unverified here. [Unity test fixture](https://github.com/Unity-Technologies/UnityDataTools/tree/bc8bc17fcfe15612856f6b1ceb065801b61316b9/TestCommon/Data/AssetBundles/2021.3.0f1) · [Unity Companion License](https://github.com/Unity-Technologies/UnityDataTools/blob/bc8bc17fcfe15612856f6b1ceb065801b61316b9/LICENSE.md)
- **uex, Debian 12 with Rosetta Linux x64 execution.** Copied the `.uasset` and `.uexp` files from UAssetAPI's UE5.4 `BlankGame` fixture to a directory named `Content`. Ran the three Unreal commands above against that directory using the fixture's `BlankGame_Dumper-7.usmap`. `info` indexed four packages, `search BlueCube` returned two candidates, and `export Content/SM_BlueCube.uasset` produced a 5,124-byte GLB containing 24 positions and 36 indices. The same release reported a locally packed, unencrypted copy as locked with zero mounted archives. The successful export used the loose packages. Windows binary execution and IoStore conversion remain unverified here. [BlankGame fixture](https://github.com/atenfyr/UAssetAPI/tree/05910ba8f6d278201120e10d87adbb06dfb3a097/UAssetAPI.Tests/TestAssets/TestUE5_4/BlankGame) · [uex exporter](https://github.com/3L0935/uex/blob/5d04ae88d8ee8a748fdee465f302bc5633790dd8/src/CmdAssets.cs)

**Before writing art code:** For a new game without an explicit user pure-code/procedural/own-assets request, the first asset action is a free visual catalog search, not procedural Canvas/SVG/WebAudio code. Write the 6-line art contract and P0/P1 slots, run bounded `models_2d`|`models_3d`|`textures` searches, and log the art contract plus search results and rationale in the project's `asset-sourcing.json` before authoring art/sprite/audio code (explicit skips record `{"version":1,"skip":{"requestedByUser":true,"reason":"..."}}`). Validation warns when procedural art lacks a valid record.

## Free-first decision chain

Asset decision order (single rule for every entry point):

`explicit user request (pure code / free only / no third-party / generate directly / use my own assets) > platform & license red lines > safe external free assets passing fit, rights, and importability gates > generation (only when needed and permitted; missing generation access never blocks safe free/procedural delivery — mention upgrade only as a non-blocking option) > procedural / WebAudio / built-in CC0 picks`

- Free reusable external assets are the default candidate pool, not a KPI: when every candidate fails the gates, fall back to generation (when allowed) or procedural/WebAudio instead of forcing weak matches.
- Audio in this version: generation (when allowed), curated CC0 packs, or procedural WebAudio. There is no live external audio search.

## Art contract, slots, and bounded search

1. Look at existing assets first: user uploads/template assets, built-in `characters-cc0`, the 42 `opengame-kits` white-box GLBs (low-poly/arcade/sci-fi/tower-defense/racing only; in photorealistic or hand-painted styles prefer procedural textured PBR over untextured white-box props), and installed runtime kits.
2. Write a 6-line art contract before searching: projection/camera; grid or scale (16/32 px tile, integer scaling; 3D units & character height); palette & value hierarchy including reserved danger/pickup signal colors; outline/medium/lighting; animation frame rate & frame count; audio timbre & loudness. Pick defaults yourself — never send a style questionnaire.
3. List slots: P0 (≤5: protagonist, core enemy/hazard, ground/platform, core SFX/BGM, key UI) and P1. For each: dimension (`2d`|`texture`|`3d`|`audio`), size/format/animation needs, commercial-use requirement, direct-import vs manual-download.
4. Bounded search: pack-first English keywords (`pack`, `tileset`, `sprite sheet`, `kit`), then one synonym/ZH retry. Examples: protagonist `player character sprite sheet` / `pixel hero sprite` / `16x16 character`; enemy `pixel enemy sprite`; 2D grass `grass tileset 16x16` / `platformer tiles tileset`; use `texture` only for 3D/HD (`seamless grass PBR`); audio `retro jump sfx` / `loopable chiptune bgm`. Budget: ≤2 queries per P0 slot, ≤2 pages per query, ≤12 catalog calls total; stop a slot after 2 consecutive no-new-candidate searches. `free_resources` is optional and only queried by source name or media tag (`kenney`, `freesound`, `pixel`, `audio`), never with the full brief sentence.
5. Three gates + scorecard: fit (style/projection/grid/scale/format/size/anim/tiling/cohesion), rights (license matrix), importable (direct import vs source page only). Score 0–2 per dimension: art-contract match, pack/cohesion, player readability, craft quality, integration cost; adopt only total ≥7/10 with art-contract and readability not 0. Prefer one pack covering multiple P0 slots. Limits: ≤2 external sources per 2D dimension, ≤4 total, ≤2 audio packs. Allowed light normalization: palette map, nearest-neighbor scale, anchor alignment, silence trim, loudness normalize, loop fade; forbid big redraw/patching.
6. Verification boundary: the Agent cannot see catalog thumbnails or hear previews. Shortlists only state verifiable metadata (source, author, license, size/frames/format, same-pack, direct import) and mark visual/audio as unverified unless checked in the Studio UI or confirmed by playtest captures.

## Adoption and manual downloads

- Server-gated safe CC0 assets (`adoptionPolicy: "auto_adopt"` / `canAutoAdopt`) may auto-adopt silently. Everything else (CC-BY/attribution, share-alike, NC, per-item, account/manual download) is never auto-adopted.
- One-time batch confirmation for non-auto candidates or manual downloads: recommended option + 1 alternative (≤2 per gap) in one message — slot, source, author, license, action (direct import / manual download), restrictions (attribution/NC/account), cost, and how gaps are covered. Skip the question only when the user this turn explicitly said to use free assets directly without asking.
- Non-CC0 catalog acquisitions pass explicit acknowledgement (`licenseAcknowledged: true`; `nonCommercialAcknowledged: true` for NC); unknown/proprietary/missing licenses are blocked. Unknown/account-gated sources get an official source link and manual-download instructions (format, page, license hint, where to put the file); never pretend an Agent download task exists.
- Keep provenance: acquisitions return a receipt and update the project-level `asset-credits.json` ledger (file, SHA-256, source, author, license, attribution, modification notes); keep the original license files. Never feed external assets to generation models as references unless the license allows it.
- Export credits: `zip` and `cloud_web` exports carry a readable `credits.json` and a game Credits view reachable from `index.html` for attribution-required assets; single-HTML `playable` channels block attribution-required assets until inline credits exist.

## Provider catalog search

- Catalog call examples: `opendesign_catalog(kind="models_2d"|"models_3d"|"textures"|"audio", action="search"|"list")` (optional `query?, provider?, cursor?`) with `{"kind":"models_3d","action":"search","query":"low-poly lighthouse"}` or `{"kind":"models_3d","action":"list","query":"lighthouse"}`. Direct imports use `opendesign_asset_write(action="acquire_catalog", catalogId=..., params={ projectId?, conversationId? })` with the returned ID (including any `cms:` prefix) and `params.licenseAcknowledged=true` for non-CC0 items.

- Use the host catalog search with the correct dimension (`2d`, `3d`, `texture`) and optional `provider` filter when arriving from a resource card. A provider filter returns only that provider's results (no built-in kits or CMS), rejects unknown providers, and reports unavailable upstreams instead of an empty list. Provider mappings: `kenney` (2D, site-wide CC0 packs), `opengameart` (2D/3D, per-item license), `itchio` (2D, per-item/account), `polyhaven` (3D/texture, CC0), `ambientcg` (texture, CC0), `polyfork` (3D, per-item).
- Links: 3D Asset Server aggregates providers; Poly Haven and ambientCG publish CC0 assets; Kenney publishes CC0 packs with official downloads; OpenGameArt and itch.io list per-item licenses — verify each item's page and license (the catalog record is not a per-item grant).
- `free_resources` is the directory of sites/tools/license evidence, not an asset search index: query it by source name or media tag only when you need sources, license guidance, or an uncovered site.

## Verify and deliver

Open the model with a compatible reader. Check that it contains mesh geometry and that referenced buffers and textures resolve inside the export folder. If a rig or action was requested, inspect the skin and clip list. State which properties were verified and identify any missing dependency. Preserve the original if conversion is needed for preview.

Return a workspace-relative link to the verified model, the source title or catalog URL, and the applicable license or known reuse limits. Follow the game Skill's chat preview instructions when the user asks to open it in Studio. For source-page-only items, give the official link and manual-download steps. If a site requires login or acceptance, hand the user the item page and resume from the file they provide.

## In-game check

After integrating adopted assets, run the game's real playtest at 1280×720 and 390×844 and inspect the contact sheet: protagonist/enemy/ground/hazard readability, signal colors not misused, no blurry scaling/misalignment/404, audio non-blocking. Switch candidate or fall back on failure; allow at most 1 focused visual polish pass. Report in the final reply which assets came from external free sources (source/author/license/attribution) and which were generated/procedural/built-in.
