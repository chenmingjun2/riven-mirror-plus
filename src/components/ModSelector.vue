<template>
  <div class="mod-selector">
    <div class="mod-selector-context">
      <div class="mod-selector-target">
        <span class="mod-selector-target-name">{{ targetName }}</span>
        <span v-if="slotLabel" class="mod-selector-context-sep">·</span>
        <span v-if="slotLabel">{{ slotLabel }}</span>
        <span v-if="capacityRemaining != null" class="mod-selector-context-sep">·</span>
        <span v-if="capacityRemaining != null" class="mod-selector-capacity">
          {{ $t("modselector.capacityLeft", [capacityRemaining]) }}
        </span>
      </div>
      <ui-button v-if="rivenAvailable && mode === 'riven'" size="small" type="primary" plain @click="toggleRiven">
        {{ $t("modselector.backToMods") }}
      </ui-button>
    </div>

    <div v-show="mode === 'browse'" class="mod-selector-browse">
      <div class="mod-selector-toolbar">
        <ui-input
          ref="searchInput"
          v-model="searchQuery"
          class="mod-selector-search"
          size="small"
          clearable
          :placeholder="$t('modselector.searchPlaceholder')"
          @keydown="onSearchKeydown"
        >
          <template #prefix><SearchOutlined /></template>
        </ui-input>

        <a-dropdown v-if="fastOptions.length" trigger="click" class="el-dropdown">
          <a-button size="small" class="mod-selector-presets">
            {{ $t("modselector.presets") }}
            <DownOutlined class="mod-selector-presets-arrow" />
          </a-button>
          <template #overlay>
            <a-menu class="mod-selector-preset-menu" @click="handleClick($event.key)">
              <a-menu-item v-for="preset in fastOptions" :key="preset.id">
                {{ $t(`modselector.fast.${preset.name}`) }}
              </a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>

        <ui-select v-model="sortBy" class="mod-selector-sort" size="small" :placeholder="$t('modselector.sort')">
          <ui-option v-for="option in sortOptions" :key="option.value" :label="option.label" :value="option.value" />
        </ui-select>

        <ui-popover placement="bottom-end" :width="292" trigger="click" popper-class="mod-selector-filter-popper">
          <template #reference>
            <ui-button size="small" :type="advancedFilterCount ? 'primary' : 'default'" plain>
              <SettingOutlined />
              {{ $t("modselector.filters") }}
              <span v-if="advancedFilterCount" class="mod-selector-filter-count">{{ advancedFilterCount }}</span>
            </ui-button>
          </template>
          <div class="mod-selector-filter-panel">
            <div class="mod-selector-filter-row">
              <span>{{ $t("modselector.polarity") }}</span>
              <ui-select v-model="polarityFilter" size="small">
                <ui-option value="all" :label="$t('modselector.allOption')" />
                <ui-option v-for="p in polarityOptions" :key="p" :value="p" :label="polarityLabel(p)" />
              </ui-select>
            </div>
            <div class="mod-selector-filter-row">
              <span>{{ $t("modselector.rarity") }}</span>
              <ui-select v-model="rarityFilter" size="small">
                <ui-option value="all" :label="$t('modselector.allOption')" />
                <ui-option v-for="r in rarityOptions" :key="r" :value="r" :label="rarityLabel(r)" />
              </ui-select>
            </div>
            <div class="mod-selector-filter-row">
              <span>{{ $t("modselector.series") }}</span>
              <ui-select v-model="seriesFilter" size="small">
                <ui-option value="all" :label="$t('modselector.allOption')" />
                <ui-option v-for="s in seriesOptions" :key="s" :value="s" :label="seriesLabel(s)" />
              </ui-select>
            </div>
            <ui-checkbox v-if="supportsGain" v-model="onlyPositive" class="mod-selector-filter-check">
              {{ $t("modselector.onlyPositive") }}
            </ui-checkbox>
            <ui-checkbox v-model="onlyFits" class="mod-selector-filter-check">
              {{ $t("modselector.onlyFit") }}
            </ui-checkbox>
          </div>
        </ui-popover>
      </div>

      <div class="mod-selector-tags" role="tablist">
        <button
          v-for="tag in visibleTags"
          :key="tag"
          type="button"
          class="mod-selector-tag"
          :class="{ 'is-active': currentTag === tag }"
          role="tab"
          :aria-selected="currentTag === tag"
          @click="currentTag = tag"
        >
          <span>{{ tagLabel(tag) }}</span>
          <span class="mod-selector-tag-count">{{ tagCounts[tag] || 0 }}</span>
        </button>
      </div>

      <div class="mod-selector-status">
        <span>{{ $t("modselector.resultCount", [resultCount]) }}</span>
        <span v-if="searchQuery.trim()" class="mod-selector-status-query">
          {{ $t("modselector.searchActive", [searchQuery.trim()]) }}
        </span>
        <span v-if="advancedFilterCount">{{ $t("modselector.activeFilterCount", [advancedFilterCount]) }}</span>
        <ui-button v-if="hasActiveFilters" link type="primary" size="small" @click="clearFilters">
          {{ $t("modselector.clearFilters") }}
        </ui-button>
      </div>

      <div class="mod-selector-main">
        <div class="mod-selector-results">
          <div
            v-if="rivenAvailable || filteredMods.length || filteredSavedRivens.length"
            ref="resultsList"
            class="mod-selector-list"
            role="listbox"
            :aria-label="$t('build.selectMod')"
          >
            <button
              v-if="rivenAvailable && currentTag === 'riven'"
              type="button"
              class="mod-selector-add-riven-card"
              @click="createNewRiven"
            >
              <PlusOutlined />
              <span>{{ $t("modselector.addRiven") }}</span>
            </button>
            <div
              v-for="item in filteredSavedRivens"
              :key="item.id"
              class="mod-pick-card x mod-selector-pinned-card"
              :class="{ 'is-installed': item.riven.qrCode === currentRivenQrCode }"
              role="button"
              tabindex="0"
              @click="newRiven(item.code)"
              @keydown.enter.self.prevent="newRiven(item.code)"
              @keydown.space.self.prevent="newRiven(item.code)"
            >
              <div class="mod-pick-title-row">
                <span class="mod-pick-name">{{ item.riven.fullLocName }}</span>
                <span
                  v-if="supportsGain && item.riven.qrCode !== currentRivenQrCode && item.gain != null"
                  class="mod-pick-gain"
                  :class="gainClass(item)"
                >
                  {{ formatGain(item) }}
                </span>
              </div>
              <div class="mod-pick-summary" :title="item.statsText">{{ item.statsText }}</div>
              <div class="mod-pick-meta">
                <span class="mod-pick-stat"><WfIcon :type="item.riven.polarity || 'r'" />10</span>
                <span class="mod-pick-rarity">{{ rarityLabel("x") }}</span>
                <span v-if="item.riven.qrCode === currentRivenQrCode" class="mod-pick-badge is-installed">{{ $t("modselector.current") }}</span>
                <span class="mod-selector-riven-card-actions">
                  <button type="button" class="mod-selector-riven-card-action" @click.stop="editSavedRiven(item)">{{ $t("library.edit") }}</button>
                  <button type="button" class="mod-selector-riven-card-action is-danger" @click.stop="removeSavedRiven(item)">{{ $t("library.delete") }}</button>
                </span>
              </div>
            </div>
            <button
              v-for="(meta, index) in visibleMods"
              :key="meta.key"
              type="button"
              class="mod-pick-card"
              :class="[meta.rarity, { 'is-active': activeMeta && activeMeta.key === meta.key, 'is-installed': meta.installed }]"
              role="option"
              tabindex="-1"
              :aria-selected="!!activeMeta && activeMeta.key === meta.key"
              :data-mod-index="index"
              @mouseenter="setActive(meta)"
              @focus="setActive(meta)"
              @click="selectMod(meta)"
            >
              <div class="mod-pick-title-row">
                <WfIcon v-if="meta.mod.elemType" class="mod-pick-element" :type="meta.mod.elemType.toLowerCase()" />
                <span class="mod-pick-name">{{ meta.name }}</span>
                <span v-if="supportsGain && !meta.installed" class="mod-pick-gain" :class="gainClass(meta)">
                  {{ formatGain(meta) }}
                </span>
              </div>
              <div class="mod-pick-summary">{{ meta.cardSummary }}</div>
              <div class="mod-pick-meta">
                <span class="mod-pick-stat"><WfIcon :type="meta.polarity" />{{ meta.cost }}</span>
                <span class="mod-pick-rarity">{{ rarityLabel(meta.rarity) }}</span>
                <span v-if="meta.setLabel" class="mod-pick-badge is-set">{{ meta.setLabel }}</span>
                <span v-if="meta.installed" class="mod-pick-badge is-installed">{{ $t("modselector.current") }}</span>
              </div>
            </button>
            <div v-if="remainingCount > 0" class="mod-selector-more">
              <ui-button link type="primary" size="small" @click="showMore">
                {{ $t("modselector.showMore", [remainingCount]) }}
              </ui-button>
            </div>
          </div>
          <ui-empty v-else :image-size="72" :description="$t('modselector.empty')">
            <div class="mod-selector-empty-hint">{{ $t("modselector.emptyHint") }}</div>
            <ui-button v-if="hasActiveFilters" size="small" @click="clearFilters">{{ $t("modselector.clearFilters") }}</ui-button>
          </ui-empty>
        </div>

        <aside v-if="activeMeta" class="mod-selector-detail">
          <div class="mod-selector-detail-head">
            <div class="mod-selector-detail-title">
              <WfIcon v-if="activeMeta.mod.elemType" class="mod-selector-detail-element" :type="activeMeta.mod.elemType.toLowerCase()" />
              <span>{{ activeMeta.name }}</span>
            </div>
            <div class="mod-selector-detail-sub">
              <span class="mod-selector-detail-stat"><WfIcon :type="activeMeta.polarity" />{{ activeMeta.cost }}</span>
              <span>{{ rarityLabel(activeMeta.rarity) }}</span>
            </div>
          </div>
          <div v-if="activeMeta.installed" class="mod-selector-detail-current">{{ $t("modselector.current") }}</div>
          <div v-if="supportsGain && !activeMeta.installed" class="mod-selector-detail-gain" :class="gainClass(activeMeta)">
            {{ $t("modselector.gain") }} {{ formatGain(activeMeta) }}
          </div>
          <div v-if="activeMeta.propLines.length" class="mod-selector-detail-props">
            <div v-for="(line, index) in activeMeta.propLines" :key="index">{{ line }}</div>
          </div>
          <div v-if="activeMeta.setLabel" class="mod-selector-detail-section mod-selector-set">
            <div class="mod-selector-detail-label">
              {{ activeMeta.setLabel }}
              <span class="mod-selector-set-count">{{ activeSetCount(activeMeta) }}/{{ activeMeta.setSize }}</span>
            </div>
            <div class="mod-selector-detail-desc">{{ activeMeta.setEffect }}</div>
          </div>
          <div v-if="activeMeta.desc" class="mod-selector-detail-section">
            <div class="mod-selector-detail-label">{{ $t("modselector.description") }}</div>
            <div class="mod-selector-detail-desc">{{ activeMeta.desc }}</div>
          </div>
          <div class="mod-selector-detail-section">
            <div class="mod-selector-detail-label">{{ $t("modselector.capacityCost", [activeMeta.cost]) }}</div>
            <div v-if="activeMeta.remaining != null" class="mod-selector-detail-capacity">
              {{ $t("modselector.remainingAfter", [activeMeta.remaining]) }}
            </div>
          </div>
        </aside>
      </div>

      <div class="mod-selector-foot">{{ $t("modselector.keyboardHint") }}</div>
    </div>

    <div v-if="rivenAvailable && rivenEditorReady" v-show="mode === 'riven'" class="mod-selector-riven">
      <div v-if="recentRivens.length" class="mod-selector-riven-section">
        <div class="mod-selector-riven-head">{{ $t("modselector.recentRivens") }}</div>
        <div class="mod-selector-riven-history">
          <button v-for="(hiRiven, index) in recentRivens" :key="index" type="button" class="mod-selector-riven-item" @click="newRiven(hiRiven.qrCodeBase64)">
            {{ hiRiven.fullLocName }}
          </button>
        </div>
      </div>
      <div class="mod-selector-riven-label">{{ editingRiven ? $t("modselector.editRiven") : $t("modselector.createRiven") }}</div>
      <RivenEditor
        :key="rivenEditorKey"
        class="mod-selector-riven-editor"
        v-model="editorRivenCode"
        :weapon="!isVirtual && isWeaponBuild"
        :initial-riven="editingRiven"
      ></RivenEditor>
      <div class="mod-selector-riven-actions">
        <RivenLibrarySave :code="editorRivenCode" :record-id="editingSavedRivenId" @saved="onRivenSaved" />
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { camelCase, compact, map } from "lodash-es";
import { markRaw } from "vue";
import { Vue, Component, Watch, Prop, toNative } from "vue-facing-decorator";
import RivenEditor from "@/components/RivenEditor.vue";
import RivenLibrarySave from "@/components/RivenLibrarySave.vue";
import { i18n } from "@/i18n";
import enMessages from "@/i18n/lang/en.json";
import pinyin from "@/search/pinyin";
import { NormalMod, NormalModDatabase, NormalModSetDatabase, VirtualMeleeMods, Codex, AcolyteModsList } from "@/warframe/codex";
import { RivenMod } from "@/warframe/rivenmod";
import { CommonBuild } from "@/warframe/commonbuild";
import { deleteRiven, listRivens } from "@/service/library";

type ModSort = "gain" | "name" | "cost" | "polarity" | "rarity";

interface SavedRivenItem {
  id: string;
  riven: RivenMod;
  code: string;
  statsText: string;
  gain?: number | null;
  mod: NormalMod;
  meta: ModStaticMeta;
}

interface ModStaticMeta {
  key: string;
  name: string;
  cardSummary: string;
  desc: string;
  propLines: string[];
  propShortLines: string[];
  tags: string[];
  series: string[];
  searchText: string;
  pinyinTokens: string[];
  rarity: string;
  polarity: string;
  cost: number;
  setId: string;
  setLabel: string;
  setSize: number;
  setEffect: string;
}

interface ModMeta extends ModStaticMeta {
  mod: NormalMod;
  gain: number | null;
  fit: boolean | null;
  remaining: number | null;
  installed: boolean;
}

interface CapacityState {
  fits: boolean | null;
  remaining: number | null;
}

// 首屏只渲染较小的分页，避免打开选择器时一次性创建数百个 DOM 节点；
// 列表底部仍有「显示更多」，也支持搜索/筛选快速定位。
const PAGE_SIZE = 24;
const SORT_OPTION_IDS: ModSort[] = ["gain", "name", "cost", "polarity", "rarity"];
const POLARITY_OPTIONS = ["r", "-", "d", "=", "w"];
const RARITY_OPTIONS = ["n", "c", "r", "g", "l", "x"];
const SERIES_OPTIONS = ["prime", "galvanized", "umbral", "sacrificial", "archon", "amalgam"];

const WEAPON_TAGS = ["all", "stance", "baseDamage", "multishot", "crit", "status", "element", "fireRate", "reload", "range", "other"];
const WARFRAME_TAGS = ["all", "strength", "duration", "efficiency", "abilityRange", "survival", "mobility", "other"];
const COMPANION_TAGS = ["all", "survival", "utility", "other"];
const ARCHWING_TAGS = ["all", "ability", "survival", "other"];
const EXILUS_TAGS = ["all", "strength", "abilityRange", "duration", "survival", "mobility", "other"];
const AURA_TAGS = ["all", "common", "other"];

const WEAPON_ELEMENT_IDS = [
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "A",
  "ecd",
  "erd",
  "emg",
  "evr",
  "egs",
  "ebl",
  "etau",
  "evd",
  "eed",
  "efd",
  "etd",
  "eid",
  "d",
  "p4",
  "p5",
  "p6",
  "p7",
  "b4",
  "b5",
  "b6",
  "b7",
  "b8",
  "b9",
  "bA",
  "bM",
  "bR",
  "e4",
  "e5",
  "e6",
  "e7",
];
const WEAPON_MULTISHOT_IDS = ["S", "iS"];
const WEAPON_CRIT_IDS = ["0", "1", "E", "i0", "i1", "cda", "bldr", "cd"];
const WEAPON_STATUS_IDS = ["2", "3", "i2", "i3", "sccm", "ccws", "ga"];
const WEAPON_FIRE_RATE_IDS = ["R", "J", "bsk", "iR"];
const WEAPON_RELOAD_IDS = ["F", "L", "bL", "iF", "iL", "M", "lal"];
const WEAPON_RANGE_IDS = ["T", "V", "P", "brad", "fs"];
const WEAPON_BASE_DAMAGE_IDS = ["D", "K", "iD", "iK"];

const ELEMENT_FAMILIES: { [key: string]: string[] } = {
  heat: ["4", "efd", "p4", "b4", "e4"],
  cold: ["5", "p5", "b5", "e5"],
  toxin: ["6", "etd", "p6", "b6", "e6"],
  electricity: ["7", "eed", "p7", "b7", "e7"],
};
const ELEMENT_COMBINATIONS: { id: string; families: string[] }[] = [
  { id: "ecd", families: ["toxin", "electricity"] },
  { id: "evr", families: ["cold", "toxin"] },
  { id: "erd", families: ["heat", "electricity"] },
  { id: "emg", families: ["cold", "electricity"] },
  { id: "egs", families: ["heat", "toxin"] },
  { id: "ebl", families: ["heat", "cold"] },
];

const WARFRAME_ABILITY_IDS = ["t", "u", "x", "g", "rgd", "ovr"];
const WARFRAME_STRENGTH_IDS = ["t", "as", "ec", "tt", "ovs"];
const WARFRAME_DURATION_IDS = ["u"];
const WARFRAME_EFFICIENCY_IDS = ["x"];
const WARFRAME_RANGE_IDS = ["g", "rgd", "ovr"];
const WARFRAME_MOBILITY_IDS = ["f", "c", "v", "l", "i", "esp", "dgs", "at", "fl"];
const WARFRAME_SURVIVAL_IDS = [
  "h",
  "s",
  "a",
  "k",
  "y",
  "res",
  "ab",
  "z",
  "hc",
  "ea",
  "fsr",
  "psr",
  "phr",
  "ivb",
  "ivc",
  "tr",
  "rr",
  "cr",
  "fr",
  "ir",
  "pr",
  "drk",
  "cc",
];
const AURA_COMMON_KEYS = ["G0", "G3", "G4", "G5", "GG", "GJ", "GN", "GO"];

const TAG_SEARCH_ALIASES: { [key: string]: string } = {
  all: "全部 all",
  stance: "姿势 架势 姿态 posture stance",
  baseDamage: "基伤 基础伤害 伤害 base damage serration",
  multishot: "多重 多重射击 multishot split chamber",
  crit: "暴击 暴击率 暴率 暴伤 暴击伤害 双暴 critical crit cc cd",
  status: "触发 触发几率 状态 proc status",
  element: "元素 属性伤害 火伤 冰伤 毒伤 电伤 element elemental heat cold toxin electricity corrosive viral radiation magnetic gas blast",
  fireRate: "射速 攻速 攻击速度 fire rate attack speed",
  reload: "装填 装填速度 换弹 弹匣 reload magazine",
  range: "范围 射程 弹道 投射物 穿透 range projectile punch through",
  strength: "强度 技能强度 技能威力 ability strength",
  duration: "持续 持续时间 duration",
  efficiency: "效率 技能效率 耗蓝 ability efficiency",
  abilityRange: "范围 技能范围 ability range",
  survival: "生存 生命 护盾 护甲 抗击倒 survival survivability health shield armor",
  mobility: "移速 移动速度 跑酷 冲刺 施法速度 mobility sprint parkour cast speed",
  utility: "功能 辅助 utility",
  common: "常用 common",
  ability: "技能 ability",
  other: "其他 other",
};

const EN_PROP_SHORT: { [key: string]: string } = (enMessages as any)?.prop?.shortName || {};
const metaCache = new Map<string, ModStaticMeta>();
const collatorCache = new Map<string, Intl.Collator>();

function getCollator() {
  const locale = i18n.locale || "en";
  if (!collatorCache.has(locale)) {
    collatorCache.set(locale, new Intl.Collator(locale, { numeric: true, sensitivity: "base" }));
  }
  return collatorCache.get(locale);
}

function tagLabel(tag: string) {
  return String(i18n.t(`modselector.tag.${tag}`));
}

function polarityLabel(polarity: string) {
  return String(i18n.t(`modselector.polarityValues.${polarity}`));
}

function rarityLabel(rarity: string) {
  return String(i18n.t(`modselector.rarityValues.${rarity}`));
}

function seriesLabel(series: string) {
  return String(i18n.t(`modselector.seriesValues.${series}`));
}

function hasAny(ids: Set<string>, candidates: string[]) {
  return candidates.some(id => ids.has(id));
}

function classifyTags(mod: NormalMod, selectorType: string) {
  const ids = new Set(mod.props.map(prop => prop[0]));
  const tags: string[] = [];

  switch (selectorType) {
    case "Weapon":
      if (mod.stance) tags.push("stance");
      if (hasAny(ids, WEAPON_BASE_DAMAGE_IDS)) tags.push("baseDamage");
      if (hasAny(ids, WEAPON_MULTISHOT_IDS)) tags.push("multishot");
      if (hasAny(ids, WEAPON_CRIT_IDS)) tags.push("crit");
      if (hasAny(ids, WEAPON_STATUS_IDS)) tags.push("status");
      if (hasAny(ids, WEAPON_ELEMENT_IDS)) tags.push("element");
      if (hasAny(ids, WEAPON_FIRE_RATE_IDS)) tags.push("fireRate");
      if (hasAny(ids, WEAPON_RELOAD_IDS)) tags.push("reload");
      if (hasAny(ids, WEAPON_RANGE_IDS)) tags.push("range");
      break;
    case "Aura":
      tags.push(AURA_COMMON_KEYS.includes(mod.key) ? "common" : "other");
      return ["all", ...tags];
    case "Companion": {
      const survival = hasAny(ids, WARFRAME_SURVIVAL_IDS);
      const utility = [...ids].some(id => !WARFRAME_SURVIVAL_IDS.includes(id));
      if (survival) tags.push("survival");
      if (utility) tags.push("utility");
      break;
    }
    case "Archwing":
      if (hasAny(ids, WARFRAME_ABILITY_IDS)) tags.push("ability");
      if (hasAny(ids, WARFRAME_SURVIVAL_IDS)) tags.push("survival");
      break;
    case "Exilus":
      if (hasAny(ids, WARFRAME_STRENGTH_IDS)) tags.push("strength");
      if (hasAny(ids, WARFRAME_RANGE_IDS)) tags.push("abilityRange");
      if (hasAny(ids, WARFRAME_DURATION_IDS)) tags.push("duration");
      if (hasAny(ids, WARFRAME_SURVIVAL_IDS)) tags.push("survival");
      if (hasAny(ids, WARFRAME_MOBILITY_IDS)) tags.push("mobility");
      break;
    default:
      if (hasAny(ids, WARFRAME_STRENGTH_IDS)) tags.push("strength");
      if (hasAny(ids, WARFRAME_DURATION_IDS)) tags.push("duration");
      if (hasAny(ids, WARFRAME_EFFICIENCY_IDS)) tags.push("efficiency");
      if (hasAny(ids, WARFRAME_RANGE_IDS)) tags.push("abilityRange");
      if (hasAny(ids, WARFRAME_SURVIVAL_IDS)) tags.push("survival");
      if (hasAny(ids, WARFRAME_MOBILITY_IDS)) tags.push("mobility");
      break;
  }

  if (!tags.length) tags.push("other");
  return ["all", ...tags];
}

function classifySeries(mod: NormalMod) {
  const id = mod.id || "";
  const series: string[] = [];
  if (/^(Primed|Prime)\b/i.test(id) || /\bPrime\b/i.test(id)) series.push("prime");
  if (/^Galvanized\b/i.test(id)) series.push("galvanized");
  if (/^Umbral\b/i.test(id)) series.push("umbral");
  if (/^Sacrificial\b/i.test(id)) series.push("sacrificial");
  if (/^Archon\b/i.test(id)) series.push("archon");
  if (/^Amalgam\b/i.test(id)) series.push("amalgam");
  return series;
}

const setI18nKey = (setId: string) => (setId ? camelCase(setId.replace(/ Set$/, "")) : "");

function setDisplayLabel(setId: string) {
  if (!setId) return "";
  const key = `modselector.setLabels.${setI18nKey(setId)}`;
  if (i18n.te(key)) return String(i18n.t(key));
  return NormalModSetDatabase[setId]?.name || setId;
}

function setEffectText(setId: string, effect: string) {
  if (!setId) return effect || "";
  const key = `modselector.setEffects.${setI18nKey(setId)}`;
  if (i18n.te(key)) return String(i18n.t(key));
  return effect || "";
}

function getStaticMeta(mod: NormalMod, selectorType: string): ModStaticMeta {
  const locale = i18n.locale || "en";
  const cacheKey = `${selectorType}|${locale}|${mod.key}|${mod.id}|${mod.level}|${mod.name}`;
  const cached = metaCache.get(cacheKey);
  if (cached) return cached;

  const vProps = mod.vProps;
  const propLines = vProps.map(prop => prop.fullName);
  const propShortLines = vProps.map(prop => prop.shortName);
  const tags = classifyTags(mod, selectorType);
  const series = classifySeries(mod);
  const setInfo = mod.set ? NormalModSetDatabase[mod.set] : null;
  const setLabel = setDisplayLabel(mod.set);
  const setEffect = setEffectText(mod.set, setInfo?.effectPlain || setInfo?.effect || "");
  const rawDesc = mod.desc || "";
  const desc = rawDesc.startsWith("moddesc.") ? "" : rawDesc;
  const parts: string[] = [mod.name, mod.id, mod.type, desc, ...propLines, ...propShortLines];
  const pinyinTokens = new Set<string>();

  for (const tag of tags) {
    parts.push(tagLabel(tag), TAG_SEARCH_ALIASES[tag] || "");
    pinyinTokens.add(pinyin.getCamelChars(tagLabel(tag)));
    for (const alias of (TAG_SEARCH_ALIASES[tag] || "").split(/\s+/)) {
      if (alias) pinyinTokens.add(pinyin.getCamelChars(alias));
    }
  }
  for (const item of series) parts.push(seriesLabel(item));
  if (setLabel) parts.push(setLabel, setEffect);
  parts.push(polarityLabel(mod.polarity), rarityLabel(mod.rarity));

  for (const prop of vProps) {
    parts.push(EN_PROP_SHORT[prop.id] || "");
    pinyinTokens.add(pinyin.getCamelChars(prop.shortName || ""));
  }

  const ids = new Set(mod.props.map(prop => prop[0]));
  for (const combination of ELEMENT_COMBINATIONS) {
    if (combination.families.some(family => hasAny(ids, ELEMENT_FAMILIES[family]))) {
      parts.push(String(i18n.t(`prop.shortName.${combination.id}`)), EN_PROP_SHORT[combination.id] || "");
    }
  }
  pinyinTokens.add(pinyin.getCamelChars(mod.name || ""));

  const searchText = parts.filter(Boolean).join(" ").toLowerCase();
  const cardSummary = propShortLines.length ? propShortLines.slice(0, 2).join(" · ") : desc;
  const meta: ModStaticMeta = {
    key: `${mod.key}|${mod.id}|${mod.level}`,
    name: mod.name,
    cardSummary: cardSummary || mod.id,
    desc,
    propLines,
    propShortLines,
    tags,
    series,
    searchText,
    pinyinTokens: [...pinyinTokens].map(token => token.toLowerCase()).filter(Boolean),
    rarity: mod.rarity,
    polarity: mod.polarity,
    cost: mod.cost,
    setId: mod.set || "",
    setLabel,
    setSize: setInfo?.size || 0,
    setEffect,
  };
  metaCache.set(cacheKey, meta);
  return meta;
}

function roundCapacity(value: number) {
  return Math.round(value * 100) / 100;
}

@Component({ components: { RivenEditor, RivenLibrarySave } })
class ModSelector extends Vue {
  @Prop({ type: String, default: "Warframe" }) type: "Warframe" | "Aura" | "Exilus" | "Companion" | "Weapon" | "Archwing";
  @Prop() build: CommonBuild;
  /** 当前点击的 MOD 槽内容；若为裂罅则进入修改模式 */
  @Prop({ default: null }) selectedMod: NormalMod;
  @Prop({ type: Number, default: null }) slotIndex: number;

  mode: "browse" | "riven" = "browse";
  searchQuery = "";
  currentTag = "all";
  sortBy: ModSort = "gain";
  polarityFilter = "all";
  rarityFilter = "all";
  seriesFilter = "all";
  onlyPositive = false;
  onlyFits = false;
  visibleLimit = PAGE_SIZE;
  activeKey: string = null;
  metaList: ModMeta[] = [];
  gainVersion = 0;
  forceReload = false;
  /** 裂罅编辑器体积较大，只在首次进入裂罅页签时挂载，避免浏览普通 MOD 时也创建整棵隐藏表单。 */
  rivenEditorReady = false;
  editorRivenCode = "";
  editingRiven: RivenMod = null;
  editingSavedRivenId = "";
  rivenEditorKey = 0;
  savedRivens: SavedRivenItem[] = [];
  private _savedRivenToken = 0;
  private _savedRivensWeapon = "";

  get modHistoty(): RivenMod[] {
    return this.$store.getters.modHistoty;
  }
  get dialogTitle() {
    if (this.mode === "riven") {
      return String(this.$t(this.editingRiven ? "library.editRiven" : "modselector.addRiven"));
    }
    return String(this.$t("build.selectMod"));
  }
  notifyDialogTitle() {
    this.$emit("dialog-title", this.dialogTitle);
  }
  get recentRivens(): RivenMod[] {
    const savedCodes = new Set(this.savedRivens.map(item => item.riven.qrCode));
    return this.modHistoty.filter(riven => !savedCodes.has(riven.qrCode));
  }
  get sortedSavedRivens(): SavedRivenItem[] {
    return [...this.savedRivens].sort((a, b) => {
      const aValid = a.gain != null && Number.isFinite(a.gain);
      const bValid = b.gain != null && Number.isFinite(b.gain);
      if (aValid && bValid && a.gain !== b.gain) return b.gain - a.gain;
      if (aValid !== bValid) return aValid ? -1 : 1;
      return 0;
    });
  }
  get currentRivenQrCode() {
    const mod = this.selectedMod;
    return mod && mod.key === "01" && mod.riven ? mod.riven : "";
  }
  get isWeaponBuild() {
    return this.build["weapon"];
  }

  get isCompanion() {
    return this.build.tags.includes("Companion");
  }
  get isExalted() {
    return this.build["weapon"].isExalted;
  }
  get isVirtual() {
    return this.build["weapon"].isVirtual;
  }

  /** MOD快速选择 */
  fastSelect = {
    Rifle: {
      baseDmg: ["Serration", "Split Chamber", "Heavy Caliber"],
      crit: ["Point Strike", "Vital Sense"],
      aimCrit: ["Argon Scope", "Bladed Rounds"],
      sliverCorrosive: ["Stormbringer", "Infected Clip"],
      silverRadiation: ["Stormbringer", "Hellfire"],
      silverViral: ["Primed Cryo Rounds", "Infected Clip"],
      goldCorrosive: ["High Voltage", "Malignant Force"],
      goldViral: ["Rime Rounds", "Malignant Force"],
      gas: ["Thermite Rounds", "Malignant Force", "Infected Clip"],
      allStatus: ["High Voltage", "Malignant Force", "Thermite Rounds", "Rime Rounds"],
      allElem: ["Primed Cryo Rounds", "Hellfire", "Stormbringer", "Infected Clip"],
    },
    Shotgun: {
      baseDmg: ["Primed Point Blank", "Hell's Chamber"],
      crit: ["Primed Ravage", "Blunderbuss"],
      aimCrit: ["Laser Sight", "Shrapnel Shot"],
      sliverCorrosive: ["Primed Charged Shell", "Contagious Spread"],
      silverRadiation: ["Primed Charged Shell", "Incendiary Coat"],
      silverViral: ["Chilling Grasp", "Contagious Spread"],
      goldCorrosive: ["Shell Shock", "Toxic Barrage"],
      goldViral: ["Frigid Blast", "Toxic Barrage"],
      gas: ["Scattering Inferno", "Toxic Barrage", "Contagious Spread"],
      allStatus: ["Shell Shock", "Toxic Barrage", "Scattering Inferno", "Frigid Blast"],
      allElem: ["Primed Charged Shell", "Contagious Spread", "Incendiary Coat", "Chilling Grasp"],
    },
    Secondary: {
      baseDmg: ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent"],
      crit: ["Primed Pistol Gambit", "Primed Target Cracker"],
      aimCrit: ["Hydraulic Crosshairs", "Sharpened Bullets"],
      sliverCorrosive: ["Convulsion", "Pathogen Rounds"],
      silverRadiation: ["Convulsion", "Primed Heated Charge"],
      silverViral: ["Deep Freeze", "Pathogen Rounds"],
      goldCorrosive: ["Jolt", "Pistol Pestilence"],
      goldViral: ["Frostbite", "Pistol Pestilence"],
      gas: ["Scorch", "Pistol Pestilence", "Pathogen Rounds"],
      allStatus: ["Jolt", "Pistol Pestilence", "Scorch", "Frostbite"],
      allElem: ["Primed Heated Charge", "Deep Freeze", "Convulsion", "Pathogen Rounds"],
    },
    Melee: {
      baseDmgRange: ["Primed Pressure Point", "Primed Reach"],
      condiRange: ["Condition Overload", "Primed Reach"],
      crit: ["Blood Rush", "Organ Shatter"],
      heavyCrit: ["Sacrificial Steel", "Amalgam Organ Shatter"],
      slideCrit: ["Maiming Strike", "Blood Rush", "Organ Shatter"],
      sliverCorrosive: ["Shocking Touch", "Primed Fever Strike"],
      silverRadiation: ["Shocking Touch", "Molten Impact"],
      silverViral: ["North Wind", "Primed Fever Strike"],
      goldCorrosive: ["Voltaic Strike", "Virulent Scourge"],
      goldViral: ["Vicious Frost", "Virulent Scourge"],
      gas: ["Volcanic Edge", "Virulent Scourge", "Primed Fever Strike"],
      allStatus: ["Voltaic Strike", "Virulent Scourge", "Volcanic Edge", "Vicious Frost"],
      condiCombo: ["Drifting Contact", "Condition Overload"],
      allElem: ["Primed Fever Strike", "Shocking Touch", "Molten Impact", "North Wind"],
    },
    "Arch-Gun": {
      baseDmg: ["Primed Rubedo-Lined Barrel", "Dual Rounds"],
      crit: ["Parallax Scope", "Hollowed Bullets"],
      aimCrit: ["Critical Focus"],
      sliverCorrosive: ["Electrified Barrel", "Primed Venomous Clip"],
      silverRadiation: ["Electrified Barrel", "Primed Combustion Rounds"],
      silverViral: ["Polar Magazine", "Primed Polar Magazine", "Primed Venomous Clip"],
      goldCorrosive: ["Charged Bullets", "Contamination Casing"],
      goldViral: ["Hypothermic Shell", "Contamination Casing"],
      gas: ["Magma Chamber", "Contamination Casing", "Primed Venomous Clip"],
      allStatus: ["Contamination Casing", "Magma Chamber", "Charged Bullets", "Hypothermic Shell"],
      allElem: ["Electrified Barrel", "Venomous Clip", "Primed Venomous Clip", "Combustion Rounds", "Primed Combustion Rounds", "Primed Polar Magazine"],
    },
    Archwing: {
      skill: ["Primed Morphic Transformer", "Efficient Transferral", "System Reroute", "Energy Amplifier", "Auxiliary Power"],
      survive: ["Enhanced Durability", "Energy Inversion", "Argon Plating", "Hyperion Thrusters", "Superior Defenses"],
    },
    Warframe: {
      maxStrength: [
        "Transient Fortitude",
        "Blind Rage",
        "Umbral Intensify",
        "Augur Secrets",
        "Energy Conversion",
        "Power Drift",
        "Umbral Vitality@5",
        "Umbral Fiber@5",
      ],
      maxDuration: ["Primed Continuity", "Narrow Minded", "Augur Message", "Constitution"],
      maxEfficiency: ["Streamline", "Fleeting Expertise"],
      maxRange: ["Stretch", "Overextended", "Augur Reach", "Cunning Drift"],
      umbralSet: ["Umbral Vitality", "Umbral Intensify", "Umbral Fiber"],
    },
  };
  get fast() {
    let mod = this.type === "Weapon" ? this.build.type : this.type;
    if (mod === "Zaw") mod = "Melee";
    return this.fastSelect[mod] && map(this.fastSelect[mod], (v, i) => ({ name: i, id: v }));
  }
  get fastOptions() {
    const weapon = (this.build as any)?.weapon;
    return this.isWeaponExilus || this.isWeaponStance || weapon?.isBeastClaw ? [] : this.fast || [];
  }
  get isWeaponExilus() {
    return this.type === "Weapon" && this.slotIndex === 8;
  }
  get isWeaponStance() {
    return this.type === "Weapon" && this.slotIndex === 9;
  }
  get allowedTypes() {
    if (this.build.tags.includes("Warframe")) {
      const id = this.build.id;
      const baseId = this.build.baseId;
      if (this.type === "Warframe") return ["Warframe", id, baseId];
      if (this.type === "Exilus") return ["Warframe", "Exilus", id, baseId, `${id},Exilus`, `${baseId},Exilus`];
      return [this.type, `${id},${this.type}`, `${baseId},${this.type}`];
    }
    return this.build.tags;
  }
  get rivenAvailable() {
    const weapon = (this.build as any)?.weapon;
    return !this.isWeaponExilus && !this.isWeaponStance && this.isWeaponBuild && !this.isCompanion && weapon?.supportsRiven !== false;
  }
  get supportsGain() {
    const build: any = this.build;
    return (
      this.type === "Weapon" &&
      !this.isWeaponStance &&
      !!build &&
      typeof build.testMod === "function" &&
      Number.isFinite(build.compareDamage) &&
      build.compareDamage > 0
    );
  }
  get defaultSort(): ModSort {
    return this.supportsGain ? "gain" : "name";
  }
  get nameCollator() {
    return getCollator();
  }
  get tagIds() {
    let tags: string[];
    switch (this.type) {
      case "Weapon":
        tags = WEAPON_TAGS;
        break;
      case "Aura":
        tags = AURA_TAGS;
        break;
      case "Companion":
        tags = COMPANION_TAGS;
        break;
      case "Archwing":
        tags = ARCHWING_TAGS;
        break;
      case "Exilus":
        tags = EXILUS_TAGS;
        break;
      default:
        tags = WARFRAME_TAGS;
        break;
    }
    return this.rivenAvailable ? ["all", "riven", ...tags.slice(1)] : tags;
  }
  get sortOptions() {
    return SORT_OPTION_IDS.filter(value => value !== "gain" || this.supportsGain).map(value => ({
      value,
      label: this.sortLabel(value),
    }));
  }
  get polarityOptions() {
    return POLARITY_OPTIONS;
  }
  get rarityOptions() {
    return RARITY_OPTIONS;
  }
  get seriesOptions() {
    return SERIES_OPTIONS;
  }
  get targetName() {
    const build: any = this.build;
    // 同伴身体的 MOD 选择器显示同伴名；它的 attackBuild.weapon 是专属利爪，不能拿来当标题
    if (this.type === "Companion") return build?.data?.name || build?.name || build?.id || "";
    const dataName = build?.data?.name;
    return build?.weapon?.locName || build?.weapon?.name || dataName || build?.name || build?.id || build?.baseId || "";
  }
  get resolvedSlotIndex() {
    if (this.type === "Aura") return -2;
    if (this.type === "Exilus") return -1;
    return this.slotIndex;
  }
  get slotLabel() {
    if (this.type === "Aura") return this.$t("modselector.auraSlot") as string;
    if (this.type === "Exilus") return this.$t("modselector.exilusSlot") as string;
    if (this.isWeaponExilus) return this.$t("modselector.exilusSlot") as string;
    if (this.isWeaponStance) return this.$t("modselector.stanceSlot") as string;
    if (this.resolvedSlotIndex == null) return "";
    return this.$t("modselector.slot", [this.resolvedSlotIndex + 1]) as string;
  }
  get capacityRemaining() {
    const build: any = this.build;
    if (!build || !Number.isFinite(build.maxCost) || !Number.isFinite(build.totalCost)) return null;
    return roundCapacity(build.maxCost - build.totalCost);
  }
  get currentSlotMod(): NormalMod {
    const build: any = this.build;
    if (!build) return this.selectedMod || null;
    if (this.type === "Aura") return build.aura || null;
    if (this.type === "Exilus") return build.exilus || null;
    if (this.isWeaponExilus) return build.exilus || this.selectedMod || null;
    if (this.isWeaponStance) return build.stance || this.selectedMod || null;
    const index = this.slotIndex;
    if (index != null && index >= 0) {
      if (build.allMods && build.allMods[index + 2]) return build.allMods[index + 2];
      if (build.mods && build.mods[index]) return build.mods[index];
    }
    return this.selectedMod || null;
  }
  get searchTokens() {
    return this.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  }
  get advancedFilterCount() {
    let count = 0;
    if (this.polarityFilter !== "all") count++;
    if (this.rarityFilter !== "all") count++;
    if (this.seriesFilter !== "all") count++;
    if (this.supportsGain && this.onlyPositive) count++;
    if (this.onlyFits) count++;
    return count;
  }
  get hasActiveFilters() {
    return this.searchTokens.length > 0 || this.currentTag !== "all" || this.advancedFilterCount > 0;
  }
  get filterSignature() {
    return [this.searchQuery, this.currentTag, this.sortBy, this.polarityFilter, this.rarityFilter, this.seriesFilter, this.onlyPositive, this.onlyFits].join(
      "\u001f"
    );
  }
  get preTagMods() {
    if (this.onlyPositive) void this.gainVersion;
    const tokens = this.searchTokens;
    return this.metaList.filter(meta => {
      if (tokens.length && !tokens.every(token => meta.searchText.includes(token) || meta.pinyinTokens.some(pinyinToken => pinyinToken.startsWith(token)))) {
        return false;
      }
      if (this.polarityFilter !== "all" && meta.polarity !== this.polarityFilter) return false;
      if (this.rarityFilter !== "all" && meta.rarity !== this.rarityFilter) return false;
      if (this.seriesFilter !== "all" && !meta.series.includes(this.seriesFilter)) return false;
      if (this.onlyFits && meta.fit !== true) return false;
      if (this.onlyPositive && (meta.gain == null || meta.gain <= 0)) return false;
      return true;
    });
  }
  get filteredMods() {
    // 收益分批完成后，按收益排序的列表和卡片上的百分比都要同步刷新。
    void this.gainVersion;
    let list = this.preTagMods;
    if (this.currentTag !== "all") list = list.filter(meta => meta.tags.includes(this.currentTag));
    list = list.slice();
    list.sort((a, b) => this.compareMods(a, b));
    return list;
  }
  /** 与普通 MOD 使用相同的搜索和高级筛选，但保留裂罅自身的收益率排序。 */
  get preTagRivens() {
    if (!this.rivenAvailable) return [];
    if (this.onlyPositive) void this.gainVersion;
    const tokens = this.searchTokens;
    return this.sortedSavedRivens.filter(item => {
      const meta = item.meta;
      if (tokens.length && !tokens.every(token => meta.searchText.includes(token) || meta.pinyinTokens.some(pinyinToken => pinyinToken.startsWith(token)))) {
        return false;
      }
      if (this.polarityFilter !== "all" && meta.polarity !== this.polarityFilter) return false;
      if (this.rarityFilter !== "all" && meta.rarity !== this.rarityFilter) return false;
      if (this.seriesFilter !== "all" && !meta.series.includes(this.seriesFilter)) return false;
      if (this.onlyFits && this.capacityFor(item.mod).fits !== true) return false;
      if (this.onlyPositive && (item.gain == null || item.gain <= 0)) return false;
      return true;
    });
  }
  get filteredSavedRivens() {
    if (this.currentTag === "all" || this.currentTag === "riven") return this.preTagRivens;
    return this.preTagRivens.filter(item => item.meta.tags.includes(this.currentTag));
  }
  get resultCount() {
    return this.filteredMods.length + this.filteredSavedRivens.length;
  }
  get activeIndex() {
    const index = this.filteredMods.findIndex(meta => meta.key === this.activeKey);
    return index >= 0 ? index : 0;
  }
  get activeMeta(): ModMeta {
    return this.filteredMods[this.activeIndex] || null;
  }
  get visibleMods() {
    return this.filteredMods.slice(0, this.visibleLimit);
  }
  get remainingCount() {
    return Math.max(0, this.filteredMods.length - this.visibleMods.length);
  }
  get tagCounts() {
    const counts: { [key: string]: number } = {};
    for (const meta of this.preTagMods) {
      for (const tag of meta.tags) counts[tag] = (counts[tag] || 0) + 1;
    }
    for (const item of this.preTagRivens) {
      for (const tag of item.meta.tags) counts[tag] = (counts[tag] || 0) + 1;
      counts.riven = (counts.riven || 0) + 1;
    }
    return counts;
  }
  get visibleTags() {
    return this.tagIds.filter(tag => tag === "all" || tag === "riven" || (this.tagCounts[tag] || 0) > 0 || tag === this.currentTag);
  }

  sortLabel(value: string) {
    return this.$t(`modselector.sortOptions.${value}`) as string;
  }
  tagLabel(value: string) {
    return this.$t(`modselector.tag.${value}`) as string;
  }
  polarityLabel(value: string) {
    return this.$t(`modselector.polarityValues.${value}`) as string;
  }
  rarityLabel(value: string) {
    return this.$t(`modselector.rarityValues.${value}`) as string;
  }
  seriesLabel(value: string) {
    return this.$t(`modselector.seriesValues.${value}`) as string;
  }
  formatGain(meta: { gain?: number | null }) {
    if (meta.gain == null || !Number.isFinite(meta.gain)) return "…";
    if (meta.gain <= -1) return this.$t("modselector.noGain") as string;
    if (Math.abs(meta.gain) <= 1e-12) return this.$t("modselector.noCurrentGain") as string;
    const percent = meta.gain * 100;
    return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
  }
  activeSetCount(meta: { setId?: string }) {
    if (!meta.setId || !this.build) return 0;
    let mods = compact(this.build.allMods || this.build.mods || []);
    if (!this.build.allMods) {
      const exilus = (this.build as any).exilus;
      if (exilus) mods = mods.concat([exilus]);
    }
    return mods.filter(mod => mod?.set === meta.setId).length;
  }
  gainClass(meta: { gain?: number | null }) {
    if (meta.gain == null || !Number.isFinite(meta.gain)) return "is-pending";
    if (meta.gain > 1e-12) return "is-positive";
    if (meta.gain < -1e-12) return "is-negative";
    return "is-none";
  }
  compareMods(a: ModMeta, b: ModMeta) {
    if (a.installed !== b.installed) return a.installed ? -1 : 1;
    let result = 0;
    switch (this.sortBy) {
      case "gain": {
        const gainA = a.gain == null ? -Infinity : a.gain;
        const gainB = b.gain == null ? -Infinity : b.gain;
        result = gainB - gainA;
        break;
      }
      case "cost":
        result = a.cost - b.cost;
        break;
      case "polarity":
        result = POLARITY_OPTIONS.indexOf(a.polarity) - POLARITY_OPTIONS.indexOf(b.polarity);
        break;
      case "rarity":
        result = RARITY_OPTIONS.indexOf(a.rarity) - RARITY_OPTIONS.indexOf(b.rarity);
        break;
      default:
        break;
    }
    if (result === 0) result = this.nameCollator.compare(a.name, b.name);
    if (result === 0) result = a.key.localeCompare(b.key);
    return result;
  }
  setActive(meta: ModMeta) {
    this.activeKey = meta.key;
  }
  moveActive(delta: number) {
    const list = this.filteredMods;
    if (!list.length) return;
    const next = (this.activeIndex + delta + list.length) % list.length;
    this.activeKey = list[next].key;
    if (next >= this.visibleLimit) this.visibleLimit = Math.ceil((next + 1) / PAGE_SIZE) * PAGE_SIZE;
    this.$nextTick(() => this.scrollActiveIntoView());
  }
  scrollActiveIntoView() {
    const list = this.$refs.resultsList as HTMLElement;
    if (!list) return;
    const item = list.querySelector(`[data-mod-index="${this.activeIndex}"]`) as HTMLElement;
    item?.scrollIntoView({ block: "nearest" });
  }
  showMore() {
    this.visibleLimit += PAGE_SIZE;
  }
  resetListScroll() {
    this.$nextTick(() => {
      const list = this.$refs.resultsList as HTMLElement;
      if (list) list.scrollTop = 0;
    });
  }
  onSearchKeydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.moveActive(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.installActive();
    }
  }
  installActive() {
    const meta = this.activeMeta;
    if (meta) this.selectMod(meta);
  }
  selectMod(meta: ModMeta) {
    this.$emit("command", meta.mod);
  }
  clearFilters() {
    this.searchQuery = "";
    this.currentTag = "all";
    this.polarityFilter = "all";
    this.rarityFilter = "all";
    this.seriesFilter = "all";
    this.onlyPositive = false;
    this.onlyFits = false;
  }
  focusSearch() {
    const input = this.$refs.searchInput as any;
    input?.focus?.();
  }
  focusInitial() {
    if (this.mode === "browse") this.focusSearch();
  }
  toggleRiven() {
    this.mode = this.mode === "riven" ? "browse" : "riven";
    if (this.mode === "browse") this.$nextTick(() => this.focusSearch());
    else void this.loadSavedRivens();
  }
  /** 进入裂罅编辑器并创建一张属于当前武器的新紫卡。 */
  createNewRiven() {
    this.mode = "riven";
    this.editingRiven = null;
    this.editorRivenCode = "";
    this.editingSavedRivenId = "";
    this.rivenEditorKey++;
    void this.loadSavedRivens();
  }
  /** 修改紫卡库中的已保存记录，而不是把它当成新建紫卡处理 */
  editSavedRiven(item: SavedRivenItem) {
    this.mode = "riven";
    this.editingRiven = new RivenMod(item.riven);
    this.editorRivenCode = item.code;
    this.editingSavedRivenId = item.id;
    this.rivenEditorKey++;
  }
  async removeSavedRiven(item: SavedRivenItem) {
    const confirmed = await (this as any)
      .$confirm(this.$t("library.deleteRivenConfirm", [item.riven.fullLocName]), this.$t("library.deleteRivenTitle"), {
        type: "warning",
        confirmButtonText: this.$t("library.delete"),
        cancelButtonText: this.$t("library.cancel"),
      })
      .then(() => true)
      .catch(() => false);
    if (!confirmed) return;
    try {
      await deleteRiven(item.id);
      if (this.editingSavedRivenId === item.id) this.editingSavedRivenId = "";
      await this.loadSavedRivens();
    } catch (error) {
      console.error("[library] failed to delete Riven from mod selector", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    }
  }
  async onRivenSaved(result?: { record?: { id?: string } }) {
    if (result?.record?.id) this.editingSavedRivenId = result.record.id;
    this.mode = "browse";
    await this.loadSavedRivens();
    this.$nextTick(() => this.focusSearch());
  }
  /** 按当前配装计算已保存紫卡的边际收益，用于置顶显示和排序。 */
  computeSavedRivenGains(items: SavedRivenItem[] = this.savedRivens) {
    if (!items?.length) return;
    if (!this.supportsGain) {
      items.forEach(item => {
        item.gain = null;
      });
      return;
    }
    let values: number[] = null;
    const replacing = this.currentSlotMod;
    try {
      const mods = items.map(item => item.mod || item.riven.normalMod(this.build["weapon"]));
      values = this.build.testMods ? this.build.testMods(mods, replacing) : mods.map(mod => this.build.testMod(mod, replacing));
    } catch {
      values = items.map(item => {
        try {
          return this.build.testMod(item.mod || item.riven.normalMod(this.build["weapon"]), replacing);
        } catch {
          return -1;
        }
      });
    }
    items.forEach((item, index) => {
      item.gain = Number.isFinite(values?.[index]) ? values[index] : -1;
    });
    this.gainVersion++;
  }
  /** 读取当前武器在紫卡库中的记录；不依赖本次会话的紫卡历史。 */
  async loadSavedRivens() {
    const token = ++this._savedRivenToken;
    if (!this.rivenAvailable || !this.build?.baseId) {
      this.savedRivens = [];
      this._savedRivensWeapon = "";
      return;
    }
    const weaponName = this.build.baseId;
    if (this._savedRivensWeapon !== weaponName) {
      this.savedRivens = [];
      this._savedRivensWeapon = weaponName;
    }
    try {
      const records = await listRivens();
      if (token !== this._savedRivenToken || this.build?.baseId !== weaponName) return;
      const saved: SavedRivenItem[] = [];
      const seen = new Set<string>();
      const weapon = this.build["weapon"];
      for (const record of records) {
        try {
          const riven = new RivenMod(record.qrCode);
          if (riven.name !== weaponName || seen.has(riven.qrCode)) continue;
          seen.add(riven.qrCode);
          const mod = riven.normalMod(weapon);
          saved.push({
            id: record.id,
            riven: markRaw(riven),
            code: riven.qrCodeBase64,
            statsText: riven.properties.map(prop => `${prop.displayValue} ${this.$t("prop.shortName." + prop.id)}`).join(" · "),
            mod,
            meta: getStaticMeta(mod, this.type),
          });
        } catch {}
      }
      this.computeSavedRivenGains(saved);
      this.savedRivens = saved;
      if (this.editingRiven) {
        const matched = saved.find(item => item.riven.qrCode === this.editingRiven.qrCode);
        if (matched) this.editingSavedRivenId = matched.id;
      }
    } catch (error) {
      console.error("[library] failed to load Rivens for mod selector", error);
    }
  }
  isSelectorVisible() {
    const el = this.$el as HTMLElement;
    return !!el && el.getClientRects().length > 0;
  }
  capacityFor(mod: NormalMod): CapacityState {
    const build: any = this.build;
    if (!build || !Number.isFinite(build.maxCost) || !Number.isFinite(build.totalCost)) {
      return { fits: null, remaining: null };
    }
    if (this.type === "Aura") {
      const polarity = build.auraPol || build.data?.aura || "";
      const cost = mod.calcCost(polarity);
      const currentAuraCost = typeof build.getCost === "function" ? build.getCost(-2) : 0;
      const maxAfter = build.maxCost + currentAuraCost - cost;
      const remaining = maxAfter - build.totalCost;
      return { fits: build.totalCost <= maxAfter, remaining: roundCapacity(remaining) };
    }
    if (this.isWeaponStance) {
      const currentStance = build.stance;
      const currentCost = typeof build.getCost === "function" ? build.getCost(9) : 0;
      const cost = mod.calcCost(build.stancePol || "");
      const totalAfter = build.totalCost;
      // 架势槽按 Aura 的方式反算容量：架势卡不进入消耗合计，而是加到容量上限。
      // 没有当前架势时，build.maxCost 仍按旧的“满级架势 +10”估算，需要先扣掉再换入当前卡的实际容量。
      const maxAfter = build.maxCost - (currentStance ? 0 : 10) + currentCost - cost;
      return { fits: maxAfter >= totalAfter, remaining: roundCapacity(maxAfter - totalAfter) };
    }
    const slotIndex = this.resolvedSlotIndex;
    const currentCost = typeof build.getCost === "function" && slotIndex != null ? build.getCost(slotIndex) : 0;
    const polarity = this.type === "Exilus" || this.isWeaponExilus ? build.exilusPol || "" : build.polarizations?.[slotIndex] || "";
    const cost = mod.calcCost(polarity);
    const totalAfter = build.totalCost - currentCost + cost;
    return { fits: build.maxCost >= totalAfter, remaining: roundCapacity(build.maxCost - totalAfter) };
  }
  computeGains() {
    if (!this.supportsGain) return;
    const pending = this.metaList.filter(meta => !meta.installed && meta.gain == null);
    if (!pending.length) return;
    let values: number[] = null;
    const replacing = this.currentSlotMod;
    try {
      values = this.build.testMods
        ? this.build.testMods(
            pending.map(meta => meta.mod),
            replacing
          )
        : pending.map(meta => this.build.testMod(meta.mod, replacing));
    } catch {
      values = pending.map(meta => {
        try {
          return this.build.testMod(meta.mod, replacing);
        } catch {
          return -1;
        }
      });
    }
    for (let index = 0; index < pending.length; index++) {
      pending[index].gain = Number.isFinite(values?.[index]) ? values[index] : -1;
    }
    this.gainVersion++;
  }
  open() {
    this.mode = "browse";
    this.rivenEditorReady = false;
    this.searchQuery = "";
    this.currentTag = "all";
    this.sortBy = this.defaultSort;
    this.polarityFilter = "all";
    this.rarityFilter = "all";
    this.seriesFilter = "all";
    this.onlyPositive = false;
    this.onlyFits = false;
    this.visibleLimit = PAGE_SIZE;
    this.activeKey = null;
    void this.loadSavedRivens();
    // 打开时先刷新筛选项和收益任务，等弹框真正可见再聚焦。
    this.forceReload = true;
    try {
      this.reload();
    } finally {
      this.forceReload = false;
    }
    this.$nextTick(() => {
      this.notifyDialogTitle();
      if (this.mode === "browse") this.focusSearch();
      this.resetListScroll();
    });
  }
  newRiven(code?: string) {
    let riven = new RivenMod();
    riven.qrCodeBase64 = code || this.editorRivenCode;
    if (!this.isVirtual && riven.name !== this.build.baseId)
      this.$confirm(this.$t("modselector.weaponWarnTip") as string, this.$t("modselector.weaponWarn") as string, { type: "warning" }).then(() => {
        this.$emit("command", riven.normalMod(this.build["weapon"]));
        this.reload();
      });
    else {
      this.$emit("command", riven.normalMod(this.build["weapon"]));
      this.reload();
    }
  }

  /** 已装备裂罅被点击时，回填它的词条与数值并自动切到裂罅页 */
  refreshEditingRiven() {
    const mod = this.selectedMod;
    this.editingRiven = mod && mod.key === "01" && mod.riven ? new RivenMod(mod.riven) : null;
    this.editorRivenCode = this.editingRiven ? this.editingRiven.qrCodeBase64 : "";
    this.editingSavedRivenId = this.editingRiven ? this.savedRivens.find(item => item.riven.qrCode === this.editingRiven.qrCode)?.id || "" : "";
    if (this.editingRiven && this.rivenAvailable) this.mode = "riven";
    this.rivenEditorKey++;
  }

  @Watch("selectedMod")
  onSelectedModChange() {
    this.refreshEditingRiven();
  }
  @Watch("mode")
  onModeChange() {
    this.notifyDialogTitle();
    if (this.mode === "riven") this.rivenEditorReady = true;
  }
  @Watch("editingRiven")
  onEditingRivenChange() {
    this.notifyDialogTitle();
  }

  @Watch("build")
  onBuildChange() {
    this.reload();
    if (this.isSelectorVisible()) void this.loadSavedRivens();
  }
  @Watch("build.damageModel")
  onBuildDamageModelChange() {
    this.reload();
  }
  @Watch("type")
  onTypeChange() {
    this.reload();
  }
  @Watch("filterSignature")
  onFilterSignatureChange() {
    this.visibleLimit = PAGE_SIZE;
    this.activeKey = null;
    this.resetListScroll();
  }

  reload() {
    if (!this.build) return;
    if (!this.forceReload && !this.isSelectorVisible()) return;
    this.metaList = [];
    this.gainVersion++;

    const current = this.currentSlotMod;
    let mods: NormalMod[] = [];
    if (this.type === "Weapon") {
      const { isVirtual, isExalted } = this;
      const AcolyteMods = AcolyteModsList.slice(0, 5); // 近战追随者MOD
      // 虚拟技能武器接受对应MOD；显赫近战不接受追随者MOD
      if (this.isWeaponStance) {
        const stanceKind = (this.build as any).stanceKind;
        mods = NormalModDatabase.filter(v => v.stance && v.stance === stanceKind && (this.build.isValidStance ? this.build.isValidStance(v, current) : true));
      } else {
        mods = NormalModDatabase.filter(v => {
          if (this.isWeaponExilus ? !v.exilus || v.stance : v.exilus || v.stance) return false;
          if (this.isWeaponExilus) return this.build.tags.concat([this.build.id, this.build.baseId]).includes(v.type) && this.build.isValidMod(v, current);
          if (isVirtual && VirtualMeleeMods.includes(v.key)) return this.build.isValidMod(v, current);
          return (
            this.build.tags.concat([this.build.id, this.build.baseId]).includes(v.type) &&
            this.build.isValidMod(v, current) &&
            (!isExalted || isVirtual || !AcolyteMods.includes(v.id))
          );
        });
      }
    } else {
      mods = NormalModDatabase.filter(
        v =>
          !v.stance &&
          this.allowedTypes.includes(v.type) &&
          (this.type === "Exilus" ? !!v.exilus : this.type === "Warframe" || this.type === "Aura" ? !v.exilus : true) &&
          this.build.isValidMod(v, current)
      );
    }

    if (current && current.rarity !== "x" && !mods.some(mod => mod.key === current.key)) mods = [current, ...mods];

    this.metaList = mods.map((mod, index) => {
      const info = getStaticMeta(mod, this.type);
      const capacity = this.capacityFor(mod);
      return markRaw({
        ...info,
        key: `${info.key}#${index}`,
        mod,
        gain: null,
        fit: capacity.fits,
        remaining: capacity.remaining,
        installed: !!current && current.key === mod.key && current.id === mod.id,
      });
    });

    if (!this.supportsGain) {
      this.onlyPositive = false;
      if (this.sortBy === "gain") this.sortBy = "name";
    }
    if (!this.tagIds.includes(this.currentTag)) this.currentTag = "all";
    this.computeGains();
    if (this._savedRivensWeapon === this.build.baseId) this.computeSavedRivenGains();
    this.refreshEditingRiven();
  }

  handleClick(id: string | string[]) {
    if (typeof id === "string") this.$emit("command", Codex.getNormalMod(id));
    else {
      const current = this.currentSlotMod;
      let mods =
        this.type === "Weapon"
          ? NormalModDatabase.filter(
              v =>
                !v.exilus &&
                !v.stance &&
                !this.isWeaponExilus &&
                !this.isWeaponStance &&
                this.build.tags.concat([this.build.id, this.build.baseId]).includes(v.type) &&
                this.build.isValidMod(v, current)
            )
          : NormalModDatabase.filter(
              v =>
                !v.stance &&
                this.allowedTypes.includes(v.type) &&
                (this.type === "Exilus" ? !!v.exilus : this.type === "Warframe" || this.type === "Aura" ? !v.exilus : true) &&
                this.build.isValidMod(v, current)
            );
      let found = id
        .map(v => {
          let name = v.split("@")[0],
            level = v.split("@")[1];
          let mod = mods.find(k => k.id === name);
          if (mod) return level ? mod.scaleLevel(+level) : mod;
        })
        .filter(Boolean);
      this.$emit("command", found);
    }
  }
}

export default toNative(ModSelector);
</script>

<style lang="less">
@import "../less/common.less";

.mod-select-dialog {
  display: flex;
  flex-direction: column;
  width: ~"min(960px, calc(100vw - 24px))" !important;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 32px);
  margin-top: 16px !important;
  margin-bottom: 16px !important;
  overflow: hidden;

  .ant-modal-header {
    flex: none;
  }

  .ant-modal-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 0 20px 16px;
    overflow: hidden;
  }
}

.mod-selector {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  color: @text_main;
}

.mod-selector-context {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 0 10px;
  border-bottom: 1px solid @theme_border;
}

.mod-selector-target {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  color: @text_halfgrey;
}

.mod-selector-add-riven-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 74px;
  padding: 8px 10px;
  border: 1px dashed @theme_border;
  border-radius: 8px;
  background: transparent;
  color: @text_grey;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  transition:
    border-color 0.15s,
    color 0.15s,
    background-color 0.15s;

  i {
    font-size: 18px;
  }

  &:hover,
  &:focus-visible {
    border-color: @theme_main;
    background: @theme_hover;
    color: @theme_main;
    outline: none;
  }
}

.mod-selector-pinned-card {
  .mod-pick-summary {
    display: -webkit-box;
    min-height: 32px;
    max-height: 32px;
    overflow: hidden;
    line-height: 16px;
    white-space: normal;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
}

.mod-selector-target-name {
  max-width: 100%;
  overflow: hidden;
  color: @text_main;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mod-selector-context-sep {
  color: @text_sliver;
}

.mod-selector-capacity {
  color: @theme_main;
  white-space: nowrap;
}

.mod-selector-browse {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding-top: 10px;
}

.mod-selector-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.mod-selector-search {
  flex: 1 1 260px;
  min-width: 0;
}

.mod-selector-sort {
  width: 152px;
  flex: none;
}

.mod-selector-presets {
  flex: none;
}

.mod-selector-presets-arrow {
  margin-left: 4px;
}

.mod-selector-filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  margin-left: 4px;
  padding: 0 4px;
  border-radius: 8px;
  background: @theme_main;
  color: #fff;
  font-size: 11px;
  line-height: 1;
}

.mod-selector-tags {
  display: flex;
  gap: 6px;
  padding: 10px 2px 4px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
}

.mod-selector-tag {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 6px;
  height: 28px;
  padding: 0 11px;
  border: 1px solid @theme_border;
  border-radius: 14px;
  background: transparent;
  color: @text_grey;
  cursor: pointer;
  font-size: 12px;
  transition:
    border-color 0.15s,
    background-color 0.15s,
    color 0.15s;

  &:hover {
    border-color: @theme_main;
    color: @theme_main;
  }

  &.is-active {
    border-color: @theme_main;
    background: @theme_main;
    color: #fff;
  }
}

.mod-selector-tag-count {
  opacity: 0.65;
  font-size: 11px;
}

.mod-selector-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 26px;
  color: @text_halfgrey;
  font-size: 12px;
}

.mod-selector-status-query {
  color: @text_grey;
}

.mod-selector-main {
  display: flex;
  flex: 1;
  gap: 16px;
  min-height: 0;
  border-top: 1px solid @theme_border;
  padding-top: 10px;
}

.mod-selector-results {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.mod-selector-list {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(auto-fill, minmax(218px, 1fr));
  align-content: start;
  gap: 8px;
  max-height: ~"min(56vh, 560px)";
  min-height: 128px;
  padding: 2px 4px 4px 2px;
  overflow-y: auto;
}

.mod-pick-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  min-width: 0;
  padding: 9px 10px 8px;
  border: 1px solid @theme_border;
  border-left: 4px solid transparent;
  border-radius: 8px;
  background: @theme_back;
  color: @text_main;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition:
    border-color 0.15s,
    background-color 0.15s,
    box-shadow 0.15s;

  .mod-rarity();

  &:hover,
  &.is-active {
    border-color: @theme_main;
    background: @theme_hover;
    box-shadow: 0 0 0 2px rgba(97, 153, 255, 0.18);
  }

  &.is-installed {
    border-color: @theme_main;
    box-shadow: inset 0 0 0 1px rgba(97, 153, 255, 0.3);
  }
}

.mod-pick-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.mod-pick-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mod-pick-element {
  flex: none;
  font-size: 14px;
}

.mod-pick-gain {
  flex: none;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  &.is-positive {
    color: #2e9d52;
  }
  &.is-negative {
    color: @theme_primary;
  }
  &.is-none,
  &.is-pending {
    color: @text_halfgrey;
  }
}

.mod-pick-summary {
  min-height: 17px;
  overflow: hidden;
  color: @text_halfgrey;
  font-size: 11px;
  line-height: 17px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mod-pick-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 18px;
  color: @text_halfgrey;
  font-size: 11px;
}

.mod-pick-stat,
.mod-selector-detail-stat {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: @text_grey;
  font-variant-numeric: tabular-nums;
}

.mod-pick-rarity {
  margin-right: auto;
}

.mod-pick-badge {
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 17px;
  white-space: nowrap;

  &.is-installed {
    background: @theme_hover;
    color: @theme_main;
  }
  &.is-set {
    border: 1px solid @theme_border;
    background: transparent;
    color: @text_grey;
  }
}

.mod-selector-more {
  grid-column: 1 / -1;
  padding: 2px 0;
}

.mod-selector-empty-hint {
  margin-bottom: 10px;
  color: @text_halfgrey;
  font-size: 12px;
}

.mod-selector-detail {
  flex: 0 0 268px;
  max-height: ~"min(56vh, 560px)";
  padding: 2px 2px 4px 16px;
  overflow-y: auto;
  border-left: 1px solid @theme_border;
}

.mod-selector-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.mod-selector-detail-title {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  color: @text_main;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
  word-break: break-word;
}

.mod-selector-detail-element {
  flex: none;
  margin-top: 2px;
}

.mod-selector-detail-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
  color: @text_halfgrey;
  font-size: 12px;
}

.mod-selector-detail-current {
  display: inline-block;
  margin-top: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: @theme_hover;
  color: @theme_main;
  font-size: 11px;
}

.mod-selector-detail-gain {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 600;

  &.is-positive {
    color: #2e9d52;
  }
  &.is-negative {
    color: @theme_primary;
  }
  &.is-none,
  &.is-pending {
    color: @text_halfgrey;
  }
}

.mod-selector-detail-props {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 12px;
  padding: 9px 10px;
  border-radius: 8px;
  background: @theme_hover;
  color: @text_main;
  font-size: 12px;
  line-height: 1.55;
}

.mod-selector-detail-section {
  margin-top: 14px;
}

.mod-selector-detail-label {
  margin-bottom: 4px;
  color: @text_grey;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.mod-selector-detail-desc {
  color: @text_grey;
  font-size: 12px;
  line-height: 1.6;
  word-break: break-word;
}

.mod-selector-set-count {
  margin-left: 6px;
  color: @text_halfgrey;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.mod-selector-detail-capacity {
  color: @text_grey;
  font-size: 12px;
}

.mod-selector-foot {
  margin-top: 8px;
  color: @text_sliver;
  font-size: 11px;
  text-align: right;
}

.mod-selector-riven {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  padding-top: 10px;
  max-height: 70vh;
  overflow-y: auto;
}

.mod-selector-riven-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mod-selector-riven-head {
  color: @text_main;
  font-size: 14px;
  font-weight: 600;
}

.mod-selector-riven-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.mod-selector-riven-card-action {
  padding: 0;
  border: none;
  background: transparent;
  color: @text_halfgrey;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  line-height: 1.4;

  &:hover,
  &:focus-visible {
    color: @theme_main;
    outline: none;
  }

  &.is-danger:hover,
  &.is-danger:focus-visible {
    color: @text_error;
  }
}

.mod-selector-riven-history {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mod-selector-riven-item {
  padding: 6px 10px;
  border: 1px solid @theme_border;
  border-radius: 6px;
  background: @theme_back;
  color: @text_main;
  cursor: pointer;
  font-size: 12px;
  text-align: left;

  &:hover {
    border-color: @theme_main;
    color: @theme_main;
  }
}

.mod-selector-riven-label {
  color: @text_grey;
  font-size: 13px;
}

.mod-selector-riven-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-bottom: 2px;
}

.mod-selector-filter-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mod-selector-filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: @text_grey;
  font-size: 12px;

  .el-select {
    width: 164px;
  }
}

.mod-selector-filter-check {
  margin-right: 0;
}

.mod-selector-filter-popper {
  .el-checkbox {
    height: 26px;
  }
}

@media (max-width: 900px) {
  .mod-selector-main {
    flex-direction: column;
    gap: 8px;
  }

  .mod-selector-detail {
    flex: none;
    width: 100%;
    max-height: 24vh;
    padding: 10px 2px 0;
    border-top: 1px solid @theme_border;
    border-left: 0;
  }
}

@media (max-width: 768px) {
  .mod-select-dialog {
    display: flex;
    flex-direction: column;
    width: 100vw !important;
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0 !important;
    border-radius: 0;
    overflow: hidden;

    .ant-modal-header {
      flex: none;
      padding: 12px 16px;
      margin: 0;
    }

    .ant-modal-body {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      padding: 0 12px 10px;
      overflow: hidden;
    }
  }

  .mod-selector {
    flex: 1;
    min-height: 0;
  }

  .mod-selector-browse {
    flex: 1;
    min-height: 0;
  }

  .mod-selector-main {
    flex: 1;
    min-height: 0;
  }

  .mod-selector-results {
    flex: 1;
    min-height: 0;
  }

  .mod-selector-list {
    flex: 1;
    max-height: none;
    min-height: 0;
  }

  .mod-selector-detail {
    max-height: 22vh;
  }

  .mod-selector-sort {
    flex: 1 1 130px;
  }

  .mod-selector-toolbar > .el-button,
  .mod-selector-toolbar > .el-dropdown {
    flex: none;
  }

  .mod-selector-foot {
    display: none;
  }
}
</style>
