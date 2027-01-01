<template>
  <div
    class="mod-slot"
    :class="[mod && mod.rarity, { active: !mod }]"
    :title="mod?.set ? `${mod.setLabel} · ${mod.setEffectLabel}` : undefined"
    tabindex="0"
    role="button"
    @click="$emit('change')"
    @keydown.enter.self="$emit('change')"
    @keydown.space.self.prevent="$emit('change')"
  >
    <template v-if="mod">
      <div class="mod-title">
        <div class="mod-polarity" :class="costClass"><WfIcon :type="mod.polarity"/>{{cost}}</div>
        {{mod.name}}
      </div>
      <div class="mod-detail" @click.stop="$emit('remove')">
        <div class="mod-stat">
          <div class="mod-prop" v-for="prop in mod.vProps" :key="prop.id">{{prop.fullName}}</div>
          <div class="mod-sum" v-if="modValue">{{modValue}}% {{$t("build.total")}}</div>
        </div>
        <div class="mod-action">
          <button type="button" class="mod-slot-remove">
            <CloseOutlined />
          </button>
        </div>
      </div>
    </template>
    <template v-else>
      <WfIcon v-if="polarization" class="icon-plus-btn" :type="polarization"/>
      <PlusOutlined class="icon-plus-btn" v-else />
    </template>
  </div>
</template>
<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { NormalMod } from "@/warframe/codex";
import { ModBuild } from "@/warframe/modbuild";
import "@/less/modslot.less";

@Component
class ModSlot extends Vue  {
  @Prop() mod: NormalMod;
  @Prop() build: ModBuild;
  @Prop() polarization: string;

  get modValue() {
    if (!this.build.modValue) return "";
    let mval = this.build.modValue(this.mod.id) * 100;
    if (!Number.isFinite(mval) || Math.abs(mval) <= 1e-6) return "";
    let n = +mval.toFixed(1);
    return n < 0 ? n.toString() : "+" + n;
  }

  get cost() {
    if (this.mod) return this.mod.calcCost(this.polarization);
    return 0;
  }

  get costClass() {
    return { np: this.mod.polarity === this.polarization, wp: this.polarization && this.mod.polarity !== this.polarization };
  }
}

export default toNative(ModSlot);
</script>
