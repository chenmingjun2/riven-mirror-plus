<template>
  <el-card v-if="data" class="enhance-card incarnon-panel" shadow="never">
    <template #header>
      <div class="enhance-title">
        <span>{{ $t("build.incarnon") }}</span>
        <el-tag size="small" :type="data.genesis ? 'warning' : 'success'">
          {{ data.genesis ? $t("build.incarnonGenesis") : $t("build.incarnonInnate") }}
        </el-tag>
      </div>
    </template>
    <div class="enhance-tip">{{ $t("build.incarnonTip") }}</div>
    <div v-for="tier in data.tiers" :key="tier.tier" class="incarnon-tier">
      <div class="incarnon-tier-title">{{ $t("build.incarnonTier", [tier.tier]) }}</div>
      <template v-if="tier.fixed">
        <div class="incarnon-option active">
          <div class="incarnon-option-name">{{ tier.options[0].name }}</div>
          <div class="incarnon-option-desc">{{ tier.options[0].description }}</div>
        </div>
      </template>
      <el-radio-group v-else class="incarnon-options" :model-value="selection[tier.tier] || ''" @change="onSelect(tier, $event)">
        <el-radio v-for="opt in tier.options" :key="opt.id" :value="opt.id" class="incarnon-option-radio">
          <div class="incarnon-option-name">{{ opt.name }}</div>
          <div class="incarnon-option-desc">{{ opt.description }}</div>
        </el-radio>
      </el-radio-group>
    </div>
  </el-card>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { Weapon, IncarnonDatabase, IncarnonTier, IncarnonWeaponData } from "@/warframe/codex";

@Component({})
class IncarnonPanel extends Vue {
  @Prop() weapon: Weapon;
  @Prop({ type: Object, default: () => ({}) }) selection: Record<number, string>;

  get data(): IncarnonWeaponData {
    return IncarnonDatabase.get(this.weapon?.name);
  }

  onSelect(tier: IncarnonTier, id: any) {
    this.$emit("update:selection", { ...(this.selection || {}), [tier.tier]: id });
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
  }
  .incarnon-tier {
    margin-top: 10px;
  }
  .incarnon-tier-title {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-bottom: 4px;
  }
  .incarnon-option {
    padding: 5px 8px;
    border-radius: 4px;
    border: 1px solid var(--el-border-color);
    margin-bottom: 4px;
    &.active {
      border-color: var(--el-color-success);
      background: var(--el-color-success-light-9);
    }
    .incarnon-option-name {
      font-weight: 600;
    }
    .incarnon-option-desc {
      display: block;
      font-size: 12px;
      color: var(--el-text-color-secondary);
      white-space: pre-line;
      line-height: 1.4;
    }
  }
  .incarnon-options {
    display: block;
    .el-radio {
      display: flex;
      align-items: flex-start;
      height: auto;
      margin: 0 0 4px;
      padding: 5px 8px;
      border: 1px solid var(--el-border-color);
      border-radius: 4px;
      white-space: normal;
      width: 100%;
      box-sizing: border-box;
      .el-radio__label {
        white-space: normal;
        padding-left: 6px;
        line-height: 1.4;
      }
      &.is-checked {
        border-color: var(--el-color-primary);
      }
    }
    .incarnon-option-name {
      font-weight: 600;
    }
    .incarnon-option-desc {
      font-size: 12px;
      color: var(--el-text-color-secondary);
      white-space: pre-line;
    }
  }
}
</style>
