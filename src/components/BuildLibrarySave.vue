<template>
  <div class="build-library-save">
    <el-button type="success" plain size="small" @click="openDialog">{{ $t("library.saveButton") }}</el-button>
    <span v-if="recordName" class="build-library-save-name">{{ recordName }}</span>
    <el-dialog
      v-model="dialogVisible"
      class="build-library-save-dialog"
      :title="$t('library.saveTitle')"
      width="420px"
      append-to-body
      align-center
      @opened="focusName"
    >
      <el-form label-position="top" @submit.prevent>
        <el-form-item :label="$t('library.name')">
          <el-input ref="nameInput" v-model="name" maxlength="80" :placeholder="$t('library.namePlaceholder')" @keyup.enter="save(false)" />
        </el-form-item>
      </el-form>
      <div class="build-library-save-hint">{{ $t("library.saveHint") }}</div>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ $t("library.cancel") }}</el-button>
        <el-button v-if="existingRecord" :disabled="saving" @click="save(true)">{{ $t("library.saveAsNew") }}</el-button>
        <el-button type="primary" :loading="saving" @click="save(false)">
          {{ existingRecord ? $t("library.update") : $t("library.save") }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { Vue, Component, Prop, Watch, toNative } from "vue-facing-decorator";
import { BuildRecord, BuildTargetType, createBuild, ensureLibraryReady, getBuild, suggestBuildName, updateBuild } from "@/service/library";

@Component
class BuildLibrarySave extends Vue {
  @Prop({ required: true }) build: any;
  @Prop({ default: "weapon" }) targetType: BuildTargetType;
  @Prop({ required: true }) targetId: string;
  @Prop({ default: 0 }) modeIndex: number;

  dialogVisible = false;
  saving = false;
  name = "";
  existingRecord: BuildRecord = null;
  recordName = "";

  get recordId() {
    const record = this.$route.query.record;
    return (Array.isArray(record) ? record[0] : record) || "";
  }

  mounted() {
    this.syncExisting();
  }

  activated() {
    this.syncExisting();
  }

  @Watch("$route.query.record")
  onRecordQueryChange() {
    this.syncExisting();
  }

  async syncExisting() {
    const id = this.recordId;
    if (!id) {
      this.existingRecord = null;
      this.recordName = "";
      return;
    }
    try {
      await ensureLibraryReady();
      const record = await getBuild(id);
      this.existingRecord = record;
      this.recordName = record?.name || "";
    } catch (error) {
      console.error("[library] failed to load current build", error);
    }
  }

  async openDialog() {
    try {
      await ensureLibraryReady();
      await this.syncExisting();
      this.name = this.existingRecord?.name || (await suggestBuildName(this.targetType, this.targetId));
      this.dialogVisible = true;
    } catch (error) {
      console.error("[library] failed to open save dialog", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    }
  }

  focusName() {
    (this.$refs.nameInput as any)?.focus?.();
  }

  async save(asNew: boolean) {
    const name = this.name.trim();
    if (!name) {
      this.$message.warning(this.$t("library.nameRequired") as string);
      return;
    }
    const code = this.build?.miniCode || "";
    if (!code) {
      this.$message.warning(this.$t("library.emptyCode") as string);
      return;
    }
    this.saving = true;
    try {
      const payload = {
        name,
        targetType: this.targetType,
        targetId: this.targetId,
        modeIndex: this.modeIndex || 0,
        code,
      };
      let record: BuildRecord;
      if (this.existingRecord && !asNew) {
        record = await updateBuild(this.existingRecord.id, payload);
        this.$message.success(this.$t("library.buildUpdated") as string);
      } else {
        record = await createBuild(payload);
        this.$message.success(this.$t("library.buildSaved") as string);
        await this.$router.replace({
          path: this.$route.path,
          query: { ...this.$route.query, record: record.id },
          hash: this.$route.hash,
        });
      }
      this.existingRecord = record;
      this.recordName = record.name;
      this.dialogVisible = false;
    } catch (error) {
      console.error("[library] failed to save build", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    } finally {
      this.saving = false;
    }
  }
}

export default toNative(BuildLibrarySave);
</script>

<style lang="less">
@import "../less/common.less";

.build-library-save {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
.build-library-save-name {
  min-width: 0;
  overflow: hidden;
  color: @text_halfgrey;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.build-library-save-hint {
  color: @text_halfgrey;
  font-size: 12px;
  line-height: 1.5;
}
</style>
