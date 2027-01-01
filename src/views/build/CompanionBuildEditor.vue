<template>
  <div class="editor-main team-editor-main">
    <ui-row :gutter="20">
      <ui-col :xs="24" :sm="12" :lg="6">
        <!-- 基础信息区域 -->
        <div class="core-info" v-if="core">
          <ui-card class="infobox">
            <!-- 二维码和名称 -->
            <template #header
              ><div class="core-name">
                <span class="title">{{ core.name }}</span>
                <template v-if="build.formaCount">
                  [
                  <span class="forma"> {{ $t("build.formaCount", [build.formaCount]) }} </span>
                  <span class="umbra" v-if="build.umbraCount"> + {{ build.umbraCount }}U </span>
                  ]
                </template>
                <ShareQR :url="'https://riven-im.vercel.app' + $route.path" /></div
            ></template>
            <div class="warframe-props">
              <!-- 容量 -->
              <ui-row :gutter="4" class="prop-diff cost-show">
                <ui-col :span="8" class="title">{{ $t("build.cost") }}</ui-col>
                <ui-col :span="7" class="diff diff-ori" :class="{ error: build.maxCost < build.totalCost }">
                  {{ build.maxCost - build.totalCost }}
                </ui-col>
                <template v-if="build.totalCost > 0">
                  <ui-col :span="2" class="diff-arrow">/</ui-col>
                  <ui-col :span="7" class="diff diff-val">
                    {{ build.maxCost }}
                  </ui-col>
                </template>
              </ui-row>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 1 }"
                @click="changeMode(1)"
                :name="$t('build.health')"
                :ori="coreBuild.health"
                :val="build.health"
              ></PropDiff>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 3 }"
                @click="changeMode(3)"
                :name="$t('build.shield')"
                :ori="coreBuild.shield"
                :val="build.shield"
              ></PropDiff>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 2 }"
                @click="changeMode(2)"
                :name="$t('build.armor')"
                :ori="coreBuild.armor"
                :val="build.armor"
              ></PropDiff>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 0 }"
                @click="changeMode(0)"
                :name="$t('build.effectiveHealth')"
                :ori="coreBuild.effectiveHealth"
                :val="build.effectiveHealth"
                :preci="0"
              ></PropDiff>
              <template v-if="build.attackBuild">
                <br />
                <PropDiff :name="$t('build.critMul')" :ori="build.attackBuild.mode.critMul" :val="build.attackBuild.critMul" subfix="x"></PropDiff>
                <PropDiff :name="$t('build.critChance')" :ori="build.attackBuild.mode.critChance" :val="build.attackBuild.critChance" percent></PropDiff>
                <PropDiff
                  :name="$t('build.status')"
                  :ori="build.attackBuild.mode.procChance"
                  :val="build.attackBuild.procChancePerHit"
                  percent
                  data-v-step="1"
                ></PropDiff>
                <br />
                <PropDiff
                  v-for="[dname, ori, val] in mergedDmg"
                  :key="dname"
                  :icon="dname.toLowerCase()"
                  :name="$t(`elements.${dname}`)"
                  :ori="ori"
                  :val="val"
                ></PropDiff>
                <br />
                <PropDiff :name="$t('build.panelDamage')" :ori="build.attackBuild.originalDamage" :val="build.attackBuild.panelDamage"></PropDiff>
                <PropDiff
                  :name="$t('build.attackDamage')"
                  :ori="build.attackBuild.oriTotalDamage"
                  :val="build.attackBuild.normalDamage"
                  class="select-cpmode"
                  :class="{ active: build.compareMode === 4 }"
                  @click="changeMode(4)"
                ></PropDiff>
                <div v-if="build.weapon" class="companion-weapon-link">
                  <span>{{ $t("buildview.weapon") }}: {{ build.weapon.locName }}</span>
                  <ui-button type="primary" link @click="openWeaponBuild">{{ $t("buildview.weaponBuild") }}</ui-button>
                </div>
              </template>
            </div>
          </ui-card>
          <!-- 选项区域 -->
          <ui-card class="build-tools">
            <ui-button-group class="build-tools-action">
              <ui-button type="primary" size="small" @click="fill()">{{ $t("build.fill") }}</ui-button>
              <ui-button type="primary" size="small" @click="fillEmpty()">{{ $t("build.fillEmpty") }}</ui-button>
              <ui-button type="primary" size="small" @click="clear()">{{ $t("build.clear") }}</ui-button>
            </ui-button-group>
            <ui-form class="build-form-editor">
              <!-- 生命 -->
              <ui-form-item :label="$t('buildview.healthLinkRef')" v-if="currentTab.mods.some(v => v && v.id === 'Link Health')">
                <ui-input-number class="right-side fill" size="small" v-model="healthLinkRef" @change="optionChange" />
              </ui-form-item>
              <!-- 护盾 -->
              <ui-form-item :label="$t('buildview.shieldLinkRef')" v-if="currentTab.mods.some(v => v && v.id === 'Link Shields')">
                <ui-input-number class="right-side fill" size="small" v-model="shieldLinkRef" @change="optionChange" />
              </ui-form-item>
              <!-- 护甲 -->
              <ui-form-item :label="$t('buildview.armorLinkRef')" v-if="currentTab.mods.some(v => v && v.id === 'Link Armor')">
                <ui-input-number class="right-side fill" size="small" v-model="armorLinkRef" @change="optionChange" />
              </ui-form-item>
            </ui-form>
          </ui-card>
        </div>
      </ui-col>
      <!-- MOD编辑器区域 -->
      <ui-col :xs="24" :sm="12" :lg="18">
        <div class="build-tabs-shell">
        <!-- MOD区域 -->
        <ui-tabs v-model="tabValue" editable @edit="handleTabsEdit">
          <ui-tab-pane
            :key="index"
            v-for="(item, index) in tabs"
            :label="item.title"
            :name="item.name"
            :closable="item.isNew && tabs.filter(tab => tab.isNew).length > 1"
          >
            <ui-row type="flex" class="mod-slot-container autozoom" :gutter="12">
              <ModSlotList
                :mods="item.mods"
                :build="item.build"
                :level-setting="true"
                @update:mods="onModsUpdate(item, $event)"
                @level="refleshMods()"
                @change="slotClick($event)"
                @remove="slotRemove($event)"
              />
            </ui-row>
            <div class="buff-head">{{ $t("build.buff") }}</div>
            <!-- Buff区域 -->
            <ui-row type="flex" class="buff-slot-container autozoom" :gutter="12">
              <div class="block">
                <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6" v-for="(buff, index) in item.buffs" :key="index">
                  <div class="buff-slot" :class="[{ active: !buff }]" @click="!buff && buffClick(index)">
                    <template v-if="buff">
                      <div class="buff-title" :class="{ layers: buff.layerEnable, powers: buff.powerEnable }">
                        <div class="buff-name">{{ $t(`buff.${buff.name}`) }}</div>
                        <div class="buff-parm layer" v-if="buff.layerEnable">
                          <ui-input-number
                            @change="refleshMods()"
                            size="small"
                            v-model="buff.layer"
                            :min="1"
                            :max="buff.data.multiLayer.maxStack"
                          ></ui-input-number>
                        </div>
                        <div class="buff-parm power" v-if="buff.powerEnable">
                          <ui-input-number @change="refleshMods()" :step="0.5" size="small" v-model="buff.power"></ui-input-number>
                        </div>
                      </div>
                      <div class="buff-detail" @click.stop="buffRemove(index)">
                        <div class="buff-stat">
                          <div class="buff-prop" v-for="prop in buff.vProps" :key="prop.id">{{ prop.fullName }}</div>
                          <div class="buff-sum" v-show="item.build.buffValue(index)">
                            {{ PNNum(100 * item.build.buffValue(index)) }}% {{ $t("build.total") }}
                          </div>
                        </div>
                        <div class="buff-action">
                          <button type="button" class="buff-slot-remove">
                            <CloseOutlined />
                          </button>
                        </div>
                      </div>
                    </template>
                    <PlusOutlined v-else />
                  </div>
                </ui-col>
              </div>
            </ui-row>
          </ui-tab-pane>
        </ui-tabs>
        <div class="build-tabs-save">
          <BuildLibrarySave v-if="currentTab" :build="build" target-type="companion" :target-id="core.url" @saved="onLibrarySaved" />
        </div>
        </div>
      </ui-col>
    </ui-row>
    <ui-dialog
      class="mod-select-dialog"
      :title="modDialogTitle"
      v-model="modDialogVisible"
      width="960px"
      @opened="focusModSelector"
      @closed="focusModSlotAfterClose"
    >
      <ModSelector
        :type="selectModType"
        ref="selector"
        :build="build"
        :slot-index="selectModIndex"
        @command="modSelect($event)"
        @dialog-title="setModDialogTitle"
      />
    </ui-dialog>
    <ui-dialog :title="$t('build.selectBuff')" v-model="buffDialogVisible" width="600px">
      <BuffSelector ref="buffselector" :build="build" @command="buffSelect($event)"></BuffSelector>
    </ui-dialog>
  </div>
</template>
<script lang="ts">
import { compact, map } from "lodash-es";
import { Vue, Component, Watch, toNative } from "vue-facing-decorator";
import LeveledModSlot from "@/components/LeveledModSlot.vue";
import ModSlotList from "@/components/ModSlotList.vue";
import ModSelector from "@/components/ModSelector.vue";
import BuffSelector from "@/components/BuffSelector.vue";
import BuildLibrarySave from "@/components/BuildLibrarySave.vue";
import PropDiff from "@/components/PropDiff.vue";
import ShareQR from "@/components/ShareQR.vue";
import { NormalMod, Buff, ValuedProperty, BuffData, RivenDatabase, AbilityPropTypes, WeaponDatabase } from "@/warframe/codex";
import "@/less/builder.less";
import { i18n } from "@/i18n";
import { base62 } from "@/warframe/lib/base62";
import { CompanionDataBase, CompanionBuild, Companion } from "@/warframe/companionbuild";
import { Moa } from "@/warframe/codex/moa";
import { BuildRecord, getBuild, listBuildsByTarget } from "@/service/library";
import { decodeBuildCode, summarizeBuildCodeWarnings } from "@/warframe/engine/buildCodec";

interface BuildSelectorTab {
  title: string;
  name: string;
  build: CompanionBuild;
  mods: NormalMod[];
  buffs: Buff[];
  recordId?: string;
  recordCode?: string;
  isNew?: boolean;
  blankCode?: string;
}

@Component({
  components: { PropDiff, LeveledModSlot, ModSlotList, ModSelector, ShareQR, BuffSelector, BuildLibrarySave },
  options: {
    beforeRouteEnter(to, from, next) {
      const id = String(to.params.id).replace(/_/g, " ");
      if (id.startsWith("MOA-")) {
        const moa = new Moa(id);
        document.title = i18n.t("title.sub", [i18n.t("title.weapon", [moa.name])]);
        next();
      } else {
        const core = CompanionDataBase.getCompanionById(id);
        if (core) {
          document.title = i18n.t("title.sub", [i18n.t("title.weapon", [core.name])]);
          next();
        } else next("/CompanionNotFound");
      }
    },
  },
})
class CompanionEditor extends Vue {
  get bigScreen(): boolean {
    return this.$store.getters.bigScreen;
  }
  modDialogVisible = false;
  buffDialogVisible = false;
  modSelectorTitle = "";
  get modDialogTitle() {
    return this.modSelectorTitle || String(this.$t("build.selectMod"));
  }
  setModDialogTitle(title: string) {
    this.modSelectorTitle = title || "";
  }

  get id() {
    const id = this.$route.params.id;
    return (Array.isArray(id) ? id[0] : id) || "";
  }
  get code() {
    const code = this.$route.params.code;
    return (Array.isArray(code) ? code[0] : code) || "";
  }
  get routeTargetId() {
    return this.id;
  }
  get routeRecordId() {
    const record = this.$route.query.record;
    return (Array.isArray(record) ? record[0] : record) || "";
  }
  get libraryRouteQuery() {
    const query: Record<string, any> = { ...(this.$route.query || {}) };
    if (this.currentTab?.recordId) query.record = this.currentTab.recordId;
    else delete query.record;
    return Object.keys(query).length ? { query } : {};
  }

  tabs: BuildSelectorTab[] = [];
  tabValue = "";
  private _lastid = "";
  private _core: Companion = null;
  selectModIndex = 0;
  selectBuffIndex = 0;

  healthLinkRef = 740;
  shieldLinkRef = 300;
  armorLinkRef = 150;

  get selectModType() {
    return "Companion";
  }

  get core() {
    if (this._lastid !== this.id) this.reload();
    return this._core;
  }
  get coreBuild() {
    return new CompanionBuild(this.core);
  }

  renderProps([vn, vv]: [string, number]) {
    return ValuedProperty.parse([vn, vv]);
  }
  changeMode(mode: number) {
    this.build.compareMode = mode;
    this.reloadSelector();
  }
  openWeaponBuild() {
    const weapon = this.build.weapon;
    if (!weapon) return;
    this.$router.push({ name: "BuildEditor", params: { id: weapon.url } });
  }
  get currentTab() {
    return this.tabs.find(v => v.name === this.tabValue);
  }
  get build() {
    return this.currentTab.build;
  }

  @Watch("id")
  onTargetChange() {
    this.reload();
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
  private createTab(title: string, name: string, isNew: boolean): BuildSelectorTab {
    const build = new CompanionBuild(this.core);
    const tab: BuildSelectorTab = {
      title,
      name,
      build,
      mods: Array(10),
      buffs: [null],
      isNew,
    };
    tab.blankCode = build.miniCode;
    return tab;
  }
  private newDraftTab() {
    return this.createTab(this.newBuildTabTitle, `draft:${++this._draftSerial}`, true);
  }
  private createRecordTab(record: BuildRecord) {
    const tab = this.createTab(record.name, `record:${record.id}`, false);
    tab.recordId = record.id;
    tab.recordCode = record.code;
    this.applyCodeToTab(tab, record.code);
    return tab;
  }
  private applyCodeToTab(tab: BuildSelectorTab, code: string) {
    if (!code) return true;
    // codec 在临时副本上解码，失败时 tab.build 保持原配装；未知 token 以 warning 返回。
    let result: ReturnType<typeof decodeBuildCode>;
    try {
      result = decodeBuildCode(tab.build, code);
    } catch (error) {
      // codec 自身已捕获常规异常；这里兜底，确保任何失败都不会只留在 console。
      console.error("[build] failed to load companion build code", error);
      this.$message.error(`分享码载入失败：${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
    if (!result.ok) {
      console.error("[build] failed to load companion build code", result.error);
      this.$message.error(`分享码载入失败：${result.error}`);
      return false;
    }
    if (result.warnings.length) {
      console.warn("[build] companion build code loaded with warnings", result.warnings);
      this.$message.warning(`分享码已载入，但有 ${result.warnings.length} 项内容被忽略：${summarizeBuildCodeWarnings(result.warnings)}`);
    }
    let { mods, buffs } = tab.build;
    while (mods.length < 10) mods.push(null);
    buffs.push(null);
    tab.mods = mods;
    tab.buffs = buffs;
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
  private ensureDraftTab() {
    if (this.tabs.some(tab => tab.isNew)) return;
    this.tabs = [this.newDraftTab(), ...this.tabs];
    this.renumberDrafts();
  }
  private mergeRecordTabs(records: BuildRecord[]) {
    const drafts = this.tabs.filter(tab => tab.isNew);
    const existing = new Map(this.tabs.filter(tab => tab.recordId).map(tab => [tab.recordId, tab] as const));
    const sorted = [...records].sort((a, b) => b.updatedAt - a.updatedAt);
    const recordTabs = sorted.map(record => {
      const tab = existing.get(record.id);
      if (tab) {
        tab.title = record.name;
        tab.recordCode = record.code;
        return tab;
      }
      return this.createRecordTab(record);
    });
    const activeExists = this.tabs.some(tab => tab.name === this.tabValue);
    this.tabs = [...drafts, ...recordTabs];
    if (!drafts.length) this.tabs = [this.newDraftTab(), ...this.tabs];
    this.renumberDrafts();
    if (!activeExists || !this.currentTab) {
      this.tabValue = (this.tabs.find(tab => tab.isNew) || this.tabs[0])?.name || "";
    }
  }
  private async refreshLibraryRecords() {
    const targetId = this.core?.url;
    if (!targetId) return;
    const token = ++this._libraryToken;
    this._libraryTarget = targetId;
    const load = (async () => {
      try {
        const records = await listBuildsByTarget("companion", targetId);
        if (token !== this._libraryToken || this.core?.url !== targetId) return;
        this.mergeRecordTabs(records);
      } catch (error) {
        console.error("[library] failed to load companion builds", error);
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
    if (!changed) this.refleshMods();
  }
  private async syncFromRoute() {
    const targetId = this.core?.url;
    if (!targetId || this.routeTargetId !== targetId) return;
    const token = ++this._routeToken;
    await this.ensureLibraryRecords(targetId);
    if (token !== this._routeToken || this.core?.url !== targetId || this.routeTargetId !== targetId) return;

    const recordId = this.routeRecordId;
    let missingRecord = false;
    if (recordId) {
      let tab = this.tabs.find(item => item.recordId === recordId);
      if (!tab) {
        let record: BuildRecord = null;
        try {
          record = await getBuild(recordId);
        } catch (error) {
          console.error("[library] failed to load companion build record", error);
        }
        if (token !== this._routeToken || this.core?.url !== targetId || this.routeTargetId !== targetId) return;
        if (record && record.targetType === "companion" && record.targetId === targetId) {
          tab = this.createRecordTab(record);
          this.insertRecordTab(tab);
        }
      }
      if (tab) {
        const routeCode = this.code;
        if (routeCode && tab.build.miniCode !== routeCode) this.applyCodeToTab(tab, routeCode);
        this.activateTab(tab);
        return;
      }
      missingRecord = true;
    }

    const routeCode = this.code;
    if (routeCode) {
      const current = this.currentTab;
      if (current?.isNew && current.build.miniCode === routeCode) {
        if (missingRecord) this.replaceState();
        return;
      }
      let draft = this.tabs.find(item => item.isNew);
      const created = !draft;
      if (created) {
        draft = this.newDraftTab();
      }
      if (!this.applyCodeToTab(draft, routeCode)) {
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
      draft = this.newDraftTab();
      this.insertDraftTab(draft);
    }
    this.activateTab(draft);
    if (missingRecord) this.replaceState();
  }
  reload() {
    if (this.$route.name !== "CompanionEditor" && this.$route.name !== "CompanionEditorWithCode") return;
    if (!this.id || this._lastid === this.id) return;
    this._lastid = this.id;
    if (this.id.startsWith("MOA-")) {
      this._core = new Moa(this.id);
    } else {
      this._core = CompanionDataBase.getCompanionById(this.id.replace(/_/g, " "));
    }
    if (!this.core) {
      this.tabs = [];
      return;
    }
    this._loadedTarget = this.core.url;
    this._draftSerial = 0;
    this._routeToken++;
    const recordId = this.routeRecordId;
    const draft = this.newDraftTab();
    if (!recordId && this.code) this.applyCodeToTab(draft, this.code);
    this.tabs = [draft];
    this.renumberDrafts();
    if (this.tabValue !== draft.name) {
      this._skipTabRefresh = true;
      this.tabValue = draft.name;
      this.$nextTick(() => {
        this._skipTabRefresh = false;
      });
    }
    const loading = this.refreshLibraryRecords();
    if (recordId) void loading.then(() => this.syncFromRoute());
  }
  beforeMount() {
    this.reload();
  }
  async activated() {
    if (!this.core) return;
    if (this._loadedTarget !== this.core.url) {
      this.reload();
      return;
    }
    await this.refreshLibraryRecords();
    await this.syncFromRoute();
  }
  reloadSelector() {
    this.$refs.selector && (this.$refs.selector as any).reload();
  }
  /** 返回固定精确度数值并带正负号 */
  PNNum(num: number, preci = 1) {
    let n = +num.toFixed(preci);
    return n < 0 ? n.toString() : "+" + n;
  }
  get currentTabCode() {
    const tab = this.currentTab;
    if (!tab) return "";
    const code = tab.build.miniCode;
    if (tab.isNew && tab.blankCode != null && code === tab.blankCode) return "";
    return code;
  }
  @Watch("tabValue")
  refleshMods() {
    if (this._skipTabRefresh) return;
    this.build.clear();
    let { mods } = this.currentTab;
    let buffs = compact(this.currentTab.buffs);
    this.build.mods = mods;
    this.build.buffs = buffs;
    this.currentTab.mods = this.build.mods;
    this.build.recalcPolarizations();
    this.replaceState();
  }
  onModsUpdate(item: any, mods: NormalMod[]) {
    item.mods = mods;
    this.refleshMods();
  }

  private writeRoute(method: "replace" | "push") {
    const code = this.currentTabCode;
    const query = this.libraryRouteQuery;
    const target = code
      ? { name: "CompanionEditorWithCode", params: { id: this.core.url, code }, ...query }
      : { name: "CompanionEditor", params: { id: this.core.url }, ...query };
    this.$router[method](target);
  }
  replaceState() {
    this.writeRoute("replace");
  }
  pushState() {
    this.writeRoute("push");
  }

  slotClick(modIndex: number) {
    this.selectModIndex = modIndex;
    this.modSelectorTitle = "";
    this.modDialogVisible = true;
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
  get options() {
    return {
      healthLinkRef: this.healthLinkRef,
      shieldLinkRef: this.shieldLinkRef,
      armorLinkRef: this.armorLinkRef,
    };
  }

  // === 事件处理 ===
  optionChange() {
    if (!this.build) return;
    this.build.options = this.options;
    this.build.calcMods();
    this.reloadSelector();
  }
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
      this.currentTab.mods[this.selectModIndex] = mod;
    }
    this.modDialogVisible = false;
    this.refleshMods();
  }
  buffSelect(buff: BuffData) {
    this.currentTab.buffs[this.selectBuffIndex] = new Buff(buff);
    this.currentTab.buffs = compact(this.currentTab.buffs).concat([null]);
    this.refleshMods();
    this.buffDialogVisible = false;
  }
  handleTabsEdit(targetName, action: "add" | "remove") {
    if (action === "add") {
      const blank = this.tabs.find(tab => tab.isNew && tab.build.miniCode === tab.blankCode);
      if (blank) {
        this.tabValue = blank.name;
        return;
      }
      const tab = this.newDraftTab();
      this.insertDraftTab(tab);
      this.tabValue = tab.name;
    }
    if (action === "remove") {
      const target = this.tabs.find(tab => tab.name === targetName);
      if (!target?.isNew || this.tabs.filter(tab => tab.isNew).length <= 1) return;
      const index = this.tabs.findIndex(tab => tab.name === targetName);
      const nextTab = this.tabs[index + 1] || this.tabs[index - 1];
      const tabs = this.tabs.filter(tab => tab.name !== targetName);
      if (this.tabValue === targetName) this.tabValue = nextTab?.name || tabs[0]?.name || "";
      this.tabs = tabs;
      this.renumberDrafts();
    }
  }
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
  fill() {
    this.build.fill(10, 0);
    this.currentTab.mods = this.build.mods;
    this.reloadSelector();
    this.pushState();
  }
  fillEmpty() {
    this.build.fillEmpty(10, 0);
    this.currentTab.mods = this.build.mods;
    this.reloadSelector();
    this.pushState();
  }
  clear() {
    this.currentTab.mods = Array(10);
    // 不清除紫卡
    this.refleshMods();
    this.reloadSelector();
  }

  get mergedDmg() {
    let lD = this.build.attackBuild.mode.damage;
    let nD = this.build.attackBuild.dmg;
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
}

export default toNative(CompanionEditor);
</script>

<style lang="less">
.companion-weapon-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 13px;
}
</style>
