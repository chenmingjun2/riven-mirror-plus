import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);
const makeClaw = (name: string) => new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false) as any;
const damageTypes = (build: any) => (build.dmg as [string, number][]).map(([type]) => type);
const damageValue = (build: any, type: string) => build.dmg.find(([name]: [string, number]) => name === type)?.[1] ?? 0;

describe("Tau 与物理伤害融合", () => {
  test("没有物理伤害 MOD 时 Tau 保持独立", () => {
    const build = makeClaw("Venari Prime Claws");
    build.mods = [findMod("Sensate Claws")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Tau");
    expect(damageTypes(build)).not.toContain("Bind");
    expect(damageValue(build, "Tau")).toBeCloseTo(49.5, 4);
  });

  test("坚韧姿势新增的 Impact 与 Tau 融合为 Bind", () => {
    const build = makeClaw("Venari Prime Claws");
    build.mods = [findMod("Sensate Claws")];
    build.stance = findMod("Persistent Posture");
    build.calcMods();
    expect(damageTypes(build)).toContain("Bind");
    expect(damageTypes(build)).not.toContain("Tau");
    expect(damageTypes(build)).not.toContain("Impact");
    expect(damageValue(build, "Bind")).toBeCloseTo(71.5, 4);
    expect(damageValue(build, "Slash")).toBeCloseTo(55, 4);
  });

  test("已有基础冲击时只融合 MOD 增加的部分", () => {
    const build = makeClaw("Chesa Claws");
    build.mods = [findMod("Sensate Claws")];
    build.stance = findMod("Persistent Posture");
    build.calcMods();
    expect(damageTypes(build)).toContain("Bind");
    expect(damageTypes(build)).not.toContain("Tau");
    expect(damageValue(build, "Bind")).toBeCloseTo(357.5, 4);
    expect(damageValue(build, "Impact")).toBeCloseTo(275, 4);
  });

  test("多个物理 MOD 按顺序选择第一个融合类型", () => {
    const build = makeClaw("Venari Prime Claws");
    build.mods = [findMod("Sensate Claws"), findMod("Jagged Edge")];
    build.stance = findMod("Persistent Posture");
    build.calcMods();
    expect(damageTypes(build)).toContain("Rend");
    expect(damageTypes(build)).not.toContain("Bind");
    expect(damageValue(build, "Rend")).toBeCloseTo(132, 4);
    expect(damageValue(build, "Impact")).toBeCloseTo(22, 4);
  });

  test("报告配卡：精准调控后姿态冲击仍与 Tau 融合为 Bind", () => {
    const build = makeClaw("Venari Prime Claws");
    build.miniCode = "DzWLWGDbXCE1W26I~z4V";
    expect(damageTypes(build)).toContain("Bind");
    expect(damageTypes(build)).not.toContain("Tau");
    expect(damageTypes(build)).not.toContain("Impact");
    expect(damageValue(build, "Bind")).toBeCloseTo(582.725, 4);
    expect(damageValue(build, "Slash")).toBeCloseTo(448.25, 4);
    expect(build.panelDamage).toBeCloseTo(2779.15, 4);
  });
});
