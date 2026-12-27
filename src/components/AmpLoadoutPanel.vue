<template>
  <div class="amp-loadout">
    <el-alert type="info" :closable="false" show-icon class="amp-loadout-note">
      <template #title>{{ L.note }}</template>
    </el-alert>

    <el-card class="enhance-card amp-section-card amp-policy-card" shadow="never">
      <div class="amp-section-head">
        <div class="amp-section-title">{{ L.policyTitle }}</div>
        <el-radio-group :model-value="build.conditionalPolicy" size="small" @update:model-value="policyChange">
          <el-radio-button value="untriggered">{{ L.policyUntriggered }}</el-radio-button>
          <el-radio-button value="configured">{{ L.policyConfigured }}</el-radio-button>
          <el-radio-button value="assumed_max">{{ L.policyAssumedMax }}</el-radio-button>
        </el-radio-group>
      </div>
      <div class="enhance-tip compact">{{ policyHint }}</div>
    </el-card>

    <el-card v-if="!amp.preset" class="enhance-card amp-section-card amp-parts-card" shadow="never">
      <div class="amp-section-head">
        <div class="amp-section-title">{{ L.partsTitle }}</div>
        <span class="amp-gain-rule">{{ L.partsHint }}</span>
      </div>
      <div class="amp-parts-grid">
        <div class="amp-part-card" @click="openPart('prism')">
          <div class="amp-part-role">{{ L.prismPart }} · {{ L.prismRole }}</div>
          <div class="amp-part-name">{{ amp.prism ? partName(amp.prism) : L.prismPart }}</div>
          <div class="amp-part-desc">{{ amp.prism ? firingPartSummary(amp.prism) : "" }}</div>
          <div class="amp-part-foot"><span>{{ L.clickToChangePart }}</span><span>→</span></div>
        </div>
        <div class="amp-part-card" @click="openPart('scaffold')">
          <div class="amp-part-role">{{ L.scaffoldPart }} · {{ L.scaffoldRole }}</div>
          <div class="amp-part-name">{{ amp.scaffold ? partName(amp.scaffold) : L.scaffoldPart }}</div>
          <div class="amp-part-desc">{{ amp.scaffold ? firingPartSummary(amp.scaffold) : "" }}</div>
          <div v-if="scaffoldBraceCritSuppressed" class="amp-part-warning">{{ L.scaffoldBraceCritBug }}</div>
          <div class="amp-part-foot"><span>{{ L.clickToChangePart }}</span><span>→</span></div>
        </div>
        <div class="amp-part-card brace" @click="openPart('brace')">
          <div class="amp-part-role">{{ L.bracePart }} · {{ L.braceRole }}</div>
          <div class="amp-part-name-row">
            <span class="amp-part-name">{{ amp.brace ? partName(amp.brace) : L.bracePart }}</span>
            <span v-if="amp.brace" class="amp-current-gain">{{ L.braceContribution }} {{ formatGain(currentBraceGain) }}</span>
          </div>
          <div class="amp-part-desc">{{ amp.brace ? braceSummary(amp.brace) : "" }}</div>
          <div class="amp-part-foot"><span>{{ L.clickToChangePart }}</span><span>→</span></div>
        </div>
      </div>
    </el-card>
    <el-alert v-else type="info" :closable="false" show-icon class="amp-loadout-note">
      <template #title>{{ L.presetPartsNote }}</template>
    </el-alert>

    <el-card class="enhance-card amp-section-card" shadow="never">
      <div class="amp-section-head">
        <div class="amp-section-title">{{ L.focusTitle }}</div>
        <el-radio-group :model-value="build.focusSchool" size="small" @update:model-value="focusChange">
          <el-radio-button v-for="school in focusSchools" :key="school" :value="school">{{ schoolLabel(school) }}</el-radio-button>
        </el-radio-group>
      </div>
      <div class="enhance-tip compact">{{ L.focusHint }}</div>
    </el-card>

    <el-card class="enhance-card amp-section-card" shadow="never">
      <div class="amp-section-head">
        <div class="amp-section-title">
          {{ L.artifactModsTitle }}
          <el-tag size="small" round>{{ build.artifactModIds.length }} / 5</el-tag>
        </div>
        <span class="amp-gain-rule">{{ L.gainRule }}</span>
      </div>
      <div class="amp-mod-grid">
        <div v-for="(slot, index) in build.artifactMods" :key="`artifact-mod-${index}`" class="amp-mod-slot" :class="{ filled: !!slot }" @click="openArtifactMod(index)">
          <template v-if="slot">
            <div class="amp-mod-top">
              <div class="amp-badge-line">
                <span class="amp-school-badge" :class="slot.school">{{ schoolName(slot.school) }}</span>
                <span class="amp-model-badge" :class="slot.meta.modeling">{{ modelingLabel(slot.meta.modeling) }}</span>
              </div>
              <span class="amp-current-gain">{{ formatGain(currentArtifactModGain(index)) }}</span>
            </div>
            <div class="amp-mod-name">{{ modName(slot) }}</div>
            <div class="amp-mod-desc">{{ modDescription(slot) }}</div>
            <div class="amp-mod-meta">
              <span v-if="modHasSynergy(slot)" class="is-synergy">{{ synergyText(slot) }}</span>
              <span v-else-if="slot.meta.modeling === 'conditional'" class="is-conditional">{{ L.conditionalNotCounted }}</span>
              <span v-else-if="slot.meta.modeling === 'unmodeled'" class="is-conditional">{{ L.unmodeledHint }}</span>
              <span v-else>{{ L.clickToReplace }}</span>
            </div>
          </template>
          <template v-else>
            <div class="amp-mod-empty">
              <div class="amp-slot-plus">+</div>
              <div>{{ L.selectArtifactMod }}</div>
              <div class="amp-slot-number">{{ L.slot }} {{ index + 1 }}</div>
            </div>
          </template>
        </div>
      </div>
      <div v-if="build.artifactSynergies.length" class="amp-synergy-inline">
        <div class="amp-synergy-heading">{{ L.synergyTitle }}</div>
        <div class="amp-synergy-items">
          <div v-for="item in build.artifactSynergies" :key="item.mod.id" class="amp-synergy-item" :title="item.label">
            <span class="amp-synergy-name">{{ modName(item.mod) }}</span>
            <span class="amp-summary-count">{{ item.count }}</span>
            <span class="amp-synergy-arrow">→</span>
            <strong>+{{ item.value }}%</strong>
          </div>
        </div>
      </div>
    </el-card>

    <template v-for="section in arcaneSections" :key="section.kind">
      <el-card class="enhance-card amp-section-card" shadow="never">
        <div class="amp-section-head">
          <div class="amp-section-title">
            {{ section.title }}
            <el-tag size="small" round>{{ section.items.filter(Boolean).length }} / {{ section.max }}</el-tag>
          </div>
          <span class="amp-gain-rule">{{ L.gainRule }}</span>
        </div>
        <div class="amp-arcane-grid" :class="{ single: section.max === 1 }">
          <div v-for="(buff, index) in section.items" :key="`${section.kind}-${index}`" class="amp-arcane-card" :class="{ filled: !!buff }">
            <template v-if="buff">
              <div class="amp-arcane-head">
                <div class="amp-arcane-name">
                  {{ arcaneName(buff.data) }}
                  <span v-if="arcaneInfo(buff.data.id)?.meta" class="amp-model-badge" :class="arcaneInfo(buff.data.id)?.meta.modeling">{{ modelingLabel(arcaneInfo(buff.data.id)?.meta.modeling) }}</span>
                  <el-tag v-if="arcaneInfo(buff.data.id)?.conditional" size="small" type="warning" effect="plain">{{ L.conditionalTag }}</el-tag>
                </div>
                <span class="amp-current-gain">{{ formatGain(currentArcaneGain(section.kind, index)) }}</span>
              </div>
              <div class="amp-arcane-desc">{{ arcaneDescription(buff.data) }}</div>
              <div v-if="section.kind === 'operatorArcane' && !buff.data.props?.length" class="amp-arcane-note">{{ L.operatorConditional }}</div>
              <div v-else-if="section.kind === 'artifactArcane' && !buff.data.props?.length" class="amp-arcane-note">{{ L.nonAmpNote }}</div>
              <div v-else-if="arcaneInfo(buff.data.id)?.conditional && section.kind !== 'artifactArcane'" class="amp-arcane-note is-conditional">{{ L.conditionalAssumed }}</div>

              <div class="amp-arcane-controls">
                <template v-if="section.kind === 'ampArcane' && arcaneInfo(buff.data.id)?.conditional">
                  <div class="amp-arcane-toggle">
                    <span>{{ L.effectAssumedActive }}</span>
                    <el-switch :model-value="effectiveArcaneLayer(section.kind, index) > 0" :disabled="build.conditionalPolicy !== 'configured'" size="small" @update:model-value="value => setArcaneEnabled(section.kind, index, value)" />
                  </div>
                  <div v-if="buff.data.multiLayer" class="amp-arcane-stacks">
                    <span>{{ L.stacks }}</span>
                    <el-input-number :model-value="effectiveArcaneLayer(section.kind, index)" :disabled="build.conditionalPolicy !== 'configured'" :min="0" :max="buff.data.multiLayer.maxStack" size="small" controls-position="right" @update:model-value="value => setArcaneLayer(section.kind, index, value)" />
                  </div>
                </template>
                <div v-else-if="section.kind === 'operatorArcane' && buff.data.multiLayer" class="amp-arcane-stacks">
                  <span>{{ L.stacks }}</span>
                  <el-input-number :model-value="effectiveArcaneLayer(section.kind, index)" :disabled="build.conditionalPolicy !== 'configured'" :min="0" :max="buff.data.multiLayer.maxStack" size="small" controls-position="right" @update:model-value="value => setArcaneLayer(section.kind, index, value)" />
                </div>
              </div>
              <div class="amp-arcane-actions">
                <el-button size="small" type="primary" plain @click="openArcane(section.kind, index)">{{ L.changeArcane }}</el-button>
                <el-button size="small" type="danger" text @click="clearArcane(section.kind, index)">{{ L.remove }}</el-button>
              </div>
            </template>
            <template v-else>
              <div class="amp-arcane-empty" @click="openArcane(section.kind, index)">
                <div class="amp-slot-plus">+</div>
                <div>{{ L.selectArcane }}</div>
                <div class="amp-slot-number">{{ section.label }} · {{ index + 1 }}</div>
              </div>
            </template>
          </div>
        </div>
      </el-card>
    </template>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="900px" top="5vh" append-to-body class="enhance-dialog amp-picker-dialog">
      <div class="amp-dialog-toolbar">
        <el-input v-model="query" clearable size="small" :placeholder="L.searchPlaceholder" class="amp-search" />
        <el-button-group size="small">
          <el-button v-if="dialogSupportsDps" :type="sortBy === 'dps' ? 'primary' : ''" @click="sortBy = 'dps'">{{ L.sortDps }}</el-button>
          <el-button :type="sortBy === 'gain' ? 'primary' : ''" @click="sortBy = 'gain'">{{ L.sortGain }}</el-button>
          <el-button :type="sortBy === 'name' ? 'primary' : ''" @click="sortBy = 'name'">{{ L.sortName }}</el-button>
        </el-button-group>
      </div>
      <div class="enhance-dialog-tip">{{ L.gainRule }}</div>
      <div v-if="dialogRows.length" class="amp-choice-list">
        <div
          v-for="row in dialogRows"
          :key="row.id"
          class="amp-choice"
          :class="{ active: row.active, disabled: row.disabled }"
          @click="chooseDialogRow(row)"
        >
          <div class="amp-choice-head">
            <div class="amp-choice-title">
              <span class="amp-choice-name">{{ row.name }}</span>
              <span v-if="row.badge" class="amp-school-badge" :class="row.school">{{ row.badge }}</span>
              <span v-if="row.modeling" class="amp-model-badge" :class="row.modeling">{{ modelingLabel(row.modeling) }}</span>
              <el-tag v-if="row.conditional" size="small" type="warning" effect="plain">{{ L.conditionalTag }}</el-tag>
            </div>
            <div class="amp-choice-values">
              <span v-if="row.dps" class="amp-choice-dps">DPS {{ formatDps(row.dps) }}</span>
              <span class="amp-choice-gain" :class="{ zero: Math.abs(row.gain) <= 0.00005, negative: row.gain < -0.00005 }">{{ formatGain(row.gain) }}</span>
            </div>
          </div>
          <div class="amp-choice-desc">{{ row.desc }}</div>
          <div v-if="row.meta" class="amp-choice-meta">{{ row.meta }}</div>
          <div v-if="row.source" class="amp-choice-source">{{ L.ruleSource }}: {{ row.source }}<span v-if="row.ruleNote"> · {{ row.ruleNote }}</span></div>
        </div>
      </div>
      <div v-else class="enhance-tip">{{ L.noResult }}</div>
      <template #footer>
        <el-button v-if="dialogHasCurrent" type="danger" plain @click="removeDialogSlot">{{ L.removeCurrent }}</el-button>
        <el-button @click="dialogVisible = false">{{ L.close }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { AmpModBuild, AmpPartKind } from "@/warframe/ampbuild";
import {
  Amp,
  AmpBraceData,
  AmpPrismData,
  AmpScaffoldData,
  ArcaneInfoMap,
  ArtifactModData,
  Buff,
  BuffData,
  ModelingStatus,
  artifactEffectCount,
  braceCritAppliesToScaffold,
  FocusSchool,
  FocusSchoolData,
  FocusSchoolList,
} from "@/warframe/codex";
import { AmpStatLabel, ConditionalEffectPolicy } from "@/warframe/engine/ampEffects";
import { i18n } from "@/i18n";

type DialogKind = "ampPart" | "artifactMod" | "artifactArcane" | "ampArcane" | "operatorArcane";
interface DialogRow {
  id: string;
  name: string;
  desc: string;
  gain: number;
  badge?: string;
  school?: string;
  conditional?: boolean;
  meta?: string;
  disabled?: boolean;
  active?: boolean;
  modeling?: ModelingStatus;
  source?: string;
  ruleNote?: string;
  dps?: number;
}

const TEXT = {
  "zh-Hans": {
    note: "增幅器本体有 2 个赋能槽；工匠使文物有 5 个文物 Mod 槽与 1 个专属赋能槽；指挥官有 2 个赋能槽。触发型效果可单独开关，叠层型显示当前假定层数。",
    policyTitle: "条件效果策略",
    policyUntriggered: "未触发",
    policyConfigured: "按当前配置",
    policyAssumedMax: "满层上限",
    policyHintUntriggered: "所有条件赋能视为未触发，触发型文物 Mod 不计入。",
    policyHintConfigured: "按每张赋能卡的开关与层数计入；Hok-Kaal 等未配置触发状态的文物效果不计入。",
    policyHintAssumedMax: "条件赋能取满层、触发型文物按已触发上限计入；这是乐观上限，不是常驻面板。",
    modeled: "已建模",
    conditional: "条件建模",
    unmodeled: "仅记录",
    ruleSource: "规则来源",
    unmodeledHint: "未进入增幅器静态伤害计算",
    partsTitle: "增幅器部件 · 实时调整",
    partsHint: "点击部件即可更换并实时重算；曲柄收益以同配置不装曲柄为基准。",
    prismPart: "棱镜",
    scaffoldPart: "支架",
    bracePart: "曲柄",
    prismRole: "主开火模式",
    scaffoldRole: "副开火模式",
    braceRole: "属性增幅",
    clickToChangePart: "点击更换",
    braceContribution: "曲柄贡献",
    pickPrism: "选择棱镜 · 主开火模式",
    pickScaffold: "选择支架 · 副开火模式",
    pickBrace: "选择曲柄 · 属性增幅",
    presetPartsNote: "这是固定预制增幅器，部件不可更换；仍可配置工匠使文物、增幅器赋能与指挥官赋能。",
    focusTitle: "专精学派 · 当前工匠使文物",
    focusHint: "学派决定装备哪件文物与 Tauron 打击；任何学派的文物 Mod 都能装到任意文物上。",
    artifactModsTitle: "工匠使文物 Mod",
    gainRule: "+x% = 相对同一配卡清空该槽后的伤害提升",
    selectArtifactMod: "选择工匠使文物 Mod",
    selectArcane: "选择赋能",
    artifactArcaneTitle: "工匠使文物赋能",
    ampArcaneTitle: "增幅器赋能",
    operatorArcaneTitle: "指挥官赋能",
    artifactArcaneLabel: "文物",
    ampArcaneLabel: "增幅器",
    operatorArcaneLabel: "指挥官",
    conditionalTag: "条件",
    conditionalNotCounted: "条件触发：静态面板不计入",
    conditionalPolicyOff: "条件触发：当前策略不计入；切到「满层上限」可查看上限收益",
    conditionalAssumed: "条件触发：当前按“已触发”计入，可关闭",
    effectAssumedActive: "按已触发计入",
    stacks: "层数",
    operatorConditional: "不进入增幅器静态伤害计算，仅作配装记录",
    operatorDamageNote: "按当前层数把火焰伤害计入增幅器；0 层即关闭",
    nonAmpNote: "该赋能不改变增幅器静态输出，保留配装记录",
    synergyTitle: "当前学派联动",
    bySchool: "命中 {count} 项 → +{value}%",
    clickToReplace: "点击更换",
    slot: "槽位",
    changeArcane: "更换",
    remove: "移除",
    removeCurrent: "清空当前槽位",
    close: "关闭",
    searchPlaceholder: "搜索名称或效果…",
    sortGain: "按收益",
    sortDps: "按 DPS",
    sortName: "按名称",
    scaffoldBraceCritBug: "当前版本实测：该支架不吃 Lohrin / Certus 的暴击率加成，已按实战值计算；触发几率加成仍生效。",
    braceCritRuleNote: "部件基础属性按 Wiki；其中暴击率加点按当前版本实测只对 Pencha、Klebrik 支架生效",
    noResult: "没有符合条件的选项",
    pickArtifactMod: "选择工匠使文物 Mod · 槽位 {index}",
    pickAmpArcane: "选择增幅器赋能 · 槽位 {index}",
    pickOperatorArcane: "选择指挥官赋能 · 槽位 {index}",
    pickArtifactArcane: "选择工匠使文物赋能",
    duplicate: "已装备在其他槽位",
    current: "当前装备",
    stackMeta: "可叠层：0–{max} 层",
    conditionalStackMeta: "触发型 · 可叠层 0–{max}",
    conditionalMeta: "条件触发；列表收益按已触发时计算",
    supportMeta: "不改变增幅器静态伤害，收益记为 0%",
    activeNow: "当前假定已触发",
  },
  "zh-Hant": {
    note: "增幅器本體有 2 個賦能槽；工匠使文物有 5 個文物 Mod 槽與 1 個專屬賦能槽；指揮官有 2 個賦能槽。觸發型效果可單獨開關，疊層型顯示目前假定層數。",
    policyTitle: "條件效果策略",
    policyUntriggered: "未觸發",
    policyConfigured: "按目前配置",
    policyAssumedMax: "滿層上限",
    policyHintUntriggered: "所有條件賦能視為未觸發，觸發型文物 Mod 不計入。",
    policyHintConfigured: "按每張賦能卡的開關與層數計入；Hok-Kaal 等未配置觸發狀態的文物效果不計入。",
    policyHintAssumedMax: "條件賦能取滿層、觸發型文物按已觸發上限計入；這是樂觀上限，不是常駐面板。",
    modeled: "已建模",
    conditional: "條件建模",
    unmodeled: "僅記錄",
    ruleSource: "規則來源",
    unmodeledHint: "未進入增幅器靜態傷害計算",
    partsTitle: "增幅器部件 · 即時調整",
    partsHint: "點擊部件即可更換並即時重算；曲柄收益以同配置不裝曲柄為基準。",
    prismPart: "棱鏡",
    scaffoldPart: "支架",
    bracePart: "曲柄",
    prismRole: "主開火模式",
    scaffoldRole: "副開火模式",
    braceRole: "屬性增幅",
    clickToChangePart: "點擊更換",
    braceContribution: "曲柄貢獻",
    pickPrism: "選擇棱鏡 · 主開火模式",
    pickScaffold: "選擇支架 · 副開火模式",
    pickBrace: "選擇曲柄 · 屬性增幅",
    presetPartsNote: "這是固定預製增幅器，部件不可更換；仍可配置工匠使文物、增幅器賦能與指揮官賦能。",
    focusTitle: "專精學派 · 目前工匠使文物",
    focusHint: "學派決定裝備哪件文物與 Tauron 打擊；任何學派的文物 Mod 都能裝到任意文物上。",
    artifactModsTitle: "工匠使文物 Mod",
    gainRule: "+x% = 相對於同一配卡清空該槽後的傷害提升",
    selectArtifactMod: "選擇工匠使文物 Mod",
    selectArcane: "選擇賦能",
    artifactArcaneTitle: "工匠使文物賦能",
    ampArcaneTitle: "增幅器賦能",
    operatorArcaneTitle: "指揮官賦能",
    artifactArcaneLabel: "文物",
    ampArcaneLabel: "增幅器",
    operatorArcaneLabel: "指揮官",
    conditionalTag: "條件",
    conditionalNotCounted: "條件觸發：靜態面板不計入",
    conditionalPolicyOff: "條件觸發：目前策略不計入；切到「滿層上限」可查看上限收益",
    conditionalAssumed: "條件觸發：目前按「已觸發」計入，可關閉",
    effectAssumedActive: "按已觸發計入",
    stacks: "層數",
    operatorConditional: "不進入增幅器靜態傷害計算，僅作配裝記錄",
    operatorDamageNote: "按目前層數把火焰傷害計入增幅器；0 層即關閉",
    nonAmpNote: "此賦能不改變增幅器靜態輸出，保留配裝記錄",
    synergyTitle: "目前學派聯動",
    bySchool: "命中 {count} 項 → +{value}%",
    clickToReplace: "點擊更換",
    slot: "槽位",
    changeArcane: "更換",
    remove: "移除",
    removeCurrent: "清空目前槽位",
    close: "關閉",
    searchPlaceholder: "搜尋名稱或效果…",
    sortGain: "按收益",
    sortDps: "按 DPS",
    sortName: "按名稱",
    scaffoldBraceCritBug: "目前版本實測：此支架不吃 Lohrin / Certus 的暴擊率加成，已按實戰值計算；觸發幾率加成仍生效。",
    braceCritRuleNote: "部件基礎屬性按 Wiki；其中暴擊率加點按目前版本實測只對 Pencha、Klebrik 支架生效",
    noResult: "沒有符合條件的選項",
    pickArtifactMod: "選擇工匠使文物 Mod · 槽位 {index}",
    pickAmpArcane: "選擇增幅器賦能 · 槽位 {index}",
    pickOperatorArcane: "選擇指揮官賦能 · 槽位 {index}",
    pickArtifactArcane: "選擇工匠使文物賦能",
    duplicate: "已裝備在其他槽位",
    current: "目前裝備",
    stackMeta: "可疊層：0–{max} 層",
    conditionalStackMeta: "觸發型 · 可疊層 0–{max}",
    conditionalMeta: "條件觸發；列表收益按已觸發時計算",
    supportMeta: "不改變增幅器靜態傷害，收益記為 0%",
    activeNow: "目前假定已觸發",
  },
  en: {
    note: "An Amp keeps two Arcane slots; the Tektolyst Artifact has five Artifact Mod slots and one artifact Arcane slot; the Operator keeps two Arcane slots. Triggered effects can be toggled; stacking effects show the assumed stacks.",
    policyTitle: "Conditional effect policy",
    policyUntriggered: "Untriggered",
    policyConfigured: "Configured",
    policyAssumedMax: "Assumed max",
    policyHintUntriggered: "Every conditional Arcane is inactive; triggered Artifact Mods are not counted.",
    policyHintConfigured: "Uses each Arcane card's switch and stacks; Artifact effects without a trigger configuration (such as Hok-Kaal) are not counted.",
    policyHintAssumedMax: "Conditional Arcanes use max stacks and triggered Artifacts use their triggered ceiling. This is an optimistic bound, not an always-on panel.",
    modeled: "Modeled",
    conditional: "Conditional",
    unmodeled: "Record only",
    ruleSource: "Rule source",
    unmodeledHint: "Not included in static Amp damage",
    partsTitle: "Amp parts · live tuning",
    partsHint: "Click a part to replace it and recalculate immediately. Brace gain is measured against the same build with no Brace.",
    prismPart: "Prism",
    scaffoldPart: "Scaffold",
    bracePart: "Brace",
    prismRole: "Primary fire",
    scaffoldRole: "Alternate fire",
    braceRole: "Stat modifier",
    clickToChangePart: "Click to change",
    braceContribution: "Brace contribution",
    pickPrism: "Select Prism · Primary fire",
    pickScaffold: "Select Scaffold · Alternate fire",
    pickBrace: "Select Brace · Stat modifier",
    presetPartsNote: "This is a fixed preset Amp; its parts cannot be changed. Artifact Mods, Amp Arcanes and Operator Arcanes are still configurable.",
    focusTitle: "Focus School · equipped Tektolyst Artifact",
    focusHint: "The active school selects the Artifact and Tauron Strike; Artifact Mods from any school fit any Artifact.",
    artifactModsTitle: "Tektolyst Artifact Mods",
    gainRule: "+x% is the damage gain versus the same build with this slot empty",
    selectArtifactMod: "Select Artifact Mod",
    selectArcane: "Select Arcane",
    artifactArcaneTitle: "Artifact Arcane",
    ampArcaneTitle: "Amp Arcanes",
    operatorArcaneTitle: "Operator Arcanes",
    artifactArcaneLabel: "Artifact",
    ampArcaneLabel: "Amp",
    operatorArcaneLabel: "Operator",
    conditionalTag: "Conditional",
    conditionalNotCounted: "Conditional: not included in the static panel",
    conditionalPolicyOff: "Conditional: excluded by the current policy; switch to Assumed max to see the ceiling gain",
    conditionalAssumed: "Conditional: currently assumed triggered; toggle to disable",
    effectAssumedActive: "Count as triggered",
    stacks: "Stacks",
    operatorConditional: "Not part of the Amp static damage calculation; kept as a loadout record",
    operatorDamageNote: "Adds Heat damage at the selected stacks; 0 stacks disables it",
    nonAmpNote: "Does not change the Amp's static output; kept as a loadout record",
    synergyTitle: "Active school synergies",
    bySchool: "{count} matching → +{value}%",
    clickToReplace: "Click to replace",
    slot: "Slot",
    changeArcane: "Change",
    remove: "Remove",
    removeCurrent: "Clear this slot",
    close: "Close",
    searchPlaceholder: "Search name or effect…",
    sortGain: "By gain",
    sortDps: "By DPS",
    sortName: "By name",
    scaffoldBraceCritBug: "Current-game behavior: this Scaffold does not receive the Lohrin / Certus Crit Chance bonus; the effective value is used. Their Status Chance bonus still applies.",
    braceCritRuleNote: "Base part stats from the Wiki; for Crit Chance, current-game behavior applies the bonus only to Pencha and Klebrik Scaffolds",
    noResult: "No matching option",
    pickArtifactMod: "Select Artifact Mod · Slot {index}",
    pickAmpArcane: "Select Amp Arcane · Slot {index}",
    pickOperatorArcane: "Select Operator Arcane · Slot {index}",
    pickArtifactArcane: "Select Artifact Arcane",
    duplicate: "Equipped in another slot",
    current: "Equipped",
    stackMeta: "Stackable: 0–{max}",
    conditionalStackMeta: "Triggered · stacks 0–{max}",
    conditionalMeta: "Triggered effect; gain assumes it is active",
    supportMeta: "Does not change Amp static damage; shown as 0% gain",
    activeNow: "Currently assumed active",
  },
};

@Component({ emits: ["change"] })
class AmpLoadoutPanel extends Vue {
  @Prop() build: AmpModBuild;
  focusSchools = FocusSchoolList;

  dialogVisible = false;
  dialogKind: DialogKind = "artifactMod";
  dialogIndex = 0;
  partKind: AmpPartKind = "prism";
  query = "";
  sortBy: "gain" | "dps" | "name" = "gain";
  dialogGainMap: Record<string, number> = {};
  dialogDpsMap: Record<string, number> = {};

  get localeKey() {
    const locale = i18n.locale || "zh-Hans";
    return locale.startsWith("zh-Hant") ? "zh-Hant" : locale.startsWith("zh") ? "zh-Hans" : "en";
  }
  get L(): typeof TEXT.en {
    return TEXT[this.localeKey];
  }
  get zh() {
    return this.localeKey !== "en";
  }
  get amp() {
    return this.build.weapon as Amp;
  }
  partName(part: { id: string; name: string }) {
    const key = `messages.${part.id}`;
    return i18n.te(key) ? i18n.t(key) : part.name;
  }
  firingPartSummary(part: { dmgs: [string, number][]; fireRate: number; critChance: number; critDamage: number; procChance: number; rangeLimit?: number }) {
    const damage = part.dmgs.map(([type, value]) => `${i18n.t(`elements.${type}`)} ${value}`).join(" + ");
    if (this.zh) return `${damage} · ${(part.fireRate / 60).toFixed(2)} 发/秒 · 暴击 ${(part.critChance * 100).toFixed(0)}% × ${part.critDamage} · 触发 ${(part.procChance * 100).toFixed(1)}%${part.rangeLimit ? ` · 射程 ${part.rangeLimit}m` : ""}`;
    return `${damage} · ${(part.fireRate / 60).toFixed(2)} shots/s · Crit ${(part.critChance * 100).toFixed(0)}% × ${part.critDamage} · Status ${(part.procChance * 100).toFixed(1)}%${part.rangeLimit ? ` · Range ${part.rangeLimit}m` : ""}`;
  }
  braceSummary(part: { critChance: number; procChance: number; energyBonus: number; chargeDelay: number; chargeRate: number }) {
    const bits: string[] = [];
    const pct = (value: number) => `${value > 0 ? "+" : ""}${Math.round(value * 100)}%`;
    if (part.critChance) bits.push(`${pct(part.critChance)} ${this.zh ? "暴击几率" : "Crit Chance"}`);
    if (part.procChance) bits.push(`${pct(part.procChance)} ${this.zh ? "触发几率" : "Status Chance"}`);
    if (part.energyBonus) bits.push(`${part.energyBonus > 0 ? "+" : ""}${part.energyBonus} ${this.zh ? "能量上限" : "Energy Capacity"}`);
    if (part.chargeDelay) bits.push(`${part.chargeDelay > 0 ? "+" : ""}${part.chargeDelay}s ${this.zh ? "充能延迟" : "Charge Delay"}`);
    if (part.chargeRate) bits.push(`${part.chargeRate > 0 ? "+" : ""}${part.chargeRate}${this.zh ? " 点/秒 充能速率" : "/s Charge Rate"}`);
    return bits.join(" · ");
  }
  get currentBraceGain() {
    return this.amp.brace ? this.build.testAmpPart("brace", this.amp.brace.index) : 0;
  }
  get scaffoldBraceCritSuppressed() {
    return !!this.amp.scaffold && !!this.amp.brace?.critChance && !braceCritAppliesToScaffold(this.amp.scaffold, this.amp.brace.critChance);
  }
  partRuleNote(kind: AmpPartKind, part: any) {
    if (kind === "brace" && part.critChance > 0) return this.L.braceCritRuleNote;
    return this.zh ? "部件基础属性按 Wiki 满级数据" : "Base part stats from the Warframe Wiki";
  }
  schoolName(school: FocusSchool) {
    return FocusSchoolData[school]?.name || school;
  }
  schoolLabel(school: FocusSchool) {
    return FocusSchoolData[school].name;
  }
  modName(mod: ArtifactModData) {
    const key = `messages.${mod.nameKey}`;
    return i18n.te(key) ? i18n.t(key) : mod.name;
  }
  modDescription(mod: ArtifactModData) {
    return this.zh ? mod.descriptionZh : mod.descriptionEn;
  }
  arcaneName(data: BuffData) {
    return i18n.t(`buff.${data.name}`);
  }
  arcaneInfo(id: string) {
    return ArcaneInfoMap[id];
  }
  arcaneDescription(data: BuffData) {
    const info = ArcaneInfoMap[data.id];
    if (!info) return "";
    return this.zh ? info.descriptionZh : info.descriptionEn;
  }
  modHasSynergy(mod: ArtifactModData) {
    return mod.effects.some(effect => !!effect.per);
  }
  synergyText(mod: ArtifactModData) {
    return mod.effects
      .filter(effect => !!effect.per)
      .map(effect => {
        const count = artifactEffectCount(mod, effect, this.build.artifactMods);
        const label = AmpStatLabel[effect.stat][this.zh ? "zh" : "en"];
        const sign = effect.operation === "multiply" ? "×" : "+";
        const value = effect.operation === "multiply" ? Math.pow(effect.value, count) : effect.value * count;
        return this.zh ? `${count} 项 → ${sign}${value}${effect.operation === "multiply" ? " 倍" : "%"} ${label}` : `${count} → ${sign}${value}${effect.operation === "multiply" ? "x" : "%"} ${label}`;
      })
      .join(" · ");
  }
  modelingLabel(status: ModelingStatus) {
    return status === "modeled" ? this.L.modeled : status === "conditional" ? this.L.conditional : this.L.unmodeled;
  }
  get policyHint() {
    return this.build.conditionalPolicy === "untriggered" ? this.L.policyHintUntriggered : this.build.conditionalPolicy === "assumed_max" ? this.L.policyHintAssumedMax : this.L.policyHintConfigured;
  }
  policyChange(value: string | number | boolean | undefined) {
    this.build.setConditionalPolicy(String(value) as ConditionalEffectPolicy);
    this.$emit("change");
  }
  effectiveArcaneLayer(kind: DialogKind, index: number) {
    const buff = kind === "artifactArcane" ? this.build.artifactArcane : kind === "ampArcane" ? this.build.ampArcanes[index] : kind === "operatorArcane" ? this.build.operatorArcanes[index] : null;
    return this.build.effectiveArcaneLayer(buff);
  }
  formatGain(value: number) {
    const n = +(value * 100).toFixed(1);
    return (n > 0 ? "+" : "") + n + "%";
  }
  formatDps(value: number) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  }
  currentArtifactModGain(index: number) {
    const mod = this.build.artifactMods[index];
    return mod ? this.build.testArtifactMod(index, mod.id) : 0;
  }
  currentArcaneGain(kind: DialogKind, index: number) {
    if (kind === "artifactArcane") return this.build.artifactArcane ? this.build.testArtifactArcane(this.build.artifactArcane.data.id) : 0;
    if (kind === "ampArcane") return this.build.testCurrentAmpArcane(index);
    if (kind === "operatorArcane") return this.build.testCurrentOperatorArcane(index);
    return 0;
  }

  get arcaneSections() {
    return [
      { kind: "artifactArcane" as DialogKind, title: this.L.artifactArcaneTitle, label: this.L.artifactArcaneLabel, items: [this.build.artifactArcane], max: 1 },
      { kind: "ampArcane" as DialogKind, title: this.L.ampArcaneTitle, label: this.L.ampArcaneLabel, items: this.build.ampArcanes, max: 2 },
      { kind: "operatorArcane" as DialogKind, title: this.L.operatorArcaneTitle, label: this.L.operatorArcaneLabel, items: this.build.operatorArcanes, max: 2 },
    ];
  }

  get dialogTitle() {
    if (this.dialogKind === "ampPart") return this.partKind === "prism" ? this.L.pickPrism : this.partKind === "scaffold" ? this.L.pickScaffold : this.L.pickBrace;
    if (this.dialogKind === "artifactMod") return this.L.pickArtifactMod.replace("{index}", String(this.dialogIndex + 1));
    if (this.dialogKind === "artifactArcane") return this.L.pickArtifactArcane;
    if (this.dialogKind === "ampArcane") return this.L.pickAmpArcane.replace("{index}", String(this.dialogIndex + 1));
    return this.L.pickOperatorArcane.replace("{index}", String(this.dialogIndex + 1));
  }
  get dialogRows(): DialogRow[] {
    const q = this.query.trim().toLowerCase();
    let rows: DialogRow[] = [];
    if (this.dialogKind === "ampPart") {
      const choices: any[] = this.partKind === "prism" ? AmpPrismData : this.partKind === "scaffold" ? AmpScaffoldData : AmpBraceData;
      const current: any = this.partKind === "prism" ? this.amp.prism : this.partKind === "scaffold" ? this.amp.scaffold : this.amp.brace;
      rows = choices.map(part => ({
        id: String(part.index),
        name: this.partName(part),
        desc: this.partKind === "brace" ? this.braceSummary(part) : this.firingPartSummary(part),
        gain: this.dialogGainMap[String(part.index)] ?? 0,
        dps: this.partKind === "brace" ? undefined : this.dialogDpsMap[String(part.index)] ?? 0,
        meta: this.partKind === "brace" ? (this.zh ? "相对不装曲柄的同配置" : "Compared with the same build without a Brace") : this.zh ? "相对当前配卡的同部位开火模式" : "Compared with the current loadout in this part's firing mode",
        active: current?.index === part.index,
        modeling: "modeled" as ModelingStatus,
        source: `Warframe Wiki · ${part.name}`,
        ruleNote: this.partRuleNote(this.partKind, part),
      }));
    } else if (this.dialogKind === "artifactMod") {
      rows = this.build.artifactModChoices.map(mod => {
        const current = this.build.artifactMods[this.dialogIndex];
        return {
          id: mod.id,
          name: this.modName(mod),
          desc: this.modDescription(mod),
          gain: this.dialogGainMap[mod.id] ?? 0,
          badge: this.schoolName(mod.school),
          school: mod.school,
          conditional: mod.meta.modeling === "conditional",
          modeling: mod.meta.modeling,
          source: mod.meta.source.label,
          ruleNote: this.zh ? mod.meta.noteZh : mod.meta.noteEn,
          meta: mod.meta.modeling === "conditional" ? (this.build.conditionalPolicy === "assumed_max" ? this.L.conditionalMeta : this.L.conditionalPolicyOff) : this.modHasSynergy(mod) ? this.synergyText(mod) : mod.meta.modeling === "unmodeled" ? this.L.unmodeledHint : "",
          disabled: this.build.artifactMods.some((item, i) => i !== this.dialogIndex && item?.id === mod.id),
          active: current?.id === mod.id,
        };
      });
    } else {
      const isArtifact = this.dialogKind === "artifactArcane";
      const isAmp = this.dialogKind === "ampArcane";
      const choices = isArtifact ? this.build.artifactArcaneChoices : isAmp ? this.build.ampArcaneChoices : this.build.operatorArcaneChoices;
      const selected = isArtifact ? this.build.artifactArcane : (isAmp ? this.build.ampArcanes : this.build.operatorArcanes)[this.dialogIndex];
      rows = choices.map(data => {
        const info = ArcaneInfoMap[data.id];
        const max = data.multiLayer?.maxStack;
        return {
          id: data.id,
          name: this.arcaneName(data),
          desc: this.arcaneDescription(data),
          gain: this.dialogGainMap[data.id] ?? 0,
          conditional: info?.conditional,
          modeling: info?.meta.modeling,
          source: info?.meta.source.label,
          ruleNote: info ? (this.zh ? info.meta.noteZh : info.meta.noteEn) : "",
          meta: max ? (info?.conditional ? this.L.conditionalStackMeta.replace("{max}", String(max)) : this.L.stackMeta.replace("{max}", String(max))) : info?.conditional ? this.L.conditionalMeta : !data.props?.length ? this.L.supportMeta : "",
          disabled: this.dialogKind === "ampArcane" ? this.build.ampArcanes.some((item, i) => i !== this.dialogIndex && item?.data.id === data.id) : this.dialogKind === "operatorArcane" ? this.build.operatorArcanes.some((item, i) => i !== this.dialogIndex && item?.data.id === data.id) : false,
          active: selected?.data.id === data.id,
        };
      });
    }
    if (q) rows = rows.filter(row => row.name.toLowerCase().includes(q) || row.desc.toLowerCase().includes(q) || (row.badge || "").toLowerCase().includes(q));
    if (this.sortBy === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
    else if (this.sortBy === "dps") rows.sort((a, b) => (b.dps || 0) - (a.dps || 0) || b.gain - a.gain);
    else rows.sort((a, b) => b.gain - a.gain || Number(b.active || false) - Number(a.active || false));
    return rows;
  }
  get dialogSupportsDps() {
    return this.dialogKind === "ampPart" && this.partKind !== "brace";
  }
  get dialogHasCurrent() {
    if (this.dialogKind === "ampPart") return false;
    if (this.dialogKind === "artifactMod") return !!this.build.artifactMods[this.dialogIndex];
    if (this.dialogKind === "artifactArcane") return !!this.build.artifactArcane;
    return !!(this.dialogKind === "ampArcane" ? this.build.ampArcanes : this.build.operatorArcanes)[this.dialogIndex];
  }

  refreshBenefits() {
    const map: Record<string, number> = {};
    const dpsMap: Record<string, number> = {};
    if (this.dialogKind === "ampPart") {
      const choices: any[] = this.partKind === "prism" ? AmpPrismData : this.partKind === "scaffold" ? AmpScaffoldData : AmpBraceData;
      for (const part of choices) {
        map[String(part.index)] = this.build.testAmpPart(this.partKind, part.index);
        if (this.partKind !== "brace") dpsMap[String(part.index)] = this.build.ampPartDps(this.partKind, part.index);
      }
    } else if (this.dialogKind === "artifactMod") {
      for (const mod of this.build.artifactModChoices) map[mod.id] = this.build.testArtifactMod(this.dialogIndex, mod.id);
    } else if (this.dialogKind === "artifactArcane") {
      for (const data of this.build.artifactArcaneChoices) map[data.id] = this.build.testArtifactArcane(data.id);
    } else if (this.dialogKind === "ampArcane") {
      for (const data of this.build.ampArcaneChoices) map[data.id] = this.build.testAmpArcane(this.dialogIndex, data.id);
    } else {
      for (const data of this.build.operatorArcaneChoices) map[data.id] = this.build.testOperatorArcane(this.dialogIndex, data.id);
    }
    this.dialogGainMap = map;
    this.dialogDpsMap = dpsMap;
  }
  openArtifactMod(index: number) {
    this.dialogKind = "artifactMod";
    this.dialogIndex = index;
    this.openDialog();
  }
  openPart(kind: AmpPartKind) {
    this.dialogKind = "ampPart";
    this.partKind = kind;
    this.openDialog();
  }
  openArcane(kind: DialogKind, index: number) {
    this.dialogKind = kind;
    this.dialogIndex = index;
    this.openDialog();
  }
  openDialog() {
    this.query = "";
    this.sortBy = this.dialogKind === "ampPart" && this.partKind !== "brace" ? "dps" : "gain";
    this.refreshBenefits();
    this.dialogVisible = true;
  }
  chooseDialogRow(row: DialogRow) {
    if (row.disabled) return;
    this.selectDialog(row.id);
    this.dialogVisible = false;
  }
  selectDialog(id: string) {
    if (this.dialogKind === "ampPart") this.build.setAmpPart(this.partKind, Number(id));
    else if (this.dialogKind === "artifactMod") this.build.setArtifactMod(this.dialogIndex, id);
    else if (this.dialogKind === "artifactArcane") this.build.setArtifactArcane(id);
    else if (this.dialogKind === "ampArcane") this.build.setAmpArcane(this.dialogIndex, id);
    else this.build.setOperatorArcane(this.dialogIndex, id);
    this.$emit("change");
  }
  removeDialogSlot() {
    this.selectDialog("");
    this.dialogVisible = false;
  }
  clearArcane(kind: DialogKind, index: number) {
    if (kind === "artifactArcane") this.build.setArtifactArcane("");
    else if (kind === "ampArcane") this.build.setAmpArcane(index, "");
    else this.build.setOperatorArcane(index, "");
    this.$emit("change");
  }
  setArcaneEnabled(kind: DialogKind, index: number, enabled: boolean | string | number) {
    if (kind !== "ampArcane" && kind !== "operatorArcane") return;
    const buff = kind === "ampArcane" ? this.build.ampArcanes[index] : this.build.operatorArcanes[index];
    if (!buff) return;
    const layer = enabled && enabled !== "false" ? buff.data.multiLayer?.maxStack || 1 : 0;
    if (kind === "ampArcane") this.build.setAmpArcaneLayer(index, layer);
    else this.build.setOperatorArcaneLayer(index, layer);
    this.$emit("change");
  }
  setArcaneLayer(kind: DialogKind, index: number, value: number) {
    if (kind !== "ampArcane" && kind !== "operatorArcane") return;
    if (kind === "ampArcane") this.build.setAmpArcaneLayer(index, value);
    else this.build.setOperatorArcaneLayer(index, value);
    this.$emit("change");
  }
  focusChange(value: string) {
    this.build.setFocusSchool(value);
    this.$emit("change");
  }
}

export default toNative(AmpLoadoutPanel);
</script>

<style lang="less">
.amp-loadout {
  .amp-loadout-note {
    margin-bottom: 2px;
  }
  .amp-section-card {
    margin-top: 12px;
  }
  .amp-section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .amp-section-title {
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .amp-gain-rule {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
  .amp-parts-card {
    border-color: var(--el-color-primary-light-7);
  }
  .amp-parts-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 9px;
    @media (max-width: 900px) { grid-template-columns: 1fr; }
  }
  .amp-part-card {
    padding: 11px 12px;
    border: 1px solid var(--el-border-color);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
    cursor: pointer;
    min-width: 0;
    transition:
      border-color 0.2s,
      box-shadow 0.2s,
      transform 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
      transform: translateY(-1px);
      box-shadow: var(--el-box-shadow-light);
    }
    &.brace {
      background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-fill-color-lighter));
    }
  }
  .amp-part-role {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-bottom: 3px;
  }
  .amp-part-name-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .amp-part-name {
    font-size: 15px;
    font-weight: 700;
  }
  .amp-part-desc {
    font-size: 12px;
    line-height: 1.55;
    color: var(--el-text-color-regular);
    margin-top: 5px;
    min-height: 36px;
  }
  .amp-part-warning {
    margin-top: 6px;
    padding: 5px 7px;
    border-left: 2px solid var(--el-color-warning);
    border-radius: 3px;
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
    font-size: 11px;
    line-height: 1.45;
  }
  .amp-part-foot {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--el-color-primary);
    margin-top: 7px;
  }
  .amp-mod-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 8px;
  }
  .amp-mod-slot {
    min-height: 140px;
    padding: 10px;
    border-radius: 8px;
    border: 1px solid var(--el-border-color);
    background: var(--el-fill-color-lighter);
    cursor: pointer;
    box-sizing: border-box;
    transition:
      border-color 0.2s,
      transform 0.2s,
      box-shadow 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
      transform: translateY(-1px);
      box-shadow: var(--el-box-shadow-light);
    }
    &.filled {
      border-color: var(--el-color-primary-light-5);
      background: var(--el-bg-color);
    }
  }
  .amp-mod-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    margin-bottom: 5px;
  }
  .amp-badge-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }
  .amp-model-badge {
    font-size: 10px;
    line-height: 17px;
    padding: 0 5px;
    border-radius: 8px;
    border: 1px solid currentColor;
    white-space: nowrap;
    &.modeled { color: var(--el-color-success); }
    &.conditional { color: var(--el-color-warning); }
    &.unmodeled { color: var(--el-text-color-secondary); }
  }
  .amp-school-badge {
    font-size: 11px;
    line-height: 18px;
    padding: 0 6px;
    border-radius: 9px;
    border: 1px solid currentColor;
    color: var(--el-color-primary);
    white-space: nowrap;
    &.madurai { color: #d9544d; }
    &.naramon { color: #3f8f65; }
    &.zenurik { color: #3676c5; }
    &.vazarin { color: #47a1a6; }
    &.unairu { color: #996431; }
  }
  .amp-mod-name {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .amp-mod-desc {
    font-size: 12px;
    line-height: 1.45;
    color: var(--el-text-color-regular);
  }
  .amp-mod-meta {
    font-size: 11px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    margin-top: 6px;
    .is-synergy { color: var(--el-color-success); }
    .is-conditional { color: var(--el-color-warning); }
  }
  .amp-current-gain {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-color-primary);
    white-space: nowrap;
  }
  .amp-mod-empty, .amp-arcane-empty {
    height: 100%;
    min-height: 118px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }
  .amp-slot-plus {
    font-size: 26px;
    line-height: 1;
    font-weight: 300;
    color: var(--el-color-primary);
  }
  .amp-slot-number {
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }
  .amp-arcane-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 8px;
  }
  .amp-arcane-card {
    padding: 10px;
    border: 1px solid var(--el-border-color);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
    min-width: 0;
    &.filled {
      border-color: var(--el-color-primary-light-5);
      background: var(--el-bg-color);
    }
  }
  .amp-arcane-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .amp-arcane-name {
    font-weight: 600;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }
  .amp-arcane-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    line-height: 1.45;
    white-space: pre-line;
  }
  .amp-arcane-note {
    margin-top: 5px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    &.is-conditional { color: var(--el-color-warning); }
  }
  .amp-arcane-controls {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin-top: 6px;
  }
  .amp-arcane-toggle, .amp-arcane-stacks {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
  }
  .amp-arcane-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 8px;
  }
  .amp-synergy-inline {
    margin-top: 10px;
    padding-top: 9px;
    border-top: 1px solid var(--el-border-color-lighter);
  }
  .amp-synergy-heading {
    margin-bottom: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
  }
  .amp-synergy-items {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 8px;
  }
  .amp-synergy-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 12px;
    background: var(--el-fill-color-light);
    font-size: 12px;
    line-height: 1.6;
    strong { color: var(--el-color-primary); }
  }
  .amp-synergy-name { font-weight: 600; }
  .amp-synergy-arrow { color: var(--el-text-color-placeholder); }
  .amp-summary-count {
    min-width: 18px;
    text-align: center;
    border-radius: 9px;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-size: 11px;
  }
}
.amp-picker-dialog {
  max-width: calc(100vw - 24px);
  .amp-dialog-toolbar {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .amp-search { flex: 1 1 240px; }
  .amp-school-badge {
    font-size: 11px;
    line-height: 18px;
    padding: 0 6px;
    border-radius: 9px;
    border: 1px solid currentColor;
    color: var(--el-color-primary);
    white-space: nowrap;
    &.madurai { color: #d9544d; }
    &.naramon { color: #3f8f65; }
    &.zenurik { color: #3676c5; }
    &.vazarin { color: #47a1a6; }
    &.unairu { color: #996431; }
  }
  .amp-model-badge {
    font-size: 10px;
    line-height: 17px;
    padding: 0 5px;
    border-radius: 8px;
    border: 1px solid currentColor;
    white-space: nowrap;
    &.modeled { color: var(--el-color-success); }
    &.conditional { color: var(--el-color-warning); }
    &.unmodeled { color: var(--el-text-color-secondary); }
  }
  .amp-choice-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-height: 64vh;
    overflow: auto;
    padding-right: 2px;
  }
  .amp-choice {
    flex: 1 1 calc(50% - 8px);
    min-width: 300px;
    padding: 9px 11px;
    border: 1px solid var(--el-border-color);
    border-radius: 7px;
    background: var(--el-bg-color);
    cursor: pointer;
    box-sizing: border-box;
    transition:
      border-color 0.2s,
      background 0.2s;
    &:hover { border-color: var(--el-color-primary); }
    &.active {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
    &.disabled {
      opacity: 0.45;
      cursor: not-allowed;
      &:hover { border-color: var(--el-border-color); }
    }
  }
  .amp-choice-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .amp-choice-title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }
  .amp-choice-name { font-weight: 600; }
  .amp-choice-gain {
    color: var(--el-color-primary);
    font-weight: 700;
    white-space: nowrap;
    &.zero { color: var(--el-text-color-placeholder); }
    &.negative { color: var(--el-color-danger); }
  }
  .amp-choice-values {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    flex: 0 0 auto;
  }
  .amp-choice-dps {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }
  .amp-choice-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    white-space: pre-line;
    line-height: 1.45;
  }
  .amp-choice-meta {
    margin-top: 4px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }
  .amp-choice-source {
    margin-top: 5px;
    padding-top: 4px;
    border-top: 1px dashed var(--el-border-color-lighter);
    font-size: 10px;
    line-height: 1.5;
    color: var(--el-text-color-placeholder);
  }
}
</style>
