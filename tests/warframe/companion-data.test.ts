import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const companion = await import("../../src/warframe/companionbuild");

describe("全量同伴数据", () => {
  test("加载全部可直接配卡的同伴，保留变体归组", () => {
    const all = companion.CompanionDataBase.Companions;
    expect(all).toHaveLength(35);
    expect(companion.CompanionDataBase.All.length).toBe(27);
    expect(companion.CompanionDataBase.getCompanionByClassName("Carrier").map((v: any) => v.name)).toEqual(["Carrier", "Carrier Prime"]);
    expect(companion.CompanionDataBase.getCompanionByClassName("Shade").map((v: any) => v.name)).toEqual(["Prisma Shade", "Shade", "Shade Prime"]);
    expect(companion.CompanionDataBase.getCompanionByClassName("Venari").map((v: any) => v.name)).toEqual(["Venari", "Venari Prime"]);
    expect(all.some((v: any) => v.name === "Laika")).toBe(true);
    expect(all.some((v: any) => v.name === "Panzer Vulpaphyla")).toBe(true);
    expect(all.some((v: any) => v.name === "Medjay Predasite")).toBe(true);
  });

  test("同伴属性使用最新最大值，攻击数据接入攻击配卡", () => {
    const carrier: any = companion.CompanionDataBase.getCompanionById("Carrier");
    const carrierBuild: any = new companion.CompanionBuild(carrier);
    expect(carrier.health).toBe(560);
    expect(carrier.shield).toBe(250);
    expect(carrier.armor).toBe(80);
    expect(carrierBuild.effectiveHealth).toBeCloseTo(959.3333333, 5);

    const laika: any = companion.CompanionDataBase.getCompanionById("Laika");
    const laikaBuild: any = new companion.CompanionBuild(laika);
    expect(laika.damage).toEqual({ Impact: 75, Puncture: 75, Slash: 225 });
    expect(laikaBuild.attackBuild.normalDamage).toBeGreaterThan(0);
  });

  test("全部同伴都能构建配卡，且没有因缺失属性产生 NaN", () => {
    for (const core of companion.CompanionDataBase.Companions) {
      const build: any = new companion.CompanionBuild(core);
      expect(Number.isFinite(build.health)).toBe(true);
      expect(Number.isFinite(build.shield)).toBe(true);
      expect(Number.isFinite(build.armor)).toBe(true);
      expect(Number.isFinite(build.effectiveHealth)).toBe(true);
      expect(build.avaliableMods.length).toBeGreaterThan(0);
      expect(build.avaliableMods.every((mod: any) => !mod.exilus)).toBe(true);
      expect(build.exilus).toBeUndefined();
    }
  });
});
