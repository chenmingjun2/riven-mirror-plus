<template>
  <span v-if="effect" class="weapon-effect-toggle">
    <span class="weapon-effect-label">{{ $t("build.effectActivate") }}</span>
    <ui-switch size="small" :model-value="active" @update:model-value="onChange" />
    <ui-tooltip :content="description" placement="bottom">
      <InfoCircleOutlined class="weapon-effect-info" />
    </ui-tooltip>
  </span>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { InfoCircleOutlined } from "@ant-design/icons-vue";
import { i18n } from "@/i18n";
import { getWeaponPassiveEffect } from "@/warframe/codex/weaponpassives.data";
import type { Weapon } from "@/warframe/codex";

@Component({ components: { InfoCircleOutlined } })
class WeaponEffectToggle extends Vue {
  @Prop({ type: Object, default: null }) weapon: Weapon;
  @Prop({ type: Boolean, default: false }) active: boolean;

  get effect() {
    return getWeaponPassiveEffect(this.weapon?.name);
  }
  get description() {
    const effect = this.effect;
    if (!effect) return "";
    const locale = i18n.locale || "en";
    if (/^zh[-_](tw|hk|mo|hant)/i.test(locale)) return effect.description.tw;
    if (/^zh/i.test(locale)) return effect.description.zh;
    return effect.description.en;
  }
  onChange(value: boolean) {
    this.$emit("update:active", value);
  }
}

export default toNative(WeaponEffectToggle);
</script>

<style lang="less">
.weapon-effect-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
  vertical-align: middle;
  white-space: nowrap;

  .weapon-effect-label {
    color: var(--text_grey);
    font-size: 12px;
  }

  .weapon-effect-info {
    color: var(--text_halfgrey);
    cursor: help;
    font-size: 14px;
  }
}
</style>
