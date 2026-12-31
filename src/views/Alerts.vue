<template>
  <div class="alerts-page">
    <header class="alerts-header">
      <div class="alerts-heading">
        <h1 class="alerts-title">{{ $t("navigate.index") }}</h1>
        <p class="alerts-subtitle">{{ $t("alerting.subtitle") }}</p>
      </div>
      <div class="alerts-actions">
        <span class="alerts-updated">{{ $t("alerting.updatedAt") }} {{ updatedText }}</span>
        <button type="button" class="wf-btn" :disabled="updating" @click="updateStat">
          {{ updating ? $t("alerting.refreshing") : $t("alerting.refresh") }}
        </button>
      </div>
    </header>
    <p v-if="error" class="alerts-error">{{ error }}</p>

    <section class="cycle-grid" :aria-label="$t('alerting.cycleSection')">
      <article v-for="cycle in cycles" :key="cycle.key" class="cycle-card">
        <div class="cycle-name">{{ cycle.name }}</div>
        <div class="cycle-phase">{{ cycle.phase }}</div>
        <div class="cycle-time">{{ cycle.text }}</div>
      </article>
    </section>

    <div class="alerts-masonry">
      <!-- 突击 -->
      <section v-if="sortie.id" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="sortie" /> {{ $t("alerting.sortie") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(sortie.expiry) }}</span>
        </header>
        <div class="wf-panel-body">
          <div class="boss-line"><WfIcon :type="sortie.faction" /> {{ sortie.boss }}</div>
          <div v-for="(v, i) in sortie.variants" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title">{{ v.missionType }}</div>
              <div class="wf-row-sub">{{ v.node }}</div>
              <div class="wf-row-sub">{{ v.modifier }}</div>
            </div>
          </div>
        </div>
      </section>

      <!-- 执刑官猎杀 -->
      <section v-if="archonHunt" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="sortie" /> {{ $t("alerting.archonHunt") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(archonHunt.expiry) }}</span>
        </header>
        <div class="wf-panel-body">
          <div class="boss-line"><WfIcon :type="archonHunt.faction" /> {{ archonHunt.boss }}</div>
          <div v-for="(v, i) in archonHunt.missions" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title">{{ v.type }}</div>
              <div class="wf-row-sub">{{ v.node }}</div>
            </div>
          </div>
        </div>
      </section>

      <!-- 赏金 -->
      <section v-for="board in bountyBoards" :key="board.key" class="wf-panel">
        <header class="wf-panel-head">
          <h3>
            <WfIcon :type="board.icon" /> {{ $t(board.labelKey) }}
            <span v-if="board.source === 'oracle'" class="wf-badge" :title="$t('alerting.oracleSourceTip')">{{ $t("alerting.oracleSource") }}</span>
          </h3>
          <span v-if="board.expiry" class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(board.expiry) }}</span>
          <span v-else class="wf-panel-time">{{ $t("alerting.permanent") }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-if="!board.jobs.length" class="wf-note">{{ $t("alerting.noBountyJobs") }}</div>
          <template v-else>
            <div v-for="job in board.jobs" :key="job.id" class="bounty-job">
              <div class="bounty-job-head">
                <div class="wf-row-title">{{ job.type }}</div>
                <div class="bounty-job-meta">
                  <span v-if="job.enemyLevels.length">{{ job.enemyLevels.join(" - ") }} Lv</span>
                  <span v-if="job.minMR">MR {{ job.minMR }}</span>
                </div>
              </div>
              <div v-if="job.node" class="wf-row-sub">{{ job.node }}</div>
              <details v-if="job.rewards.length" class="bounty-rewards">
                <summary>{{ $t("alerting.rewards") }} · {{ job.rewards.length }}</summary>
                <div class="reward-list">
                  <span v-for="reward in job.rewards" :key="reward" class="reward-chip">{{ reward }}</span>
                </div>
              </details>
            </div>
            <div v-if="board.key === 'TauFornaxSyndicate'" class="wf-note">{{ $t("alerting.tauBountyNote") }}</div>
          </template>
          <div v-if="board.key === 'TauFornaxSyndicate' && !board.jobs.length" class="wf-note">{{ $t("alerting.tauBountyNote") }}</div>
          <div v-if="board.key === 'NightcapJournalSyndicate'" class="wf-note">{{ $t("alerting.deepminesNote") }}</div>
        </div>
      </section>

      <!-- 警报 -->
      <section v-if="alerts.length > 0" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="alert" /> {{ $t("alerting.alerts") }}</h3>
          <span class="wf-panel-time">{{ alerts.length }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in alerts" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title">{{ v.mission.type }}</div>
              <div class="wf-row-sub"><WfIcon :type="v.mission.faction" /> {{ v.mission.node }}</div>
              <div v-if="v.mission.reward && v.mission.reward.itemString" class="wf-row-sub">{{ v.mission.reward.itemString }}</div>
            </div>
            <div class="wf-row-side">{{ renderTime(v.expiry) }}</div>
          </div>
        </div>
      </section>

      <!-- S 船 -->
      <section v-if="sentientOutposts" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="sentient" /> {{ $t("alerting.sentientOutposts") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(sentientOutposts.activation, 0, 10800) }}</span>
        </header>
        <div class="wf-panel-body">
          <template v-if="sentientOutposts.active">
            <div class="wf-row-title">{{ sentientOutposts.mission.type || "???" }}</div>
            <div class="wf-row-sub"><WfIcon :type="sentientOutposts.mission.faction" /> {{ sentientOutposts.mission.node }}</div>
          </template>
          <div v-else class="wf-note">{{ $t("alerting.inactive") }}</div>
        </div>
      </section>

      <!-- 仲裁 -->
      <section v-if="arbitration && !arbitration.expired" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="arbitration" /> {{ $t("alerting.arbitration") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(arbitration.expiry) }}</span>
        </header>
        <div class="wf-panel-body">
          <div class="wf-row-title">{{ arbitration.type }}</div>
          <div class="wf-row-sub"><WfIcon :type="arbitration.enemy" /> {{ arbitration.node }}</div>
        </div>
      </section>

      <!-- 午夜电波 -->
      <section v-if="nightwave && nightwave.activeChallenges.length > 0" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="radio" /> {{ $t("alerting.nightwave") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(nightwave.expiry) }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in nightwave.activeChallenges" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title">{{ v.title }}</div>
              <div class="wf-row-sub">{{ v.desc }}</div>
            </div>
            <div class="wf-row-side">
              <div class="wf-row-title">{{ v.reputation }}</div>
              <div class="wf-row-sub">{{ v.type }}</div>
            </div>
          </div>
        </div>
      </section>

      <!-- 新闻 -->
      <section v-if="news.length > 0" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="earth" /> {{ $t("alerting.news") }}</h3>
          <span class="wf-panel-time">{{ news.length }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in visibleNews" :key="i" class="news-row">
            <a :href="v.link" target="_blank" rel="noopener noreferrer">{{ v.message }}</a>
          </div>
          <button v-if="news.length > 6" type="button" class="wf-btn ghost wf-more" @click="showAllNews = !showAllNews">
            {{ showAllNews ? $t("alerting.showLess") : $t("alerting.showMore") }}
          </button>
        </div>
      </section>

      <!-- 虚空商人 -->
      <section v-if="voidTrader" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="voidtrader" /> {{ $t("alerting.voidTrader") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(voidTrader.active ? voidTrader.expiry : voidTrader.activation) }}</span>
        </header>
        <div class="wf-panel-body">
          <div class="wf-row-title">{{ voidTrader.location }}</div>
          <details v-if="voidTrader.inventory && voidTrader.inventory.length > 0" class="bounty-rewards">
            <summary>{{ $t("alerting.inventory") }} · {{ voidTrader.inventory.length }}</summary>
            <div v-for="(v, i) in voidTrader.inventory" :key="i" class="wf-row">
              <div class="wf-row-main">{{ v.item }}</div>
              <div class="wf-row-side">{{ v.ducats }} / {{ v.credits }}</div>
            </div>
          </details>
        </div>
      </section>

      <!-- Prime 宝库商人 -->
      <section v-if="vaultTrader" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="voidtrader" /> {{ $t("alerting.primeVault") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(vaultTrader.expiry) }}</span>
        </header>
        <div class="wf-panel-body">
          <div class="wf-row-title">{{ vaultTrader.character }} · {{ vaultTrader.location }}</div>
          <details v-if="vaultTrader.inventory && vaultTrader.inventory.length > 0" class="bounty-rewards">
            <summary>{{ $t("alerting.inventory") }} · {{ vaultTrader.inventory.length }}</summary>
            <div v-for="(v, i) in vaultTrader.inventory" :key="i" class="wf-row">
              <div class="wf-row-main">{{ v.item }}</div>
              <div class="wf-row-side">{{ v.ducats }}</div>
            </div>
          </details>
        </div>
      </section>

      <!-- 赤毒 -->
      <section v-if="kuva.length > 0" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="kuva" /> {{ $t("alerting.kuva") }}</h3>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in kuva" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title">{{ v.type }}</div>
              <div class="wf-row-sub"><WfIcon :type="v.enemy" /> {{ v.node }}</div>
            </div>
            <div class="wf-row-side">{{ renderTime(v.expiry) }}</div>
          </div>
        </div>
      </section>

      <!-- 裂缝 -->
      <section v-if="fissures.length > 0" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="fissure" /> {{ $t("alerting.fissures") }}</h3>
          <span class="wf-panel-time">{{ fissures.length }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in visibleFissures" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title"><span class="wf-tier">{{ v.tier }}</span> {{ v.missionType }}</div>
              <div class="wf-row-sub"><WfIcon :type="v.enemy" /> {{ v.node }}</div>
            </div>
            <div class="wf-row-side">{{ renderTime(v.expiry) }}</div>
          </div>
          <button v-if="fissures.length > 6" type="button" class="wf-btn ghost wf-more" @click="showAllFissures = !showAllFissures">
            {{ showAllFissures ? $t("alerting.showLess") : $t("alerting.showMore") }}
          </button>
        </div>
      </section>

      <!-- 钢铁裂缝 -->
      <section v-if="steelFissures.length > 0" class="wf-panel steel-fissures">
        <header class="wf-panel-head">
          <h3><WfIcon type="steelpath" /> {{ $t("alerting.steelFissures") }}</h3>
          <span class="wf-panel-time">{{ steelFissures.length }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in visibleSteelFissures" :key="i" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title"><span class="wf-tier">{{ v.tier }}</span> {{ v.missionType }}</div>
              <div class="wf-row-sub"><WfIcon :type="v.enemy" /> {{ v.node }}</div>
            </div>
            <div class="wf-row-side">{{ renderTime(v.expiry) }}</div>
          </div>
          <button
            v-if="steelFissures.length > 6"
            type="button"
            class="wf-btn ghost wf-more"
            @click="showAllSteelFissures = !showAllSteelFissures"
          >
            {{ showAllSteelFissures ? $t("alerting.showLess") : $t("alerting.showMore") }}
          </button>
        </div>
      </section>

      <!-- 入侵 -->
      <section v-if="invasions.length > 0" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="invasion" /> {{ $t("alerting.invasion") }}</h3>
          <span class="wf-panel-time">{{ invasions.length }}</span>
        </header>
        <div class="wf-panel-body">
          <div v-for="(v, i) in visibleInvasions" :key="i" class="invasion-row">
            <div class="wf-row-title">{{ v.node }}</div>
            <div class="wf-row-sub">
              <span><WfIcon :type="v.attackingFaction" /> {{ v.attackerReward.itemString || "-" }}</span>
              <span><WfIcon :type="v.defendingFaction" /> {{ v.defenderReward.itemString || "-" }}</span>
            </div>
            <div class="wf-progress"><span :style="{ width: Math.min(100, Math.max(0, v.completion)) + '%' }"></span></div>
            <div class="wf-row-sub">{{ $t("alerting.progress") }} {{ v.completion.toFixed() }}%</div>
          </div>
          <button v-if="invasions.length > 6" type="button" class="wf-btn ghost wf-more" @click="showAllInvasions = !showAllInvasions">
            {{ showAllInvasions ? $t("alerting.showLess") : $t("alerting.showMore") }}
          </button>
        </div>
      </section>

      <!-- 钢铁之路 -->
      <section v-if="steelPath" class="wf-panel">
        <header class="wf-panel-head">
          <h3><WfIcon type="steelpath" /> {{ $t("alerting.steelpath") }}</h3>
          <span class="wf-panel-time">{{ $t("alerting.remaining") }} {{ renderTime(steelPath.expiry) }}</span>
        </header>
        <div class="wf-panel-body">
          <div class="wf-row-title">{{ $t("alerting.currentReward") }}</div>
          <div class="wf-row-sub">
            {{ steelPath.currentReward.name }} · {{ steelPath.currentReward.cost }} {{ $t("alerting.cost") }}
          </div>
          <div v-if="steelPath.incursions" class="wf-row">
            <div class="wf-row-main">
              <div class="wf-row-title">{{ $t("alerting.incursions") }}</div>
              <div class="wf-row-sub">{{ renderTime(steelPath.incursions.expiry) }}</div>
            </div>
          </div>
          <details v-if="steelPath.rotation && steelPath.rotation.length > 0" class="bounty-rewards">
            <summary>{{ $t("alerting.rotation") }}</summary>
            <div v-for="(v, i) in steelPath.rotation" :key="i" class="wf-row">
              <div class="wf-row-main">{{ v.name }}</div>
              <div class="wf-row-side">{{ v.cost }}</div>
            </div>
          </details>
        </div>
      </section>
    </div>
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import Axios from "axios";
import { camelCase } from "lodash-es";
import { WorldStat, BountyBoard } from "@/warframe/worldstat";
import { CetusTime, FortunaTime, CambionTime, EarthTime, ZarimanTime, DuviriTime } from "@/warframe/gametime";
import { BOUNTY_REWARDS, DEEPMINES_REWARDS, type BountyRewardTier } from "@/warframe/codex/bountyrewards.data";
import { Translator } from "@/warframe/translate";
import "../less/alert.less";

interface WarframeTime {
  isDay: boolean;
  phase: string;
  text: string;
}
interface BountyJobView {
  id: string;
  type: string;
  node: string;
  enemyLevels: number[];
  minMR?: number;
  rewards: string[];
  source: "worldstate" | "oracle" | "static";
}
interface BountyBoardView {
  key: string;
  labelKey: string;
  icon: string;
  expiry: string;
  source: "worldstate" | "oracle" | "static";
  jobs: BountyJobView[];
}

const BOARDS = [
  { key: "Ostrons", labelKey: "alerting.ostrons", icon: "ostrons" },
  { key: "Solaris United", labelKey: "alerting.solarisUnited", icon: "fortuna" },
  { key: "NightcapJournalSyndicate", labelKey: "alerting.deepmines", icon: "fortuna" },
  { key: "Entrati", labelKey: "alerting.entrati", icon: "entrati" },
  { key: "The Holdfasts", labelKey: "alerting.holdfasts", icon: "world" },
  { key: "Cavia", labelKey: "alerting.cavia", icon: "entrati" },
  { key: "The Hex", labelKey: "alerting.hex", icon: "tenno" },
  { key: "TauFornaxSyndicate", labelKey: "alerting.tauFornax", icon: "world" },
];
const ORACLE_BOARDS: Record<string, string> = {
  ZarimanSyndicate: "The Holdfasts",
  EntratiLabSyndicate: "Cavia",
  HexSyndicate: "The Hex",
};

function humanizeChallenge(tail: string) {
  const cleaned = tail.replace(/(VeryHard|Hard|Easy|Normal)?(Challenge)?$/, "");
  return (
    cleaned
      .replace(/^Tau/, "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .trim() || tail
  );
}

@Component
class Alerts extends Vue {
  cetusTime: WarframeTime = { isDay: true, phase: "黎明", text: "00:00" };
  fortunaTime: WarframeTime = { isDay: true, phase: "黎明", text: "00:00" };
  cambionTime: WarframeTime = { isDay: true, phase: "黎明", text: "00:00" };
  earthTime: WarframeTime = { isDay: true, phase: "黎明", text: "00:00" };
  zarimanTime: WarframeTime = { isDay: true, phase: "", text: "00:00" };
  duviriTime: WarframeTime = { isDay: true, phase: "", text: "00:00" };
  timerID: number;
  statID: number;
  updating = false;
  loading = true;
  error = "";
  lastUpdated: Date = null;
  stat: WorldStat = new WorldStat();
  seconds = ~~(Date.now() / 1e3);
  sortie: any = this.stat.sortie;
  alerts: any[] = [];
  news: any[] = [];
  fissures: any[] = [];
  steelFissures: any[] = [];
  invasions: any[] = [];
  voidTrader: any = null;
  vaultTrader: any = null;
  nightwave: any = null;
  kuva: any[] = [];
  arbitration: any = null;
  sentientOutposts: any = null;
  archonHunt: any = null;
  steelPath: any = null;
  bountyBoards: BountyBoardView[] = [];
  oracle: any = null;
  showAllFissures = false;
  showAllSteelFissures = false;
  showAllNews = false;
  showAllInvasions = false;

  get platform(): string {
    return this.$store.getters.platform;
  }
  get updatedText() {
    if (!this.lastUpdated) return "--";
    return this.lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
  get cycles() {
    return [
      { key: "earth", name: this.$t("time.earth"), phase: this.earthTime.phase, text: this.earthTime.text },
      { key: "cetus", name: this.$t("time.cetus"), phase: this.cetusTime.phase, text: this.cetusTime.text },
      { key: "fortuna", name: this.$t("time.fortuna"), phase: this.fortunaTime.phase, text: this.fortunaTime.text },
      { key: "cambion", name: this.$t("time.cambion"), phase: this.cambionTime.phase, text: this.cambionTime.text },
      { key: "zariman", name: this.$t("time.zariman"), phase: this.zarimanTime.phase, text: this.zarimanTime.text },
      { key: "duviri", name: this.$t("time.duviri"), phase: this.duviriTime.phase, text: this.duviriTime.text },
    ];
  }
  get visibleFissures() {
    return this.showAllFissures ? this.fissures : this.fissures.slice(0, 6);
  }
  get visibleSteelFissures() {
    return this.showAllSteelFissures ? this.steelFissures : this.steelFissures.slice(0, 6);
  }
  get visibleNews() {
    return this.showAllNews ? this.news : this.news.slice(0, 6);
  }
  get visibleInvasions() {
    return this.showAllInvasions ? this.invasions : this.invasions.slice(0, 6);
  }

  renderTime(time: string, offset?: number, period?: number) {
    let sec = ~~(Date.parse(time) / 1e3) - this.seconds;
    if (offset) sec += offset;
    if (period) while (sec < 0) sec += period;
    if (sec < 0) return "00:00:00";
    let min = ~~(sec / 60);
    let hou = ~~(min / 60);
    let day = ~~(hou / 24);
    hou = hou % 24;
    min = min % 60;
    sec = sec % 60;
    return `${day !== 0 ? day + ":" : ""}${hou < 10 ? "0" + hou : hou}:${min < 10 ? "0" + min : min}:${sec < 10 ? "0" + sec : sec}`;
  }

  beforeMount() {
    this.updateTime();
    this.timerID = setInterval(() => this.updateTime(), 1000) as any;
    this.updateStat();
    this.statID = setInterval(() => this.updating || this.updateStat(), 6e4) as any;
  }
  beforeDestroy() {
    clearInterval(this.timerID);
    clearInterval(this.statID);
  }

  updateStat() {
    if (this.updating) return;
    this.updating = true;
    this.error = "";
    this.stat.platform = this.platform;
    this.stat
      .fetch()
      .then(() => {
        this.sortie = this.stat.sortie;
        this.alerts = this.stat.alerts;
        this.news = this.stat.news;
        this.fissures = this.stat.fissures;
        this.steelFissures = this.stat.steelFissures;
        this.invasions = this.stat.invasions;
        this.voidTrader = this.stat.voidTrader;
        this.vaultTrader = this.stat.vaultTrader;
        this.nightwave = this.stat.nightwave;
        this.kuva = this.stat.kuva || [];
        this.arbitration = this.stat.arbitration;
        this.sentientOutposts = this.stat.sentientOutposts;
        this.archonHunt = this.stat.archonHunt;
        this.steelPath = this.stat.steelPath;
        this.calibrateCycles();
        this.bountyBoards = this.buildBountyBoards(this.stat.bountyBoards, this.oracle);
        this.lastUpdated = new Date();
        this.loading = false;
        this.updating = false;
        this.$nextTick(() => this.updateTime());
        this.loadOracle();
      })
      .catch(e => {
        console.log(e);
        this.error = this.$t("alerting.loadError") as string;
        this.updating = false;
        setTimeout(() => {
          if (!this.updating) this.updateStat();
        }, 3000);
      });
  }

  loadOracle() {
    Axios.get("https://oracle.browse.wf/bounty-cycle", { timeout: 10e3 })
      .then(re => {
        if (!re.data) return;
        this.oracle = re.data;
        this.bountyBoards = this.buildBountyBoards(this.stat.bountyBoards, this.oracle);
      })
      .catch(() => {});
  }

  calibrateCycles() {
    if (this.stat.cetusCycle) CetusTime.calibration(this.stat.cetusCycle.expiry, this.stat.cetusCycle.isDay);
    if (this.stat.zarimanCycle) ZarimanTime.calibration(this.stat.zarimanCycle.expiry, this.stat.zarimanCycle.isCorpus);
    if (this.stat.duviriCycle) DuviriTime.calibration(this.stat.duviriCycle.expiry, this.stat.duviriCycle.state);
  }

  buildBountyBoards(rawBoards: BountyBoard[], oracle: any): BountyBoardView[] {
    const rawMap = new Map(rawBoards.map(v => [v.key, v]));
    const oracleBoards = oracle?.bounties || {};
    const oracleExpiry = oracle?.expiry ? new Date(oracle.expiry).toISOString() : "";
    return (BOARDS as any[])
      .map(meta => {
        const raw = rawMap.get(meta.key);
        const oracleKey = Object.keys(ORACLE_BOARDS).find(k => ORACLE_BOARDS[k] === meta.key);
        const oracleJobs = oracleKey ? oracleBoards[oracleKey] : null;
        let source: "worldstate" | "oracle" | "static" = "worldstate";
        let jobs: BountyJobView[] = [];
        let expiry = raw?.expiry || "";
        if (Array.isArray(oracleJobs) && oracleJobs.length > 0) {
          source = "oracle";
          expiry = oracleExpiry || expiry;
          jobs = oracleJobs.map((job: any, index: number) => this.oracleJob(job, meta.key, index));
        } else if (raw?.jobs?.length) {
          jobs = raw.jobs.map((job: any, index: number) => this.worldstateJob(job, meta.key, index));
        }
        // 深矿赏金是常驻任务；官方世界状态只下发 Nightcap 的轮换种子，不下发任务列表。
        if (meta.key === "NightcapJournalSyndicate" && jobs.length === 0) {
          jobs = this.deepminesJobs();
          expiry = "";
          source = "static";
        }
        if (meta.key !== "TauFornaxSyndicate" && jobs.length === 0) return null;
        return { ...meta, expiry, source, jobs } as BountyBoardView;
      })
      .filter(Boolean) as BountyBoardView[];
  }

  worldstateJob(job: any, boardKey: string, index: number): BountyJobView {
    const list = job.rewardPoolDrops?.length ? job.rewardPoolDrops.map((v: any) => v.item) : job.rewardPool || [];
    return {
      id: job.id || `${boardKey}-${index}`,
      type: job.type || "",
      node: job.node || "",
      enemyLevels: job.enemyLevels || [],
      minMR: job.minMR,
      rewards: Array.from(new Set<string>(list.filter(Boolean))),
      source: "worldstate",
    };
  }

  oracleJob(job: any, boardKey: string, index: number): BountyJobView {
    const tail = (job.challenge || "").split("/").pop() || "";
    const tier = this.oracleRewardTier(boardKey, index);
    const rotation = this.oracle?.rot;
    const rewards =
      tier && Object.keys(tier.rotations).length
        ? (rotation && tier.rotations[rotation]?.length ? tier.rotations[rotation] : Object.values(tier.rotations).find(list => list.length) || [])
        : [];
    return {
      id: `${boardKey}-oracle-${index}`,
      type: this.challengeLabel(tail),
      node: this.stat.nodeNameTranslate(job.node || "") || job.node || "",
      enemyLevels: tier?.levels || [],
      rewards: Array.from(new Set(rewards.map(name => this.rewardName(name)))),
      source: "oracle",
    };
  }

  oracleRewardTier(boardKey: string, index: number): BountyRewardTier | undefined {
    const table =
      boardKey === "The Holdfasts"
        ? BOUNTY_REWARDS.zariman
        : boardKey === "Cavia"
          ? BOUNTY_REWARDS.entratiLab
          : boardKey === "The Hex"
            ? BOUNTY_REWARDS.hex
            : null;
    return table?.[index];
  }

  rewardName(name: string) {
    return Translator.getLocText(name);
  }

  deepminesJobs(): BountyJobView[] {
    return [
      {
        id: "Nightcap-CritterLiberation",
        type: this.$t("alerting.deepminesCritterLiberation") as string,
        node: this.$t("alerting.deepminesAreaLab") as string,
        enemyLevels: [30, 40],
        rewards: DEEPMINES_REWARDS.critterLiberation.map(name => this.rewardName(name)),
        source: "static",
      },
      {
        id: "Nightcap-CorporateRestructuring",
        type: this.$t("alerting.deepminesCorporateRestructuring") as string,
        node: this.$t("alerting.deepminesAreaForwardBase") as string,
        enemyLevels: [30, 40],
        rewards: DEEPMINES_REWARDS.corporateRestructuring.map(name => this.rewardName(name)),
        source: "static",
      },
      {
        id: "Nightcap-WeedTheGarden",
        type: this.$t("alerting.deepminesWeedTheGarden") as string,
        node: this.$t("alerting.deepminesAreaGarden") as string,
        enemyLevels: [30, 40],
        rewards: DEEPMINES_REWARDS.weedTheGarden.map(name => this.rewardName(name)),
        source: "static",
      },
    ];
  }

  challengeLabel(tail: string) {
    const key = "alerting.challengeLabels." + camelCase(tail);
    const translated = this.$te(key) ? this.$t(key) : "";
    return translated || humanizeChallenge(tail);
  }

  updateTime() {
    this.seconds = ~~(Date.now() / 1e3);
    this.cetusTime = { isDay: CetusTime.isDay, phase: CetusTime.phaseText, text: CetusTime.text };
    this.fortunaTime = { isDay: FortunaTime.isDay, phase: FortunaTime.phaseText, text: FortunaTime.text };
    this.cambionTime = { isDay: CambionTime.isDay, phase: CambionTime.phaseText, text: CambionTime.text };
    this.earthTime = { isDay: EarthTime.isDay, phase: EarthTime.phaseText, text: EarthTime.text };
    this.zarimanTime = { isDay: true, phase: ZarimanTime.phaseText, text: ZarimanTime.text };
    this.duviriTime = { isDay: true, phase: DuviriTime.phaseText, text: DuviriTime.text };
  }
}

export default toNative(Alerts);
</script>
