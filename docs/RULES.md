# 规则与证据（RULES）

本文约束三件事：**什么算事实来源、数据与计算规则放哪、什么时候必须有 golden**。它不是公式大全；未建模 / 近似项见 [UNMODELLED.md](./UNMODELLED.md)，数据管线现状见 [data/README.md](../data/README.md)。编写时数据快照：`data@5dab291`（2026-12-30），应用基线 `83521fe`（2026-12-31）。

## 1. 来源优先级

冲突时按以下顺序取信；**同一字段**有更具体的权威时，以第 2 节的字段权威为准。

| 优先级 | 来源 | 用途 | 备注 |
| --- | --- | --- | --- |
| 1 | **游戏内测量**（可复现的实测、录像、截图） | 裁定公式、条件、舍入与边界；争议的最终依据 | 必须记录版本、平台、配置、敌人/等级、外部 buff；仓库目前没有系统化的实测语料，golden 中也没有 `measured` 条目 |
| 2 | **官方 WARFRAME Wiki**（`wiki.warframe.com`，含 `Module:*/data` 与 `Damage/*` 页面） | 基础数值、机制、条件、公式与边界 | 旧 `warframe.fandom.com` 只作历史参考，不作为新证据；灰机 Wiki 只用于中文译名/辅助 |
| 3 | **DE Public Export**（`content.warframe.com` 的 `PublicExport`，中英双语） | 内部 ID、名称、官方中文名、兼容标签、`isUtility`、`levelStats` 等结构化字段 | 部分机制字段不存在（如赋能触发、灵化效果），需要第 4 类补充 |
| 4 | **社区补充数据**（wfsim 的赋能/灵化 YAML；`calamity-inc/warframe-public-export-plus` 的裂罅高级词条） | 官方不提供的字段 | 必须带来源标记，并接受可能滞后或语义偏差；详见 UNMODELLED 第 5 节 |
| 5 | **本项目实现**（`src/warframe/**`） | 只作为已实现行为契约，不能反过来证明游戏规则 | 与实测或更高优先级来源冲突时改实现、补 golden，并更新文档 |

**本项目的实际数据源**（以 `data/README.md` 的 “Current pipeline” 一节与 `data/src/fetch.ts` 为准；该 README 顶部的旧 yarn/fandom 列表已过时）：

- 官方 Wiki Lua 模块：武器 8 个分区、战甲、技能、MOD、同伴、赋能等；
- DE Public Export：`ExportWeapons` / `ExportWarframes` / `ExportUpgrades` / `ExportSentinels` / `ExportRelicArcane`（中英）；
- 社区补充：`magenie33/wfsim`（`data/arcanes`、`data/evolutions`）与 `warframe-public-export-plus`（裂罅高级词条）；
- 灰机 `UserDict`：仅中文译名；抓不到时回退快照；
- `data/src/patch/`：手工修正与抓取失败时的快照，优先级高于自动生成结果。

数据管线的事实（文件名、产物、抓取顺序、`patch` 回退）以 `data/README.md` 的 “Current pipeline” 与 `data/src/fetch.ts` 为准；本文与它冲突时先改本文。Riven 倾向当前由管线统一产出为 `1.2`（`data/dist/disposition.json`），不是逐武器旧倾向；裂罅高级词条来自社区补充。

## 2. 数据与规则分离

- **数据只描述“是什么”**：名称、ID、数值、标签、兼容关系、效果描述与类型化参数（`kind` / `grants` / `condition` / `max_stacks` 等），位于 `data/dist/*.json`、`src/warframe/codex/*.data.ts`、`data/src/patch/*`。
- **规则只描述“怎么算”**：从数据到面板/期望伤害/触发/减伤的运算，位于 `src/warframe/engine/*`、`modbuild.ts`、`gunmodbuild.ts`、`meleemodbuild.ts`、`codex/enemy.ts` 的伤害与状态结算等。规则必须可执行、可断言。
- 不要把手算后的面板值、场景开关或“某武器特例”塞回数据表；新机制优先用类型化 effect 字段表达，避免在公式里按名字硬编码。确实需要特例时，在代码旁写明来源与边界，并补 golden。
- **生成物不手改**：`data/dist/` 由 `data/` 管线生成；`src/warframe/codex/*.data.ts`、`tools/sync-i18n.ts` 生成的 i18n 等按各自 README/文件头处理。手工修正只能进 `data/src/patch/`，并在改动说明里写来源与原因。
- 数据缺口用 `patch` 或显式标记，不能静默用 0、默认值或旧快照冒充已验证结果；已知缺口登记到 UNMODELLED。

## 3. 字段权威

| 字段组 | 权威来源 | 交叉核对 / 说明 |
| --- | --- | --- |
| 武器/战甲/MOD/赋能内部 ID、官方中文名、兼容标签（`compatName`、`tags`）、`isUtility` | DE Public Export | Wiki 补全缺失；兼容标签还经过 `mods-compat.json`、`mods-exilus.json` 等产物修正 |
| 武器模式基础面板（伤害、暴击率/倍率、触发率、射速、弹匣、装填、范围、投射物速度、衰减、`MeleeRange`、`ExilusPolarity`） | 官方 Wiki 模块 | Export 可核对；`weapons.data` 由管线合并生成，`patch/weapons*.json` 为修正/快照 |
| MOD 数值、类型、容量、兼容、套装、架势、Exilus | 官方 Wiki + DE Export | 套装/架势/兼容以 `data/dist/mods-*.json` 产物与 `src/warframe/codex/mod.data.ts` 为准；不要只按描述文本推断 |
| 赋能效果、层数、触发条件、灵化进化词条 | 社区补充（wfsim） | 官方 Export 不提供；Wiki 只用于核对描述。引擎只实现其中一部分 kind，见 UNMODELLED 第 4 节 |
| 敌人基础数据、等级缩放、护甲曲线、伤害类型克制 | 官方 Wiki（Armor / Enemy Level Scaling / Damage 页面） | 等级缩放与护甲曲线实现见 `codex/enemy.ts`、`engine/mitigation.ts`；UI 伤害模型是简化版（见 UNMODELLED 第 3 节） |
| Riven 词条基础值、槽位倍率 | 官方 Wiki + `src/warframe/rivenmod.ts` | 3+1- 等槽位倍率与基础值由 `tests/warframe/riven-values.test.ts` 锁定 |
| Riven 倾向、高级（spliced）词条 | 数据管线统一倾向 + `warframe-public-export-plus` | 当前倾向统一 `1.2`；高级词条属社区补充，不作为官方导出事实 |
| 中文/英文 UI 文案 | `src/i18n/lang/*.json`、DE Export 中文名、灰机 UserDict | 只影响展示与检索，不能作为机制证据；翻译缺失/滞后不代表规则缺失 |

同一字段多源冲突时：先判定字段组，再按第 1 节顺序；无法由更高优先级来源裁定时，保留差异并在 UNMODELLED 登记，禁止取平均或静默覆盖。

## 4. 何时必须有 golden / 来源

以下改动**必须**新增或更新 `tests/fixtures/golden.json` 与 `tests/warframe/golden-rules.test.ts`，并在 PR/说明里写清来源：

- 修改或新增伤害/减伤/暴击/触发/异常/元素/连击/条件加成公式；
- 修改层数、上限、舍入、默认假设或条件开关；
- 修改 `data/src/patch/`、`weaponpassives.data.ts`、`arcane/incarnon` 消费逻辑等会影响数值的数据/规则；
- 修复会影响结果的 bug，或把某项从未建模改为已建模（同时更新 `docs/UNMODELLED.md`）。

纯 UI 布局、文案、翻译或文档改动不强制 golden。**当前语料为 `golden.json` 中的 19 条**，覆盖护甲、病毒、暴击、触发、元素、真实枪/近战面板、赋能/武器被动、敌人护甲与护盾溢出；保持“少而有代表性”，不追求穷举。

每条 golden 必须包含：

- `id` / `title`：唯一、可读；
- `sourceType`：`measured`、`wiki`、`export`、`implementation` 中的一个或多个（如 `wiki+export`）；
- `source`：可点击的 Wiki/文档 URL，或明确的本仓库文件/提交；`implementation` 必须说明是行为约定而非游戏证据；
- `boundary`：**不覆盖**什么（例如“仅直伤、无 DoT 时间线、无护甲/派系”）；
- `input`：真实武器/数据名、MOD、显式选项与层数；不要依赖隐式全局状态；
- `expected` 与 `tolerance`：期望值用字面量写死，不能由当前实现临时算出；容差按第 5 节。

来源类型的使用约束：

- `measured`：只用于有版本/日期/配置记录的实测；不得把 Wiki 推导标成 measured；
- `wiki`：官方 Wiki 页面/模块；
- `export`：DE Public Export 字段；
- `implementation`：本项目选定的舍入/上限/模型结构（例如 2700 护甲段、DoT 跳数取整），必须明确“这是实现约定”，不能单独用来宣称“游戏如此”。

当前 19 条 golden 均为 `wiki` / `export` / `implementation` 的组合，**没有 measured**；这是如实标记，不是遗漏。

## 5. 已知精度约定

- **数据精度**：`weapons.data` 是 protobuf，浮点字段按 float32 读回（例如基础暴击率 `0.3000000119`）。golden 用绝对容差：概率/倍率约 `1e-6`，伤害约 `1e-3`；页面显示通常再四舍五入。不要把 float32 噪声当成公式差异。
- **护甲曲线**（`engine/mitigation.ts`，U36 后）：净护甲 `a <= 2700` 时减伤 `0.9 * sqrt(a / 2700)`；`a > 2700` 时改用 `a / (a + 300)`。2700 只是两段的衔接点，**不是减伤上限**（3000 → 约 90.91% 减伤）。纯函数只接收净护甲：不包含等级缩放、扒皮/腐蚀、护盾或过载。
- **病毒**：0 层 ×1；1–10 层为 `2 + 0.25 × (层数 - 1)`（10 层 ×4.25）；超过 10 层仍为 ×4.25。只作用于**生命**，不作用于护盾/过载；不模拟 6 秒逐层到期，层数由调用方显式给出。
- **暴击**：普通命中的期望暴击区为 `1 + 暴击率 × (暴击倍率 - 1)`，可处理 >100% 暴击率的平均暴击层级；它不给出“第几层暴击”的分布。弱点命中使用单独的 `headShotChance` / 爆头倍率公式，默认 `headShotChance = 0`。私法系列、次要失活、灵化等另按各自实现处理。
- **触发**：MOD 的 +触发率与基础触发率相乘（同类加算）；多重射击下“单次开火至少触发一次”的概率按 `floor + 1 - (1 - 小数部分) ^ 弹片数` 计算，不做逐弹片抽样。各类型触发权重按元素伤害占比；猎人战备等额外触发单独计入。没有时间线、触发刷新或覆盖率之外的实时叠层。
- **元素**：基础元素按 MOD 应用顺序两两合成，物理伤害与独立元素（如部分武器特效）不参与合成；同一次计算中先重算元素再结算触发。元素顺序改变可能改变合成结果，这是规则差异而非随机。
- **DoT / 状态面板**：持续时间来自 `status.ts`；`statusInfo` 以 `floor(持续时间) + 1` 的整数跳近似，其中的平均/潜在/即时触发伤害都是期望值。`compareDamage` / `totalDamage` 只含直伤与条件基伤加成，不自动把 DoT 计入 DPS；不要用它们当击杀时间。细节见 UNMODELLED 第 1 节。
- **冰缓/冻结**：1–9 层每层 +0.10…+0.50 暴击伤害，10 层 +1.0；仅对非范围（AoE）模式、且开启元素增伤并带有冰伤时生效。冻结/减速时长不建模。
- **舍入**：弹匣容量用 `Math.round` 后至少为 1；灵化独立弹匣不参与弹匣 MOD。伤害中间值不做显示级舍入；golden 断言引擎数值，不断言 UI 格式化结果。
- **无弹匣 / 无换弹循环武器**：没有弹匣与装填循环的枪械不展示装填和持续伤害，默认对比指标不选持续类，若从旧状态带入持续类指标则回退到对应爆发指标；`magazineSize` 仍按“至少为 1”参与内部计算。包括 0 弹匣枪械（Arquebex、Glory、Noctua、Regulators、Grimoire 等，同时不展示弹匣容量）、无限弹药的显赫枪械（Balefire Charger / Prime 弹匣 1、Lizzie 弹匣 275 仍展示）、灵化武器的灵化形态及其范围 / 衍生攻击（使用独立充能弹匣，普通形态仍保留装填循环）。`Weapon` 会清掉无循环形态数据中残留的 `reload`。
- **默认值是假设**：`headShotChance = 0`、`useElementalBonus = false`、`viralStacks / coldStacks = 0`、`weaponEffectActive = false`、近战 `galvanizedStacks = 4`、`calcCondiOver = true` 等都不是自动探测结果。写 golden 或复现结果时必须显式列出。

## 6. 维护方式

- 改规则前先读 [UNMODELLED.md](./UNMODELLED.md) 的相关条目，确认是“修实现”还是“补模型”；修完后如果原条目不再成立，同步删除/收窄。
- 文档与实现不一致时视为缺陷：先以来源核验，再同步改实现、golden 与文档，不能只改文档掩盖。
- 数据更新后先跑 `bun test tests/warframe/golden-rules.test.ts`；若期望值变化，逐条确认为数据更新还是规则回归，再更新 `source` / 快照日期。
