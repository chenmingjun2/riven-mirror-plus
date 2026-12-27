/**
 * 工匠使文物（Tektolyst Artifact）、文物 Mod、文物赋能以及增幅器/指挥官赋能的静态资料。
 *
 * 数值按满级卡面录入。文物 Mod 不占容量、没有极性，同一张不能重复装备；
 * 文物提供 5 个文物 Mod 槽和 1 个文物赋能槽，另有 2 个增幅器赋能槽与 2 个指挥官赋能槽。
 */

export type FocusSchool = "madurai" | "naramon" | "zenurik" | "vazarin" | "unairu";
export const FocusSchoolList: FocusSchool[] = ["madurai", "naramon", "zenurik", "vazarin", "unairu"];
export const FocusSchoolData: Record<FocusSchool, { name: string; strikeZh: string }> = {
  madurai: { name: "Madurai", strikeZh: "狂勇" },
  naramon: { name: "Naramon", strikeZh: "断命" },
  zenurik: { name: "Zenurik", strikeZh: "落书" },
  vazarin: { name: "Vazarin", strikeZh: "义决" },
  unairu: { name: "Unairu", strikeZh: "克戎" },
};

export type RuleSourceKind = "official-patch" | "wiki" | "measured" | "implementation";
export type ModelingStatus = "modeled" | "conditional" | "unmodeled";
export type AmpEffectTrigger = "always" | "onKill" | "onStatus" | "onCriticalHit" | "onHeadshot" | "onOperatorAbility" | "onVoidSling" | "onEnergyDepleted" | "afterVoidMode" | "onOverguardStripped" | "afterTauronStrike";

export interface CardRuleMeta {
  source: { kind: RuleSourceKind; label: string; url: string; verified: boolean };
  modeling: ModelingStatus;
  trigger?: AmpEffectTrigger;
  /** 建模边界；conditional 还可能在 assumed_max 策略下参与静态上限计算。 */
  noteZh: string;
  noteEn: string;
}

export type AmpEffectStat =
  | "ampBaseDamage"
  | "ampStatusChance"
  | "ampStatusDamage"
  | "ampMultishot"
  | "ampFireRate"
  | "ampAmmoEfficiency"
  | "ampCritChance"
  | "ampCritDamage"
  | "ampMaxEnergy"
  | "ampEnergyRegen"
  | "ampChargeDelay"
  | "ampFinalMultiplier";

export interface AmpEffectPer {
  /** 指定学派计张数；unique_other 只数其他学派且每种一次。 */
  kind: "school" | "unique_other";
  school?: FocusSchool;
}

export interface ArtifactModEffect {
  target: "amp";
  stat: AmpEffectStat;
  /** relative 为 +x%，multiply 为独立乘区。 */
  operation: "relative" | "multiply";
  value: number;
  per?: AmpEffectPer;
  /** 有触发条件的词条只有 assumed_max 策略才计入静态上限。 */
  trigger?: AmpEffectTrigger;
}

export interface ArtifactModData {
  id: string;
  /** messages 中的本地化 key。 */
  nameKey: string;
  name: string;
  school: FocusSchool;
  rarity: "common" | "uncommon" | "rare";
  maxRank: number;
  descriptionZh: string;
  descriptionEn: string;
  /** 类型化效果：不再借用普通 Mod 的 0/1/2/D/S 等属性码。 */
  effects: ArtifactModEffect[];
  meta: CardRuleMeta;
}

const artifactModSeeds: (Omit<ArtifactModData, "meta" | "effects"> & { effects?: ArtifactModEffect[] })[] = [
  {
    id: "sil_tabol",
    nameKey: "silTabol",
    name: "Sil-Tabol",
    school: "madurai",
    rarity: "uncommon",
    maxRank: 5,
    descriptionZh: "+60% 增幅器触发几率。每装备一张 Vazarin 学派文物 Mod，额外 +15% 触发伤害。",
    descriptionEn: "+60% Amp Status Chance. +15% Status Damage for each Vazarin School Mod.",
    effects: [
      { target: "amp", stat: "ampStatusChance", operation: "relative", value: 60 },
      { target: "amp", stat: "ampStatusDamage", operation: "relative", value: 15, per: { kind: "school", school: "vazarin" } },
    ],
  },
  {
    id: "ubri_kaneph",
    nameKey: "ubriKaneph",
    name: "Ubri-Kaneph",
    school: "madurai",
    rarity: "rare",
    maxRank: 5,
    descriptionZh: "+60% 增幅器伤害。每有一种其他学派的文物 Mod，额外 +10% 增幅器伤害。",
    descriptionEn: "+60% Damage to Amps. +10% bonus for each Mod from a unique other School.",
    effects: [
      { target: "amp", stat: "ampBaseDamage", operation: "relative", value: 60 },
      { target: "amp", stat: "ampBaseDamage", operation: "relative", value: 10, per: { kind: "unique_other" } },
    ],
  },
  {
    id: "hayan_dabor",
    nameKey: "hayanDabor",
    name: "Hayan-Dabor",
    school: "madurai",
    rarity: "common",
    maxRank: 5,
    descriptionZh: "+60% 增幅器多重射击。",
    descriptionEn: "+60% Amp Multishot.",
    effects: [{ target: "amp", stat: "ampMultishot", operation: "relative", value: 60 }],
  },
  {
    id: "vikla_safor",
    nameKey: "viklaSafor",
    name: "Vikla-Safor",
    school: "madurai",
    rarity: "common",
    maxRank: 5,
    descriptionZh: "+30% 增幅器射速，+30% 增幅器弹药效率。",
    descriptionEn: "+30% Amp Fire Rate, +30% Amp Ammo Efficiency.",
    effects: [
      { target: "amp", stat: "ampFireRate", operation: "relative", value: 30 },
      { target: "amp", stat: "ampAmmoEfficiency", operation: "relative", value: 30 },
    ],
  },
  {
    id: "omn_evi",
    nameKey: "omnEvi",
    name: "Omn-Evi",
    school: "naramon",
    rarity: "uncommon",
    maxRank: 5,
    descriptionZh: "+60% 增幅器暴击几率。每装备一张 Zenurik 学派文物 Mod，额外 +10% 暴击伤害。",
    descriptionEn: "+60% Amp Critical Chance. +10% Amp Critical Damage for each Zenurik School Mod.",
    effects: [
      { target: "amp", stat: "ampCritChance", operation: "relative", value: 60 },
      { target: "amp", stat: "ampCritDamage", operation: "relative", value: 10, per: { kind: "school", school: "zenurik" } },
    ],
  },
  {
    id: "metem_erun",
    nameKey: "metemErun",
    name: "Metem-Erun",
    school: "naramon",
    rarity: "rare",
    maxRank: 5,
    descriptionZh: "+30% 指挥官冲刺速度。每有一种其他学派的文物 Mod，额外 +5% 冲刺速度。",
    descriptionEn: "+30% Operator Sprint Speed. +5% for each Mod from a unique other School.",
  },
  {
    id: "evir_ti",
    nameKey: "evirTi",
    name: "Evir-Ti",
    school: "naramon",
    rarity: "common",
    maxRank: 3,
    descriptionZh: "+60% 指挥官跳跃高度。",
    descriptionEn: "+60% Operator Jump Height.",
  },
  {
    id: "hok_kaal",
    nameKey: "hokKaal",
    name: "Hok-Kaal",
    school: "naramon",
    rarity: "common",
    maxRank: 5,
    descriptionZh: "使用虚空模式后，下一次增幅器攻击额外造成 3 倍伤害（冷却 5 秒）。",
    descriptionEn: "After using Void Mode, the next Amp attack deals x3 bonus damage (5s cooldown).",
    effects: [{ target: "amp", stat: "ampFinalMultiplier", operation: "multiply", value: 3, trigger: "afterVoidMode" }],
  },
  {
    id: "vik_anam",
    nameKey: "vikAnam",
    name: "Vik-Anam",
    school: "zenurik",
    rarity: "uncommon",
    maxRank: 5,
    descriptionZh: "+30% 增幅器最大能量。每装备一张 Madurai 学派文物 Mod，额外 +5% 能量恢复速率。",
    descriptionEn: "+30% Maximum Amp Energy. +5% Amp Energy Regen Rate for each Madurai School Mod.",
    effects: [
      { target: "amp", stat: "ampMaxEnergy", operation: "relative", value: 30 },
      { target: "amp", stat: "ampEnergyRegen", operation: "relative", value: 5, per: { kind: "school", school: "madurai" } },
    ],
  },
  {
    id: "empazu_shol",
    nameKey: "empazuShol",
    name: "Empazu-Shol",
    school: "zenurik",
    rarity: "rare",
    maxRank: 5,
    descriptionZh: "+12% Tauron 打击初始充能。每有一种其他学派的文物 Mod，额外 +2%。",
    descriptionEn: "+12% Tauron Strike Initial Charge. +2% for each Mod from a unique other School.",
  },
  {
    id: "esti_vel_ikha",
    nameKey: "estiVelIkha",
    name: "Esti Vel-Ikha",
    school: "zenurik",
    rarity: "rare",
    maxRank: 5,
    descriptionZh: "+30% 最大虚空弹射距离。每有一种其他学派的文物 Mod，额外 +10% 虚空弹射范围。",
    descriptionEn: "+30% maximum Void Sling distance. +10% Void Sling radius for each Mod from a unique other School.",
  },
  {
    id: "sey_taph",
    nameKey: "seyTaph",
    name: "Sey-Taph",
    school: "zenurik",
    rarity: "common",
    maxRank: 5,
    descriptionZh: "+30% 虚空弹射效率。",
    descriptionEn: "+30% Void Sling Efficiency.",
  },
  {
    id: "da_ren",
    nameKey: "daRen",
    name: "Da-Ren",
    school: "vazarin",
    rarity: "uncommon",
    maxRank: 5,
    descriptionZh: "+300 指挥官护盾。每装备一张 Unairu 学派文物 Mod，额外 +30 护盾。",
    descriptionEn: "+300 Operator Shields. +30 bonus for each Unairu School Mod.",
  },
  {
    id: "metem_hakh",
    nameKey: "metemHakh",
    name: "Metem-Hakh",
    school: "vazarin",
    rarity: "rare",
    maxRank: 5,
    descriptionZh: "+30% 指挥官生命与护盾。每有一种其他学派的文物 Mod，额外 +15%。",
    descriptionEn: "+30% Operator Health & Shields. +15% for each Mod from a unique other School.",
  },
  {
    id: "lorun_tash",
    nameKey: "lorunTash",
    name: "Lorun-Tash",
    school: "vazarin",
    rarity: "common",
    maxRank: 3,
    descriptionZh: "+400 指挥官护甲。",
    descriptionEn: "+400 Operator Armor.",
  },
  {
    id: "yar_dal",
    nameKey: "yarDal",
    name: "Yar Dal",
    school: "vazarin",
    rarity: "common",
    maxRank: 5,
    descriptionZh: "+300 指挥官生命值。",
    descriptionEn: "+300 Operator Health.",
  },
  {
    id: "kaal_zidi",
    nameKey: "kaalZidi",
    name: "Kaal-zidi",
    school: "unairu",
    rarity: "uncommon",
    maxRank: 5,
    descriptionZh: "+30% 虚空模式效率。每装备一张 Naramon 学派文物 Mod，额外 +5% 移动速度。",
    descriptionEn: "+30% Void Mode Efficiency. +5% Movement Speed in Void Mode for each Naramon School Mod.",
  },
  {
    id: "lashta_vak",
    nameKey: "lashtaVak",
    name: "Lashta-Vak",
    school: "unairu",
    rarity: "rare",
    maxRank: 5,
    descriptionZh: "虚空弹射释放 12 米脉冲破坏容器。每有一种其他学派的文物 Mod，额外 +2 米。",
    descriptionEn: "Void Sling emits a pulse breaking Containers within 12m. +2m for each Mod from a unique other School.",
  },
  {
    id: "talsek_an",
    nameKey: "talsekAn",
    name: "Talsek-An",
    school: "unairu",
    rarity: "common",
    maxRank: 5,
    descriptionZh: "获得击倒免疫。格挡击倒时进入 3 秒虚空模式（冷却 7.5 秒）。",
    descriptionEn: "Gain knockdown immunity. When knockdown is blocked, enter Void Mode for 3s (7.5s cooldown).",
  },
  {
    id: "ulashta_shol",
    nameKey: "ulashtaShol",
    name: "Ulashta-Shol",
    school: "unairu",
    rarity: "common",
    maxRank: 3,
    descriptionZh: "-60% 传识干扰持续时间。",
    descriptionEn: "-60% Transference Static duration.",
  },
];

export const ArtifactModDatabase: ArtifactModData[] = artifactModSeeds.map(mod => {
  const effects = mod.effects || [];
  const conditional = effects.some(effect => !!effect.trigger);
  const modeling: ModelingStatus = conditional ? "conditional" : effects.length ? "modeled" : "unmodeled";
  const meta: CardRuleMeta = {
    source: {
      kind: "wiki",
      label: `Warframe Wiki · ${mod.name}`,
      url: `https://wiki.warframe.com/w/${mod.name.replace(/ /g, "_")}`,
      verified: false,
    },
    modeling,
    noteZh: conditional ? "触发后生效；仅在 assumed_max 策略下计入静态上限" : effects.length ? "已进入静态期望模型；数值按满级卡面" : "当前仅记录配装，不进入增幅器静态伤害",
    noteEn: conditional ? "Triggered; counted in the static ceiling only under assumed_max" : effects.length ? "Modeled in the static expectation at max rank" : "Loadout record only; not part of static Amp damage",
  };
  return { ...mod, effects, meta };
});

const artifactModMap = new Map(ArtifactModDatabase.map(mod => [mod.id, mod]));
export const getArtifactMod = (id: string) => artifactModMap.get(id) || null;

/** 与描述一致：unique_other 不把文物 Mod 自身所在学派算进去。 */
export function artifactEffectCount(mod: ArtifactModData, effect: ArtifactModEffect, equipped: (ArtifactModData | null)[]): number {
  if (!effect.per) return 1;
  const seated = equipped.filter(Boolean);
  if (effect.per.kind === "unique_other") {
    return new Set(seated.filter(other => other.school !== mod.school).map(other => other.school)).size;
  }
  return seated.filter(other => other.school === effect.per.school).length;
}

export interface ArcaneInfo {
  nameKey: string;
  name: string;
  descriptionZh: string;
  descriptionEn: string;
  /** 触发后才生效；选择装备本身不应把条件效果当作常驻。 */
  conditional?: boolean;
  /** 可使用上面第 4 条“触发时按层数”的赋能。 */
  stackable?: boolean;
  meta: CardRuleMeta;
}

/** 增幅器赋能：Virtuos 10 种与 Eternal 3 种。 */
export const AmpArcaneIds = ["vA", "vB", "vC", "vD", "vE", "vF", "vG", "vH", "vI", "vJ", "etA", "etB", "etC"];
/** 指挥官赋能：Magus 系列。 */
export const OperatorArcaneIds = [
  "mP",
  "mA",
  "mB",
  "mC",
  "mD",
  "mE",
  "mF",
  "mG",
  "mH",
  "mI",
  "mJ",
  "mK",
  "mL",
  "mM",
  "mN",
  "mO",
  "mQ",
  "mR",
  "mS",
];
/** 工匠使文物专属赋能：Zid-An 5 种。 */
export const ArtifactArcaneIds = ["ziA", "ziB", "ziC", "ziD", "ziE"];

const arcaneInfoSeed: Record<string, Omit<ArcaneInfo, "meta">> = {
  vA: { nameKey: "virtuosNull", name: "Virtuos Null", descriptionZh: "击杀时：4 秒内增幅器能量恢复 +20%。", descriptionEn: "On Kill: +20% Amp Energy Regeneration for 4s.", conditional: true },
  vB: { nameKey: "virtuosTempo", name: "Virtuos Tempo", descriptionZh: "击杀时：60% 几率在 8 秒内获得 +60% 射速。", descriptionEn: "On Kill: 60% chance for +60% Fire Rate for 8s.", conditional: true },
  vC: { nameKey: "virtuosFury", name: "Virtuos Fury", descriptionZh: "触发异常时：20% 几率在 4 秒内获得 +30% 伤害。", descriptionEn: "On Status Effect: 20% chance for +30% Damage for 4s.", conditional: true },
  vD: { nameKey: "virtuosStrike", name: "Virtuos Strike", descriptionZh: "暴击时：20% 几率在 4 秒内获得 +80% 暴击伤害。", descriptionEn: "On Critical Hit: 20% chance for +80% Critical Damage for 4s.", conditional: true },
  vE: { nameKey: "virtuosShadow", name: "Virtuos Shadow", descriptionZh: "爆头时：40% 几率在 12 秒内获得 +60% 暴击几率。", descriptionEn: "On Headshot: 40% chance for +60% Critical Chance for 12s.", conditional: true },
  vF: { nameKey: "virtuosGhost", name: "Virtuos Ghost", descriptionZh: "爆头时：40% 几率在 12 秒内获得 +60% 触发几率。", descriptionEn: "On Headshot: 40% chance for +60% Status Chance for 12s.", conditional: true },
  vG: { nameKey: "virtuosTrojan", name: "Virtuos Trojan", descriptionZh: "命中时：将 98% 虚空伤害转化为病毒伤害。", descriptionEn: "On Hit: Converts 98% Void Damage to Viral Damage." },
  vH: { nameKey: "virtuosSurge", name: "Virtuos Surge", descriptionZh: "命中时：将 98% 虚空伤害转化为电击伤害。", descriptionEn: "On Hit: Converts 98% Void Damage to Electricity Damage." },
  vI: { nameKey: "virtuosSpike", name: "Virtuos Spike", descriptionZh: "命中时：将 98% 虚空伤害转化为穿刺伤害。", descriptionEn: "On Hit: Converts 98% Void Damage to Puncture Damage." },
  vJ: { nameKey: "virtuosForge", name: "Virtuos Forge", descriptionZh: "命中时：将 98% 虚空伤害转化为火焰伤害。", descriptionEn: "On Hit: Converts 98% Void Damage to Heat Damage." },
  etA: { nameKey: "eternalEradicate", name: "Eternal Eradicate", descriptionZh: "指挥官技能后：8 秒内增幅器伤害 +60%。", descriptionEn: "On Operator Ability: +60% Damage to Amps for 8s.", conditional: true },
  etB: { nameKey: "eternalLogistics", name: "Eternal Logistics", descriptionZh: "虚空弹射后：8 秒内增幅器弹药效率 +75%。", descriptionEn: "On Void Sling: +75% Amp Ammo Efficiency for 8s.", conditional: true },
  etC: { nameKey: "eternalOnslaught", name: "Eternal Onslaught", descriptionZh: "能量耗尽时：8 秒内增幅器暴击几率 +180%。", descriptionEn: "On Energy Depleted: +180% Critical Chance for 8s.", conditional: true },
  ziA: { nameKey: "zidAnAsheir", name: "Zid-An Asheir", descriptionZh: "Tauron 打击每命中一个敌人，战甲武器触发几率 +6%（最高 300%，30 秒）；+18% Tauron 初始充能。", descriptionEn: "Tauron Strike hits grant Warframe weapons +6% Status Chance, up to 300% for 30s; +18% Tauron initial charge." },
  ziB: { nameKey: "zidAnHaras", name: "Zid-An Haras", descriptionZh: "Tauron 打击后 30 秒内战甲弹药效率 +48%；增幅器弹药效率 +18%。", descriptionEn: "+48% Warframe Ammo Efficiency for 30s after Tauron Strike; +18% Amp Ammo Efficiency." },
  ziC: { nameKey: "zidAnSekEel", name: "Zid-An Sek-Eel", descriptionZh: "激活 Tauron 打击后隐身 30 秒；+9% Tauron 充能速率。", descriptionEn: "30s invisibility after Tauron Strike; +9% Tauron Charge Rate." },
  ziD: { nameKey: "zidAnUskos", name: "Zid-An Uskos", descriptionZh: "指挥官或 Tauron 打击击杀时，次要武器火焰伤害 +2.4%，最高 250%，持续至任务结束。", descriptionEn: "Operator/Tauron kills grant Secondary Heat Damage +2.4%, up to 250% for the mission." },
  ziE: { nameKey: "zidAnOsbok", name: "Zid-An Osbok", descriptionZh: "虚空弹射剥离 30% 超宏防护；移除超宏防护时，增幅器暴击伤害 +3.0x，持续 15 秒。", descriptionEn: "Void Sling strips 30% Overguard; stripping it grants +3.0x Amp Critical Damage for 15s.", conditional: true },
  mP: { nameKey: "magusMelt", name: "Magus Melt", descriptionZh: "虚空弹射后：指挥官模式火焰伤害每层 +30%，最多 7 层，持续 15 秒。", descriptionEn: "On Void Sling: +30% Heat Damage in Operator Mode for 15s, stacking up to 7x.", conditional: true, stackable: true },
  mA: { nameKey: "magusVigor", name: "Magus Vigor", descriptionZh: "指挥官最大生命值大幅提高（满级 +600）。", descriptionEn: "Increases Operator Health (+600 at max rank)." },
  mB: { nameKey: "magusHusk", name: "Magus Husk", descriptionZh: "指挥官护甲提高（满级 +150）。", descriptionEn: "Increases Operator Armor (+150 at max rank)." },
  mC: { nameKey: "magusCloud", name: "Magus Cloud", descriptionZh: "虚空模式时减少受到的伤害。", descriptionEn: "Reduces damage taken in Void Mode." },
  mD: { nameKey: "magusCadence", name: "Magus Cadence", descriptionZh: "传识后提高冲刺速度。", descriptionEn: "Increases sprint speed after Transference." },
  mE: { nameKey: "magusReplenish", name: "Magus Replenish", descriptionZh: "虚空弹射时治疗指挥官。", descriptionEn: "Heals Operator on Void Sling." },
  mF: { nameKey: "magusElevate", name: "Magus Elevate", descriptionZh: "传识进入时几率治疗战甲。", descriptionEn: "On Transference In: chance to restore Warframe Health." },
  mG: { nameKey: "magusNourish", name: "Magus Nourish", descriptionZh: "传识后持续恢复战甲生命。", descriptionEn: "Restores Warframe Health over time after Transference." },
  mH: { nameKey: "magusOverload", name: "Magus Overload", descriptionZh: "虚空弹射击晕机械敌人并引发范围电击。", descriptionEn: "Void Sling stuns robotic enemies and discharges Electricity." },
  mI: { nameKey: "magusGlitch", name: "Magus Glitch", descriptionZh: "传识干扰时有机会抵抗它。", descriptionEn: "Chance to resist Transference Static." },
  mJ: { nameKey: "magusRevert", name: "Magus Revert", descriptionZh: "虚空弹射后可返回起点并恢复能量。", descriptionEn: "Void Sling can return you to your origin and restore Energy." },
  mK: { nameKey: "magusFirewall", name: "Magus Firewall", descriptionZh: "虚空模式中生成可吸收伤害的充能。", descriptionEn: "Void Mode generates charges that absorb damage." },
  mL: { nameKey: "magusDrive", name: "Magus Drive", descriptionZh: "传识出时提升殁世机甲移动速度。", descriptionEn: "On Transference Out: increases Necramech move speed." },
  mM: { nameKey: "magusLockdown", name: "Magus Lockdown", descriptionZh: "虚空弹射布下束缚敌人的地雷，随后爆炸造成穿刺伤害。", descriptionEn: "Void Sling deploys a mine that tethers and then damages enemies." },
  mN: { nameKey: "magusDestruct", name: "Magus Destruct", descriptionZh: "虚空弹射命中敌人时降低其 65% 穿刺伤害抗性。", descriptionEn: "Void Sling reduces enemy Puncture resistance by 65%." },
  mO: { nameKey: "magusAnomaly", name: "Magus Anomaly", descriptionZh: "传识进入时把 30 米内敌人拉向战甲。", descriptionEn: "On Transference In: pulls enemies within 30m toward the Warframe." },
  mQ: { nameKey: "magusAccelerant", name: "Magus Accelerant", descriptionZh: "提高敌人受到的火焰异常伤害 / 延长相关效果。", descriptionEn: "Increases Heat status damage dealt to enemies." },
  mR: { nameKey: "magusRepair", name: "Magus Repair", descriptionZh: "虚空模式治疗 30 米内战甲。", descriptionEn: "Void Mode heals Warframes within 30m." },
  mS: { nameKey: "magusAggress", name: "Magus Aggress", descriptionZh: "传识后重击类近战在接下来数次攻击中获得暴击伤害加成。", descriptionEn: "After Transference: Heavy Blades gain Critical Damage for several attacks." },
};

const arcaneTriggerMap: Record<string, AmpEffectTrigger> = {
  vA: "onKill",
  vB: "onKill",
  vC: "onStatus",
  vD: "onCriticalHit",
  vE: "onHeadshot",
  vF: "onHeadshot",
  etA: "onOperatorAbility",
  etB: "onVoidSling",
  etC: "onEnergyDepleted",
  ziB: "afterTauronStrike",
  ziC: "afterTauronStrike",
  ziD: "afterTauronStrike",
  ziE: "onOverguardStripped",
  mP: "onVoidSling",
};

export const ArcaneInfoMap: Record<string, ArcaneInfo> = Object.fromEntries(
  Object.entries(arcaneInfoSeed).map(([id, info]) => {
    const implementedIds = new Set(["vA", "vB", "vC", "vD", "vE", "vF", "vG", "vH", "vI", "vJ", "etA", "etB", "etC", "ziB", "mP"]);
    const implemented = implementedIds.has(id);
    const modeling: ModelingStatus = info.conditional ? (implemented ? "conditional" : "unmodeled") : implemented ? "modeled" : "unmodeled";
    const meta: CardRuleMeta = {
      source: {
        kind: "wiki",
        label: `Warframe Wiki · ${info.name}`,
        url: `https://wiki.warframe.com/w/${info.name.replace(/ /g, "_")}`,
        verified: false,
      },
      modeling,
      trigger: arcaneTriggerMap[id],
      noteZh:
        modeling === "modeled"
          ? "已进入静态期望模型；数值按满级卡面"
          : modeling === "conditional"
            ? "触发型或叠层型；按条件效果策略（不触发/按配置/满层上限）计入"
            : "仅记录配装，不进入增幅器静态伤害",
      noteEn:
        modeling === "modeled"
          ? "Modeled in the static expectation at max rank"
          : modeling === "conditional"
            ? "Triggered/stacking effect governed by the explicit conditional policy"
            : "Loadout record only; not part of static Amp damage",
    };
    return [id, { ...info, meta }];
  })
) as Record<string, ArcaneInfo>;
