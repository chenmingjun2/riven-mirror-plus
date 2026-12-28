<template>
  <div class="library-page">
    <div class="library-header">
      <div class="library-heading">
        <div class="library-title">{{ $t("navigate.buildLibrary") }}</div>
        <div class="library-subtitle">{{ $t("library.buildSubtitle") }}</div>
      </div>
      <div class="library-header-actions">
        <el-button size="small" @click="goNew('weapon')">{{ $t("library.newWeapon") }}</el-button>
        <el-button size="small" @click="goNew('warframe')">{{ $t("library.newWarframe") }}</el-button>
        <el-button size="small" @click="goNew('companion')">{{ $t("library.newCompanion") }}</el-button>
        <el-button size="small" type="primary" plain @click="load">{{ $t("library.refresh") }}</el-button>
      </div>
    </div>

    <div class="library-toolbar">
      <el-input v-model="query" clearable class="library-search" :placeholder="$t('library.searchBuildPlaceholder')">
        <template #prefix><i class="el-icon-search"></i></template>
      </el-input>
      <el-radio-group v-model="categoryFilter" size="small" class="library-filter">
        <el-radio-button value="all">{{ $t("library.filterAll") }}</el-radio-button>
        <el-radio-button value="warframe">{{ $t("library.category.warframe") }}</el-radio-button>
        <el-radio-button value="weapon">{{ $t("library.category.weapon") }}</el-radio-button>
        <el-radio-button value="kitgun">{{ $t("library.category.kitgun") }}</el-radio-button>
        <el-radio-button value="zaw">{{ $t("library.category.zaw") }}</el-radio-button>
        <el-radio-button value="amp">{{ $t("library.category.amp") }}</el-radio-button>
        <el-radio-button value="companion">{{ $t("library.category.companion") }}</el-radio-button>
      </el-radio-group>
    </div>

    <div v-loading="loading" class="library-list">
      <el-empty v-if="!rows.length" :description="$t('library.emptyBuild')">
        <div class="library-empty-hint">{{ $t("library.emptyBuildHint") }}</div>
      </el-empty>
      <div v-for="row in rows" :key="row.id" class="library-item">
        <div class="library-item-main">
          <div class="library-item-title">{{ row.name }}</div>
          <div class="library-item-meta">
            <el-tag size="small" effect="plain">{{ $t(`library.category.${row.category}`) }}</el-tag>
            <span class="library-target">{{ row.targetLabel }}</span>
            <span class="library-time">{{ formatTime(row.updatedAt) }}</span>
          </div>
        </div>
        <div class="library-item-actions">
          <el-button type="primary" size="small" plain @click="openBuild(row)">{{ $t("library.open") }}</el-button>
          <el-button size="small" @click="renameBuild(row)">{{ $t("library.rename") }}</el-button>
          <el-button size="small" @click="duplicate(row)">{{ $t("library.duplicate") }}</el-button>
          <el-button size="small" @click="share(row)">{{ $t("library.share") }}</el-button>
          <el-button size="small" type="danger" plain @click="remove(row)">{{ $t("library.delete") }}</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { copyText } from "@/service/clipboard";
import {
  BuildCategory,
  BuildRecord,
  BuildTargetType,
  deleteBuild,
  duplicateBuild,
  getBuildCategory,
  getTargetLabel,
  listBuilds,
  updateBuild,
} from "@/service/library";

interface BuildRow extends BuildRecord {
  category: BuildCategory;
  targetLabel: string;
}

@Component
class BuildLibrary extends Vue {
  loading = true;
  hasLoaded = false;
  records: BuildRow[] = [];
  query = "";
  categoryFilter = "all";

  get rows() {
    const query = this.query.trim().toLowerCase();
    return this.records.filter(record => {
      if (this.categoryFilter !== "all" && record.category !== this.categoryFilter) return false;
      if (!query) return true;
      return record.name.toLowerCase().includes(query) || record.targetLabel.toLowerCase().includes(query) || record.targetId.toLowerCase().includes(query);
    });
  }

  mounted() {
    this.load();
  }

  activated() {
    if (this.hasLoaded) this.load();
  }

  async load() {
    this.loading = true;
    try {
      const records = await listBuilds();
      this.records = records.map(record => ({
        ...record,
        category: getBuildCategory(record.targetType, record.targetId),
        targetLabel: getTargetLabel(record.targetType, record.targetId),
      }));
      this.hasLoaded = true;
    } catch (error) {
      console.error("[library] failed to load builds", error);
      this.$message.error(this.$t("library.loadFailed") as string);
    } finally {
      this.loading = false;
    }
  }

  formatTime(timestamp: number) {
    return new Date(timestamp).toLocaleString();
  }

  goNew(type: BuildTargetType) {
    if (type === "weapon") this.$router.push({ name: "WeaponSelector" });
    else if (type === "warframe") this.$router.push({ name: "WarframeSelector" });
    else this.$router.push({ path: "/warframe", hash: "#Companion" });
  }

  routeFor(row: BuildRecord, includeRecord = false) {
    let name = "";
    let params: Record<string, string> = {};
    if (row.targetType === "weapon") {
      if (row.modeIndex) {
        name = "BuildEditorWithCodeMode";
        params = { id: row.targetId, mode: String(row.modeIndex), code: row.code };
      } else {
        name = "BuildEditorWithCode";
        params = { id: row.targetId, code: row.code };
      }
    } else if (row.targetType === "warframe") {
      name = "WarframeEditorWithCode";
      params = { id: row.targetId, code: row.code };
    } else {
      name = "CompanionEditorWithCode";
      params = { id: row.targetId, code: row.code };
    }
    return { name, params, ...(includeRecord ? { query: { record: row.id } } : {}) };
  }

  openBuild(row: BuildRow) {
    if (!row.code) {
      this.$message.warning(this.$t("library.emptyCode") as string);
      return;
    }
    this.$router.push(this.routeFor(row, true));
  }

  async renameBuild(row: BuildRow) {
    const result = await (this as any)
      .$prompt(this.$t("library.renamePrompt"), this.$t("library.renameTitle"), {
        confirmButtonText: this.$t("library.save"),
        cancelButtonText: this.$t("library.cancel"),
        inputValue: row.name,
        inputPlaceholder: this.$t("library.namePlaceholder"),
        inputValidator: (value: string) => !!(value && value.trim()) || this.$t("library.nameRequired"),
      })
      .catch(() => null);
    if (!result) return;
    try {
      await updateBuild(row.id, { name: result.value.trim() });
      await this.load();
    } catch (error) {
      console.error("[library] failed to rename build", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    }
  }

  async duplicate(row: BuildRow) {
    try {
      const copy = await duplicateBuild(row.id, `${row.name} ${this.$t("library.copySuffix")}`);
      if (copy) {
        this.$message.success(this.$t("library.duplicateSuccess") as string);
        await this.load();
      }
    } catch (error) {
      console.error("[library] failed to duplicate build", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    }
  }

  async share(row: BuildRow) {
    if (!row.code) {
      this.$message.warning(this.$t("library.emptyCode") as string);
      return;
    }
    const route = this.$router.resolve(this.routeFor(row, false));
    const url = `${window.location.origin}${route.href}`;
    const copied = await copyText(url);
    if (copied) this.$message.success(this.$t("library.shareCopied") as string);
    else this.$message.warning(this.$t("library.copyFailed") as string);
  }

  async remove(row: BuildRow) {
    const confirmed = await (this as any)
      .$confirm(this.$t("library.deleteBuildConfirm", [row.name]), this.$t("library.deleteBuildTitle"), {
        type: "warning",
        confirmButtonText: this.$t("library.delete"),
        cancelButtonText: this.$t("library.cancel"),
      })
      .then(() => true)
      .catch(() => false);
    if (!confirmed) return;
    try {
      await deleteBuild(row.id);
      await this.load();
    } catch (error) {
      console.error("[library] failed to delete build", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    }
  }
}

export default toNative(BuildLibrary);
</script>

<style lang="less">
@import "../less/common.less";
@import "../less/library.less";
</style>
