import { GunModBuild } from "./gunmodbuild";
import { Buff, BuffData, BuffList } from "./codex/buff";
import {
  AmpArcaneIds,
  AmpEffectStat,
  ArcaneInfoMap,
  ArtifactArcaneIds,
  ArtifactModData,
  ArtifactModDatabase,
  FocusSchool,
  getArtifactMod,
  OperatorArcaneIds,
} from "./codex/artifact";
import { Amp, AmpBraceData, AmpPrismData, AmpScaffoldData, NoneBraceData } from "./codex/amp";
import { AmpStatLabel, ConditionalEffectPolicy, resolveArtifactEffects } from "./engine/ampEffects";

const artifactArcaneSet = new Set(ArtifactArcaneIds);
const ampArcaneSet = new Set(AmpArcaneIds);
const operatorArcaneSet = new Set(OperatorArcaneIds);

export type AmpPartKind = "prism" | "scaffold" | "brace";

function makeArcaneBuff(id: string): Buff | null {
  const data = BuffList.find(item => item.id === id);
  return data ? new Buff(data) : null;
}

/**
 * 当前版本的增幅器配卡。
 *
 * 武器本体仍然走 GunModBuild 的静态期望伤害；额外叠上：
 * - 工匠使文物的 5 张文物 Mod（任意学派通用、无容量/极性、不可重复）；
 * - 1 个文物赋能、2 个增幅器赋能、2 个指挥官赋能；
 * - 专精学派仅决定装备的文物/Tauron 打击，不改变上述加成。
 */
export class AmpModBuild extends GunModBuild {
  focusSchool: FocusSchool = "madurai";
  /** 条件效果的全局策略；与具体层数一起进入计算、缓存键和分享码。 */
  conditionalPolicy: ConditionalEffectPolicy = "configured";
  artifactMods: (ArtifactModData | null)[] = [null, null, null, null, null];
  artifactArcane: Buff | null = null;
  ampArcanes: (Buff | null)[] = [null, null];
  operatorArcanes: (Buff | null)[] = [null, null];
  /** 增幅器专属增幅区：能量上限、充能延迟、充能速率与普通枪械的弹匣/装填完全分开。 */
  private _ampMaxEnergyMul = 100;
  private _ampChargeDelayMul = 100;
  private _ampChargeRateMul = 100;
  private _buildRevision = 0;
  private _selectionBaseCache = new Map<string, AmpModBuild>();
  private _gainCache = new Map<string, number>();

  /** 任何面板重算都会清空候选收益缓存；读操作不会误用旧评分。 */
  calcMods() {
    this._buildRevision = (this._buildRevision || 0) + 1;
    this._selectionBaseCache?.clear();
    this._gainCache?.clear();
    super.calcMods();
  }

  reset() {
    super.reset();
    this._ampMaxEnergyMul = 100;
    this._ampChargeDelayMul = 100;
    this._ampChargeRateMul = 100;
  }

  /** 最大能量（不是普通弹匣）。赤风使用常规弹匣，不由增幅器能量词条缩放。 */
  get magazineSize() {
    const amp = this.weapon as Amp;
    if (amp.preset === "sirocco") return super.magazineSize;
    return Math.max(1, Math.round(((amp.magazine || 100) * this._ampMaxEnergyMul) / 100));
  }

  get ampChargeDelay() {
    const amp = this.weapon as Amp;
    if (amp.chargeDelay == null) return 0;
    return Math.max(0, (amp.chargeDelay * this._ampChargeDelayMul) / 100);
  }

  get ampChargeRate() {
    const amp = this.weapon as Amp;
    if (amp.chargeRate == null) return 0;
    return Math.max(0, (amp.chargeRate * this._ampChargeRateMul) / 100);
  }

  /** 增幅器专属属性不借用普通枪械的 _magazineMul / _reloadSpeedMul。 */
  applyAmpStat(stat: AmpEffectStat, value: number, operation: "relative" | "multiply" = "relative") {
    const scale = (current: number) => (operation === "multiply" ? current * value : current + value);
    if (stat === "ampMaxEnergy") this._ampMaxEnergyMul = scale(this._ampMaxEnergyMul);
    else if (stat === "ampEnergyRegen") this._ampChargeRateMul = scale(this._ampChargeRateMul);
    else if (stat === "ampChargeDelay") this._ampChargeDelayMul = scale(this._ampChargeDelayMul);
    else super.applyAmpStat(stat, value, operation);
  }

  get buildRevision() {
    return this._buildRevision;
  }

  /**
   * AMP 配卡的规范化身份：文物 Mod 和两组赋能槽都不区分槽位顺序。
   * 学派、部件/模式、条件策略影响身份；评分缓存还受 calcMods 的 revision 保护。
   */
  get canonicalKey(): string {
    const artifactMods = this.artifactModIds.slice().sort().join(",");
    const ampArcanes = this.ampArcanes.map(buff => (buff ? this.arcaneToken(buff) : "")).filter(Boolean).sort().join(",");
    const operatorArcanes = this.operatorArcanes.map(buff => (buff ? this.arcaneToken(buff) : "")).filter(Boolean).sort().join(",");
    const artifactArcane = this.artifactArcane ? `${this.artifactArcane.data.id}:${this.effectiveArcaneLayer(this.artifactArcane)}` : "";
    return [this.weapon?.url || "", this.modeIndex, this.focusSchool, artifactMods, artifactArcane, ampArcanes, operatorArcanes, this.conditionalPolicy].join("|");
  }

  setConditionalPolicy(policy: ConditionalEffectPolicy) {
    if (!["untriggered", "configured", "assumed_max"].includes(policy)) return;
    this.conditionalPolicy = policy;
    this.calcMods();
  }

  /** 条件效果实际生效的层数。非条件赋能不受策略影响。 */
  effectiveArcaneLayer(buff: Buff | null): number {
    if (!buff) return 0;
    const conditional = !!ArcaneInfoMap[buff.data.id]?.conditional;
    if (!conditional) return buff.layer;
    if (this.conditionalPolicy === "untriggered") return 0;
    if (this.conditionalPolicy === "assumed_max") return buff.data.multiLayer?.maxStack ?? 1;
    return buff.layer;
  }

  get artifactModIds() {
    return this.artifactMods.filter(Boolean).map(mod => mod.id);
  }

  /** 更换增幅器部件。直接修改仍被编辑器持有的 Amp 实例，随后完整重算面板。 */
  setAmpPart(kind: AmpPartKind, index: number) {
    const amp = this.weapon as Amp;
    if (kind === "prism") {
      const part = AmpPrismData.find(item => item.index === index);
      if (!part) return;
      amp.prism = part;
    } else if (kind === "scaffold") {
      const part = AmpScaffoldData.find(item => item.index === index);
      if (!part) return;
      amp.scaffold = part;
    } else {
      const part = AmpBraceData.find(item => item.index === index);
      if (!part) return;
      amp.brace = part;
    }
    amp.recalc();
    if (this.modeIndex >= amp.modes.length) this.modeIndex = 0;
    this.calcMods();
  }

  /**
   * 部件选项收益：
   * - 曲柄与“无曲柄”基准比较，展示它实际提供了多少收益；
   * - 棱镜/支架决定攻击模式本身，收益相对当前选择，负数表示换上后当前指标下降。
   */
  testAmpPart(kind: AmpPartKind, index: number): number {
    const key = `ampPart:${kind}:${index}`;
    const cached = this._gainCache.get(key);
    if (cached !== undefined) return cached;
    const gain = this.computeAmpPartGain(kind, index);
    this._gainCache.set(key, gain);
    return gain;
  }

  private computeAmpPartGain(kind: AmpPartKind, index: number): number {
    const amp = this.weapon as Amp;
    const make = (overrides: Partial<{ prism: any; scaffold: any; brace: any }>) =>
      new Amp(overrides.prism !== undefined ? overrides.prism : amp.prism, overrides.scaffold !== undefined ? overrides.scaffold : amp.scaffold, overrides.brace !== undefined ? overrides.brace : amp.brace);
    if (kind === "brace") {
      const part = AmpBraceData.find(item => item.index === index);
      if (!part) return 0;
      const baseline = this.selectionBase("ampPart:brace", build => {
        build.weapon = make({ brace: NoneBraceData as any });
        build.modeIndex = build.modeIndex;
      });
      const baseValue = baseline.compareDamage;
      if (!(baseValue > 0)) return 0;
      const target = baseline.cloneForCalc() as AmpModBuild;
      target.weapon = make({ brace: part });
      target.modeIndex = target.modeIndex;
      target.calcMods();
      const value = target.compareDamage;
      return Number.isFinite(value) && value > 0 ? value / baseValue - 1 : 0;
    }
    const part = kind === "prism" ? AmpPrismData.find(item => item.index === index) : AmpScaffoldData.find(item => item.index === index);
    if (!part) return 0;
    // 棱镜的收益按主开火模式比较，支架按副开火模式比较；不随当前正在看的页签漂移。
    const roleMode = kind === "prism" ? 0 : amp.modes.length > 1 ? 1 : 0;
    const baseline = this.selectionBase(`ampPartRole:${kind}`, build => {
      build.modeIndex = roleMode;
    });
    const current = baseline.compareDamage;
    if (!(current > 0)) return 0;
    const target = baseline.cloneForCalc() as AmpModBuild;
    target.weapon = make(kind === "prism" ? { prism: part } : { scaffold: part });
    target.modeIndex = roleMode;
    target.calcMods();
    const value = target.compareDamage;
    return Number.isFinite(value) && value > 0 ? value / current - 1 : 0;
  }

  /** 部件候选的绝对 DPS/当前比较指标，用于棱镜和支架选择器默认按 DPS 排序。 */
  ampPartDps(kind: AmpPartKind, index: number): number {
    if (kind === "brace") return 0;
    const cacheKey = `ampPartDps:${kind}:${index}`;
    const cached = this._gainCache.get(cacheKey);
    if (cached !== undefined) return cached;
    const part = kind === "prism" ? AmpPrismData.find(item => item.index === index) : AmpScaffoldData.find(item => item.index === index);
    if (!part) return 0;
    const roleMode = kind === "prism" ? 0 : (this.weapon as Amp).modes.length > 1 ? 1 : 0;
    const baseline = this.selectionBase(`ampPartRole:${kind}`, build => {
      build.modeIndex = roleMode;
    });
    const target = baseline.cloneForCalc() as AmpModBuild;
    const amp = this.weapon as Amp;
    target.weapon = new Amp(kind === "prism" ? part : amp.prism, kind === "scaffold" ? part : amp.scaffold, amp.brace);
    target.modeIndex = roleMode;
    target.calcMods();
    // 这个入口专供“按 DPS 排序”，不跟随用户当前选择的总伤/爆发/持续指标。
    const value = target.sustainedDamage;
    const result = Number.isFinite(value) && value > 0 ? value : 0;
    this._gainCache.set(cacheKey, result);
    return result;
  }

  /**
   * 增幅器的“换弹”是充能：延迟 + 最大能量 / 每秒恢复。
   * 最大能量与恢复速率都可能被 Vik-Anam、Virtuos Null 等加成改变，不能直接沿用武器基础 reload。
   */
  get reloadTime() {
    const amp = this.weapon as Amp;
    // 赤风是常规弹匣装填，不是组装增幅器的能量回充。
    if (amp.preset === "sirocco") return super.reloadTime;
    return this.ampChargeDelay + this.magazineSize / Math.max(0.01, this.ampChargeRate);
  }

  setFocusSchool(value: string) {
    if (!["madurai", "naramon", "zenurik", "vazarin", "unairu"].includes(value)) return;
    this.focusSchool = value as FocusSchool;
    this.calcMods();
  }

  setArtifactMod(index: number, id: string) {
    if (index < 0 || index >= this.artifactMods.length) return;
    const next = this.artifactMods.slice();
    const data = id ? getArtifactMod(id) : null;
    if (data && next.some((mod, i) => i !== index && mod?.id === data.id)) return;
    next[index] = data;
    this.artifactMods = next;
    this.calcMods();
  }

  setArtifactArcane(id: string) {
    this.artifactArcane = id && artifactArcaneSet.has(id) ? makeArcaneBuff(id) : null;
    this.calcMods();
  }

  setAmpArcane(index: number, id: string) {
    if (index < 0 || index >= this.ampArcanes.length) return;
    if (id && (!ampArcaneSet.has(id) || this.ampArcanes.some((buff, i) => i !== index && buff?.data.id === id))) return;
    const next = this.ampArcanes.slice();
    next[index] = id ? makeArcaneBuff(id) : null;
    this.ampArcanes = next;
    this.calcMods();
  }

  setOperatorArcane(index: number, id: string) {
    if (index < 0 || index >= this.operatorArcanes.length) return;
    if (id && (!operatorArcaneSet.has(id) || this.operatorArcanes.some((buff, i) => i !== index && buff?.data.id === id))) return;
    const next = this.operatorArcanes.slice();
    next[index] = id ? makeArcaneBuff(id) : null;
    this.operatorArcanes = next;
    this.calcMods();
  }

  /** Buff 的 layer 是“已触发层数”；0 层的 mP 热熔等于没有启用，面板会显示出来。 */
  get activeArcaneBuffs(): Buff[] {
    return [this.artifactArcane, ...this.ampArcanes, ...this.operatorArcanes].filter(Boolean);
  }

  /** 清空目标槽的基准配卡只构造一次；同一槽位的所有候选共享它。 */
  private selectionBase(scope: string, clear: (build: AmpModBuild) => void): AmpModBuild {
    let baseBuild = this._selectionBaseCache.get(scope);
    if (!baseBuild) {
      baseBuild = this.cloneForCalc() as AmpModBuild;
      clear(baseBuild);
      baseBuild.calcMods();
      this._selectionBaseCache.set(scope, baseBuild);
    }
    return baseBuild;
  }

  /** 选项收益口径：同一配卡清空目标槽后的伤害 → 装入该候选后的相对提升。 */
  private selectionGain(scope: string, cacheKey: string, clear: (build: AmpModBuild) => void, choose: (build: AmpModBuild) => void): number {
    const cached = this._gainCache.get(cacheKey);
    if (cached !== undefined) return cached;
    const baseBuild = this.selectionBase(scope, clear);
    const base = baseBuild.compareDamage;
    if (!(base > 0) || !Number.isFinite(base)) return 0;
    const target = baseBuild.cloneForCalc() as AmpModBuild;
    choose(target);
    const value = target.compareDamage;
    const gain = Number.isFinite(value) && value > 0 ? value / base - 1 : 0;
    this._gainCache.set(cacheKey, gain);
    return gain;
  }

  testArtifactMod(index: number, id: string): number {
    return this.selectionGain(
      `artifactMod:${index}`,
      `artifactMod:${index}:${id}`,
      build => build.setArtifactMod(index, ""),
      build => build.setArtifactMod(index, id)
    );
  }
  testArtifactArcane(id: string): number {
    return this.selectionGain(
      "artifactArcane",
      `artifactArcane:${id}`,
      build => build.setArtifactArcane(""),
      build => build.setArtifactArcane(id)
    );
  }
  testAmpArcane(index: number, id: string): number {
    return this.selectionGain(
      `ampArcane:${index}`,
      `ampArcane:${index}:${id}`,
      build => build.setAmpArcane(index, ""),
      build => build.setAmpArcane(index, id)
    );
  }
  testOperatorArcane(index: number, id: string): number {
    return this.selectionGain(
      `operatorArcane:${index}`,
      `operatorArcane:${index}:${id}`,
      build => build.setOperatorArcane(index, ""),
      build => build.setOperatorArcane(index, id)
    );
  }
  /** 已装备赋能按条件策略与当前配置层数计算的贡献。 */
  testCurrentAmpArcane(index: number): number {
    const current = this.ampArcanes[index];
    if (!current) return 0;
    const layer = this.effectiveArcaneLayer(current);
    return this.selectionGain(
      `ampArcane:${index}`,
      `ampArcaneCurrent:${index}:${current.data.id}:${layer}`,
      build => build.setAmpArcane(index, ""),
      build => {
        build.conditionalPolicy = "configured";
        build.setAmpArcaneWithLayer(index, current.data.id, layer);
      }
    );
  }
  testCurrentOperatorArcane(index: number): number {
    const current = this.operatorArcanes[index];
    if (!current) return 0;
    const layer = this.effectiveArcaneLayer(current);
    return this.selectionGain(
      `operatorArcane:${index}`,
      `operatorArcaneCurrent:${index}:${current.data.id}:${layer}`,
      build => build.setOperatorArcane(index, ""),
      build => {
        build.conditionalPolicy = "configured";
        build.setOperatorArcaneWithLayer(index, current.data.id, layer);
      }
    );
  }

  setArtifactArcaneWithLayer(id: string, layer?: number) {
    this.setArtifactArcane(id);
    if (this.artifactArcane && layer != null) this.artifactArcane.layer = layer;
    this.calcMods();
  }
  setAmpArcaneLayer(index: number, layer: number) {
    const buff = this.ampArcanes[index];
    if (!buff) return;
    buff.layer = Math.max(0, Math.min(buff.data.multiLayer?.maxStack ?? 1, Number(layer) || 0));
    this.calcMods();
  }
  setAmpArcaneWithLayer(index: number, id: string, layer: number) {
    this.conditionalPolicy = "configured";
    this.setAmpArcane(index, id);
    this.setAmpArcaneLayer(index, layer);
  }
  setOperatorArcaneLayer(index: number, layer: number) {
    const buff = this.operatorArcanes[index];
    if (!buff) return;
    buff.layer = Math.max(0, Math.min(buff.data.multiLayer?.maxStack ?? 1, Number(layer) || 0));
    this.calcMods();
  }
  setOperatorArcaneWithLayer(index: number, id: string, layer: number) {
    this.conditionalPolicy = "configured";
    this.setOperatorArcane(index, id);
    this.setOperatorArcaneLayer(index, layer);
  }

  get artifactSynergies(): { mod: ArtifactModData; count: number; value: number; label: string }[] {
    const resolution = resolveArtifactEffects(this.artifactMods, this.conditionalPolicy);
    const result: { mod: ArtifactModData; count: number; value: number; label: string }[] = [];
    for (const contribution of resolution.contributions) {
      const mod = this.artifactMods.find(item => item?.id === contribution.modId);
      const effect = mod?.effects.find(item => item.stat === contribution.stat && item.value === contribution.value && item.operation === contribution.operation);
      if (!mod || !effect?.per) continue;
      result.push({ mod, count: contribution.perCount, value: contribution.value * contribution.perCount, label: AmpStatLabel[contribution.stat].zh });
    }
    return result;
  }

  protected applyAdditionalModifiers() {
    const resolved = resolveArtifactEffects(this.artifactMods, this.conditionalPolicy);
    for (const [stat, value] of Object.entries(resolved.relative)) this.applyAmpStat(stat as any, value);
    for (const [stat, value] of Object.entries(resolved.multiply)) this.applyAmpStat(stat as any, value as number, "multiply");
    for (const buff of this.activeArcaneBuffs) {
      const layer = this.effectiveArcaneLayer(buff);
      if (layer <= 0) continue;
      for (const effect of buff.data.ampEffects || []) this.applyAmpStat(effect.stat, effect.value * layer);
      if (buff.data.multiLayer) {
        for (const [prop, value] of buff.data.multiLayer.stackableProps || []) {
          this.applyProp(null, prop, value * (layer + (buff.data.multiLayer.baseLayer || 0)));
        }
      } else {
        for (const [prop, value] of buff.props) this.applyProp(null, prop, value);
      }
    }
  }

  private arcaneToken(buff: Buff | null): string {
    if (!buff) return "";
    return `${buff.data.id}:${buff.layer}`;
  }

  private readArcaneToken(token: string): Buff | null {
    if (!token) return null;
    const [id, layerText] = token.split(":");
    const buff = makeArcaneBuff(id);
    if (!buff) return null;
    if (layerText != null) buff.layer = Math.max(0, Math.min(buff.data.multiLayer?.maxStack ?? 1, Number(layerText) || 0));
    return buff;
  }

  /**
   * 保留旧 miniCode 的普通后缀，再追加 AMP 专属段：
   * f<school> · M<modId,...> · Q<artifactArcane> · A<ampArcane1>,<ampArcane2> · O<operatorArcane1>,<operatorArcane2> · P<policy>
   * 大写前缀避开旧版 a/s/i/e/p 后缀。
   */
  get miniCode(): string {
    const base = super.miniCode;
    const extra = [
      `f${this.focusSchool}`,
      this.artifactMods.some(Boolean) ? `M${this.artifactMods.filter(Boolean).map(mod => mod.id).join(",")}` : "",
      this.artifactArcane ? `Q${this.arcaneToken(this.artifactArcane)}` : "",
      this.ampArcanes.some(Boolean) ? `A${this.ampArcanes.map(buff => this.arcaneToken(buff)).join(",")}` : "",
      this.operatorArcanes.some(Boolean) ? `O${this.operatorArcanes.map(buff => this.arcaneToken(buff)).join(",")}` : "",
      `P${this.conditionalPolicy}`,
    ].filter(Boolean);
    return [base, ...extra].filter(Boolean).join("~");
  }

  set miniCode(code: string) {
    const pieces = String(code || "").split("~");
    // 普通 miniCode 为空时 getter 会省略 base，直接以 f/M/Q/A/O/P 段开头。
    const base = pieces.length && !["f", "M", "Q", "A", "O", "P"].includes(pieces[0][0]) ? pieces.shift() || "" : "";
    const own: Record<string, string> = {};
    const passthrough: string[] = [];
    for (const token of pieces) {
      const prefix = token[0];
      if (["f", "M", "Q", "A", "O", "P"].includes(prefix)) own[prefix] = token.slice(1);
      else passthrough.push(token);
    }
    super.miniCode = passthrough.length ? `${base}~${passthrough.join("~")}` : base;

    this.focusSchool = ["madurai", "naramon", "zenurik", "vazarin", "unairu"].includes(own.f) ? (own.f as FocusSchool) : "madurai";
    const modIds = (own.M || "").split(",").filter(Boolean);
    this.artifactMods = [0, 1, 2, 3, 4].map(i => getArtifactMod(modIds[i]) || null);
    this.artifactArcane = this.readArcaneToken(own.Q || "");
    this.ampArcanes = [0, 1].map(i => this.readArcaneToken((own.A || "").split(",")[i] || ""));
    this.operatorArcanes = [0, 1].map(i => this.readArcaneToken((own.O || "").split(",")[i] || ""));
    this.conditionalPolicy = ["untriggered", "configured", "assumed_max"].includes(own.P) ? (own.P as ConditionalEffectPolicy) : "configured";
    this.migrateLegacyArcaneBuffs();
    this.calcMods();
  }

  /** 旧链接把增幅器/指挥官赋能当作通用 BUFF 存入 _buffs；载入时迁入正式槽位，旧链接仍可用。 */
  private migrateLegacyArcaneBuffs() {
    if (!this._buffs?.length) return;
    for (let i = this._buffs.length - 1; i >= 0; i--) {
      const buff = this._buffs[i];
      if (!buff) continue;
      const id = buff.data.id;
      if (artifactArcaneSet.has(id) && !this.artifactArcane) {
        this.artifactArcane = buff;
        this._buffs.splice(i, 1);
      } else if (ampArcaneSet.has(id)) {
        const slot = this.ampArcanes.findIndex(item => !item);
        if (slot >= 0) {
          this.ampArcanes = this.ampArcanes.map((item, index) => (index === slot ? buff : item));
          this._buffs.splice(i, 1);
        }
      } else if (operatorArcaneSet.has(id)) {
        const slot = this.operatorArcanes.findIndex(item => !item);
        if (slot >= 0) {
          this.operatorArcanes = this.operatorArcanes.map((item, index) => (index === slot ? buff : item));
          this._buffs.splice(i, 1);
        }
      }
    }
  }

  get ampArcaneChoices(): BuffData[] {
    return BuffList.filter(buff => ampArcaneSet.has(buff.id));
  }
  get operatorArcaneChoices(): BuffData[] {
    return BuffList.filter(buff => operatorArcaneSet.has(buff.id));
  }
  get artifactArcaneChoices(): BuffData[] {
    return BuffList.filter(buff => artifactArcaneSet.has(buff.id));
  }
  get artifactModChoices(): ArtifactModData[] {
    return ArtifactModDatabase;
  }
  get arcaneInfo() {
    return ArcaneInfoMap;
  }
}
