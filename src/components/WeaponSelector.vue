<template>
  <div class="weapon-selector">
    <ui-tabs class="weapon-tabs" v-model="modType">
      <ui-tab-pane v-for="tab in tabs" :key="tab.id" :name="tab.id" lazy>
        <template #label
          ><span class="weapon-tablabel">{{ $t(`weaponselector.${tab.name}`) }}</span></template
        >
        <div class="weapon-select">
          <template v-for="group in tab.groups" :key="group.id">
            <div class="weapon-group-header">{{ $t(group.labelKey) }}</div>
            <div class="weapon-item-container" v-for="weapon in group.weapons" :key="weapon.name">
              <div class="weapon-item" @click="handleWeaponClick(weapon)">{{ weapon.locName }}</div>
            </div>
          </template>
        </div>
      </ui-tab-pane>
      <ui-tab-pane name="MODULAR" lazy>
        <template #label
          ><span class="weapon-tablabel">{{ $t("weaponselector.modular") }}</span></template
        >
        <ModularWeaponBuilder @finish="newMODULAR"> </ModularWeaponBuilder>
      </ui-tab-pane>
      <ui-tab-pane name="AMP" lazy>
        <template #label
          ><span class="weapon-tablabel">{{ $t("amp.title") }}</span></template
        >
        <AmpBuilder @finish="newAMP"> </AmpBuilder>
      </ui-tab-pane>
    </ui-tabs>
    <SelectorVariantDialog v-model="variantDialogVisible" :title="variantDialogTitle" :items="variantDialogItems" @select="onVariantSelected" />
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import ModularWeaponBuilder from "@/components/ModularWeaponBuilder.vue";
import AmpBuilder from "@/components/AmpBuilder.vue";
import SelectorVariantDialog from "@/components/SelectorVariantDialog.vue";
import { Amp, Weapon, WeaponDatabase, WeaponGroup, WeaponTabKind, getWeaponTabWeapons, groupWeaponsByType } from "@/warframe/codex";

declare interface WeaponSelectorTab {
  id: string;
  name: string;
  groups: WeaponGroup[];
}

const AllTabs = {
  Primary: "primary",
  Secondary: "secondary",
  Melee: "melee",
  Archwing: "archwing",
  COMPANION_WEAPON: "companionWeapon",
  MODULAR: "MODULAR",
  AMP: "AMP",
  KITGUN: "MODULAR",
  ZAW: "MODULAR",
};

@Component({ components: { ModularWeaponBuilder, AmpBuilder, SelectorVariantDialog } })
class WeaponSelector extends Vue {
  currentTab = "Primary";
  get modType() {
    return this.currentTab;
  }
  set modType(value) {
    const next = this.normalizeTab(value);
    this.currentTab = next;
    if (this.hashTab() !== next) location.hash = next;
  }
  /** 兼容旧的 #KITGUN / #ZAW 入口，统一落到新的组合武器页签。 */
  normalizeTab(val: string) {
    // 旧的步枪/霰弹枪入口合并到“主武器”页签，内部再按类型分组。
    if (val === "Rifle" || val === "Shotgun") return "Primary";
    if (val === "KITGUN" || val === "ZAW") return "MODULAR";
    return val in AllTabs ? val : "Primary";
  }
  hashTab() {
    return location.hash && location.hash.split("#")[1].trim();
  }
  onHashChange() {
    this.currentTab = this.normalizeTab(this.hashTab());
  }
  tabs: WeaponSelectorTab[] = [];
  variantDialogVisible = false;
  variantDialogTitle = "";
  variantDialogItems: { id: string; label: string; meta?: string }[] = [];
  beforeMount() {
    // location.hash 不是响应式数据，必须自己同步，否则页签点击后界面不会刷新
    this.currentTab = this.normalizeTab(this.hashTab());
    window.addEventListener("hashchange", this.onHashChange);
    const tabKinds: { id: string; name: string; kind: WeaponTabKind }[] = [
      { id: "Primary", name: "primary", kind: "primary" },
      { id: "Secondary", name: "secondary", kind: "secondary" },
      { id: "Melee", name: "melee", kind: "melee" },
      { id: "Archwing", name: "archwing", kind: "archwing" },
      { id: "COMPANION_WEAPON", name: "companionWeapon", kind: "companion" },
    ];
    this.tabs = tabKinds.map(({ id, name, kind }) => ({
      id,
      name,
      groups: groupWeaponsByType(kind, getWeaponTabWeapons(kind, WeaponDatabase.protos)),
    }));
  }
  activated() {
    this.currentTab = this.normalizeTab(this.hashTab());
  }
  beforeDestroy() {
    window.removeEventListener("hashchange", this.onHashChange);
  }
  handleWeaponClick(weapon: Weapon) {
    if (weapon.variants.length > 1) {
      this.variantDialogTitle = weapon.locName;
      this.variantDialogItems = weapon.variants.map(variant => ({
        id: variant.name,
        label: variant.displayName,
      }));
      this.variantDialogVisible = true;
    } else {
      this.handleClick(weapon.name);
    }
  }
  onVariantSelected(item: { id: string }) {
    this.handleCommand(item.id);
  }
  handleCommand(id: string) {
    this.variantDialogVisible = false;
    this.$router.push({ name: "BuildEditor", params: { id: id.replace(/ /g, "_") } });
  }
  handleClick(id: string) {
    let weapon = WeaponDatabase.getWeaponByName(id);
    weapon.variants;
    let weapons = weapon.variants;
    if (weapons.length === 0) {
      this.$message.error(this.$t("weaponselector.notfound") as string);
    } else if (weapons.length === 1) {
      this.handleCommand(id);
    }
  }
  newMODULAR(weapon: Weapon) {
    console.log("newMODULAR->", weapon.url);
    this.$router.push({ name: "BuildEditor", params: { id: weapon.url } });
  }
  newAMP(amp: Amp) {
    console.log("newAMP->", amp.url);
    this.$router.push({ name: "BuildEditor", params: { id: amp.url } });
  }
}

export default toNative(WeaponSelector);
</script>

<style lang="less">
@import "../less/common.less";

.weapon-item-container {
  margin: 4px;
  display: inline-block;
}
.weapon-tablabel {
  font-size: 1.1rem;
}
.weapon-item {
  display: inline-block;
  margin: 4px;
  padding: 8px 20px;
  border: 1px solid #ccc;
  background: #fefefe;
  cursor: pointer;
  user-select: none;
  box-sizing: content-box;
  transition: 0.3s;
  &:hover {
    background: var(--theme_main);
    color: white;
    box-shadow: 0 0 0 4px #a8c7ff80;
    border-color: transparent;
  }
}

.weapon-group-header {
  font-size: 1.15em;
  font-weight: 600;
  line-height: 1.4;
  margin: 14px 12px 2px;
  color: @theme_main;
}
</style>
