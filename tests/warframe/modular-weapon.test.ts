import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();

function makeKitgun(chamberIndex = 0, mode: "primary" | "secondary" = "secondary") {
  const chamber = runtime.KitgunChamberData[chamberIndex];
  const grip = runtime.Kitgun.defaultGrip(chamber, mode);
  const loader = runtime.KitgunLoaderData[14];
  const weapon = new runtime.Kitgun(chamber, grip, loader);
  return { weapon, build: new runtime.KitgunModBuild(weapon, null, null, true) };
}

function makeZaw(strikeIndex = 0) {
  const weapon = new runtime.Zaw(runtime.ZawStrikeData[strikeIndex], runtime.ZawGripData[0], runtime.ZawLinksData[0]);
  return { weapon, build: new runtime.ZawModBuild(weapon, null, null, true) };
}

describe("组合武器类型与 MOD 卡池", () => {
  test("组合枪握把决定主/副武器，主武器按枪膛走步枪或霰弹枪池", () => {
    const catchmoon = makeKitgun(0, "primary").weapon;
    expect(catchmoon.isKitgun).toBe(true);
    expect(catchmoon.isGun).toBe(true);
    expect(catchmoon.tags.has("Primary", "Shotgun", "Kitgun")).toBe(true);
    expect(catchmoon.mod).toBe(runtime.MainTag.Shotgun);
    expect(catchmoon.arcaneSlots).toEqual(["primary"]);

    const gaze = makeKitgun(1, "primary").weapon;
    expect(gaze.tags.has("Primary", "Rifle", "Kitgun")).toBe(true);
    expect(gaze.mod).toBe(runtime.MainTag.Rifle);
    expect(gaze.arcaneSlots).toEqual(["primary"]);

    const secondary = makeKitgun(0, "secondary").weapon;
    expect(secondary.isKitgun).toBe(true);
    expect(secondary.tags.has("Secondary", "Kitgun")).toBe(true);
    expect(secondary.mod).toBe(runtime.MainTag.Secondary);
    expect(secondary.arcaneSlots).toEqual(["secondary"]);
  });

  test("ZAW 始终为近战，并拥有独立的近战赋能槽", () => {
    const { weapon } = makeZaw();
    expect(weapon.isZaw).toBe(true);
    expect(weapon.isMelee).toBe(true);
    expect(weapon.mod).toBe(runtime.MainTag.Zaw);
    expect(weapon.tags.has("Melee", "ZAW", "Dagger")).toBe(true);
    expect(weapon.arcaneSlots).toEqual(["melee"]);
  });

  test("普通武器赋能池不会混入组合枪/ZAW 专属赋能", () => {
    for (const mode of ["primary", "secondary"] as const) {
      const weapon = makeKitgun(0, mode).weapon;
      const arcanes = runtime.getArcanesForWeapon(weapon);
      expect(arcanes.length).toBeGreaterThan(0);
      expect(arcanes.every((arcane: any) => !runtime.ModularArcaneIdSet.has(arcane.id))).toBe(true);
      expect(arcanes.every((arcane: any) => arcane.slot === weapon.arcaneSlot)).toBe(true);
    }
    const zawArcanes = runtime.getArcanesForWeapon(makeZaw().weapon);
    expect(zawArcanes.length).toBeGreaterThan(0);
    expect(zawArcanes.every((arcane: any) => arcane.slot === "melee")).toBe(true);
    expect(zawArcanes.some((arcane: any) => arcane.id.startsWith("exodia"))).toBe(false);
  });
});

describe("组合枪实时部件与特殊赋能", () => {
  test("孢射把弹头冲击与范围毒素拆成两个可切换模式", () => {
    for (const mode of ["primary", "secondary"] as const) {
      const { weapon, build } = makeKitgun(4, mode);
      expect(weapon.modes.length).toBe(2);
      expect(weapon.modes[0].name).toBe("Projectile Impact");
      expect(weapon.modes[0].damage.every(([type]: [string, number]) => type === "Impact")).toBe(true);
      expect(weapon.modes[1].type).toBe("area");
      expect(weapon.modes[1].damage.every(([type]: [string, number]) => type === "Toxin")).toBe(true);
      expect(weapon.modes[1].radius).toBe(mode === "primary" ? 2.1 : 4.7);
      expect(weapon.modes[1].falloff).toEqual(mode === "primary" ? [0, 2.1, 0.2] : [0, 4.7, 0.5]);
      expect(build.modeIndex).toBe(0);
      expect(build.isAreaDamageMode).toBe(false);
      build.modeIndex = 1;
      expect(build.isAreaDamageMode).toBe(true);
    }

    // 副武器孢射 + 重拳：冲击/毒素分别落到对应模式，且数值与游戏面板拆分一致。
    const secondary = makeKitgun(4, "secondary").weapon;
    expect(secondary.modes[0].damage).toEqual([["Impact", 261]]);
    expect(secondary.modes[1].damage).toEqual([["Toxin", 403]]);
  });

  test("凝目主武器与墓指主/副武器也拆分直击和范围伤害", () => {
    const gaze = makeKitgun(1, "primary").weapon;
    expect(gaze.modes.map((mode: any) => mode.name)).toEqual(["Beam", "Area of Effect"]);
    expect(gaze.modes[1].type).toBe("area");
    expect(gaze.modes[1].radius).toBe(3);
    expect(gaze.modes[1].falloff).toEqual([0, 3, 0]);
    expect(gaze.modes[1].damage).toEqual(gaze.modes[0].damage);
    expect(gaze.modes[1].range).toBeUndefined();

    // 副武器墓指 + 重拳：Impact 12+20、Puncture 5+20、Radiation 43+4×20。
    const tombfingerSecondary = makeKitgun(3, "secondary").weapon;
    expect(tombfingerSecondary.modes.length).toBe(2);
    expect(tombfingerSecondary.modes.map((mode: any) => mode.name)).toEqual(["Projectile Impact", "Explosion"]);
    expect(tombfingerSecondary.modes[0].damage).toEqual([
      ["Impact", 32],
      ["Puncture", 25],
      ["Radiation", 23.985],
    ]);
    expect(tombfingerSecondary.modes[1].damage).toEqual([["Radiation", 99.015]]);
    expect(tombfingerSecondary.modes[1].radius).toBe(1.9);
    expect(tombfingerSecondary.modes[1].falloff).toEqual([0, 1.9, 0.3]);

    // 主武器墓指 + 急躁：快速射击直击、快速射击爆炸、蓄力射击爆炸。
    const brash = runtime.KitgunGripData.find((grip: any) => grip.name === "Brash");
    const tombfingerPrimary = new runtime.Kitgun(runtime.KitgunChamberData[3], brash, runtime.KitgunLoaderData[14]);
    expect(tombfingerPrimary.modes.map((mode: any) => mode.name)).toEqual(["Quick Shot", "Quick Shot Explosion", "Charged Shot Explosion"]);
    expect(tombfingerPrimary.modes[0].damage).toEqual([
      ["Puncture", 30],
      ["Radiation", 8],
    ]);
    expect(tombfingerPrimary.modes[1].damage).toEqual([["Radiation", 30]]);
    expect(tombfingerPrimary.modes[2].damage).toEqual([["Radiation", 412]]);
    expect(tombfingerPrimary.modes[2].type).toBe("charge");
    expect(tombfingerPrimary.modes[2].fireRate).toBeCloseTo(120, 5);
    expect(tombfingerPrimary.modes[2].radius).toBe(6.2);

    // 震颤握把：蓄力 1.4s，快速爆炸 108，蓄力爆炸 490。
    const tremor = runtime.KitgunGripData.find((grip: any) => grip.name === "Tremor");
    const tombfingerTremor = new runtime.Kitgun(runtime.KitgunChamberData[3], tremor, runtime.KitgunLoaderData[14]);
    expect(tombfingerTremor.modes[0].chargeTime).toBe(1.4);
    expect(tombfingerTremor.modes[1].damage).toEqual([["Radiation", 108]]);
    expect(tombfingerTremor.modes[2].damage).toEqual([["Radiation", 490]]);
    expect(tombfingerTremor.modes[2].fireRate).toBeCloseTo(60 / 1.4, 5);
  });

  test("其余没有直击/范围拆分的组合枪保持单模式", () => {
    expect(makeKitgun(0, "primary").weapon.modes.length).toBe(1);
    expect(makeKitgun(0, "secondary").weapon.modes.length).toBe(1);
    expect(makeKitgun(1, "secondary").weapon.modes.length).toBe(1);
    expect(makeKitgun(2, "primary").weapon.modes.length).toBe(1);
    expect(makeKitgun(2, "secondary").weapon.modes.length).toBe(1);
  });

  test("握把收益系数 =（枪膛基础总伤害 + 握把伤害修正）× 握把射速", () => {
    const sporelacer = runtime.KitgunChamberData.find((chamber: any) => chamber.name === "Sporelacer");
    const brash = runtime.KitgunGripData.find((grip: any) => grip.name === "Brash");
    const haymaker = runtime.KitgunGripData.find((grip: any) => grip.name === "Haymaker");
    const benefit = runtime.kitgunGripBenefit(sporelacer, brash);
    // Brash 是主武器握把，取 Sporelacer 主武器基础总伤害 90。
    expect(benefit.baseDamage).toBe(90);
    expect(benefit.damageAdd).toBe(0);
    expect(benefit.fireRate).toBeCloseTo(340 / 60, 8);
    expect(benefit.coefficient).toBeCloseTo(90 * (340 / 60), 8);

    // 副武器握把取副武器基础总伤害 64。
    const secondary = runtime.kitgunGripBenefit(sporelacer, haymaker);
    expect(secondary.baseDamage).toBe(64);
    expect(secondary.damageAdd).toBe(300);
    expect(secondary.fireRate).toBeCloseTo(70 / 60, 8);
    expect(secondary.coefficient).toBeCloseTo((64 + 300) * (70 / 60), 8);
  });

  test("握把候选按当前组装方式筛选，切换组装方式会换成对应默认握把", () => {
    const { weapon, build } = makeKitgun(0, "secondary");
    expect(build.partChoices("grip").every((grip: any) => grip.type === "Secondary")).toBe(true);
    expect(build.partChoices("grip").length).toBe(5);
    expect(build.kitgunMode).toBe("secondary");

    build.setKitgunMode("primary");
    expect(weapon.mode).toBe("primary");
    expect(weapon.grip.type).toBe("Primary");
    expect(build.partChoices("grip").every((grip: any) => grip.type === "Primary")).toBe(true);
    expect(weapon.url).toBe(`KITGUN-${weapon.chamber.name}-${weapon.grip.name}-${weapon.loader.name}`);
  });

  test("握把切换到另一形态会清空普通 MOD 与普通赋能，但保留专属赋能", () => {
    const { build } = makeKitgun(0, "secondary");
    const hornet = runtime.NormalModDatabase.find((mod: any) => mod.id === "Hornet Strike");
    const secondaryArcanes = runtime.getArcanesForWeapon(build.weapon);
    build.mods = [hornet];
    build.arcane = secondaryArcanes[0];
    build.arcaneStacks = 1;
    build.setSpecialArcane("pax_bolt");

    // 同形态换握把只换部件，不应清空配卡。
    const anotherSecondary = build.partChoices("grip").find((grip: any) => grip.index !== build.weapon.grip.index);
    build.setPart("grip", anotherSecondary.index);
    expect(build.mods.filter(Boolean).length).toBe(1);
    expect(build.arcane?.id).toBe(secondaryArcanes[0].id);
    expect(build.specialArcane?.id).toBe("pax_bolt");

    // 直接选择主武器握把：形态变化，普通 MOD / 普通赋能清空，专属赋能保留。
    const primaryGrip = runtime.KitgunGripData.find((grip: any) => grip.type === "Primary");
    build.setPart("grip", primaryGrip.index);
    expect(build.weapon.mode).toBe("primary");
    expect(build.mods.filter(Boolean).length).toBe(0);
    expect(build.arcane).toBeNull();
    expect(build.arcaneStacks).toBe(0);
    expect(build.specialArcane?.id).toBe("pax_bolt");

    // 顶部模式按钮切换同样必须清空普通配置。
    const rifleMod = runtime.NormalModDatabase.find((mod: any) => mod.id === "Serration");
    build.mods = [rifleMod];
    build.arcane = runtime.getArcanesForWeapon(build.weapon)[0];
    build.setKitgunMode("secondary");
    expect(build.weapon.mode).toBe("secondary");
    expect(build.mods.filter(Boolean).length).toBe(0);
    expect(build.arcane).toBeNull();
  });

  test("部件候选收益以当前整套配卡为基准，且可被类型检查与缓存区分", () => {
    const { build } = makeKitgun(0, "secondary");
    expect(build.testPart("chamber", build.weapon.chamber.index)).toBeCloseTo(0, 10);
    const gains = build.partChoices("chamber").map((part: any) => build.testPart("chamber", part.index));
    expect(gains.every(Number.isFinite)).toBe(true);
    expect(gains).toContain(0);
    expect(gains.some((gain: number) => Math.abs(gain) > 1e-9)).toBe(true);

    const currentLoader = build.weapon.loader.index;
    const before = build.weapon.defaultMode.fireRate;
    const otherLoader = build.partChoices("loader").find((loader: any) => loader.index !== currentLoader);
    build.setPart("loader", otherLoader.index);
    expect(build.weapon.loader.index).toBe(otherLoader.index);
    expect(build.weapon.defaultMode.fireRate).toBe(before);
    expect(build.weapon.url).toBe(`KITGUN-${build.weapon.chamber.name}-${build.weapon.grip.name}-${build.weapon.loader.name}`);
  });

  test("组合枪专属赋能只接受 Pax / Residual，并能随配卡链接往返", () => {
    const { weapon, build } = makeKitgun(1, "primary");
    expect(build.specialArcaneChoices.length).toBe(8);
    expect(build.specialArcaneChoices.every((arcane: any) => arcane.weaponKind === "kitgun")).toBe(true);
    build.setSpecialArcane("pax_bolt");
    expect(build.specialArcane?.id).toBe("pax_bolt");
    const code = build.miniCode;
    expect(code).toContain("Xpax_bolt");

    const restored = new runtime.KitgunModBuild(weapon, null, null, true);
    restored.miniCode = code;
    expect(restored.specialArcane?.id).toBe("pax_bolt");
    restored.setSpecialArcane("exodia_force");
    expect(restored.specialArcane).toBeNull();
    restored.setSpecialArcane("residual_boils");
    expect(restored.miniCode).toContain("Xresidual_boils");
  });
});

describe("ZAW 实时部件与特殊赋能", () => {
  test("更换握柄会同步双手姿态、标签、范围与 URL", () => {
    const { weapon, build } = makeZaw(0);
    const oneHandStance = weapon.stance;
    expect(oneHandStance).toBe("Dagger");
    const twoHandGrip = build.partChoices("grip").find((grip: any) => grip.twoHand);
    build.setPart("grip", twoHandGrip.idx);
    expect(weapon.grip.idx).toBe(twoHandGrip.idx);
    expect(weapon.stance).toBe(weapon.strike.twoHand.type);
    expect(weapon.tags.has("Melee", "ZAW", weapon.stance)).toBe(true);
    expect(weapon.url).toBe(`ZAW-${weapon.strike.idx}-${weapon.grip.idx}-${weapon.links.idx}`);
  });

  test("击打部/握柄部/环接部都支持候选收益排序", () => {
    const { build } = makeZaw(0);
    for (const kind of ["strike", "grip", "links"] as const) {
      const current = (build.weapon as any)[kind];
      const currentId = kind === "strike" || kind === "grip" || kind === "links" ? current.idx : "";
      expect(build.testPart(kind, currentId)).toBeCloseTo(0, 10);
      const gains = build.partChoices(kind).map((part: any) => build.testPart(kind, part.idx));
      expect(gains.every(Number.isFinite)).toBe(true);
      expect(gains).toContain(0);
      expect(gains.some((gain: number) => Math.abs(gain) > 1e-9)).toBe(true);
    }
  });

  test("握柄收益系数按成品伤害 × 攻速计算", () => {
    const strike = runtime.ZawStrikeData.find((item: any) => item.name === "Balla");
    const peye = runtime.ZawGripData.find((item: any) => item.name === "Peye");
    const korb = runtime.ZawGripData.find((item: any) => item.name === "Korb");
    const jai = runtime.ZawLinksData.find((item: any) => item.name === "Jai");

    const peyeBenefit = runtime.zawGripBenefit(strike, peye, null);
    expect(peyeBenefit.baseDamage).toBe(224);
    expect(peyeBenefit.damageAdd).toBe(-4);
    expect(peyeBenefit.attackSpeed).toBeCloseTo((60 + strike.speed) / 60, 8);
    expect(peyeBenefit.coefficient).toBeCloseTo(220 * ((60 + strike.speed) / 60), 8);

    // 环接部会同时进入当前伤害与攻速。
    const korbBenefit = runtime.zawGripBenefit(strike, korb, jai);
    const korbDamage = Math.round(224 + strike.dmg + korb.dmg + jai.dmg);
    const korbSpeed = (60 + strike.speed + korb.speed + jai.speed) / 60;
    expect(korbBenefit.baseDamage).toBe(224 + strike.dmg + jai.dmg);
    expect(korbBenefit.damageAdd).toBe(korb.dmg);
    expect(korbBenefit.attackSpeed).toBeCloseTo(korbSpeed, 8);
    expect(korbBenefit.coefficient).toBeCloseTo(korbDamage * korbSpeed, 8);

    // 双手瘟疫击打部有姿态伤害修正，握柄净增量按最终伤害取整后回推。
    const keewar = runtime.ZawStrikeData.find((item: any) => item.name === "Plague Keewar");
    const shtung = runtime.ZawGripData.find((item: any) => item.name === "Shtung");
    const keewarBenefit = runtime.zawGripBenefit(keewar, shtung, null);
    expect(keewarBenefit.baseDamage + keewarBenefit.damageAdd).toBe(Math.round((224 + keewar.dmg + shtung.dmg) * keewar.twoHand.dmg));
    expect(keewarBenefit.coefficient).toBeCloseTo((keewarBenefit.baseDamage + keewarBenefit.damageAdd) * keewarBenefit.attackSpeed, 8);
  });

  test("环接部收益系数按当前击打部 + 握柄 + 该环接部计算", () => {
    const strike = runtime.ZawStrikeData.find((item: any) => item.name === "Balla");
    const korb = runtime.ZawGripData.find((item: any) => item.name === "Korb");
    const jai = runtime.ZawLinksData.find((item: any) => item.name === "Jai");

    const linkBenefit = runtime.zawLinkBenefit(strike, korb, jai);
    expect(linkBenefit.baseDamage).toBe(224 + strike.dmg + korb.dmg);
    expect(linkBenefit.damageAdd).toBe(jai.dmg);
    expect(linkBenefit.attackSpeed).toBeCloseTo((60 + strike.speed + korb.speed + jai.speed) / 60, 8);
    expect(linkBenefit.coefficient).toBeCloseTo((linkBenefit.baseDamage + linkBenefit.damageAdd) * linkBenefit.attackSpeed, 8);
    // 同一套组装的握柄与环接部收益系数最终应一致。
    expect(linkBenefit.coefficient).toBeCloseTo(runtime.zawGripBenefit(strike, korb, jai).coefficient, 8);

    // 双手瘟疫击打部：环接部净增量同样要经过姿态伤害修正与取整。
    const keewar = runtime.ZawStrikeData.find((item: any) => item.name === "Plague Keewar");
    const shtung = runtime.ZawGripData.find((item: any) => item.name === "Shtung");
    const keewarLink = runtime.zawLinkBenefit(keewar, shtung, jai);
    expect(keewarLink.baseDamage + keewarLink.damageAdd).toBe(Math.round((224 + keewar.dmg + shtung.dmg + jai.dmg) * keewar.twoHand.dmg));
    expect(keewarLink.coefficient).toBeCloseTo((keewarLink.baseDamage + keewarLink.damageAdd) * keewarLink.attackSpeed, 8);

    expect(runtime.zawLinkBenefit(strike, null, jai)).toEqual({ baseDamage: 0, damageAdd: 0, attackSpeed: 0, coefficient: 0 });
  });

  test("选定击打部与握柄后，环接部按收益系数从大到小排序", () => {
    const strike = runtime.ZawStrikeData.find((item: any) => item.name === "Balla");
    const peye = runtime.ZawGripData.find((item: any) => item.name === "Peye");
    const original = runtime.ZawLinksData;
    const sorted = runtime.sortZawLinksByBenefit(strike, peye, original);
    const coefficients = sorted.map((link: any) => runtime.zawLinkBenefit(strike, peye, link).coefficient);

    expect(sorted).toHaveLength(original.length);
    expect(new Set(sorted.map((link: any) => link.idx))).toEqual(new Set(original.map((link: any) => link.idx)));
    for (let i = 1; i < coefficients.length; i++) {
      expect(coefficients[i - 1]).toBeGreaterThanOrEqual(coefficients[i]);
    }
    expect(coefficients[0]).toBeCloseTo(Math.max(...original.map((link: any) => runtime.zawLinkBenefit(strike, peye, link).coefficient)), 8);

    // 未选全时保持原始顺序。
    expect(runtime.sortZawLinksByBenefit(strike, null, original).map((link: any) => link.idx)).toEqual(original.map((link: any) => link.idx));
    expect(runtime.sortZawLinksByBenefit(null, peye, original).map((link: any) => link.idx)).toEqual(original.map((link: any) => link.idx));
  });

  test("ZAW 专属赋能只接受 Exodia，并能随配卡链接往返", () => {
    const { weapon, build } = makeZaw();
    expect(build.specialArcaneChoices.length).toBe(8);
    expect(build.specialArcaneChoices.every((arcane: any) => arcane.weaponKind === "zaw")).toBe(true);
    build.setSpecialArcane("exodia_contagion");
    expect(build.specialArcane?.id).toBe("exodia_contagion");
    const code = build.miniCode;
    expect(code).toContain("Xexodia_contagion");

    const restored = new runtime.ZawModBuild(weapon, null, null, true);
    restored.miniCode = code;
    expect(restored.specialArcane?.id).toBe("exodia_contagion");
    restored.setSpecialArcane("pax_bolt");
    expect(restored.specialArcane).toBeNull();
    restored.setSpecialArcane("exodia_brave");
    expect(restored.miniCode).toContain("Xexodia_brave");
  });
});
