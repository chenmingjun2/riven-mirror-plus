import { camelCase } from "lodash-es";
import { i18n } from "@/i18n";
import _wikiCompanions from "../../../data/dist/companions.json";
import { CompanionAttack, CompanionData } from "./companion.i";
import { Damage } from "./weapon.i";

const companionPolarity: { [key: string]: string } = {
  Madurai: "r",
  Naramon: "-",
  Vazarin: "d",
  Zenurik: "=",
  Penjaga: "y",
  Umbra: "w",
  Omni: "o",
};

const rawCompanions = _wikiCompanions as any[];
const companionNames = new Set(rawCompanions.map(v => v.name));

function getCompanionClassName(name: string) {
  if (name.endsWith(" Prime")) {
    const base = name.slice(0, -" Prime".length);
    if (companionNames.has(base)) return base;
  }
  if (name.startsWith("Prisma ")) {
    const base = name.slice("Prisma ".length);
    if (companionNames.has(base)) return base;
  }
  return undefined;
}

function toCompanionData(raw: any): CompanionData {
  const attack: CompanionAttack = raw.attacks?.[0];
  const type = raw.type || "Companion";
  const isMoa = /^moa$/i.test(type);
  const isHound = /^hound$/i.test(type);
  const tags =
    type === "Sentinel"
      ? ["Robotic", "Sentinel"]
      : isMoa
        ? ["Robotic", "MOA"]
        : isHound
          ? // Hound 属于机械同伴，但也能使用一部分 Link 系列（旧静态表标为 Animal）的 MOD
            ["Robotic", "Hound", "Animal"]
          : ["Animal", "Beast", type];
  return {
    id: raw.name,
    className: getCompanionClassName(raw.name),
    type,
    category: raw.category,
    description: raw.description,
    tags,
    health: raw.health,
    shield: raw.shield,
    armor: raw.armor,
    polarities: (raw.polarities || []).map((v: string) => companionPolarity[v] || v).join(""),
    damage: attack?.Damage,
    critChance: attack?.CritChance != null ? attack.CritChance * 100 : undefined,
    critMul: attack?.CritMultiplier,
    procChance: attack?.StatusChance != null ? attack.StatusChance * 100 : undefined,
    attacks: raw.attacks,
    weapon: raw.weapon,
    weaponInternalName: raw.weaponInternalName,
  };
}

/**
 * 可直接配卡的同伴。
 * Wiki 还包含模块化 MOA 的头部和缺少本体属性的模块化猎犬，它们由各自的组装器处理，
 * 不能把半个部件当成完整同伴放进配卡入口。
 */
const _companionData: CompanionData[] = rawCompanions
  .filter(raw => raw?.health != null)
  .map(toCompanionData)
  .sort((a, b) => a.id.localeCompare(b.id));

/** 同伴 */
export class Companion {
  id: string;
  name: string;
  className?: string;
  type?: string;
  category?: string;
  description?: string;
  tags: string[];
  health: number;
  shield: number;
  armor: number;
  polarities: string[];

  damage?: Damage;
  critChance?: number;
  critMul?: number;
  procChance?: number;
  /** 专属武器名 */
  weapon?: string;
  weaponInternalName?: string;

  constructor(data: CompanionData) {
    const base = data.className ? _companionData.find(v => v.id === data.className) : ({} as CompanionData);
    this.id = data.id;
    const ikey = `messages.${camelCase(data.id)}`;
    this.name = i18n.te(ikey) ? i18n.t(ikey) : data.id;
    if (data.tags || base.tags) this.tags = data.tags || base.tags || [];
    if (data.className) this.className = data.className;
    this.type = data.type || base.type;
    this.category = data.category || base.category;
    this.description = data.description || base.description;
    this.health = data.health ?? base.health ?? 0;
    this.shield = data.shield ?? base.shield ?? 0;
    this.armor = data.armor ?? base.armor ?? 0;
    this.polarities = (data.polarities || base.polarities || "").split("");
    this.damage = data.damage || base.damage;
    this.critChance = data.critChance ?? base.critChance;
    this.critMul = data.critMul ?? base.critMul;
    this.procChance = data.procChance ?? base.procChance;
    this.weapon = data.weapon || base.weapon;
    this.weaponInternalName = data.weaponInternalName || base.weaponInternalName;
  }

  get url() {
    return this.id.replace(/ /g, "_");
  }

  get isBase() {
    return !this.className;
  }
  get companions() {
    return CompanionDataBase.getCompanionByClassName(this.className || this.id);
  }

  /** 有效生命 */
  get effectiveHealth() {
    return this.shield + this.health * (1 + this.armor / 300);
  }
}

/** 同伴数据辅助类 */
export class CompanionDataBase {
  protected _companions: CompanionData[];
  protected _i2w: Map<string, CompanionData>;
  protected _f2w: { [key: string]: string[] };
  constructor() {
    this._companions = _companionData;
    this._i2w = new Map(this._companions.map(v => [v.id, v] as [string, CompanionData]));
    this._f2w = _companionData.reduce(
      (a, b) => {
        let cn = b.className || b.id;
        if (cn in a) a[cn].push(b.id);
        else a[cn] = [b.id];
        return a;
      },
      {} as { [key: string]: string[] }
    );
  }
  protected static instance = new CompanionDataBase();
  static reload() {
    this.instance = new CompanionDataBase();
  }
  static getCompanionById(id: string) {
    return this.instance._i2w.has(id) && new Companion(this.instance._i2w.get(id));
  }
  static getCompanionByClassName(className: string) {
    return (this.instance._f2w[className] || []).map(v => this.getCompanionById(v));
  }
  /** 所有同伴 */
  static get Companions() {
    return this.instance._companions.map(v => new Companion(v));
  }
  static get All() {
    return this.instance._companions.filter(v => !v.className).map(v => new Companion(v));
  }
  /** 所有种类 */
  static get ClassNames() {
    return Object.keys(this.instance._f2w);
  }

  // 查询类
  static get Sentinel() {
    return this.instance._companions.filter(v => !v.className && v.tags && v.tags.includes("Sentinel")).map(v => new Companion(v));
  }
  static get Beast() {
    return this.instance._companions.filter(v => !v.className && v.tags && v.tags.includes("Beast")).map(v => new Companion(v));
  }
}
