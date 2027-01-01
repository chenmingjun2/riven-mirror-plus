<template>
  <div class="editor-main">
    <ui-row :gutter="20">
      <ui-col :sm="24" :md="12" :lg="6">
        <!-- 武器信息区域 -->
        <div class="weapon-display">
          <ui-card class="weapon-box">
            <template #header
              ><div class="weapon-name">
                <span class="title">{{ weapon.displayName }}</span>
                <template v-if="build.formaCount">
                  [
                  <span class="forma"> {{ $t("build.formaCount", [build.formaCount]) }} </span>
                  <span class="umbra" v-if="build.umbraCount"> + {{ build.umbraCount }}U </span>
                  ]
                </template>
                <WeaponEffectToggle :weapon="weapon" :active="build.weaponEffectActive" @update:active="setWeaponEffectActive" />
                <ShareQR :url="'https://riven-im.vercel.app' + $route.path" /></div
            ></template>
            <div class="weapon-capacity"></div>
            <div class="weapon-props">
              <!-- 武器模式 -->
              <ui-row :gutter="4" class="prop-diff model-selector" v-if="weapon.modes.length > 1">
                <ui-col :span="8" class="title" v-t="'build.weaponMode'"></ui-col>
                <ui-col :span="16">
                  <ui-select size="small" class="model-name" v-model="build.modeIndex" :placeholder="$t('build.weaponModeTip')" @change="modeIndexChange()">
                    <ui-option v-for="item in attackModeOptions" :key="item.index" :label="item.locName" :value="item.index" />
                  </ui-select>
                </ui-col>
              </ui-row>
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
              <PropDiff :name="$t('build.range')" v-if="build.originalRange" :ori="build.originalRange" :val="build.range" subfix="m"></PropDiff>
              <PropDiff :name="$t('build.fireRate')" :ori="mode.fireRate / 60" :val="build.fireRate" :preci="3"></PropDiff>
              <PropDiff :name="$t('build.critMul')" :ori="mode.critMul" :val="build.critMul" subfix="x"></PropDiff>
              <PropDiff :name="$t('build.critChance')" :ori="mode.critChance" :val="build.critChance" percent></PropDiff>
              <PropDiff :name="$t('build.slideDmg')" v-if="weapon.slideDmg" :ori="weapon.slideDmg" :val="build.panelSlideDamage"></PropDiff>
              <PropDiff :name="$t('build.pellets')" v-if="mode.pellets != 1 || build.pellets != 1" :ori="mode.pellets" :val="build.pellets"></PropDiff>
              <div v-if="weapon.supportsRiven && weapon.disposition > 0">
                <ui-row :gutter="4" class="prop-diff">
                  <ui-col :span="8" class="title">
                    {{ $t("build.ratio") }}
                  </ui-col>
                  <ui-col :span="7" class="diff diff-ori">
                    {{ weapon.disposition }}
                  </ui-col>
                  <ui-col :span="2" class="diff-arrow">&nbsp;</ui-col>
                  <ui-col :span="7" class="diff diff-val">
                    {{ weapon.starText }}
                  </ui-col>
                </ui-row>
              </div>
              <PropDiff data-v-step="1" :name="$t('build.status')" :ori="build.oriRealProcChance" :val="build.realProcChance" percent></PropDiff>
              <!-- 伤害模型 -->
              <ui-row :gutter="4" class="prop-diff model-selector">
                <ui-col :span="8" class="title" v-t="'build.damageModel'"></ui-col>
                <ui-col :span="16">
                  <ui-select size="small" class="model-name" v-model="selectDamageModel" clearable :placeholder="$t('build.damageModelTip')">
                    <ui-option v-for="item in dmgModels" :key="item.id" :label="item.name" :value="item.id" />
                  </ui-select>
                </ui-col>
              </ui-row>
              <ui-row :gutter="4" class="prop-diff model-selector model-selector-armor" v-if="isArmorDamageModel">
                <ui-col :span="8" class="title" v-t="'build.damageModelArmor'"></ui-col>
                <ui-col :span="16">
                  <ui-input size="small" class="armor-value" v-model="modelArmor" clearable :placeholder="$t('build.armorValueTip')" />
                </ui-col>
              </ui-row>
              <PropDiff
                v-for="[dname, ori, val] in mergedDmg"
                :key="dname"
                :icon="dname.toLowerCase()"
                :name="$t(`elements.${dname}`)"
                :ori="ori"
                :val="val"
              ></PropDiff>
              <br />
              <PropDiff :name="$t('build.panelDamage')" :ori="build.originalDamage" :val="build.panelDamage"></PropDiff>
              <PropDiff
                :name="$t('build.attackDamage')"
                :ori="build.oriTotalDamage"
                :val="build.normalDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 0 }"
                @click="changeMode(0)"
              ></PropDiff>
              <PropDiff
                data-v-step="2"
                :name="$t('build.slideDamage')"
                v-if="weapon.slideDmg"
                :ori="build.oriSlideDamage"
                :val="build.slideDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 1 }"
                @click="changeMode(1)"
              ></PropDiff>
              <PropDiff
                :name="$t('build.attackDamagePS')"
                :ori="build.oriTotalDamagePS"
                :val="build.normalDamagePS"
                class="select-cpmode"
                :class="{ active: build.compareMode === 2 }"
                @click="changeMode(2)"
              ></PropDiff>
              <PropDiff
                :name="$t('build.slideDamagePS')"
                v-if="weapon.slideDmg"
                :ori="build.oriSlideDamagePS"
                :val="build.slideDamagePS"
                class="select-cpmode"
                :class="{ active: build.compareMode === 3 }"
                @click="changeMode(3)"
              ></PropDiff>
              <PropDiff
                :name="$t('build.heavyAttack') + ` (x${weapon.heavyAttack})`"
                v-if="weapon.heavyAttack"
                :ori="build.oriHeavyDamage"
                :val="build.heavyDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 4 }"
                @click="changeMode(4)"
              ></PropDiff>
              <ui-tooltip v-if="build.hasSlamAttack" effect="dark" :content="$t('build.slamFalloffTip')" placement="bottom">
                <PropDiff
                  :name="$t('build.slamDamage')"
                  :ori="build.oriSlamDamage"
                  :val="build.slamDamage"
                  class="select-cpmode"
                  :class="{ active: build.compareMode === 5 }"
                  @click="changeMode(5)"
                ></PropDiff>
              </ui-tooltip>
              <ui-tooltip v-if="build.hasHeavySlamAttack" effect="dark" :content="$t('build.slamFalloffTip')" placement="bottom">
                <PropDiff
                  :name="$t('build.heavySlamDamage')"
                  :ori="build.oriHeavySlamDamage"
                  :val="build.heavySlamDamage"
                  class="select-cpmode"
                  :class="{ active: build.compareMode === 6 }"
                  @click="changeMode(6)"
                ></PropDiff>
              </ui-tooltip>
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
              <!-- 武器初始元素 -->
              <ui-form-item v-if="weapon.isProgenitorWeapon">
                <template #label>
                  <ui-tooltip effect="dark" :content="$t('build.progenitorElementTip')" placement="bottom">
                    <span>{{ $t("build.progenitorElement") }}</span>
                  </ui-tooltip>
                </template>
                <div class="progenitor-inputs">
                  <ui-select
                    size="small"
                    v-model="build.progenitorElement"
                    :placeholder="$t('build.progenitorElementNone')"
                    @change="progenitorChange"
                  >
                    <ui-option :label="$t('build.progenitorElementNone')" value=""></ui-option>
                    <ui-option v-for="element in progenitorElements" :key="element" :label="$t(`elements.${element}`)" :value="element"></ui-option>
                  </ui-select>
                  <ui-input-number
                    size="small"
                    v-model="build.progenitorPercent"
                    :min="0"
                    :max="60"
                    :step="1"
                    :precision="0"
                    :disabled="!build.progenitorElement"
                    controls-position="right"
                    @change="progenitorChange"
                  ></ui-input-number>
                  <span class="progenitor-percent">%</span>
                </div>
              </ui-form-item>
              <!-- 连击加成 -->
              <ui-form-item :label="$t('buildview.comboMul')">
                <ui-tooltip effect="dark" :content="$t('buildview.comboMulTip')" placement="bottom">
                  <ui-input-number class="right-side" size="small" v-model="comboMul" @change="optionChange" :min="0" :max="12"></ui-input-number>
                </ui-tooltip>
              </ui-form-item>
              <!-- 镀层MOD叠层 -->
              <ui-form-item v-if="hasGalvanizedKillMods" :label="$t('buildview.galvanizedStacks')">
                <ui-tooltip effect="dark" :content="$t('buildview.galvanizedStacksTip')" placement="bottom">
                  <ui-input-number
                    class="right-side"
                    size="small"
                    v-model="galvanizedStacks"
                    @change="optionChange"
                    :min="0"
                    :max="4"
                    controls-position="right"
                  ></ui-input-number>
                </ui-tooltip>
              </ui-form-item>
              <!-- 初始连击 -->
              <ui-form-item v-if="build.initialCombo > 0" :label="$t('buildview.initialCombo')">
                <ui-tooltip effect="dark" :content="$t('buildview.initialComboTip')" placement="bottom">
                  <span class="right-side initial-combo-value">{{ initialComboText }}</span>
                </ui-tooltip>
              </ui-form-item>
              <!-- 重击效率 -->
              <ui-form-item v-if="build.heavyAttackEfficiency > 0" :label="$t('buildview.heavyAttackEfficiency')">
                <ui-tooltip effect="dark" :content="$t('buildview.heavyAttackEfficiencyTip')" placement="bottom">
                  <span class="right-side">{{ heavyAttackEfficiencyText }}</span>
                </ui-tooltip>
              </ui-form-item>
              <!-- 爆头几率 -->
              <ui-form-item :label="$t('buildview.headshotChance')">
                <ui-tooltip effect="dark" :content="$t('buildview.headshotChanceTip')" placement="bottom">
                  <ui-slider class="right-side fill" v-model="headShotChance" size="small" :format-tooltip="v => v + '%'" @change="optionChange"></ui-slider>
                </ui-tooltip>
              </ui-form-item>
              <!-- 异况数字化 -->
              <ui-form-item :label="$t('buildview.condiOver')">
                <ui-tooltip effect="dark" :content="$t('buildview.condiOverTip')" placement="bottom">
                  <ui-switch class="right-side" size="small" v-model="calcCondiOver" @change="optionChange"></ui-switch>
                </ui-tooltip>
              </ui-form-item>
              <!-- 等级调整 -->
              <ui-form-item :label="$t('buildview.levelSetting')">
                <ui-switch class="right-side" size="small" v-model="levelSetting"></ui-switch>
              </ui-form-item>
            </ui-form>
          </ui-card>
        </div>
      </ui-col>
      <!-- MOD编辑器区域 -->
      <ui-col :sm="24" :md="12" :lg="18">
        <div class="build-tabs-shell">
          <ui-tabs v-model="tabValue" editable @edit="handleTabsEdit">
          <ui-tab-pane
            :key="index"
            v-for="(item, index) in tabs"
            :label="item.title"
            :name="item.name"
            :closable="item.isNew && tabs.filter(tab => tab.isNew).length > 1"
          >
            <ModularWeaponLoadoutPanel v-if="weapon.isZaw" :build="build" @change="zawLoadoutChange" />
            <div v-if="hasEnhancements && item.name === tabValue" class="weapon-enhancements">
              <div class="weapon-enhancements-head">
                <span class="title">{{ $t("build.enhancements") }}</span>
                <span class="hint">{{ $t("build.enhancementsHint") }}</span>
              </div>
              <div class="weapon-enhancements-grid">
                <IncarnonPanel v-if="hasIncarnonData" :weapon="weapon" :build="build" :selection="currentTab.incarnon" @update:selection="incarnonChange" />
                <ArcanePanel
                  v-if="hasArcanePrimary"
                  :weapon="weapon"
                  :build="build"
                  :arcane="currentTab.arcane"
                  :stacks="currentTab.arcaneStacks"
                  @update:arcane="arcaneChange"
                  @update:stacks="arcaneStacksChange"
                />
                <ModularSpecialArcanePanel v-if="hasSpecialArcane" :build="build" @change="zawLoadoutChange" />
              </div>
            </div>
            <ui-row v-if="weapon.supportsStance" type="flex" class="mod-slot-container weapon-stance-slot autozoom" :gutter="12">
              <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
                <LeveledModSlot
                  :icon="item.build.stancePol || 'penjaga'"
                  @level="refleshMods()"
                  @change="slotClick(9)"
                  @remove="slotRemove(9)"
                  :mod="item.stance"
                  :build="item.build"
                  :polarization="item.build.stancePol"
                />
              </ui-col>
            </ui-row>
            <!-- MOD区域 -->
            <ui-row type="flex" class="mod-slot-container autozoom" :gutter="12">
              <ModSlotList
                :mods="item.mods"
                :build="item.build"
                :level-setting="levelSetting"
                @update:mods="setTabMods(item, $event)"
                @level="refleshMods()"
                @change="slotClick($event)"
                @remove="slotRemove($event)"
              />
            </ui-row>
            <ui-row v-if="weapon.supportsExilus" type="flex" class="mod-slot-container weapon-exilus-slot autozoom" :gutter="12">
              <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
                <LeveledModSlot
                  icon="exilus"
                  @level="refleshMods()"
                  @change="slotClick(8)"
                  @remove="slotRemove(8)"
                  :mod="item.exilus"
                  :build="item.build"
                  :polarization="item.build.exilusPol"
                />
              </ui-col>
            </ui-row>
            <div class="buff-head">{{ $t("build.buff") }}</div>
            <!-- Buff区域 -->
            <ui-row type="flex" class="buff-slot-container autozoom" :gutter="12">
              <div class="block">
                <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6" v-for="(buff, index) in item.buffs" :key="index">
                  <div class="buff-slot" :class="[{ active: !buff }]" @click="!buff && buffClick(index)" :data-v-step="index === 0 && '3'">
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
                          <div class="buff-sum">{{ PNNum(100 * item.build.buffValue(index)) }}% {{ $t("build.total") }}</div>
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
            <BuildLibrarySave
              v-if="currentTab"
              :build="build"
              target-type="weapon"
              :target-id="weapon.url"
              :mode-index="build.modeIndex"
              @saved="onLibrarySaved"
            />
          </div>
        </div>
        <!-- 扩展功能区 -->
        <ui-tabs value="minimap" class="external-area" data-v-step="4">
          <!-- 缩略图 -->
          <ui-tab-pane class="minimap" :label="$t('build.minimap')" name="minimap">
            <BuildMinimap :build="build" />
          </ui-tab-pane>
          <!-- 触发计算 -->
          <ui-tab-pane class="statusinfo" :label="$t('build.statusinfo')" name="statusinfo">
            <StatusInfoDisplay :info="build.statusInfo" :common="build.commonStatusInfo" />
          </ui-tab-pane>
          <!-- 概率可视化 -->
          <ui-tab-pane class="provis" :label="$t('build.provis')" name="provis">
            <ProbabilityVisualization
              :criti="build.critChance"
              :critMul="build.critMul"
              :multi="build.pellets"
              :totalDamageFloor="build.totalDamageFloor"
              :totalDamageCeil="build.totalDamageCeil"
            />
          </ui-tab-pane>
        </ui-tabs>
      </ui-col>
    </ui-row>
    <ui-dialog
      class="mod-select-dialog"
      :title="modDialogTitle"
      v-model="dialogVisible"
      width="960px"
      @opened="focusModSelector"
      @closed="focusModSlotAfterClose"
    >
      <ModSelector
        type="Weapon"
        ref="selector"
        :build="build"
        :selected-mod="selectedMod"
        :slot-index="selectModIndex"
        @command="modSelect($event)"
        @dialog-title="setModDialogTitle"
      ></ModSelector>
    </ui-dialog>
    <ui-dialog :title="$t('build.selectBuff')" v-model="buffDialogVisible" width="600px">
      <BuffSelector ref="buffselector" :build="build" @command="buffSelect($event)"></BuffSelector>
    </ui-dialog>
    <v-tour name="baseTour" :steps="steps" :options="tourOptions" :callbacks="{ onStop: onTourStop }"></v-tour>
  </div>
</template>
<script lang="ts">
import { Vue, Component, Watch, Prop, toNative } from "vue-facing-decorator";
import PropDiff from "@/components/PropDiff.vue";
import ModSelector from "@/components/ModSelector.vue";
import BuffSelector from "@/components/BuffSelector.vue";
import BuildLibrarySave from "@/components/BuildLibrarySave.vue";
import StatusInfoDisplay from "@/components/StatusInfoDisplay.vue";
import ProbabilityVisualization from "@/components/ProbabilityVisualization";
import BuildMinimap from "@/components/BuildMinimap.vue";
import ShareQR from "@/components/ShareQR.vue";
import WeaponEffectToggle from "@/components/WeaponEffectToggle.vue";
import ModSlot from "@/components/ModSlot.vue";
import LeveledModSlot from "@/components/LeveledModSlot.vue";
import ModSlotList from "@/components/ModSlotList.vue";
import IncarnonPanel from "@/components/IncarnonPanel.vue";
import ArcanePanel from "@/components/ArcanePanel.vue";
import ModularWeaponLoadoutPanel from "@/components/ModularWeaponLoadoutPanel.vue";
import ModularSpecialArcanePanel from "@/components/ModularSpecialArcanePanel.vue";
import { BaseBuildEditor } from "./BaseBuildEditor";
import { ModBuild, ProgenitorElementList } from "@/warframe/modbuild";
import { NormalMod, Weapon, Codex, IncarnonDatabase, getArcanesForWeapon } from "@/warframe/codex";
import { MeleeModBuild, MeleeCompareMode } from "@/warframe/meleemodbuild";
import { ZawModBuild } from "@/warframe/modularbuild";
import "@/less/builder.less";

declare interface BuildSelectorTab {
  title: string;
  name: string;
  build: ModBuild;
  mods: NormalMod[];
}

@Component({
  components: {
    ModSelector,
    BuildLibrarySave,
    LeveledModSlot,
    PropDiff,
    BuffSelector,
    StatusInfoDisplay,
    ModSlot,
    ModSlotList,
    ProbabilityVisualization,
    ShareQR,
    WeaponEffectToggle,
    BuildMinimap,
    IncarnonPanel,
    ArcanePanel,
    ModularWeaponLoadoutPanel,
    ModularSpecialArcanePanel,
  },
})
class MeleeBuildEditor extends BaseBuildEditor {
  @Prop() weapon: Weapon;

  get build() {
    return this.currentTab.build as MeleeModBuild;
  }

  /** 普通攻击可选的武器模式；震地攻击由独立引擎单独计算，不在普通模式下拉中出现 */
  get attackModeOptions() {
    return (this.weapon?.modes || [])
      .map((mode, index) => ({ name: mode.name || "", locName: mode.locName, index }))
      .filter(mode => !/slam attack$/i.test(mode.name));
  }
  get hasIncarnonData() {
    return !!IncarnonDatabase.get(this.weapon?.name);
  }
  get hasArcanePrimary() {
    return getArcanesForWeapon(this.weapon).length > 0;
  }
  get hasSpecialArcane() {
    return !!this.weapon?.isZaw;
  }
  get hasEnhancements() {
    return this.hasIncarnonData || this.hasArcanePrimary || this.hasSpecialArcane;
  }

  get headShotChance() {
    return ~~(this.build.headShotChance * 100);
  }
  set headShotChance(value) {
    this.build.headShotChance = value / 100;
  }

  comboMul = 4;
  galvanizedStacks = 4;
  calcCondiOver = true;

  @Watch("weapon")
  reload() {
    this.comboMul = this.weapon.tags.has("Virtual") ? 0 : 4;
    this.galvanizedStacks = 4;
    this.calcCondiOver = !this.weapon.tags.has("Virtual");
    super.reload();
  }
  reloadSelector() {
    this.$refs.selector && (this.$refs.selector as any).reload();
    this.$refs.buffselector && (this.$refs.buffselector as any).reload();
  }

  get options() {
    return {
      comboLevel: this.comboMul / 2,
      galvanizedStacks: this.galvanizedStacks,
      calcCondiOver: this.calcCondiOver,
    };
  }

  get hasGalvanizedKillMods() {
    return !!this.currentTab?.build?.mods?.some(mod => mod && ["Galvanized Steel", "Galvanized Reflex", "Galvanized Elementalist"].includes(mod.id));
  }
  get initialComboText() {
    return this.$t("buildview.initialComboValue", [Math.round(this.build.initialCombo), this.build.comboMulti]);
  }
  get heavyAttackEfficiencyText() {
    return this.$t("buildview.heavyAttackEfficiencyValue", [+(this.build.heavyAttackEfficiency * 100).toFixed(1)]);
  }

  get defalutMode() {
    let melee = this.weapon;
    let slideList = ["Whip", "Polearm", "Staff"];
    if (melee.tags.has(...slideList)) return MeleeCompareMode.SlideDamagePS;
    return melee.tags.has("Virtual") ? MeleeCompareMode.TotalDamage : MeleeCompareMode.TotalDamagePS;
  }

  newBuild(weapon: Weapon) {
    if (weapon.tags.has("Virtual")) this.comboMul = 1;
    let b = weapon.isZaw ? new ZawModBuild(weapon, null, this.options) : new MeleeModBuild(weapon, null, this.options);
    b.fastMode = false;
    b.compareMode = this.defalutMode;
    const pickedMode = this.weapon?.modes?.[this.modeIndex];
    if (this.modeIndex && pickedMode && !/slam attack$/i.test(pickedMode.name || "")) {
      b.modeIndex = this.modeIndex;
    }
    b.calcMods();
    return b;
  }
  // === 事件处理 ===
  zawLoadoutChange() {
    this.syncWeaponIdentity();
  }
  optionChange() {
    if (!this.weapon) return;
    this.build.options = this.options;
    this.build.calcMods();
    this.reloadSelector();
  }
  progenitorElements = ProgenitorElementList;
  progenitorChange() {
    this.optionChange();
    this.replaceState();
  }
  // 子类不实现会报错
  handleTabsEdit(targetName, action: "add" | "remove") {
    super.handleTabsEdit(targetName, action);
  }
  // === 生命周期钩子 ===
  beforeMount() {
    this.reload();
  }
  mounted() {
    super.onMounted();
  }
}

export default toNative(MeleeBuildEditor);
</script>
