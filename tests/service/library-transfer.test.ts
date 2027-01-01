import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";
import {
  AMP_LEGACY_BUFF_CANONICAL,
  AMP_LEGACY_BUFF_CODE,
  COMPANION_CODE,
  COMPANION_LEGACY_CODE,
  GUN_DUAL_TOXOCYST_CODE,
  GUN_GRAKATA_CODE,
  GUN_KUVA_LEGACY_CANONICAL,
  GUN_KUVA_LEGACY_CODE,
  KITGUN_RIVEN_LEGACY_CODE,
  WARFRAME_CODE,
  WARFRAME_LEGACY_CODE,
} from "../fixtures/build-codes";

// library.ts 会间接加载 codex（依赖 window），因此先按既有测试约定加载运行时。
await loadRuntime();
const lib = await import("../../src/service/library");

const { BUILD_EXPORT_FORMAT, BUILD_EXPORT_SCHEMA_VERSION } = lib;

function record(overrides: Record<string, any> = {}) {
  return {
    id: "b_existing",
    name: "Grakata 配装",
    targetKey: "weapon:Grakata",
    targetType: "weapon",
    targetId: "Grakata",
    modeIndex: 0,
    code: GUN_GRAKATA_CODE,
    schemaVersion: 1,
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  } as any;
}

function exportFile(builds: any[], overrides: Record<string, any> = {}) {
  return {
    format: BUILD_EXPORT_FORMAT,
    schemaVersion: BUILD_EXPORT_SCHEMA_VERSION,
    exportedAt: new Date(0).toISOString(),
    builds,
    ...overrides,
  } as any;
}

function candidate(index: number, overrides: Record<string, any> = {}) {
  return {
    index,
    id: "",
    name: "",
    targetType: "weapon",
    targetId: "Grakata",
    modeIndex: 0,
    code: GUN_GRAKATA_CODE,
    schemaVersion: 1,
    ...overrides,
  } as any;
}

const NOW = 1_700_000_000_000;

describe("配装库 JSON 导出（纯函数）", () => {
  test("导出带 format/schemaVersion/exportedAt 的完整对象，包含配装字段", () => {
    const records = [
      record({ tags: ["上限", "日常"], favorite: true, settings: { compareMode: 2, modelArmor: 300 } }),
      record({
        id: "b_wf",
        name: "Ash 配装",
        targetKey: "warframe:Ash",
        targetType: "warframe",
        targetId: "Ash",
        code: WARFRAME_CODE,
      }),
    ];
    const file = lib.buildsToExport(records, { now: NOW });
    expect(file.format).toBe("riven-mirror.builds");
    expect(file.schemaVersion).toBe(1);
    expect(file.exportedAt).toBe(new Date(NOW).toISOString());
    expect(file.builds).toHaveLength(2);
    expect(file.builds[0]).toEqual({
      id: "b_existing",
      name: "Grakata 配装",
      targetType: "weapon",
      targetId: "Grakata",
      modeIndex: 0,
      code: GUN_GRAKATA_CODE,
      settings: { compareMode: 2, modelArmor: 300 },
      schemaVersion: 1,
      tags: ["上限", "日常"],
      favorite: true,
      createdAt: 1000,
      updatedAt: 2000,
    });
    expect(file.builds[1]).toMatchObject({
      id: "b_wf",
      targetType: "warframe",
      targetId: "Ash",
      code: WARFRAME_CODE,
    });
  });

  test("序列化为 JSON 文本，且可被 parseBuildsExport 完整读回", () => {
    const records = [
      record({ tags: ["a"], favorite: false, settings: { compareMode: 1 } }),
      record({ id: "b_2", name: "配装 2", code: "1000000000000000", createdMode: undefined }),
    ];
    const text = lib.serializeBuildsExport(records, { now: NOW });
    expect(typeof text).toBe("string");
    const parsedJson = JSON.parse(text);
    expect(parsedJson.format).toBe(BUILD_EXPORT_FORMAT);
    expect(parsedJson.schemaVersion).toBe(BUILD_EXPORT_SCHEMA_VERSION);
    expect(parsedJson.builds).toHaveLength(2);

    const parsed = lib.parseBuildsExport(text);
    expect(parsed.ok).toBe(true);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.builds).toHaveLength(2);
    expect(parsed.builds[0]).toMatchObject({
      index: 0,
      id: "b_existing",
      name: "Grakata 配装",
      targetType: "weapon",
      targetId: "Grakata",
      modeIndex: 0,
      code: GUN_GRAKATA_CODE,
      settings: { compareMode: 1 },
      tags: ["a"],
      favorite: false,
      createdAt: 1000,
      updatedAt: 2000,
    });

    // 也接受对象输入，效果一致。
    const parsedObject = lib.parseBuildsExport(lib.buildsToExport(records, { now: NOW }));
    expect(parsedObject.ok).toBe(true);
    expect(parsedObject.builds.map((item: any) => item.code)).toEqual(parsed.builds.map((item: any) => item.code));
  });

  test("没有记录时导出合法的空文件", () => {
    const text = lib.serializeBuildsExport([], { now: NOW });
    const file = JSON.parse(text);
    expect(file.builds).toEqual([]);
    expect(file.format).toBe(BUILD_EXPORT_FORMAT);
    const parsed = lib.parseBuildsExport(text);
    expect(parsed.ok).toBe(true);
    expect(parsed.builds).toEqual([]);
  });
});

describe("配装库 JSON 导入：文件级校验（损坏文件不导入）", () => {
  const badFiles: [string, any, string][] = [
    ["空文本", "", "为空"],
    ["纯空白", "   ", "为空"],
    ["损坏的 JSON", "{ not valid json", "JSON 解析失败"],
    ["顶层是数组", JSON.stringify([]), "顶层必须是对象"],
    ["缺少 format", JSON.stringify({ schemaVersion: 1, builds: [] }), "格式不受支持"],
    ["format 不匹配", JSON.stringify({ format: "other.export", schemaVersion: 1, builds: [] }), "格式不受支持"],
    ["缺少 schemaVersion", JSON.stringify({ format: BUILD_EXPORT_FORMAT, builds: [] }), "schemaVersion"],
    ["schemaVersion 为 0", JSON.stringify({ format: BUILD_EXPORT_FORMAT, schemaVersion: 0, builds: [] }), "schemaVersion"],
    ["schemaVersion 过新", JSON.stringify({ format: BUILD_EXPORT_FORMAT, schemaVersion: BUILD_EXPORT_SCHEMA_VERSION + 1, builds: [] }), "版本过新"],
    ["缺少 builds", JSON.stringify({ format: BUILD_EXPORT_FORMAT, schemaVersion: 1 }), "builds 数组"],
    ["builds 不是数组", JSON.stringify({ format: BUILD_EXPORT_FORMAT, schemaVersion: 1, builds: {} }), "builds 数组"],
    ["非文本非对象", 12345, "JSON 文本或对象"],
  ];

  for (const [label, input, expected] of badFiles) {
    test(label, async () => {
      const parsed = lib.parseBuildsExport(input);
      expect(parsed.ok).toBe(false);
      expect(parsed.error).toContain(expected);
      expect(parsed.builds).toEqual([]);

      // 文件级失败在打开数据库之前就返回，不会写入任何记录（Bun 无 IndexedDB 也能安全调用）。
      const result = await lib.importBuildsFromJson(input);
      expect(result.ok).toBe(false);
      expect(result.added).toBe(0);
      expect(result.copied).toBe(0);
      expect(result.skipped).toBe(0);
      expect(result.error).toContain(expected);
    });
  }

  test("条目级格式错误只标记 invalid，合法条目仍可进入后续规划", () => {
    const parsed = lib.parseBuildsExport(
      exportFile([
        { name: "坏目标", targetType: "unknown", targetId: "x", code: "0" },
        { name: "好条目", id: "b_ok", targetType: "weapon", targetId: "Grakata", code: GUN_GRAKATA_CODE },
        "not-an-object",
        { name: "缺 code", id: "b_nocode", targetType: "weapon", targetId: "Grakata" },
        { name: "坏模式", id: "b_mode", targetType: "weapon", targetId: "Grakata", code: "1000000000000000", modeIndex: -1 },
        { name: "记录版本过新", id: "b_newver", targetType: "weapon", targetId: "Grakata", code: "1100000000000000", schemaVersion: 99 },
      ])
    );
    expect(parsed.ok).toBe(true);
    expect(parsed.builds).toHaveLength(1);
    expect(parsed.builds[0]).toMatchObject({ index: 1, id: "b_ok" });
    expect(parsed.invalid.map((item: any) => item.index)).toEqual([0, 2, 3, 4, 5]);
    expect(parsed.invalid.map((item: any) => item.reason)).toEqual([
      "targetType 无效",
      "条目不是对象",
      "code 缺失",
      "modeIndex 无效",
      expect.stringContaining("记录版本过新"),
    ]);
  });
});

describe("配装库导入规划：code 校验、去重、不覆盖", () => {
  test("非法 code / 未知目标进入 invalid，不产生记录", () => {
    const existing: any[] = [];
    const plan = lib.planBuildsImport(existing, [
      candidate(0, { id: "b_bad_code", code: "hello world!" }),
      candidate(1, { id: "b_bad_target", targetId: "NoSuchWeapon", code: "0000000000000000" }),
      candidate(2, { id: "b_bad_riven", code: "0100000000000000" }),
      candidate(3, { id: "b_ok", code: GUN_GRAKATA_CODE }),
    ]);
    expect(plan.added).toHaveLength(1);
    expect(plan.added[0].id).toBe("b_ok");
    expect(plan.copied).toEqual([]);
    expect(plan.skipped).toEqual([]);
    expect(plan.invalid.map((item: any) => item.index)).toEqual([0, 1, 2]);
    expect(plan.invalid[0].reason).toContain("MOD 段格式无效");
    expect(plan.invalid[1].reason).toContain("无法识别目标");
    expect(plan.invalid[2].reason).toContain("裂罅");
  });

  test("相同 id 不覆盖、相同内容跳过、冲突另存副本、新记录新增", () => {
    const existing = [record()]; // b_existing = GUN_GRAKATA_CODE
    const plan = lib.planBuildsImport(
      existing,
      [
        candidate(0, { id: "b_existing", code: "1000000000000000", name: "同 id 不同内容" }), // → 副本
        candidate(1, { id: "b_other", code: GUN_GRAKATA_CODE, name: "同内容不同 id" }), // → 跳过
        candidate(2, { id: "b_new", code: "1100000000000000", name: "新记录" }), // → 新增
        candidate(3, { id: "", code: "1200000000000000", name: "无 id 新记录" }), // → 新增（生成 id）
        candidate(4, { id: "b_bad", code: "hello world!" }), // → invalid
        candidate(5, { id: "b_existing", code: "1000000000000000", name: "重复的副本条目" }), // → 本轮副本已占用相同内容 → 跳过
      ],
      { now: NOW }
    );
    expect(plan.invalid).toHaveLength(1);
    expect(plan.skipped.map((item: any) => item.index)).toEqual([1, 5]);
    expect(plan.skipped[0].reason).toContain("已存在相同目标与分享码");
    expect(plan.added).toHaveLength(2);
    expect(plan.copied).toHaveLength(1);

    const addedNew = plan.added.find((item: any) => item.id === "b_new");
    expect(addedNew).toMatchObject({
      name: "新记录",
      targetKey: "weapon:Grakata",
      targetType: "weapon",
      targetId: "Grakata",
      modeIndex: 0,
      code: "1100000000000000",
      schemaVersion: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const addedGenerated = plan.added.find((item: any) => item.id !== "b_new");
    expect(addedGenerated.id).toBeTruthy();
    expect(addedGenerated.id).not.toBe("b_existing");
    expect(addedGenerated.name).toBe("无 id 新记录");

    const copy = plan.copied[0];
    expect(copy.id).not.toBe("b_existing");
    expect(existing[0].code).toBe(GUN_GRAKATA_CODE); // 原记录未变
    expect(copy).toMatchObject({
      name: "同 id 不同内容 (导入副本)",
      targetKey: "weapon:Grakata",
      code: "1000000000000000",
      schemaVersion: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    // 所有写入记录的 id 互不重复。
    const ids = [...plan.added, ...plan.copied].map((item: any) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("第二次导入同一份文件时全部跳过（幂等、不产生副本）", () => {
    const fileBuilds = [
      candidate(0, { id: "b_existing", code: "1000000000000000", name: "同 id 不同内容" }),
      candidate(1, { id: "b_new", code: "1100000000000000", name: "新记录" }),
      candidate(2, { id: "", code: "1200000000000000", name: "无 id 新记录" }),
    ];
    const first = lib.planBuildsImport([record()], fileBuilds, { now: NOW });
    expect(first.added).toHaveLength(2);
    expect(first.copied).toHaveLength(1);
    expect(first.skipped).toEqual([]);

    const second = lib.planBuildsImport([record(), ...first.added, ...first.copied], fileBuilds, { now: NOW + 1 });
    expect(second.added).toEqual([]);
    expect(second.copied).toEqual([]);
    expect(second.skipped).toHaveLength(3);
    expect(second.skipped.every((item: any) => item.reason.includes("已存在相同目标与分享码"))).toBe(true);
  });

  test("相同目标与分享码但 modeIndex 不同视为不同配装：原记录不被覆盖，另存副本", () => {
    const existing = [
      record({
        id: "b_dual",
        name: "双枪 0 模式",
        targetKey: "weapon:Dual Toxocyst",
        targetId: "Dual Toxocyst",
        modeIndex: 0,
        code: GUN_DUAL_TOXOCYST_CODE,
      }),
    ];
    const plan = lib.planBuildsImport(
      existing,
      [candidate(0, { id: "b_dual", name: "双枪 1 模式", targetId: "Dual Toxocyst", code: GUN_DUAL_TOXOCYST_CODE, modeIndex: 1 })],
      { now: NOW }
    );
    expect(plan.invalid).toEqual([]);
    expect(plan.skipped).toEqual([]);
    expect(plan.copied).toHaveLength(1);
    expect(plan.copied[0].modeIndex).toBe(1);
    expect(plan.copied[0].code).toBe(GUN_DUAL_TOXOCYST_CODE);
    expect(plan.copied[0].id).not.toBe("b_dual");
    expect(plan.copied[0].name).toBe("双枪 1 模式 (导入副本)");
    // 原记录未被修改
    expect(existing[0].modeIndex).toBe(0);
    expect(existing[0].name).toBe("双枪 0 模式");
  });

  test("保留 tags/favorite/settings/createdAt，名称缺失时回退为目标名", () => {
    const plan = lib.planBuildsImport(
      [],
      [
        candidate(0, {
          id: "b_meta",
          name: "  带元数据  ",
          code: "1000000000000000",
          settings: { compareMode: 2, custom: { nested: [1, 2, 3] } },
          tags: ["a", " b ", 3, ""],
          favorite: true,
          createdAt: 123,
          updatedAt: 456,
        }),
        candidate(1, { id: "b_noname", name: "   ", code: "1100000000000000" }),
      ],
      { now: NOW }
    );
    expect(plan.invalid).toEqual([]);
    expect(plan.added[0]).toMatchObject({
      id: "b_meta",
      name: "带元数据",
      settings: { compareMode: 2, custom: { nested: [1, 2, 3] } },
      tags: ["a", "b"],
      favorite: true,
      createdAt: 123,
      updatedAt: NOW,
    });
    expect(plan.added[1].name).toBe("Grakata");
    expect(plan.added[1].createdAt).toBe(NOW);
  });

  test("旧链接导入时 code 归一化为标准分享码，并按目标类型/模式保存", () => {
    const cases: [string, string, string, string, number][] = [
      ["weapon", "Grakata", GUN_KUVA_LEGACY_CODE, GUN_KUVA_LEGACY_CANONICAL, 0],
      ["weapon", "KITGUN-Sporelacer-Haymaker-Splat", KITGUN_RIVEN_LEGACY_CODE, KITGUN_RIVEN_LEGACY_CODE, 0],
      ["weapon", "AMP-143", AMP_LEGACY_BUFF_CODE, AMP_LEGACY_BUFF_CANONICAL, 0],
      ["warframe", "Ash", WARFRAME_LEGACY_CODE, WARFRAME_CODE, 0],
      ["companion", "Carrier", COMPANION_LEGACY_CODE, COMPANION_CODE, 0],
    ];
    for (const [targetType, targetId, legacyCode, canonical, modeIndex] of cases) {
      const plan = lib.planBuildsImport([], [candidate(0, { id: "b_legacy", name: "旧链接", targetType, targetId, code: legacyCode })], { now: NOW });
      expect(plan.invalid).toEqual([]);
      expect(plan.added).toHaveLength(1);
      expect(plan.added[0]).toMatchObject({
        id: "b_legacy",
        targetType,
        targetId,
        targetKey: `${targetType}:${targetId}`,
        code: canonical,
        modeIndex,
      });
    }
  });

  test("越界的 modeIndex 在校验时被限制到武器合法模式，并写回记录", () => {
    const plan = lib.planBuildsImport([], [candidate(0, { id: "b_mode", targetId: "Dual Toxocyst", code: "AaAc379694AJ929J", modeIndex: 99 })], { now: NOW });
    expect(plan.invalid).toEqual([]);
    expect(plan.added).toHaveLength(1);
    expect(plan.added[0].modeIndex).toBe(1);
    expect(plan.added[0].code).toBe("AaAc379694AJ929J~i1.0");
  });

  test("自定义 validate 可注入（便于纯函数测试），并可返回规范化 code", () => {
    const plan = lib.planBuildsImport([], [candidate(0, { id: "b_custom", code: "whatever", modeIndex: 2 })], {
      now: NOW,
      validate: (item: any) => ({ ok: true, code: "canonical", modeIndex: 1, warnings: ["示例 warning"] }),
    });
    expect(plan.added[0].code).toBe("canonical");
    expect(plan.added[0].modeIndex).toBe(1);
    expect(plan.warnings).toEqual(["#1 示例 warning"]);
  });
});
