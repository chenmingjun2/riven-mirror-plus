// 武器被动/特效：仅收录「有触发条件且会直接影响面板属性」的效果。
// 多层叠加类按满层计算；未列入的额外弹体、异常、爆炸、位移等机制不在此结算。
export interface WeaponEffectModifiers {
  /** 基伤加成（百分比，与基伤 MOD 加算） */
  baseDamageAdd?: number;
  /** 攻速加成（百分比，与攻速 MOD 加算） */
  fireRateAdd?: number;
  /** 攻速独立乘区倍率（例如 Dual Toxocyst 的 2.5 = +150%） */
  fireRateMul?: number;
  /** 装填速度加成（百分比） */
  reloadSpeedAdd?: number;
  /** 弹匣容量独立乘区倍率（例如 Pyrana Prime 的 2 = ×2） */
  magazineMul?: number;
  /** 后坐力独立乘区倍率（0.25 = -75%） */
  recoilMul?: number;
  /** 爆头伤害倍率加成（百分比） */
  headshotDamageAdd?: number;
  /** 爆头伤害独立乘区倍率（例如 Cernos Prime 的 1.5 = ×1.5，与同类爆头加成乘算） */
  headshotDamageMul?: number;
  /** 绝对暴击率加成（百分点） */
  critChanceAdd?: number;
  /** 暴击率倍率加成（百分比，与暴击率 MOD 加算） */
  critChanceMulAdd?: number;
  /** 弱点命中时的暴击率倍率加成（百分比） */
  weakPointCritChanceMulAdd?: number;
  /** 最终暴击倍率加值（绝对值，例如 +1.5 = +1.5×） */
  critMulAdd?: number;
  /** 暴击伤害倍率加成（百分比，与暴击伤害 MOD 加算） */
  critMulMulAdd?: number;
  /** 最终触发几率加值（百分点） */
  statusChanceAdd?: number;
  /** 触发几率倍率加成（百分比，与触发几率 MOD 加算） */
  statusChanceMulAdd?: number;
  /** 多重射击加成（百分比） */
  multishotAdd?: number;
  /** 最终伤害独立乘区倍率（例如 Dread 的 3 = ×3） */
  overallMul?: number;
  /** 追加元素伤害（百分比，按元素 MOD 的规则结算并参与元素合并） */
  toxinAdd?: number;
  heatAdd?: number;
  /** 追加独立火焰伤害（百分比，不与元素 MOD 合成） */
  standaloneHeatAdd?: number;
  /** 不消耗弹药 / 无限弹药 */
  infiniteAmmo?: boolean;
}

export interface WeaponPassiveEffect {
  id: string;
  /** zh：简体中文；tw：繁体中文；en：英文 */
  description: { zh: string; tw: string; en: string };
  modifiers: WeaponEffectModifiers;
  /** 仅普通射击形态生效（例如 Dread 的隐藏连击增伤不影响灵化形态） */
  normalModeOnly?: boolean;
}

export const WEAPON_PASSIVE_EFFECTS: Record<string, WeaponPassiveEffect> = {
  "Cernos Prime": {
    "id": "cernosPrime",
    "description": {
      "zh": "爆头命中时造成 +50% 额外伤害（与其他爆头伤害加成乘算）。",
      "tw": "爆頭命中時造成 +50% 額外傷害（與其他爆頭傷害加成乘算）。",
      "en": "Deals +50% bonus damage on headshots (multiplicative with other headshot bonuses)."
    },
    "modifiers": {
      "headshotDamageMul": 1.5
    }
  },
  "Zhuge Prime": {
    "id": "zhugePrime",
    "description": {
      "zh": "空弹匣装填时，装填速度 +50%。",
      "tw": "空彈匣裝填時，裝填速度 +50%。",
      "en": "Reloads 50% faster from a fully depleted magazine."
    },
    "modifiers": {
      "reloadSpeedAdd": 50
    }
  },
  "Nagantaka": {
    "id": "nagantaka",
    "description": {
      "zh": "用弩箭直接爆头击杀时，装填速度 +50%。",
      "tw": "用弩箭直接爆頭擊殺時，裝填速度 +50%。",
      "en": "Headshot kills from direct bolt damage increase reload speed by 50%."
    },
    "modifiers": {
      "reloadSpeedAdd": 50
    }
  },
  "Nagantaka Prime": {
    "id": "nagantaka",
    "description": {
      "zh": "用弩箭直接爆头击杀时，装填速度 +50%。",
      "tw": "用弩箭直接爆頭擊殺時，裝填速度 +50%。",
      "en": "Headshot kills from direct bolt damage increase reload speed by 50%."
    },
    "modifiers": {
      "reloadSpeedAdd": 50
    }
  },
  "Acceltra": {
    "id": "acceltra",
    "description": {
      "zh": "冲刺时装填速度 +25%。",
      "tw": "衝刺時裝填速度 +25%。",
      "en": "Reloads 25% faster while sprinting."
    },
    "modifiers": {
      "reloadSpeedAdd": 25
    }
  },
  "Acceltra Prime": {
    "id": "acceltra",
    "description": {
      "zh": "冲刺时装填速度 +25%。",
      "tw": "衝刺時裝填速度 +25%。",
      "en": "Reloads 25% faster while sprinting."
    },
    "modifiers": {
      "reloadSpeedAdd": 25
    }
  },
  "Buzlok": {
    "id": "buzlok",
    "description": {
      "zh": "信标命中后 20 秒内，绝对暴击率 +50%。",
      "tw": "信標命中後 20 秒內，絕對暴擊率 +50%。",
      "en": "Landing a tracer round grants +50% absolute Critical Chance for 20 seconds."
    },
    "modifiers": {
      "critChanceAdd": 50
    }
  },
  "Kuva Chakkhurr": {
    "id": "kuvaChakkhurr",
    "description": {
      "zh": "爆头命中时造成 +50% 额外伤害。",
      "tw": "爆頭命中時造成 +50% 額外傷害。",
      "en": "Deals +50% bonus damage on headshots."
    },
    "modifiers": {
      "headshotDamageAdd": 50
    }
  },
  "Synapse": {
    "id": "synapse",
    "description": {
      "zh": "爆头命中时造成 +20% 额外伤害。",
      "tw": "爆頭命中時造成 +20% 額外傷害。",
      "en": "Deals +20% bonus damage on headshots."
    },
    "modifiers": {
      "headshotDamageAdd": 20
    }
  },
  "Coda Synapse": {
    "id": "synapse",
    "description": {
      "zh": "爆头命中时造成 +20% 额外伤害。",
      "tw": "爆頭命中時造成 +20% 額外傷害。",
      "en": "Deals +20% bonus damage on headshots."
    },
    "modifiers": {
      "headshotDamageAdd": 20
    }
  },
  "Coda Bassocyst": {
    "id": "codaBassocyst",
    "description": {
      "zh": "处决（怜悯之击）击杀后 20 秒内：伤害与多重射击 +100%。",
      "tw": "處決（憐憫之擊）擊殺後 20 秒內：傷害與多重射擊 +100%。",
      "en": "A Mercy Kill grants +100% damage and Multishot for 20 seconds."
    },
    "modifiers": {
      "baseDamageAdd": 100,
      "multishotAdd": 100
    }
  },
  "Perigale": {
    "id": "perigale",
    "description": {
      "zh": "连续 4 次爆头或爆头击杀后触发「疾风」，4 秒内无限弹药（按已触发计算）。",
      "tw": "連續 4 次爆頭或爆頭擊殺後觸發「疾風」，4 秒內無限彈藥（按已觸發計算）。",
      "en": "4 headshots in a burst or a headshot kill grants Gale Force: infinite ammo for 4 seconds (toggle assumes active)."
    },
    "modifiers": {
      "infiniteAmmo": true
    }
  },
  "Perigale Prime": {
    "id": "perigale",
    "description": {
      "zh": "连续 4 次爆头或爆头击杀后触发「疾风」，4 秒内无限弹药（按已触发计算）。",
      "tw": "連續 4 次爆頭或爆頭擊殺後觸發「疾風」，4 秒內無限彈藥（按已觸發計算）。",
      "en": "4 headshots in a burst or a headshot kill grants Gale Force: infinite ammo for 4 seconds (toggle assumes active)."
    },
    "modifiers": {
      "infiniteAmmo": true
    }
  },
  "Dread": {
    "id": "dread",
    "description": {
      "zh": "连续命中可叠加隐藏伤害倍率，最高 3×（按满层计算；仅普通射击形态生效，灵化形态不参与）。",
      "tw": "連續命中可疊加隱藏傷害倍率，最高 3×（按滿層計算；僅普通射擊形態生效，靈化形態不參與）。",
      "en": "Consecutive hits build a hidden damage multiplier up to 3× (assumes max combo; normal firing mode only, Incarnon Form does not benefit)."
    },
    "modifiers": {
      "overallMul": 3
    },
    "normalModeOnly": true
  },
  "Evensong": {
    "id": "evensong",
    "description": {
      "zh": "击杀敌人后 30 秒内，为经验共享范围内的友军提供 +35% 多重射击。",
      "tw": "擊殺敵人後 30 秒內，為經驗共享範圍內的友軍提供 +35% 多重射擊。",
      "en": "On kill, grants allies within Affinity Range +35% Multishot for 30 seconds."
    },
    "modifiers": {
      "multishotAdd": 35
    }
  },
  "Daikyu Prime": {
    "id": "daikyuPrime",
    "description": {
      "zh": "弱点命中时暴击率 +250%（与其他暴击率加成加算）。",
      "tw": "弱點命中時暴擊率 +250%（與其他暴擊率加成加算）。",
      "en": "Weak point hits have +250% Critical Chance (additive)."
    },
    "modifiers": {
      "weakPointCritChanceMulAdd": 250
    }
  },
  "Akarius": {
    "id": "akarius",
    "description": {
      "zh": "冲刺时装填速度 +50%。",
      "tw": "衝刺時裝填速度 +50%。",
      "en": "Reloads 50% faster while sprinting."
    },
    "modifiers": {
      "reloadSpeedAdd": 50
    }
  },
  "Akarius Prime": {
    "id": "akarius",
    "description": {
      "zh": "冲刺时装填速度 +50%。",
      "tw": "衝刺時裝填速度 +50%。",
      "en": "Reloads 50% faster while sprinting."
    },
    "modifiers": {
      "reloadSpeedAdd": 50
    }
  },
  "Akmagnus Prime": {
    "id": "akmagnusPrime",
    "description": {
      "zh": "命中或造成异常状态时有 4% 几率触发「Chamber Cascade」：4 秒内无限弹药（按已触发计算）。",
      "tw": "命中或造成異常狀態時有 4% 幾率觸發「Chamber Cascade」：4 秒內無限彈藥（按已觸發計算）。",
      "en": "Each hit or status damage has a 4% chance to trigger Chamber Cascade: infinite ammo for 4 seconds (toggle assumes active)."
    },
    "modifiers": {
      "infiniteAmmo": true
    }
  },
  "Magnus Prime": {
    "id": "akmagnusPrime",
    "description": {
      "zh": "命中或造成异常状态时有 4% 几率触发「Chamber Cascade」：4 秒内无限弹药（按已触发计算）。",
      "tw": "命中或造成異常狀態時有 4% 幾率觸發「Chamber Cascade」：4 秒內無限彈藥（按已觸發計算）。",
      "en": "Each hit or status damage has a 4% chance to trigger Chamber Cascade: infinite ammo for 4 seconds (toggle assumes active)."
    },
    "modifiers": {
      "infiniteAmmo": true
    }
  },
  "Dual Toxocyst": {
    "id": "dualToxocyst",
    "description": {
      "zh": "爆头（包括灵化形态的弹跳爆头）后触发「疯狂」，持续 3 秒：射速 +150%（与其他射速加成乘算）、毒素伤害 +100%（与元素 MOD 加算并参与元素合并）、后坐力 -75%、无限弹药。灵化形态下仍可触发并享受射速/毒素/后坐力加成，但无限弹药不作用于灵化弹匣。",
      "tw": "爆頭（包括靈化形態的彈跳爆頭）後觸發「瘋狂」，持續 3 秒：射速 +150%（與其他射速加成乘算）、毒素傷害 +100%（與元素 MOD 加算並參與元素合併）、後坐力 -75%、無限彈藥。靈化形態下仍可觸發並享受射速/毒素/後坐力加成，但無限彈藥不作用於靈化彈匣。",
      "en": "Headshots (including Incarnon ricochet headshots) trigger Frenzy for 3 seconds: +150% Fire Rate (multiplicative), +100% Toxin damage (additive with elemental mods and combines), -75% recoil, and infinite ammo. Frenzy still applies in Incarnon Form for the fire rate, Toxin, and recoil bonuses, but its infinite ammo does not affect the Incarnon magazine."
    },
    "modifiers": {
      "fireRateMul": 2.5,
      "toxinAdd": 100,
      "infiniteAmmo": true,
      "recoilMul": 0.25
    }
  },
  "Arca Scisco": {
    "id": "arcaScisco",
    "description": {
      "zh": "命中敌人后触发「目标分析」：暴击率与触发几率 +4%，可叠加 5 层（按满层 +20% 计算）。",
      "tw": "命中敵人後觸發「目標分析」：暴擊率與觸發幾率 +4%，可疊加 5 層（按滿層 +20% 計算）。",
      "en": "Hitting an enemy triggers Target Analysis: +4% flat Critical Chance and Status Chance per stack, up to 5 stacks (+20%; assumes full stacks)."
    },
    "modifiers": {
      "critChanceAdd": 20,
      "statusChanceAdd": 20
    }
  },
  "Athodai": {
    "id": "athodai",
    "description": {
      "zh": "用主射击在弱点击杀后触发「超速」，持续 8 秒：射速 +100%、后坐力 -100%、无限弹药。",
      "tw": "用主射擊在弱點擊殺後觸發「超速」，持續 8 秒：射速 +100%、後坐力 -100%、無限彈藥。",
      "en": "Weak point kills with primary fire trigger Overdrive for 8 seconds: +100% Fire Rate, -100% recoil, infinite ammo."
    },
    "modifiers": {
      "fireRateAdd": 100,
      "infiniteAmmo": true,
      "recoilMul": 0
    }
  },
  "Athodai Prime": {
    "id": "athodai",
    "description": {
      "zh": "用主射击在弱点击杀后触发「超速」，持续 8 秒：射速 +100%、后坐力 -100%、无限弹药。",
      "tw": "用主射擊在弱點擊殺後觸發「超速」，持續 8 秒：射速 +100%、後坐力 -100%、無限彈藥。",
      "en": "Weak point kills with primary fire trigger Overdrive for 8 seconds: +100% Fire Rate, -100% recoil, infinite ammo."
    },
    "modifiers": {
      "fireRateAdd": 100,
      "infiniteAmmo": true,
      "recoilMul": 0
    }
  },
  "Knell": {
    "id": "knell",
    "description": {
      "zh": "弱点命中获得「死亡丧钟」，持续 2 秒、最多 3 层：获得无限弹药；每层 +0.5× 最终暴击倍率与 +20% 最终触发几率（按满 3 层计算）。",
      "tw": "弱點命中獲得「死亡喪鐘」，持續 2 秒、最多 3 層：獲得無限彈藥；每層 +0.5× 最終暴擊倍率與 +20% 最終觸發幾率（按滿 3 層計算）。",
      "en": "Weak point hits grant Death Knell for 2 seconds, stacking up to 3 times: grants infinite ammo, and each stack adds +0.5× final Critical Multiplier and +20% final Status Chance (assumes 3 stacks)."
    },
    "modifiers": {
      "infiniteAmmo": true,
      "critMulAdd": 1.5,
      "statusChanceAdd": 60
    }
  },
  "Knell Prime": {
    "id": "knell",
    "description": {
      "zh": "弱点命中获得「死亡丧钟」，持续 2 秒、最多 3 层：获得无限弹药；每层 +0.5× 最终暴击倍率与 +20% 最终触发几率（按满 3 层计算）。",
      "tw": "弱點命中獲得「死亡喪鐘」，持續 2 秒、最多 3 層：獲得無限彈藥；每層 +0.5× 最終暴擊倍率與 +20% 最終觸發幾率（按滿 3 層計算）。",
      "en": "Weak point hits grant Death Knell for 2 seconds, stacking up to 3 times: grants infinite ammo, and each stack adds +0.5× final Critical Multiplier and +20% final Status Chance (assumes 3 stacks)."
    },
    "modifiers": {
      "infiniteAmmo": true,
      "critMulAdd": 1.5,
      "statusChanceAdd": 60
    }
  },
  "Tenet Spirex": {
    "id": "tenetSpirex",
    "description": {
      "zh": "爆头后获得「命中装填」，持续 4 秒、最多 2 层：每层装填速度 +25%（按满 2 层 +50% 计算）。",
      "tw": "爆頭後獲得「命中裝填」，持續 4 秒、最多 2 層：每層裝填速度 +25%（按滿 2 層 +50% 計算）。",
      "en": "Headshots grant Bullseye Reload for 4 seconds, stacking twice: +25% Reload Speed per stack (assumes +50%)."
    },
    "modifiers": {
      "reloadSpeedAdd": 50
    }
  },
  "Vesper 77": {
    "id": "vesper77",
    "description": {
      "zh": "瞄准时高亮弱点，并获得 +40% 暴击伤害。",
      "tw": "瞄準時高亮弱點，並獲得 +40% 暴擊傷害。",
      "en": "While aiming, highlights weak points and grants +40% Critical Damage."
    },
    "modifiers": {
      "critMulMulAdd": 40
    }
  },
  "Pyrana Prime": {
    "id": "pyranaPrime",
    "description": {
      "zh": "每次击杀后 2 秒内连续击杀 3 名敌人，召唤第二个幻影持续 6 秒：弹匣容量 ×2、射速 ×1.4（与射速 MOD 乘算）。",
      "tw": "每次擊殺後 2 秒內連續擊殺 3 名敵人，召喚第二個幻影持續 6 秒：彈匣容量 ×2、射速 ×1.4（與射速 MOD 乘算）。",
      "en": "3 kills each within 2 seconds of the previous kill summon a second ethereal copy for 6 seconds: doubles magazine size and increases fire rate by 1.4× (multiplicative with Fire Rate mods)."
    },
    "modifiers": {
      "magazineMul": 2,
      "fireRateMul": 1.4
    }
  },
  "Dorrclave": {
    "id": "dorrclave",
    "description": {
      "zh": "10 次击杀或助攻后获得「崛起复仇」：接下来 10 次攻击的连击穿透 +0.5、触发几率 +100%（伤害面板仅计入触发几率，连击穿透未计入）。",
      "tw": "10 次擊殺或助攻後獲得「崛起復仇」：接下來 10 次攻擊的連擊穿透 +0.5、觸發幾率 +100%（傷害面板僅計入觸發幾率，連擊穿透未計入）。",
      "en": "10 kills or assists grant Rising Vendetta for the next 10 attacks: +0.5 Follow Through and flat +100% Status Chance (only Status Chance is included in the damage panel)."
    },
    "modifiers": {
      "statusChanceAdd": 100
    }
  },
  "Ekhein": {
    "id": "ekhein",
    "description": {
      "zh": "重击命中后获得「重击洞察」8 秒：伤害 +80%、攻击速度 +20%。",
      "tw": "重擊命中後獲得「重擊洞察」8 秒：傷害 +80%、攻擊速度 +20%。",
      "en": "A Heavy Attack grants Heavy Insight for 8 seconds: +80% damage and +20% Attack Speed."
    },
    "modifiers": {
      "baseDamageAdd": 80,
      "fireRateAdd": 20
    }
  },
  "Sibear": {
    "id": "sibear",
    "description": {
      "zh": "重击命中后 4 秒内，触发几率 +50%（重击震地不触发）。",
      "tw": "重擊命中後 4 秒內，觸發幾率 +50%（重擊震地不觸發）。",
      "en": "Heavy Attacks grant flat +50% Status Chance for 4 seconds (Heavy Slams do not trigger it)."
    },
    "modifiers": {
      "statusChanceAdd": 50
    }
  },
  "Lesion": {
    "id": "lesion",
    "description": {
      "zh": "造成异常状态后 6 秒内：攻击速度 +15%（与其他攻速加成乘算）、毒素伤害 +100%（与元素 MOD 加算并参与元素合并）、固定 +25% 触发几率（在 MOD 加成后结算）。",
      "tw": "造成異常狀態後 6 秒內：攻擊速度 +15%（與其他攻速加成乘算）、毒素傷害 +100%（與元素 MOD 加算並參與元素合併）、固定 +25% 觸發幾率（在 MOD 加成後結算）。",
      "en": "A status proc grants for 6 seconds: +15% Attack Speed (multiplicative with other Attack Speed bonuses), +100% Toxin damage (additive with elemental mods and combines with elements), and flat +25% Status Chance after mods."
    },
    "modifiers": {
      "fireRateMul": 1.15,
      "toxinAdd": 100,
      "statusChanceAdd": 25
    }
  },
  "Pennant": {
    "id": "pennant",
    "description": {
      "zh": "用重击击杀敌人后，获得 +50% 攻击速度（持续 2–46 秒）。",
      "tw": "用重擊擊殺敵人後，獲得 +50% 攻擊速度（持續 2–46 秒）。",
      "en": "A Heavy Attack kill grants +50% Attack Speed for 2–46 seconds."
    },
    "modifiers": {
      "fireRateAdd": 50
    }
  },
  "Tonkkatt": {
    "id": "tonkkatt",
    "description": {
      "zh": "连击倍率提升时叠加效果：每层火焰伤害 +4%，最多 30 层（按满层 +120% 计算）；该火焰伤害为独立元素，不与其他元素合成。",
      "tw": "連擊倍率提升時疊加效果：每層火焰傷害 +4%，最多 30 層（按滿層 +120% 計算）；該火焰傷害為獨立元素，不與其他元素合成。",
      "en": "Increasing the Combo Multiplier grants +4% Heat damage per stack for 15 seconds, up to 30 stacks (+120%; assumes max stacks). This Heat damage does not combine with other elements."
    },
    "modifiers": {
      "standaloneHeatAdd": 120
    }
  },
  "Dual Viciss": {
    "id": "dualViciss",
    "description": {
      "zh": "造成毒气异常后 10 秒内：移动速度 +8%、攻击速度 +7%，最多 5 层（按满层计算；面板仅计入攻击速度）。",
      "tw": "造成毒氣異常後 10 秒內：移動速度 +8%、攻擊速度 +7%，最多 5 層（按滿層計算；面板僅計入攻擊速度）。",
      "en": "Gas status grants +8% Movement Speed and +7% Attack Speed for 10 seconds, stacking 5 times (assumes max stacks; only Attack Speed is included in the panel)."
    },
    "modifiers": {
      "fireRateAdd": 35
    }
  },
  "Cobra & Crane": {
    "id": "cobraCrane",
    "description": {
      "zh": "格挡攻击最多储存 4 层充能，使下一次攻击的暴击率与触发几率各 +15%（与同类 MOD 加算；按满 4 层 +60% 计算）。",
      "tw": "格擋攻擊最多儲存 4 層充能，使下一次攻擊的暴擊率與觸發幾率各 +15%（與同類 MOD 加算；按滿 4 層 +60% 計算）。",
      "en": "Blocking attacks stores up to 4 charges, increasing the next attack's Critical and Status Chance by 15% per charge (additive with matching mods; assumes +60%)."
    },
    "modifiers": {
      "critChanceMulAdd": 60,
      "statusChanceMulAdd": 60
    }
  },
  "Cobra & Crane Prime": {
    "id": "cobraCrane",
    "description": {
      "zh": "格挡攻击最多储存 4 层充能，使下一次攻击的暴击率与触发几率各 +15%（与同类 MOD 加算；按满 4 层 +60% 计算）。",
      "tw": "格擋攻擊最多儲存 4 層充能，使下一次攻擊的暴擊率與觸發幾率各 +15%（與同類 MOD 加算；按滿 4 層 +60% 計算）。",
      "en": "Blocking attacks stores up to 4 charges, increasing the next attack's Critical and Status Chance by 15% per charge (additive with matching mods; assumes +60%)."
    },
    "modifiers": {
      "critChanceMulAdd": 60,
      "statusChanceMulAdd": 60
    }
  },
  "Silva & Aegis": {
    "id": "silvaAegis",
    "description": {
      "zh": "格挡最多叠加 4 层，使下一次攻击的暴击率与触发几率各获得 +15%（与同类 MOD 加算；按满 4 层 +60% 计算）。",
      "tw": "格擋最多疊加 4 層，使下一次攻擊的暴擊率與觸發幾率各獲得 +15%（與同類 MOD 加算；按滿 4 層 +60% 計算）。",
      "en": "Blocking grants up to 4 stacks, increasing the next attack's Critical and Status Chance by 15% per stack (additive with matching mods; assumes +60%)."
    },
    "modifiers": {
      "critChanceMulAdd": 60,
      "statusChanceMulAdd": 60
    }
  },
  "Silva & Aegis Prime": {
    "id": "silvaAegis",
    "description": {
      "zh": "格挡最多叠加 4 层，使下一次攻击的暴击率与触发几率各获得 +15%（与同类 MOD 加算；按满 4 层 +60% 计算）。",
      "tw": "格擋最多疊加 4 層，使下一次攻擊的暴擊率與觸發幾率各獲得 +15%（與同類 MOD 加算；按滿 4 層 +60% 計算）。",
      "en": "Blocking grants up to 4 stacks, increasing the next attack's Critical and Status Chance by 15% per stack (additive with matching mods; assumes +60%)."
    },
    "modifiers": {
      "critChanceMulAdd": 60,
      "statusChanceMulAdd": 60
    }
  }
};

/** 按武器数据库中的精确名称查找（Prime / Coda 等变体分别登记）。 */
export function getWeaponPassiveEffect(weaponName?: string): WeaponPassiveEffect | undefined {
  return weaponName ? WEAPON_PASSIVE_EFFECTS[weaponName] : undefined;
}
