/**
 * 目标减伤的纯函数。这里不读取敌人状态，便于面板、搜索和时间线共用同一套规则。
 */

export const ARMOR_CAP = 2700;

/**
 * 护甲 → 伤害减免比例（U36 之后的曲线）。
 *
 * 等级缩放会把普通敌人的初始护甲限制在 [200, 2700]，但 2700 不是减伤上限：
 * 2700 护甲时两条曲线都为 90%，超过 2700 后改用 armor / (armor + 300)。
 */
export function armorDamageReduction(armor: number): number {
  if (!(armor > 0)) return 0;
  if (armor > ARMOR_CAP) return armor / (armor + 300);
  return 0.9 * Math.sqrt(armor / ARMOR_CAP);
}

/** 护甲减免后实际承受的伤害比例。 */
export function armorDamageMultiplier(armor: number): number {
  return 1 - armorDamageReduction(armor);
}

/** 病毒异常对生命伤害的倍率；0 层为 1，1–10 层为 2 + 0.25 × (层数 − 1)。 */
export function viralHealthDamageMultiplier(stacks: number): number {
  const n = Math.max(0, Math.min(10, stacks));
  if (n <= 0) return 1;
  return 2 + 0.25 * (n - 1);
}
