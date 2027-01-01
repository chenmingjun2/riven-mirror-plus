import { camelCase } from "lodash-es";
import { hAccSum } from "../util";
import { i18n } from "@/i18n";
import { armorDamageMultiplier, viralHealthDamageMultiplier } from "../engine/mitigation";

export { armorDamageMultiplier, armorDamageReduction, ARMOR_CAP } from "../engine/mitigation";

/** 伤害类型 */
export enum DamageType {
  /** 冲击 */ Impact = "Impact",
  /** 穿刺 */ Puncture = "Puncture",
  /** 切割 */ Slash = "Slash",
  /** 冰冻 */ Cold = "Cold",
  /** 电击 */ Electricity = "Electricity",
  /** 火焰 */ Heat = "Heat",
  /** 毒素 */ Toxin = "Toxin",
  /** 爆炸 */ Blast = "Blast",
  /** 腐蚀 */ Corrosive = "Corrosive",
  /** 毒气 */ Gas = "Gas",
  /** 磁力 */ Magnetic = "Magnetic",
  /** 辐射 */ Radiation = "Radiation",
  /** 病毒 */ Viral = "Viral",
  /** 真实 */ True = "True",
  /** 虚空 */ Void = "Void",
  /** Tau */ Tau = "Tau",
  /** 束缚（Tau + 冲击） */ Bind = "Bind",
  /** 穿骨（Tau + 穿刺） */ Marrow = "Marrow",
  /** 撕裂（Tau + 切割） */ Rend = "Rend",
}

export interface DamageTypeData {
  id: DamageType;
  name: string;
  type: "Physical" | "Elemental" | "Combined" | "Standalone";
  desc: string;
  // ["肉体", "复制肉体", "化石", "感染", "感染肉体", "感染肌腱", "机械", "机器", "物件", "护盾", "原型护盾", "铁制装甲", "合金装甲"],
  dmgMul: number[];
  combinedBy?: DamageType[];
}

const _damageTypeDatabase = {
  Impact: ["Physical", null, [1, 1.5, 1, 1, 1, 1, 1, 1.5, 1, 1, 1, 1, 1, 1, 1.5, 1, 1.5, 1.5]],
  Puncture: ["Physical", null, [1, 1, 1.5, 1, 1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  Slash: ["Physical", null, [1, 1, 1, 1.5, 1, 1, 1, 1, 1, 1, 1, 1.5, 1, 1, 1, 1, 1, 1]],
  Cold: ["Elemental", null, [1, 1, 1, 1, 1, 1.5, 1, 1, 1, 1, 1.5, 1, 1, 1, 1, 0.5, 1, 1]],
  Electricity: ["Elemental", null, [1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1, 1.5, 1, 1.5, 1, 1, 1, 1.5, 1]],
  Heat: ["Elemental", null, [1, 1, 1, 1.5, 1, 1, 1, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  Toxin: ["Elemental", null, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 1.5, 1, 1, 1, 1, 1, 1]],
  Blast: ["Combined", "Cold+Heat", [1, 1, 1, 1, 1, 1, 1, 1, 0.5, 1.5, 1, 1, 1, 1, 1, 1, 1, 1]],
  Corrosive: ["Combined", "Electricity+Toxin", [1, 1.5, 1, 1, 1, 0.5, 1, 1.5, 1, 1, 1, 1, 1, 1, 1.5, 1, 1, 1]],
  Gas: ["Combined", "Heat+Toxin", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1, 1, 1, 1, 0.5, 1.5, 1, 1]],
  Magnetic: ["Combined", "Cold+Electricity", [1, 1, 1.5, 1, 1, 1, 1, 1, 1.5, 1, 1, 0.5, 1, 1, 1, 1.5, 1, 1]],
  Radiation: ["Combined", "Electricity+Heat", [1, 1, 1, 1, 0.5, 1.5, 1, 1, 1, 1, 1, 1, 1.5, 1, 1, 1, 0.5, 0.5]],
  Viral: ["Combined", "Cold+Toxin", [1, 1, 1, 1, 1.5, 1, 1, 1, 1, 0.5, 1, 1, 0.5, 1, 1, 1, 1, 1]],
  True: ["Standalone", null, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  Void: ["Standalone", null, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1, 1, 1, 1]],
  Tau: ["Standalone", null, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5]],
  Bind: ["Combined", "Impact+Tau", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  Marrow: ["Combined", "Puncture+Tau", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  Rend: ["Combined", "Slash+Tau", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
} as { [key: string]: [string, string, number[]] };

/**
 * 伤害类型数据
 */
export const DamageTypeDatabase: DamageTypeData[] = Object.keys(_damageTypeDatabase).map(k => {
  let v = _damageTypeDatabase[k];
  let o = {
    id: k,
    type: v[0].trim(),
    dmgMul: v[2],
  } as DamageTypeData;
  if (v[1]) o.combinedBy = v[1].trim().split("+") as DamageType[];
  return o;
}, {});

/** 复合元素映射表 */
export const CombElementMap: { [key: string]: DamageType } = {
  "Cold+Heat": DamageType.Blast,
  "Electricity+Toxin": DamageType.Corrosive,
  "Heat+Toxin": DamageType.Gas,
  "Cold+Electricity": DamageType.Magnetic,
  "Electricity+Heat": DamageType.Radiation,
  "Cold+Toxin": DamageType.Viral,
  "Impact+Tau": DamageType.Bind,
  "Puncture+Tau": DamageType.Marrow,
  "Slash+Tau": DamageType.Rend,
};

export enum FleshType {
  /** 肉体 */
  Flesh,
  /** 复制肉体 */
  ClonedFlesh,
  /** 化石 */
  Fossilized,
  /** 感染 */
  Infested,
  /** 感染肉体 */
  InfestedFlesh,
  /** 感染肌腱 */
  InfestedSinew,
  /** 机械 */
  Machinery,
  /** 机器 */
  Robotic,
  /** 物件 */
  Object,
  /** 护盾 */
  Shield,
  /** 原型护盾 */
  ProtoShield,
  /** 铁制装甲 */
  FerriteArmor,
  /** 合金装甲 */
  AlloyArmor,
}

/** 敌人派系 */
export enum EnemyFaction {
  Tenno,
  Grineer,
  Corpus,
  Infested,
  Orokin,
  Sentient,
  Wild,
  KuvaGrineer,
  CorpusAmalgam,
  InfestedDeimos,
  FornaxDrowners,
  Narmer,
  TheMurmur,
  Zariman,
  Scaldra,
  Techrot,
  Anarchs,
  SumpDazannah,
}

/** 派系对应的旧版派系伤害 MOD 匹配代码（Grineer / Corpus / Infested / Orokin / Sentient） */
export function enemyFactionDamageCode(faction: EnemyFaction): string {
  switch (faction) {
    case EnemyFaction.Grineer:
    case EnemyFaction.KuvaGrineer:
      return "G";
    case EnemyFaction.Corpus:
    case EnemyFaction.CorpusAmalgam:
      return "C";
    case EnemyFaction.Infested:
    case EnemyFaction.InfestedDeimos:
      return "I";
    case EnemyFaction.Orokin:
      return "O";
    case EnemyFaction.Sentient:
    case EnemyFaction.FornaxDrowners:
      return "S";
    case EnemyFaction.TheMurmur:
      return "mur";
    case EnemyFaction.Scaldra:
      return "?";
    case EnemyFaction.Techrot:
      return "~";
    default:
      return " ";
  }
}

export interface IEnemyData {
  id: string;
  faction: EnemyFaction;
  baseLevel: number;
  baseHealth: number;
  baseShield: number;
  baseArmor: number;
  fleshType: FleshType;
  shieldType: FleshType;
  armorType: FleshType;
  resistence: number;
  ignoreProc: number; // 1免疫DoT 2免疫所有 3为夜灵 影响伤害算法
  headMul: number;
}
export class EnemyData implements IEnemyData {
  id: string;
  get name() {
    const key = `enemy.names.${camelCase(this.id)}`;
    return i18n.te(key) ? i18n.t(key) : this.id;
  }
  faction: EnemyFaction;
  baseLevel: number;
  baseHealth: number;
  baseShield: number;
  baseArmor: number;
  fleshType: FleshType;
  shieldType: FleshType;
  armorType: FleshType;
  resistence: number;
  ignoreProc: number; // 1免疫DoT 2免疫所有 3为夜灵 影响伤害算法
  headMul: number; // 头部倍率
  constructor({ id, faction, baseLevel, baseHealth, baseShield, baseArmor, fleshType, shieldType, armorType, resistence, ignoreProc, headMul }: IEnemyData) {
    [this.id, this.faction] = [id, faction];
    [this.baseLevel, this.baseHealth, this.baseShield, this.baseArmor] = [baseLevel, baseHealth, baseShield, baseArmor];
    [this.fleshType, this.shieldType, this.armorType] = [fleshType, shieldType, armorType];
    this.resistence = resistence;
    this.ignoreProc = ignoreProc;
    this.headMul = headMul;
  }
}

/** 敌人列表 [id, faction, baseLevel, baseHealth, baseShield, baseArmor, fleshType, shieldType, armorType, resistence, ignoreProc, headMul] */
const _enemyList = [
  ["Wolf of Saturn Six", 5, , 20000, , 2500, 12, , 1, 0.6, 3],
  ["Eidolon Teralyst", 5, , 15000, , 200, 7, , 1, 0.6, 3, 1],
  ["Eidolon Gantulyst", 5, , 15000, , 200, 7, , 1, 0.6, 3, 1],
  ["Eidolon Hydrolyst", 5, , 15000, , 200, 7, , 1, 0.6, 3, 1],
  ["Teralyst Synovia", 5, , 2500, , 200, 7, , 1, 0.6, 3, 1],
  ["Profit-Taker Orb", 2, 50, 7000, 30000, 150, 7, , 1, , 2, 1],
  ["Condor Dropship", 2, , 1000, , 100, 7, , , , 1],
  ["Tusk Firbolg", 1, , 8000, , 600, 7, , 1, , 1],
  ["Tusk Bolkor", 1, , 10000, , 600, 7, , 1, , 1],
  ["Bailiff", 1, , 600, , 500, 1],
  ["Butcher", 1, , 50, , 5, 1],
  ["Flameblade", 1, , 50, , 5, 1],
  ["Fire Prosecutor", 1, , 1500, , 5, 1],
  ["Powerfist", 1, , 100, , 5, 1],
  ["Scorpion", 1, , 150, , 150, 1],
  ["Shield Lancer", 1, , 100, , 5, 1],
  ["Ballista", 1, , 100, , 100, 1],
  ["Eviscerator", 1, , 150, , 200, 1],
  ["Hellion", 1, , 100, , 100, 1],
  ["Lancer", 1, , 100, , 100, 1],
  ["Elite Lancer", 1, 15, 150, , 200, 1, , 1],
  ["Scorch", 1, 1, 120, , 100, 1],
  ["Seeker", 1, 1, 100, , 200, 1],
  ["Trooper", 1, 1, 120, , 150, 1],
  ["Bombard", 1, 1, 300, , 500, 1, , 1],
  ["Commander", 1, 3, 500, , 95, 1, , 1],
  ["Drahk Master", 1, 12, 500, , 200, 1],
  ["Heavy Gunner", 1, 8, 300, , 500, 1],
  ["Hyekka Master", 1, 12, 650, , 200, 1],
  ["Manic", 1, 1, 350, , 25, 1],
  ["Napalm", 1, 6, 600, , 500, 1, , 1],
  ["Nox", 1, 1, 250, , 350, 1, , 1, 0.9],
  ["Ghoul Auger", 1, 1, 400, , 200, 1],
  ["Ghoul Devourer", 1, 1, 600, , 250, 1],
  ["Ghoul Expired", 1, 1, 300, , 150, 1],
  ["Ghoul Rictus", 1, 1, 400, , 200, 1],
  ["Grineer Warden", 1, 1, 600, , 500, 1],
  ["Sensor Regulator", 1, 1, 100, , 300, 6],
  ["Human of Anyo Corp", 2, 1, 150, 100, 200, , , 1],
  ["Robotic of Anyo Corp", 2, 1, 150, 100, 200, 7, , 1],
  ["Crewman", 2, 1, 60, 150],
  ["Detron Crewman", 2, 1, 60, 150],
  ["Elite Crewman", 2, 15, 100, 200],
  ["Nullifier Crewman", 2, 1, 60, 150, , , 1],
  ["Prod Crewman", 2, 1, 100, 50],
  ["Sniper Crewman", 2, 15, 60, 150, , , 1],
  ["Corpus Tech", 2, 15, 700, 250, , , 1],
  ["Comba", 2, 15, 1100, 400],
  ["Scrambus", 2, 15, 1100, 400],
  ["Denial Bursa", 2, 1, 1200, 700, 200, 7, , 1],
  ["Drover Bursa", 2, 1, 1200, 700, 200, 7, , 1],
  ["Isolator Bursa", 2, 1, 1200, 700, 200, 7, , 1],
  ["MOA", 2, 1, 60, 150, , 7],
  ["Anti MOA", 2, 5, 50, 500, , 7],
  ["Fusion MOA", 2, 10, 250, 250, , 7],
  ["Railgun MOA", 2, 1, 60, 150, , 7],
  ["Shockwave MOA", 2, 15, 60, 150, , 7],
  ["Drone", 2, 1, 250, 75, , 7],
  ["Leech Osprey", 2, 1, 100, 50, , 7],
  ["Lynx Osprey", 2, 1, 35, 50, , 7],
  ["Mine Osprey", 2, 10, 100, 50, , 7],
  ["Oxium Osprey", 2, 1, 750, 150, 40, 7],
  ["Scavanger Osprey", 2, 1, 100, 50, , 7],
  ["Sapping Osprey", 2, 1, 200, 50, , 7],
  ["Shield Osprey", 2, 1, 35, 50, , 7],
  ["Charger", 3, 1, 80, , , 3],
  ["Leaper", 3, 1, 100, , , 3],
  ["Runner", 3, 1, 100, , , 3],
  ["Volatile Runner", 3, 1, 80, , , 3],
  ["Crawler", 3, 1, 50, , , 4],
  ["Electric Crawler", 3, 1, 50, , , 4],
  ["Lobber Crawler", 3, 1, 50, , , 4],
  ["Nauseous Crawler", 3, 1, 50, , , 4],
  ["Toxic Crawler", 3, 1, 50, , , 4],
  ["Mutalist Osprey", 3, 1, 200, , , 4],
  ["Swarm Mutalist MOA", 3, 12, 350, , , 2],
  ["Tar-Mutalist MOA", 3, 12, 350, , , 2],
  ["Ancient Disrupter", 3, 1, 400, , , 2],
  ["Ancient Healer", 3, 1, 400, , , 2],
  ["Boiler", 3, 12, 1200, , , 2],
  ["Brood Mother", 3, 12, 700, , , 2],
  ["Toxic Ancient", 3, 1, 400, , , 2],
  // ["Hemocyte", 3, 1, 2200, , 175, 2, , , , 3],
  ["Corrupted Ancient", 4, 1, 400, , , 2],
  ["Corrupted Butcher", 4, 1, 100, , 5, 1],
  ["Corrupted Bombard", 4, 4, 300, , 500, 1, , 1],
  ["Corrupted Heavy Gunner", 4, 8, 700, , 500, 1],
  ["Corrupted Lancer", 4, 1, 60, , 200, 1, , 1],
  ["Orokin Drone", 4, 1, 35, 50, , 7],
  ["Corrupted Crewman", 4, 1, 60, 150],
  ["Corrupted MOA", 4, 1, 250, 250, , 7],
  ["Corrupted Nullifier", 4, 15, 60, 150, , , 1],
] as [string, number, number, number, number, number, number, number, number, number, number, number][];

/** 敌人列表 */
export const EnemyList = _enemyList.map(
  v =>
    new EnemyData({
      id: v[0],
      faction: v[1],
      baseLevel: v[2] || 1,
      baseHealth: v[3] || 0,
      baseShield: v[4] || 0,
      baseArmor: v[5] || 0,
      fleshType: v[6] || 0,
      shieldType: (v[7] || 0) + 9,
      armorType: (v[8] || 0) + 11,
      resistence: v[9] || 0,
      ignoreProc: v[10] || 0,
      headMul: v[11] || 3,
    })
);

/** 伤害模型序列 [id, faction, flesh, shield, armor, resistence, ignoreProc] */
type DamageModelDataArray = [string, EnemyFaction];

/** 当前版本的伤害模型：按派系决定伤害类型克制，不再区分肉体 / 护甲 / 护盾类型 */
const _damageModelList: DamageModelDataArray[] = [
  ["Tenno", EnemyFaction.Tenno],
  ["Grineer", EnemyFaction.Grineer],
  ["Kuva Grineer", EnemyFaction.KuvaGrineer],
  ["Corpus", EnemyFaction.Corpus],
  ["Corpus Amalgam", EnemyFaction.CorpusAmalgam],
  ["Infested", EnemyFaction.Infested],
  ["Infested Deimos", EnemyFaction.InfestedDeimos],
  ["Orokin", EnemyFaction.Orokin],
  ["Sentient", EnemyFaction.Sentient],
  ["Fornax Drowners", EnemyFaction.FornaxDrowners],
  ["Narmer", EnemyFaction.Narmer],
  ["The Murmur", EnemyFaction.TheMurmur],
  ["Zariman", EnemyFaction.Zariman],
  ["Scaldra", EnemyFaction.Scaldra],
  ["Techrot", EnemyFaction.Techrot],
  ["Anarchs", EnemyFaction.Anarchs],
  ["Sump Dazannah", EnemyFaction.SumpDazannah],
];

export interface IDamageModelData {
  /** 模型ID / 派系名称 */
  id: string;
  /** 派系 */
  faction?: EnemyFaction;
  /** 伤害抗性（保留用于特殊敌人） */
  resistence?: number;
  /** 计算模式：夜灵等特殊目标 = 3 */
  ignoreProc?: number;
}

/** 伤害模型数据 */
export class DamageModelData implements IDamageModelData {
  id: string;
  get name() {
    const key = `enemy.models.${camelCase(this.id)}`;
    return i18n.te(key) ? i18n.t(key) : this.id;
  }
  faction?: EnemyFaction;
  resistence?: number;
  ignoreProc?: number;
  constructor(data: IDamageModelData | DamageModelDataArray) {
    if (Array.isArray(data)) {
      [this.id, this.faction] = data;
      this.resistence = 0;
      this.ignoreProc = 0;
    } else {
      const { id, faction, resistence, ignoreProc } = data;
      this.id = id;
      this.faction = faction;
      this.resistence = resistence;
      this.ignoreProc = ignoreProc;
    }
  }
}

export const DamageModelList = _damageModelList.map(v => new DamageModelData(v));

/** 计算伤害类型对某派系的伤害倍率 */
export function getFactionDamageMultiplier(id: string, faction: EnemyFaction): number {
  const dtype = Damage2_0.getDamageType(id as DamageType);
  return dtype?.dmgMul[faction] ?? 1;
}

/** 简单伤害模型 */
export class SimpleDamageModel extends DamageModelData {
  currentArmor: number = 0;
  constructor(data: DamageModelData, currentArmor: number) {
    super({ id: data.id, faction: data.faction, resistence: data.resistence, ignoreProc: data.ignoreProc });
    this.currentArmor = currentArmor;
  }

  /**
   * 根据派系克制修正计算伤害模型
   *
   * @param {[string, number][]} dmgs
   * @param critChance 暴击几率
   * @param threshold 阈值
   * @returns {[string, number][]} 映射后的伤害数值
   */
  mapDamage(dmgs: [string, number][], critChance: number = 0, threshold = 300) {
    if (this.ignoreProc > 3)
      return this.mapEidolonDmg(
        dmgs.filter(v => v[0] === "Void"),
        critChance,
        threshold > 300 ? 300 : threshold
      );
    if (this.ignoreProc > 2) return this.mapEidolonDmg(dmgs, critChance, threshold > 300 ? 300 : threshold);
    else return this.mapDamageNormal(dmgs);
  }

  /**
   * 根据派系克制修正计算触发伤害模型
   *
   * @param {[string, number][]} dmgs
   * @returns {[string, number][]}
   */
  mapProcDamage(dmgs: [string, number][]) {
    if (this.ignoreProc > 1) return dmgs.map(([vn]) => [vn, 0] as [string, number]);
    else return this.mapDamageNormal(dmgs, true);
  }

  /**
   * 根据派系克制修正计算伤害模型
   *
   * @param {[string, number][]} dmgs
   * @returns {[string, number][]}
   */
  mapDamageNormal(dmgs: [string, number][], dot = false) {
    const armorMul = armorDamageMultiplier(this.currentArmor);
    return dmgs.map(([id, dmg]) => {
      // 切割异常造成的是无视护甲的流血；它仍保留 Slash 这个标签供调用方按异常类型汇总。
      const effectiveId = dot && id === DamageType.Slash ? DamageType.True : (id as DamageType);
      let dtype = Damage2_0.getDamageType(effectiveId);
      if (!dtype) return [id, dmg];
      const factionMul = dtype.dmgMul[this.faction] ?? 1;
      const armor = this.currentArmor > 0 && effectiveId !== DamageType.True ? armorMul : 1;
      return [id, dmg * factionMul * armor * (1 - (this.resistence || 0))];
    }) as [string, number][];
  }

  /**
   * 应用伤害(夜灵)
   *
   * @param {[string, number][]} dmgs 伤害表
   * @param critChance 暴击几率
   * @param threshold 阈值
   * @returns {[string, number][]}
   */
  mapEidolonDmg(dmgs: [string, number][], critChance: number, threshold = 300) {
    let mapped = this.mapDamageNormal(dmgs);
    let totalDmg = mapped.reduce((a, b) => a + b[1], 0);

    let eidolonCritDmg = totalDmg + totalDmg * (critChance > 1 ? 1 : critChance);
    // 目标夜灵 无视护盾
    let eidolonDmg = eidolonCritDmg > threshold ? threshold + eidolonCritDmg / 10 : eidolonCritDmg;
    return mapped.map(([vn, vv]) => [vn, (vv / totalDmg) * eidolonDmg] as [string, number]);
  }
}
export class Procs {
  // [伤害, 剩余时间]
  Slash: [number, number][] = [];
  Heat: [number, number][] = [];
  Toxin: [number, number][] = [];
  Gas: [number, number][] = [];
  Electricity: [number, number][] = [];
  /** 期望病毒层数，最多 10 层；用于静态期望时间线，不是整数层数的逐次抽样。 */
  Viral: number = 0;
  HeatProc: number = 0;

  /**
   * 加入触发伤害
   *
   * @param {DamageType} dtype 伤害类型
   * @param {number} dmg 伤害值
   * @param {number} durationMul 持续时间倍率
   * @memberof Procs
   */
  push(dtype: DamageType, dmg: number, durationMul: number) {
    switch (dtype) {
      // 切割伤害: https://warframe.huijiwiki.com/wiki/%E4%BC%A4%E5%AE%B3_2.0/%E5%88%87%E5%89%B2%E4%BC%A4%E5%AE%B3
      case "Slash":
        this.Slash.push([dmg, ~~(6 * durationMul)]);
        break;
      // 毒素伤害: https://warframe.huijiwiki.com/wiki/%E4%BC%A4%E5%AE%B3_2.0/%E6%AF%92%E7%B4%A0%E4%BC%A4%E5%AE%B3
      case "Toxin":
        this.Toxin.push([dmg, ~~(6 * durationMul)]);
        break;
      // 毒气伤害: https://warframe.huijiwiki.com/wiki/%E4%BC%A4%E5%AE%B3_2.0/%E6%AF%92%E6%B0%94%E4%BC%A4%E5%AE%B3
      case "Gas":
        this.Gas.push([dmg, ~~(6 * durationMul)]);
        break;
      // 火焰伤害: https://warframe.huijiwiki.com/wiki/%E4%BC%A4%E5%AE%B3_2.0/%E7%81%AB%E7%84%B0%E4%BC%A4%E5%AE%B3
      case "Heat":
        this.Heat.push([dmg, ~~(6 * durationMul)]);
        break;
      // 电击伤害: https://warframe.huijiwiki.com/wiki/%E4%BC%A4%E5%AE%B3_2.0/%E7%94%B5%E5%87%BB%E4%BC%A4%E5%AE%B3
      case "Electricity":
        this.Electricity.push([dmg, ~~(6 * durationMul)]);
        break;
    }
  }

  /**
   * 结算触发伤害。进入队列的值已经乘过触发伤害加成，这里不再重复乘。
   *
   * @returns {[DamageType, number][]}
   */
  pop(): [DamageType, number][] {
    // 求和 然后去掉持续时间到0的
    let totalSlash = this.Slash.reduce((a, b) => a + b[0], 0);
    this.Slash = this.Slash.filter(v => --v[1] > 0) as [number, number][];
    let totalToxin = this.Toxin.reduce((a, b) => a + b[0], 0);
    this.Toxin = this.Toxin.filter(v => --v[1] > 0) as [number, number][];
    let totalGas = this.Gas.reduce((a, b) => a + b[0], 0);
    this.Gas = this.Gas.filter(v => --v[1] > 0) as [number, number][];
    let totalHeat = this.Heat.reduce((a, b) => a + b[0], 0);
    this.Heat = this.Heat.filter(v => --v[1] > 0) as [number, number][];
    let totalElectricity = this.Electricity.reduce((a, b) => a + b[0], 0);
    this.Electricity = this.Electricity.filter(v => --v[1] > 0) as [number, number][];
    let dmgs = [];
    if (totalSlash > 0) dmgs.push([DamageType.True, totalSlash]);
    if (totalToxin > 0) dmgs.push([DamageType.Toxin, totalToxin]);
    if (totalGas > 0) dmgs.push([DamageType.Gas, totalGas]);
    if (totalHeat > 0) dmgs.push([DamageType.Heat, totalHeat]);
    if (totalElectricity > 0) dmgs.push([DamageType.Electricity, totalElectricity]);
    return dmgs;
  }
}

export interface EnemyTimelineState {
  ms: number;
  ammo: number;
  health: number;
  shield: number;
  armor: number;
  isDoT: boolean;
}

function trans(start: number, end: number, curr_lvl: number) {
  return Math.min(1, (Math.max(curr_lvl, start) - start) / (end - start));
}

export class Enemy extends EnemyData {
  // === 静态属性 ===
  get factionName() {
    return EnemyFaction[this.faction];
  }
  get fleshTypeId() {
    return FleshType[this.fleshType];
  }
  get shieldTypeId() {
    return FleshType[this.shieldType];
  }
  get armorTypeId() {
    return FleshType[this.armorType];
  }
  get fleshTypeName() {
    return i18n.t("enemy.fleshType")[this.fleshType];
  }
  get shieldTypeName() {
    return i18n.t("enemy.shieldType")[this.shieldType];
  }
  get armorTypeName() {
    return i18n.t("enemy.armorType")[this.armorType];
  }
  get resistenceText() {
    return this.resistence && (this.resistence * 100).toFixed() + "%";
  }
  // === 动态属性 ===
  private _level: number;
  public get level(): number {
    return this._level;
  }
  public set level(value: number) {
    this._level = value;
    this.reset();
  }
  currentHealth: number = 0;
  currentShield: number = 0;
  currentArmor: number = 0;
  currentProcs: Procs;
  amrorReduce: number = 0;

  // === 计算属性 ===
  /**
   * 当前等级基础生命
   * 资料: http: //warframe.huijiwiki.com/wiki/%E6%95%8C%E6%96%B9%E7%AD%89%E7%BA%A7%E5%8F%98%E5%8C%96%E8%A7%84%E5%BE%8B
   * = 基础生命 × ( 1 + ( 当前等级 − 基础等级 )^2 × 0.015 )
   */
  get health() {
    const high = 1 + (this.level - this.baseLevel) ** 0.5 * 10.75;
    const low = 1 + (this.level - this.baseLevel) ** 2 * 0.015;
    const ratio = trans(70 + this.baseLevel, 85, this.level);
    return this.baseHealth * ((1 - ratio) * low + ratio * high);
  }
  /**
   * 当前等级基础护盾
   * = 基础护盾 × ( 1 + ( 当前等级 − 基础等级 )^2 × 0.0075 )
   */
  get shield() {
    const high = 1 + (this.level - this.baseLevel) ** 0.75 * 1.6;
    const low = 1 + (this.level - this.baseLevel) ** 2 * 0.0075;
    const ratio = trans(70 + this.baseLevel, 85, this.level);
    return this.baseShield * ((1 - ratio) * low + ratio * high);
  }
  /**
   * 当前等级基础护甲
   * = 基础护甲 × ( 1 + ( 当前等级 − 基础等级 )^1.75 × 0.005 )
   */
  get armor() {
    const high = 1 + (this.level - this.baseLevel) ** 0.75 * 0.4;
    const low = 1 + (this.level - this.baseLevel) ** 1.75 * 0.005;
    const ratio = trans(70 + this.baseLevel, 85, this.level);
    return this.baseArmor * ((1 - ratio) * low + ratio * high);
  }

  /**
   * 重置当前血量护盾护甲
   */
  reset() {
    this.currentHealth = this.health;
    this.currentShield = this.shield;
    this.currentArmor = this.armor * (this.amrorReduce > 1 ? 0 : 1 - this.amrorReduce);
    this.currentProcs = new Procs();
    this.stateHistory = [];
    this.tickCount = 0;
    this.pushState(false);
  }

  /**
   * 创建一个敌人对象
   * @param {EnemyData} obj 参数对象
   * @param level 等级
   */
  constructor(data: IEnemyData, level: number) {
    super(data);
    this.level = level;
  }

  get data() {
    return {
      id: this.id,
      name: this.name,
      faction: this.faction,
      baseLevel: this.baseLevel,
      baseHealth: this.baseHealth,
      baseShield: this.baseShield,
      baseArmor: this.baseArmor,
      fleshType: this.fleshType,
      shieldType: this.shieldType,
      armorType: this.armorType,
      resistence: this.resistence,
      ignoreProc: this.ignoreProc,
      headMul: this.headMul,
    };
  }
  /**
   * 根据克制修正系数计算伤害模型
   *
   * @param {[string, number][]} dmgs
   * @returns 映射后的伤害数值
   * @memberof Enemy
   */
  mapDamage(dmgs: [string, number][]) {
    // 伤害类型克制现在只由目标派系决定，和目标是护盾 / 护甲 / 生命值无关
    if (this.currentShield > 1) return this.mapFactionDamage(dmgs, false);
    if (this.currentArmor > 1) return this.mapFactionDamage(dmgs, true);
    return this.mapFactionDamage(dmgs, false);
  }
  /** 根据派系克制和当前护甲计算伤害 */
  mapFactionDamage(dmgs: [string, number][], applyArmor = false): [string, number][] {
    const armorMul = armorDamageMultiplier(this.currentArmor);
    return dmgs.map(([id, dmg]) => {
      let dtype = Damage2_0.getDamageType(id as DamageType);
      if (!dtype) return [id, dmg] as [string, number];
      const factionMul = dtype.dmgMul[this.faction] ?? 1;
      const armor = applyArmor && id !== DamageType.True ? armorMul : 1;
      return [id, dmg * factionMul * armor * (1 - this.resistence)] as [string, number];
    });
  }
  mapDamageHealth(dmgs: [string, number][]) {
    return this.mapFactionDamage(dmgs, false);
  }
  mapDamageArmor(dmgs: [string, number][]) {
    return this.mapFactionDamage(dmgs, true);
  }
  mapDamageShield(dmgs: [string, number][]) {
    return this.mapFactionDamage(dmgs, false);
  }
  /** 应用伤害 */
  applyDmg(dmgs: [string, number][]) {
    const armorMul = armorDamageMultiplier(this.currentArmor);
    const resistanceMul = 1 - (this.resistence || 0);
    const factor = (id: string, applyArmor: boolean) => {
      const dtype = Damage2_0.getDamageType(id as DamageType);
      const factionMul = dtype?.dmgMul[this.faction] ?? 1;
      const armor = applyArmor && id !== DamageType.True ? armorMul : 1;
      return factionMul * armor * resistanceMul;
    };

    for (const [id, rawDmg] of dmgs) {
      if (!rawDmg) continue;
      // 真实伤害和毒素都绕过护盾直接进入生命池；区别是真实伤害无视护甲。
      if (id === DamageType.True || id === DamageType.Toxin) {
        this.currentHealth -= rawDmg * factor(id, id !== DamageType.True);
        continue;
      }
      if (this.currentShield <= 0) {
        this.currentHealth -= rawDmg * factor(id, true);
        continue;
      }

      // 护盾阶段不吃护甲。只有真正用于击破剩余护盾的那部分原始伤害，才带着剩余比例进入生命池；
      // 不能拿包含毒素/真实伤害的总伤害求比例，否则已经绕过护盾的部分会再次被扣除。
      const shieldMul = factor(id, false);
      const shieldDamage = rawDmg * shieldMul;
      if (shieldDamage <= this.currentShield) {
        this.currentShield -= shieldDamage;
      } else {
        const consumedRaw = shieldMul > 0 ? this.currentShield / shieldMul : rawDmg;
        this.currentShield = 0;
        this.currentHealth -= Math.max(0, rawDmg - consumedRaw) * factor(id, true);
      }
    }
    return this;
  }
  /**
   * 应用伤害(夜灵)
   *
   * @param {[string, number][]} dmgs 伤害表
   * @param {number} critChance 暴击率
   * @param {number} [threshold=300] 阈值
   * @memberof Enemy
   */
  applyEidolonDmg(dmgs: [string, number][], critChance: number, threshold = 300) {
    let mapped = this.mapDamage(dmgs);
    let totalDmg = mapped.reduce((a, b) => a + b[1], 0);

    let eidolonCritDmg = totalDmg + totalDmg * (critChance > 1 ? 1 : critChance);
    // 目标夜灵 无视护盾
    let eidolonDmg = eidolonCritDmg > threshold ? threshold + eidolonCritDmg / 10 : eidolonCritDmg;
    this.currentHealth -= eidolonDmg;
    return this;
  }
  /**
   * 应用DoT伤害
   *
   * @param {[string, number][]} dmgs DoT单跳伤害列表
   * @param {number} durationMul DoT伤害
   * @memberof Enemy
   */
  applyDoTDmg(dmgs: [string, number][], durationMul: number = 1, procDamageMul: number = 1) {
    let immediateDamages = dmgs.map(([vn, vv]) => {
      // 首次触发的那一跳和后续各跳使用同一个已结算加成后的伤害，避免首跳漏乘、后续再乘一次。
      const tickDamage = vv * procDamageMul;
      switch (vn) {
        // 切割伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Slash_Damage
        // 无立即伤害
        case "Slash":
          this.currentProcs.push(DamageType.Slash, tickDamage, durationMul);
          return [DamageType.True, tickDamage];
        // 毒素伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Toxin_Damage
        // 无立即伤害
        case "Toxin":
          this.currentProcs.push(DamageType.Toxin, tickDamage, durationMul);
          return [DamageType.Toxin, tickDamage];
        // 毒气伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Gas_Damage
        // 无立即伤害
        case "Gas":
          this.currentProcs.push(DamageType.Gas, tickDamage, durationMul);
          return [DamageType.Gas, tickDamage];
        // 火焰伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Heat_Damage
        case "Heat":
          this.currentProcs.push(DamageType.Heat, tickDamage, durationMul);
          return [DamageType.Heat, tickDamage];
        // 电击伤害: https://warframe.huijiwiki.com/wiki/Damage_2.0/Electricity_Damage
        case "Electricity":
          this.currentProcs.push(DamageType.Electricity, tickDamage, durationMul);
          return [DamageType.Electricity, tickDamage];
      }
    }) as [DamageType, number][];
    return this.applyDmg(immediateDamages);
  }

  /**
   * 计算单发射击后怪物血量剩余情况(连续)
   *
   * @param {[string, number][]} dmgs 伤害表
   * @param {[string, number][]} procChanceMap 触发几率表(真实触发)
   * @param {[string, number][]} dotDamageMap 触发伤害表(DoT)
   * @param {number} [pellets=1] 弹片数
   * @param {number} [durationMul=1]
   * @param {number} [durationMul=1]
   * @param {number} [critChance=0]
   * @param {number} [threshold=300]
   * @param {number} [procDamageMul=1]
   * @param {number} [ammo=1]
   * @memberof Enemy
   */
  applyHit(
    dmgs: [string, number][],
    procChanceMap: [string, number][],
    dotDamageMap: [string, number][],
    pellets = 1,
    durationMul = 1,
    critChance = 0,
    threshold = 300,
    procDamageMul = 1,
    ammo = 1
  ) {
    let procChance = procChanceMap.reduce((a, [id, val]) => ((a[id] = val), a), {});
    // [0.每个弹片单独计算]
    let bls = pellets;
    while (bls > 0) {
      // [0.将伤害平分给每个弹片 不满整个的按比例计算]
      let bh = bls >= 1 ? 1 : bls;
      // 夜灵算法 https://warframe.huijiwiki.com/wiki/%E5%8D%9A%E5%AE%A2:%E5%A4%9C%E7%81%B5%E5%85%86%E5%8A%9B%E4%BD%BF%E4%BC%A4%E5%AE%B3%E6%9C%BA%E5%88%B6
      if (this.ignoreProc > 2) {
        this.applyEidolonDmg(
          dmgs.map(([vn, vv]) => [vn, (vv * bh) / pellets] as [string, number]),
          critChance,
          threshold * this.resistence * bh
        ); // 不足一个的乘以阈值
      } else if (this.ignoreProc === 2) {
        this.applyDmg(dmgs.map(([vn, vv]) => [vn, (vv * bh) / pellets] as [string, number]));
      } else {
        // [1.按当前病毒触发比例减少血上限 / 火减甲]
        let currentViral = Math.min(10, this.currentProcs.Viral);
        let currentHeat = this.currentProcs.HeatProc;
        const viralMul = viralHealthDamageMultiplier(currentViral);
        this.currentHealth /= viralMul;
        this.currentArmor *= 1 - 0.5 * currentHeat;
        // [2.直接伤害]
        this.applyDmg(dmgs.map(([vn, vv]) => [vn, (vv * bh) / pellets] as [string, number]));
        // [3.腐蚀扒皮] 计算腐蚀触发(连续)
        if (procChance[DamageType.Corrosive] > 0) {
          this.currentArmor *= 0.75 ** (procChance[DamageType.Corrosive] * bh);
        }
        // [4.1.磁力少盾]
        if (procChance[DamageType.Magnetic] > 0) {
          this.currentShield *= 0.25 ** (procChance[DamageType.Magnetic] * bh);
        }
        // [4.2.病毒少血]
        if (procChance[DamageType.Viral] > 0 && this.currentProcs.Viral < 10) {
          // 用期望层数连续化计算增伤：第 1 层 2 倍，之后每层 +0.25，10 层 4.25 倍。
          let newViral = currentViral + procChance[DamageType.Viral] * bh;
          this.currentProcs.Viral = newViral > 10 ? 10 : newViral;
        }
        // [4.3.火减甲]
        if (procChance[DamageType.Heat] > 0 && this.currentProcs.HeatProc < 1) {
          // 将触发连续化计算增伤
          let newHeat = currentHeat + procChance[DamageType.Heat] * bh;
          this.currentProcs.HeatProc = newHeat > 1 ? 1 : newHeat;
        }
        // [5.DoT伤害]
        if (this.ignoreProc === 0)
          this.applyDoTDmg(
            dotDamageMap.map(([vn, vv]) => [vn, (vv * bh) / pellets] as [string, number]),
            durationMul,
            procDamageMul
          );
        // [6.将病毒下降的血量恢复 / 火减甲]
        this.currentHealth *= viralMul;
        this.currentArmor /= 1 - 0.5 * currentHeat;
      }
      bls = hAccSum(bls, -1);
    }
    this.pushState(false, ammo);
  }

  // === 时间线系统 ===

  TICKCYCLE = 60;
  tickCount = 0;
  stateHistory: EnemyTimelineState[] = [];
  /**
   * 将DoT计时器进入下一秒
   */
  nextSecond() {
    let dotDmgs = this.currentProcs.pop();
    this.applyDmg(dotDmgs);
    this.pushState(true);
  }
  /**
   * 记录历史信息
   *
   * @memberof Enemy
   */
  pushState(isDoT = false, ammo = 0) {
    this.stateHistory.push({
      ms: Math.ceil((this.tickCount * 1e3) / this.TICKCYCLE),
      ammo,
      health: this.currentHealth,
      shield: this.currentShield,
      armor: this.currentArmor,
      isDoT,
    });
  }
}

/**
 * 伤害2.0计算
 * http: //warframe.huijiwiki.com/wiki/%E4%BC%A4%E5%AE%B3_2.0
 */
export class Damage2_0 {
  private dtypeDict: Map<DamageType, DamageTypeData>;
  protected static instance = new Damage2_0();
  constructor() {
    this.dtypeDict = new Map(DamageTypeDatabase.map(v => [v.id, v] as [DamageType, DamageTypeData]));
  }

  static getDamageType(id: DamageType) {
    return this.instance.dtypeDict.get(id);
  }
}
