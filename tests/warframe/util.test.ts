import { describe, expect, test } from "bun:test";
import { hAccAvg, hAccDiv, hAccMul, hAccSum } from "../../src/warframe/util";

describe("高精度属性运算的快速实现", () => {
  test("十进制位移后的加减乘除结果与旧语义一致", () => {
    expect(hAccSum(0.1, 0.2)).toBe(0.3);
    expect(hAccSum(100, 35.5, 12.25)).toBe(147.75);
    expect(hAccMul(0.1, 0.2)).toBe(0.02);
    expect(hAccMul(1.5, 2.5)).toBe(3.75);
    expect(hAccDiv(10, 4)).toBe(2.5);
    expect(hAccAvg(1, 2, 3)).toBe(2);
  });

  test("整数、指数记号和非法数值不被改写为错误的近似", () => {
    expect(hAccSum(1, 2)).toBe(3);
    expect(hAccMul(1000, 100)).toBe(100000);
    expect(Number.isNaN(hAccSum(NaN, 1))).toBe(true);
    expect(hAccSum(Infinity, 1)).toBe(Infinity);
    // 指数记号沿用旧语义：不参与十进制位移，也不会因优化而改变原有浮点结果。
    expect(hAccSum(1e-7, 2e-7)).toBe(1e-7 + 2e-7);
  });
});
