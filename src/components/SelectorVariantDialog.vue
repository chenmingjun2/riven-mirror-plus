<template>
  <el-dialog :model-value="modelValue" class="selector-variant-dialog" width="420px" append-to-body align-center @update:model-value="onVisibleChange">
    <template #header>
      <div class="selector-variant-title">{{ title }}</div>
    </template>
    <div class="selector-variant-list">
      <button v-for="item in items" :key="item.id" type="button" class="selector-variant-option" @click="choose(item)">
        <span class="selector-variant-name">{{ item.label }}</span>
        <span v-if="item.meta" class="selector-variant-meta">{{ item.meta }}</span>
        <i class="el-icon-arrow-right selector-variant-arrow"></i>
      </button>
    </div>
  </el-dialog>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";

interface SelectorVariantItem {
  id: string;
  label: string;
  meta?: string;
}

@Component
class SelectorVariantDialog extends Vue {
  @Prop({ type: Boolean, default: false }) modelValue: boolean;
  @Prop({ type: String, default: "" }) title: string;
  @Prop({ type: Array, default: () => [] }) items: SelectorVariantItem[];

  onVisibleChange(value: boolean) {
    this.$emit("update:modelValue", value);
  }
  choose(item: SelectorVariantItem) {
    this.$emit("select", item);
    this.$emit("update:modelValue", false);
  }
}

export default toNative(SelectorVariantDialog);
</script>

<style lang="less">
@import "../less/common.less";

.selector-variant-dialog {
  max-width: calc(100vw - 24px);
  padding: 0;
  border: 1px solid @theme_border;
  border-radius: 14px;
  background: @theme_back;
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.22);
  overflow: hidden;

  .el-dialog__header {
    margin-right: 0;
    padding: 18px 22px 0;
  }
  .el-dialog__headerbtn {
    top: 16px;
    right: 16px;
  }
  .el-dialog__body {
    padding: 14px 22px 22px;
  }
}
.selector-variant-title {
  color: @text_main;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
}
.selector-variant-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: min(56vh, 420px);
  padding-right: 2px;
  overflow-y: auto;
}
.selector-variant-option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid @theme_border;
  border-radius: 10px;
  background: @theme_mainback;
  color: @text_main;
  font-family: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s,
    transform 0.2s;

  &:hover {
    border-color: @theme_main;
    background: @theme_hover;
    transform: translateY(-1px);
  }
  &:focus-visible {
    outline: none;
    border-color: @theme_main;
    box-shadow: 0 0 0 2px @theme_leaf;
  }
}
.selector-variant-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
}
.selector-variant-meta {
  flex-shrink: 0;
  padding: 1px 8px;
  border: 1px solid @theme_border;
  border-radius: 999px;
  background: @theme_back;
  color: @text_halfgrey;
  font-size: 12px;
}
.selector-variant-arrow {
  flex-shrink: 0;
  color: @text_halfgrey;
  font-size: 12px;
}
</style>
