import Fuse from "fuse.js";
import { WeaponDatabase, NormalModDatabase, WarframeDataBase } from "@/warframe/codex";
import { i18n } from "@/i18n";
import pinyin from "./pinyin";
import { camelCase } from "lodash-es";
import { CompanionDataBase } from "@/warframe/companionbuild";

/**
 * 搜索结果
 *
 * @export
 * @interface SearchResult
 */
export interface SearchResult {
  /** 唯一资源链接 */
  id: string;
  /** 类型 i18n化 */
  type: string;
  /** 名称 i18n化 */
  name: string;
  /** 描述 i18n化 */
  desc?: string;
  /** 搜索关键词 */
  tags?: string[];
  /** 拼音首字母 */
  pinyin?: string;
  /** 其他昵称 */
  alias?: string[];
}

export interface IndexedSearchResult {
  item: SearchResult;
  matches: {
    indices: [number, number][];
    value: string;
    key: string;
    arrayIndex: number;
  }[];
}

/**
 * 资源搜索引擎
 *
 * @export
 * @class SearchEngine
 */
export class SearchEngine {
  constructor() {
    this.init();
  }

  engine: Fuse<SearchResult>;
  /** 同一查询的复用（输入框来回删除/重输时命中） */
  private resultCache = new Map<string, ReturnType<Fuse<SearchResult>["search"]>>();

  config = {
    mod: true,
    weapon: true,
    wf: true,
    comp: true,
  };
  /**
   * 初始化搜索数据
   *
   * @memberof SearchEngine
   */
  init() {
    let searchData = [];
    // Weapon
    if (this.config.weapon) {
      const tagSet = new Set<string>();
      searchData = searchData.concat(
        WeaponDatabase.weapons.map(weapon => {
          const entity = {
            id: weapon.name,
            // 用 locName 兜底：新抓到的武器可能还没有 messages 词条，
            // 直接 i18n.t(weapon.id) 会返回 "messages.xxx" 导致搜索/拼音失效
            name: weapon.locName,
            type: "search.weapon",
            // decs:"",
            tags: weapon.tags.toArray().map(v => {
              tagSet.add(v);
              const key = `tags.${camelCase(v)}`;
              return i18n.te(key) ? i18n.t(key) : v;
            }),
          } as SearchResult;
          // 中文优化
          if (i18n.locale.startsWith("zh")) {
            entity.pinyin = pinyin.getCamelChars(entity.name);
          }
          // 黑话
          if (i18n.locale.startsWith("zh") && i18n.te(`alias.${camelCase(weapon.name)}`)) {
            entity.alias = i18n.t(`alias.${camelCase(weapon.name)}`).split(",");
          }
          return entity;
        })
      );
      // console.log(
      //   Array.from(tagSet)
      //     .map(v => `"${camelCase(v)}":"${v}",`)
      //     .join("\n")
      // );
    }
    // MOD
    if (this.config.mod) {
      const propSet = new Set<string>();
      searchData = searchData.concat(
        NormalModDatabase.map(mod => {
          const entity = {
            id: mod.id,
            name: mod.name,
            type: "search.mod",
            // decs: ""
            tags: mod.vProps.map(v => {
              if (v.id === v.shortName && v.id.length < 10) propSet.add(v.id);
              return (v.value > 0 ? "+" : v.value < 0 ? "-" : "") + v.shortName;
            }),
          } as SearchResult;
          // 中文优化
          if (i18n.locale.startsWith("zh")) {
            entity.pinyin = pinyin.getCamelChars(entity.name);
          }
          if (mod.id === mod.name) {
            console.log("i18n error:", mod.id);
          }
          return entity;
        })
      );
      // console.log(
      //   Array.from(propSet)
      //     .map(v => `"${camelCase(v)}":"${v}",`)
      //     .join("\n")
      // );
    }
    // Warframe
    if (this.config.wf) {
      searchData = searchData.concat(
        WarframeDataBase.Warframes.map(wf => {
          const entity = {
            id: wf.id,
            name: wf.name,
            type: "search.wf",
            // decs: ""
            tags: wf.tags.map(v => i18n.t(`tags.${camelCase(v)}`)),
          } as SearchResult;
          // 黑话
          if (i18n.locale.startsWith("zh") && i18n.te(`alias.${camelCase(wf.id)}`)) {
            entity.alias = i18n.t(`alias.${camelCase(wf.id)}`).split(",");
          }
          return entity;
        })
      );
    }
    // Companion
    if (this.config.comp) {
      searchData = searchData.concat(
        CompanionDataBase.Companions.map(comp => {
          const entity = {
            id: comp.id,
            name: comp.name,
            type: "search.comp",
            // decs: ""
            tags: comp.tags.filter(v => i18n.te(`tags.${camelCase(v)}`)).map(v => i18n.t(`tags.${camelCase(v)}`)),
          } as SearchResult;
          // 黑话
          if (i18n.locale.startsWith("zh") && i18n.te(`alias.${camelCase(comp.id)}`)) {
            entity.alias = i18n.t(`alias.${camelCase(comp.id)}`).split(",");
          }
          return entity;
        })
      );
    }
    // Enemy
    // Resource
    // Mission
    // Sentinel
    // Zaw
    // Kitgun
    // Amp

    // fuse init

    const options = {
      shouldSort: true,
      includeMatches: true,
      threshold: 0.4,
      location: 0,
      distance: 100,
      maxPatternLength: 32,
      minMatchCharLength: 1,
      keys: ["id", "name", "pinyin", "tags", "alias"],
    };
    this.engine = new Fuse(searchData, options); // "list" is the item array
  }
  search(query: string) {
    const key = (query || "").trim().toLowerCase();
    if (!key) return [];
    const cached = this.resultCache.get(key);
    if (cached) return cached;
    const raw = this.engine.search(key);
    if (this.resultCache.size >= 100) {
      const oldest = this.resultCache.keys().next().value;
      if (oldest !== undefined) this.resultCache.delete(oldest);
    }
    this.resultCache.set(key, raw);
    return raw;
  }
}
