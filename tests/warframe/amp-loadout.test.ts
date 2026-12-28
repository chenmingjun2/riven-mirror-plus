import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

function makeAmp(code = "143") {
  const amp = new runtime.Amp(`AMP-${code}`);
  return { amp, build: new runtime.AmpModBuild(amp, null, null, true) };
}

describe("增幅器本体与双开火模式", () => {
  test("尚未选择任何部件时也能安全构造，武器选择页不会渲染崩溃", () => {
    const empty = new runtime.Amp(null, null, null);
    expect(empty.modes).toBeUndefined();
    expect(empty.displayName).toBe("Amp");
  });

  test("旧 x43 链接仍可解析，且充能/弹匣不再是 NaN", () => {
    const amp = new runtime.Amp("AMP-x43");
    expect(amp.prism).toBeUndefined();
    expect(amp.scaffold.id).toBe("phahdScaffold");
    expect(amp.modes.length).toBe(1);
    expect(amp.modes[0].name).toBe("Phahd Scaffold");
    expect(amp.magazine).toBe(100);
    expect(Number.isFinite(amp.reload)).toBe(true);
    expect(amp.reload).toBeGreaterThan(0);
  });

  test("完整增幅器同时拥有棱镜主模式和支架副模式", () => {
    const { amp } = makeAmp();
    expect(amp.buildName).toBe("143");
    expect(amp.modes.length).toBe(2);
    expect(amp.modes[0].name).toBe("Raplak Prism");
    expect(amp.modes[0].type).toBe("default");
    expect(amp.modes[1].name).toBe("Phahd Scaffold");
    expect(amp.modes[1].type).toBe("secondary");
    expect(amp.magazine).toBe(100);
    expect(amp.reload).toBeGreaterThan(0);
  });

  test("微尘增幅器与赤风可作为独立预制增幅器进入配卡", () => {
    const mote = new runtime.Amp("AMP-MOTE");
    expect(mote.preset).toBe("mote");
    expect(mote.modes.length).toBe(1);
    expect(mote.modes[0].damage).toEqual([["Void", 240]]);
    expect(mote.modes[0].fireRate).toBe(720);
    expect(mote.modes[0].critChance).toBe(0.2);
    expect(mote.modes[0].critMul).toBe(1.5);
    expect(mote.modes[0].procChance).toBe(0);
    expect(mote.magazine).toBe(100);
    expect(mote.reload).toBeCloseTo(2 + 100 / 30, 8);
    expect(new runtime.AmpModBuild(mote, null, null, true).reloadTime).toBeCloseTo(mote.reload, 8);
    const moteBuild = new runtime.AmpModBuild(mote, null, null, false);
    expect(moteBuild.commonStatusInfo.averageProcQE).toBe(0);
    expect(moteBuild.commonStatusInfo.averageProcsPerHit).toBe(0);

    const sirocco = new runtime.Amp("AMP-SIROCCO");
    expect(sirocco.preset).toBe("sirocco");
    expect(sirocco.modes.length).toBe(2);
    expect(sirocco.modes[0].damage).toEqual([["Void", 2000]]);
    expect(sirocco.modes[0].critChance).toBe(0.4);
    expect(sirocco.modes[0].procChance).toBe(0.2);
    expect(sirocco.modes[1].damage).toEqual([["Void", 3600]]);
    expect(sirocco.modes[1].critChance).toBe(0.8);
    expect(sirocco.modes[1].procChance).toBe(0.5);
    expect(sirocco.magazine).toBe(10);
    expect(sirocco.reload).toBe(2);
    expect(new runtime.AmpModBuild(sirocco, null, null, true).reloadTime).toBe(2);
  });
});

describe("工匠使文物、增幅器赋能、指挥官赋能", () => {
  test("文物 Mod 无普通容量，并正确结算学派联动", () => {
    const { build } = makeAmp();
    expect(build.totalCost).toBe(0);
    build.setArtifactMod(0, "ubri_kaneph");
    expect(build.baseDamageMul).toBeCloseTo(1.6, 10);
    build.setArtifactMod(1, "da_ren");
    expect(build.baseDamageMul).toBeCloseTo(1.7, 10);
    // 同学派不重复计“其他学派”；第二张 Vazarin 才会再 +10%。
    build.setArtifactMod(2, "yar_dal");
    expect(build.baseDamageMul).toBeCloseTo(1.7, 10);
    build.setArtifactMod(2, "lorun_tash");
    expect(build.baseDamageMul).toBeCloseTo(1.7, 10);
    build.setArtifactMod(2, "evir_ti");
    expect(build.baseDamageMul).toBeCloseTo(1.8, 10);
    expect(build.artifactSynergies).toEqual([expect.objectContaining({ mod: expect.objectContaining({ id: "ubri_kaneph" }), count: 2, value: 20 })]);
    expect(build.artifactModIds.length).toBeLessThanOrEqual(5);
    expect(build.totalCost).toBe(0);
  });

  test("文物 Mod 不可重复，超过五张会被槽位限制", () => {
    const { build } = makeAmp();
    build.setArtifactMod(0, "sil_tabol");
    build.setArtifactMod(1, "sil_tabol");
    expect(build.artifactModIds).toEqual(["sil_tabol"]);
    for (let i = 1; i < 5; i++) build.setArtifactMod(i, runtime.ArtifactModDatabase[i + 1].id);
    expect(build.artifactModIds.length).toBe(5);
    build.setArtifactMod(5, "da_ren");
    expect(build.artifactModIds.length).toBe(5);
  });

  test("Sil-Tabol 的触发伤害按 Vazarin 张数增加，Omn-Evi 的暴伤按 Zenurik 张数增加", () => {
    const { build } = makeAmp();
    build.setArtifactMod(0, "sil_tabol");
    build.setArtifactMod(1, "da_ren");
    expect(build.procDamageMul).toBeCloseTo(1.15, 10);
    build.setArtifactMod(2, "yar_dal");
    expect(build.procDamageMul).toBeCloseTo(1.3, 10);

    const second = makeAmp().build;
    second.setArtifactMod(0, "omn_evi");
    const critWithOne = second.critMul;
    second.setArtifactMod(1, "vik_anam");
    expect(second.critMul).toBeGreaterThan(critWithOne);
    expect(second.critMul - critWithOne).toBeCloseTo(critWithOne * 0.1, 8);
  });

  test("增幅器赋能 98% 转换、弹药效率与条件赋能开关生效", () => {
    const { build } = makeAmp();
    const baseAmmo = build.ammoCost;
    build.setAmpArcane(0, "vJ"); // Virtuos Forge
    expect(build.baseDmg.find(([type]) => type === "Heat")?.[1]).toBeCloseTo(0.98, 8);
    expect(build.baseDmg.find(([type]) => type === "Void")?.[1]).toBeCloseTo(0.02, 8);

    build.setAmpArcane(0, "vD"); // Virtuos Strike
    const crit = build.critMul;
    const buff = build.ampArcanes[0];
    build.setAmpArcane(1, "etB"); // Eternal Logistics +75% ammo efficiency
    expect(build.ammoCost).toBeCloseTo(baseAmmo * 0.25, 8);
    buff.layer = 0;
    build.calcMods();
    expect(build.critMul).toBeLessThan(crit);
  });

  test("Magus Melt 按层数增加火焰伤害，文物赋能弹药效率进入面板", () => {
    const { build } = makeAmp();
    build.setOperatorArcane(0, "mP");
    expect(build.heatMul).toBeCloseTo(2.1, 8);
    build.operatorArcanes[0].layer = 2;
    build.calcMods();
    expect(build.heatMul).toBeCloseTo(0.6, 8);
    build.setArtifactArcane("ziB");
    expect(build.ammoEfficiency).toBeCloseTo(0.18, 8);
  });

  test("Vik-Anam 的最大能量与 Madurai 联动分别进入能量上限和充能速率，不改充能延迟", () => {
    const { build } = makeAmp();
    const baseReload = build.reloadTime;
    build.setArtifactMod(0, "vik_anam");
    expect(build.magazineSize).toBe(130);
    expect(build.reloadTime).toBeCloseTo(2 + 130 / 30, 8);
    expect(build.reloadTime).toBeGreaterThan(baseReload);
    build.setArtifactMod(1, "sil_tabol");
    expect(build.ampChargeDelay).toBe(2);
    expect(build.ampChargeRate).toBeCloseTo(31.5, 8);
    expect(build.reloadTime).toBeCloseTo(2 + 130 / 31.5, 8);
    expect(build.reloadTime).toBeLessThan(2 + 130 / 30);
  });

  test("增幅器充能词条与普通枪械的弹匣/装填词条完全隔离", () => {
    const { build } = makeAmp("143");
    expect(build.ampChargeDelay).toBe(2);
    expect(build.ampChargeRate).toBe(30);
    // 普通枪械的 F(+100% 装填速度) 和 L(+100% 弹匣) 不应改变增幅器能量池。
    build.applyProp(null, "F", 100);
    build.applyProp(null, "L", 100);
    expect(build.reloadSpeedMul).toBe(2);
    expect(build.magazineSize).toBe(100);
    expect(build.ampChargeDelay).toBe(2);
    expect(build.ampChargeRate).toBe(30);
    expect(build.reloadTime).toBeCloseTo(2 + 100 / 30, 8);

    // Virtuos Null 是增幅器专属充能速率词条，不是普通武器的装填速度。
    build.setAmpArcane(0, "vA");
    expect(build.ampChargeRate).toBe(36);
    expect(build.ampChargeDelay).toBe(2);
    expect(build.reloadSpeedMul).toBe(1);
    expect(build.reloadTime).toBeCloseTo(2 + 100 / 36, 8);
    build.setConditionalPolicy("untriggered");
    expect(build.ampChargeRate).toBe(30);
    expect(build.ampChargeDelay).toBe(2);
  });

  test("曲柄的充能延迟与充能速率是独立的基础加点", () => {
    const brace = (index: number) =>
      new runtime.AmpModBuild(new runtime.Amp(runtime.AmpPrismData[0], runtime.AmpScaffoldData[3], runtime.AmpBraceData[index - 1]), null, null, true);
    expect(brace(1).magazineSize).toBe(140);
    expect(brace(2).ampChargeDelay).toBe(1);
    expect(brace(2).ampChargeRate).toBe(30);
    expect(brace(4).magazineSize).toBe(120);
    expect(brace(4).ampChargeRate).toBe(45);
    expect(brace(4).ampChargeDelay).toBe(2);
    expect(brace(5).magazineSize).toBe(200);
    expect(brace(5).ampChargeDelay).toBe(4);
    expect(brace(6).magazineSize).toBe(80);
    expect(brace(6).ampChargeDelay).toBe(0.5);
  });

  test("候选收益系数以“清空该槽”为基准，当前装备也能看到贡献", () => {
    const { build } = makeAmp();
    expect(build.testArtifactMod(0, "ubri_kaneph")).toBeCloseTo(0.6, 8);
    build.setArtifactMod(0, "ubri_kaneph");
    // 当前装备的选项仍显示它对空槽的贡献，而不是自己和自己比的 0%。
    expect(build.testArtifactMod(0, "ubri_kaneph")).toBeCloseTo(0.6, 8);
    build.setArtifactMod(1, "da_ren");
    expect(build.testArtifactMod(0, "ubri_kaneph")).toBeCloseTo(0.7, 8);
    expect(build.testAmpArcane(0, "vD")).toBeGreaterThan(0);
    expect(build.testOperatorArcane(0, "mP")).toBeGreaterThan(0);
    expect(build.testOperatorArcane(0, "mN")).toBe(0);
  });

  test("实时更换曲柄会更新 URL 与属性，并给出相对无曲柄的收益系数", () => {
    const { amp, build } = makeAmp("143");
    const beforeCrit = build.critChance;
    const lohrinGain = build.testAmpPart("brace", 3);
    const certusGain = build.testAmpPart("brace", 7);
    expect(lohrinGain).toBeGreaterThan(0);
    expect(certusGain).toBeGreaterThan(0);
    build.setAmpPart("brace", 7);
    expect(build.weapon).toBe(amp);
    expect(amp.url).toBe("AMP-147");
    expect(build.critChance).toBeGreaterThan(beforeCrit);

    build.setAmpPart("prism", 2);
    expect(amp.url).toBe("AMP-247");
    expect(build.weapon.modes[0].name).toBe("Shwaak Prism");
    expect(build.testAmpPart("prism", 2)).toBeCloseTo(0, 10);
    expect(build.testAmpPart("prism", 1)).not.toBe(0);
  });

  test("Lohrin/Certus 的暴击率只对 Pencha、Klebrik 支架生效，触发几率仍作用于全部支架", () => {
    const lohrin = new runtime.Amp("AMP-143");
    expect(lohrin.modes[0].critChance).toBeCloseTo(0.5, 10);
    expect(lohrin.modes[1].critChance).toBeCloseTo(0.34, 10);
    expect(lohrin.modes[1].procChance).toBeCloseTo(0.24, 10);

    const certus = new runtime.Amp("AMP-147");
    expect(certus.modes[0].critChance).toBeCloseTo(0.58, 10);
    expect(certus.modes[1].critChance).toBeCloseTo(0.34, 10);
    expect(certus.modes[1].procChance).toBeCloseTo(0.12, 10);

    for (const scaffold of runtime.AmpScaffoldData) {
      const amp = new runtime.Amp(runtime.AmpPrismData[0], scaffold, runtime.AmpBraceData[2]);
      const scaffoldMode = amp.modes[1];
      expect(runtime.braceCritAppliesToScaffold(scaffold, 0.12)).toBe(["Pencha Scaffold", "Klebrik Scaffold"].includes(scaffold.name));
      expect(scaffoldMode.critChance).toBeCloseTo(scaffold.critChance + (["Pencha Scaffold", "Klebrik Scaffold"].includes(scaffold.name) ? 0.12 : 0), 10);
      expect(scaffoldMode.procChance).toBeCloseTo(scaffold.procChance + 0.12, 10);
    }
    expect(runtime.AMP_SCAFFOLDS_WITHOUT_BRACE_CRIT.size).toBe(5);
  });

  test("棱镜与支架各按自己的开火模式计算绝对 DPS，供选择器默认排序", () => {
    const { build } = makeAmp("143");
    const prisms = runtime.AmpPrismData.map(part => [part.name, build.ampPartDps("prism", part.index)] as [string, number]).sort((a, b) => b[1] - a[1]);
    const scaffolds = runtime.AmpScaffoldData.map(part => [part.name, build.ampPartDps("scaffold", part.index)] as [string, number]).sort(
      (a, b) => b[1] - a[1]
    );
    expect(prisms.map(([name]) => name)).toEqual(["Raplak Prism", "Cantic Prism", "Rahn Prism", "Shwaak Prism", "Granmu Prism", "Klamora Prism", "Lega Prism"]);
    expect(scaffolds.map(([name]) => name)).toEqual([
      "Pencha Scaffold",
      "Shraksun Scaffold",
      "Phahd Scaffold",
      "Propa Scaffold",
      "Exard Scaffold",
      "Dissic Scaffold",
      "Klebrik Scaffold",
    ]);
    expect(prisms[0][1]).toBeCloseTo(7280.899, 2);
    expect(scaffolds[0][1]).toBeCloseTo(8301.064, 2);

    // 当前正在看副模式时，棱镜候选仍按主模式 DPS 排名，不会全部变成 0%。
    build.modeIndex = 1;
    build.calcMods();
    expect(build.ampPartDps("prism", 1)).toBeCloseTo(7280.899, 2);
    expect(build.ampPartDps("scaffold", 1)).toBeCloseTo(8301.064, 2);
    expect(build.testAmpPart("prism", 1)).toBeCloseTo(0, 10);
  });

  test("新 miniCode 可往返，旧赋能 BUFF 链接可迁入正式槽位", () => {
    const { build } = makeAmp();
    build.setFocusSchool("zenurik");
    build.setArtifactMod(0, "sil_tabol");
    build.setArtifactMod(1, "da_ren");
    build.setArtifactArcane("ziB");
    build.setAmpArcane(0, "vJ");
    build.setAmpArcane(1, "vD");
    build.setOperatorArcane(0, "mP");
    const code = build.miniCode;
    const roundtrip = makeAmp().build;
    roundtrip.miniCode = code;
    expect(roundtrip.focusSchool).toBe("zenurik");
    expect(roundtrip.artifactModIds).toEqual(["sil_tabol", "da_ren"]);
    expect(roundtrip.artifactArcane?.data.id).toBe("ziB");
    expect(roundtrip.ampArcanes.map(item => item?.data.id)).toEqual(["vJ", "vD"]);
    expect(roundtrip.operatorArcanes.map(item => item?.data.id)).toEqual(["mP", undefined]);
    expect(roundtrip.compareDamage).toBeCloseTo(build.compareDamage, 7);

    const legacy = makeAmp().build;
    legacy.applyBuff(new runtime.Buff(runtime.BuffList.find(item => item.id === "vA")));
    const legacyCode = legacy.miniCode;
    const migrated = makeAmp().build;
    migrated.miniCode = legacyCode;
    expect(migrated.ampArcanes[0]?.data.id).toBe("vA");
    expect(migrated.buffs.length).toBe(0);
    expect(migrated.compareDamage).toBeCloseTo(legacy.compareDamage, 7);
  });

  test("每张文物 Mod 与赋能都带规则来源和建模状态，文物效果不再使用旧属性码", () => {
    expect(runtime.ArtifactModDatabase.length).toBe(20);
    for (const mod of runtime.ArtifactModDatabase) {
      expect(mod.meta?.source?.label).toContain("Warframe Wiki");
      expect(mod.meta?.source?.url).toContain("wiki.warframe.com");
      expect(mod.meta?.source?.verified).toBe(false);
      expect(["modeled", "conditional", "unmodeled"]).toContain(mod.meta?.modeling);
      for (const effect of mod.effects) {
        expect(effect.target).toBe("amp");
        expect(effect.stat.startsWith("amp")).toBe(true);
        expect(effect.operation === "relative" || effect.operation === "multiply").toBe(true);
        expect((effect as any).prop).toBeUndefined();
      }
    }
    for (const id of [...runtime.AmpArcaneIds, ...runtime.OperatorArcaneIds, ...runtime.ArtifactArcaneIds]) {
      const info = runtime.ArcaneInfoMap[id];
      expect(info?.meta?.source?.label).toContain("Warframe Wiki");
      expect(info?.meta?.modeling).toBeTruthy();
    }
    expect(runtime.ArtifactModDatabase.find(mod => mod.id === "sil_tabol")?.meta.modeling).toBe("modeled");
    expect(runtime.ArtifactModDatabase.find(mod => mod.id === "hok_kaal")?.meta.modeling).toBe("conditional");
    expect(runtime.ArtifactModDatabase.find(mod => mod.id === "yar_dal")?.meta.modeling).toBe("unmodeled");
    expect(runtime.ArcaneInfoMap.vD.meta.modeling).toBe("conditional");
    expect(runtime.ArcaneInfoMap.vG.meta.modeling).toBe("modeled");
    expect(runtime.ArcaneInfoMap.mA.meta.modeling).toBe("unmodeled");
    expect(runtime.ArcaneInfoMap.mA.meta.source.label).toContain("Magus Vigor");
  });

  test("类型化 resolver 按学派计数，并只在满层上限策略下计入 Hok-Kaal 的条件倍率", () => {
    const { build } = makeAmp();
    const base = build.compareDamage;
    build.setArtifactMod(0, "hok_kaal");
    expect(build.compareDamage).toBeCloseTo(base, 8);
    build.setConditionalPolicy("assumed_max");
    expect(build.compareDamage).toBeCloseTo(base * 3, 8);
    const code = build.miniCode;
    expect(code).toContain("~Passumed_max");
    const restored = makeAmp().build;
    restored.miniCode = code;
    expect(restored.conditionalPolicy).toBe("assumed_max");
    expect(restored.compareDamage).toBeCloseTo(build.compareDamage, 8);
    expect(build.artifactMods[0].meta.source.url).toContain("Hok-Kaal");
    build.setConditionalPolicy("untriggered");
    expect(build.compareDamage).toBeCloseTo(base, 8);
  });

  test("条件效果策略对触发型增幅器赋能与可叠层 Magus Melt 都有确定语义", () => {
    const { build } = makeAmp();
    const baseCritMul = build.critMul;
    build.setAmpArcane(0, "vD");
    const activeCritMul = build.critMul;
    expect(activeCritMul).toBeGreaterThan(baseCritMul);
    build.setConditionalPolicy("untriggered");
    expect(build.critMul).toBeCloseTo(baseCritMul, 10);
    build.setConditionalPolicy("assumed_max");
    expect(build.critMul).toBeCloseTo(activeCritMul, 10);
    build.setAmpArcaneLayer(0, 0);
    expect(build.critMul).toBeCloseTo(activeCritMul, 10);
    build.setConditionalPolicy("configured");
    expect(build.critMul).toBeCloseTo(baseCritMul, 10);

    build.setOperatorArcane(0, "mP");
    build.setOperatorArcaneLayer(0, 2);
    expect(build.heatMul).toBeCloseTo(0.6, 8);
    const configuredMeltGain = build.testCurrentOperatorArcane(0);
    expect(configuredMeltGain).toBeGreaterThan(0);
    build.setConditionalPolicy("untriggered");
    expect(build.heatMul).toBe(0);
    expect(build.testCurrentOperatorArcane(0)).toBe(0);
    build.setConditionalPolicy("assumed_max");
    expect(build.heatMul).toBeCloseTo(2.1, 8);
    expect(build.testCurrentOperatorArcane(0)).toBeGreaterThan(configuredMeltGain);
    build.setConditionalPolicy("configured");
    expect(build.heatMul).toBeCloseTo(0.6, 8);
  });

  test("规范化身份忽略文物槽与赋能槽的排列，但区分策略、学派与模式", () => {
    const first = makeAmp("143").build;
    const second = makeAmp("143").build;
    first.setArtifactMod(0, "sil_tabol");
    first.setArtifactMod(1, "da_ren");
    first.setAmpArcane(0, "vD");
    first.setAmpArcane(1, "vJ");
    first.setOperatorArcane(0, "mP");
    first.setOperatorArcane(1, "mA");
    second.setArtifactMod(0, "da_ren");
    second.setArtifactMod(1, "sil_tabol");
    second.setAmpArcane(0, "vJ");
    second.setAmpArcane(1, "vD");
    second.setOperatorArcane(0, "mA");
    second.setOperatorArcane(1, "mP");
    expect(second.canonicalKey).toBe(first.canonicalKey);
    second.setConditionalPolicy("assumed_max");
    expect(second.canonicalKey).not.toBe(first.canonicalKey);
    second.setConditionalPolicy("configured");
    second.setFocusSchool("zenurik");
    expect(second.canonicalKey).not.toBe(first.canonicalKey);
    second.setFocusSchool("madurai");
    second.modeIndex = 1;
    expect(second.canonicalKey).not.toBe(first.canonicalKey);
  });

  test("收益缓存命中不重算，calcMods 后失效；同槽基准配卡只构建一次", () => {
    const { build } = makeAmp("143");
    const cache = (build as any)._gainCache as Map<string, number>;
    const bases = (build as any)._selectionBaseCache as Map<string, any>;
    expect(cache.size).toBe(0);
    const a = build.testArtifactMod(0, "ubri_kaneph");
    const b = build.testArtifactMod(0, "omn_evi");
    expect(a).not.toBe(b);
    expect(cache.size).toBe(2);
    expect(bases.size).toBe(1);
    expect(build.testArtifactMod(0, "ubri_kaneph")).toBe(a);
    expect(cache.size).toBe(2);
    expect(bases.size).toBe(1);
    const revision = build.buildRevision;
    build.calcMods();
    expect(build.buildRevision).toBe(revision + 1);
    expect(cache.size).toBe(0);
    expect(bases.size).toBe(0);
    expect(build.testArtifactMod(0, "ubri_kaneph")).toBeCloseTo(a, 10);
  });

  test("弹药效率 48% 时仍按原始 20 点消耗检查开火门槛，持续伤害使用修正后的射速", () => {
    const amp = new runtime.Amp("AMP-146");
    const build = new runtime.AmpModBuild(amp, null, null, false);
    build.miniCode = "fmadurai~Mubri_kaneph,hayan_dabor,omn_evi,vikla_safor,vik_anam~QziB:1~AvD:1,vE:1~OmP:7,~Pconfigured";
    // 法德支架是副开火模式，原始单发消耗 20。
    build.modeIndex = 1;
    build.calcMods();

    expect(build.ammoEfficiency).toBeCloseTo(0.48, 8);
    expect(build.baseAmmoCost).toBe(20);
    expect(build.ammoCost).toBeCloseTo(10.4, 8);
    expect(build.magazineSize).toBe(104);
    // 满能量 104：84 / 10.4 只能再射 8 发，所以总共 9 发；旧算法会算成 10 发。
    expect(build.shotsPerMagazine).toBe(9);
    expect(build.effectiveMagazineSize).toBe(9);
    expect(Math.floor(build.magazineSize / build.ammoCost)).toBe(10);

    const f = build.fireRate;
    const r = build.reloadTime;
    expect(build.sustainedFireRate).toBeCloseTo((9 * f) / (8 + Math.max(1, r * f)), 8);
    expect(build.sustainedFireRate).toBeLessThan((10 * f) / (9 + Math.max(1, r * f)));
    expect(build.weakPointSustainedDamage).toBeCloseTo(build.weakPointDamage * build.sustainedfirstAmmoMul * build.sustainedFireRate, 8);
  });
});
