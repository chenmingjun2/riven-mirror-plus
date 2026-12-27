<template>
  <div class="search">
    <el-autocomplete
      class="search-input"
      popper-class="search-complete"
      v-model="data"
      :debounce="80"
      :fetch-suggestions="querySearch"
      :placeholder="'Riven.IM ' + version"
      @select="handleSelect"
    >
      <template #suffix><i class="el-icon-search el-input__icon" @click="handleIconClick"> </i></template>
      <template v-slot="{ item }">
        <HighlightedSearchResult :data="item" />
      </template>
    </el-autocomplete>
    <el-dialog v-model="modDialogVisible" :title="selectedMod?.name || ''" width="480px">
      <div v-if="selectedMod" class="mod-search-detail">
        <div class="mod-search-type">{{ selectedMod.type }}</div>
        <div class="mod-search-prop" v-for="prop in selectedMod.vProps" :key="prop.id">{{ prop.fullName }}</div>
      </div>
    </el-dialog>
  </div>
</template>
<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { markRaw } from "vue";

import { SearchEngine, SearchResult, IndexedSearchResult } from "@/search";
import { version } from "@/version";
import { Codex, NormalMod, WeaponDatabase } from "@/warframe/codex";
import HighlightedSearchResult from "./HighlightedSearchResult";

@Component({ components: { HighlightedSearchResult } })
class Search extends Vue {
  data = "";
  modDialogVisible = false;
  selectedMod: NormalMod = null;
  // Fuse 内部有数千条索引数据；不要交给 Vue 做深层响应式代理，否则每次查询都会经过 Proxy 并且明显变慢
  engine = markRaw(new SearchEngine());
  querySearch(query: string, cb: (rs: any) => void) {
    if (!query || !query.trim()) {
      cb([]);
      return;
    }
    const results = this.engine.search(query);
    // 调用 callback 返回建议列表的数据
    cb(results);
  }
  handleSelect(item: IndexedSearchResult) {
    if (!item) {
      console.error("handle null when serach");
      return;
    }
    // console.log(item);
    switch (item.item.type) {
      case "search.weapon":
        const weapon = WeaponDatabase.getWeaponByName(item.item.id);
        this.$router.push("/info/" + weapon.url);
        // this.$router.push("/weapon/" + weapon.url);
        break;
      case "search.wf":
        this.$router.push("/warframe/" + item.item.id);
        break;
      case "search.mod": {
        const mod = Codex.getNormalMod(item.item.id);
        if (mod) {
          this.selectedMod = mod;
          this.modDialogVisible = true;
        }
      }
    }
  }
  handleIconClick() {}

  get version() {
    return version;
  }
}

export default toNative(Search);
</script>

<style lang="less">
@import "../less/common.less";
.search-complete {
  li {
    line-height: normal;
    padding: 7px;

    .name {
      padding: 2px 0;
      text-overflow: ellipsis;
      overflow: hidden;
      display: flex;
      align-items: center;
    }
    .desc {
      font-size: 0.7em;
      color: #b4b4b4;
    }

    .highlighted .desc {
      color: #ddd;
    }
  }
  span.highlight {
    background: #ecebff;
  }
  .search-tag {
    font-size: 0.9em;
    vertical-align: text-bottom;
    display: inline-block;
    margin: 0 0;
    padding: 2px 8px;
    border: 1px solid #e3e4ea;
    border-radius: 2px;
    box-shadow: 1px 1px 2px @shadow;
  }
  .search-title {
    margin-left: 4px;
  }
  .el-autocomplete-suggestion__wrap {
    padding: 8px 0;
  }
  .tags {
    .tag {
      color: @text_halfgrey;
      font-size: 0.86em;
      // border-bottom: 1px solid @text_sliver;
    }
    .tag + .tag {
      margin-left: 8px;
    }
  }
}
.search {
  .el-input__inner {
    border: 0;
    border-radius: 2px;
    width: 240px;
    max-width: calc(100vw - 106px);
  }
}
.mod-search-detail {
  .mod-search-type {
    color: var(--el-text-color-secondary);
    margin-bottom: 8px;
  }
  .mod-search-prop {
    padding: 4px 0;
  }
}
</style>
