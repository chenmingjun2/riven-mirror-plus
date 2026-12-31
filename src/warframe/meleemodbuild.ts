import { compact } from "lodash-es";
import { Enemy, NormalModDatabase, NormalMod, Weapon } from "./codex";
import { ModBuild } from "./modbuild";
import { RivenMod } from "./rivenmod";

/** 震地模式是独立的武器 mode；按需构建并缓存带全部 Mod/加成、但切换了首元素与暴击参数的视图。 */
const slamBuildCache = new WeakMap<
  object,
  { slam?: MeleeModBuild; heavySlam?: MeleeModBuild; modeIndex?: number; damageModel?: unknown }
>();

export enum MeleeCompareMode {
  TotalDamage, // 平砍DPH
  SlideDamage, // 滑砍DPH
  TotalDamagePS, // 平砍DPS
  SlideDamagePS, // 滑砍DPS
  HeavyDamage, // 重击DPH
  SlamDamage, // 普通震地DPH
  HeavySlamDamage, // 重击震地DPH
}
export interface MeleeModBuildOptions {
  compareMode?: MeleeCompareMode;
  comboLevel?: number;
  /** 镀层MOD的近战击杀层数（0–4，共用） */
  galvanizedStacks?: number;
  allowElementTypes?: string[];
  isUseFury?: boolean;
  isUseStrike?: boolean;
  extraBaseDamage?: number;
  extraOverall?: number;
  target?: Enemy;
  requireRange?: boolean;
  requireCombo?: boolean;
  calcCondiOver?: boolean;
  modeIndex?: number;
}

export class MeleeModBuild extends ModBuild {
  weapon: Weapon;
  // 属性增幅器
  private _rangeAdd = 0;
  private _initialCombo = 0;
  private _comboEffMul = 100;
  private _comboDurationAdd = 0;
  private _comboDurationMul = 100;
  private _slideCritChanceMul = 0;
  private _execDmgMul = 100;
  private _comboCritChanceMul = 0;
  private _comboDamageMul = 0;
  private _comboProcChanceMul = 0;
  private _stealthDamageMul = 0;
  private _damagePerStatus = 0;
  private _extraStatusCount = 0;
  private _heavyBaseDamageMul = 0;
  /** 仅对下一次重击生效的暴击率加成（近战憎恶） */
  private _heavyCritChanceMul = 0;
  /** 近战刃影（Melee Duplicate）的第二次攻击触发几率；只对基础暴击（黄暴）生效 */
  private _duplicateOnBaseCritChance = 0;
  private _windUpMul = 0;
  /** 震地伤害独立乘区：Seismic Wave、Nira's Set、裂罅震地词条、震地类 Buff，按合计%增加。 */
  private _slamDamageMul = 0;
  /** 镀层斩铁 / 镀层增幅线圈 / 镀层元素师的近战击杀增益层数 */
  galvanizedStacks = 4;

  /** 范围增幅倍率 */
  get rangeAdd() {
    return this._rangeAdd;
  }
  /** 初始连击 */
  get initialCombo() {
    return this._initialCombo;
  }
  /** 初始连击提供的保底连击倍率（每 20 点提升 1x，上限 12x） */
  get initialComboMultiplier() {
    return Math.min(12, 1 + Math.floor(Math.max(0, this.initialCombo) / 20));
  }
  /** 连击效率 */
  get comboEffMul() {
    return this._comboEffMul / 100;
  }
  /** 重击效率：重击后保留的连击比例，上限 90% */
  get heavyAttackEfficiency() {
    return Math.max(0, Math.min(0.9, this._comboEffMul / 100 - 1));
  }

  /** 连击时间增值 */
  get comboDurationAdd() {
    return this._comboDurationAdd / 100;
  }
  /** 滑行暴击增值 */
  get slideCritChanceMul() {
    return this._slideCritChanceMul / 100;
  }
  /** 处决伤害增幅倍率 */
  get execDmgMul() {
    return this._execDmgMul < 0 ? 0 : this._execDmgMul / 100;
  }
  /** 连击数增加暴击率 */
  get comboCritChanceMul() {
    return this._comboCritChanceMul / 100;
  }
  /** 连击数增加最终伤害 */
  get comboDamageMul() {
    return this._comboDamageMul / 100;
  }
  /** 连击数增加触发率 */
  get comboProcChanceMul() {
    return this._comboProcChanceMul / 100;
  }
  /** 偷袭伤害 */
  get stealthDamageMul() {
    return this._stealthDamageMul < 0 ? 0 : this._stealthDamageMul / 100;
  }
  /** 每个状态额外伤害(异况量化) */
  get damagePerStatus() {
    return (this._damagePerStatus + this._incarnonConditionOverload) / 100;
  }

  // 额外参数
  /** 异况触发量 */
  statusCount = 2;
  /** 自动加载范围卡 */
  requireRange = true;
  /** 自动加载连击卡 */
  requireCombo = true;
  /** 属性期望套用到异况加成 */
  calcCondiOver = true;

  constructor(weapon: Weapon = null, riven: RivenMod = null, options: MeleeModBuildOptions = null, fast = false) {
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
    // 自动配卡优化
    this.requireCombo = !this.weapon.tags.has("Virtual");
    this.requireRange = true;
    if (options) {
      this.options = options;
    }
    // 初始化默认槽位极性（未安装 MOD 时也需要显示武器自带极性）
    this.recalcPolarizations();
  }

  set options(options: MeleeModBuildOptions) {
    this.compareMode = typeof options.compareMode !== "undefined" ? options.compareMode : this.compareMode;
    this.comboLevel = typeof options.comboLevel !== "undefined" ? options.comboLevel : this.comboLevel;
    this.galvanizedStacks = typeof options.galvanizedStacks !== "undefined" ? options.galvanizedStacks : this.galvanizedStacks;
    this.allowElementTypes = typeof options.allowElementTypes !== "undefined" ? options.allowElementTypes : this.allowElementTypes;
    this.extraBaseDamage = typeof options.extraBaseDamage !== "undefined" ? options.extraBaseDamage : this.extraBaseDamage;
    this.extraOverall = typeof options.extraOverall !== "undefined" ? options.extraOverall : this.extraOverall;
    this.target = typeof options.target !== "undefined" ? options.target : this.target;
    this.requireRange = typeof options.requireRange !== "undefined" ? options.requireRange : this.requireRange;
    this.requireCombo = typeof options.requireCombo !== "undefined" ? options.requireCombo : this.requireCombo;
    this.calcCondiOver = typeof options.calcCondiOver !== "undefined" ? options.calcCondiOver : this.calcCondiOver;
    this.modeIndex = typeof options.modeIndex !== "undefined" ? options.modeIndex : this.modeIndex;
  }

  get options(): MeleeModBuildOptions {
    return {
      compareMode: this.compareMode,
      comboLevel: this.comboLevel,
      galvanizedStacks: this.galvanizedStacks,
      allowElementTypes: this.allowElementTypes,
      extraBaseDamage: this.extraBaseDamage,
      extraOverall: this.extraOverall,
      target: this.target,
      requireRange: this.requireRange,
      requireCombo: this.requireCombo,
      calcCondiOver: this.calcCondiOver,
      modeIndex: this.modeIndex,
    };
  }

  /** 计算输入变化后，丢弃按其他攻击模式构建的震地视图 */
  calcMods() {
    slamBuildCache.delete(this);
    super.calcMods();
    // Nira's Contempt 是近战 MOD；它每装备 1 张，同样提供 Nira's Set 的 +150% 震地伤害
    const niraMeleeMods = this._mods.filter(mod => mod?.id === "Nira's Contempt").length;
    if (niraMeleeMods) this._slamDamageMul += niraMeleeMods * 150;
  }

  // ### 计算属性 ###

  /** 范围 */
  get range() {
    return (this.weapon.meleeRange || 0) + this.rangeAdd + this._incarnonRangeAdd;
  }

  /** 原范围 */
  get originalRange() {
    return this.weapon.meleeRange || 0;
  }

  get slideMode() {
    return this.compareMode === MeleeCompareMode.SlideDamage || this.compareMode === MeleeCompareMode.SlideDamagePS;
  }

  get heavyMode() {
    return this.compareMode === MeleeCompareMode.HeavyDamage;
  }
  /** 普通震地攻击在 weapon.modes 中的索引；没有该攻击模式时为 -1 */
  get slamModeIndex() {
    return (this.weapon?.modes || []).findIndex(mode => (mode.name || "").toLowerCase() === "slam attack");
  }
  /** 重击震地攻击在 weapon.modes 中的索引 */
  get heavySlamModeIndex() {
    return (this.weapon?.modes || []).findIndex(mode => (mode.name || "").toLowerCase() === "heavy slam attack");
  }
  get hasSlamAttack() {
    return this.slamModeIndex >= 0;
  }
  get hasHeavySlamAttack() {
    return this.heavySlamModeIndex >= 0;
  }
  /** 震地伤害独立乘区倍率（1 + 震地MOD/加成合计%） */
  get slamDamageMul() {
    return 1 + this._slamDamageMul / 100;
  }

  /** 滑行攻击倍率 */
  get slideAttackMul() {
    return this.weapon.slideAttack;
  }
  /** 滑行攻击倍率 */
  get heavyAttackMul() {
    return this.weapon.heavyAttack;
  }

  /** 当前实际使用的连击倍率：手动连击倍率与初始连击保底倍率取较高者 */
  get comboMulti() {
    return Math.max(this.comboLevel * 2 || 1, this.initialComboMultiplier);
  }
  /** 连击倍率相对 1x 的增量（Blood Rush / Weeping Wounds 公式中的 Combo Multi - 1） */
  get comboMul() {
    return this.comboMulti - 1;
  }
  /** 连击数增加暴击率 */
  get comboCritChance() {
    return this.comboMul * this.comboCritChanceMul;
  }
  /** 连击数增加最终伤害 */
  get comboDamage() {
    return this.comboMul * this.comboDamageMul;
  }
  /** 连击数增加触发率 */
  get comboProcChance() {
    return this.comboMul * this.comboProcChanceMul;
  }
  /** [overwrite] 暴击率 */
  get critChance() {
    return this.heavyMode ? this.heavyCritChance : this.slideMode ? this.slideCritChance : this.normalCritChance;
  }
  /** 平砍暴击率 */
  get normalCritChance() {
    return Math.max(
      0,
      this.critChanceLock != -1
        ? this.critChanceLock // Locked
        : (Math.max(0, this.mode.critChance + this._incarnonBaseCritChanceAdd) * (this.critChanceMul + this.comboCritChance) + this.critChanceAdd) *
            this.finalCritChanceMul +
            this._incarnonCritChanceAfterMods
    );
  }
  /** 滑行暴击率 */
  get slideCritChance() {
    return Math.max(
      0,
      this.critChanceLock != -1
        ? this.critChanceLock // Locked
        : (Math.max(0, this.mode.critChance + this._incarnonBaseCritChanceAdd) * (this.critChanceMul + this.slideCritChanceMul + this.comboCritChance) +
            this.critChanceAdd) *
            this.finalCritChanceMul +
            this._incarnonCritChanceAfterMods
    );
  }
  /** 重击暴击率 */
  get heavyCritChance() {
    return Math.max(
      0,
      this.critChanceLock != -1
        ? this.critChanceLock // Locked
        : (this.mode.critChance + this._incarnonBaseCritChanceAdd) * ((this.critChanceMul + this._heavyCritChanceMul - 1) * 2 + 1 + this.comboCritChance) +
            this.critChanceAdd +
            this._incarnonCritChanceAfterMods
    );
  }

  /** [overwrite] 基伤增幅倍率 */
  get baseDamageMul() {
    if (this.damagePerStatus > 0)
      return (
        this._baseDamageMul / 100 + this.damagePerStatus * (this.calcCondiOver ? this.averageProcCoverage + this._extraStatusCount : this._extraStatusCount)
      );
    return this._baseDamageMul / 100;
  }

  /** [overwrite] 近战憎恶只给下一次重击加暴击率，且与 True Steel 等暴击率 MOD 加算 */
  protected applyArcaneEffect(e: any, stacks: number) {
    if (e.kind === "heavy_crit_per_input") {
      if (stacks) this._heavyCritChanceMul += (e.rankMax ?? e.value ?? 0) * stacks * 100;
      return;
    }
    if (e.kind === "duplicate_on_base_crit") {
      if (stacks) this._duplicateOnBaseCritChance = e.rankMax ?? e.rank0 ?? 0;
      return;
    }
    super.applyArcaneEffect(e, stacks);
  }

  /** [overwrite] 真实触发几率 */
  get realProcChance() {
    let s = this.oriRealProcChance * (this.procChanceMul + this.comboProcChance) + this._incarnonStatusAfterMods;

    if (this.procChanceAdd) {
      const nc = 1 - (1 - s) ** this.pellets + this.procChanceAdd;
      s = 1 - (1 - nc) ** (1 / this.pellets);
    }
    return s < 0 ? 0 : s;
  }

  /** [overwrite] 平均暴击区增幅倍率 */
  get critDamageMul() {
    return this.slideMode ? this.slideCritDamageMul : this.normalCritDamageMul;
  }
  /** [overwrite] 平均暴击区增幅倍率(暴击向下取整) */
  get critDamageMulFloor() {
    return this.slideMode
      ? this.calcCritDamage(Math.floor(this.slideCritChance), this.critMul, 0, 2, this.stealthDamageMul)
      : this.calcCritDamage(Math.floor(this.normalCritChance), this.critMul, 0, 2, this.stealthDamageMul);
  }
  /** [overwrite] 平均暴击区增幅倍率(暴击向上取整) */
  get critDamageMulCeil() {
    return this.slideMode
      ? this.calcCritDamage(Math.ceil(this.slideCritChance), this.critMul, 0, 2, this.stealthDamageMul)
      : this.calcCritDamage(Math.ceil(this.normalCritChance), this.critMul, 0, 2, this.stealthDamageMul);
  }
  /** 平砍平均暴击区增幅倍率 */
  get normalCritDamageMul() {
    return this.calcCritDamage(this.normalCritChance, this.critMul, 0, 2, this.stealthDamageMul);
  }
  /** 滑行平均暴击区增幅倍率 */
  get slideCritDamageMul() {
    return this.calcCritDamage(this.slideCritChance, this.critMul, 0, 2, this.stealthDamageMul);
  }
  /** 重击平均暴击区增幅倍率 */
  get heavyCritDamageMul() {
    return this.calcCritDamage(this.heavyCritChance, this.critMul, 0, 2, this.stealthDamageMul);
  }
  /** 重击平均暴击区增幅倍率 */
  get oriHeavyCritDamageMul() {
    return this.calcCritDamage(this.heavyCritChance, this.critMul, 0, 2, this.stealthDamageMul);
  }

  /** 平砍总伤增幅倍率 */
  get normalTotalDamageMul() {
    return this.normalCritDamageMul * this.overallMul * this.enemyDmgMul * (1 + this.comboDamage);
  }
  /** 滑行总伤增幅倍率 */
  get slideTotalDamageMul() {
    return this.slideCritDamageMul * this.overallMul * this.enemyDmgMul * (1 + this.comboDamage);
  }
  /** 重击总伤增幅倍率 */
  get heavyTotalDamageMul() {
    return this.heavyCritDamageMul * this.overallMul * this.enemyDmgMul * (1 + this.comboDamage) * (1 + this.comboMul);
  }
  /** 原重击总伤增幅倍率 */
  get oriHeavyTotalDamageMul() {
    return this.oriCritDamageMul * (1 + this.comboMul);
  }

  /** 每秒总伤害 */
  get totalDamagePS() {
    return this.totalDamage * this.fireRate;
  }
  /** 原每秒总伤害 */
  get oriTotalDamagePS() {
    return (this.oriTotalDamage * this.mode.fireRate) / 60;
  }

  /** 原滑行攻击伤害 */
  get oriSlideDamage() {
    return this.oriTotalDamage * this.slideAttackMul;
  }
  /** 原每秒滑行攻击伤害 */
  get oriSlideDamagePS() {
    return (this.oriSlideDamage * this.mode.fireRate) / 60;
  }

  /** 攻击伤害 */
  get normalDamage() {
    return this.panelDamage * this.normalTotalDamageMul;
  }
  /** 每秒攻击伤害 */
  get normalDamagePS() {
    return this.normalDamage * this.fireRate;
  }
  /** 滑行攻击伤害 */
  get slideDamage() {
    return this.panelDamage * this.slideAttackMul * this.slideTotalDamageMul;
  }
  /** 每秒滑行攻击伤害 */
  get slideDamagePS() {
    return this.slideDamage * this.fireRate;
  }

  /** 重击伤害 */
  get heavyDamage() {
    return this.panelHeavyDamage * this.heavyAttackMul * this.heavyTotalDamageMul;
  }
  /** 原重击伤害 */
  get oriHeavyDamage() {
    return this.originalDamage * this.heavyAttackMul * this.oriHeavyTotalDamageMul;
  }

  /** 面板滑行伤害 */
  get panelSlideDamage() {
    return this.panelDamage * this.slideAttackMul;
  }
  /** 重击面板伤害 */
  get panelHeavyDamage() {
    if (this.damageModel) {
      return this.dmgHeavy.reduce((r, [_, v]) => r + v, 0);
    }
    return this.panelHeavyDamageRaw;
  }
  /** 重击真实伤害模型映射输出 */
  get dmgHeavy() {
    if (this.damageModel)
      return this.damageModel.mapDamage(this.dmgRawHeavy, this.heavyCritChance, this.weapon.tags.has("Sniper") ? 300 : 300 / this.fireRate) as [string, number][];
    return this.dmgRawHeavy;
  }
  /** 重击所有伤害类型面板 */
  get dmgRawHeavy() {
    return this.baseDmg.map(([i, v]) => [i, v * this.panelHeavyBaseDamage] as [string, number]).filter(v => v[1] > 0) as [string, number][];
  }
  /** 重击面板伤害增幅倍率 */
  get heavyPanelDamageMul() {
    return this.heavyBaseDamageMul * this.extraDmgMul;
  }
  /** 重击无模型面板伤害 */
  get panelHeavyDamageRaw() {
    return this.originalDamage * this.heavyPanelDamageMul;
  }
  /** 重击面板基础伤害 */
  get panelHeavyBaseDamage() {
    return this.originalDamage * this.heavyBaseDamageMul;
  }
  /** 重击面板基础伤害增幅倍率 */
  get heavyBaseDamageMul() {
    if (this.damagePerStatus > 0)
      return (
        (this._baseDamageMul + this._heavyBaseDamageMul) / 100 +
        this.damagePerStatus * (this.calcCondiOver ? this.averageProcCoverage + this._extraStatusCount : this._extraStatusCount)
      );
    return (this._baseDamageMul + this._heavyBaseDamageMul) / 100;
  }

  /**
   * 按指定震地攻击的独立 mode 构建一个完整计算结果视图：
   * 保留当前全部 MOD、赋能、灵化、连击与 Buff，仅切换攻击的基础伤害/暴击/触发/元素。
   */
  private getSlamModeBuild(kind: "slam" | "heavySlam"): MeleeModBuild | null {
    const modeIndex = kind === "slam" ? this.slamModeIndex : this.heavySlamModeIndex;
    if (modeIndex < 0) return null;
    let cache = slamBuildCache.get(this);
    if (!cache || cache.modeIndex !== this.modeIndex || cache.damageModel !== this.damageModel) {
      cache = { modeIndex: this.modeIndex, damageModel: this.damageModel };
      slamBuildCache.set(this, cache);
    }
    if (cache[kind]) return cache[kind];
    const nb = this.cloneForCalc();
    nb.compareMode = kind === "slam" ? MeleeCompareMode.TotalDamage : MeleeCompareMode.HeavyDamage;
    nb.modeIndex = modeIndex;
    nb.calcMods();
    cache[kind] = nb;
    return nb;
  }

  /** 震地边缘伤害衰减后的倍率：普通震地通常 50%，重击震地 70% */
  get slamFalloffEndMul() {
    const falloff = this.weapon?.modes?.[this.slamModeIndex]?.falloff;
    return Array.isArray(falloff) && falloff.length >= 3 ? Math.max(0, 1 - falloff[2]) : 1;
  }
  get heavySlamFalloffEndMul() {
    const falloff = this.weapon?.modes?.[this.heavySlamModeIndex]?.falloff;
    return Array.isArray(falloff) && falloff.length >= 3 ? Math.max(0, 1 - falloff[2]) : 1;
  }

  /** 普通震地中心伤害（武器该模式的撞地伤害 × 常规近战加成 × 震地独立乘区） */
  get slamDamage() {
    const b = this.getSlamModeBuild("slam");
    return b ? b.normalDamage * b.slamDamageMul : 0;
  }
  /** 普通震地边缘伤害（按武器模式的 falloff 衰减） */
  get slamDamageMin() {
    return this.slamDamage * this.slamFalloffEndMul;
  }
  get oriSlamDamage() {
    const b = this.getSlamModeBuild("slam");
    return b ? b.oriTotalDamage : 0;
  }

  /** 重击震地中心伤害：重击震地模式自带 3x 基础伤害，再吃连击倍率与重击加成，不再乘武器普通重击倍率 */
  get heavySlamDamage() {
    const b = this.getSlamModeBuild("heavySlam");
    return b ? b.panelHeavyDamage * b.heavyTotalDamageMul * b.slamDamageMul : 0;
  }
  /** 重击震地边缘伤害 */
  get heavySlamDamageMin() {
    return this.heavySlamDamage * this.heavySlamFalloffEndMul;
  }
  get oriHeavySlamDamage() {
    const b = this.getSlamModeBuild("heavySlam");
    return b ? b.oriTotalDamage * b.comboMulti : 0;
  }

  /** [overwrite] 用于比较的伤害 */
  get compareDamage() {
    switch (this.compareMode) {
      case MeleeCompareMode.TotalDamage:
        return this.normalDamage;
      case MeleeCompareMode.SlideDamage:
        return this.slideDamage;
      case MeleeCompareMode.HeavyDamage:
        return this.heavyDamage;
      case MeleeCompareMode.SlamDamage:
        return this.slamDamage;
      case MeleeCompareMode.HeavySlamDamage:
        return this.heavySlamDamage;
      default:
      case MeleeCompareMode.TotalDamagePS:
        return this.normalDamagePS;
      case MeleeCompareMode.SlideDamagePS:
        return this.slideDamagePS;
    }
  }

  // ### 基类方法 ###

  /**
   * [overwrite] 计算暴击伤害 (近战偷袭)
   * @param m 暴击率
   * @param n 暴击倍率
   * @param p 爆头几率 [=0]
   * @param v 爆头倍率 [=2]
   * @param s 偷袭倍率 [=0]
   */
  calcCritDamage(m: number, n: number, p = 0, v = 2, s = 0) {
    const base = super.calcCritDamage(m, n, p, v) + s;
    if (!this._duplicateOnBaseCritChance) return base;
    // 刃影只复制基础暴击（1 级黄暴）。第二次伤害重新判定暴击层级，
    // 其期望倍率与普通攻击相同：1 + c × (d - 1)。因此这里把黄暴概率乘在基础期望上。
    const yellowChance = m < 1 ? Math.max(0, m) : m < 2 ? 2 - m : 0;
    return base * (1 + this._duplicateOnBaseCritChance * yellowChance);
  }

  /** [overwrite] 检测当前MOD是否可用 */
  isValidMod(mod: NormalMod, replacing: NormalMod = null) {
    if (!super.isValidMod(mod, replacing)) return false;
    if (this.weapon.tags.has("Exalted") && !this.weapon.tags.has("Virtual")) {
      return !["Weeping Wounds", "Blood Rush", "Maiming Strike", "Focused Defense"].includes(mod.id);
    }
    return true;
  }

  /** [overwrite] 角斗士组合：每张角斗士 MOD 提供 10% 连击暴击率 */
  protected applySetBonuses() {
    super.applySetBonuses();
    const count = this.getSetCount("Gladiator Set");
    if (count > 0) this._comboCritChanceMul += count * 10;
  }

  /** [overwrite] 重置所有属性增幅器 */
  reset() {
    super.reset();
    this._rangeAdd = 0;
    this._initialCombo = 0;
    this._comboEffMul = 100;
    this._comboDurationAdd = 0;
    this._comboDurationMul = 100;
    this._slideCritChanceMul = 0;
    this._execDmgMul = 100;
    this._comboCritChanceMul = 0;
    this._comboDamageMul = 0;
    this._comboProcChanceMul = 0;
    this._stealthDamageMul = 0;
    this._damagePerStatus = 0;
    this._extraStatusCount = 0;
    this._heavyBaseDamageMul = 0;
    this._heavyCritChanceMul = 0;
    this._duplicateOnBaseCritChance = 0;
    this._windUpMul = 0;
    this._slamDamageMul = 0;
  }

  /**
   * [overwrite] 应用通用属性
   * @param mod MOD
   * @param pName 属性id或名称
   * @param pValue 属性值
   */
  applyProp(mod: NormalMod, pName: string, pValue: number) {
    // 镀层三件套的「近战消灭时」属性：按共同层数叠加，而不是按固定一层常驻
    const galvanizedStacks = Math.max(0, Math.min(4, Math.floor(Number(this.galvanizedStacks) || 0)));
    if (mod?.id === "Galvanized Steel" && pName === "1") {
      this._critMulMul += pValue * galvanizedStacks;
      return;
    }
    if (mod?.id === "Galvanized Reflex" && pName === "B") {
      this._initialCombo += pValue * galvanizedStacks;
      return;
    }
    if (mod?.id === "Galvanized Elementalist" && pName === "2") {
      this._procChanceMul += pValue * galvanizedStacks;
      return;
    }
    switch (pName) {
      case "T":
        /* 攻击范围 range */ this._rangeAdd += pValue;
        break;
      case "swp":
        /* 挥击：额外敌人数量与攻击范围线性对应，每名额外敌人 +0.5m */
        this._rangeAdd += pValue / 2;
        break;
      case "ar":
        /* 固定米数范围（新版合并元素/范围卡） */ this._rangeAdd += pValue;
        break;
      case "J":
        /* 攻击速度 attackSpeed */ this._fireRateMul += pValue;
        break;
      case "B":
        /* 初始连击 initialCombo */ this._initialCombo += pValue;
        break;
      case "U":
        /* 连击效率 comboEffMul */ this._comboEffMul += pValue;
        break;
      case "N":
        /* 连击持续时间 comboDuration */ this._comboDurationAdd += pValue;
        break;
      case "rN":
        /* 连击持续时间 comboDuration */ this._comboDurationMul += pValue;
        break;
      case "E":
        /* 滑行攻击造成暴击几率 slideCritChance */ this._slideCritChanceMul += pValue;
        break;
      case "X":
        /* 处决伤害 execDmg */ this._execDmgMul += pValue;
        break;
      case "hd":
        /* 重击伤害 */ this._heavyBaseDamageMul += pValue;
        break;
      case "$":
        /* 重击蓄力速度 */ this._windUpMul += pValue;
        break;
      case "%":
        /* 重击伤害（裂罅拼接） */ this._heavyBaseDamageMul += pValue;
        break;
      case "bldr":
        this._comboCritChanceMul += pValue;
        break;
      case "red":
        this._comboDamageMul += pValue;
        break;
      case "sccm":
        this._comboProcChanceMul += pValue;
        break;
      case "ds":
        this._stealthDamageMul += pValue;
        break;
      case "msd":
      case "&":
        /* 震地伤害独立乘区（Seismic Wave / Nira's Set / 裂罅震地） */
        this._slamDamageMul += pValue;
        break;
      case "co":
        /* 异况超量 */ this._damagePerStatus = this._damagePerStatus += pValue;
        break;
      case "esc":
        /* 异况数量 */ this._extraStatusCount = this._extraStatusCount += pValue;
        break;
      default:
        super.applyProp(mod, pName, pValue);
        break;
    }
  }

  /** 灵化词条中的初始连击只对近战生效 */
  protected applyIncarnonEffect(e: any) {
    if (e.kind === "initial_combo") {
      this._initialCombo += e.value || 0;
      return;
    }
    super.applyIncarnonEffect(e);
  }

  /**
   * [overwrite] 自动按武器属性填充MOD(不移除已有,使用特定卡库,自动添加范围连击卡)
   *
   * @param [slots=8] 可用的插槽数
   * @param [useRiven=0] 是否使用紫卡 0 = 不用 1 = 自动选择 2 = 必须用
   * @param [lib=this.avaliableMods] 卡库
   * @param [rivenLimit=0] 紫卡词条数
   */
  fillEmpty(slots = 8, useRiven = 0, lib = this.avaliableMods, rivenLimit = 0) {
    const rangeMod = this.avaliableMods.find(v => v.id === "Primed Reach");
    const comboMod = this.avaliableMods.find(v => v.id === "Drifting Contact");
    let mods = (this._mods = compact(this._mods));
    if (useRiven == 2) this.applyMod(this.riven.normalMod(this.weapon)); // 1. 将紫卡直接插入
    if (this.requireRange && rangeMod && !mods.some(v => v.id === rangeMod.id) && (useRiven === 0 || !this.riven.shortSubfix.includes("T")))
      this.applyMod(rangeMod);
    if (
      this.requireCombo &&
      comboMod &&
      !mods.some(v => v.id === comboMod.id || v.id === "Body Count") &&
      (useRiven === 0 || !this.riven.shortSubfix.includes("N"))
    )
      this.applyMod(comboMod);
    super.fillEmpty(slots, 0, lib, rivenLimit);
  }
}
