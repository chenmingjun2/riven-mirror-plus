<template>
  <ui-card v-if="available.length" class="enhance-card arcane-panel" shadow="never">
    <div class="enhance-compact">
      <div class="enhance-compact-head">
        <div class="enhance-compact-title">
          <span>{{ title || $t("build.arcane") }}</span>
          <ui-tag v-if="arcane" size="small">{{ arcaneName(arcane) }}</ui-tag>
        </div>
        <ui-button size="small" type="primary" @click="openDialog">{{ $t("build.arcaneChoose") }}</ui-button>
      </div>
      <template v-if="arcane">
        <div class="arcane-compact-desc">{{ arcaneDesc(arcane) }}</div>
        <div class="arcane-compact-foot">
          <div v-if="maxStacks > 1" class="arcane-stacks">
            <span>{{ $t("build.arcaneStacks") }}</span>
            <ui-input-number size="small" :model-value="stacks" :min="0" :max="maxStacks" @change="onStacksChange" />
            <span>/ {{ maxStacks }}</span>
          </div>
          <span
            v-if="currentSupport.status !== 'modeled' || currentSupport.assumed"
            class="arcane-model-tag"
            :class="[`is-${currentSupport.status}`, { 'is-assumed': currentSupport.assumed }]"
            :title="supportTitle(currentSupport)"
          >
            {{ supportLabel(currentSupport) }}
          </span>
          <span class="arcane-gain" :title="gainTitle(arcane, currentBenefit)">{{ $t("build.arcaneGain", [formatGainFor(currentSupport.status, currentBenefit)]) }}</span>
        </div>
      </template>
      <div v-else class="enhance-tip compact">{{ $t("build.arcaneEmpty") }}</div>
    </div>

    <ui-dialog v-model="visible" :title="$t('build.arcaneChoose')" width="840px" top="6vh" append-to-body class="enhance-dialog">
      <div class="arcane-dialog-toolbar">
        <ui-input v-model="query" clearable size="small" :placeholder="$t('build.arcaneSearch')" class="arcane-search" />
        <ui-button-group size="small">
          <ui-button :type="sortBy === 'gain' ? 'primary' : ''" @click="sortBy = 'gain'">{{ $t("build.arcaneSortGain") }}</ui-button>
          <ui-button :type="sortBy === 'name' ? 'primary' : ''" @click="sortBy = 'name'">{{ $t("build.arcaneSortName") }}</ui-button>
        </ui-button-group>
      </div>
      <div v-if="list.length" class="arcane-choice-list">
        <div
          v-for="row in list"
          :key="row.item.id"
          class="arcane-choice"
          :class="{ active: arcane && arcane.id === row.item.id }"
          @click="selectArcane(row.item)"
        >
          <div class="arcane-choice-head">
            <span class="arcane-choice-name">{{ arcaneName(row.item) }}</span>
            <span class="arcane-gain" :title="gainTitle(row.item, row.benefit)">{{ formatGainFor(supportOf(row.item).status, row.benefit) }}</span>
          </div>
          <div class="arcane-choice-desc">{{ arcaneDesc(row.item) }}</div>
          <div v-if="getMaxStacks(row.item) > 1" class="arcane-choice-meta">{{ $t("build.arcaneStacks") }} 0 - {{ getMaxStacks(row.item) }}</div>
          <div
            v-if="supportOf(row.item).status !== 'modeled' || supportOf(row.item).assumed"
            class="arcane-choice-warning"
            :title="supportTitle(supportOf(row.item))"
          >
            {{ supportLabel(supportOf(row.item)) }}
          </div>
        </div>
      </div>
      <div v-else class="enhance-tip">{{ $t("build.arcaneNoResult") }}</div>
      <template #footer>
        <ui-button v-if="arcane" type="danger" plain @click="clearArcane">{{ $t("build.arcaneRemove") }}</ui-button>
        <ui-button @click="visible = false">{{ $t("build.close") }}</ui-button>
      </template>
    </ui-dialog>
  </ui-card>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { Weapon, WeaponArcaneData, getArcanesForWeapon, getArcaneMaxStacks } from "@/warframe/codex";
import type { ArcaneSlot } from "@/warframe/codex/arcane";
import { ModBuild } from "@/warframe/modbuild";
import { getArcaneSupport, type ArcaneModelingStatus, type ArcaneSupport } from "@/warframe/engine/arcaneSupport";
import { i18n } from "@/i18n";

interface ArcaneRow {
  item: WeaponArcaneData;
  benefit: number;
}

@Component({})
class ArcanePanel extends Vue {
  @Prop() weapon: Weapon;
  @Prop({ default: null }) arcane: WeaponArcaneData;
  @Prop({ type: Number, default: 0 }) stacks: number;
  @Prop() build: ModBuild;
  /** Archgun 分别渲染主武器 / 副武器赋能槽时传入对应槽位 */
  @Prop({ default: null }) slot: ArcaneSlot;
  @Prop({ default: "" }) title: string;

  visible = false;
  query = "";
  sortBy: "gain" | "name" = "gain";
  benefitMap: Record<string, number> = {};

  get available(): WeaponArcaneData[] {
    return getArcanesForWeapon(this.weapon, this.slot || undefined);
  }
  get maxStacks() {
    return this.arcane ? getArcaneMaxStacks(this.arcane) : 0;
  }
  get currentBenefit() {
    if (!this.arcane || !this.build) return 0;
    return this.build.testArcane(this.arcane, this.stacks, this.slot || "primary");
  }
  get currentSupport() {
    return this.arcane ? getArcaneSupport(this.arcane) : { status: "modeled" as ArcaneModelingStatus, unsupported: [], assumed: false };
  }
  get list(): ArcaneRow[] {
    const q = this.query.trim().toLowerCase();
    let rows = this.available
      .filter(item => {
        if (!q) return true;
        return this.arcaneName(item).toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || this.arcaneDesc(item).toLowerCase().includes(q);
      })
      .map(item => ({ item, benefit: this.benefitMap[item.id] ?? 0 }));
    if (this.sortBy === "gain") rows.sort((a, b) => b.benefit - a.benefit);
    else rows.sort((a, b) => this.arcaneName(a.item).localeCompare(this.arcaneName(b.item)));
    return rows;
  }

  refreshBenefits() {
    if (!this.build) return;
    this.benefitMap = this.build.testArcanes(this.available, this.slot || "primary");
  }
  openDialog() {
    this.refreshBenefits();
    this.visible = true;
  }
  getMaxStacks(item: WeaponArcaneData) {
    return getArcaneMaxStacks(item);
  }
  arcaneName(item: WeaponArcaneData) {
    const key = `arcanes.${item.id}`;
    if (i18n.te(key)) return i18n.t(key);
    if (item.nameZh && i18n.locale && i18n.locale.startsWith("zh")) return item.nameZh;
    return item.name;
  }
  arcaneDesc(item: WeaponArcaneData) {
    if (i18n.locale && i18n.locale.startsWith("zh") && item.descriptionZh) return item.descriptionZh;
    return item.description || "";
  }
  formatGain(value: number) {
    const n = +(value * 100).toFixed(1);
    return (n > 0 ? "+" : "") + n + "%";
  }
  formatGainFor(status: ArcaneModelingStatus, value: number) {
    return status === "unmodeled" ? "—" : this.formatGain(value);
  }
  supportOf(item: WeaponArcaneData) {
    return getArcaneSupport(item);
  }
  supportLabel(support: ArcaneSupport) {
    if (support.status === "unmodeled") return this.$t("build.arcaneUnmodeled") as string;
    if (support.status === "partial") return this.$t("build.arcanePartial") as string;
    if (support.assumed) return this.$t("build.arcaneAssumed") as string;
    return "";
  }
  supportTitle(support: ArcaneSupport) {
    const tips: string[] = [];
    if (support.status !== "modeled") tips.push(this.$t("build.arcaneUnmodeledTip") as string);
    if (support.assumed) tips.push(this.$t("build.arcaneAssumedTip") as string);
    return tips.join(" ");
  }
  gainTitle(item: WeaponArcaneData, value: number) {
    if (Math.abs(value || 0) > 1e-12) return "";
    const support = item ? getArcaneSupport(item) : this.currentSupport;
    if (support.status !== "modeled") return this.$t("build.arcaneUnmodeledTip") as string;
    if (support.assumed) return this.$t("build.arcaneAssumedTip") as string;
    return this.$t("build.arcaneGainZeroTip") as string;
  }
  selectArcane(item: WeaponArcaneData) {
    this.$emit("update:arcane", item.id);
    this.$emit("update:stacks", getArcaneMaxStacks(item));
    this.visible = false;
  }
  clearArcane() {
    this.$emit("update:arcane", "");
    this.$emit("update:stacks", 0);
    this.visible = false;
  }
  onStacksChange(value: number) {
    this.$emit("update:stacks", value || 0);
  }
}

export default toNative(ArcanePanel);
</script>

<style lang="less">
.arcane-panel {
  .el-card__body {
    padding: 10px 12px;
  }
  .arcane-compact-desc {
    font-size: 12px;
    white-space: pre-line;
    line-height: 1.5;
  }
  .arcane-compact-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
  }
  .arcane-stacks {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
  }
  .arcane-gain {
    color: var(--el-color-primary);
    font-weight: 600;
    font-size: 12px;
    white-space: nowrap;
  }
  .arcane-model-tag {
    display: inline-flex;
    align-items: center;
    padding: 1px 6px;
    border: 1px solid var(--el-color-warning-light-5, #f5dab1);
    border-radius: 3px;
    background: var(--el-color-warning-light-9, #fdf6ec);
    color: var(--el-color-warning-dark-2, #b88230);
    font-size: 11px;
    line-height: 1.4;
    white-space: nowrap;
    &.is-unmodeled {
      border-color: var(--el-color-danger-light-5, #fab6b6);
      background: var(--el-color-danger-light-9, #fef0f0);
      color: var(--el-color-danger-dark-2, #c45656);
    }
  }
}

.enhance-dialog {
  .arcane-dialog-toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }
  .arcane-search {
    flex: 1 1 220px;
    min-width: 160px;
  }
  .arcane-choice-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-height: 62vh;
    overflow: auto;
    padding-right: 2px;
  }
  .arcane-choice {
    flex: 1 1 calc(50% - 8px);
    min-width: 280px;
    padding: 8px 10px;
    border: 1px solid var(--el-border-color);
    border-radius: 6px;
    cursor: pointer;
    box-sizing: border-box;
    background: var(--el-bg-color);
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
    .arcane-choice-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;
    }
    .arcane-choice-name {
      font-weight: 600;
    }
    .arcane-choice-desc {
      font-size: 12px;
      color: var(--el-text-color-secondary);
      white-space: pre-line;
      line-height: 1.45;
    }
    .arcane-choice-meta {
      margin-top: 4px;
      font-size: 11px;
      color: var(--el-text-color-placeholder);
    }
    .arcane-choice-warning {
      margin-top: 4px;
      font-size: 11px;
      color: var(--el-color-warning-dark-2, #b88230);
    }
  }
}
</style>
