import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { WeaponDatabase, GunModBuild, NormalModDatabase, getWeaponArcane, getArcanesForWeapon } = runtime as any;

const getWeapon = (name: string) => WeaponDatabase.getWeaponByName(name);
const criticalFocus = NormalModDatabase.find((mod: any) => mod.name === "Critical Focus");

describe("钩铳的赋能与瞄准规则", () => {
  test("钩铳不开放赋能槽，普通 Archgun 仍保留主/副两个槽", () => {
    const arquebex = getWeapon("Arquebex");
    expect(arquebex.arcaneSlots).toEqual([]);
    expect(getArcanesForWeapon(arquebex, "primary")).toEqual([]);
    expect(getArcanesForWeapon(arquebex, "secondary")).toEqual([]);

    const imperator = getWeapon("Imperator");
    expect(imperator.arcaneSlots).toEqual(["primary", "secondary"]);
    expect(getArcanesForWeapon(imperator, "primary").length).toBeGreaterThan(0);
    expect(getArcanesForWeapon(imperator, "secondary").length).toBeGreaterThan(0);

    // 普通显赫武器（非 Necramech）仍保留版本更新后的赋能槽。
    expect(getWeapon("Dex Pixia").arcaneSlots).toEqual(["secondary"]);
    expect(getWeapon("Ironbride").arcaneSlots).toEqual([]);
  });

  test("钩铳无法瞄准，Critical Focus 的瞄准双暴收益为 0", () => {
    const arquebex = getWeapon("Arquebex");
    expect(arquebex.canAim).toBe(false);

    const base = new GunModBuild(arquebex, null, null, true);
    base.calcMods();
    const withFocus = new GunModBuild(arquebex, null, null, true);
    withFocus.mods = [criticalFocus];
    withFocus.calcMods();
    expect(withFocus.critChance).toBeCloseTo(base.critChance, 8);
    expect(withFocus.critMul).toBeCloseTo(base.critMul, 8);
    expect(base.testMod(criticalFocus)).toBe(0);

    // 对照：能正常瞄准的 Archgun 上，同一张 MOD 仍然生效。
    const imperator = getWeapon("Imperator");
    expect(imperator.canAim).toBe(true);
    const impBase = new GunModBuild(imperator, null, null, true);
    impBase.calcMods();
    const impFocus = new GunModBuild(imperator, null, null, true);
    impFocus.mods = [criticalFocus];
    impFocus.calcMods();
    expect(impFocus.critChance).toBeGreaterThan(impBase.critChance);
    expect(impFocus.critMul).toBeGreaterThan(impBase.critMul);
  });

  test("旧配装里残留的钩铳赋能不会参与计算", () => {
    const arquebex = getWeapon("Arquebex");
    const base = new GunModBuild(arquebex, null, null, true);
    base.calcMods();
    const withArcane = new GunModBuild(arquebex, null, null, true);
    withArcane.arcane = getWeaponArcane("primary_crux");
    withArcane.arcaneStacks = 10;
    withArcane.calcMods();
    expect(withArcane.equippedArcanes).toEqual([]);
    expect(withArcane.ammoEfficiency).toBeCloseTo(base.ammoEfficiency, 8);
  });
});
