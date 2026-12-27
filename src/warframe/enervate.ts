/**
 * Secondary Enervate（次要失活）的蒙特卡洛模拟。
 *
 * 每次命中后叠 1 层，每层提供 +10% 的绝对暴击几率；命中时若产生橙色 / 红色
 * 暴击（暴击等级 >= 2），则累计一次 Big Critical Hit，累计 6 次后清零层数。
 * 本次命中的暴击判定使用命中前的层数，命中后才增加 / 重置层数。
 */

const DEFAULT_SAMPLES = 200000;
const cache = new Map<string, number>();

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param baseCritChance 不带该赋能时的最终暴击率（1 = 100%）
 * @param resetAfter 触发多少次 Big Critical Hit 后重置（满级为 6）
 * @param samples 模拟命中次数
 * @returns 平均最终暴击等级（1 = 100% 暴击率），可以直接当作期望暴击率使用
 */
export function simulateEnervateCritChance(baseCritChance: number, resetAfter = 6, samples = DEFAULT_SAMPLES): number {
  const base = Number.isFinite(baseCritChance) ? Math.max(0, baseCritChance) : 0;
  if (!(resetAfter > 0) || samples <= 0) return base;

  const key = `${base.toFixed(6)}|${resetAfter}|${samples}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const rand = mulberry32((Math.floor(base * 1e6) ^ Math.imul(samples, 2654435761) ^ resetAfter) >>> 0);
  let stacks = 0;
  let bigCrits = 0;
  let totalTier = 0;

  for (let i = 0; i < samples; i++) {
    const chance = base + stacks * 0.1;
    const whole = Math.floor(chance);
    // 暴击等级 = floor(C) + 当前小数部分的一次随机判定；>= 2 即橙色 / 红色暴击
    const tier = whole + (rand() < chance - whole ? 1 : 0);
    totalTier += tier;

    if (tier >= 2) {
      bigCrits++;
      if (bigCrits >= resetAfter) {
        stacks = 0;
        bigCrits = 0;
      } else {
        stacks++;
      }
    } else {
      stacks++;
    }
  }

  const result = totalTier / samples;
  if (cache.size > 1000) cache.clear();
  cache.set(key, result);
  return result;
}
