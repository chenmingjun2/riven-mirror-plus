import { describe, expect, test } from "bun:test";
import { fitsCapacity, minimumCapacityDrain } from "../../src/warframe/engine/capacity";

function mod(cost: number, polarity: string) {
  return {
    polarity,
    calcCost: (slot: string) => {
      if (!slot) return cost;
      if (slot === "o" || slot === polarity) return Math.round(cost / 2);
      return Math.round(cost * 1.25);
    },
  };
}

describe("容量合法性过滤", () => {
  test("不设 Forma 预算时按每张卡的匹配消耗判断，而不是满消耗相加", () => {
    const mods = [mod(16, "r"), mod(14, "r")];
    expect(minimumCapacityDrain(mods)).toBe(15);
    expect(fitsCapacity(mods, 15)).toBe(true);
    expect(fitsCapacity(mods, 14)).toBe(false);
  });
});
