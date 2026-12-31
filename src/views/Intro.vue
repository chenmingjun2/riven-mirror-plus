<template>
  <div class="intro-container">
    <div class="hidden-xs-only section">
      <div class="container">
        <div class="intro">
          <h1 v-t="'intro.ti1'"></h1>
          <p v-t="'intro.ti2'"></p>
        </div>
        <div class="action">
          <router-link class="btn" to="/weapon" v-t="'intro.a1'"></router-link>
          <router-link class="btn" to="/alerts" v-t="'intro.a2'"></router-link>
          <a class="btn solid" href="https://n802.com/dir/30063871-41244010-5c097c" target="_blank" v-t="'intro.a3'"></a>
        </div>
      </div>
    </div>
    <div class="section tool white-bg">
      <div class="container">
        <ui-row :gutter="8">
          <ui-col :xs="12" :sm="12" :md="6" class="tool-section">
            <router-link to="/alerts" class="tool-button">
              <WfIcon type="world"/>
              <div class="name">{{$t("navigate.index")}}</div>
              <div class="desc" v-t="'intro.d1'"></div>
            </router-link>
          </ui-col>
          <ui-col :xs="12" :sm="12" :md="6" class="tool-section">
            <router-link to="/weapon" class="tool-button">
              <WfIcon type="extension"/>
              <div class="name">{{$t("navigate.weapon")}}</div>
              <div class="desc" v-t="'intro.d3'"></div>
            </router-link>
          </ui-col>
          <ui-col :xs="12" :sm="12" :md="6" class="tool-section">
            <router-link to="/warframe" class="tool-button">
              <WfIcon type="people"/>
              <div class="name">{{$t("navigate.warframe")}}</div>
              <div class="desc" v-t="'intro.d4'"></div>
            </router-link>
          </ui-col>
          <ui-col :xs="12" :sm="12" :md="6" class="tool-section">
            <router-link to="/music" class="tool-button">
              <WfIcon type="shawzin"/>
              <div class="name">{{$t("navigate.shawzin")}}</div>
              <div class="desc" v-t="'intro.d5'"></div>
            </router-link>
          </ui-col>
        </ui-row>
      </div>
    </div>
    <div class="section why">
      <div class="container">
        <h1 class="title" v-t="'intro.why'"></h1>
        <ui-row>
          <ui-col :sm="24" :md="8" class="why-section">
            <h2 v-t="'intro.wh1'"></h2>
            <ul>
              <li v-html="$t('intro.w11')"></li>
              <li v-html="$t('intro.w12')"></li>
              <li v-html="$t('intro.w13')"></li>
            </ul>
          </ui-col>
          <ui-col :sm="24" :md="8" class="why-section">
            <h2 v-t="'intro.wh2'"></h2>
            <ul>
              <li v-html="$t('intro.w21')"></li>
              <li v-html="$t('intro.w22')"></li>
              <li v-html="$t('intro.w23')"></li>
            </ul>
          </ui-col>
          <ui-col :sm="24" :md="8" class="why-section">
            <h2 v-t="'intro.wh3'"></h2>
            <ul>
              <li v-html="$t('intro.w31')"></li>
              <li v-html="$t('intro.w32')"></li>
              <li v-html="$t('intro.w33')"></li>
            </ul>
          </ui-col>
        </ui-row>
      </div>
    </div>
    <!-- <div class="section sponser">
      <div class="container">
        <h1 class="title" v-t="'intro.sponser'"></h1>
        <div class="sponser-list">
          <div class="sponser-item">
            <a href="http://morimoose.com/" target="_blank" rel="noopener">
              <img width="100" height="100" src="/img/sponser1.png" alt="Mori Moose">
              <div class="text">
                Mori Moose
              </div>
            </a>
          </div>
        </div>
      </div>
    </div> -->
    <div class="section footer white-bg">
      <div class="container">
        <div class="line">
          <h3 v-t="'intro.fh1'"></h3>
          <ul class="clear">
            <li>
              <a href="https://github.com/pa001024/riven-mirror" target="_blank">GitHub</a>
            </li>
            <li>
              <a href="https://warframe.huijiwiki.com/wiki/blog:RivenMirror" target="_blank" v-t="'intro.fw1'"></a>
            </li>
            <li>
              <a href="https://www.bilibili.com/video/av31311040/" target="_blank" v-t="'intro.fw2'"></a>
            </li>
            <li>
              <a href="https://jq.qq.com/?_wv=1027&k=5ErGtmX" target="_blank" v-t="'intro.fw3'"></a>
            </li>
            <li>
              <a href="https://discord.gg/m8pGvfP" target="_blank" v-t="'intro.fw4'"></a>
            </li>
            <li>
              <a href="https://github.com/pa001024/riven-mirror/issues/new/choose" target="_blank" v-t="'setting.bugreport'"></a>
            </li>
            <li>
              <a :href="$t('zh') ? 'https://afdian.net/@rivenmirror' : 'https://www.patreon.com/RivenMirror'" target="_blank" v-t="'intro.fw6'"></a>
            </li>
          </ul>
        </div>
        <div class="line">
          <h3 v-t="'intro.fav'"></h3>
          <ul class="clear">
            <li><a href="https://www.warframe.com/" target="_blank" v-t="'intro.fav1'"></a></li>
            <li><a href="https://warframe.huijiwiki.com/" target="_blank" v-t="'intro.fav2'"></a></li>
            <li><a href="https://warframe.love/" target="_blank" v-t="'intro.fav3'"></a></li>
            <li><a href="https://warframe.fandom.com/" target="_blank" v-t="'intro.fav4'"></a></li>
            <li><a href="https://wfa.richasy.cn/" target="_blank" v-t="'intro.fav5'"></a></li>
          </ul>
        </div>
        <div class="line copyright">
          <p>
            <span>{{ $t("intro.copyright") }}</span>
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import localStorage from "universal-localstorage";

@Component({ components: {} })
class Intro extends Vue  {
  touse(e: MouseEvent) {
    e.preventDefault();
    this.$router.push("/alerts");
  }

  mounted() {
    localStorage.setItem("0w0", "yes");
  }
}

export default toNative(Intro);
</script>
<style lang="less">
.sponser {
  text-align: center;
  margin: 0 auto;
  .title {
    text-align: left;
    color: #999;
    margin: 0 0 10px;
    font-size: 1.22em;
  }
  .sponser-item {
    display: inline-block;
    font-size: 1.2rem;
    font-weight: 600;
    padding: 14px 22px;
    opacity: 0.5;
    transition: 1s opacity;
    a {
      color: #333;
      text-decoration: none;
    }
    &:hover {
      opacity: 0.9;
    }
  }
}
.intro-container {
  .tool-section {
    cursor: pointer;
    text-align: center;
    margin-bottom: 24px;
    display: block;
    text-decoration: none;
    .tool-button {
      border: 1px solid #eee;
      padding: 42px 0 24px;
      border-radius: 4px;
      text-decoration: none;
      &:hover {
        box-shadow: 0px 2px 10px rgba(0, 0, 0, 0.15);
      }
      a {
        text-decoration: none;
      }
      .name {
        font-size: 1.5rem;
        margin: 24px 0 12px;
        color: #282828;
      }
      .desc {
        color: #666;
        font-size: 1rem;
        margin: 12px 0;
        min-height: 2.8rem;
        line-height: 1.4;
        word-break: keep-all;
      }
      .icon {
        color: var(--theme_main);
        display: block;
        font-size: 3rem;
        margin: 0 auto 12px;
      }
    }
  }
  .footer {
    ul {
      margin: 0;
      padding: 0;
      li {
        list-style: none;
        display: inline-block;
        padding-right: 30px;
      }
    }
    a {
      color: inherit;
      text-decoration: none;
      transition: 0.3s all;
      font-size: 16px;
      &:hover {
        color: var(--theme_main);
      }
    }
    .line {
      padding: 16px 0;
      h3 {
        padding-bottom: 10px;
        font-weight: normal;
        font-size: 14px;
      }
    }
    .copyright {
      color: #aaa;
      font-size: 12px;
      padding-bottom: 0;
    }
  }
  margin: 0 !important;
  .section {
    width: 100%;
    padding: 40px 0;
    background: #f6f9fc;
    .container {
      width: 1012px;
      margin: 0 auto;
    }
    &.white-bg {
      background: #fff;
    }
  }
  .action {
    .btn {
      position: relative;
      cursor: pointer;
      line-height: 1.4;
      display: inline-block;
      padding: 6px 10px;
      white-space: nowrap;
      border-radius: 4px;
      font-size: 18px;
      padding: 10px 26px;
      margin-right: 24px;
      touch-action: manipulation;
      font-weight: 700;
      text-decoration: none;
      border: 2px solid var(--theme_primary);
      background-color: transparent;
      color: var(--theme_primary);
      transition: all 0.3s;
      &.solid {
        border: 2px solid var(--theme_primary);
        background-color: var(--theme_primary);
        color: #fff;
      }
    }
  }
  strong {
    color: var(--theme_main);
  }
  .intro {
    h1 {
      font-size: 2.8rem;
      margin: 0.67em 0;
    }
    p {
      font-size: 1.4rem;
      line-height: 28px;
      color: #444;
    }
  }
  .why {
    .title {
      font-size: 24px;
      margin-bottom: 40px;
    }
    ul {
      padding-left: 14px;
      li {
        list-style: none;
        position: relative;
        padding: 0.5em 0;
        font-size: 16px;
        &::before {
          content: "";
          position: absolute;
          top: 50%;
          left: -14px;
          display: block;
          width: 4px;
          height: 4px;
          margin-top: -2px;
          border-radius: 100%;
          background-color: var(--theme_main);
        }
      }
    }
  }
}
@media screen and (max-width: 1080px) {
  .intro-container {
    .section {
      padding: 20px 0;
      .container {
        width: 92%;
      }
    }
    .footer ul li {
      display: block;
      margin-top: 12px;
    }
  }
}
</style>
