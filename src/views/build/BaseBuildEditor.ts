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

declare interface BuildSelectorTab {
  title: string;
  name: string;
  build: ModBuild;
  mods: NormalMod[];
  buffs: Buff[];
  arcane?: WeaponArcaneData;
  arcaneStacks?: number;
  secondaryArcane?: WeaponArcaneData;
  secondaryArcaneStacks?: number;
  incarnon?: Record<number, string>;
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
  get savedBuilds(): { [key: string]: string } {
    return this.$store.getters.savedBuilds;
  }
  setBuild(build: ModBuild): any {
    return this.$store.dispatch("setBuild", build);
  }
  get code() {
    const code = this.$route.params.code;
    return (Array.isArray(code) ? code[0] : code) || this.savedBuilds[this.weapon.name];
  }
  /** 编辑已保存配装时，保持地址栏里的 record 查询参数。 */
  get libraryRouteQuery() {
    return Object.keys(this.$route.query || {}).length ? { query: this.$route.query } : {};
  }
  @Prop({ default: 0 }) modeIndex: number;

  abstract get weapon(): Weapon;
  abstract get build(): ModBuild;
  get mode() {
    return this.build.mode;
  }

  tabs: BuildSelectorTab[] = [];
  tabValue = "SET A";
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
  dialogVisible = false;
  buffDialogVisible = false;
  levelSetting = false;
  abstract newBuild(...parms): ModBuild;
  abstract get defalutMode(): number;
  /** 伤害模型列表 */
  get dmgModels() {
    return DamageModelList;
  }

  @Watch("code")
  onCodeChange() {
    if (this.code && this.build.miniCode != this.code) {
      this.build.miniCode = this.code;
      let { mods, buffs } = this.build;
      while (mods.length < 8) mods.push(null);
      buffs.push(null);
      this.currentTab.mods = mods;
      this.currentTab.buffs = buffs;
      // 分享链接中的赋能 / 灵化选择同步回当前页签，避免下一次刷新被页签旧值覆盖
      this.currentTab.arcane = this.build.arcane;
      this.currentTab.arcaneStacks = this.build.arcaneStacks;
      this.currentTab.secondaryArcane = this.build.secondaryArcane;
      this.currentTab.secondaryArcaneStacks = this.build.secondaryArcaneStacks;
      this.currentTab.incarnon = { ...(this.build.incarnon || {}) };
      if (mods.some(v => v && v.level != v.maxLevel)) this.levelSetting = true;
    }
  }
  reload() {
    if (this.weapon) {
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
      const incarnonData = IncarnonDatabase.get(this.weapon.name);
      const incarnon = incarnonData ? IncarnonDatabase.getDefaultSelection(incarnonData) : {};
      this.tabs = "ABC".split("").map(v => ({
        title: this.$t("zh") ? `配置${v}` : `SET ${v}`,
        name: `SET ${v}`,
        build: this.newBuild(this.weapon),
        mods: Array(8),
        buffs: cloneDeep(buffs),
        arcane: null,
        arcaneStacks: 0,
        secondaryArcane: null,
        secondaryArcaneStacks: 0,
        incarnon: { ...incarnon },
      }));
      this.tabs.forEach(tab => this.applyTabEnhancements(tab));
      this.tabValue = "SET A";
      if (this.code) {
        this.onCodeChange();
      } else if (buffs.length > 1) {
        this.refleshMods();
      }
      this.replaceState();
    }
  }

  get currentTab() {
    return this.tabs.find(v => v.name === this.tabValue);
  }
  /** 当前点击的 MOD 槽内容（供 ModSelector 识别是否在修改已装备的裂罅） */
  get selectedMod() {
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
    const code = this.build.miniCode;
    const id = this.build.weapon.url;
    const mode = this.build.modeIndex.toString();
    if (code) {
      if (this.build.modeIndex) this.$router.replace({ name: "BuildEditorWithCodeMode", params: { id, mode, code }, ...this.libraryRouteQuery });
      else this.$router.replace({ name: "BuildEditorWithCode", params: { id, code }, ...this.libraryRouteQuery });
    } else if (this.build.modeIndex) {
      this.$router.replace({ name: "BuildEditorMode", params: { id, mode }, ...this.libraryRouteQuery });
    } else {
      this.$router.replace({ name: "BuildEditor", params: { id }, ...this.libraryRouteQuery });
    }
    this.setBuild(this.build);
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
  replaceState() {
    const code = this.build.miniCode;
    const mode = this.build.modeIndex.toString();
    const id = this.weapon.url;
    if (code) {
      if (this.build.modeIndex) this.$router.replace({ name: "BuildEditorWithCodeMode", params: { id, code, mode }, ...this.libraryRouteQuery });
      else this.$router.replace({ name: "BuildEditorWithCode", params: { id, code }, ...this.libraryRouteQuery });
      this.setBuild(this.build);
    } else {
      if (this.build.modeIndex) this.$router.replace({ name: "BuildEditorMode", params: { id, mode }, ...this.libraryRouteQuery });
      else this.$router.replace({ name: "BuildEditor", params: { id }, ...this.libraryRouteQuery });
    }
  }
  pushState() {
    const code = this.build.miniCode;
    const mode = this.build.modeIndex.toString();
    const id = this.weapon.url;
    if (code) {
      if (this.build.modeIndex) this.$router.push({ name: "BuildEditorWithCodeMode", params: { id, code, mode }, ...this.libraryRouteQuery });
      else this.$router.push({ name: "BuildEditorWithCode", params: { id, code }, ...this.libraryRouteQuery });
      this.setBuild(this.build);
    } else {
      if (this.build.modeIndex) this.$router.push({ name: "BuildEditorMode", params: { id, mode }, ...this.libraryRouteQuery });
      else this.$router.push({ name: "BuildEditor", params: { id }, ...this.libraryRouteQuery });
    }
  }
  modeIndexChange() {
    this.pushState();
  }
  fill() {
    this.build.fill(8, 0);
    this.currentTab.mods = this.build.mods;
    this.reloadSelector();
    this.pushState();
  }
  fillEmpty() {
    this.build.fillEmpty(8, 0);
    this.currentTab.mods = this.build.mods;
    this.reloadSelector();
    this.pushState();
  }
  clear() {
    let rivenIdx = this.currentTab.mods.findIndex(v => v && v.rarity === "x"),
      riven = this.currentTab.mods[rivenIdx];
    this.currentTab.mods = Array(8);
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
    let damageModel = this.build.damageModel;
    this.applyTabEnhancements(this.currentTab);
    this.build.clear();
    let mods = this.currentTab.mods;
    let buffs = compact(this.currentTab.buffs);
    this.build.mods = mods;
    this.build.buffs = buffs;
    this.selectDamageModel = damageModel ? damageModel.id : "";
    this.build.damageModel = damageModel;
    this.currentTab.mods = this.build.mods;
    this.replaceState();
  }
  // === 事件处理 ===
  modSelect(mod: NormalMod | NormalMod[]) {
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
      this.currentTab.mods[this.selectModIndex] = mod;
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
      const slots = Array.from((this.$el as HTMLElement).querySelectorAll(".mod-slot-grid .mod-slot")).filter(slot => (slot as HTMLElement).offsetParent) as HTMLElement[];
      slots[this.selectModIndex]?.focus();
    });
  }
  slotRemove(modIndex: number) {
    this.currentTab.mods[modIndex] = null;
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
      let newTabName = "SET " + (1 + (+this.tabs[this.tabs.length - 1].name.split(" ")[1] || 0));

      this.tabs.push({
        title: newTabName.replace("SET", "配置"),
        name: newTabName,
        build: this.newBuild(this.weapon),
        mods: this.currentTab.mods,
        buffs: this.currentTab.buffs,
        arcane: this.currentTab.arcane || null,
        arcaneStacks: this.currentTab.arcaneStacks || 0,
        secondaryArcane: this.currentTab.secondaryArcane || null,
        secondaryArcaneStacks: this.currentTab.secondaryArcaneStacks || 0,
        incarnon: { ...(this.currentTab.incarnon || {}) },
      });
      this.tabValue = newTabName;
    }
    if (action === "remove") {
      let tabs = this.tabs;
      if (tabs.length <= 1) return;
      let activeName = this.tabValue;
      if (activeName === targetName) {
        tabs.forEach((tab, index) => {
          if (tab.name === targetName) {
            let nextTab = tabs[index + 1] || tabs[index - 1];
            if (nextTab) {
              activeName = nextTab.name;
            }
          }
        });
      }

      this.tabValue = activeName;
      this.tabs = tabs.filter(tab => tab.name !== targetName);
    }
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
