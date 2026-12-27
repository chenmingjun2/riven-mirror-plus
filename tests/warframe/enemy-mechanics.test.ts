import { describe, expect, test } from "bun:test";
import { DamageType, Enemy, EnemyFaction, FleshType, SimpleDamageModel } from "../../src/warframe/codex/enemy";

function enemy(options: { health?: number; shield?: number; armor?: number; resistence?: number } = {}) {
  const e = new Enemy(
    {
      id: "test",
      faction: EnemyFaction.Tenno,
      baseLevel: 1,
      baseHealth: options.health ?? 1000,
      baseShield: 0,
      baseArmor: options.armor ?? 0,
      fleshType: FleshType.Flesh,
      shieldType: FleshType.Shield,
      armorType: FleshType.FerriteArmor,
      resistence: options.resistence ?? 0,
      ignoreProc: 0,
      headMul: 3,
    },
    1
  );
  if (options.shield != null) e.currentShield = options.shield;
  return e;
}

describe("目标伤害结算", () => {
  test("切割异常无视护甲，而普通切割直伤不无视", () => {
    const model = new SimpleDamageModel({ id: "test", faction: EnemyFaction.Tenno, resistence: 0, ignoreProc: 0 }, 300);
    expect(model.mapDamage([[DamageType.Slash, 100]])[0][1]).toBeCloseTo(70, 10);
    expect(model.mapProcDamage([[DamageType.Slash, 100]])[0][1]).toBeCloseTo(100, 10);
  });

  test("护盾溢出只让真正击破护盾的剩余伤害进入生命池", () => {
    const e = enemy({ shield: 100 });
    // 100 毒素已经绕过护盾进入生命池；剩余 50 冲击才造成护盾溢出。
    e.applyDmg([
      [DamageType.Toxin, 30],
      [DamageType.Impact, 150],
    ]);
    expect(e.currentShield).toBe(0);
    expect(e.currentHealth).toBeCloseTo(920, 10);
  });

  test("DoT 的即时跳和后续跳使用同一份已加成伤害", () => {
    const e = enemy();
    e.applyDoTDmg([["Toxin", 10]], 1, 2);
    expect(e.currentHealth).toBeCloseTo(980, 10);
    e.nextSecond();
    expect(e.currentHealth).toBeCloseTo(960, 10);
  });

  test("病毒期望层数能超过一层，并按 10 层上限增伤", () => {
    const e = enemy();
    e.currentProcs.Viral = 10;
    e.applyHit(
      [[DamageType.True, 100]],
      [],
      [],
      1,
      1,
      0,
      300,
      1,
      1
    );
    // 100 直伤 × 10 层病毒 4.25。
    expect(e.currentHealth).toBeCloseTo(1000 - 425, 8);
  });
});
