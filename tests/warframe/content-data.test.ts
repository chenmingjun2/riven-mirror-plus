import fs from "node:fs";
import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

describe("最新内容数据接入", () => {
  test("战甲与 Archwing 使用最新 Wiki 全量数据，包含新战甲和 Prime 变体", () => {
    expect(runtime.WarframeDataBase.Warframes.length).toBeGreaterThanOrEqual(126);
    const ids = runtime.WarframeDataBase.Warframes.map((warframe: any) => warframe.id);
    for (const id of ["Oraxia", "Temple", "Nokko", "Uriel", "Kullervo Prime"]) expect(ids).toContain(id);
    expect(runtime.WarframeDataBase.Warframes.filter((warframe: any) => warframe.tags.includes("Archwing")).length).toBeGreaterThanOrEqual(5);
  });

  test("同伴武器与普通武器变体一起进入武器数据库", () => {
    expect(runtime.WeaponDatabase.weapons.length).toBeGreaterThanOrEqual(740);
    // 早期用于验证 100% 触发几率的测试武器不属于正式武器库。
    expect(runtime.WeaponDatabase.getWeaponByName("Impossible")).toBeUndefined();
    const companionWeapons = runtime.WeaponDatabase.weapons.filter((weapon: any) => weapon.tags.has("Robotic Weapon"));
    expect(companionWeapons.length).toBeGreaterThanOrEqual(21);
    expect(companionWeapons.map((weapon: any) => weapon.name)).toContain("Artax");
    expect(companionWeapons.map((weapon: any) => weapon.name)).toContain("Verglas Prime");
  });

  test("最新同伴名称已同步进简繁中文语言包", () => {
    const zhHans = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hans.json", "utf-8")).messages;
    const zhHant = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hant.json", "utf-8")).messages;
    for (const key of ["laika", "panzerVulpaphyla", "medjayPredasite", "venariPrime", "nautilusPrime"]) {
      expect(zhHans[key]).toBeTruthy();
      expect(zhHant[key]).toBeTruthy();
    }
  });
});
