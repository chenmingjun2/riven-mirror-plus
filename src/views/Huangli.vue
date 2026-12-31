<template>
  <div class="huangli-page">
    <header class="hl-top">
      <div>
        <h1 class="hl-title">{{ $t("huangli.title") }}</h1>
        <p class="hl-subtitle">{{ $t("huangli.subtitle") }}</p>
      </div>
      <div class="hl-actions">
        <button type="button" class="hl-btn" :aria-label="$t('huangli.prevDay')" @click="shiftDay(-1)">‹</button>
        <button type="button" class="hl-btn" @click="goToday">{{ $t("huangli.backToday") }}</button>
        <button type="button" class="hl-btn" :aria-label="$t('huangli.nextDay')" @click="shiftDay(1)">›</button>
        <button type="button" class="hl-btn primary" @click="copyFortune">{{ $t("huangli.copy") }}</button>
      </div>
    </header>

    <div class="hl-date">{{ $t("huangli.todayis") }} {{ $d(selectedDate, "weekday") }}</div>

    <div class="hl-grid">
      <section class="hl-card hl-main">
        <div class="hl-events">
          <div class="hl-event good">
            <div class="hl-event-title">{{ $t("huangli.goodfor") }}</div>
            <div class="hl-event-list">
              <div v-for="good in goods" :key="good.name" class="hl-event-item">
                <div class="hl-event-name">{{ good.name }}</div>
                <div class="hl-event-desc">{{ good.good }}</div>
              </div>
            </div>
          </div>
          <div class="hl-event bad">
            <div class="hl-event-title">{{ $t("huangli.badfor") }}</div>
            <div class="hl-event-list">
              <div v-for="bad in bads" :key="bad.name" class="hl-event-item">
                <div class="hl-event-name">{{ bad.name }}</div>
                <div class="hl-event-desc">{{ bad.bad }}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="hl-lines">
          <div class="hl-line">
            <span class="hl-line-label">{{ $t("huangli.faceto") }}</span>
            <strong class="hl-line-value">{{ directionString }}</strong>
            <span class="hl-line-note">{{ $t("huangli.facetoNote") }}</span>
          </div>
          <div class="hl-line">
            <span class="hl-line-label">{{ $t("huangli.planet") }}</span>
            <strong class="hl-line-value">{{ starsString }}</strong>
            <span class="hl-line-note">{{ $t("huangli.planetNote") }}</span>
          </div>
          <div class="hl-line">
            <span class="hl-line-label">{{ $t("huangli.lucky") }}</span>
            <strong class="hl-line-value dalao">{{ dalaoValue }}</strong>
          </div>
        </div>
      </section>

      <aside class="hl-card hl-side">
        <h2 class="hl-card-title">{{ $t("huangli.cycles") }}</h2>
        <div class="hl-cycles">
          <div v-for="cycle in cycles" :key="cycle.key" class="hl-cycle">
            <span class="hl-cycle-name">{{ cycle.name }}</span>
            <span class="hl-cycle-phase">{{ cycle.phase }}</span>
            <span class="hl-cycle-time">{{ cycle.text }}</span>
          </div>
        </div>

        <h2 class="hl-card-title">{{ $t("huangli.luckyItems") }}</h2>
        <div class="hl-lucky-grid">
          <div class="hl-lucky">
            <span>{{ $t("huangli.luckyWarframe") }}</span>
            <strong>{{ luckyWarframe }}</strong>
          </div>
          <div class="hl-lucky">
            <span>{{ $t("huangli.luckyWeapon") }}</span>
            <strong>{{ luckyWeapon }}</strong>
          </div>
        </div>
        <p class="hl-tip">{{ $t("huangli.tip") }}</p>
      </aside>
    </div>
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { copyText } from "@/service/clipboard";
import { CetusTime, EarthTime, FortunaTime, CambionTime, ZarimanTime, DuviriTime } from "@/warframe/gametime";

// 伪随机
function random(dayseed: number, indexseed: number) {
  let n = dayseed % 11117;
  for (let i = 0; i < 100 + indexseed; i++) {
    n = n * n;
    n = n % 11117;
  }
  return n;
}

interface Activitie {
  name: string;
  good: string;
  bad: string;
  weekend?: boolean;
}
const directions = ["北方", "东北方", "东方", "东南方", "南方", "西南方", "西方", "西北方"];
const activities = [
  { name: "泡澡", good: "会连出稀有遗物", bad: "泡着到一半队友全部掉线了" },
  { name: "水专精", good: "队友辅助得很舒服，一把就水完了", bad: "队友会挂机，打得很难受" },
  { name: "狩猎夜灵", good: "出个充沛不在话下", bad: "全是非洲车" },
  { name: "挖武器", good: "会发现以前没发现的好东西", bad: "福马丢进去发现是个垃圾" },
  { name: "挖战甲", good: "会发现从未发现过的新玩法", bad: "福马丢进去发现是个垃圾" },
  { name: "洗紫卡", good: "几下就洗出不错的属性", bad: "可能导致失去信心" },
  { name: "洗%f的紫卡", good: "运气不错", bad: "可能导致失去信心" },
  { name: "开紫卡", good: "会出自己很想要的卡", bad: "开出来的都是垃圾" },
  { name: "砸核桃", good: "出金概率很高", bad: "光辉都会出福马" },
  { name: "使用%w", good: "你看起来更有品位", bad: "别人会觉得你在装逼" },
  { name: "打突击", good: "不是紫卡就是传核", bad: "不是雕像就是加成" },
  { name: "打执刑官猎杀", good: "赋能和源力石稳稳到手", bad: "又是已经溢出的那一个" },
  { name: "打钢铁之路", good: "赤毒和钢铁精华双收", bad: "加成轮换到了最不需要的" },
  { name: "刷双衍王境", good: "王令越叠越顺", bad: "开图遇到一堆解谜" },
  { name: "打赏金", good: "奖励一路出金", bad: "跑完只给了现金" },
  { name: "收东西", good: "能收到很便宜的东西", bad: "收了半天全是奸商" },
  { name: "卖东西", good: "非常畅销", bad: "完全没人理" },
  { name: "刷垃圾", good: "保底都是45币", bad: "打了半天全是15币" },
  { name: "收垃圾", good: "下回奸商会带好东西", bad: "都是些15的垃圾" },
  { name: "刷洪潮", good: "今天猫的心情不错", bad: "猫根本不会叫" },
  { name: "打超过%l波无尽", good: "连金传说", bad: "什么都不出" },
  { name: "去%a水", good: "别人觉得你是个大佬", bad: "今天杠精很多" },
  { name: "逛B站", good: "会发现不错的东西", bad: "满眼广告区大佬", weekend: true },
  { name: "作死", good: "在大佬群中七进七出", bad: "除非你活够了，死得早点没关系" },
] as Activitie[];

const warframes = [
  "黑咖喱",
  "Ash",
  "Atlas",
  "Banshee",
  "Baruuk",
  "Caliban",
  "Chroma",
  "Citrine",
  "Cyte-09",
  "Dagath",
  "Ember",
  "Equinox",
  "Excalibur",
  "Frost",
  "Gara",
  "Gyre",
  "Harrow",
  "Hydroid",
  "Inaros",
  "Ivara",
  "Jade",
  "Khora",
  "Kullervo",
  "Lavos",
  "Limbo",
  "Loki",
  "Mag",
  "Mesa",
  "Mirage",
  "Nekros",
  "Nezha",
  "Nidus",
  "Nova",
  "Nyx",
  "Oberon",
  "Octavia",
  "Oraxia",
  "Protea",
  "Qorvex",
  "Revenant",
  "Rhino",
  "Saryn",
  "Sevagoth",
  "Styanax",
  "Titania",
  "Trinity",
  "Valkyr",
  "Vauban",
  "Volt",
  "Voruna",
  "Wisp",
  "Wukong",
  "Xaku",
  "Yareli",
  "Zephyr",
];
const weapons = "兰卡,狂鲨,金工火神,奥堤克光子枪,苏普拉,绝路,双簧管,铁晶磁轨炮,安培克斯,沙皇,楞次弓,席芭莉丝,斯特朗,野猪,碎裂者,科林斯,食人鱼,循环离子枪,雷克斯双枪,悦音Prime,暗杀者,弧电离子枪,布拉克,嵴椎节鞭,提佩多,玻之武杖,怯薛,西亚什,瘟疫 克里帕丝,欧玛,关刀,托里德,视使之触,逐枭,奏凯,凤殁,邪莫斯,天穹之顶".split(
  ","
);
const areas = ["贴吧", "氏族", "区域频道", "联盟"];
const stars = "水星,金星,地球,月球,火星,火卫一,谷神星,木星,欧罗巴,土星,天王星,海王星,冥王星,赛德娜,阋神星,虚空,扎里曼".split(",");

@Component
class Huangli extends Vue {
  selectedDate = new Date();
  seconds = ~~(Date.now() / 1e3);
  timerID: any;
  goods: Activitie[] = [];
  bads: Activitie[] = [];

  get iday() {
    return this.selectedDate.getFullYear() * 10000 + (this.selectedDate.getMonth() + 1) * 100 + this.selectedDate.getDate();
  }
  get directionString() {
    return directions[random(this.iday, 55) % directions.length];
  }
  get starsString() {
    return stars[random(this.iday, 233) % stars.length];
  }
  get dalaoValue() {
    return Array(5)
      .fill("")
      .map((_, o) => (o <= random(this.iday, 18) % 6 ? "★" : "☆"))
      .join("");
  }
  get luckyWarframe() {
    return warframes[random(this.iday, 101) % warframes.length];
  }
  get luckyWeapon() {
    return weapons[random(this.iday, 202) % weapons.length];
  }
  get cycles() {
    void this.seconds;
    return [
      { key: "earth", name: this.$t("time.earth"), phase: EarthTime.phaseText, text: EarthTime.text },
      { key: "cetus", name: this.$t("time.cetus"), phase: CetusTime.phaseText, text: CetusTime.text },
      { key: "fortuna", name: this.$t("time.fortuna"), phase: FortunaTime.phaseText, text: FortunaTime.text },
      { key: "cambion", name: this.$t("time.cambion"), phase: CambionTime.phaseText, text: CambionTime.text },
      { key: "zariman", name: this.$t("time.zariman"), phase: ZarimanTime.phaseText, text: ZarimanTime.text },
      { key: "duviri", name: this.$t("time.duviri"), phase: DuviriTime.phaseText, text: DuviriTime.text },
    ];
  }

  beforeMount() {
    this.refreshFortune();
  }
  mounted() {
    this.timerID = setInterval(() => {
      this.seconds = ~~(Date.now() / 1e3);
    }, 1000);
  }
  beforeDestroy() {
    clearInterval(this.timerID);
  }

  refreshFortune() {
    this.goods = [];
    this.bads = [];
    let numGood = (random(this.iday, 56) % 3) + 1;
    let numBad = (random(this.iday, 33) % 3) + 1;
    let eventArr = this.pickRandomActivity(numGood + numBad);
    for (var i = 0; i < numGood; i++) this.goods.push(eventArr[i]);
    for (var i = 0; i < numBad; i++) this.bads.push(eventArr[numGood + i]);
  }

  shiftDay(delta: number) {
    const d = this.selectedDate;
    this.selectedDate = new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
    this.refreshFortune();
  }
  goToday() {
    this.selectedDate = new Date();
    this.refreshFortune();
  }

  // 从 activities 中随机挑选 size 个
  pickRandomActivity(size: number) {
    let picked_events = this.pickRandom(activities, size);
    for (var i = 0; i < picked_events.length; i++) {
      picked_events[i] = this.parse(picked_events[i]);
    }
    return picked_events;
  }

  pickRandom(array: Activitie[], size: number) {
    let result: Activitie[] = [];
    for (var i = 0; i < array.length; i++) result.push(array[i]);
    for (var j = 0; j < array.length - size; j++) {
      var index = random(this.iday, j) % result.length;
      result.splice(index, 1);
    }
    return result;
  }

  parse(event: Activitie) {
    var result = { name: event.name, good: event.good, bad: event.bad } as Activitie;
    if (result.name.indexOf("%w") != -1) result.name = result.name.replace("%w", warframes[random(this.iday, 11) % warframes.length]);
    if (result.name.indexOf("%f") != -1) result.name = result.name.replace("%f", weapons[random(this.iday, 51) % weapons.length]);
    if (result.name.indexOf("%a") != -1) result.name = result.name.replace("%a", areas[random(this.iday, 35) % areas.length]);
    if (result.name.indexOf("%l") != -1) result.name = result.name.replace("%l", ((random(this.iday, 12) % 12) + 5).toString());
    return result;
  }

  async copyFortune() {
    const lines = [
      this.$t("huangli.title") as string,
      `${this.$t("huangli.todayis")} ${this.$d(this.selectedDate, "weekday")}`,
      "",
      `${this.$t("huangli.goodfor")}：`,
      ...this.goods.map(v => `${v.name} — ${v.good}`),
      "",
      `${this.$t("huangli.badfor")}：`,
      ...this.bads.map(v => `${v.name} — ${v.bad}`),
      "",
      `${this.$t("huangli.faceto")}${this.directionString} ${this.$t("huangli.facetoNote")}`,
      `${this.$t("huangli.planet")}${this.starsString} ${this.$t("huangli.planetNote")}`,
      `${this.$t("huangli.lucky")}${this.dalaoValue}`,
      `${this.$t("huangli.luckyWarframe")}：${this.luckyWarframe}`,
      `${this.$t("huangli.luckyWeapon")}：${this.luckyWeapon}`,
    ];
    const ok = await copyText(lines.join("\n"));
    if (ok) this.$message.success(this.$t("huangli.copied") as string);
    else this.$message.warning(this.$t("huangli.copyFailed") as string);
  }
}

export default toNative(Huangli);
</script>

<style lang="less">
@import "../less/common.less";

.huangli-page {
  margin: 0 !important;
  padding: 26px 28px 48px;
  box-sizing: border-box;
  color: var(--text_grey);
  font-size: 14px;
}

.hl-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.hl-title {
  margin: 0;
  color: var(--text_main);
  font-size: 26px;
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.hl-subtitle {
  margin: 6px 0 0;
  color: var(--text_halfgrey);
  font-size: 13px;
}

.hl-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hl-btn {
  min-height: 34px;
  padding: 7px 12px;
  border: 1px solid var(--theme_border);
  border-radius: 10px;
  background: var(--theme_back);
  color: var(--text_main);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
  &:hover {
    border-color: var(--theme_main);
    color: var(--theme_main);
  }
  &.primary {
    border-color: var(--theme_primary);
    background: var(--theme_primary);
    color: #fff;
    font-weight: 600;
  }
}

.hl-date {
  margin-bottom: 18px;
  color: var(--text_halfgrey);
  font-size: 14px;
}

.hl-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 1fr);
  gap: 20px;
  align-items: start;
}

.hl-card {
  border: 1px solid var(--theme_border);
  border-radius: 16px;
  background: var(--theme_back);
  box-shadow: 0 1px 2px var(--shadow);
  overflow: hidden;
}

.hl-main {
  padding: 18px;
}

.hl-events {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.hl-event {
  overflow: hidden;
  border-radius: 12px;
  &.good {
    background: var(--theme_hover);
    .hl-event-title {
      color: var(--theme_main);
    }
  }
  &.bad {
    background: var(--theme_mainback);
    .hl-event-title {
      color: var(--text_error);
    }
  }
}

.hl-event-title {
  padding: 11px 14px 8px;
  font-size: 18px;
  font-weight: 700;
}

.hl-event-list {
  padding: 0 14px 14px;
}

.hl-event-item {
  padding: 8px 0;
  border-top: 1px solid var(--theme_border);
  &:first-child {
    border-top: 0;
  }
}

.hl-event-name {
  color: var(--text_main);
  font-size: 14px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.hl-event-desc {
  margin-top: 3px;
  color: var(--text_halfgrey);
  font-size: 12px;
  line-height: 1.55;
}

.hl-lines {
  margin-top: 16px;
  border-top: 1px solid var(--theme_border);
}

.hl-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 0;
  border-bottom: 1px solid var(--theme_border);
  &:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
}

.hl-line-label {
  color: var(--text_halfgrey);
  font-size: 12px;
}

.hl-line-value {
  color: var(--theme_main);
  font-size: 16px;
  &.dalao {
    color: var(--theme_primary);
    letter-spacing: 2px;
  }
}

.hl-line-note {
  color: var(--text_halfgrey);
  font-size: 12px;
}

.hl-side {
  padding: 18px;
}

.hl-card-title {
  margin: 0 0 12px;
  color: var(--text_main);
  font-size: 15px;
  font-weight: 650;
}

.hl-cycles {
  margin-bottom: 20px;
}

.hl-cycle {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--theme_border);
  &:last-child {
    border-bottom: 0;
  }
}

.hl-cycle-name {
  flex: 1;
  color: var(--text_main);
  font-size: 13px;
  font-weight: 500;
}

.hl-cycle-phase {
  color: var(--theme_main);
  font-size: 12px;
  font-weight: 600;
}

.hl-cycle-time {
  color: var(--text_halfgrey);
  font-family: SAOUI, monospace;
  font-size: 15px;
  letter-spacing: 0.5px;
}

.hl-lucky-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.hl-lucky {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--theme_border);
  border-radius: 10px;
  background: var(--theme_mainback);
  span {
    color: var(--text_halfgrey);
    font-size: 11px;
  }
  strong {
    color: var(--text_main);
    font-size: 14px;
    overflow-wrap: anywhere;
  }
}

.hl-tip {
  margin: 16px 0 0;
  color: var(--text_halfgrey);
  font-size: 12px;
  text-align: right;
}

@media only screen and (max-width: 800px) {
  .huangli-page {
    padding: 16px 14px 32px;
  }
  .hl-grid {
    grid-template-columns: 1fr;
  }
}

@media only screen and (max-width: 520px) {
  .hl-title {
    font-size: 22px;
  }
  .hl-events {
    grid-template-columns: 1fr;
  }
  .hl-main,
  .hl-side {
    padding: 14px;
  }
}
</style>
