import { map } from "lodash-es";
import { hAccSum, hAccMul, hAccDiv } from "@/warframe/util";
import { Enemy, NormalModDatabase, NormalMod, AcolyteModsList, Weapon } from "./codex";
import { ModBuild } from "./modbuild";
import { RivenMod } from "./rivenmod";
import { i18n } from "@/i18n";
import type { AmpEffectStat } from "./codex/artifact";

/*
 * MOD自动配置模块
 * 伤害计算原理:
 * 基伤=武器自带所有伤害总和
 * 额伤=物理*物理比例+元素
 * 总伤=基伤*多重*额伤
 * 均速=1/(1/射速+装填/弹匣)
 * 均暴=1+暴击*(倍率-1)
 * 均伤=总伤*均暴*均速
 */

export enum GunCompareMode {
  TotalDamage, // 单发伤害
  BurstDamage, // 爆发伤害
  SustainedDamage, // 持续伤害
  FirstAmmoDamage, // 首发伤害
  WeakPointDamage, // 弱点单发伤害
  WeakPointBurstDamage, // 弱点爆发伤害
  WeakPointSustainedDamage, // 弱点持续伤害
}
export interface GunModBuildOptions {
  compareMode?: GunCompareMode;
  useAcolyteMods?: boolean;
  useHeavyCaliber?: boolean;
  usePrimedChamber?: boolean;
  useDeadlyEfficiency?: boolean;
  useHunterMunitions?: number;
  headShotChance?: number;
  allowElementTypes?: string[];
  extraBaseDamage?: number;
  extraOverall?: number;
  target?: Enemy;
  amrorReduce?: number;
  burstSampleSize?: number;
  zoomLevel?: number;
  modeIndex?: number;
  calcCondiOver?: boolean;
  /** 是否计入目标身上的病毒 / 冰冻异常状态增伤 */
  useElementalBonus?: boolean;
  viralStacks?: number;
  coldStacks?: number;
}
/** 枪类 */
export class GunModBuild extends ModBuild {
  weapon: Weapon;
  // 属性增幅器
  private _magazineMul = 100;
  private _reloadSpeedMul = 100;
  private _maxAmmoMul = 100;
  private _zoomMul = 100;
  private _projectileSpeedMul = 100;
  private _recoilMul = 100;
  private _punchThrough = 0;
  private _critLevelUpChance = 0;
  private _firstAmmoMul = 100;
  private _slashWhenCrit = 0;
  private _rangeLimitAdd = 0;
  private _damagePerStatus = 0;
  private _extraStatusCount = 0;
  /** 弹药效率百分比，封顶 75；与多张来源加算。 */
  private _ammoEfficiency = 0;

  /** 多重增幅倍率 */
  get multishotMul() {
    return this._multishotMul / 100;
  }
  /** 弹匣容量增幅倍率 */
  get magazineMul() {
    return this._magazineMul / 100;
  }
  /** 换弹增幅倍率 */
  get reloadSpeedMul() {
    return Math.max(0, (this._reloadSpeedMul + this._incarnonReloadSpeedMul) / 100);
  }
  /** 最大弹匣增幅倍率 */
  get maxAmmoMul() {
    return Math.max(0, this._maxAmmoMul / 100);
  }
  /** 变焦增幅倍率 */
  get zoomMul() {
    return this._zoomMul / 100;
  }
  /** 投射物速度增幅倍率 */
  get projectileSpeedMul() {
    return this._projectileSpeedMul / 100;
  }
  /** 后坐力增幅倍率 */
  get recoilMul() {
    return this._recoilMul / 100;
  }
  /** 穿透增幅量 */
  get punchThrough() {
    return this._punchThrough;
  }
  /** 暴击强化 */
  get critLevelUpChance() {
    return this._critLevelUpChance / 100;
  }
  /** 第一发子弹伤害加成 */
  get firstAmmoMul() {
    return this._firstAmmoMul / 100;
  }
  /** 猎人 战备 */
  get slashWhenCrit() {
    return this._slashWhenCrit / 100;
  }
  /** 子弹消耗速度 */
  get ammoCost() {
    return this.baseAmmoCost * (1 - this.ammoEfficiency);
  }
  /** 开火前引擎检查的是未折算的原始弹药消耗，而不是弹药效率后的实际扣除量。 */
  get baseAmmoCost() {
    return this.mode.ammoCost || (this.mode.trigger === "Held" ? 0.5 : 1);
  }
  /** 有效弹药效率（0–0.75）；增幅器与工匠使文物把它作为能量效率使用。 */
  get ammoEfficiency() {
    return Math.max(0, Math.min(75, this._ammoEfficiency)) / 100;
  }
  /**
   * 当前版本引擎 bug：开火前要求当前弹药 >= 原始单发消耗，
   * 否则即使弹药效率后的实际消耗足够也不能开火。
   * 因此满弹匣可射次数 = 1 + floor((弹匣 - 原始消耗) / 实际消耗)。
   */
  getShotsPerMagazine(magazine: number) {
    const baseCost = this.baseAmmoCost;
    if (!(magazine >= baseCost)) return 0;
    const cost = Math.max(0.0001, this.ammoCost);
    return 1 + Math.floor((magazine - baseCost) / cost + 1e-9);
  }
  get shotsPerMagazine() {
    return this.getShotsPerMagazine(this.magazineSize);
  }
  /** 距离限制 */
  get rangeLimit() {
    let raw = this.mode.range ? this.mode.range + this._rangeLimitAdd : 0;
    if (this.mode.prjSpeed) return (this.prjSpeed / this.mode.prjSpeed) * raw;
    return raw;
  }
  /** 每个状态额外伤害(异况量化) */
  get damagePerStatus() {
    return (this._damagePerStatus + this._incarnonConditionOverload) / 100;
  }

  // 额外参数

  /** 使用追随者MOD */
  useAcolyteMods = true;
  /** 使用重口径 */
  useHeavyCaliber = true;
  /** 使用金首发 */
  usePrimedChamber = true;
  /** 使用致命效率 */
  useDeadlyEfficiency = false;
  /** 使用猎人战备  0=不用 1=自动选择 2=必须用 */
  useHunterMunitions = 1;
  /** 开镜倍率 */
  zoomLevel = 0;
  /** 属性期望套用到异况加成 */
  calcCondiOver = true;
  /** 计入目标身上的病毒 / 冰冻异常状态增伤 */
  useElementalBonus = false;
  /** 目标身上的病毒异常层数（0-10） */
  viralStacks = 0;
  /** 目标身上的冰冻异常层数（0-10） */
  coldStacks = 0;
  /** MOD 收益试算期间冻结当前已有的病毒易伤，避免卸下元素来源后基准伤害丢失 */
  private preserveViralElement = false;
  private preserveColdElement = false;

  constructor(weapon: Weapon = null, riven: RivenMod = null, options: GunModBuildOptions = null, fast = false) {
    super(weapon, riven, fast);
    if ((this.weapon = weapon)) {
      this._mode = this.weapon.defaultMode;
      this.avaliableMods = NormalModDatabase.filter(
        v =>
          !v.exilus &&
          !v.stance &&
          this.weapon.tags.toArray().concat([this.weapon.name, this.weapon.baseName]).includes(v.type) &&
          !v.props[0]?.[0]?.startsWith("on")
      );
    }
    const chargemodeindex = weapon.modes.findIndex(v => v.type === "charge");
    this.modeIndex = chargemodeindex > 0 ? chargemodeindex : 0;
    if (this.weapon.maxZoomLevel) {
      this.zoomLevel = this.weapon.maxZoomLevel;
      this.reset();
    }
    if (options) {
      this.options = options;
    }
    // 初始化默认槽位极性（未安装 MOD 时也需要显示武器自带极性）
    this.recalcPolarizations();
  }

  set options(options: GunModBuildOptions) {
    this.compareMode = typeof options.compareMode !== "undefined" ? options.compareMode : this.compareMode;
    this.useAcolyteMods = typeof options.useAcolyteMods !== "undefined" ? options.useAcolyteMods : this.useAcolyteMods;
    this.useHeavyCaliber = typeof options.useHeavyCaliber !== "undefined" ? options.useHeavyCaliber : this.useHeavyCaliber;
    this.usePrimedChamber = typeof options.usePrimedChamber !== "undefined" ? options.usePrimedChamber : this.usePrimedChamber;
    this.useDeadlyEfficiency = typeof options.useDeadlyEfficiency !== "undefined" ? options.useDeadlyEfficiency : this.useDeadlyEfficiency;
    this.useHunterMunitions = typeof options.useHunterMunitions !== "undefined" ? options.useHunterMunitions : this.useHunterMunitions;
    this.headShotChance = typeof options.headShotChance !== "undefined" ? options.headShotChance : this.headShotChance;
    this.allowElementTypes = typeof options.allowElementTypes !== "undefined" ? options.allowElementTypes : this.allowElementTypes;
    this.extraBaseDamage = typeof options.extraBaseDamage !== "undefined" ? options.extraBaseDamage : this.extraBaseDamage;
    this.extraOverall = typeof options.extraOverall !== "undefined" ? options.extraOverall : this.extraOverall;
    this.target = typeof options.target !== "undefined" ? options.target : this.target;
    this.amrorReduce = typeof options.amrorReduce !== "undefined" ? options.amrorReduce : this.amrorReduce;
    this.burstSampleSize = typeof options.burstSampleSize !== "undefined" ? options.burstSampleSize : this.burstSampleSize;
    this.zoomLevel = typeof options.zoomLevel !== "undefined" ? options.zoomLevel : this.zoomLevel;
    this.modeIndex = typeof options.modeIndex !== "undefined" ? options.modeIndex : this.modeIndex;
    this.calcCondiOver = typeof options.calcCondiOver !== "undefined" ? options.calcCondiOver : this.calcCondiOver;
    this.useElementalBonus = typeof options.useElementalBonus !== "undefined" ? options.useElementalBonus : this.useElementalBonus;
    this.viralStacks = typeof options.viralStacks !== "undefined" ? options.viralStacks : this.viralStacks;
    this.coldStacks = typeof options.coldStacks !== "undefined" ? options.coldStacks : this.coldStacks;
  }
  get options(): GunModBuildOptions {
    return {
      compareMode: this.compareMode,
      useAcolyteMods: this.useAcolyteMods,
      useHeavyCaliber: this.useHeavyCaliber,
      usePrimedChamber: this.usePrimedChamber,
      useHunterMunitions: this.useHunterMunitions,
      useDeadlyEfficiency: this.useDeadlyEfficiency,
      headShotChance: this.headShotChance,
      allowElementTypes: this.allowElementTypes,
      extraBaseDamage: this.extraBaseDamage,
      extraOverall: this.extraOverall,
      target: this.target,
      amrorReduce: this.amrorReduce,
      burstSampleSize: this.burstSampleSize,
      zoomLevel: this.zoomLevel,
      modeIndex: this.modeIndex,
      calcCondiOver: this.calcCondiOver,
      useElementalBonus: this.useElementalBonus,
      viralStacks: this.viralStacks,
      coldStacks: this.coldStacks,
    };
  }
  /** 生成伤害时间线 */
  getTimeline(timeLimit = 300) {
    let enemy = new Enemy(this.target.data, this.target.level);
    enemy.amrorReduce = this.amrorReduce;
    enemy.reset();
    let ticks = Math.ceil(enemy.TICKCYCLE / this.fireRate); // 60tick/s 整合射速和秒DoT
    let reloadTicks = Math.ceil(enemy.TICKCYCLE * this.reloadTime); // 装填需要的tick数
    let remaingMag = this.magazineSize; // 剩余子弹数
    let shotAmmoCost = this.ammoCost; // 射击消耗子弹数
    let nextDoTTick = enemy.TICKCYCLE;
    const isCharge = this.mode.type === "charge";
    let nextDmgTick = isCharge ? ticks : 0;
    // 敌人死亡或者到时间停止
    for (let seconds = 0; enemy.currentHealth > 0 && seconds < timeLimit; ++seconds) {
      // 伤害
      while (nextDmgTick <= nextDoTTick && enemy.currentHealth > 0) {
        enemy.tickCount = nextDmgTick;
        enemy.applyHit(
          remaingMag === this.magazineSize ? this.totalDmgFirstRaw : this.totalDmgRaw,
          this.procChanceMap,
          this.dotDamageMap,
          this.pellets,
          this.procDurationMul,
          this.critChance,
          this.weapon.tags.has("Sniper") ? 750 : 750 / (this.fireRate < 1 ? 1 : this.fireRate),
          this.procDamageMul,
          shotAmmoCost
        );
        nextDmgTick +=
          (remaingMag = remaingMag - shotAmmoCost) >= this.baseAmmoCost
            ? ticks
            : ((remaingMag = this.magazineSize), isCharge ? reloadTicks + ticks : reloadTicks || ticks);
      }
      // DoT
      if (enemy.currentHealth > 0) {
        enemy.tickCount = nextDoTTick;
        nextDoTTick += enemy.TICKCYCLE;
        enemy.nextSecond();
      }
    }
    return enemy.stateHistory;
  }

  // ### 计算属性 ###
  /** 精准度 */
  get accuracy() {
    return this.mode.accuracy;
  }
  /** 是否是射线武器 */
  get isLaser() {
    return this.weapon.tags.has("Continuous");
  }
  /** [overwrite] 弹片数 */
  get pellets() {
    const base = (this.mode.pellets || 1) + this._incarnonBaseMultishotAdd;
    return this.isLaser ? base : hAccMul(base, this.multishotMul);
  }
  /** 触发判定始终按多重射击后的投射物数计算（包括连续武器） */
  get procHits() {
    const base = (this.mode.pellets || 1) + this._incarnonBaseMultishotAdd;
    return hAccMul(base, this.multishotMul);
  }
  /** 换弹时间 */
  get reloadTime() {
    // 一发发装的武器随弹匣变化
    const perReloadWeapons = ["Zarr", "Corinth", "Strun"];
    if (perReloadWeapons.includes(this.baseId)) {
      return hAccMul(this.magazineSize / this.baseMagazineSize, hAccDiv(this.weapon.reload, this.reloadSpeedMul));
    }
    return hAccDiv(this.weapon.reload, this.reloadSpeedMul);
  }
  /** 当前形态的原始弹匣容量（灵化形态使用数据里的独立弹匣） */
  get baseMagazineSize() {
    return this.mode.nativeMagazine || this.weapon.magazine;
  }
  /** 弹夹容量 */
  get magazineSize() {
    // 灵化等独立形态的弹匣是固定的，不受弹匣 MOD / 灵化弹匣词条影响
    const nativeMagazine = this.mode.nativeMagazine;
    if (nativeMagazine) return Math.max(1, Math.round(nativeMagazine));
    let s = Math.round((this.weapon.magazine + this._incarnonBaseMagazineAdd) * this.magazineMul);
    return s <= 1 ? 1 : s;
  }
  /** 最大弹药 */
  get maxAmmo() {
    return Math.round(this.weapon.maxAmmo * this.maxAmmoMul);
  }
  /** 飞行速度 */
  get prjSpeed() {
    return this.mode.prjSpeed * this.projectileSpeedMul;
  }
  /** [overwrite] 空占比 */
  get dutyCycle() {
    return this.reloadTime / (this.magazineSize / this.fireRate + this.reloadTime);
  }

  /** [overwrite] 每发触发率 */
  get procChancePerHit() {
    const p = this.procChance;
    return this.isLaser ? p : ~~p * this.multishotMul + 1 - (1 - (p % 1)) ** this.multishotMul;
  }

  /** [overwrite] 面板基础伤害增幅倍率 */
  get panelBaseDamageMul() {
    return hAccMul(this.baseDamageMul, this.multishotMul);
  }

  /**
   * [overwrite] 基伤增幅倍率。
   * 镀层/枪炮 CO（Galvanized Aptitude / Savvy / Shot 等）与膛线等 +% 基伤加成加算。
   */
  get baseDamageMul() {
    if (this.damagePerStatus > 0) return this._baseDamageMul / 100 + this.damagePerStatus * this.condiOverStatusCount;
    return this._baseDamageMul / 100;
  }

  /**
   * 期望的异常状态种类数（用于枪炮 CO）。
   * 直接按触发分布计算，避免与 recalcStatusInfo 读取 baseDamage 时互相依赖。
   */
  get condiOverStatusCount() {
    return (this.calcCondiOver ? this.averageProcCoverage : 0) + this._extraStatusCount;
  }

  /** 当前面板是否带有病毒伤害 */
  get hasViralDamage() {
    return this.baseDmg.some(([name, value]) => name === "Viral" && value > 0);
  }
  /** 当前面板是否带有冰冻伤害 */
  get hasColdDamage() {
    return this.baseDmg.some(([name, value]) => name === "Cold" && value > 0);
  }
  /** 有效病毒层数（上限 10） */
  get viralStatusStacks() {
    return Math.max(0, Math.min(10, Math.floor(Number(this.viralStacks) || 0)));
  }
  /** 有效冰冻层数（上限 10） */
  get coldStatusStacks() {
    return Math.max(0, Math.min(10, Math.floor(Number(this.coldStacks) || 0)));
  }
  /**
   * 病毒异常对「生命」的伤害倍率（Wiki）：
   * 1 层 = ×2；之后每层 +0.25x，10 层 = ×4.25。
   * 与其它伤害加成相乘，只在开启元素增伤时生效。
   */
  get viralDamageMul() {
    if (!this.useElementalBonus || (!this.hasViralDamage && !this.preserveViralElement)) return 1;
    const stacks = this.viralStatusStacks;
    return stacks > 0 ? 2 + 0.25 * (stacks - 1) : 1;
  }
  /** 当前模式是否为范围伤害（冰冻的暴击伤害加成不作用于 AoE） */
  get isAreaDamageMode() {
    const name = this.mode?.name || "";
    return this.mode?.type === "area" || /\b(AoE|Area|Radial Attack|Explosion|Cloud)\b/i.test(name);
  }
  /** 当前选择的是否为灵化形态（含灵化形态的衍生攻击） */
  get isIncarnonForm() {
    const mode = this.mode;
    return /incarnon|灵化/i.test(`${mode?.name || ""} ${mode?.locName || ""}`);
  }
  /**
   * 冰冻异常提供的暴击伤害倍率加值（Wiki）：
   * 1~9 层 0.10x、0.15x ... 0.50x；第 10 层冻结时 +1.0x。
   * 与暴击伤害 MOD 加算，在暴击层级计算前生效。
   */
  get coldCritDamageBonus() {
    if (!this.useElementalBonus || (!this.hasColdDamage && !this.preserveColdElement) || this.isAreaDamageMode) return 0;
    const stacks = this.coldStatusStacks;
    if (stacks <= 0) return 0;
    return stacks >= 10 ? 1 : 0.1 + 0.05 * (stacks - 1);
  }
  /** 额外暴击伤害倍率加值（供基类暴击倍率统一计算） */
  get extraCritMulAdd() {
    return this.coldCritDamageBonus + this._critMulAdd;
  }
  /**
   * 在 MOD 收益试算（卸下 MOD 的基准配卡）上固定当前的目标异常状态。
   * 否则卸下唯一的病毒/冰冻元素来源时，基准伤害会意外失去易伤倍率，
   * 导致该 MOD 的边际收益被严重夸大。
   */
  freezeElementalStatusForBenchmark() {
    this.preserveViralElement = this.useElementalBonus && this.hasViralDamage;
    this.preserveColdElement = this.useElementalBonus && this.hasColdDamage;
  }

  /** [overwrite] 全局伤害增幅倍率（GunCO 已在 baseDamageMul 中计算） */
  get overallMul() {
    return this._overallMul / 100;
  }

  /** [overwrite] 总伤害倍率会乘上目标病毒的易伤倍率（仅对生命） */
  get totalDamageMul() {
    return this.critDamageMul * this.overallMul * this.enemyDmgMul * this.viralDamageMul;
  }
  get totalDamageMulFloor() {
    return this.critDamageMulFloor * this.overallMul * this.enemyDmgMul * this.viralDamageMul;
  }
  get totalDamageMulCeil() {
    return this.critDamageMulCeil * this.overallMul * this.enemyDmgMul * this.viralDamageMul;
  }

  /** [overwrite] 平均暴击区增幅倍率 */
  get critDamageMul() {
    const withCritLevelUp = (chance: number) => {
      // 私法系列的暴击强化：白字无加成，按当前暴击率放大
      const upLvlChance = chance >= 1 ? this.critLevelUpChance : chance * this.critLevelUpChance;
      return chance + upLvlChance;
    };
    // 普通命中与弱点命中分别计算；弱点暴击率加成只在弱点命中时生效
    const body = this.calcCritDamage(withCritLevelUp(this.calcCritChanceAt(0)), this.critMul, 0, this.headShotMul);
    const p = this.headShotChance;
    if (p <= 0) return body;
    const weakPoint = this.calcCritDamage(withCritLevelUp(this.calcCritChanceAt(1)), this.critMul, 1, this.headShotMul);
    return body * (1 - p) + weakPoint * p;
  }
  /** 命中弱点时的平均暴击区增幅倍率 */
  get weakPointCritDamageMul() {
    const chance = this.weakPointCritChance;
    const upLvlChance = chance >= 1 ? this.critLevelUpChance : chance * this.critLevelUpChance;
    return this.calcCritDamage(chance + upLvlChance, this.critMul, 1, this.headShotMul);
  }
  /** 弱点命中时的总伤害增幅倍率 */
  get weakPointTotalDamageMul() {
    return this.weakPointCritDamageMul * this.overallMul * this.enemyDmgMul * this.viralDamageMul;
  }
  /** 弱点伤害（假设每发都命中弱点） */
  get weakPointDamage() {
    return this.panelDamage * this.weakPointTotalDamageMul;
  }
  /** 弱点爆发伤害（假设每发都命中弱点） */
  get weakPointBurstDamage() {
    return hAccMul(this.weakPointDamage, this.burstSampleFireRate);
  }
  /** 弱点持续伤害（假设每发都命中弱点） */
  get weakPointSustainedDamage() {
    return hAccMul(hAccMul(this.weakPointDamage, this.sustainedfirstAmmoMul), this.sustainedFireRate);
  }
  /** 原始弱点暴击区增幅倍率 */
  get oriWeakPointCritDamageMul() {
    return this.calcCritDamage(this.mode.critChance, this.mode.critMul + this.extraCritMulAdd, 1, this.oriHeadShotMul);
  }
  /** 原始弱点伤害 */
  get oriWeakPointDamage() {
    return this.originalDamage * this.oriWeakPointCritDamageMul * this.viralDamageMul;
  }
  /** [overwrite] 原始总伤也受当前病毒易伤基准影响 */
  get oriTotalDamage() {
    return this.originalDamage * this.oriCritDamageMul * this.viralDamageMul;
  }
  /** 原始弱点爆发伤害 */
  get oriWeakPointBurstDamage() {
    return hAccMul(this.oriWeakPointDamage, this.oriBurstSampleFireRate);
  }
  /** 原始弱点持续伤害 */
  get oriWeakPointSustainedDamage() {
    return hAccMul(this.oriWeakPointDamage, this.oriSustainedFireRate);
  }
  /** 平均射速增幅倍率  */
  get sustainedFireRateMul() {
    return (60 / this.mode.fireRate + (this.weapon.reload || 0) / (this.baseMagazineSize || 1)) * this.sustainedFireRate;
  }
  /** 原平均射速 = 弹匣 ÷ ((弹匣 − 1) ÷ 射速 + 装填) */
  get oriSustainedFireRate() {
    const r = this.weapon.reload;
    const magazine = this.baseMagazineSize;
    const f = this.mode.fireRate / 60;
    const m = Math.max(1, this.getShotsPerMagazine(magazine));
    if (this.mode.type === "charge") return 1 / (1 / f + r / m);
    return (m * f) / (m - 1 + Math.max(1, r * f));
  }

  /** 有效弹匣容量 */
  get effectiveMagazineSize() {
    return Math.max(1, this.shotsPerMagazine);
  }
  /**
   * [overwrite] 平均射速
   * <version1> = 1/(1/射速+装填/弹匣)
   * <version2> = mf/(m-1+max(1,rf))
   */
  get sustainedFireRate() {
    const { fireRate: f, reloadTime: r, effectiveMagazineSize: m } = this;
    if (this.mode.type === "charge") return 1 / (1 / f + r / m);
    return (m * f) / (m - 1 + Math.max(1, r * f));
  }
  /** 持续伤害增幅倍率  */
  get sustainedDamageMul() {
    return hAccMul(this.totalDamageMul, this.sustainedFireRateMul);
  }
  /** 原爆发伤害 */
  get oriBurstDamage() {
    return hAccMul(this.oriTotalDamage, this.oriBurstSampleFireRate);
  }

  // 首发相关
  /** 第一发子弹伤害 */
  get firstAmmoDamage() {
    return hAccMul(this.totalDamage, this.firstAmmoMul);
  }
  /** 无模型第一发子弹伤害 */
  get firstAmmoDamageRaw() {
    return hAccMul(this.totalDamageRaw, this.firstAmmoMul);
  }
  /** 持续输出首发增幅 = 1 + 首发 / 弹匣 */
  get sustainedfirstAmmoMul() {
    return 1 + (this.firstAmmoMul - 1) / this.magazineSize;
  }
  /** 所有伤害(首发) */
  get totalDmgFirst() {
    return this.baseDmg.map(([i, v]) => [i, (v * this.firstAmmoDamage) / this.extraDmgMul] as [string, number]).filter(v => v[1] > 0) as [string, number][];
  }
  /** 无模型所有伤害(首发) */
  get totalDmgFirstRaw() {
    return this.baseDmg.map(([i, v]) => [i, (v * this.firstAmmoDamageRaw) / this.extraDmgMul] as [string, number]).filter(v => v[1] > 0) as [string, number][];
  }
  /** 计算首发的总伤害 */
  get totalDamageAvg() {
    return hAccMul(this.totalDamage, this.sustainedfirstAmmoMul);
  }

  /** 爆发伤害 */
  get burstDamage() {
    return hAccMul(this.totalDamage, this.burstSampleFireRate);
  }

  /** 爆发取样等效射速 */
  get burstSampleFireRate() {
    const { fireRate: f, reloadTime: r, effectiveMagazineSize: m, burstSampleSize: b } = this;
    if (!b) return f;
    const isCharge = this.mode.type === "charge";
    let ar = isCharge ? m / f : (m - 1) / f, // 射完子弹需要的时间
      rt = isCharge ? m / f + r : (m - 1) / f + r; // 整个周期需要的时间
    // 时间不足射完弹匣
    if (b < ar) {
      return f;
    } //时间刚好射完弹匣
    else if (b < rt) {
      return m / b;
    } // 射完换了弹还在射
    else {
      const rs = ~~(b / rt); // 总共射了几轮
      const rr = b - rs * rt; // 还剩多少时间
      return (m * rs + (isCharge ? Math.floor : Math.ceil)(rr * f)) / b;
    }
  }

  /** 原爆发取样等效射速 */
  get oriBurstSampleFireRate() {
    const r = this.weapon.reload;
    const magazine = this.baseMagazineSize;
    const f = this.mode.fireRate / 60;
    const b = this.burstSampleSize;
    if (!b) return f;
    const m = Math.max(1, this.getShotsPerMagazine(magazine));
    const isCharge = this.mode.type === "charge";
    let ar = isCharge ? m / f : (m - 1) / f, // 射完子弹需要的时间
      rt = isCharge ? m / f + r : (m - 1) / f + r; // 整个周期需要的时间
    // 时间不足射完弹匣
    if (b < ar) {
      return f;
    } //时间刚好射完弹匣
    else if (b < rt) {
      return m / b;
    } // 射完换了弹还在射
    else {
      const rs = ~~(b / rt); // 总共射了几轮
      const rr = b - rs * rt; // 还剩多少时间
      return (m * rs + (isCharge ? Math.floor : Math.ceil)(rr * f)) / b;
    }
  }

  /** 原持续伤害 */
  get oriSustainedDamage() {
    return hAccMul(this.oriTotalDamage, this.oriSustainedFireRate);
  }
  /** 持续伤害 */
  get sustainedDamage() {
    return hAccMul(this.totalDamageAvg, this.sustainedFireRate);
  }
  /** [overwrite] 用于比较的伤害 */
  get compareDamage() {
    switch (this.compareMode) {
      case GunCompareMode.TotalDamage:
        return this.totalDamageAvg;
      case GunCompareMode.WeakPointDamage:
        return this.weakPointDamage;
      case GunCompareMode.WeakPointBurstDamage:
        return this.weakPointBurstDamage;
      case GunCompareMode.WeakPointSustainedDamage:
        return this.weakPointSustainedDamage;
      case GunCompareMode.FirstAmmoDamage:
        return this.firstAmmoDamage;
      case GunCompareMode.BurstDamage:
        return this.burstDamage;
      default:
        return this.sustainedDamage;
    }
  }

  /** [overwrite] 额外触发几率 */
  get extraProcChance() {
    let epc = this._extraProcChance;
    if (this.slashWhenCrit) epc = epc.concat([["Slash", (this.critChance > 1 ? 1 : this.critChance) * this._slashWhenCrit]]);
    return epc.map(v => [v[0], v[1] / 100] as [string, number]);
  }

  // ### 基类方法 ###

  /** [overwrite] 检测当前MOD是否可用 */
  isValidMod(mod: NormalMod, replacing: NormalMod = null) {
    if (!super.isValidMod(mod, replacing)) return false;
    if (!this.useAcolyteMods && AcolyteModsList.some(v => v === mod.id)) return false;
    if (!this.useHunterMunitions && "Hunter Munitions" === mod.id) return false;
    if (i18n.locale !== "zh-CY" && "Primed Charged Chamber" === mod.id) return false;
    // 集团海克屏蔽散射正义
    if (this.weapon.name === "Vaykor Hek" && mod.id === "Scattered Justice") return false;
    return true;
  }

  /** [overwrite] 检测当前MOD是否不自动使用 */
  isNoNeedMod(mod: NormalMod) {
    if (!this.useHeavyCaliber && "Heavy Caliber" === mod.id) return true;
    if (!this.usePrimedChamber && ("Primed Chamber" === mod.id || "Primed Charged Chamber" === mod.id)) return true;
    if (!this.useDeadlyEfficiency && "Deadly Efficiency" === mod.id) return true;
    return false;
  }

  /** [overwrite] 私法组合：每张私法 MOD（含 Exilus 的私法补给）提供 5% 暴击强化 */
  protected applySetBonuses() {
    super.applySetBonuses();
    const count = this.getSetCount("Vigilante Set");
    if (count > 0) this._critLevelUpChance = hAccSum(this._critLevelUpChance, count * 5);
  }

  /** 重置所有属性增幅器 */
  reset() {
    super.reset();
    this._fireRateMul = 100;
    this._magazineMul = 100;
    this._reloadSpeedMul = 100;
    this._maxAmmoMul = 100;
    this._punchThrough = 0;
    this._zoomMul = 100;
    this._projectileSpeedMul = 100;
    this._recoilMul = 100;
    this._critLevelUpChance = 0;
    this._firstAmmoMul = 100;
    this._slashWhenCrit = 0;
    this._damagePerStatus = 0;
    this._extraStatusCount = 0;
    this._ammoEfficiency = 0;

    // 开镜加成

    if (this.zoomLevel) {
      const zoom = this.weapon.zoom[this.zoomLevel - 1];
      map(zoom.props, (v, n) => this.applyProp(null, n, v));
    }
  }

  /**
   * 应用类型化的增幅器/文物属性。文物资料和 resolver 不再使用旧 Mod 的 0/1/2/D/S 属性码。
   * relative 的数值是百分数（60 = +60%），multiply 是独立乘区倍率（3 = ×3）。
   */
  applyAmpStat(stat: AmpEffectStat, value: number, operation: "relative" | "multiply" = "relative") {
    if (operation === "multiply" && stat === "ampFinalMultiplier") {
      this._overallMul *= value;
      return;
    }
    switch (stat) {
      case "ampBaseDamage":
        this._baseDamageMul += value;
        break;
      case "ampStatusChance":
        this._procChanceMul += value;
        break;
      case "ampStatusDamage":
        this._procDamageMul += value;
        break;
      case "ampMultishot":
        this._multishotMul = hAccSum(this._multishotMul, value);
        break;
      case "ampFireRate":
        this._fireRateMul = hAccSum(this._fireRateMul, value);
        break;
      case "ampAmmoEfficiency":
        this._ammoEfficiency = hAccSum(this._ammoEfficiency, value);
        break;
      case "ampCritChance":
        this._critChanceMul += value;
        break;
      case "ampCritDamage":
        this._critMulMul += value;
        break;
      case "ampMaxEnergy":
        this._magazineMul = hAccSum(this._magazineMul, value);
        break;
      case "ampEnergyRegen":
        this._reloadSpeedMul = hAccSum(this._reloadSpeedMul, value);
        break;
      case "ampFinalMultiplier":
        this._overallMul = (this._overallMul * (100 + value)) / 100;
        break;
    }
  }
  /**
   * 自动按武器属性填充MOD
   * @param slots 可用的插槽数
   * @param useRiven 是否使用紫卡 0=不用 1=自动选择 2=必须用
   */
  fill(slots = 8, useRiven = 0) {
    if (this.useHunterMunitions === 2) this.applyMod(NormalModDatabase.find(v => v.id === "Hunter Munitions"));
    super.fill(slots, useRiven);
  }
  /**
   * 应用枪属性
   * @param mod MOD
   * @param pName 属性id或名称
   * @param pValue 属性值
   */
  applyProp(mod: NormalMod, pName: string, pValue: number) {
    switch (pName) {
      case "S":
        /* 多重射击 multiShot */ this._multishotMul = hAccSum(this._multishotMul, pValue);
        break;
      case "R":
        /* 射速 fireRate */ this._fireRateMul = hAccSum(this._fireRateMul, this.weapon.tags.has("Bow") ? 2 * pValue : pValue);
        break;
      case "L":
        /* 弹匣容量 magazine */ this._magazineMul = hAccSum(this._magazineMul, pValue);
        break;
      case "bL":
        /* 基础弹匣容量 magazine */ this._magazineMul = hAccSum(this._magazineMul, (pValue / this.weapon.magazine) * 100);
        break;
      case "F":
        /* 装填速度 reloadSpeed */ this._reloadSpeedMul = hAccSum(this._reloadSpeedMul, pValue);
        break;
      case "M":
        /* 弹药最大值 maxAmmo' */ this._maxAmmoMul = hAccSum(this._maxAmmoMul, pValue);
        break;
      case "P":
        /* 穿透 punchThrough */ this._punchThrough = hAccSum(this._punchThrough, pValue);
        break;
      case "H":
        /* 变焦 zoom */ this._zoomMul = hAccSum(this._zoomMul, pValue);
        break;
      case "V":
        /* 投射物速度 projectileSpeed */ this._projectileSpeedMul = hAccSum(this._projectileSpeedMul, pValue);
        break;
      case "Z":
        /* 后坐力 recoil */ this._recoilMul = hAccSum(this._recoilMul, pValue);
        break;
      case "ac":
        /* 暴击时触发切割伤害 slashWhenCrit */ this._slashWhenCrit = hAccSum(this._slashWhenCrit, pValue);
        break;
      case "ce":
        /* 暴击强化 critLevelUpChance */ this._critLevelUpChance = hAccSum(this._critLevelUpChance, pValue);
        break;
      case "fsb":
        /* 第一发子弹伤害加成 firstAmmoMul */ this._firstAmmoMul = hAccSum(this._firstAmmoMul, pValue);
        break;
      case "ae":
        /* 弹药效率（百分比，多个来源加算，75 封顶） */ this._ammoEfficiency = hAccSum(this._ammoEfficiency, pValue);
        break;
      case "eed":
        /* 电击伤害 */ this.mode.prjSpeed
          ? (this.electricityMul = hAccSum(this._electricityMul, pValue))
          : this.applyStandaloneElement("Electricity", pValue / 100);
        break;
      case "efd":
        /* 火焰伤害 */ this.mode.prjSpeed ? (this.heatMul = hAccSum(this._heatMul, pValue)) : this.applyStandaloneElement("Heat", pValue / 100);
        break;
      case "etd":
        /* 毒素伤害 */ this.mode.prjSpeed ? (this.toxinMul = hAccSum(this._toxinMul, pValue)) : this.applyStandaloneElement("Toxin", pValue / 100);
        break;
      case "ar":
        /* + Range (nopercent) */ this._rangeLimitAdd = hAccSum(this._rangeLimitAdd, pValue);
        break;
      case "vte":
        /* 虚空转换电击 voidConvs */ this._voidConvs.push(["Electricity", pValue]);
        break;
      case "vtv":
        /* 虚空转换病毒 voidConvs */ this._voidConvs.push(["Viral", pValue]);
        break;
      case "vtp":
        /* 虚空转换穿刺 voidConvs */ this._voidConvs.push(["Puncture", pValue]);
        break;
      case "vth":
        /* 虚空转换火焰 voidConvs */ this._voidConvs.push(["Heat", pValue]);
        break;
      case "ga":
        /* 镀层异况 */ this._damagePerStatus = this._damagePerStatus += pValue;
        break;
      case "esc":
        /* 异况数量 */ this._extraStatusCount = this._extraStatusCount += pValue;
        break;
      default:
        super.applyProp(mod, pName, pValue);
    }
  }
}
