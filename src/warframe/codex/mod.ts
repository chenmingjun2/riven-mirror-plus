import { camelCase, map } from "lodash-es";
import { ValuedProperty } from "./prop";
import { i18n } from "@/i18n";

export type Polarity = "r" | "-" | "d" | "=" | "w";
export type Rarity = "n" | "c" | "r" | "g" | "l" | "x";
export type NormalModStanceKind = "melee" | "beast";

export interface NormalModData {
  /** 索引 */
  key: string;
  /** ID */
  id: string;
  /** 名称 */
  name?: string;
  /** 描述 */
  desc?: string;
  /** 适用对象 */
  type: string;
  /** 极性 */
  polarity: Polarity;
  /** 消耗 */
  cost: number;
  /** 等级 */
  level: number;
  /** 稀有度 */
  rarity: Rarity;
  /** 属性 */
  props: [string, number][];
  /** 等价的MOD 如元素卡 */
  canReplaceBy?: string[];
  /** P卡或其他种类高级卡对应的普通卡的名称 */
  primed?: string;
  /** 紫卡元数据 */
  riven?: string;
  /** 是否只能装备在 Exilus（延展）槽 */
  exilus?: boolean;
  /** Wiki Incompatible：不能同时装备的 MOD 名称 */
  incompatible?: string[];
  /** Wiki CompatibilityTags：需要武器具备的特性 */
  compatibilityTags?: string[];
  /** Wiki IncompatibilityTags：不能用于具备这些特性的武器 */
  incompatibilityTags?: string[];
  /** 装备后锁定武器射速，不能修改 */
  fireRateLock?: boolean;
  /** Wiki Set：所属组合（套装）ID */
  set?: string;
  /** Stance / Posture 所属的武器体系 */
  stance?: NormalModStanceKind;
  /** 将全部元素伤害转换为指定元素（利爪转换卡） */
  elementalConversion?: "Heat" | "Cold" | "Toxin" | "Electricity";
  /** 将全部基础物理伤害转换为指定物理类型（精准调控等） */
  physicalConversion?: "Impact" | "Puncture" | "Slash";
}

export interface NormalModSetInfo {
  name: string;
  size: number;
  effect?: string;
  effectPlain?: string;
}

const elems = {
  4: "Heat",
  5: "Cold",
  6: "Toxin",
  7: "Electricity",
  8: "Impact",
  9: "Puncture",
  A: "Slash",
  ecd: "Corrosive",
  erd: "Radiation",
  emg: "Magnetic",
  evr: "Viral",
  egs: "Gas",
  ebl: "Blast",
  etau: "Tau",
  evd: "Void",
};

/**
 * 普通MOD信息
 */
export class NormalMod implements NormalModData {
  key: string;
  id: string;
  customName?: string;
  type: string;
  polarity: Polarity;
  baseCost: number;
  level: number;
  maxLevel: number;
  rarity: Rarity;
  _props: [string, number][];
  private _propsMax: [string, number][];
  canReplaceBy?: string[];
  primed?: string;
  riven?: string;
  exilus?: boolean;
  incompatible: string[] = [];
  compatibilityTags: string[] = [];
  incompatibilityTags: string[] = [];
  fireRateLock = false;
  set: string = null;
  stance: NormalModStanceKind = null;
  elementalConversion: "Heat" | "Cold" | "Toxin" | "Electricity" = null;
  physicalConversion: "Impact" | "Puncture" | "Slash" = null;
  setMul: number = 1;
  /** 套装内按属性区分的独立倍率（未列出的属性沿用 setMul） */
  setMulByProp: { [key: string]: number } = null;
  /** 元素名称 */
  get elemType() {
    const elem = this.props.find(v => elems[v[0]]);
    return elem ? elems[elem[0]] : "";
  }

  get props() {
    if (this.setMul === 1 && !this.setMulByProp && this.level === this.maxLevel && this._propsMax) return this._propsMax;
    let hasAbs = false;
    let nprops = this._props.map(([vn, vv]) => {
      const mul = (this.setMulByProp && this.setMulByProp[vn]) || this.setMul;
      if (vn.startsWith("!")) {
        hasAbs = true;
        return [vn, +(vv * mul).toFixed(4)] as [string, number];
      }
      return [vn, +(vv * (this.level + 1) * mul).toFixed(4)] as [string, number];
    });
    if (hasAbs) {
      let pn = {};
      nprops.forEach(([vn, vv]) => {
        // '!': fixed 不动数
        if (vn.startsWith("!")) pn[vn.substr(1)] = (pn[vn.substr(1)] || 0) + vv;
        else pn[vn] = (pn[vn] || 0) + vv;
      });
      nprops = map(pn, (v, i) => [i, v] as [string, number]);
    }
    if (this.setMul === 1 && !this.setMulByProp && this.level === this.maxLevel) this._propsMax = nprops;
    return nprops;
  }
  /**
   * 显示用Props
   *
   * @readonly
   * @memberof NormalMod
   */
  get vProps() {
    return this.props.map(prop => {
      let vp = ValuedProperty.parse(prop);
      return {
        id: vp.id,
        fullName: vp.fullString,
        shortName: vp.shortString,
        value: vp.value,
        dmg: vp.prop.dmg,
      };
    });
  }

  get cost(): number {
    return this.baseCost < 0 ? this.baseCost - this.level : this.baseCost + this.level;
  }
  get delta() {
    return this.baseCost < 0 ? -this.cost : Math.floor(this.cost / 2);
  }
  get theta() {
    return this.baseCost < 0 ? Math.ceil(this.cost / 1.25) - this.cost : this.cost - Math.ceil(this.cost * 1.25);
  }
  get name() {
    const ikey = `messages.${camelCase(this.id)}`;
    let name = this.customName || (i18n.te(ikey) ? i18n.t(ikey) : this.id);
    return name || "";
  }

  /**
   * 简称
   *
   * @readonly
   * @memberof NormalMod
   */
  get shortName() {
    const ikey = `mods.${camelCase(this.key === "01" ? "riven" : this.id)}`;
    let name = i18n.te(ikey) ? i18n.t(ikey) : "";
    return name || this.name;
  }

  /** 描述 */
  get desc() {
    let desc = i18n.t(`moddesc.${camelCase(this.id)}`) as string;
    return desc || "";
  }

  /** 是否为架势 / 姿势卡 */
  get isStance() {
    return !!this.stance;
  }

  /** Wiki 组合（套装）资料 */
  get setInfo(): NormalModSetInfo {
    return this.set ? NormalModSetDatabase[this.set] : null;
  }
  /** 组合名称 */
  get setLabel() {
    if (!this.set) return "";
    const key = `modselector.setLabels.${camelCase(this.set.replace(/ Set$/, ""))}`;
    if (i18n.te(key)) return String(i18n.t(key));
    return this.setInfo?.name || this.set;
  }
  /** 组合效果说明 */
  get setEffectLabel() {
    if (!this.set) return "";
    const key = `modselector.setEffects.${camelCase(this.set.replace(/ Set$/, ""))}`;
    if (i18n.te(key)) return String(i18n.t(key));
    return this.setInfo?.effectPlain || this.setInfo?.effect || "";
  }

  /** 是否银元素卡 */
  get isElement() {
    return this.props.every(v => ["4", "5", "6", "7"].includes(v[0]));
  }

  /** 计算实际容量消耗 */
  calcCost(polarity: string) {
    if (polarity)
      return this.type === "Aura" || this.isStance
        ? Math.ceil(polarity === "o" || polarity === this.polarity ? this.cost * 2 : this.cost / 1.25)
        : Math.round(polarity === "o" || polarity === this.polarity ? this.cost / 2 : this.cost * 1.25);
    else return this.cost;
  }

  /** 调整等级 */
  scaleLevel(level: number) {
    if (level >= this.maxLevel) return this;
    let {
      key,
      id,
      customName,
      type,
      polarity,
      rarity,
      maxLevel,
      canReplaceBy,
      primed,
      riven,
      exilus,
      incompatible,
      compatibilityTags,
      incompatibilityTags,
      fireRateLock,
      set,
      stance,
      elementalConversion,
      physicalConversion,
    } = this;
    return new NormalMod(
      {
        key,
        id,
        type,
        polarity,
        rarity,
        canReplaceBy,
        primed,
        riven,
        exilus,
        incompatible,
        compatibilityTags,
        incompatibilityTags,
        fireRateLock,
        set,
        stance,
        elementalConversion,
        physicalConversion,
        props: this._props,
        name: customName,
        level: maxLevel,
        cost: this.baseCost,
      },
      level
    );
  }

  toString() {
    return this.name || "";
  }

  constructor(data: NormalModData, userLevel?: number) {
    this.key = data.key;
    this.id = data.id;
    this.customName = data.name;
    this.type = data.type;
    this.polarity = data.polarity;
    this.baseCost = data.cost;
    this.level = userLevel || data.level;
    this.maxLevel = data.level;
    this.rarity = data.rarity;
    this._props = data.props;
    this.canReplaceBy = data.canReplaceBy;
    this.primed = data.primed;
    this.riven = data.riven;
    this.exilus = data.exilus;
    this.incompatible = data.incompatible || [];
    this.compatibilityTags = data.compatibilityTags || [];
    this.incompatibilityTags = data.incompatibilityTags || [];
    this.fireRateLock = !!data.fireRateLock;
    this.set = data.set || null;
    this.stance = data.stance || null;
    this.elementalConversion = data.elementalConversion || null;
    this.physicalConversion = data.physicalConversion || null;
  }
}

import _normalModSource from "./mod.data";
// 由 riven-mirror-data 从 DE Public Export 生成：静态 mod.data.ts 未收录的新 MOD
import _extraModSource from "../../../data/dist/mods-extra.json";
// 官方 ExportUpgrades 的 isUtility 标记：覆盖 Warframe / 武器 Exilus MOD 的类别
import _exilusModSource from "../../../data/dist/mods-exilus.json";
// 官方 ExportUpgrades 的 compatName：修正同伴/同伴武器 MOD 的旧分类（如 Maul/Bite 现在属于 Claws）
import _companionModCompatSource from "../../../data/dist/mods-compat.json";
// Wiki Incompatible：MOD 之间的互斥关系
import _modIncompatibleSource from "../../../data/dist/mods-incompatible.json";
// Wiki CompatibilityTags / IncompatibilityTags 与射速锁定标记
import _modCompatTagsSource from "../../../data/dist/mods-compat-tags.json";
// Wiki Set：组合（套装）名称、数量与效果
import _modSetSource from "../../../data/dist/mods-sets.json";
// Claw 架势 / 野兽利爪姿势卡：Stance 卡必须进入独立槽位，不能混入普通 MOD 池
import _modStanceSource from "../../../data/dist/mods-stances.json";

const linkedMods = [
  ["Sacrificial Pressure", "Primed Pressure Point"], // 压迫点 (TODO: 好像会导致压迫点和牺牲一起装备)
  ["True Steel", "Sacrificial Steel"], // 斩铁
  ["Vitality", "Umbral Vitality"], // 生命力
  ["Steel Fiber", "Umbral Fiber"], // 纤维
  ["Intensify", "Umbral Intensify"], // 聚精会神
  ["Enhanced Vitality", "Link Health"], // 生命
  ["Calculated Redirection", "Link Shields"], // 护盾
  ["Metal Fiber", "Link Armor"], // 护甲
  ["Pistol Gambit", "Primed Pistol Gambit", "Creeping Bullseye"], // 暴击
  ["Point Strike", "Critical Delay"], // 暴击
  ["Fury", "Primed Fury", "Berserker Fury"], // 攻速
];
/**
 * 普通MOD信息
 */
const _allModSource = [..._normalModSource, ...((_extraModSource as any[]) || [])];
const combinedElementProps: { [key: string]: string } = {
  Corrosive: "ecd",
  Radiation: "erd",
  Magnetic: "emg",
  Viral: "evr",
  Gas: "egs",
  Blast: "ebl",
};
const exilusModNames = new Set<string>(_exilusModSource as string[]);
const companionModCompat = _companionModCompatSource as { [name: string]: string };
const modIncompatible = _modIncompatibleSource as { [name: string]: string[] };
const modCompatTagSource = _modCompatTagsSource as {
  [name: string]: { compatibilityTags?: string[]; incompatibilityTags?: string[]; fireRateLock?: boolean };
};
const modSetSource = _modSetSource as {
  sets?: { [id: string]: NormalModSetInfo };
  mods?: { [name: string]: string };
};
const modStanceSource = _modStanceSource as { [name: string]: NormalModStanceKind };
/** Wiki 组合（套装）效果资料，键为 Wiki 的 Set ID。 */
export const NormalModSetDatabase: { [id: string]: NormalModSetInfo } = modSetSource.sets || {};
const modSetNames = modSetSource.mods || {};
const conversionFromProps = (props: any[]) => {
  let elementalConversion: "Heat" | "Cold" | "Toxin" | "Electricity" = null;
  let physicalConversion: "Impact" | "Puncture" | "Slash" = null;
  for (const prop of props || []) {
    const text = typeof prop?.[0] === "string" ? prop[0] : "";
    const elemental = text.match(/Converts all elemental damage .*? to (Heat|Cold|Toxin|Electricity) damage/i);
    if (elemental) elementalConversion = elemental[1] as "Heat" | "Cold" | "Toxin" | "Electricity";
    const physical = text.match(/Convert all base Physical Damage to (Impact|Puncture|Slash) Damage/i);
    if (physical) physicalConversion = physical[1] as "Impact" | "Puncture" | "Slash";
  }
  return { elementalConversion, physicalConversion };
};
/** 旧静态表里合并元素卡仍存成 "+60% Magnetic" 字符串，统一转成可参与计算的属性码 */
const normalizeModProps = (props: any[], maxLevel: number) =>
  (props || []).flatMap(prop => {
    if (typeof prop?.[0] === "string" && prop[1] == null) {
      const swipe = prop[0].match(/^Strikes (\d+) additional enemies and increases Attack Range by ([\d.]+)m\.$/i);
      if (swipe) {
        // 挥击的两项数值都随等级线性增长，用一个 swp 属性驱动卡面文案和实际攻击范围。
        return [["swp", +swipe[1]]];
      }
      const m = prop[0].match(/^([+-]?\d+(?:\.\d+)?)%\s*(Corrosive|Radiation|Magnetic|Viral|Gas|Blast)$/i);
      if (m) {
        // 旧静态表存的是满级面板文案（如 "+60% Magnetic"），转成每级基础值
        const key = combinedElementProps[m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase()];
        return [[key, +m[1] / (maxLevel + 1)]];
      }
      const weakPointDamage = prop[0].match(/^\+\s*(\d+(?:\.\d+)?)%\s*Weak\s*Point\s*Damage$/i);
      if (weakPointDamage) {
        // 官方导出中部分新 MOD 的弱点伤害仍是每级文案（Focus Fire 等），转为可计算的 Y 属性
        return [["Y", +weakPointDamage[1]]];
      }
      const murmurMul = prop[0].match(/^x(\d+(?:\.\d+)?)\s+Damage to Murmur$/i);
      if (murmurMul) {
        // 社区导出补充的 Primed Murmur 卡仍保留每级倍率写法（x1.05 = 每级 +5%）。
        return [["mur", +(((+murmurMul[1]) - 1) * 100).toFixed(4)]];
      }
      const shockCoils = prop[0].match(/^Adds \+(\d+(?:\.\d+)?)% Electric damage,\s*(.*)$/i);
      if (shockCoils) {
        // Prototype Shock Coils：把无条件电伤转成可计算的元素属性；额外异常触发未建模，不计入该静态面板。
        return [["7", +(+shockCoils[1] / (maxLevel + 1)).toFixed(4)]];
      }
    }
    return [prop];
  });
export const NormalModDatabase = _allModSource.map(v => {
  const prefixs = ["Primed ", "Galvanized ", "Amalgam "];
  let linked = linkedMods.find(k => v[1] === k[0]);
  let pr = _normalModSource.find(k => (linked ? k[1] === linked[1] : prefixs.some(p => p + k[1] === v[1])));
  const type = companionModCompat[v[1]] || v[3];
  return new NormalMod({
    key: v[0],
    id: v[1],
    props: normalizeModProps(v[2], v[7] || 5),
    type,
    cost: v[6] || 0,
    level: v[7] || 5,
    polarity: v[4],
    rarity: v[5],
    primed: pr && pr[1],
    exilus: exilusModNames.has(v[1]) || String(type).split(",").includes("Exilus"),
    incompatible: modIncompatible[v[1]] || [],
    compatibilityTags: modCompatTagSource[v[1]]?.compatibilityTags || [],
    incompatibilityTags: modCompatTagSource[v[1]]?.incompatibilityTags || [],
    fireRateLock: modCompatTagSource[v[1]]?.fireRateLock || false,
    set: modSetNames[v[1]] || null,
    stance: modStanceSource[v[1]] || null,
    ...conversionFromProps(v[2]),
  } as NormalModData);
});

/**
 * 判断两张 MOD 是否互斥。
 * 包含游戏原本的同卡 / P 卡替代关系，以及 Wiki 的 Incompatible 双向关系。
 */
export function modsConflict(a: NormalMod, b: NormalMod) {
  if (!a || !b) return false;
  if (a.id === b.id && a.id !== "RIVENFAKE") return true;
  if (a.id === b.primed || b.id === a.primed) return true;
  if (a.primed && b.primed && a.primed === b.primed) return true;
  if (a.incompatible?.includes(b.id) || b.incompatible?.includes(a.id)) return true;
  return false;
}

export const NormalCardDependTable: { [key: string]: string } = {
  "Bladed Rounds": "Vital Sense", // 尖刃弹头 -> 致命一击
  "Heavy Caliber": "Serration", // 重口径 -> 膛线
  "Pressurized Magazine": "Anemic Agility", // 增压弹匣 -> 乏能迅敏
};

export const AcolyteModsList: string[] = [
  "Weeping Wounds",
  "Blood Rush",
  "Body Count",
  "Maiming Strike",
  "Focused Defense", // "创口溃烂", "急进猛突", "杀伤计数", "致残突击", "重点防御",
  "Guided Ordnance",
  "Bladed Rounds",
  "Argon Scope",
  "Spring Loaded Chamber",
  "Catalyzer Link", // "制导弹药", "尖刃弹头", "氩晶瞄具", "簧压膛室", "触媒连动",
  "Narrow Barrel",
  "Shrapnel Shot",
  "Nano Applicator",
  "Repeater Clip",
  "Laser Sight", // "狭窄枪膛", "破片射击", "纳米涂覆", "转轮弹匣", "雷射瞄具",
  "Embedded Catalyzer",
  "Pressurized Magazine",
  "Targeting Subsystem",
  "Sharpened Bullets",
  "Hydraulic Crosshairs", // "内置触媒", "增压弹匣", "定位辅助", "尖锐子弹", "液压准心",
];

export const VirtualMeleeMods = ["D3", "D4", "D5", "D6"];

(window as any).NormalModDatabase = NormalModDatabase;
