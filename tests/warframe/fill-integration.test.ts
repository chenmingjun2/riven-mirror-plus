import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

describe("自动填充与真实配卡类集成", () => {
  test("Braton Prime 自动配卡走缓存/搜索后结果仍与重算面板一致", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Braton Prime");
    expect(weapon).toBeTruthy();
    const build = new runtime.GunModBuild(weapon, null, null, false);
    build.fill(8, 0);
    const searched = build.compareDamage;
    expect(Number.isFinite(searched)).toBe(true);
    expect(searched).toBeGreaterThan(0);
    const chosen = build.mods.filter(Boolean).map(mod => mod.id);
    expect(chosen.length).toBeGreaterThan(0);
    expect(new Set(chosen).size).toBe(chosen.length);
    expect(build.totalCost).toBeLessThanOrEqual(build.maxCost);

    // 搜索复用同一 workspace 快速评分；最终写回后必须回到独立的正常重算路径且数值一致。
    build.calcMods();
    expect(build.compareDamage).toBeCloseTo(searched, 7);
  });

  test("Mod 语义 key 缓存会在等级变化后重新序列化", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Braton Prime");
    const gun = new runtime.GunModBuild(weapon, null, null, true);
    const mod = gun.avaliableMods.find(item => item.id === "Serration");
    const originalLevel = mod.level;
    try {
      const maxLevelGain = gun.testMod(mod);
      mod.level = 0;
      const rankZeroGain = gun.testMod(mod);
      expect(maxLevelGain).toBeGreaterThan(0);
      expect(rankZeroGain).toBeGreaterThan(0);
      expect(rankZeroGain).toBeLessThan(maxLevelGain);
    } finally {
      mod.level = originalLevel;
    }
  });

  test("已有 Mod 在 fillEmpty 中保持原位", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Braton Prime");
    const build = new runtime.GunModBuild(weapon, null, null, false);
    const locked = build.avaliableMods.find(mod => mod.id === "Serration");
    expect(locked).toBeTruthy();
    build.applyMod(locked);
    build.fillEmpty(8, 0);
    expect(build.vmods[0].id).toBe("Serration");
    expect(build.totalCost).toBeLessThanOrEqual(build.maxCost);
  });

  test("近战配卡也通过同一套搜索与容量过滤", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Sancti Magistar");
    expect(weapon).toBeTruthy();
    const build = new runtime.MeleeModBuild(weapon, null, null, false);
    build.fill(8, 0);
    expect(build.compareDamage).toBeGreaterThan(0);
    expect(build.totalCost).toBeLessThanOrEqual(build.maxCost);
  });

  test("紫卡推荐走统一搜索，结果容量合法且优于普通三正基准", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Braton Prime");
    const riven = new runtime.RivenMod();
    riven.name = weapon.name;
    riven.mod = "Rifle";
    riven.rank = 8;
    riven.recycleTimes = 0;
    riven.parseProps([
      ["D", 100],
      ["0", 80],
      ["1", 70],
      ["Z", -30],
    ]);
    const baseline = new runtime.GunModBuild(weapon, riven, null, true);
    baseline.fill(8, 2);
    const recommended = new runtime.GunModBuild(weapon, riven, null, true).findBestRiven(8);
    expect(recommended.properties.length).toBe(4);
    const checked = new runtime.GunModBuild(weapon, recommended, null, false);
    checked.fill(8, 2);
    expect(checked.compareDamage).toBeGreaterThan(baseline.compareDamage);
    expect(checked.totalCost).toBeLessThanOrEqual(checked.maxCost);
  });
});
