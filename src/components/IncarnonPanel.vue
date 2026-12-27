<template>
  <el-card v-if="data" class="enhance-card incarnon-panel" shadow="never">
    <div class="enhance-compact">
      <div class="enhance-compact-head">
        <div class="enhance-compact-title">
          <span>{{ $t("build.incarnon") }}</span>
          <el-tag size="small" :type="data.genesis ? 'warning' : 'success'">
            {{ data.genesis ? $t("build.incarnonGenesis") : $t("build.incarnonInnate") }}
          </el-tag>
        </div>
        <el-button size="small" type="primary" plain @click="openDialog">{{ $t("build.incarnonChoose") }}</el-button>
      </div>
      <div v-if="selectedOptions.length" class="enhance-chips">
        <el-tag v-for="opt in selectedOptions" :key="opt.id" size="small" effect="plain" class="enhance-chip">{{ optionName(opt) }}</el-tag>
      </div>
      <div v-else class="enhance-tip compact">{{ $t("build.incarnonEmpty") }}</div>
    </div>

    <el-dialog v-model="visible" :title="`${data.name} · ${$t('build.incarnon')}`" width="760px" top="6vh" append-to-body class="enhance-dialog">
      <div class="enhance-dialog-tip">{{ $t("build.incarnonTip") }}</div>
      <div v-for="tier in data.tiers" :key="tier.tier" class="incarnon-tier">
        <div class="incarnon-tier-title">{{ $t("build.incarnonTier", [tier.tier]) }}</div>
        <div v-if="tier.fixed" class="incarnon-choice active">
          <div class="incarnon-choice-name">{{ optionName(tier.options[0]) }}</div>
          <div class="incarnon-choice-desc">{{ optionDesc(tier.options[0]) }}</div>
        </div>
        <div v-else class="incarnon-choice-list">
          <div
            v-for="opt in tier.options"
            :key="opt.id"
            class="incarnon-choice"
            :class="{ active: selection[tier.tier] === opt.id }"
            @click="onSelect(tier, opt.id)"
          >
            <div class="incarnon-choice-head">
              <div class="incarnon-choice-name">{{ optionName(opt) }}</div>
              <span class="incarnon-gain">{{ formatGain(benefitMap[opt.id] ?? 0) }}</span>
            </div>
            <div class="incarnon-choice-desc">{{ optionDesc(opt) }}</div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="visible = false">{{ $t("build.close") }}</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { Weapon, IncarnonDatabase, IncarnonTier, IncarnonOption, IncarnonWeaponData } from "@/warframe/codex";
import type { ModBuild } from "@/warframe/modbuild";
import { i18n } from "@/i18n";

@Component({})
class IncarnonPanel extends Vue {
  @Prop() weapon: Weapon;
  @Prop({ type: Object, default: () => ({}) }) selection: Record<number, string>;
  @Prop() build: ModBuild;

  visible = false;
  benefitMap: Record<string, number> = {};

  get data(): IncarnonWeaponData {
    return IncarnonDatabase.get(this.weapon?.name);
  }

  get selectedOptions(): IncarnonOption[] {
    if (!this.data) return [];
    const result: IncarnonOption[] = [];
    for (const tier of this.data.tiers) {
      const id = this.selection?.[tier.tier];
      const opt = id ? tier.options.find(v => v.id === id) : tier.fixed ? tier.options[0] : null;
      if (opt) result.push(opt);
    }
    return result;
  }

  optionName(opt: IncarnonOption) {
    return i18n.locale && i18n.locale.startsWith("zh") && opt.nameZh ? opt.nameZh : opt.name;
  }
  optionDesc(opt: IncarnonOption) {
    return i18n.locale && i18n.locale.startsWith("zh") && opt.descriptionZh ? opt.descriptionZh : opt.description;
  }

  refreshBenefits() {
    if (!this.build || !this.data) return;
    const map: Record<string, number> = {};
    for (const tier of this.data.tiers) {
      if (tier.fixed) continue;
      for (const opt of tier.options) map[opt.id] = this.build.testIncarnon(tier.tier, opt.id);
    }
    this.benefitMap = map;
  }
  openDialog() {
    this.refreshBenefits();
    this.visible = true;
  }
  formatGain(value: number) {
    const n = +((value || 0) * 100).toFixed(1);
    return (n > 0 ? "+" : "") + n + "%";
  }
  onSelect(tier: IncarnonTier, id: string) {
    this.$emit("update:selection", { ...(this.selection || {}), [tier.tier]: id });
    this.$nextTick(() => this.refreshBenefits());
  }
}

export default toNative(IncarnonPanel);
</script>

<style lang="less">
.enhance-card {
  margin-top: 12px;
  .el-card__header {
    padding: 8px 12px;
  }
  .el-card__body {
    padding: 10px 12px;
  }
  .enhance-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: 600;
  }
  .enhance-tip {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.5;
    margin-bottom: 8px;
    &.compact {
      margin: 4px 0 0;
    }
  }
  .enhance-compact {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .enhance-compact-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .enhance-compact-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
  }
  .enhance-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .enhance-chip {
    max-width: 100%;
  }
}

.enhance-dialog {
  max-width: calc(100vw - 24px);
  .enhance-dialog-tip {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.5;
    margin-bottom: 8px;
  }
  .incarnon-tier {
    margin-top: 10px;
  }
  .incarnon-tier-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    margin-bottom: 6px;
  }
  .incarnon-choice-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .incarnon-choice {
    flex: 1 1 calc(50% - 8px);
    min-width: 240px;
    padding: 8px 10px;
    border-radius: 6px;
    border: 1px solid var(--el-border-color);
    background: var(--el-bg-color);
    cursor: pointer;
    transition:
      border-color 0.2s,
      background 0.2s;
    box-sizing: border-box;
    &:hover {
      border-color: var(--el-color-primary);
    }
    &.active {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
    .incarnon-choice-name {
      font-weight: 600;
    }
    .incarnon-choice-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 3px;
    }
    .incarnon-gain {
      color: var(--el-color-primary);
      font-weight: 600;
      font-size: 12px;
      white-space: nowrap;
    }
    .incarnon-choice-desc {
      font-size: 12px;
      color: var(--el-text-color-secondary);
      white-space: pre-line;
      line-height: 1.45;
    }
  }
  .incarnon-choice.active > .incarnon-choice-name {
    color: var(--el-color-primary);
  }
}
</style>
