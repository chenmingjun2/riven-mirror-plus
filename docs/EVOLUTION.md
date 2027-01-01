# Riven Mirror 演进方向

> 定位：**轻量级、高性能、精确、高易用性的配卡计算引擎**  
> 调研对象：`../wfsim`（只读）与本仓库；调研时间：2026-12-31。  
> 本文是团队五个专题调研的综合结论，不是对外承诺；具体排期应由后续迭代确认。

## 0. 结论先行

**演进方向：从“功能覆盖很广的配卡计算器”，升级为“可信、可解释、可携带的轻量配卡决策引擎”。**

wfsim 真正值得学习的不是 Rust、逐帧战斗模拟或庞大的平台，而是四件事：

1. **一个事实只有一个权威源，且所有使用方走同一条求值路径。**
2. **哪些条件生效、生效多少，是显式输入，不是藏在对象里的开关。**
3. **精确性靠“来源 → 可执行断言 → 已知缺口”的闭环，而不是靠更多功能。**
4. **分享、保存、复算和排名使用同一份可携带的构建/结果契约。**

因此，接下来的主线不是继续加机制，也不是重写成 wfsim，而是：

> **先让现有引擎“可证明地对”，再让它“可解释地快”，最后让结果“可携带地用”。**

### 三条战略押注

| 押注 | 要解决的问题 | 不做什么 |
| --- | --- | --- |
| **可信度第一** | “精确”目前更多是内部自洽，缺少外部证据和已知边界 | 不追求逐发、逐帧复现真实战斗 |
| **单一引擎契约** | 状态、计算、试算、分享码和 UI 仍在同一个类及多个入口中 | 不做一次性大重写，用适配层增量迁移 |
| **可携带的配置与结果** | 链接/分享/导入导出/复算缺少统一、可验证的协议 | 不做账号、云同步、榜单等平台能力 |

---

## 1. 先把两个项目划清边界

### 1.1 wfsim 是什么

本次只读统计：wfsim `engine/` 有 457 个 `.rs`、约 18 万行，`data/` 有约 5274 个 YAML，`docs/measurements/` 有 133 篇测量记录，`#[test]` 约 2136 处。它的目标是：

> 给定“武器 + MOD + 目标 + 战斗场景”，物理复现真实战斗，再反向求解最优配卡。

证据：wfsim 的设计原则是“正确性 > 性能 > 便利”“模拟，而不是公式”，并要求“每条规则都有来源”“没有测量对照不算正确”（[CORE.md](../../wfsim/docs/CORE.md#L24-L52)）。其引擎按 `rules → model → data → build → fight → board` 单向分层，且用脚本强制禁止向上依赖（[CORE.md](../../wfsim/docs/CORE.md#L132-L185)、[check_engine_layers.mjs](../../wfsim/scripts/check_engine_layers.mjs#L1-L29)）。

### 1.2 我们不是它的缩小版

| 维度 | wfsim | Riven Mirror |
| --- | --- | --- |
| 核心问题 | 一场战斗实际会发生什么 | 一套配装在一组明确假设下值多少、哪套更好 |
| 计算形态 | 逐发、逐事件、可重放的确定性模拟 + 蒙特卡洛搜索 | 解析期望值 + 批量试算 + 自动填充/局部搜索 |
| 工程形态 | Rust workspace + WASM + Web API + 多个平台服务 | Vue 3 + TypeScript + PWA/Electron；本地优先 |
| 结论的“精确” | 对照游戏内测量，逐项还原舍入与事件顺序 | 在与游戏一致的模型下给出可核对结果；近似和未知必须显式 |
| 主要规模来源 | 长尾武器/形态/互动、时间线、空间几何、优化器 | 配装覆盖、MOD/赋能/灵化规则、交互体验 |

**结论：不在“模拟真实战斗”这个维度竞争。** wfsim 的 240Hz 时间线、弹道/编队/几何、蒙特卡洛/车队、榜单、MCP/机器人等，是为其产品目标服务的；复制这些会直接摧毁我们的轻量优势。

### 1.3 我们已有的强项

这些不是需要“补齐”的短板，而是应该保留并放大的资产：

- **领域覆盖完整**：`ModBuild` 及枪/近战/战甲/同伴/增幅器/组合枪/Zaw 子类；枪和近战分别有多种玩家语义的对比指标（[gunmodbuild.ts:20-28](../src/warframe/gunmodbuild.ts#L20-L28)、[meleemodbuild.ts:12-20](../src/warframe/meleemodbuild.ts#L12-L20)）。
- **搜索内核已解耦**：`engine/search.ts` 只处理“候选 + 评分函数”，包含状态缓存、评估预算、多起点和确定性平局规则（[search.ts:1-6](../src/warframe/engine/search.ts#L1-L6)、[search.ts:52-188](../src/warframe/engine/search.ts#L52-L188)）。
- **已有类型化 + 可解释样板**：`CardRuleMeta` 已能表达来源、建模状态和说明（[artifact.ts:18-29](../src/warframe/codex/artifact.ts#L18-L29)）；Amp resolver 会返回贡献分解，并支持条件策略（[ampEffects.ts:3-19](../src/warframe/engine/ampEffects.ts#L3-L19)）。这是最值得推广的模式。
- **数据管线真实可用**：官方 Wiki 结构化模块、DE Public Export、灰机词典，以及 wfsim 的赋能/灵化数据补充（[fetch.ts:36-65](../data/src/fetch.ts#L36-L65)、[fetch.ts:471-488](../data/src/fetch.ts#L471-L488)）；当前说明见 [data/README.md:84-134](../data/README.md#L84-L134)。
- **本地优先与多端**：PWA 离线、Electron 本地运行、IndexedDB 配装库；无账号依赖，这是继续坚持的产品优势。
- **测试基线可用**：当前 25 个测试文件、145 个用例通过；近期已把试算、赋能收益、灵化收益等做成批处理并覆盖了一致性测试。

---

## 2. 应该吸收的六条原则

### 2.1 一个求值路径，而不是多条“看起来一样”的路径

**wfsim 事实**：build 解析 → fight → record 是唯一路径；优化器只调用模拟器，不另写伤害公式；排名行携带完整的 replay 请求，最终轮就是模拟器自身的结果（[OPTIMIZER.md](../../wfsim/docs/OPTIMIZER.md#L191-L209)、[OPTIMIZER.md](../../wfsim/docs/OPTIMIZER.md#L245-L267)、[CORE.md](../../wfsim/docs/CORE.md#L195-L203)）。

**Riven Mirror 现状**：核心计算集中在 `ModBuild` 类；面板、收益、自动填充、搜索、分享码、UI 都直接依赖同一对象。我们已经把 `testMod/testMods/testArcane/testArcanes/testIncarnon/testIncarnonOptions` 做成批量入口，并加入结果一致性测试，但仍靠调用方自觉使用；`fastMode`、批量模式、缓存命中和完整计算之间也需要持续的等价性证明。

**应采取的做法**：

- 所有消费者只通过一个 `evaluate(spec, context)` 语义接口拿到结果；`ModBuild` 暂时作为适配器保留，不让外部继续增加新的计算入口。
- 面板、单卡收益、批量收益、自动填充、分享预览、未来的解释视图和导出全部消费同一个结果结构。
- `fast` / `batch` / 缓存命中不是另一套公式，只是同一求值的优化路径；必须用同一组 fixture 证明结果一致。
- 性能优化不得改变 "答案"；如果某次优化需要改变模型，应作为规则变更单独立项，并更新证据。

### 2.2 把“配装”和“计算条件”分开，并让假设显式

**wfsim 事实**：build 只产生面板；目标、时间、编队、Tenno 条件进入 Arena/Fight；条件加成用 `StackPolicy` 显式选择（满层/配置/模拟涌现）（[CORE.md](../../wfsim/docs/CORE.md#L132-L175)、[resolve.rs](../../wfsim/engine/src/build/loadout/resolve.rs#L22-L40)、[OPTIMIZER.md](../../wfsim/docs/OPTIMIZER.md#L76-L100)）。

**Riven Mirror 现状**：`target`、`headShotChance`、`compareMode`、`allowElementTypes`、`viralStacks/coldStacks`、`galvanizedStacks`、`calcCondiOver` 等既是配装对象的状态，也是 UI 选项；`isValidMod` 甚至用 `i18n.locale` 判断某张 MOD 是否合法（[gunmodbuild.ts:622-628](../src/warframe/gunmodbuild.ts#L622-L628)）。这会让“同一套卡，换语言/换入口后数值或合法性不同”，也会让搜索、比较、分享和测试难以定义基准。

**应采取的做法**：

- 定义两份稳定输入：
  - `BuildSpec`：武器、形态、槽位顺序、卡与等级、紫卡、赋能、灵化、架势、Exilus、元素来源等“装了什么”。
  - `EvalContext`：目标/等级/护甲、爆头假设、层数与条件策略、对比模式等“在什么条件下算”。
- 条件策略先支持两态：`assumedMax`（面板上限/搜索默认）与 `configured`（用户显式层数/开关）；不引入需要时间线的 `emergent`，除非未来真的做战斗模拟。
- 将语言/服务器地区从数值规则中移出。国服专属 MOD 应表现为显式数据能力或规则上下文，而不是 UI locale 的副作用。
- `EvalResult` 必须带 `assumptions`、`warnings`、`engineVersion`，必要时带 `dataVersion`；用户看到的每个关键数字都能说明依赖了哪些假设。

### 2.3 精确性是一条证据链，不是一堆断言

**wfsim 事实**：来源优先级是“游戏内测量 > Wiki > DE Public Export”；字段级还有更细的权威表；每条规则在代码里写来源，关键机制有测量编号/测试；明确的缺口进入 `UNMODELLED.md`（[CORE.md](../../wfsim/docs/CORE.md#L37-L44)、[DATA_SOURCES.md](../../wfsim/docs/DATA_SOURCES.md#L21-L72)、[MEASUREMENTS.md](../../wfsim/docs/MEASUREMENTS.md#L73-L109)、[UNMODELLED.md](../../wfsim/docs/UNMODELLED.md)）。

**Riven Mirror 现状**：当前测试很有价值，但多数是数据形状、内部自洽、缓存/重算一致、公式推导；直接引用外部事实的测试只有一部分，且没有统一的测量/差异台账。`CardRuleMeta` 只在 Amp/文物等新子系统使用；普通 MOD、武器被动、核心公式的 `case` 分支和多数数值仍是实现中心。

**应采取的做法**：

- 建一个**小而完整**的真值语料：首期 10–20 个代表性场景，覆盖枪/近战/赋能/灵化/目标减伤等；每条记录输入、期望值、来源（游戏内测量/Wiki/DE 导出）、容差、日期或版本。不要一开始复制 133 份文档。
- 每个核心规则至少满足一个可执行断言；如果它来自 Wiki/实测，测试里能追到来源；如果只是实现约定，就明确标注。
- 维护 `docs/RULES.md`（来源优先级、字段权威）与 `docs/UNMODELLED.md`（已知未建模/近似项及偏差方向）；这比把“未建模”散落在注释和 UI 文案里更可靠。
- 复用 `CardRuleMeta` 和 Amp 的贡献分解模式；先覆盖“会改变玩家结论”的机制，不要求每个普通 MOD 都补 URL。
- 不把“测试数量”当成正确性指标；关键是外部期望值、反例和缺口是否可见。

### 2.4 构建与结果要有可携带、可验证的契约

**wfsim 事实**：分享链接只携带 build 和内联紫卡，不携带 fight/测量；打开是只读预览，保存为副本才写入用户数据；保存项可以整体导出、导入时永不覆盖；结果记录绑定 build、fight、engine 和请求，输入变化后明确标记不再 fresh（[UI.md](../../wfsim/docs/UI.md#L754-L792)、[UI.md](../../wfsim/docs/UI.md#L452-L465)、[UI.md](../../wfsim/docs/UI.md#L1360-L1392)）。

**Riven Mirror 现状**：`miniCode` 已经是事实上的配置契约，配装库也以它作为唯一配置来源（[library.ts:25-41](../src/service/library.ts#L25-L41)），并有多处往返测试；但它目前是分散在子类中的位置化编码，解析集中在一个大 setter 里，格式没有显式版本，未知内容可能被静默忽略，畸形输入可能抛异常，且 UI 只 `console.error`（[modbuild.ts:500-670](../src/warframe/modbuild.ts#L500-L670)、[BaseBuildEditor.ts:203-211](../src/views/build/BaseBuildEditor.ts#L203-L211)）。目前编辑器/库只复制 URL；`BuildShare.vue` 为空壳，没有“复制为文本”或本地 JSON 备份。

**应采取的做法**：

- 把编解码变成独立、无副作用的 `codec`：`decode(code) -> { ok, spec?, error?, warnings[] }`；先校验、后提交；旧链接永久可读；新格式带版本；未知 MOD/赋能列出并提示，而不是静默消失。
- `BuildSpec` 作为内部/外部统一模型；`miniCode` 作为紧凑传输，不是所有业务逻辑的分支入口。第一版可以保留现有 `miniCode` 的语义，只加壳层和版本。
- 分享链接只改变“收件人打开的这套 build”；不改全局敌人/设置。若携带计算条件，应作为显式可命名的 profile，并让收件人看见；不要把评估上下文伪装成配装身份。
- 打开分享先进入预览/草稿，不覆盖现有配装；保存为副本必须显式；再补本地 JSON 导出/导入（不覆盖、冲突变副本、版本过新拒绝）。
- 结果快照按需生成，用于复制文本/导出/对比，包含 `build + context + engineVersion + dataVersion + assumptions`；实时面板仍可实时重算，不必为了“记录”制造陈旧数字。

### 2.5 性能必须“先测、保答案、再优化”

**wfsim 事实**：性能文档要求把请求解析、build 解析、战斗、JSON、传输分层测量；优化必须保留完整输出/顺序/数值语义；搜索准确性用穷举参考评分（[PERFORMANCE.md](../../wfsim/docs/PERFORMANCE.md#L8-L18)、[PERFORMANCE.md](../../wfsim/docs/PERFORMANCE.md#L62-L78)、[OPTIMIZER.md](../../wfsim/docs/OPTIMIZER.md#L269-L339)）。

**Riven Mirror 现状**：最近的优化已经把 `cloneForCalc(true)`、8 张已装 MOD 收益、13 个赋能、全部灵化词条压到个位数毫秒量级；团队本次还测得 `fill(8,0)` 约 0.09–0.50 秒、而 `testMods` 仅约 2.5–3.9 毫秒。也就是说：

- **单卡试算已经快，继续微优化的边际收益低。**
- **真正的性能和体验瓶颈在自动填充/推荐搜索（同步主线程）与 UI 渲染，不在基础公式。**
- 自动填充目前同步执行（[BaseBuildEditor.ts:532-547](../src/views/build/BaseBuildEditor.ts#L532-L547)），`findBestRiven` 还会对多个候选再次跑完整 `fill`，且尚未提供 UI 入口；重操作上 UI 前必须先做性能治理。

**应采取的做法**：

- 固定一组代表性配装与评估数，做一个轻量基准脚本/测试，记录 `evaluations`、P50/P95 和答案；不要求一开始做严格硬件基线。
- 把 `fill / fillEmpty / findBestRiven` 及批量收益迁入 Worker，支持取消、过期任务丢弃和主线程降级；同步 API 保留给小预算/兼容路径。
- 优化缓存键时使用规范化构建身份：元素相关卡的顺序必须保留，非位置敏感卡可排序，但 `locked`、riven 形状、上下文、fast/batch 模式必须进入 key。
- 搜索结果要报告评估数与是否被预算截断；小规模 fixture 用穷举参考证明搜索没有悄悄丢答案。
- 继续优化的方向是减少重复克隆/重复 `calcMods`、按类别保留候选多样性、预算共享；**不引入蒙特卡洛、WASM、GPU、车队**。

### 2.6 单向分层，但只用适合我们的三层

**wfsim 事实**：分层靠脚本强制，不靠约定；底层不依赖上层（[CORE.md](../../wfsim/docs/CORE.md#L132-L185)、[check_engine_layers.mjs](../../wfsim/scripts/check_engine_layers.mjs#L1-L29)）。

**Riven Mirror 应采用的最小版本**：

```text
app/        Vue 组件、路由、Vuex、IndexedDB、分享 UI
  ↓
domain/     BuildSpec / EvalContext / 数据目录 / 适配器 / codec
  ↓
core/       纯公式：元素、暴击、状态、减伤、容量、搜索评分
```

- `core` 不 import Vue/store/i18n/浏览器全局，不读 `localStorage`；可以直接在 Bun/Node/Worker 运行。
- `engine/search.ts`、`engine/mitigation.ts`、`engine/capacity.ts` 已经是这个方向；后续把 `ModBuild` 中的纯规则逐步下沉，而不是一次性搬空。
- 用一个小脚本或测试检查依赖方向；禁止 `core` 反向依赖 `app/domain`。如果条件不成熟，先以“新文件必须遵守、旧文件登记例外”的方式增量收敛。

> **许可边界**：wfsim 是 AGPL-3.0-or-later，本仓库是 MIT。只吸收可独立重写的设计思想和公开事实数据；不要把 wfsim 的源码或大段文档直接复制进本仓库。现有数据管线对 wfsim 数据的引用，继续遵循既有署名/许可和数据处理方式。

---

## 3. 明确不照搬的部分

| 不照搬 | 原因 | 我们对应的边界 |
| --- | --- | --- |
| 240Hz 逐事件战斗、弹道/编队/3D 几何 | wfsim 的核心产品是“模拟战斗”；复制它等于换赛道 | 保持解析期望值/面板/词条分析；如做曲线，作为独立实验功能 |
| Rust/WASM/多 crate 重写 | 当前瓶颈是自动搜索同步与 UI，不是 JS 算不动 | 保持 TS + Vite + PWA/Electron；需要时用 Worker 和批处理 |
| 蒙特卡洛、ranking 统计、浏览器车队 | 建立在随机样本和巨大搜索空间上；我们的评分是确定解析值 | 保持确定性评估；用穷举参考 + 答案/成本基线保护搜索 |
| 公开榜单、账号/云同步、志愿计算、MCP/A2A、机器人 | 需要后端、审核、限额、运维和长期平台投入 | 核心层只做本地优先的配置、计算、解释、携带；平台能力后置 |
| 5,274 个 YAML 迁移、133 个测量文档、全套 CI 编排 | 是 wfsim 规模与历史的产物，不是正确性的必要条件 | 保留现有 protobuf/JSON 数据管线；用一页规则 + 少量真值语料 + 必要检查 |
| f32/量化/客户端地址级对齐 | 对逐项复现游戏舍入有意义，但成本高且随版本变化 | 先定义结果精度契约与容差；不做全面位数模拟 |
| “全部数据驱动” | wfsim 的长尾机制仍需要大量专属代码；抽象膨胀会拖慢演进 | 通用机制数据化，长尾保留小而清晰的规则分支，优先类型化 effect |
| 复制 UI/平台基础设施 | wfsim 有 9,000+ 个站点产物和大量平台页面 | 只借用户体验原则：预览、可导出、错误可解释、中文输入一等公民 |

---

## 4. 当前差距与优先级

按“用户价值 × 错误风险”排序，而不是按代码量排序：

| 优先级 | 差距 | 现状证据 | 为什么重要 |
| ---: | --- | --- | --- |
| P0 | 没有外部真值校准闭环 | 25 个测试文件以自洽/特征测试为主；只有少数直接引用 Wiki/视频结果；没有测量记录和差异台账 | 没有外部证据，“精确”不可证明，公式回归难以发现 |
| P0 | CI 不跑测试/类型检查 | CircleCI 仍使用 Node 14/yarn，只执行 `yarn build`（[.circleci/config.yml:7-38](../.circleci/config.yml#L7-L38)）；仓库无 GitHub workflow | 错误可以无感合并，文档与命令也容易漂移 |
| P0 | 数据没有版本/新鲜度与缓存失效 | `WeaponDatabase.loadDataOnline` 使用固定 localStorage key，没有 hash/日期（[weapon.ts:547-562](../src/warframe/codex/weapon.ts#L547-L562)）；`data/dist` 没有 manifest | 版本更新后可能静默使用旧数据，用户无法判断数字的时效 |
| P1 | 引擎上下文与语言耦合 | target/层数/对比模式/限额等挂在 build 上；`isValidMod` 用 `i18n.locale` 判断 MOD 合法性（[gunmodbuild.ts:622-628](../src/warframe/gunmodbuild.ts#L622-L628)） | 同一配装换入口/语言可能得到不同合法性或数值；难做 Worker/API/对比复现 |
| P1 | 试算/搜索入口多，完整等价性未矩阵化 | 类上有 getter、`fastMode`、批量 API、试算缓存；近期批量优化增加了入口数量 | 优化容易制造“面板与搜索口径不同”的静默偏差 |
| P1 | 自动搜索同步执行 | `fill/fillEmpty` 同步，`fill(8,0)` 实测约 0.1–0.5 秒；Worker 只有 7 行演示代码，没有被使用 | 低端设备和紫卡推荐会出现明显卡顿，违背“高性能/高易用” |
| P1 | 分享码解析缺少健壮契约 | 单个大 setter；畸形输入可能抛异常或静默为空；编辑器只 `console.error`；旧格式测试覆盖面有限 | 链接是重要入口，失败会直接表现为“打不开/配置丢了” |
| P1 | 结果不可解释 | UI 主要显示标量 + `PropDiff`；没有枪/近战 DPS 的组成分解，也没有“为什么推荐这张卡” | 用户无法核对、无法信任，也难定位公式回归 |
| P2 | 计算结果不可携带 | 没有 JSON 导出/导入和“复制为文本”；`BuildShare.vue` 为空壳；分享入口主要集中在配装库 | 换设备/清缓存可能丢配置，也不便引用到攻略和讨论中 |
| P2 | 数据/内容扩展成本高 | `mod.data.ts` 大表、`applyProp` 大量 case、手工数据与生成 JSON 双轨；`artifact.ts` 的类型化样板尚未推广 | 新内容易漏，来源和建模状态难统一 |
| P2 | 品牌/文档与现状错位 | README 仍称 ALPHA/OCR/最佳紫卡/多方案；`api.riven.im` 失败路径无处理；存在 0 字节组件/演示 Worker/未引用服务 | 用户按文档找不到功能，增加维护和信任成本 |
| P2 | i18n 缺口 | 本次扫描发现英文至少缺 15 个真实 UI key、中文缺 4 个；部分 locale 会影响引擎判断 | 英文界面出现 raw key、切换语言残留旧名称 |

---

## 5. 目标架构

### 5.1 三层结构

```text
┌──────────────────────────────────────────────────────────────┐
│ app/    Vue 组件 / 路由 / Vuex / IndexedDB / 分享与导出 UI       │
├──────────────────────────────────────────────────────────────┤
│ domain/ BuildSpec / EvalContext / EvalResult / codec / loader   │
│         数据目录、适配器、试算缓存、搜索策略、结果序列化           │
├──────────────────────────────────────────────────────────────┤
│ core/   元素合并 / 暴击 / 状态 / 减伤 / 容量 / 纯规则与评分函数    │
└──────────────────────────────────────────────────────────────┘
```

**约束**：

- 依赖只能向下；`core` 不知道 UI、i18n、浏览器存储和具体武器名。
- 数据值与规则分离：卡片数值、来源、建模状态来自数据；算法和叠加规则在 `core/domain`。
- 同一功能的 codec、公式、结果序列化、i18n 词表各只有一个实现。

### 5.2 目标求值契约

```ts
interface BuildSpec {
  // 装了什么
  weapon: string;
  mods: ModSpec[];
  riven?: RivenSpec;
  arcanes?: ArcaneSpec[];
  incarnon?: Record<number, string>;
  exilus?: ModSpec;
  stance?: ModSpec;
  // 形态、槽位顺序等会影响结果的字段
  mode?: string;
  progenitor?: { element: string; percent: number };
  weaponEffectActive?: boolean;
}

interface EvalContext {
  // 在什么条件下算
  target?: TargetSpec;
  headShotChance?: number;
  stackPolicy: "assumedMax" | "configured";
  selectedBuffs?: BuffSpec[];
  compareMode: string;
}

interface EvalResult {
  metrics: Record<string, number>;
  assumptions: Assumption[];
  warnings: Warning[];
  engineVersion: string;
  dataVersion?: string;
  breakdown?: Breakdown; // 可选、按需生成
}

function evaluate(spec: BuildSpec, context: EvalContext): EvalResult;
```

第一版不要求把全部字段一次性迁完：让 `ModBuild` 继续存在，由 `domain` 适配器把 `BuildSpec` 装成 `ModBuild`，再把结果转成 `EvalResult`。外部新代码只依赖 `evaluate`，旧代码逐步内收。这样既得到契约边界，又避免高风险大爆炸式重构。

### 5.3 四条不可违反的规则

1. **只有一条计算语义**：面板、收益、搜索、分享预览、导出、对比必须调用同一个求值路径。
2. **假设必须能被看见**：任何条件加成、层数、爆头、目标、对比模式都在 `EvalContext` 和 `EvalResult.assumptions` 中；默认值也要说明。
3. **优化不得改变答案**：缓存、批处理、Worker、快/慢模式只在有等价性测试保护时上线。
4. **未知必须显式**：未建模、近似、数据缺失区别标记，不能用 0 或空白冒充计算结果。

---

## 6. 三阶段路线图

### P0：可信底座（先做，构建“能失败”的质量门）

**目标**：让“精确”从口号变成可检查的事实；让回归能被 CI 拦住。

1. **最小 CI**：GitHub Actions 跑 `bun install` → `bun run type-check` → `bun test` → `bun run build`，PR 必过；更新或删除旧的 CircleCI。同步修掉 AGENTS/README 中失效的命令与路径。
2. **证据台账与真值样例 1.0**：建立 `docs/EVIDENCE.md`/`docs/RULES.md` 和 10–20 个 golden 场景；覆盖护甲/病毒层数、暴击层级、元素组合、一个枪 DPS、一个近战场景、一个赋能条件。每条写来源、输入、期望、容差、日期/版本。
3. **数据 manifest**：数据构建产出 `data/dist/manifest.json`（数据源、版本/日期、记录数、hash、告警）；武器/数据缓存带 hash；设置或信息页显示数据版本。
4. **分享 codec 最小加固**：先固定当前合法格式与旧链接 fixtures；解析先校验后提交；错误返回原因和 warnings；用户可见错误；畸形输入不崩溃、不静默清空。
5. **修文档/清理死承诺**：i18n 缺键补齐；明确 README/AGENTS 的当前能力；处理空壳组件、未引用服务、失效 API 的失败提示。

**验收标准（建议）**：

- CI 在 PR 上稳定通过；类型检查/测试/构建不能被跳过。
- 至少 10 个可由外部来源解释的 golden 场景；每条都绑定自动断言。
- 数据版本可见；缓存 hash 不匹配时自动失效并提示。
- 分享 codec 有 ≥20 个 fixture（历史、增强、非法、超长、缺失载荷），非法输入 0 崩溃、旧链接 100% 可读。
- 英文/简中 UI 的已扫描字面量 key 缺失为 0。

### P1：引擎契约与性能路径（再做，让内核稳定、快且可证明）

**目标**：把“对象上的很多方法”收敛成“一个求值契约”；把重计算搬离主线程。

1. **`BuildSpec` / `EvalContext` / `EvalResult` 薄适配层**：先覆盖枪械主路径，再补近战/赋能/Amp；保留 `ModBuild` 兼容层，禁止新增旁路公式。
2. **条件策略统一**：把赋能层数、条件 MOD、武器被动里的假设统一成 `assumedMax` / `configured`；从规则判断中移除 `i18n.locale` 影响，国服/地区规则变成显式数据/上下文。
3. **等价性矩阵**：全量/快速、单张/批量、缓存/重算、不同入口（面板/收益/搜索/分享预览）对同一 fixture 给出同一结果；单元测试 + 一个小的属性式抽样。
4. **自动搜索 Worker 化**：`fill/fillEmpty/findBestRiven` 及批量收益进入 Worker；可取消、丢弃过期结果、限制预算；同步 API 保留兼容。加入评估次数/是否截断的调试信息。
5. **性能基线**：固定武器/配装测量 `fill`、`findBestRiven`、单卡/批量收益；记录评估数与 P50/P95；答案变化必须显式解释。
6. **缓存与搜索策略**：规范化求值 key；共享跨起点预算；保留候选类别多样性；只做确定性算法，不引入蒙特卡洛。

**验收标准（建议）**：

- 新的 `evaluate` 契约在 Bun 中可在无 `window`/i18n 依赖的情况下计算核心用例。
- 等价性矩阵覆盖全部主要武器类，0 个结果偏差；任何 `fast/batch` 改动都能被该矩阵拦住。
- 自动配卡/推荐不在主线程执行；20 次 trace 中没有 ≥50ms 的自动搜索长任务；参考设备目标 `fill` P50 ≤100ms、P95 ≤200ms（需按设备实测再定）。
- 搜索返回 `evaluations`、`cut`（是否命中预算）；小规模候选池与穷举参考一致。

### P2：可解释、可携带与内容规模化（最后做，把引擎价值交付给用户）

**目标**：用户能看懂数字、带走配置、比较方案，内容团队能低风险更新。

1. **枪械 DPS 计算明细**：输出基础伤害 → 基础伤害桶 → 元素 → 暴击 → 派系 → 触发/DoT → 独立乘区的分层贡献；分解必须能复算回总值。UI 做“查看计算明细”，再逐步推广到近战/赋能。
2. **统一的分享与导出**：独立 codec + 版本化 `BuildSpec` JSON；复制链接/复制文本/local JSON 导出导入；分享进入只读预览，不覆盖本地；结果快照带假设、引擎/数据版本。
3. **双方案对比**：复用 `PropDiff` 与 `modValue`，显示最终指标差、每项面板差和关键卡收益；结果与单配计算一致。
4. **推广类型化 effect**：沿用 `artifact.ts`/`ampEffects.ts` 的模式，先选 1–2 个高频/易错子系统（例如武器被动、灵化或条件赋能），不要求迁移所有 `mod.data.ts`；长尾规则保留清晰分支。
5. **内容闭环**：数据 manifest diff、新武器 smoke（选择器可见 → 可配卡 → 自动填充 → 分享码往返）、i18n 自动同步；数据优先级与 `UNMODELLED` 看板。
6. **可选入口**：若需求明确，再做紫卡推荐 UI、无浏览器计算入口或静态只读 API；不做账号/榜单/MCP/机器人。

**验收标准（建议）**：

- 计算明细与 `compareDamage` 在抽样配装上相对误差 <1e-6；用户能在 30 秒内理解“为什么更高”。
- 导出/导入往返保持 code/settings 100%；旧 codec fixtures 100% 可读；导入不覆盖既有配装。
- 新内容发布 ≤1 个工作日，并有自动 smoke；旧链接/旧本地库不回归。
- 引入新职责时运行时不增加云端依赖；bundle/构建时间有预算，拒绝无必要的平台化。

---

## 7. 统一指标

| 维度 | 当前基线 | 演进目标 |
| --- | --- | --- |
| 轻量 | TS + Vite + PWA/Electron，无后端；25 测试文件、145 用例 | 保持零后端、离线可用；不引入 Rust/WASM/账号/云同步；新增依赖和 bundle 有预算 |
| 精确 | 多为内部自洽；外部来源与已知边界未集中 | 10–20 条真值 golden；核心机制有来源断言；未建模/近似显式可见 |
| 性能 | `testMods` 毫秒级；`fill` 0.1–0.5s 同步；Worker 为空壳 | 自动搜索/推荐进入 Worker；预算、取消、评估数可观测；不产生主线程长任务 |
| 易用 | miniCode、配装库、拼音搜索、选择器收益；分享/解释/导出不完整 | 一套版本化 codec；预览不覆盖；复制文本/JSON 导入导出；计算明细与结果 freshness |
| 工程 | 测试/类型检查可运行但不在 CI；CircleCI 过期 | PR 强制类型检查、测试、构建；答案/成本基线可回归 |

---

## 8. 项目红线（用来防止“学歪”）

新增任何能力前，先问三个问题：

1. 它是否直接改善“配装 → 数字 → 比较 → 带走”这条主链？
2. 它是否要求我们长期承担服务器、账号、审核、数据新鲜度或算力运营？
3. 如果拿掉它，核心配卡体验是否明显受损？

**如果第 2 问为是而第 3 问为否，默认放到以后再说。**

另外：

- 不因为“wfsim 有”就加；不因为“看起来重”就拒绝一个能让答案更可信的小机制。
- 不把没有外部证据的公式称为“精确”；不把条件假设藏进默认值。
- 不用新的缓存/优化路径绕过单一求值路径；不再给重型搜索添 UI 入口而不先治理性能。
- 不改旧分享码/本地库的兼容性来换取重构方便。
- 不把云同步当作本地备份的替代。
- 不把文档数量当作完成度；没有可执行断言和来源的文档不是质量保障。

---

## 9. 下一步只做四件事

如果只能从本报告挑四件事开始：

1. **加最小 CI**：`type-check + test + build`，同时清理过期文档命令。
2. **写证据基线**：`docs/RULES.md` + `docs/UNMODELLED.md` + 10–20 条 golden；从护甲/病毒层数、暴击层级、核心枪/近战 DPS 开始。
3. **加数据 manifest**：版本/日期/hash/记录数，接入缓存失效并在 UI 可见。
4. **硬化 codec**：固定旧链接、未知/畸形输入有结果、UI 有提示；随后再做本地 JSON 导出/导入。

这四件事完成后，再进入 `EvalContext`/`EvalResult` 抽取与 Worker 化。否则很容易在“功能更多、数字更快、但无法确认对不对”的方向上越走越远。

---

## 附录：团队调研分工

| 成员/任务 | 关注点 | 对本报告的主要贡献 |
| --- | --- | --- |
| `wfsim-core` / task-1 | 引擎分层、数据模型、事件/状态、公式溯源 | 证明 wfsim 的核心是“单一可解释路径”；提出单向分层、上下文解耦、分层账本与条件策略 |
| `wfsim-perf` / task-2 | 性能、优化器、WASM、车队 | 证明性能必须保答案；建议规范化缓存、全局预算、候选多样化、答案/成本双基线；明确不引入蒙特卡洛 |
| `wfsim-verify` / task-3 | 测量、golden、数据治理、CI | 提炼出最小化治理组合：来源分级、测量条目、可执行断言、缺口显式；警告不要照搬重型流程 |
| `wfsim-ux` / task-4 | 分享、导出、i18n、搜索、结果契约 | 建议把配置/结果做成可携带契约；强调预览不覆盖、本地 JSON、错误可解释、中文输入一等公民 |
| `project-gap` / task-5 | 本项目现状与差距 | 核实本项目的强项与 12 项差距，确认自动搜索同步、codec、真值/CI/数据版本是当前最优先事项 |

**一句话收束**：  
> **轻量不是少做功能，而是把复杂度留在数据、公式和契约里；高性能不是更快地重复计算，而是让答案不变地少算；精确不是写更多公式，而是让每个结论有证据、有假设、有边界；易用不是堆界面，而是让用户能打开、看懂、带走并复核。**
