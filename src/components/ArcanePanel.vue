<template>
  <el-card v-if="available.length" class="enhance-card arcane-panel" shadow="never">
    <template #header>
      <div class="enhance-title">
        <span>{{ $t("build.arcane") }}</span>
        <el-tag v-if="arcane" size="small">{{ arcane.name }}</el-tag>
      </div>
    </template>
    <el-select
      class="arcane-select"
      size="small"
      :model-value="arcane?.id || ''"
      clearable
      filterable
      :placeholder="$t('build.arcanePlaceholder')"
      @change="onArcaneChange"
    >
      <el-option v-for="item in available" :key="item.id" :label="arcaneName(item)" :value="item.id">
        <div class="arcane-option-row">
          <span>{{ arcaneName(item) }}</span>
          <span class="arcane-option-desc">{{ shortDesc(item) }}</span>
        </div>
      </el-option>
    </el-select>
    <template v-if="arcane">
      <div class="arcane-description">{{ arcane.description }}</div>
      <div v-if="maxStacks > 1" class="arcane-stacks">
        <span>{{ $t("build.arcaneStacks") }}</span>
        <el-input-number size="small" :model-value="stacks" :min="0" :max="maxStacks" @change="onStacksChange" />
        <span>/ {{ maxStacks }}</span>
      </div>
      <div class="enhance-tip">{{ $t("build.arcaneTip") }}</div>
    </template>
    <div v-else class="enhance-tip">{{ $t("build.arcaneEmpty") }}</div>
  </el-card>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { Weapon, WeaponArcaneData, getArcanesForWeapon, getArcaneMaxStacks } from "@/warframe/codex";
import { i18n } from "@/i18n";

@Component({})
class ArcanePanel extends Vue {
  @Prop() weapon: Weapon;
  @Prop({ default: null }) arcane: WeaponArcaneData;
  @Prop({ type: Number, default: 0 }) stacks: number;

  get available(): WeaponArcaneData[] {
    return getArcanesForWeapon(this.weapon);
  }
  get maxStacks() {
    return this.arcane ? getArcaneMaxStacks(this.arcane) : 0;
  }
  arcaneName(item: WeaponArcaneData) {
    const key = `arcanes.${item.id}`;
    if (i18n.te(key)) return i18n.t(key);
    if (item.nameZh && i18n.locale && i18n.locale.startsWith("zh")) return item.nameZh;
    return item.name;
  }
  shortDesc(item: WeaponArcaneData) {
    const line = (item.description || "").split(/\r?\n/).find(v => v.trim()) || "";
    return line.length > 70 ? line.slice(0, 70) + "…" : line;
  }
  onArcaneChange(id: string) {
    this.$emit("update:arcane", id || "");
  }
  onStacksChange(value: number) {
    this.$emit("update:stacks", value || 0);
  }
}

export default toNative(ArcanePanel);
</script>

<style lang="less">
.arcane-panel {
  .arcane-select {
    width: 100%;
  }
  .arcane-description {
    margin-top: 8px;
    font-size: 12px;
    white-space: pre-line;
    line-height: 1.5;
  }
  .arcane-stacks {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 12px;
  }
  .arcane-option-row {
    display: flex;
    flex-direction: column;
    line-height: 1.3;
    padding: 4px 0;
  }
  .arcane-option-desc {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
}
</style>
