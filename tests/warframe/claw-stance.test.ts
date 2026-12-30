import { describe, expect, test } from "bun:test";
import { cloneDeep } from "lodash-es";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);
const makeClaw = (name: string) => new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false) as any;

const beastPostures = ["Assassin Posture", "Balanced Posture", "Elusive Posture", "Frenzied Posture", "Persistent Posture", "Protector Posture"];
const meleeStances = ["Four Riders", "Malicious Raptor", "Vermillion Storm"];

describe("利爪架势 / 姿势卡", () => {
  test("Wiki 的 6 张野兽姿势卡与 3 张 Claw 架势卡进入数据库", () => {
    for (const id of beastPostures) {
      const mod = findMod(id);
      expect(mod).toBeTruthy();
      expect(mod.type).toBe("Claws");
      expect(mod.stance).toBe("beast");
      expect(mod.isStance).toBe(true);
    }
    for (const id of meleeStances) {
      const mod = findMod(id);
      expect(mod).toBeTruthy();
      expect(mod.type).toBe("Claws");
      expect(mod.stance).toBe("melee");
      expect(mod.isStance).toBe(true);
    }
    // 姿势说明中的数值部分会按等级缩放：坚韧姿势满级 +40% 冲击，狂暴姿势满级 +80% 状态持续。
    expect(findMod("Persistent Posture").props.find(([key]: [string, number]) => key === "8")?.[1]).toBeCloseTo(40, 5);
    expect(findMod("Frenzied Posture").props.find(([key]: [string, number]) => key === "3")?.[1]).toBeCloseTo(80, 5);
  });

  test("野兽利爪使用独立的姿势槽，姿势卡不进入普通 MOD 池", () => {
    const build = makeClaw("Adarza Claws");
    const posture = findMod("Persistent Posture");
    build.calcMods();

    expect(build.stanceKind).toBe("beast");
    expect(build.stancePol).toBe("y");
    expect(build.avaliableMods.some((mod: any) => mod.stance)).toBe(false);
    expect(build.isValidStance(posture)).toBe(true);
    expect(build.isValidStance(findMod("Four Riders"))).toBe(false);
    expect(build.isValidMod(posture)).toBe(false);
  });

  test("普通 Claw 近战使用 Claw 架势卡，其它近战不开放该槽", () => {
    const venka = makeClaw("Venka");
    const fourRiders = findMod("Four Riders");
    venka.calcMods();
    expect(venka.stanceKind).toBe("melee");
    expect(venka.stancePol).toBe("r");
    expect(venka.isValidStance(fourRiders)).toBe(true);
    expect(venka.isValidStance(findMod("Persistent Posture"))).toBe(false);

    const skana = makeClaw("Skana");
    skana.calcMods();
    expect(skana.stanceKind).toBeNull();
    expect(skana.isValidStance(fourRiders)).toBe(false);
  });

  test("姿势卡按 Penjaga 极性提供容量，并支持分享码往返", () => {
    const build = makeClaw("Adarza Claws");
    const posture = findMod("Persistent Posture");
    build.mods = [findMod("Maul")];
    build.calcMods();
    const normalCapacity = build.maxCost - build.totalCost;

    build.stance = posture;
    build.calcMods();
    expect(build.getCost(9)).toBe(-10);
    expect(build.maxCost).toBe(70);
    expect(build.maxCost - build.totalCost).toBe(normalCapacity);

    const code = build.miniCode;
    const copy = makeClaw("Adarza Claws");
    copy.miniCode = code;
    copy.calcMods();
    expect(copy.stance?.id).toBe("Persistent Posture");
    expect(copy.stance?.level).toBe(3);
    expect(copy.getCost(9)).toBe(-10);

    // 使用副本降到 0 级，避免修改共享数据库中的姿势卡影响其他测试。
    const levelZeroPosture = cloneDeep(build.stance);
    levelZeroPosture.level = 0;
    build.stance = levelZeroPosture;
    build.calcMods();
    expect(build.getCost(9)).toBe(-4);
    expect(build.maxCost).toBe(64);
  });
});
