import raw from "../../../data/dist/arcanes.json";
import type { Weapon } from "./weapon";
import { ModularArcaneIdSet } from "./modular";

export type ArcaneSlot = "primary" | "secondary" | "melee";

export interface ArcaneEffect {
  kind: string;
  grants?: string;
  value?: number;
  per_stack?: number;
  max_stacks?: number;
  rank0?: number;
  rankMax?: number;
  status?: string;
  element?: string;
  condition?: string;
  [key: string]: any;
}

export interface WeaponArcaneData {
  id: string;
  name: string;
  nameZh?: string;
  slot: ArcaneSlot;
  rarity: string;
  maxRank: number;
  internalName?: string;
  /** wfsim 的武器要求（如 akimbo = 仅双持手枪）；由 getArcanesForWeapon 消费。 */
  requires?: string;
  equipClasses?: string[];
  description: string;
  /** 官方中文描述（max rank 文本，用于中文界面） */
  descriptionZh?: string;
  effects: ArcaneEffect[];
}

export const WeaponArcaneDatabase = raw as WeaponArcaneData[];
const arcaneMap = new Map(WeaponArcaneDatabase.map(v => [v.id, v]));

export const getWeaponArcane = (id: string) => arcaneMap.get(id);
/** 赋能的最大叠层（不叠层的赋能为 1） */
export const getArcaneMaxStacks = (data: WeaponArcaneData) => Math.max(1, ...(data?.effects || []).map(e => Number(e.max_stacks) || 0));

/**
 * 某把武器可以装备的武器赋能（按槽位；Exalted 武器使用对应主/副/近战槽）。
 * Archgun 有主武器、副武器两个赋能槽，可用 slot 参数单独筛选一个槽位。
 */
export const getArcanesForWeapon = (weapon: Weapon, slot?: ArcaneSlot) => {
  const slots = weapon?.arcaneSlots || (weapon?.arcaneSlot ? [weapon.arcaneSlot] : []);
  if (!slots.length) return [] as WeaponArcaneData[];
  return WeaponArcaneDatabase.filter(a => {
    if (!slots.includes(a.slot)) return false;
    if (slot && a.slot !== slot) return false;
    // Pax / Residual 是组合枪额外的专属赋能槽，不应混入普通副武器赋能池。
    if (ModularArcaneIdSet.has(a.id)) return false;
    if (a.requires === "akimbo" && !weapon.tags.has("Dual Pistols")) return false;
    if (a.requires && a.requires !== "akimbo") return false;
    if (!a.equipClasses?.length) return true;
    return a.equipClasses.some(c => {
      if (c === "bow") return weapon.tags.has("Bow") && !weapon.tags.has("Crossbow");
      return weapon.tags.has(c[0].toUpperCase() + c.slice(1));
    });
  });
};

/** 一个已装备的赋能（含当前叠层） */
export class WeaponArcane {
  data: WeaponArcaneData;
  stacks: number;
  constructor(data: WeaponArcaneData, stacks?: number) {
    this.data = data;
    this.stacks = Math.max(0, Math.min(stacks ?? this.maxStacks, this.maxStacks));
  }
  get id() {
    return this.data.id;
  }
  get name() {
    return this.data.name;
  }
  get maxStacks() {
    return Math.max(1, ...this.data.effects.map(e => Number(e.max_stacks) || 0));
  }
  /** 是否有可调叠层（多于一层的叠层类赋能） */
  get hasStacks() {
    return this.maxStacks > 1;
  }
}
