import fs from "fs-extra";
import _ from "lodash";
import { TMP_PREFIX } from "../var";
import { propMap, extPropMap, extRexProp } from "./mod.props";

// let polarities = new Set(mods.map(v => v.polarity));
// let rarities = new Set(mods.map(v => v.rarity));

enum polarityMap {
  AP_POWER = "=",
  AP_DEFENSE = "d",
  AP_TACTIC = "-",
  AP_ATTACK = "r",
  AP_WARD = "t",
  AP_UMBRA = "w",
  AP_PRECEPT = "y",
  AP_UNIVERSAL = "",
}

enum rarityMap {
  COMMON = "n",
  UNCOMMON = "c",
  RARE = "r",
  LEGENDARY = "l",
}

enum damageTypeMap {
  DT_POISON = "T",
  DT_SLASH = "S",
  DT_PUNCTURE = "P",
  DT_IMPACT = "I",
  DT_FREEZE = "C",
  DT_FIRE = "H",
  DT_ELECTRICITY = "E",
  DT_RADIATION = "R",
  DT_EXPLOSION = "B",
  DT_SENTIENT = "U",
}

export interface ModProp {
  key: string;
  value: number;
}

export interface Mod {
  name: string;
  type: string;
  props: ModProp[];
  polarity: string;
  rarity: string;
  baseDrain: number;
  fusionLimit: number;
  /** 官方导出标记的 Exilus / Utility 类别 */
  isUtility?: boolean;
}

const filterProps = [/^\D+$/];

const normalizePropText = (s: string) =>
  String(s || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** propMap 的 key 里混有旧的 <DT_*> 标记；匹配前统一去掉标记与多余空白 */
const normalizedPropMap = new Map<string, string>(Object.entries(propMap).map(([k, v]) => [normalizePropText(k), v as string]));
// 新版导出新增的组合元素（独立元素）描述
normalizedPropMap.set("% Corrosive", "ecd");
normalizedPropMap.set("% Radiation", "erd");
normalizedPropMap.set("% Magnetic", "emg");
normalizedPropMap.set("% Viral", "evr");
normalizedPropMap.set("% Gas", "egs");
normalizedPropMap.set("% Blast", "ebl");
normalizedPropMap.set("% Tau Damage", "etau");
normalizedPropMap.set("% Void Damage", "evd");
normalizedPropMap.set("% Impact Damage", "8");

const parseDescription = (desc: string[]) => {
  return (
    desc &&
    desc
      .flatMap(dd => String(dd).split(/\r?\n/))
      .map(dd => normalizePropText(dd))
      .filter(Boolean)
      .map(dd => {
        let m = dd.match(/^([\+\-]\d+(?:\.\d+)?)(.* .+)$/);
        if (m) {
          const key = normalizedPropMap.get(normalizePropText(m[2]));
          if (key) return [key, +m[1]];
        }
        // DE 对 Sentient 伤害用倍率写法（x1.03 = +3%），转成可计算的百分比
        const sentientMul = dd.match(/^x(\d+(?:\.\d+)?)\s+Damage to Sentients$/i);
        if (sentientMul) return ["smd", +((+sentientMul[1] - 1) * 100).toFixed(4)];
        const murmurMul = dd.match(/^x(\d+(?:\.\d+)?)\s+Damage to Murmur$/i);
        if (murmurMul) return ["mur", +((+murmurMul[1] - 1) * 100).toFixed(4)];
        if (extPropMap[dd]) return [extPropMap[dd]];
        if (extRexProp[dd]) return extRexProp[dd];
        // 触发条件行（"On Kill:" 等），保留下来用作“非自动填充”标记
        if (dd.endsWith(":")) return ["on" + _.upperFirst(_.camelCase(dd.slice(0, -1)))];
        return [dd];
      })
      .filter(Boolean)
      .map(([key, value]) => ({ key, value }) as ModProp)
  );
};

/**
 * 架势卡常把说明和数值写在同一行，例如
 * "The companion will ... relentlessly. +10% Impact Damage"。
 * 拆出可计算的数值属性；无法映射的说明则保留最高等级文本，避免卡面显示 0 级数值。
 */
const parseStanceDescription = (description: string[], maxDescription: string[]) => {
  const props: [string, any][] = [];
  (description || []).forEach((line, index) => {
    const text = normalizePropText(line);
    const statIndex = text.search(/[+-]\d+(?:\.\d+)?%/);
    if (statIndex > 0) {
      const prefix = text.slice(0, statIndex).trim();
      const stat = text.slice(statIndex).trim();
      const parsed = parseDescription([stat]);
      if (parsed.some(prop => prop.value != null)) {
        if (prefix) props.push([prefix, undefined]);
        props.push(...parsed.map(prop => [prop.key, prop.value] as [string, any]));
        return;
      }
    }
    props.push([normalizePropText(maxDescription?.[index] || text), undefined]);
  });
  return props;
};

/**
 * 新版导出里部分弱点 MOD 仍以整段文字输出；把它们转成计算引擎使用的 Y / # 属性。
 * 普通按级递增的属性仍由 NormalMod 乘 (level + 1)，所以这里需要按最高等级反推每级基础值。
 */
const normalizeWeakPointProp = (prop: ModProp, maxRank: number): ModProp => {
  if (prop.value != null) return prop;
  const text = normalizePropText(prop.key);

  // Pain Points：每层 +10%~+60%，最多 10 层；配卡器按最大层数计入
  let m = text.match(/^\+(\d+(?:\.\d+)?)% Weak Point Damage for 5s\. Stacks up to 10x\.$/i);
  if (m) return { key: "Y", value: +m[1] * 10 };

  // Death Sender / Exploitation / Final Mercy：0 级 +150%，3 级 +300%（只在可处决敌人时生效）
  m = text.match(/^\+(\d+(?:\.\d+)?)% Weakpoint Damage to enemies open to Mercy Kills$/i);
  if (m) return { key: "Y", value: (+m[1] * 2) / (maxRank + 1) };

  // Primary / Pistol Acuity 的暴击行；多射限制保留在静态 MOD 数据中
  m = text.match(/^\+(\d+(?:\.\d+)?)% Weak Point Critical Chance\. Multishot cannot be modified\.$/i);
  if (m) return { key: "#", value: +m[1] };

  // Worthy Comradery：0 级 +12.5%，5 级 +75%
  m = text.match(/^Squad receives \+(\d+(?:\.\d+)?)% Weak Point Critical Chance$/i);
  if (m) return { key: "#", value: +m[1] };

  return prop;
};

export const convertMods = (rawmods: any, rawwfs: any) => {
  const mods = (rawmods as DEUpgrade).ExportUpgrades.filter(mod => !mod.uniqueName?.includes("/Randomized/")) // filter riven mods
    .map(mod => {
      // 新版 Public Export 用按等级排列的 levelStats 取代了旧的 description；
      // 配卡系统存的是每级基础值，取 rank 0 的 stats 即可，NormalMod 会再乘 (level + 1)。
      const description = (mod.description?.length ? mod.description : (mod as any).levelStats?.[0]?.stats || []).flatMap((k: string) =>
        String(k).split(/\r?\n/)
      );
      const maxDescription =
        mod.type === "STANCE"
          ? ((mod as any).levelStats?.[mod.fusionLimit]?.stats || mod.description || []).flatMap((k: string) => String(k).split(/\r?\n/))
          : [];
      return { ...mod, description, maxDescription };
    });
  const warframes = (rawwfs as DEWarframe).ExportWarframes;

  const baseToWarframe = new Map(
    warframes
      .map(v => [v.parentName === "/Lotus/Types/Game/PowerSuits/PlayerPowerSuit" ? v.uniqueName : v.parentName, v.name] as [string, string])
      .filter(([, vv]) => !vv.includes("PRIME") && !vv.includes("UMBRA"))
  );
  baseToWarframe.delete("/Lotus/Types/Game/PowerSuits/PlayerPowerSuit");
  let props = _.uniq(
    [].concat(
      ...mods.map(
        v =>
          v.description &&
          v.description.map(desc => {
            let m = desc.match(/^[\+\-]\d+(?:\.\d+)?(.* .+)/);
            return m ? m[1] : desc;
          })
      )
    )
  )
    .filter(Boolean)
    .reduce((rst, next) => {
      rst[next] = "???";
      return rst;
    }, {});

  const converted = mods
    .map(({ name, polarity, rarity, type, subtype, baseDrain, fusionLimit, description, compatName, uniqueName, isUtility, maxDescription }) => {
      const props = (type === "STANCE" ? parseStanceDescription(description, maxDescription) : parseDescription(description).map(prop => [prop.key, prop.value]))
        .map(([key, value]) => normalizeWeakPointProp({ key, value } as ModProp, fusionLimit));
      return {
        name,
        type: [type, baseToWarframe.get(subtype)].filter(Boolean).join(","),
        compatName: compatName || null,
        internalName: uniqueName,
        props,
        polarity: polarityMap[polarity],
        rarity: rarityMap[rarity],
        baseDrain,
        fusionLimit,
        isUtility: !!isUtility,
      } as Mod;
    })
    .filter(v => v.polarity);
  return [converted, props] as [Mod[], any[]];
};
