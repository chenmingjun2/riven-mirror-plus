import type { ArcaneEffect, WeaponArcaneData } from "../codex/arcane";

/**
 * 静态配装面板目前实际消费的赋能效果。
 * 不在此表里的 kind 会被 testArcane 当作 0；UI 必须把它标成“未建模”，
 * 避免把“没有算”误显示成“收益为 0”。
 */
const SUPPORTED_GRANTS = new Set([
  "base_damage",
  "final_damage",
  "multishot",
  "crit_damage",
  "base_crit_damage",
  "crit_chance",
  "status_chance",
  "reload_speed",
  "fire_rate",
  "headshot_damage",
  "status_damage",
  "weakpoint_crit_chance",
  "flat_base_damage",
  "melee_range",
  "ammo_efficiency",
]);

const SUPPORTED_EFFECT_KINDS = new Set([
  "buff",
  "reload_speed_bonus",
  "headshot_multiplier_bonus",
  "crit_chance_bonus",
  "added_element",
  "per_status_damage_bonus",
  "heavy_crit_per_input",
  "duplicate_on_base_crit",
  "ammo_efficiency",
  "crit_damage_per_puncture_chance",
  "plated_round",
]);

export type ArcaneModelingStatus = "modeled" | "partial" | "unmodeled";

export interface ArcaneSupport {
  status: ArcaneModelingStatus;
  unsupported: ArcaneEffect[];
  /** 效果公式已实现，但触发/条件依赖本引擎没有建模的场景，需要用户按假设启用。 */
  assumed: boolean;
}

/** 单个 effect 是否由静态面板消费；“buff” 还要核对 grant 是否已映射。 */
export function isArcaneEffectModeled(effect: ArcaneEffect): boolean {
  if (!effect || !SUPPORTED_EFFECT_KINDS.has(effect.kind)) return false;
  if (effect.kind === "buff") return SUPPORTED_GRANTS.has(effect.grants || "");
  return true;
}

/** 触发/条件没有独立上下文，只能依赖“已启用/当前层数”假设的效果。 */
export function isArcaneEffectAssumed(effect: ArcaneEffect): boolean {
  if (!effect || !isArcaneEffectModeled(effect)) return false;
  // Enervate 的 on-hit 层数/重置由 enervate.ts 单独模拟，不是假设常驻。
  if (effect.reset_after_big_crits_rankMax != null || effect.reset_after_big_crits_rank0 != null) return false;
  if (effect.kind === "ammo_efficiency" || effect.kind === "crit_chance_bonus") return !!effect.condition;
  if (effect.kind === "plated_round") return true;
  if (effect.kind === "buff") {
    if (effect.condition) return true;
    return !!effect.trigger && (Number(effect.max_stacks) || 0) <= 1;
  }
  return false;
}

/** 判断一个赋能是否完整/部分/完全未建模，供 UI 展示真实含义。 */
export function getArcaneSupport(data: WeaponArcaneData): ArcaneSupport {
  const effects = data?.effects || [];
  const unsupported = effects.filter(effect => !isArcaneEffectModeled(effect));
  const assumed = effects.some(effect => isArcaneEffectAssumed(effect));
  if (!unsupported.length) return { status: "modeled", unsupported, assumed };
  if (unsupported.length === effects.length) return { status: "unmodeled", unsupported, assumed };
  return { status: "partial", unsupported, assumed };
}
