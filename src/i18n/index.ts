import { Translator } from "../warframe/translate";

type VueI18n = import("vue-i18n").VueI18n;

class I18nProxy {
  private _i18n: VueI18n;
  get locale() {
    return this._i18n && (this._i18n.locale as string);
  }
  set locale(value) {
    if (this._i18n) {
      this._i18n.locale = value;
      Translator.reload();
    }
  }
  inject(_i18n: VueI18n) {
    this._i18n = _i18n;
    Translator.reload();
  }
  /** 读取当前（或指定）语言的原始语言包对象，用于按命名空间访问词典 */
  getMessages(locale?: string): Record<string, any> {
    if (!this._i18n) return {};
    return this._i18n.getLocaleMessage(locale || (this._i18n.locale as string)) as Record<string, any>;
  }

  t(key: string, ...value: any) {
    if (this._i18n) return (this._i18n.t as any)(key, ...value) as string;
    return key;
  }
  te(key: string) {
    if (this._i18n) return this._i18n.te(key) || this._i18n.te(key, "en");
    return false;
  }
  a(key: string, ...value: any): any {
    if (this._i18n) return (this._i18n.t as any)(key, ...value) as string;
    return key;
  }
}

export const i18n = new I18nProxy();
