<template>
  <div class="weapon-selector">
    <el-tabs class="weapon-tabs" v-model="modType">
      <el-tab-pane v-for="tab in tabs" :key="tab.id" :name="tab.id" lazy>
        <template #label
          ><span class="weapon-tablabel">{{ $t(`weaponselector.${tab.name}`) }}</span></template
        >
        <div class="weapon-select">
          <template v-for="(weapon, index) in tab.weapons" :key="weapon.name">
            <div class="weapon-group-header" v-if="weapon.supportsRiven && (!tab.weapons[index - 1] || !tab.weapons[index - 1].supportsRiven || tab.weapons[index - 1].star != weapon.star)">
              {{ weapon.starText }}
            </div>
            <div class="weapon-item-container">
              <div class="weapon-item" @click="handleWeaponClick(weapon)">{{ weapon.locName }} <template v-if="weapon.supportsRiven">{{ weapon.disposition }}</template></div>
            </div>
          </template>
        </div>
      </el-tab-pane>
      <el-tab-pane name="MODULAR" lazy>
        <template #label
          ><span class="weapon-tablabel">{{ $t("weaponselector.modular") }}</span></template
        >
        <ModularWeaponBuilder @finish="newMODULAR"> </ModularWeaponBuilder>
      </el-tab-pane>
      <el-tab-pane name="AMP" lazy>
        <template #label
          ><span class="weapon-tablabel">{{ $t("amp.title") }}</span></template
        >
        <AmpBuilder @finish="newAMP"> </AmpBuilder>
      </el-tab-pane>
    </el-tabs>
    <SelectorVariantDialog v-model="variantDialogVisible" :title="variantDialogTitle" :items="variantDialogItems" @select="onVariantSelected" />
  </div>
</template>

<script lang="ts">
import { map } from "lodash-es";
import { Vue, Component, toNative } from "vue-facing-decorator";
import ModularWeaponBuilder from "@/components/ModularWeaponBuilder.vue";
import AmpBuilder from "@/components/AmpBuilder.vue";
import SelectorVariantDialog from "@/components/SelectorVariantDialog.vue";
import { ModTypeTable, Amp, Weapon, WeaponDatabase } from "@/warframe/codex";

declare interface WeaponSelectorTab {
  id: string;
  name: string;
  weapons: Weapon[];
}

const AllTabs = Object.assign({}, ModTypeTable, {
  COMPANION_WEAPON: "companionWeapon",
  MODULAR: "MODULAR",
  AMP: "AMP",
  KITGUN: "MODULAR",
  ZAW: "MODULAR",
});

@Component({ components: { ModularWeaponBuilder, AmpBuilder, SelectorVariantDialog } })
class WeaponSelector extends Vue {
  // modType = "Rifle";
  get modType() {
    let val = location.hash && location.hash.split("#")[1].trim();
    // 兼容旧的 #KITGUN / #ZAW 入口，统一落到新的组合武器页签。
    if (val === "KITGUN" || val === "ZAW") return "MODULAR";
    return val in AllTabs ? val : "Rifle";
  }
  set modType(value) {
    location.hash = value;
  }
  tabs: WeaponSelectorTab[] = [];
  variantDialogVisible = false;
  variantDialogTitle = "";
  variantDialogItems: { id: string; label: string; meta?: string }[] = [];
  beforeMount() {
    this.tabs = map(ModTypeTable, ({ name, include }, id) => ({
      id,
      name,
      // 筛选
      weapons: WeaponDatabase.getProtosByMultiTags(include)
        .filter(v => v.modes) // 给ZAW KITGUN加个链接
        .sort((a, b) => b.disposition - a.disposition),
    }));
    this.tabs.push({
      id: "COMPANION_WEAPON",
      name: "companionWeapon",
      weapons: WeaponDatabase.weapons.filter(weapon => weapon.isCompanionWeapon && weapon.modes).sort((a, b) => b.disposition - a.disposition),
    });
  }
  handleWeaponClick(weapon: Weapon) {
    if (weapon.variants.length > 1) {
      this.variantDialogTitle = weapon.locName;
      this.variantDialogItems = weapon.variants.map(variant => ({
        id: variant.name,
        label: variant.displayName,
        meta: variant.supportsRiven ? String(variant.disposition) : "",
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
    background: #6199ff;
    color: white;
    box-shadow: 0 0 0 4px #a8c7ff80;
    border-color: transparent;
  }
}

.weapon-group-header {
  font-size: 1.6em;
  margin: 0 12px;
  color: @theme_main;
}
</style>
