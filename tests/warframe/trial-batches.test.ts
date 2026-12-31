import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

const SPORELACER_CODE = "9496AaAP929Q9N01U3BvcmVsYWNlcnw0MDF8MDB8NEc2LjBHWC4xRzYuWkc4~acascadia_flare:40~e0:10:0~Xpax_charge";
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);

function makeSporelacerBuild() {
  const weapon = new runtime.Kitgun("KITGUN-Sporelacer-Haymaker-Splat");
  const build: any = new runtime.KitgunModBuild(weapon, null, null, true);
  build.modeIndex = 1;
  build.miniCode = SPORELACER_CODE;
  return build;
}

function freezeBenchmark(build: any) {
  if (typeof build.freezeElementalStatusForBenchmark === "function") build.freezeElementalStatusForBenchmark();
}

/** 独立克隆后手动移除一张 MOD，作为 modValue 批量的对照实现。 */
function manualModValue(build: any, mod: any) {
  const baseVal = build.compareDamage;
  const clone = build.cloneForCalc(true) as any;
  freezeBenchmark(clone);
  const index = clone._mods.findIndex((item: any) => item && item.id === mod.id);
  if (index >= 0) {
    clone._mods.splice(index, 1);
    clone._mods = clone.mapRankUpMods(clone._mods);
  } else if (clone._exilus?.id === mod.id) {
    clone._exilus = null;
  } else {
    return 0;
  }
  clone.calcMods();
  return clone.compareDamage > 0 ? baseVal / clone.compareDamage - 1 : 0;
}

describe("已装 MOD 卸下收益批量计算", () => {
  test("普通 MOD、Exilus 的批量收益均与独立移除一致", () => {
    const build = makeSporelacerBuild();
    const installed = build._mods.filter(Boolean);
    for (const mod of installed) {
      expect(build.modValue(mod.id)).toBeCloseTo(manualModValue(build, mod), 10);
    }
    // 连续查询应命中同一批结果，而不是改变基准或重复克隆。
    for (const mod of installed) {
      expect(build.modValue(mod.id)).toBeCloseTo(manualModValue(build, mod), 10);
    }

    const exilusBuild: any = new runtime.GunModBuild(runtime.WeaponDatabase.getWeaponByName("Latron Prime"), null, null, false);
    exilusBuild.mods = [findMod("Vigilante Armaments")];
    exilusBuild.exilus = findMod("Vigilante Supplies");
    exilusBuild.calcMods();
    expect(exilusBuild._exilus?.id).toBe("Vigilante Supplies");
    expect(exilusBuild.modValue("Vigilante Supplies")).toBeCloseTo(manualModValue(exilusBuild, exilusBuild._exilus), 10);
    expect(exilusBuild.modValue("Vigilante Armaments")).toBeCloseTo(manualModValue(exilusBuild, exilusBuild._mods.find(Boolean)), 10);
  });

  test("配卡变化后批量缓存失效并重新计算", () => {
    const build = makeSporelacerBuild();
    const before = build.modValue("Frostbite");
    expect(before).toBeCloseTo(0.2297, 4);
    const index = build._mods.findIndex((mod: any) => mod?.id === "Frostbite");
    build._mods.splice(index, 1);
    build._mods = build.mapRankUpMods(build._mods);
    build.calcMods();
    expect(build.modValue("Frostbite")).toBe(0);
    expect(build.modValue("Pistol Pestilence")).not.toBeCloseTo(0, 4);
  });
});

describe("灵化词条批量试算", () => {
  test("同阶段各词条的批量收益与逐个计算一致", () => {
    const weapon: any = runtime.WeaponDatabase.getWeaponByName("Nami Solo");
    const build: any = new runtime.MeleeModBuild(weapon, null, null, false);
    build.calcMods();
    const data = runtime.IncarnonDatabase.get("Nami Solo");
    // 选每阶段最后一个词条作为当前配卡，验证“保留其他阶段、仅替换本阶段”的基准。
    build.incarnon = {};
    for (const tier of data.tiers) build.incarnon[tier.tier] = tier.options[tier.options.length - 1].id;
    build.calcMods();

    for (const tier of data.tiers) {
      if (tier.fixed) continue;
      const batch = build.testIncarnonOptions(tier.tier);
      expect(Object.keys(batch)).toHaveLength(tier.options.length);
      for (const option of tier.options) {
        expect(batch[option.id]).toBeCloseTo(build.testIncarnon(tier.tier, option.id), 10);
      }
    }
    expect(build.testIncarnonOptions(999)).toEqual({});
  });
});
