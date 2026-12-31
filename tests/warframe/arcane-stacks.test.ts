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

describe("条件赋能的触发与手动层数", () => {
  test("瀑流·耀炎按手动层数生效，不要求当前副手能触发火焰", () => {
    // 只带范围毒素的孢射副手：当前武器无法造成火焰异常。
    // Wiki：瀑流·耀炎的层数可以来自任意火焰来源（其他武器 / 战甲技能 / 同伴等），只有 10 秒内没有新的火焰异常才会清空。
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
    // +480% 基础伤害，与基础伤害 MOD 加算；该配卡没有其他基础伤害加成，故总伤害为 5.8 倍
    expect(withArcane).toBeCloseTo(noHeat.compareDamage * 5.8, 6);

    // 用户配卡里有紫卡的火焰伤害，面板含 Heat，此时 40 层按 480% 生效。
    const heated = makeSporelacerBuild();
    expect(heated.dmg.map(([type]: [string, number]) => type)).toEqual(["Viral", "Heat"]);
    const withoutArcane = heated.cloneForCalc();
    withoutArcane.arcane = null;
    withoutArcane.arcaneStacks = 0;
    withoutArcane.calcMods();
    expect(heated.compareDamage / withoutArcane.compareDamage - 1).toBeCloseTo(4.8, 8);
  });

  test("用户孢射配卡：去掉结霜侵蚀后变为 Gas，瀑流·耀炎仍按当前 40 层生效", () => {
    const build = makeSporelacerBuild();
    expect(build.arcane?.id).toBe("cascadia_flare");
    expect(build.arcaneStacks).toBe(40);
    expect(build.mode.type).toBe("area");

    expect(build.modValue("Frostbite")).toBeCloseTo(0.2297, 4);
    expect(build.modValue("Pistol Pestilence")).toBeCloseTo(0.2297, 4);
    expect(build.modValue("Sporelacer Igni-critatis")).toBeCloseTo(2.3189, 4);

    const withoutFrostbite = build.cloneForCalc() as any;
    const index = withoutFrostbite._mods.findIndex((mod: any) => mod?.name === "Frostbite");
    withoutFrostbite._mods.splice(index, 1);
    withoutFrostbite._mods = withoutFrostbite.mapRankUpMods(withoutFrostbite._mods);
    withoutFrostbite.calcMods();
    expect(withoutFrostbite.dmg.map(([type]: [string, number]) => type)).toEqual(["Gas"]);
    expect(withoutFrostbite._baseDamageMul).toBe(580);
    expect(build.compareDamage / withoutFrostbite.compareDamage - 1).toBeCloseTo(build.modValue("Frostbite"), 8);
  });

  test("Primary Blight 是例外：必须由当前主武器造成毒素异常才生效", () => {
    const weapon = runtime.WeaponDatabase.getWeaponByName("Soma");
    const build: any = new runtime.GunModBuild(weapon, null, null, false);
    build.arcane = runtime.getWeaponArcane("primary_blight");
    build.arcaneStacks = 40;
    build.calcMods();
    const withArcane = build.compareDamage;
    build.arcane = null;
    build.arcaneStacks = 0;
    build.calcMods();
    expect(withArcane).toBeCloseTo(build.compareDamage, 8);

    const withToxin: any = new runtime.GunModBuild(weapon, null, null, false);
    withToxin.mods = [runtime.NormalModDatabase.find((mod: any) => mod.id === "Infected Clip")];
    withToxin.calcMods();
    const withoutArcane = withToxin.compareDamage;
    withToxin.arcane = runtime.getWeaponArcane("primary_blight");
    withToxin.arcaneStacks = 40;
    withToxin.calcMods();
    expect(withToxin.compareDamage).toBeGreaterThan(withoutArcane);
  });

  test("批量赋能收益与逐个计算一致", () => {
    const build = makeSporelacerBuild();
    const arcanes = runtime.getArcanesForWeapon(build.weapon);
    const batch = build.testArcanes(arcanes, "secondary");
    for (const item of arcanes) {
      expect(batch[item.id]).toBeCloseTo(build.testArcane(item, undefined, "secondary"), 8);
    }
  });
});
