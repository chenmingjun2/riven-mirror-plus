<template>
  <div class="library-page">
    <div class="library-header">
      <div class="library-heading">
        <div class="library-title">{{ $t("navigate.rivenLibrary") }}</div>
        <div class="library-subtitle">{{ $t("library.rivenSubtitle") }}</div>
      </div>
      <div class="library-header-actions">
        <el-button type="primary" size="small" plain @click="openNew">{{ $t("library.newRiven") }}</el-button>
        <el-button size="small" @click="load">{{ $t("library.refresh") }}</el-button>
      </div>
    </div>

    <div class="library-toolbar">
      <el-input v-model="query" clearable class="library-search" :placeholder="$t('library.searchRivenPlaceholder')">
        <template #prefix><i class="el-icon-search"></i></template>
      </el-input>
    </div>

    <div v-loading="loading" class="library-list">
      <el-empty v-if="!rows.length" :description="$t('library.rivenEmpty')">
        <div class="library-empty-hint">{{ $t("library.rivenEmptyHint") }}</div>
      </el-empty>
      <div v-for="row in rows" :key="row.id" class="library-item">
        <div class="library-item-main">
          <div class="library-item-title">{{ row.fullName }}</div>
          <div class="library-item-meta">
            <el-tag size="small" effect="plain">{{ row.weaponLabel }}</el-tag>
            <span class="library-time">{{ formatTime(row.updatedAt) }}</span>
          </div>
          <div v-if="row.stats" class="library-stats">{{ row.stats }}</div>
        </div>
        <div class="library-item-actions">
          <el-button type="primary" size="small" plain @click="openEdit(row)">{{ $t("library.edit") }}</el-button>
          <el-button size="small" @click="openAnalyzer(row)">{{ $t("library.analyze") }}</el-button>
          <el-button size="small" @click="share(row)">{{ $t("library.share") }}</el-button>
          <el-button size="small" type="danger" plain @click="remove(row)">{{ $t("library.delete") }}</el-button>
        </div>
      </div>
    </div>

    <el-dialog
      v-model="editorVisible"
      class="riven-library-dialog"
      :title="editingRecord ? $t('library.editRiven') : $t('library.newRiven')"
      width="720px"
      append-to-body
      align-center
    >
      <RivenEditor :key="editorKey" v-model="editorCode" :weapon="editingRiven && editingRiven.weapon" :initial-riven="editingRiven" />
      <template #footer>
        <el-button @click="editorVisible = false">{{ $t("library.cancel") }}</el-button>
        <el-button type="primary" :loading="saving" @click="saveRiven">{{ $t("library.saveRiven") }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import RivenEditor from "@/components/RivenEditor.vue";
import { copyText } from "@/service/clipboard";
import { RivenRecord, createRiven, deleteRiven, listRivens, updateRiven } from "@/service/library";
import { RivenMod } from "@/warframe/rivenmod";

interface RivenRow extends RivenRecord {
  fullName: string;
  weaponLabel: string;
  stats: string;
}

@Component({ components: { RivenEditor } })
class RivenLibrary extends Vue {
  loading = true;
  hasLoaded = false;
  saving = false;
  records: RivenRow[] = [];
  query = "";
  editorVisible = false;
  editorKey = 0;
  editingRecord: RivenRecord = null;
  editingRiven: RivenMod = null;
  editorCode = "";

  get rows() {
    const query = this.query.trim().toLowerCase();
    if (!query) return this.records;
    return this.records.filter(row => {
      return row.weaponName.toLowerCase().includes(query) || row.weaponLabel.toLowerCase().includes(query) || row.fullName.toLowerCase().includes(query);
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
      const records = await listRivens();
      this.records = records.map(record => {
        let fullName = record.weaponName;
        let weaponLabel = record.weaponName;
        let stats = "";
        try {
          const riven = new RivenMod(record.qrCode);
          fullName = riven.fullLocName;
          weaponLabel = riven.weapon?.locName || riven.name;
          stats = riven.properties.map(prop => `${prop.displayValue} ${this.$t("prop.shortName." + prop.id)}`).join(" · ");
        } catch {}
        return { ...record, fullName, weaponLabel, stats };
      });
      this.hasLoaded = true;
    } catch (error) {
      console.error("[library] failed to load rivens", error);
      this.$message.error(this.$t("library.loadFailed") as string);
    } finally {
      this.loading = false;
    }
  }

  formatTime(timestamp: number) {
    return new Date(timestamp).toLocaleString();
  }

  openNew() {
    this.editingRecord = null;
    this.editingRiven = null;
    this.editorCode = "";
    this.editorKey++;
    this.editorVisible = true;
  }

  openEdit(row: RivenRow) {
    try {
      const riven = new RivenMod(row.qrCode);
      this.editingRecord = row;
      this.editingRiven = riven;
      this.editorCode = riven.qrCodeBase64;
      this.editorKey++;
      this.editorVisible = true;
    } catch {
      this.$message.error(this.$t("library.rivenInvalid") as string);
    }
  }

  async saveRiven() {
    if (!this.editorCode) {
      this.$message.warning(this.$t("library.rivenInvalid") as string);
      return;
    }
    let riven = new RivenMod();
    try {
      riven.qrCodeBase64 = this.editorCode;
    } catch {
      this.$message.warning(this.$t("library.rivenInvalid") as string);
      return;
    }
    if (!riven.name || !riven.mod) {
      this.$message.warning(this.$t("library.rivenInvalid") as string);
      return;
    }
    this.saving = true;
    try {
      if (this.editingRecord) {
        await updateRiven(this.editingRecord.id, { weaponName: riven.name, qrCode: riven.qrCode });
        this.$message.success(this.$t("library.rivenUpdated") as string);
      } else {
        await createRiven({ weaponName: riven.name, qrCode: riven.qrCode });
        this.$message.success(this.$t("library.rivenSaved") as string);
      }
      this.editorVisible = false;
      await this.load();
    } catch (error) {
      console.error("[library] failed to save riven", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    } finally {
      this.saving = false;
    }
  }

  analyzerRoute(row: RivenRecord) {
    const riven = new RivenMod(row.qrCode);
    return { name: "ModWithSource", params: { source: riven.qrCodeBase64 } };
  }

  openAnalyzer(row: RivenRow) {
    try {
      this.$router.push(this.analyzerRoute(row));
    } catch {
      this.$message.error(this.$t("library.rivenInvalid") as string);
    }
  }

  async share(row: RivenRow) {
    try {
      const route = this.$router.resolve(this.analyzerRoute(row));
      const copied = await copyText(`${window.location.origin}${route.href}`);
      if (copied) this.$message.success(this.$t("library.shareCopied") as string);
      else this.$message.warning(this.$t("library.copyFailed") as string);
    } catch {
      this.$message.error(this.$t("library.rivenInvalid") as string);
    }
  }

  async remove(row: RivenRow) {
    const confirmed = await (this as any)
      .$confirm(this.$t("library.deleteRivenConfirm", [row.fullName]), this.$t("library.deleteRivenTitle"), {
        type: "warning",
        confirmButtonText: this.$t("library.delete"),
        cancelButtonText: this.$t("library.cancel"),
      })
      .then(() => true)
      .catch(() => false);
    if (!confirmed) return;
    try {
      await deleteRiven(row.id);
      await this.load();
    } catch (error) {
      console.error("[library] failed to delete riven", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    }
  }
}

export default toNative(RivenLibrary);
</script>

<style lang="less">
@import "../less/common.less";
@import "../less/library.less";
</style>
