import { describe, expect, test } from "bun:test";
import { armorDamageMultiplier, armorDamageReduction, viralHealthDamageMultiplier } from "../../src/warframe/engine/mitigation";

describe("目标减伤的静态规则", () => {
  test("护甲曲线在 2700 处衔接，而不是把 2700 当作减伤上限", () => {
    expect(armorDamageMultiplier(0)).toBe(1);
    expect(armorDamageMultiplier(300)).toBeCloseTo(0.7, 12);
    expect(armorDamageMultiplier(1000)).toBeCloseTo(1 - 0.9 * Math.sqrt(1000 / 2700), 12);
    expect(armorDamageMultiplier(2700)).toBeCloseTo(0.1, 12);
    expect(armorDamageMultiplier(2700)).toBeCloseTo(armorDamageMultiplier(2700 + 1e-8), 7);
    expect(armorDamageMultiplier(10000)).toBeCloseTo(1 - 10000 / 10300, 12);
    expect(armorDamageReduction(300)).toBeCloseTo(0.3, 12);
  });

  test("病毒生命易伤为独立层数公式，10 层封顶", () => {
    expect(viralHealthDamageMultiplier(0)).toBe(1);
    expect(viralHealthDamageMultiplier(1)).toBe(2);
    expect(viralHealthDamageMultiplier(2)).toBe(2.25);
    expect(viralHealthDamageMultiplier(10)).toBe(4.25);
    expect(viralHealthDamageMultiplier(15)).toBe(4.25);
  });
});
