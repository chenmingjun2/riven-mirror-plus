import { artifactEffectCount, type AmpEffectStat, type ArtifactModData, type ArtifactModEffect } from "../codex/artifact";

/** 条件效果策略：不使用触发、按卡片当前配置、或取满层上限的乐观假设。 */
export type ConditionalEffectPolicy = "untriggered" | "configured" | "assumed_max";

export interface ResolvedAmpEffect {
  modId: string;
  stat: AmpEffectStat;
  operation: "relative" | "multiply";
  value: number;
  perCount: number;
  trigger?: string;
}

export interface AmpEffectResolution {
  relative: Partial<Record<AmpEffectStat, number>>;
  multiply: Partial<Record<AmpEffectStat, number>>;
  contributions: ResolvedAmpEffect[];
}

export const AmpStatLabel: Record<AmpEffectStat, { zh: string; en: string }> = {
  ampBaseDamage: { zh: "增幅器伤害", en: "Amp Damage" },
  ampStatusChance: { zh: "增幅器触发几率", en: "Amp Status Chance" },
  ampStatusDamage: { zh: "触发伤害", en: "Status Damage" },
  ampMultishot: { zh: "增幅器多重射击", en: "Amp Multishot" },
  ampFireRate: { zh: "增幅器射速", en: "Amp Fire Rate" },
  ampAmmoEfficiency: { zh: "增幅器弹药效率", en: "Amp Ammo Efficiency" },
  ampCritChance: { zh: "增幅器暴击几率", en: "Amp Crit Chance" },
  ampCritDamage: { zh: "暴击伤害", en: "Critical Damage" },
  ampMaxEnergy: { zh: "增幅器最大能量", en: "Amp Maximum Energy" },
  ampEnergyRegen: { zh: "能量恢复速率", en: "Amp Energy Regen Rate" },
  ampChargeDelay: { zh: "充能延迟", en: "Amp Charge Delay" },
  ampFinalMultiplier: { zh: "独立伤害倍率", en: "Independent Damage Multiplier" },
};

/**
 * 把类型化文物效果折叠成可应用的数值。
 * 文物 Mod 没有可逐张设置的触发开关：带 trigger 的效果只在 assumed_max 下作为静态上限计入。
 */
export function resolveArtifactEffects(equipped: (ArtifactModData | null)[], policy: ConditionalEffectPolicy): AmpEffectResolution {
  const result: AmpEffectResolution = { relative: {}, multiply: {}, contributions: [] };
  for (const mod of equipped) {
    if (!mod) continue;
    for (const effect of mod.effects || []) {
      if (!effectApplies(effect, policy)) continue;
      const perCount = effect.per ? artifactEffectCount(mod, effect, equipped) : 1;
      if (perCount <= 0) continue;
      if (effect.operation === "multiply") {
        result.multiply[effect.stat] = (result.multiply[effect.stat] || 1) * Math.pow(effect.value, perCount);
      } else {
        result.relative[effect.stat] = (result.relative[effect.stat] || 0) + effect.value * perCount;
      }
      result.contributions.push({ modId: mod.id, stat: effect.stat, operation: effect.operation, value: effect.value, perCount, trigger: effect.trigger });
    }
  }
  return result;
}

export function effectApplies(effect: ArtifactModEffect, policy: ConditionalEffectPolicy): boolean {
  return !effect.trigger || policy === "assumed_max";
}
