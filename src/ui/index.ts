/**
 * 基于 Ant Design Vue 的轻量兼容组件层。
 *
 * 项目的业务模板统一使用 ui-* 组件标签；这里把常用 API 映射到 Ant Design Vue，
 * 同时不破坏大量业务表单和计算页面。
 * 自定义卡片 / 表单 / 标签页等保留项目自己的 DOM 结构，便于现有 Less 样式继续工作。
 */
import { defineComponent, h as hRaw, ref, watch, Fragment, type VNode, type App } from "vue";
import {
  Alert,
  Button,
  ButtonGroup,
  Cascader,
  Checkbox,
  CheckboxGroup,
  Col,
  Empty,
  Input,
  InputNumber,
  Modal,
  Popover,
  Progress,
  Radio,
  RadioButton,
  RadioGroup,
  Row,
  Select,
  SelectOption,
  Slider,
  Step,
  Steps,
  Switch,
  TabPane,
  Tabs,
  Tag,
  Textarea,
  Tooltip,
} from "ant-design-vue";

const h: any = hRaw;
type AnyProps = Record<string, any>;
const omit = (obj: AnyProps, keys: string[]) => {
  const out: AnyProps = { ...obj };
  keys.forEach(key => delete out[key]);
  return out;
};
const cls = (attrs: AnyProps, ...names: any[]) => [attrs.class, ...names].filter(Boolean);
const elementSize = (size?: string) => (size === "medium" ? "middle" : size === "mini" ? "small" : size || undefined);

const UiButton = defineComponent({
  name: "UiButton",
  inheritAttrs: false,
  props: {
    type: { type: String, default: "" },
    size: { type: String, default: "" },
    plain: Boolean,
    link: Boolean,
    text: Boolean,
    circle: Boolean,
    loading: Boolean,
    disabled: Boolean,
  },
  emits: ["click"],
  setup(props, { slots, attrs, emit }) {
    return () => {
      let type = props.type || "default";
      let danger = false;
      if (type === "danger") {
        type = "primary";
        danger = true;
      }
      if (props.link) type = "link";
      else if (props.text) type = "text";
      const ghost = props.plain && (type === "primary" || type === "default");
      return h(
        Button,
        {
          ...omit(attrs, ["class", "style", "danger", "shape"]),
          type,
          danger: danger || attrs.danger,
          ghost,
          shape: props.circle ? "circle" : attrs.shape,
          size: elementSize(props.size),
          loading: props.loading,
          disabled: props.disabled,
          class: cls(attrs, "el-button"),
          style: attrs.style,
          onClick: (e: MouseEvent) => emit("click", e),
        },
        slots
      );
    };
  },
});

const UiButtonGroup = defineComponent({
  name: "UiButtonGroup",
  inheritAttrs: false,
  setup(_, { slots, attrs }) {
    return () => h(ButtonGroup, { ...attrs, class: cls(attrs, "el-button-group") }, slots);
  },
});

const UiRow = defineComponent({
  name: "UiRow",
  inheritAttrs: false,
  setup(_, { slots, attrs }) {
    return () => h(Row, { ...omit(attrs, ["type"]), class: cls(attrs, "el-row") }, slots);
  },
});

const UiCol = defineComponent({
  name: "UiCol",
  inheritAttrs: false,
  setup(_, { slots, attrs }) {
    return () => h(Col, { ...attrs, class: cls(attrs, "el-col") }, slots);
  },
});

const UiCard = defineComponent({
  name: "UiCard",
  inheritAttrs: false,
  props: { shadow: { type: String, default: "" }, bodyStyle: Object },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        "div",
        {
          ...omit(attrs, ["class", "style"]),
          class: cls(attrs, "el-card", props.shadow === "always" && "is-always-shadow"),
          style: attrs.style,
        },
        [
          slots.header ? h("div", { class: "el-card__header" }, slots.header()) : null,
          h("div", { class: "el-card__body", style: props.bodyStyle }, slots.default?.()),
        ]
      );
  },
});

const UiSelect = defineComponent({
  name: "UiSelect",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    clearable: Boolean,
    filterable: Boolean,
    multiple: Boolean,
    size: String,
    placeholder: { default: undefined },
    disabled: Boolean,
  },
  emits: ["update:modelValue"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        Select,
        {
          ...omit(attrs, ["class", "style", "mode"]),
          value: props.modelValue,
          // 旧模板用 <ui-option label="显示文字"> 提供选项文字；Ant 在 children 模式下
          // 默认只读取 children，必须显式指定 label 字段，否则下拉框会直接显示 value（0、1…）。
          fieldNames: { label: "label", value: "value", options: "options" },
          allowClear: props.clearable,
          showSearch: props.filterable,
          mode: props.multiple ? "multiple" : attrs.mode,
          size: elementSize(props.size),
          placeholder: props.placeholder,
          disabled: props.disabled,
          class: cls(attrs, "el-select"),
          style: attrs.style,
          "onUpdate:value": (value: any) => emit("update:modelValue", value),
        },
        slots
      );
  },
});

const UiInput = defineComponent({
  name: "UiInput",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    clearable: Boolean,
    type: { type: String, default: "" },
    size: String,
  },
  emits: ["update:modelValue"],
  setup(props, { slots, attrs, emit }) {
    return () => {
      const textarea = props.type === "textarea";
      const Component = textarea ? Textarea : Input;
      const rest = omit(attrs, ["class", "style", "type"]);
      return h(
        Component,
        {
          ...rest,
          ...(textarea ? {} : { type: props.type || undefined }),
          value: props.modelValue,
          allowClear: props.clearable,
          size: elementSize(props.size),
          class: cls(attrs, "el-input", textarea && "el-textarea"),
          style: attrs.style,
          "onUpdate:value": (value: any) => emit("update:modelValue", value),
        },
        slots
      );
    };
  },
});

const UiInputNumber = defineComponent({
  name: "UiInputNumber",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    size: String,
    min: Number,
    max: Number,
    step: Number,
    precision: Number,
    controls: { type: Boolean, default: undefined },
    disabled: Boolean,
    placeholder: { default: undefined },
  },
  emits: ["update:modelValue", "change", "input"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        InputNumber,
        {
          ...omit(attrs, ["class", "style", "controlsPosition", "controls-position", "stepStrictly"]),
          value: props.modelValue,
          min: props.min,
          max: props.max,
          step: props.step,
          precision: props.precision,
          disabled: props.disabled,
          placeholder: props.placeholder,
          controls: props.controls === false ? false : undefined,
          size: elementSize(props.size),
          class: cls(attrs, "el-input-number"),
          style: attrs.style,
          "onUpdate:value": (value: any) => {
            emit("update:modelValue", value);
            emit("input", value);
          },
          onChange: (value: any) => emit("change", value),
        },
        slots
      );
  },
});

const UiCascader = defineComponent({
  name: "UiCascader",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    options: { type: Array, default: () => [] },
    filterable: Boolean,
    filterMethod: Function,
    props: { type: Object, default: () => ({}) },
    size: String,
    placeholder: String,
    showAllLevels: { type: Boolean, default: true },
  },
  emits: ["update:modelValue"],
  setup(props, { slots, attrs, emit }) {
    return () => {
      const cascaderProps = (props.props || {}) as AnyProps;
      const showSearch = props.filterable
        ? {
            filter: (inputValue: string, pathOptions: any[]) => {
              if (!props.filterMethod) return true;
              const node = pathOptions[pathOptions.length - 1];
              return props.filterMethod(node, inputValue);
            },
          }
        : false;
      return h(
        Cascader,
        {
          ...omit(attrs, ["class", "style"]),
          value: props.modelValue,
          options: props.options,
          showSearch,
          expandTrigger: cascaderProps.expandTrigger,
          size: elementSize(props.size),
          placeholder: props.placeholder,
          class: cls(attrs, "el-cascader"),
          style: attrs.style,
          "onUpdate:value": (value: any) => emit("update:modelValue", value),
        },
        slots
      );
    };
  },
});

const UiRadioGroup = defineComponent({
  name: "UiRadioGroup",
  inheritAttrs: false,
  props: { modelValue: { default: undefined }, size: String, disabled: Boolean },
  emits: ["update:modelValue", "change"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        RadioGroup,
        {
          ...omit(attrs, ["class", "style"]),
          value: props.modelValue,
          size: elementSize(props.size),
          disabled: props.disabled,
          class: cls(attrs, "el-radio-group"),
          style: attrs.style,
          "onUpdate:value": (value: any) => emit("update:modelValue", value),
          onChange: (event: any) => emit("change", event),
        },
        slots
      );
  },
});

const UiRadio = defineComponent({
  name: "UiRadio",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    value: { default: undefined },
    label: { default: undefined },
    disabled: Boolean,
    border: Boolean,
    size: String,
  },
  emits: ["update:modelValue", "change"],
  setup(props, { slots, attrs, emit }) {
    const val = () => (props.value !== undefined ? props.value : props.label);
    const content = () => {
      if (slots.default) return slots.default();
      return props.label !== undefined && (typeof props.label === "string" || typeof props.label === "number") ? [String(props.label)] : [];
    };
    return () => {
      const base: AnyProps = {
        ...omit(attrs, ["class", "style"]),
        value: val(),
        disabled: props.disabled,
        class: cls(attrs, "el-radio", props.border && "is-bordered"),
        style: attrs.style,
      };
      if (props.modelValue !== undefined) {
        return h(
          Radio,
          {
            ...base,
            checked: props.modelValue === val(),
            onChange: (event: any) => {
              emit("update:modelValue", val());
              emit("change", event);
            },
          },
          content
        );
      }
      return h(Radio, { ...base, onChange: (event: any) => emit("change", event) }, content);
    };
  },
});

const UiRadioButton = defineComponent({
  name: "UiRadioButton",
  inheritAttrs: false,
  props: { value: { default: undefined }, label: { default: undefined }, disabled: Boolean },
  emits: ["change"],
  setup(props, { slots, attrs, emit }) {
    const val = () => (props.value !== undefined ? props.value : props.label);
    const content = () => {
      if (slots.default) return slots.default();
      return props.label !== undefined ? [String(props.label)] : [];
    };
    return () =>
      h(
        RadioButton,
        {
          ...omit(attrs, ["class", "style"]),
          value: val(),
          disabled: props.disabled,
          class: cls(attrs, "el-radio-button"),
          style: attrs.style,
          onChange: (event: any) => emit("change", event),
        },
        content
      );
  },
});

const UiCheckboxGroup = defineComponent({
  name: "UiCheckboxGroup",
  inheritAttrs: false,
  props: { modelValue: { default: undefined } },
  emits: ["update:modelValue", "change"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        CheckboxGroup,
        {
          ...omit(attrs, ["class", "style"]),
          value: props.modelValue,
          class: cls(attrs, "el-checkbox-group"),
          style: attrs.style,
          "onUpdate:value": (value: any) => emit("update:modelValue", value),
          onChange: (value: any) => emit("change", value),
        },
        slots
      );
  },
});

const UiCheckbox = defineComponent({
  name: "UiCheckbox",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    value: { default: undefined },
    label: { default: undefined },
    disabled: Boolean,
    border: Boolean,
    size: String,
  },
  emits: ["update:modelValue", "change"],
  setup(props, { slots, attrs, emit }) {
    const val = () => (props.value !== undefined ? props.value : props.label);
    const content = () => {
      if (slots.default) return slots.default();
      return props.label !== undefined ? [String(props.label)] : [];
    };
    return () => {
      const base: AnyProps = {
        ...omit(attrs, ["class", "style"]),
        disabled: props.disabled,
        class: cls(attrs, "el-checkbox", props.border && "is-bordered", props.size === "large" && "is-large"),
        style: attrs.style,
      };
      if (props.modelValue !== undefined) {
        return h(
          Checkbox,
          {
            ...base,
            checked: !!props.modelValue,
            "onUpdate:checked": (checked: boolean) => emit("update:modelValue", checked),
            onChange: (event: any) => emit("change", event),
          },
          content
        );
      }
      return h(Checkbox, { ...base, value: val(), onChange: (event: any) => emit("change", event) }, content);
    };
  },
});

const UiSwitch = defineComponent({
  name: "UiSwitch",
  inheritAttrs: false,
  props: {
    modelValue: { default: false },
    activeText: String,
    inactiveText: String,
    disabled: Boolean,
    size: String,
    loading: Boolean,
  },
  emits: ["update:modelValue", "change"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        Switch,
        {
          ...omit(attrs, ["class", "style"]),
          checked: !!props.modelValue,
          checkedChildren: props.activeText,
          unCheckedChildren: props.inactiveText,
          disabled: props.disabled,
          loading: props.loading,
          size: props.size === "large" ? "default" : props.size,
          class: cls(attrs, "el-switch"),
          style: attrs.style,
          "onUpdate:checked": (checked: any) => emit("update:modelValue", checked),
          onChange: (checked: any, event: any) => emit("change", checked, event),
        },
        slots
      );
  },
});

const UiTooltip = defineComponent({
  name: "UiTooltip",
  inheritAttrs: false,
  props: { content: { default: undefined }, placement: String, effect: String, enterable: Boolean, disabled: Boolean },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        Tooltip,
        {
          ...omit(attrs, ["class", "style"]),
          title: props.content,
          placement: props.placement,
          disabled: props.disabled,
          class: cls(attrs, "el-tooltip"),
          style: attrs.style,
        },
        slots
      );
  },
});

const UiPopover = defineComponent({
  name: "UiPopover",
  inheritAttrs: false,
  props: {
    placement: String,
    trigger: { default: undefined },
    width: [String, Number],
    popperClass: String,
    visible: { default: undefined },
    title: { default: undefined },
    content: { default: undefined },
  },
  emits: ["update:visible"],
  setup(props, { slots, attrs, emit }) {
    return () => {
      const popoverSlots: AnyProps = { ...slots };
      if (slots.reference) popoverSlots.default = slots.reference;
      if (slots.default) popoverSlots.content = slots.default;
      if (slots.title) popoverSlots.title = slots.title;
      const width = typeof props.width === "number" ? `${props.width}px` : props.width;
      return h(
        Popover,
        {
          ...omit(attrs, ["class", "style"]),
          placement: props.placement,
          trigger: props.trigger,
          title: props.title,
          content: props.content,
          overlayClassName: props.popperClass,
          overlayStyle: width ? { width } : undefined,
          open: props.visible,
          class: cls(attrs, "el-popover"),
          style: attrs.style,
          "onUpdate:open": (open: boolean) => emit("update:visible", open),
        },
        popoverSlots
      );
    };
  },
});

const UiDialog = defineComponent({
  name: "UiDialog",
  inheritAttrs: false,
  props: {
    modelValue: { default: false },
    title: { default: undefined },
    width: [String, Number],
    top: String,
    appendToBody: Boolean,
    alignCenter: Boolean,
    beforeClose: Function,
    footer: { default: undefined },
  },
  emits: ["update:modelValue", "opened", "closed", "close"],
  setup(props, { slots, attrs, emit }) {
    const close = () => {
      emit("update:modelValue", false);
      emit("close");
    };
    const handleCancel = () => {
      if (props.beforeClose) {
        props.beforeClose((done = false) => {
          if (!done) close();
        });
      } else {
        close();
      }
    };
    return () => {
      const dialogSlots: AnyProps = {};
      if (slots.header) dialogSlots.title = () => slots.header();
      else if (slots.title) dialogSlots.title = () => slots.title();
      if (slots.default) dialogSlots.default = slots.default;
      if (slots.footer) dialogSlots.footer = () => slots.footer();
      return h(
        Modal,
        {
          ...omit(attrs, ["class", "style"]),
          open: props.modelValue,
          title: props.title,
          width: props.width,
          centered: props.alignCenter,
          style: props.top ? { top: props.top } : attrs.style,
          footer: slots.footer ? undefined : props.footer === undefined ? null : props.footer,
          class: cls(attrs, "el-dialog"),
          "onUpdate:open": (open: boolean) => {
            emit("update:modelValue", open);
            if (!open) emit("close");
          },
          onCancel: handleCancel,
          afterOpenChange: (open: boolean) => emit(open ? "opened" : "closed"),
        },
        dialogSlots
      );
    };
  },
});

const UiForm = defineComponent({
  name: "UiForm",
  inheritAttrs: false,
  props: { labelWidth: { type: String, default: "" }, labelPosition: { type: String, default: "right" }, size: String },
  emits: ["submit"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        "form",
        {
          ...omit(attrs, ["class", "style"]),
          class: cls(attrs, "el-form", props.labelPosition === "top" && "label-top", props.size === "small" && "el-form--small"),
          style: { ...((attrs.style || {}) as any), ...(props.labelWidth ? { "--el-form-label-width": props.labelWidth } : {}) },
          onSubmit: (event: Event) => {
            event.preventDefault();
            emit("submit", event);
          },
        },
        slots.default?.()
      );
  },
});

const UiFormItem = defineComponent({
  name: "UiFormItem",
  inheritAttrs: false,
  props: { label: { default: undefined }, prop: String, required: Boolean },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        "div",
        { ...omit(attrs, ["class", "style"]), class: cls(attrs, "el-form-item"), style: attrs.style },
        [
          slots.label || props.label !== undefined
            ? h("div", { class: ["el-form-item__label", props.required && "is-required"] }, slots.label ? slots.label() : props.label)
            : null,
          h("div", { class: "el-form-item__content" }, slots.default?.()),
        ]
      );
  },
});

const flattenNodes = (nodes: any[]): VNode[] => {
  const out: VNode[] = [];
  for (const node of nodes || []) {
    if (!node) continue;
    if (node.type === Fragment) out.push(...flattenNodes(node.children as any[]));
    else if (Array.isArray(node)) out.push(...flattenNodes(node));
    else out.push(node);
  }
  return out;
};

const UiTabPane = defineComponent({
  name: "UiTabPane",
  inheritAttrs: false,
  props: {
    label: { default: undefined },
    name: { default: undefined },
    lazy: Boolean,
    closable: Boolean,
    disabled: Boolean,
  },
  setup(_, { slots }) {
    return () => slots.default?.() ?? null;
  },
});

const UiTabs = defineComponent({
  name: "UiTabs",
  inheritAttrs: false,
  props: { modelValue: { default: undefined }, value: { default: undefined }, editable: Boolean, stretch: Boolean, type: String },
  emits: ["update:modelValue", "change", "edit"],
  setup(props, { slots, attrs, emit }) {
    // Ant Tabs 的 activeKey 是完全受控的；兼容旧组件只传 value（非 v-model）时的内部切换。
    const innerActive = ref<any>(props.value);
    watch(
      () => props.value,
      value => {
        innerActive.value = value;
      }
    );
    return () => {
      const panes = flattenNodes(slots.default?.() || []).filter(
        node => node.type && typeof node.type === "object" && (node.type as any).name === "UiTabPane"
      );
      const children = panes.map((node, index) => {
        const props = (node.props || {}) as AnyProps;
        const key = props.name !== undefined ? props.name : props.key !== undefined ? props.key : index;
        const slotRecord = (node.children || {}) as AnyProps;
        const label = props.label !== undefined ? props.label : slotRecord.label ? slotRecord.label() : props.key ?? key;
        return h(
          TabPane,
          { key: String(key), tab: label, disabled: props.disabled, closable: props.closable },
          { default: () => [node] }
        );
      });
      const controlled = props.modelValue !== undefined;
      const firstKey = panes.length
        ? ((panes[0].props || {}) as AnyProps).name !== undefined
          ? ((panes[0].props || {}) as AnyProps).name
          : ((panes[0].props || {}) as AnyProps).key !== undefined
            ? ((panes[0].props || {}) as AnyProps).key
            : 0
        : undefined;
      const active = controlled ? props.modelValue : innerActive.value !== undefined ? innerActive.value : firstKey;
      const change = (key: any) => {
        if (!controlled) innerActive.value = key;
        emit("update:modelValue", key);
        emit("change", key);
      };
      return h(
        Tabs,
        {
          ...omit(attrs, ["class", "style"]),
          activeKey: active,
          type: props.editable ? "editable-card" : props.type,
          class: cls(attrs, "el-tabs", props.stretch && "el-tabs--stretch"),
          style: attrs.style,
          "onUpdate:activeKey": change,
          onChange: change,
          onEdit: (targetKey: any, action: any) => emit("edit", targetKey, action),
        },
        { default: () => children }
      );
    };
  },
});

const UiTag = defineComponent({
  name: "UiTag",
  inheritAttrs: false,
  props: {
    type: String,
    size: String,
    effect: String,
    round: Boolean,
    color: { default: undefined },
    closable: Boolean,
    bordered: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const map: Record<string, string> = { primary: "blue", success: "success", info: "processing", warning: "warning", danger: "error" };
    return () =>
      h(
        Tag,
        {
          ...omit(attrs, ["class", "style"]),
          color: props.color || map[props.type] || undefined,
          closable: props.closable,
          bordered: props.bordered,
          class: cls(attrs, "el-tag", props.round && "is-round"),
          style: attrs.style,
        },
        slots
      );
  },
});

const UiEmpty = defineComponent({
  name: "UiEmpty",
  inheritAttrs: false,
  props: { description: { default: undefined }, imageSize: Number },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        Empty,
        {
          ...omit(attrs, ["class", "style"]),
          description: props.description,
          class: cls(attrs, "el-empty"),
          style: attrs.style,
        },
        slots
      );
  },
});

const UiSlider = defineComponent({
  name: "UiSlider",
  inheritAttrs: false,
  props: {
    modelValue: { default: undefined },
    formatTooltip: Function,
    showStops: Boolean,
    precision: Number,
    min: Number,
    max: Number,
    step: Number,
    disabled: Boolean,
    size: String,
  },
  emits: ["update:modelValue", "change"],
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        Slider,
        {
          ...omit(attrs, ["class", "style"]),
          value: props.modelValue,
          min: props.min,
          max: props.max,
          step: props.step,
          disabled: props.disabled,
          dots: props.showStops,
          tipFormatter: props.formatTooltip,
          class: cls(attrs, "el-slider"),
          style: attrs.style,
          "onUpdate:value": (value: any) => emit("update:modelValue", value),
          onChange: (value: any) => emit("change", value),
        },
        slots
      );
  },
});

const UiAlert = defineComponent({
  name: "UiAlert",
  inheritAttrs: false,
  props: { type: String, closable: { type: Boolean, default: true }, showIcon: Boolean, title: String, description: String, effect: String },
  setup(props, { slots, attrs }) {
    return () => {
      const alertSlots: AnyProps = {};
      if (slots.default) alertSlots.message = slots.default;
      else if (slots.title) alertSlots.message = slots.title;
      if (slots.description) alertSlots.description = slots.description;
      return h(
        Alert,
        {
          ...omit(attrs, ["class", "style"]),
          type: props.type as any,
          showIcon: props.showIcon,
          closable: props.closable,
          message: props.title,
          description: props.description,
          class: cls(attrs, "el-alert"),
          style: attrs.style,
        },
        alertSlots
      );
    };
  },
});

const UiSteps = defineComponent({
  name: "UiSteps",
  inheritAttrs: false,
  props: { active: Number, finishStatus: String },
  setup(props, { slots, attrs }) {
    return () => h(Steps, { ...omit(attrs, ["class", "style"]), current: props.active, class: cls(attrs, "el-steps"), style: attrs.style }, slots);
  },
});

const UiStep = defineComponent({
  name: "UiStep",
  inheritAttrs: false,
  props: { title: String, description: String, status: String, icon: { default: undefined } },
  setup(props, { slots, attrs }) {
    return () =>
      h(Step, {
        ...omit(attrs, ["class", "style"]),
        title: props.title,
        description: props.description,
        status: props.status,
        icon: props.icon,
        class: cls(attrs, "el-step"),
        style: attrs.style,
      }, slots);
  },
});

const UiProgress = defineComponent({
  name: "UiProgress",
  inheritAttrs: false,
  props: { percentage: Number, type: String, status: String, showText: Boolean },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        Progress,
        {
          ...omit(attrs, ["class", "style"]),
          percent: props.percentage,
          type: props.type,
          status: props.status,
          showInfo: props.showText,
          class: cls(attrs, "el-progress"),
          style: attrs.style,
        },
        slots
      );
  },
});

const UiContainer = defineComponent({
  name: "UiContainer",
  inheritAttrs: false,
  setup(_, { slots, attrs }) {
    return () => h("section", { ...omit(attrs, ["class", "style"]), class: cls(attrs, "el-container"), style: attrs.style }, slots.default?.());
  },
});

const UiAside = defineComponent({
  name: "UiAside",
  inheritAttrs: false,
  props: { width: String },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        "aside",
        {
          ...omit(attrs, ["class", "style"]),
          class: cls(attrs, "el-aside"),
          style: { ...((attrs.style || {}) as any), ...(props.width ? { width: props.width, flex: `0 0 ${props.width}` } : {}) },
        },
        slots.default?.()
      );
  },
});

const UiHeader = defineComponent({
  name: "UiHeader",
  inheritAttrs: false,
  setup(_, { slots, attrs }) {
    return () => h("header", { ...omit(attrs, ["class", "style"]), class: cls(attrs, "el-header"), style: attrs.style }, slots.default?.());
  },
});

const components: Record<string, any> = {
  UiButton,
  UiButtonGroup,
  UiRow,
  UiCol,
  UiCard,
  UiSelect,
  UiOption: SelectOption,
  UiInput,
  UiCascader,
  UiInputNumber,
  UiRadioGroup,
  UiRadio,
  UiRadioButton,
  UiCheckboxGroup,
  UiCheckbox,
  UiSwitch,
  UiTooltip,
  UiPopover,
  UiDialog,
  UiForm,
  UiFormItem,
  UiTabPane,
  UiTabs,
  UiTag,
  UiEmpty,
  UiSlider,
  UiAlert,
  UiSteps,
  UiStep,
  UiProgress,
  UiContainer,
  UiAside,
  UiHeader,
};

export const UiPlugin = {
  install(app: App) {
    for (const [name, component] of Object.entries(components)) {
      app.component(name, component);
    }
  },
};

export default UiPlugin;
