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
                    <el-option v-for="(item, k) in weapon.modes" :key="k" :label="item.locName" :value="k" />
                  </el-select>
                </el-col>
              </el-row>
              <!-- 容量 -->
              <el-row :gutter="4" class="prop-diff cost-show" v-if="!weapon.isAmp">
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
              <PropDiff v-if="isChargeAmp" :name="zhLabel ? '能量上限' : 'Energy Capacity'" :ori="ampEnergyCapacityBase" :val="build.magazineSize"></PropDiff>
              <PropDiff v-else :name="$t('build.magazine')" :ori="mode.magazine" :val="build.magazineSize"></PropDiff>
              <PropDiff :name="$t('build.prjSpeed')" v-if="mode.prjSpeed" :ori="mode.prjSpeed" :val="build.prjSpeed" subfix=" m/s" :preci="1"></PropDiff>
              <PropDiff :name="$t('build.rangeLimit')" v-if="mode.range" :ori="mode.range" :val="build.rangeLimit" subfix=" m" :preci="1"></PropDiff>
              <PropDiff :name="$t('build.fireRate')" :ori="mode.fireRate / 60" :val="build.fireRate" :preci="3"></PropDiff>
              <PropDiff :name="$t('build.critMul')" :ori="mode.critMul" :val="build.critMul" subfix="x"></PropDiff>
              <PropDiff :name="$t('build.critChance')" :ori="mode.critChance" :val="build.critChance" percent></PropDiff>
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
              <template v-if="isChargeAmp">
                <PropDiff :name="zhLabel ? '充能延迟' : 'Charge Delay'" :ori="ampChargeDelayBase" :val="ampChargeDelayValue" subfix="s" :preci="2" negative></PropDiff>
                <PropDiff :name="zhLabel ? '充能速率' : 'Charge Rate'" :ori="ampChargeRateBase" :val="ampChargeRateValue" subfix=" /s" :preci="1"></PropDiff>
              </template>
              <PropDiff v-else-if="!isIncarnonForm" :name="$t('build.reload')" :ori="mode.reload" :val="build.reloadTime" :preci="2" negative></PropDiff>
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
                :name="$t('build.totalDamage')"
                :ori="build.oriTotalDamage"
                :val="build.totalDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 0 }"
                @click="changeMode(0)"
              ></PropDiff>
              <PropDiff
                v-if="weapon.isSniper"
                :name="$t('build.firstAmmoDamage')"
                :ori="build.oriTotalDamage"
                :val="build.firstAmmoDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 3 }"
                @click="changeMode(3)"
              ></PropDiff>
              <PropDiff
                data-v-step="2"
                :name="$t('build.burstDamage')"
                :ori="build.oriBurstDamage"
                :val="build.burstDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 1 }"
                @click="changeMode(1)"
              ></PropDiff>
              <PropDiff
                v-if="!isIncarnonForm"
                :name="$t('build.sustainedDamage')"
                :ori="build.oriSustainedDamage"
                :val="build.sustainedDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 2 }"
                @click="changeMode(2)"
              ></PropDiff>
              <PropDiff
                :name="$t('build.weakPointDamage')"
                :ori="build.oriWeakPointDamage"
                :val="build.weakPointDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 4 }"
                @click="changeMode(4)"
              ></PropDiff>
              <PropDiff
                :name="$t('build.weakPointBurstDamage')"
                :ori="build.oriWeakPointBurstDamage"
                :val="build.weakPointBurstDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 5 }"
                @click="changeMode(5)"
              ></PropDiff>
              <PropDiff
                v-if="!isIncarnonForm"
                :name="$t('build.weakPointSustainedDamage')"
                :ori="build.oriWeakPointSustainedDamage"
                :val="build.weakPointSustainedDamage"
                class="select-cpmode"
                :class="{ active: build.compareMode === 6 }"
                @click="changeMode(6)"
              ></PropDiff>
              <div class="elemental-bonus-box">
                <el-row class="prop-diff elemental-bonus-toggle">
                  <el-col :span="12" class="title">
                    <el-tooltip effect="dark" :content="$t('build.elementalBonusTip')" placement="bottom">
                      <span>{{ $t("build.elementalBonus") }}</span>
                    </el-tooltip>
                  </el-col>
                  <el-col :span="12" class="elemental-bonus-switch">
                    <el-switch size="small" v-model="build.useElementalBonus" @change="elementalBonusChange"></el-switch>
                  </el-col>
                </el-row>
                <template v-if="build.useElementalBonus">
                  <div v-if="build.hasViralDamage" class="elemental-bonus-row">
                    <el-tooltip effect="dark" :content="$t('build.viralStacksTip')" placement="bottom">
                      <span class="elemental-bonus-label">{{ $t("build.viralStacks") }}</span>
                    </el-tooltip>
                    <el-input-number
                      size="small"
                      v-model="build.viralStacks"
                      :min="0"
                      :max="10"
                      :step="1"
                      step-strictly
                      controls-position="right"
                      @change="elementalBonusChange"
                    ></el-input-number>
                    <span class="elemental-bonus-value">{{ $t("build.viralStatusGain", [build.viralDamageMul.toFixed(2)]) }}</span>
                  </div>
                  <div v-if="build.hasColdDamage" class="elemental-bonus-row">
                    <el-tooltip effect="dark" :content="$t('build.coldStacksTip')" placement="bottom">
                      <span class="elemental-bonus-label">{{ $t("build.coldStacks") }}</span>
                    </el-tooltip>
                    <el-input-number
                      size="small"
                      v-model="build.coldStacks"
                      :min="0"
                      :max="10"
                      :step="1"
                      step-strictly
                      controls-position="right"
                      @change="elementalBonusChange"
                    ></el-input-number>
                    <span class="elemental-bonus-value">{{ $t("build.coldStatusGain", [build.coldCritDamageBonus.toFixed(2)]) }}</span>
                  </div>
                  <div v-if="!build.hasViralDamage && !build.hasColdDamage" class="elemental-bonus-none">{{ $t("build.elementalBonusNoElement") }}</div>
                </template>
              </div>
            </div>
          </el-card>
          <!-- 选项区域 -->
          <el-card class="build-tools">
            <el-button-group class="build-tools-action" v-if="!weapon.isAmp">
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
              <!-- 开镜倍率 -->
              <el-form-item :label="$t('buildview.zoom')" v-if="weapon.maxZoomLevel">
                <el-slider
                  class="right-side fill"
                  v-model="zoomLevel"
                  size="small"
                  :min="0"
                  :max="weapon.maxZoomLevel"
                  show-stops
                  :format-tooltip="v => (v ? weapon.zoom[v - 1].ratio : 1) + 'x'"
                  @change="optionChange"
                ></el-slider>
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
            <ModularWeaponLoadoutPanel v-if="weapon.isKitgun" :build="build" @change="kitgunLoadoutChange" @mode-change="kitgunModeChange" />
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
                  :slot="weapon.isArchgun ? 'primary' : null"
                  :title="weapon.isArchgun ? $t('build.arcanePrimary') : ''"
                  :arcane="currentTab.arcane"
                  :stacks="currentTab.arcaneStacks"
                  @update:arcane="arcaneChange"
                  @update:stacks="arcaneStacksChange"
                />
                <ArcanePanel
                  v-if="hasArcaneSecondary"
                  :weapon="weapon"
                  :build="build"
                  slot="secondary"
                  :title="$t('build.arcaneSecondary')"
                  :arcane="currentTab.secondaryArcane"
                  :stacks="currentTab.secondaryArcaneStacks"
                  @update:arcane="secondaryArcaneChange"
                  @update:stacks="secondaryArcaneStacksChange"
                />
              </div>
            </div>
            <!-- MOD区域 -->
            <el-row type="flex" class="mod-slot-container autozoom" :gutter="12" v-if="!weapon.isAmp">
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
            <el-row
              v-if="!weapon.isAmp && weapon.supportsExilus"
              type="flex"
              class="mod-slot-container weapon-exilus-slot autozoom"
              :gutter="12"
            >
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
            <AmpLoadoutPanel v-if="weapon.isAmp" :build="build" @change="ampLoadoutChange" />
            <template v-if="!weapon.isAmp">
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
            </template>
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
          <el-tab-pane class="statusinfo" :label="$t('build.statusinfo')" name="statusinfo">
            <StatusInfoDisplay :info="build.statusInfo" :common="build.commonStatusInfo" />
          </el-tab-pane>
          <!-- 幻影装置-->
          <el-tab-pane class="enemy-sim" :label="$t('build.simulacrum')" name="simulacrum">
            <Simulacrum
              :enemy="enemy"
              :build="build"
              :selectEnemy="selectEnemy"
              v-model:enemyLevel="enemyLevel"
              v-model:amrorReduce="amrorReduce"
              v-model:shieldReduce="shieldReduce"
              v-model:perBullet="perBullet"
            />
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
import ModSelector from "@/components/ModSelector.vue";
import BuffSelector from "@/components/BuffSelector.vue";
import BuildLibrarySave from "@/components/BuildLibrarySave.vue";
import PropDiff from "@/components/PropDiff.vue";
import Simulacrum from "./Simulacrum.vue";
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
import AmpLoadoutPanel from "@/components/AmpLoadoutPanel.vue";
import ModularWeaponLoadoutPanel from "@/components/ModularWeaponLoadoutPanel.vue";
import { BaseBuildEditor } from "./BaseBuildEditor";
import { Weapon, EnemyData, Codex, Enemy, WeaponBuildMode, IncarnonDatabase, getArcanesForWeapon } from "@/warframe/codex";
import { GunModBuild, GunCompareMode } from "@/warframe/gunmodbuild";
import { AmpModBuild } from "@/warframe/ampbuild";
import { KitgunModBuild } from "@/warframe/modularbuild";
import { ProgenitorElementList } from "@/warframe/modbuild";
import { i18n } from "@/i18n";
import "@/less/builder.less";

@Component({
  components: {
    ModSelector,
    BuffSelector,
    BuildLibrarySave,
    PropDiff,
    Simulacrum,
    StatusInfoDisplay,
    ModSlot,
    LeveledModSlot,
    ModSlotList,
    ProbabilityVisualization,
    OtherInfoDisplay,
    ShareQR,
    BuildMinimap,
    IncarnonPanel,
    ArcanePanel,
    AmpLoadoutPanel,
    ModularWeaponLoadoutPanel,
  },
})
class GunBuildEditor extends BaseBuildEditor {
  @Prop() weapon: Weapon;

  get build() {
    return this.currentTab.build as GunModBuild;
  }
  get isIncarnonForm() {
    return this.build?.isIncarnonForm;
  }
  get hasIncarnonData() {
    return !!IncarnonDatabase.get(this.weapon?.name);
  }
  get hasArcanePrimary() {
    return getArcanesForWeapon(this.weapon, this.weapon?.isArchgun ? "primary" : undefined).length > 0;
  }
  get hasArcaneSecondary() {
    return !!this.weapon?.isArchgun && getArcanesForWeapon(this.weapon, "secondary").length > 0;
  }
  get hasEnhancements() {
    return !this.weapon?.isAmp && (this.hasIncarnonData || this.hasArcanePrimary || this.hasArcaneSecondary);
  }

  get headShotChance() {
    return ~~(this.build.headShotChance * 100);
  }
  set headShotChance(value) {
    this.build.headShotChance = value / 100;
  }

  amrorReduce = 0;
  shieldReduce = 0;
  calcCondiOver = true;

  enemyData: EnemyData = null;
  enemy: Enemy = null;
  enemyLevel = 160;
  perBullet = false;

  @Watch("weapon")
  reload() {
    this.calcCondiOver = !this.weapon.tags.has("Virtual");
    super.reload();

    this.build.target = this.enemy;
  }
  // [overwrite]
  reloadSelector() {
    this.$refs.selector && (this.$refs.selector as any).reload();
    this.$refs.buffselector && (this.$refs.buffselector as any).reload();
  }

  get zoomLevel() {
    return (this.build as GunModBuild).zoomLevel;
  }
  set zoomLevel(value) {
    (this.build as GunModBuild).zoomLevel = value;
  }

  get options() {
    return {
      // headShotChance: this.headShotChance / 100,
      amrorReduce: this.amrorReduce / 100,
      burstSampleSize: this.burstSampleSize,
      calcCondiOver: this.calcCondiOver,
    };
  }
  get zhLabel() {
    return (i18n.locale || "zh").startsWith("zh");
  }
  /** 组装增幅器/微尘使用能量池；赤风是预设的常规弹匣，不走这套充能读数。 */
  get isChargeAmp() {
    return this.weapon.isAmp && (this.weapon as any).preset !== "sirocco";
  }
  get ampEnergyCapacityBase() {
    return this.weapon.magazine || 0;
  }
  get ampChargeDelayBase() {
    return (this.weapon as any).chargeDelay ?? 0;
  }
  get ampChargeRateBase() {
    return (this.weapon as any).chargeRate ?? 0;
  }
  get ampChargeDelayValue() {
    return (this.build as any).ampChargeDelay ?? 0;
  }
  get ampChargeRateValue() {
    return (this.build as any).ampChargeRate ?? 0;
  }

  get defalutMode() {
    let gun = this.weapon;
    if (gun.tags.has("Sniper") && gun.magazine <= 2) return GunCompareMode.FirstAmmoDamage;
    if (gun.magazine / (gun.tags.has("Secondary") ? gun.defaultMode.fireRate * 1.6 : gun.defaultMode.fireRate) < gun.reload * 1.8)
      return GunCompareMode.SustainedDamage;
    if (gun.defaultMode.fireRate > 2) return GunCompareMode.BurstDamage;
    return GunCompareMode.TotalDamage;
  }

  newBuild(weapon: Weapon) {
    let b: GunModBuild = weapon.isAmp
      ? new AmpModBuild(weapon, null, this.options)
      : weapon.isKitgun
        ? new KitgunModBuild(weapon, null, this.options)
        : new GunModBuild(weapon, null, this.options);
    b.fastMode = false;
    b.compareMode = this.defalutMode;
    if (this.modeIndex) {
      b.modeIndex = this.modeIndex;
    }
    this.applyIncarnonCompareFallback(b);
    b.calcMods();
    return b;
  }
  ampLoadoutChange() {
    this.syncWeaponIdentity();
  }
  kitgunLoadoutChange() {
    this.syncWeaponIdentity();
  }
  kitgunModeChange() {
    // 主/副武器组合枪的 MOD 与普通赋能池不同，切换后清空当前配置中不兼容的选择。
    if (!this.currentTab) return;
    this.currentTab.mods = Array(8);
    this.currentTab.exilus = null;
    this.currentTab.arcane = null;
    this.currentTab.arcaneStacks = 0;
    this.currentTab.build.mods = Array(8);
    this.currentTab.build.exilus = null;
    this.currentTab.build.arcane = null;
    this.currentTab.build.arcaneStacks = 0;
    this.kitgunLoadoutChange();
  }
  /** 灵化形态下持续类伤害不适用，若当前选中持续类指标则切到对应爆发指标 */
  applyIncarnonCompareFallback(build: GunModBuild) {
    if (!build?.isIncarnonForm) return;
    if (build.compareMode === GunCompareMode.SustainedDamage) build.compareMode = GunCompareMode.BurstDamage;
    else if (build.compareMode === GunCompareMode.WeakPointSustainedDamage) build.compareMode = GunCompareMode.WeakPointBurstDamage;
  }
  // === 事件处理 ===
  @Watch("amrorReduce")
  optionChange() {
    if (!this.weapon) return;
    this.build.options = this.options;
    this.build.calcMods();
    this.reloadSelector();
  }
  /** 元素增伤选项也要写入 URL，确保复制链接可以分享当前层数 */
  elementalBonusChange() {
    this.optionChange();
    this.replaceState();
  }
  progenitorElements = ProgenitorElementList;
  progenitorChange() {
    this.optionChange();
    this.replaceState();
  }
  modeIndexChange() {
    this.applyIncarnonCompareFallback(this.build);
    // 灵化词条的基础属性可能随形态变化，切换模式后必须重新套用
    this.build.calcMods();
    super.modeIndexChange();
  }
  spawnLevels = {
    "Eidolon Teralyst": 50,
    "Eidolon Gantulyst": 55,
    "Eidolon Hydrolyst": 60,
    "Teralyst Synovia": 50,
    "Tusk Firbolg": 55,
    "Tusk Bolkor": 55,
    "Wolf of Saturn Six": 30,
  };
  selectEnemy(enemyData: EnemyData) {
    this.enemyData = enemyData;
    if (!enemyData) {
      this.build.target = this.enemy = null;
      return;
    }
    if (this.spawnLevels[enemyData.id]) this.enemyLevel = this.spawnLevels[enemyData.id];
    this.build.target = this.enemy = new Enemy(enemyData, +this.enemyLevel);
  }
  @Watch("enemyLevel")
  enemyLevelChange() {
    if (this.enemy) this.enemy.level = +this.enemyLevel;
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

export default toNative(GunBuildEditor);
</script>

<style lang="less">
.weapon-props {
  .elemental-bonus-box {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--el-border-color-lighter);
  }
  .elemental-bonus-toggle {
    align-items: center;
    .elemental-bonus-switch {
      text-align: right;
      padding-right: 4px;
    }
  }
  .elemental-bonus-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px;
    .elemental-bonus-label {
      flex: 0 0 66px;
      cursor: help;
    }
    .el-input-number {
      width: 82px;
      flex: 0 0 82px;
    }
    .elemental-bonus-value {
      flex: 1;
      text-align: right;
      font-size: 12px;
      color: var(--el-color-primary);
      white-space: nowrap;
    }
  }
  .elemental-bonus-none {
    padding: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>
