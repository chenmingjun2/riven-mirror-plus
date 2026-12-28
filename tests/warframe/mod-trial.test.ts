import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

function makeGun(name: string, full = false) {
  const make: any = new runtime.GunModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false);
  if (full) make.fill(8, 0);
  else make.calcMods();
  return make;
}

function batchCandidates(build: any) {
  return build.avaliableMods.filter((mod: any) => build.isValidMod(mod));
}

describe("MOD 批量试算", () => {
  test("批量结果与逐张试算一致，并复用现有收益缓存", () => {
    const build = makeGun("Torid");
    const candidates = batchCandidates(build);
    const expected = candidates.map((mod: any) => build.testMod(mod));

    (build as any)._trialCache.clear();
    const actual = build.testMods(candidates);

    expect(actual).toHaveLength(candidates.length);
    for (let index = 0; index < expected.length; index++) {
      expect(actual[index]).toBeCloseTo(expected[index], 10);
      expect(build.testMod(candidates[index])).toBeCloseTo(expected[index], 10);
    }
    expect((build as any)._trialCache.size).toBe(candidates.length);
  });

  test("批量试算不修改基准配卡、容量或极化", () => {
    const build = makeGun("Braton Prime", true);
    const candidates = batchCandidates(build);
    const before = {
      damage: build.compareDamage,
      mods: build.mods.map((mod: any) => mod?.key),
      points: build.totalCost,
      polarizations: build.polarizations.slice(),
    };

    const values = build.testMods(candidates);

    expect(values).toHaveLength(candidates.length);
    expect(build.compareDamage).toBe(before.damage);
    expect(build.mods.map((mod: any) => mod?.key)).toEqual(before.mods);
    expect(build.totalCost).toBe(before.points);
    expect(build.polarizations).toEqual(before.polarizations);
  });

  test("近战配卡同样复用批量工作区", () => {
    const build: any = new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName("Sancti Magistar"), null, null, false);
    build.fill(8, 0);
    const candidates = batchCandidates(build);
    const expected = candidates.map((mod: any) => build.testMod(mod));
    (build as any)._trialCache.clear();
    const actual = build.testMods(candidates);

    expect(actual).toHaveLength(candidates.length);
    for (let index = 0; index < expected.length; index++) expect(actual[index]).toBeCloseTo(expected[index], 10);
  });
});
