<template>
  <draggable class="block mod-slot-grid" v-model="dragItems" item-key="key" :animation="250" handle=".mod-title">
    <template #item="{ element, index }">
      <ui-col class="list-complete-item" :span="bigScreen ? 12 : 24" :sm="12" :md="12" :lg="6">
        <component
          :is="levelSetting ? 'LeveledModSlot' : 'ModSlot'"
          @level="$emit('level')"
          @change="$emit('change', index)"
          @remove="$emit('remove', index)"
          :mod="element.mod"
          :build="build"
          :polarization="build.polarizations[index]"
        />
      </ui-col>
    </template>
  </draggable>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import draggable from "vuedraggable";
import ModSlot from "@/components/ModSlot.vue";
import LeveledModSlot from "@/components/LeveledModSlot.vue";
import { NormalMod } from "@/warframe/codex";
import { ModBuild } from "@/warframe/modbuild";

interface DragItem {
  mod: NormalMod | null;
  key: string;
}

@Component({ components: { draggable, ModSlot, LeveledModSlot } })
class ModSlotList extends Vue {
  @Prop({ type: Array, default: () => [] }) mods: (NormalMod | null)[];
  @Prop() build: ModBuild;
  @Prop({ type: Boolean, default: false }) levelSetting: boolean;

  get bigScreen(): boolean {
    return this.$store.getters.bigScreen;
  }
  get dragItems(): DragItem[] {
    // mods 初始是 Array(8) 稀疏数组，vuedraggable 的 flatMap 会跳过空洞；
    // 先用 Array.from 转成稠密数组，保证 8 个空槽位也各有一个 item。
    return Array.from(this.mods || [], (mod, index) => ({
      mod,
      key: `${index}:${mod?.key || "empty"}:${mod?.level ?? ""}`,
    }));
  }
  set dragItems(value: DragItem[]) {
    this.$emit(
      "update:mods",
      value.map(v => v.mod)
    );
  }
}

export default toNative(ModSlotList);
</script>

<style lang="less">
.mod-slot-grid {
  display: flex;
  flex-wrap: wrap;
  width: 100%;
}
</style>
