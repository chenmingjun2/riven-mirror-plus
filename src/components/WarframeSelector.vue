<template>
  <div class="warframe-selector">
    <ui-tabs class="warframe-tabs" v-model="classType">
      <ui-tab-pane v-for="tab in tabs" :key="tab.id" :name="tab.id" lazy>
        <template #label
          ><span class="warframe-tablabel">{{ $t(`warframeselector.${tab.name}`) }}</span></template
        >
        <div class="warframe-select">
          <div v-for="wfClass in tab.warframes" class="warframe-item-container" :key="wfClass.id">
            <div class="warframe-item" @click="handleWarframeClick(wfClass)">
              {{ wfClass.name }}
            </div>
          </div>
        </div>
      </ui-tab-pane>
      <ui-tab-pane name="Companion" lazy>
        <template #label
          ><span class="warframe-tablabel">{{ $t(`warframeselector.companion`) }}</span></template
        >
        <div class="warframe-select">
          <div v-for="wfClass in companions" class="warframe-item-container" :key="wfClass.id">
            <div class="warframe-item" @click="handleCompanionClick(wfClass)">
              {{ wfClass.name }}
            </div>
          </div>
        </div>
      </ui-tab-pane>
      <ui-tab-pane name="MOA" lazy>
        <template #label
          ><span class="warframe-tablabel">{{ $t("moa.title") }}</span></template
        >
        <MoaBuilder @finish="newMOA" />
      </ui-tab-pane>
    </ui-tabs>
    <SelectorVariantDialog v-model="variantDialogVisible" :title="variantDialogTitle" :items="variantDialogItems" @select="onVariantSelected" />
  </div>
</template>

<script lang="ts">
import { map } from "lodash-es";
import { Vue, Component, toNative } from "vue-facing-decorator";
import { Warframe, WarframeDataBase } from "@/warframe/codex";
import { CompanionDataBase, Companion } from "@/warframe/companionbuild";
import MoaBuilder from "@/components/MoaBuilder.vue";
import SelectorVariantDialog from "@/components/SelectorVariantDialog.vue";
import { Moa } from "@/warframe/codex/moa";

declare interface WarframeSelectorTab {
  id: string;
  name: string;
  warframes: Warframe[];
}

const AllTabs = {
  All: "all",
  DPS: "dps", // 输出
  Tactics: "tactics", // 战术
  Tank: "tank", // 坦克
  Support: "support", // 辅助
  Control: "control", // 控制
  Archwing: "archwing", // ARCHWING
  // Companion: "companion", // 同伴
};

@Component({ components: { MoaBuilder, SelectorVariantDialog } })
class WarframeSelector extends Vue {
  // classType = "All";
  get classType() {
    let val = location.hash && location.hash.split("#")[1].trim();
    return val in AllTabs || ["Companion", "MOA"].includes(val) ? val : "All";
  }
  set classType(value) {
    location.hash = value;
  }
  tabs: WarframeSelectorTab[] = [];
  companions: Companion[] = [];
  variantDialogVisible = false;
  variantDialogTitle = "";
  variantDialogItems: { id: string; label: string; meta?: string }[] = [];
  variantDialogMode: "warframe" | "companion" = "warframe";

  beforeMount() {
    this.tabs = map(AllTabs, (name, id) => ({ id, name, warframes: WarframeDataBase[id] }));
    this.companions = CompanionDataBase.All;
  }
  openVariantPicker(title: string, items: { id: string; label: string; meta?: string }[], mode: "warframe" | "companion") {
    this.variantDialogTitle = title;
    this.variantDialogItems = items;
    this.variantDialogMode = mode;
    this.variantDialogVisible = true;
  }
  handleWarframeClick(wfClass: any) {
    const warframes = wfClass.warframes || [];
    if (warframes.length > 1) {
      this.openVariantPicker(
        wfClass.name,
        warframes.map((warframe: any) => ({ id: warframe.id, label: warframe.name })),
        "warframe"
      );
    } else {
      this.handleClick(wfClass.id);
    }
  }
  handleCompanionClick(wfClass: any) {
    const companions = wfClass.companions || [];
    if (companions.length > 1) {
      this.openVariantPicker(
        wfClass.name,
        companions.map((companion: any) => ({ id: companion.id, label: companion.name })),
        "companion"
      );
    } else {
      this.handleClickCompanion(wfClass.id);
    }
  }
  onVariantSelected(item: { id: string }) {
    if (this.variantDialogMode === "companion") this.handleCommandCompanion(item.id);
    else this.handleCommand(item.id);
  }
  handleCommand(id: string) {
    this.variantDialogVisible = false;
    this.$router.push({ name: "WarframeEditor", params: { id: id.replace(/ /g, "_") } });
  }
  handleCommandCompanion(id: string) {
    this.variantDialogVisible = false;
    this.$router.push({ name: "CompanionEditor", params: { id: id.replace(/ /g, "_") } });
  }
  handleClick(id: string) {
    let warframes = WarframeDataBase.getWarframeByClassName(id);
    if (warframes.length === 0) {
      this.$message.error(this.$t("warframeselector.notfound") as string);
    } else if (warframes.length === 1) {
      this.handleCommand(id);
    }
  }
  handleClickCompanion(id: string) {
    let warframes = CompanionDataBase.getCompanionByClassName(id);
    if (warframes.length === 0) {
      this.$message.error(this.$t("warframeselector.notfound") as string);
    } else if (warframes.length === 1) {
      this.handleCommandCompanion(id);
    }
  }
  newMOA(moa: Moa) {
    console.log("newMOA->", moa.url);
    this.$router.push({ name: "CompanionEditor", params: { id: moa.url } });
  }
}

export default toNative(WarframeSelector);
</script>

<style>
.warframe-item-container {
  margin: 4px;
  display: inline-block;
}
.warframe-tablabel {
  font-size: 16px;
  padding: 0 8px;
}
.warframe-item {
  display: inline-block;
  margin: 4px;
  padding: 8px 20px;
  border: 1px solid #ccc;
  background: #fefefe;
  cursor: pointer;
  user-select: none;
  box-sizing: content-box;
  transition: 0.3s;
}
.warframe-item:hover {
  background: var(--theme_main);
  color: white;
  box-shadow: 0 0 0 4px #a8c7ff80;
  border-color: transparent;
}
</style>
