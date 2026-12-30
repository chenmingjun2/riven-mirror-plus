import { describe, expect, test } from "bun:test";
import { loadRuntime } from "../helpers/load-codex";

const runtime = await loadRuntime();
const { WarframeBuild } = await import("../../src/warframe/warframebuild");

const getWeapon = (name: string) => runtime.WeaponDatabase.getWeaponByName(name);

describe("武器默认极性与 Exilus 默认极性", () => {
  test("武器自带普通槽极性在构建初始化时即写入", () => {
    const soma = getWeapon("Soma");
    expect(soma.polarities).toBe("rr");
    const build: any = new runtime.GunModBuild(soma, null, null, false);
    expect(build.polarizations.slice(0, 2)).toEqual(["r", "r"]);
    expect(build.formaCount).toBe(0);

    const ruvox = getWeapon("Ruvox");
    expect(ruvox.polarities).toBe("-");
    expect(ruvox.stancePolarity).toBe("d");
    const meleeBuild: any = new runtime.MeleeModBuild(ruvox, null, null, false);
    expect(meleeBuild.polarizations[0]).toBe("-");
  });

  test("武器 Exilus 槽默认极性从 Wiki ExilusPolarity 读取", () => {
    expect(getWeapon("Grakata").exilusPolarity).toBe("r");
    expect(getWeapon("Braton").exilusPolarity).toBe("-");
    expect(getWeapon("Ruvox").exilusPolarity).toBe("r");
    expect(getWeapon("Haalvu").exilusPolarity).toBe("o");
    expect(getWeapon("Skana").exilusPolarity).toBeUndefined();

    const grakata: any = new runtime.GunModBuild(getWeapon("Grakata"), null, null, false);
    expect(grakata.exilusPol).toBe("r");
    const braton: any = new runtime.GunModBuild(getWeapon("Braton"), null, null, false);
    expect(braton.exilusPol).toBe("-");
    const ruvox: any = new runtime.MeleeModBuild(getWeapon("Ruvox"), null, null, false);
    expect(ruvox.exilusPol).toBe("r");
  });

  test("Omni / Universal / Aura 通用极性不丢失", () => {
    expect(getWeapon("Stena-Zix").polarities).toBe("-o");
    expect(getWeapon("Corecracker").polarities).toBe("-o");
    expect(getWeapon("Vinquibus (Primary)").polarities).toBe("ro");
    expect(getWeapon("Haalvu").exilusPolarity).toBe("o");

    const stena: any = new runtime.MeleeModBuild(getWeapon("Stena-Zix"), null, null, false);
    expect(stena.polarizations.slice(0, 2)).toContain("o");
    expect(stena.polarizations.slice(0, 2)).toContain("-");
  });

  test("默认 Exilus 极性参与容量计算", () => {
    const ammo = runtime.NormalModDatabase.find((mod: any) => mod.id === "Ammo Drum");
    // Grakata 的默认 Exilus 极性是 Madurai，Ammo Drum 是 Naramon：不匹配，消耗 7 × 1.25 → 9
    const grakata: any = new runtime.GunModBuild(getWeapon("Grakata"), null, null, false);
    grakata.exilus = ammo;
    expect(grakata.exilusPol).toBe("r");
    expect(grakata.getCost(8)).toBe(9);

    // Braton 的默认 Exilus 极性是 Naramon：匹配，消耗 7 / 2 → 4
    const braton: any = new runtime.GunModBuild(getWeapon("Braton"), null, null, false);
    braton.exilus = ammo;
    expect(braton.exilusPol).toBe("-");
    expect(braton.getCost(8)).toBe(4);
  });

  test("战甲 Exilus 槽默认极性仍然生效", () => {
    const baruuk = runtime.WarframeDataBase.getWarframeById("Baruuk");
    expect(baruuk.exilus).toBe("-");
    const build: any = new WarframeBuild(baruuk, null, null, false);
    expect(build.exilusPol).toBe("-");
    expect(build.polarizations.slice(0, 2)).toEqual(["d", "d"]);
    expect(build.auraPol).toBe("-");
  });
});
