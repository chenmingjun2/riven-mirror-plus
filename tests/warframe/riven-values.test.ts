import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

describe("Riven 基础值与槽位倍率", () => {
  test("槽位倍率与当前 Wiki 一致", () => {
    expect(runtime.toUpLevel(2, false)).toBeCloseTo(0.99, 8);
    expect(runtime.toUpLevel(3, false)).toBeCloseTo(0.75, 8);
    expect(runtime.toUpLevel(3, true)).toBeCloseTo(1.2375, 8);
    expect(runtime.toUpLevel(4, true)).toBeCloseTo(0.9375, 8);
    expect(runtime.toNegaUpLevel(2, false)).toBe(1);
    expect(runtime.toNegaUpLevel(3, false)).toBe(1);
    expect(runtime.toNegaUpLevel(3, true)).toBeCloseTo(0.495, 8);
    expect(runtime.toNegaUpLevel(4, true)).toBeCloseTo(0.75, 8);
  });

  test("五类武器的核心基础系数与 Wiki Rank 8 表一致", () => {
    expect(runtime.RivenPropertyValueBaseDataBase.Rifle[0]).toBe(14.9994);
    expect(runtime.RivenPropertyValueBaseDataBase.Shotgun[0]).toBe(9);
    expect(runtime.RivenPropertyValueBaseDataBase.Secondary[0]).toBe(14.9994);
    expect(runtime.RivenPropertyValueBaseDataBase["Arch-Gun"][0]).toBe(9.99);
    expect(runtime.RivenPropertyValueBaseDataBase.Melee[0]).toBe(18);

    expect(runtime.RivenPropertyValueBaseDataBase.Rifle[1]).toBe(11.9997);
    expect(runtime.RivenPropertyValueBaseDataBase.Shotgun[1]).toBe(9);
    expect(runtime.RivenPropertyValueBaseDataBase.Secondary[1]).toBe(9);
    expect(runtime.RivenPropertyValueBaseDataBase["Arch-Gun"][1]).toBe(8.01);
    expect(runtime.RivenPropertyValueBaseDataBase.Melee[1]).toBe(9);

    expect(runtime.RivenPropertyValueBaseDataBase.Rifle.D).toBe(16.49997);
    expect(runtime.RivenPropertyValueBaseDataBase.Shotgun.D).toBe(16.47);
    expect(runtime.RivenPropertyValueBaseDataBase.Secondary.D).toBe(21.96);
    expect(runtime.RivenPropertyValueBaseDataBase["Arch-Gun"].D).toBe(9.99);
    expect(runtime.RivenPropertyValueBaseDataBase.Melee.K).toBe(16.47);

    expect(runtime.RivenPropertyValueBaseDataBase.Rifle.S).toBe(9);
    expect(runtime.RivenPropertyValueBaseDataBase.Shotgun.S).toBe(11.97);
    expect(runtime.RivenPropertyValueBaseDataBase.Secondary.S).toBe(11.97);
    expect(runtime.RivenPropertyValueBaseDataBase["Arch-Gun"].S).toBe(6.03);
  });

  test("Rifle 暴击率 3+1- 使用新倍率后与 Wiki 范围一致", () => {
    const rifleCrit = runtime.RivenDatabase.getPropBaseValue(1.2, "Rifle", "暴击率");
    const value = new runtime.ValuedRivenProperty(runtime.RivenDatabase.getPropByName("暴击率"), 1, rifleCrit, runtime.toUpLevel(4, true));
    expect(value.value).toBeCloseTo(14.9994 * 1.2 * 10 * 0.9375, 8);
    expect(value.range[0]).toBeCloseTo(151.9, 1);
    expect(value.range[1]).toBeCloseTo(185.6, 1);
  });

  test("主武器组合枪的 Riven 基础值仍使用副武器/手枪表", () => {
    const primaryKitgun = new runtime.Kitgun(runtime.KitgunChamberData[0], runtime.KitgunGripData[9], runtime.KitgunLoaderData[14]);
    expect(primaryKitgun.isKitgun).toBe(true);
    expect(primaryKitgun.tags.has("Primary", "Shotgun", "Kitgun")).toBe(true);
    expect(primaryKitgun.rivenBaseType).toBe("Secondary");
    // Catchmoon 主武器 + Brash：手枪伤害系数 21.96，而不是霰弹枪 16.47。
    expect(primaryKitgun.getPropBaseValue("伤害")).toBeCloseTo(21.96 * 1.2 * 10, 8);
    expect(primaryKitgun.getPropBaseValue("暴击率")).toBeCloseTo(14.9994 * 1.2 * 10, 8);
  });
});
