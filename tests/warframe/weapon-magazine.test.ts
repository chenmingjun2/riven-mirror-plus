import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { WeaponDatabase, GunModBuild, AmpModBuild, Amp } = runtime as any;
const { GunCompareMode, defaultGunCompareMode, resolveGunCompareMode } = await import("../../src/warframe/gunmodbuild");

const getWeapon = (name: string) => WeaponDatabase.getWeaponByName(name);
const makeGun = (weapon: any, modeIndex = 0) => {
  const build = new GunModBuild(weapon, null, { modeIndex }, true);
  build.calcMods();
  return build;
};
const sustainedAvailable = (build: any) => build.hasMagazineCycle;

describe("无弹匣 / 无换弹循环武器的规则", () => {
  test("钩铳没有弹匣与装填，也不把持续伤害作为对比基准", () => {
    const arquebex = getWeapon("Arquebex");
    expect(arquebex.magazine).toBe(0);
    expect(arquebex.reload).toBe(0);
    expect(arquebex.hasMagazine).toBe(false);
    expect(arquebex.hasMagazineCycle).toBe(false);
    expect(arquebex.defaultMode.hasMagazineCycle).toBe(false);

    const build = makeGun(arquebex);
    expect(build.hasMagazine).toBe(false);
    expect(build.hasMagazineCycle).toBe(false);
    expect(build.reloadTime).toBe(0);
    expect(defaultGunCompareMode(arquebex)).toBe(GunCompareMode.BurstDamage);

    // 无装填循环时，持续伤害的数值也不应再受残留装填时间拖累。
    expect(Number.isFinite(build.burstDamage)).toBe(true);
    expect(build.sustainedDamage).toBeCloseTo(build.burstDamage, 8);
    expect(Number.isFinite(build.compareDamage)).toBe(true);

    // 已经处于持续类指标时回退到对应爆发指标。
    expect(resolveGunCompareMode(GunCompareMode.SustainedDamage, sustainedAvailable(build))).toBe(GunCompareMode.BurstDamage);
    expect(resolveGunCompareMode(GunCompareMode.WeakPointSustainedDamage, sustainedAvailable(build))).toBe(GunCompareMode.WeakPointBurstDamage);
  });

  test("其他 0 弹匣枪械（含监察者双枪）同样没有换弹循环", () => {
    for (const name of ["Glory", "Noctua", "Regulators", "Regulators Prime", "Grimoire"]) {
      const weapon = getWeapon(name);
      expect(weapon.magazine, name).toBe(0);
      expect(weapon.reload, name).toBe(0);
      expect(weapon.hasMagazine, name).toBe(false);
      expect(weapon.hasMagazineCycle, name).toBe(false);
      const build = new GunModBuild(weapon, null, null, true);
      expect(build.hasMagazine, name).toBe(false);
      expect(build.hasMagazineCycle, name).toBe(false);
      expect(defaultGunCompareMode(weapon), name).not.toBe(GunCompareMode.SustainedDamage);
    }
  });

  test("无限弹药的显赫枪械（野火充能 / 丽兹）保留弹匣展示，但不进入装填循环", () => {
    for (const [name, magazine] of [
      ["Balefire Charger", 1],
      ["Balefire Charger Prime", 1],
      ["Lizzie", 275],
    ] as const) {
      const weapon = getWeapon(name);
      expect(weapon, name).toBeTruthy();
      expect(weapon.magazine, name).toBe(magazine);
      expect(weapon.reload, name).toBe(0);
      expect(weapon.hasMagazine, name).toBe(true);
      expect(weapon.hasMagazineCycle, name).toBe(false);
      expect(weapon.defaultMode.hasMagazineCycle, name).toBe(false);
      expect(defaultGunCompareMode(weapon), name).toBe(GunCompareMode.BurstDamage);

      for (let index = 0; index < weapon.modes.length; index++) {
        const build = makeGun(weapon, index);
        expect(build.hasMagazine, `${name}#${index}`).toBe(true);
        expect(build.hasMagazineCycle, `${name}#${index}`).toBe(false);
        expect(build.reloadTime, `${name}#${index}`).toBe(0);
        expect(resolveGunCompareMode(GunCompareMode.SustainedDamage, sustainedAvailable(build)), `${name}#${index}`).toBe(GunCompareMode.BurstDamage);
        expect(resolveGunCompareMode(GunCompareMode.WeakPointSustainedDamage, sustainedAvailable(build)), `${name}#${index}`).toBe(
          GunCompareMode.WeakPointBurstDamage
        );
      }
    }
  });

  test("灵化枪械的灵化形态与灵化范围伤害都按无换弹循环处理，普通形态不受影响", () => {
    const braton = getWeapon("Braton");
    const baseMode = makeGun(braton, 0);
    expect(baseMode.isIncarnonForm).toBe(false);
    expect(baseMode.hasMagazineCycle).toBe(true);
    expect(defaultGunCompareMode(braton)).toBe(GunCompareMode.SustainedDamage);

    const incarnon = makeGun(braton, 1);
    expect(incarnon.isIncarnonForm).toBe(true);
    expect(incarnon.hasMagazine).toBe(true);
    expect(incarnon.hasMagazineCycle).toBe(false);
    expect(resolveGunCompareMode(GunCompareMode.SustainedDamage, sustainedAvailable(incarnon))).toBe(GunCompareMode.BurstDamage);

    const incarnonAoe = makeGun(braton, 2);
    expect(incarnonAoe.isIncarnonForm).toBe(true);
    expect(incarnonAoe.isAreaDamageMode).toBe(true);
    expect(incarnonAoe.hasMagazine).toBe(true);
    expect(incarnonAoe.hasMagazineCycle).toBe(false);

    // 覆盖全部灵化枪械的所有灵化形态（含范围 / 爆炸 / 径向等衍生攻击）。
    let incarnonModeCount = 0;
    let incarnonAreaCount = 0;
    for (const weapon of WeaponDatabase.protos.filter((item: any) => item.modes && item.isGun)) {
      weapon.modes.forEach((mode: any, index: number) => {
        if (!/incarnon|灵化/i.test(mode.name || "")) return;
        const build = new GunModBuild(weapon, null, { modeIndex: index }, true);
        const label = `${weapon.name}#${index} ${mode.name}`;
        expect(build.modeIndex, label).toBe(index);
        expect(build.isIncarnonForm, label).toBe(true);
        expect(build.hasMagazine, label).toBe(true);
        expect(build.hasMagazineCycle, label).toBe(false);
        expect(resolveGunCompareMode(GunCompareMode.SustainedDamage, sustainedAvailable(build)), label).toBe(GunCompareMode.BurstDamage);
        expect(resolveGunCompareMode(GunCompareMode.WeakPointSustainedDamage, sustainedAvailable(build)), label).toBe(GunCompareMode.WeakPointBurstDamage);
        incarnonModeCount++;
        if (build.isAreaDamageMode) incarnonAreaCount++;
      });
    }
    expect(incarnonModeCount).toBeGreaterThan(50);
    expect(incarnonAreaCount).toBeGreaterThan(0);
  });

  test("普通有弹匣枪械保留弹匣、装填与持续伤害默认基准", () => {
    for (const name of ["Braton", "Hek", "Lato"]) {
      const weapon = getWeapon(name);
      const build = makeGun(weapon);
      expect(weapon.hasMagazine, name).toBe(true);
      expect(weapon.hasMagazineCycle, name).toBe(true);
      expect(build.hasMagazine, name).toBe(true);
      expect(build.hasMagazineCycle, name).toBe(true);
      expect(weapon.reload, name).toBeGreaterThan(0);
      expect(build.reloadTime, name).toBeGreaterThan(0);
      expect(defaultGunCompareMode(weapon), name).toBe(GunCompareMode.SustainedDamage);
      expect(sustainedAvailable(build), name).toBe(true);
    }
    expect(resolveGunCompareMode(GunCompareMode.SustainedDamage, true)).toBe(GunCompareMode.SustainedDamage);
    expect(resolveGunCompareMode(GunCompareMode.WeakPointSustainedDamage, true)).toBe(GunCompareMode.WeakPointSustainedDamage);
    expect(resolveGunCompareMode(GunCompareMode.BurstDamage, false)).toBe(GunCompareMode.BurstDamage);
  });

  test("增幅器仍按能量容量 / 充能循环展示，不受无换弹循环回退影响", () => {
    for (const url of ["AMP-MOTE", "AMP-SIROCCO"]) {
      const amp = new Amp(url);
      const build = new AmpModBuild(amp, null, null, true);
      build.calcMods();
      expect(amp.hasMagazine, url).toBe(true);
      expect(amp.hasMagazineCycle, url).toBe(true);
      expect(amp.defaultMode.hasMagazine, url).toBe(true);
      expect(amp.defaultMode.hasMagazineCycle, url).toBe(true);
      expect(build.hasMagazine, url).toBe(true);
      expect(build.hasMagazineCycle, url).toBe(true);
      expect(build.reloadTime, url).toBeGreaterThan(0);
      expect(defaultGunCompareMode(amp), url).toBe(GunCompareMode.SustainedDamage);
      expect(sustainedAvailable(build), url).toBe(true);
    }
  });
});
