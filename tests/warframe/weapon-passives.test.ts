import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";
import { WEAPON_PASSIVE_EFFECTS } from "../../src/warframe/codex/weaponpassives.data";

const runtime = await loadRuntime();
const getWeapon = (name: string) => runtime.WeaponDatabase.getWeaponByName(name);
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);
const makeGun = (name: string, fast = false) => new runtime.GunModBuild(getWeapon(name), null, null, fast) as any;
const makeMelee = (name: string, fast = false) => new runtime.MeleeModBuild(getWeapon(name), null, null, fast) as any;
const damageOf = (build: any, type: string) => (build.dmg as [string, number][]).find(([name]) => name === type)?.[1];

describe("武器条件特效", () => {
  test("特效表登记的所有武器都能在武器数据库中找到", () => {
    for (const name of Object.keys(WEAPON_PASSIVE_EFFECTS)) {
      expect(getWeapon(name)).toBeTruthy();
    }
  });

  test("未激活时保持原面板，毒囊双枪不消耗弹药的特效不生效", () => {
    const build = makeGun("Dual Toxocyst");
    expect(build.weaponPassiveEffect?.id).toBe("dualToxocyst");
    expect(build.weaponEffectActive).toBe(false);
    expect(build.effectFireRateMul).toBe(1);
    expect(build.ammoCost).toBeGreaterThan(0);
    expect(damageOf(build, "Toxin")).toBeUndefined();
    expect(Number.isFinite(build.sustainedFireRate)).toBe(true);
  });

  test("毒囊双枪「疯狂」：射速独立乘算、毒素 +100%、无限弹药、后坐力 -75%", () => {
    const build = makeGun("Dual Toxocyst");
    const fireRateBefore = build.fireRate;
    const recoilBefore = build.recoilMul;

    build.weaponEffectActive = true;
    build.calcMods();

    // 射速 +150%，与射速 MOD 乘算而非加算
    expect(build.effectFireRateMul).toBeCloseTo(2.5, 8);
    expect(build.fireRate).toBeCloseTo(fireRateBefore * 2.5, 8);
    expect(build.recoilMul).toBeCloseTo(recoilBefore * 0.25, 8);
    expect(build.ammoCost).toBe(0);
    expect(build.shotsPerMagazine).toBe(Infinity);
    expect(build.sustainedFireRate).toBeCloseTo(build.fireRate, 8);

    // 基础物理伤害 75，毒素 +100% 按基础伤害折算为 75
    expect(damageOf(build, "Toxin")).toBeCloseTo(75, 5);
    expect(build.dmg.reduce((sum: number, [, value]: [string, number]) => sum + value, 0)).toBeCloseTo(150, 5);

    // 与射速 MOD 的乘算关系
    const withMod = makeGun("Dual Toxocyst");
    withMod.mods = [findMod("Gunslinger")];
    const fireRateWithMod = withMod.fireRate;
    withMod.weaponEffectActive = true;
    withMod.calcMods();
    expect(withMod.fireRate).toBeCloseTo(fireRateWithMod * 2.5, 8);

    // 关闭后恢复原状
    build.weaponEffectActive = false;
    build.calcMods();
    expect(build.fireRate).toBeCloseTo(fireRateBefore, 8);
    expect(build.recoilMul).toBeCloseTo(recoilBefore, 8);
    expect(build.ammoCost).toBeGreaterThan(0);
    expect(damageOf(build, "Toxin")).toBeUndefined();
  });

  test("毒囊双枪的毒素与元素 MOD 加算并参与元素合并", () => {
    const build = makeGun("Dual Toxocyst");
    build.mods = [findMod("Heated Charge")];
    expect(damageOf(build, "Heat")).toBeCloseTo(67.5, 5);

    build.weaponEffectActive = true;
    build.calcMods();

    // 火焰 +90% 与毒囊双枪的毒素 +100% 合并为毒气，而非各自独立
    expect(damageOf(build, "Heat")).toBeUndefined();
    expect(damageOf(build, "Toxin")).toBeUndefined();
    expect(damageOf(build, "Gas")).toBeCloseTo(75 * 1.9, 5);
  });

  test("毒囊双枪灵化形态仍可触发疯狂，但无限弹药不作用于灵化弹匣", () => {
    const build = makeGun("Dual Toxocyst");
    const recoilBefore = build.recoilMul;
    build.modeIndex = 1;
    build.calcMods();
    expect(build.isIncarnonForm).toBe(true);

    build.weaponEffectActive = true;
    build.calcMods();
    // 灵化形态基础射速 270/60 = 4.5，疯狂 ×2.5；毒素与后坐力加成同样生效
    expect(build.effectFireRateMul).toBeCloseTo(2.5, 8);
    expect(build.fireRate).toBeCloseTo((270 / 60) * 2.5, 8);
    expect(build.recoilMul).toBeCloseTo(recoilBefore * 0.25, 8);
    expect(damageOf(build, "Toxin")).toBeGreaterThan(0);

    // Wiki：无限弹药不作用于已灵化武器的独立弹匣
    expect(build.infiniteAmmoActive).toBe(false);
    expect(build.ammoCost).toBeGreaterThan(0);
    expect(build.shotsPerMagazine).toBe(270);
  });

  test("实际配卡：火 + 毒囊特效合成毒气，直接提供的腐蚀与磁力保持独立", () => {
    const build = makeGun("Dual Toxocyst");
    build.modeIndex = 1;
    build.miniCode = "AaAc379694AJ929J~acascadia_flare:40~x4j~i1.0-2.0-3.0-4.0~w1";
    expect(build.weaponEffectActive).toBe(true);
    expect(build.mode.name).toBe("Incarnon Form");
    expect(build.dmg.map(([type]: [string, number]) => type)).toEqual(["Gas", "Corrosive", "Magnetic", "Impact", "Puncture", "Slash"]);

    // 瀑流·耀炎的 40 层按当前层数生效；当前武器变成毒气不代表层数被清零（可由其他火焰来源维持）
    const withFlare = build.baseDamageMul;
    const withoutFlare = build.cloneForCalc() as any;
    withoutFlare.arcane = null;
    withoutFlare.arcaneStacks = 0;
    withoutFlare.calcMods();
    expect(withFlare - withoutFlare.baseDamageMul).toBeCloseTo(4.8, 5);

    build.weaponEffectActive = false;
    build.calcMods();
    expect(build.dmg.map(([type]: [string, number]) => type)).toEqual(["Heat", "Corrosive", "Magnetic", "Impact", "Puncture", "Slash"]);
  });

  test("Knell「死亡丧钟」按满 3 层提供暴击倍率、触发几率与无限弹药", () => {
    const build = makeGun("Knell");
    // 该加成由开关控制，不再默认硬编码生效
    const procBefore = build.realProcChance;
    expect(build.procChanceAdd).toBe(0);
    expect(build.ammoCost).toBe(1);
    const critMulBefore = build.critMul;

    build.weaponEffectActive = true;
    build.calcMods();
    expect(build.realProcChance).toBeCloseTo(procBefore + 0.6, 8);
    expect(build.critMul).toBeCloseTo(critMulBefore + 1.5, 8);
    expect(build.ammoCost).toBe(0);
  });

  test("Lesion「感染」：攻速 +15%、毒素 +100% 并作为元素参与合并", () => {
    const build = makeMelee("Lesion");
    const attackSpeedBefore = build.fireRate;
    const procBefore = build.realProcChance;
    expect(damageOf(build, "Toxin")).toBeUndefined();

    build.weaponEffectActive = true;
    build.calcMods();
    expect(build.effectFireRateMul).toBeCloseTo(1.15, 8);
    expect(build.fireRate).toBeCloseTo(attackSpeedBefore * 1.15, 8);
    // 触发几率是 MOD 加成后的固定 +25 个百分点
    expect(build.realProcChance).toBeCloseTo(procBefore + 0.25, 8);
    // 基础总伤 237，毒素 +100% 后按基础伤害折算为 237
    expect(damageOf(build, "Toxin")).toBeCloseTo(237, 5);

    // 攻速加成与攻速 MOD 乘算，而非加算
    const withMod = makeMelee("Lesion");
    withMod.mods = [findMod("Fury")];
    const moddedSpeed = withMod.fireRate;
    withMod.weaponEffectActive = true;
    withMod.calcMods();
    expect(withMod.fireRate).toBeCloseTo(moddedSpeed * 1.15, 8);
  });

  test("Cernos Prime 的爆头增伤是独立乘区，与其他爆头加成乘算", () => {
    const build = makeGun("Cernos Prime");
    expect(build.headShotMul).toBeCloseTo(3, 6);
    build.weaponEffectActive = true;
    build.calcMods();
    expect(build.effectHeadshotMul).toBeCloseTo(1.5, 8);
    expect(build._headShotMulMul).toBeCloseTo(100, 8);
    expect(build.headShotMul).toBeCloseTo(4.5, 6);
    // 模拟其他来源提供 +100% 爆头加成：+50% 应乘在整体上
    build._headShotMulMul = 200;
    expect(build.headShotMul).toBeCloseTo(3 * 2 * 1.5, 6);
  });

  test("Kuva Chakkhurr 的爆头增伤与其他爆头加成加算", () => {
    const build = makeGun("Kuva Chakkhurr");
    build.weaponEffectActive = true;
    build.calcMods();
    expect(build._headShotMulMul).toBeCloseTo(150, 8);
    // 再加上其他来源的 +100% 爆头加成后为 100 + 50 + 100
    build._headShotMulMul = 250;
    expect(build.headShotMul).toBeCloseTo(3 * 2.5, 6);
  });

  test("Pyrana Prime 幻影：弹匣 ×2，射速与射速 MOD 乘算", () => {
    const build = makeGun("Pyrana Prime");
    build.mods = [findMod("Gunslinger")];
    const fireRateBefore = build.fireRate;
    const magazineBefore = build.magazineSize;
    build.weaponEffectActive = true;
    build.calcMods();
    expect(build.effectMagazineMul).toBeCloseTo(2, 8);
    expect(build.magazineSize).toBe(Math.round(magazineBefore * 2));
    expect(build.effectFireRateMul).toBeCloseTo(1.4, 8);
    expect(build.fireRate).toBeCloseTo(fireRateBefore * 1.4, 8);
  });

  test("Dread 的隐藏连击增伤仅普通射击形态生效", () => {
    const build = makeGun("Dread");
    const isIncarnon = (mode: any) => /incarnon|灵化/i.test(`${mode.name || ""} ${mode.locName || ""}`);
    const normalIndex = build.weapon.modes.findIndex((mode: any) => !isIncarnon(mode));
    const incarnonIndex = build.weapon.modes.findIndex((mode: any) => isIncarnon(mode));
    expect(normalIndex).toBeGreaterThanOrEqual(0);
    expect(incarnonIndex).toBeGreaterThanOrEqual(0);

    build.modeIndex = normalIndex;
    build.calcMods();
    const normalOff = build.totalDamage;
    build.weaponEffectActive = true;
    build.calcMods();
    expect(build.totalDamage / normalOff).toBeCloseTo(3, 5);

    build.modeIndex = incarnonIndex;
    build.calcMods();
    const incarnonOn = build.totalDamage;
    build.weaponEffectActive = false;
    build.calcMods();
    expect(incarnonOn).toBeCloseTo(build.totalDamage, 5);
  });

  test("Tonkkatt 的火焰伤害为独立元素，不与其他元素合成", () => {
    const build = makeMelee("Tonkkatt");
    build.mods = [findMod("Infected Clip")];
    build.weaponEffectActive = true;
    build.calcMods();
    expect(damageOf(build, "Toxin")).toBeGreaterThan(0);
    expect(damageOf(build, "Gas")).toBeUndefined();
    // 基础物理伤害 33 + 132 = 165，火焰 +120% 为独立伤害
    expect(damageOf(build, "Heat")).toBeCloseTo(165 * 1.2, 5);
  });

  test("Cobra & Crane 的暴击率与触发几率加成与同类 MOD 加算", () => {
    const build = makeMelee("Cobra & Crane");
    const critBefore = build.critChance;
    const procBefore = build.realProcChance;
    build.weaponEffectActive = true;
    build.calcMods();
    expect(build.critChance).toBeCloseTo(critBefore * 1.6, 8);
    expect(build.realProcChance).toBeCloseTo(procBefore * 1.6, 8);
  });

  test("特效开关随配装分享码保存与恢复", () => {
    const build = makeGun("Dual Toxocyst");
    build.weaponEffectActive = true;
    build.calcMods();
    const code = build.miniCode;
    expect(code.split("~")).toContain("w1");

    const restored = makeGun("Dual Toxocyst");
    restored.miniCode = code;
    expect(restored.weaponEffectActive).toBe(true);
    expect(restored.fireRate).toBeCloseTo(build.fireRate, 8);

    // 旧配装码不含 w1，默认关闭特效
    const legacy = makeGun("Dual Toxocyst");
    legacy.miniCode = "0000000000000000";
    expect(legacy.weaponEffectActive).toBe(false);
  });

  test("无限弹药特效开启后，所有对比基准与持续/爆发数值都不出现 NaN", () => {
    const infiniteWeapons = Object.entries(WEAPON_PASSIVE_EFFECTS)
      .filter(([, effect]) => effect.modifiers.infiniteAmmo)
      .map(([name]) => name);
    expect(infiniteWeapons.length).toBeGreaterThan(0);
    const keys = [
      "sustainedFireRate",
      "sustainedDamage",
      "weakPointSustainedDamage",
      "burstDamage",
      "weakPointBurstDamage",
      "oriSustainedFireRate",
      "oriSustainedDamage",
      "oriWeakPointSustainedDamage",
      "oriBurstDamage",
      "oriWeakPointBurstDamage",
      "compareDamage",
    ];
    for (const name of infiniteWeapons) {
      const build = makeGun(name);
      build.weaponEffectActive = true;
      build.calcMods();
      for (const key of keys) {
        expect(Number.isFinite(build[key]), `${name}.${key} 应为有限数值，实际 ${build[key]}`).toBe(true);
      }
    }
  });
});
