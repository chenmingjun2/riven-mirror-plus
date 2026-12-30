import fs from "node:fs";
import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const companion = await import("../../src/warframe/companionbuild");

const getWeapon = (name: string) => runtime.WeaponDatabase.getWeaponByName(name);

describe("同伴武器与专属利爪", () => {
  test("同伴武器全量进入武器库：机械 / Hound / 野兽利爪", () => {
    const all = runtime.WeaponDatabase.weapons.filter(weapon => weapon.isCompanionWeapon);
    expect(all).toHaveLength(42);
    expect(all.filter(weapon => weapon.tags.has("Robotic Weapon"))).toHaveLength(21);
    expect(all.filter(weapon => weapon.isHoundWeapon)).toHaveLength(4);
    expect(all.filter(weapon => weapon.isBeastClaw)).toHaveLength(17);
    for (const name of ["Artax", "Akaten", "Stena-Zix", "Adarza Claws", "Chesa Claws", "Helminth Claws", "Venari Claws", "Venari Prime Claws"]) {
      expect(getWeapon(name)).toBeTruthy();
    }
  });

  test("野兽 / Hound 同伴关联自己的专属武器，薇娜丽与 Laika 均已接入", () => {
    const all = companion.CompanionDataBase.Companions;
    expect(all.filter((core: any) => core.weapon)).toHaveLength(18);
    expect(companion.CompanionDataBase.getCompanionById("Venari").weapon).toBe("Venari Claws");
    expect(companion.CompanionDataBase.getCompanionById("Venari Prime").weapon).toBe("Venari Prime Claws");
    expect(companion.CompanionDataBase.getCompanionById("Laika").weapon).toBe("Stena-Zix");
    expect(companion.CompanionDataBase.getCompanionById("Crescent Vulpaphyla").weapon).toBe("Crescent Claws");

    const laikaBuild: any = new companion.CompanionBuild("Laika");
    expect(laikaBuild.weapon.name).toBe("Stena-Zix");
    expect(laikaBuild.attackBuild.normalDamage).toBeGreaterThan(0);
    const venariBuild: any = new companion.CompanionBuild("Venari Prime");
    expect(venariBuild.weapon.name).toBe("Venari Prime Claws");
  });

  test("Hound 武器使用近战 MOD 池，利爪使用专属 Claws MOD 池", () => {
    const stena: any = new runtime.MeleeModBuild(getWeapon("Stena-Zix"), null, null, true);
    const stenaIds = stena.avaliableMods.map((mod: any) => mod.id);
    expect(stenaIds).toContain("Pressure Point");
    expect(stenaIds).not.toContain("Maul");
    expect(stenaIds).not.toContain("Fetch");

    const adarza: any = new runtime.MeleeModBuild(getWeapon("Adarza Claws"), null, null, true);
    const adarzaIds = adarza.avaliableMods.map((mod: any) => mod.id);
    expect(adarzaIds).toContain("Maul");
    expect(adarzaIds).toContain("Bite");
    expect(adarzaIds).toContain("Swipe");
    expect(adarzaIds).toContain("Bell Ringer");
    expect(adarzaIds).not.toContain("Pressure Point");
    expect(adarzaIds).not.toContain("Fetch");

    const chesaIds = new runtime.MeleeModBuild(getWeapon("Chesa Claws"), null, null, true).avaliableMods.map((mod: any) => mod.id);
    expect(chesaIds).toContain("Mecha Overdrive");
    expect(chesaIds).not.toContain("Swipe");
    const helminthIds = new runtime.MeleeModBuild(getWeapon("Helminth Claws"), null, null, true).avaliableMods.map((mod: any) => mod.id);
    expect(helminthIds).toContain("Strain Fever");
  });

  test("同伴身体 MOD 与利爪 MOD 分离", () => {
    for (const name of ["Venari", "Adarza Kavat", "Chesa Kubrow", "Helminth Charger", "Panzer Vulpaphyla"]) {
      const build: any = new companion.CompanionBuild(name);
      const ids = build.avaliableMods.map((mod: any) => mod.id);
      expect(ids).toContain("Fetch");
      expect(ids).not.toContain("Maul");
      expect(ids).not.toContain("Bite");
      expect(ids).not.toContain("Swipe");
    }

    const laikaIds = new companion.CompanionBuild("Laika").avaliableMods.map((mod: any) => mod.id);
    expect(laikaIds).toContain("Guardian");
    expect(laikaIds).toContain("Vacuum");
    expect(laikaIds).toContain("Synergized Prospectus");
    expect(laikaIds).toContain("Link Health");
    expect(laikaIds).not.toContain("Fetch");
    expect(laikaIds).not.toContain("Maul");
    expect(laikaIds).not.toContain("Swipe");

  });

  test("官方 MOD 兼容分类覆盖静态旧类型", () => {
    const modType = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id)?.type;
    expect(modType("Maul")).toBe("Claws");
    expect(modType("Bite")).toBe("Claws");
    expect(modType("Swipe")).toBe("Kavat Claws");
    expect(modType("Mecha Overdrive")).toBe("Kubrow Claws");
    expect(modType("Strain Fever")).toBe("Helminth Claws");
    expect(modType("Fetch")).toBe("Beast");
    expect(modType("Volatile Parasite")).toBe("Predasite");
    expect(modType("Martyr Symbiosis")).toBe("Vulpaphyla");
  });

  test("同伴武器不开放 Exilus / 赋能；野兽利爪不出裂罅", () => {
    for (const weapon of runtime.WeaponDatabase.weapons.filter(weapon => weapon.isCompanionWeapon)) {
      expect(weapon.supportsExilus).toBe(false);
      expect(weapon.arcaneSlots).toEqual([]);
    }
    expect(getWeapon("Adarza Claws").supportsRiven).toBe(false);
    expect(getWeapon("Stena-Zix").supportsRiven).toBe(true);
    expect(getWeapon("Artax").supportsRiven).toBe(true);
  });

  test("利爪与 Hound 武器可使用当前配卡引擎计算并自动填充", () => {
    const claw = getWeapon("Adarza Claws");
    const build: any = new runtime.MeleeModBuild(claw, null, null, false);
    expect(claw.isMelee).toBe(true);
    expect(claw.isGun).toBe(false);
    expect(build.maxCost).toBe(70);

    build.mods = [runtime.NormalModDatabase.find((mod: any) => mod.id === "Maul")];
    expect(Number.isFinite(build.normalDamage)).toBe(true);
    expect(build.normalDamage).toBeGreaterThan(0);

    build.fillEmpty(8, 0);
    expect(build.mods.filter(Boolean).length).toBeGreaterThan(0);
    expect(build.mods.filter(Boolean).every((mod: any) => mod.type === "Claws" || mod.type === "Kavat Claws")).toBe(true);
    expect(Number.isFinite(build.compareDamage)).toBe(true);

    const stena: any = new runtime.MeleeModBuild(getWeapon("Stena-Zix"), null, null, false);
    expect(stena.maxCost).toBe(70);
    stena.fillEmpty(8, 0);
    expect(stena.mods.filter(Boolean).length).toBeGreaterThan(0);
    expect(Number.isFinite(stena.compareDamage)).toBe(true);
  });

  test("专属武器中文名已同步到语言包", () => {
    const zhHans = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hans.json", "utf-8")).messages;
    for (const key of ["adarzaClaws", "chesaClaws", "panzerClaws", "helminthClaws", "venariClaws", "venariPrimeClaws", "stenaZix"]) {
      expect(zhHans[key]).toBeTruthy();
    }
  });
});
