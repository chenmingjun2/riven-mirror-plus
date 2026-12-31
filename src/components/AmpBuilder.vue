<template>
  <div class="modularbuilder amp">
    <div v-if="!entered" class="amp-kind-picker">
      <div class="parthead">{{ L.chooseTitle }}</div>
      <div class="amp-kind-grid">
        <button v-for="kind in ampKinds" :key="kind.id" type="button" class="amp-kind-card" :class="kind.id" @click="chooseKind(kind.id)">
          <span class="amp-kind-emblem">{{ kind.glyph }}</span>
          <span class="amp-kind-name">{{ kind.name }}</span>
          <span class="amp-kind-sub">{{ kind.subtitle }}</span>
          <span class="amp-kind-desc">{{ kind.description }}</span>
          <span class="amp-kind-enter">{{ kind.id === "custom" ? L.customEnter : L.presetEnter }} →</span>
        </button>
      </div>
    </div>
    <template v-else>
    <div class="amp-builder-back">
      <ui-button link type="primary" @click="entered = false">← {{ L.back }}</ui-button>
    </div>
    <!-- 棱镜 -->
    <div class="parthead">{{ $t("amp.selectPrism") }}</div>
    <div class="partlist">
          <div class="part-box" v-for="item in prismList" :key="item.index">
        <ui-radio class="part" :model-value="prismValue as any" @update:model-value="prismValue = $event as number" :value="item.index" border>
          <div class="snapshot">
            <img :src="`/img/${item.id}.m.png`" :alt="item.id" height="100%" />
          </div>
          <div class="name">{{ $t(`messages.${item.id}`) }}</div>
          <div class="type">{{ $t(`amp.type.${item.id}`) }}</div>
        </ui-radio>
      </div>
    </div>
    <!-- 支架 -->
    <div class="parthead">{{ $t("amp.selectScaffold") }}</div>
    <div class="partlist">
          <div class="part-box" v-for="item in scaffoldList" :key="item.index">
        <ui-radio class="part" :model-value="scaffoldValue as any" @update:model-value="scaffoldValue = $event as number" :value="item.index" border>
          <div class="snapshot">
            <img :src="`/img/${item.id}.m.png`" :alt="item.id" height="100%" />
          </div>
          <div class="name">{{ $t(`messages.${item.id}`) }}</div>
          <div class="type">{{ $t(`amp.type.${item.id}`) }}</div>
        </ui-radio>
      </div>
    </div>
    <!-- 曲柄 -->
    <div class="parthead">{{ $t("amp.selectBrace") }}</div>
    <div class="partlist">
      <div class="part-box" v-for="item in braceList" :key="item.index">
        <ui-radio class="part" :model-value="braceValue as any" @update:model-value="braceValue = $event as number" :value="item.index" border>
          <div class="snapshot">
            <img :src="`/img/${item.id}.m.png`" :alt="item.id" height="100%" />
          </div>
          <div class="name">{{ $t(`messages.${item.id}`) }}</div>
          <div class="prop">
            <span v-if="item.critChance">{{ item.critChance >= 0 ? "+" : "" }}{{ (item.critChance * 100).toFixed() }}% {{ $t(`modular.critChance`) }}</span>
            <span v-if="item.procChance">{{ item.procChance >= 0 ? "+" : "" }}{{ (item.procChance * 100).toFixed() }}% {{ $t(`modular.status`) }}</span>
            <span v-if="item.energyBonus">{{ item.energyBonus >= 0 ? "+" : "" }}{{ item.energyBonus }} {{ zh ? "能量上限" : "Energy Capacity" }}</span>
            <span v-if="item.chargeDelay">{{ item.chargeDelay >= 0 ? "+" : "" }}{{ item.chargeDelay }}s {{ zh ? "充能延迟" : "Charge Delay" }}</span>
            <span v-if="item.chargeRate">{{ item.chargeRate >= 0 ? "+" : "" }}{{ item.chargeRate }} {{ zh ? "点/秒 充能速率" : "Charge Rate/s" }}</span>
          </div>
        </ui-radio>
      </div>
    </div>
    <!-- 部件 -->
    <div class="parts">
      <div class="part" v-if="finished">{{ $t("amp.buildName") }}: {{ amp.buildName }}</div>
      <!--
   -->
      <div class="part" v-if="prism">{{ $t("amp.prism") }}: {{ $t(`messages.${prism.id}`) }}</div>
      <!--
   -->
      <div class="part" v-if="scaffold">{{ $t("amp.scaffold") }}: {{ $t(`messages.${scaffold.id}`) }}</div>
      <!--
   -->
      <div class="part" v-if="brace">{{ $t("amp.brace") }}: {{ $t(`messages.${brace.id}`) }}</div>
    </div>
    <!-- 预览 -->
    <div class="preview" v-for="(m, mi) in amp.modes" :key="mi" v-if="prism || scaffold">
      <div class="part"><strong>{{ m.locName }}</strong></div>
      <div class="prop" v-for="dmg in m.damage" :key="dmg[0]">
        <WfIcon :type="dmg[0].toLowerCase()" /> {{ $t(`elements.${dmg[0]}`) }}: {{ dmg[1] }}
      </div>
      <!--
   -->
      <div class="prop">{{ $t("modular.fireRate") }}: {{ +(m.fireRate / 60).toFixed(3) }}</div>
      <!--
   -->
      <div class="prop">{{ $t("modular.critDamage") }}: {{ m.critMul }}x</div>
      <!--
   -->
      <div class="prop">{{ $t("modular.critChance") }}: {{ (m.critChance * 100).toFixed() }}%</div>
      <!--
   -->
      <div class="prop">{{ $t("modular.status") }}: {{ (m.procChance * 100).toFixed() }}%</div>
      <!--
   -->
      <div class="prop">{{ zh ? "能量上限" : "Energy Capacity" }}: {{ amp.magazine }}</div>
      <!--
   -->
      <div class="prop" v-if="amp.chargeRate != null">{{ zh ? "充能速率" : "Charge Rate" }}: {{ amp.chargeRate }} /s</div>
      <!--
   -->
      <div class="prop" v-if="amp.chargeDelay != null">{{ zh ? "充能延迟" : "Charge Delay" }}: {{ amp.chargeDelay }}s</div>
      <!--
   -->
      <div class="prop" v-if="m.range">{{ $t("modular.rangeLimit") }}: {{ m.range }}m</div>
    </div>
    <ui-button class="stepctl" :disabled="!finished" @click="finish">{{ $t("modular.finish") }}</ui-button>
    </template>
  </div>
</template>
<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { AmpPrismData, AmpScaffoldData, AmpBraceData, AmpPrism, AmpScaffold, AmpBrace, Amp } from "@/warframe/codex";
import "@/less/modular.less";
import { i18n } from "@/i18n";

@Component({ emits: ["finish"] })
class AmpBuilder extends Vue {
  entered = false;
  get zh() {
    return (i18n.locale || "zh-Hans").startsWith("zh");
  }
  get L() {
    return this.zh
      ? {
          chooseTitle: "选择增幅器",
          back: "返回增幅器类型",
          customEnter: "开始组装",
          presetEnter: "查看配卡",
        }
      : {
          chooseTitle: "Choose an Amp",
          back: "Back to Amp types",
          customEnter: "Start building",
          presetEnter: "Open loadout",
        };
  }
  get ampKinds() {
    return this.zh
      ? [
          { id: "mote", glyph: "微", name: "微尘增幅器", subtitle: "夜羽的初始增幅器", description: "固定部件，无需组装。持续虚空射线，没有状态触发。" },
          { id: "custom", glyph: "自", name: "自制增幅器", subtitle: "自由组合部件", description: "选择棱镜、支架与曲柄，支持实时替换部件并比较收益。" },
          { id: "sirocco", glyph: "赤", name: "赤风", subtitle: "漂泊者的增幅器", description: "手枪式射击，拥有普通射击与充能后的超载射击模式。" },
        ]
      : [
          { id: "mote", glyph: "M", name: "Mote Amp", subtitle: "The Quills' starter Amp", description: "Fixed parts with no assembly. Continuous Void beam and no status chance." },
          { id: "custom", glyph: "C", name: "Custom Amp", subtitle: "Combine your own parts", description: "Choose Prism, Scaffold and Brace, compare part gains and tune the build live." },
          { id: "sirocco", glyph: "S", name: "Sirocco", subtitle: "The Drifter's Amp", description: "Semi-auto Void shots with a normal mode and a charged Overcharged Shot mode." },
        ];
  }
  chooseKind(id: string) {
    if (id === "custom") {
      this.entered = true;
      return;
    }
    this.$emit("finish", new Amp(id === "mote" ? "AMP-MOTE" : "AMP-SIROCCO"));
  }
  get prismList() {
    return AmpPrismData;
  }
  get scaffoldList() {
    return AmpScaffoldData;
  }
  get braceList() {
    return AmpBraceData;
  }
  prism: AmpPrism = null;
  scaffold: AmpScaffold = null;
  brace: AmpBrace = null;
  get prismValue() {
    return this.prism?.index ?? null;
  }
  set prismValue(value: number) {
    this.prism = value == null ? null : AmpPrismData.find(item => item.index === value) || null;
  }
  get scaffoldValue() {
    return this.scaffold?.index ?? null;
  }
  set scaffoldValue(value: number) {
    this.scaffold = value == null ? null : AmpScaffoldData.find(item => item.index === value) || null;
  }
  get braceValue() {
    return this.brace?.index ?? null;
  }
  set braceValue(value: number) {
    this.brace = value == null ? null : AmpBraceData.find(item => item.index === value) || null;
  }

  get amp() {
    return new Amp(this.prism, this.scaffold, this.brace);
  }
  get finished() {
    return !!this.prism && !!this.scaffold && !!this.brace;
  }
  finish() {
    this.$emit("finish", this.amp);
  }
}

export default toNative(AmpBuilder);
</script>

<style lang="less">
.modularbuilder.amp {
  .amp-kind-picker {
    width: 100%;
  }
  .amp-kind-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 14px;
    padding: 4px 0 12px;
  }
  .amp-kind-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    min-height: 190px;
    padding: 20px;
    border: 1px solid var(--el-border-color);
    border-radius: 10px;
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    text-align: left;
    cursor: pointer;
    font: inherit;
    transition:
      border-color 0.2s,
      box-shadow 0.2s,
      transform 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
      transform: translateY(-2px);
      box-shadow: var(--el-box-shadow-light);
      .amp-kind-enter { color: var(--el-color-primary); }
    }
    &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
  }
  .amp-kind-emblem {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font-size: 20px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, #7c8db5, #4c5f8f);
  }
  .amp-kind-card.custom .amp-kind-emblem { background: linear-gradient(135deg, #4c9cff, #315bd8); }
  .amp-kind-card.sirocco .amp-kind-emblem { background: linear-gradient(135deg, #ef6a5c, #a53e68); }
  .amp-kind-name { font-size: 18px; font-weight: 700; }
  .amp-kind-sub { font-size: 12px; color: var(--el-color-primary); }
  .amp-kind-desc { flex: 1; font-size: 12px; line-height: 1.6; color: var(--el-text-color-secondary); }
  .amp-kind-enter { font-size: 12px; font-weight: 600; color: var(--el-text-color-secondary); }
  .amp-builder-back { margin-bottom: 4px; }
}
</style>
