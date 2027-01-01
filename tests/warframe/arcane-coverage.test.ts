import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { GunCompareMode } = await import("../../src/warframe/gunmodbuild");
const { MeleeCompareMode } = await import("../../src/warframe/meleemodbuild");
const { getArcaneSupport } = await import("../../src/warframe/engine/arcaneSupport");

function makeGun(name: string) {
  const build: any = new runtime.GunModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false);
  build.compareMode = GunCompareMode.SustainedDamage;
  build.calcMods();
  return build;
}

function makeMelee(name: string) {
  const build: any = new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false);
  build.calcMods();
  return build;
}

describe("武器赋能计算适配", () => {
  test("Primary Crux 的弹药效率 grant 进入持续伤害", () => {
    const build = makeGun("Braton Prime");
    const arcane = runtime.getWeaponArcane("primary_crux");
    const before = build.sustainedDamage;
    expect(build.testArcane(arcane, undefined, "primary")).toBeGreaterThan(0);

    build.arcane = arcane;
    build.arcaneStacks = runtime.getArcaneMaxStacks(arcane);
    build.calcMods();
    expect(build.ammoEfficiency).toBeCloseTo(0.6, 8);
    expect(build.sustainedDamage).toBeGreaterThan(before);
  });

  test("Akimbo Slip Shot 的 ammo_efficiency effect 进入持续伤害", () => {
    const build = makeGun("Akbolto");
    const arcane = runtime.getWeaponArcane("akimbo_slip_shot");
    const before = build.sustainedDamage;
    expect(build.testArcane(arcane, undefined, "secondary")).toBeGreaterThan(0);

    build.arcane = arcane;
    build.arcaneStacks = 1;
    build.calcMods();
    expect(build.ammoEfficiency).toBeCloseTo(0.65, 8);
    expect(build.sustainedDamage).toBeGreaterThan(before);
  });

  test("Melee Doughty 按穿刺伤害占比与触发几率增加暴击伤害", () => {
    const build = makeMelee("Nami Solo");
    const arcane = runtime.getWeaponArcane("melee_doughty");
    const baseCritMul = build.critMul;
    const total = build.baseDmg.reduce((sum: number, [, value]: [string, number]) => sum + value, 0);
    const puncture = build.baseDmg.find(([type]: [string, number]) => type === "Puncture")?.[1] || 0;
    const expected = Math.min(50, (10 * build.realProcChance * puncture) / total) * (arcane.effects[0].rankMax ?? arcane.effects[0].value);

    expect(puncture).toBeGreaterThan(0);
    expect(expected).toBeGreaterThan(0);
    expect(build.testArcane(arcane, undefined, "melee")).toBeGreaterThan(0);

    const withArcane = build.cloneForCalc();
    withArcane.arcane = arcane;
    withArcane.arcaneStacks = 1;
    withArcane.calcMods();
    expect(withArcane.critMul - baseCritMul).toBeCloseTo(expected, 8);
  });

  test("Melee Animosity 的层数按倍率而非百分比计入重击暴击率", () => {
    const build = makeMelee("Nikana Prime");
    build.compareMode = MeleeCompareMode.HeavyDamage;
    build.calcMods();
    const baseCritChance = build.heavyCritChance;
    const arcane = runtime.getWeaponArcane("melee_animosity");
    build.arcane = arcane;
    build.arcaneStacks = 10;
    build.calcMods();
    expect(build._heavyCritChanceMul).toBeCloseTo(4.2, 8);
    expect(build.heavyCritChance).toBeCloseTo(baseCritChance * 9.4, 8);
    expect(build.testArcane(arcane, undefined, "melee")).toBeLessThan(100);
  });

  test("赋能支持状态区分已建模与未建模效果", () => {
    for (const id of ["primary_crux", "akimbo_slip_shot", "melee_doughty", "melee_exposure", "melee_duplicate", "secondary_shiver"]) {
      expect(getArcaneSupport(runtime.getWeaponArcane(id)).status).toBe("modeled");
    }
    for (const id of ["primary_bulwark", "cascadia_empowered", "secondary_fortifier", "melee_careen"]) {
      expect(getArcaneSupport(runtime.getWeaponArcane(id)).status).not.toBe("modeled");
    }
    expect(getArcaneSupport(runtime.getWeaponArcane("cascadia_overcharge")).assumed).toBe(true);
    expect(getArcaneSupport(runtime.getWeaponArcane("akimbo_slip_shot")).assumed).toBe(true);
    expect(getArcaneSupport(runtime.getWeaponArcane("primary_crux")).assumed).toBe(false);
  });

  test("Akimbo Slip Shot 只在双持手枪上出现", () => {
    const lex = runtime.WeaponDatabase.getWeaponByName("Lex");
    const akmagnus = runtime.WeaponDatabase.getWeaponByName("Akmagnus");
    expect(runtime.getArcanesForWeapon(lex, "secondary").some((a: any) => a.id === "akimbo_slip_shot")).toBe(false);
    expect(runtime.getArcanesForWeapon(akmagnus, "secondary").some((a: any) => a.id === "akimbo_slip_shot")).toBe(true);
  });

  test("Primary Plated Round 按满弹匣装填假设增加基础伤害", () => {
    const arcane = runtime.getWeaponArcane("primary_plated_round");
    for (const name of ["Soma", "Hek"]) {
      const build = makeGun(name);
      const expected = arcane.effects[0].damage_per_stack * Math.sqrt(arcane.effects[0].baseline_clip * build.magazineSize);
      expect(build.testArcane(arcane, undefined, "primary")).toBeCloseTo(expected, 8);
    }
    expect(getArcaneSupport(arcane).assumed).toBe(true);
  });
});
