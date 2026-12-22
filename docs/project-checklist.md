# OpenGame 项目清单（最新状态）

> 给 owner 随时查看进度用的主清单。**维护约定**：每完成一件事，立即勾选并更新本文件，然后用 `orca file open docs/project-checklist.md --focus` 自动打开给 owner 看；新任务、新 bug 也全部写进这里。
> 改动约定：任何更新完成验证后自动 `git commit` 并 `git push origin main`（origin = `noahwang550/opengame`，owner 2026-12-20 指示）。
> 仓库：`C:/Users/noah/Documents/ChatGPT/ai-game/opengame`（Orca 工作区 main）
> 本地服务：http://localhost:4173/game （数据目录 `C:\Users\noah\.opengame\workspace`）
> 未完成事项已拆成小任务：详见 **`docs/task-breakdown.md`**（A01–A27、B01–B31、C01–C08、D01–D04），每个任务可独立派给一个 worker 开发 + 测试 + 验证。
> 最后更新：2026-12-23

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

## 二、待完成（小任务拆分；每项的「做什么 / 不做什么 / 验收 / 依赖」见 `docs/task-breakdown.md`）

### A 组 · 免费外部素材优先（P1 后续，A01–A24）
- [x] A01 TapTap H5 导出席名载体
- [x] A02 Playgama 导出席名载体
- [x] A03 微信小游戏导出席名载体
- [ ] A04 OpenPaaS 导出席名载体
- [ ] A05 抖音小游戏导出席名载体
- [ ] A06 小红书小工具导出席名载体
- [ ] A07 playable 单 HTML 内联署名（并解除 attribution-required 阻断）
- [ ] A08 user-provided / 手工上传素材自动入账
- [ ] A09 AI 生成素材自动入账（origin + 模型/工具）
- [ ] A10 云端 HTTP open/acquire 桥接路由
- [ ] A11 云端 acquire 真实 Shelf 联调验证（需真实环境）
- [ ] A12 Freesound 调研 spike
- [ ] A13 Freesound 搜索+预览适配器实现（依赖 A12）
- [ ] A14 Poly Pizza 调研 spike
- [ ] A15 Quaternius 调研 spike
- [ ] A16 音频来源（Kenney / OpenGameArt）可行性调研 spike
- [ ] A17 资源库数据补齐：3D 聚合来源（3D Assets / Grab3D / BlenderKit）
- [ ] A18 资源库数据补齐：Gazebo Fuel / Wikimedia Commons
- [ ] A19 Agent 预览能力设计 + 安全方案（spike，需确认）
- [ ] A20 白名单缩略图预览实现（依赖 A19）
- [ ] A21 音频试听预览实现（依赖 A19）
- [ ] A22 「获取游戏资源」入口可发现性核查 + 方案
- [ ] A23 入口改动实现（依赖 A22 确认）
- [x] A24 真实简报端到端冒烟（免费素材优先流程）

### A24 发现的新增待办（A25–A27）
- [x] A25 内置 Agent 真实会话跳过免费外部素材检索（直接程序化绘制美术）——已加首个素材动作门、`asset-sourcing.json` 审计记录与 validate 警告；真实新会话首动作已变为免费 catalog 搜索（2026-12-22）
- [ ] A26 Playtest 对无壳单机 Canvas 游戏误报不适用断言（playerCount/phase/scriptedMovement）
- [ ] A27 内置 Agent 无法直接读取工作区游戏文件与 playtest 截图（权限被拦）

### B 组 · 免费游戏资源库 阶段四（B01–B31）
- [ ] B01 素材槽位数据模型与校验
- [ ] B02 槽位服务端读写接口/工具
- [ ] B03 素材需求板 UI
- [ ] B04 制作流程接入需求板
- [ ] B05 2D 街机起步套件定义
- [ ] B06 套件安装 / 灰盒初始化服务
- [ ] B07 套件可玩样例与验证
- [ ] B08 反馈配方模型与注册表
- [ ] B09 受击反馈配方（hit）
- [ ] B10 跳跃反馈配方（jump）
- [ ] B11 拾取反馈配方（pickup）
- [ ] B12 配方文档与说明
- [ ] B13 预览元数据服务
- [ ] B14 2D 预览 UI
- [ ] B15 3D 预览 UI
- [ ] B16 音频试听预览 UI
- [ ] B17 特效叠加 / 顿帧预览 UI
- [ ] B18 收件箱数据模型 + 服务端接口
- [ ] B19 收件箱 UI
- [ ] B20 候选→收件箱→采用联动
- [ ] B21 派生记录数据模型
- [ ] B22 派生变换服务（缩放 / 裁帧 / 调色 / 压缩 / 降采样）
- [ ] B23 派生谱系与恢复原版 UI
- [ ] B24 槽位替换流程
- [ ] B25 一键回退
- [ ] B26 替换 / 回退端到端验证
- [ ] B27 发布署名清单生成器
- [ ] B28 发布前合规检查与对账
- [ ] B29 导出集成完整署名清单
- [ ] B30 可读性自动检查脚本 / 工具
- [ ] B31 目标玩家对照测试模板与流程

### C 组 · 已知 bug / 既有问题（C01–C08）
- [ ] C01 `tests/model-catalog.test.ts` 3 个 Windows EPERM 失败修复
- [x] C02 `tests/workflow-layering.test.ts` 过期断言修复
- [ ] C03 后端 TS 58 个错误：分诊
- [ ] C04 修复可修的后端 TS 错误
- [ ] C05 cloud TS 37 个错误：分诊 + 修复可修项
- [x] C06 lint 4 个既有错误修复
- [ ] C07 cloud 测试套件环境相关失败：分诊
- [x] C08 Git LFS 状态误报修复

### D 组 · 其它待办 / 待 owner 决定（D01–D04）
- [x] 本轮改动已提交并推送到 origin/main（`noahwang550/opengame`）；owner 2026-12-20 指示：以后每次更新完成验证后自动提交并推送
- [ ] D01 owner 决策：游戏素材方式（OpenDesign/模型生成 vs 内置 CC0/程序化 vs 免费外部素材优先）
- [ ] D02 owner 决策：首个实际开发的游戏项目（类型/题材/美术方向/范围）
- [ ] D03 制作首个最小可玩版本（垂直切片，等 D01/D02）
- [ ] D04 首个游戏验证与发布（等 D03）

---

## 三、已知 bug / 问题（明细见 `docs/task-breakdown.md` C 组）

- [ ] C01 `tests/model-catalog.test.ts` 3 个失败：Windows 下 `downloadModel` 重命名 EPERM（既有）
- [x] C02 `tests/workflow-layering.test.ts` 1 个失败：`/mraidReady && mraidViewable/` 断言对已重构的 PlayableShell 文档失配（既有；已改为直接验证 PlayableShell kit，并修复被遮蔽的 `Publish-safe media` 大小写过期断言）
- [ ] C03/C04 后端类型检查 `npx tsc --noEmit -p tsconfig.backend.json`：58 个既有错误
- [ ] C05 `npm run typecheck:cloud`：37 个既有错误
- [x] C06 `npm run lint`：4 个既有错误（实际 HEAD 共 73 个诊断，已全部修复；`npm run lint` 通过，含 A25 新增的转义/产品 token 与旧抑制清理）
- [ ] C07 cloud 测试套件约 39 个环境相关失败（缺私有 SDK / Windows 超时等，与 HEAD 基线一致）
- [x] C08 git status 中 `templates/games/**` 的 jpg / webp 显示被修改（Git LFS 状态误报，哈希与 HEAD 一致）：本地 `filter.lfs.*` 的 `--skip` 覆盖与系统 gitconfig 冲突，已 `git lfs install --local` 归一化为标准 filter；`.lfsconfig` 的 `fetchexclude = *` 保留，不自动下载；图片未改动，`git status` 稳定干净

---

## 四、更新记录
- 2026-12-23：完成 A03 微信小游戏导出席名载体：新增 `shared/wechat-credits.ts` 复用 `shared/game-credits.ts`，本地微信服务打包与云端 `inspectWechatProject` 在存在外部素材时于主包根目录写入完整 `credits.json` 与 `credits.js`，并在 `game.js` 末尾注入 `require('./credits.js')` 使游戏内通过 `wx.showModal` 可达署名（`GameGlobal.GameCredits` 同时暴露数据与 `show()`）；署名文件计入主包/总包体积估算，本地使用临时暂存目录不修改源项目与 `port-report.json` 校验，无外部素材项目不新增文件。新增本地与云端 CC-BY/无外部素材单测，`tests/wechat-minigame.test.ts`、`tests/game-asset-provenance-credits.test.ts`、`npm run typecheck:studio`、`npm run check` 通过。
- 2026-12-23：完成 A02 Playgama 导出席名载体：后端 `exportChannel` Playgama 分支与 Studio Playgama 打包复用 `shared/game-credits.ts`，zip 根目录输出 `credits.json` / `credits.html` 且 `index.html` 可达，过滤原始 `asset-credits.json`，外部资源扫描忽略 `credits.html` 中的署名文档链接；新增 CC-BY 与无外部素材后端单测及 Studio 打包单测，Playgama 导出测试、`npm run typecheck:studio`、`npm run check` 通过。
- 2026-12-23：完成 A01 TapTap H5 导出席名载体：后端 `exportChannel` TapTap 分支与 Studio 原始 TapTap 打包复用 `shared/game-credits.ts`，包内单一顶层文件夹含 `credits.json` / `credits.html` 且 `index.html` 可达，并过滤原始 `asset-credits.json`；新增 CC-BY 与无外部素材单测，TapTap 相关测试、`npm run typecheck:studio`、`npm run check` 通过。

- 2026-12-23：完成 C08 Git LFS 状态误报修复：本地 `.git/config` 的 `filter.lfs.smudge` / `filter.lfs.process` 带 `--skip`，与系统 gitconfig 标准 `git-lfs` filter 冲突；用 `git lfs install --local` 归一化本地 filter（`.lfsconfig` 已含 `fetchexclude = *`，仍不自动下载），未改任何图片内容。验证：`git status --short` 多次运行均为 0 行、`touch` 后复查仍干净、样本 clean 哈希与 HEAD 一致、`git lfs ls-files` 正常（1221 项）；仅本地 git 配置修复，无需提交代码。

- 2026-12-23：完成 C06 lint 修复：修复 `ScenarioWorkspaceCloudGuard.test.tsx` 的 `od/no-api-path-literal`（改用 `SCENARIO_PHASE1_CALL_URL`）、`shared/opendesign-kernel-tools.ts` 与 `shared/game-contract.ts` 的多余 `\"` 转义，以及 `shared/game-contract.ts` 新增的 `opengame-kits` 产品 token（文件级精确 `allow`）；并执行 `oxlint --prune-suppressions` 收缩失效抑制。`npm run lint` 通过；相关 5 个测试文件 40 pass / 0 fail。
- 2026-12-23：完成 C02 `tests/workflow-layering.test.ts` 过期断言修复：PlayableShell 文档断言改为在 mock MRAID 容器上执行真实 `templates/game-kits/arcade-2d/kits/PlayableShell.js` 生命周期并校验文档接线；同时修复被首个失败遮蔽的 `Publish-safe media` 大小写过期断言。`node --experimental-strip-types --test tests/workflow-layering.test.ts` 22 pass / 0 fail。
- 2026-12-23：完成 A25 内置 Agent 真实会话跳过免费外部素材检索：新增 Game Studio 首个素材动作门（系统提示/Game 隐藏指令/game/start/SKILL/sourcing 参考/工具描述）+ `asset-sourcing.json` 审计记录 + validate 非阻塞警告 + 提示词漂移/审计单测；本地 Studio 新会话同简报复跑确认第 2 个工具为 `opendesign_catalog(models_2d, search)`、首次 file_write 先写 `asset-sourcing.json`，交付《苔原小骑士 Mossbound Knight》；证据存于工作目录外 `opengame-a25-20261222/`。
- 2026-12-22：完成 A24 真实简报端到端冒烟（免费素材优先流程）：Scripted HTTP/MCP 链路验证搜索先行、Kenney CC0 自动采用、确认前拒绝导入、账本 SHA-256 一致、导出 credits.json/credits.html、playtest 无阻塞错误；真实 Studio 内置 agent 会话跑通但跳过免费素材检索。新增待办 A25–A27（见 `docs/task-breakdown.md`「新增待办（A24 发现）」），证据存于工作目录外临时目录。
- 2026-12-22：把全部未完成事项拆成 67 个独立小任务（A01–A24 / B01–B31 / C01–C08 / D01–D04），含依赖、规模与验收标准，详见 `docs/task-breakdown.md`。
- 2026-12-20：owner 指示完成验证后自动提交并推送；本轮改动（资源库阶段一至三 + 免费外部素材优先 MVP + 项目清单）已提交并推送到 origin/main（`noahwang550/opengame`）。
- 2026-12-20：创建本清单；「免费外部素材优先」修订版 MVP 完成并验证通过（item 10）。
- 2026-12-19：免费游戏资源库阶段一至三完成并验证通过（item 9）；环境搭建、方案与三位专家对抗性评审完成（更早，2026-12-18）。
