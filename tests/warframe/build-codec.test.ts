import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";
import {
  AMP_CODE,
  AMP_LEGACY_BUFF_CANONICAL,
  AMP_LEGACY_BUFF_CODE,
  AMP_LEGACY_NO_SUFFIX_CANONICAL,
  AMP_LEGACY_NO_SUFFIX_CODE,
  COMPANION_CODE,
  COMPANION_LEGACY_CODE,
  GUN_DUAL_TOXOCYST_CODE,
  GUN_DUAL_TOXOCYST_LEGACY_NO_SUFFIX,
  GUN_GRAKATA_CODE,
  GUN_GRAKATA_MOD_IDS,
  GUN_KUVA_LEGACY_BANG_CODE,
  GUN_KUVA_LEGACY_CANONICAL,
  GUN_KUVA_LEGACY_CODE,
  KITGUN_RIVEN_LEGACY_CODE,
  KITGUN_SPORELACER_CODE,
  MELEE_CLAW_CODE,
  WARFRAME_CODE,
  WARFRAME_LEGACY_CODE,
} from "../fixtures/build-codes";

const runtime = await loadRuntime();
const codec = await import("../../src/warframe/engine/buildCodec");
const { WarframeBuild } = await import("../../src/warframe/warframebuild");
const { CompanionBuild } = await import("../../src/warframe/companionbuild");

const { decodeBuildCode, validateBuildCode, summarizeBuildCodeWarnings, getBuildCodecKind } = codec;

const findMod = (id: string) => runtime.NormalModDatabase.find((mod: any) => mod.id === id);

const makeGun = (name = "Grakata") => new runtime.GunModBuild(runtime.WeaponDatabase.getWeaponByName(name), null, null, false) as any;
const makeClaw = () => new runtime.MeleeModBuild(runtime.WeaponDatabase.getWeaponByName("Venari Prime Claws"), null, null, false) as any;
const makeZaw = () =>
  new runtime.ZawModBuild(new runtime.Zaw(runtime.ZawStrikeData[0], runtime.ZawGripData[0], runtime.ZawLinksData[0]), null, null, true) as any;
const makeAmp = () => new runtime.AmpModBuild(new runtime.Amp("AMP-143"), null, null, true) as any;
const makeKitgun = () => new runtime.KitgunModBuild(new runtime.Kitgun("KITGUN-Sporelacer-Haymaker-Splat"), null, null, true) as any;
const makeWarframe = () => new WarframeBuild(runtime.WarframeDataBase.getWarframeById("Ash")) as any;
const makeCompanion = () => new CompanionBuild("Carrier") as any;

function seed(build: any, modId: string) {
  const mod = findMod(modId);
  if (!mod) throw new Error(`missing seed mod ${modId}`);
  build.mods = [mod];
  if (typeof build.calcMods === "function") build.calcMods();
}

function snapshot(build: any) {
  return {
    code: build.miniCode,
    mods: (build.mods || []).filter(Boolean).map((mod: any) => mod?.id || mod?.key),
    buffs: (build.buffs || []).filter(Boolean).map((buff: any) => buff?.data?.id),
    riven: build.riven?.qrCodeBase64 || "",
  };
}

interface CompatCase {
  label: string;
  make: () => any;
  seedMod?: string;
  code: string;
  canonical: string;
  verify: (build: any) => void;
}

const COMPAT_CASES: CompatCase[] = [
  {
    label: "gun：Grakata 普通 MOD 序列",
    make: () => makeGun("Grakata"),
    seedMod: "Serration",
    code: GUN_GRAKATA_CODE,
    canonical: GUN_GRAKATA_CODE,
    verify: build => {
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual(GUN_GRAKATA_MOD_IDS);
    },
  },
  {
    label: "gun：Dual Toxocyst 完整增强后缀（赋能/Exilus/灵化/特效）",
    make: () => makeGun("Dual Toxocyst"),
    seedMod: "Serration",
    code: GUN_DUAL_TOXOCYST_CODE,
    canonical: GUN_DUAL_TOXOCYST_CODE,
    verify: build => {
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toContain("Galvanized Diffusion");
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).not.toContain("Serration");
      expect(build.arcane?.id).toBe("cascadia_flare");
      expect(build.arcaneStacks).toBe(40);
      expect(build.exilus).toBeTruthy();
      expect(build.incarnon?.[1]).toBeTruthy();
      expect(build.weaponEffectActive).toBe(true);
    },
  },
  {
    label: "gun：旧链接无 ~ 后缀（Dual Toxocyst 默认灵化选择仍恢复）",
    make: () => makeGun("Dual Toxocyst"),
    seedMod: "Serration",
    code: GUN_DUAL_TOXOCYST_LEGACY_NO_SUFFIX,
    canonical: "AaAc379694AJ929J~i1.0",
    verify: build => {
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toContain("Galvanized Diffusion");
      expect(build.weaponEffectActive).toBe(false);
      expect(build.incarnon?.[1]).toBeTruthy();
    },
  },
  {
    label: "gun：旧赤毒 BUFF 链接迁移为 progenitor",
    make: () => makeGun("Grakata"),
    seedMod: "Serration",
    code: GUN_KUVA_LEGACY_CODE,
    canonical: GUN_KUVA_LEGACY_CANONICAL,
    verify: build => {
      expect(build.mods.filter(Boolean)).toEqual([]);
      expect(build.progenitorElement).toBe("Heat");
      expect(build.progenitorPercent).toBe(60);
      expect(build.buffs).toEqual([]);
    },
  },
  {
    label: "gun：旧 `!` 标记的赤毒 BUFF 链接（无 MOD 段）",
    make: () => makeGun("Grakata"),
    seedMod: "Serration",
    code: GUN_KUVA_LEGACY_BANG_CODE,
    canonical: GUN_KUVA_LEGACY_CANONICAL,
    verify: build => {
      expect(build.mods.filter(Boolean)).toEqual([]);
      expect(build.progenitorElement).toBe("Heat");
      expect(build.progenitorPercent).toBe(60);
      expect(build.buffs).toEqual([]);
    },
  },
  {
    label: "melee：Venari Prime Claws（架势后缀、旧无 ~ 兼容）",
    make: () => makeClaw(),
    seedMod: "Pressure Point",
    code: MELEE_CLAW_CODE,
    canonical: MELEE_CLAW_CODE,
    verify: build => {
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual([
        "Precision Conditioning",
        "Bite",
        "Maul",
        "Burning Claws",
        "Swipe",
        "Radon Claws",
        "Hunter Synergy",
        "Sensate Claws",
      ]);
      expect(build.stance).toBeTruthy();
    },
  },
  {
    label: "amp：完整 f/M/Q/A/O/P 后缀",
    make: () => makeAmp(),
    seedMod: "Serration",
    code: AMP_CODE,
    canonical: AMP_CODE,
    verify: build => {
      expect(build.mods.filter(Boolean)).toEqual([]);
      expect(build.focusSchool).toBe("madurai");
      expect(build.artifactModIds).toEqual(["ubri_kaneph", "hayan_dabor", "omn_evi", "vikla_safor", "vik_anam"]);
      expect(build.artifactArcane?.data.id).toBe("ziB");
      expect(build.ampArcanes.map((buff: any) => buff?.data.id)).toEqual(["vD", "vE"]);
      expect(build.operatorArcanes.map((buff: any) => buff?.data.id)).toEqual(["mP", undefined]);
      expect(build.conditionalPolicy).toBe("configured");
    },
  },
  {
    label: "amp：旧版赋能 BUFF 链接迁入 A 槽",
    make: () => makeAmp(),
    seedMod: "Serration",
    code: AMP_LEGACY_BUFF_CODE,
    canonical: AMP_LEGACY_BUFF_CANONICAL,
    verify: build => {
      expect(build.ampArcanes[0]?.data.id).toBe("vA");
      expect(build.ampArcanes[1]).toBeNull();
      expect(build.buffs).toEqual([]);
      expect(build.focusSchool).toBe("madurai");
      expect(build.conditionalPolicy).toBe("configured");
    },
  },
  {
    label: "amp：尚无 ~ 后缀的旧链接（补出默认学派与策略）",
    make: () => makeAmp(),
    seedMod: "Serration",
    code: AMP_LEGACY_NO_SUFFIX_CODE,
    canonical: AMP_LEGACY_NO_SUFFIX_CANONICAL,
    verify: build => {
      expect(build.mods.filter(Boolean)).toEqual([]);
      expect(build.focusSchool).toBe("madurai");
      expect(build.conditionalPolicy).toBe("configured");
      expect(build.artifactModIds).toEqual([]);
      expect(build.ampArcanes).toEqual([null, null]);
      expect(build.operatorArcanes).toEqual([null, null]);
    },
  },
  {
    label: "kitgun：裂罅 + 赋能 + 元素加成 + 专属赋能",
    make: () => makeKitgun(),
    seedMod: "Serration",
    code: KITGUN_SPORELACER_CODE,
    canonical: KITGUN_SPORELACER_CODE,
    verify: build => {
      expect(build.riven?.name).toBe("Sporelacer");
      expect(build.riven?.properties.length).toBeGreaterThan(1);
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toContain("Sporelacer Igni-critatis");
      expect(build.arcane?.id).toBe("cascadia_flare");
      expect(build.arcaneStacks).toBe(40);
      expect(build.useElementalBonus).toBe(false);
      expect(build.viralStacks).toBe(10);
      expect(build.specialArcane?.id).toBe("pax_charge");
    },
  },
  {
    label: "kitgun：旧裂罅链接（无 ~ 后缀）",
    make: () => makeKitgun(),
    seedMod: "Serration",
    code: KITGUN_RIVEN_LEGACY_CODE,
    canonical: KITGUN_RIVEN_LEGACY_CODE,
    verify: build => {
      expect(build.riven?.name).toBe("Sporelacer");
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toContain("Sporelacer Igni-critatis");
      expect(build.specialArcane).toBeNull();
      expect(build.arcane).toBeNull();
    },
  },
  {
    label: "warframe：10 槽位 + BUFF",
    make: () => makeWarframe(),
    seedMod: "Vitality",
    code: WARFRAME_CODE,
    canonical: WARFRAME_CODE,
    verify: build => {
      expect(build.aura?.id).toBe("Corrosive Projection");
      expect(build.exilus?.id).toBe("Rush");
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual([
        "Vitality",
        "Intensify",
        "Streamline",
        "Continuity",
        "Stretch",
        "Flow",
        "Augur Message",
        "Primed Continuity",
      ]);
      expect(build.buffs.map((buff: any) => buff.data.id)).toEqual(["z", "Z"]);
    },
  },
  {
    label: "warframe：旧 `!` 分隔 BUFF 链接",
    make: () => makeWarframe(),
    seedMod: "Vitality",
    code: WARFRAME_LEGACY_CODE,
    canonical: WARFRAME_CODE,
    verify: build => {
      expect(build.aura?.id).toBe("Corrosive Projection");
      expect(build.mods.filter(Boolean).length).toBe(8);
      expect(build.buffs.map((buff: any) => buff.data.id)).toEqual(["z", "Z"]);
    },
  },
  {
    label: "companion：10 槽位 + 赋能 BUFF",
    make: () => makeCompanion(),
    seedMod: "Link Health",
    code: COMPANION_CODE,
    canonical: COMPANION_CODE,
    verify: build => {
      expect(build.mods.filter(Boolean).length).toBe(10);
      expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toContain("Link Health");
      expect(build.buffs.map((buff: any) => buff.data.id)).toEqual(["aA"]);
    },
  },
  {
    label: "companion：旧 `!` 分隔 BUFF 链接",
    make: () => makeCompanion(),
    seedMod: "Link Health",
    code: COMPANION_LEGACY_CODE,
    canonical: COMPANION_CODE,
    verify: build => {
      expect(build.mods.filter(Boolean).length).toBe(10);
      expect(build.buffs.map((buff: any) => buff.data.id)).toEqual(["aA"]);
    },
  },
  {
    label: "gun：仅增强后缀的旧链接（~z4V 架势）",
    make: () => makeGun("Grakata"),
    seedMod: "Serration",
    code: "~z4V",
    canonical: "~z4V",
    verify: build => {
      expect(build.mods.filter(Boolean)).toEqual([]);
      expect(build.stance).toBeTruthy();
    },
  },
];

describe("build codec：旧链接兼容与往返", () => {
  for (const fixture of COMPAT_CASES) {
    test(fixture.label, () => {
      const build = fixture.make();
      if (fixture.seedMod) seed(build, fixture.seedMod);

      // 校验是纯函数，不改变目标状态。
      const beforeValidation = snapshot(build);
      const validation = validateBuildCode(build, fixture.code);
      expect(validation.ok).toBe(true);
      if (!validation.ok) return;
      expect(validation.changed).toBe(false);
      expect(validation.warnings).toEqual([]);
      expect(snapshot(build)).toEqual(beforeValidation);

      const result = decodeBuildCode(build, fixture.code);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.warnings).toEqual([]);
      expect(result.code).toBe(fixture.canonical);
      expect(build.miniCode).toBe(fixture.canonical);
      fixture.verify(build);

      // 用解码后的标准分享码再解一次，结果必须稳定且无 warning。
      const replay = fixture.make();
      const second = decodeBuildCode(replay, result.code);
      expect(second.ok).toBe(true);
      if (!second.ok) return;
      expect(second.warnings).toEqual([]);
      expect(second.code).toBe(fixture.canonical);
      expect(replay.miniCode).toBe(fixture.canonical);
    });
  }
});

describe("build codec：未知/不支持 token 收集为 warnings", () => {
  test("未知 MOD（含带等级）被置空并 warnings，其余槽位正常载入", () => {
    const build = makeGun("Grakata");
    const result = decodeBuildCode(build, "1011zz@A0000000000");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.map(warning => warning.code)).toEqual(["unknown-mod"]);
    expect(result.warnings[0].token).toBe("zz@A");
    expect(result.code).toBe("1011000000000000");
    expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual(["Serration", "Split Chamber"]);
  });

  test("未知 BUFF、未知赋能、未知增强段各给 warning，合法内容不受影响", () => {
    const build = makeGun("Grakata");
    const result = decodeBuildCode(build, "1011120000000000_zz:5~aNOPE:2~bogus~w1");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.map(warning => warning.code).sort()).toEqual(["unknown-arcane", "unknown-buff", "unknown-token"]);
    expect(result.code).toBe("1011120000000000~w1");
    expect(build.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual(GUN_GRAKATA_MOD_IDS);
    expect(build.weaponEffectActive).toBe(true);
  });

  test("全部槽位均为未知 MOD 时返回空配装 + 8 条 warning，而不是抛错", () => {
    const build = makeGun("Grakata");
    const result = decodeBuildCode(build, "zzzzzzzzzzzzzzzz");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.length).toBe(8);
    expect(result.warnings.every(warning => warning.code === "unknown-mod")).toBe(true);
    expect(result.code).toBe("");
    expect(build.mods.filter(Boolean)).toEqual([]);
  });

  test("战甲未知 MOD 只置空该槽位，光环/Exilus/BUFF 保留", () => {
    const build = makeWarframe();
    // 先载入完整配装，再验证未知 MOD 不会连带清空其它内容。
    const seeded = decodeBuildCode(build, WARFRAME_CODE);
    expect(seeded.ok).toBe(true);
    const result = decodeBuildCode(build, "GOIOGxzzGnGoGmGqHeGp_z:G8_Z:G8");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.map(warning => warning.code)).toEqual(["unknown-mod"]);
    expect(result.warnings[0].token).toBe("zz");
    expect(build.aura?.id).toBe("Corrosive Projection");
    expect(build.exilus?.id).toBe("Rush");
    expect(build.mods.filter(Boolean).length).toBe(7);
    expect(build.buffs.map((buff: any) => buff.data.id)).toEqual(["z", "Z"]);
  });

  test("未知 AMP 文物/赋能/策略与未知后缀给 warnings，合法的学派/文物保留", () => {
    const build = makeAmp();
    const result = decodeBuildCode(build, "fmadurai~Mubri_kaneph,unknown_mod~QziB:1~AvNOPE:1,~OmP:7,~Pbad~qxyz");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const codes = result.warnings.map(warning => warning.code);
    expect(codes).toContain("unknown-amp-token");
    expect(codes).toContain("unknown-arcane");
    expect(codes).toContain("unknown-token");
    expect(result.code).toBe("fmadurai~Mubri_kaneph~QziB:1~OmP:7,~Pconfigured");
    expect(build.focusSchool).toBe("madurai");
    expect(build.artifactModIds).toEqual(["ubri_kaneph"]);
    expect(build.artifactArcane?.data.id).toBe("ziB");
    expect(build.ampArcanes).toEqual([null, null]);
    expect(build.conditionalPolicy).toBe("configured");
  });

  test("未知组合枪专属赋能给 warning 并保留合法的 X 段", () => {
    const build = makeKitgun();
    const result = decodeBuildCode(build, "0000000000000000~Xnot_real~Xpax_charge");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.map(warning => warning.code)).toEqual(["unknown-special-arcane"]);
    expect(result.warnings[0].token).toBe("Xnot_real");
    expect(result.code).toBe("Xpax_charge");
    expect(build.specialArcane?.id).toBe("pax_charge");
  });

  test("越界的 Exilus 等级会被清洗为满级并 warning，其余数据保留", () => {
    const build = makeGun("Grakata");
    const result = decodeBuildCode(build, "1011120000000000~x4j@Z~xNOPE");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.map(warning => warning.code).sort()).toEqual(["invalid-mod-level", "unknown-exilus"]);
    expect(result.code).toBe("1011120000000000~x4j");
    expect(build.exilus).toBeTruthy();
  });

  test("仅后缀的旧链接被清洗后仍保留前导 ~（不会把后缀误当成 MOD 段）", () => {
    const build = makeGun("Grakata");
    const result = decodeBuildCode(build, "~x4j@Z");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.map(warning => warning.code)).toEqual(["invalid-mod-level"]);
    expect(result.code).toBe("~x4j");
    expect(build.exilus).toBeTruthy();
    expect(build.mods.filter(Boolean)).toEqual([]);
  });

  test("warnings 摘要限制展示条数，空 warnings 返回空串", () => {
    expect(summarizeBuildCodeWarnings([])).toBe("");
    const summary = summarizeBuildCodeWarnings(
      [
        { code: "a", message: "第一项" },
        { code: "b", message: "第二项" },
        { code: "c", message: "第三项" },
      ],
      2
    );
    expect(summary).toBe("第一项；第二项；另有 1 项");
  });
});

describe("build codec：畸形/异常输入不崩溃且目标状态不变", () => {
  const badCases: [string, () => any, any, string][] = [
    ["空码", () => makeGun("Grakata"), "", "分享码为空"],
    ["空白码", () => makeGun("Grakata"), "   ", "分享码为空"],
    ["非字符串", () => makeGun("Grakata"), 12345, "分享码必须是文本"],
    ["超长码", () => makeGun("Grakata"), "0".repeat(codec.MAX_BUILD_CODE_LENGTH + 1), "分享码过长"],
    ["垃圾文本", () => makeGun("Grakata"), "hello world!", "MOD 段格式无效"],
    ["非法槽位字符", () => makeGun("Grakata"), "zzzz@@@@", "MOD 段格式无效"],
    ["截断的槽位", () => makeGun("Grakata"), "0".repeat(15), "MOD 段格式无效"],
    ["裂罅槽缺少裂罅数据", () => makeGun("Grakata"), "0100000000000000", "裂罅槽位"],
    ["裂罅段不是 Base64", () => makeGun("Grakata"), "0100000000000000" + "x".repeat(14), "裂罅数据无法解析"],
    ["裂罅段 Base64 但内容无效", () => makeGun("Grakata"), "0100000000000000AAAA", "裂罅数据无法解析"],
    ["裂罅数据缺少 01 槽位", () => makeGun("Grakata"), "0000000000000000U3BvcmVsYWNlcnw0MDF8MDB8NEc2LjBHWC4xRzYuWkc4", "01 槽位"],
    ["战甲仅带增强后缀", () => makeWarframe(), "~z4V", "不包含可识别的配装数据"],
    ["同伴仅带增强后缀", () => makeCompanion(), "~z4V", "不包含可识别的配装数据"],
    ["战甲 BUFF 前混入未知数据", () => makeWarframe(), "GOIOGxGlGnGoGmGqHeGp" + "junk_z:G8", "无法识别的数据"],
    ["gun 仅含 ~", () => makeGun("Grakata"), "~", "不包含可识别的配装数据"],
  ];

  for (const [label, make, badCode, expectedError] of badCases) {
    test(label, () => {
      const build = make();
      // 先放入一份合法配装，失败后必须原样保留。
      const goodCode = getBuildCodecKind(build) === "warframe" ? WARFRAME_CODE : getBuildCodecKind(build) === "companion" ? COMPANION_CODE : GUN_GRAKATA_CODE;
      const seeded = decodeBuildCode(build, goodCode);
      expect(seeded.ok).toBe(true);
      const before = snapshot(build);

      // validate 纯函数：失败且不改变状态。
      const validation = validateBuildCode(build, badCode);
      expect(validation.ok).toBe(false);
      if (validation.ok) return;
      expect(validation.error).toContain(expectedError);
      expect(snapshot(build)).toEqual(before);

      const result = decodeBuildCode(build, badCode);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error).toContain(expectedError);
      expect(snapshot(build)).toEqual(before);
      expect(build.miniCode).toBe(before.code);
    });
  }

  test("原 miniCode setter 会抛错的输入，经 codec 变成可读失败且不破坏原配装", () => {
    // 先证明这些输入确实会让原 setter 抛错。
    expect(() => {
      const build = makeGun("Grakata");
      build.miniCode = "0100000000000000";
    }).toThrow();
    expect(() => {
      const build = makeWarframe();
      build.miniCode = "";
    }).toThrow();
    expect(() => {
      const build = makeGun("Grakata");
      build.miniCode = "0000000000000000" + "x".repeat(14);
    }).toThrow();

    const build = makeGun("Grakata");
    seed(build, "Serration");
    build.miniCode = GUN_GRAKATA_CODE;
    const before = snapshot(build);
    for (const bad of ["0100000000000000", "0000000000000000" + "x".repeat(14), "0000000000000000AAAA"]) {
      const result = decodeBuildCode(build, bad);
      expect(result.ok).toBe(false);
      expect(result.error.length).toBeGreaterThan(0);
      expect(snapshot(build)).toEqual(before);
    }
    const warframe = makeWarframe();
    expect(decodeBuildCode(warframe, "").ok).toBe(false);
    expect(warframe.miniCode).toBe("");
  });

  test("嵌套/过深对象与 null/undefined 输入均安全失败", () => {
    const build = makeGun("Grakata");
    seed(build, "Serration");
    build.miniCode = GUN_GRAKATA_CODE;
    const before = snapshot(build);
    for (const bad of [null, undefined, {}, [], () => "", Symbol("code")]) {
      const result = decodeBuildCode(build, bad as any);
      expect(result.ok).toBe(false);
      expect(snapshot(build)).toEqual(before);
    }
  });

  test("非配装目标对象安全失败", () => {
    for (const target of [null, undefined, {}, { miniCode: "x" }, []]) {
      const result = decodeBuildCode(target as any, GUN_GRAKATA_CODE);
      expect(result.ok).toBe(false);
      expect(result.error).toContain("无法识别目标配装");
    }
  });
});

describe("build codec：模式切换与计算状态一致", () => {
  test("modeIndex 在解码前生效，越界值被限制到合法范围", () => {
    const dual = makeGun("Dual Toxocyst");
    const result = decodeBuildCode(dual, GUN_DUAL_TOXOCYST_CODE, { modeIndex: 1 });
    expect(result.ok).toBe(true);
    expect(dual.modeIndex).toBe(1);
    expect(dual.mode.name).toBe("Incarnon Form");
    expect(dual.miniCode).toBe(GUN_DUAL_TOXOCYST_CODE);

    const clamped = makeGun("Dual Toxocyst");
    const clampedResult = decodeBuildCode(clamped, GUN_DUAL_TOXOCYST_CODE, { modeIndex: 99 });
    expect(clampedResult.ok).toBe(true);
    expect(clamped.modeIndex).toBe(1);

    // 非法 modeIndex 不影响其他字段。
    const gun = makeGun("Grakata");
    const gunResult = decodeBuildCode(gun, GUN_GRAKATA_CODE, { modeIndex: -5 });
    expect(gunResult.ok).toBe(true);
    expect(gun.modeIndex).toBe(0);
    expect(gun.mods.filter(Boolean).map((mod: any) => mod.id)).toEqual(GUN_GRAKATA_MOD_IDS);
  });

  test("解码后的计算状态与原 setter 直接载入一致", () => {
    const cases: [string, () => any, string, string][] = [
      ["gun", () => makeGun("Grakata"), GUN_GRAKATA_CODE, "compareDamage"],
      ["gun incarnon", () => makeGun("Dual Toxocyst"), GUN_DUAL_TOXOCYST_CODE, "compareDamage"],
      ["melee", makeClaw, MELEE_CLAW_CODE, "compareDamage"],
      ["amp", makeAmp, AMP_CODE, "compareDamage"],
      ["kitgun", makeKitgun, KITGUN_SPORELACER_CODE, "compareDamage"],
      ["warframe", makeWarframe, WARFRAME_CODE, "compareValue"],
      ["companion", makeCompanion, COMPANION_CODE, "compareValue"],
    ];
    for (const [label, make, code, prop] of cases) {
      const decoded: any = make();
      const result = decodeBuildCode(decoded, code);
      expect(result.ok).toBe(true);
      const direct: any = make();
      direct.miniCode = code;
      expect(decoded[prop]).toBeCloseTo(direct[prop], 8);
      expect(decoded.miniCode).toBe(direct.miniCode);
      // 再次 calcMods 不应改变结果，确认提交后的缓存/修订号一致。
      decoded.calcMods?.();
      expect(decoded[prop]).toBeCloseTo(direct[prop], 8);
      if (label === "warframe") {
        expect(decoded.health).toBeCloseTo(direct.health, 8);
        expect(decoded.armor).toBeCloseTo(direct.armor, 8);
      }
      if (label === "companion") {
        // Carrier 没有攻击武器（attackBuild 为空），只比较面板值；有攻击武器的同伴另由 companion-weapons 测试覆盖。
        expect(decoded.compareValue).toBeCloseTo(direct.compareValue, 8);
      }
    }
  });

  test("类型识别覆盖各配装实现", () => {
    expect(getBuildCodecKind(makeGun("Grakata"))).toBe("gun");
    expect(getBuildCodecKind(makeClaw())).toBe("melee");
    expect(getBuildCodecKind(makeZaw())).toBe("zaw");
    expect(getBuildCodecKind(makeAmp())).toBe("amp");
    expect(getBuildCodecKind(makeKitgun())).toBe("kitgun");
    expect(getBuildCodecKind(makeWarframe())).toBe("warframe");
    expect(getBuildCodecKind(makeCompanion())).toBe("companion");
  });
});
