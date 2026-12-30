import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { WarframeBuild } = await import("../../src/warframe/warframebuild");
const { CompanionBuild } = await import("../../src/warframe/companionbuild");

const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);
const getWeapon = (name: string) => runtime.WeaponDatabase.getWeaponByName(name);
const makeGun = (name: string) => {
  const build: any = new runtime.GunModBuild(getWeapon(name), null, null, false);
  build.calcMods();
  return build;
};

describe("Wiki MOD 互斥与兼容规则", () => {
  test("Wiki 的互斥、兼容标签和组合资料已进入 MOD 数据", () => {
    expect(findMod("Barrel Diffusion").incompatible).toContain("Galvanized Diffusion");
    expect(findMod("Galvanized Diffusion").incompatible).toContain("Barrel Diffusion");
    expect(findMod("Burning Claws").incompatible).toContain("Shocking Claws");
    expect(findMod("Shocking Claws").incompatible).toContain("Burning Claws");

    for (const id of ["Semi-Rifle Cannonade", "Semi-Pistol Cannonade", "Semi-Shotgun Cannonade"]) {
      const cannonade = findMod(id);
      expect(cannonade.compatibilityTags).toContain("SEMI_AUTO");
      expect(cannonade.fireRateLock).toBe(true);
    }
    expect(findMod("Semi-Rifle Cannonade").incompatibilityTags).toContain("MODULAR_GUN");
    expect(findMod("Semi-Shotgun Cannonade").incompatibilityTags).toContain("MODULAR_GUN");

    const supplies = findMod("Vigilante Supplies");
    expect(supplies.set).toBe("Vigilante Set");
    expect(supplies.setInfo?.size).toBe(6);
    expect(supplies.setLabel).toBeTruthy();
    expect(supplies.setEffectLabel).toBeTruthy();
    // 私法主武器卡不再把组合效果写死在卡面属性里，避免自动套装结算时重复计算。
    expect(findMod("Vigilante Armaments").props.some(([id]: [string, number]) => id === "ce")).toBe(false);
  });

  test("副武器引擎阻止互斥组合，也支持同槽位直接替换", () => {
    const barrel = findMod("Barrel Diffusion");
    const galvanized = findMod("Galvanized Diffusion");
    const build = makeGun("Lato");

    build.mods = [barrel];
    build.calcMods();
    expect(build.isValidMod(galvanized)).toBe(false);
    expect(build.isValidMod(galvanized, barrel)).toBe(true);
    const replacement = makeGun("Lato");
    replacement.mods = [galvanized];
    replacement.calcMods();
    expect(build.testMod(galvanized, barrel)).toBeCloseTo(replacement.compareDamage / build.compareDamage - 1, 10);

    build.mods = [galvanized];
    expect(build.isValidMod(barrel)).toBe(false);
    expect(build.isValidMod(barrel, galvanized)).toBe(true);
  });

  test("宠物利爪的互斥同样由近战引擎处理", () => {
    const shocking = findMod("Shocking Claws");
    const burning = findMod("Burning Claws");
    const build: any = new runtime.MeleeModBuild(getWeapon("Adarza Claws"), null, null, false);

    build.mods = [shocking];
    expect(build.isValidMod(burning)).toBe(false);
    expect(build.isValidMod(burning, shocking)).toBe(true);
  });

  test("原有近战 P 卡与牺牲卡的互斥也能在同一槽位直接替换", () => {
    const primed = findMod("Primed Pressure Point");
    const sacrificial = findMod("Sacrificial Pressure");
    const build: any = new runtime.MeleeModBuild(getWeapon("Skana"), null, null, false);
    build.mods = [primed];
    expect(build.isValidMod(sacrificial)).toBe(false);
    expect(build.isValidMod(sacrificial, primed)).toBe(true);
  });

  test("战甲与同伴身体 MOD 共用同一套互斥判断", () => {
    const ash = runtime.WarframeDataBase.getWarframeById("Ash");
    const warframe: any = new WarframeBuild(ash);
    warframe.mods = [findMod("Intensify")];
    expect(warframe.isValidMod(findMod("Umbral Intensify"))).toBe(false);

    const companion: any = new CompanionBuild("Adarza Kavat");
    companion.mods = [findMod("Animal Instinct")];
    expect(companion.isValidMod(findMod("Primed Animal Instinct"))).toBe(false);
  });
});

describe("半自动 Cannonade 系列", () => {
  test("按全部攻击模式的半自动扳机判断兼容性，不把爆炸武器排除在外", () => {
    const cannonade = findMod("Semi-Rifle Cannonade");
    expect(makeGun("Latron Prime").isValidMod(cannonade)).toBe(true);
    // Tonkor 是半自动爆炸武器，Wiki 的 Cannonade 规则并不排除它。
    expect(makeGun("Tonkor").isValidMod(cannonade)).toBe(true);
    // 任一模式不是 Semi-Auto（灵化 Held、点射等）都不能装备。
    expect(makeGun("Torid").isValidMod(cannonade)).toBe(false);
    expect(makeGun("Soma Prime").isValidMod(cannonade)).toBe(false);
    expect(makeGun("Phenmor").isValidMod(cannonade)).toBe(false);
    expect(makeGun("Nagantaka Prime").isValidMod(cannonade)).toBe(false);
  });

  test("组合枪的半自动模式也会被 Wiki 的 MODULAR_GUN 标签排除", () => {
    const cannonade = findMod("Semi-Rifle Cannonade");
    const chamber = runtime.KitgunChamberData[1];
    const grip = runtime.KitgunGripData.find((item: any) => item.type === "Primary");
    const weapon: any = new runtime.Kitgun(chamber, grip, runtime.KitgunLoaderData[14]);
    weapon.modes.forEach((mode: any) => (mode.trigger = "Semi-Auto"));
    const build: any = new runtime.KitgunModBuild(weapon, null, null, false);

    expect(weapon.isKitgun).toBe(true);
    expect(weapon.isSemiAuto).toBe(true);
    expect(build.isValidMod(cannonade)).toBe(false);
  });

  test("Cannonade 不屏蔽射速 MOD，但会把最终射速锁定为武器基础值", () => {
    const cannonade = findMod("Semi-Rifle Cannonade");
    const speedTrigger = findMod("Speed Trigger");
    const baseBuild = makeGun("Latron Prime");
    const baseRate = baseBuild.fireRate;

    const withoutCannonade = makeGun("Latron Prime");
    withoutCannonade.mods = [speedTrigger];
    withoutCannonade.calcMods();
    expect(withoutCannonade.fireRate).toBeGreaterThan(baseRate);

    const build = makeGun("Latron Prime");
    build.mods = [cannonade];
    build.calcMods();
    expect(build.fireRate).toBeCloseTo(baseRate, 10);
    expect(build.hasFireRateLock).toBe(true);
    expect(build.isValidMod(speedTrigger)).toBe(true);
    expect(build.testMod(speedTrigger)).toBeCloseTo(0, 10);
    expect(build.compareDamage).toBeGreaterThan(baseBuild.compareDamage);

    build.mods = [cannonade, speedTrigger];
    build.calcMods();
    expect(build.fireRate).toBeCloseTo(baseRate, 10);
  });
});

describe("私法组合效果", () => {
  test("私法补给在 Exilus 槽中计入组合并产生可见收益", () => {
    const armaments = findMod("Vigilante Armaments");
    const supplies = findMod("Vigilante Supplies");
    const build = makeGun("Latron Prime");
    build.mods = [armaments];
    build.calcMods();
    expect(build.getSetCount("Vigilante Set")).toBe(1);
    expect(build.critLevelUpChance).toBeCloseTo(0.05, 10);

    const gain = build.testMod(supplies);
    expect(gain).toBeGreaterThan(0);
    expect(build.testMods([supplies])[0]).toBeCloseTo(gain, 10);

    const withSupplies = build.cloneForCalc();
    withSupplies.exilus = supplies;
    withSupplies.calcMods();
    expect(withSupplies._mods.some((mod: any) => mod?.id === "Vigilante Supplies")).toBe(false);
    expect(withSupplies.getSetCount("Vigilante Set")).toBe(2);
    expect(withSupplies.critLevelUpChance).toBeCloseTo(0.1, 10);
    expect(withSupplies.compareDamage / build.compareDamage - 1).toBeCloseTo(gain, 10);
    // Exilus 槽自身的收益（槽位卡片使用 modValue）。
    expect(withSupplies.modValue("Vigilante Supplies")).toBeCloseTo(gain, 10);
  });

  test("角斗士组合按装备数量自动增加连击暴击率", () => {
    const build: any = new runtime.MeleeModBuild(getWeapon("Skana"), null, null, false);
    build.mods = [findMod("Gladiator Vice")];
    build.calcMods();
    expect(build.getSetCount("Gladiator Set")).toBe(1);
    expect(build.comboCritChanceMul).toBeCloseTo(0.1, 10);

    build.mods = [findMod("Gladiator Vice"), findMod("Gladiator Might")];
    build.calcMods();
    expect(build.getSetCount("Gladiator Set")).toBe(2);
    expect(build.comboCritChanceMul).toBeCloseTo(0.2, 10);
  });
});
