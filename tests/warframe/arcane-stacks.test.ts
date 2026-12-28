import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

const SPORELACER_CODE = "9496AaAP929Q9N01U3BvcmVsYWNlcnw0MDF8MDB8NEc2LjBHWC4xRzYuWkc4~acascadia_flare:40~e0:10:0~Xpax_charge";

function makeSporelacerBuild() {
  const weapon = new runtime.Kitgun("KITGUN-Sporelacer-Haymaker-Splat");
  const build = new runtime.KitgunModBuild(weapon, null, null, true);
  build.modeIndex = 1;
  build.miniCode = SPORELACER_CODE;
  return build;
}

describe("孤立武器模型下的条件赋能", () => {
  test("瀑流·耀炎只有当前武器面板存在火焰异常时才生效", () => {
    // 只带范围毒素的孢射副手：当前武器无法造成火焰异常，即使手动设为 40 层也不生效。
    const weapon = new runtime.Kitgun("KITGUN-Sporelacer-Haymaker-Splat");
    const noHeat = new runtime.KitgunModBuild(weapon, null, null, true);
    noHeat.modeIndex = 1;
    noHeat.arcane = runtime.getWeaponArcane("cascadia_flare");
    noHeat.arcaneStacks = 40;
    noHeat.calcMods();
    const withArcane = noHeat.compareDamage;
    noHeat.arcaneStacks = 0;
    noHeat.calcMods();
    expect(noHeat.dmg.map(([type]: [string, number]) => type)).toEqual(["Toxin"]);
    expect(withArcane).toBeCloseTo(noHeat.compareDamage, 8);

    // 用户配卡里有紫卡的火焰伤害，面板含 Heat，此时 40 层按 480% 生效。
    const heated = makeSporelacerBuild();
    expect(heated.dmg.map(([type]: [string, number]) => type)).toEqual(["Viral", "Heat"]);
    const withoutArcane = heated.cloneForCalc();
    withoutArcane.arcane = null;
    withoutArcane.arcaneStacks = 0;
    withoutArcane.calcMods();
    expect(heated.compareDamage / withoutArcane.compareDamage - 1).toBeCloseTo(4.8, 8);
  });

  test("用户孢射配卡：去掉结霜侵蚀后变为 Gas，瀑流·耀炎失效，MOD 边际收益如实反映联动", () => {
    const build = makeSporelacerBuild();
    expect(build.arcane?.id).toBe("cascadia_flare");
    expect(build.arcaneStacks).toBe(40);
    expect(build.mode.type).toBe("area");

    expect(build.modValue("Frostbite")).toBeCloseTo(6.1323, 3);
    expect(build.modValue("Pistol Pestilence")).toBeCloseTo(6.1323, 3);
    expect(build.modValue("Sporelacer Igni-critatis")).toBeCloseTo(18.2499, 2);

    const withoutFrostbite = build.cloneForCalc() as any;
    const index = withoutFrostbite._mods.findIndex((mod: any) => mod?.name === "Frostbite");
    withoutFrostbite._mods.splice(index, 1);
    withoutFrostbite._mods = withoutFrostbite.mapRankUpMods(withoutFrostbite._mods);
    withoutFrostbite.calcMods();
    expect(withoutFrostbite.dmg.map(([type]: [string, number]) => type)).toEqual(["Gas"]);
    expect(withoutFrostbite._baseDamageMul).toBe(100);
    expect(build.compareDamage / withoutFrostbite.compareDamage - 1).toBeCloseTo(build.modValue("Frostbite"), 8);
  });
});
