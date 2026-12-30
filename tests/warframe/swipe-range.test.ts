import fs from "node:fs";
import { describe, expect, test } from "bun:test";
import { cloneDeep } from "lodash-es";
import { i18n } from "../../src/i18n";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);
const makeClaw = (name: string) => new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false) as any;
const zhHans = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hans.json", "utf-8"));

function installFakeI18n(lang: any) {
  const lookup = (path: string) => path.split(".").reduce((obj: any, segment) => (obj == null ? undefined : obj[segment]), lang);
  const proxy = i18n as any;
  const previous = proxy._i18n;
  proxy._i18n = {
    locale: "zh-Hans",
    te: (path: string) => lookup(path) !== undefined,
    t: (path: string, args?: any) => {
      const value = lookup(path);
      if (typeof value !== "string") return path;
      let list = args == null ? [] : Array.isArray(args) ? args : [args];
      if (list.length === 1 && Array.isArray(list[0])) list = list[0];
      return value.replace(/\{(\d+)\}/g, (_: string, index: string) => String(list[Number(index)] ?? `{${index}}`));
    },
  };
  return () => {
    proxy._i18n = previous;
  };
}

describe("野兽利爪攻击范围与挥击", () => {
  test("野兽利爪的基础攻击范围为 2 米", () => {
    for (const name of ["Adarza Claws", "Chesa Claws", "Helminth Claws", "Panzer Claws", "Venari Claws", "Venari Prime Claws"]) {
      expect(makeClaw(name).originalRange, name).toBe(2);
    }
  });

  test("挥击按等级提供 +0.5/1/1.5/2 米攻击范围", () => {
    for (const [level, enemies, range] of [
      [0, 1, 0.5],
      [1, 2, 1],
      [2, 3, 1.5],
      [3, 4, 2],
    ]) {
      const swipe = cloneDeep(findMod("Swipe"));
      swipe.level = level;
      const build = makeClaw("Venari Prime Claws");
      build.mods = [swipe];
      build.calcMods();
      expect(build.originalRange).toBe(2);
      expect(build.range).toBeCloseTo(2 + range, 4);
      expect(swipe.props.find(([key]: [string, number]) => key === "swp")?.[1]).toBeCloseTo(enemies, 4);
    }
  });

  test("挥击卡面文字随等级显示正确的额外敌人与攻击距离", () => {
    const restore = installFakeI18n(zhHans);
    try {
      const swipe = cloneDeep(findMod("Swipe"));
      for (const [level, text] of [
        [0, "攻击 1 额外敌人，并增加 0.5 米攻击距离。"],
        [1, "攻击 2 额外敌人，并增加 1 米攻击距离。"],
        [2, "攻击 3 额外敌人，并增加 1.5 米攻击距离。"],
        [3, "攻击 4 额外敌人，并增加 2 米攻击距离。"],
      ]) {
        swipe.level = level;
        expect(swipe.vProps[0].fullName).toBe(text);
        expect(swipe.vProps[0].shortName).toBe(text);
      }
    } finally {
      restore();
    }
  });
});
