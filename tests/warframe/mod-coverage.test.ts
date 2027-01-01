import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { GunCompareMode } = await import("../../src/warframe/gunmodbuild");

function makeGun(name: string) {
  const build: any = new runtime.GunModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false);
  build.calcMods();
  return build;
}

const synthCharge = runtime.NormalModDatabase.find((mod: any) => mod.id === "Synth Charge");
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);

function makeGunForFaction(name: string, faction: any) {
  const weapon = runtime.WeaponDatabase.getWeaponByName(name);
  const build: any = weapon.tags.has("Melee") ? new runtime.MeleeModBuild(weapon, null, null, false) : new runtime.GunModBuild(weapon, null, null, false);
  build.target = { faction } as any;
  build.calcMods();
  return build;
}

describe("MOD 计算适配", () => {
  test("Synth Charge 的末发伤害进入平均面板伤害", () => {
    expect(synthCharge).toBeTruthy();
    const build = makeGun("Akbolto");
    expect(build.magazineSize).toBeGreaterThanOrEqual(6);
    const before = build.totalDamageAvg;
    build.mods = [synthCharge];
    build.calcMods();
    const rating = build.lastAmmoMul;
    expect(rating).toBeGreaterThan(1);
    const expectedRatio = 1 + (rating - 1) / build.magazineSize;
    expect(build.totalDamageAvg).toBeCloseTo(before * expectedRatio, 8);
    expect(build.modValue(synthCharge.id)).toBeGreaterThan(0);
  });

  test("Synth Charge 在低弹匣和连续武器上不生效", () => {
    const lowMagazine = makeGun("Brakk");
    expect(lowMagazine.magazineSize).toBeLessThan(6);
    expect(lowMagazine.testMod(synthCharge)).toBe(0);
    const beam = makeGun("Atomos");
    expect(beam.weapon.tags.has("Continuous")).toBe(true);
    expect(beam.testMod(synthCharge)).toBe(0);
  });

  test("Synth Charge 的 6 发门槛按基础弹匣判断", () => {
    const build = makeGun("Akbronco");
    expect(build.baseMagazineSize).toBeLessThan(6);
    build.mods = [findMod("Tainted Clip")];
    build.calcMods();
    expect(build.magazineSize).toBeGreaterThanOrEqual(6);
    expect(build.testMod(synthCharge)).toBe(0);
  });

  test("Murmur 派系伤害卡在 The Murmur 目标下生效", () => {
    const cases: [string, string, string, number][] = [
      ["Braton Prime", "Bane of The Murmur", "Rifle", 0.3],
      ["Braton Prime", "Primed Bane of The Murmur", "Rifle", 0.55],
      ["Boar Prime", "Cleanse The Murmur", "Shotgun", 0.3],
      ["Boar Prime", "Primed Cleanse The Murmur", "Shotgun", 0.55],
      ["Lex", "Expel The Murmur", "Secondary", 0.3],
      ["Lex", "Primed Expel The Murmur", "Secondary", 0.55],
      ["Nami Solo", "Smite The Murmur", "Melee", 0.3],
      ["Nami Solo", "Primed Smite The Murmur", "Melee", 0.55],
    ];
    for (const [weapon, id, , gain] of cases) {
      const build = makeGunForFaction(weapon, runtime.EnemyFaction.TheMurmur);
      const mod = findMod(id);
      expect(mod, `${id} missing`).toBeTruthy();
      expect(build.testMod(mod), id).toBeCloseTo(gain, 8);
    }
    const grineer = makeGunForFaction("Braton Prime", runtime.EnemyFaction.Grineer);
    expect(grineer.testMod(findMod("Bane of The Murmur"))).toBe(0);
  });

  test("裂罅弹药效率 q 进入持续输出", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Braton Prime");
    const riven = new runtime.RivenMod();
    riven.name = weapon.name;
    riven.mod = "Rifle";
    riven.rank = 8;
    riven.recycleTimes = 0;
    riven.parseProps([["q", 30]]);
    const baseline = new runtime.GunModBuild(weapon, riven, null, false);
    baseline.compareMode = GunCompareMode.SustainedDamage;
    baseline.calcMods();
    const build = new runtime.GunModBuild(weapon, riven, null, false);
    build.compareMode = GunCompareMode.SustainedDamage;
    build.mods = [riven.normalMod(weapon)];
    build.calcMods();
    expect(build.ammoEfficiency).toBeCloseTo(0.3, 8);
    expect(build.sustainedDamage).toBeGreaterThan(baseline.sustainedDamage);
  });

  test("Prototype Shock Coils 的电伤文本转成可计算元素", () => {
    const build = makeGun("EFV-8 Mars");
    const mod = findMod("Prototype Shock Coils");
    expect(mod).toBeTruthy();
    expect(mod.props.some((prop: any) => prop[0] === "7")).toBe(true);
    expect(build.testMod(mod)).toBeGreaterThan(0);
  });
});
