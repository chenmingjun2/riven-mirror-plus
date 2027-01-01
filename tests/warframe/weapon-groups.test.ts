import fs from "node:fs";
import { describe, expect, test } from "bun:test";
import { camelCase } from "lodash-es";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { WeaponDatabase, getWeaponTabWeapons, groupWeaponsByType } = runtime as any;
const zhHans = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hans.json", "utf-8")).messages;

type TabKind = "primary" | "secondary" | "melee" | "archwing" | "companion";

const getWeapon = (name: string) => WeaponDatabase.getWeaponByName(name);
const locName = (weapon: any) => zhHans[camelCase(weapon.name)] || weapon.name;
const tabWeapons = (kind: TabKind) => getWeaponTabWeapons(kind, WeaponDatabase.protos);
const groups = (kind: TabKind) => groupWeaponsByType(kind, tabWeapons(kind));
const names = (kind: TabKind, groupId: string) =>
  groups(kind)
    .find((group: any) => group.id === groupId)
    ?.weapons.map((weapon: any) => weapon.name) || [];
const allNames = (kind: TabKind) => groups(kind).flatMap((group: any) => group.weapons.map((weapon: any) => weapon.name));

describe("武器选择页的类型分组", () => {
  test("普通页签与同伴页签之间没有重复武器", () => {
    const seen = new Map<string, string[]>();
    for (const kind of ["primary", "secondary", "melee", "archwing", "companion"] as const) {
      for (const weapon of tabWeapons(kind) as any[]) {
        seen.set(weapon.name, [...(seen.get(weapon.name) || []), kind]);
      }
    }
    expect([...seen.entries()].filter(([, kinds]) => kinds.length > 1)).toEqual([]);
  });

  test("每个页签里的中文词条不重复", () => {
    for (const kind of ["primary", "secondary", "melee", "archwing", "companion"] as const) {
      const labels = tabWeapons(kind).map((weapon: any) => locName(weapon));
      expect(new Set(labels).size, kind).toBe(labels.length);
    }
  });

  test("组件枪条目不再混入主武器和手枪", () => {
    const primaryNames = allNames("primary");
    const secondaryNames = allNames("secondary");
    for (const chamber of ["Catchmoon", "Gaze", "Rattleguts", "Sporelacer", "Tombfinger", "Vermisplicer"]) {
      expect(primaryNames).not.toContain(`${chamber} (Primary)`);
      expect(secondaryNames).not.toContain(`${chamber} (Secondary)`);
    }
    // Vinquibus 是刺刀（主武器/近战双形态），不是组件枪，应保留。
    expect(primaryNames).toContain("Vinquibus (Primary)");
    expect(allNames("melee")).toContain("Vinquibus (Melee)");
  });

  test("同家族武器合并为基础条目 + 变体，土石坍方不再重复", () => {
    const expectedVariants: [string, string[]][] = [
      ["Exalted Blade", ["Exalted Blade", "Exalted Prime Blade", "Exalted Umbra Blade"]],
      ["Valkyr Talons", ["Valkyr Talons", "Valkyr Prime Talons"]],
      ["Garuda Talons", ["Garuda Talons", "Garuda Prime Talons"]],
      ["Venari Claws", ["Venari Claws", "Venari Prime Claws"]],
      ["Braton", ["Braton", "Braton Prime", "Braton Vandal", "Mk1-Braton"]],
      ["Flux Rifle", ["Flux Rifle", "Tenet Flux Rifle"]],
      ["Mire", ["Mire", "Coda Mire"]],
    ];
    for (const [baseName, variants] of expectedVariants) {
      expect(
        getWeapon(baseName).variants.map((variant: any) => variant.name),
        baseName
      ).toEqual(variants);
    }

    const mergedNames = [
      "Exalted Prime Blade",
      "Exalted Umbra Blade",
      "Valkyr Prime Talons",
      "Garuda Prime Talons",
      "Venari Prime Claws",
      "Mk1-Braton",
      "Tenet Flux Rifle",
      "Coda Mire",
    ];
    for (const name of mergedNames) {
      const variant = getWeapon(name);
      expect(variant, name).toBeTruthy();
      expect(variant.base, name).toBeTruthy();
      expect(WeaponDatabase.protos, name).not.toContain(variant);
    }

    expect(allNames("melee")).not.toContain("Landslide");
    expect(allNames("melee")).toContain("Landslide Fists");
    expect(getWeapon("Landslide Fists").variants.map((variant: any) => variant.name)).toEqual(["Landslide Fists", "Landslide Fists Prime"]);
    expect(getWeapon("Exalted Prime Blade").base).toBe("Exalted Blade");
    expect(allNames("melee")).not.toContain("Exalted Prime Blade");
    expect(allNames("melee")).not.toContain("Exalted Umbra Blade");
    expect(allNames("melee")).not.toContain("Valkyr Prime Talons");
    expect(allNames("melee")).not.toContain("Garuda Prime Talons");
    expect(allNames("primary")).not.toContain("Mk1-Braton");
    expect(allNames("primary")).not.toContain("Tenet Flux Rifle");
    expect(allNames("melee")).not.toContain("Coda Mire");
  });

  test("同伴武器不再出现在普通页签，阿卡腾只归入同伴武器", () => {
    const companionNames = new Set(tabWeapons("companion").map((weapon: any) => weapon.name));
    for (const kind of ["primary", "secondary", "melee", "archwing"] as const) {
      expect(tabWeapons(kind).some((weapon: any) => weapon.isCompanionWeapon)).toBe(false);
      expect(tabWeapons(kind).some((weapon: any) => companionNames.has(weapon.name))).toBe(false);
    }
    expect(allNames("melee")).not.toContain("Akaten");
    expect(names("companion", "other")).toContain("Akaten");
    expect(names("companion", "claws")).toContain("Adarza Claws");
  });

  test("主武器按灵化、显赫、爆炸类、步枪、霰弹枪分组，灵化优先且不重复", () => {
    expect(groups("primary").map((group: any) => group.id)).toEqual(["incarnon", "exalted", "explosive", "rifle", "shotgun"]);

    expect(names("primary", "incarnon")).toContain("Braton");
    expect(names("primary", "incarnon")).toContain("Torid");
    expect(names("primary", "incarnon")).toContain("Boar");
    expect(names("primary", "rifle")).not.toContain("Braton");

    expect(names("primary", "exalted")).toContain("Artemis Bow");
    expect(names("primary", "explosive")).not.toContain("Artemis Bow");
    expect(names("primary", "explosive")).toContain("Ogris");
    expect(names("primary", "explosive")).toContain("Acceltra");
    expect(names("primary", "explosive")).not.toContain("Torid");
    expect(names("primary", "rifle")).toContain("Baza");
    expect(names("primary", "shotgun")).toContain("Hek");
    expect(names("primary", "shotgun")).not.toContain("Boar");

    const all = allNames("primary");
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(tabWeapons("primary").length);
  });

  test("副武器按灵化、显赫、爆炸类、手枪分组", () => {
    expect(groups("secondary").map((group: any) => group.id)).toEqual(["incarnon", "exalted", "explosive", "pistol"]);

    expect(names("secondary", "incarnon")).toContain("Lex");
    expect(names("secondary", "incarnon")).toContain("Angstrum");
    expect(names("secondary", "exalted")).toContain("Dex Pixia");
    expect(names("secondary", "exalted")).toContain("Balefire Charger");
    expect(names("secondary", "pistol")).not.toContain("Dex Pixia");
    expect(names("secondary", "explosive")).not.toContain("Balefire Charger");
    expect(names("secondary", "explosive")).toContain("Epitaph");
    expect(names("secondary", "explosive")).not.toContain("Angstrum");
    expect(names("secondary", "pistol")).toContain("Viper");
    expect(names("secondary", "pistol")).not.toContain("Epitaph");

    const all = allNames("secondary");
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(tabWeapons("secondary").length);
  });

  test("近战按灵化、显赫与 Wiki 类型分组", () => {
    const ids = groups("melee").map((group: any) => group.id);
    for (const id of ["incarnon", "exalted", "sword", "nikana", "claws", "heavyScythe", "assaultSaw", "bayonet", "dualNikanas", "other"]) {
      expect(ids).toContain(id);
    }

    expect(names("melee", "incarnon")).toContain("Ack & Brunt");
    expect(names("melee", "sword")).not.toContain("Skana");
    expect(names("melee", "exalted")).toContain("Exalted Blade");
    expect(names("melee", "nikana")).toContain("Nikana");
    expect(names("melee", "claws")).toContain("Venka");
    expect(names("melee", "other")).toContain("Arcata");

    const all = allNames("melee");
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(tabWeapons("melee").length);
  });

  test("同伴武器按利爪类与其他分组，Archwing 按显赫、空战枪械与空战近战分组", () => {
    expect(groups("companion").map((group: any) => group.id)).toEqual(["claws", "other"]);
    expect(names("companion", "other")).toContain("Akaten");
    expect(names("companion", "other")).toContain("Artax");

    expect(groups("archwing").map((group: any) => group.id)).toEqual(["exalted", "archGun", "archMelee"]);
    expect(names("archwing", "exalted")).toContain("Arquebex");
    expect(names("archwing", "exalted")).toContain("Ironbride");
    expect(names("archwing", "archGun")).not.toContain("Arquebex");
    expect(names("archwing", "archMelee")).not.toContain("Ironbride");
    expect(names("archwing", "archGun")).toContain("Imperator");
    expect(names("archwing", "archMelee")).toContain("Centaur");
  });

  test("同伴武器使用基础条目，Prime/Prisma 放入变体弹窗", () => {
    const companion = allNames("companion");
    for (const name of ["Deth Machine Rifle Prime", "Venari Prime Claws", "Burst Laser Prime", "Prisma Burst Laser"]) {
      expect(companion).not.toContain(name);
    }
    expect(companion).toContain("Deth Machine Rifle");
    expect(companion).toContain("Venari Claws");
    expect(companion).toContain("Burst Laser");
    expect(getWeapon("Deth Machine Rifle").variants.map((variant: any) => variant.name)).toEqual(["Deth Machine Rifle", "Deth Machine Rifle Prime"]);
    expect(getWeapon("Venari Claws").variants.map((variant: any) => variant.name)).toEqual(["Venari Claws", "Venari Prime Claws"]);
  });

  test("显赫/技能武器不支持裂罅 MOD", () => {
    for (const name of ["Exalted Blade", "Artemis Bow", "Dex Pixia", "Whipclaw", "Arquebex", "Ironbride"]) {
      expect(getWeapon(name).supportsRiven).toBe(false);
    }
    expect(getWeapon("Braton").supportsRiven).toBe(true);
    expect(getWeapon("Nikana").supportsRiven).toBe(true);
    expect(getWeapon("Arquebex").isExalted).toBe(true);
    expect(getWeapon("Ironbride").isExalted).toBe(true);

    const rivenable = WeaponDatabase.protos.filter((weapon: any) => weapon.supportsRiven && weapon.disposition > 0);
    expect(rivenable.some((weapon: any) => weapon.isExalted || weapon.isVirtual)).toBe(false);
  });
});
