import { map, compact, cloneDeep } from "lodash-es";
import { Vue, Watch, Prop, ComponentBase } from "vue-facing-decorator";
import { ModBuild } from "@/warframe/modbuild";
import {
  NormalMod,
  Buff,
  Weapon,
  BuffData,
  DamageModelList,
  SimpleDamageModel,
  BuffList,
  WeaponArcaneData,
  IncarnonDatabase,
  getWeaponArcane,
  getArcaneMaxStacks,
} from "@/warframe/codex";
import { RivenMod } from "@/warframe/rivenmod";
import localStorage from "universal-localstorage";
import { i18n } from "@/i18n";
import { BuildRecord, getBuild, listBuildsByTarget } from "@/service/library";
import { decodeBuildCode, summarizeBuildCodeWarnings } from "@/warframe/engine/buildCodec";

declare interface BuildSelectorTab {
  title: string;
  name: string;
  build: ModBuild;
  mods: NormalMod[];
  exilus?: NormalMod;
  stance?: NormalMod;
  buffs: Buff[];
  arcane?: WeaponArcaneData;
  arcaneStacks?: number;
  secondaryArcane?: WeaponArcaneData;
  secondaryArcaneStacks?: number;
  incarnon?: Record<number, string>;
  /** 对应配装库记录；未保存的新配装没有该字段 */
  recordId?: string;
  /** 最近一次从配装库载入/写入的分享码 */
  recordCode?: string;
  /** 尚未保存的新配装页签 */
  isNew?: boolean;
  /** 新配装初始的分享码（默认灵化等状态），用于判断是否仍然空白 */
  blankCode?: string;
}
// 抽象基类需要带括号形式（@ComponentBase 的类型只收非抽象构造器，运行时等价）
@ComponentBase()
export abstract class BaseBuildEditor extends Vue {
  get bigScreen(): boolean {
    return this.$store.getters.bigScreen;
  }
  get burstSampleSize(): number {
    return this.$store.getters.burstSampleSize;
  }
  get code() {
    const code = this.$route.params.code;
    return (Array.isArray(code) ? code[0] : code) || "";
  }
  get routeWeaponId() {
    const id = this.$route.params.id;
    return (Array.isArray(id) ? id[0] : id) || "";
  }
  get routeRecordId() {
    const record = this.$route.query.record;
    return (Array.isArray(record) ? record[0] : record) || "";
  }
  /** 显式写在 /m/:mode 里的模式；没有该路径时不覆盖记录自身模式 */
  get routeModeIndex(): number | undefined {
    const mode = this.$route.params.mode;
    const value = Array.isArray(mode) ? mode[0] : mode;
    if (value == null || value === "") return undefined;
    const index = Number(value);
    return Number.isFinite(index) ? index : undefined;
  }
  /** 编辑已保存配装时，保持地址栏里的 record 查询参数。 */
  get libraryRouteQuery() {
    const query: Record<string, any> = { ...(this.$route.query || {}) };
    if (this.currentTab?.recordId) query.record = this.currentTab.recordId;
    else delete query.record;
    return Object.keys(query).length ? { query } : {};
  }
  @Prop({ default: 0 }) modeIndex: number;

  abstract get weapon(): Weapon;
  abstract get build(): ModBuild;
  get mode() {
    return this.build.mode;
  }

  tabs: BuildSelectorTab[] = [];
  tabValue = "";
  selectModIndex = 0;
  selectBuffIndex = 0;
  get modelArmor() {
    return this.build.modelArmor || "";
  }
  set modelArmor(value) {
    this.build.modelArmor = +value;
  }
  protected _selectDamageModel = "";
  get selectDamageModel() {
    return this._selectDamageModel;
  }
  set selectDamageModel(value) {
    let model = DamageModelList.find(v => v.id === value);
    this._selectDamageModel = value;
    this.build.damageModel = model ? new SimpleDamageModel(model, 0) : null;
    this.modelArmor = 0;
  }
  get isArmorDamageModel() {
    return !!this.selectDamageModel;
  }
  /** 切换武器自身条件特效；重新结算当前配装。 */
  setWeaponEffectActive(active: boolean) {
    if (this.build.weaponEffectActive === active) return;
    this.build.weaponEffectActive = active;
    this.refleshMods();
  }
  dialogVisible = false;
  buffDialogVisible = false;
  levelSetting = false;
  modSelectorTitle = "";
  get modDialogTitle() {
    return this.modSelectorTitle || String(this.$t("build.selectMod"));
  }
  setModDialogTitle(title: string) {
    this.modSelectorTitle = title || "";
  }
  abstract newBuild(...parms): ModBuild;
  abstract get defalutMode(): number;
  /** 伤害模型列表 */
  get dmgModels() {
    return DamageModelList;
  }

  @Watch("$route.fullPath")
  onRouteChange() {
    void this.syncFromRoute();
  }

  private _loadedTarget = "";
  private _libraryTarget = "";
  private _libraryToken = 0;
  private _libraryLoadPromise: Promise<void> = null;
  private _routeToken = 0;
  private _draftSerial = 0;
  private _skipTabRefresh = false;

  get newBuildTabTitle() {
    return String(this.$t("library.newBuildTab"));
  }
  defaultBuffs() {
    let buffs = [];
    if (this.weapon.tags.has("Exalted")) {
      if (this.weapon.baseName === "Regulators") {
        buffs.push(new Buff(BuffList.find(v => v.id === "z")));
      } else {
        buffs.push(new Buff(BuffList.find(v => v.id === "Z")));
      }
      if (this.weapon.tags.has("Melee")) {
        buffs.push(new Buff(BuffList.find(v => v.id === "mc")));
        const l = new Buff(BuffList.find(v => v.id === "l"));
        l.layer = 0;
        buffs.push(l);
      }
    }
    buffs.push(null);
    return buffs;
  }
  private createTab(title: string, name: string, modeIndex: number, isNew: boolean): BuildSelectorTab {
    const build = this.newBuild(this.weapon);
    if (typeof modeIndex === "number") build.modeIndex = modeIndex;
    const incarnonData = IncarnonDatabase.get(this.weapon.name);
    const incarnon = incarnonData ? IncarnonDatabase.getDefaultSelection(incarnonData) : {};
    const tab: BuildSelectorTab = {
      title,
      name,
      build,
      mods: Array(8),
      exilus: null,
      stance: null,
      buffs: cloneDeep(this.defaultBuffs()),
      arcane: null,
      arcaneStacks: 0,
      secondaryArcane: null,
      secondaryArcaneStacks: 0,
      incarnon: { ...incarnon },
      isNew,
    };
    this.applyTabEnhancements(tab);
    tab.blankCode = build.miniCode;
    return tab;
  }
  private newDraftTab(modeIndex = 0) {
    return this.createTab(this.newBuildTabTitle, `draft:${++this._draftSerial}`, modeIndex, true);
  }
  private createRecordTab(record: BuildRecord) {
    const tab = this.createTab(record.name, `record:${record.id}`, Number(record.modeIndex) || 0, false);
    tab.recordId = record.id;
    tab.recordCode = record.code;
    this.applyCodeToTab(tab, record.code, Number(record.modeIndex) || 0);
    return tab;
  }
  /** 将分享码载入目标页签，并同步页签自身保存的展示字段。 */
  private applyCodeToTab(tab: BuildSelectorTab, code: string, modeIndex?: number) {
    if (!code) return true;
    // codec 在临时副本上解码，失败时 tab.build 保持原配装；未知 token 以 warning 返回。
    let result: ReturnType<typeof decodeBuildCode>;
    try {
      result = decodeBuildCode(tab.build, code, { modeIndex });
    } catch (error) {
      // codec 自身已捕获常规异常；这里兜底，确保任何失败都不会只留在 console。
      console.error("[build] failed to load build code", error);
      this.$message.error(`分享码载入失败：${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
    if (!result.ok) {
      console.error("[build] failed to load build code", result.error);
      this.$message.error(`分享码载入失败：${result.error}`);
      return false;
    }
    if (result.warnings.length) {
      console.warn("[build] build code loaded with warnings", result.warnings);
      this.$message.warning(`分享码已载入，但有 ${result.warnings.length} 项内容被忽略：${summarizeBuildCodeWarnings(result.warnings)}`);
    }
    let { mods, buffs } = tab.build;
    while (mods.length < 8) mods.push(null);
    buffs.push(null);
    tab.mods = mods;
    tab.buffs = buffs;
    tab.exilus = tab.build.exilus;
    tab.stance = tab.build.stance;
    tab.arcane = tab.build.arcane;
    tab.arcaneStacks = tab.build.arcaneStacks;
    tab.secondaryArcane = tab.build.secondaryArcane;
    tab.secondaryArcaneStacks = tab.build.secondaryArcaneStacks;
    tab.incarnon = { ...(tab.build.incarnon || {}) };
    if (mods.some(v => v && v.level != v.maxLevel)) this.levelSetting = true;
    return true;
  }
  private renumberDrafts() {
    let index = 0;
    const base = this.newBuildTabTitle;
    this.tabs.filter(tab => tab.isNew).forEach(tab => {
      tab.title = index === 0 ? base : `${base} ${index + 1}`;
      index++;
    });
  }
  private ensureDraftTab() {
    if (this.tabs.some(tab => tab.isNew)) return;
    this.tabs = [this.newDraftTab(0), ...this.tabs];
    this.renumberDrafts();
  }
  private insertDraftTab(tab: BuildSelectorTab) {
    this.tabs = [...this.tabs.filter(item => item.isNew), tab, ...this.tabs.filter(item => !item.isNew)];
    this.renumberDrafts();
  }
  private insertRecordTab(tab: BuildSelectorTab) {
    this.tabs = [
      ...this.tabs.filter(item => item.isNew),
      tab,
      ...this.tabs.filter(item => !item.isNew && item.recordId !== tab.recordId),
    ];
    this.renumberDrafts();
  }
  private mergeRecordTabs(records: BuildRecord[]) {
    const drafts = this.tabs.filter(tab => tab.isNew);
    const existing = new Map(this.tabs.filter(tab => tab.recordId).map(tab => [tab.recordId, tab] as const));
    const sorted = [...records].sort((a, b) => b.updatedAt - a.updatedAt);
    const recordTabs = sorted.map(record => {
      const tab = existing.get(record.id);
      if (tab) {
        // 重命名/重新打开时同步展示信息，但保留当前页签里尚未保存的编辑内容。
        tab.title = record.name;
        tab.recordCode = record.code;
        return tab;
      }
      return this.createRecordTab(record);
    });
    const activeExists = this.tabs.some(tab => tab.name === this.tabValue);
    this.tabs = [...drafts, ...recordTabs];
    if (!drafts.length) {
      this.tabs = [this.newDraftTab(0), ...this.tabs];
    }
    this.renumberDrafts();
    if (!activeExists || !this.currentTab) {
      this.tabValue = (this.tabs.find(tab => tab.isNew) || this.tabs[0])?.name || "";
    }
  }
  private async refreshLibraryRecords() {
    const targetId = this.weapon?.url;
    if (!targetId) return;
    const token = ++this._libraryToken;
    this._libraryTarget = targetId;
    const load = (async () => {
      try {
        const records = await listBuildsByTarget("weapon", targetId);
        if (token !== this._libraryToken || this.weapon?.url !== targetId) return;
        this.mergeRecordTabs(records);
      } catch (error) {
        console.error("[library] failed to load weapon builds", error);
      }
    })();
    this._libraryLoadPromise = load;
    await load;
  }
  private async ensureLibraryRecords(targetId: string) {
    if (this._libraryTarget !== targetId || !this._libraryLoadPromise) {
      await this.refreshLibraryRecords();
      return;
    }
    await this._libraryLoadPromise;
  }
  private activateTab(tab: BuildSelectorTab) {
    const changed = this.tabValue !== tab.name;
    this.tabValue = tab.name;
    // 同一个页签从外部链接重新载入代码时不会触发 tabValue watch，需要主动重建一次。
    if (!changed) this.refleshMods();
  }
  /**
   * 根据地址栏选择页签：record 优先，其次分享码，最后是空白新配装。
   * 内部页签切换也会改写 URL，因此这里每一步都先判断当前是否已经匹配，避免循环导航。
   */
  private async syncFromRoute() {
    const targetId = this.weapon?.url;
    if (!targetId || this.routeWeaponId !== targetId) return;
    const token = ++this._routeToken;
    await this.ensureLibraryRecords(targetId);
    if (token !== this._routeToken || this.weapon?.url !== targetId || this.routeWeaponId !== targetId) return;

    const recordId = this.routeRecordId;
    let missingRecord = false;
    if (recordId) {
      let tab = this.tabs.find(item => item.recordId === recordId);
      if (!tab) {
        let record: BuildRecord = null;
        try {
          record = await getBuild(recordId);
        } catch (error) {
          console.error("[library] failed to load build record", error);
        }
        if (token !== this._routeToken || this.weapon?.url !== targetId || this.routeWeaponId !== targetId) return;
        if (record && record.targetType === "weapon" && record.targetId === targetId) {
          tab = this.createRecordTab(record);
          this.insertRecordTab(tab);
        }
      }
      if (tab) {
        const routeCode = this.code;
        if (routeCode && tab.build.miniCode !== routeCode) {
          this.applyCodeToTab(tab, routeCode, this.routeModeIndex);
        } else if (this.routeModeIndex !== undefined && tab.build.modeIndex !== this.routeModeIndex) {
          tab.build.modeIndex = this.routeModeIndex;
          this.applyTabEnhancements(tab);
        }
        this.activateTab(tab);
        return;
      }
      missingRecord = true;
    }

    const routeCode = this.code;
    if (routeCode) {
      const current = this.currentTab;
      if (current?.isNew && current.build.miniCode === routeCode) {
        if (this.routeModeIndex !== undefined && current.build.modeIndex !== this.routeModeIndex) {
          current.build.modeIndex = this.routeModeIndex;
          this.applyTabEnhancements(current);
          this.refleshMods();
        }
        if (missingRecord) this.replaceState();
        return;
      }
      let draft = this.tabs.find(item => item.isNew);
      const created = !draft;
      if (created) {
        draft = this.newDraftTab(this.routeModeIndex ?? 0);
      }
      if (!this.applyCodeToTab(draft, routeCode, this.routeModeIndex)) {
        // 载入失败：不插入/不激活新草稿，当前配装与页签保持原样。
        if (missingRecord) this.replaceState();
        return;
      }
      if (created) this.insertDraftTab(draft);
      this.activateTab(draft);
      if (missingRecord) this.replaceState();
      return;
    }

    const current = this.currentTab;
    if (current?.isNew && current.build.miniCode === current.blankCode) {
      if (missingRecord) this.replaceState();
      return;
    }
    let draft = this.tabs.find(item => item.isNew);
    if (!draft || draft.build.miniCode !== draft.blankCode) {
      draft = this.newDraftTab(this.routeModeIndex ?? 0);
      this.insertDraftTab(draft);
    }
    if (this.routeModeIndex !== undefined && draft.build.modeIndex !== this.routeModeIndex) {
      draft.build.modeIndex = this.routeModeIndex;
      this.applyTabEnhancements(draft);
    }
    this.activateTab(draft);
    if (missingRecord) this.replaceState();
  }
  reload() {
    if (!this.weapon) return;
    const targetId = this.weapon.url;
    if (this._loadedTarget === targetId) return;
    this._loadedTarget = targetId;
    this._draftSerial = 0;
    this._routeToken++;
    const recordId = this.routeRecordId;
    const draft = this.newDraftTab(recordId ? 0 : (this.routeModeIndex ?? 0));
    if (!recordId && this.code) this.applyCodeToTab(draft, this.code, this.routeModeIndex);
    this.tabs = [draft];
    this.renumberDrafts();
    if (this.tabValue !== draft.name) {
      // 初始挂载/切换武器时不要用空草稿覆盖地址栏里的分享码或 record 查询。
      this._skipTabRefresh = true;
      this.tabValue = draft.name;
      this.$nextTick(() => {
        this._skipTabRefresh = false;
      });
    }
    const loading = this.refreshLibraryRecords();
    if (recordId) void loading.then(() => this.syncFromRoute());
  }
  async activated() {
    if (!this.weapon) return;
    if (this._loadedTarget !== this.weapon.url) {
      this.reload();
      return;
    }
    await this.refreshLibraryRecords();
    await this.syncFromRoute();
  }

  get currentTab() {
    return this.tabs.find(v => v.name === this.tabValue);
  }
  /** 当前点击的 MOD 槽内容（供 ModSelector 识别是否在修改已装备的裂罅） */
  get selectedMod() {
    if (this.selectModIndex === 8) return this.currentTab?.exilus || null;
    if (this.selectModIndex === 9) return this.currentTab?.stance || null;
    return this.currentTab?.mods?.[this.selectModIndex] || null;
  }
  /** 把当前配置页的赋能/灵化选择写入 build */
  applyTabEnhancements(tab: BuildSelectorTab) {
    if (!tab?.build) return;
    tab.build.arcane = tab.arcane || null;
    tab.build.arcaneStacks = tab.arcaneStacks || 0;
    tab.build.secondaryArcane = tab.secondaryArcane || null;
    tab.build.secondaryArcaneStacks = tab.secondaryArcaneStacks || 0;
    tab.build.incarnon = { ...(tab.incarnon || {}) };
    tab.build.calcMods();
  }
  /**
   * 组合武器（增幅器 / 组合枪 / ZAW）在配置页更换部件后武器 URL 会变化，
   * 需要同步新的武器 id、分享码、模式路径与页面标题。
   */
  syncWeaponIdentity() {
    this.build.calcMods();
    this.writeRoute("replace");
    document.title = i18n.t("title.sub", [i18n.t("title.weapon", [this.build.weapon.displayName])]);
  }
  incarnonChange(selection: Record<number, string>) {
    if (!this.currentTab) return;
    this.currentTab.incarnon = { ...selection };
    this.applyTabEnhancements(this.currentTab);
    this.replaceState();
  }
  setTabMods(tab: BuildSelectorTab, mods: NormalMod[]) {
    tab.mods = mods;
    if (tab === this.currentTab) this.refleshMods();
  }
  arcaneChange(id: string) {
    if (!this.currentTab) return;
    const data = id ? getWeaponArcane(id) : null;
    this.currentTab.arcane = data || null;
    this.currentTab.arcaneStacks = data ? getArcaneMaxStacks(data) : 0;
    this.applyTabEnhancements(this.currentTab);
    this.replaceState();
  }
  arcaneStacksChange(value: number) {
    if (!this.currentTab) return;
    this.currentTab.arcaneStacks = Math.max(0, value || 0);
    this.applyTabEnhancements(this.currentTab);
  }
  secondaryArcaneChange(id: string) {
    if (!this.currentTab) return;
    const data = id ? getWeaponArcane(id) : null;
    this.currentTab.secondaryArcane = data || null;
    this.currentTab.secondaryArcaneStacks = data ? getArcaneMaxStacks(data) : 0;
    this.applyTabEnhancements(this.currentTab);
    this.replaceState();
  }
  secondaryArcaneStacksChange(value: number) {
    if (!this.currentTab) return;
    this.currentTab.secondaryArcaneStacks = Math.max(0, value || 0);
    this.applyTabEnhancements(this.currentTab);
  }
  get mergedDmg() {
    let lD = this.build.mode.damage;
    let nD = this.build.dmg;
    let rst: { [v: string]: [number, number] } = {};
    lD.forEach(([vn, vv]) => {
      rst[vn] = [vv, 0];
    });
    nD.forEach(([vn, vv]) => {
      if (rst[vn]) rst[vn][1] = vv;
      else rst[vn] = [0, vv];
    });
    let emp = map(rst, (v, i) => [i, ...v]) as [string, number, number][];
    return emp;
  }
  /** 新配装页签保持初始默认状态时，不把默认灵化等选择写进 URL。 */
  get currentTabCode() {
    const tab = this.currentTab;
    if (!tab) return "";
    const code = tab.build.miniCode;
    if (tab.isNew && tab.blankCode != null && code === tab.blankCode) return "";
    return code;
  }
  private writeRoute(method: "replace" | "push") {
    const code = this.currentTabCode;
    const mode = this.build.modeIndex.toString();
    const id = this.weapon.url;
    const query = this.libraryRouteQuery;
    let target: any;
    if (code) {
      target = this.build.modeIndex
        ? { name: "BuildEditorWithCodeMode", params: { id, code, mode }, ...query }
        : { name: "BuildEditorWithCode", params: { id, code }, ...query };
    } else if (this.build.modeIndex) {
      target = { name: "BuildEditorMode", params: { id, mode }, ...query };
    } else {
      target = { name: "BuildEditor", params: { id }, ...query };
    }
    this.$router[method](target);
  }
  replaceState() {
    this.writeRoute("replace");
  }
  pushState() {
    this.writeRoute("push");
  }
  modeIndexChange() {
    this.pushState();
  }
  fill() {
    this.build.fill(8, 0);
    this.currentTab.mods = this.build.mods;
    this.currentTab.exilus = this.build.exilus;
    this.currentTab.stance = this.build.stance;
    this.reloadSelector();
    this.pushState();
  }
  fillEmpty() {
    this.build.fillEmpty(8, 0);
    this.currentTab.mods = this.build.mods;
    this.currentTab.exilus = this.build.exilus;
    this.currentTab.stance = this.build.stance;
    this.reloadSelector();
    this.pushState();
  }
  clear() {
    let rivenIdx = this.currentTab.mods.findIndex(v => v && v.rarity === "x"),
      riven = this.currentTab.mods[rivenIdx];
    this.currentTab.mods = Array(8);
    this.currentTab.exilus = null;
    this.currentTab.stance = null;
    // 不清除紫卡
    if (riven) this.currentTab.mods[rivenIdx] = riven;
    this.refleshMods();
    this.reloadSelector();
  }
  changeMode(mode: number) {
    this.build.compareMode = mode;
    this.reloadSelector();
  }
  abstract reloadSelector();
  /** 返回固定精确度数值 */
  Num(num: number, preci = 1) {
    return +num.toFixed(preci);
  }
  /** 返回固定精确度数值并带正负号 */
  PNNum(num: number, preci = 1) {
    let n = +num.toFixed(preci);
    return n < 0 ? n.toString() : "+" + n;
  }

  @Watch("tabValue")
  refleshMods() {
    if (this._skipTabRefresh) return;
    let damageModel = this.build.damageModel;
    this.applyTabEnhancements(this.currentTab);
    this.build.clear();
    let mods = this.currentTab.mods;
    let buffs = compact(this.currentTab.buffs);
    this.build.mods = mods;
    this.build.buffs = buffs;
    this.build.exilus = this.currentTab.exilus;
    this.build.stance = this.currentTab.stance;
    this.selectDamageModel = damageModel ? damageModel.id : "";
    this.build.damageModel = damageModel;
    this.currentTab.mods = this.build.mods;
    this.replaceState();
  }
  // === 事件处理 ===
  modSelect(mod: NormalMod | NormalMod[]) {
    if (this.selectModIndex >= 8 && Array.isArray(mod)) return;
    if (Array.isArray(mod)) {
      if (mod.length > 0 && mod[0]) {
        this.currentTab.mods[this.selectModIndex] = null;
        mod.forEach(v => {
          let index = this.currentTab.mods.findIndex(v => !v);
          this.currentTab.mods[index] = v;
        });
      }
    } else {
      if (mod.key === "01") {
        if (this.currentTab.mods.some((v, i) => i != this.selectModIndex && v && v.key === "01")) {
          this.$message.error(this.$t("modselector.rivenexists") as string);
          return;
        }
        this.build.riven = new RivenMod(mod.riven);
      }
      if (this.selectModIndex === 8) this.currentTab.exilus = mod;
      else if (this.selectModIndex === 9) this.currentTab.stance = mod;
      else this.currentTab.mods[this.selectModIndex] = mod;
    }
    this.refleshMods();
    this.dialogVisible = false;
  }
  buffSelect(buff: BuffData) {
    this.currentTab.buffs[this.selectBuffIndex] = new Buff(buff);
    this.currentTab.buffs = compact(this.currentTab.buffs).concat([null]);
    this.refleshMods();
    this.buffDialogVisible = false;
  }
  slotClick(modIndex: number) {
    this.selectModIndex = modIndex;
    this.modSelectorTitle = "";
    this.dialogVisible = true;
    // 选择器复用同一个组件实例，等弹框真正显示后再刷新并聚焦搜索框。
    this.$nextTick(() => {
      const selector: any = this.$refs.selector;
      if (selector?.open) selector.open();
      else selector?.reload?.();
    });
  }
  focusModSelector() {
    (this.$refs.selector as any)?.focusInitial?.();
  }
  focusModSlotAfterClose() {
    this.$nextTick(() => {
      const selector =
        this.selectModIndex === 8 ? ".weapon-exilus-slot .mod-slot" : this.selectModIndex === 9 ? ".weapon-stance-slot .mod-slot" : ".mod-slot-grid .mod-slot";
      const slots = Array.from((this.$el as HTMLElement).querySelectorAll(selector)).filter(slot => (slot as HTMLElement).offsetParent) as HTMLElement[];
      (this.selectModIndex === 8 || this.selectModIndex === 9 ? slots[0] : slots[this.selectModIndex])?.focus();
    });
  }
  slotRemove(modIndex: number) {
    if (modIndex === 8) this.currentTab.exilus = null;
    else if (modIndex === 9) this.currentTab.stance = null;
    else this.currentTab.mods[modIndex] = null;
    this.refleshMods();
    this.reloadSelector();
  }
  buffClick(buffIndex: number) {
    this.selectBuffIndex = buffIndex;
    this.buffDialogVisible = true;
  }
  buffRemove(buffIndex: number) {
    this.currentTab.buffs[buffIndex] = null;
    this.currentTab.buffs = compact(this.currentTab.buffs).concat([null]);
    this.refleshMods();
    this.reloadSelector();
  }
  handleTabsEdit(targetName: string, action: "add" | "remove") {
    if (action === "add") {
      // 已经有一个空白新配装时直接切换过去，避免生成多个完全相同的空页签。
      const blank = this.tabs.find(tab => tab.isNew && tab.build.miniCode === tab.blankCode);
      if (blank) {
        this.tabValue = blank.name;
        return;
      }
      const tab = this.newDraftTab(0);
      this.insertDraftTab(tab);
      this.tabValue = tab.name;
    }
    if (action === "remove") {
      const target = this.tabs.find(tab => tab.name === targetName);
      // 配装库记录页签不在这里关闭；未保存的新配装至少保留一个。
      if (!target?.isNew || this.tabs.filter(tab => tab.isNew).length <= 1) return;
      const index = this.tabs.findIndex(tab => tab.name === targetName);
      const nextTab = this.tabs[index + 1] || this.tabs[index - 1];
      const tabs = this.tabs.filter(tab => tab.name !== targetName);
      if (this.tabValue === targetName) this.tabValue = nextTab?.name || tabs[0]?.name || "";
      this.tabs = tabs;
      this.renumberDrafts();
    }
  }
  /** BuildLibrarySave 保存完成：把当前草稿转为记录页签，或新增“另存为”的记录页签。 */
  onLibrarySaved(payload: { record?: BuildRecord; created?: boolean } = {}) {
    const record = payload.record;
    if (!record) return;
    const active = this.currentTab;
    if (!payload.created) {
      const tab = this.tabs.find(item => item.recordId === record.id);
      if (tab) {
        tab.title = record.name;
        tab.recordCode = record.code;
      }
      this.ensureDraftTab();
      this.renumberDrafts();
      this.replaceState();
      return;
    }
    if (active?.isNew) {
      // 草稿保存后原地变成记录页签，并留出一个新的空白配装入口。
      active.recordId = record.id;
      active.recordCode = record.code;
      active.title = record.name;
      active.isNew = false;
      active.blankCode = undefined;
      this.ensureDraftTab();
      this.renumberDrafts();
      this.replaceState();
      return;
    }
    let tab = this.tabs.find(item => item.recordId === record.id);
    if (!tab) {
      tab = this.createRecordTab(record);
      this.insertRecordTab(tab);
    }
    this.activateTab(tab);
    this.replaceState();
  }

  // tour

  get steps() {
    // vue-i18n v11 的 $t 不能直接取数组消息：对 tour.builde 会返回键名字符串，
    // 旧写法会把键名拆成 "t" / "o" / "u"... 逐字符生成引导步骤。这里逐项取值。
    return [0, 1, 2, 3]
      .map(i => {
        const key = `tour.builde.${i}`;
        return { key, target: '[data-v-step="' + (i + 1) + '"]', content: this.$t(key) as string };
      })
      .filter(step => !!step.content && step.content !== step.key)
      .map(({ key: _key, ...step }) => ({ ...step, params: { placement: "top" } }));
  }
  get tourOptions() {
    return {
      labels: {
        buttonSkip: this.$t("tour.labels.buttonSkip"),
        buttonPrevious: this.$t("tour.labels.buttonPrevious"),
        buttonNext: this.$t("tour.labels.buttonNext"),
        buttonStop: this.$t("tour.labels.buttonStop"),
      },
    };
  }
  onTourStop() {
    localStorage.setItem("tour.builde", "1.4");
  }
  onMounted() {
    const tour = this.$tours?.["baseTour"];
    if (localStorage.getItem("tour.builde") != "1.4" && this.steps.length && tour) tour.start();
  }
}
