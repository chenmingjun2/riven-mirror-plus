<template>
  <ui-card v-if="choices.length" class="enhance-card special-arcane-panel" shadow="never">
    <div class="enhance-compact">
      <div class="enhance-compact-head">
        <div class="enhance-compact-title">
          <span>{{ L.specialTitle }}</span>
          <ui-tag v-if="build.specialArcane" size="small">{{ arcaneName(build.specialArcane) }}</ui-tag>
          <ui-tag size="small" round>{{ build.specialArcane ? 1 : 0 }} / 1</ui-tag>
        </div>
        <ui-button size="small" type="primary" @click="openDialog">{{ build.specialArcane ? L.changeArcane : L.selectArcane }}</ui-button>
      </div>
      <template v-if="build.specialArcane">
        <div class="special-arcane-meta">
          <span class="special-arcane-badge" :class="build.specialArcane.family">{{ familyLabel(build.specialArcane.family) }}</span>
          <span class="special-arcane-model" :class="build.specialArcane.modeling">{{ modelingLabel(build.specialArcane.modeling) }}</span>
        </div>
        <div class="special-arcane-desc">{{ arcaneDesc(build.specialArcane) }}</div>
        <div class="special-arcane-note">{{ zh ? build.specialArcane.noteZh : build.specialArcane.noteEn }}</div>
        <div class="special-arcane-foot">
          <span class="special-arcane-record">{{ L.specialRecord }}</span>
          <ui-button size="small" type="danger" text @click="clearArcane">{{ L.remove }}</ui-button>
        </div>
      </template>
      <div v-else class="enhance-tip compact">{{ L.specialSlotHint }} · {{ L.selectArcane }}</div>
    </div>

    <ui-dialog
      v-model="dialogVisible"
      :title="`${L.specialTitle} · ${emptyFamilyLabel}`"
      width="900px"
      top="5vh"
      append-to-body
      class="enhance-dialog special-arcane-dialog"
    >
      <div class="special-arcane-toolbar">
        <ui-input v-model="query" clearable size="small" :placeholder="L.searchPlaceholder" class="special-arcane-search" />
        <ui-button-group size="small">
          <ui-button :type="sortBy === 'gain' ? 'primary' : ''" @click="sortBy = 'gain'">{{ L.sortGain }}</ui-button>
          <ui-button :type="sortBy === 'name' ? 'primary' : ''" @click="sortBy = 'name'">{{ L.sortName }}</ui-button>
        </ui-button-group>
      </div>
      <div class="enhance-dialog-tip">{{ L.specialDialogTip }}</div>
      <div v-if="rows.length" class="special-arcane-list">
        <div v-for="row in rows" :key="row.id" class="special-arcane-choice" :class="{ active: row.active }" @click="chooseDialogRow(row)">
          <div class="special-arcane-choice-head">
            <div class="special-arcane-choice-title">
              <span class="special-arcane-choice-name">{{ row.name }}</span>
              <span class="special-arcane-badge" :class="row.family">{{ row.badge }}</span>
              <span class="special-arcane-model" :class="row.modeling">{{ modelingLabel(row.modeling) }}</span>
              <ui-tag v-if="row.conditional" size="small" type="warning" effect="plain">{{ L.conditionalTag }}</ui-tag>
              <ui-tag v-if="row.active" size="small" type="success" effect="plain">{{ L.current }}</ui-tag>
            </div>
          </div>
          <div class="special-arcane-choice-desc">{{ row.desc }}</div>
          <div v-if="row.meta" class="special-arcane-choice-meta">{{ row.meta }}</div>
          <div class="special-arcane-choice-source">{{ L.ruleSource }}: {{ row.source }}</div>
        </div>
      </div>
      <div v-else class="enhance-tip">{{ L.noResult }}</div>
      <template #footer>
        <ui-button v-if="build.specialArcane" type="danger" plain @click="removeDialogSlot">{{ L.removeCurrent }}</ui-button>
        <ui-button @click="dialogVisible = false">{{ L.close }}</ui-button>
      </template>
    </ui-dialog>
  </ui-card>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { ModularArcaneData, ModularArcaneFamily, ModelingStatus } from "@/warframe/codex";
import { KitgunModBuild, ZawModBuild } from "@/warframe/modularbuild";
import { i18n } from "@/i18n";

interface DialogRow {
  id: string;
  name: string;
  desc: string;
  badge: string;
  family: ModularArcaneFamily;
  modeling: ModelingStatus;
  conditional: boolean;
  meta: string;
  active: boolean;
  source: string;
}

const TEXT = {
  "zh-Hans": {
    specialTitle: "专属赋能",
    specialSlotHint: "独立于普通武器赋能槽",
    selectArcane: "选择专属赋能",
    changeArcane: "更换",
    remove: "移除",
    removeCurrent: "清空当前槽位",
    close: "关闭",
    specialRecord: "不伪造静态收益；按触发条件保留配装记录",
    specialDialogTip: "专属赋能的触发/击杀条件与额外机制暂不计入静态伤害面板，选择后会完整保存到配卡与分享链接。",
    familyPax: "Pax",
    familyResidual: "Residual",
    familyExodia: "Exodia",
    familyPaxResidual: "Pax / Residual",
    modeled: "已建模",
    conditional: "条件触发",
    unmodeled: "仅记录",
    conditionalTag: "条件",
    current: "当前装备",
    searchPlaceholder: "搜索名称或效果…",
    sortGain: "按收益",
    sortName: "按名称",
    noResult: "没有符合条件的选项",
    ruleSource: "规则来源",
  },
  "zh-Hant": {
    specialTitle: "專屬賦能",
    specialSlotHint: "獨立於普通武器賦能槽",
    selectArcane: "選擇專屬賦能",
    changeArcane: "更換",
    remove: "移除",
    removeCurrent: "清空目前槽位",
    close: "關閉",
    specialRecord: "不偽造靜態收益；按觸發條件保留配裝記錄",
    specialDialogTip: "專屬賦能的觸發/擊殺條件與額外機制暫不計入靜態傷害面板，選擇後會完整儲存到配卡與分享連結。",
    familyPax: "Pax",
    familyResidual: "Residual",
    familyExodia: "Exodia",
    familyPaxResidual: "Pax / Residual",
    modeled: "已建模",
    conditional: "條件觸發",
    unmodeled: "僅記錄",
    conditionalTag: "條件",
    current: "目前裝備",
    searchPlaceholder: "搜尋名稱或效果…",
    sortGain: "按收益",
    sortName: "按名稱",
    noResult: "沒有符合條件的選項",
    ruleSource: "規則來源",
  },
  en: {
    specialTitle: "Dedicated Arcane",
    specialSlotHint: "Separate from the regular weapon Arcane slot",
    selectArcane: "Select dedicated Arcane",
    changeArcane: "Change",
    remove: "Remove",
    removeCurrent: "Clear this slot",
    close: "Close",
    specialRecord: "No invented static gain; kept as a conditional loadout record",
    specialDialogTip:
      "Trigger/kill conditions and extra mechanics of dedicated Arcanes are not part of the static damage panel; the selection is saved in the build and share link.",
    familyPax: "Pax",
    familyResidual: "Residual",
    familyExodia: "Exodia",
    familyPaxResidual: "Pax / Residual",
    modeled: "Modeled",
    conditional: "Conditional",
    unmodeled: "Record only",
    conditionalTag: "Conditional",
    current: "Equipped",
    searchPlaceholder: "Search name or effect…",
    sortGain: "By gain",
    sortName: "By name",
    noResult: "No matching option",
    ruleSource: "Rule source",
  },
};

@Component({ emits: ["change"] })
class ModularSpecialArcanePanel extends Vue {
  @Prop() build: KitgunModBuild | ZawModBuild;

  dialogVisible = false;
  query = "";
  sortBy: "gain" | "name" = "name";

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
  get kind(): "kitgun" | "zaw" {
    return this.build.weapon.isKitgun ? "kitgun" : "zaw";
  }
  get emptyFamilyLabel() {
    return this.kind === "kitgun" ? this.L.familyPaxResidual : this.L.familyExodia;
  }
  get choices(): ModularArcaneData[] {
    return this.build.specialArcaneChoices || [];
  }
  get rows(): DialogRow[] {
    const q = this.query.trim().toLowerCase();
    let rows = this.choices.map(data => ({
      id: data.id,
      name: this.arcaneName(data),
      desc: this.arcaneDesc(data),
      badge: this.familyLabel(data.family),
      family: data.family,
      modeling: data.modeling,
      conditional: data.modeling === "conditional",
      meta: this.zh ? data.noteZh : data.noteEn,
      active: this.build.specialArcane?.id === data.id,
      source: `Warframe Wiki · ${data.name}`,
    }));
    if (q) rows = rows.filter(row => row.name.toLowerCase().includes(q) || row.desc.toLowerCase().includes(q) || row.badge.toLowerCase().includes(q));
    if (this.sortBy === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
  }

  arcaneName(data: ModularArcaneData) {
    return i18n.te(data.nameKey) ? i18n.t(data.nameKey) : data.name;
  }
  arcaneDesc(data: ModularArcaneData) {
    return this.zh ? data.descriptionZh : data.descriptionEn;
  }
  familyLabel(family: ModularArcaneFamily) {
    return family === "pax" ? this.L.familyPax : family === "residual" ? this.L.familyResidual : this.L.familyExodia;
  }
  modelingLabel(status: ModelingStatus) {
    return status === "modeled" ? this.L.modeled : status === "conditional" ? this.L.conditional : this.L.unmodeled;
  }
  openDialog() {
    this.query = "";
    this.sortBy = "name";
    this.dialogVisible = true;
  }
  chooseDialogRow(row: DialogRow) {
    this.build.setSpecialArcane(row.id);
    this.dialogVisible = false;
    this.$emit("change");
  }
  removeDialogSlot() {
    this.build.setSpecialArcane("");
    this.dialogVisible = false;
    this.$emit("change");
  }
  clearArcane() {
    this.build.setSpecialArcane("");
    this.$emit("change");
  }
}

export default toNative(ModularSpecialArcanePanel);
</script>

<style lang="less">
.special-arcane-panel,
.special-arcane-dialog {
  .special-arcane-badge {
    font-size: 11px;
    line-height: 18px;
    padding: 0 6px;
    border-radius: 9px;
    border: 1px solid currentColor;
    color: var(--el-color-primary);
    white-space: nowrap;
    &.residual {
      color: var(--el-color-warning);
    }
    &.exodia {
      color: #c2664a;
    }
  }
  .special-arcane-model {
    font-size: 10px;
    line-height: 17px;
    padding: 0 5px;
    border-radius: 8px;
    border: 1px solid currentColor;
    white-space: nowrap;
    &.modeled {
      color: var(--el-color-success);
    }
    &.conditional {
      color: var(--el-color-warning);
    }
    &.unmodeled {
      color: var(--el-text-color-secondary);
    }
  }
}

.special-arcane-panel {
  .special-arcane-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }
  .special-arcane-desc {
    font-size: 12px;
    white-space: pre-line;
    line-height: 1.5;
  }
  .special-arcane-note {
    margin-top: 5px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    line-height: 1.45;
  }
  .special-arcane-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
  }
  .special-arcane-record {
    font-size: 11px;
    color: var(--el-color-primary);
  }
}

.special-arcane-dialog {
  .special-arcane-toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 10px;
  }
  .special-arcane-search {
    flex: 1 1 220px;
    min-width: 160px;
  }
  .special-arcane-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-height: 62vh;
    overflow: auto;
    padding-right: 2px;
  }
  .special-arcane-choice {
    flex: 1 1 calc(50% - 8px);
    min-width: 280px;
    padding: 8px 10px;
    border: 1px solid var(--el-border-color);
    border-radius: 6px;
    background: var(--el-bg-color);
    box-sizing: border-box;
    cursor: pointer;
    transition:
      border-color 0.2s,
      background 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
    }
    &.active {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
  }
  .special-arcane-choice-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .special-arcane-choice-title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    min-width: 0;
  }
  .special-arcane-choice-name {
    font-weight: 600;
  }
  .special-arcane-choice-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    white-space: pre-line;
    line-height: 1.45;
  }
  .special-arcane-choice-meta,
  .special-arcane-choice-source {
    margin-top: 4px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    line-height: 1.4;
  }
}
</style>
