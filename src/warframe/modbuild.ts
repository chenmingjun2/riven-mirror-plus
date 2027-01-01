import { cloneDeep, map, clone, chunk, forEachRight, compact, minBy, maxBy } from "lodash-es";
import { choose } from "./util";
import { base62, debase62 } from "./lib/base62";
import { procDurationMap, SpecialStatusInfo } from "./status";
import {
  Weapon,
  NormalMod,
  NormalModDatabase,
  NormalModStanceKind,
  RivenDatabase,
  Buff,
  Enemy,
  BuffList,
  Codex,
  CombElementMap,
  Damage2_0,
  DamageType,
  ExtraDmgSet,
  NormalCardDependTable,
  RivenPropertyDataBase,
  SimpleDamageModel,
  WeaponBuildMode,
  MainTag,
  IncarnonDatabase,
  WeaponArcaneData,
  getWeaponArcane,
  getArcaneMaxStacks,
  enemyFactionDamageCode,
  modsConflict,
} from "./codex";
import { RivenMod, toUpLevel, toNegaUpLevel, ValuedRivenProperty } from "./rivenmod";
import { HH } from "@/var";
import { CommonBuild } from "./commonbuild";
import { simulateEnervateCritChance } from "./enervate";
import { elementOrderVariants, optimizeLoadout, OptimizeLoadoutResult } from "./engine/search";
import { fitsCapacity } from "./engine/capacity";
import { getWeaponPassiveEffect } from "./codex/weaponpassives.data";

export type StatusInfo = { [key: string]: SpecialStatusInfo };

const weaponAvailableModsCache = new WeakMap<Weapon, NormalMod[]>();
/** 按武器静态信息缓存可安装的普通 MOD 池；不随配装变化，克隆/收益试算时无需重复扫描全球 MOD。 */
export function getWeaponAvailableMods(weapon: Weapon): NormalMod[] {
  if (!weapon) return [];
  const cached = weaponAvailableModsCache.get(weapon);
  if (cached) return cached;
  const weaponTypes = new Set([...weapon.tags.toArray(), weapon.name, weapon.baseName]);
  const mods = NormalModDatabase.filter(mod => !mod.exilus && !mod.stance && weaponTypes.has(mod.type) && !mod.props[0]?.[0]?.startsWith("on"));
  weaponAvailableModsCache.set(weapon, mods);
  return mods;
}

const CLONE_SKIP_KEYS = new Set([
  "weapon",
  "riven",
  "_target",
  "_damageModel",
  "_mode",
  "avaliableMods",
  "_rawmods",
  "_trialCache",
  "_selectionBaseCache",
  "_gainCache",
  "_buildRevision",
  "_originalDamage",
  "_polarizations",
  "_formaCount",
  "_umbraCount",
]);
/** 标记已装 MOD 卸下收益已按当前配卡批量计算；calcMods 清空 _trialCache 时会一并失效。 */
const MOD_VALUE_BATCH_KEY = "__modValueBatch";
/** 派系伤害索引顺序：Grineer / Corpus / Infested / Orokin / Sentient / Murmur / Scaldra / Techrot。 */
const ENEMY_DMG_CODES = ["G", "C", "I", "O", "S", "mur", "?", "~"];
/**
 * 仅“瞄准时”生效的属性：无法瞄准的武器（如 Arquebex）不结算这些效果。
 * cd=瞄准双暴、da=正中红心、ck=瞄准抗击倒、m/aimm=瞄准移速。
 */
const AIM_ONLY_PROP_IDS = new Set(["cd", "da", "ck", "m", "aimm"]);

/** 赤毒、信条、终幕武器可用的初始元素 */
export type ProgenitorElement = "Heat" | "Cold" | "Toxin" | "Electricity" | "Impact" | "Magnetic" | "Radiation";
export const ProgenitorElementList: ProgenitorElement[] = ["Heat", "Cold", "Toxin", "Electricity", "Impact", "Magnetic", "Radiation"];
/** 这些元素加成的属性码会写入 initialDamage，作为基础伤害参与后续计算 */
const progenitorElementProp: { [key: string]: string } = {
  Heat: "b4",
  Cold: "b5",
  Toxin: "b6",
  Electricity: "b7",
  Impact: "b8",
  Magnetic: "bM",
  Radiation: "bR",
};

/** 搜索热路径会反复请求同一张卡的语义 key；卡对象不可变时只序列化一次。 */
const modSearchKeyCache = new WeakMap<NormalMod, { level: number; setMul: number; setMulByProp: any; propsRef: any; key: string }>();

// 基础类
export abstract class ModBuild implements CommonBuild {
  // ### 变量 ###

  public abstract weapon: Weapon;
  public riven: RivenMod;
  protected _modeIndex = 0;
  protected _mode: WeaponBuildMode;
  get modeName() {
    return this.mode.name;
  }
  set modeName(value: string) {
    this._mode = this.weapon.getMode(value);
    this.recalcElements();
    this._trialCache?.clear();
  }
  get modeIndex() {
    return this._modeIndex;
  }
  set modeIndex(value: number) {
    this._modeIndex = value;
    this._mode = this.weapon.getMode(value);
    this.recalcElements();
    this._trialCache?.clear();
  }
  get mode() {
    return this._mode;
  }
  /** 当前选中的武器模式是否为灵化形态 */
  protected isIncarnonFormMode() {
    const mode = this.mode;
    return /incarnon|灵化/i.test(`${mode?.name || ""} ${mode?.locName || ""}`);
  }

  /** 所有适用的MOD */
  protected avaliableMods: NormalMod[] = [];
  protected _rawmods: NormalMod[] = [];
  protected _mods: NormalMod[] = [];
  /** 武器 Exilus（延展）槽 */
  protected _exilus: NormalMod = null;
  /** 近战架势 / 野兽利爪姿势槽 */
  protected _stance: NormalMod = null;
  protected _stancePol: string = null;
  protected _buffs: Buff[] = [];

  /** 配置id */
  get id() {
    return this.weapon.name;
  }
  /** 基本id */
  get baseId() {
    return this.weapon.baseName;
  }
  /** 标签 */
  get tags() {
    return this.weapon.tags.toArray();
  }
  /** 类型 */
  get type() {
    return MainTag[this.weapon.mod];
  }
  /** 原型MOD列表 */
  get rawMods() {
    return this._rawmods;
  }
  /** MOD列表 */
  get mods() {
    return cloneDeep(this._mods);
  }
  /** filtered mods */
  get vmods() {
    return this.mods.filter(Boolean);
  }
  set mods(value) {
    this._rawmods = cloneDeep(value);
    this._mods = this.mapRankUpMods(value);
    this.calcMods();
    this.fastMode || this.recalcPolarizations();
  }
  get exilus() {
    return this._exilus;
  }
  set exilus(value) {
    this._exilus = value;
    this.calcMods();
    this.fastMode || this.recalcPolarizations();
  }
  get stance() {
    return this._stance;
  }
  set stance(value) {
    this._stance = value;
    this.calcMods();
    this.fastMode || this.recalcPolarizations();
  }
  get stancePol() {
    return this._stancePol;
  }
  /** 当前武器是否拥有架势/姿势槽，以及对应哪类卡 */
  get stanceKind(): NormalModStanceKind {
    if (!this.weapon?.supportsStance) return null;
    return this.weapon.isBeastClaw ? "beast" : "melee";
  }
  /** 加成列表 */
  get buffs() {
    return cloneDeep(this._buffs);
  }
  set buffs(value) {
    this._buffs = cloneDeep(value);
    this.calcMods();
  }
  /** 已装备的武器赋能 */
  arcane: WeaponArcaneData = null;
  /** 赋能叠层数（0 = 未触发叠层条件；不叠层的赋能为 0/1） */
  arcaneStacks = 0;
  /** Archgun 的副武器赋能槽（普通武器不使用） */
  secondaryArcane: WeaponArcaneData = null;
  secondaryArcaneStacks = 0;
  /** 已装备的武器赋能；Archgun 可同时启用主武器、副武器两个槽位 */
  get equippedArcanes(): [WeaponArcaneData, number][] {
    const result: [WeaponArcaneData, number][] = [];
    if (this.arcane && (!this.weapon || this.weapon.arcaneSlots?.includes(this.arcane.slot))) result.push([this.arcane, this.arcaneStacks]);
    if (this.secondaryArcane && this.weapon?.arcaneSlots?.includes("secondary")) result.push([this.secondaryArcane, this.secondaryArcaneStacks]);
    return result;
  }
  /** 当前配卡中参与规则判断的 MOD（普通、Exilus 与架势槽） */
  protected get equippedModsForRules(): NormalMod[] {
    return compact([...(this._mods || []), this._exilus, this._stance]);
  }
  /** 是否有 MOD 将武器射速锁定为默认值 */
  get hasFireRateLock() {
    return this.equippedModsForRules.some(mod => !!mod?.fireRateLock);
  }
  /** 当前配卡中某个组合（套装）的已装备数量 */
  getSetCount(setId: string) {
    return this.equippedModsForRules.filter(mod => mod?.set === setId).length;
  }
  /** 灵化词条选择：tier -> evolution id */
  incarnon: Record<number, string> = {};
  /** 赤毒/信条/终幕武器的初始元素（空字符串表示无） */
  progenitorElement = "";
  /** 初始元素加成百分比，0-60，按武器基础伤害计算 */
  progenitorPercent = 60;

  // ### 属性 ###
  protected _baseDamageMul = 100;
  protected _extraDmgMul = 100;
  protected _critChanceMul = 100;
  protected _critChanceAdd = 0;
  protected _critChanceExtra = 100;
  protected _critWhenHeadshotAdd = 0;
  /** 弱点伤害加成（直接加在弱点倍率上，单位为百分比） */
  protected _weakPointDamageMul = 0;
  /** 弱点暴击几率（与暴击率 MOD 加算，单位为百分比） */
  protected _weakPointCritChanceMul = 0;
  protected _critMulMul = 100;
  /** 最终暴击伤害倍率的绝对加值（十进倍数，例如坚韧连结的 +1.2x） */
  protected _critMulAdd = 0;
  protected _critMulExtra = 100;
  protected _procChanceMul = 100;
  protected _procChanceAdd = 0;
  protected _procChanceExtra = 100;
  protected _procDurationMul = 100;
  protected _procDurationExtra = 100;
  protected _procDamageMul = 100;
  protected _toxinStatusDamageMul = 100;
  protected _enemyDmgMul = [100, 100, 100, 100, 100, 100, 100, 100];
  protected _fireRateMul = 100;
  /** 武器特效提供的攻速独立乘区（100 = ×1） */
  protected _effectFireRateMul = 100;
  protected _headShotMulMul = 100;
  /** 武器特效提供的爆头伤害独立乘区（100 = ×1） */
  protected _effectHeadshotMulMul = 100;
  protected _overallMul = 100;
  protected _allEnemyDmgMul = 0;
  protected _multishotMul = 100;
  protected _critChanceLock = -100;
  protected _finalSpeedMul = 100;
  protected _initialDamageMul = 100;

  protected _extraProcChance: [string, number][] = [];
  protected _statusInfo: StatusInfo = null;
  /** 当前配卡状态下的试算结果缓存；任何 calcMods 都会清空，候选 key 自包含。 */
  protected _trialCache: Map<string, number> = new Map();
  /** 快速模式 */
  fastMode = false;

  // ### 灵化词条的「基础面板」修正 ###
  protected _incarnonBaseDamageAdd = 0;
  protected _incarnonBaseCritChanceAdd = 0;
  protected _incarnonBaseCritMulAdd = 0;
  protected _incarnonBaseStatusAdd = 0;
  protected _incarnonBaseMagazineAdd = 0;
  protected _incarnonBaseMultishotAdd = 0;
  protected _incarnonReloadSpeedMul = 0;
  protected _incarnonRangeAdd = 0;
  protected _incarnonConditionOverload = 0;
  protected _incarnonCritChanceAfterMods = 0;
  protected _incarnonStatusAfterMods = 0;

  /** 总攻速(狂战士) */
  get finalSpeedMul() {
    return this._finalSpeedMul / 100;
  }
  /** 基伤增幅倍率 */
  get baseDamageMul() {
    return this._baseDamageMul / 100;
  }
  /** 额伤增幅倍率 */
  get extraDmgMul() {
    return this._extraDmgMul / 100;
  }
  /** 暴击率增幅倍率 */
  get critChanceMul() {
    return this._critChanceMul / 100;
  }
  /** 加法暴击率增幅倍率 */
  get critChanceAdd() {
    return this._critChanceAdd / 100;
  }
  /** 爆头加法暴击率增幅倍率 */
  get critWhenHeadshotAdd() {
    return this._critWhenHeadshotAdd / 100;
  }
  /** 暴击伤害增幅倍率 */
  get critMulMul() {
    return this._critMulMul / 100;
  }
  /** 触发几率增幅倍率 */
  get procChanceMul() {
    return this._procChanceMul / 100;
  }
  /** 加法触发几率增幅倍率 */
  get procChanceAdd() {
    return this._procChanceAdd / 100;
  }
  /** 触发时间增幅倍率 */
  get procDurationMul() {
    return this._procDurationMul / 100;
  }
  /** 触发伤害增幅倍率 */
  get procDamageMul() {
    return (this.enemyDmgMul * this._procDamageMul) / 100;
  }
  /** 全种族伤害增幅倍率 */
  get allEnemyDmgMul() {
    return this._allEnemyDmgMul / 100;
  }
  /** 种族伤害增幅倍率 */
  get enemyDmgMul() {
    if (this.enemyDmgTypeIndex >= 0)
      return this.allEnemyDmgMul + (this._enemyDmgMul[this.enemyDmgTypeIndex] <= 0 ? 0 : this._enemyDmgMul[this.enemyDmgTypeIndex] / 100);
    else return this.allEnemyDmgMul + 1;
  }
  /** 攻速增幅倍率 */
  get fireRateMul() {
    return this._fireRateMul / 100;
  }
  /** 武器特效的攻速独立乘区倍率 */
  get effectFireRateMul() {
    return this._effectFireRateMul / 100;
  }
  /** 爆头倍率增幅倍率 */
  get headShotMulMul() {
    return this._headShotMulMul / 100;
  }
  /** 武器特效的爆头伤害独立乘区倍率 */
  get effectHeadshotMul() {
    return this._effectHeadshotMulMul / 100;
  }
  /** 全局伤害增幅倍率 */
  get overallMul() {
    return this._overallMul / 100;
  }
  /** 全局暴击率增幅倍率 */
  get finalCritChanceMul() {
    return this._critChanceExtra / 100;
  }
  /** 全局暴击伤害增幅倍率 */
  get finalCritMulMul() {
    return this._critMulExtra / 100;
  }
  /** 全局触发率增幅倍率 */
  get finalProcChanceMul() {
    return this._procChanceExtra / 100;
  }
  /** 全局触发率时间增幅倍率 */
  get finalProcDurationMul() {
    return this._procDurationExtra / 100;
  }
  /** 额外触发几率 */
  get extraProcChance() {
    return this._extraProcChance.map(v => [v[0], v[1] / 100] as [string, number]);
  }
  /** 弹片数 */
  get pellets() {
    return this.mode.pellets || 1;
  }
  /**
   * 每次攻击参与触发判定的投射物数。
   * 与伤害面板的 pellets 不同：连续武器也会按最新版规律完整享受多重射击的触发收益。
   */
  get procHits() {
    return this.pellets;
  }
  /** 空占比 */
  get dutyCycle() {
    return 0;
  }
  abstract get compareDamage(): number;
  abstract set options(val: any);
  abstract get options(): any;

  // 额外参数

  /** 基伤加成 */
  extraBaseDamage = 0;
  /** 总伤加成 */
  extraOverall = 0;
  /** 武器条件特效是否激活（随配装码保存） */
  weaponEffectActive = false;
  /** 当前武器登记的条件特效数据 */
  get weaponPassiveEffect() {
    return this.weapon ? getWeaponPassiveEffect(this.weapon.name) : undefined;
  }
  /** 当前是否处于无限弹药/不消耗弹药的特效状态 */
  get infiniteAmmoActive() {
    // Wiki：弹药效率与无限弹药都不影响已灵化武器的灵化形态独立弹匣。
    if (this.isIncarnonFormMode()) return false;
    return !!(this.weaponEffectActive && this.weaponPassiveEffect?.modifiers.infiniteAmmo);
  }
  /** 护甲削减 */
  /** 爆发取样大小 */
  burstSampleSize = 0;

  private _headShotChance = 0;
  /** 爆头概率 */
  get headShotChance() {
    return this._headShotChance;
  }
  set headShotChance(value) {
    if (value > 1) value = 1;
    if (value < 0) value = 0;
    this._headShotChance = value;
    this._trialCache?.clear();
  }

  private _compareMode: number = 0;
  /** 对比模式 */
  get compareMode(): number {
    return this._compareMode;
  }
  set compareMode(value: number) {
    this._compareMode = value;
    // 收益缓存按当前指标计算；切换比较模式后必须重新计算 MOD 收益
    this._trialCache?.clear();
  }

  // 修改武器基础数据

  // abs-extra prop
  _absExtra: [string, number][] = [];
  // rel-extra prop
  _relExtra: [string, number][] = [];
  // 物理转伤
  _physicalConv: [string, number][] = [];
  /** 全部元素伤害转换为指定元素（例如灼热之爪将所有元素转为火焰） */
  protected _elementalConv: string = null;
  // 虚空转伤
  _voidConvs: [string, number][] = [];

  /** 武器原本伤害增幅倍率 */
  get initialDamageMul() {
    return this._initialDamageMul / 100;
  }

  /** 武器原本伤害 */
  get initialDamage() {
    if (this.initialDamageMul === 1 && !this._absExtra.length && !this._relExtra.length && !this._incarnonBaseDamageAdd) {
      this._originalDamage = 0;
      return this.mode.damage;
    }
    let dmg = map(this.mode.damage, ([n, v]) => [n, v * this.initialDamageMul] as [string, number]);
    if (this._incarnonBaseDamageAdd) {
      const total = this.mode.damage.reduce((a, b) => a + b[1], 0);
      if (total > 0) {
        const k = (total + this._incarnonBaseDamageAdd) / total;
        dmg = dmg.map(([n, v]) => [n, v * k] as [string, number]);
      }
    }
    const base = dmg.reduce((r, v) => ((r += v[1]), r), 0);
    if (this._relExtra.length) dmg = dmg.concat(this._relExtra.map(([n, v]) => [n, (v * base) / 100]));
    if (this._absExtra.length) dmg = dmg.concat(this._absExtra);
    this._originalDamage = 0;
    return dmg;
  }

  protected _target: Enemy;
  /** 打击目标 */
  get target() {
    return this._target;
  }
  set target(value) {
    this.enemyDmgType = value ? enemyFactionDamageCode(value.faction) : " ";
    this._target = value;
    this._trialCache?.clear();
  }

  // === 计算属性 ===

  /**
   * 序列化支持
   * 16位 普通MOD序列 如1A1B000000000000
   * 不定长紫卡base64序列
   * 不定长buff序列 ![id]:[base62 encoded power]:[layer]
   */
  get miniCode() {
    let mods = this.mods;
    while (mods.length < 8) mods.push(null);
    let normal = mods.map(v => (v && v.key + (v.level !== v.maxLevel ? "@" + base62(v.level) : "")) || "00").join("");
    let buffseq = this.buffs.map(v => `_${v.data.id}:${v.powerEnable && v.power ? base62(v.power * 10) : ""}${v.layerEnable ? ":" + v.layer : ""}`).join("");
    let base = normal + buffseq;
    if (this.riven && mods.some(v => v && v.key === "01") && this.riven.properties.length > 1) base = normal + this.riven.qrCodeBase64 + buffseq;
    if (normal === "0000000000000000") base = buffseq;
    // 武器赋能 / 灵化选择使用 ~ 后缀，保持旧分享链接完全兼容
    const extras: string[] = [];
    if (this.arcane) extras.push(`a${this.arcane.id}:${Math.max(0, this.arcaneStacks || 0)}`);
    if (this.secondaryArcane && this.weapon?.arcaneSlots?.includes("secondary")) {
      extras.push(`s${this.secondaryArcane.id}:${Math.max(0, this.secondaryArcaneStacks || 0)}`);
    }
    if (this._exilus) {
      extras.push(`x${this._exilus.key}${this._exilus.level !== this._exilus.maxLevel ? "@" + base62(this._exilus.level) : ""}`);
    }
    if (this._stance) {
      extras.push(`z${this._stance.key}${this._stance.level !== this._stance.maxLevel ? "@" + base62(this._stance.level) : ""}`);
    }
    const incarnonData = IncarnonDatabase.get(this.weapon?.name);
    if (incarnonData) {
      const parts: string[] = [];
      for (const tier of incarnonData.tiers) {
        const optionId = this.incarnon?.[tier.tier];
        if (!optionId) continue;
        const optionIndex = tier.options.findIndex(v => v.id === optionId);
        if (optionIndex >= 0) parts.push(`${tier.tier}.${optionIndex}`);
      }
      if (parts.length) extras.push(`i${parts.join("-")}`);
    }
    const gun = this as any;
    if (typeof gun.useElementalBonus === "boolean") {
      const viral = Math.max(0, Math.min(10, Math.floor(Number(gun.viralStacks) || 0)));
      const cold = Math.max(0, Math.min(10, Math.floor(Number(gun.coldStacks) || 0)));
      if (gun.useElementalBonus || viral || cold) extras.push(`e${gun.useElementalBonus ? 1 : 0}:${viral}:${cold}`);
    }
    if (this.progenitorElement) {
      const percent = Math.max(0, Math.min(60, Number(this.progenitorPercent) || 0));
      extras.push(`p${this.progenitorElement}:${percent}`);
    }
    if (this.weaponEffectActive) extras.push("w1");
    return extras.length ? `${base}~${extras.join("~")}` : base;
  }

  set miniCode(code: string) {
    let enhancePart = "";
    const enhanceIndex = code.indexOf("~");
    if (enhanceIndex >= 0) {
      enhancePart = code.slice(enhanceIndex + 1);
      code = code.slice(0, enhanceIndex);
    }
    if (!code || code.startsWith("!") || code.startsWith("_")) code = "0000000000000000" + code;
    let normal = code.match(/..(?:@.)?/g).slice(0, 8);
    let subPart = code.substr(normal.join("").length);
    let buffIdx = subPart.indexOf("_");
    if (buffIdx < 0) buffIdx = subPart.indexOf("!");
    let riven = buffIdx >= 0 ? subPart.substr(0, buffIdx) : subPart;
    let buffseq = subPart.substr(buffIdx + 1);
    let bufflist = [];
    buffseq.split(/[!_]/g).forEach(buff => {
      let w = buff.split(":");
      let bdata = BuffList.find(v => v.id === w[0]);
      if (bdata) {
        let newBuff = new Buff(bdata);
        if (w[1]) newBuff.power = debase62(w[1]) / 10;
        if (w[2]) newBuff.layer = +w[2];
        bufflist.push(newBuff);
      }
    });
    this.riven = riven && new RivenMod(riven, true);
    let mods = normal.map(v => {
      let key = v.substr(0, 2),
        level = v.substr(3, 4);
      let mod = v === "01" ? this.riven.normalMod(this.weapon) : cloneDeep(Codex.getNormalMod(key));
      if (level) mod.level = debase62(level);
      return mod;
    });
    this._mods = this.mapRankUpMods(mods);
    this._buffs = bufflist;
    // 旧链接没有增强后缀时恢复默认状态（默认灵化选择与编辑器一致）
    this.arcane = null;
    this.arcaneStacks = 0;
    this.secondaryArcane = null;
    this.secondaryArcaneStacks = 0;
    this._exilus = null;
    this._stance = null;
    this.weaponEffectActive = false;
    const incarnonData = IncarnonDatabase.get(this.weapon?.name);
    const hasIncarnonToken = enhancePart.split("~").some(token => token.startsWith("i"));
    this.incarnon = incarnonData ? (hasIncarnonToken ? {} : IncarnonDatabase.getDefaultSelection(incarnonData)) : {};
    const gun = this as any;
    if (typeof gun.useElementalBonus === "boolean") {
      gun.useElementalBonus = false;
      gun.viralStacks = 0;
      gun.coldStacks = 0;
    }
    this.progenitorElement = "";
    this.progenitorPercent = 60;
    for (const token of enhancePart.split("~")) {
      if (!token) continue;
      if (token.startsWith("a")) {
        const [id, stackText] = token.slice(1).split(":");
        const data = getWeaponArcane(id);
        if (data) {
          this.arcane = data;
          this.arcaneStacks = Math.max(0, Math.min(Number(stackText) || 0, getArcaneMaxStacks(data)));
        }
      } else if (token.startsWith("s") && this.weapon?.arcaneSlots?.includes("secondary")) {
        const [id, stackText] = token.slice(1).split(":");
        const data = getWeaponArcane(id);
        if (data && data.slot === "secondary") {
          this.secondaryArcane = data;
          this.secondaryArcaneStacks = Math.max(0, Math.min(Number(stackText) || 0, getArcaneMaxStacks(data)));
        }
      } else if (token.startsWith("i")) {
        if (!incarnonData) continue;
        for (const part of token.slice(1).split("-")) {
          const [tierIndex, optionIndex] = part.split(".").map(Number);
          const tier = incarnonData.tiers.find(v => v.tier === tierIndex);
          const option = tier?.options[optionIndex];
          if (option) this.incarnon[tier.tier] = option.id;
        }
      } else if (token.startsWith("e") && typeof gun.useElementalBonus === "boolean") {
        const [enabled, viral, cold] = token.slice(1).split(":");
        gun.useElementalBonus = enabled === "1";
        gun.viralStacks = Math.max(0, Math.min(10, Math.floor(Number(viral) || 0)));
        gun.coldStacks = Math.max(0, Math.min(10, Math.floor(Number(cold) || 0)));
      } else if (token.startsWith("p")) {
        const [element, percentText] = token.slice(1).split(":");
        if (ProgenitorElementList.includes(element as ProgenitorElement)) {
          this.progenitorElement = element;
          this.progenitorPercent = Math.max(0, Math.min(60, Number(percentText) || 0));
        }
      } else if (token.startsWith("w")) {
        this.weaponEffectActive = token.slice(1) === "1";
      } else if (token.startsWith("x")) {
        const [key, levelText] = token.slice(1).split("@");
        const mod = key ? cloneDeep(Codex.getNormalMod(key)) : null;
        if (mod?.exilus) {
          if (levelText) mod.level = debase62(levelText);
          this._exilus = mod;
        }
      } else if (token.startsWith("z")) {
        const [key, levelText] = token.slice(1).split("@");
        const mod = key ? cloneDeep(Codex.getNormalMod(key)) : null;
        if (mod?.stance) {
          if (levelText) mod.level = debase62(levelText);
          this._stance = mod;
        }
      }
    }
    // 兼容旧分享链接：以前通过“赤毒加成 / 信条加成”BUFF 录入，现在迁移到武器元素输入框
    for (let i = bufflist.length - 1; i >= 0; i--) {
      const match = String(bufflist[i]?.name || "").match(/^(?:kuva|tenet)(Heat|Cold|Toxin|Electricity|Impact|Magnetic|Radiation)$/);
      if (!match) continue;
      if (!this.progenitorElement) {
        this.progenitorElement = match[1];
        this.progenitorPercent = Math.max(0, Math.min(60, Number(bufflist[i].power) || 0));
      }
      bufflist.splice(i, 1);
    }
    this.calcMods();
    this.fastMode || this.recalcPolarizations();
  }

  get miniCodeURL() {
    return this.miniCode ? `https://${HH}/weapon/${this.weapon.url}/${this.miniCode}` : `https://${HH}/weapon/${this.weapon.url}`;
  }

  get critChanceLock() {
    return this._critChanceLock / 100;
  }
  /** 次要失活的动态重置次数；没有装备时为 0 */
  protected get enervateResetAfter() {
    const effect = this.equippedArcanes.flatMap(([data]) => data.effects || []).find(e => e && (e.reset_after_big_crits_rankMax != null || e.reset_after_big_crits_rank0 != null));
    if (!effect) return 0;
    return Number(effect.reset_after_big_crits_rankMax ?? effect.reset_after_big_crits_rank0 ?? 6);
  }
  /** 暴击率（按当前爆头率折算） */
  get critChance() {
    if (this.critChanceLock != -1) return this.critChanceLock;
    return this.calcCritChanceAt(this.headShotChance);
  }
  /** 命中弱点时的暴击率 */
  get weakPointCritChance() {
    if (this.critChanceLock != -1) return this.critChanceLock;
    return this.calcCritChanceAt(1);
  }
  protected calcCritChanceAt(headShotChance: number) {
    const chance = Math.max(
      0,
      (Math.max(0, this.mode.critChance + this._incarnonBaseCritChanceAdd) * (this.critChanceMul + headShotChance * this.weakPointCritChanceMul) +
        this.critChanceAdd +
        headShotChance * this.critWhenHeadshotAdd) *
        this.finalCritChanceMul +
        this._incarnonCritChanceAfterMods
    );
    const resetAfter = this.enervateResetAfter;
    return resetAfter > 0 ? simulateEnervateCritChance(chance, resetAfter) : chance;
  }
  /** 额外暴击伤害倍率加值（例如目标身上的冰冻异常、坚韧连结） */
  get extraCritMulAdd(): number {
    return this._critMulAdd;
  }
  /** 暴击倍率 */
  get critMul() {
    return (this.mode.critMul + this._incarnonBaseCritMulAdd) * this.critMulMul * this.finalCritMulMul + this.extraCritMulAdd;
  }
  /** 平均暴击区增幅倍率 */
  get critDamageMul() {
    return this.calcCritDamage(this.critChance, this.critMul);
  }
  /** 平均暴击区增幅倍率(暴击向下取整) */
  get critDamageMulFloor() {
    return this.calcCritDamage(Math.floor(this.critChance), this.critMul);
  }
  /** 平均暴击区增幅倍率(暴击向上取整) */
  get critDamageMulCeil() {
    return this.calcCritDamage(Math.ceil(this.critChance), this.critMul);
  }

  /** 元素顺序 */
  elementsOrder: string[] = [];
  protected _heatMul = 0;
  /** 火焰伤害增幅倍率 */
  public get heatMul() {
    return this._heatMul / 100;
  }
  public set heatMul(value) {
    this._heatMul = value;
    this.elementsOrder.includes("Heat") || this.elementsOrder.push("Heat");
  }
  protected _coldMul = 0;
  /** 冰冻伤害增幅倍率 */
  public get coldMul() {
    return this._coldMul / 100;
  }
  public set coldMul(value) {
    this._coldMul = value;
    this.elementsOrder.includes("Cold") || this.elementsOrder.push("Cold");
  }
  protected _toxinMul = 0;
  /** 毒素伤害增幅倍率 */
  public get toxinMul() {
    return this._toxinMul / 100;
  }
  public set toxinMul(value) {
    this._toxinMul = value;
    this.elementsOrder.includes("Toxin") || this.elementsOrder.push("Toxin");
  }
  protected _electricityMul = 0;
  /** 电击伤害增幅倍率 */
  public get electricityMul() {
    return this._electricityMul / 100;
  }
  public set electricityMul(value) {
    this._electricityMul = value;
    this.elementsOrder.includes("Electricity") || this.elementsOrder.push("Electricity");
  }
  private _impactMul = 0;
  /** 穿刺伤害增幅倍率 */
  public get impactMul() {
    return this._impactMul / 100;
  }
  public set impactMul(value) {
    this._impactMul = value;
  }
  private _punctureMul = 0;
  /** 冲击伤害增幅倍率 */
  public get punctureMul() {
    return this._punctureMul / 100;
  }
  public set punctureMul(value) {
    this._punctureMul = value;
  }
  private _slashMul = 0;
  /** 切割伤害增幅倍率 */
  public get slashMul() {
    return this._slashMul / 100;
  }
  public set slashMul(value) {
    this._slashMul = value;
  }
  protected _tauMul = 0;
  /** Tau 伤害增幅倍率（和元素伤害一样按基础伤害的百分比增加） */
  public get tauMul() {
    return this._tauMul / 100;
  }
  public set tauMul(value) {
    this._tauMul = value;
  }
  /** 本次配卡中通过 MOD 添加的物理伤害类型（按属性生效顺序） */
  protected _physicalModOrder: string[] = [];
  protected recordPhysicalMod(vn: string) {
    if (!this._physicalModOrder.includes(vn)) this._physicalModOrder.push(vn);
  }
  /** 所有元素增幅倍率 */
  public get elementsMul() {
    return {
      Heat: this.heatMul,
      Cold: this.coldMul,
      Toxin: this.toxinMul,
      Electricity: this.electricityMul,
      Impact: this.impactMul,
      Puncture: this.punctureMul,
      Slash: this.slashMul,
    };
  }
  /** 独立元素 */
  public standaloneElements: [string, number][] = [];

  private _combElementsOrder: [string, number][] = [];
  /** 复合元素顺序 */
  public get combElementsOrder(): [string, number][] {
    if (!this._combElementsOrder.length) this.recalcElements();
    return this._combElementsOrder;
  }

  /** 重新计算元素顺序 */
  recalcElements() {
    this._extraDmgMul = this._heatMul + this._coldMul + this._toxinMul + this._electricityMul;
    const tauFrac = this._tauMul / 100;
    if (tauFrac > 0) this._extraDmgMul += tauFrac * 100;
    let eleOrder = clone(this.elementsOrder),
      otherOrder = [],
      eleMul = this.elementsMul;
    let oridmg = this.initialDamage;
    if (this._voidConvs.length > 0) {
      let extraDmg = [];
      oridmg = oridmg.map(([vn, vv]) => {
        if (vn === "Void") {
          this._voidConvs.forEach(([cn, cv]) => {
            extraDmg.push([cn, (vv * cv) / 100]);
            vv = (vv * (100 - cv)) / 100;
          });
        }
        return [vn, vv] as [string, number];
      });
      extraDmg.forEach(([vn, vv]) => {
        let i = oridmg.findIndex(v => v[0] === vn);
        if (i >= 0) oridmg[i][1] += vv;
        else oridmg.push([vn, vv]);
      });
      oridmg = oridmg.filter(v => v[1]);
    }
    if (this._physicalConv.length > 0) {
      let extraDmg = [];
      oridmg = oridmg.map(([vn, vv]) => {
        if (["Impact", "Puncture", "Slash"].includes(vn)) {
          this._physicalConv.forEach(([cn, cv]) => {
            extraDmg.push([cn, (vv * cv) / 100]);
            vv = (vv * (100 - cv)) / 100;
          });
        }
        return [vn, vv] as [string, number];
      });
      extraDmg.forEach(([vn, vv]) => {
        let i = oridmg.findIndex(v => v[0] === vn);
        if (i >= 0) oridmg[i][1] += vv;
        else oridmg.push([vn, vv]);
      });
      oridmg = oridmg.filter(v => v[1]);
    }
    const basePhysicalTotal = oridmg.filter(([name]) => ["Impact", "Puncture", "Slash"].includes(name)).reduce((sum, [, value]) => sum + value, 0);
    // 野兽姿态的“+冲击伤害”在没有基础冲击时，同样属于 MOD 新增的物理伤害，需要参与 Tau 融合。
    const stanceImpact = this._stance?.props?.find(([key]) => key === "8")?.[1] || 0;
    const stanceImpactFraction =
      stanceImpact > 0 && !oridmg.some(([name, value]) => name === "Impact" && value > 0)
        ? (oridmg.reduce((sum, [, value]) => sum + value, 0) * stanceImpact) / 100 / this.originalDamage
        : 0;
    if (stanceImpactFraction > 0) {
      this._extraDmgMul = this._extraDmgMul + stanceImpactFraction * 100;
    }
    // Tau 只和「通过 MOD 添加的物理伤害」组合，不消耗武器本身的物理伤害
    let tauTarget: string = null;
    if (tauFrac > 0 && this._physicalModOrder.length > 0) {
      for (const pn of this._physicalModOrder) {
        const base = oridmg.find(v => v[0] === pn);
        const modFrac = pn in eleMul ? eleMul[pn] : 0;
        const hasBase = base && base[1] > 0;
        const hasStanceImpact = pn === "Impact" && stanceImpactFraction > 0;
        if ((hasBase && modFrac > 0) || (basePhysicalTotal > 0 && hasStanceImpact)) {
          tauTarget = pn;
          break;
        }
      }
    }
    const tauCombType = ({ Impact: "Bind", Puncture: "Marrow", Slash: "Rend" } as { [key: string]: string })[tauTarget];
    const tauCombos: [string, number][] = [];
    // 计算武器原本属性
    oridmg.forEach(([vn, vv]) => {
      let eMul = vn in eleMul ? eleMul[vn] + 1 : 1; // 1是复合属性
      let totalMul = vv / this.originalDamage;
      switch (vn) {
        // 单元素组合
        case "Heat":
        case "Cold":
        case "Electricity":
          this._extraDmgMul = this._extraDmgMul + totalMul * 100;
          eleMul[vn] = eleMul[vn] + totalMul;
          eleOrder.includes(vn) || eleOrder.push(vn);
          break;
        case "Toxin":
          if (this.weapon?.url === "Helminth_Claws") {
            // Helminth 利爪特性的毒液注射是独立伤害：不参与元素组合，也不会被燃烧/冰冻等转换卡转换。
            this._extraDmgMul = this._extraDmgMul + totalMul * 100;
            otherOrder.push([vn, totalMul]);
            break;
          }
          this._extraDmgMul = this._extraDmgMul + totalMul * 100;
          eleMul[vn] = eleMul[vn] + totalMul;
          eleOrder.includes(vn) || eleOrder.push(vn);
          break;
        // 物理
        case "Impact":
        case "Puncture":
        case "Slash": {
          const baseFrac = totalMul;
          totalMul = (eMul > 0 ? eMul : 0) * baseFrac;
          this._extraDmgMul = this._extraDmgMul + totalMul * 100;
          if (tauFrac > 0 && vn === tauTarget) {
            // 仅MOD增加的物理伤害与Tau合成，武器原本的物理伤害保留
            otherOrder.push([vn, baseFrac]);
            const moddedPhysical = Math.max(0, eMul - 1) * baseFrac;
            const combFrac = moddedPhysical + tauFrac;
            if (combFrac > 0) tauCombos.push([tauCombType, combFrac]);
          } else {
            otherOrder.push([vn, totalMul]);
          }
          break;
        }
        default:
          this._extraDmgMul = this._extraDmgMul + totalMul * 100;
          otherOrder.push([vn, totalMul]);
          break;
      }
    });
    if (stanceImpactFraction > 0) {
      if (tauFrac > 0 && tauTarget === "Impact") {
        tauCombos.push([tauCombType, stanceImpactFraction + tauFrac]);
      } else {
        otherOrder.push(["Impact", stanceImpactFraction]);
      }
    }
    if (tauFrac > 0 && !tauTarget) tauCombos.push(["Tau", tauFrac]);
    let combs = chunk(eleOrder, 2);
    // 复合元素合成
    let tmpCombs = combs.map(comb => {
      if (comb.length > 1) {
        let combElement = CombElementMap[comb.sort().join("+")];
        let etype = Damage2_0.getDamageType(combElement);
        return [etype.id, eleMul[etype.combinedBy[0]] + eleMul[etype.combinedBy[1]]] as [string, number];
      } else {
        return [comb[0], eleMul[comb[0]]] as [string, number];
      }
    });
    // 元素转换只作用于基础元素及由它们合成的复合元素；独立加入的副元素不参与转换。
    this._combElementsOrder = tmpCombs;
    this.applyElementalConversion();
    tmpCombs = this._combElementsOrder;
    // 将独立元素合并或加入到元素列表中
    this.standaloneElements.forEach(([vn, vv]) => {
      this._extraDmgMul = this._extraDmgMul + vv * 100;
      let idx = tmpCombs.findIndex(v => v[0] === vn);
      if (idx >= 0) {
        tmpCombs[idx][1] = tmpCombs[idx][1] + vv;
      } else {
        tmpCombs.push([vn, vv]);
      }
    });
    this._combElementsOrder = tmpCombs.concat(tauCombos, otherOrder);
  }

  /**
   * 将基础元素伤害转换为指定元素。
   * 物理伤害、独立加入的副元素（如磁化利爪/辐能利爪）不转换；
   * 由基础元素合成的 Viral/Corrosive/Radiation/Magnetic/Gas/Blast 会随基础元素一起归并。
   */
  protected applyElementalConversion() {
    if (!this._elementalConv) return;
    const target = this._elementalConv;
    const elemental = new Set(["Heat", "Cold", "Toxin", "Electricity", "Viral", "Corrosive", "Radiation", "Magnetic", "Gas", "Blast"]);
    let converted = 0;
    const result: [string, number][] = [];
    for (const [name, value] of this._combElementsOrder) {
      if (name === target) {
        result.push([name, value]);
      } else if (elemental.has(name)) {
        converted += value;
      } else {
        result.push([name, value]);
      }
    }
    if (converted > 0) {
      const existing = result.find(v => v[0] === target);
      if (existing) existing[1] += converted;
      else result.push([target, converted]);
    }
    this._combElementsOrder = result;
  }

  /** 重新计算触发信息 */
  recalcStatusInfo() {
    let dotMap = new Map(this.dotBaseDamageMap as [string, number][]);
    let pwAll = this.procChanceMap.reduce((a, b) => a + b[1], 0);
    this._statusInfo = {};
    const { sustainedFireRate, fireRate, dutyCycle } = this;
    const hits = this.procHits;
    this.procChanceMap.forEach(([vn, vv]) => {
      if (vv <= 0) return;
      let dur = procDurationMap[vn] * this.procDurationMul;
      let durTick = Math.max(0, ~~dur) + 1;
      let cor = vv >= 1 ? 1 : 1 - (1 - vv) ** (hits * sustainedFireRate * dur);
      this._statusInfo[vn] = {
        proportion: vv / pwAll,
        duration: dur,
        coverage: cor,
      };
      if (hits !== 1) this._statusInfo[vn].appearRate = vv;
      // Wiki「Average Procs」：所有伤害类型的触发都用期望数量表示，而不是只对叠层类异常做特殊处理
      this._statusInfo[vn].procPerHit = vv * hits;
      this._statusInfo[vn].procPerSecond = vv * hits * fireRate;
      if (vn === "Slash" || vn === "Toxin" || vn === "Gas" || vn === "Electricity" || vn === "Heat") {
        let dd = dotMap.get(vn);
        // [毒气 电击]
        if (vn === "Gas" || vn === "Electricity") {
          if (hits !== 1) this._statusInfo[vn].instantProcDamage = dd / hits;
          this._statusInfo[vn].instantProcDamagePerHit = dd;
          this._statusInfo[vn].instantProcDamagePerSecond = dd * fireRate;
        }
        // [切割 毒素 毒气 电击]
        if (vn !== "Heat") {
          if (hits !== 1) this._statusInfo[vn].latentProcDamage = (dd / hits) * durTick;
          this._statusInfo[vn].latentProcDamagePerHit = dd * durTick;
          this._statusInfo[vn].latentProcDamagePerSecond = dd * fireRate * durTick;
        }
        // [火焰 切割 毒素 毒气 电击]
        if (vn === "Heat") {
          if (hits !== 1) this._statusInfo[vn].averageProcDamage = (cor * dd) / hits;
          this._statusInfo[vn].averageProcDamagePerHit = cor * dd;
          this._statusInfo[vn].averageProcDamagePerSecond = cor * dd * fireRate;
        } else {
          if (hits !== 1) this._statusInfo[vn].averageProcDamage = ((vv * dd) / hits) * durTick * (1 - dutyCycle);
          this._statusInfo[vn].averageProcDamagePerHit = vv * dd * durTick * (1 - dutyCycle);
          this._statusInfo[vn].averageProcDamagePerSecond = vv * dd * fireRate * durTick * (1 - dutyCycle);
        }
      }
    });
  }

  /** 显示各触发参数 */
  get statusInfo() {
    return this._statusInfo;
  }

  /** 通用各触发参数 */
  get commonStatusInfo() {
    return {
      averageProcQE: this.averageProcQE,
      appearRate: this.realProcChance,
      averageProcsPerHit: this.averageProcCountPerHit,
      averageProcsPerSecond: this.averageProcCountPerSecond,
    };
  }

  /** 所有伤害 */
  get totalDmg() {
    return this.baseDmg.map(([i, v]) => [i, (v * this.totalDamage) / this.extraDmgMul] as [string, number]).filter(v => v[1] > 0) as [string, number][];
  }
  /** 无模型所有伤害 */
  get totalDmgRaw() {
    return this.baseDmg.map(([i, v]) => [i, (v * this.totalDamageRaw) / this.extraDmgMul] as [string, number]).filter(v => v[1] > 0) as [string, number][];
  }
  /**
   * 所有伤害类型(基础)
   *
   * 只计算元素本身的加成 无视基伤多重等影响 可以正确计算出负伤害情况下的元素配比
   */
  get baseDmg() {
    let extra = this.combElementsOrder;
    let rst = {};
    extra.forEach(([dname, dpart]) => {
      let targetElement = dname;
      if (rst[targetElement]) rst[targetElement] = rst[targetElement] + dpart;
      else rst[targetElement] = dpart;
    });
    return map(rst, (v, i) => [i, +v]) as [string, number][];
  }

  /** 模型护甲数值 */
  get modelArmor() {
    return this._damageModel ? this._damageModel.currentArmor : 0;
  }
  set modelArmor(value) {
    if (this._damageModel) this._damageModel.currentArmor = value;
    this._trialCache?.clear();
  }
  protected _damageModel: SimpleDamageModel = null; // new SimpleDamageModel(DamageModelList[0], this.modelArmor)
  /** 伤害模型 */
  get damageModel() {
    return this._damageModel;
  }
  set damageModel(value) {
    this._damageModel = value;
    if (value && value.faction != null) this.enemyDmgType = enemyFactionDamageCode(value.faction);
    this.recalcStatusInfo();
    this._trialCache?.clear();
  }
  /** 所有伤害类型面板 */
  get dmgRaw() {
    return this.baseDmg.map(([i, v]) => [i, v * this.panelBaseDamage] as [string, number]).filter(v => v[1] > 0) as [string, number][];
  }
  /** 真实伤害模型映射输出 */
  get dmg() {
    if (this.damageModel)
      return this.damageModel.mapDamage(this.dmgRaw, this.critChance, this.weapon.tags.has("Sniper") ? 300 : 300 / this.fireRate) as [string, number][];
    return this.dmgRaw;
  }
  /** 真实伤害模型映射输出(暴击向下取整) */
  get dmgFloor() {
    if (this.damageModel)
      return this.damageModel.mapDamage(this.dmgRaw, Math.floor(this.critChance), this.weapon.tags.has("Sniper") ? 300 : 300 / this.fireRate) as [
        string,
        number,
      ][];
    return this.dmgRaw;
  }
  /** 真实伤害模型映射输出(暴击向上取整) */
  get dmgCeil() {
    if (this.damageModel)
      return this.damageModel.mapDamage(this.dmgRaw, Math.ceil(this.critChance), this.weapon.tags.has("Sniper") ? 300 : 300 / this.fireRate) as [
        string,
        number,
      ][];
    return this.dmgRaw;
  }

  // ### 额外参数 ###
  allowElementTypes: string[] = null;
  useStatus = false;

  /** 连击层数 */
  comboLevel = 0;
  /** 设置连击数 */
  set comboCount(value: number) {
    this.comboLevel = (value / 20) | 0 || 1;
  }

  // ### 计算属性 ###
  /** 原爆头倍率 */
  get oriHeadShotMul() {
    if (this.target) return this.target.headMul;
    return 3;
  }
  /** 爆头倍率 */
  get headShotMul() {
    const base = this.oriHeadShotMul * this.headShotMulMul * this.effectHeadshotMul;
    // 弱点伤害加成与弱点倍率加算；弱点同时也是头部时按 1.5 倍计入
    return base + (this._weakPointDamageMul / 100) * (this.oriHeadShotMul > 1 ? 1.5 : 1);
  }
  /** 弱点伤害加成（小数，如 2.25 = +225%） */
  get weakPointDamageBonus() {
    return this._weakPointDamageMul / 100;
  }
  /** 弱点暴击几率加成（小数，与其它暴击率 MOD 加算） */
  get weakPointCritChanceMul() {
    return this._weakPointCritChanceMul / 100;
  }

  /** 触发几率 */
  get procChance() {
    const s = ~~this.realProcChance + 1 - (1 - (this.realProcChance % 1)) ** this.pellets;
    return s < 0 ? 0 : s;
  }
  /** 真实触发几率 */
  get realProcChance() {
    let s = this.oriRealProcChance * this.procChanceMul + this._incarnonStatusAfterMods;

    if (this.procChanceAdd) {
      const nc = 1 - (1 - s) ** this.pellets + this.procChanceAdd;
      s = 1 - (1 - nc) ** (1 / this.pellets);
    }
    return s < 0 ? 0 : s;
  }

  get oriRealProcChance() {
    // TODO: 临时 需更新data
    // const s = this.mode.procChance / this.mode.pellets;
    // const hasMulti = this.weapon.modes.some(v => v.pellets > 1);
    // return hasMulti ? s * 3 : s;
    return this.mode.procChance + this._incarnonBaseStatusAdd;
  }

  /** 触发权重 */
  get procWeights() {
    let pw = this.baseDmg.map(([vn, vv]) => [vn, vv]) as [string, number][];
    let pwT = pw.reduce((a, b) => a + b[1], 0);
    let rst = pw.map(([vn, vv]) => [vn, vv / pwT] as [string, number]);
    return rst;
  }

  /** 真实触发几率(各属性) */
  get procChanceMap(): [string, number][] {
    let pC = this.realProcChance;
    let pW = this.procWeights;
    // 将触发率乘权重
    let opM = pW.map(([vn, vv]) => [vn, vv * pC]) as [string, number][];
    // 加上额外触发率 (为了支持猎人切)
    if (this.extraProcChance.length > 0) {
      this.extraProcChance.forEach(([vn, vv]) => {
        let cp = opM.find(v => v[0] === vn);
        if (cp) cp[1] = cp[1] + vv;
        else opM.push([vn, vv]);
      });
    }
    // 防止触发率溢出
    // let totalChance = opM.reduce((a, b) => a + b[1], 0);
    // if (totalChance > 1) return opM.map(([vn, vv]) => [vn, vv / totalChance]) as [string, number][];
    return opM;
  }

  /** 无多重触发基伤(各属性) */
  get dotBaseDamageMap() {
    let procs = [
      // 切割伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Slash_Damage
      ["Slash", this.slashBaseDamage * this.procDamageMul],
      // 毒素伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Toxin_Damage
      ["Toxin", this.toxinBaseDamage * this.procDamageMul],
      // 毒气伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Gas_Damage
      ["Gas", this.gasBaseDamage * this.procDamageMul * this.enemyDmgMul],
      // 火焰伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Heat_Damage
      ["Heat", this.heatBaseDamage * this.procDamageMul],
      // 电击伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Electricity_Damage
      ["Electricity", this.electricityBaseDamage * this.procDamageMul],
    ] as [DamageType, number][];
    if (this.damageModel) return this.damageModel.mapProcDamage(procs);
    return procs;
  }
  /** 无多重触发伤害(各属性) */
  get dotDamageMap() {
    let procs = this.procChanceMap;
    return procs
      .map(([vn, vv]) => {
        switch (vn) {
          // 切割伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Slash_Damage
          case "Slash":
            return [vn, vv * this.slashBaseDamage];
          // 毒素伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Toxin_Damage
          case "Toxin":
            return [vn, vv * this.toxinBaseDamage];
          // 毒气伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Gas_Damage
          case "Gas":
            return [vn, vv * this.gasBaseDamage];
          // 火焰伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Heat_Damage
          case "Heat":
            return [vn, vv * this.heatBaseDamage];
          // 电击伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Electricity_Damage
          case "Electricity":
            return [vn, vv * this.electricityBaseDamage];
        }
        return null;
      })
      .filter(Boolean) as [DamageType, number][];
  }
  /** 每发触发率 */
  get procChancePerHit() {
    return this.procChance;
  }
  /** 每秒触发率 */
  get procChancePerSecond() {
    return ~~this.procChancePerHit * this.fireRate + 1 - (1 - (this.procChancePerHit % 1)) ** this.fireRate;
  }
  /**
   * 每发平均触发的异常数量（Wiki: Average Number of Procs Per Shot）
   * = 多重射击下的投射物数 ×（每个投射物的期望触发次数）
   * 额外触发（如暴击强制切割等）已经并入 procChanceMap。
   */
  get averageProcCountPerHit() {
    const perProjectile = this.procChanceMap.reduce((sum, [, chance]) => sum + Math.max(0, chance), 0);
    return perProjectile * this.procHits;
  }
  /** 每秒平均触发的异常数量（Wiki: Average Number of Procs per Second） */
  get averageProcCountPerSecond() {
    return this.averageProcCountPerHit * this.fireRate;
  }
  /** 平均状态量期望 */
  get averageProcQE() {
    // before 27.2
    // return map(this._statusInfo, (v, type) => {
    //   return (type === "Blast" ? 2 : 1) * v.coverage;
    // }).reduce((a, b) => a + b);
    return map(this._statusInfo, v => v.coverage).reduce((a, b) => a + b, 0);
  }
  /**
   * 直接从触发分布计算期望异常覆盖种类数。
   * 与 averageProcQE 等价，但不依赖 _statusInfo，可用于避免
   * 「基伤 → 触发 DOT → 触发信息 → 异常覆盖 → 基伤」的递归。
   */
  get averageProcCoverage() {
    const { sustainedFireRate } = this;
    const hits = this.procHits;
    let count = 0;
    for (const [vn, vv] of this.procChanceMap) {
      if (vv <= 0) continue;
      const dur = procDurationMap[vn] * this.procDurationMul;
      count += vv >= 1 ? 1 : 1 - (1 - vv) ** (hits * sustainedFireRate * dur);
    }
    return count;
  }

  /** 面板基础伤害增幅倍率 */
  get panelBaseDamageMul() {
    return this.baseDamageMul;
  }
  /** 面板伤害增幅倍率 */
  get panelDamageMul() {
    return this.panelBaseDamageMul * this.extraDmgMul;
  }
  /** 面板基础伤害 */
  get panelBaseDamage() {
    return this.originalDamage * this.panelBaseDamageMul;
  }
  /** 面板伤害 */
  get panelDamage() {
    if (this.damageModel) {
      return this.dmg.reduce((r, [_, v]) => r + v, 0);
    }
    return this.panelDamageRaw;
  }
  /** 面板伤害(暴击向下取整) */
  get panelDamageFloor() {
    if (this.damageModel) {
      return this.dmgFloor.reduce((r, [_, v]) => r + v, 0);
    }
    return this.panelDamageRaw;
  }
  /** 面板伤害(暴击向上取整) */
  get panelDamageCeil() {
    if (this.damageModel) {
      return this.dmgCeil.reduce((r, [_, v]) => r + v, 0);
    }
    return this.panelDamageRaw;
  }
  /** 无模型面板伤害 */
  get panelDamageRaw() {
    return this.originalDamage * this.panelDamageMul;
  }
  /** 总伤增幅倍率 */
  get totalDamageMul() {
    return this.critDamageMul * this.overallMul * this.enemyDmgMul;
  }
  /** 总伤增幅倍率(暴击向下取整) */
  get totalDamageMulFloor() {
    return this.critDamageMulFloor * this.overallMul * this.enemyDmgMul;
  }
  /** 总伤增幅倍率(暴击向上取整) */
  get totalDamageMulCeil() {
    return this.critDamageMulCeil * this.overallMul * this.enemyDmgMul;
  }
  /** 总伤害 */
  get totalDamage() {
    return this.panelDamage * this.totalDamageMul;
  }
  /** 总伤害(暴击向下取整) */
  get totalDamageFloor() {
    return this.panelDamageFloor * this.totalDamageMulFloor;
  }
  /** 总伤害(暴击向上取整) */
  get totalDamageCeil() {
    return this.panelDamageCeil * this.totalDamageMulCeil;
  }
  /** 无模型总伤害 */
  get totalDamageRaw() {
    return this.panelDamageRaw * this.totalDamageMul;
  }
  /** 原总伤害 */
  get oriTotalDamage() {
    return this.originalDamage * this.oriCritDamageMul;
  }
  /** 基伤 触发计算中的基伤概念 包含多重暴击等 */
  get baseDamage() {
    return this.originalDamage * this.panelBaseDamageMul * this.critDamageMul * this.overallMul * this.enemyDmgMul;
  }
  /** 切割DoT的基伤 */
  get slashBaseDamage() {
    return this.baseDamage * 0.35;
  }
  /** 毒DoT的基伤 */
  get toxinBaseDamage() {
    return this.baseDamage * (1 + this.toxinMul) * 0.5 * (this._toxinStatusDamageMul / 100);
  }
  /** 毒气DoT的基伤 */
  get gasBaseDamage() {
    return this.baseDamage * 0.5;
  }
  /** 火DoT的基伤 */
  get heatBaseDamage() {
    return this.baseDamage * (1 + this.heatMul) * 0.5;
  }
  /** 电DoT的基伤 */
  get electricityBaseDamage() {
    return this.baseDamage * (1 + this.electricityMul) * 0.5;
  }
  /** 攻速 */
  get fireRate() {
    let fr = this.hasFireRateLock ? this.mode.fireRate / 60 : (this.mode.fireRate * this.fireRateMul * this.effectFireRateMul * this.finalSpeedMul) / 60;
    // 攻速下限
    return fr < 0.05 ? 0.05 : fr;
  }
  /** 持续平均攻速 */
  get sustainedFireRate() {
    return this.fireRate;
  }
  /** 原平均暴击区增幅倍率 */
  get oriCritDamageMul() {
    return this.calcCritDamage(this.mode.critChance, this.mode.critMul + this.extraCritMulAdd, this.headShotChance, this.oriHeadShotMul);
  }

  protected _originalDamage: number;
  /** 武器原本伤害 */
  get originalDamage(): number {
    if (!this._originalDamage) this._originalDamage = this.initialDamage.reduce((a, b) => a + b[1], 0);
    return this._originalDamage;
  }

  constructor(weapon: Weapon = null, riven: RivenMod = null, fast = false) {
    this.riven = riven;
    this.fastMode = fast;
  }
  // 额外参数
  protected _enemyDmgType = " ";
  /** 歧视伤害类型 */
  get enemyDmgType() {
    return this._enemyDmgType;
  }
  set enemyDmgType(value) {
    if (this._enemyDmgType !== value && (value === " " || ENEMY_DMG_CODES.includes(value))) {
      this._enemyDmgType = value;
    }
  }
  /** 歧视伤害类型索引 */
  get enemyDmgTypeIndex() {
    return ENEMY_DMG_CODES.indexOf(this._enemyDmgType);
  }

  /**
   * 计算暴击伤害
   * @param m 暴击率
   * @param n 暴击倍率
   * @param p 爆头几率 [=0]
   * @param v 爆头倍率 [=2]
   */
  calcCritDamage(m: number, n: number, p = 0, v = 2) {
    // 普通命中期望：1 + 暴击率 × (暴击倍率 - 1)
    const body = m * (n - 1) + 1;
    if (!p) return body;
    // 弱点（爆头）暴击：暴击层级伤害 = 弱点倍率 × (1 + 层级 × (2 × 暴击倍率 - 1))
    // 基础弱点倍率为 1 的敌人不享受额外的爆头暴击加成
    const headCritMul = v > 1 ? 2 * n - 1 : n - 1;
    const head = v * (1 + m * headCritMul);
    return body * (1 - p) + head * p;
  }

  /** 应用MOD */
  applyMod(mod: NormalMod | NormalMod[]) {
    if (Array.isArray(mod)) this._mods.push(...mod);
    else this._mods.push(mod);
    this._mods = this.mapRankUpMods(this._mods);
    this.calcMods();
    return this;
  }

  /** 应用加成 */
  applyBuff(buff: Buff) {
    this._buffs.push(buff);
    this.calcMods();
    return this;
  }

  /** 把已选的灵化词条效果并入配卡（在 mod/buff 之前结算） */
  protected applyIncarnon() {
    const data = IncarnonDatabase.get(this.weapon?.name);
    if (!data) return;
    for (const tier of data.tiers) {
      const id = this.incarnon?.[tier.tier];
      if (!id) continue;
      const option = tier.options.find(v => v.id === id);
      if (!option) continue;
      for (const effect of option.effects || []) this.applyIncarnonEffect(effect);
    }
  }

  protected applyIncarnonEffect(e: any) {
    switch (e.kind) {
      case "flat_base_damage":
        this._incarnonBaseDamageAdd += e.value || 0;
        break;
      case "flat_base_crit_chance":
        this._incarnonBaseCritChanceAdd += e.value || 0;
        break;
      case "flat_base_crit_multiplier":
        this._incarnonBaseCritMulAdd += e.value || 0;
        break;
      case "flat_base_status_chance":
        this._incarnonBaseStatusAdd += e.value || 0;
        break;
      case "flat_base_status_chance_by_form":
        // 灵化形态与普通形态使用不同的基础触发几率加成
        this._incarnonBaseStatusAdd += Number(this.isIncarnonFormMode() ? e.incarnon : e.base) || 0;
        break;
      case "flat_base_magazine":
        this._incarnonBaseMagazineAdd += e.value || 0;
        break;
      case "flat_base_multishot":
        this._incarnonBaseMultishotAdd += e.value || 0;
        break;
      case "fire_rate_bonus":
        this._fireRateMul += (e.value || 0) * 100;
        break;
      case "reload_speed_bonus":
        this._incarnonReloadSpeedMul += (e.value || 0) * 100;
        break;
      case "base_damage_bonus":
        this._baseDamageMul += (e.value || 0) * 100;
        break;
      case "melee_range_bonus_m":
        this._incarnonRangeAdd += e.value || 0;
        break;
      case "headshot_damage":
        this._headShotMulMul += (e.value || 0) * 100;
        break;
      case "condition_overload":
        this._incarnonConditionOverload += (e.value || 0) * 100;
        break;
      case "flat_crit_chance_after_mods":
        this._incarnonCritChanceAfterMods += e.value || 0;
        break;
      case "flat_status_chance_after_mods":
        this._incarnonStatusAfterMods += e.value || 0;
        break;
      case "chance_damage_on_noncrit":
        // 期望值：每次伤害实例按概率获得独立最终乘区增伤
        this._overallMul *= 1 + (e.chance || 0) * (e.value || 0);
        break;
      case "stacking_buff": {
        const total = (e.per_stack || 0) * (e.max_stacks || 1);
        if (e.grants === "flat_base_damage") this._incarnonBaseDamageAdd += total;
        else this.applyGrant(e.grants, total);
        break;
      }
      case "added_element": {
        const stack = e.max_stacks ? e.max_stacks : 1;
        this.applyStandaloneElement(`${e.element || ""}`.charAt(0).toUpperCase() + `${e.element || ""}`.slice(1), (e.value || 0) * stack);
        break;
      }
      default:
        break;
    }
  }

  /** 当前配卡是否能造成某种异常状态（用于赋能触发条件判断） */
  protected hasStatusProc(status: string) {
    const target = status.replace(/_status$/, "").toLowerCase();
    return this.procChanceMap.some(([name, chance]) => name.toLowerCase() === target && chance > 0);
  }

  /** 弹药效率（百分比）的装备子类钩子；只有枪械会消费它。 */
  protected addAmmoEfficiency(_value: number) {}

  /** 赋能重装类效果所需的当前弹匣容量；非枪械返回 0。 */
  protected getArcaneMagazineSize(): number {
    return 0;
  }

  /** 应用已装备的武器赋能（在 MOD / BUFF / 元素计算之后结算） */
  protected applyArcane() {
    for (const [data, rawStacks] of this.equippedArcanes) {
      const stacks = Math.max(0, rawStacks || 0);
      for (const e of data.effects || []) {
        // 触发型赋能按手动设置的层数视为当前已生效；除 wiki 明确要求由当前武器触发的赋能外，
        // 其他来源（其他武器 / 战甲技能 / 同伴等）也能叠加与刷新层数，不能因当前武器面板没有该异常就直接清零。
        // Primary Blight 是明确例外：其毒素异常必须由所装备的主武器造成。
        if (data.id === "primary_blight" && e.trigger && e.trigger.endsWith("_status") && !this.hasStatusProc(e.trigger)) continue;
        this.applyArcaneEffect(e, stacks);
      }
    }
  }

  protected applyArcaneEffect(e: any, stacks: number) {
    // 次要失活是动态叠层 / Big Critical Hit 重置效果，由 critChance 里的蒙特卡洛模拟处理
    if (e.reset_after_big_crits_rankMax != null || e.reset_after_big_crits_rank0 != null) return;
    const conditionalOk = !e.condition || stacks > 0;
    switch (e.kind) {
      case "buff": {
        const active = e.max_stacks ? Math.min(stacks, e.max_stacks) : stacks > 0 ? 1 : 0;
        if (!active) break;
        const value = (typeof e.rankMax === "number" ? e.rankMax : e.rank0 || 0) * active;
        this.applyGrant(e.grants, value);
        break;
      }
      case "reload_speed_bonus":
        if (conditionalOk) this._incarnonReloadSpeedMul += (e.rankMax ?? e.value ?? 0) * 100;
        break;
      case "headshot_multiplier_bonus":
        if (conditionalOk) this._headShotMulMul += (e.rankMax ?? e.value ?? 0) * 100;
        break;
      case "crit_chance_bonus":
        if (conditionalOk) this._critChanceMul += (e.rankMax ?? e.value ?? 0) * 100;
        break;
      case "added_element": {
        const active = e.max_stacks ? Math.min(stacks, e.max_stacks) : 1;
        if (!active) break;
        const el = `${e.element || ""}`;
        this.applyStandaloneElement(el.charAt(0).toUpperCase() + el.slice(1), (e.rankMax ?? e.rank0 ?? 0) * active);
        break;
      }
      case "per_status_damage_bonus": {
        if (!stacks) break;
        // 次要冷颤等按异常层数增伤：与基础伤害（膛线 / 枪炮 CO）加算，不是独立总伤害乘区
        const activeStacks = e.max_stacks ? Math.min(stacks, e.max_stacks) : stacks;
        this._baseDamageMul += (e.rankMax ?? e.value ?? 0) * activeStacks * 100;
        break;
      }
      case "ammo_efficiency":
        // Akimbo Slip Shot 等直接在静态面板中提供弹药效率；Akimbo 的滑行/飞身瞄准条件
        // 在本引擎里按“已启用层数”假设生效，实际触发上下文由配装界面显示。
        if (conditionalOk) this.addAmmoEfficiency((e.rankMax ?? e.value ?? 0) * 100);
        break;
      case "crit_damage_per_puncture_chance": {
        // Melee Doughty：每 10% 穿刺触发几率提高暴击伤害；与枪械的绝对暴击伤害加值同一格。
        const total = this.baseDmg.reduce((sum, [, value]) => sum + value, 0);
        const puncture = this.baseDmg.find(([type]) => type === "Puncture")?.[1] || 0;
        const procChance = this.realProcChance;
        if (total > 0 && puncture > 0 && procChance > 0) {
          const tiers = Math.min(50, (10 * procChance * puncture) / total);
          this._critMulAdd += tiers * (e.rankMax ?? e.value ?? 0);
        }
        break;
      }
      case "plated_round": {
        // Primary Plated Round：按满弹匣完成装填的假设计算一次固定基伤加成。
        const magazine = this.getArcaneMagazineSize();
        const perStack = Number(e.damage_per_stack) || 0;
        const baselineClip = Number(e.baseline_clip) || 0;
        const attenuation = Math.max(1e-9, Number(e.power_attenuation) || 2);
        if (magazine > 0 && perStack > 0 && baselineClip > 0) {
          const bonus = perStack * Math.pow(baselineClip * magazine, 1 / attenuation);
          this._baseDamageMul += bonus * 100;
        }
        break;
      }
      case "heavy_crit_per_input": {
        if (!stacks) break;
        this._critChanceMul += (e.rankMax ?? e.value ?? 0) * stacks * 100;
        break;
      }
      default:
        break;
    }
  }

  /** 把 wfsim 的 grants 名称映射到现有配卡加成体系 */
  protected applyGrant(grant: string, value: number) {
    switch (grant) {
      case "base_damage":
      case "melee_damage":
        this._baseDamageMul += value * 100;
        break;
      case "final_damage":
        this._overallMul = (this._overallMul * (100 + value * 100)) / 100;
        break;
      case "multishot":
        this._multishotMul += value * 100;
        break;
      case "crit_damage":
      case "base_crit_damage":
        this._critMulMul += value * 100;
        break;
      case "crit_chance":
        this._critChanceMul += value * 100;
        break;
      case "status_chance":
        this._procChanceMul += value * 100;
        break;
      case "reload_speed":
        this._incarnonReloadSpeedMul += value * 100;
        break;
      case "fire_rate":
        this._fireRateMul += value * 100;
        break;
      case "ammo_efficiency":
        this.addAmmoEfficiency(value * 100);
        break;
      case "headshot_damage":
        this._headShotMulMul += value * 100;
        break;
      case "status_damage":
        this._procDamageMul += value * 100;
        break;
      case "weakpoint_crit_chance":
        // 弱点暴击几率与暴击率 MOD 加算（不是爆头后的加法暴击率）
        this._weakPointCritChanceMul += value * 100;
        break;
      case "flat_base_damage":
        this._incarnonBaseDamageAdd += value;
        break;
      case "melee_range":
        this._incarnonRangeAdd += value;
        break;
      default:
        break;
    }
  }

  /** 将Mod属性写入到增幅上 */
  calcMods() {
    this._trialCache?.clear();
    this.reset();
    this.applyIncarnon();
    if (this.progenitorElement && progenitorElementProp[this.progenitorElement]) {
      const percent = Math.max(0, Math.min(60, Number(this.progenitorPercent) || 0));
      if (percent) this.applyProp(null, progenitorElementProp[this.progenitorElement], percent);
    }
    // 加载Mod
    this._mods.forEach(mod => {
      // 后者优先 主要用于紫卡有多个元素词条时
      mod && forEachRight(mod.props, prop => this.applyProp(mod, prop[0], prop[1]));
      this.applyModConversion(mod);
    });
    if (this._exilus) {
      forEachRight(this._exilus.props, prop => this.applyProp(this._exilus, prop[0], prop[1]));
      this.applyModConversion(this._exilus);
    }
    if (this._stance) {
      forEachRight(this._stance.props, prop => this.applyProp(this._stance, prop[0], prop[1]));
      this.applyModConversion(this._stance);
    }
    // 加载Buff
    this._buffs.forEach(buff => {
      buff && buff.props.forEach(prop => this.applyProp(null, prop[0], prop[1]));
    });
    // 组合（套装）效果由当前装备的 MOD 数量自动得出；Exilus MOD 同样计数。
    this.applySetBonuses();
    // 工匠使文物、专属赋能等非普通 Mod 槽的静态贡献。子类按需覆盖；必须在元素合成前结算。
    this.applyAdditionalModifiers();
    this.applyWeaponEffect();
    this.recalcElements();
    this.applyArcane();
    this.recalcElements();
    if (!this.fastMode) {
      this.recalcStatusInfo();
    }
  }

  /** 给子类添加不占普通容量/Mod 槽的装备加成；默认没有。 */
  protected applyAdditionalModifiers() {}

  /** 应用武器自身的条件特效（由配装上的 weaponEffectActive 开关控制）。 */
  protected applyWeaponEffect() {
    const effect = this.activeWeaponEffect;
    if (!effect) return;
    const modifiers = effect.modifiers;
    if (modifiers.baseDamageAdd) this._baseDamageMul += modifiers.baseDamageAdd;
    if (modifiers.fireRateAdd) this._fireRateMul += modifiers.fireRateAdd;
    if (modifiers.fireRateMul) this._effectFireRateMul *= modifiers.fireRateMul;
    if (modifiers.headshotDamageAdd) this._headShotMulMul += modifiers.headshotDamageAdd;
    if (modifiers.headshotDamageMul) this._effectHeadshotMulMul *= modifiers.headshotDamageMul;
    if (modifiers.critChanceAdd) this._critChanceAdd += modifiers.critChanceAdd;
    if (modifiers.critChanceMulAdd) this._critChanceMul += modifiers.critChanceMulAdd;
    if (modifiers.weakPointCritChanceMulAdd) this._weakPointCritChanceMul += modifiers.weakPointCritChanceMulAdd;
    if (modifiers.critMulAdd) this._critMulAdd += modifiers.critMulAdd;
    if (modifiers.critMulMulAdd) this._critMulMul += modifiers.critMulMulAdd;
    if (modifiers.statusChanceAdd) this._procChanceAdd += modifiers.statusChanceAdd;
    if (modifiers.statusChanceMulAdd) this._procChanceMul += modifiers.statusChanceMulAdd;
    if (modifiers.multishotAdd) this._multishotMul += modifiers.multishotAdd;
    if (modifiers.overallMul) this._overallMul *= modifiers.overallMul;
    // 武器特效的元素伤害与元素 MOD 同规则：直接写入元素增幅倍率，参与元素合并。
    if (modifiers.toxinAdd) this.toxinMul = this._toxinMul + modifiers.toxinAdd;
    if (modifiers.heatAdd) this.heatMul = this._heatMul + modifiers.heatAdd;
    // 独立元素不参与元素合并（例如 Tonkkatt 的火焰伤害）。
    if (modifiers.standaloneHeatAdd) this.applyStandaloneElement("Heat", modifiers.standaloneHeatAdd / 100);
  }
  /** 当前实际生效的武器特效；受开关与形态限制控制。 */
  protected get activeWeaponEffect() {
    if (!this.weaponEffectActive) return undefined;
    const effect = this.weaponPassiveEffect;
    if (!effect) return undefined;
    if (effect.normalModeOnly && this.isIncarnonFormMode()) return undefined;
    return effect;
  }

  /** 读取 MOD 上的转换效果；当前用于利爪转换卡。 */
  protected applyModConversion(mod: NormalMod) {
    if (!mod) return;
    if (mod.elementalConversion) this._elementalConv = mod.elementalConversion;
    if (mod.physicalConversion) this._physicalConv.push([mod.physicalConversion, 100]);
  }

  /** 给子类结算组合（套装）效果；默认没有。 */
  protected applySetBonuses() {}

  /** 重置所有属性增幅器 */
  reset() {
    this._baseDamageMul = 100 + this.extraBaseDamage;
    this._extraDmgMul = 100;
    this._critChanceMul = 100;
    this._critMulMul = 100;
    this._critMulAdd = 0;
    this._critChanceAdd = 0;
    this._critWhenHeadshotAdd = 0;
    this._weakPointDamageMul = 0;
    this._weakPointCritChanceMul = 0;
    this._procChanceMul = 100;
    this._procChanceAdd = 0;
    this._critChanceExtra = 100;
    this._critMulExtra = 100;
    this._procChanceExtra = 100;
    this._procDurationExtra = 100;
    this._procDurationMul = 100;
    this._procDamageMul = 100;
    this._toxinStatusDamageMul = 100;
    this._enemyDmgMul = [100, 100, 100, 100, 100, 100, 100, 100];
    this._headShotMulMul = 100;
    this._effectHeadshotMulMul = 100;
    this._fireRateMul = 100;
    this._effectFireRateMul = 100;
    this._heatMul = 0;
    this._coldMul = 0;
    this._toxinMul = 0;
    this._electricityMul = 0;
    this._impactMul = 0;
    this._punctureMul = 0;
    this._slashMul = 0;
    this._tauMul = 0;
    this._physicalModOrder = [];
    this.elementsOrder = [];
    this._combElementsOrder = [];
    this._extraProcChance = [];
    this._overallMul = 100 + this.extraOverall;
    this._allEnemyDmgMul = 0;
    this._multishotMul = 100;
    this._critChanceLock = -100;
    this._finalSpeedMul = 100;
    this._initialDamageMul = 100;
    this.standaloneElements = [];
    this._voidConvs = [];
    this._absExtra = [];
    this._relExtra = [];
    this._physicalConv = [];
    this._elementalConv = null;
    this._incarnonBaseDamageAdd = 0;
    this._incarnonBaseCritChanceAdd = 0;
    this._incarnonBaseCritMulAdd = 0;
    this._incarnonBaseStatusAdd = 0;
    this._incarnonBaseMagazineAdd = 0;
    this._incarnonBaseMultishotAdd = 0;
    this._incarnonReloadSpeedMul = 0;
    this._incarnonRangeAdd = 0;
    this._incarnonConditionOverload = 0;
    this._incarnonCritChanceAfterMods = 0;
    this._incarnonStatusAfterMods = 0;
  }

  /** 清除所有MOD并重置属性增幅器 */
  clear() {
    this._mods = [];
    this._exilus = null;
    this._stance = null;
    this.calcMods();
  }

  /**
   * 检测当前MOD是否可用。
   * 传入 replacing 时按“替换该槽位已有 MOD”处理，例如弹头扩散可以直接换成镀层弹头扩散。
   */
  isValidMod(mod: NormalMod, replacing: NormalMod = null) {
    if (mod?.stance) return false;
    return this.validateMod(mod, replacing);
  }

  /** 架势/姿势卡只能放入专属槽位，且需要与武器体系匹配。 */
  isValidStance(mod: NormalMod, replacing: NormalMod = null) {
    if (!mod?.stance || !this.stanceKind || mod.stance !== this.stanceKind) return false;
    return this.validateMod(mod, replacing);
  }

  protected validateMod(mod: NormalMod, replacing: NormalMod = null) {
    if (!mod) return false;
    const mods = this.equippedModsForRules.filter(v => !replacing || v.key !== replacing.key);
    if (mods.some(v => modsConflict(v, mod))) return false;
    if (mod.compatibilityTags?.includes("SEMI_AUTO") && !this.weapon?.isSemiAuto) return false;
    if (mod.incompatibilityTags?.includes("MODULAR_GUN") && this.weapon?.isKitgun) return false;
    // 只允许选择的元素
    if (this.allowElementTypes) if (mod.props.some(v => ExtraDmgSet.has(v[0]))) if (!mod.props.some(v => this.allowElementTypes.includes(v[0]))) return false;
    // 过滤一些需要前置MOD的MOD
    // for (let i = 0; i < NormalCardDependTable.length; i++) {
    //   const depend = NormalCardDependTable[i];
    //   if (mod.id === depend[0]) {
    //     if (!mods.some(v => v.id === depend[1])) return false;
    //   }
    // }
    return true;
  }

  /** 检测当前MOD是否不自动使用 */
  isNoNeedMod(mod: NormalMod) {
    return false;
  }

  /**
   * [纯函数] 映射组合MOD加成
   *
   * @param {NormalMod[]} mods
   * @returns {NormalMod[]}
   */
  mapRankUpMods(mods: NormalMod[]): NormalMod[] {
    let umbraSet = { CD: [1, 1.25], DD: [1, 1.25] };
    let umbraSetCount = mods.filter(v => v && v.key in umbraSet).length - 1;
    // 胞绊套：两张同时装备时，不同属性有各自的套装数值
    const kinboundSet: { [key: string]: { [prop: string]: number } } = {
      "3d": { R: 165 / 132, smd: 35 / 33 },
      "3e": { D: 265 / 220, smd: 35 / 33 },
    };
    const kinboundCount = mods.filter(v => v && v.key in kinboundSet).length;
    let rst = mods.map(mod => {
      if (mod && mod.key in umbraSet) {
        let mapped = clone(mod);
        mapped.setMul = umbraSet[mod.key][umbraSetCount];
        return mapped;
      }
      if (mod && mod.key in kinboundSet) {
        let mapped = clone(mod);
        mapped.setMulByProp = kinboundCount >= 2 ? { ...kinboundSet[mod.key] } : null;
        return mapped;
      }
      if (mod && mod.id === "Sentient Surge") {
        // Sentient Surge：每根激活的触须使暴击率 / 触发几率 +60%，最多 4 根触须
        let mapped = clone(mod);
        mapped.setMulByProp = { "0": 4, "2": 4 };
        return mapped;
      }
      return mod;
    });
    return rst;
  }

  /**
   * 创建用于收益试算的独立配卡副本。
   * 必须复制会影响计算的全部状态，否则删除 MOD 时会连带丢失赋能 / 灵化等加成。
   */
  /**
   * 克隆一份用于试算的配装。
   * @param fast 为 true 时跳过仅用于展示的状态信息重算（收益试算只需要 compareDamage）
   */
  cloneForCalc(fast?: boolean): this {
    const Ctor = this.constructor as any;
    const nb = new Ctor(this.weapon, this.riven, this.options) as this;
    for (const key of Object.keys(this)) {
      if (CLONE_SKIP_KEYS.has(key)) continue;
      const value = (this as any)[key];
      if (key === "_mods") {
        // 试算只会替换/删除数组中的 MOD，不会修改 MOD 对象本身；共享引用即可。
        (nb as any)[key] = Array.isArray(value) ? value.slice() : value;
        continue;
      }
      // 大部分字段都是数字/布尔/字符串；cloneDeep 对原始值也会走通用分支，这里直接赋值。
      (nb as any)[key] = value === null || typeof value !== "object" ? value : cloneDeep(value);
    }
    nb.weapon = this.weapon;
    nb.riven = this.riven;
    nb._target = this._target;
    nb._mode = this._mode;
    nb.avaliableMods = this.avaliableMods;
    nb.fastMode = typeof fast === "boolean" ? fast : this.fastMode;
    if (this._damageModel) nb._damageModel = new SimpleDamageModel(this._damageModel, this._damageModel.currentArmor);
    nb.calcMods();
    return nb;
  }

  /**
   * 批量计算所有已装普通 MOD 与 Exilus 的卸下收益。
   * 这类查询通常由各槽位卡片连续触发；共享基准与工作副本，避免每张卡各克隆一次。
   */
  protected prepareModValueBatch() {
    if (this._trialCache.has(MOD_VALUE_BATCH_KEY)) return;
    // 先写标记，避免试算过程中再次进入（虽然工作副本是独立实例）；基准无效时也会写入，防止反复尝试。
    this._trialCache.set(MOD_VALUE_BATCH_KEY, 1);
    const baseVal = this.compareDamage;
    if (!(baseVal > 0) || !Number.isFinite(baseVal)) return;

    const workspace = this.cloneForCalc(true);
    if (typeof (workspace as any).freezeElementalStatusForBenchmark === "function") (workspace as any).freezeElementalStatusForBenchmark();
    const baseMods = workspace._mods.slice();
    const baseExilus = workspace._exilus;

    for (let index = 0; index < baseMods.length; index++) {
      const mod = baseMods[index];
      if (!mod) continue;
      const cacheKey = `remove|${this.modSearchKey(mod)}`;
      if (this._trialCache.has(cacheKey)) continue;
      workspace._mods = baseMods.slice();
      workspace._exilus = baseExilus;
      workspace._mods.splice(index, 1);
      workspace._mods = workspace.mapRankUpMods(workspace._mods);
      workspace.calcMods();
      const withoutVal = workspace.compareDamage;
      const result = Number.isFinite(withoutVal) && withoutVal > 0 ? baseVal / withoutVal - 1 : 0;
      this._trialCache.set(cacheKey, result);
    }

    if (baseExilus) {
      const cacheKey = `removex|${this.modSearchKey(baseExilus)}`;
      if (!this._trialCache.has(cacheKey)) {
        workspace._mods = baseMods.slice();
        workspace._exilus = null;
        workspace.calcMods();
        const withoutVal = workspace.compareDamage;
        const result = Number.isFinite(withoutVal) && withoutVal > 0 ? baseVal / withoutVal - 1 : 0;
        this._trialCache.set(cacheKey, result);
      }
    }
  }

  /**
   * 返回 MOD 对当前配卡的边际收益（当前伤害 / 卸下 MOD 后伤害 - 1，小数）。
   * @param index 也可以是 mod.id
   */
  modValue(index: number | string) {
    if (typeof index === "string") {
      const modIndex = this._mods.findIndex(v => v && v.id === index);
      if (modIndex < 0) {
        const target = this._exilus;
        if (!target || target.id !== index) return 0;
        const cacheKey = `removex|${this.modSearchKey(target)}`;
        const cached = this._trialCache.get(cacheKey);
        if (cached !== undefined) return cached;
        this.prepareModValueBatch();
        return this._trialCache.get(cacheKey) ?? 0;
      }
      index = modIndex;
    }
    if (typeof index !== "number" || !this._mods[index]) return 0;
    const cacheKey = `remove|${this.modSearchKey(this._mods[index])}`;
    const cached = this._trialCache.get(cacheKey);
    if (cached !== undefined) return cached;
    this.prepareModValueBatch();
    return this._trialCache.get(cacheKey) ?? 0;
  }

  /**
   * 返回 BUFF 对当前配卡的边际收益（当前伤害 / 卸下 BUFF 后伤害 - 1，小数）。
   * @param index 也可以是 buff.id
   */
  buffValue(index: number | string) {
    if (typeof index === "string") index = this._buffs.findIndex(v => v && v.data.id === index);
    if (typeof index !== "number" || !this._buffs[index]) return 0;
    const baseVal = this.compareDamage;
    if (!(baseVal > 0)) return 0;
    const nb = this.cloneForCalc(true);
    nb._buffs.splice(index, 1);
    nb.calcMods();
    const withoutVal = nb.compareDamage;
    return withoutVal > 0 ? baseVal / withoutVal - 1 : 0;
  }

  protected removeTrialMod(build: ModBuild, replacing: NormalMod) {
    if (!replacing) return;
    if (build._exilus && build._exilus.key === replacing.key) {
      build._exilus = null;
      return;
    }
    const index = build._mods.findIndex(v => v && v.key === replacing.key);
    if (index >= 0) build._mods.splice(index, 1);
  }

  /** 试算时把新 MOD 放入正确的槽位；Exilus MOD 不占用普通 MOD 槽。 */
  protected addTrialMods(build: ModBuild, mods: NormalMod[]) {
    for (const mod of mods) {
      if (!mod) continue;
      if (mod.exilus) build._exilus = mod;
      else build._mods.push(mod);
    }
    build._mods = build.mapRankUpMods(compact(build._mods));
  }

  /**
   * 返回把 MOD（或元素组合）加入当前配卡后的实际伤害提升（小数）。
   * 不再使用按属性写死的近似公式，所有情况都走完整重算，保证排序与引擎结果一致。
   * @param mod NormalMod 或用于元素组合的 NormalMod[]
   * @param replacing 当前槽位将被替换的 MOD；收益以替换前的完整配卡为基准
   */
  testMod(mod: NormalMod | NormalMod[], replacing: NormalMod = null) {
    const added = (Array.isArray(mod) ? mod : [mod]).filter(Boolean);
    if (added.length === 0) return -1;
    const cacheKey = `add|${added.map(item => this.modSearchKey(item)).join("\u001f")}${replacing ? `|replace:${this.modSearchKey(replacing)}` : ""}`;
    const cached = this._trialCache.get(cacheKey);
    if (cached !== undefined) return cached;
    const validation = this.cloneForCalc(true) as ModBuild;
    this.removeTrialMod(validation, replacing);
    validation.calcMods();
    if (added.some(m => !validation.isValidMod(m) || validation.isNoNeedMod(m))) return -1;
    const baseVal = this.compareDamage;
    if (!(baseVal > 0) || !Number.isFinite(baseVal)) return -1;
    const nb = this.cloneForCalc(true) as ModBuild;
    if (typeof (nb as any).freezeElementalStatusForBenchmark === "function") (nb as any).freezeElementalStatusForBenchmark();
    this.removeTrialMod(nb, replacing);
    this.addTrialMods(nb, added);
    nb.calcMods();
    const newVal = nb.compareDamage;
    const result = Number.isFinite(newVal) && newVal > 0 ? newVal / baseVal - 1 : -1;
    this._trialCache.set(cacheKey, result);
    return result;
  }

  /**
   * 批量计算把单张 MOD 加入当前配卡后的收益。
   *
   * 同一批候选共享一份试算副本：只 clone 一次基准状态，然后逐个替换
   * `_mods` 并重算。逐张调用 `testMod` 时，每张卡都会重新 clone 并先算一遍
   * 基准配卡；批量入口省掉这些重复工作，结果仍写入同一个 `_trialCache`，
   * 后续单张查询保持原有行为。
   */
  testMods(mods: NormalMod[], replacing: NormalMod = null): number[] {
    const results = new Array<number>(mods.length).fill(-1);
    if (!mods.length) return results;

    const pending: { index: number; mod: NormalMod; cacheKey: string }[] = [];
    for (let index = 0; index < mods.length; index++) {
      const mod = mods[index];
      if (!mod) continue;
      const cacheKey = `add|${this.modSearchKey(mod)}${replacing ? `|replace:${this.modSearchKey(replacing)}` : ""}`;
      const cached = this._trialCache.get(cacheKey);
      if (cached !== undefined) {
        results[index] = cached;
        continue;
      }
      pending.push({ index, mod, cacheKey });
    }
    if (!pending.length) return results;

    const validation = this.cloneForCalc(true) as ModBuild;
    this.removeTrialMod(validation, replacing);
    validation.calcMods();
    const validPending = pending.filter(({ mod }) => validation.isValidMod(mod) && !validation.isNoNeedMod(mod));
    if (!validPending.length) return results;

    const baseVal = this.compareDamage;
    if (!(baseVal > 0) || !Number.isFinite(baseVal)) return results;

    const workspace = this.cloneForCalc(true) as ModBuild;
    if (typeof (workspace as any).freezeElementalStatusForBenchmark === "function") (workspace as any).freezeElementalStatusForBenchmark();
    this.removeTrialMod(workspace, replacing);
    const baseMods = compact(workspace._mods);
    const baseExilus = workspace._exilus;

    for (const { index, mod, cacheKey } of validPending) {
      workspace._mods = baseMods.slice();
      workspace._exilus = baseExilus;
      this.addTrialMods(workspace, [mod]);
      workspace.calcMods();
      const newVal = workspace.compareDamage;
      const result = Number.isFinite(newVal) && newVal > 0 ? newVal / baseVal - 1 : -1;
      this._trialCache.set(cacheKey, result);
      results[index] = result;
    }
    return results;
  }

  /**
   * 返回某个赋能对当前配卡的收益（总伤害相对提升，小数）。
   * 以同一套配卡不装备任何赋能为基准；默认按满层计算。
   */
  testArcane(arcane: WeaponArcaneData, stacks?: number, slot: "primary" | "secondary" | "melee" = "primary") {
    if (!arcane) return 0;
    const base = this.cloneForCalc(true);
    if (slot === "secondary") {
      base.secondaryArcane = null;
      base.secondaryArcaneStacks = 0;
    } else {
      base.arcane = null;
      base.arcaneStacks = 0;
    }
    base.calcMods();
    const target = this.cloneForCalc(true);
    if (slot === "secondary") {
      target.secondaryArcane = arcane;
      target.secondaryArcaneStacks = typeof stacks === "number" ? stacks : getArcaneMaxStacks(arcane);
    } else {
      target.arcane = arcane;
      target.arcaneStacks = typeof stacks === "number" ? stacks : getArcaneMaxStacks(arcane);
    }
    target.calcMods();
    const baseVal = base.compareDamage;
    if (!baseVal) return 0;
    return target.compareDamage / baseVal - 1;
  }

  /**
   * 批量计算多个赋能对当前配卡的收益率。
   * 共享基准与工作副本，避免逐个赋能重复 clone / 重算基准。
   */
  testArcanes(arcanes: WeaponArcaneData[], slot: "primary" | "secondary" | "melee" = "primary"): Record<string, number> {
    const results: Record<string, number> = {};
    if (!arcanes?.length) return results;
    const base = this.cloneForCalc(true);
    if (slot === "secondary") {
      base.secondaryArcane = null;
      base.secondaryArcaneStacks = 0;
    } else {
      base.arcane = null;
      base.arcaneStacks = 0;
    }
    base.calcMods();
    const baseVal = base.compareDamage;
    if (!baseVal) return results;

    const workspace = this.cloneForCalc(true);
    for (const arcane of arcanes) {
      if (!arcane) continue;
      if (slot === "secondary") {
        workspace.secondaryArcane = arcane;
        workspace.secondaryArcaneStacks = getArcaneMaxStacks(arcane);
      } else {
        workspace.arcane = arcane;
        workspace.arcaneStacks = getArcaneMaxStacks(arcane);
      }
      workspace.calcMods();
      const value = workspace.compareDamage;
      results[arcane.id] = Number.isFinite(value) && value > 0 ? value / baseVal - 1 : 0;
    }
    return results;
  }

  /**
   * 计算某个灵化词条在当前配卡下的收益。
   * 基准为保留其他阶段当前选择、仅移除该阶段词条；目标为在该阶段选择指定词条。
   */
  testIncarnon(tier: number, optionId: string) {
    const data = IncarnonDatabase.get(this.weapon?.name);
    const stage = data?.tiers.find(v => v.tier === tier);
    if (!stage || !stage.options.some(v => v.id === optionId)) return 0;
    const base = this.cloneForCalc(true);
    base.incarnon = { ...(base.incarnon || {}) };
    delete base.incarnon[tier];
    base.calcMods();
    const target = this.cloneForCalc(true);
    target.incarnon = { ...(target.incarnon || {}), [tier]: optionId };
    target.calcMods();
    const baseVal = base.compareDamage;
    if (!baseVal) return 0;
    return target.compareDamage / baseVal - 1;
  }

  /**
   * 批量计算某一灵化阶段所有词条的收益。
   * 同阶段各词条共享“移除该阶段”的基准与工作副本，避免每个词条重复克隆。
   */
  testIncarnonOptions(tier: number): Record<string, number> {
    const results: Record<string, number> = {};
    const data = IncarnonDatabase.get(this.weapon?.name);
    const stage = data?.tiers.find(v => v.tier === tier);
    if (!stage) return results;
    const base = this.cloneForCalc(true);
    base.incarnon = { ...(base.incarnon || {}) };
    delete base.incarnon[tier];
    base.calcMods();
    const baseVal = base.compareDamage;
    if (!(baseVal > 0) || !Number.isFinite(baseVal)) return results;

    const workspace = this.cloneForCalc(true);
    workspace.incarnon = { ...(workspace.incarnon || {}) };
    for (const option of stage.options) {
      workspace.incarnon[tier] = option.id;
      workspace.calcMods();
      const value = workspace.compareDamage;
      results[option.id] = Number.isFinite(value) && value > 0 ? value / baseVal - 1 : 0;
    }
    return results;
  }

  /**
   * 自动按武器属性填充MOD
   * @param slots 可用的插槽数
   * @param useRiven 是否使用紫卡 0 = 不用 1 = 自动选择 2 = 必须用
   */
  fill(slots = 8, useRiven = 0) {
    // 初始化
    this.clear();
    this.fillEmpty(slots, useRiven);
  }

  /** 搜索缓存的 MOD 身份：只依赖卡本身，不依赖它在候选数组里的位置。 */
  protected modSearchKey(mod: NormalMod): string {
    if (!mod) return "";
    const cached = modSearchKeyCache.get(mod);
    if (cached && cached.level === mod.level && cached.setMul === mod.setMul && cached.setMulByProp === mod.setMulByProp && cached.propsRef === mod._props) return cached.key;
    const key = mod.id === "RIVENFAKE" ? `RIVENFAKE:${mod.props[0]?.[0] ?? ""}` : `${mod.riven ?? mod.id}|${mod.props.map(([id, value]) => `${id}:${value}`).join(",")}`;
    modSearchKeyCache.set(mod, { level: mod.level, setMul: mod.setMul, setMulByProp: mod.setMulByProp, propsRef: mod._props, key });
    return key;
  }

  /** 搜索时允许使用的最大容量；“放入后全匹配极化”不改变伤害身份。 */
  protected getSearchCapacityLimit(slots: number): number {
    return this.isExtendCost ? Math.max(this.maxCost, 60 + 4 * Math.min(5, slots) + (this.weapon.tags.has("Melee") ? 10 : 0)) : this.maxCost;
  }

  /**
   * 轻量级自动填充：纯搜索负责移动，ModBuild 只提供一个带语义缓存的评分器。
   * 用户已有的卡保持位置不动；新增的卡可以在替换、删除和元素重排之间继续改进。
   */
  protected fillEmptySearch(slots: number, useRiven: number, lib: NormalMod[]) {
    let existing = compact(this._mods);
    if (useRiven === 2 && this.riven) {
      this.applyMod(this.riven.normalMod(this.weapon));
      existing = compact(this._mods);
    }

    const keyOf = (mod: NormalMod) => this.modSearchKey(mod);
    const present = new Set(existing.map(keyOf));
    const candidates = (lib || []).filter(mod => mod && !present.has(keyOf(mod)));
    if (useRiven === 1 && this.riven) candidates.push(this.riven.normalMod(this.weapon));

    if (existing.length >= slots || candidates.length === 0) {
      this._mods = existing.slice(0, slots);
      this.calcMods();
      if (!this.fastMode) this.recalcPolarizations();
      return;
    }

    const cache = new Map<string, number>();
    const workspace = this.cloneForCalc(true) as ModBuild;
    // 搜索只需要 compareDamage；跳过每个候选的状态覆盖展示和极化重算，最终命中后写回再完整计算。
    workspace.fastMode = true;
    if (typeof (workspace as any).freezeElementalStatusForBenchmark === "function") (workspace as any).freezeElementalStatusForBenchmark();
    const stateKey = (mods: NormalMod[]) => mods.map(keyOf).join("\u001f");
    const score = (mods: NormalMod[]) => {
      const key = stateKey(mods);
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
      workspace._mods = compact(workspace.mapRankUpMods(mods));
      workspace.calcMods();
      const value = workspace.compareDamage;
      const result = Number.isFinite(value) && value > 0 ? value : -Infinity;
      cache.set(key, result);
      return result;
    };
    const capacityLimit = this.getSearchCapacityLimit(slots);
    const canUse = (state: NormalMod[], candidate: NormalMod) => {
      if (!candidate) return false;
      // 自动推荐不得给出超容量配卡。这里按“每槽都可极化到匹配极性”的最小消耗判断：
      // 满极化仍装不下才是真正的不合法，Forma 的次数只影响成本，不影响伤害身份。
      if (!fitsCapacity([...state, candidate], capacityLimit)) return false;
      const previous = this._mods;
      this._mods = state;
      try {
        return this.isValidMod(candidate) && !this.isNoNeedMod(candidate);
      } finally {
        this._mods = previous;
      }
    };
    const isElement = (mod: NormalMod) => mod.props.some(([id]) => ["4", "5", "6", "7"].includes(id));
    const orderVariants = (items: NormalMod[], lockedCount: number) => elementOrderVariants(items, isElement, keyOf, lockedCount);
    const lockedCount = existing.length;
    const common = {
      maxSlots: slots,
      lockedCount,
      keyOf,
      score,
      tieOf: (items: NormalMod[]) => items.reduce((sum, mod) => sum + (mod?.cost || 0), 0),
      canUse,
      orderVariants,
      candidateSeeds: false,
      maxPasses: 12,
      maxEvaluations: 8000,
    };

    // 多起点：原始配卡 + 每种主要元素最强的可用载体。单独一个全元素起点容易卡在局部最优。
    const starts: NormalMod[][] = [existing.slice()];
    const elementBest = new Map<string, { mod: NormalMod; value: number }>();
    for (const mod of candidates) {
      for (const [id, value] of mod.props) {
        if (!["4", "5", "6", "7"].includes(id) || !(value > 0)) continue;
        const previous = elementBest.get(id);
        if (!previous || value > previous.value) elementBest.set(id, { mod, value });
      }
    }
    for (const { mod } of elementBest.values()) {
      if (existing.length < slots && canUse(existing, mod)) starts.push([...existing, mod]);
    }

    let best: OptimizeLoadoutResult<NormalMod> = null;
    for (const start of starts) {
      const result = optimizeLoadout({ ...common, initial: start, candidates });
      if (!best || result.score > best.score + 1e-10) best = result;
    }
    this._mods = this.mapRankUpMods((best?.items || existing).slice(0, slots));
    this.calcMods();
    // 保持列表长度以兼容编辑器的 8 槽渲染；空位用 undefined 表示。
    if (this._mods.length < 8) this._mods.length = 8;
    if (!this.fastMode) this.recalcPolarizations();
  }

  /**
   * 自动按武器属性填充MOD(不移除已有,使用特定卡库)
   *
   * @param [slots=8] 可用的插槽数
   * @param [useRiven=0] 是否使用紫卡 0 = 不用 1 = 自动选择 2 = 必须用
   * @param [lib=this.avaliableMods] 卡库
   * @param [rivenLimit=0] 紫卡词条数
   */
  fillEmpty(slots = 8, useRiven = 0, lib = this.avaliableMods, rivenLimit = 0) {
    // 紫卡词条试算把一条紫卡拆成多个虚拟 MOD 参与填卡，仍使用原有的专门流程。
    // 普通填卡/自动配卡走新的纯搜索核心。
    if (!rivenLimit) return this.fillEmptySearch(slots, useRiven, lib);

    // 根据武器自动选择所有可安装的MOD
    let mods = (this._mods = compact(this._mods));
    let othermods = lib.filter(v => !mods.some(k => (v.id === k.id && (v.id === "RIVENFAKE" ? v.props[0][0] === k.props[0][0] : true)) || v.primed === k.id));
    let rivenCount = mods.reduce((a, b) => a + (b.id === "RIVENFAKE" ? 1 : 0), 0),
      rivenSlots = rivenLimit ? slots + rivenLimit - 1 : slots;
    if (useRiven > 0) {
      if (useRiven == 2) this.applyMod(this.riven.normalMod(this.weapon));
      // 1. 将紫卡直接插入
      else othermods.push(this.riven.normalMod(this.weapon)); // 1. 将紫卡作为一张普卡进行计算
    }
    const elmMods = othermods.filter(v => v.isElement && !othermods.some(mod => mod.primed === v.id)).sort((a, b) => b.props[0][1] - a.props[0][1]);
    // 获取所有元素组合
    const elementsGroups = getComb(elmMods, 4);
    function getComb<T extends NormalMod>(arr: T[], maxL: number) {
      const len = maxL ? Math.min(arr.length, maxL) : arr.length;
      const rst: [T, T][] = [];
      for (let i = 0; i < len; i++) for (let j = i + 1; j < len; j++) if (arr[i].elemType !== arr[j].elemType) rst.push([arr[i], arr[j]]);
      return rst;
    }

    let sortableMods = [...othermods.map(v => [[v], 0] as [NormalMod[], number]), ...elementsGroups.map(v => [v, 0] as [NormalMod[], number])];
    let iteration = 0;
    while (this._mods.length < rivenSlots && sortableMods.length > 0) {
      ++iteration;
      // 2. 计算收益
      // console.log("开始计算收益: ", this._mods.length)
      sortableMods.forEach(v => {
        if (v[0][0].id === "RIVENFAKE" ? rivenCount >= rivenLimit : this._mods.length - rivenCount >= rivenSlots - rivenLimit) v[1] = -2;
        else v[1] = this.testMod(v[0]);
        // if (v[0][0].id !== "RIVENFAKE") console.log(`[第${iteration}次迭代]测试收益(在[${this._mods.map(v => v.name).join(",")}]中): [`, v[0].join(), "]的收益是", v[1]);
      });
      // 3. 把所有卡按收益排序 []
      sortableMods.sort((a, b) =>
        b[1] == a[1] ? (NormalCardDependTable[a[0][0].id] === b[0][0].id ? 1 : b[0][0].name.localeCompare(a[0][0].name)) : b[1] - a[1]
      );
      if (sortableMods.length > 0) {
        // console.log("计算收益最高值: ", sortableMods[0][0].name, "的收益是", sortableMods[0][1]);
        // 4. 将收益最高的一项插入并移出数组
        let expMod = sortableMods.shift();
        // 跳过负收益 (可能是被过滤的)
        if (expMod[1] < 0) break;
        if (expMod[0][0].id === "RIVENFAKE") rivenCount++;
        this.applyMod(expMod[0]);
        // 5. 重复以上步骤直到卡槽充满
      }
    }
    if (this._mods.length < 8) this._mods.length = 8;
    if (!this.fastMode) this.recalcPolarizations();
  }
  /** 旧的虚拟词条流程已被统一搜索替代，保留入口只为兼容旧调用方。 */
  findBestRiven4(slots = 8): RivenMod {
    return this.findBestRiven(slots);
  }

  /** @deprecated 旧紫卡虚拟词条启发式；新代码使用 findBestRiven 的统一搜索。 */
  findBestRivenSub(slots = 8, offset = 1): RivenMod {
    let newBuild: ModBuild = new (this.constructor as any)(this.weapon, this.riven, this.options, true);
    newBuild.fill(slots - offset, 0);
    // 生成所有紫卡
    // 1. 列出所有属性
    let upLevel = toUpLevel(4, true),
      negaUpLevel = toNegaUpLevel(4, true);
    let avaliableProps = RivenPropertyDataBase[this.riven.mod]
      .filter(v => {
        if (v.noDmg) return false;
        if (["G", "I", "C", "O"].includes(v.id)) return this.enemyDmgType === v.id;
        if (this.allowElementTypes) {
          if (["4", "5", "6", "7", "8", "9", "A"].includes(v.id) && !this.allowElementTypes.includes(v.id)) return false;
        } else if (["4", "5", "6", "8", "9", "A"].includes(v.id)) return false;
        return true;
      })
      .map(v => {
        let base = this.weapon.getPropBaseValue(v.id) * upLevel;
        return new ValuedRivenProperty(v, 1, base, upLevel);
      });
    // 负面属性
    let negativeProp = RivenPropertyDataBase[this.riven.mod].find(
      v => v.id === (this.weapon.name === "Vectis Prime" ? "L" : "H") || v.id === "U" || (this.riven.mod === "Shotgun" && v.id === "Z")
    );
    let valuedNegativeProp = new ValuedRivenProperty(
      negativeProp,
      this.weapon.name === "Vectis Prime" ? 1.1 : 1,
      this.weapon.getPropBaseValue(negativeProp.id),
      -negaUpLevel
    );

    // 将属性虚拟成MOD
    let fakeMods = avaliableProps.map(
      v =>
        ({
          key: "01",
          id: "RIVENFAKE",
          name: v.prop.sName,
          type: "",
          desc: "裂罅MOD",
          polarity: "r",
          cost: 18,
          rarity: "x",
          props: [[v.prop.id, v.value]] as [string, number][],
        }) as NormalMod
    );
    let rivenArea = this.avaliableMods.concat(fakeMods);
    // 将紫卡属性作为虚拟MOD参与正常fill
    newBuild.fillEmpty(slots, 0, rivenArea, 3);

    // 计算有紫卡属性后收益最低的mod 如果不是紫卡就去掉收益最低的紫卡再计算一次
    let valueList = newBuild._mods.map((_, i) => [i, newBuild.modValue(i)]).filter(v => newBuild._mods[v[0]].id === "RIVENFAKE");
    let removeAble = minBy(valueList, v => v[1]);
    // console.log("去掉该卡", newBuild._mods[removeAble[0]].name);
    newBuild._mods.splice(removeAble[0], 1);
    newBuild.calcMods();
    newBuild.fillEmpty(slots, 0, fakeMods, 3);
    // 结算 生成紫卡
    let resultProps = newBuild.mods
      .filter(v => v.id === "RIVENFAKE")
      .map(v => new ValuedRivenProperty(RivenDatabase.getPropByName(v.props[0][0]), v.props[0][1], v.props[0][1], 1));
    // console.log(newBuild.mods.map(v => v.name).join(","));
    let newRiven = new RivenMod(this.riven);
    newRiven.properties = resultProps;
    newRiven.properties.push(valuedNegativeProp);
    newRiven.upLevel = upLevel;
    newRiven.rank = 16;
    newRiven.subfix = "";
    newRiven.recycleTimes = 999;
    newRiven.hasNegativeProp = true;
    return newRiven;
  }
  /**
   * 自动按当前武器和目标生成“满roll理想紫卡”的推荐。
   *
   * 枚举所有合理的 3 正词条组合 → 用固定六卡基准快速粗筛 → 对前列候选跑同一套
   * 容量过滤、带缓存和多起点的配卡搜索，再按最终 compareDamage 选优。
   * 这是有范围、有粗筛的候选搜索，不宣称是全部紫卡词条、全部数值区间的全局最优；
   * 推荐结果只用于估价，不覆盖玩家手头的真实紫卡。
   */
  findBestRiven(slots = 8): RivenMod {
    const Ctor = this.constructor as any;
    const upLevel = toUpLevel(4, true);
    const negaUpLevel = toNegaUpLevel(3, true);
    const rivenRef = this.riven.weapon;
    const propertyPool = RivenPropertyDataBase[this.riven.mod];
    const elementProps = ["4", "5", "6", "7", "8", "9", "A"];
    const availableProps = propertyPool
      .filter(v => {
        if (v.noDmg || v.onlyNegative || v.spliced) return false;
        // 只把已选中的派系/允许的元素纳入推荐，避免生成当前目标根本吃不到的“最优”。
        if (["G", "I", "C"].includes(v.id)) return this.enemyDmgType === v.id;
        if (this.allowElementTypes && elementProps.includes(v.id)) return this.allowElementTypes.includes(v.id);
        return true;
      })
      .map(v => new ValuedRivenProperty(v, 1, rivenRef.getPropBaseValue(v.id) * upLevel, upLevel));
    const combos = choose(availableProps, 3);
    if (!availableProps.length || !combos.length) return this.riven;

    // 负面词条取不影响当前模型的“无害负面”。若该武器类型没有首选词条，回退到同类的无害项。
    const preferredNegative = this.weapon.name === "Vectis Prime" ? "L" : "H";
    const negativeProp =
      propertyPool.find(v => v.id === preferredNegative && !v.onlyPositive) ||
      propertyPool.find(v => ["Z", "V", "M"].includes(v.id) && !v.onlyPositive && !v.spliced) ||
      propertyPool.find(v => !v.onlyPositive && !v.spliced && v.noDmg) ||
      propertyPool.find(v => !v.onlyPositive && !v.spliced);
    if (!negativeProp) return this.riven;
    const negativeValue = rivenRef.getPropBaseValue(negativeProp.id);

    const makeRiven = (props: ValuedRivenProperty[]) => {
      const candidate = new RivenMod(this.riven);
      candidate.properties = props.concat(new ValuedRivenProperty(negativeProp, 1, negativeValue, -negaUpLevel));
      candidate.upLevel = 1;
      candidate.rank = 16;
      candidate.subfix = "";
      candidate.recycleTimes = 999;
      candidate.hasNegativeProp = true;
      return candidate;
    };

    // 便宜的第一阶段：六张固定普卡只负责给不同紫卡词条组合一个可比较的基准。
    const reference = new Ctor(this.weapon, this.riven, this.options, true);
    reference.fill(Math.max(1, slots - 2), 0);
    const referenceMods: NormalMod[] = reference.vmods;
    const capacityLimit = this.getSearchCapacityLimit(slots);
    const rough = combos.map(props => {
      const candidate = makeRiven(props);
      const rivenMod = candidate.normalMod(this.weapon);
      if (!fitsCapacity([...referenceMods, rivenMod], capacityLimit)) return { candidate, score: -Infinity };
      const probe = new Ctor(this.weapon, candidate, this.options, true);
      probe.applyMod(referenceMods.concat(rivenMod));
      const value = probe.compareDamage;
      return { candidate, score: Number.isFinite(value) ? value : -Infinity };
    });
    rough.sort((a, b) => b.score - a.score);
    const shortlist = rough.slice(0, Math.min(8, rough.length));

    // 第二阶段：粗筛幸存者才付出完整搜索成本；它们都走和自动填充完全相同的评估与合法性规则。
    let bestRiven = shortlist[0]?.candidate || this.riven;
    let bestScore = -Infinity;
    for (const { candidate } of shortlist) {
      const evaluated = new Ctor(this.weapon, candidate, this.options, true);
      evaluated.fill(slots, 2);
      const value = evaluated.compareDamage;
      if (Number.isFinite(value) && value > bestScore) {
        bestScore = value;
        bestRiven = candidate;
      }
    }
    return bestRiven;
  }
  /**
   * 应用通用属性
   * @param mod MOD
   * @param pName 属性id或名称
   * @param pValue 属性值
   */
  applyProp(mod: NormalMod, pName: string, pValue: number) {
    if (this.weapon && !this.weapon.canAim && AIM_ONLY_PROP_IDS.has(pName)) return;
    let oriDmg: [string, number];
    switch (pName) {
      case "K": /* 近战伤害 baseDmg */
      case "D":
        /* 伤害 baseDmg */ this._baseDamageMul = this._baseDamageMul + pValue;
        break;
      case "0":
        /* 暴击率 critChance */ this._critChanceMul = this._critChanceMul + pValue;
        break;
      case "1":
        /* 暴击伤害 critMul */ this._critMulMul = this._critMulMul + pValue;
        break;
      case "cd":
        /* 暴击率/暴击伤害 critChance/critMul */ this._critChanceMul = this._critChanceMul + pValue;
        this._critMulMul = this._critMulMul + pValue;
        break;
      case "2":
        /* 触发几率 procChance */ this._procChanceMul = this._procChanceMul + pValue;
        break;
      case "3":
        /* 触发时间 procDuration */ this._procDurationMul = this._procDurationMul + pValue;
        break;
      case "4":
        /* 火焰伤害 heatDmg */ this.heatMul = this._heatMul + pValue;
        break;
      case "5":
        /* 冰冻伤害 coldDmg */ this.coldMul = this._coldMul + pValue;
        break;
      case "6":
        /* 毒素伤害 toxinDmg */ this.toxinMul = this._toxinMul + pValue;
        break;
      case "7":
        /* 电击伤害 electricityDmg */ this.electricityMul = this._electricityMul + pValue;
        break;
      case "8":
        /* 冲击伤害 impaDmg */ this.impactMul = this._impactMul + pValue;
        if (mod && pValue > 0) this.recordPhysicalMod("Impact");
        break;
      case "9":
        /* 穿刺伤害 puncDmg */ this.punctureMul = this._punctureMul + pValue;
        if (mod && pValue > 0) this.recordPhysicalMod("Puncture");
        break;
      case "A":
        /* 切割伤害 slasDmg */ this.slashMul = this._slashMul + pValue;
        if (mod && pValue > 0) this.recordPhysicalMod("Slash");
        break;
      case "G":
        /* 对Grineer伤害 grinDmg */ this._enemyDmgMul[0] = this._enemyDmgMul[0] + pValue;
        break;
      case "C":
        /* 对Corpus伤害 corpDmg */ this._enemyDmgMul[1] = this._enemyDmgMul[1] + pValue;
        break;
      case "I":
        /* 对Infested伤害 infeDmg */ this._enemyDmgMul[2] = this._enemyDmgMul[2] + pValue;
        break;
      case "od":
        /* 对堕落者伤害 */ this._enemyDmgMul[3] = this._enemyDmgMul[3] + pValue;
        break;
      case "smd":
        /* 对Sentient伤害 */ this._enemyDmgMul[4] = this._enemyDmgMul[4] + pValue;
        break;
      case "mur":
        /* 对 Murmur 伤害 */ this._enemyDmgMul[5] = this._enemyDmgMul[5] + pValue;
        break;
      case "?":
        /* 对 Scaldra 伤害 */ this._enemyDmgMul[6] = this._enemyDmgMul[6] + pValue;
        break;
      case "~":
        /* 对 Techrot 伤害 */ this._enemyDmgMul[7] = this._enemyDmgMul[7] + pValue;
        break;
      case "hm":
        /* 爆头伤害 headShotMul */ this._headShotMulMul = this._headShotMulMul + pValue;
        break;
      case "da": /* 正中红心 overallMul */
      case "oad":
        /* 总伤害 overallMul */ this._overallMul = (this._overallMul * (100 + pValue)) / 100;
        break;
      case "sd":
        /* 触发伤害 procDamageMul */ this._procDamageMul = this._procDamageMul + pValue;
        break;
      case "tsd":
        /* 毒素异常状态伤害 */ this._toxinStatusDamageMul = this._toxinStatusDamageMul + pValue;
        break;
      case "e0":
        /* 总暴击率 */ this._critChanceExtra += (this._critChanceExtra * (100 + pValue)) / 100;
        break;
      case "e1":
        /* 总暴击伤害 */ this._critMulExtra = (this._critMulExtra * (100 + pValue)) / 100;
        break;
      case "e2":
        /* 总触发率 */ this._procChanceExtra += (this._procChanceExtra * (100 + pValue)) / 100;
        break;
      case "e3":
        /* 总触发时间 */ this._procDurationExtra += (this._procDurationExtra * (100 + pValue)) / 100;
        break;
      case "i0":
        /* 加法暴击 critChanceAdd */ this._critChanceAdd = this._critChanceAdd + pValue;
        break;
      case "cda":
        /* 最终暴击伤害倍率加值 */ this._critMulAdd = this._critMulAdd + pValue;
        break;
      case "cwh":
        /* 爆头加法暴击 critWhenHeadshotAdd */ this._critWhenHeadshotAdd = this._critWhenHeadshotAdd + pValue;
        break;
      case "dmg":
        /* 伤害 baseDamageMul */ this._baseDamageMul = this._baseDamageMul + pValue;
        break;
      case "erd":
        /* 辐射伤害 */ this.applyStandaloneElement("Radiation", pValue / 100);
        break;
      case "ecd":
        /* 腐蚀伤害 */ this.applyStandaloneElement("Corrosive", pValue / 100);
        break;
      case "emg":
        /* 磁力伤害 */ this.applyStandaloneElement("Magnetic", pValue / 100);
        break;
      case "evr":
        /* 病毒伤害 */ this.applyStandaloneElement("Viral", pValue / 100);
        break;
      case "egs":
        /* 毒气伤害 */ this.applyStandaloneElement("Gas", pValue / 100);
        break;
      case "ebl":
        /* 爆炸伤害 */ this.applyStandaloneElement("Blast", pValue / 100);
        break;
      case "etau":
        /* Tau 伤害 */ this.tauMul = this._tauMul + pValue;
        break;
      case "evd":
        /* 虚空伤害 */ this.applyStandaloneElement("Void", pValue / 100);
        break;
      // 裂罅拼接专属词条
      case "b":
        /* 爆炸伤害 */ this.applyStandaloneElement("Blast", pValue / 100);
        break;
      case "d":
        /* 腐蚀伤害 */ this.applyStandaloneElement("Corrosive", pValue / 100);
        break;
      case "j":
        /* 毒气伤害 */ this.applyStandaloneElement("Gas", pValue / 100);
        break;
      case "n":
        /* 磁力伤害 */ this.applyStandaloneElement("Magnetic", pValue / 100);
        break;
      case "o":
        /* 辐射伤害 */ this.applyStandaloneElement("Radiation", pValue / 100);
        break;
      case "p":
        /* 病毒伤害 */ this.applyStandaloneElement("Viral", pValue / 100);
        break;
      case "W":
        /* 状态伤害 */ this._procDamageMul += pValue;
        break;
      case "Y":
        /* 弱点伤害 */ this._weakPointDamageMul += pValue;
        break;
      case "#":
        /* 弱点暴击几率 */ this._weakPointCritChanceMul += pValue;
        break;
      case "=":
        /* 对Orokin伤害 */ this._enemyDmgMul[3] += pValue;
        break;
      case "eed":
        /* 电击伤害 */ this.electricityMul = this._electricityMul + pValue;
        break;
      case "efd":
        /* 火焰伤害 */ this.heatMul = this._heatMul + pValue;
        break;
      case "etd":
        /* 毒素伤害 */ this.toxinMul = this._toxinMul + pValue;
        break;
      case "aed":
        /* 对全种族伤害 allEnemyDmgMul */ this._allEnemyDmgMul = this._allEnemyDmgMul + pValue;
        break;
      case "i2":
        /* 加法触发几率 */ this._procChanceAdd = this._procChanceAdd + pValue;
        break;
      case "ccl":
        /* 暴击率锁定 */ this._critChanceLock = pValue;
        break;
      case "bsk":
        /* 总攻速 */ this._finalSpeedMul = (this._finalSpeedMul * (100 + pValue)) / 100;
        break;
      case "eid":
        /* 初始伤害 */ this._initialDamageMul = this._initialDamageMul + pValue;
        break;
      case "e4":
        /* Initial Heat 初始火伤 */ this._absExtra.push(["Heat", pValue]);
        break;
      case "e5":
        /* Initial Cold 初始冰伤 */ this._absExtra.push(["Cold", pValue]);
        break;
      case "e6":
        /* Initial Toxin 初始毒伤 */ this._absExtra.push(["Toxin", pValue]);
        break;
      case "e7":
        /* Initial Electricity 初始电伤 */ this._absExtra.push(["Electricity", pValue]);
        break;
      case "p4":
        /* Physical to Heat 物理转火 */ this._physicalConv.push(["Heat", pValue]);
        break;
      case "p5":
        /* Physical to Cold 物理转冰 */ this._physicalConv.push(["Cold", pValue]);
        break;
      case "p6":
        /* Physical to Toxin 物理转毒 */ this._physicalConv.push(["Toxin", pValue]);
        break;
      case "p7":
        /* Physical to Electricity 物理转电 */ this._physicalConv.push(["Electricity", pValue]);
        break;
      case "e8":
        /* Initial Impact 初始冲击 */ this._absExtra.push(["Impact", pValue]);
        break;
      case "e9":
        /* Initial Puncture 初始穿刺 */ this._absExtra.push(["Puncture", pValue]);
        break;
      case "eA":
        /* Initial Slash 初始切割 */ this._absExtra.push(["Slash", pValue]);
        break;
      case "b4":
        /** Initial Heat 初始火伤 */ this._relExtra.push(["Heat", pValue]);
        break;
      case "b5":
        /** Initial Cold 初始冰伤 */ this._relExtra.push(["Cold", pValue]);
        break;
      case "b6":
        /** Initial Toxin 初始毒伤 */ this._relExtra.push(["Toxin", pValue]);
        break;
      case "b7":
        /** Initial Electricity 初始电伤 */ this._relExtra.push(["Electricity", pValue]);
        break;
      case "b8":
        /** Initial Impact 初始冲击 */ this._relExtra.push(["Impact", pValue]);
        break;
      case "b9":
        /** Initial Puncture 初始穿刺 */ this._relExtra.push(["Puncture", pValue]);
        break;
      case "bA":
        /** Initial Slash 初始切割 */ this._relExtra.push(["Slash", pValue]);
        break;
      case "bM":
        /** Initial Magnetic 初始磁力 */ this._relExtra.push(["Magnetic", pValue]);
        break;
      case "bR":
        /** Initial Radiation 初始辐射 */ this._relExtra.push(["Radiation", pValue]);
        break;
      default:
    }
  }
  /**
   * 添加独立元素
   * @param vn 属性名称
   * @param vv 属性值
   */
  applyStandaloneElement(vn: string, vv: number) {
    let idx = this.standaloneElements.findIndex(v => v[0] === vn);
    if (idx >= 0) {
      this.standaloneElements[idx][1] = this.standaloneElements[idx][1] + vv;
    } else {
      this.standaloneElements.push([vn, vv]);
    }
  }

  // 容量计算与极化

  protected _polarizations: string[] = Array(8);
  get polarizations() {
    return this._polarizations;
  }
  protected _exilusPol: string = null;
  get exilusPol() {
    return this._exilusPol;
  }
  /** 容量 */
  get totalCost() {
    let total = this._mods.reduce((a, _, i) => (a += this.getCost(i)), 0);
    total += this.getCost(8);
    return total;
  }

  /** 获取指定位置MOD的容量 */
  getCost(modIndex: number) {
    if (modIndex === 8) return this._exilus ? this._exilus.calcCost(this._exilusPol) : 0;
    if (modIndex === 9) return this._stance ? this._stance.calcCost(this._stancePol) : 0;
    let mod = this._mods[modIndex];
    if (mod) return mod.calcCost(this._polarizations[modIndex]);
    return 0;
  }

  /** 极化次数增加最大容量 */
  get isExtendCost() {
    return this.weapon.isProgenitorWeapon || this.weapon.name == "Paracesis";
  }
  /** 最大容量 */
  get maxCost() {
    if (this.weapon.tags.has("Exalted") || this.weapon.tags.has("Virtual") || this.weapon.tags.has("Robotic Weapon") || this.weapon.tags.has("Arch-Melee"))
      return 60;
    const baseCost = this.isExtendCost ? Math.min(5, this.formaCount + this.umbraCount) * 4 + 60 : 60;
    // 架势卡与光环一样反向提供容量：
    // 未装备时沿用原有的 +10 估算；装备后按架势卡实际容量（含极性匹配）计算。
    const auraCost = this.weapon.isMelee ? (this._stance ? -this.getCost(9) : 10) : 0;
    return baseCost + auraCost;
  }
  _formaCount = 0;
  _umbraCount = 0;
  /** 极化次数 */
  get formaCount() {
    return this._formaCount;
  }
  /** 暗影极化次数 */
  get umbraCount() {
    return this._umbraCount;
  }
  /** 重新计算极化次数 */
  recalcPolarizations() {
    // 自带的极性
    let defaultPolarities = (this.weapon.polarities || "").split("");
    this._polarizations = Array(8).fill(null);
    this._exilusPol = this.weapon.exilusPolarity || null;
    // Claw 的架势槽：普通 Claw 使用武器自带架势极性，野兽利爪姿势槽固定 Penjaga。
    this._stancePol = this.stanceKind ? (this.weapon.isBeastClaw ? "y" : this.weapon.stancePolarity || null) : null;
    this._formaCount = 0;
    this._umbraCount = 0;
    // 匹配自带槽位
    // - 正面极性
    const deltaSeq = this._mods.map((v, i) => [i, v ? v.delta : 0]).sort((a, b) => b[1] - a[1]);
    // - 负面极性
    const thetaSeq = this._mods.map((v, i) => [i, v ? v.theta : 0]).sort((a, b) => a[1] - b[1]);
    deltaSeq.forEach(([i]) => {
      if (this._mods[i]) {
        let matched = defaultPolarities.indexOf(this._mods[i].polarity);
        if (matched >= 0) {
          defaultPolarities.splice(matched, 1);
          this._polarizations[i] = this._mods[i].polarity;
        }
      }
    });
    // 负面极性位
    let thetaMod = [];
    // 强制使用自带槽位
    while (defaultPolarities.length > 0) {
      const pol = defaultPolarities.pop();
      let mod = thetaSeq.pop();
      if (mod) {
        // 跳过已经极化的槽位
        if (!this._polarizations[mod[0]]) {
          this._polarizations[mod[0]] = pol;
          thetaMod.push(mod[0]);
        }
      } else {
        this._polarizations.some((v, i) => {
          if (!v) {
            this._polarizations[i] = pol;
            return true;
          }
          return false;
        });
      }
    }

    // 按容量需求量排序
    const mods = this.mods.concat([this._exilus]);
    enum polSeq {
      r,
      "-",
      d,
      "=",
      w,
    }
    const delta = mods
      .map((v, i) => [i, v ? v.delta : 0])
      .sort((a, b) => {
        const costD = b[1] - a[1];
        if (costD) return costD;
        if (mods[b[0]] && mods[a[0]]) return polSeq[mods[a[0]].polarity] - polSeq[mods[b[0]].polarity] || a[0] - b[0]; // 先极化常用槽
        return a[0] - b[0]; // 点数相同优先极化前面
      });
    // 最多极化10次
    for (let i = 0; this.totalCost > this.maxCost && i < delta.length && mods[delta[i][0]]; ++i) {
      const [modIndex] = delta[i];
      const pol = mods[modIndex].polarity;
      if (modIndex === 8) {
        if (pol !== "w" && this._exilusPol !== pol) {
          this._exilusPol = pol;
          ++this._formaCount;
        }
      } else if (pol !== "w") {
        // console.log(`set pol [[${this._polarizations}]] ${modIndex - 2}: ${this._polarizations[modIndex - 2]} to ${pol}`)
        if (this._polarizations[modIndex] !== pol) {
          this._polarizations[modIndex] = pol;
          ++this._formaCount;
        }
      } else if (thetaMod.includes(modIndex)) {
        // console.log(`set null [[${this._polarizations}]] ${modIndex - 2}: ${this._polarizations[modIndex - 2]} to null`)
        this._polarizations[modIndex] = "";
        thetaMod = thetaMod.filter(v => v != modIndex);
      }
    }
    // 如果还是负的 测试U福马数量
    if (this.totalCost > this.maxCost) {
      for (let i = 0; this.totalCost > this.maxCost && i < delta.length && mods[delta[i][0]]; ++i) {
        const [modIndex] = delta[i];
        const pol = mods[modIndex].polarity;
        if (modIndex === 8) {
          if (this._exilusPol !== pol) {
            this._exilusPol = pol;
            ++this._umbraCount;
          }
        } else if (pol === "w") {
          if (this._polarizations[modIndex] !== pol) {
            this._polarizations[modIndex] = pol;
            ++this._umbraCount;
          }
        }
      }
    }
    // console.log(this.allMods, this.allPolarizations)
    return this.polarizations;
  }
}
