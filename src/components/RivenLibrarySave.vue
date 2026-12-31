<template>
  <ui-button :loading="saving" @click="save">{{ $t("library.saveRiven") }}</ui-button>
</template>

<script lang="ts">
import { Vue, Component, Prop, toNative } from "vue-facing-decorator";
import { RivenMod } from "@/warframe/rivenmod";
import { saveRivenToLibrary } from "@/service/library";

@Component
class RivenLibrarySave extends Vue {
  /** 与 RivenEditor v-model 相同的 Base64 紫卡代码 */
  @Prop({ default: "" }) code: string;
  /** 修改已有紫卡时传入记录 ID，保存时覆盖原记录 */
  @Prop({ default: "" }) recordId: string;

  saving = false;

  async save() {
    if (!this.code) {
      this.$message.warning(this.$t("library.rivenInvalid") as string);
      return;
    }
    let riven: RivenMod;
    try {
      riven = new RivenMod();
      riven.qrCodeBase64 = this.code;
    } catch {
      this.$message.warning(this.$t("library.rivenInvalid") as string);
      return;
    }
    if (!riven.name || !riven.mod || !riven.properties.length) {
      this.$message.warning(this.$t("library.rivenInvalid") as string);
      return;
    }
    this.saving = true;
    try {
      const result = await saveRivenToLibrary({ id: this.recordId || undefined, weaponName: riven.name, qrCode: riven.qrCode });
      this.$message.success(this.$t(result.created ? "library.rivenSaved" : "library.rivenUpdated") as string);
      this.$emit("saved", result);
    } catch (error) {
      console.error("[library] failed to save riven", error);
      this.$message.error(this.$t("library.saveFailed") as string);
    } finally {
      this.saving = false;
    }
  }
}

export default toNative(RivenLibrarySave);
</script>
