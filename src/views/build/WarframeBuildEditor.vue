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
              <PropDiff :name="$t('build.energy')" :ori="coreBuild.energy" :val="build.energy"></PropDiff>
              <PropDiff :name="$t('build.sprint')" :ori="coreBuild.sprint" :val="build.sprint" :preci="2"></PropDiff>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 0 }"
                @click="changeMode(0)"
                :name="$t('build.effectiveHealth')"
                :ori="coreBuild.effectiveHealth"
                :val="build.effectiveHealth"
                :preci="0"
              ></PropDiff>
              <br />
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 4 }"
                @click="changeMode(4)"
                :name="$t('build.abilityStrength')"
                :ori="coreBuild.abilityStrength"
                :val="build.abilityStrength"
                percent
                :preci="0"
              ></PropDiff>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 5 }"
                @click="changeMode(5)"
                :name="$t('build.abilityDuration')"
                :ori="coreBuild.abilityDuration"
                :val="build.abilityDuration"
                percent
                :preci="0"
              ></PropDiff>
              <PropDiff :name="$t('build.abilityEfficiency')" :ori="coreBuild.abilityEfficiency" :val="build.abilityEfficiency" percent :preci="0"></PropDiff>
              <PropDiff
                class="select-cpmode"
                :class="{ active: build.compareMode === 6 }"
                @click="changeMode(6)"
                :name="$t('build.abilityRange')"
                :ori="coreBuild.abilityRange"
                :val="build.abilityRange"
                percent
                :preci="0"
              ></PropDiff>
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
              <!-- 生命球 -->
              <ui-form-item :label="$t('build.healthBall')" v-if="currentTab.mods.some(v => v && v.id === 'Health Conversion')">
                <ui-input-number class="right-side" size="small" v-model="healthBall" @change="optionChange" :min="0" :max="3" />
              </ui-form-item>
              <!-- 能量球 -->
              <ui-form-item :label="$t('build.energyBall')" v-if="currentTab.mods.some(v => v && v.id === 'Energy Conversion')">
                <ui-switch class="right-side" size="small" v-model="energyBall" @change="optionChange" />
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
            <ui-row v-if="!isArchwing" type="flex" class="mod-slot-container autozoom" :gutter="12">
              <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
                <LeveledModSlot
                  icon="aura"
                  @level="refleshMods()"
                  @change="slotClick(-2)"
                  @remove="slotRemove(-2)"
                  :mod="item.aura"
                  :build="item.build"
                  :polarization="item.build.auraPol"
                />
              </ui-col>
              <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
                <LeveledModSlot
                  icon="exilus"
                  @level="refleshMods()"
                  @change="slotClick(-1)"
                  @remove="slotRemove(-1)"
                  :mod="item.exilus"
                  :build="item.build"
                  :polarization="item.build.exilusPol"
                />
              </ui-col>
            </ui-row>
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
                            :min="0"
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
          <BuildLibrarySave v-if="currentTab" :build="build" target-type="warframe" :target-id="core.url" @saved="onLibrarySaved" />
        </div>
        </div>
        <!-- 技能区域 -->
        <ui-tabs v-model="currentAbility">
          <ui-tab-pane :key="index" v-for="(abi, index) in build.Abilities" :label="abi.name" :name="String(index)">
            <ui-card class="skill-container">
              <template #header
                ><div>
                  <ui-row type="flex" justify="space-between">
                    <ui-col>
                      <ui-row>
                        <ui-col class="skill-name">
                          <a
                            class="skill-wiki"
                            target="_blank"
                            :href="$t('zh') ? `https://warframe.huijiwiki.com/wiki/${abi.name}` : `https://warframe.fandom.com/wiki/${abi.url}`"
                            >{{ abi.name }}</a
                          >
                          <a class="skill-wiki en" target="_blank" v-if="$t('zh')" :href="`https://warframe.fandom.com/wiki/${abi.url}`">{{ abi.id }}</a>
                        </ui-col>
                        <ui-col class="skill-tags">
                          <div class="skill-tag" v-if="abi.oneHand">{{ $t("ability.oneHand") }}</div>
                          <div class="skill-tag" :key="index" v-for="(tag, index) in abi.tags">{{ tag }}</div>
                        </ui-col>
                      </ui-row>
                    </ui-col>
                    <ui-col class="skill-costs">
                      <div class="skill-cost">
                        {{ $t("ability.energyCost", [+abi.energyCost.toFixed(2)]) }}
                      </div>
                      <div class="skill-cost" v-if="abi.energyCostPS">
                        {{ $t("ability.energyCostPS", [+abi.energyCostPS.toFixed(2)]) }}
                      </div>
                      <div class="skill-cost" v-if="abi.energyCostN">
                        {{ $t("ability.energyCostN", [+abi.energyCostN.toFixed(2)]) }}
                      </div>
                    </ui-col>
                  </ui-row>
                </div></template
              >
              <ui-row :gutter="12">
                <ui-col class="skill-effects" :span="24">
                  <div class="skill-effect" :key="index" v-for="([name, effect], index) in abi.props">
                    <div class="effect-name">{{ $t(`ability.effects.${name}`) }}</div>
                    <div class="effect-detail">
                      <!-- special -->
                      <template v-if="effect[0]">
                        <div class="effect-prop special" :key="vn" v-for="(vv, vn) in effect">
                          <div class="prop-name">{{ $t(`ability.props.${(vv as any).desc}`) }}</div>
                          <div class="prop-value normal">{{ (vv as any).val }}</div>
                        </div>
                      </template>
                      <!-- normal -->
                      <template v-else>
                        <div class="effect-prop" :key="vn" v-for="(vv, vn) in effect">
                          <div class="prop-name">{{ $t(`ability.props.${vn}`) }}</div>
                          <div class="prop-value damage" v-if="Array.isArray(vv)">
                            <template v-if="vn === 'damage' || vn === 'rangeDamage'">
                              <div class="dmg" :key="dname" v-for="[dname, dvalue] in vv">
                                <WfIcon :type="dname.toLowerCase()" />
                                <span class="value">{{ dvalue }}</span>
                              </div>
                            </template>
                            <template v-else>
                              <div class="prop" :key="pname" v-for="[pname, pvalue] in vv">
                                {{ renderProps([pname, pvalue as number]).fullString }}
                              </div>
                            </template>
                          </div>
                          <!-- Exalted Weapon -->
                          <div class="prop-value weapon" v-else-if="vn === 'weaponName'">
                            <router-link class="link-btn" :to="`/weapon/${vv}/${renderWeaponProps(abi)}`">{{ renderWeapon(vv) }}</router-link>
                          </div>
                          <div class="prop-value normal" v-else-if="vn === 'directive'">
                            {{ $t(`ability.directives.${vv}`) }}
                          </div>
                          <div class="prop-value normal" v-else-if="vn === 'target'">
                            {{ $t(`ability.targets.${vv}`) }}
                          </div>
                          <div class="prop-value normal" v-else>
                            {{ ($te(`ability.props.${vv}`) && $t(`ability.props.${vv}`)) || vv }}
                          </div>
                        </div>
                      </template>
                    </div>
                  </div>
                </ui-col>
              </ui-row>
            </ui-card>
          </ui-tab-pane>
        </ui-tabs>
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
import { compact } from "lodash-es";
import { Vue, Component, Watch, toNative } from "vue-facing-decorator";
import { WarframeBuild } from "@/warframe/warframebuild";
import LeveledModSlot from "@/components/LeveledModSlot.vue";
import ModSlotList from "@/components/ModSlotList.vue";
import ModSelector from "@/components/ModSelector.vue";
import BuffSelector from "@/components/BuffSelector.vue";
import BuildLibrarySave from "@/components/BuildLibrarySave.vue";
import PropDiff from "@/components/PropDiff.vue";
import ShareQR from "@/components/ShareQR.vue";
import { NormalMod, Buff, Warframe, WarframeDataBase, ValuedProperty, BuffData, RivenDatabase, AbilityPropTypes, WeaponDatabase } from "@/warframe/codex";
import "@/less/builder.less";
import { i18n } from "@/i18n";
import { base62 } from "@/warframe/lib/base62";
import { BuildRecord, getBuild, listBuildsByTarget } from "@/service/library";
import { decodeBuildCode, summarizeBuildCodeWarnings } from "@/warframe/engine/buildCodec";

interface BuildSelectorTab {
  title: string;
  name: string;
  build: WarframeBuild;
  aura: NormalMod;
  exilus: NormalMod;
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
      const core = WarframeDataBase.getWarframeById(String(to.params.id).replace(/_/g, " "));
      if (core) {
        document.title = i18n.t("title.sub", [i18n.t("title.weapon", [core.name])]);
        next();
      } else next("/WarframeNotFound");
    },
  },
})
class WarframeEditor extends Vue {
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
  currentAbility = "0";
  private _lastid = "";
  private _core: Warframe = null;
  selectModIndex = 0;
  selectBuffIndex = 0;

  healthBall = 3;
  energyBall = true;

  get selectModType() {
    if (this.isArchwing) return "Archwing";
    return this.selectModIndex === -2 ? "Aura" : this.selectModIndex === -1 ? "Exilus" : "Warframe";
  }

  get core() {
    if (this._lastid !== this.id) this.reload();
    return this._core;
  }
  get coreBuild() {
    return new WarframeBuild(this.core);
  }

  get isArchwing() {
    return this.core.tags.includes("Archwing");
  }

  renderProps([vn, vv]: [string, number]) {
    return ValuedProperty.parse([vn, vv]);
  }
  renderWeapon(name: string) {
    return WeaponDatabase.getWeaponByName(name).displayName;
  }
  renderWeaponProps(abi: WarframeBuild["Abilities"][number]) {
    const p = this.build.abilityStrength * 1e3;
    if (abi.name === "Peacemaker") return `_z:${base62(p)}`;
    return `_Z:${base62(p)}`;
  }
  changeMode(mode: number) {
    this.build.compareMode = mode;
    this.reloadSelector();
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
    const build = new WarframeBuild(this.core);
    const tab: BuildSelectorTab = {
      title,
      name,
      build,
      aura: null,
      exilus: null,
      mods: Array(8),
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
      console.error("[build] failed to load warframe build code", error);
      this.$message.error(`分享码载入失败：${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
    if (!result.ok) {
      console.error("[build] failed to load warframe build code", result.error);
      this.$message.error(`分享码载入失败：${result.error}`);
      return false;
    }
    if (result.warnings.length) {
      console.warn("[build] warframe build code loaded with warnings", result.warnings);
      this.$message.warning(`分享码已载入，但有 ${result.warnings.length} 项内容被忽略：${summarizeBuildCodeWarnings(result.warnings)}`);
    }
    let { mods, buffs, aura, exilus } = tab.build;
    while (mods.length < 8) mods.push(null);
    buffs.push(null);
    tab.mods = mods;
    tab.buffs = buffs;
    tab.aura = aura;
    tab.exilus = exilus;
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
        const records = await listBuildsByTarget("warframe", targetId);
        if (token !== this._libraryToken || this.core?.url !== targetId) return;
        this.mergeRecordTabs(records);
      } catch (error) {
        console.error("[library] failed to load warframe builds", error);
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
          console.error("[library] failed to load warframe build record", error);
        }
        if (token !== this._routeToken || this.core?.url !== targetId || this.routeTargetId !== targetId) return;
        if (record && record.targetType === "warframe" && record.targetId === targetId) {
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
    if (this.$route.name !== "WarframeEditor" && this.$route.name !== "WarframeEditorWithCode") return;
    if (!this.id || this._lastid === this.id) return;
    this._lastid = this.id;
    this._core = WarframeDataBase.getWarframeById(this.id.replace(/_/g, " "));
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
    let { mods, aura, exilus } = this.currentTab;
    let buffs = compact(this.currentTab.buffs);
    this.build.mods = mods;
    this.build.aura = aura;
    this.build.exilus = exilus;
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
      ? { name: "WarframeEditorWithCode", params: { id: this.core.url, code }, ...query }
      : { name: "WarframeEditor", params: { id: this.core.url }, ...query };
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
      const root = this.$el as HTMLElement;
      let target: HTMLElement;
      if (this.selectModIndex < 0) {
        const slots = Array.from(root.querySelectorAll(".mod-slot")).filter(slot => (slot as HTMLElement).offsetParent && !slot.closest(".mod-slot-grid")) as HTMLElement[];
        target = slots[this.selectModIndex === -2 ? 0 : 1];
      } else {
        const slots = Array.from(root.querySelectorAll(".mod-slot-grid .mod-slot")).filter(slot => (slot as HTMLElement).offsetParent) as HTMLElement[];
        target = slots[this.selectModIndex];
      }
      target?.focus();
    });
  }
  slotRemove(modIndex: number) {
    if (modIndex === -2) this.currentTab.aura = null;
    else if (modIndex === -1) this.currentTab.exilus = null;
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
  get options() {
    return {
      healthBall: ~~this.healthBall,
      energyBall: this.energyBall,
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
      if (this.selectModIndex === -2) this.currentTab.aura = mod;
      if (this.selectModIndex === -1) this.currentTab.exilus = mod;
      else this.currentTab.mods[this.selectModIndex] = mod;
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
    this.build.fill(8, 0);
    this.currentTab.mods = this.build.mods;
    this.currentTab.aura = this.build.aura;
    this.currentTab.exilus = this.build.exilus;
    this.reloadSelector();
    this.pushState();
  }
  fillEmpty() {
    this.build.fillEmpty(8, 0);
    this.currentTab.mods = this.build.mods;
    this.currentTab.aura = this.build.aura;
    this.currentTab.exilus = this.build.exilus;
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
}

export default toNative(WarframeEditor);
</script>
