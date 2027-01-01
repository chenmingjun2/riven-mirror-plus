import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";
import { armorDamageMultiplier, armorDamageReduction, viralHealthDamageMultiplier } from "../../src/warframe/engine/mitigation";
import { Enemy, EnemyFaction, FleshType, SimpleDamageModel } from "../../src/warframe/codex/enemy";
import golden from "../fixtures/golden.json";

/**
 * Golden 证据测试。
 *
 * 语料在 tests/fixtures/golden.json：每条记录来源类型（measured / wiki / export / implementation）、
 * 具体来源、边界（不覆盖什么）、显式输入、期望字面量与绝对容差。期望值由来源/公式手算得到，
 * 不允许在测试里用当前实现反推。规则与维护要求见 docs/RULES.md，已知缺口见 docs/UNMODELLED.md。
 */

type GoldenKind = "armor" | "viral" | "gun" | "melee" | "enemyModel" | "enemyShield";

interface GoldenCase {
  id: string;
  title: string;
  sourceType: string;
  source: string[];
  boundary: string;
  kind: GoldenKind;
  input: any;
  expected: any;
  tolerance: number;
}

const runtime = await loadRuntime();
const cases = (golden as any).cases as GoldenCase[];
const KINDS: GoldenKind[] = ["armor", "viral", "gun", "melee", "enemyModel", "enemyShield"];

function getWeapon(name: string) {
  const weapon = runtime.WeaponDatabase.getWeaponByName(name);
  if (!weapon) throw new Error(`golden fixture references unknown weapon: ${name}`);
  return weapon;
}

function findMod(id: string) {
  const mod = runtime.NormalModDatabase.find((m: any) => m.id === id);
  if (!mod) throw new Error(`golden fixture references unknown mod: ${id}`);
  return mod;
}

function expectClose(actual: number, expected: number, tolerance: number, label: string) {
  expect(Number.isFinite(actual), `${label}: 实际值不是有限数 (${actual})`).toBe(true);
  expect(Math.abs(actual - expected), `${label}: 实际 ${actual}，期望 ${expected}，容差 ${tolerance}`).toBeLessThanOrEqual(tolerance);
}

function expectNumberMap(actual: [string, number][], expected: Record<string, number>, tolerance: number, label: string) {
  const map = Object.fromEntries(actual) as Record<string, number>;
  expect(Object.keys(map).sort(), `${label}: 伤害/触发类型集合`).toEqual(Object.keys(expected).sort());
  for (const [key, value] of Object.entries(expected)) expectClose(map[key], value, tolerance, `${label}.${key}`);
}

function expectFields(build: any, expected: Record<string, number>, tolerance: number, label: string) {
  for (const [key, value] of Object.entries(expected)) expectClose(build[key], value, tolerance, `${label}.${key}`);
}

function makeGun(input: any) {
  const build: any = new runtime.GunModBuild(getWeapon(input.weapon), null, input.options ?? null, false);
  build.mods = (input.mods ?? []).map(findMod);
  if (input.arcane) {
    const arcane = runtime.getWeaponArcane(input.arcane);
    if (!arcane) throw new Error(`golden fixture references unknown arcane: ${input.arcane}`);
    build.arcane = arcane;
    build.arcaneStacks = input.arcaneStacks ?? 0;
  }
  if (input.weaponEffectActive != null) build.weaponEffectActive = input.weaponEffectActive;
  if (input.enemyDmgType != null) build.enemyDmgType = input.enemyDmgType;
  build.calcMods();
  return build;
}

function makeMelee(input: any) {
  const build: any = new runtime.MeleeModBuild(getWeapon(input.weapon), null, input.options ?? null, true);
  build.mods = (input.mods ?? []).map(findMod);
  build.calcMods();
  return build;
}

function assertCase(c: GoldenCase) {
  const { input, expected, tolerance } = c;
  switch (c.kind) {
    case "armor": {
      const multiplier = input.armor.map((armor: number) => armorDamageMultiplier(armor));
      const reduction = input.armor.map((armor: number) => armorDamageReduction(armor));
      multiplier.forEach((value: number, index: number) =>
        expectClose(value, expected.multiplier[index], tolerance, `armor[${input.armor[index]}].multiplier`)
      );
      reduction.forEach((value: number, index: number) => expectClose(value, expected.reduction[index], tolerance, `armor[${input.armor[index]}].reduction`));
      return;
    }
    case "viral": {
      input.stacks.forEach((stacks: number, index: number) => {
        expectClose(viralHealthDamageMultiplier(stacks), expected.multiplier[index], tolerance, `viral[${stacks}].multiplier`);
      });
      return;
    }
    case "gun": {
      const build = makeGun(input);
      expectFields(build, expected.fields ?? {}, tolerance, "gun");
      if (expected.damageByType) expectNumberMap(build.dmg, expected.damageByType, tolerance, "dmg");
      if (expected.extraProcChance) expectNumberMap(build.extraProcChance, expected.extraProcChance, tolerance, "extraProcChance");
      return;
    }
    case "melee": {
      const build = makeMelee(input);
      expectFields(build, expected.fields ?? {}, tolerance, "melee");
      return;
    }
    case "enemyModel": {
      const model = new SimpleDamageModel({ id: "golden", faction: EnemyFaction.Tenno, resistence: 0, ignoreProc: 0 } as any, input.armor);
      const damages = input.damages as [string, number][];
      expectNumberMap(model.mapDamage(damages), expected.damage, tolerance, "mapDamage");
      expectNumberMap(model.mapProcDamage(damages), expected.procDamage, tolerance, "mapProcDamage");
      return;
    }
    case "enemyShield": {
      const enemy = new Enemy(
        {
          id: "golden",
          faction: EnemyFaction.Tenno,
          baseLevel: 1,
          baseHealth: input.health,
          baseShield: 0,
          baseArmor: 0,
          fleshType: FleshType.Flesh,
          shieldType: FleshType.Shield,
          armorType: FleshType.FerriteArmor,
          resistence: 0,
          ignoreProc: 0,
          headMul: 3,
        } as any,
        1
      );
      enemy.currentShield = input.shield;
      enemy.applyDmg(input.hits as [string, number][]);
      expectClose(enemy.currentHealth, expected.health, tolerance, "enemy.currentHealth");
      expectClose(enemy.currentShield, expected.shield, tolerance, "enemy.currentShield");
      return;
    }
    default:
      throw new Error(`unsupported golden kind: ${(c as any).kind}`);
  }
}

describe("golden 证据语料", () => {
  for (const c of cases) {
    test(`${c.id} [${c.sourceType}] — ${c.title}`, () => assertCase(c));
  }

  test("fixture 元数据完整、id 唯一、条数在 10–20 之间", () => {
    expect(cases.length).toBeGreaterThanOrEqual(10);
    expect(cases.length).toBeLessThanOrEqual(20);
    const allowed = new Set(["measured", "wiki", "export", "implementation"]);
    const seen = new Set<string>();
    for (const c of cases) {
      expect(c.id.length, "id 不能为空").toBeGreaterThan(0);
      expect(seen.has(c.id), `重复 id: ${c.id}`).toBe(false);
      seen.add(c.id);
      expect(c.title.length, `${c.id}: title`).toBeGreaterThan(0);
      expect(c.boundary.length, `${c.id}: boundary 必须写清不覆盖什么`).toBeGreaterThan(0);
      expect(Array.isArray(c.source) && c.source.length > 0, `${c.id}: 必须给出 source`).toBe(true);
      expect(KINDS.includes(c.kind), `${c.id}: 未知 kind ${c.kind}`).toBe(true);
      expect(
        c.sourceType.split("+").every(part => allowed.has(part)),
        `${c.id}: sourceType 非法 (${c.sourceType})`
      ).toBe(true);
      expect(c.tolerance, `${c.id}: tolerance 必须为正`).toBeGreaterThan(0);
      expect(c.input && typeof c.input === "object", `${c.id}: input`).toBe(true);
      expect(c.expected && typeof c.expected === "object", `${c.id}: expected`).toBe(true);
    }
  });
});
