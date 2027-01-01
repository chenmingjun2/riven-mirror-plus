# 未建模、近似与需上下文的机制（UNMODELLED）

本清单按当前代码与数据快照保守整理（编写时应用 `83521fe` / 数据 `5dab291`，2026-12）。它只记录**已知**边界，不代表未列出的机制都已建模；来源与证据规则见 [RULES.md](./RULES.md)。每条按「现状 / 为什么 / 如何避免误解」说明。

## 1. 战斗时间线与 DoT 实时堆叠

### 1.1 没有逐帧 / 逐事件战斗时间线

- **现状**：当前的 `compareDamage`、`panelDamage`、`totalDamage` 是每发 / 爆发 / 持续的解析期望值（`GunModBuild`、`MeleeModBuild`）。`Enemy` 上保留了 `applyHit` → `applyDoTDmg` → `nextSecond` 的按秒期望接口，但配装编辑器与比较指标不调用它；目前只有 `tests/warframe/enemy-mechanics.test.ts` 直接使用。
- **为什么**：项目定位是轻量配装决策，不复制 wfsim 的 240Hz 事件时间线；没有射速抖动、换弹中断、敌人移动、死亡时机或 DoT 逐跳打断。
- **如何避免误解**：不要把持续 DPS 当成“实际几秒击杀”，也不要用 `compareDamage` 比较不同弹匣/换弹节奏下的击杀时间。需要时间线结论时请用专门的战斗模拟器，或明确标注为外部估算。

### 1.2 DoT 是期望跳数与覆盖率近似

- **现状**：`ModBuild.recalcStatusInfo()` 用 `procDurationMap`（`status.ts`）和 `floor(持续时间) + 1` 的整数跳数估算；`averageProcDamage` 等字段是期望值，不是逐次触发的实际跳伤。非火焰 DoT 乘 `(1 - dutyCycle)`；火焰用覆盖率 `cor`。`statusInfo` 单独展示 DoT，`compareDamage` / `totalDamage` 不把 DoT 加进直伤 DPS。
- **为什么**：没有逐事件/亚秒级的时间队列（`Enemy.applyDoTDmg` / `nextSecond` 只是 1 秒 tick 的期望近似，`Procs` 虽按实例记录剩余秒数，仍只有整秒粒度），无法处理刷新/快照规则、溢出到下一目标、中途死亡或逐跳打断。
- **如何避免误解**：不要把 `statusInfo` 的每秒触发伤害加到 `compareDamage` 上称为总 DPS；不要把 `latentProcDamage`（潜在伤害）当成必然发生的伤害；跨秒比较时注意整数跳取整。触发类型分布与覆盖率公式见 `modbuild.ts`。

### 1.3 病毒 / 火焰 / 腐蚀 / 磁力等叠层被连续化

- **现状**：在 `Enemy.applyHit()` 的期望模型里，病毒层数 `currentProcs.Viral` 是连续值（上限 10），火焰减甲 `HeatProc` 连续化到 0–1，腐蚀按 `0.75 ^ 期望触发量` 削甲、磁力按 `0.25 ^ 期望触发量` 削盾。`Procs` 对 Slash/Toxin/Gas/Electricity/Heat 会按类型保存每个实例的 `[伤害, 剩余秒数]` 并逐秒递减（能区分实例到期），但仍是 1 秒 tick 的期望结算：没有亚秒时序、触发刷新/快照规则、随机抽样或逐事件队列。
- **为什么**：这是静态期望近似，方便快速估算；没有每次触发的随机抽样与严格逐层计时。
- **如何避免误解**：不要用该模型断言“第几秒叠到几层”或“某一层何时到期”的精确时序；不能把 `applyHit` 的连续层数当成游戏内整数层数证据，也不要把 1 秒 tick 的 DoT 结算当成实时跳伤。护甲/病毒纯函数见 `engine/mitigation.ts`，其边界见 RULES 第 5 节。

### 1.4 敌人等级缩放不等于战斗时间线

- **现状**：`codex/enemy.ts` 的 `Enemy` 有生命/护盾/护甲的等级缩放公式和 `resistence` 字段；但配装编辑器的伤害模型是 `SimpleDamageModel`（派系 + 手动护甲），不是完整敌人数值池。`target` 只影响爆头倍率。
- **为什么**：面板/对比指标只需要“目标当前的护甲与派系”，不需要完整血量、等级与击杀过程。
- **如何避免误解**：选择“Grineer”伤害模型并不等于自动生成了某个等级敌人的护甲、血量与护盾；护甲值需按界面输入（或先用 `Enemy` 的公式算出）。击杀时间、有效血量、护盾/护甲切换顺序不在编辑器里。

## 2. 弹道、范围衰减、几何与穿透

### 2.1 枪械没有距离衰减

- **现状**：武器模式数据里有 `falloff` 字段，但枪械伤害计算不读取它；`GunModBuild.rangeLimit` 只是最大射程（投射物速度会按比例缩放它），不按距离减少伤害。近战只有震地模式用 `falloff[2]` 的**端点**倍率（普通震地通常 50%，重击震地 70%）。
- **为什么**：配装对比默认“命中且在有效射程内”；逐距离积分和弹道散布未接入。
- **如何避免误解**：不要用面板伤害比较远距离衰减、霰弹枪散布或不同射程武器的实际命中伤害；`rangeLimit` 不是“此距离内满伤”。震地边缘伤害只是端点近似，不能推中间距离。

### 2.2 无弹道飞行、命中率与后坐力建模

- **现状**：`prjSpeed` 只用于显示和缩放 `rangeLimit`；`accuracy`、`recoilMul` 等作为属性存在，但不进入命中概率或伤害计算。`isLaser` 只影响多重射击的弹片/触发判定（连续武器按触发特殊处理），不模拟光束 tick 或持续照射时间。
- **为什么**：没有敌人碰撞体、距离、移动、准星与散布模型；这些是几何/操作场景，不是配装面板能决定的量。
- **如何避免误解**：不要用 `accuracy`/`recoilMul` 推算命中率或有效 DPS；不要假设投射物速度改变会改变伤害或命中，只改变最大射程显示。`headShotChance` 是显式概率输入，不是几何自动判定。

### 2.3 穿透只记录，不结算多目标

- **现状**：`GunModBuild.punchThrough` 汇总穿透属性；伤害、触发与 DoT 仍按单个目标/单次期望计算，不计算穿透多个敌人的总伤害，也不处理穿透衰减或命中顺序。
- **为什么**：没有敌人编队、位置和单个目标数量；多目标总伤取决于场景。
- **如何避免误解**：不要把“穿透 +1”理解成伤害翻倍；`compareDamage` 不是对群总伤。需要多目标收益时，请把每个目标的命中和触发单独建模。

### 2.4 AoE / 震地没有半径、距离插值与多目标几何

- **现状**：`isAreaDamageMode` 只用于判断“冰缓暴击伤害加成是否适用”（AoE 不适用）；没有半径、爆炸中心/边缘插值、敌人数量、遮挡或自伤计算。震地通过独立模式构建中心/边缘两个值；边缘值 = 中心值 × 端点倍率，中间距离不计算。
- **为什么**：缺少敌人位置信息；范围伤害还受编队、地形与命中判定影响，不属于期望面板。
- **如何避免误解**：不要把 `slamDamageMin` 当作实际边缘平均伤害或范围清怪能力；不要把 AoE 面板与单体面板直接比较清场效率；冰冻 10 层的暴击加成不会作用于 AoE 模式。

### 2.5 近战范围与连击层数不是模拟结果

- **现状**：`MeleeModBuild.range` 由武器范围 + 范围加成显示；`rangeAdd` 在自动配卡中只是 `requireRange` 过滤条件，不判定是否命中。连击 `comboLevel` / `galvanizedStacks` 是显式输入（默认连击 0，镀层默认 4 层），不模拟连击获取、持续时间或衰减。初始连击只作为保底倍率，不做时间线。
- **为什么**：没有敌人距离/站桩时长，也没有逐次攻击的连击增长；连击收益高度依赖场景。
- **如何避免误解**：不要默认配卡结果已包含“满连击”收益；对比近战武器时检查连击层数、镀层层数与是否要求范围 MOD。`range` 不代表必定命中某个距离的敌人。

## 3. 护盾 / 过载与目标状态

### 3.1 不建模 Overguard（超宏防护）与 Overshields

- **现状**：`Enemy` 只有 `currentHealth` / `currentShield` / `currentArmor` / `currentProcs`；没有 Overguard/Overshields 池、护盾门、伤害类型对超宏防护的特殊规则或剥离过程。赋能数据里的 `overguard_damage_bonus` / `overguard_on_damage` 不被 `applyArcaneEffect` 处理（如 Secondary Fortifier）。
- **为什么**：当前模型面向普通生命/护盾/护甲目标，未接入超宏防护系统与对应单位数据。
- **如何避免误解**：不要把对普通敌人的 DPS 直接套到带 Overguard 的 Eximus/特殊敌人；`Secondary Fortifier` 等赋能即使可选中也不提供超宏防护相关收益。需要评估超宏防护时，请手动计算或等待后续模型。

### 3.2 护盾是简化池，不含回复/门/类型克制

- **现状**：`Enemy.applyDmg()` 支持护盾池与溢出：Toxin/True 绕过护盾；普通伤害先打护盾，护盾清空后才吃护甲；击破护盾的那部分原始伤害按比例进入生命。`SimpleDamageModel`（面板）只处理护甲与派系，不处理护盾。没有护盾回复延迟/回充、护盾门、Overshields 或护盾类型（Shield/ProtoShield）差异；`applyHit` 仅按期望触发量削盾（磁力）。
- **为什么**：这些是时间/敌人状态过程；静态期望模型只保留“这一发打在有盾/无盾目标上”的结果。
- **如何避免误解**：护盾溢出测试只证明该简化结算规则（见 golden `enemy-shield-overflow`），不证明完整护盾战斗；不要把 `Enemy.applyHit` 的磁力削盾期望当作游戏内逐次触发结果；面板里没有“当前护盾值”，选择伤害模型不等于目标有盾。

### 3.3 目标减伤只有派系 + 手填护甲

- **现状**：编辑器选择伤害模型时只按派系矩阵与 `resistence` 计算；护甲需手填（默认 0）。`SimpleDamageModel.mapDamage` 对直伤按护甲曲线，`mapProcDamage` 把切割 DoT 当真实伤害（无视护甲）。没有按敌人类型/等级自动生成护甲、血量或护盾，也没有特殊目标（如 `ignoreProc`/夜灵）的完整规则接入编辑器。
- **为什么**：目标选择是轻量的“伤害模型”，避免复制完整敌人数据库与等级缩放；测试里用 `Enemy` 手动构造护盾/血量场景。
- **如何避免误解**：选“Grineer”并不会自动套用 100 级重甲敌人；看到高面板时先确认护甲输入与派系。`Enemy` 类里的等级公式和 `ignoreProc` 分支不等于编辑器已启用它们；切割 DoT 无视护甲，其他 DoT 仍受护甲影响（`mapProcDamage`）。

## 4. 赋能、灵化与武器被动的条件 / 场景外效果

### 4.1 赋能层数与条件由用户手动假设

- **现状**：`arcaneStacks` / `secondaryArcaneStacks` 是输入；`applyArcane()` 只对 **Primary Blight** 检查“当前武器能否造成毒素异常”，其他赋能只要层数为 0 就不生效、>0 就按其效果与层数计算。`condition`（如 overshields、airborne、sliding、target 10 radiation、buffing ally frames）与 `trigger`（hit / kill / headshot_kill / status 等）不自动验证；`buff` 类效果即使带 condition 也只看层数。Akimbo Slip Shot 的 `ammo_efficiency` 在层数 >0 时生效，不验证滑行/飞身瞄准；它现在只对装备标签 `Dual Pistols` 的武器开放，不再出现在 Lex 等单手枪的赋能列表里。
- **为什么**：层数可能来自其他武器、战甲技能、同伴或队伍；当前没有战斗时间线来自动判断条件。需要用户显式声明“当前有几层/是否生效”。
- **如何避免误解**：不要把配装结果当成“条件已自动达成”；检查层数是否匹配场景（例如 0 层即不生效）。Cascadia Overcharge（overshields 条件）只设置层数并不会验证过盾；Pax Soar 的空中条件同理。分享码/导入时也请复核层数。

### 4.2 一部分赋能效果只有数据，没有结算

- **现状**：`data/dist/arcanes.json` 中标记为 `out_of_scope` / `unmodelled` 的效果（如 Melee Assimilation、Melee Crescendo、Melee Fortification、Pax Bolt、Pax Seeker、Residual 系列、Primary Exhilarate、Primary Obstruct 等）不参与计算；`applyArcaneEffect` / `applyGrant` 未覆盖的 kind / grant 也直接跳过（`default: break`）。已知仍未实现的例子：Melee Careen 的 `damage_vs_frozen`、Melee Influence 的 `status_spread`、Melee Afflictions 的 `duplicate_status_on_displacement`、Secondary Fortifier 的 overguard 效果、Secondary Encumber 的 `proc_conversion`、Primary Compression / Shotgun Chipflip、Secondary Irradiate、Cascadia Empowered、Pax Charge、Secondary Dauntless 等。已接入但仍按假设/近似结算的：Akimbo Slip Shot（`ammo_efficiency`，见 4.1）、Melee Doughty（`crit_damage_per_puncture_chance`，按穿刺占比与触发率折算暴击伤害加值）、Primary Crux（`ammo_efficiency` grant）、Primary Plated Round（按“满弹匣完成装填”的假定计算一次基伤加成）、Melee Animosity（重击暴击率按当前层数计算）、Synth Charge（末发独立乘区，要求基础弹匣 ≥6、非连续、非灵化，按弹匣内平均处理）。`src/warframe/engine/arcaneSupport.ts` 维护“已建模 / 部分 / 未建模 / 条件假设”清单，供 UI 标注；未支持的 kind 在 `testArcane` 中按 0 处理，UI 显示“—”而非 0%。
- **为什么**：这些效果依赖场景、多目标、状态传播、过载、弹药/装填或额外实体；wfsim 数据本身也将其标为范围外/未建模。当前只实现能落到面板/触发/期望伤害的静态部分。
- **如何避免误解**：能选中不等于会生效；不要把未建模赋能算进收益。判断是否支持可看 `engine/arcaneSupport.ts` 的清单与 golden 覆盖；UI 的“未建模/部分”标记是提示而非计算。新增支持必须改引擎、补 golden，并在本节移除/收窄对应条目。

### 4.3 灵化：只应用已选进化中受支持的 kind

- **现状**：`applyIncarnonEffect` 支持 `flat_base_damage`、`flat_base_crit_chance`、`flat_base_crit_multiplier`、`flat_base_status_chance(_by_form)`、`flat_base_magazine`、`flat_base_multishot`、`fire_rate_bonus`、`reload_speed_bonus`、`base_damage_bonus`、`melee_range_bonus_m`、`headshot_damage`、`condition_overload`、`flat_*_after_mods`、`chance_damage_on_noncrit`、`stacking_buff`（按 `per_stack × max_stacks` 的满层）、`added_element` 等；近战另有 `initial_combo`。其余 kind 不处理。`unlocks_weapon` / `out_of_scope` / `gated_by_tenno` / `incarnon_window` 是数据标记。`stacking_multishot_on_firing`、`multishot_consumes_ammo`、`on_headshot_fire_rate`、`attack_speed_per_nearby_enemy`、`armor_strip_per_puncture_status`、`proc_conversion`、`status_duration_bonus`、`recoil_reduction` 等数值/条件 kind 当前不会结算。
- **为什么**：灵化词条数量大，许多依赖充能窗口、射击/爆头/状态条件、弹药或近战连击；当前只把可直接映射到静态面板的字段接入。`stacking_buff` 默认满层是明确的简化。
- **如何避免误解**：不要在未核对 kind 的情况下把某个灵化选择当作已生效；未支持的选择不会报错、也不会贡献数值。灵化充能/变形窗口、形态切换条件与进化进度不模拟；形态由界面/模式索引手动选择，名称匹配（`isIncarnonForm`）只用于区分形态。武器被动的 `normalModeOnly`（如 Dread）会按形态切换。

### 4.4 武器被动：仅收录表内武器，开关手动且按满层

- **现状**：`src/warframe/codex/weaponpassives.data.ts` 只收录“有触发条件且直接影响面板”的武器效果（如 Cernos Prime、Kuva Chakkhurr、Dread、Dual Toxocyst、Knell、Pyrana Prime、Lesion、Tonkkatt、Cobra & Crane 等；表外的额外弹体、异常、爆炸、位移效果不在表中）。`weaponEffectActive` 是配装上的显式开关，默认 **关闭**；激活后按表内 `modifiers` 结算，多层效果按设计值/满层处理。开关随分享码保存（`w1`），旧码默认关闭。
- **为什么**：这些效果依赖击杀、爆头、连杀、装填、近战命中、空战/灵化形态等场景，自动判定会引入不可见假设；表外机制没有足够静态字段映射。
- **如何避免误解**：不要把“武器有被动”当成“已生效”；未开开关时面板就是普通形态（例如 Dual Toxocyst 的毒素/无限弹药不生效）。开启后是用户声明“条件已满足/按满层”，不是游戏自动检测。`normalModeOnly`（如 Dread）在灵化形态不生效；`infiniteAmmo` 在灵化独立弹匣上不生效（如 Dual Toxocyst，见现有测试）。表外武器不会产生被动加成。

### 4.5 次要失活（Enervate）是蒙特卡洛均值近似

- **现状**：`src/warframe/enervate.ts` 用固定种子的 `mulberry32` 做 200,000 次命中模拟，返回平均暴击等级，作为 `critChance` 的期望值；每次命中按当前层数判定，橙色/红色暴击（暴击等级 ≥ 2）累计 6 次后清空层数，命中后才加层/重置。它是确定性伪随机，不是精确分布或时间线。
- **为什么**：层数与暴击等级存在非线性依赖，闭式解析困难；蒙特卡洛对配装比较足够稳定。
- **如何避免误解**：不要把结果当成“第 N 发必定暴击”或精确暴击分级分布；它只影响期望暴击率。它不模拟多目标、暴击间隔、技能/同伴等其他触发源，也不能用于严格的时间线结论。

### 4.6 条件 MOD、异况与爆头率是显式假设

- **现状**：镀层 MOD 层数（近战 `galvanizedStacks` 默认 4）、枪炮 CO 的异况期望数（`calcCondiOver` 默认开，按 `averageProcCoverage` + 额外状态数）、猎人战备、冰/病毒层数、`headShotChance`、元素增伤 `useElementalBonus` 等都由调用方显式传入或使用默认值；它们不会根据敌人/战斗过程自动推断。近战 `galvanizedStacks` 与 `comboLevel` 是独立输入。Synth Charge 的末发独立乘区按弹匣内平均处理，要求弹匣 ≥6、非连续、非灵化；条件由静态面板判断，不进入时间线。
- **为什么**：这些加成取决于队伍、技能、目标状态与操作；在轻量期望模型里作为显式上下文最透明。
- **如何避免误解**：比较两套配装时先对齐层数、异况、爆头率与是否开启元素增伤；默认值不是“自动满层”。使用分享码/截图复现时，检查这些选项是否随配装保存或被重置。武器特效与赋能层数同理。

## 5. 数据来源无法验证项

### 5.1 社区补充数据不是官方导出

- **现状**：赋能触发/层数、灵化进化词条来自 `magenie33/wfsim`；裂罅高级（spliced）词条来自 `calamity-inc/warframe-public-export-plus`；两者经 `data/` 管线转换后进入 `data/dist/arcanes.json`、`incarnon.json`、`riven-advanced.json`。抓取失败时回退 `data/src/patch/` 的快照。来源与转换逻辑不在官方 Export 中，仓库没有逐项登记抓取提交/日期。
- **为什么**：DE Export 不提供这些字段；社区仓库的命名、层数语义与版本更新可能滞后于游戏。
- **如何避免误解**：不要把这些数据视为“官方已确认”；不要假设所有游戏内效果都有对应 kind。遇到可疑数值时先核对 `data/README.md`、`data/src/patch/` 与对应社区仓库，并在 golden / UNMODELLED 中注明。当前数据快照日期见 RULES 开头。

### 5.2 `data/src/patch/` 是手工修正/快照，缺少逐条来源

- **现状**：`data/src/patch/` 下有 `weapons.json`、`weapons.wiki.json`、`warframes.json`、`companions.json`、`arcanes.json`、`incarnon.json`、`riven-advanced.json`、`weaponmode.json`、`huiji-UserDict.json` 等；`patch/README.md` 只说明“优先级高于自动生成，需确保准确”。`build.ts` 在抓取/转换失败时会回退这些快照并输出 warning。部分文件是从旧抓取或手工编辑保存的，无法从仓库内验证其原始出处。
- **为什么**：抓取依赖外网/Cloudflare，游戏更新时也需要快速修正；手工修正是必要的兜底。
- **如何避免误解**：不要把 patch 值当成官方导出或实测；发现数值异常先追溯该文件及对应 `build.ts` 的转换逻辑。游戏版本更新后，patch 可能滞后或与新数据冲突；`fetch/build` 日志中的 warning 需要人工确认。

### 5.3 Riven 倾向是统一值，高级词条是补充数据

- **现状**：`data/dist/disposition.json` 当前全部为 `1.2`（`build.ts` 直接写入统一值，旧逐武器倾向已移除；`patch/riven-disposition-updates.txt` 仍被读取但当前不参与计算）；`riven-advanced.json` 来自 export-plus。
- **为什么**：当前游戏机制/管线采用统一倾向；社区高级词条字段官方导出不提供。
- **如何避免误解**：不要用旧版本“某武器倾向 1.0/1.5”的表格复算当前紫卡；不要假设所有紫卡高级词条都已被引擎支持（见 4.3 与 `rivenmod.ts` 的实际消费逻辑）。

### 5.4 中文译名与灰机词典可能滞后

- **现状**：中文武器/MOD/赋能名主要取自 DE Export 官方中文名；灰机 `UserDict.json` 仅作补充，抓取受 Cloudflare 影响时回退 `patch/huiji-UserDict.json` 快照。i18n 语言包由 `bun run si` 等工具维护，英文/繁体/国服译名可能不同步。
- **为什么**：中文译名不是机制数据；灰机抓取不稳定，官方中文名也会随版本变化。
- **如何避免误解**：不要用翻译差异判断机制或数值差异；搜索不到某个中文名时先用英文名/内部 ID 核对。翻译缺失只影响展示与检索，不应当被当成“该武器/MOD 不存在”。

### 5.5 项目没有系统化的游戏内实测证据

- **现状**：当前 golden 全部是 `wiki` / `export` / `implementation` 的组合，没有 `measured` 条目；仓库也没有记录“某次实测的版本、配置、敌人等级、截图/录像”的语料。`docs/EVOLUTION.md` 的调研结论同样引用 wfsim 等外部材料，而非本仓库实测。
- **为什么**：维护一套可复现的游戏内测量成本高；项目现阶段以官方 Wiki/数据 + 可执行断言为主。
- **如何避免误解**：本仓库的测试通过只证明“实现符合所列来源与约定”，不证明“结果等于游戏内实测”。需要对外宣称精确性时，先补 measured 证据并按 RULES 第 4 节登记；否则请以“基于当前数据与假设的期望值”表述。

---

**维护要求**：修实现或补模型后，如果本文件中的条目不再成立，请同步删除/收窄；新增已知缺口时写清现状、原因与规避方式，并尽量给出代码位置。本清单不替代 `docs/RULES.md` 的来源与 golden 要求。
