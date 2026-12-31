<template>
  <ui-form-item :label="$t('ability.props.'+keyName)" :required="required">
    <template v-if="typeof bind[keyName] !== 'undefined'">
      <div class="common-item-body">
        <slot></slot>
      </div>
      <ui-button type="danger" @click="delete bind[keyName]"><DeleteOutlined /></ui-button>
    </template>
    <ui-button v-else type="primary" @click="bind[keyName] = defaultValue"><EditOutlined />新增属性</ui-button>
  </ui-form-item>
</template>
<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import AbilityPropValueEditor from "@/components/vse/AbilityPropValueEditor.vue";

@Component({ components: { AbilityPropValueEditor } })
class CommonItem extends Vue  {
  @Prop() bind
  @Prop() keyName: string;
  @Prop() defaultValue: any;
  @Prop({ type: Boolean }) required: boolean;
}

export default toNative(CommonItem);
</script>
<style lang="less" scoped>
.common-item-body {
  display: inline-block;
  margin-right: 8px;
}
</style>
