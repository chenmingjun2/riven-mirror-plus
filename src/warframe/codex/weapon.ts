import { map, mapValues, repeat, lowerCase, camelCase, reduce, maxBy } from "lodash-es";
import { i18n } from "@/i18n";
import { ProtoWeapon, Zoom, WeaponMode } from "./weapon.i";
import Axios from "axios";
import { encode as b64encode, decode as b64decode } from "base64-arraybuffer";
// build from riven-mirror-data
import data from "../../../data/dist/weapons.data";
import rawDataManifest from "../../../data/dist/manifest.json";
import proto from "../../../data/src/proto/weapon.proto";
import { strSimilarity } from "../util";
import { RivenDatabase, KitgunChamberData, ZawStrikeData } from ".";
import type { ArcaneSlot } from "./arcane";

export enum MainTag {
  Rifle,
  Shotgun,
  Secondary,
  Kitgun,
  Melee,
  Zaw,
  "Arch-Gun",
  "Arch-Melee",
  Amp,
}

/**
 * 官方导出漏标 Exalted、但游戏内属于显赫武器的条目。
 * Arquebex 与 Ironbride 分别是 Necramech 的显赫 Archwing 武器。
 */
const EXALTED_WEAPON_NAME_OVERRIDES = new Set(["Arquebex", "Ironbride"]);
/** 无法进入瞄准状态的武器；Arquebex 是 Necramech 的显赫 Archgun，没有瞄准（ADS）。 */
const NO_AIM_WEAPON_NAMES = new Set(["Arquebex"]);
/**
 * 官方数据虽记录了弹匣数量（Balefire Charger / Prime 为 1，Lizzie 为 275），
 * 但实际无限弹药且没有换弹循环的显赫枪械；不参与持续伤害对比。
 * 0 弹匣枪械由 hasMagazine 自动识别。
 */
const NO_MAGAZINE_CYCLE_WEAPON_BASE_NAMES = new Set(["Balefire Charger", "Lizzie"]);
/**
 * 数据导出中仍被拆成独立顶层条目的同家族武器。
 * 加载时补并回基础武器的 variants，让选择器只显示一个基础条目、通过变体弹窗切换。
 * 主要覆盖显赫刀剑/利爪家族、Venari、同伴 Prime，以及数据解析器尚未归并的 Tenet / Coda / Mk1。
 */
const VARIANT_BASE_ALIASES: Record<string, string> = {
  "Exalted Prime Blade": "Exalted Blade",
  "Exalted Umbra Blade": "Exalted Blade",
  "Garuda Prime Talons": "Garuda Talons",
  "Valkyr Prime Talons": "Valkyr Talons",
  "Venari Prime Claws": "Venari Claws",
  "Tenet Arca Plasmor": "Arca Plasmor",
  "Tenet Cycron": "Cycron",
  "Tenet Detron": "Detron",
  "Tenet Ferrox": "Ferrox",
  "Tenet Flux Rifle": "Flux Rifle",
  "Tenet Glaxion": "Glaxion",
  "Tenet Plinx": "Plinx",
  "Tenet Quanta": "Quanta",
  "Tenet Tetra": "Tetra",
  "Coda Bubonico": "Bubonico",
  "Coda Catabolyst": "Catabolyst",
  "Coda Caustacyst": "Caustacyst",
  "Coda Hema": "Hema",
  "Coda Hirudo": "Hirudo",
  "Coda Mire": "Mire",
  "Coda Pathocyst": "Pathocyst",
  "Coda Pox": "Pox",
  "Coda Sporothrix": "Sporothrix",
  "Coda Synapse": "Synapse",
  "Coda Tysis": "Tysis",
  "Mk1-Bo": "Bo",
  "Mk1-Braton": "Braton",
  "Mk1-Furax": "Furax",
  "Mk1-Furis": "Furis",
  "Mk1-Kunai": "Kunai",
  "Mk1-Paris": "Paris",
  "Mk1-Strun": "Strun",
};

export class WeaponTag {
  private _set: Set<string>;
  mainTag: MainTag;
  constructor(init?: string[]) {
    this._set = new Set(init || []);
    const tags = init || [];
    // 找到第一个真正的武器主类型；同伴武器会带 Companion Weapon / Hound Weapon / Beast Weapon 等扩展标签
    this.mainTag = MainTag[tags.find(v => typeof (MainTag as any)[v] === "number")];
    // 野兽利爪没有 Melee 标签，但使用近战配卡引擎
    if (tags.includes("Beast Weapon") || tags.includes("Claws (Beast)")) this.mainTag = MainTag.Melee;
  }
  has(...tags: string[]) {
    return tags.every(v => {
      if (v === "Gun") return ![MainTag.Melee, MainTag.Zaw, MainTag.Amp, MainTag["Arch-Melee"]].includes(this.mainTag);
      return this._set.has(v);
    });
  }
  toArray() {
    return Array.from(this._set);
  }
}

export interface CoreWeaponMode extends Omit<WeaponMode, "damage"> {
  /** 本地化名称 */
  locName: string;
  /** 伤害 */
  damage: [string, number][];
}

export class Weapon {
  // 裂罅基础名称
  base?: string;
  // base
  name: string;
  /** MOD中可能出现的词缀 */
  tags: WeaponTag;
  /** 次要tag Tenno/G/C/I/Prime 等 */
  traits?: string[];
  /** 段位 */
  mastery?: number;
  /** 极性 */
  polarities?: string;
  /** 武器 Exilus 槽默认极性 */
  exilusPolarity?: string;
  /** 裂罅倾向 */
  disposition: number = 1.2;
  /** 主Tag Rifle/Melee 等 */
  mod: MainTag;
  get modText() {
    return MainTag[this.mod];
  }

  // gun
  reload?: number;
  magazine?: number;
  maxAmmo?: number;
  reloadStyle?: number; // Normal=0 Regenerate=1 ByRound=2
  // deep extra
  sniperComboMin?: number;
  sniperComboReset?: number;
  /** 缩放 */
  zoom?: Zoom[]; // "3x (+20% Critical Chance)"

  /** 最大开镜等级 */
  get maxZoomLevel() {
    return (this.zoom && this.zoom.length) || 0;
  }
  // melee
  stancePolarity?: string;
  comboDur?: number;
  followThrough?: number;
  meleeRange?: number;
  slamAttack?: number;
  slamRadialDmg?: number;
  slamRadius?: number;
  heavyAttack?: number;
  windUp?: number;
  heavySlamAttack?: number;
  heavyRadialDmg?: number;
  heavySlamRadius?: number;
  slideAttack?: number;

  // attack
  modes: CoreWeaponMode[];

  constructor(data: ProtoWeapon, base?: ProtoWeapon) {
    // 修复过高精度
    const fixBuf = <T>(v: T) => {
      if (typeof v === "number") return +v.toFixed(3);
      if (Array.isArray(v)) return map(v, fixBuf);
      if (typeof v === "object") return mapValues(v as any, fixBuf);
      return v;
    };
    if (data) {
      // 国服切换回老版本
      const { variants, modes, tags, ...weapon } = data;
      Object.assign(this, fixBuf(weapon));
      // proto3 不编码默认值 0；零弹匣 / 零装填武器（如 Balefire Charger）解码后需要补回 0
      if (typeof this.reload !== "number") this.reload = 0;
      if (typeof this.magazine !== "number") this.magazine = 0;
      // 2026 年 10 月起官方移除了裂罅倾向差异：统一为等价旧系统 1.2 的数值范围
      this.disposition = 1.2;

      if (tags) {
        const resolvedTags = tags.slice();
        if (this.traits?.includes("Technocyte Coda") && !resolvedTags.includes("Coda Weapon")) resolvedTags.push("Coda Weapon");
        this.tags = new WeaponTag(resolvedTags);
        this.mod = this.tags.mainTag;
      }
      if (this.tags && this.isBeastClaw && this.meleeRange == null) {
        // 野兽利爪的基类数据没有 meleeRange 字段，Wiki / Overframe 的基础攻击范围为 2m。
        this.meleeRange = 2;
      }
      if (modes) {
        const defaultMode = modes[0];
        // 根据默认补全属性
        this.modes = modes.map(({ damage, ...mode }) => {
          const newMode = {
            damage: map(damage, (vv, vn) => [vn, fixBuf(vv)] as [string, number]),
            ...mode,
          } as CoreWeaponMode;
          if (mode.name || mode.type) {
            const locKey = `weaponmode.${camelCase(mode.name || mode.type || "default")}`;
            if (i18n.te(locKey)) {
              newMode.locName = i18n.t(locKey);
            } else {
              console.log("missing", locKey);
              newMode.locName = mode.name;
            }
          } else newMode.locName = i18n.t("weaponmode.default");
          if (newMode.chargeTime) newMode.fireRate = (1 / newMode.chargeTime) * 60;

          if (!newMode.fireRate) {
            if (newMode.chargeTime) newMode.fireRate = 1 / newMode.chargeTime;
            else newMode.fireRate = defaultMode.fireRate || 60;
          }

          if (typeof newMode.critChance === "undefined") newMode.critChance = defaultMode.critChance || 0;
          if (typeof newMode.critMul === "undefined") newMode.critMul = defaultMode.critMul || 2;
          if (typeof newMode.procChance === "undefined") newMode.procChance = defaultMode.procChance || 0;
          return newMode;
        });
      }
    }
    if (base) {
      this.base = base.name;
    }
    // 无弹匣 / 无换弹循环的枪械（如 Arquebex、Balefire Charger）清掉数据中残留的装填时间。
    if (this.tags && this.isGun && !this.hasMagazineCycle) this.reload = 0;
    // this.disposition = RivenDatabase.getRatio(this.name) || 0;
  }
  /** proto名 */
  get baseName() {
    return this.base || this.name;
  }
  /** 赤毒 / 信条 / 终幕系列武器，可带有 0-60% 的 Progenitor 初始元素 */
  get isProgenitorWeapon() {
    return this.tags.has("Kuva Weapon") || this.tags.has("Tenet Weapon") || this.tags.has("Coda Weapon") || (this.traits || []).includes("Technocyte Coda");
  }
  // 辅助函数
  /** URL */
  get url() {
    return this.name.replace(/ /g, "_").replace(" (Atmosphere)", "");
  }
  get baseurl() {
    return this.baseName.replace(/ /g, "_").replace(" (Atmosphere)", "");
  }
  /** WM URL */
  get wmurl() {
    const setlist = ["Lato Vandal", "Braton Vandal"];
    if (this.name.includes(" Prime") || setlist.includes(this.name)) return this.name.toLowerCase().replace(/ /g, "_") + "_set";
    const slist = ["Prisma ", "Secura ", "Vaykor ", "Sancti ", "Synoid ", "Telos ", "Mara ", " Vandal"];
    if (slist.some(v => this.name.includes(v))) return this.name.toLowerCase().replace(/ /g, "_");
    return "";
  }
  /** WM RIEVN URL */
  get wmrivenurl() {
    const name = lowerCase(this.baseName.replace(/&/g, "and"));
    const tpl = `https://warframe.market/auctions/search?type=riven&weapon_url_name=${name}&polarity=any&sort_by=price_desc`;
    return tpl;
  }
  /** i18n的key */
  get id() {
    return `messages.${camelCase(this.name)}`;
  }
  get baseId() {
    return `messages.${camelCase(this.baseName)}`;
  }
  get locName() {
    return i18n.te(this.id) ? i18n.t(this.id) : this.name;
  }
  /** 是否是陆地用 */
  get isAtmosphere() {
    return this.name.endsWith(" (Atmosphere)");
  }
  get displayName() {
    if (i18n.te(this.id)) return i18n.t(this.id);
    else {
      console.warn(`missing i18n: ${this.id}:"${this.name}"`);
      return this.name;
    }
  }

  /** 武器倾向星数 */
  get star() {
    return [0.1, 0.7, 0.875, 1.125, 1.305, Infinity].findIndex(v => this.disposition < v);
  }
  get starText() {
    return repeat("●", this.star) + repeat("○", 5 - this.star);
  }
  /** 是否是Gun */
  get isGun() {
    return this.mod !== MainTag.Melee && this.mod !== MainTag.Zaw && this.mod !== MainTag["Arch-Melee"];
  }
  /**
   * 是否具有弹匣 / 装填循环。
   * 0 弹匣枪械（Arquebex、Glory、Noctua、Regulators、Grimoire 等）没有弹匣容量与装填概念，
   * 不展示这些属性，也不参与持续伤害对比；模式自带独立弹匣的武器（如灵化形态）仍按有弹匣处理。
   */
  get hasMagazine() {
    if (!this.isGun) return false;
    return this.magazine > 0 || !!this.modes?.some(mode => (mode.magazine || 0) > 0);
  }
  /**
   * 默认形态是否具有弹匣 / 装填循环。
   * 0 弹匣枪械和无限弹药的显赫枪械（Balefire Charger / Prime）为 false；
   * 灵化形态使用独立充能弹匣，不进入换弹循环，由 WeaponBuildMode.hasMagazineCycle 覆盖。
   */
  get hasMagazineCycle() {
    if (!this.isGun || !this.hasMagazine) return false;
    return !NO_MAGAZINE_CYCLE_WEAPON_BASE_NAMES.has(this.baseName);
  }
  /**
   * 所有攻击模式是否都是半自动。
   * Wiki 只把根节点 Trigger 写在主模式上，数据构建时已补全到各模式；
   * 灵化、点射、充能、连发等任一模式不满足，就不能装备 SEMI_AUTO 类 MOD。
   */
  get isSemiAuto() {
    return !!this.modes?.length && this.modes.every(mode => /^(semi-auto|semi)$/i.test(String(mode.trigger || "").trim()));
  }
  /** 是否是Melee */
  get isMelee() {
    return this.mod === MainTag.Melee || this.mod === MainTag.Zaw;
  }
  /** 是否是Pistol */
  get isPistol() {
    return this.mod === MainTag.Secondary || this.mod === MainTag.Kitgun;
  }
  /** 是否是Rifle */
  get isRifle() {
    return this.mod === MainTag.Rifle;
  }
  /** 是否是Sniper */
  get isSniper() {
    return this.isRifle && this.tags.has("Sniper");
  }
  /** 是否是Zaw */
  get isZaw() {
    return this.mod === MainTag.Zaw || !!this.tags?.has("ZAW");
  }
  /** 是否是Kitgun */
  get isKitgun() {
    // 主武器组合枪会按枪膛归类为 Rifle / Shotgun，副武器组合枪归类为 Secondary；
    // 因此不能用 mod 判断组合枪身份，否则主武器形态会被漏判。
    return this.mod === MainTag.Kitgun || !!this.tags?.has("Kitgun");
  }
  /** 是否是Amp */
  get isAmp() {
    return this.mod === MainTag.Amp;
  }
  /** 是否是Virtual */
  get isVirtual() {
    return this.tags.has("Virtual");
  }
  /** 是否是Exalted */
  get isExalted() {
    return this.tags.has("Exalted") || EXALTED_WEAPON_NAME_OVERRIDES.has(this.name);
  }
  /** 是否为野兽利爪（Kavat / Kubrow / Vulpaphyla / Predasite / Helminth / Venari） */
  get isBeastClaw() {
    return this.tags.has("Beast Weapon") || this.tags.has("Claws (Beast)") || (this.tags.has("Beast") && this.tags.has("Claws"));
  }
  /** 是否拥有 Stance / Posture 槽（当前接入 Claws 系列；野兽利爪使用姿势卡） */
  get supportsStance() {
    return this.tags.has("Claws");
  }
  /** 是否为 Hound 专属近战武器（Akaten / Batoten / Lacerten / Stena-Zix） */
  get isHoundWeapon() {
    return this.tags.has("Hound Weapon") || (this.tags.has("Hound") && this.tags.has("Melee"));
  }
  /** 是否为同伴武器（机械 / Hound / 野兽利爪） */
  get isCompanionWeapon() {
    return this.tags.has("Companion Weapon") || this.tags.has("Robotic Weapon") || this.isBeastClaw || this.isHoundWeapon;
  }
  /** 是否可安装武器 Exilus 适配器（同伴武器、显赫/虚拟武器、增幅器除外） */
  get supportsExilus() {
    return !this.isAmp && !this.isExalted && !this.isVirtual && !this.isCompanionWeapon;
  }
  /** 是否可装备裂罅：机械/Hound 同伴武器有同伴武器裂罅；野兽利爪、显赫/技能武器不支持裂罅 */
  get supportsRiven() {
    return !this.isBeastClaw && !this.isExalted && !this.isVirtual;
  }
  /** 可装备的武器赋能槽（Exalted 武器跟随其主/副/近战分类） */
  get arcaneSlot(): ArcaneSlot | null {
    switch (this.mod) {
      case MainTag.Rifle:
      case MainTag.Shotgun:
        return "primary";
      case MainTag.Secondary:
      case MainTag.Kitgun:
        return "secondary";
      case MainTag.Melee:
      case MainTag.Zaw:
        return "melee";
      default:
        return null;
    }
  }
  /** 是否为 Archwing 枪械（Arch-Gun） */
  get isArchgun() {
    return this.mod === MainTag["Arch-Gun"];
  }
  /** 可装备的武器赋能槽；普通 Archgun 同时拥有主武器、副武器两个赋能槽 */
  get arcaneSlots(): ArcaneSlot[] {
    if (this.isCompanionWeapon) return [];
    // Necramech 显赫 Archgun（Arquebex）不开放赋能槽。
    if (this.isArchgun) return this.isExalted ? [] : ["primary", "secondary"];
    const slot = this.arcaneSlot;
    return slot ? [slot] : [];
  }

  /** 是否能进入瞄准状态；Arquebex 不能瞄准，依赖“瞄准时”的效果不结算。 */
  get canAim() {
    return !NO_AIM_WEAPON_NAMES.has(this.name);
  }

  /** 获取武器对应紫卡属性范围 */
  get rivenBaseType() {
    // 组合枪的主/副武器只影响普通 MOD 池；Riven 基准值统一走副武器/手枪表。
    return this.isKitgun ? "Secondary" : this.modText;
  }
  getPropBaseValue(prop: string) {
    return RivenDatabase.getPropBaseValue(this.disposition, this.rivenBaseType, prop);
  }

  /** 获取全部变种 */
  get variants() {
    return WeaponDatabase.getWeaponsByBase(this.base || this.name);
  }

  /** 获取攻击模式 */
  getMode(mode: number | string = 0) {
    return new WeaponBuildMode(this, mode);
  }

  /** 默认攻击模式 */
  get defaultMode() {
    return this.getMode();
  }

  // melee

  /** 滑砍伤害 */
  get slideDmg() {
    return this.defaultMode.panelDamage * this.slideAttack;
  }
}

/**
 * 包含某一种射击模式中全部数据的类
 */
export class WeaponBuildMode implements CoreWeaponMode {
  weapon: Weapon;
  mode: number;

  constructor(weapon: Weapon, mode: number | string = 0) {
    this.weapon = weapon;
    if (typeof mode === "number") this.mode = mode;
    else {
      this.mode = this.weapon.modes.findIndex(v => v.type === mode || v.name === mode);
    }
  }

  get url() {
    if (this.mode) return this.weapon.url + `_(${this.weapon.modes[this.mode].name})`;
    return this.weapon.url;
  }

  //### weapon 数据获取
  get reload() {
    return this.weapon.reload;
  }
  /** 当前形态的独立弹匣；灵化形态的子攻击继承主灵化形态的独立弹匣 */
  get nativeMagazine() {
    const mode = this.weapon.modes[this.mode];
    if (!mode) return undefined;
    if (mode.magazine) return mode.magazine;
    if (/incarnon/i.test(mode.name || "")) {
      return this.weapon.modes.find(v => /incarnon/i.test(v.name || "") && v.magazine)?.magazine;
    }
    return undefined;
  }
  get magazine() {
    return this.nativeMagazine || this.weapon.magazine;
  }
  /** 当前形态是否具有弹匣 / 装填循环 */
  get hasMagazine() {
    return this.weapon.isGun && this.magazine > 0;
  }
  /** 当前形态是否为灵化形态（含灵化形态的范围 / 衍生攻击） */
  get isIncarnonForm() {
    const mode = this.weapon.modes?.[this.mode];
    return /incarnon|灵化/i.test(`${mode?.name || ""} ${mode?.locName || ""}`);
  }
  /** 当前形态是否具有弹匣 / 装填循环；灵化形态的独立充能弹匣没有换弹循环 */
  get hasMagazineCycle() {
    if (!this.hasMagazine || this.isIncarnonForm || this.nativeMagazine) return false;
    return this.weapon.hasMagazineCycle;
  }
  get maxAmmo() {
    return this.weapon.maxAmmo;
  }
  get reloadStyle() {
    return this.weapon.reloadStyle;
  }
  get comboDur() {
    return this.weapon.comboDur;
  }
  get followThrough() {
    return this.weapon.followThrough;
  }
  get meleeRange() {
    return this.weapon.meleeRange;
  }
  get slamAttack() {
    return this.weapon.slamAttack;
  }
  get slamRadialDmg() {
    return this.weapon.slamRadialDmg;
  }
  get slamRadius() {
    return this.weapon.slamRadius;
  }
  get heavyAttack() {
    return this.weapon.heavyAttack;
  }
  get windUp() {
    return this.weapon.windUp;
  }
  get heavySlamAttack() {
    return this.weapon.heavySlamAttack;
  }
  get heavyRadialDmg() {
    return this.weapon.heavyRadialDmg;
  }
  get heavySlamRadius() {
    return this.weapon.heavySlamRadius;
  }
  get slideAttack() {
    return this.weapon.slideAttack;
  }

  //### mode 数据获取
  /** 类型 default/secondary/charge/chargedThrow/throw/area/secondaryArea */
  get type() {
    return this.weapon.modes[this.mode].type || "default";
  }
  /** 名字 */
  get name() {
    return this.weapon.modes[this.mode].name;
  }
  /** 本地化名字 */
  get locName() {
    return this.weapon.modes[this.mode].locName;
  }
  /** 伤害 {Heat:100} */
  get damage() {
    return this.weapon.modes[this.mode].damage;
  }
  // 隐性必填
  /** 射速 */
  get fireRate() {
    return this.weapon.modes[this.mode].fireRate;
  }
  /** 暴击 */
  get critChance() {
    return this.weapon.modes[this.mode].critChance;
  }
  /** 暴伤 */
  get critMul() {
    return this.weapon.modes[this.mode].critMul;
  }
  /** 触发 */
  get procChance() {
    return this.weapon.modes[this.mode].procChance;
  }
  /** 精准 xx (100 when aimed) */
  get accuracy() {
    return this.weapon.modes[this.mode].accuracy;
  }
  /** 自带穿透 */
  get punchThrough() {
    return this.weapon.modes[this.mode].punchThrough;
  }
  /** 弹片数 */
  get pellets() {
    return this.weapon.modes[this.mode].pellets || 1;
  }
  /** 溅射半径 */
  get radius() {
    return this.weapon.modes[this.mode].radius;
  }
  /** 射程 */
  get range() {
    return this.weapon.modes[this.mode].range;
  }
  /** 子弹消耗 */
  get ammoCost() {
    // 某些显赫武器的维基数据省略 ammoCost，按单发消耗 1 处理
    return this.weapon.modes[this.mode].ammoCost || 1;
  }
  /** 蓄力时间 */
  get chargeTime() {
    return this.weapon.modes[this.mode].chargeTime;
  }
  /** 扳机 Semi-Auto/Held/Auto/Charge*/
  get trigger() {
    return this.weapon.modes[this.mode].trigger;
  }
  /** 点射数量 */
  get burstCount() {
    return this.weapon.modes[this.mode].burstCount;
  }
  /** 投射物速度 */
  get prjSpeed() {
    return this.weapon.modes[this.mode].prjSpeed;
  }
  /** 启动子弹数 */
  get spool() {
    return this.weapon.modes[this.mode].spool;
  }
  /** 静音 */
  get silent() {
    return this.weapon.modes[this.mode].silent;
  }
  /** 衰减 [起始,中止,最大衰减] */
  get falloff() {
    return this.weapon.modes[this.mode].falloff;
  }
  /** 面板伤害 */
  get panelDamage() {
    return reduce(this.damage, (a, b) => a + b[1], 0);
  }
}

export const WEAPON_DATA_MANIFEST_FORMAT = "riven-mirror-data-manifest";
/** 旧版固定缓存键；现在只按 weapons.data 的 sha256 建键，旧键会被清理且不再读取 */
export const LEGACY_WEAPON_DATA_CACHE_KEY = "weapons.data";
export const WEAPON_DATA_CACHE_PREFIX = "weapons.data:";
export const WEAPON_DATA_FALLBACK_URL = "https://api.riven.im/data/weapons.data";

export interface WeaponDataManifestFile {
  sha256: string;
  bytes?: number;
}

export interface WeaponDataManifestSource {
  id?: string;
  label: string | { en: string; zh?: string };
}

export interface WeaponDataManifest {
  format: string;
  version: number;
  generatedAt?: string;
  dataVersion?: string;
  integrity?: string;
  fileCount?: number;
  files?: Record<string, WeaponDataManifestFile>;
  counts?: Record<string, number>;
  sources?: WeaponDataManifestSource[];
  warnings?: string[];
}

export interface WeaponDataStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** 可选：localStorage 原生支持；用于清理旧 hash 的缓存。测试存储可不实现 */
  readonly length?: number;
  key?(index: number): string | null;
}

export interface WeaponDataLoadOptions {
  /** 默认真实 manifest；测试可注入 */
  manifest?: unknown;
  /** 默认本地构建资产 URL（import 自 weapons.data） */
  assetUrl?: string;
  /** 默认全局 localStorage；传 null 可禁用缓存 */
  storage?: WeaponDataStorage | null;
  /** 默认 Axios.get；测试可注入 */
  get?: (url: string, config: { responseType: "arraybuffer" }) => Promise<{ data: any }>;
  /** 默认 protobuf 解码；测试可注入 */
  decode?: (bytes: Uint8Array) => ProtoWeapon[];
}

export interface WeaponDataLoadResult {
  weapons: ProtoWeapon[];
  source: "network" | "cache";
  /** 缓存诊断：hit=命中当前 hash 键；miss=无缓存；corrupt=内容/解码损坏；skipped=无可用 hash 或存储 */
  cache: "hit" | "miss" | "corrupt" | "skipped";
  cacheKey: string | null;
  dataHash: string | null;
  diagnostics: string[];
}

const loadedDataManifest = rawDataManifest as unknown as WeaponDataManifest;

/** 从 manifest 读取 weapons.data 的 sha256；不合法时返回 null（此时缓存禁用） */
export function getWeaponDataHash(manifest: unknown): string | null {
  const entry = (manifest as any)?.files?.["weapons.data"];
  const hash = typeof entry === "string" ? entry : entry?.sha256;
  return typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash) ? hash.toLowerCase() : null;
}

/** 缓存键：weapons.data:<weapons.data sha256> */
export function getWeaponDataCacheKey(hash?: string | null): string | null {
  return typeof hash === "string" && hash ? `${WEAPON_DATA_CACHE_PREFIX}${hash}` : null;
}

/** 供 UI 展示的 manifest；格式不符或缺少 weapons.data hash 时返回 null */
export function getWeaponDataManifest(): WeaponDataManifest | null {
  if (!loadedDataManifest || loadedDataManifest.format !== WEAPON_DATA_MANIFEST_FORMAT || !getWeaponDataHash(loadedDataManifest)) return null;
  return loadedDataManifest;
}

const errorMessageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function defaultWeaponDataStorage(): WeaponDataStorage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function toUint8Array(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new Error(`unexpected response type: ${Object.prototype.toString.call(value)}`);
}

function safelyRemove(storage: WeaponDataStorage, key: string) {
  try {
    storage.removeItem(key);
  } catch {}
}

function decodeWeaponData(bytes: Uint8Array, decode?: (bytes: Uint8Array) => ProtoWeapon[]): ProtoWeapon[] {
  const weapons = decode ? decode(bytes) : (proto.Weapons.toObject(proto.Weapons.decode(bytes)).weapons as ProtoWeapon[]);
  // 空数组通常意味着缓存内容损坏/响应异常（正常武器数据远不止 0 条），按损坏处理
  if (!Array.isArray(weapons) || !weapons.length) throw new Error("decoded weapons.data is empty");
  return weapons;
}

/**
 * 加载 weapons.data：优先网络（本地构建资产 URL，CDN 兜底）；网络失败时只允许使用
 * `weapons.data:<当前 weapons.data sha256>` 命中的缓存。旧固定键 `weapons.data` 会被清理，
 * 其他 hash 下的旧缓存也会被清理且不会被读取。失败时抛出包含当前 hash 与诊断信息的 Error，不静默复用旧数据。
 */
export async function loadWeaponData(options: WeaponDataLoadOptions = {}): Promise<WeaponDataLoadResult> {
  const manifest = options.manifest !== undefined ? options.manifest : loadedDataManifest;
  const dataHash = getWeaponDataHash(manifest);
  const cacheKey = getWeaponDataCacheKey(dataHash);
  const storage = options.storage !== undefined ? options.storage : defaultWeaponDataStorage();
  const diagnostics: string[] = [];
  let cacheState: WeaponDataLoadResult["cache"] = dataHash ? (storage ? "miss" : "skipped") : "skipped";

  if (storage) {
    try {
      if (storage.getItem(LEGACY_WEAPON_DATA_CACHE_KEY) != null) {
        storage.removeItem(LEGACY_WEAPON_DATA_CACHE_KEY);
        diagnostics.push(`legacy-cache-removed: 已清理旧版固定键 "${LEGACY_WEAPON_DATA_CACHE_KEY}"，旧缓存不会复用`);
      }
    } catch (e) {
      diagnostics.push(`legacy-cache-cleanup-failed: ${errorMessageOf(e)}`);
    }
  }
  if (!dataHash) diagnostics.push("manifest-missing-hash: manifest 中没有合法的 weapons.data sha256，缓存已禁用");

  // 清理其它 hash 下的旧缓存（只保留当前 hash 键；不支持枚举的存储跳过）
  if (storage && cacheKey && typeof storage.key === "function") {
    try {
      const staleKeys: string[] = [];
      const length = storage.length ?? 0;
      for (let i = 0; i < length; i++) {
        const key = storage.key(i);
        if (key && key.startsWith(WEAPON_DATA_CACHE_PREFIX) && key !== cacheKey) staleKeys.push(key);
      }
      for (const key of staleKeys) {
        storage.removeItem(key);
        diagnostics.push(`stale-cache-removed: 清理旧 hash 缓存 ${key}`);
      }
    } catch (e) {
      diagnostics.push(`stale-cache-cleanup-failed: ${errorMessageOf(e)}`);
    }
  }

  let cachedBytes: Uint8Array | null = null;
  if (cacheKey && storage) {
    try {
      const raw = storage.getItem(cacheKey);
      if (raw) {
        try {
          cachedBytes = new Uint8Array(b64decode(raw));
          cacheState = "hit";
        } catch (e) {
          cacheState = "corrupt";
          diagnostics.push(`cache-corrupt: ${cacheKey} 无法解码（${errorMessageOf(e)}），已删除`);
          safelyRemove(storage, cacheKey);
        }
      }
    } catch (e) {
      diagnostics.push(`cache-read-failed: ${cacheKey}: ${errorMessageOf(e)}`);
    }
  }

  let networkError: unknown = null;
  try {
    const get = options.get ?? ((url, config) => Axios.get(url, config));
    const url = options.assetUrl ?? data ?? WEAPON_DATA_FALLBACK_URL;
    const response = await get(url, { responseType: "arraybuffer" });
    const bytes = toUint8Array(response.data);
    if (!bytes.byteLength) throw new Error("empty response");
    const weapons = decodeWeaponData(bytes, options.decode);
    if (cacheKey && storage) {
      try {
        storage.setItem(cacheKey, b64encode(bytes.slice().buffer as ArrayBuffer));
      } catch (e) {
        diagnostics.push(`cache-write-failed: ${cacheKey}: ${errorMessageOf(e)}`);
      }
    }
    return { weapons, source: "network", cache: cacheState, cacheKey, dataHash, diagnostics };
  } catch (e) {
    networkError = e;
    diagnostics.push(`network-failed: ${errorMessageOf(e)}`);
  }

  if (cachedBytes) {
    try {
      const weapons = decodeWeaponData(cachedBytes, options.decode);
      diagnostics.push(`cache-fallback: 网络加载失败，使用 hash 匹配的缓存 ${cacheKey}`);
      return { weapons, source: "cache", cache: "hit", cacheKey, dataHash, diagnostics };
    } catch (e) {
      cacheState = "corrupt";
      diagnostics.push(`cache-corrupt: ${cacheKey} 内容无法解码（${errorMessageOf(e)}），已删除`);
      if (cacheKey && storage) safelyRemove(storage, cacheKey);
    }
  }

  throw new Error(
    `武器数据加载失败：当前 weapons.data sha256=${dataHash ?? "unknown"}，未找到可用网络响应或 hash 匹配的本地缓存（旧版/不匹配缓存不会被使用）。网络错误：${errorMessageOf(
      networkError
    )}；诊断：${diagnostics.join(" | ")}`
  );
}

/** split variants format to normal format */
export class WeaponDatabase {
  static weapons: Weapon[];
  static weaponMap = new Map<string, Weapon>();
  static protos: Weapon[];
  static variantsMap = new Map<string, Weapon[]>();

  static async loadDataOnline() {
    const result = await loadWeaponData();
    for (const message of result.diagnostics) console.warn("[weapon-data]", message);
    this.load(result.weapons);
    return result;
  }
  static load(weapons: ProtoWeapon[]) {
    const extraDispositionTable = [
      // kitguns
      ...KitgunChamberData.map(v => [v.name, "Kitgun", 1.2]),
      // zaw
      ...ZawStrikeData.map(v => [v.name, "Zaw", 1.2]),
      // Amp
      ["Amp", "Amp", 1.2],
    ] as [string, string, number][];

    let rst: Weapon[] = [];
    this.protos = [];
    weapons.forEach(root => {
      const { variants, ...weapon } = root;
      const p = new Weapon(weapon);
      rst.push(p);
      this.protos.push(p);
      if (variants) {
        const variantsWeapons = variants.map(subweapon => {
          const v = new Weapon(subweapon, weapon);
          rst.push(v);
          return v;
        });
        this.variantsMap.set(p.name, [p, ...variantsWeapons]);
      } else {
        this.variantsMap.set(p.name, [p]);
      }
    });
    extraDispositionTable.forEach(weapon => {
      const [name, tag, disposition] = weapon;
      const p = new Weapon({ name, tags: [tag], disposition });
      rst.push(p);
      this.protos.push(p);
      this.variantsMap.set(p.name, [p]);
    });
    const weaponByName = new Map(rst.map(weapon => [weapon.name, weapon]));
    for (const [variantName, baseName] of Object.entries(VARIANT_BASE_ALIASES)) {
      const base = weaponByName.get(baseName);
      const variant = weaponByName.get(variantName);
      if (!base || !variant || base === variant) continue;
      const merged = this.variantsMap.get(baseName) || [base];
      if (merged.includes(variant)) continue;
      variant.base = base.name;
      this.variantsMap.set(baseName, [...merged, variant]);
      this.protos = this.protos.filter(weapon => weapon !== variant);
    }
    // 按倾向性排序
    this.protos.sort((a, b) => b.disposition - a.disposition);
    rst.forEach(weapon => {
      this.weaponMap.set(weapon.name, weapon);
    });
    return (this.weapons = rst);
  }

  /**
   * 查询是否有这个武器
   * @param name 武器通用名称
   */
  static hasWeapon(name: string) {
    return this.weaponMap.has(name);
  }

  /**
   * 获取武器
   * @param name 武器通用名称
   */
  static getWeaponByName(name: string) {
    return this.weaponMap.get(name);
  }

  /**
   * 模糊识别武器名称
   * @param name 模糊匹配的名称
   */
  static findMostSimRivenWeapon(name: string) {
    name = name.trim();
    if (this.hasWeapon(name)) return this.getWeaponByName(name);
    let weaponFinded = maxBy(this.weapons, v => Math.max(strSimilarity(name, v.locName), strSimilarity(name, v.name)));
    return weaponFinded;
  }

  /**
   * 通过武器具体名称获取武器实例
   * @param name 武器具体名称
   */
  static getWeaponsByTags(tags: (string | number)[]) {
    return WeaponDatabase.weapons.filter(v => tags.every(tag => v.tags.has(typeof tag === "number" ? MainTag[tag] : tag)));
  }

  /**
   * 通过武器标签(OR)获取武器实例
   * @param name 武器具体名称
   */
  static getProtosByMultiTags(tags: (string | number)[]) {
    return WeaponDatabase.protos.filter(v => tags.some(tag => v.tags.has(typeof tag === "number" ? MainTag[tag] : tag)));
  }

  /**
   * 通过武器标签(AND)获取武器实例
   * @param name 武器具体名称
   */
  static getProtosByTags(tags: (string | number)[]) {
    return WeaponDatabase.protos.filter(v => tags.every(tag => v.tags.has(typeof tag === "number" ? MainTag[tag] : tag)));
  }

  /**
   * 通过武器通用名称获取武器实例
   * @param base 武器通用名称
   */
  static getWeaponsByBase(base: string) {
    return this.variantsMap.get(base) || [];
  }
}

window["WeaponDatabase"] = WeaponDatabase;
