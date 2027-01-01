<template>
  <div class="modularbuilder modular-weapon">
    <div v-if="!kind" class="modular-kind-picker">
      <div class="parthead">{{ L.chooseTitle }}</div>
      <div class="modular-kind-grid">
        <button v-for="item in kinds" :key="item.id" type="button" class="modular-kind-card" :class="item.id" @click="chooseKind(item.id)">
          <span class="modular-kind-emblem">{{ item.glyph }}</span>
          <span class="modular-kind-name">{{ item.name }}</span>
          <span class="modular-kind-sub">{{ item.subtitle }}</span>
          <span class="modular-kind-desc">{{ item.description }}</span>
          <span class="modular-kind-enter">{{ L.enter }} →</span>
        </button>
      </div>
    </div>
    <template v-else>
      <div class="modular-builder-back">
        <ui-button link type="primary" @click="kind = null">← {{ L.back }}</ui-button>
      </div>

      <template v-if="kind === 'kitgun'">
        <div class="modular-mode-switch">
          <div class="modular-mode-title">{{ L.kitgunMode }}</div>
          <ui-radio-group :model-value="gripFilter" @update:model-value="switchGripFilter">
            <ui-radio-button value="all">{{ L.all }}</ui-radio-button>
            <ui-radio-button value="primary">{{ L.primary }}</ui-radio-button>
            <ui-radio-button value="secondary">{{ L.secondary }}</ui-radio-button>
          </ui-radio-group>
          <div class="modular-mode-hint">{{ kitgunModeHint }}</div>
        </div>

        <div class="parthead">{{ $t("kitgun.selectChamber") }}</div>
        <div class="partlist">
          <div class="part-box" v-for="item in chamberList" :key="item.index">
            <ui-radio class="part" :model-value="chamber as any" @update:model-value="chamber = $event as any" :value="item as any" border>
              <div class="snapshot">
                <img :src="`/img/kitgunChamber${item.name.replace(/ /g, '')}.m.png`" :alt="item.name" width="100%" />
              </div>
              <div class="name">{{ partName(item) }}</div>
              <div class="type">{{ $t(`kitgun.type.${item.id}`) }}</div>
              <div class="prop">{{ kitgunChamberSummary(item) }}</div>
            </ui-radio>
          </div>
        </div>

        <div class="parthead">{{ $t("kitgun.selectGrip") }}</div>
        <div class="partlist">
          <div class="part-box" v-for="item in kitgunGripList" :key="item.index">
            <ui-radio class="part" :model-value="kitgunGrip as any" @update:model-value="kitgunGrip = $event as any" :value="item as any" border>
              <div class="snapshot">
                <img :src="`/img/kitgunGrip${item.name.replace(/ /g, '')}.m.png`" :alt="item.name" width="100%" />
              </div>
              <div class="name">{{ partName(item) }}</div>
              <div class="type">{{ kitgunGripTypeLabel(item) }}</div>
              <div class="prop">{{ kitgunGripSummary(item) }}</div>
              <div v-if="chamber" class="benefit">
                <div class="benefit-value">{{ L.benefitCoefficient }} {{ formatGripBenefitCoefficient(item) }}</div>
                <div class="benefit-formula">{{ formatGripBenefitFormula(item) }}</div>
              </div>
            </ui-radio>
          </div>
        </div>

        <div class="parthead">{{ $t("kitgun.selectLoader") }}</div>
        <div class="partlist">
          <div class="part-box" v-for="item in loaderList" :key="item.index">
            <ui-radio class="part" :model-value="loader as any" @update:model-value="loader = $event as any" :value="item as any" border>
              <div class="snapshot">
                <img :src="`/img/kitgunLoader${item.name.replace(/ /g, '')}.m.png`" :alt="item.name" width="100%" />
              </div>
              <div class="name">{{ partName(item) }}</div>
              <div class="prop">
                <span v-for="line in kitgunLoaderLines(item)" :key="line">{{ line }}</span>
              </div>
            </ui-radio>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="parthead">{{ $t("zaw.selectStrike") }}</div>
        <div class="partlist">
          <div class="part-box" v-for="item in strikeList" :key="item.name">
            <ui-radio class="part" :model-value="strike as any" @update:model-value="strike = $event as any" :value="item as any" border>
              <div class="snapshot">
                <img :src="`/img/zawStrike${item.name.replace(/ /g, '')}.m.png`" :alt="item.name" width="100%" />
              </div>
              <div class="name">{{ partName(item) }}</div>
              <div class="type">{{ $t(`zaw.${item.oneHand.type}`) }} / {{ $t(`zaw.${item.twoHand.type}`) }}</div>
              <div class="prop">{{ zawStrikeSummary(item) }}</div>
            </ui-radio>
          </div>
        </div>

        <div class="parthead">{{ $t("zaw.selectGrip") }}</div>
        <div class="partlist">
          <div class="part-box" v-for="item in zawGripList" :key="item.name">
            <ui-radio class="part" :model-value="zawGrip as any" @update:model-value="zawGrip = $event as any" :value="item as any" border>
              <div class="snapshot">
                <img :src="`/img/zawGrip${item.name.replace(/ /g, '')}.m.png`" :alt="item.name" width="100%" />
              </div>
              <div class="name">{{ partName(item) }}</div>
              <div class="type">{{ zawGripType(item) }}</div>
              <div class="prop">{{ zawGripSummary(item) }}</div>
              <div v-if="strike" class="benefit">
                <div class="benefit-value">{{ L.benefitCoefficient }} {{ formatZawGripBenefitCoefficient(item) }}</div>
                <div class="benefit-formula">{{ formatZawGripBenefitFormula(item) }}</div>
              </div>
            </ui-radio>
          </div>
        </div>

        <div class="parthead">{{ $t("zaw.selectLinks") }}</div>
        <div class="partlist">
          <div class="part-box" v-for="item in zawLinksList" :key="item.name">
            <ui-radio class="part" :model-value="links as any" @update:model-value="links = $event as any" :value="item as any" border>
              <div class="snapshot">
                <img :src="`/img/zawLink${item.name.replace(/II/g, '2').replace(/ /g, '')}.m.png`" :alt="item.name" width="100%" />
              </div>
              <div class="name">{{ partName(item) }}</div>
              <div class="prop">{{ zawLinksSummary(item) }}</div>
              <div v-if="strike && zawGrip" class="benefit">
                <div class="benefit-value">{{ L.benefitCoefficient }} {{ formatZawLinkBenefitCoefficient(item) }}</div>
                <div class="benefit-formula">{{ formatZawLinkBenefitFormula(item) }}</div>
              </div>
            </ui-radio>
          </div>
        </div>
      </template>

      <div class="parts">
        <div class="part" v-if="kind === 'kitgun' && chamber">{{ $t("kitgun.chamber") }}: {{ partName(chamber) }}</div>
        <div class="part" v-if="kind === 'kitgun' && kitgunGrip">{{ $t("kitgun.grip") }}: {{ partName(kitgunGrip) }}</div>
        <div class="part" v-if="kind === 'kitgun' && loader">{{ $t("kitgun.loader") }}: {{ partName(loader) }}</div>
        <div class="part" v-if="kind === 'zaw' && strike">{{ $t("zaw.strike") }}: {{ partName(strike) }}</div>
        <div class="part" v-if="kind === 'zaw' && zawGrip">{{ $t("zaw.grip") }}: {{ partName(zawGrip) }}</div>
        <div class="part" v-if="kind === 'zaw' && links">{{ $t("zaw.links") }}: {{ partName(links) }}</div>
      </div>

      <template v-if="finished && previewWeapon">
        <template v-if="kind === 'kitgun'">
          <div class="preview" v-for="(m, mi) in previewWeapon.modes" :key="mi">
            <div class="part">
              <strong>{{ previewWeapon.displayName }}</strong>
              <span v-if="previewWeapon.modes.length > 1"> · {{ m.locName }}</span>
            </div>
            <div class="prop">{{ $t("modular.damage") }}: {{ +m.damage.reduce((sum, [, value]) => sum + value, 0).toFixed(1) }}</div>
            <div class="prop" v-if="mi === 0">{{ $t("build.ratio") }}: {{ +previewWeapon.disposition }}</div>
            <div class="prop" v-for="dmg in m.damage" :key="dmg[0]"><WfIcon :type="dmg[0].toLowerCase()" /> {{ $t(`elements.${dmg[0]}`) }}: {{ dmg[1] }}</div>
            <div class="prop" v-if="m.range">{{ $t("modular.rangeLimit") }}: {{ m.range }} m</div>
            <div class="prop" v-if="m.radius">{{ L.radius }}: {{ m.radius }} m</div>
            <div class="prop" v-if="m.radius && m.falloff?.length >= 3">{{ L.falloff }}: {{ Math.round(m.falloff[2] * 100) }}%</div>
            <div class="prop">{{ $t("modular.fireRate") }}: {{ +(m.fireRate / 60).toFixed(3) }}</div>
            <div class="prop">{{ $t("modular.status") }}: {{ (m.procChance * 100).toFixed() }}%</div>
            <div class="prop">{{ $t("modular.critDamage") }}: {{ m.critMul }}x</div>
            <div class="prop">{{ $t("modular.critChance") }}: {{ (m.critChance * 100).toFixed() }}%</div>
            <template v-if="mi === 0">
              <div class="prop">{{ $t("modular.magazine") }}: {{ previewWeapon.magazine }}</div>
              <div class="prop">{{ $t("modular.reload") }}: {{ previewWeapon.reload }}</div>
              <div class="prop">{{ L.kitgunModPool }}: {{ kitgunModPoolLabel }}</div>
            </template>
          </div>
        </template>
        <div class="preview" v-else>
          <div class="part">
            <strong>{{ previewWeapon.displayName }}</strong>
          </div>
          <div class="prop">{{ $t("modular.damage") }}: {{ +previewWeapon.defaultMode.panelDamage.toFixed(1) }}</div>
          <div class="prop">{{ $t("build.ratio") }}: {{ +previewWeapon.disposition }}</div>
          <div class="prop">{{ $t("modular.slideDamage") }}: {{ +previewWeapon.slideDmg.toFixed(1) }}</div>
          <div class="prop" v-for="dmg in previewWeapon.modes[0].damage" :key="dmg[0]">
            <WfIcon :type="dmg[0].toLowerCase()" /> {{ $t(`elements.${dmg[0]}`) }}: {{ dmg[1] }}
          </div>
          <div class="prop" v-if="previewWeapon.meleeRange">{{ $t("modular.range") }}: {{ previewWeapon.meleeRange.toFixed(1) }}m</div>
          <div class="prop">{{ $t("modular.fireRate") }}: {{ +(previewWeapon.defaultMode.fireRate / 60).toFixed(3) }}</div>
          <div class="prop">{{ $t("modular.critDamage") }}: {{ previewWeapon.defaultMode.critMul }}x</div>
          <div class="prop">{{ $t("modular.critChance") }}: {{ (previewWeapon.defaultMode.critChance * 100).toFixed() }}%</div>
          <div class="prop">{{ $t("modular.status") }}: {{ (previewWeapon.defaultMode.procChance * 100).toFixed() }}%</div>
          <div class="prop">{{ $t("zaw.strike") }} / {{ $t("zaw.grip") }}: {{ $t(`zaw.${zawStance}`) }}</div>
        </div>
      </template>

      <ui-button class="stepctl" :disabled="!finished" @click="finish">{{ $t("modular.finish") }}</ui-button>
    </template>
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import {
  Kitgun,
  KitgunChamber,
  KitgunChamberData,
  KitgunGrip,
  KitgunGripBenefit,
  KitgunGripData,
  kitgunGripBenefit,
  KitgunLoader,
  KitgunLoaderData,
  Zaw,
  ZawGrip,
  ZawGripBenefit,
  ZawGripData,
  zawGripBenefit,
  ZawLinkBenefit,
  ZawLinks,
  ZawLinksData,
  zawLinkBenefit,
  sortZawLinksByBenefit,
  ZawStrike,
  ZawStrikeData,
  Weapon,
} from "@/warframe/codex";
import "@/less/modular.less";
import { i18n } from "@/i18n";

type ModularKind = "kitgun" | "zaw";
type KitgunMode = "primary" | "secondary";
type GripFilter = "all" | KitgunMode;

const TEXT = {
  "zh-Hans": {
    chooseTitle: "选择组合武器",
    back: "返回组合武器类型",
    enter: "开始组装",
    kitgunName: "组合枪",
    kitgunSubtitle: "枪膛 · 握把 · 填弹器",
    kitgunDescription: "握把决定组合成主武器还是副武器；两种形态使用不同的 MOD 卡池。",
    zawName: "ZAW",
    zawSubtitle: "击打部 · 握柄部 · 环接部",
    zawDescription: "自由组装近战 ZAW，所有组合都使用近战 MOD 卡池。",
    kitgunMode: "握把类型",
    all: "全部",
    primary: "主武器",
    secondary: "副武器",
    gripRule: "握把决定成品类型。主武器握把：{primary}；副武器握把：{secondary}。",
    currentGripType: "当前形态",
    benefitCoefficient: "收益系数",
    radius: "范围",
    falloff: "衰减",
    kitgunModPool: "MOD 卡池",
  },
  "zh-Hant": {
    chooseTitle: "選擇組合武器",
    back: "返回組合武器類型",
    enter: "開始組裝",
    kitgunName: "組合槍",
    kitgunSubtitle: "槍膛 · 握把 · 填彈器",
    kitgunDescription: "握把決定組合成主武器還是副武器；兩種形態使用不同的 MOD 卡池。",
    zawName: "ZAW",
    zawSubtitle: "擊打部 · 握柄部 · 環接部",
    zawDescription: "自由組裝近戰 ZAW，所有組合都使用近戰 MOD 卡池。",
    kitgunMode: "握把類型",
    all: "全部",
    primary: "主武器",
    secondary: "副武器",
    gripRule: "握把決定成品類型。主武器握把：{primary}；副武器握把：{secondary}。",
    currentGripType: "目前形態",
    benefitCoefficient: "收益係數",
    radius: "範圍",
    falloff: "衰減",
    kitgunModPool: "MOD 卡池",
  },
  en: {
    chooseTitle: "Choose a modular weapon",
    back: "Back to modular weapon types",
    enter: "Start building",
    kitgunName: "Kitgun",
    kitgunSubtitle: "Chamber · Grip · Loader",
    kitgunDescription: "The Grip decides whether the result is a Primary or Secondary weapon; the two forms use different MOD pools.",
    zawName: "Zaw",
    zawSubtitle: "Strike · Grip · Links",
    zawDescription: "Assemble a melee Zaw freely; every combination uses the melee MOD pool.",
    kitgunMode: "Grip type",
    all: "All",
    primary: "Primary",
    secondary: "Secondary",
    gripRule: "The Grip decides the finished type. Primary Grips: {primary}; Secondary Grips: {secondary}.",
    currentGripType: "Current form",
    benefitCoefficient: "Benefit coefficient",
    radius: "Radius",
    falloff: "Falloff",
    kitgunModPool: "MOD pool",
  },
};

@Component({ emits: ["finish"] })
class ModularWeaponBuilder extends Vue {
  kind: ModularKind = null;
  gripFilter: GripFilter = "all";

  chamberList = KitgunChamberData;
  kitgunGripListAll = KitgunGripData;
  loaderList = KitgunLoaderData;
  strikeList = ZawStrikeData;
  zawGripList = ZawGripData;
  linksList = ZawLinksData;

  chamber: KitgunChamber = null;
  kitgunGrip: KitgunGrip = null;
  loader: KitgunLoader = null;
  strike: ZawStrike = null;
  zawGrip: ZawGrip = null;
  links: ZawLinks = null;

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
  get kinds() {
    return [
      {
        id: "kitgun" as ModularKind,
        glyph: this.zh ? "枪" : "K",
        name: this.L.kitgunName,
        subtitle: this.L.kitgunSubtitle,
        description: this.L.kitgunDescription,
      },
      {
        id: "zaw" as ModularKind,
        glyph: this.zh ? "刃" : "Z",
        name: this.L.zawName,
        subtitle: this.L.zawSubtitle,
        description: this.L.zawDescription,
      },
    ];
  }
  get kitgunGripList() {
    if (this.gripFilter === "all") return this.kitgunGripListAll;
    const wanted = this.gripFilter === "primary" ? "Primary" : "Secondary";
    return this.kitgunGripListAll.filter(grip => grip.type === wanted);
  }
  get kitgunGripBenefits(): Record<number, KitgunGripBenefit> {
    const result: Record<number, KitgunGripBenefit> = {};
    if (!this.chamber) return result;
    for (const grip of this.kitgunGripListAll) result[grip.index] = kitgunGripBenefit(this.chamber, grip);
    return result;
  }
  get zawGripBenefits(): Record<string, ZawGripBenefit> {
    const result: Record<string, ZawGripBenefit> = {};
    if (!this.strike) return result;
    for (const grip of this.zawGripList) result[grip.idx] = zawGripBenefit(this.strike, grip, this.links);
    return result;
  }
  get zawLinkBenefits(): Record<string, ZawLinkBenefit> {
    const result: Record<string, ZawLinkBenefit> = {};
    if (!this.strike || !this.zawGrip) return result;
    for (const link of this.linksList) result[link.idx] = zawLinkBenefit(this.strike, this.zawGrip, link);
    return result;
  }
  get zawLinksList() {
    return sortZawLinksByBenefit(this.strike, this.zawGrip, this.linksList);
  }
  /** 成品主/副武器由握把决定；未选握把时只作为枪膛预览的默认口径。 */
  get kitgunMode(): KitgunMode {
    if (this.kitgunGrip) return this.kitgunGrip.type === "Primary" ? "primary" : "secondary";
    return this.gripFilter === "primary" ? "primary" : "secondary";
  }
  get primaryGripNames() {
    return this.kitgunGripListAll
      .filter(grip => grip.type === "Primary")
      .map(grip => this.partName(grip))
      .join("、");
  }
  get secondaryGripNames() {
    return this.kitgunGripListAll
      .filter(grip => grip.type === "Secondary")
      .map(grip => this.partName(grip))
      .join("、");
  }
  get kitgunModeHint() {
    const rule = this.L.gripRule.replace("{primary}", this.primaryGripNames).replace("{secondary}", this.secondaryGripNames);
    if (!this.kitgunGrip) return rule;
    return `${rule} ${this.L.currentGripType}：${this.kitgunGripTypeLabel(this.kitgunGrip)}`;
  }
  get kitgunReady() {
    return !!(this.chamber && this.kitgunGrip && this.loader);
  }
  get zawReady() {
    return !!(this.strike && this.zawGrip && this.links);
  }
  get finished() {
    return this.kind === "kitgun" ? this.kitgunReady : this.zawReady;
  }
  get kitgun(): Kitgun {
    return this.chamber ? new Kitgun(this.chamber, this.kitgunGrip, this.loader) : null;
  }
  get zaw(): Zaw {
    return this.strike ? new Zaw(this.strike, this.zawGrip, this.links) : null;
  }
  get previewWeapon(): Weapon {
    return this.finished ? (this.kind === "kitgun" ? this.kitgun : this.zaw) : null;
  }
  get kitgunModPoolLabel() {
    if (!this.previewWeapon) return "";
    if (this.previewWeapon.tags.has("Shotgun")) return this.zh ? "霰弹枪" : "Shotgun";
    if (this.previewWeapon.tags.has("Rifle")) return this.zh ? "步枪" : "Rifle";
    return this.zh ? "副武器（手枪）" : "Secondary (pistol)";
  }
  get zawStance() {
    const zaw = this.previewWeapon as Zaw;
    return zaw?.stance || "Sword";
  }

  chooseKind(id: ModularKind) {
    this.kind = id;
  }
  switchGripFilter(value: string | number | boolean) {
    const filter = String(value) as GripFilter;
    this.gripFilter = filter === "primary" || filter === "secondary" ? filter : "all";
    // 筛选到另一类型时清掉不匹配的握把，避免“列表显示主武器、成品仍是副武器”。
    if (this.gripFilter !== "all" && this.kitgunGrip) {
      const wanted = this.gripFilter === "primary" ? "Primary" : "Secondary";
      if (this.kitgunGrip.type !== wanted) this.kitgunGrip = null;
    }
  }
  formatGripBenefitCoefficient(grip: KitgunGrip) {
    return (this.kitgunGripBenefits[grip.index]?.coefficient ?? 0).toFixed(1);
  }
  formatGripBenefitFormula(grip: KitgunGrip) {
    const benefit = this.kitgunGripBenefits[grip.index];
    if (!benefit) return "";
    const sign = benefit.damageAdd >= 0 ? "+" : "-";
    return `(${benefit.baseDamage} ${sign} ${Math.abs(benefit.damageAdd)}) × ${benefit.fireRate.toFixed(2)}`;
  }
  partName(part: { id: string; name: string }) {
    const key = `messages.${part.id}`;
    return i18n.te(key) ? i18n.t(key) : part.name;
  }
  pct(value: number) {
    return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(0)}%`;
  }
  signed(value: number, digits = 1) {
    return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
  }
  kitgunChamberSummary(item: KitgunChamber) {
    const crit = `${this.zh ? "暴击" : "Crit"} ${(item.critChance * 100).toFixed(0)}% · ${this.zh ? "触发" : "Status"} ${(item.procChance * 100).toFixed(0)}%`;
    if (!this.kitgunGrip && this.gripFilter === "all") {
      const primaryTotal = item.pdmgs.reduce((sum, [, value]) => sum + value, 0);
      const secondaryTotal = item.sdmgs.reduce((sum, [, value]) => sum + value, 0);
      return `${this.L.primary} ${primaryTotal} · ${this.L.secondary} ${secondaryTotal} · ${crit}`;
    }
    const dmgs = this.kitgunMode === "primary" ? item.pdmgs : item.sdmgs;
    const total = dmgs.reduce((sum, [, value]) => sum + value, 0);
    const types = dmgs.map(([type]) => i18n.t(`elements.${type}`)).join(" + ");
    return `${types} ${total} · ${crit}`;
  }
  kitgunGripTypeLabel(item: KitgunGrip) {
    const isPrimary = item.type === "Primary";
    const typeLabel = isPrimary ? this.L.primary : this.L.secondary;
    if (!this.chamber) return typeLabel;
    const data = Kitgun.loadGrip(this.chamber, item);
    const pool =
      data.type === "Shotgun" ? (this.zh ? "霰弹枪" : "Shotgun") : data.type === "Rifle" ? (this.zh ? "步枪" : "Rifle") : this.zh ? "手枪" : "Pistol";
    return `${typeLabel} · ${pool} MOD`;
  }
  kitgunGripSummary(item: KitgunGrip) {
    if (!this.chamber) {
      return item.type === "Primary" ? (this.zh ? "主武器握把" : "Primary grip") : this.zh ? "副武器握把" : "Secondary grip";
    }
    const data = Kitgun.loadGrip(this.chamber, item);
    return `${this.zh ? "伤害" : "Damage"} ${this.signed(data.dmgAdd, 0)} · ${this.zh ? "射速" : "Fire rate"} ${+(data.fireRate / 60).toFixed(2)} · ${this.zh ? "MOD" : "MODs"} ${
      data.type === "Shotgun" ? (this.zh ? "霰弹枪" : "Shotgun") : data.type === "Rifle" ? (this.zh ? "步枪" : "Rifle") : this.zh ? "副武器" : "Secondary"
    }`;
  }
  kitgunLoaderLines(item: KitgunLoader) {
    const data: any = this.chamber
      ? Kitgun.loadLoader(this.chamber, item)
      : {
          critDamage: item.critDamage,
          critChance: item.critChance,
          procChance: item.procChance,
          reload: item.reloadTime,
          magazine: null,
        };
    return [
      `${this.zh ? "暴伤" : "Crit Dmg"} ${data.critDamage + 2}x`,
      `${this.zh ? "暴击" : "Crit"} ${this.pct(data.critChance)}`,
      `${this.zh ? "触发" : "Status"} ${this.pct(data.procChance)}`,
      `${this.zh ? "装填" : "Reload"} ${this.signed(data.reload, 1)}s`,
      data.magazine != null ? `${this.zh ? "弹匣" : "Mag"} ${data.magazine}` : "",
    ].filter(Boolean);
  }
  zawDamage(strike: ZawStrike, grip: ZawGrip, links: ZawLinks) {
    if (!strike) return 0;
    const modify = grip?.twoHand ? strike.twoHand : strike.oneHand;
    return Math.round((224 + strike.dmg + (grip?.dmg || 0) + (links?.dmg || 0)) * modify.dmg);
  }
  zawGripType(grip: ZawGrip) {
    if (!this.strike) return grip.twoHand ? (this.zh ? "双手握柄" : "Two-handed grip") : this.zh ? "单手握柄" : "One-handed grip";
    return i18n.t(`zaw.${grip.twoHand ? this.strike.twoHand.type : this.strike.oneHand.type}`);
  }
  zawStrikeSummary(strike: ZawStrike) {
    const damage = this.zawDamage(strike, this.zawGrip, this.links);
    const crit = 10 + strike.crit + (this.links?.crit || 0);
    const status = 10 + strike.status + (this.links?.status || 0);
    return `${this.zh ? "伤害" : "Damage"} ${damage || "—"} · ${this.zh ? "暴击" : "Crit"} ${crit}% · ${this.zh ? "触发" : "Status"} ${status}%`;
  }
  zawGripSummary(grip: ZawGrip) {
    if (!this.strike) {
      return `${this.zh ? "伤害" : "Damage"} ${this.signed(grip.dmg, 0)} · ${this.zh ? "攻速" : "Speed"} ${this.signed(grip.speed, 0)}`;
    }
    const damage = this.zawDamage(this.strike, grip, this.links);
    const speed = (60 + this.strike.speed + grip.speed + (this.links?.speed || 0)) / 60;
    return `${this.zh ? "伤害" : "Damage"} ${damage} · ${this.zh ? "攻速" : "Speed"} ${speed.toFixed(2)}`;
  }
  formatZawGripBenefitCoefficient(grip: ZawGrip) {
    return (this.zawGripBenefits[grip.idx]?.coefficient ?? 0).toFixed(1);
  }
  formatZawGripBenefitFormula(grip: ZawGrip) {
    const benefit = this.zawGripBenefits[grip.idx];
    if (!benefit) return "";
    const sign = benefit.damageAdd >= 0 ? "+" : "-";
    return `(${benefit.baseDamage} ${sign} ${Math.abs(benefit.damageAdd)}) × ${benefit.attackSpeed.toFixed(2)}`;
  }
  formatZawLinkBenefitCoefficient(link: ZawLinks) {
    return (this.zawLinkBenefits[link.idx]?.coefficient ?? 0).toFixed(1);
  }
  formatZawLinkBenefitFormula(link: ZawLinks) {
    const benefit = this.zawLinkBenefits[link.idx];
    if (!benefit) return "";
    const sign = benefit.damageAdd >= 0 ? "+" : "-";
    return `(${benefit.baseDamage} ${sign} ${Math.abs(benefit.damageAdd)}) × ${benefit.attackSpeed.toFixed(2)}`;
  }
  zawLinksSummary(link: ZawLinks) {
    const strike = this.strike;
    if (!strike) return `${this.zh ? "伤害" : "Damage"} ${this.signed(link.dmg, 0)} · ${this.zh ? "攻速" : "Speed"} ${this.signed(link.speed, 0)}`;
    const grip = this.zawGrip;
    const damage = this.zawDamage(strike, grip, link);
    const speed = (60 + strike.speed + (grip?.speed || 0) + link.speed) / 60;
    const crit = 10 + strike.crit + link.crit;
    const status = 10 + strike.status + link.status;
    return `${this.zh ? "伤害" : "Damage"} ${damage} · ${this.zh ? "攻速" : "Speed"} ${speed.toFixed(2)} · ${this.zh ? "暴击" : "Crit"} ${crit}% · ${
      this.zh ? "触发" : "Status"
    } ${status}%`;
  }
  finish() {
    if (!this.finished) return;
    this.$emit("finish", this.previewWeapon);
  }
}

export default toNative(ModularWeaponBuilder);
</script>

<style lang="less">
.modularbuilder.modular-weapon {
  .modular-kind-picker {
    width: 100%;
  }
  .modular-kind-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 14px;
    padding: 4px 0 12px;
  }
  .modular-kind-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 7px;
    min-height: 200px;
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
      .modular-kind-enter {
        color: var(--el-color-primary);
      }
    }
    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
    }
  }
  .modular-kind-emblem {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font-size: 20px;
    font-weight: 700;
    color: #fff;
    background: linear-gradient(135deg, #4c9cff, #315bd8);
  }
  .modular-kind-card.zaw .modular-kind-emblem {
    background: linear-gradient(135deg, #e88b4f, #ad493f);
  }
  .modular-kind-name {
    font-size: 18px;
    font-weight: 700;
  }
  .modular-kind-sub {
    font-size: 12px;
    color: var(--el-color-primary);
  }
  .modular-kind-desc {
    flex: 1;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
  }
  .modular-kind-enter {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
  }
  .modular-builder-back {
    margin-bottom: 4px;
  }
  .modular-mode-switch {
    display: flex;
    align-items: center;
    align-content: center;
    gap: 10px;
    flex-wrap: wrap;
    margin: 4px 0 10px;
    padding: 10px 12px;
    border: 1px solid var(--el-color-primary-light-7);
    border-radius: 8px;
    background: var(--el-color-primary-light-9);
  }
  .modular-mode-title {
    font-weight: 600;
  }
  .modular-mode-hint {
    flex: 1 1 260px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
  .parthead {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 22px 0 12px;
    color: var(--el-text-color-primary);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.4;
    &::before {
      content: "";
      flex: 0 0 auto;
      width: 3px;
      height: 16px;
      border-radius: 2px;
      background: var(--el-color-primary);
    }
    &::after {
      content: "";
      flex: 1 1 auto;
      min-width: 24px;
      height: 1px;
      background: linear-gradient(90deg, var(--el-border-color), transparent);
    }
  }
  .modular-kind-picker > .parthead {
    margin-top: 4px;
  }
  .partlist .part {
    box-sizing: border-box;
    max-width: min(270px, 100%);
    height: auto;
    white-space: normal;
    .ant-radio {
      flex: 0 0 auto;
      margin-top: 4px;
    }
    .el-radio > span:last-child {
      flex: 1 1 auto;
      min-width: 0;
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .name,
    .type {
      overflow-wrap: anywhere;
      word-break: break-word;
    }
  }
  .partlist .part-box {
    min-width: 0;
    max-width: 100%;
  }
  .partlist .part .prop {
    max-width: 100%;
    font-size: 12px;
    line-height: 1.45;
    white-space: normal;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .partlist .part .benefit {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    margin-top: 7px;
    padding-top: 6px;
    border-top: 1px dashed var(--el-border-color);
    max-width: 100%;
  }
  .partlist .part .benefit-value {
    color: var(--el-color-primary);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.4;
  }
  .partlist .part .benefit-formula {
    color: var(--el-text-color-secondary);
    font-size: 11px;
    line-height: 1.35;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
