import { camelCase } from "lodash-es";
import { i18n } from "@/i18n";
import { _warframeData as _legacyWarframeData, _abilityData, WarframeFunction } from "./warframe.data";
import { AbilityData, WarframeData } from "./warframe.i";
import _wikiWarframes from "../../../data/dist/warframes.json";

const defaultLvlUps: [string, number][] = [
  ["h", 200],
  ["e", 50],
  ["s", 200],
];

const polarityCode: { [key: string]: string } = {
  Madurai: "r",
  Naramon: "-",
  Vazarin: "d",
  Zenurik: "=",
  Unairu: "t",
  Penjaga: "y",
  Umbra: "w",
  Aura: "o", // Wiki 数据里的 Aura 极性 = 通用极性（与游戏内一致）
};
const playstyleTag: { [key: string]: string } = {
  Damage: "DPS",
  Stealth: "Tactics",
  Survival: "Tank",
  "Crowd Control": "Control",
  Support: "Support",
};
const legacyWarframeMap = new Map(_legacyWarframeData.map(v => [v.id, v]));

const mapPolarity = (value: string) => polarityCode[value] ?? value;
const mapPolarities = (value: any): string[] => (Array.isArray(value) ? value : value ? [value] : []).map(mapPolarity).filter(Boolean);
const rank30Value = (base: number, rank30: number, step: number) => rank30 ?? (base > 0 ? base + step : base);
const rankUpPct = (base: number, max: number) => (base > 0 && max > base ? +((max / base - 1) * 100).toFixed(4) : 0);

function buildWarframeData(): WarframeData[] {
  const source = _wikiWarframes as any;
  const wikiWarframes = (source.warframes || []).filter((v: any) => !v.ignore);
  const names = new Set(wikiWarframes.map((v: any) => v.name));
  const convert = (raw: any, isArchwing = false): WarframeData => {
    const old = legacyWarframeMap.get(raw.name);
    let className = old?.className;
    if (!className && raw.name.endsWith(" Prime")) {
      const base = raw.name.slice(0, -" Prime".length);
      if (names.has(base)) className = base;
    }
    if (!className && raw.name === "Excalibur Umbra") className = "Excalibur";
    const derivedTags = (raw.playstyle || []).map((v: string) => playstyleTag[v]).filter(Boolean);
    const tags = old?.tags?.length ? old.tags : isArchwing || raw.type === "Archwing" ? ["Archwing"] : derivedTags;
    const auras = mapPolarities(raw.aura);
    if (!auras.length && old?.aura) auras.push(old.aura);
    const health30 = rank30Value(raw.health, raw.healthRank30, 100);
    const shield30 = rank30Value(raw.shield, raw.shieldRank30, 100);
    const armor30 = rank30Value(raw.armor, raw.armorRank30, 0);
    const energy30 = rank30Value(raw.energy, raw.energyRank30, 50);
    const lvlUpCandidates: [string, number][] = [
      ["h", rankUpPct(raw.health, health30)],
      ["s", rankUpPct(raw.shield, shield30)],
      ["a", rankUpPct(raw.armor, armor30)],
      ["e", rankUpPct(raw.energy, energy30)],
    ];
    const lvlUps = lvlUpCandidates.filter(([, value]) => value > 0);
    return {
      ...old,
      id: raw.name,
      tags: [...tags],
      description: raw.description || old?.description,
      className,
      health: raw.health,
      shield: raw.shield,
      armor: raw.armor,
      energy: raw.energy,
      sprint: raw.sprint,
      introduced: raw.introduced ?? old?.introduced,
      masteryReq: raw.masteryReq ?? old?.masteryReq,
      polarities: mapPolarities(raw.polarities),
      lvlUps,
      passiveDescription: raw.passive || old?.passiveDescription,
      abilities: raw.abilities || old?.abilities || [],
      aura: auras[0],
      auras,
      exilus: mapPolarity(raw.exilus) ?? old?.exilus,
      sex: raw.sex || old?.sex,
      type: raw.type || old?.type,
    } as WarframeData;
  };
  return [...wikiWarframes.map((v: any) => convert(v)), ...(source.archwings || []).map((v: any) => convert(v, true))];
}

// 以最新 Wiki 数据为基准，合并旧静态表的兼容字段（分类、日期等）并重算等级成长。
const _warframeData: WarframeData[] = buildWarframeData();

/** 战甲 */
export class Warframe implements WarframeData {
  id: string;
  name: string;
  tags: string[];
  description: string;
  className?: string;
  health: number;
  shield: number;
  armor: number;
  energy: number;
  sprint: number;
  introduced: string;
  masteryReq?: number;
  polarities: string[];
  lvlUps?: [string, number][];
  // prime common props
  passiveDescription?: string;
  abilities?: string[];
  aura?: string;
  auras?: string[];
  exilus?: string;
  sex?: string;
  // prime only props
  releaseDate?: string;
  vaultDate?: string;
  estimatedVaultDate?: string;

  constructor(data: WarframeData) {
    const base = data.className ? _warframeData.find(v => v.id === data.className) : ({} as WarframeData);
    this.id = data.id;
    const ikey = `messages.${camelCase(data.id)}`;
    this.name = i18n.te(ikey) ? i18n.t(ikey) : data.id;
    this.tags = data.tags || base.tags || [];
    this.description = data.description;
    this.className = data.className;
    this.health = data.health;
    this.shield = data.shield;
    this.armor = data.armor;
    this.energy = data.energy;
    this.sprint = data.sprint;
    this.introduced = data.introduced;
    this.masteryReq = data.masteryReq;
    this.polarities = data.polarities;
    this.lvlUps = data.lvlUps || base.lvlUps || defaultLvlUps;
    this.passiveDescription = data.passiveDescription || base.passiveDescription;
    this.abilities = data.abilities || base.abilities;
    this.aura = data.aura || base.aura;
    this.auras = data.auras || base.auras || (this.aura ? [this.aura] : []);
    this.exilus = data.exilus || base.exilus;
    this.sex = data.sex || base.sex;
    this.releaseDate = data.releaseDate;
    this.vaultDate = data.vaultDate;
    this.estimatedVaultDate = data.estimatedVaultDate;
  }

  get url() {
    return this.id.replace(/ /g, "_");
  }

  get isBase() {
    return !this.className;
  }
  get warframes() {
    return WarframeDataBase.getWarframeByClassName(this.className || this.id);
  }

  get abilityStrength() {
    return 1;
  }
  get abilityDuration() {
    return 1;
  }
  get abilityEfficiency() {
    return 1;
  }
  get abilityRange() {
    return 1;
  }
  /** 有效生命 */
  get effectiveHealth() {
    return this.shield + this.health * (1 + this.armor / 300);
  }
}

/** 战甲数据辅助类 */
export class WarframeDataBase {
  protected _warframes: WarframeData[];
  protected _i2w: Map<string, WarframeData>;
  protected _i2a: Map<string, AbilityData>;
  protected _f2w: { [key: string]: string[] };
  constructor() {
    this._warframes = _warframeData;
    this._i2w = new Map(this._warframes.map(v => [v.id, v] as [string, WarframeData]));
    this._i2a = new Map(_abilityData.map(v => [v.id, v] as [string, AbilityData]));
    this._f2w = _warframeData.reduce(
      (a, b) => {
        let cn = b.className || b.id;
        if (cn in a) a[cn].push(b.id);
        else a[cn] = [b.id];
        return a;
      },
      {} as { [key: string]: string[] }
    );
  }
  protected static instance = new WarframeDataBase();
  static reload() {
    this.instance = new WarframeDataBase();
  }
  static getWarframeById(id: string) {
    return new Warframe(this.instance._i2w.get(id));
  }
  static getWarframeByClassName(className: string) {
    return this.instance._f2w[className].map(v => this.getWarframeById(v));
  }
  /** 所有战甲 */
  static get Warframes() {
    return this.instance._warframes.map(v => new Warframe(v));
  }
  static get All() {
    return this.instance._warframes.filter(v => !v.className).map(v => new Warframe(v));
  }
  /** 所有种类 */
  static get ClassNames() {
    return Object.keys(this.instance._f2w);
  }
  // 查询类
  static get DPS() {
    return this.instance._warframes.filter(v => !v.className && v.tags && v.tags.includes(WarframeFunction.DPS)).map(v => new Warframe(v));
  }
  static get Tactics() {
    return this.instance._warframes.filter(v => !v.className && v.tags && v.tags.includes(WarframeFunction.Tactics)).map(v => new Warframe(v));
  }
  static get Tank() {
    return this.instance._warframes.filter(v => !v.className && v.tags && v.tags.includes(WarframeFunction.Tank)).map(v => new Warframe(v));
  }
  static get Support() {
    return this.instance._warframes.filter(v => !v.className && v.tags && v.tags.includes(WarframeFunction.Support)).map(v => new Warframe(v));
  }
  static get Control() {
    return this.instance._warframes.filter(v => !v.className && v.tags && v.tags.includes(WarframeFunction.Control)).map(v => new Warframe(v));
  }
  static get Archwing() {
    return this.instance._warframes.filter(v => !v.className && v.tags && v.tags.includes(WarframeFunction.Archwing)).map(v => new Warframe(v));
  }

  static get Abilities() {
    return _abilityData;
  }
  static getAbility(name: string) {
    return this.instance._i2a.get(name);
  }
}
