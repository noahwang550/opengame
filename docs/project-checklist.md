# OpenGame 项目清单（最新状态）

> 给 owner 随时查看进度用的主清单。**维护约定**：每完成一件事，立即勾选并更新本文件，然后用 `orca file open docs/project-checklist.md --focus` 自动打开给 owner 看；新任务、新 bug 也全部写进这里。
> 改动约定：任何更新完成验证后自动 `git commit` 并 `git push origin main`（origin = `noahwang550/opengame`，owner 2026-12-20 指示）。
> 仓库：`C:/Users/noah/Documents/ChatGPT/ai-game/opengame`（Orca 工作区 main）
> 本地服务：http://localhost:4173/game （数据目录 `C:\Users\noah\.opengame\workspace`）
> 最后更新：2026-12-20

---

## 一、已完成

### 1. 本地环境与运行（已完成）
- [x] 浅克隆 `opengame` 到本地并安装 npm 依赖（1,528 包）
- [x] 构建 Studio 并启动本地服务（http://localhost:4173/game，数据目录 `C:\Users\noah\.opengame\workspace`）

### 2. 免费游戏资源库 · 阶段一至三（已完成）
- [x] 数据层 `shared/free-resources/{schema.ts,data.json,query.ts}`：49 条去重资源（PixelCore 合并两来源）、12 个附件章节、许可按组件拆开、核验/复查日期、内容哈希 `catalogVersion`
- [x] 校验脚本 `scripts/validate-free-resources.ts`（`npm run resources:check` / `resources:version`）
- [x] 共享查询核心：中英文搜索、五组任务分类、确定性分页、无状态版本化游标（`CURSOR_STALE`）、过期复查降级
- [x] 本地/云端 MCP：`opendesign_catalog(kind="free_resources", action=list|search|get)`
- [x] Studio HTTP：`/motion-api/free-resources`、`/motion-api/free-resources/:id`（ETag=`catalogVersion`、404、`CURSOR_STALE`；云端 `/cloud-api/...`）
- [x] Studio UI：独立 `FreeResourceLibraryView` + `GameResourceBrowser`（现有「游戏素材库」入口下的「站内素材 | 资源导航」两模式）、许可证详情面板、问题反馈入口（带资源 id + 最后核对日期）、十语言固定文案、非中文内容英文回退
- [x] 测试与文档：`tests/free-resources.test.ts`、`tests/cloud/free-resources-catalog.test.ts`、`FreeResourceLibraryView.test.tsx` 等；`docs/free-game-resource-library.md` + `docs/README.md` 索引 + 技能手册同步

### 3. 免费外部素材优先 · 修订版 MVP（已完成）
- [x] 制作规则统一为单一决策链「用户明确要求 ＞ 许可红线 ＞ 过三门槛的安全外部素材 ＞ 生成 ＞ 程序化」：`shared/game-contract.ts` 的 `gameAssetInstructions`、`skills/opendesign/references/game/start.md`、`skills/openmotion-game/` 与 `skills-v2/game/` 手册、`gateway/super-agent.ts`、`mcpCapabilities.ts` 等 + 提示词漂移测试
- [x] 缺生成权限/额度时：先交付免费素材，升级改为非阻塞提示
- [x] 许可结构化字段（`licenseClass / commercialUse / attributionRequired / adoptionPolicy / attributionText`）+ 服务端 `canAutoAdopt` 闸门 + 采购确认参数；安全 CC0 静默自动采用，其余一次性确认或只给来源链接
- [x] `nativeCatalogs` 数组化（schema v2，`catalogVersion` `ce0aae99828e04c4`，6 个已核验来源映射：kenney、opengameart、itch.io、poly haven、ambientcg、polyfork）+ 校验器
- [x] `provider` 精确过滤：本地/云端 HTTP、本地/云端 MCP、UI、缓存、游标、degraded、非法 400；Kernel 预算 gate 通过
- [x] 资源卡「去站内素材搜索」+ 可清除的来源筛选 chip；修复不可下载条目的假下载按钮（改为打开来源页 / 获取说明）
- [x] Kenney CC0 2D 整包直连下载适配器（官方下载链接、受限安全解压、provenance）；实测 `kenney:pixel-platformer` 可下载、CC0、`auto_adopt`
- [x] 来源入账：项目级 `asset-credits.json` 清单、采购收据（含文件 SHA-256）、`includeAssetManifest` 来源摘要、validate 警告 / `requireProvenance`
- [x] 导出署名：`zip` 与 `cloud_web` 导出包含 `credits.json` + 游戏内 `credits.html`；`playable` 渠道阻断需署名素材
- [x] 云端统一：`dispatchCloudCatalog` 改走共享实时搜索并支持 provider；云端 `acquire_catalog` 支持普通目录素材；`skills-v2` 同步
- [x] 验证：资源校验通过；新增测试 32/32 通过；Studio vitest 213 项、typecheck:studio、build:studio、npm run check、check-i18n 通过；后端/cloud TS 基线保持 58/37，lint 基线 4；本地 4173 端点实测通过

---

## 二、待完成

### P1 · 免费外部素材优先（后续）
- [ ] 其它发布渠道的署名载体：TapTap、Playgama、微信小游戏、OpenPaaS、抖音小游戏、小红书、playable 内联署名
- [ ] `user-provided` 与 AI 生成来源自动写入项目账本 / Credits（账本 schema 与 Credits 视图已支持，生成与手动上传流程尚未自动写入）
- [ ] 云端 HTTP 的 open/acquire 桥接路由支持（目前仅搜索支持 provider；云端 MCP acquire 已实现）
- [ ] 云端 acquire 连接真实 Shelf 服务验证（目前用 mock Shelf 端口验证）
- [ ] 外部音频来源适配器：Freesound（官方 API、服务端 key、只搜+预览+官方链接）等；目前音频只有站内精选 CC0 包 + 程序化 WebAudio，无外部实时搜索
- [ ] 其它新来源适配器调研（Poly Pizza、Quaternius、Kenney 音频、OpenGameArt 音频等，先核实官方 API 与条款，不抓页面）
- [ ] 资源库数据补齐：聚合器已支持但资源库缺条目的来源（3D Assets / Grab3D / BlenderKit / Gazebo Fuel / Wikimedia Commons）
- [ ] Agent 缩略图 / 音频预览能力（目前 Agent 看不到候选图、听不到音频，候选短名单只能基于元数据 + 导入后 playtest 验货）
- [ ] 「获取游戏资源」入口可发现性小修（游戏工作室首页目前没有入口，只能从会话产物浏览器「+」新标签的「游戏素材库」/消息中的「游戏素材库」链接进入；是否改名 / 加深链待定）

### 免费游戏资源库 · 阶段四（已约定另行确认，未开始）
- [ ] 素材槽位 / 需求板
- [ ] 2D 街机起步套件
- [ ] 关键反馈配方（受击 / 跳跃 / 拾取）
- [ ] 真实语境预览（真实缩放、帧率、循环、混音试听、特效叠加）
- [ ] 素材收件箱
- [ ] 派生版本与来源血缘
- [ ] 项目内一键替换与回退
- [ ] 完整版发布署名清单（本次只做了最小 credits.json + credits.html）
- [ ] 玩家可读性对照验证

### 其它待办 / 待 owner 决定
- [x] 本轮改动已提交并推送到 origin/main（`noahwang550/opengame`）；owner 2026-12-20 指示：以后每次更新完成验证后自动提交并推送
- [ ] 在本地实际开发一款游戏（最初 Codex 会话的目标，尚未开始）
- [ ] 决定游戏素材方式：登录 OpenDesign / 配模型生成 vs 内置 CC0 / 程序化 vs 走新的免费外部素材优先流程

---

## 三、已知 bug / 问题（未修，均为既有问题）

- [ ] `tests/model-catalog.test.ts` 3 个失败：Windows 下 `downloadModel` 重命名 EPERM（干净 HEAD 上同样失败）
- [ ] `tests/workflow-layering.test.ts` 1 个失败：`/mraidReady && mraidViewable/` 断言对已重构的 PlayableShell 文档失配（既有问题）
- [ ] 后端类型检查 `npx tsc --noEmit -p tsconfig.backend.json`：58 个既有错误
- [ ] `npm run typecheck:cloud`：37 个既有错误
- [ ] `npm run lint`：4 个既有错误
- [ ] cloud 测试套件约 39 个环境相关失败（缺私有 SDK / Windows 超时等，与 HEAD 基线一致）
- [ ] git status 中 `templates/games/**` 的 jpg / webp 显示被修改，实为 Git LFS 状态误报（哈希与 HEAD 一致；原有 4 个 `bg.jpg` 未动）

---

## 四、更新记录

- 2026-12-20：owner 指示完成验证后自动提交并推送；本轮改动（资源库阶段一至三 + 免费外部素材优先 MVP + 项目清单）已提交并推送到 origin/main（`noahwang550/opengame`）。
- 2026-12-20：创建本清单；「免费外部素材优先」修订版 MVP 完成并验证通过（item 10）。
- 2026-12-19：免费游戏资源库阶段一至三完成并验证通过（item 9）；环境搭建、方案与三位专家对抗性评审完成（更早，2026-12-18）。
