import { maxBy, max } from "lodash-es";
import { strSimilarity } from "../util";

/**MOD上的裂罅属性 */
export interface RivenPropertyValue {
  id: string;
  name: string;
  value: number;
}
/**
 * 裂罅属性条目
 *
 * 符号标记说明,如: DSR-Z 即为伤害多重射速负后座
 */
export interface RivenProperty {
  id: string;
  name: string;
  eName: string;
  sName: string;
  prefix: string;
  subfix: string;
  onlyPositive?: boolean;
  onlyNegative?: boolean;
  nopercent?: boolean;
  negative?: boolean;
  noDmg?: boolean;
  displayPre?: string;
  eDisplayPre?: string;
  /** 通过裂罅拼接获得，不会出现在普通循环的随机词条池中 */
  spliced?: boolean;
}

const baseProperty: RivenProperty[] = [
  { id: "0", sName: "暴击率", eName: "Critical Chance", name: "暴击率", prefix: "crita", subfix: "cron" }, //
  { id: "1", sName: "暴击伤害", eName: "Critical Damage", name: "暴击伤害", prefix: "acri", subfix: "tis" }, //
  { id: "2", sName: "触发率", eName: "Status Chance", name: "触发几率", prefix: "hexa", subfix: "dex", noDmg: true }, //
  { id: "3", sName: "触发时间", eName: "Status Duration", name: "触发时间", prefix: "deci", subfix: "des", noDmg: true }, //
  { id: "4", sName: "火伤", eName: "Heat", name: "火焰伤害", prefix: "igni", subfix: "pha", onlyPositive: true }, //
  { id: "5", sName: "冰伤", eName: "Cold", name: "冰冻伤害", prefix: "geli", subfix: "do", onlyPositive: true }, //
  { id: "6", sName: "毒伤", eName: "Toxin", name: "毒素伤害", prefix: "toxi", subfix: "tox", onlyPositive: true }, //
  { id: "7", sName: "电伤", eName: "Electricity", name: "电击伤害", prefix: "vexi", subfix: "tio", onlyPositive: true }, //
  { id: "8", sName: "冲击", eName: "Impact", name: "冲击伤害", prefix: "magna", subfix: "ton" }, //
  { id: "9", sName: "穿刺", eName: "Puncture", name: "穿刺伤害", prefix: "insi", subfix: "cak" }, //
  { id: "A", sName: "切割", eName: "Slash", name: "切割伤害", prefix: "sci", subfix: "sus" }, //
  { id: "G", sName: "Grineer伤害", eName: "Damage to Grineer", name: "对Grineer伤害", prefix: "argi", subfix: "con" }, //
  { id: "I", sName: "Infested伤害", eName: "Damage to Infested", name: "对Infested伤害", prefix: "pura", subfix: "ada" }, //
  { id: "C", sName: "Corpus伤害", eName: "Damage to Corpus", name: "对Corpus伤害", prefix: "manti", subfix: "tron" }, //
];
const base2Property: RivenProperty[] = baseProperty.map(v =>
  v.id === "0" ? { id: "0", sName: "暴击率", eName: "Critical Chance", name: "暴击几率（重击时x2）", prefix: "crita", subfix: "cron" } : v
);
const gunProperty: RivenProperty[] = [
  { id: "D", sName: "伤害", eName: "Damage", name: "伤害", prefix: "visi", subfix: "ata" }, //
  { id: "S", sName: "多重", eName: "Multishot", name: "多重射击", prefix: "sati", subfix: "can" }, //
  { id: "R", sName: "射速", eName: "Fire Rate", name: "射速", prefix: "croni", subfix: "dra" }, //
  { id: "L", sName: "弹匣", eName: "Magazine Capacity", name: "弹匣容量", prefix: "arma", subfix: "tin" }, //
  { id: "F", sName: "装填", eName: "Reload Speed", name: "装填速度", prefix: "feva", subfix: "tak" }, //
  { id: "M", sName: "弹药", eName: "Ammo Maximum", name: "弹药最大值", prefix: "ampi", subfix: "bin", noDmg: true }, //
  { id: "P", sName: "穿透", eName: "Punch Through", name: "穿透", prefix: "lexi", subfix: "nok", onlyPositive: true, nopercent: true, noDmg: true }, //
  { id: "H", sName: "变焦", eName: "Zoom", name: "变焦", prefix: "hera", subfix: "lis", noDmg: true }, //
  { id: "V", sName: "弹道", eName: "Projectile Speed", name: "投射物速度", prefix: "conci", subfix: "nak", noDmg: true }, //
  { id: "Z", sName: "后坐", eName: "Weapon Recoil", name: "后坐力", prefix: "zeti", subfix: "mag", negative: true, noDmg: true }, //
];

const gun2Property: RivenProperty[] = gunProperty.map(v =>
  v.id === "R" ? { id: "R", sName: "射速", eName: "Firerate (x2 for Bows)", name: "射速（弓类武器效果加倍）", prefix: v.prefix, subfix: v.subfix } : v
);

const meleeProperty: RivenProperty[] = [
  { id: "K", sName: "伤害", eName: "Melee Damage", name: "近战伤害", prefix: "visi", subfix: "ata" }, //
  { id: "T", sName: "范围", eName: "Range", name: "攻击范围", prefix: "locti", subfix: "tor", noDmg: true, nopercent: true }, //
  { id: "J", sName: "攻速", eName: "Attack Speed", name: "攻击速度", prefix: "croni", subfix: "dra" }, //
  { id: "B", sName: "初始连击", eName: "Initial Combo", name: "初始连击", prefix: "para", subfix: "um", noDmg: true, nopercent: true, onlyPositive: true }, //
  { id: "U", sName: "连击效率", eName: "Combo Efficiency", name: "连击效率", prefix: "forti", subfix: "us", noDmg: true }, //
  { id: "N", sName: "连击时间", eName: "Combo Duration", name: "连击持续时间", prefix: "tempi", subfix: "nem", nopercent: true, noDmg: true }, //
  {
    id: "E",
    sName: "滑行暴击",
    eName: "chance to be a Critical Hit.",
    eDisplayPre: "Slide Attack has",
    displayPre: "滑行攻击有",
    name: "的几率造成暴击",
    prefix: "pleci",
    subfix: "nent",
  }, //
  { id: "X", sName: "处决伤害", eName: "Finisher Damage", name: "处决伤害", prefix: "exi", subfix: "cta", noDmg: true }, //
  { id: "O", sName: "连击获取", eName: "Combo Count Chance", name: "的几率获得额外连击数", prefix: "laci", subfix: "nus", noDmg: true, onlyPositive: true }, //
  { id: "Q", sName: "连击获取", eName: "Combo Count Chance", name: "的几率无法获得连击数", prefix: "laci", subfix: "nus", noDmg: true, onlyNegative: true }, //
];

/**
 * 裂罅拼接（Riven Splicer）产生的 18 个专属词条。
 * id 继续沿用单字符，以兼容裂罅二维码 / 分享码中的属性编码。
 */
const splicedCommonProperty: RivenProperty[] = [
  { id: "b", sName: "爆炸", eName: "Blast Damage", name: "爆炸伤害", prefix: "fraga", subfix: "tus", onlyPositive: true, spliced: true }, //
  { id: "d", sName: "腐蚀", eName: "Corrosive Damage", name: "腐蚀伤害", prefix: "cori", subfix: "or", onlyPositive: true, spliced: true }, //
  { id: "j", sName: "毒气", eName: "Gas Damage", name: "毒气伤害", prefix: "cali", subfix: "fel", onlyPositive: true, spliced: true }, //
  { id: "n", sName: "磁力", eName: "Magnetic Damage", name: "磁力伤害", prefix: "magni", subfix: "bra", onlyPositive: true, spliced: true }, //
  { id: "o", sName: "辐射", eName: "Radiation Damage", name: "辐射伤害", prefix: "radi", subfix: "lo", onlyPositive: true, spliced: true }, //
  { id: "p", sName: "病毒", eName: "Viral Damage", name: "病毒伤害", prefix: "cari", subfix: "sco", onlyPositive: true, spliced: true }, //
  { id: "W", sName: "状态伤害", eName: "Status Damage", name: "状态伤害", prefix: "plaga", subfix: "mna", onlyPositive: true, spliced: true }, //
  { id: "=", sName: "对Orokin", eName: "Damage vs. Orokin", name: "对Orokin伤害", prefix: "effi", subfix: "tas", onlyPositive: true, spliced: true }, //
  { id: "?", sName: "对Scaldra", eName: "Damage vs. Scaldra", name: "对Scaldra伤害", prefix: "exsi", subfix: "llo", onlyPositive: true, spliced: true }, //
  { id: "~", sName: "对Techrot", eName: "Damage vs. Techrot", name: "对Techrot伤害", prefix: "muti", subfix: "gia", onlyPositive: true, spliced: true }, //
];

const splicedGunProperty: RivenProperty[] = [
  { id: "q", sName: "弹药效率", eName: "Ammo Efficiency", name: "弹药效率", prefix: "parci", subfix: "pia", onlyPositive: true, spliced: true }, //
  { id: "w", sName: "收起时装填", eName: "Reload While Holstered", name: "收起时装填", prefix: "parci", subfix: "pia", onlyPositive: true, spliced: true }, //
  { id: "Y", sName: "弱点伤害", eName: "Weak Point Damage", name: "弱点伤害", prefix: "eni", subfix: "vo", onlyPositive: true, spliced: true }, //
  { id: "#", sName: "弱点暴击", eName: "Weak Point Critical Chance", name: "弱点暴击几率", prefix: "exiti", subfix: "eus", onlyPositive: true, spliced: true }, //
];

const splicedMeleeProperty: RivenProperty[] = [
  { id: "$", sName: "重击蓄力", eName: "Heavy Attack Wind Up Speed", name: "重击蓄力速度", prefix: "uti", subfix: "tia", onlyPositive: true, spliced: true }, //
  { id: "%", sName: "重击伤害", eName: "Melee Damage on Heavy Attack", name: "重击伤害", prefix: "tori", subfix: "bo", onlyPositive: true, spliced: true }, //
  { id: "@", sName: "格挡角度", eName: "Parry Angle", name: "格挡角度", prefix: "defi", subfix: "so", onlyPositive: true, spliced: true }, //
  { id: "&", sName: "震地攻击", eName: "Slam Attack Damage", name: "震地攻击伤害", prefix: "proci", subfix: "lam", onlyPositive: true, spliced: true }, //
];

export interface RivenProperties {
  Rifle: RivenProperty[];
  Shotgun: RivenProperty[];
  Secondary: RivenProperty[];
  Kitgun: RivenProperty[];
  Melee: RivenProperty[];
  Zaw: RivenProperty[];
  "Arch-Gun": RivenProperty[];
  "Arch-Melee": RivenProperty[];
  Amp: RivenProperty[];
  all: RivenProperty[];
}

export type RivenTypes = keyof RivenProperties;

export const RivenPropertyDataBase: RivenProperties = {
  Rifle: baseProperty.concat(gun2Property, splicedCommonProperty, splicedGunProperty),
  Shotgun: baseProperty.concat(gun2Property, splicedCommonProperty, splicedGunProperty),
  Secondary: baseProperty.concat(gunProperty, splicedCommonProperty, splicedGunProperty),
  Kitgun: baseProperty.concat(gunProperty, splicedCommonProperty, splicedGunProperty),
  "Arch-Gun": baseProperty.concat(
    gun2Property.filter(v => v.id != "V"),
    splicedCommonProperty,
    splicedGunProperty.filter(v => v.id != "w")
  ),
  "Arch-Melee": [],
  Amp: [],
  Melee: base2Property.concat(meleeProperty, splicedCommonProperty, splicedMeleeProperty),
  Zaw: base2Property.concat(meleeProperty, splicedCommonProperty, splicedMeleeProperty),
  all: baseProperty.concat(gunProperty, meleeProperty, splicedCommonProperty, splicedGunProperty, splicedMeleeProperty),
};

export const ExtraDmgSet = new Set(["4", "5", "6", "7", "8", "9", "A", "etau", "evd"]);

const RPVBRifle = {
  0: 14.9994, // 暴击率
  1: 11.9997, // 暴击伤害
  2: 9, // 触发几率
  3: 9.999, // 触发时间
  4: 9, // 火焰伤害
  5: 9, // 冰冻伤害
  6: 9, // 毒素伤害
  7: 9, // 电击伤害
  8: 18, // 冲击伤害
  9: 18, // 穿刺伤害
  A: 18, // 切割伤害
  G: 4.5, // 对Grineer伤害
  I: 4.5, // 对Infested伤害
  C: 4.5, // 对Corpus伤害
  D: 16.49997, // 伤害
  S: 9, // 多重射击
  R: 6.003, // 射速（弓类武器效果加倍）
  L: 4.9995, // 弹匣容量
  F: 4.9995, // 装填速度
  M: 4.995, // 弹药最大值
  P: 27, // 穿透
  H: 5.9994, // 变焦
  V: 9, // 投射物速度
  Z: -9, // 后坐力
  b: 9, // 爆炸伤害（拼接）
  d: 9, // 腐蚀伤害（拼接）
  j: 9, // 毒气伤害（拼接）
  n: 9, // 磁力伤害（拼接）
  o: 9, // 辐射伤害（拼接）
  p: 9, // 病毒伤害（拼接）
  W: 9, // 状态伤害（拼接）
  Y: 22.5, // 弱点伤害（拼接）
  "#": 24.75, // 弱点暴击几率（拼接）
  q: 4.5, // 弹药效率（拼接）
  w: 9, // 收起时装填（拼接）
  "=": 4.5, // 对Orokin伤害（拼接）
  "?": 4.5, // 对Scaldra伤害（拼接）
  "~": 4.5, // 对Techrot伤害（拼接）
};
const RPVBShotgun = {
  0: 9, // 暴击率
  1: 9, // 暴击伤害
  2: 9, // 触发几率
  3: 9.999, // 触发时间
  4: 9, // 火焰伤害
  5: 9, // 冰冻伤害
  6: 9, // 毒素伤害
  7: 9, // 电击伤害
  8: 18, // 冲击伤害
  9: 18, // 穿刺伤害
  A: 18, // 切割伤害
  G: 4.5, // 对Grineer伤害
  I: 4.5, // 对Infested伤害
  C: 4.5, // 对Corpus伤害
  D: 16.47, // 伤害
  S: 11.97, // 多重射击
  R: 9, // 射速
  L: 4.9995, // 弹匣容量
  F: 4.9995, // 装填速度
  M: 9, // 弹药最大值
  P: 27, // 穿透
  H: 4.1994, // 变焦
  V: 9, // 投射物速度
  Z: -9, // 后坐力
  b: 9, // 爆炸伤害（拼接）
  d: 9, // 腐蚀伤害（拼接）
  j: 9, // 毒气伤害（拼接）
  n: 9, // 磁力伤害（拼接）
  o: 9, // 辐射伤害（拼接）
  p: 9, // 病毒伤害（拼接）
  W: 9, // 状态伤害（拼接）
  Y: 22.5, // 弱点伤害（拼接）
  "#": 24.75, // 弱点暴击几率（拼接）
  q: 4.5, // 弹药效率（拼接）
  w: 9, // 收起时装填（拼接）
  "=": 4.5, // 对Orokin伤害（拼接）
  "?": 4.5, // 对Scaldra伤害（拼接）
  "~": 4.5, // 对Techrot伤害（拼接）
};
const RPVBPistol = {
  0: 14.9994, // 暴击率
  1: 9, // 暴击伤害
  2: 9, // 触发几率
  3: 9.999, // 触发时间
  4: 9, // 火焰伤害
  5: 9, // 冰冻伤害
  6: 9, // 毒素伤害
  7: 9, // 电击伤害
  8: 18, // 冲击伤害
  9: 18, // 穿刺伤害
  A: 18, // 切割伤害
  G: 4.5, // 对Grineer伤害
  I: 4.5, // 对Infested伤害
  C: 4.5, // 对Corpus伤害
  D: 21.96, // 伤害
  S: 11.97, // 多重射击
  R: 7.47, // 射速
  L: 4.9995, // 弹匣容量
  F: 4.9995, // 装填速度
  M: 9, // 弹药最大值
  P: 27, // 穿透
  H: 8.01, // 变焦
  V: 9, // 投射物速度
  Z: -9, // 后坐力
  b: 9, // 爆炸伤害（拼接）
  d: 9, // 腐蚀伤害（拼接）
  j: 9, // 毒气伤害（拼接）
  n: 9, // 磁力伤害（拼接）
  o: 9, // 辐射伤害（拼接）
  p: 9, // 病毒伤害（拼接）
  W: 9, // 状态伤害（拼接）
  Y: 22.5, // 弱点伤害（拼接）
  "#": 24.75, // 弱点暴击几率（拼接）
  q: 4.5, // 弹药效率（拼接）
  w: 9, // 收起时装填（拼接）
  "=": 4.5, // 对Orokin伤害（拼接）
  "?": 4.5, // 对Scaldra伤害（拼接）
  "~": 4.5, // 对Techrot伤害（拼接）
};
const RPVBArchgun = {
  0: 9.99, // 暴击率
  1: 8.01, // 暴击伤害
  2: 6.03, // 触发几率
  3: 9.999, // 触发时间
  4: 11.97, // 火焰伤害
  5: 11.97, // 冰冻伤害
  6: 11.97, // 毒素伤害
  7: 11.97, // 电击伤害
  8: 18, // 冲击伤害
  9: 18, // 穿刺伤害
  A: 18, // 切割伤害
  G: 4.5, // 对Grineer伤害
  I: 4.5, // 对Infested伤害
  C: 4.5, // 对Corpus伤害
  D: 9.99, // 伤害
  S: 6.03, // 多重射击
  R: 6.003, // 射速
  L: 6.03, // 弹匣容量
  F: 9.99, // 装填速度
  M: 9.99, // 弹药最大值
  P: 27, // 穿透
  H: 5.9994, // 变焦
  V: 9, // 投射物速度
  Z: -9, // 后坐力
  b: 9, // 爆炸伤害（拼接）
  d: 9, // 腐蚀伤害（拼接）
  j: 9, // 毒气伤害（拼接）
  n: 9, // 磁力伤害（拼接）
  o: 9, // 辐射伤害（拼接）
  p: 9, // 病毒伤害（拼接）
  W: 9, // 状态伤害（拼接）
  Y: 22.5, // 弱点伤害（拼接）
  "#": 24.75, // 弱点暴击几率（拼接）
  q: 4.5, // 弹药效率（拼接）
  "=": 4.5, // 对Orokin伤害（拼接）
  "?": 4.5, // 对Scaldra伤害（拼接）
  "~": 4.5, // 对Techrot伤害（拼接）
};
const RPVBMelee = {
  0: 18, // 暴击率
  1: 9, // 暴击伤害
  2: 9, // 触发几率
  3: 9.999, // 触发时间
  4: 9, // 火焰伤害
  5: 9, // 冰冻伤害
  6: 9, // 毒素伤害
  7: 9, // 电击伤害
  8: 18, // 冲击伤害
  9: 18, // 穿刺伤害
  A: 18, // 切割伤害
  G: 4.5, // 对Grineer伤害
  I: 4.5, // 对Infested伤害
  C: 4.5, // 对Corpus伤害
  K: 16.47, // 近战伤害
  T: 19.422, // 攻击范围
  J: 5.49, // 攻击速度
  B: 245.016, // 初始连击
  U: 7.344, // 连击效率
  O: 5.877, // 连击获取
  Q: 10.485, // 连击获取
  N: 81, // 连击持续时间
  E: 12.0006, // 滑行攻击造成暴击几率
  X: 11.97, // 处决伤害
  b: 9, // 爆炸伤害（拼接）
  d: 9, // 腐蚀伤害（拼接）
  j: 9, // 毒气伤害（拼接）
  n: 9, // 磁力伤害（拼接）
  o: 9, // 辐射伤害（拼接）
  p: 9, // 病毒伤害（拼接）
  W: 9, // 状态伤害（拼接）
  "=": 4.5, // 对Orokin伤害（拼接）
  "?": 4.5, // 对Scaldra伤害（拼接）
  "~": 4.5, // 对Techrot伤害（拼接）
  $: 11.97, // 重击蓄力速度（拼接）
  "%": 11.97, // 重击伤害（拼接）
  "@": 8.1, // 格挡角度（拼接）
  "&": 11.97, // 震地攻击伤害（拼接）
};
/**
 * 属性基础值
 */
export const RivenPropertyValueBaseDataBase = {
  Rifle: RPVBRifle,
  Shotgun: RPVBShotgun,
  Secondary: RPVBPistol,
  Kitgun: RPVBPistol,
  Melee: RPVBMelee,
  Zaw: RPVBMelee,
  "Arch-Gun": RPVBArchgun,
};

export const ModTypeTable = {
  Rifle: { name: "rifle", include: [0 /* MainTag.Rifle */] },
  Shotgun: { name: "shotgun", include: [1 /* MainTag.Shotgun */] },
  Secondary: { name: "secondary", include: [2, 3 /* MainTag.Secondary, MainTag.Kitgun */] },
  Melee: { name: "melee", include: [4, 5 /* MainTag.Melee, MainTag.Zaw */] },
  Archwing: { name: "archwing", include: [6, 7 /* MainTag["Arch-Gun"], MainTag["Arch-Melee"] */] },
};

const propRegExpsFactory = (name: RivenTypes) =>
  new RegExp(
    `(?:(${RivenPropertyDataBase[name].map(v => v.prefix).join("|")})-)?(${RivenPropertyDataBase[name].map(v => v.prefix).join("|")})(${RivenPropertyDataBase[
      name
    ]
      .map(v => v.subfix)
      .join("|")})`,
    "i"
  );

/**
 * 主要工具类
 */
export class RivenDatabase {
  /** 属性名称 -> 属性 index */
  private propDict = new Map<string, number>();
  /** 武器名称 -> 倾向性 */
  private ratioDict = new Map<string, number>();

  private static instance = new RivenDatabase();

  static PropRegExps = {
    Rifle: propRegExpsFactory("Rifle"),
    Shotgun: propRegExpsFactory("Shotgun"),
    Secondary: propRegExpsFactory("Secondary"),
    Kitgun: propRegExpsFactory("Kitgun"),
    Melee: propRegExpsFactory("Melee"),
    Zaw: propRegExpsFactory("Zaw"),
    "Arch-Gun": propRegExpsFactory("Arch-Gun"),
    "Arch-Melee": propRegExpsFactory("Arch-Melee"),
  };
  static PrefixAll = new RegExp(
    `(?:${RivenPropertyDataBase.all.map(v => v.prefix).join("|")})(?:-|${RivenPropertyDataBase.all.map(v => v.subfix).join("|")})`,
    "i"
  );

  reload() {
    RivenPropertyDataBase.all.forEach((v, i) => {
      this.propDict.set(v.id, i);
      this.propDict.set(v.eName, i);
      this.propDict.set(v.name, i);
    });
  }

  static reload() {
    this.instance.reload();
  }

  /**
   * 查询是否有这个属性
   * @param name 属性名称
   */
  static hasProp(name: string) {
    return this.instance.propDict.has(name);
  }
  /**
   * 模糊识别属性名称
   * @param prop 属性名称
   */
  static findMostSimProp(prop: string) {
    if (this.hasProp(prop)) return RivenPropertyDataBase.all[this.instance.propDict.get(prop)];
    let propFinded = maxBy(RivenPropertyDataBase.all, v => max([strSimilarity(prop, v.eName), strSimilarity(prop, v.name)]));
    return propFinded;
  }
  /**
   * 通过名称或id获取属性
   * @param nameOrId 属性名称|id
   */
  static getPropByName(nameOrId: string) {
    return RivenPropertyDataBase.all[this.instance.propDict.get(nameOrId)];
  }

  /**
   * 通过tag获取属性
   * @param tag tag
   * @param stype
   * @param isPrefix 是否是前缀
   */
  static getPropByTag(tag: string, stype: string, isPrefix: boolean) {
    return RivenPropertyDataBase[stype].find(v => v[isPrefix ? "prefix" : "subfix"] == tag);
  }

  /**
   * 获取属性基础值
   * @param weaponType 武器通用名称
   * @param prop
   * @return 返回基础值 如果为-1说明错误
   */
  static getPropBaseValue(ratio: number, weaponType: string, propName: string): number {
    let prop = this.getPropByName(propName);
    if (weaponType in RivenPropertyValueBaseDataBase && prop) return RivenPropertyValueBaseDataBase[weaponType][prop.id] * ratio * (prop.nopercent ? 0.1 : 10);
    else return -1;
  }
}

(window as any).RivenDatabase = RivenDatabase;
