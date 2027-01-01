<template>
  <div class="library-page">
    <div class="library-header">
      <div class="library-heading">
        <div class="library-title">{{ $t("navigate.buildLibrary") }}</div>
        <div class="library-subtitle">{{ $t("library.buildSubtitle") }}</div>
      </div>
      <div class="library-header-actions">
        <ui-button size="small" @click="goNew('weapon')">{{ $t("library.newWeapon") }}</ui-button>
        <ui-button size="small" @click="goNew('warframe')">{{ $t("library.newWarframe") }}</ui-button>
        <ui-button size="small" @click="goNew('companion')">{{ $t("library.newCompanion") }}</ui-button>
        <ui-button size="small" @click="exportBuilds">{{ label("library.exportJson", "导出 JSON") }}</ui-button>
        <ui-button size="small" @click="openImport">{{ label("library.importJson", "导入 JSON") }}</ui-button>
        <ui-button size="small" type="primary" plain @click="load">{{ $t("library.refresh") }}</ui-button>
      </div>
    </div>

    <div class="library-toolbar">
      <ui-input v-model="query" clearable class="library-search" :placeholder="$t('library.searchBuildPlaceholder')">
        <template #prefix><SearchOutlined /></template>
      </ui-input>
      <ui-radio-group v-model="categoryFilter" size="small" class="library-filter">
        <ui-radio-button value="all">{{ $t("library.filterAll") }}</ui-radio-button>
        <ui-radio-button value="warframe">{{ $t("library.category.warframe") }}</ui-radio-button>
        <ui-radio-button value="weapon">{{ $t("library.category.weapon") }}</ui-radio-button>
        <ui-radio-button value="kitgun">{{ $t("library.category.kitgun") }}</ui-radio-button>
        <ui-radio-button value="zaw">{{ $t("library.category.zaw") }}</ui-radio-button>
        <ui-radio-button value="amp">{{ $t("library.category.amp") }}</ui-radio-button>
        <ui-radio-button value="companion">{{ $t("library.category.companion") }}</ui-radio-button>
      </ui-radio-group>
    </div>

    <div v-loading="loading" class="library-list">
      <ui-empty v-if="!rows.length" :description="$t('library.emptyBuild')">
        <div class="library-empty-hint">{{ $t("library.emptyBuildHint") }}</div>
      </ui-empty>
      <div v-for="row in rows" :key="row.id" class="library-item">
        <div class="library-item-main">
          <div class="library-item-title">{{ row.name }}</div>
          <div class="library-item-meta">
            <ui-tag size="small" effect="plain">{{ $t(`library.category.${row.category}`) }}</ui-tag>
            <span class="library-target">{{ row.targetLabel }}</span>
            <span class="library-time">{{ formatTime(row.updatedAt) }}</span>
          </div>
        </div>
        <div class="library-item-actions">
          <ui-button type="primary" size="small" plain @click="openBuild(row)">{{ $t("library.open") }}</ui-button>
          <ui-button size="small" @click="renameBuild(row)">{{ $t("library.rename") }}</ui-button>
          <ui-button size="small" @click="duplicate(row)">{{ $t("library.duplicate") }}</ui-button>
          <ui-button size="small" @click="share(row)">{{ $t("library.share") }}</ui-button>
          <ui-button size="small" type="danger" plain @click="remove(row)">{{ $t("library.delete") }}</ui-button>
        </div>
      </div>
    </div>

    <ui-dialog
      v-model="importVisible"
      class="library-import-dialog"
      :title="label('library.importJsonTitle', '导入配装 JSON')"
      width="640px"
      append-to-body
      align-center
      @closed="resetImport"
    >
      <div class="library-import-tip">
        {{
          label(
            "library.importJsonTip",
            "选择从本应用导出的配装 JSON 文件，或直接粘贴 JSON 文本。导入不会覆盖已有配装：重复项会跳过，相同 id 但内容不同的条目会另存为副本。"
          )
        }}
      </div>
      <div class="library-import-file">
        <input ref="importFileInput" type="file" accept=".json,application/json" @change="onImportFileChange" />
        <span v-if="importFileName" class="library-import-file-name">{{ importFileName }}</span>
      </div>
      <ui-input v-model="importText" type="textarea" :rows="10" :placeholder="label('library.importJsonPlaceholder', '在此粘贴导出的 JSON 文本')" />
      <div v-if="importReport" class="library-import-report">{{ importReport }}</div>
      <template #footer>
        <ui-button @click="importVisible = false">{{ $t("library.cancel") }}</ui-button>
        <ui-button type="primary" :loading="importing" :disabled="importing || !importText.trim()" @click="confirmImport">
          {{ label("library.importJsonConfirm", "导入") }}
        </ui-button>
      </template>
    </ui-dialog>
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { copyText } from "@/service/clipboard";
import { i18n } from "@/i18n";
import {
  BuildCategory,
  BuildRecord,
  BuildTargetType,
  deleteBuild,
  duplicateBuild,
  exportBuildsJson,
  getBuildCategory,
  getTargetLabel,
  importBuildsFromJson,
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
  importVisible = false;
  importing = false;
  importText = "";
  importFileName = "";
  importReport = "";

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

  /** 新文案在语言包尚未补齐时回退到中文；读取 locale 让模板随语言切换更新。 */
  label(key: string, fallback: string) {
    void i18n.locale;
    return i18n.te(key) ? i18n.t(key) : fallback;
  }

  exportFileName(now = new Date()) {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `riven-mirror-builds-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
  }

  async exportBuilds() {
    if (!this.records.length) {
      this.$message.warning(this.label("library.exportEmpty", "配装库为空，没有可导出的配装"));
      return;
    }
    try {
      const text = await exportBuildsJson();
      const blob = new Blob([text], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = this.exportFileName();
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.$message.success(`${this.label("library.exportSuccess", "已导出配装")}：${this.records.length}`);
    } catch (error) {
      console.error("[library] failed to export builds", error);
      this.$message.error(this.label("library.exportFailed", "导出失败"));
    }
  }

  openImport() {
    this.resetImport();
    this.importVisible = true;
  }

  resetImport() {
    this.importText = "";
    this.importFileName = "";
    this.importReport = "";
    const input = this.$refs.importFileInput as HTMLInputElement;
    if (input) input.value = "";
  }

  async onImportFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) {
        this.$message.warning(this.label("library.importFileTooLarge", "文件过大（最多 10 MB）"));
        this.importText = "";
        this.importFileName = "";
        input.value = "";
        return;
      }
      this.importText = await file.text();
      this.importFileName = file.name;
      this.importReport = "";
    } catch (error) {
      console.error("[library] failed to read import file", error);
      this.$message.error(this.label("library.importFileReadFailed", "读取文件失败"));
    }
  }

  async confirmImport() {
    if (this.importing) return;
    const text = this.importText.trim();
    if (!text) {
      this.$message.warning(this.label("library.importEmptyInput", "请选择 JSON 文件或粘贴 JSON 文本"));
      return;
    }
    this.importing = true;
    this.importReport = "";
    try {
      const result = await importBuildsFromJson(text);
      if (!result.ok) {
        this.importReport = result.error || "";
        this.$message.error(result.error || this.label("library.importFailed", "导入失败"));
        return;
      }
      const counts: string[] = [];
      if (result.added) counts.push(`${this.label("library.importAdded", "新增")} ${result.added}`);
      if (result.copied) counts.push(`${this.label("library.importCopied", "副本")} ${result.copied}`);
      if (result.skipped) counts.push(`${this.label("library.importSkipped", "跳过")} ${result.skipped}`);
      if (result.invalid) counts.push(`${this.label("library.importInvalid", "无效")} ${result.invalid}`);
      const summary = counts.length ? counts.join("，") : this.label("library.importNoEntries", "没有可导入的条目");
      const lines: string[] = [];
      for (const item of result.invalidItems.slice(0, 8)) {
        lines.push(`#${item.index + 1} ${item.name || this.label("library.importUnnamed", "未命名")}：${item.reason}`);
      }
      for (const item of result.skippedItems.slice(0, 5)) {
        lines.push(`#${item.index + 1} ${item.name || this.label("library.importUnnamed", "未命名")}：${item.reason}`);
      }
      if (result.invalidItems.length + result.skippedItems.length > lines.length) {
        lines.push(this.label("library.importMoreIssues", "……尚有更多条目未展示"));
      }
      this.importReport = lines.join("\n");
      if (result.added || result.copied) {
        await this.load();
        if (result.invalid) {
          // 部分成功时保留对话框，展示无效条目的原因。
          this.$message.warning(`${this.label("library.importPartial", "部分导入完成")}：${summary}`);
        } else {
          this.importVisible = false;
          this.$message.success(`${this.label("library.importSuccess", "导入完成")}：${summary}`);
        }
      } else {
        this.$message.warning(`${this.label("library.importNoChange", "没有导入新的配装")}：${summary}`);
      }
    } catch (error) {
      console.error("[library] failed to import builds", error);
      this.$message.error(this.label("library.importFailed", "导入失败"));
    } finally {
      this.importing = false;
    }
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

.library-import-tip {
  margin-bottom: 12px;
  color: @text_halfgrey;
  font-size: 13px;
  line-height: 1.7;
}
.library-import-file {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
  color: @text_grey;
  font-size: 13px;
}
.library-import-file-name {
  color: @text_halfgrey;
  font-size: 12px;
  word-break: break-all;
}
.library-import-report {
  margin-top: 12px;
  padding: 8px 10px;
  max-height: 160px;
  overflow: auto;
  border: 1px solid @theme_border;
  border-radius: 8px;
  background: @theme_back;
  color: @text_grey;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
