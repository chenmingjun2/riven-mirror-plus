import { describe, expect, test } from "bun:test";
import { elementOrderVariants, optimizeLoadout } from "../../src/warframe/engine/search";

type Item = { id: string; value?: number };

describe("轻量级配卡搜索核心", () => {
  test("删除/替换能跨过单纯前向贪心会卡住的局部最优", () => {
    // 第一张 B 单独看起来最好，但它和 A 互斥；拿掉 B 换成 A 才能得到更优解。
    const a: Item = { id: "A" };
    const b: Item = { id: "B" };
    const c: Item = { id: "C" };
    const score = (items: Item[]) => {
      const ids = new Set(items.map(item => item.id));
      if (ids.has("A") && ids.has("B")) return -Infinity;
      if (ids.has("A") && ids.has("C")) return 100;
      if (ids.has("B")) return 60;
      if (ids.has("C")) return 20;
      return 0;
    };
    const result = optimizeLoadout({
      initial: [],
      candidates: [a, b, c],
      maxSlots: 2,
      keyOf: item => item.id,
      score,
      canUse: (state, candidate) => !(candidate.id === "A" && state.some(item => item.id === "B")) && !(candidate.id === "B" && state.some(item => item.id === "A")),
    });
    expect(result.items.map(item => item.id)).toEqual(["A", "C"]);
    expect(result.score).toBe(100);
  });

  test("用户已有配卡保持位置，不被替换或删除", () => {
    const locked: Item = { id: "locked" };
    const a: Item = { id: "A" };
    const b: Item = { id: "B" };
    const result = optimizeLoadout({
      initial: [locked],
      candidates: [a, b],
      maxSlots: 2,
      lockedCount: 1,
      keyOf: item => item.id,
      score: items => items.reduce((sum, item) => sum + (item.id === "locked" ? 1 : item.id === "A" ? 2 : 3), 0),
    });
    expect(result.items[0]).toBe(locked);
    expect(result.items[1]).toBe(b);
  });

  test("元素顺序只重排可移动元素卡，并去重", () => {
    const locked: Item = { id: "locked-element" };
    const heat: Item = { id: "heat" };
    const cold: Item = { id: "cold" };
    const crit: Item = { id: "crit" };
    const variants = elementOrderVariants([locked, heat, crit, cold], item => ["heat", "cold", "locked-element"].includes(item.id), item => item.id, 1);
    expect(variants.length).toBe(2);
    expect(variants.some(items => items[0] === locked && items[1] === cold && items[3] === heat)).toBe(true);
    expect(variants.every(items => items[0] === locked && items[2] === crit)).toBe(true);
  });

  test("相同语义的候选状态只评分一次", () => {
    let calls = 0;
    const result = optimizeLoadout<Item>({
      initial: [],
      candidates: [{ id: "A" }, { id: "B" }, { id: "C" }],
      maxSlots: 2,
      keyOf: item => item.id,
      score: items => {
        calls++;
        return items.reduce((sum, item) => sum + item.id.charCodeAt(0), 0);
      },
    });
    expect(result.items.map(item => item.id).sort()).toEqual(["B", "C"]);
    // 每个有序候选只应进入评分函数一次，重复的替换/回退由核心缓存。
    expect(calls).toBeLessThanOrEqual(3 + 6 + 6);
  });
});
