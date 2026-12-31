<template>
  <div class="modular-loadout">
    <ui-alert type="info" :closable="false" show-icon class="modular-loadout-note">
      <template #title>{{ L.note }}</template>
    </ui-alert>

    <ui-card class="enhance-card modular-section-card modular-parts-card" shadow="never">
      <div class="modular-section-head">
        <div class="modular-section-title">{{ L.partsTitle }}</div>
        <span class="modular-gain-rule">{{ L.gainRule }}</span>
      </div>
      <div v-if="kind === 'kitgun'" class="modular-mode-row">
        <div class="modular-mode-label">{{ L.kitgunMode }}</div>
        <ui-radio-group :model-value="kitgunMode" size="small" @update:model-value="switchKitgunMode">
          <ui-radio-button value="primary">{{ L.primary }}</ui-radio-button>
          <ui-radio-button value="secondary">{{ L.secondary }}</ui-radio-button>
        </ui-radio-group>
        <span class="modular-mode-hint">{{ kitgunModeHint }}</span>
      </div>
      <div v-if="kind === 'kitgun'" class="modular-mode-warning">{{ L.modeResetHint }}</div>
      <div class="modular-parts-grid">
        <div v-for="card in partCards" :key="card.kind" class="modular-part-card" @click="openPart(card.kind)">
          <div class="modular-part-role">{{ card.role }}</div>
          <div class="modular-part-name">{{ card.name }}</div>
          <div class="modular-part-desc">{{ card.summary }}</div>
          <div class="modular-part-foot">
            <span>{{ L.clickToChangePart }}</span>
            <span>→</span>
          </div>
        </div>
      </div>
    </ui-card>

    <ui-card class="enhance-card modular-section-card" shadow="never">
      <div class="modular-section-head">
        <div class="modular-section-title">
          {{ L.specialTitle }}
          <ui-tag size="small" round>{{ build.specialArcane ? 1 : 0 }} / 1</ui-tag>
        </div>
        <span class="modular-gain-rule">{{ L.specialSlotHint }}</span>
      </div>
      <div class="modular-arcane-card" :class="{ filled: !!build.specialArcane }" @click="openArcane">
        <template v-if="build.specialArcane">
          <div class="modular-arcane-head">
            <div class="modular-arcane-name">
              {{ arcaneName(build.specialArcane) }}
              <span class="modular-family-badge" :class="build.specialArcane.family">{{ familyLabel(build.specialArcane.family) }}</span>
              <span class="modular-model-badge" :class="build.specialArcane.modeling">{{ modelingLabel(build.specialArcane.modeling) }}</span>
            </div>
            <ui-button size="small" type="danger" text @click.stop="clearArcane">{{ L.remove }}</ui-button>
          </div>
          <div class="modular-arcane-desc">{{ arcaneDesc(build.specialArcane) }}</div>
          <div class="modular-arcane-note">{{ zh ? build.specialArcane.noteZh : build.specialArcane.noteEn }}</div>
          <div class="modular-arcane-actions">
            <span class="modular-arcane-record">{{ L.specialRecord }}</span>
            <ui-button size="small" type="primary" plain @click.stop="openArcane">{{ L.changeArcane }}</ui-button>
          </div>
        </template>
        <template v-else>
          <div class="modular-arcane-empty">
            <div class="modular-slot-plus">+</div>
            <div>{{ L.selectArcane }}</div>
            <div class="modular-slot-number">{{ kind === "kitgun" ? L.familyPaxResidual : L.familyExodia }}</div>
          </div>
        </template>
      </div>
    </ui-card>

    <ui-dialog v-model="dialogVisible" :title="dialogTitle" width="900px" top="5vh" append-to-body class="modular-picker-dialog">
      <div class="modular-dialog-toolbar">
        <ui-input v-model="query" clearable size="small" :placeholder="L.searchPlaceholder" class="modular-search" />
        <ui-button-group size="small">
          <ui-button v-if="dialogKind === 'part'" :type="sortBy === 'gain' ? 'primary' : ''" @click="sortBy = 'gain'">{{ L.sortGain }}</ui-button>
          <ui-button :type="sortBy === 'name' ? 'primary' : ''" @click="sortBy = 'name'">{{ L.sortName }}</ui-button>
        </ui-button-group>
      </div>
      <div class="modular-dialog-tip">{{ dialogKind === "part" ? L.partCompareMeta : L.specialDialogTip }}</div>
      <div v-if="dialogRows.length" class="modular-choice-list">
        <div
          v-for="row in dialogRows"
          :key="row.id"
          class="modular-choice"
          :class="{ active: row.active, disabled: row.disabled }"
          @click="chooseDialogRow(row)"
        >
          <div class="modular-choice-head">
            <div class="modular-choice-title">
              <span class="modular-choice-name">{{ row.name }}</span>
              <span v-if="row.badge" class="modular-family-badge" :class="row.family">{{ row.badge }}</span>
              <span v-if="row.modeling" class="modular-model-badge" :class="row.modeling">{{ modelingLabel(row.modeling) }}</span>
              <ui-tag v-if="row.conditional" size="small" type="warning" effect="plain">{{ L.conditionalTag }}</ui-tag>
              <ui-tag v-if="row.active" size="small" type="success" effect="plain">{{ L.current }}</ui-tag>
            </div>
            <ui-tag v-if="dialogKind === 'part' && row.crossMode" size="small" type="warning" effect="plain">{{ L.modeSwitchTag }}</ui-tag>
            <span v-else-if="dialogKind === 'part'" class="modular-choice-gain" :class="{ zero: Math.abs(row.gain) <= 0.00005, negative: row.gain < -0.00005 }">
              {{ formatGain(row.gain) }}
            </span>
          </div>
          <div class="modular-choice-desc">{{ row.desc }}</div>
          <div v-if="row.meta" class="modular-choice-meta">{{ row.meta }}</div>
          <div v-if="row.source" class="modular-choice-source">{{ L.ruleSource }}: {{ row.source }}</div>
        </div>
      </div>
      <div v-else class="enhance-tip">{{ L.noResult }}</div>
      <template #footer>
        <ui-button v-if="dialogHasCurrent" type="danger" plain @click="removeDialogSlot">{{ L.removeCurrent }}</ui-button>
        <ui-button @click="dialogVisible = false">{{ L.close }}</ui-button>
      </template>
    </ui-dialog>
  </div>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { KitgunModBuild, ZawModBuild, ModularPartKind } from "@/warframe/modularbuild";
import {
  Kitgun,
  KitgunChamber,
  KitgunGrip,
  KitgunGripData,
  KitgunLoader,
  Zaw,
  ZawGrip,
  ZawLinks,
  ZawStrike,
  ModularArcaneData,
  ModularArcaneFamily,
  ModelingStatus,
} from "@/warframe/codex";
import { i18n } from "@/i18n";

type DialogKind = "part" | "arcane";
interface PartCard {
  kind: ModularPartKind;
  role: string;
  name: string;
  summary: string;
}
interface DialogRow {
  id: string;
  name: string;
  desc: string;
  gain: number;
  badge?: string;
  family?: ModularArcaneFamily;
  conditional?: boolean;
  meta?: string;
  active?: boolean;
  disabled?: boolean;
  crossMode?: boolean;
  modeling?: ModelingStatus;
  source?: string;
}

const TEXT = {
  "zh-Hans": {
    note: "部件可随时更换并实时重算，点击部件可查看按收益排序的候选。组合枪的握把决定主武器/副武器，两种形态的 MOD 卡池不同；ZAW 始终为近战。普通武器赋能槽与专属赋能槽同时存在。",
    partsTitle: "组合武器部件 · 实时调整",
    gainRule: "+x% = 相对当前整套配卡换上该部件后的伤害变化",
    kitgunMode: "组装方式",
    primary: "主武器",
    secondary: "副武器",
    primaryHint: "主武器握把：{names}。Catchmoon / Sporelacer → 霰弹枪 MOD，其余 → 步枪 MOD",
    secondaryHint: "副武器握把：{names}。使用副武器（手枪）MOD",
    modeResetHint: "切换主/副武器会清空当前不兼容的 MOD 与普通赋能；使用顶部按钮切换时还会更换默认握把。",
    modeSwitchTag: "切换形态 · 清空 MOD",
    chamberRole: "枪膛 · 决定攻击方式",
    gripRole: "握把 · 决定主/副武器与伤害/射速",
    loaderRole: "填弹器 · 暴击/触发/弹匣/装填",
    strikeRole: "击打部 · 伤害/攻速/暴击/触发",
    zawGripRole: "握柄部 · 单/双手与伤害/攻速",
    linksRole: "环接部 · 伤害/攻速/暴击/触发",
    clickToChangePart: "点击更换",
    pickChamber: "选择枪膛",
    pickGrip: "选择握把",
    pickLoader: "选择填弹器",
    pickStrike: "选择击打部",
    pickZawGrip: "选择握柄部",
    pickLinks: "选择环接部",
    partCompareMeta: "收益以当前整套配卡为基准；当前已选部件为 0%",
    partRuleNote: "部件基础属性按 Warframe Wiki 满级数据；MOD 卡池跟随当前主/副武器形态",
    specialTitle: "专属赋能",
    specialSlotHint: "独立于普通主/副/近战赋能槽",
    selectArcane: "选择专属赋能",
    changeArcane: "更换",
    remove: "移除",
    removeCurrent: "清空当前槽位",
    close: "关闭",
    specialRecord: "不伪造静态收益；按触发条件保留配装记录",
    specialDialogTip: "专属赋能的触发/击杀条件与额外机制暂不计入静态伤害面板，选择后会完整保存到配卡与分享链接。",
    familyPax: "Pax",
    familyResidual: "Residual",
    familyExodia: "Exodia",
    familyPaxResidual: "Pax / Residual",
    modeled: "已建模",
    conditional: "条件触发",
    unmodeled: "仅记录",
    conditionalTag: "条件",
    current: "当前装备",
    searchPlaceholder: "搜索名称或效果…",
    sortGain: "按收益",
    sortName: "按名称",
    noResult: "没有符合条件的选项",
    ruleSource: "规则来源",
  },
  "zh-Hant": {
    note: "部件可隨時更換並即時重算，點擊部件可查看按收益排序的候選。組合槍的握把決定主武器/副武器，兩種形態的 MOD 卡池不同；ZAW 始終為近戰。普通武器賦能槽與專屬賦能槽同時存在。",
    partsTitle: "組合武器部件 · 即時調整",
    gainRule: "+x% = 相對於目前整套配卡換上該部件後的傷害變化",
    kitgunMode: "組裝方式",
    primary: "主武器",
    secondary: "副武器",
    primaryHint: "主武器握把：{names}。Catchmoon / Sporelacer → 霰彈槍 MOD，其餘 → 步槍 MOD",
    secondaryHint: "副武器握把：{names}。使用副武器（手槍）MOD",
    modeResetHint: "切換主/副武器會清空目前不相容的 MOD 與普通賦能；使用頂部按鈕切換時還會更換預設握把。",
    modeSwitchTag: "切換形態 · 清空 MOD",
    chamberRole: "槍膛 · 決定攻擊方式",
    gripRole: "握把 · 決定主/副武器與傷害/射速",
    loaderRole: "填彈器 · 暴擊/觸發/彈匣/裝填",
    strikeRole: "擊打部 · 傷害/攻速/暴擊/觸發",
    zawGripRole: "握柄部 · 單/雙手與傷害/攻速",
    linksRole: "環接部 · 傷害/攻速/暴擊/觸發",
    clickToChangePart: "點擊更換",
    pickChamber: "選擇槍膛",
    pickGrip: "選擇握把",
    pickLoader: "選擇填彈器",
    pickStrike: "選擇擊打部",
    pickZawGrip: "選擇握柄部",
    pickLinks: "選擇環接部",
    partCompareMeta: "收益以目前整套配卡為基準；目前裝備部件為 0%",
    partRuleNote: "部件基礎屬性按 Warframe Wiki 滿級資料；MOD 卡池跟隨目前主/副武器形態",
    specialTitle: "專屬賦能",
    specialSlotHint: "獨立於普通主/副/近戰賦能槽",
    selectArcane: "選擇專屬賦能",
    changeArcane: "更換",
    remove: "移除",
    removeCurrent: "清空目前槽位",
    close: "關閉",
    specialRecord: "不偽造靜態收益；按觸發條件保留配裝記錄",
    specialDialogTip: "專屬賦能的觸發/擊殺條件與額外機制暫不計入靜態傷害面板，選擇後會完整儲存到配卡與分享連結。",
    familyPax: "Pax",
    familyResidual: "Residual",
    familyExodia: "Exodia",
    familyPaxResidual: "Pax / Residual",
    modeled: "已建模",
    conditional: "條件觸發",
    unmodeled: "僅記錄",
    conditionalTag: "條件",
    current: "目前裝備",
    searchPlaceholder: "搜尋名稱或效果…",
    sortGain: "按收益",
    sortName: "按名稱",
    noResult: "沒有符合條件的選項",
    ruleSource: "規則來源",
  },
  en: {
    note: "Parts can be swapped at any time with immediate recalculation; click a part to compare candidates sorted by gain. A Kitgun Grip decides Primary or Secondary, and the two forms use different MOD pools; Zaws are always melee. Regular weapon Arcanes and the dedicated special Arcane slot coexist.",
    partsTitle: "Modular parts · live tuning",
    gainRule: "+x% = damage change versus the current loadout when this part is equipped",
    kitgunMode: "Assembly mode",
    primary: "Primary",
    secondary: "Secondary",
    primaryHint: "Primary Grips: {names}. Catchmoon / Sporelacer → Shotgun MODs; all others → Rifle MODs",
    secondaryHint: "Secondary Grips: {names}. Uses Secondary (pistol) MODs",
    modeResetHint: "Switching Primary/Secondary clears incompatible MODs and regular Arcanes; using the top switch also selects the default Grip.",
    modeSwitchTag: "Switch form · clear MODs",
    chamberRole: "Chamber · attack style",
    gripRole: "Grip · Primary/Secondary, damage & fire rate",
    loaderRole: "Loader · crit, status, magazine & reload",
    strikeRole: "Strike · damage, speed, crit & status",
    zawGripRole: "Grip · one/two-handed, damage & speed",
    linksRole: "Links · damage, speed, crit & status",
    clickToChangePart: "Click to change",
    pickChamber: "Select Chamber",
    pickGrip: "Select Grip",
    pickLoader: "Select Loader",
    pickStrike: "Select Strike",
    pickZawGrip: "Select Grip",
    pickLinks: "Select Links",
    partCompareMeta: "Gain is measured against the current loadout; the equipped part shows 0%",
    partRuleNote: "Base part stats follow the max-rank Warframe Wiki data; the MOD pool follows the current Primary/Secondary form",
    specialTitle: "Dedicated Arcane",
    specialSlotHint: "Separate from the regular Primary/Secondary/Melee Arcane slot",
    selectArcane: "Select dedicated Arcane",
    changeArcane: "Change",
    remove: "Remove",
    removeCurrent: "Clear this slot",
    close: "Close",
    specialRecord: "No invented static gain; kept as a conditional loadout record",
    specialDialogTip:
      "Trigger/kill conditions and extra mechanics of dedicated Arcanes are not part of the static damage panel; the selection is saved in the build and share link.",
    familyPax: "Pax",
    familyResidual: "Residual",
    familyExodia: "Exodia",
    familyPaxResidual: "Pax / Residual",
    modeled: "Modeled",
    conditional: "Conditional",
    unmodeled: "Record only",
    conditionalTag: "Conditional",
    current: "Equipped",
    searchPlaceholder: "Search name or effect…",
    sortGain: "By gain",
    sortName: "By name",
    noResult: "No matching option",
    ruleSource: "Rule source",
  },
};

@Component({ emits: ["change", "mode-change"] })
class ModularWeaponLoadoutPanel extends Vue {
  @Prop() build: KitgunModBuild | ZawModBuild;

  dialogVisible = false;
  dialogKind: DialogKind = "part";
  partKind: ModularPartKind = "chamber";
  query = "";
  sortBy: "gain" | "name" = "gain";
  dialogGainMap: Record<string, number> = {};

  get localeKey() {
    const locale = i18n.locale || "zh-Hans";
    return locale.startsWith("zh-Hant") ? "zh-Hant" : locale.startsWith("zh") ? "zh-Hans" : "en";
  }
  get L(): typeof TEXT.en {
    return TEXT[this.localeKey];
  }
  get zh() {
    return this.localeKey !== "en";
  }
  get weapon() {
    return this.build.weapon;
  }
  get kind(): "kitgun" | "zaw" {
    return this.weapon.isKitgun ? "kitgun" : "zaw";
  }
  get kitgun(): Kitgun {
    return this.weapon as Kitgun;
  }
  get zaw(): Zaw {
    return this.weapon as Zaw;
  }
  get kitgunMode(): "primary" | "secondary" {
    return (this.build as KitgunModBuild).kitgunMode;
  }
  get primaryGripNames() {
    return KitgunGripData.filter(grip => grip.type === "Primary")
      .map(grip => this.partName(grip))
      .join("、");
  }
  get secondaryGripNames() {
    return KitgunGripData.filter(grip => grip.type === "Secondary")
      .map(grip => this.partName(grip))
      .join("、");
  }
  get kitgunModeHint() {
    const template = this.kitgunMode === "primary" ? this.L.primaryHint : this.L.secondaryHint;
    return template.replace("{names}", this.kitgunMode === "primary" ? this.primaryGripNames : this.secondaryGripNames);
  }
  get partCards(): PartCard[] {
    if (this.kind === "kitgun") {
      const kitgun = this.kitgun;
      return [
        {
          kind: "chamber",
          role: this.L.chamberRole,
          name: kitgun.chamber ? this.partName(kitgun.chamber) : this.L.pickChamber,
          summary: kitgun.chamber ? this.partSummary("chamber", kitgun.chamber) : "",
        },
        {
          kind: "grip",
          role: this.L.gripRole,
          name: kitgun.grip ? this.partName(kitgun.grip) : this.L.pickGrip,
          summary: kitgun.grip ? this.partSummary("grip", kitgun.grip) : "",
        },
        {
          kind: "loader",
          role: this.L.loaderRole,
          name: kitgun.loader ? this.partName(kitgun.loader) : this.L.pickLoader,
          summary: kitgun.loader ? this.partSummary("loader", kitgun.loader) : "",
        },
      ];
    }
    const zaw = this.zaw;
    return [
      {
        kind: "strike",
        role: this.L.strikeRole,
        name: zaw.strike ? this.partName(zaw.strike) : this.L.pickStrike,
        summary: zaw.strike ? this.partSummary("strike", zaw.strike) : "",
      },
      {
        kind: "grip",
        role: this.L.zawGripRole,
        name: zaw.grip ? this.partName(zaw.grip) : this.L.pickZawGrip,
        summary: zaw.grip ? this.partSummary("grip", zaw.grip) : "",
      },
      {
        kind: "links",
        role: this.L.linksRole,
        name: zaw.links ? this.partName(zaw.links) : this.L.pickLinks,
        summary: zaw.links ? this.partSummary("links", zaw.links) : "",
      },
    ];
  }

  partName(part: { id: string; name: string }) {
    const key = `messages.${part.id}`;
    return i18n.te(key) ? i18n.t(key) : part.name;
  }
  signed(value: number, digits = 1) {
    return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
  }
  pct(value: number) {
    return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(0)}%`;
  }
  kitgunChamberSummary(part: KitgunChamber) {
    const dmgs = this.kitgunMode === "primary" ? part.pdmgs : part.sdmgs;
    const total = dmgs.reduce((sum, [, value]) => sum + value, 0);
    const types = dmgs.map(([type]) => i18n.t(`elements.${type}`)).join(" + ");
    return `${types} ${total} · ${this.zh ? "暴击" : "Crit"} ${(part.critChance * 100).toFixed(0)}% · ${this.zh ? "触发" : "Status"} ${(part.procChance * 100).toFixed(0)}%`;
  }
  kitgunGripSummary(part: KitgunGrip) {
    if (!this.kitgun.chamber) return "";
    const data = Kitgun.loadGrip(this.kitgun.chamber, part);
    return `${this.zh ? "伤害" : "Damage"} ${this.signed(data.dmgAdd, 0)} · ${this.zh ? "射速" : "Fire rate"} ${+(data.fireRate / 60).toFixed(2)} · ${this.zh ? "MOD" : "MODs"} ${
      data.type === "Shotgun" ? (this.zh ? "霰弹枪" : "Shotgun") : data.type === "Rifle" ? (this.zh ? "步枪" : "Rifle") : this.zh ? "副武器" : "Secondary"
    }`;
  }
  kitgunLoaderSummary(part: KitgunLoader) {
    if (!this.kitgun.chamber) return "";
    const data = Kitgun.loadLoader(this.kitgun.chamber, part);
    return `${this.zh ? "暴伤" : "Crit Dmg"} ${data.critDamage + 2}x · ${this.zh ? "暴击" : "Crit"} ${this.pct(data.critChance)} · ${this.zh ? "触发" : "Status"} ${this.pct(
      data.procChance
    )} · ${this.zh ? "装填" : "Reload"} ${this.signed(data.reload, 1)}s · ${this.zh ? "弹匣" : "Mag"} ${data.magazine}`;
  }
  zawDamage(strike: ZawStrike, grip: ZawGrip, links: ZawLinks) {
    const modify = grip?.twoHand ? strike.twoHand : strike.oneHand;
    return Math.round((224 + strike.dmg + (grip?.dmg || 0) + (links?.dmg || 0)) * modify.dmg);
  }
  zawStrikeSummary(part: ZawStrike) {
    const damage = this.zawDamage(part, this.zaw.grip, this.zaw.links);
    const crit = 10 + part.crit + (this.zaw.links?.crit || 0);
    const status = 10 + part.status + (this.zaw.links?.status || 0);
    return `${this.zh ? "伤害" : "Damage"} ${damage} · ${this.zh ? "暴击" : "Crit"} ${crit}% · ${this.zh ? "触发" : "Status"} ${status}%`;
  }
  zawGripSummary(part: ZawGrip) {
    const damage = this.zawDamage(this.zaw.strike, part, this.zaw.links);
    const speed = (60 + this.zaw.strike.speed + part.speed + (this.zaw.links?.speed || 0)) / 60;
    return `${this.zh ? "伤害" : "Damage"} ${damage} · ${this.zh ? "攻速" : "Speed"} ${speed.toFixed(2)} · ${this.zh ? "姿态" : "Stance"} ${i18n.t(
      `zaw.${part.twoHand ? this.zaw.strike.twoHand.type : this.zaw.strike.oneHand.type}`
    )}`;
  }
  zawLinksSummary(part: ZawLinks) {
    const damage = this.zawDamage(this.zaw.strike, this.zaw.grip, part);
    const speed = (60 + this.zaw.strike.speed + (this.zaw.grip?.speed || 0) + part.speed) / 60;
    const crit = 10 + this.zaw.strike.crit + part.crit;
    const status = 10 + this.zaw.strike.status + part.status;
    return `${this.zh ? "伤害" : "Damage"} ${damage} · ${this.zh ? "攻速" : "Speed"} ${speed.toFixed(2)} · ${this.zh ? "暴击" : "Crit"} ${crit}% · ${
      this.zh ? "触发" : "Status"
    } ${status}%`;
  }
  partSummary(kind: ModularPartKind, part: any) {
    if (kind === "chamber") return this.kitgunChamberSummary(part);
    if (kind === "grip") return this.kind === "kitgun" ? this.kitgunGripSummary(part) : this.zawGripSummary(part);
    if (kind === "loader") return this.kitgunLoaderSummary(part);
    if (kind === "strike") return this.zawStrikeSummary(part);
    return this.zawLinksSummary(part);
  }
  partChoices(kind: ModularPartKind): any[] {
    if (this.kind === "kitgun" && kind === "grip") return KitgunGripData;
    return (this.build as any).partChoices(kind);
  }
  currentPart(kind: ModularPartKind): any {
    if (this.kind === "kitgun") return (this.kitgun as any)[kind];
    if (kind === "strike") return this.zaw.strike;
    if (kind === "grip") return this.zaw.grip;
    return this.zaw.links;
  }
  switchKitgunMode(value: string | number | boolean) {
    const mode = String(value) === "primary" ? "primary" : "secondary";
    if (mode === this.kitgunMode) return;
    (this.build as KitgunModBuild).setKitgunMode(mode);
    this.$emit("mode-change");
  }

  arcaneName(data: ModularArcaneData) {
    return i18n.te(data.nameKey) ? i18n.t(data.nameKey) : data.name;
  }
  arcaneDesc(data: ModularArcaneData) {
    return this.zh ? data.descriptionZh : data.descriptionEn;
  }
  familyLabel(family: ModularArcaneFamily) {
    return family === "pax" ? this.L.familyPax : family === "residual" ? this.L.familyResidual : this.L.familyExodia;
  }
  modelingLabel(status: ModelingStatus) {
    return status === "modeled" ? this.L.modeled : status === "conditional" ? this.L.conditional : this.L.unmodeled;
  }
  formatGain(value: number) {
    const n = +(value * 100).toFixed(1);
    return (n > 0 ? "+" : "") + n + "%";
  }

  get dialogTitle() {
    if (this.dialogKind === "arcane") return this.L.specialTitle;
    const map: Record<ModularPartKind, string> = {
      chamber: this.L.pickChamber,
      grip: this.kind === "kitgun" ? this.L.pickGrip : this.L.pickZawGrip,
      loader: this.L.pickLoader,
      strike: this.L.pickStrike,
      links: this.L.pickLinks,
    };
    return map[this.partKind];
  }
  get dialogRows(): DialogRow[] {
    const q = this.query.trim().toLowerCase();
    let rows: DialogRow[] = [];
    if (this.dialogKind === "part") {
      const current = this.currentPart(this.partKind);
      const currentId = String(current?.index ?? current?.idx ?? "");
      rows = this.partChoices(this.partKind).map(part => {
        const id = String(part.index ?? part.idx);
        const wantedGripType = this.kitgunMode === "primary" ? "Primary" : "Secondary";
        const crossMode = this.dialogKind === "part" && this.kind === "kitgun" && this.partKind === "grip" && part.type !== wantedGripType;
        return {
          id,
          name: this.partName(part),
          desc: this.partSummary(this.partKind, part),
          gain: crossMode ? 0 : (this.dialogGainMap[id] ?? 0),
          active: currentId === id,
          crossMode,
          modeling: "modeled" as ModelingStatus,
          meta: crossMode ? this.L.modeResetHint : this.L.partCompareMeta,
          source: `Warframe Wiki · ${part.name}`,
        };
      });
    } else {
      rows = this.build.specialArcaneChoices.map(data => ({
        id: data.id,
        name: this.arcaneName(data),
        desc: this.arcaneDesc(data),
        gain: 0,
        badge: this.familyLabel(data.family),
        family: data.family,
        conditional: data.modeling === "conditional",
        modeling: data.modeling,
        meta: this.zh ? data.noteZh : data.noteEn,
        active: this.build.specialArcane?.id === data.id,
        source: `Warframe Wiki · ${data.name}`,
      }));
    }
    if (q) rows = rows.filter(row => row.name.toLowerCase().includes(q) || row.desc.toLowerCase().includes(q) || (row.badge || "").toLowerCase().includes(q));
    if (this.sortBy === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
    else {
      rows.sort((a, b) => Number(!!a.crossMode) - Number(!!b.crossMode) || b.gain - a.gain || Number(b.active || false) - Number(a.active || false));
    }
    return rows;
  }
  get dialogHasCurrent() {
    return this.dialogKind === "arcane" && !!this.build.specialArcane;
  }

  refreshBenefits() {
    const map: Record<string, number> = {};
    if (this.dialogKind === "part") {
      for (const part of this.partChoices(this.partKind)) {
        const id = String(part.index ?? part.idx);
        map[id] = (this.build as any).testPart(this.partKind, id);
      }
    }
    this.dialogGainMap = map;
  }
  openPart(kind: ModularPartKind) {
    this.dialogKind = "part";
    this.partKind = kind;
    this.openDialog();
  }
  openArcane() {
    this.dialogKind = "arcane";
    this.openDialog();
  }
  openDialog() {
    this.query = "";
    this.sortBy = this.dialogKind === "part" ? "gain" : "name";
    this.refreshBenefits();
    this.dialogVisible = true;
  }
  chooseDialogRow(row: DialogRow) {
    if (row.disabled) return;
    if (this.dialogKind === "part") {
      this.build.setPart(this.partKind as any, row.id);
      this.dialogVisible = false;
      // 换到另一形态的握把时，同时通知外层页签配置清空 MOD 与普通赋能。
      this.$emit(row.crossMode ? "mode-change" : "change");
      return;
    }
    this.build.setSpecialArcane(row.id);
    this.dialogVisible = false;
    this.$emit("change");
  }
  removeDialogSlot() {
    this.build.setSpecialArcane("");
    this.dialogVisible = false;
    this.$emit("change");
  }
  clearArcane() {
    this.build.setSpecialArcane("");
    this.$emit("change");
  }
}

export default toNative(ModularWeaponLoadoutPanel);
</script>

<style lang="less">
.modular-loadout {
  .modular-loadout-note {
    margin-bottom: 2px;
  }
  .modular-section-card {
    margin-top: 12px;
  }
  .modular-section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .modular-section-title {
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .modular-gain-rule {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
  .modular-parts-card {
    border-color: var(--el-color-primary-light-7);
  }
  .modular-mode-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 6px;
  }
  .modular-mode-label {
    font-size: 12px;
    font-weight: 600;
  }
  .modular-mode-hint {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
  .modular-mode-warning {
    margin-bottom: 8px;
    padding: 5px 8px;
    border-left: 2px solid var(--el-color-warning);
    border-radius: 3px;
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
    font-size: 11px;
    line-height: 1.45;
  }
  .modular-parts-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 9px;
    @media (max-width: 900px) {
      grid-template-columns: 1fr;
    }
  }
  .modular-part-card {
    padding: 11px 12px;
    border: 1px solid var(--el-border-color);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
    cursor: pointer;
    min-width: 0;
    transition:
      border-color 0.2s,
      box-shadow 0.2s,
      transform 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
      transform: translateY(-1px);
      box-shadow: var(--el-box-shadow-light);
    }
  }
  .modular-part-role {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-bottom: 3px;
  }
  .modular-part-name {
    font-size: 15px;
    font-weight: 700;
  }
  .modular-part-desc {
    font-size: 12px;
    line-height: 1.55;
    color: var(--el-text-color-regular);
    margin-top: 5px;
    min-height: 36px;
  }
  .modular-part-foot {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--el-color-primary);
    margin-top: 7px;
  }
  .modular-arcane-card {
    padding: 11px 12px;
    border: 1px solid var(--el-border-color);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
    cursor: pointer;
    min-width: 0;
    transition:
      border-color 0.2s,
      box-shadow 0.2s,
      transform 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
      transform: translateY(-1px);
      box-shadow: var(--el-box-shadow-light);
    }
    &.filled {
      border-color: var(--el-color-primary-light-5);
      background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-bg-color));
    }
  }
  .modular-arcane-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .modular-arcane-name {
    font-weight: 600;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }
  .modular-arcane-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    line-height: 1.5;
    white-space: pre-line;
  }
  .modular-arcane-note {
    margin-top: 5px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    line-height: 1.45;
  }
  .modular-arcane-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 8px;
  }
  .modular-arcane-record {
    font-size: 11px;
    color: var(--el-color-primary);
  }
  .modular-arcane-empty {
    min-height: 86px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }
  .modular-slot-plus {
    font-size: 26px;
    line-height: 1;
    font-weight: 300;
    color: var(--el-color-primary);
  }
  .modular-slot-number {
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }
  .modular-family-badge {
    font-size: 11px;
    line-height: 18px;
    padding: 0 6px;
    border-radius: 9px;
    border: 1px solid currentColor;
    color: var(--el-color-primary);
    white-space: nowrap;
    &.residual {
      color: var(--el-color-warning);
    }
    &.exodia {
      color: #c2664a;
    }
  }
  .modular-model-badge {
    font-size: 10px;
    line-height: 17px;
    padding: 0 5px;
    border-radius: 8px;
    border: 1px solid currentColor;
    white-space: nowrap;
    &.modeled {
      color: var(--el-color-success);
    }
    &.conditional {
      color: var(--el-color-warning);
    }
    &.unmodeled {
      color: var(--el-text-color-secondary);
    }
  }
}

.modular-picker-dialog {
  max-width: calc(100vw - 24px);
  .modular-family-badge {
    font-size: 11px;
    line-height: 18px;
    padding: 0 6px;
    border-radius: 9px;
    border: 1px solid currentColor;
    color: var(--el-color-primary);
    white-space: nowrap;
    &.residual {
      color: var(--el-color-warning);
    }
    &.exodia {
      color: #c2664a;
    }
  }
  .modular-model-badge {
    font-size: 10px;
    line-height: 17px;
    padding: 0 5px;
    border-radius: 8px;
    border: 1px solid currentColor;
    white-space: nowrap;
    &.modeled {
      color: var(--el-color-success);
    }
    &.conditional {
      color: var(--el-color-warning);
    }
    &.unmodeled {
      color: var(--el-text-color-secondary);
    }
  }
  .modular-dialog-toolbar {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .modular-search {
    flex: 1 1 240px;
  }
  .modular-dialog-tip {
    margin: 8px 0 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
  .modular-choice-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-height: 64vh;
    overflow: auto;
    padding-right: 2px;
  }
  .modular-choice {
    flex: 1 1 calc(50% - 8px);
    min-width: 300px;
    padding: 9px 11px;
    border: 1px solid var(--el-border-color);
    border-radius: 7px;
    cursor: pointer;
    box-sizing: border-box;
    background: var(--el-bg-color);
    transition:
      border-color 0.2s,
      background 0.2s;
    &:hover {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
    &.active {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
    &.disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  }
  .modular-choice-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .modular-choice-title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    min-width: 0;
  }
  .modular-choice-name {
    font-weight: 600;
  }
  .modular-choice-gain {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-color-success);
    white-space: nowrap;
    &.zero {
      color: var(--el-text-color-secondary);
    }
    &.negative {
      color: var(--el-color-danger);
    }
  }
  .modular-choice-desc {
    font-size: 12px;
    color: var(--el-text-color-regular);
    line-height: 1.45;
    white-space: pre-line;
  }
  .modular-choice-meta,
  .modular-choice-source {
    margin-top: 4px;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    line-height: 1.4;
  }
}
</style>
