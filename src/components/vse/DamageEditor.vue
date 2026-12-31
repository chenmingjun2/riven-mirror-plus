<template>
  <div class="damage-editor">
    <div class="damage-item" :key="index" v-for="(dmg, index) in dmgs">
      <ui-select class="damage-type" v-model="dmgs[index][0]" placeholder="请选择">
        <ui-option
          :key="DT_TYPE" v-for="DT_TYPE in DT_TYPES"
          :label="$t(`elements.${DT_TYPE}`)"
          :value="DT_TYPE">
          <WfIcon :type="DT_TYPE.toLowerCase()" />
          <span>{{ $t(`elements.${DT_TYPE}`) }}</span>
        </ui-option>
      </ui-select>
      <AbilityPropValueEditor v-model="dmgs[index][1]" />
      <ui-button type="danger" circle @click="dmgs.splice(index, 1)"><DeleteOutlined /></ui-button>
    </div>
    <div class="new-damage-item">
      <ui-button type="primary" @click="addnewdamage"><PlusOutlined />添加新伤害类型</ui-button>
    </div>
  </div>
</template>
<script lang="ts">
import { Vue, Component, Model, toNative } from "vue-facing-decorator";
import { AbilityPropValue } from "@/warframe/codex";
import AbilityPropValueEditor from "@/components/vse/AbilityPropValueEditor.vue";

@Component({ components: { AbilityPropValueEditor } })
class DamageEditor extends Vue  {
  @Model() dmgs: [string, AbilityPropValue][]
  get DT_TYPES() {
    return ["Physical", "Impact", "Puncture", "Slash", "Cold", "Electricity", "Heat", "Toxin", "Blast", "Corrosive", "Gas", "Magnetic", "Radiation", "Viral", "True", "Void",]
  }
  addnewdamage() {
    this.dmgs.push(["Physical", { value: 0 }])
  }
}

export default toNative(DamageEditor);
</script>

<style lang="less" scoped>
.damage-item {
  display: inline-block;
  margin-bottom: 8px;
  margin-right: 12px;
  .damage-type,
  .ability-prop-value-editor {
    margin-right: 8px;
  }
}
.new-damage-item {
  display: inline-block;
}
</style>

