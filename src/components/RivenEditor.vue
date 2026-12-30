<template>
  <div class="rivenedit">
    <el-row :gutter="20">
      <el-col :span="24">
        <el-cascader
          v-if="!weapon"
          filterable
          :filter-method="handleSearch"
          class="weapon-picker"
          :props="{ expandTrigger: 'hover' }"
          size="small"
          :placeholder="$t('rivenedit.selectWeapon')"
          :options="nameOptions"
          :show-all-levels="false"
          v-model="selectWeapon"
          @change="handleChange"
        />
        <template v-if="mod">
          <div class="prop-picker" v-for="(prop, index) in props" :key="index">
            <el-button class="prop-select" size="small" @click="openPropDialog(index)">
              {{ (prop.id && $t("prop.shortName." + prop.id)) || $t("rivenedit.selectProp") }}
              <span class="prop-arrow">
                <i class="el-icon-arrow-down"></i>
              </span>
            </el-button>
            <el-input-number
              v-if="legacyRivenEditor"
              class="prop-number"
              v-model="prop.value"
              :disabled="!prop.id"
              @input="handleInput"
              controls-position="right"
              :placeholder="$t('rivenedit.inputValue')"
              :precision="1"
              :step="0.1"
              size="small"
            />
            <div class="prop-slider" v-else>
              <label :style="[prop.value < (prop.max + prop.min) / 2 && { right: 0 }, prop.value === 0 && { display: 'none' }]">
                {{ +prop.value.toFixed(1) }}
              </label>
              <el-slider
                class="slider"
                v-model="prop.value"
                :disabled="!prop.id"
                @change="handleInput"
                :precision="1"
                :step="0.1"
                :min="prop.min"
                :max="prop.max"
                size="small"
                :format-tooltip="v => v + '%'"
              />
            </div>
            <button class="prop-remove" @click="removeProp(index)">
              <i class="el-icon-remove"></i>
            </button>
          </div>
          <div class="mode-swtich">
            <el-switch size="small" v-model="legacyRivenEditor" />
            <Tip style="margin-left: 6px" :content="$t('setting.legacyrivenTip')" />
          </div>
        </template>
      </el-col>
    </el-row>

    <el-dialog v-model="propDialogVisible" class="prop-dialog" width="720px" append-to-body align-center @opened="focusPropSearch">
      <template #header>
        <div class="prop-dialog-head">
          <div class="prop-dialog-headline">
            <div class="prop-dialog-title">{{ $t("rivenedit.propDialogTitle") }}</div>
            <el-radio-group v-model="propDialogNegative" class="prop-dialog-sign" size="small">
              <el-radio-button :value="false" :disabled="!canChoosePositive" :title="canChoosePositive ? '' : $t('rivenedit.positiveUnavailable')">
                {{ $t("rivenedit.isPositive") }}
              </el-radio-button>
              <el-radio-button :value="true" :disabled="!canChooseNegative" :title="canChooseNegative ? '' : $t('rivenedit.negativeUnavailable')">
                {{ $t("rivenedit.isNegative") }}
              </el-radio-button>
            </el-radio-group>
          </div>
          <div class="prop-dialog-tip">
            <span>{{ $t("rivenedit.slotLabel", [editingPropIndex + 1]) }}</span>
            <span class="prop-dialog-dot">·</span>
            <span>{{ $t("rivenedit.availableCount", [filteredProps.length]) }}</span>
            <span class="prop-dialog-dot">·</span>
            <span class="prop-dialog-rule">{{ $t("rivenedit.compositionRule") }}</span>
          </div>
        </div>
      </template>
      <div class="prop-dialog-toolbar">
        <el-input ref="propSearchInput" v-model="propSearch" class="prop-search" :placeholder="$t('rivenedit.searchProp')" clearable>
          <template #prefix><i class="el-icon-search"></i></template>
        </el-input>
      </div>
      <div v-if="filteredProps.length" class="prop-dialog-grid">
        <button
          v-for="vprop in filteredProps"
          :key="vprop.id"
          type="button"
          class="prop-option"
          :class="{ 'is-selected': props[editingPropIndex] && props[editingPropIndex].id === vprop.id }"
          @click="selectProp(vprop.id)"
        >
          <span class="prop-option-main">
            <span class="prop-option-name">{{ $t("prop.shortName." + vprop.id) }}</span>
            <i v-if="props[editingPropIndex] && props[editingPropIndex].id === vprop.id" class="el-icon-check prop-option-check"></i>
          </span>
          <span class="prop-option-code">{{ vprop.prefix }} / {{ vprop.subfix }}</span>
        </button>
      </div>
      <el-empty v-else :image-size="72" :description="$t('rivenedit.noProp')" />
    </el-dialog>
  </div>
</template>
<script lang="ts">
import { last, forEach } from "lodash-es";
import { Vue, Component, Watch, Prop, Model, toNative } from "vue-facing-decorator";
import { RivenProperty, RivenPropertyDataBase, RivenDatabase, ModTypeTable, MainTag, Weapon, WeaponDatabase, RivenTypes } from "@/warframe/codex";
import { RivenMod, toNegaUpLevel, toUpLevel } from "@/warframe/rivenmod";
import pinyin from "../search/pinyin";

interface CascaderValue {
  value: string;
  label: string;
  children?: CascaderValue[];
}

interface EditorProp {
  id: string;
  prop: RivenProperty;
  value: number;
  min: number;
  max: number;
}

const defalutEditorProp = () => ({ id: "", prop: null, value: 0, min: -1, max: 1 }) as EditorProp;

@Component
class RivenEditor extends Vue {
  // Vuex
  get _legacyRivenEditor(): boolean {
    return this.$store.getters.legacyRivenEditor;
  }
  setLegacyRivenEditor(value: boolean): any {
    return this.$store.dispatch("setLegacyRivenEditor", value);
  }
  // 老版本紫卡编辑器
  get legacyRivenEditor() {
    return this._legacyRivenEditor;
  }
  set legacyRivenEditor(val: boolean) {
    this.setLegacyRivenEditor(val);
  }

  // Vue 3 的 v-model 默认走 modelValue / update:modelValue
  @Model() value;
  @Prop() weapon: Weapon;
  /** 传入已有裂罅时按它回填，用于修改已装备的裂罅 MOD */
  @Prop({ default: null }) initialRiven: RivenMod;
  riven: RivenMod = null;
  nameOptions: any[] = [];
  selectWeapon = [];
  mod = "";
  props: EditorProp[] = [];
  is21Negative = false;
  propDialogVisible = false;
  editingPropIndex = -1;
  propSearch = "";
  propDialogNegative = false;
  get candidateProps() {
    if (this.editingPropIndex < 0 || !this.mod) return [];
    const negative = this.editingNegative;
    return RivenPropertyDataBase[this.mod].filter(v => {
      if (negative ? v.onlyPositive : v.onlyNegative) return false;
      return !this.props.some((k, i) => i !== this.editingPropIndex && k.id === v.id);
    });
  }
  get filteredProps() {
    const keyword = this.propSearch.trim().toLowerCase();
    const candidates = this.candidateProps;
    if (!keyword) return candidates;
    return candidates.filter(v => {
      const shortName = String(this.$t("prop.shortName." + v.id) || "").toLowerCase();
      const fullName = String(v.name || "").toLowerCase();
      const enName = String(v.eName || "").toLowerCase();
      const code = `${v.prefix} ${v.subfix}`.toLowerCase();
      const initials = `${pinyin.getCamelChars(v.name || "")} ${pinyin.getCamelChars(String(this.$t("prop.shortName." + v.id) || ""))}`.toLowerCase();
      return [shortName, fullName, enName, code, initials].some(text => text.includes(keyword));
    });
  }
  get editingNegative() {
    return this.editingPropIndex === 3 || (this.editingPropIndex === 2 && this.propDialogNegative);
  }
  /** 当前词条行是否代表负面词条 */
  isPropNegative(prop: EditorProp) {
    return !!(prop?.id && prop?.prop && (prop.value >= 0) !== !prop.prop.negative);
  }
  /** 当前行是否可以选择正面（最多 3 条正面，负面之后不能再放正面） */
  get canChoosePositive() {
    if (this.editingPropIndex < 0 || this.editingPropIndex >= 3) return false;
    return !this.props.some((prop, index) => index < this.editingPropIndex && this.isPropNegative(prop));
  }
  /** 当前行是否可以选择负面（负面只能 1 条、必须最后，且前面至少有 2 条正面） */
  get canChooseNegative() {
    if (this.editingPropIndex < 2) return false;
    if (this.props.some((prop, index) => index > this.editingPropIndex && prop.id)) return false;
    if (this.props.some((prop, index) => index !== this.editingPropIndex && this.isPropNegative(prop))) return false;
    const positivesBefore = this.props.slice(0, this.editingPropIndex).filter(prop => prop.id && !this.isPropNegative(prop)).length;
    return positivesBefore >= 2;
  }

  // === 事件处理 ===
  /** 武器变更 */
  @Watch("weapon")
  handleChange() {
    const weapon = this.weapon || WeaponDatabase.getWeaponByName(last(this.selectWeapon));
    this.mod = weapon.modText;
    this.is21Negative = false;
    if (this.initialRiven) {
      this.riven = new RivenMod(this.initialRiven);
      this.props = this.riven.properties.map(v => {
        const mid = v.baseValue * v.upLevel;
        return {
          id: v.id,
          prop: v.prop,
          value: v.value,
          min: +((mid > 0 ? 0.89 : 1.11) * mid).toFixed(1),
          max: +((mid > 0 ? 1.11 : 0.89) * mid).toFixed(1),
        } as EditorProp;
      });
      if (this.props.length < 4) this.props.push(defalutEditorProp());
    } else {
      this.riven = new RivenMod();
      [this.riven.name, this.riven.mod] = [weapon.baseName, MainTag[weapon.mod] as RivenTypes];
      this.props = [defalutEditorProp()];
    }
    this.updateRiven();
  }
  handleSearch(node: any, keyword: string) {
    const k = keyword.toLowerCase(),
      v = node.value.toLowerCase();
    if (this.$t("zh")) {
      const py = this.$t("zh") && pinyin.getCamelChars(node.label);
      const en = this.$t(WeaponDatabase.getWeaponByName(node.value).id) as string;
      if (v.includes(k) || en.includes(k) || (py && v.includes(py))) return true;
    } else {
      if (v.includes(k)) return true;
    }
    return false;
  }
  handleInput() {
    this.updateRiven();
  }
  /** 打开词条选择弹框 */
  openPropDialog(index: number) {
    this.editingPropIndex = index;
    this.propSearch = "";
    const current = this.props[index];
    const currentIsNegative = this.isPropNegative(current);
    this.propDialogNegative = index === 3 || (index === 2 && (this.is21Negative || currentIsNegative));
    if (!this.canChoosePositive && !this.canChooseNegative) {
      this.editingPropIndex = -1;
      this.$message.warning(this.$t("rivenedit.noSignAvailable") as string);
      return;
    }
    this.propDialogVisible = true;
  }
  focusPropSearch() {
    (this.$refs.propSearchInput as any)?.focus?.();
  }
  selectProp(id: string) {
    if (this.editingPropIndex < 0) return;
    if (this.propDialogNegative ? !this.canChooseNegative : !this.canChoosePositive) return;
    if (this.editingPropIndex === 2) this.is21Negative = this.propDialogNegative;
    this.propClick(this.editingPropIndex, id, this.propDialogNegative);
    this.propDialogVisible = false;
  }
  /** 选择属性 */
  propClick(index: number, id: string, negativeOverride?: boolean) {
    const weapon = this.weapon || WeaponDatabase.getWeaponByName(last(this.selectWeapon));
    this.props[index].id = id;
    this.props[index].prop = RivenDatabase.getPropByName(id);

    let props = this.props.filter(v => v.prop);
    const negative = typeof negativeOverride === "boolean" ? negativeOverride : this.editingNegative;
    const hasOtherNegative = this.props.some((v, i) => i !== index && this.isPropNegative(v));
    let hasNegative = negative || hasOtherNegative;
    let pUpLevel = toUpLevel(props.length, hasNegative),
      nUpLevel = toNegaUpLevel(props.length, hasNegative);
    let mid = (negative && index === props.length - 1 ? -nUpLevel : pUpLevel) * weapon.getPropBaseValue(id);
    if (this.props[index].min != +((mid > 0 ? 0.89 : 1.11) * mid).toFixed(1)) {
      this.props[index].min = +((mid > 0 ? 0.89 : 1.11) * mid).toFixed(1);
      this.props[index].max = +((mid > 0 ? 1.11 : 0.89) * mid).toFixed(1);
      this.props[index].value = +mid.toFixed(1);
    }
    if (this.props.length < 4 && !this.props.filter(v => !v.id).length) this.props.push(defalutEditorProp());
    if (index >= props.length - 1) this.refill();
    this.updateRiven();
  }
  /** 删除属性 */
  removeProp(index: number) {
    if (this.props.length === 1) this.props = [defalutEditorProp()];
    else {
      this.props.splice(index, 1);
      if (this.props.length < 4 && !this.props.filter(v => !v.id).length) this.props.push(defalutEditorProp());
    }
    this.refill();
    this.updateRiven();
  }
  /** 重新自动填充数值 */
  refill() {
    const weapon = this.weapon || WeaponDatabase.getWeaponByName(last(this.selectWeapon));
    let props = this.props.filter(v => v.prop);
    if (props.length > 1) {
      let lastProp = last(props),
        hasNegative = this.is21Negative || !lastProp.prop.negative !== lastProp.value >= 0 || props.length > 3;
      this.is21Negative = false;
      // 正面属性增幅, 负面属性增幅
      let pUpLevel = toUpLevel(props.length, hasNegative),
        nUpLevel = toNegaUpLevel(props.length, hasNegative);
      props.forEach((v, i) => {
        let base = weapon.getPropBaseValue(v.id);
        let mid = base * (hasNegative && i === props.length - 1 ? -nUpLevel : pUpLevel);
        // 保留已填写数值的随机偏差，只按新的槽位倍率换算；这样修改已有裂罅时其余词条不会被打回中间值
        let oldMid = (v.min + v.max) / 2;
        let deviation = oldMid ? v.value / oldMid : 1;
        if (!Number.isFinite(deviation)) deviation = 1;
        this.props[i].value = +(deviation * mid).toFixed(1);
        this.props[i].min = +((mid > 0 ? 0.89 : 1.11) * mid).toFixed(1);
        this.props[i].max = +((mid > 0 ? 1.11 : 0.89) * mid).toFixed(1);
      });
    }
  }
  updateRiven() {
    this.riven.subfix = "";
    this.riven.parseProps(
      this.props.filter(v => v.id).map(v => [v.id, v.value] as [string, number]),
      this.weapon || undefined
    );
    this.$emit("update:modelValue", this.riven.qrCodeBase64);
  }
  // === 生命周期钩子 ===
  beforeMount() {
    forEach(ModTypeTable, ({ name, include }, id) => {
      let protos = WeaponDatabase.protos
        .filter(v => include.includes(v.mod) && v.supportsRiven && v.disposition > 0)
        .map(v => ({
          value: v.name,
          label: this.$t(v.id) as string,
        }));
      if (protos.length > 0)
        this.nameOptions.push({
          value: id,
          label: this.$t(`weaponselector.${name}`) as string,
          children: protos,
        });
    });
    if (this.weapon) this.handleChange();
  }
}

export default toNative(RivenEditor);
</script>

<style lang="less">
@import "../less/common.less";

.rivenedit {
  .mode-swtich {
    position: absolute;
    margin-top: 8px;
  }
}

.weapon-picker {
  width: 100%;
  margin: 8px 0;
}
.prop-picker {
  display: flex;
  & + & {
    margin-top: 8px;
  }
  .prop-number {
    flex: 1;
    margin-left: 8px;
  }
  .prop-slider {
    flex: 1;
    margin-left: 12px;
    margin-right: 4px;
    display: flex;
    position: relative;
    label {
      position: absolute;
      font-size: x-small;
    }
    .slider {
      flex: 1;
      height: 32px;
      .el-slider__runway {
        margin: 12px 0;
      }
    }
  }
}
.prop-select {
  min-width: 86px;
}
.prop-arrow {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  font-size: 12px;
  opacity: 0.7;
}

.prop-dialog {
  max-width: calc(100vw - 24px);
  padding: 0;
  border: 1px solid @theme_border;
  border-radius: 16px;
  background: @theme_back;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.22);
  overflow: hidden;

  .el-dialog__header {
    margin-right: 0;
    padding: 20px 24px 0;
  }
  .el-dialog__headerbtn {
    top: 18px;
    right: 18px;
  }
  .el-dialog__body {
    padding: 16px 24px 24px;
  }
}
.prop-dialog-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.prop-dialog-headline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-right: 30px;
}
.prop-dialog-sign {
  flex-shrink: 0;
}
.prop-dialog-title {
  color: @text_main;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
}
.prop-dialog-tip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: @text_halfgrey;
  font-size: 12px;
}
.prop-dialog-dot {
  opacity: 0.5;
}
.prop-dialog-rule {
  opacity: 0.8;
}
.prop-dialog-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}
.prop-search {
  flex: 1;
  min-width: 0;

  .el-input__wrapper {
    border: 1px solid transparent;
    border-radius: 10px;
    background: @theme_mainback;
    box-shadow: none;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;

    &:hover {
      border-color: @theme_border;
    }
    &.is-focus {
      border-color: @theme_main;
      box-shadow: 0 0 0 2px @theme_leaf;
    }
  }
  .el-input__prefix {
    color: @text_halfgrey;
  }
}
.prop-dialog-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  max-height: min(56vh, 500px);
  padding: 2px 4px 2px 2px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.prop-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  min-height: 58px;
  padding: 10px 12px;
  border: 1px solid @theme_border;
  border-radius: 12px;
  background: @theme_mainback;
  color: @text_main;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s,
    transform 0.2s,
    box-shadow 0.2s;

  &:hover {
    border-color: @theme_main;
    background: @theme_hover;
    transform: translateY(-1px);
  }
  &:focus-visible {
    outline: none;
    border-color: @theme_main;
    box-shadow: 0 0 0 2px @theme_leaf;
  }
  &.is-selected {
    border-color: @theme_main;
    background: @theme_hover;
    box-shadow: 0 0 0 1px @theme_main inset;

    .prop-option-name {
      color: @theme_main;
    }
  }
}
.prop-option-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}
.prop-option-name {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  transition: color 0.2s;
}
.prop-option-check {
  color: @theme_main;
  font-size: 14px;
  font-weight: 700;
}
.prop-option-code {
  color: @text_halfgrey;
  font-family: Consolas, Menlo, monospace;
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: 0.01em;
}
@media (max-width: 640px) {
  .prop-dialog {
    max-width: calc(100vw - 16px);

    .el-dialog__header {
      padding: 16px 16px 0;
    }
    .el-dialog__body {
      padding: 12px 16px 18px;
    }
  }
  .prop-dialog-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .prop-dialog-headline {
    flex-wrap: wrap;
    padding-right: 26px;
  }
}
@media (max-width: 420px) {
  .prop-dialog-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.prop-remove {
  -webkit-appearance: none;
  color: @text_error;
  border: none;
  background: none;
  font-size: 20px;
  cursor: pointer;
}
.prop-remove:hover,
.prop-remove:active {
  color: #f08585;
}
.prop-remove:focus {
  box-shadow: none;
  outline: none;
}
</style>
