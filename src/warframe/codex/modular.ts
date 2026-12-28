import type { ModelingStatus } from "./artifact";

/**
 * 组合武器（Kitgun / Zaw）的专属赋能。
 *
 * 游戏里这两类武器除了普通的武器赋能槽外，还各自有一个专属赋能槽：
 * - Kitgun：Pax / Residual 系列
 * - Zaw：Exodia 系列
 *
 * 这些赋能大多依赖击杀、爆头、浮空、处决等触发条件，或改变弹匣/连击等
 * 非静态输出机制，因此先作为完整的配装记录保留；static 面板不会伪造收益。
 */
export type ModularWeaponKind = "kitgun" | "zaw";
export type ModularArcaneFamily = "pax" | "residual" | "exodia";

export interface ModularArcaneData {
  id: string;
  name: string;
  /** i18n key：Pax/Residual 使用 arcanes.*，Exodia 使用 messages.* */
  nameKey: string;
  weaponKind: ModularWeaponKind;
  family: ModularArcaneFamily;
  descriptionZh: string;
  descriptionEn: string;
  modeling: ModelingStatus;
  noteZh: string;
  noteEn: string;
  sourceUrl: string;
}

const wikiUrl = (name: string) => `https://wiki.warframe.com/w/${name.replace(/ /g, "_")}`;

const kitgunArcaneSeeds: ModularArcaneData[] = [
  {
    id: "pax_bolt",
    name: "Pax Bolt",
    nameKey: "arcanes.pax_bolt",
    weaponKind: "kitgun",
    family: "pax",
    descriptionZh: "爆头击杀时：使 4 秒内使用的下一个技能获得 +30% 技能效率和 +30% 技能强度。",
    descriptionEn: "On Headshot Kill: +30% Ability Efficiency and Strength on the next ability used within 4s.",
    modeling: "unmodeled",
    noteZh: "影响下一次技能而非武器静态输出，仅作配装记录。",
    noteEn: "Buffs the next ability instead of weapon output; kept as a loadout record.",
    sourceUrl: wikiUrl("Pax Bolt"),
  },
  {
    id: "pax_charge",
    name: "Pax Charge",
    nameKey: "arcanes.pax_charge",
    weaponKind: "kitgun",
    family: "pax",
    descriptionZh: "将弹匣改为可充能电池；电池充能延迟降低 50%。",
    descriptionEn: "Changes the magazine to a rechargeable battery with 50% reduced recharge delay.",
    modeling: "unmodeled",
    noteZh: "改变弹匣充能机制；当前静态伤害面板不模拟充能过程，仅作配装记录。",
    noteEn: "Changes magazine recharge behavior; the static damage panel does not simulate recharge, so this is a loadout record.",
    sourceUrl: wikiUrl("Pax Charge"),
  },
  {
    id: "pax_seeker",
    name: "Pax Seeker",
    nameKey: "arcanes.pax_seeker",
    weaponKind: "kitgun",
    family: "pax",
    descriptionZh: "爆头击杀时：在目标身上炸裂出 4 发自动导向邻近敌人头部的飞射物。",
    descriptionEn: "On Headshot Kill: releases 4 homing projectiles that seek nearby enemies' heads.",
    modeling: "conditional",
    noteZh: "爆头击杀后触发额外飞射物；不进入静态伤害面板，仅作配装记录。",
    noteEn: "Spawns extra projectiles on headshot kills; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Pax Seeker"),
  },
  {
    id: "pax_soar",
    name: "Pax Soar",
    nameKey: "arcanes.pax_soar",
    weaponKind: "kitgun",
    family: "pax",
    descriptionZh: "在空中时：+50% 精准度、-50% 后坐力，并延长飞身瞄准/壁面攀附 5 秒。",
    descriptionEn: "While Airborne: +50% Accuracy, -50% Recoil, and +5s Aim Glide / Wall Latch duration.",
    modeling: "conditional",
    noteZh: "只在空中生效，且不改变静态伤害面板，仅作配装记录。",
    noteEn: "Only active while airborne and does not change static damage; kept as a loadout record.",
    sourceUrl: wikiUrl("Pax Soar"),
  },
  {
    id: "residual_boils",
    name: "Residual Boils",
    nameKey: "arcanes.residual_boils",
    weaponKind: "kitgun",
    family: "residual",
    descriptionZh: "用组合枪击杀时：20% 几率生成不稳定的巢囊，持续 12 秒；敌人靠近时爆炸，在 10 米内造成 80 火焰伤害，并让定理赋能获得火焰伤害。",
    descriptionEn:
      "On Kill: 20% chance to spawn volatile hives for 12s that explode when enemies approach, dealing 80 Heat Damage in 10m and granting Heat damage to Theorem arcanes.",
    modeling: "conditional",
    noteZh: "击杀后触发区域效果并联动定理赋能；不进入静态伤害面板，仅作配装记录。",
    noteEn: "On-kill area effect that also feeds Theorem arcanes; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Residual Boils"),
  },
  {
    id: "residual_malodor",
    name: "Residual Malodor",
    nameKey: "arcanes.residual_malodor",
    weaponKind: "kitgun",
    family: "residual",
    descriptionZh: "用组合枪击杀时：20% 几率制造持续 12 秒的寒雾，每秒造成 40 冰冻伤害，并让定理赋能获得冰冻伤害。",
    descriptionEn: "On Kill: 20% chance to create a frigid mist for 12s, dealing 40 Cold Damage per second and granting Cold damage to Theorem arcanes.",
    modeling: "conditional",
    noteZh: "击杀后触发区域效果并联动定理赋能；不进入静态伤害面板，仅作配装记录。",
    noteEn: "On-kill area effect that also feeds Theorem arcanes; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Residual Malodor"),
  },
  {
    id: "residual_shock",
    name: "Residual Shock",
    nameKey: "arcanes.residual_shock",
    weaponKind: "kitgun",
    family: "residual",
    descriptionZh: "用组合枪击杀时：20% 几率生成电脉冲柱，持续 12 秒，对 10 米范围内的敌人造成 200 电击伤害，并让定理赋能获得电击伤害。",
    descriptionEn:
      "On Kill: 20% chance to spawn an electrified spike for 12s, dealing 200 Electricity Damage to enemies within 10m and granting Electricity damage to Theorem arcanes.",
    modeling: "conditional",
    noteZh: "击杀后触发区域效果并联动定理赋能；不进入静态伤害面板，仅作配装记录。",
    noteEn: "On-kill area effect that also feeds Theorem arcanes; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Residual Shock"),
  },
  {
    id: "residual_viremia",
    name: "Residual Viremia",
    nameKey: "arcanes.residual_viremia",
    weaponKind: "kitgun",
    family: "residual",
    descriptionZh: "用组合枪击杀时：20% 几率制造持续 12 秒的毒性血池，每秒造成 40 毒素伤害，并让定理赋能获得毒素伤害。",
    descriptionEn:
      "On Kill: 20% chance to create a pool of toxic blood for 12s, dealing 40 Toxin Damage per second and granting Toxin damage to Theorem arcanes.",
    modeling: "conditional",
    noteZh: "击杀后触发区域效果并联动定理赋能；不进入静态伤害面板，仅作配装记录。",
    noteEn: "On-kill area effect that also feeds Theorem arcanes; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Residual Viremia"),
  },
];

const zawArcaneSeeds: ModularArcaneData[] = [
  {
    id: "exodia_contagion",
    name: "Exodia Contagion",
    nameKey: "messages.exodiaContagion",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "在子弹跳或二段跳后瞄准滑翔时进行空中近战：发射一枚爆炸飞弹，飞行 30 米后伤害提高 400%，爆炸半径 8 米。",
    descriptionEn:
      "After a Bullet Jump or Double Jump, aim-glide melee launches an exploding projectile that deals 400% damage after travelling 30m, with an 8m explosion radius.",
    modeling: "conditional",
    noteZh: "需要空中近战触发，属于额外飞射物伤害；不进入静态伤害面板，仅作配装记录。",
    noteEn: "Requires an aerial melee trigger and adds a projectile; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Exodia Contagion"),
  },
  {
    id: "exodia_epidemic",
    name: "Exodia Epidemic",
    nameKey: "messages.exodiaEpidemic",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "在子弹跳或二段跳后立即进行震地攻击：向前释放冲击波，将命中的敌人悬浮 4 秒。",
    descriptionEn: "After a Bullet Jump or Double Jump, a ground slam releases a forward shockwave that suspends hit enemies for 4s.",
    modeling: "conditional",
    noteZh: "只改变震地控制效果，不进入静态伤害面板，仅作配装记录。",
    noteEn: "Only changes slam crowd control; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Exodia Epidemic"),
  },
  {
    id: "exodia_force",
    name: "Exodia Force",
    nameKey: "messages.exodiaForce",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "触发异常状态时：50% 几率对 6 米内的敌人造成 200% 武器伤害。",
    descriptionEn: "On Status Effect: 50% chance to deal 200% Weapon Damage to enemies within 6m.",
    modeling: "conditional",
    noteZh: "由异况触发额外范围伤害；不进入静态伤害面板，仅作配装记录。",
    noteEn: "Adds area damage on status effects; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Exodia Force"),
  },
  {
    id: "exodia_hunt",
    name: "Exodia Hunt",
    nameKey: "messages.exodiaHunt",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "震地攻击时：50% 几率将 12 米内的敌人拉向自身。",
    descriptionEn: "On Slam Attack: 50% chance to pull in nearby enemies within 12m.",
    modeling: "unmodeled",
    noteZh: "只改变震地的聚怪控制，不进入静态伤害面板，仅作配装记录。",
    noteEn: "Only changes slam enemy grouping; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Exodia Hunt"),
  },
  {
    id: "exodia_might",
    name: "Exodia Might",
    nameKey: "messages.exodiaMight",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "处决击杀时：50% 几率获得 +30% 生命偷取，持续 8 秒。",
    descriptionEn: "On Finisher Kill: 50% chance for +30% Life Steal for 8s.",
    modeling: "unmodeled",
    noteZh: "提供处决后的生存能力，不进入静态伤害面板，仅作配装记录。",
    noteEn: "Provides survivability after finishers; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Exodia Might"),
  },
  {
    id: "exodia_brave",
    name: "Exodia Brave",
    nameKey: "messages.exodiaBrave",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "重击击杀时：获得每秒 +5 能量回复，持续 4 秒，最多叠加 3 层（每秒 15 点）。",
    descriptionEn: "On Heavy Attack Kill: +5 Energy Regeneration per second for 4s, stacking up to 3 times (15 Energy/s).",
    modeling: "unmodeled",
    noteZh: "提供能量回复，不进入静态伤害面板，仅作配装记录。",
    noteEn: "Provides energy regeneration; not part of the static panel and kept as a loadout record.",
    sourceUrl: wikiUrl("Exodia Brave"),
  },
  {
    id: "exodia_triumph",
    name: "Exodia Triumph",
    nameKey: "messages.exodiaTriumph",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "+50% 额外连击计数几率。",
    descriptionEn: "+50% Additional Combo Count Chance.",
    modeling: "unmodeled",
    noteZh: "提高连击获取，当前静态伤害公式不模拟连击获取过程，仅作配装记录。",
    noteEn: "Improves combo gain; the static damage formula does not simulate combo acquisition, so this is a loadout record.",
    sourceUrl: wikiUrl("Exodia Triumph"),
  },
  {
    id: "exodia_valor",
    name: "Exodia Valor",
    nameKey: "messages.exodiaValor",
    weaponKind: "zaw",
    family: "exodia",
    descriptionZh: "击中被浮空的敌人时：+200% 连击计数几率。",
    descriptionEn: "+200% Combo Count Chance when hitting Lifted enemies.",
    modeling: "conditional",
    noteZh: "只在攻击浮空敌人时提高连击获取，当前静态伤害公式不模拟连击获取过程，仅作配装记录。",
    noteEn: "Only improves combo gain on Lifted enemies; the static damage formula does not simulate combo acquisition, so this is a loadout record.",
    sourceUrl: wikiUrl("Exodia Valor"),
  },
];

export const ModularArcaneDatabase: ModularArcaneData[] = [...kitgunArcaneSeeds, ...zawArcaneSeeds];
const modularArcaneMap = new Map(ModularArcaneDatabase.map(arcane => [arcane.id, arcane]));
export const ModularArcaneIdSet = new Set(ModularArcaneDatabase.map(arcane => arcane.id));

export const getModularArcane = (id: string) => modularArcaneMap.get(id) || null;
export const getModularArcanes = (kind: ModularWeaponKind) => ModularArcaneDatabase.filter(arcane => arcane.weaponKind === kind);
