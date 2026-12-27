/**
 * 与游戏数据、Vue 状态无关的轻量级配卡搜索。
 *
 * 这里只处理“候选物品 + 分数函数”，不模拟战斗，也不依赖 NormalMod/ModBuild。
 * 调用方负责过滤不兼容组合、按完整语义缓存评分，以及决定哪些起点可以移动。
 */

export interface OptimizeLoadoutOptions<T> {
  /** 起始配卡。前 lockedCount 项视为用户已有配卡，不会被替换或删除。 */
  initial: T[];
  candidates: T[];
  maxSlots: number;
  lockedCount?: number;
  keyOf: (item: T) => string;
  /** 返回该完整有序配卡的评分；不合法的组合应返回 -Infinity。 */
  score: (items: T[]) => number;
  /** 评分相同时用于打破平局的额外信息；越大越好。 */
  tieOf?: (items: T[]) => number;
  /** 是否允许把 candidate 放进当前 state。调用方可以检查互斥、紫卡词条上限等。 */
  canUse?: (state: T[], candidate: T) => boolean;
  /** 返回同集合的不同元素顺序（第一项必须是原顺序），只排列允许移动的卡。 */
  orderVariants?: (items: T[], lockedCount: number) => T[][];
  /** 空配卡时是否把每张候选单独作为一个起点；默认开启。调用方已有自己的多起点时可关闭。 */
  candidateSeeds?: boolean;
  maxPasses?: number;
  maxEvaluations?: number;
}

export interface OptimizeLoadoutResult<T> {
  items: T[];
  score: number;
  evaluations: number;
  improved: boolean;
}

function sameKeys<T>(a: T[], b: T[], keyOf: (item: T) => string): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (keyOf(a[i]) !== keyOf(b[i])) return false;
  return true;
}

function stateKey<T>(items: T[], keyOf: (item: T) => string): string {
  return items.map(keyOf).join("\u001f");
}

/**
 * 从一个起点完成“贪心填满 → 替换/删除/补位/重排，直到不再改进”。
 *
 * 接受任何严格改进，而不只接受每轮最大的那一步；评分相同则按 tieOf 和字典序保持稳定。
 * 有评估预算时预算耗尽会返回目前找到的最佳解，调用方应把结果视为局部最优。
 */
export function optimizeLoadout<T>(options: OptimizeLoadoutOptions<T>): OptimizeLoadoutResult<T> {
  const { initial, candidates, maxSlots, keyOf, score, tieOf } = options;
  const lockedCount = Math.min(options.lockedCount ?? 0, initial.length);
  const maxPasses = options.maxPasses ?? 16;
  const maxEvaluations = options.maxEvaluations ?? 20000;
  const canUse = options.canUse ?? (() => true);
  const orderVariants = options.orderVariants ?? ((items: T[]) => [items]);

  let evaluations = 0;
  const values = new Map<string, number>();
  const evaluate = (items: T[]): number => {
    const key = stateKey(items, keyOf);
    const cached = values.get(key);
    if (cached !== undefined) return cached;
    if (evaluations >= maxEvaluations) return -Infinity;
    evaluations++;
    const raw = score(items);
    const value = typeof raw === "number" && !Number.isNaN(raw) ? raw : -Infinity;
    values.set(key, value);
    return value;
  };
  const tie = (items: T[]) => (tieOf ? tieOf(items) : 0);
  const isBetter = (a: T[], aScore: number, b: T[], bScore: number) => {
    const eps = 1e-10 * Math.max(1, Math.abs(aScore), Math.abs(bScore));
    if (aScore > bScore + eps) return true;
    if (aScore < bScore - eps) return false;
    return tie(a) > tie(b);
  };

  const considerOrder = (items: T[]): { items: T[]; score: number } => {
    let bestItems = items;
    let bestScore = evaluate(items);
    const variants = orderVariants(items, lockedCount) || [];
    for (const variant of variants) {
      if (sameKeys(variant, bestItems, keyOf)) continue;
      const value = evaluate(variant);
      if (isBetter(variant, value, bestItems, bestScore)) {
        bestItems = variant;
        bestScore = value;
      }
    }
    return { items: bestItems, score: bestScore };
  };

  const hasKey = (state: T[], key: string) => state.some(item => keyOf(item) === key);
  const orderedCandidates = [...candidates].sort((a, b) => {
    const ak = keyOf(a);
    const bk = keyOf(b);
    return ak < bk ? -1 : ak > bk ? 1 : 0;
  });
  const first = considerOrder(initial.slice(0, maxSlots));

  const searchFrom = (seed: T[]): { items: T[]; score: number } => {
    let current = considerOrder(seed.slice(0, maxSlots));

    // 1. 从当前起点贪心补齐。候选先按 key 固定排序，最后的 tie 不依赖对象遍历顺序。
    while (current.items.length < maxSlots) {
      let best: { items: T[]; score: number } = null;
      for (const candidate of orderedCandidates) {
        const key = keyOf(candidate);
        if (hasKey(current.items, key) || !canUse(current.items, candidate)) continue;
        const state = [...current.items, candidate];
        const result = considerOrder(state);
        if (!(result.score > -Infinity)) continue;
        if (!best || isBetter(result.items, result.score, best.items, best.score)) best = result;
      }
      if (!best || !isBetter(best.items, best.score, current.items, current.score)) break;
      current = best;
    }

    // 2. 局部下降：只接受严格改进。每次接受后重新从头扫描，避免顺序偏置。
    for (let pass = 0; pass < maxPasses; pass++) {
      let best: { items: T[]; score: number } = null;
      const accept = (state: T[]) => {
        if (evaluations >= maxEvaluations || state.length > maxSlots) return;
        const result = considerOrder(state);
        if (!Number.isFinite(result.score)) return;
        if (!isBetter(result.items, result.score, current.items, current.score)) return;
        if (!best || isBetter(result.items, result.score, best.items, best.score)) best = result;
      };

      // 2a. 重新排列当前元素；只重排 lockedCount 之后的项。
      for (const variant of orderVariants(current.items, lockedCount) || []) {
        if (!sameKeys(variant, current.items, keyOf)) accept(variant);
      }

      // 2b. 从搜索拥有的位置中移除一张；用户已有的 lockedCount 项保持不动。
      for (let i = lockedCount; i < current.items.length; i++) {
        accept(current.items.filter((_, index) => index !== i));
      }

      // 2c. 替换搜索拥有的位置，位置顺序保留，之后由 considerOrder 搜索元素重排。
      for (let i = lockedCount; i < current.items.length; i++) {
        for (const candidate of orderedCandidates) {
          const key = keyOf(candidate);
          if (hasKey(current.items, key)) continue;
          const next = current.items.slice();
          next[i] = candidate;
          if (!canUse(next.filter((_, index) => index !== i), candidate)) continue;
          accept(next);
        }
      }

      // 2d. 有空位时尝试补一张；它可能在替换之后才变得正收益。
      if (current.items.length < maxSlots) {
        for (const candidate of orderedCandidates) {
          const key = keyOf(candidate);
          if (hasKey(current.items, key) || !canUse(current.items, candidate)) continue;
          accept([...current.items, candidate]);
        }
      }

      if (!best) break;
      current = best;
    }
    return current;
  };

  // 候选单卡多起点用于跨过“先拿掉一张才能安装另一对”的洼地。
  // 有用户既有配卡时只从给定起点开始，避免改变用户既有配置。
  const starts: T[][] = [initial.slice(0, maxSlots)];
  if ((options.candidateSeeds ?? true) && lockedCount === 0 && initial.length === 0) {
    for (const candidate of orderedCandidates) starts.push([candidate]);
  }
  let best = first;
  for (const start of starts) {
    if (evaluations >= maxEvaluations) break;
    const result = searchFrom(start);
    if (isBetter(result.items, result.score, best.items, best.score)) best = result;
  }
  return {
    items: best.items,
    score: best.score,
    evaluations,
    improved: isBetter(best.items, best.score, initial, first.score) || isBetter(best.items, best.score, first.items, first.score),
  };
}

/**
 * 生成“只交换元素卡位置”的顺序变体。
 *
 * 至多 4 张可移动元素卡时完整枚举（4! = 24），更多时使用旋转和反转作为有界启发式，
 * 不把 8! 级别的工作塞进浏览器主线程。
 */
export function elementOrderVariants<T>(items: T[], isElement: (item: T) => boolean, keyOf: (item: T) => string, lockedCount = 0): T[][] {
  const positions: number[] = [];
  for (let i = lockedCount; i < items.length; i++) if (isElement(items[i])) positions.push(i);
  if (positions.length < 2) return [items.slice()];

  const variants: T[][] = [];
  const seen = new Set<string>();
  const emit = (values: T[]) => {
    const next = items.slice();
    positions.forEach((position, index) => (next[position] = values[index]));
    const key = stateKey(next, keyOf);
    if (seen.has(key)) return;
    seen.add(key);
    variants.push(next);
  };

  if (positions.length <= 4) {
    const values = positions.map(position => items[position]);
    const permute = (start: number) => {
      if (start === values.length) {
        emit(values);
        return;
      }
      for (let i = start; i < values.length; i++) {
        [values[start], values[i]] = [values[i], values[start]];
        permute(start + 1);
        [values[start], values[i]] = [values[i], values[start]];
      }
    };
    permute(0);
  } else {
    const values = positions.map(position => items[position]);
    for (let shift = 0; shift < values.length; shift++) {
      emit(values.map((_, i) => values[(i + shift) % values.length]));
    }
    emit([...values].reverse());
  }
  return variants;
}
