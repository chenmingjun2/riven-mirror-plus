import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);
const makeClaw = (name: string) => new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false) as any;
const damageTypes = (build: any) => (build.dmg as [string, number][]).map(([type]) => type);

describe("利爪转换类 MOD", () => {
  test("转换元数据从说明中解析出来", () => {
    expect(findMod("Burning Claws").elementalConversion).toBe("Heat");
    expect(findMod("Chilling Claws").elementalConversion).toBe("Cold");
    expect(findMod("Sepsis Claws").elementalConversion).toBe("Toxin");
    expect(findMod("Shocking Claws").elementalConversion).toBe("Electricity");
    expect(findMod("Precision Conditioning").physicalConversion).toBe("Slash");
    expect(findMod("Brute Conditioning").physicalConversion).toBe("Impact");
    expect(findMod("Disabling Conditioning").physicalConversion).toBe("Puncture");
  });

  test("精准调控、强健调控和致残调控会把全部基础物理伤害转换为目标类型", () => {
    for (const [id, target] of [
      ["Precision Conditioning", "Slash"],
      ["Brute Conditioning", "Impact"],
      ["Disabling Conditioning", "Puncture"],
    ]) {
      const build = makeClaw("Adarza Claws");
      build.mods = [findMod(id)];
      build.calcMods();
      expect(damageTypes(build)).toEqual([target]);
      expect(build.dmg[0][1]).toBeGreaterThan(90);
    }
  });

  test("灼热之爪会转换基础元素及其合成元素，但不转换磁化/辐能利爪的独立副元素", () => {
    const build = makeClaw("Panzer Claws");
    build.mods = [findMod("Burning Claws")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Heat");
    expect(damageTypes(build)).not.toContain("Toxin");
    const heatBefore = build.dmg.find(([type]: [string, number]) => type === "Heat")[1];

    build.mods = [findMod("Burning Claws"), findMod("Magnetic Claws")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Heat");
    expect(damageTypes(build)).toContain("Magnetic");
    expect(build.dmg.find(([type]: [string, number]) => type === "Heat")[1]).toBeCloseTo(heatBefore, 4);

    build.mods = [findMod("Burning Claws"), findMod("Radon Claws")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Heat");
    expect(damageTypes(build)).toContain("Radiation");
    expect(build.dmg.find(([type]: [string, number]) => type === "Heat")[1]).toBeCloseTo(heatBefore, 4);

    // 冰+毒原本会合成病毒；转换卡应先把基础元素转为火焰，而不是保留病毒。
    build.mods = [findMod("Burning Claws"), findMod("North Wind"), findMod("Fever Strike")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Heat");
    expect(damageTypes(build)).not.toContain("Cold");
    expect(damageTypes(build)).not.toContain("Toxin");
    expect(damageTypes(build)).not.toContain("Viral");
  });

  test("Helminth 利爪特性的毒液伤害不参与元素组合，也不被转换卡转换", () => {
    const build = makeClaw("Helminth Claws");
    build.mods = [findMod("Chilling Claws")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Toxin");
    expect(damageTypes(build)).toContain("Cold");
    expect(damageTypes(build)).not.toContain("Viral");
    expect(build.dmg.find(([type]: [string, number]) => type === "Toxin")[1]).toBeCloseTo(50, 4);

    build.mods = [findMod("Burning Claws")];
    build.calcMods();
    expect(damageTypes(build)).toContain("Toxin");
    expect(damageTypes(build)).toContain("Heat");
    expect(build.dmg.find(([type]: [string, number]) => type === "Toxin")[1]).toBeCloseTo(50, 4);
  });

  test("其余三种元素转换卡也会把元素伤害归并到各自目标", () => {
    for (const [id, target] of [
      ["Chilling Claws", "Cold"],
      ["Sepsis Claws", "Toxin"],
      ["Shocking Claws", "Electricity"],
    ]) {
      const build = makeClaw("Panzer Claws");
      build.mods = [findMod(id)];
      build.calcMods();
      expect(damageTypes(build)).toContain(target);
      expect(damageTypes(build)).not.toContain("Heat");
    }
  });

  test("坚韧姿势会为没有基础冲击的利爪新增冲击伤害，已有冲击的仍按原比例放大", () => {
    const chesa = makeClaw("Chesa Claws");
    chesa.calcMods();
    const before = chesa.dmg.find(([type]: [string, number]) => type === "Impact")[1];
    chesa.stance = findMod("Persistent Posture");
    chesa.calcMods();
    expect(chesa.dmg.find(([type]: [string, number]) => type === "Impact")[1]).toBeCloseTo(before * 1.4, 4);
    expect(chesa.panelDamage).toBeCloseTo(385, 4);

    // 与 http://127.0.0.1:8080/weapon/Venari_Prime_Claws/~z4V 完全一致的配卡入口。
    const venari = makeClaw("Venari Prime Claws");
    venari.miniCode = "~z4V";
    expect(venari.stance?.id).toBe("Persistent Posture");
    expect(venari.dmg.find(([type]: [string, number]) => type === "Impact")[1]).toBeCloseTo(22, 4);
    expect(venari.panelDamage).toBeCloseTo(77, 4);

    // 没有基础冲击的利爪同样由姿态补出冲击。
    const adarza = makeClaw("Adarza Claws");
    adarza.stance = findMod("Persistent Posture");
    adarza.calcMods();
    expect(adarza.dmg.find(([type]: [string, number]) => type === "Impact")[1]).toBeCloseTo(36, 4);
    expect(adarza.panelDamage).toBeCloseTo(126, 4);

    // 姿态补出的冲击属于独立伤害，不会被精准调控等物理转换卡吞掉。
    const converted = makeClaw("Venari Prime Claws");
    converted.mods = [findMod("Precision Conditioning")];
    converted.stance = findMod("Persistent Posture");
    converted.calcMods();
    expect(damageTypes(converted)).toContain("Slash");
    expect(damageTypes(converted)).toContain("Impact");
  });
});
