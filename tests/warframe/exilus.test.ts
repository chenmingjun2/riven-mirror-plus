import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { WarframeBuild } = await import("../../src/warframe/warframebuild");

function findMod(id: string) {
  return runtime.NormalModDatabase.find(mod => mod.id === id);
}

describe("武器与战甲 Exilus 槽", () => {
  test("官方 isUtility 标记覆盖战甲与武器 Exilus MOD", () => {
    expect(findMod("Ammo Drum").exilus).toBe(true);
    expect(findMod("Rush").exilus).toBe(true);
    expect(findMod("Serration").exilus).toBe(false);
  });

  test("普通武器、 Archwing 武器和近战可安装 Exilus，增幅器与同伴武器不可用", () => {
    expect(runtime.WeaponDatabase.getWeaponByName("Grakata").supportsExilus).toBe(true);
    expect(runtime.WeaponDatabase.getWeaponByName("Skana").supportsExilus).toBe(true);
    expect(runtime.WeaponDatabase.getWeaponByName("Artax").supportsExilus).toBe(false);
    expect(new runtime.Amp("AMP-143").supportsExilus).toBe(false);
  });

  test("武器 Exilus 消耗容量、进入属性计算，并支持 miniCode 往返", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Grakata");
    const build: any = new runtime.GunModBuild(weapon, null, null, false);
    const ammo = findMod("Ammo Drum");
    const baseAmmo = build.maxAmmoMul;
    const baseCost = build.totalCost;

    build.exilus = ammo;
    expect(build.exilus.id).toBe("Ammo Drum");
    expect(build.totalCost).toBeGreaterThan(baseCost);
    expect(build.maxAmmoMul).toBeGreaterThan(baseAmmo);
    expect(build.avaliableMods.every((mod: any) => !mod.exilus)).toBe(true);

    const code = build.miniCode;
    expect(code).toContain("~x1T");
    const copy: any = new runtime.GunModBuild(weapon, null, null, false);
    copy.miniCode = code;
    copy.calcMods();
    expect(copy.exilus?.id).toBe("Ammo Drum");
    expect(copy.miniCode).toBe(code);
    expect(copy.maxAmmoMul).toBe(build.maxAmmoMul);

    copy.miniCode = "1011120000000000";
    expect(copy.exilus).toBeNull();
    expect(copy.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual(["Serration", "Split Chamber", "Heavy Caliber"]);
    build.clear();
    expect(build.exilus).toBeNull();
  });

  test("Warframe 普通槽自动填充池排除 Exilus，Exilus 槽仍可单独装备", () => {
    const core = runtime.WarframeDataBase.getWarframeById("Ash");
    const build: any = new WarframeBuild(core);
    expect(build.avaliableMods.length).toBeGreaterThan(0);
    expect(build.avaliableMods.every((mod: any) => !mod.exilus)).toBe(true);

    const rush = findMod("Rush");
    build.exilus = rush;
    expect(build.exilus.id).toBe("Rush");
    build.clear();
    expect(build.exilus).toBeNull();
  });
});
