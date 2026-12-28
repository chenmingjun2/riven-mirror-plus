import { GunModBuild } from "./gunmodbuild";
import { MeleeModBuild } from "./meleemodbuild";
import {
  Kitgun,
  KitgunChamber,
  KitgunChamberData,
  KitgunGrip,
  KitgunGripData,
  KitgunLoader,
  KitgunLoaderData,
  Zaw,
  ZawGrip,
  ZawGripData,
  ZawLinks,
  ZawLinksData,
  ZawStrike,
  ZawStrikeData,
  ModularArcaneData,
  getModularArcane,
  getModularArcanes,
} from "./codex";

export type KitgunPartKind = "chamber" | "grip" | "loader";
export type ZawPartKind = "strike" | "grip" | "links";
export type ModularPartKind = KitgunPartKind | ZawPartKind;

/**
 * 主武器/副武器组合枪共用同一套组装数据，但握把决定最终类型：
 * - 主武器：枪膛为 Catchmoon / Sporelacer 时走霰弹枪 MOD 池，其余走步枪 MOD 池
 * - 副武器：走副武器（手枪）MOD 池
 * 该差异由 Kitgun.recalc() 写入武器 tags / mod，MOD 选择器直接沿用，避免两套筛选逻辑漂移。
 */
export class KitgunModBuild extends GunModBuild {
  specialArcane: ModularArcaneData | null = null;
  private _gainCache = new Map<string, number>();
  private _buildRevision = 0;

  calcMods() {
    this._buildRevision = (this._buildRevision || 0) + 1;
    this._gainCache?.clear();
    super.calcMods();
  }

  get kitgunMode(): "primary" | "secondary" {
    return (this.weapon as Kitgun)?.mode || "secondary";
  }

  get specialArcaneChoices(): ModularArcaneData[] {
    return getModularArcanes("kitgun");
  }

  partChoices(kind: KitgunPartKind) {
    if (kind === "chamber") return KitgunChamberData;
    if (kind === "loader") return KitgunLoaderData;
    const wanted = this.kitgunMode === "primary" ? "Primary" : "Secondary";
    return KitgunGripData.filter(grip => grip.type === wanted);
  }

  /** 主/副武器形态切换后，普通 MOD 与普通武器赋能都不再兼容，必须整体清空。 */
  private clearModeIncompatibleConfig() {
    this.arcane = null;
    this.arcaneStacks = 0;
    this.mods = Array(8);
  }

  setPart(kind: KitgunPartKind, index: number | string) {
    const kitgun = this.weapon as Kitgun;
    const idx = Number(index);
    if (!kitgun) return;
    let modeChanged = false;
    if (kind === "chamber") {
      const part = KitgunChamberData.find(item => item.index === idx);
      if (!part) return;
      kitgun.chamber = part;
    } else if (kind === "grip") {
      const part = KitgunGripData.find(item => item.index === idx);
      if (!part) return;
      modeChanged = !!kitgun.grip && part.type !== kitgun.grip.type;
      kitgun.grip = part;
    } else {
      const part = KitgunLoaderData.find(item => item.index === idx);
      if (!part) return;
      kitgun.loader = part;
    }
    kitgun.recalc();
    if (this.modeIndex >= kitgun.modes.length) this.modeIndex = 0;
    if (modeChanged) this.clearModeIncompatibleConfig();
    this.calcMods();
  }

  /** 切换主/副武器组装方式，并把握把换到该枪膛在目标形态下的默认握把。 */
  setKitgunMode(mode: "primary" | "secondary") {
    const kitgun = this.weapon as Kitgun;
    if (!kitgun?.chamber || kitgun.mode === mode) return;
    const grip = Kitgun.defaultGrip(kitgun.chamber, mode);
    if (!grip) return;
    kitgun.grip = grip;
    kitgun.recalc();
    if (this.modeIndex >= kitgun.modes.length) this.modeIndex = 0;
    this.clearModeIncompatibleConfig();
    this.calcMods();
  }

  /**
   * 候选部件的相对收益：以当前整套配卡为基准，换上该部件后重新计算当前比较指标。
   * 当前已选部件为 0%；部分枪膛/握把组合可能为负收益。主/副武器切换会改变 MOD 池，
   * 因此这里只比较同一组装方式内的候选握把。
   */
  testPart(kind: KitgunPartKind, index: number | string): number {
    const idx = Number(index);
    const key = `kitgunPart:${this.compareMode}:${this.modeIndex}:${kind}:${idx}`;
    const cached = this._gainCache.get(key);
    if (cached !== undefined) return cached;
    const kitgun = this.weapon as Kitgun;
    const choices = this.partChoices(kind) as any[];
    const part = choices.find(item => item.index === idx);
    if (!kitgun || !part) return 0;
    const current = this.compareDamage;
    if (!(current > 0) || !Number.isFinite(current)) return 0;
    const target = this.cloneForCalc() as KitgunModBuild;
    target.weapon = new Kitgun(
      kind === "chamber" ? (part as KitgunChamber) : kitgun.chamber,
      kind === "grip" ? (part as KitgunGrip) : kitgun.grip,
      kind === "loader" ? (part as KitgunLoader) : kitgun.loader
    );
    target.modeIndex = Math.min(this.modeIndex, Math.max(0, target.weapon.modes.length - 1));
    target.calcMods();
    const value = target.compareDamage;
    const gain = Number.isFinite(value) && value > 0 ? value / current - 1 : 0;
    this._gainCache.set(key, gain);
    return gain;
  }

  setSpecialArcane(id: string) {
    const data = id ? getModularArcane(id) : null;
    this.specialArcane = data?.weaponKind === "kitgun" ? data : null;
    this.calcMods();
  }

  /** 专属赋能槽用 ~X<id> 保存，普通赋能仍是原有 a/s 段，旧链接兼容。 */
  get miniCode(): string {
    const base = super.miniCode;
    if (!this.specialArcane) return base;
    return base ? `${base}~X${this.specialArcane.id}` : `X${this.specialArcane.id}`;
  }

  set miniCode(code: string) {
    const tokens = String(code || "").split("~");
    let special = "";
    const passthrough: string[] = [];
    for (const token of tokens) {
      if (token.startsWith("X")) special = token.slice(1);
      else passthrough.push(token);
    }
    super.miniCode = passthrough.join("~");
    const data = special ? getModularArcane(special) : null;
    this.specialArcane = data?.weaponKind === "kitgun" ? data : null;
    this.calcMods();
  }
}

/**
 * ZAW 始终是近战，三个部件随时更换都会重算基础伤害、攻速、暴击、触发、姿态与范围。
 * 专属 Exodia 赋能独立于普通近战赋能槽保存。
 */
export class ZawModBuild extends MeleeModBuild {
  specialArcane: ModularArcaneData | null = null;
  private _gainCache = new Map<string, number>();
  private _buildRevision = 0;

  calcMods() {
    this._buildRevision = (this._buildRevision || 0) + 1;
    this._gainCache?.clear();
    super.calcMods();
  }

  get specialArcaneChoices(): ModularArcaneData[] {
    return getModularArcanes("zaw");
  }

  partChoices(kind: ZawPartKind) {
    if (kind === "strike") return ZawStrikeData;
    if (kind === "grip") return ZawGripData;
    return ZawLinksData;
  }

  setPart(kind: ZawPartKind, index: string | number) {
    const zaw = this.weapon as Zaw;
    const idx = String(index);
    if (!zaw) return;
    if (kind === "strike") {
      const part = ZawStrikeData.find(item => item.idx === idx);
      if (!part) return;
      zaw.strike = part;
    } else if (kind === "grip") {
      const part = ZawGripData.find(item => item.idx === idx);
      if (!part) return;
      zaw.grip = part;
    } else {
      const part = ZawLinksData.find(item => item.idx === idx);
      if (!part) return;
      zaw.links = part;
    }
    zaw.recalc();
    if (this.modeIndex) this.modeIndex = 0;
    this.calcMods();
  }

  /** 候选 ZAW 部件相对当前整套配卡的收益；当前部件为 0%。 */
  testPart(kind: ZawPartKind, index: string | number): number {
    const idx = String(index);
    const key = `zawPart:${this.compareMode}:${this.modeIndex}:${kind}:${idx}`;
    const cached = this._gainCache.get(key);
    if (cached !== undefined) return cached;
    const zaw = this.weapon as Zaw;
    const choices = this.partChoices(kind) as any[];
    const part = choices.find(item => item.idx === idx);
    if (!zaw || !part) return 0;
    const current = this.compareDamage;
    if (!(current > 0) || !Number.isFinite(current)) return 0;
    const target = this.cloneForCalc() as ZawModBuild;
    target.weapon = new Zaw(
      kind === "strike" ? (part as ZawStrike) : zaw.strike,
      kind === "grip" ? (part as ZawGrip) : zaw.grip,
      kind === "links" ? (part as ZawLinks) : zaw.links
    );
    target.modeIndex = 0;
    target.calcMods();
    const value = target.compareDamage;
    const gain = Number.isFinite(value) && value > 0 ? value / current - 1 : 0;
    this._gainCache.set(key, gain);
    return gain;
  }

  setSpecialArcane(id: string) {
    const data = id ? getModularArcane(id) : null;
    this.specialArcane = data?.weaponKind === "zaw" ? data : null;
    this.calcMods();
  }

  /** 专属赋能槽用 ~X<id> 保存，普通近战赋能仍是原有 a 段，旧链接兼容。 */
  get miniCode(): string {
    const base = super.miniCode;
    if (!this.specialArcane) return base;
    return base ? `${base}~X${this.specialArcane.id}` : `X${this.specialArcane.id}`;
  }

  set miniCode(code: string) {
    const tokens = String(code || "").split("~");
    let special = "";
    const passthrough: string[] = [];
    for (const token of tokens) {
      if (token.startsWith("X")) special = token.slice(1);
      else passthrough.push(token);
    }
    super.miniCode = passthrough.join("~");
    const data = special ? getModularArcane(special) : null;
    this.specialArcane = data?.weaponKind === "zaw" ? data : null;
    this.calcMods();
  }
}
