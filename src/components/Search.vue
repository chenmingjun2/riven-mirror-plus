<template>
  <div class="search">
    <a-auto-complete
      ref="searchInput"
      class="search-input"
      popup-class-name="search-complete"
      v-model:value="data"
      :options="options"
      :filter-option="false"
      :dropdown-match-select-width="false"
      :default-active-first-option="true"
      :placeholder="'Riven.IM ' + version"
      @search="querySearch"
      @select="handleSelectValue"
    >
      <template #suffixIcon><SearchOutlined class="search-icon" @click="handleIconClick" /></template>
      <template #option="option">
        <HighlightedSearchResult :data="option.item" />
      </template>
    </a-auto-complete>
    <ui-dialog v-model="modDialogVisible" :title="selectedMod?.name || ''" width="480px">
      <div v-if="selectedMod" class="mod-search-detail">
        <div class="mod-search-type">{{ selectedMod.type }}</div>
        <div class="mod-search-prop" v-for="prop in selectedMod.vProps" :key="prop.id">{{ prop.fullName }}</div>
      </div>
    </ui-dialog>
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
  options: any[] = [];
  modDialogVisible = false;
  selectedMod: NormalMod = null;
  // Fuse 内部有数千条索引数据；不要交给 Vue 做深层响应式代理，否则每次查询都会经过 Proxy 并且明显变慢
  engine = markRaw(new SearchEngine());
  querySearch(query: string) {
    if (!query || !query.trim()) {
      this.options = [];
      return;
    }
    const results = this.engine.search(query);
    this.options = results.map((result: any) => ({
      value: result.item.name,
      label: result.item.name,
      item: result,
    }));
  }
  handleSelectValue(value: string) {
    const option = this.options.find(v => v.value === value);
    if (option) this.handleSelect(option.item);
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
  handleIconClick() {
    (this.$refs.searchInput as any)?.focus?.();
  }

  get version() {
    return version;
  }
}

export default toNative(Search);
</script>

<style lang="less">
@import "../less/common.less";
.search-complete {
  width: 480px !important;
  max-width: calc(100vw - 40px);

  .ant-select-item-option {
    line-height: normal;
    padding: 7px;

    .ant-select-item-option-content {
      white-space: normal;
      overflow: visible;
    }

    .name {
      padding: 2px 0;
      text-overflow: ellipsis;
      overflow: hidden;
      display: flex;
      align-items: center;
    }
    .desc {
      display: block;
      font-size: 0.7em;
      color: @text_halfgrey;
      line-height: 1.5;
      white-space: normal;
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
  flex: 0 0 auto;
  width: 240px;
  max-width: calc(100vw - 106px);
  min-width: 0;
  text-shadow: none;

  .search-input {
    width: 100%;
  }

  .search-input .ant-select-selector {
    border: 0;
    border-radius: 6px;
    height: 32px;
    padding: 0 30px 0 11px;
  }

  .search-input .ant-select-selection-search-input {
    height: 30px;
    line-height: 30px;
  }

  .search-input .ant-select-selection-placeholder {
    line-height: 30px;
  }

  .search-icon {
    cursor: pointer;
    font-size: 16px;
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
