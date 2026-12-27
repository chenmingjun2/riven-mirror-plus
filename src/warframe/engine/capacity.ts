/** 配卡容量估算，不修改 ModBuild 的极化状态。 */

export interface CapacityMod {
  polarity?: string;
  /** 与 NormalMod.calcCost 一致；传 null 表示无极性槽，传 "o" 表示全极性匹配。 */
  calcCost(polarity: string): number;
}

/**
 * 在“Forma 数量不设上限，但每个槽位最多改造一次”的轻量假设下，所需的最小容量消耗。
 * 每个槽位都可以改成与所放 Mod 匹配的极性，所以取每个 Mod 的匹配消耗相加；
 * 错配会额外 +25%，永远不如留空或改极性，因此不会出现在最优合法布局里。
 */
export function minimumCapacityDrain(mods: CapacityMod[]): number {
  let total = 0;
  for (const mod of mods) if (mod) total += mod.calcCost(mod.polarity);
  return total;
}

export function fitsCapacity(mods: CapacityMod[], maxCapacity: number): boolean {
  return minimumCapacityDrain(mods) <= maxCapacity + 1e-9;
}
