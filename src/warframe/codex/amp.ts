import { camelCase } from "lodash-es";
import { hAccSum } from "@/warframe/util";
import { Weapon, WeaponTag, CoreWeaponMode, MainTag } from "@/warframe/codex/weapon";
import { i18n } from "@/i18n";

/**
 * 棱镜
 */
export interface AmpPrism {
  index: number;
  id: string;
  name: string;
  dmgs: [string, number][];
  critChance: number;
  critDamage: number;
  procChance: number;
  fireRate: number;
  accuracy: number;
  ammoCost: number;
  rangeLimit?: number;
  prjSpeed?: number;
}

/**
 * 支架
 */
export interface AmpScaffold {
  index: number;
  id: string;
  name: string;
  dmgs: [string, number][];
  critChance: number;
  critDamage: number;
  procChance: number;
  fireRate: number;
  accuracy: number;
  ammoCost: number;
  rangeLimit?: number;
  prjSpeed?: number;
}

/**
 * 曲柄
 */
export interface AmpBrace {
  index: number;
  id: string;
  name: string;
  critChance: number;
  procChance: number;
  /** 增加的能量上限，基础能量上限为 100。 */
  energyBonus: number;
  /** 增加的充能延迟（秒），基础为 2 秒。 */
  chargeDelay: number;
  /** 增加的充能速率（点/秒），基础为 30 点/秒。 */
  chargeRate: number;
}

const _ampPrism = [
  // index, id, dmgs, critChance, critDamage, procChance, fireRate, accuracy, ammoCost, rangeLimit
  [1, "Raplak Prism", [["Void", 3000]], 0.38, 2.6, 0.1, 120, 32, 5, 100],
  [2, "Shwaak Prism", [["Void", 3500]], 0.1, 1.6, 0.2, 80, 9.1, 10, 30, /* prjSpeed */ 100],
  [3, "Granmu Prism", [["Void", 2400]], 0.26, 2, 0.12, 125, 100, 15, 70, /* prjSpeed */ 80],
  [4, "Rahn Prism", [["Void", 1000]], 0.3, 2, 0.04, 340, 32, 2, 100],
  [5, "Cantic Prism", [["Void", 1460]], 0.34, 2.2, 0.1, 293, 32, 3, 100],
  [6, "Lega Prism", [["Void", 600]], 0.08, 1.6, 0.34, 450, 100, 60, 28],
  [7, "Klamora Prism", [["Void", 600]], 0.38, 2.4, 0.1, 720, 100, 25, 13],
] as [number, string, [string, number][], number, number, number, number, number, number, number, number?][];

const _ampScaffold = [
  // index, id, dmgs, critChance, critDamage, procChance, fireRate, accuracy, ammoCost, rangeLimit
  [1, "Pencha Scaffold", [["Void", 9000]], 0.14, 1.6, 0.18, 75, 100, 10, 41],
  [2, "Shraksun Scaffold", [["Void", 7500]], 0.2, 2.5, 0.2, 80, 9.1, 10, 15, /* prjSpeed */ 40],
  [3, "Klebrik Scaffold", [["Void", 320]], 0.16, 1.6, 0.14, 720, 100, 3, 25],
  [4, "Phahd Scaffold", [["Void", 6100]], 0.34, 2.6, 0.12, 80, 9.1, 20, 300, /* prjSpeed */ 100],
  [5, "Exard Scaffold", [/*["Impact", 200], */["Void", 2600]], 0.17, 1.9, 0.33, 496, 10, 20, 40, /* prjSpeed */ 100],
  [6, "Dissic Scaffold", [/*["Impact", 15], */["Void", 6600]], 0.03, 1.5, 0.37, 60, 100, 50, /* prjSpeed */ 100],
  [7, "Propa Scaffold", [["Void", 9000]], 0.3, 2, 0, 120, 9.1, 50, 10, /* prjSpeed */ 40],
] as [number, string, [string, number][], number, number, number, number, number, number, number, number?][];

const _ampBrace = [
  // index, id, critChance, procChance, energyBonus, chargeDelay, chargeRate
  [1, "Clapkra Brace", 0, 0, 40, 0, 0],
  [2, "Juttni Brace", 0, 0, 0, -1, 0],
  [3, "Lohrin Brace", 0.12, 0.12, 0, 0, 0],
  [4, "Anspatha Brace", 0, 0, 20, 0, 15],
  [5, "Suo Brace", 0, 0, 100, 2, 0],
  [6, "Plaga Brace", 0, 0, -20, -1.5, 0],
  [7, "Certus Brace", 0.2, 0, 0, 0, 0],
] as [number, string, number, number, number, number, number][];

export const NoneBraceData = {
  index: 0,
  id: "None",
  name: "none",
  critChance: 0,
  procChance: 0,
  energyBonus: 0,
  chargeDelay: 0,
  chargeRate: 0,
};

/**
 * 现行游戏实测：Lohrin/Certus 的暴击率加点只加到 Pencha、Klebrik 支架；
 * 其余 5 个支架的副开火面板不吃这段暴击率。+12% 触发几率仍正常作用于支架。
 * 设计值本应作用于两种开火模式（Amp Wiki），这里是按当前版本实战结果做的例外。
 */
export const AMP_SCAFFOLDS_WITHOUT_BRACE_CRIT = new Set(["Shraksun Scaffold", "Phahd Scaffold", "Exard Scaffold", "Dissic Scaffold", "Propa Scaffold"]);
export function braceCritAppliesToScaffold(scaffold: AmpScaffold | null, braceCritChance: number): boolean {
  if (!scaffold || !braceCritChance) return false;
  return !AMP_SCAFFOLDS_WITHOUT_BRACE_CRIT.has(scaffold.name);
}

/** 棱镜数据 */
export const AmpPrismData: AmpPrism[] = _ampPrism.map(v => ({
  index: v[0],
  name: v[1],
  id: camelCase(v[1]),
  dmgs: v[2],
  critChance: v[3],
  critDamage: v[4],
  procChance: v[5],
  fireRate: v[6],
  accuracy: v[7],
  ammoCost: v[8],
  rangeLimit: v[9],
  prjSpeed: v[10],
}));

/** 支架数据 */
export const AmpScaffoldData: AmpScaffold[] = _ampScaffold.map(v => ({
  index: v[0],
  name: v[1],
  id: camelCase(v[1]),
  dmgs: v[2],
  critChance: v[3],
  critDamage: v[4],
  procChance: v[5],
  fireRate: v[6],
  accuracy: v[7],
  ammoCost: v[8],
  rangeLimit: v[9],
  prjSpeed: v[10],
}));

/** 曲柄数据 */
export const AmpBraceData: AmpBrace[] = _ampBrace.map(v => ({
  index: v[0],
  name: v[1],
  id: camelCase(v[1]),
  critChance: v[2],
  procChance: v[3],
  energyBonus: v[4],
  chargeDelay: v[5],
  chargeRate: v[6],
}));

const getName = (url: string) => {
  let parts = url.split("-")[1];
  const prism = AmpPrismData.find(v => v.index === +parts[0]);
  const scaffold = AmpScaffoldData.find(v => v.index === +parts[1]);
  return (prism && prism.name) || (scaffold && scaffold.name);
};

export class Amp extends Weapon {
  prism: AmpPrism;
  scaffold: AmpScaffold;
  brace: AmpBrace;
  /** 非组装增幅器：夜羽的微尘增幅器 / 漂泊者的赤风。 */
  preset: "mote" | "sirocco" = null;

  mod = MainTag.Amp;

  buildName: string;
  /** 充能延迟 基础2秒；曲柄与增幅器专属词条修改这一项。 */
  chargeDelay: number;
  /** 充能速率 基础30点每秒；不是普通枪械的装填速度。 */
  chargeRate: number;
  pol = "";

  /** 是否是棱镜 */
  get isPrism() {
    return !!this.prism;
  }
  get url() {
    if (this.preset === "mote") return "AMP-MOTE";
    if (this.preset === "sirocco") return "AMP-SIROCCO";
    return `AMP-${this.buildName}`;
  }
  set url(value) {
    try {
      let parts = value.split("-")[1];
      if (parts === "MOTE") {
        this.preset = "mote";
        [this.prism, this.scaffold, this.brace] = [undefined, undefined, undefined];
        this.recalc();
        return;
      }
      if (parts === "SIROCCO") {
        this.preset = "sirocco";
        [this.prism, this.scaffold, this.brace] = [undefined, undefined, undefined];
        this.recalc();
        return;
      }
      this.preset = null;
      this.prism = AmpPrismData.find(v => v.index === +parts[0]);
      this.scaffold = AmpScaffoldData.find(v => v.index === +parts[1]);
      this.brace = AmpBraceData.find(v => v.index === +parts[2]) || NoneBraceData;
      this.recalc();
    } catch (e) {
      console.error("AMP parse URL fail:", value);
    }
  }
  constructor(prism: AmpPrism | string, scaffold: AmpScaffold = null, brace: AmpBrace = null) {
    super({
      name:
        typeof prism === "string"
          ? prism.includes("MOTE")
            ? i18n.locale?.startsWith("zh")
              ? "微尘增幅器"
              : "Mote Amp"
            : prism.includes("SIROCCO")
              ? i18n.te("messages.sirocco")
                ? i18n.t("messages.sirocco")
                : "Sirocco"
              : getName(prism)
          : prism?.name || scaffold?.name || "Amp",
    });
    if (typeof prism === "string") {
      this.url = prism;
    } else {
      [this.prism, this.scaffold, this.brace] = [prism, scaffold, brace];
      if (prism || scaffold) this.recalc();
    }
  }
  recalc() {
    if (this.preset) return this.recalcPreset();
    if (!this.prism && !this.scaffold) return;
    const continuous = (part: AmpPrism | AmpScaffold) => part && (part.name === "Klamora Prism" || part.name === "Klebrik Scaffold");
    this.tags = new WeaponTag(
      (this.scaffold && this.scaffold.name === "Klebrik Scaffold") || (this.prism && this.prism.name === "Klamora Prism") ? ["Amp", "Continuous"] : ["Amp"]
    );
    let brace = this.brace || NoneBraceData;
    this.name = "Amp";
    this.mod = MainTag.Amp;
    this.buildName = `${this.prism ? this.prism.index : "x"}${this.scaffold ? this.scaffold.index : "x"}${brace.index}`;
    const makeMode = (part: AmpPrism | AmpScaffold, type: CoreWeaponMode["type"]): CoreWeaponMode =>
      ({
        type,
        name: part.name,
        locName: i18n.t(`messages.${part.id}`),
        damage: part.dmgs,
        critMul: part.critDamage,
        critChance: hAccSum(part.critChance, type === "secondary" && !braceCritAppliesToScaffold(part as AmpScaffold, brace.critChance) ? 0 : brace.critChance),
        procChance: hAccSum(part.procChance, brace.procChance),
        fireRate: part.fireRate,
        ammoCost: part.ammoCost,
        accuracy: part.accuracy,
        range: part.rangeLimit,
        prjSpeed: part.prjSpeed,
        trigger: continuous(part) ? "Held" : undefined,
      }) as CoreWeaponMode;
    const modes: CoreWeaponMode[] = [];
    if (this.prism) modes.push(makeMode(this.prism, "default"));
    if (this.scaffold) modes.push(makeMode(this.scaffold, "secondary"));
    this.modes = modes;
    this.magazine = 100 + brace.energyBonus;
    this.maxAmmo = 0;
    this.chargeRate = 30 + brace.chargeRate;
    this.chargeDelay = 2 + brace.chargeDelay;
    // 兼容旧读数的派生值：从空能量充满的完整时间，不是普通武器换弹时间。
    this.reload = this.chargeDelay + this.magazine / this.chargeRate;
  }
  private recalcPreset() {
    this.mod = MainTag.Amp;
    this.maxAmmo = 0;
    this.reloadStyle = 0;
    if (this.preset === "mote") {
      this.tags = new WeaponTag(["Amp", "Continuous"]);
      this.name = "Mote Amp";
      this.buildName = "MOTE";
      this.magazine = 100;
      this.chargeRate = 30;
      this.chargeDelay = 2;
      this.reload = this.chargeDelay + this.magazine / this.chargeRate;
      this.modes = [
        {
          type: "default",
          name: "Mote Amp",
          locName: i18n.locale?.startsWith("zh") ? "微尘增幅器" : "Mote Amp",
          damage: [["Void", 240]],
          critMul: 1.5,
          critChance: 0.2,
          procChance: 0,
          fireRate: 12 * 60,
          ammoCost: 3.5,
          accuracy: 100,
          range: 30,
          trigger: "Held",
        } as CoreWeaponMode,
      ];
      return;
    }
    this.tags = new WeaponTag(["Amp"]);
    this.name = "Sirocco";
    this.buildName = "SIROCCO";
    this.magazine = 10;
    this.chargeRate = undefined;
    this.chargeDelay = undefined;
    this.reload = 2;
    const zh = i18n.locale?.startsWith("zh");
    this.modes = [
      {
        type: "default",
        name: "Sirocco",
        locName: zh ? "赤风 · 普通射击" : "Sirocco · Normal Shot",
        damage: [["Void", 2000]],
        critMul: 2,
        critChance: 0.4,
        procChance: 0.2,
        fireRate: 3 * 60,
        ammoCost: 1,
        accuracy: 16,
        trigger: "Semi-Auto",
      } as CoreWeaponMode,
      {
        type: "secondary",
        name: "Sirocco Overcharged",
        locName: zh ? "赤风 · 超载射击（触发后）" : "Sirocco · Overcharged Shot",
        damage: [["Void", 3600]],
        critMul: 2,
        critChance: 0.8,
        procChance: 0.5,
        fireRate: 0.833 * 60,
        ammoCost: 1,
        accuracy: 16,
        trigger: "Semi-Auto",
      } as CoreWeaponMode,
    ];
  }
  get displayName() {
    if (this.preset === "mote") return i18n.locale?.startsWith("zh") ? "微尘增幅器" : "Mote Amp";
    if (this.preset === "sirocco") return i18n.te("messages.sirocco") ? i18n.t("messages.sirocco") : "Sirocco";
    if (!this.prism && !this.scaffold) return "Amp";
    const parts = [this.prism ? i18n.t(`messages.${this.prism.id}`) : "x", this.scaffold ? i18n.t(`messages.${this.scaffold.id}`) : "x", i18n.t(`messages.${this.brace.id}`)];
    return `${parts.join("-")} ( ${this.buildName} )`;
  }
}
