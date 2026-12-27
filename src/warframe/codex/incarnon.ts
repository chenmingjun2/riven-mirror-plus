import raw from "../../../data/dist/incarnon.json";

/** 灵化进化效果（字段由 riven-mirror-data 的 wfsim 转换器生成） */
export interface IncarnonEffect {
  kind: string;
  value?: number;
  per_stack?: number;
  max_stacks?: number;
  grants?: string;
  status?: string;
  element?: string;
  chance?: number;
  below_crit_chance?: number;
  [key: string]: any;
}

export interface IncarnonOption {
  id: string;
  name: string;
  nameZh?: string;
  description: string;
  descriptionZh?: string;
  effects: IncarnonEffect[];
}

export interface IncarnonTier {
  tier: number;
  /** 第一阶为固定词条（灵化形态），其余为三选一 */
  fixed: boolean;
  options: IncarnonOption[];
}

export interface IncarnonWeaponData {
  id: string;
  name: string;
  /** true = 需要安装灵化之源（Genesis），false = 自带灵化 */
  genesis: boolean;
  tiers: IncarnonTier[];
}

const list = (raw as IncarnonWeaponData[]).slice();
const byName = new Map(list.map(v => [v.name.toLowerCase(), v]));

/** 灵化进化词条数据库 */
export class IncarnonDatabase {
  static readonly weapons = list;
  /** 通过武器名查找（大小写不敏感，兼容 Mk1-Braton / MK1-Braton 之类差异） */
  static get(weaponName: string) {
    return byName.get((weaponName || "").toLowerCase());
  }
  static has(weaponName: string) {
    return byName.has((weaponName || "").toLowerCase());
  }
  /** 默认选中：所有固定阶（第一阶）；其余阶留空由玩家选择 */
  static getDefaultSelection(data: IncarnonWeaponData) {
    const rst: Record<number, string> = {};
    for (const tier of data.tiers) {
      if (tier.fixed && tier.options[0]) rst[tier.tier] = tier.options[0].id;
    }
    return rst;
  }
  static findOption(data: IncarnonWeaponData, tier: number, id: string) {
    return data.tiers.find(v => v.tier === tier)?.options.find(v => v.id === id);
  }
}
