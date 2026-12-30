import fs from "node:fs";
import { describe, expect, test } from "bun:test";
import { camelCase } from "lodash-es";
import { loadRuntime } from "../helpers/load-codex";
import { i18n } from "../../src/i18n";

const runtime = await loadRuntime();
const zhHans = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hans.json", "utf-8"));
const zhHant = JSON.parse(fs.readFileSync("src/i18n/lang/zh-Hant.json", "utf-8"));

describe("MOD i18n", () => {
  test("全部 MOD 名称在简繁中文语言包中都有译文", () => {
    for (const mod of runtime.NormalModDatabase) {
      const key = camelCase(mod.id);
      for (const lang of [zhHans, zhHant]) {
        const value = lang.messages[key];
        expect(value, `${lang.zh} 缺少 ${mod.id} (${key})`).toBeTruthy();
        expect(/[\u3400-\u9fff]/.test(value), `${lang.zh} ${mod.id} 仍为英文`).toBe(true);
      }
    }
  });

  test("繁体中文 MOD 名称不再混入简体字", () => {
    expect(zhHant.messages.acidShells).toBe("酸性彈藥");
    expect(zhHant.messages.motusSetup).toBe("躍動設局");
    expect(zhHant.messages.bioticRounds).toBe("生化彈藥");
    expect(zhHant.messages.vigilanteSupplies).toBe("私法補給");
    expect(zhHant.messages.guidedOrdnance).toBe("制導彈藥");
  });

  test("全部 MOD 套装的名称与组合效果在简繁中文语言包中都有译文", () => {
    for (const setId of Object.keys(runtime.NormalModSetDatabase)) {
      const key = camelCase(setId.replace(/ Set$/, ""));
      for (const lang of [zhHans, zhHant]) {
        for (const block of ["setLabels", "setEffects"]) {
          const value = (lang.modselector as any)?.[block]?.[key];
          expect(value, `${lang.zh} 缺少套装 ${setId} 的 ${block}`).toBeTruthy();
          expect(/[\u3400-\u9fff]/.test(value), `${lang.zh} 套装 ${setId} 的 ${block} 仍为英文`).toBe(true);
        }
      }
    }
  });

  test("利爪架势/转换卡和半自动 Cannonade 的卡面说明已有中文 i18n", () => {
    const keys = [
      "fastStrikesPowerfulSlams",
      "puncturingStrikesAndQuickSlashes",
      "kicksWovenBetweenSpinningSlashes",
      "theCompanionWillPrioritizeEximusAndOtherHighRankingEnemies300OverguardDamage",
      "theCompanionActsFreelyAsTheySeeFitStaggersEnemiesWithin2MWhileMoving",
      "theCompanionWillAvoidAttacking",
      "theCompanionPrefersToChangeItsTargetAfterEachAttack",
      "theCompanionWillPickATargetAndThenAttackItRelentlessly",
      "theCompanionWillPrioritizeAttackingEnemiesWithin15MOfTheWarframeAttacksInflict4PunctureStatusEffects",
      "convertsAllElementalDamageFromTheseClawsToHeatDamage",
      "convertsAllElementalDamageFromTheseClawsToColdDamage",
      "convertsAllElementalDamageFromTheseClawsToToxinDamage",
      "convertsAllElementalDamageFromTheseClawsToElectricityDamage",
      "convertAllBasePhysicalDamageToImpactDamage",
      "convertAllBasePhysicalDamageToPunctureDamage",
      "convertAllBasePhysicalDamageToSlashDamage",
      "onlyCompatibleWithSemiAutoTriggerFireRateCannotBeModified",
    ];
    for (const key of keys) {
      for (const lang of [zhHans, zhHant]) {
        expect(lang.prop.fullName[key], `${lang.zh} fullName 缺少 ${key}`).toBeTruthy();
        expect(lang.prop.shortName[key], `${lang.zh} shortName 缺少 ${key}`).toBeTruthy();
      }
    }
  });

  test("全部 MOD 的可见属性全名与简称在简繁中文语言包中都有译文", () => {
    for (const mod of runtime.NormalModDatabase) {
      for (const [id] of mod.props) {
        if (typeof id !== "string" || !/[A-Za-z0-9]/.test(id)) continue;
        const vp = runtime.ValuedProperty.parse([id, 0]);
        if (vp instanceof runtime.ValuedProperty) {
          for (const lang of [zhHans, zhHant]) {
            expect(lang.prop.fullName[vp.prop.id], `${lang.zh} ${mod.id} 的 ${vp.prop.id} 缺少全名`).toBeTruthy();
            expect(lang.prop.shortName[vp.prop.id], `${lang.zh} ${mod.id} 的 ${vp.prop.id} 缺少简称`).toBeTruthy();
          }
          continue;
        }
        if (/ Augment$/.test(id)) {
          const key = camelCase(id.slice(0, -8));
          for (const lang of [zhHans, zhHant]) {
            expect(lang.skill[key] || lang.messages[key], `${lang.zh} ${mod.id} 缺少技能名 ${key}`).toBeTruthy();
          }
          continue;
        }
        const key = camelCase(id);
        for (const lang of [zhHans, zhHant]) {
          expect(lang.prop.fullName[key], `${lang.zh} ${mod.id} 的 ${id} 缺少全名`).toBeTruthy();
          expect(lang.prop.shortName[key], `${lang.zh} ${mod.id} 的 ${id} 缺少简称`).toBeTruthy();
        }
      }
    }
  });

  test("以正负号开头的纯文本属性不会被误套队友或同伴加成", () => {
    const key = camelCase("+300% damage if no enemies are within 10m.");
    const lookup = (path: string) =>
      path.split(".").reduce((obj: any, segment) => (obj == null ? undefined : obj[segment]), zhHans as any);
    const fakeI18n: any = {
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
    const proxy = i18n as any;
    const previous = proxy._i18n;
    proxy._i18n = fakeI18n;
    try {
      const text = runtime.ValuedProperty.parse(["+300% damage if no enemies are within 10m.", NaN]);
      expect(text.fullString).toBe(zhHans.prop.fullName[key]);
      expect(text.fullString.startsWith("队友")).toBe(false);

      // 已识别的 +N 仍应保留“队友加成”语义。
      const teamProp = runtime.ValuedProperty.parse(["+N", 2]);
      expect(teamProp.fullString).toContain("队友");
    } finally {
      proxy._i18n = previous;
    }
  });
});
