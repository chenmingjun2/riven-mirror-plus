import { createApp as createVueApp, type App as VueApp } from "vue";

// 全局组件
import draggable from "vuedraggable";
import qrcode from "@/components/QRCode";
import WfIcon from "./components/WfIcon.vue";
import Tip from "./components/Tip.vue";

// UI：Ant Design Vue + 轻量兼容层（按需注册直接写在模板里的 a-* 组件，避免全量打包）
import { AutoComplete, Button, ConfigProvider, Dropdown, Form, Menu, Modal, message, notification } from "ant-design-vue";
import "ant-design-vue/dist/reset.css";
import "./less/display.css";
import "./less/ui.less";
import "./less/app.less";
import UiPlugin from "./ui";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CaretRightOutlined,
  CheckOutlined,
  CloseOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownOutlined,
  DownloadOutlined,
  DragOutlined,
  EditOutlined,
  LoadingOutlined,
  MinusCircleOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  SearchOutlined,
  SettingOutlined,
  ShareAltOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons-vue";

import { i18n } from "./i18n/";

// i18n
import { changeLocale, vi18n, global as i18nGlobal } from "./i18n/plugin";

// tour
import VueTour from "v3-tour";
import "v3-tour/dist/vue-tour.css";

import { createRouter } from "./router";
import { createStore } from "./store";
import App from "./App.vue";

export interface CreateAppResult {
  app: VueApp<Element>;
  router: ReturnType<typeof createRouter>;
  store: ReturnType<typeof createStore>;
}

/** 历史消息调用方式（对象参数 / .success 方法）-> Ant message */
const uiMessage: any = (options: any) => {
  if (typeof options === "string") return message.info(options);
  const type = options.type || "info";
  const fn = (message as any)[type] || message.info;
  const { type: _type, message: content, duration, showClose, ...rest } = options || {};
  return fn({
    content,
    duration: duration ? duration / 1000 : undefined,
    closable: showClose,
    ...rest,
  });
};
for (const type of ["success", "info", "warning", "error", "loading"]) {
  uiMessage[type] = (content: any, options: any = {}) => {
    const config = typeof content === "string" ? { content, ...options } : content;
    if (config && config.duration) config.duration = config.duration / 1000;
    return (message as any)[type](config);
  };
}
uiMessage.destroy = () => message.destroy();

const uiConfirm = (content: any, title: any, options: any = {}) =>
  new Promise((resolve, reject) => {
    Modal.confirm({
      title,
      content,
      okText: options.confirmButtonText,
      cancelText: options.cancelButtonText,
      centered: true,
      onOk: () => resolve("confirm"),
      onCancel: () => reject("cancel"),
    });
  });

const uiNotify: any = (options: any) => {
  if (typeof options === "string") return notification.info({ message: options });
  const type = options.type || "info";
  const fn = (notification as any)[type] || notification.info;
  return fn({
    message: options.title,
    description: options.message,
    duration: options.duration ? options.duration / 1000 : undefined,
    ...options,
  });
};

const loadingMasks = new WeakMap<HTMLElement, HTMLElement>();
function setLoading(el: HTMLElement, loading: boolean) {
  if (!el) return;
  if (loading) {
    if (loadingMasks.has(el)) return;
    const mask = document.createElement("div");
    mask.className = "ui-loading-mask";
    mask.innerHTML = '<span class="ui-loading-spinner"></span>';
    el.classList.add("ui-loading-host");
    el.appendChild(mask);
    loadingMasks.set(el, mask);
  } else {
    const mask = loadingMasks.get(el);
    if (mask) {
      mask.remove();
      loadingMasks.delete(el);
    }
    el.classList.remove("ui-loading-host");
  }
}
const loadingDirective = {
  mounted(el: HTMLElement, binding: any) {
    setLoading(el, !!binding.value);
  },
  updated(el: HTMLElement, binding: any) {
    setLoading(el, !!binding.value);
  },
  beforeUnmount(el: HTMLElement) {
    setLoading(el, false);
  },
};

export async function createApp({ beforeApp = () => {}, afterApp = () => {}, locale }: any = {}) {
  const store = createStore();
  const router = createRouter();
  // load extra i18n file
  await changeLocale(locale);
  if (!locale) console.log("using lang", locale || i18nGlobal.locale);
  i18n.inject(i18nGlobal);

  await beforeApp({ router, store });

  store.dispatch("load");

  const app = createVueApp(App);

  app.use(vi18n);
  app.use(router);
  app.use(store);
  app.use(ConfigProvider);
  app.use(Button);
  app.use(Dropdown);
  app.use(Menu);
  app.use(AutoComplete);
  app.use(Form);
  app.use(UiPlugin);
  app.use(VueTour);
  app.directive("loading", loadingDirective);
  app.config.globalProperties.$message = uiMessage;
  app.config.globalProperties.$confirm = uiConfirm;
  app.config.globalProperties.$notify = uiNotify;

  // 全局组件注册
  app.component("draggable", draggable);
  app.component("qrcode", qrcode);
  app.component("WfIcon", WfIcon);
  app.component("Tip", Tip);

  const icons = {
    ArrowLeftOutlined,
    ArrowRightOutlined,
    CaretRightOutlined,
    CheckOutlined,
    CloseOutlined,
    CopyOutlined,
    DeleteOutlined,
    DownOutlined,
    DownloadOutlined,
    DragOutlined,
    EditOutlined,
    LoadingOutlined,
    MinusCircleOutlined,
    PauseCircleOutlined,
    PlayCircleOutlined,
    PlusOutlined,
    QuestionCircleOutlined,
    SearchOutlined,
    SettingOutlined,
    ShareAltOutlined,
    VideoCameraOutlined,
  };
  for (const [name, component] of Object.entries(icons)) app.component(name, component);

  app.config.performance = true;
  app.config.errorHandler = (err, _instance, info) => {
    console.error("[Vue error]", err instanceof Error ? err.stack || err.message : String(err), info);
  };

  const result: CreateAppResult = { app, router, store };

  await afterApp(result);

  return result;
}

// ServiceWorker
import "./registerServiceWorker";

const langParameter = location.search.match(/(?:\?|&)lang=(.+?)(?=$|&)/);

import { RivenDatabase, WeaponDatabase } from "@/warframe/codex";

createApp({
  async beforeApp() {
    RivenDatabase.reload();
    await WeaponDatabase.loadDataOnline();
  },

  async afterApp({ app, router }: CreateAppResult) {
    // Vue Router 4+ 首次导航是异步的，等就绪再挂载可避免首屏闪烁
    await router.isReady();
    app.mount("#app");
  },

  locale: (langParameter && langParameter[1]) || localStorage.getItem("lang"),
});
