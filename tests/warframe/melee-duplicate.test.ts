import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { MeleeCompareMode } = await import("../../src/warframe/meleemodbuild");
const arcane = runtime.getWeaponArcane("melee_duplicate");

function makeBuild(name: string) {
  return new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false) as any;
}

describe("近战刃影（Melee Duplicate）", () => {
  test("第二次伤害重新判定暴击层级的期望公式", () => {
    const build = makeBuild("Nami Solo");
    build.compareMode = MeleeCompareMode.TotalDamage;
    build.arcane = arcane;
    build.arcaneStacks = 1;
    build.calcMods();
    expect(build._duplicateOnBaseCritChance).toBeCloseTo(1, 8);

    // 基础期望暴击倍率 = 1 + c × (d - 1)；其中 c 为暴率，d 为暴伤
    // 黄暴概率：c<1 为 c；1≤c<2 为 2-c；c≥2 为 0
    expect(build.calcCritDamage(0, 3)).toBeCloseTo(1, 8);
    expect(build.calcCritDamage(0.5, 3)).toBeCloseTo(2 * 1.5, 8);
    expect(build.calcCritDamage(1, 3)).toBeCloseTo(3 * 2, 8);
    expect(build.calcCritDamage(1.5, 3)).toBeCloseTo(4 * 1.5, 8);
    expect(build.calcCritDamage(2, 3)).toBeCloseTo(5, 8);
    expect(build.calcCritDamage(2.5, 3)).toBeCloseTo(6, 8);

    // 主动关闭/未叠层时不触发
    build.arcaneStacks = 0;
    build.calcMods();
    expect(build._duplicateOnBaseCritChance).toBe(0);
    expect(build.calcCritDamage(1, 3)).toBeCloseTo(3, 8);
  });

  test("暴率 100% 时收益最大，200% 起为 0", () => {
    const build = makeBuild("Nami Solo");
    build.compareMode = MeleeCompareMode.TotalDamage;
    const critChance = build.normalCritChance;
    const expected = critChance < 1 ? critChance : critChance < 2 ? 2 - critChance : 0;
    const gain = build.testArcane(arcane, 1, "melee");
    expect(gain).toBeCloseTo(expected, 8);
    expect(gain).toBeGreaterThan(0);
  });

  test("视频/Wiki 的刃影总伤最大化暴击率公式", () => {
    const build = makeBuild("Nami Solo");
    build.arcane = arcane;
    build.arcaneStacks = 1;
    build.calcMods();
    // 视频/Wiki：暴击率 = (3×暴伤 - 4) ÷ (2×暴伤 - 2)
    // 该点是带刃影时总期望伤害的极大值；不是刃影自身相对收益的最大值。
    for (const critDamage of [2, 3, 4, 5, 10]) {
      const critChance = (3 * critDamage - 4) / (2 * critDamage - 2);
      const at = (c: number) => build.calcCritDamage(c, critDamage);
      expect(at(critChance)).toBeGreaterThan(at(critChance - 0.001));
      expect(at(critChance)).toBeGreaterThan(at(critChance + 0.001));
    }
  });
});
