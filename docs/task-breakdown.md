# OpenGame 未完成任务拆分（小任务清单）

> 配套 `docs/project-checklist.md`（总进度清单）使用。本文件把「待完成 + 已知问题」拆成一个个可独立交付的小任务；每个任务 = 一次 worker 派工，可独立开发、测试、验证。
> 最后更新：2026-12-22
>
> 状态图例：`[ ]` 待做　`[~]` 进行中　`[x]` 已完成　`[B]` 阻塞（等外部条件/owner 决定）
> 规模估算：S ≈ 半天内、单个 worker 一次可完成；M ≈ 约 1 天，可接受；若发现任务实际超出 M，先停下来再拆小。

## 通用规则（每个任务都适用）

**每个任务的最小交付物（DoD）**
1. 代码/数据/文档改动 + 对应测试（单元 / 组件 / 集成，按任务类型）；
2. 相关验收命令通过（见各任务「验收」与下面的常用命令）；不新增 TypeScript / lint 错误（既有基线：后端 tsc 58、cloud tsc 37、lint 4）；
3. 不新增第 16 个 Kernel 工具，涉及 Kernel/工具 schema 时必须跑 `evaluateKernelGates()` 通过；
4. 守住既有边界：不抓页面正文、不绕过登录/验证码/付费/反爬、不自动安装第三方 Skill、外部来源必须有域名白名单 + 超时 + 大小限制 + 许可字段逐条保留；
5. 更新 `docs/project-checklist.md` 与 `docs/task-breakdown.md` 对应勾选 + 更新记录；
6. 验证通过后自动提交并推送：
   `git add -A && git commit -F <msg> && git -c http.proxy=http://127.0.0.1:7890 push origin main`
   （commit 信息末尾加 `Co-Authored-By: Claude Code <noreply@anthropic.com>`）；
7. 自动把总清单打开给 owner：
   `orca file open docs/project-checklist.md --worktree identity:wt2:local:36c9416d-ba9d-4d8a-9959-76abd077ba72 --focus`

**常用验证命令**
- 数据：`npm run resources:check`；改版本 `npm run resources:version`
- Node 测试：`node --experimental-strip-types --test tests/<file>.test.ts`
- Studio 测试：`npx vitest run --config studio/vitest.config.ts studio/src/super-agent/<file>.test.tsx`
- 类型/构建：`npm run typecheck:studio`、`npm run check`、`npm run build:studio`
- 基线对比：`npx tsc --noEmit -p tsconfig.backend.json`（既有 58 个错误）、`npm run typecheck:cloud`（既有 37）、`npm run lint`（既有 4）

**派工约定**
- 一次只派一个小任务：先 `orca bot item add --title '...' --done-means '...'`，再 `orca orchestration worker-start ... --item <n> --spec-file <spec>`；
- spec 里写明任务编号、做什么、不做什么、依赖、验收命令；
- 互相改同一批文件的任务不要同时并行在同一个工作区；有前置依赖的按顺序做。

---

## A 组 · 免费外部素材优先（P1 后续，A01–A24）

### A01 TapTap H5 导出席名载体
- 状态：[x] 已完成 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：为 TapTap H5 导出格式接入署名载体（复用 `shared/game-credits.ts`）：按 `skills/openmotion-game/references/taptap-h5-publish.md` 的包结构规范，导出包内含可读 `credits.json`，游戏内 Credits 可从 `index.html` 访问。
- 不做什么：不改其它渠道；不改署名内容生成规则。
- 验收：导出单测（含 CC-BY 素材的项目导出后 `credits.json` 完整、游戏内可达）；既有导出/打包测试通过。
- 结果：后端 `exportChannel` TapTap 分支与 Studio 原始 TapTap 打包均复用 `shared/game-credits.ts`，在单一顶层文件夹内输出 `credits.json`、`credits.html` 并由 `index.html` 链接可达，且不再打包原始 `asset-credits.json`；无外部素材项目不新增署名文件。新增后端与 Studio 单测通过，`taptapExportE2e`、Playgama 导出测试、`npm run typecheck:studio`、`npm run check` 均通过。

### A02 Playgama 导出席名载体
- 状态：[x] 已完成 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：为 Playgama 导出格式接入署名载体；遵守 `skills/openmotion-game/references/playgama-publish.md` 的根目录 / ASCII 路径等规范。
- 验收：同 A01 的导出测试要求。
- 结果：后端 `exportChannel` Playgama 分支与 Studio `preparePlaygamaZipEntries` 复用 `shared/game-credits.ts`，在 zip 根目录输出 `credits.json`、`credits.html` 并由 `index.html` 链接可达，过滤原始 `asset-credits.json`；Playgama 外部资源扫描将 `credits.html` 中的署名来源/许可 `<a href>` 视为文档导航而非资源加载，`external_resources` 检查保持通过；ASCII 路径与根目录布局不变，无外部素材项目不新增署名文件。新增后端与 Studio 单测通过，Playgama 导出测试、`npm run typecheck:studio`、`npm run check` 均通过。

### A03 微信小游戏导出席名载体
- 状态：[x] 已完成 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：按 `skills/openmotion-game/references/wechat-minigame-port.md` 的包结构/分包限制，放置 `credits.json` 与可达的游戏内 Credits。
- 验收：同 A01 的导出测试要求。
- 结果：新增 `shared/wechat-credits.ts` 复用 `shared/game-credits.ts`；本地微信服务上传/预览与云端 `inspectWechatProject` 打包在存在外部素材时于主包根目录生成完整 `credits.json` 与 `credits.js`（通过 `wx.showModal` 展示署名，并在 `GameGlobal.GameCredits` 暴露；向 `game.js` 注入 `require('./credits.js')`，含署名必填素材时按署名版本首次启动展示一次），生成文件计入主包 4 MB / 总计 30 MB 估算，本地流程使用临时暂存目录且不改动源项目与 `port-report.json` 校验；无外部素材项目不新增署名文件。新增本地与云端 CC-BY/无素材测试，`tests/wechat-minigame.test.ts`、`tests/game-asset-provenance-credits.test.ts`、`npm run typecheck:studio`、`npm run check` 通过；云端测试新增用例通过。

### A04 OpenPaaS 导出席名载体
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：按 `skills/openmotion-game/references/openpaas-runtime3-port.md` 的导出 ZIP 结构（`openpaas-minigame/` 入口）携带署名与可达 Credits。
- 验收：同 A01 的导出测试要求。

### A05 抖音小游戏导出席名载体
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：在抖音小游戏导出格式（`douyin_minigame` 等）中携带 `credits.json` 与可达的游戏内 Credits。
- 验收：同 A01 的导出测试要求。

### A06 小红书小工具导出席名载体
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：按 `skills/openmotion-game/references/xiaohongshu-minitool-publish.md` 的扩展名白名单（不接受 `.md/.txt`），用平台允许的形式（JSON/页面/内嵌文本）携带署名且游戏内可达。
- 验收：同 A01 的导出测试要求。

### A07 playable 单 HTML 内联署名（并解除 attribution-required 阻断）
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：为 `playable` 单 HTML 导出加一种内联、可见的署名方式（如结束卡小字/可展开 Credits，遵守广告规范与体积上限）；当内联署名存在时解除对 `attributionRequired` 素材的阻断；更新现有「playable 阻断需署名素材」的测试。
- 不做什么：不改 zip / cloud_web。
- 验收：含 CC-BY 素材的 playable 导出测试（可见署名含标题/作者/来源 URL/许可/修改说明）；CC0 导出不受影响；现有 playable 测试更新后通过。

### A08 user-provided / 手工上传素材自动入账
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：为用户手工提供/拖入工作区的素材增加登记路径：写入 `asset-credits.json`，`origin: "user-provided"`，许可可暂为 `unknown`，记录 SHA-256、来源说明、确认状态；`opendesign_verify(validate)` 给出 warning；提供后续补填许可/确认的入口。
- 验收：登记入账、哈希正确、validate warning、确认后可记录许可的测试；旧项目不受影响。

### A09 AI 生成素材自动入账（origin + 模型/工具）
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：生成资产（图片/音频/3D）落地到项目时自动写入账本：`origin: "original-generated-ai"` + 模型/工具标识；Credits 视图把 AI 生成与外部第三方分开展示。
- 验收：生成资产入账字段测试；Credits 输出区分 origin；既有生成流程测试不回归。

### A10 云端 HTTP open/acquire 桥接路由
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：补齐云端 HTTP 的 `model-catalog/open` 与 `acquire` 桥接路由，使其与本地行为一致（含 provider、确认参数、收据、错误码）；云端 MCP acquire 已实现。
- 验收：云端 HTTP 测试覆盖 open/acquire/provider/确认参数/错误码，与本地对照一致。

### A11 云端 acquire 真实 Shelf 联调验证
- 状态：[B] 阻塞：需真实 Shelf 环境/凭据 ｜ 类型：验证 ｜ 规模：S ｜ 前置：A10
- 做什么：在可访问真实 Shelf 服务的环境里验证云端 `acquire_catalog`（普通目录素材）端到端导入与账本写入；整理联调步骤与记录；若无环境，输出可执行联调清单并标明阻塞。
- 验收：联调记录/脚本与结果（或阻塞说明）。

### A12 Freesound 调研 spike
- 状态：[ ] 待做 ｜ 类型：调研 ｜ 规模：S ｜ 前置：无
- 做什么：调研 Freesound 官方 API 与条款：认证（API key / OAuth）、配额限流、许可字段与筛选（CC0/CC-BY/CC-BY-NC 等）、预览音频 URL、下载政策与登录要求；产出决策备忘录与后续实现任务拆分。
- 不做什么：不写实现代码、不申请密钥。
- 验收：调研文档（结论 + 风险 + 实现建议）。

### A13 Freesound 搜索+预览适配器实现
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：A12
- 做什么：按 A12 方案实现服务端适配器：搜索（含许可筛选）+ 预览音频 + 官方链接；`adoptionPolicy` 为 `link_only`（不自动下载、不自动采用）；key 只放服务端环境变量；域名白名单、超时、缓存、限流；`audio` 维度当前为 localOnly，需按 A12 结论决定接入方式。测试用 mock fetch；有 key 时做 live smoke。
- 验收：单测通过；无 key 时明确不可用；错误信息不泄露 key；不抓取页面正文。

### A14 Poly Pizza 调研 spike
- 状态：[ ] 待做 ｜ 类型：调研 ｜ 规模：S ｜ 前置：无
- 做什么：核实 Poly Pizza 是否有稳定公开 API、认证/条款、逐条许可字段与下载能力；产出结论：可接 / 只做官方链接。
- 验收：调研文档。

### A15 Quaternius 调研 spike
- 状态：[ ] 待做 ｜ 类型：调研 ｜ 规模：S ｜ 前置：无
- 做什么：核实 Quaternius 的官方分发方式（整包静态清单/无逐条 API）、整包许可与证据；产出结论：整包静态目录 / 只做官方链接。
- 验收：调研文档。

### A16 音频来源（Kenney / OpenGameArt）可行性调研 spike
- 状态：[ ] 待做 ｜ 类型：调研 ｜ 规模：S ｜ 前置：无
- 做什么：核实 Kenney 音频包、OpenGameArt 音频是否有可用官方接口/feed，或在「不抓正文」边界下只能由上游 `3d.shep.bot` 扩展为 provider；产出结论。
- 验收：调研文档。

### A17 资源库数据补齐：3D 聚合来源（3D Assets / Grab3D / BlenderKit）
- 状态：[ ] 待做 ｜ 类型：数据 ｜ 规模：S ｜ 前置：无
- 做什么：在 `shared/free-resources/data.json` 新增三条正式来源条目（双语标题/摘要、`roles: ["asset_source"]`、form、availability、officialUrl、许可组件与证据 URL、review 日期、provenanceRefs、searchTerms；如校验器/provider 白名单允许，加 `nativeCatalogs` 的 3d 映射）；`npm run resources:version` 重算 `catalogVersion`。
- 验收：`npm run resources:check` 通过；新条目通过 schema/HTTPS/许可校验；相关测试（含资源总数变化的断言）更新并通过。

### A18 资源库数据补齐：Gazebo Fuel / Wikimedia Commons
- 状态：[ ] 待做 ｜ 类型：数据 ｜ 规模：S ｜ 前置：无
- 做什么：同 A17 的方式新增 Gazebo Fuel、Wikimedia Commons 两条正式来源条目；重算版本。
- 验收：同 A17。

### A19 Agent 预览能力：设计 + 安全方案（spike）
- 状态：[ ] 待做 ｜ 类型：设计 ｜ 规模：S ｜ 前置：无
- 做什么：设计让 Agent 能看候选缩略图 / 听音频预览的方案与安全边界（服务端白名单缩略图代理、CSP、SSRF、版权预览、MCP 图片载荷、Kernel 预算、不新增第 16 工具的约束），产出方案与任务拆分（A20/A21 的验收依据）。需 owner 确认后实施。
- 不做什么：不写实现代码。
- 验收：设计文档 + owner 确认。

### A20 白名单缩略图预览实现
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：A19（待定稿）
- 做什么：按 A19 方案实现 2D/3D 候选缩略图预览（白名单域名、大小限制、缓存、超时），Agent 可调用读取候选图。测试用 mock fetch 覆盖 SSRF/重定向/超大响应；Kernel gate 通过。
- 验收：单测 + gate 通过。

### A21 音频试听预览实现
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：A19（待定稿）
- 做什么：按 A19 方案实现音频预览（预览流/短样本，不自动下载原文件；域名白名单、缓存、大小/时长限制），Agent/UI 可试听比对。
- 验收：单测 + 可行的 live 检查。

### A22 「获取游戏资源」入口可发现性：核查 + 方案
- 状态：[ ] 待做 ｜ 类型：设计 ｜ 规模：S ｜ 前置：无
- 做什么：核查现有「游戏素材库」入口可见性（游戏工作室首页无入口；会话产物浏览器「+」新标签快捷方式、消息里的「游戏素材库」链接等），给出是否新增/改名/深链的方案与影响评估；需 owner 确认。
- 不做什么：不写实现代码。
- 验收：方案文档。

### A23 入口改动实现
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：A22（待确认）
- 做什么：按确认的方案实现入口改动（首页入口 / 深链 / 文案等），更新对应 UI 与测试。
- 验收：组件测试 + i18n 检查。

### A24 真实简报端到端冒烟（免费素材优先）
- 状态：[x] 已完成（2026-12-22） ｜ 类型：验证 ｜ 规模：S ｜ 前置：无
- 做什么：在本地 Studio（http://localhost:4173/game）用真实简报（如「像素风平台跳跃，要有主角、敌人和草地贴图」）走一遍新流程：搜索先行 → 候选 → Kenney 2D 适配器 / auto_adopt 或确认 → 导入 → 账本 → Credits → playtest；记录工具调用顺序、截图与来源清单，发现的问题写回清单。
- 验收：冒烟报告：搜索早于生成；CC0 自动采用或确认后才导入；账本完整；无新问题遗漏。
- 结果（2026-12-22）：Scripted HTTP/MCP 链路（搜索先行 → Kenney auto_adopt → 账本 249 文件 SHA-256 全部一致 → 未确认 non-auto 项被拒、确认后导入 → export 含 credits.json/credits.html → playtest 无 consoleErrors/failedRequests）全部通过；真实 Studio 内置 agent 会话跑通游戏生成与 playtest，但跳过了免费外部素材检索（见 A25–A27）。证据：本地临时目录 `opengame-a24-20261222`（工作目录外）。

---

## B 组 · 免费游戏资源库 阶段四（B01–B31）

### B1 素材槽位 / 需求板

#### B01 素材槽位数据模型与校验
- 状态：[ ] 待做 ｜ 类型：数据模型 ｜ 规模：S ｜ 前置：无
- 做什么：定义 `AssetSlot` 模型与存储（project 级，避开导出排除的 `design/` 或按其约定）：id、名称/用途、dimension（`2d`|`3d`|`texture`|`audio`）、约束（尺寸/格式/帧率/动画/循环/风格关键词）、商用许可要求、状态（empty/candidate/adopted/rejected）、关联文件/收据、备注；schema 校验与单测。
- 验收：schema/校验单测；无 UI。

#### B02 槽位服务端读写接口/工具
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B01
- 做什么：暴露槽位的创建/更新/列出/关联资产接口（复用现有 project 工具/路由参数扩展；不新增第 16 个 Kernel 工具）；单测。
- 验收：单测 + Kernel gate（若动 Kernel schema）。

#### B03 素材需求板 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：M ｜ 前置：B02
- 做什么：游戏会话/工作区里的「素材需求板」视图：展示槽位、状态、缺口与操作入口。
- 验收：组件测试；i18n 检查。

#### B04 制作流程接入需求板
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：B02
- 做什么：创建游戏/开始素材流程时按 brief 自动生成初始槽位（P0 ≤5 + P1）；sourcing 搜索/采用结果回写槽位状态与原因；最终回复摘要槽位缺口。
- 验收：流程回放测试（stub 上游）+ prompt-drift 不回归。

### B2 2D 街机起步套件

#### B05 2D 街机起步套件定义
- 状态：[ ] 待做 ｜ 类型：数据 ｜ 规模：S ｜ 前置：B01
- 做什么：定义一套 2D 街机起步套件数据：槽位清单、默认网格/画板、推荐免费素材映射（如 Kenney Pixel Platformer / 内置 CC0 / runtime kits）；复用 B01 schema。
- 验收：数据校验测试。

#### B06 套件安装 / 灰盒初始化服务
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：B05
- 做什么：从套件创建/初始化一个可玩灰盒游戏（安装 runtime kits + 初始槽位 + 占位/灰盒玩法），不依赖付费生成。
- 验收：服务测试 + 创建后 `validate` 通过。

#### B07 套件可玩样例与验证
- 状态：[ ] 待做 ｜ 类型：验证 ｜ 规模：M ｜ 前置：B06
- 做什么：固化套件样例：首次输入、核心动作、胜负/重开在 1280×720 与 390×844 的 playtest 通过；自动化验证。
- 验收：playtest 证据 + 测试。

### B3 关键反馈配方

#### B08 反馈配方模型与注册表
- 状态：[ ] 待做 ｜ 类型：数据模型 ｜ 规模：S ｜ 前置：无
- 做什么：参数化配方数据结构（hit/jump/pickup：参数组、运行时、性能预算、回退/导出）与注册表；校验与单测。
- 验收：模型/注册表单测。

#### B09 受击反馈配方（hit）
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B08
- 做什么：实现受击配方（闪光/粒子/顿帧/位移/音效参数化 + 可运行样例）；验证清晰度与性能预算。
- 验收：样例运行/截图/性能检查通过。

#### B10 跳跃反馈配方（jump）
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B08
- 做什么：实现跳跃配方（挤压拉伸、尘土粒子、音效等）与可运行样例。
- 验收：同 B09。

#### B11 拾取反馈配方（pickup）
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B08
- 做什么：实现拾取配方（闪光、弹字、音效等）与可运行样例。
- 验收：同 B09。

#### B12 配方文档与说明
- 状态：[ ] 待做 ｜ 类型：文档 ｜ 规模：S ｜ 前置：B08–B11
- 做什么：在技能/文档中说明三条配方的使用方式与性能预算，链接对应 workflow。
- 验收：文档/提示词测试通过。

### B4 真实语境预览

#### B13 预览元数据服务
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：读取候选真实文件元数据（图片尺寸/帧数/帧率/循环、3D 三角面/贴图大小/动画列表、音频时长/响度/循环点）的接口 + 单测。
- 验收：单测。

#### B14 2D 预览 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：M ｜ 前置：B13
- 做什么：2D 候选在真实游戏缩放下的预览（背景循环、边界/轴心/帧时长显示）。
- 验收：组件测试。

#### B15 3D 预览 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：M ｜ 前置：B13
- 做什么：3D 预览（角色尺寸参考、相机距离、动画列表、三角面/贴图内存）。
- 验收：组件测试。

#### B16 音频试听预览 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：S ｜ 前置：B13
- 做什么：音频循环点与实际混音试听。
- 验收：组件测试。

#### B17 特效叠加 / 顿帧预览 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：M ｜ 前置：B08、B13
- 做什么：配方/特效在游戏速度、叠加层与顿帧下的预览。
- 验收：组件测试。

### B5 素材收件箱

#### B18 收件箱数据模型 + 服务端接口
- 状态：[ ] 待做 ｜ 类型：数据模型 ｜ 规模：S ｜ 前置：无
- 做什么：收件箱条目（候选/已批准/使用中/被替换；来源/许可/哈希/确认/拒因）与存储/接口。
- 验收：schema + 接口单测。

#### B19 收件箱 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：M ｜ 前置：B18
- 做什么：收件箱视图（分组、筛选、状态操作、拒因记录）。
- 验收：组件测试。

#### B20 候选→收件箱→采用联动
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：B18
- 做什么：搜索结果/短名单可加入收件箱；采用/拒绝更新状态与原因；对接现有 auto-adopt 与确认流程。
- 验收：集成测试（stub 上游）。

### B6 派生版本与来源血缘

#### B21 派生记录数据模型
- 状态：[ ] 待做 ｜ 类型：数据模型 ｜ 规模：S ｜ 前置：无
- 做什么：派生版本记录（父素材、变换参数、哈希、时间、修改说明），不覆盖原件；schema + 单测。
- 验收：单测。

#### B22 派生变换服务（缩放 / 裁帧 / 调色 / 压缩 / 降采样）
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：B21
- 做什么：服务端实现派生操作并记录血缘；单测。
- 验收：单测（含派生文件哈希与父记录正确）。

#### B23 派生谱系与恢复原版 UI
- 状态：[ ] 待做 ｜ 类型：UI ｜ 规模：S ｜ 前置：B21、B22
- 做什么：查看父素材/修改参数/血缘，支持恢复原版。
- 验收：组件测试。

### B7 项目内一键替换与回退

#### B24 槽位替换流程
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：M ｜ 前置：B02、B18
- 做什么：把槽位的当前素材替换为新候选（保持引用、更新账本与 Credits）。
- 验收：服务测试 + playtest 不破坏运行。

#### B25 一键回退
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B21、B24
- 做什么：把槽位回退到上一版/原版，并同步账本。
- 验收：服务测试。

#### B26 替换 / 回退端到端验证
- 状态：[ ] 待做 ｜ 类型：验证 ｜ 规模：S ｜ 前置：B24、B25
- 做什么：替换/回退后 playtest 通过；清单与 Credits 同步；端到端测试。
- 验收：测试 + 证据。

### B8 完整版发布署名清单

#### B27 发布署名清单生成器
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：无
- 做什么：从账本 + 实际引用生成完整发布署名清单（含派生修改记录、AI origin、许可义务）；单测。
- 验收：单测（含 CC-BY 署名文本完整）。

#### B28 发布前合规检查与对账
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B27
- 做什么：发布前检查（未确认/禁止商用/无法署名的素材阻断或警告；清单与实际文件 SHA/引用对账）。
- 验收：单测（人工删 credits 可报错）。

#### B29 导出集成完整署名清单
- 状态：[ ] 待做 ｜ 类型：功能 ｜ 规模：S ｜ 前置：B27、B28
- 做什么：各导出格式统一使用完整署名清单（与 A01–A07 协作，先确保 zip / cloud_web 升级）。
- 验收：导出测试。

### B9 玩家可读性对照验证

#### B30 可读性自动检查脚本 / 工具
- 状态：[ ] 待做 ｜ 类型：验证 ｜ 规模：M ｜ 前置：无
- 做什么：对照灰盒与修订版截图的可读性检查（危险物可辨、命中无需文字确认、遮挡、加载/性能预算）。
- 验收：脚本/测试 + 样例输出。

#### B31 目标玩家对照测试模板与流程
- 状态：[ ] 待做 ｜ 类型：流程/文档 ｜ 规模：S ｜ 前置：无
- 做什么：5 名目标玩家对照测试的流程、观察项与记录模板/验证表。
- 验收：文档产出。

---

## C 组 · 已知 bug / 既有问题（C01–C08）

### C01 `tests/model-catalog.test.ts` 3 个 Windows EPERM 失败
- 状态：[ ] 待做 ｜ 类型：修复 ｜ 规模：M ｜ 前置：无
- 做什么：复现 3 个 `EPERM: rename '.model-download-*' -> 'model-*'`（`gateway/model-catalog.ts:50` 附近）；定位是否文件句柄/原子写/测试清理问题；修复实现或测试使 Windows 下稳定通过，不放宽断言。
- 验收：`node --experimental-strip-types --test tests/model-catalog.test.ts` 全通过。

### C02 `tests/workflow-layering.test.ts` 过期断言修复
- 状态：[x] 完成（2026-12-23） ｜ 类型：修复 ｜ 规模：S ｜ 前置：无
- 做什么：该测试 `/mraidReady\s*&&\s*mraidViewable/` 断言对已重构的 PlayableShell 文档在 HEAD 上失配；按当前正确文档更新断言或补齐文档，确认不是本次改动引入。
- 验收：`node --experimental-strip-types --test tests/workflow-layering.test.ts` 全通过。
- 结果：文档已改为引用 `PlayableShell`，测试改为加载 `templates/game-kits/arcade-2d/kits/PlayableShell.js` 并在 mock MRAID 容器上执行同一双门控/暂停/恢复生命周期断言，同时校验文档接线与 kit 源码双门控；同测试内被首个失败遮蔽的 `Publish-safe media` 大小写过期断言改为匹配当前 `skills/openmotion-game/SKILL.md` 的 `publish-safe media`。`node --experimental-strip-types --test tests/workflow-layering.test.ts`：22 pass / 0 fail。

### C03 后端 TS 58 个错误：分诊
- 状态：[ ] 待做 ｜ 类型：诊断 ｜ 规模：S ｜ 前置：无
- 做什么：跑 `npx tsc --noEmit -p tsconfig.backend.json`，按文件/根因分类（缺私有 SDK 类型 / 真实类型缺陷 / 可修），产出可分派修复清单。
- 验收：分类清单文档/报告。

### C04 修复可修的后端 TS 错误
- 状态：[ ] 待做 ｜ 类型：修复 ｜ 规模：M ｜ 前置：C03
- 做什么：按 C03 清单修复可修项（如 `design-files.ts`、`super-agent-workspace.ts`、`design-share-source.ts`、`shelf-asset-store.ts` 的 unknown 属性守卫等），与基线对比不新增错误。
- 验收：错误数低于 58（或不可修项有依据说明）。

### C05 cloud TS 37 个错误：分诊 + 修复可修项
- 状态：[ ] 待做 ｜ 类型：修复 ｜ 规模：M ｜ 前置：无
- 做什么：跑 `npm run typecheck:cloud`，分类并修可修项，记录不可修阻塞。
- 验收：错误数下降或有依据说明。

### C06 lint 4 个既有错误修复
- 状态：[x] 完成（2026-12-23） ｜ 类型：修复 ｜ 规模：S ｜ 前置：无
- 做什么：修复 `npm run lint` 的 4 个既有错误（如 `ScenarioWorkspaceCloudGuard.test.tsx` 的 `od/no-api-path-literal` 等）。
- 验收：`npm run lint` 通过（或仅剩有说明的不可修项）。
- 结果：实际 `npm run lint` 在 HEAD 暴露 73 个诊断（除 4 个既有错误外，A25 提交新增 `shared/game-contract.ts` 的 66 个 `no-useless-escape` 与 2 个 `od/no-product-token`、`shared/opendesign-kernel-tools.ts` 的 2 个 `no-useless-escape`）。修复：`ScenarioWorkspaceCloudGuard.test.tsx` 改用 `scenarioClient` 导出的 `SCENARIO_PHASE1_CALL_URL`；`opendesign-kernel-tools.ts` 与 `game-contract.ts` 移除模板/字符串中多余 `\"` 转义；`game-contract.ts` 新增 `GAME_KIT_CATALOG_KEY` 并以 `.oxlintrc.json` 文件级 `allow` 精确批准兼容值 `opengame-kits`（非 disable）；运行 `oxlint --prune-suppressions` 收缩已失效的旧抑制条目。`npm run lint`：0 error / 0 warning；`ScenarioWorkspaceCloudGuard.test.tsx`：1 pass；`prompt-policy-drift` / `3d-dynamic-routing-and-budget-guard` / `workflow-layering` / `game-asset-sourcing-audit`：39 pass / 0 fail。

### C07 cloud 测试套件环境相关失败：分诊
- 状态：[ ] 待做 ｜ 类型：诊断 ｜ 规模：M ｜ 前置：无
- 做什么：跑 cloud 套件，把约 39 个失败分为环境类（缺私有 SDK、Windows 超时、符号链接 EPERM 等）与可修代码类，修可修项并记录阻塞。
- 验收：分诊清单 + 修复结果。

### C08 Git LFS 状态误报修复
- 状态：[x] 完成（2026-12-23） ｜ 类型：修复 ｜ 规模：S ｜ 前置：无
- 做什么：排查 `git status` 中 `templates/games/**` 的 jpg/webp 被标为 modified 的原因（LFS smudge/clean 配置、stat 缓存等），修复或给出明确处理方式；不动真实图片内容。
- 验收：`git status` 干净或说明原因与方案。
- 结果：根因为本地 `.git/config` 的 `filter.lfs.smudge` / `filter.lfs.process` 带 `--skip`，与系统 gitconfig 的标准 `git-lfs` filter 配置冲突（工作区同时存在 pointer 与 31 个已物化实文件）。已用 `git lfs install --local` 将本地 filter 归一化为标准 `smudge -- %f` / `filter-process`；仓库 `.lfsconfig` 已设 `fetchexclude = *`，仍不会自动下载 LFS 对象。未改动任何图片内容；本地 git 配置修复无需提交。验证：`git status --short` 连续 4 次 0 行，`touch` 已物化/pointer 样本后仍 0 行；样本 `git hash-object`（clean）与 HEAD blob 一致；`git lfs ls-files` 正常（1221 项）。

---

## D 组 · 其它待办 / 待 owner 决定（D01–D04）

### D01 owner 决策：游戏素材方式
- 状态：[B] 待 owner 决定 ｜ 类型：决策 ｜ 规模：S ｜ 前置：无
- 内容：决定游戏素材方式——登录 OpenDesign / 配模型生成 vs 内置 CC0 / 程序化 vs 走新的免费外部素材优先流程。

### D02 owner 决策：首个实际开发的游戏项目
- 状态：[B] 待 owner 决定 ｜ 类型：决策 ｜ 规模：S ｜ 前置：无
- 内容：决定首个实际开发的游戏（类型、题材、美术方向、范围/平台）。

### D03 制作首个最小可玩版本（垂直切片）
- 状态：[ ] 待做（等 D01/D02） ｜ 类型：功能 ｜ 规模：M ｜ 前置：D01、D02
- 做什么：用选定的素材方式在本地完成一个最小可玩版本（覆盖核心动作、胜负/重开）。
- 验收：本地可玩 + validate/playtest 通过。

### D04 首个游戏验证与发布
- 状态：[ ] 待做（等 D03） ｜ 类型：验证 ｜ 规模：S ｜ 前置：D03
- 做什么：完成验证（validate/playtest/可读性）与导出/公开分享（按 owner 要求）。
- 验收：验证记录 + 导出/分享产物。

---

## 建议执行顺序

1. **先验证 MVP 真实效果**：A24（真实简报端到端冒烟）。
2. **低风险、互相独立，可并行**：C02、C06、C08、A01–A06、A07、A08、A09、A10、A17、A18。
3. **只出方案/调研（不写代码，可先安排）**：A12、A14、A15、A16、A19、A22；C03。
4. **阶段四地基（数据模型，独立）**：B01、B08、B13、B18、B21、B27。
5. **依赖以上结果的任务**：A13、A20、A21、A23、B02–B07、B09–B12、B14–B17、B19–B20、B22–B26、B28–B29、B30–B31、C04、C05、C07、A11（需环境）。
6. **待 owner 决定后执行**：D01 → D02 → D03 → D04。

---

## 新增待办（A24 发现）

### A25 内置 Agent 真实会话跳过免费外部素材检索
- 状态：[x] 已完成（2026-12-23） ｜ 类型：修复 ｜ 规模：S ｜ 前置：无
- 做什么：真实简报「像素风平台跳跃，要有主角、敌人和草地贴图」在本地 Studio 内置 agent（claude/local）会话中，agent 读完 `game/start` 后直接创建项目并用 `opendesign_file_write` 写程序化 Canvas 美术（art.js/levels.js/audio.js），全程未调用 `opendesign_catalog(kind="models_2d"|"models_3d"|"textures", action="search")`，也未生成 `asset-credits.json`。强化 Game Studio 会话的系统提示/工具顺序约束（用户未明确要求纯代码/程序化/自有素材时，首个素材动作必须是免费外部 catalog 搜索，并记录 art contract 与搜索依据），或增加服务端/会话可审计检查与提示词漂移测试。
- 结果：根因是直连 Studio 会话路径只带精简 Super Agent 系统提示，未明确“首个素材动作”硬顺序，`gameAssetInstructions` 也以决策链而非强制门开头。已新增 `gameAssetSourcingGateInstruction`/`gameAssetSourcingPromptGateInstruction`（`shared/game-contract.ts`），接入 `gateway/super-agent.ts` 两个系统提示与 `studio/src/motion/game/gameSuperAgent.ts` 隐藏指令，并同步 `game/start.md`、`skills-v2/game/SKILL.md`、`skills/openmotion-game/SKILL.md`、sourcing 参考、`mcpCapabilities.ts` 及 `opendesign_catalog`/`opendesign_file_write` 工具描述；新增 `shared/game-asset-sourcing.ts` 与 `asset-sourcing.json` 记录约定，`opendesign_verify(verifier="validate")` 在程序化美术缺记录/记录无效时给出非阻塞警告，保留用户明确要求纯代码/程序化的 `skip.requestedByUser` 跳过路径。新增 `tests/game-asset-sourcing-audit.test.ts` 并扩展 `tests/prompt-policy-drift.test.ts`；`npm run check`、studio typecheck 通过。真实 Studio 新会话复跑同一简报（chat `fff3b748-dfa8-4423-8b37-108e629b31da`，game `d76d04bc-892a-4220-91f2-87fd428bdf9c`）：第 2 个工具即 `opendesign_catalog(kind="models_2d", action="search")`，随后 `textures` 搜索，首次 `opendesign_file_write` 先写 `asset-sourcing.json`（含 6 行 art contract、搜索查询/候选/跳过依据），最终会话 `idle` 并交付《苔原小骑士 Mossbound Knight》；证据见 `C:/Users/noah/AppData/Local/Temp/opengame-a25-20261222/`。
- 验收：真实简报的内置 Agent 会话首个素材动作是免费 catalog 搜索（或保留用户明确要求纯代码/程序化的跳过依据）；测试覆盖提示词与工具顺序。

### A26 Playtest 对无壳单机 Canvas 游戏误报不适用断言
- 状态：[ ] 待做 ｜ 类型：修复 ｜ 规模：S ｜ 前置：无
- 做什么：最小单文件 Canvas 游戏通过 `opendesign_verify(verifier="playtest")` 时，`consoleErrors=[]`、`failedRequests=[]`、画面与输入状态均正常，但仍报告 `playerCount`、`phase`、`scriptedMovement` 失败（`Missing selfId or authoritative coordinates`）且 `autoStartTimedOut=true`。按游戏形态跳过不适用的多人/phase 断言，或读取 `window.__omGame.getState()` 权威状态并给出明确 passed 结论，避免把正常单机游戏误报为失败。
- 验收：无壳单机 Canvas 游戏的 playtest 只报告适用断言并给出明确结果；保留多客户端游戏现有断言。

### A27 内置 Agent 无法读取工作区游戏文件与 playtest 截图
- 状态：[ ] 待做 ｜ 类型：修复 ｜ 规模：S ｜ 前置：无
- 做什么：真实 Studio 会话中，内置 agent 对 `workspace/games/<id>/game.js` 和 playtest contact sheet PNG 发起原生 Read/Grep 时被权限拦截（"requested permissions ... but you haven't granted it yet"），只能回退到 MCP 工具并额外执行 playtest 截图。为本地内置 agent 会话授予工作区游戏目录/诊断截图读取权限，或在工具层提供 MCP 图片读取路径。
- 验收：本地会话中 agent 可直接读取游戏源文件与 playtest 截图，不再出现权限拒绝重试。
