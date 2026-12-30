<template>
  <div class="editor-main">
    <el-row :gutter="20">
      <el-col :sm="24" :md="12" :lg="6">
        <!-- 武器信息区域 -->
        <div class="weapon-display">
          <el-card class="weapon-box">
            <template #header
              ><div class="weapon-name">
                <span class="title">{{ weapon.displayName }}</span>
                <template v-if="build.formaCount">
                  [
                  <span class="forma"> {{ $t("build.formaCount", [build.formaCount]) }} </span>
                  <span class="umbra" v-if="build.umbraCount"> + {{ build.umbraCount }}U </span>
                  ]
                </template>
                <ShareQR :url="'https://riven-im.vercel.app' + $route.path" /></div
            ></template>
            <div class="weapon-capacity"></div>
            <div class="weapon-props">
              <!-- 武器模式 -->
              <el-row :gutter="4" class="prop-diff model-selector" v-if="weapon.modes.length > 1">
                <el-col :span="8" class="title" v-t="'build.weaponMode'"></el-col>
                <el-col :span="16">
                  <el-select size="small" class="model-name" v-model="build.modeIndex" :placeholder="$t('build.weaponModeTip')" @change="modeIndexChange()">
                    <el-option v-for="item in attackModeOptions" :key="item.index" :label="item.locName" :value="item.index" />
                  </el-select>
                </el-col>
              </el-row>
              <!-- 容量 -->
              <el-row :gutter="4" class="prop-diff cost-show">
                <el-col :span="8" class="title">{{ $t("build.cost") }}</el-col>
                <el-col :span="7" class="diff diff-ori" :class="{ error: build.maxCost < build.totalCost }">
                  {{ build.maxCost - build.totalCost }}
                </el-col>
                <template v-if="build.totalCost > 0">
                  <el-col :span="2" class="diff-arrow">/</el-col>
                  <el-col :span="7" class="diff diff-val">
                    {{ build.maxCost }}
                  </el-col>
                </template>
              </el-row>
              <PropDiff :name="$t('build.range')" v-if="build.originalRange" :ori="build.originalRange" :val="build.range" subfix="m"></PropDiff>
              <PropDiff :name="$t('build.fireRate')" :ori="mode.fireRate / 60" :val="build.fireRate" :preci="3"></PropDiff>
              <PropDiff :name="$t('build.critMul')" :ori="mode.critMul" :val="build.critMul" subfix="x"></PropDiff>
              <PropDiff :name="$t('build.critChance')" :ori="mode.critChance" :val="build.critChance" percent></PropDiff>
              <PropDiff :name="$t('build.slideDmg')" v-if="weapon.slideDmg" :ori="weapon.slideDmg" :val="build.panelSlideDamage"></PropDiff>
              <PropDiff :name="$t('build.pellets')" v-if="mode.pellets != 1 || build.pellets != 1" :ori="mode.pellets" :val="build.pellets"></PropDiff>
              <div v-if="weapon.supportsRiven && weapon.disposition > 0">
                <el-row :gutter="4" class="prop-diff">
                  <el-col :span="8" class="title">
                    {{ $t("build.ratio") }}
                  </el-col>
                  <el-col :span="7" class="diff diff-ori">
                    {{ weapon.disposition }}
                  </el-col>
                  <el-col :span="2" class="diff-arrow">&nbsp;</el-col>
                  <el-col :span="7" class="diff diff-val">
                    {{ weapon.starText }}
                  </el-col>
                </el-row>
              </div>
              <PropDiff data-v-step="1" :name="$t('build.status')" :ori="build.oriRealProcChance" :val="build.realProcChance" percent></PropDiff>
              <!-- 伤害模型 -->
              <el-row :gutter="4" class="prop-diff model-selector">
                <el-col :span="8" class="title" v-t="'build.damageModel'"></el-col>
                <el-col :span="16">
                  <el-select size="small" class="model-name" v-model="selectDamageModel" clearable :placeholder="$t('build.damageModelTip')">
                    <el-option v-for="item in dmgModels" :key="item.id" :label="item.name" :value="item.id" />
                  </el-select>
                </el-col>
              </el-row>
              <el-row :gutter="4" class="prop-diff model-selector model-selector-armor" v-if="isArmorDamageModel">
                <el-col :span="8" class="title" v-t="'build.damageModelArmor'"></el-col>
                <el-col :span="16">
                  <el-input size="small" class="armor-value" v-model="modelArmor" clearable :placeholder="$t('build.armorValueTip')" />
                </el-col>
              </el-row>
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
              <el-tooltip v-if="build.hasSlamAttack" effect="dark" :content="$t('build.slamFalloffTip')" placement="bottom">
                <PropDiff
                  :name="$t('build.slamDamage')"
                  :ori="build.oriSlamDamage"
                  :val="build.slamDamage"
                  class="select-cpmode"
                  :class="{ active: build.compareMode === 5 }"
                  @click="changeMode(5)"
                ></PropDiff>
              </el-tooltip>
              <el-tooltip v-if="build.hasHeavySlamAttack" effect="dark" :content="$t('build.slamFalloffTip')" placement="bottom">
                <PropDiff
                  :name="$t('build.heavySlamDamage')"
                  :ori="build.oriHeavySlamDamage"
                  :val="build.heavySlamDamage"
                  class="select-cpmode"
                  :class="{ active: build.compareMode === 6 }"
                  @click="changeMode(6)"
                ></PropDiff>
              </el-tooltip>
            </div>
          </el-card>
          <!-- 选项区域 -->
          <el-card class="build-tools">
            <el-button-group class="build-tools-action">
              <el-button type="primary" size="small" @click="fill()">{{ $t("build.fill") }}</el-button>
              <el-button type="primary" size="small" @click="fillEmpty()">{{ $t("build.fillEmpty") }}</el-button>
              <el-button type="primary" size="small" @click="clear()">{{ $t("build.clear") }}</el-button>
            </el-button-group>
            <el-form class="build-form-editor">
              <!-- 武器初始元素 -->
              <el-form-item v-if="weapon.isProgenitorWeapon">
                <template #label>
                  <el-tooltip effect="dark" :content="$t('build.progenitorElementTip')" placement="bottom">
                    <span>{{ $t("build.progenitorElement") }}</span>
                  </el-tooltip>
                </template>
                <div class="progenitor-inputs">
                  <el-select
                    size="small"
                    v-model="build.progenitorElement"
                    :placeholder="$t('build.progenitorElementNone')"
                    @change="progenitorChange"
                  >
                    <el-option :label="$t('build.progenitorElementNone')" value=""></el-option>
                    <el-option v-for="element in progenitorElements" :key="element" :label="$t(`elements.${element}`)" :value="element"></el-option>
                  </el-select>
                  <el-input-number
                    size="small"
                    v-model="build.progenitorPercent"
                    :min="0"
                    :max="60"
                    :step="1"
                    :precision="0"
                    :disabled="!build.progenitorElement"
                    controls-position="right"
                    @change="progenitorChange"
                  ></el-input-number>
                  <span class="progenitor-percent">%</span>
                </div>
              </el-form-item>
              <!-- 连击加成 -->
              <el-form-item :label="$t('buildview.comboMul')">
                <el-tooltip effect="dark" :content="$t('buildview.comboMulTip')" placement="bottom">
                  <el-input-number class="right-side" size="small" v-model="comboMul" @change="optionChange" :min="0" :max="12"></el-input-number>
                </el-tooltip>
              </el-form-item>
              <!-- 镀层MOD叠层 -->
              <el-form-item v-if="hasGalvanizedKillMods" :label="$t('buildview.galvanizedStacks')">
                <el-tooltip effect="dark" :content="$t('buildview.galvanizedStacksTip')" placement="bottom">
                  <el-input-number
                    class="right-side"
                    size="small"
                    v-model="galvanizedStacks"
                    @change="optionChange"
                    :min="0"
                    :max="4"
                    controls-position="right"
                  ></el-input-number>
                </el-tooltip>
              </el-form-item>
              <!-- 初始连击 -->
              <el-form-item v-if="build.initialCombo > 0" :label="$t('buildview.initialCombo')">
                <el-tooltip effect="dark" :content="$t('buildview.initialComboTip')" placement="bottom">
                  <span class="right-side initial-combo-value">{{ initialComboText }}</span>
                </el-tooltip>
              </el-form-item>
              <!-- 重击效率 -->
              <el-form-item v-if="build.heavyAttackEfficiency > 0" :label="$t('buildview.heavyAttackEfficiency')">
                <el-tooltip effect="dark" :content="$t('buildview.heavyAttackEfficiencyTip')" placement="bottom">
                  <span class="right-side">{{ heavyAttackEfficiencyText }}</span>
                </el-tooltip>
              </el-form-item>
              <!-- 爆头几率 -->
              <el-form-item :label="$t('buildview.headshotChance')">
                <el-tooltip effect="dark" :content="$t('buildview.headshotChanceTip')" placement="bottom">
                  <el-slider class="right-side fill" v-model="headShotChance" size="small" :format-tooltip="v => v + '%'" @change="optionChange"></el-slider>
                </el-tooltip>
              </el-form-item>
              <!-- 异况数字化 -->
              <el-form-item :label="$t('buildview.condiOver')">
                <el-tooltip effect="dark" :content="$t('buildview.condiOverTip')" placement="bottom">
                  <el-switch class="right-side" size="small" v-model="calcCondiOver" @change="optionChange"></el-switch>
                </el-tooltip>
              </el-form-item>
              <!-- 等级调整 -->
              <el-form-item :label="$t('buildview.levelSetting')">
                <el-switch class="right-side" size="small" v-model="levelSetting"></el-switch>
              </el-form-item>
            </el-form>
          </el-card>
        </div>
      </el-col>
      <!-- MOD编辑器区域 -->
      <el-col :sm="24" :md="12" :lg="18">
        <div class="build-tabs-shell">
          <el-tabs v-model="tabValue" editable @edit="handleTabsEdit">
          <el-tab-pane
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
              </div>
            </div>
            <el-row v-if="weapon.supportsStance" type="flex" class="mod-slot-container weapon-stance-slot autozoom" :gutter="12">
              <el-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
                <LeveledModSlot
                  :icon="item.build.stancePol || 'penjaga'"
                  @level="refleshMods()"
                  @change="slotClick(9)"
                  @remove="slotRemove(9)"
                  :mod="item.stance"
                  :build="item.build"
                  :polarization="item.build.stancePol"
                />
              </el-col>
            </el-row>
            <!-- MOD区域 -->
            <el-row type="flex" class="mod-slot-container autozoom" :gutter="12">
              <ModSlotList
                :mods="item.mods"
                :build="item.build"
                :level-setting="levelSetting"
                @update:mods="setTabMods(item, $event)"
                @level="refleshMods()"
                @change="slotClick($event)"
                @remove="slotRemove($event)"
              />
            </el-row>
            <el-row v-if="weapon.supportsExilus" type="flex" class="mod-slot-container weapon-exilus-slot autozoom" :gutter="12">
              <el-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
                <LeveledModSlot
                  icon="exilus"
                  @level="refleshMods()"
                  @change="slotClick(8)"
                  @remove="slotRemove(8)"
                  :mod="item.exilus"
                  :build="item.build"
                  :polarization="item.build.exilusPol"
                />
              </el-col>
            </el-row>
            <div class="buff-head">{{ $t("build.buff") }}</div>
            <!-- Buff区域 -->
            <el-row type="flex" class="buff-slot-container autozoom" :gutter="12">
              <div class="block">
                <el-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6" v-for="(buff, index) in item.buffs" :key="index">
                  <div class="buff-slot" :class="[{ active: !buff }]" @click="!buff && buffClick(index)" :data-v-step="index === 0 && '3'">
                    <template v-if="buff">
                      <div class="buff-title" :class="{ layers: buff.layerEnable, powers: buff.powerEnable }">
                        <div class="buff-name">{{ $t(`buff.${buff.name}`) }}</div>
                        <div class="buff-parm layer" v-if="buff.layerEnable">
                          <el-input-number
                            @change="refleshMods()"
                            size="small"
                            v-model="buff.layer"
                            :min="0"
                            :max="buff.data.multiLayer.maxStack"
                          ></el-input-number>
                        </div>
                        <div class="buff-parm power" v-if="buff.powerEnable">
                          <el-input-number @change="refleshMods()" :step="0.5" size="small" v-model="buff.power"></el-input-number>
                        </div>
                      </div>
                      <div class="buff-detail" @click.stop="buffRemove(index)">
                        <div class="buff-stat">
                          <div class="buff-prop" v-for="prop in buff.vProps" :key="prop.id">{{ prop.fullName }}</div>
                          <div class="buff-sum">{{ PNNum(100 * item.build.buffValue(index)) }}% {{ $t("build.total") }}</div>
                        </div>
                        <div class="buff-action">
                          <button type="button" class="buff-slot-remove">
                            <i class="el-icon-close"></i>
                          </button>
                        </div>
                      </div>
                    </template>
                    <i v-else class="el-icon-plus"></i>
                  </div>
                </el-col>
              </div>
            </el-row>
          </el-tab-pane>
          </el-tabs>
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
        <el-tabs value="minimap" class="external-area" data-v-step="4">
          <!-- 缩略图 -->
          <el-tab-pane class="minimap" :label="$t('build.minimap')" name="minimap">
            <BuildMinimap :build="build" />
          </el-tab-pane>
          <!-- 触发计算 -->
          <el-tab-pane class="statusinfo" :label="$t('build.statusinfo')" name="statusinfo">
            <StatusInfoDisplay :info="build.statusInfo" :common="build.commonStatusInfo" />
          </el-tab-pane>
          <!-- 幻影装置-->
          <el-tab-pane class="enemy-sim" :label="$t('build.simulacrum')" name="simulacrum">
            <h2>melee is unsupport!</h2>
          </el-tab-pane>
          <!-- 概率可视化 -->
          <el-tab-pane class="provis" :label="$t('build.provis')" name="provis">
            <ProbabilityVisualization
              :criti="build.critChance"
              :critMul="build.critMul"
              :multi="build.pellets"
              :totalDamageFloor="build.totalDamageFloor"
              :totalDamageCeil="build.totalDamageCeil"
            />
          </el-tab-pane>
          <!-- 其他信息 -->
          <el-tab-pane class="otherinfo" :label="$t('build.otherinfo')" name="otherinfo">
            <OtherInfoDisplay :build="build" />
          </el-tab-pane>
        </el-tabs>
      </el-col>
    </el-row>
    <el-dialog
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
    </el-dialog>
    <el-dialog :title="$t('build.selectBuff')" v-model="buffDialogVisible" width="600px">
      <BuffSelector ref="buffselector" :build="build" @command="buffSelect($event)"></BuffSelector>
    </el-dialog>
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
import OtherInfoDisplay from "@/components/OtherInfoDisplay.vue";
import BuildMinimap from "@/components/BuildMinimap.vue";
import ShareQR from "@/components/ShareQR.vue";
import ModSlot from "@/components/ModSlot.vue";
import LeveledModSlot from "@/components/LeveledModSlot.vue";
import ModSlotList from "@/components/ModSlotList.vue";
import IncarnonPanel from "@/components/IncarnonPanel.vue";
import ArcanePanel from "@/components/ArcanePanel.vue";
import ModularWeaponLoadoutPanel from "@/components/ModularWeaponLoadoutPanel.vue";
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
    OtherInfoDisplay,
    ShareQR,
    BuildMinimap,
    IncarnonPanel,
    ArcanePanel,
    ModularWeaponLoadoutPanel,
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
  get hasEnhancements() {
    return this.hasIncarnonData || this.hasArcanePrimary;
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
