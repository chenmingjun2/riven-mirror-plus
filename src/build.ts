import fs from "fs-extra";
import { TMP_PREFIX, TARGET_PREFIX, PROTO_PREFIX, PATCH_PREFIX } from "./var";
import { convertMods } from "./parser/mod";
import { LuaFileConverter } from "./lib/lua2json";
import { convertWeapons, MainTag, TYPES } from "./parser/weapon";
import prettier from "prettier";
import protobuf from "protobufjs";
import { convertCN } from "./parser/cn";
import { convertArcanes, convertCompanions, convertIncarnon, convertRivenAdvanced, convertWarframes } from "./parser/community";
import _ from "lodash";
import chalk from "chalk";
import { writeManifest } from "./manifest";

const formatJSON = (src: any) => {
  return prettier.format(typeof src === "string" ? src : JSON.stringify(src), { parser: "json" });
};

// 本次构建过程中遇到的降级/回退，写入 dist/manifest.json 的 warnings 供诊断
const buildWarnings: string[] = [];
const addWarning = (message: string) => {
  buildWarnings.push(message);
};

// 转换Lua到JSON格式
const convertLuaToJSON = async () => {
  const lc = new LuaFileConverter();
  try {
    const fl = await fs.readdir(TMP_PREFIX);
    return await Promise.all(
      fl
        .filter(f => f.endsWith(".lua"))
        .map(async fn => {
          try {
            const src = await fs.readFile(TMP_PREFIX + fn, "utf-8");
            if (!src.trim()) {
              // fetch 未抓到该目标时的空占位符，跳过即可（不产出 json）
              console.log(chalk.yellow("[build] skip empty"), fn);
              return;
            }
            const result = lc.toJSON(src);
            console.log("converted lua format to json: ", fn);
            await fs.outputFile(TMP_PREFIX + fn.replace(".lua", ".json"), await formatJSON(result));
          } catch (e) {
            // 单个文件转换失败不影响其它文件
            console.log(chalk.yellow("[build] convert failed"), fn, (e as Error).message);
            addWarning(`lua 转换失败 ${fn}: ${(e as Error).message}`);
          }
        })
    );
  } catch (e) {
    console.log(chalk.yellow("[build]"), "no download data, please run `bun run fetch`");
  }
};

// 修复DE API导出的\n被转义以及迷之字符的问题
const fixDEJSONError = async () => {
  if (!fs.existsSync(TMP_PREFIX)) {
    console.log(chalk.yellow("[build]"), "no download data, skip STEP2");
    return;
  }
  const fl = await fs.readdir(TMP_PREFIX);
  return await Promise.all(
    fl
      .filter(f => f.startsWith("de-"))
      .map(async fn => {
        const data = await fs.readFile(TMP_PREFIX + fn, "utf-8");
        await fs.outputFile(TMP_PREFIX + fn, data.replace(/\n/g, "\\n").replace(/﻿/g, ""));
      })
  );
};

const mergeRivenPatch = (str: string, table: [string, number, number][]) => {
  const lines = str.split(/\r?\n/);
  const reg = /(.+): (\d+(?:\.\d+)?)->(\d+(?:\.\d+)?)/;
  const rivenMap = lines.reduce(
    (r, v) => {
      if (!v || v.startsWith("#")) return r;
      const [m, name, old, newv] = v.match(reg);
      r[name] = [+old, +newv];
      return r;
    },
    {} as { [key: string]: [number, number] }
  );
  return table
    .map(([name, typ, val]) => {
      const imp = rivenMap[name];
      if (imp) {
        const [ov, nv] = imp;
        if (ov === val) {
          val = nv;
        } else {
          if (nv !== val) console.warn(chalk.red("[error]"), `${name}: ${val} != ${ov} -> ${nv} `);
          val = nv;
        }
      }
      return [name, typ, val] as [string, number, number];
    })
    .sort((a, b) => {
      return TYPES[MainTag[a[1]]] - TYPES[MainTag[b[1]]] || b[2] - a[2] || a[0].localeCompare(b[0]);
    });
};

const _BASE62_ST = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

// 新浪微博base62编码
export function base62(src: number): string {
  let rst = "",
    negative = src < 0;
  if (negative) src = -src;
  while (1) {
    let a = ~~src % 62;
    rst = _BASE62_ST[a] + rst;
    src = ~~(src / 62);
    if (src <= 0) {
      break;
    }
  }
  return negative ? "-" + rst : rst;
}

// 新浪微博base62解码
export function debase62(src: string): number {
  let rst = 0,
    negative = src[0] === "-";
  if (negative) src = src.substr(1);
  for (let i = 0; i < src.length; i++) {
    const a = _BASE62_ST.indexOf(src[i]);
    if (a < 0) {
      continue;
    }
    rst = rst * 62 + a;
  }
  return negative ? -rst : rst;
}

// 转换格式
const customJSONFormat = async () => {
  if (!fs.existsSync(TMP_PREFIX)) {
    console.log(chalk.yellow("[build]"), "no download data, skip STEP3");
    return;
  }
  // TODO
  const fl = await fs.readdir(TMP_PREFIX);

  // 武器重生成：以「任一武器文件存在」为触发，避免分发器 wikia-Weapons.lua 没抓到时漏生成
  let weaponsHandled = false;

  return await Promise.all(
    fl.map(async fn => {
      switch (fn) {
        case "de-Mods.json": {
          const rawmods = JSON.parse(await fs.readFile(TMP_PREFIX + fn, "utf-8"));
          const rawwfs = JSON.parse(await fs.readFile(TMP_PREFIX + "de-Warframes.json", "utf-8"));
          const [result, props] = convertMods(rawmods, rawwfs);
          await fs.outputFile(TARGET_PREFIX + "mods.json", await formatJSON(result));
          await fs.outputFile(TMP_PREFIX + "collectedProps.json", await formatJSON(props));
          // NormalMod 静态表只保存旧版类型，Exilus 标记由官方导出单独生成，运行时按名称合并。
          const exilusNames = rawmods.ExportUpgrades.filter((v: any) => v?.isUtility && v?.name).map((v: any) => v.name);
          await fs.outputFile(TARGET_PREFIX + "mods-exilus.json", await formatJSON(Array.from(new Set(exilusNames)).sort()));
          const allmods = (await import("../../src/warframe/codex/mod.data")).default;
          const names = new Set(allmods.map(v => v[1]));
          const usedKeys = new Set(allmods.map(v => v[0]));

          const pvpmods = new Set(
            `Naramon Transmute Core
Vazarin Transmute Core
Madurai Transmute Core
Archgun Ace

Afterburn
Antimatter Mine
Deceptive Bond
Defiled Reckoning
Discharge Strike
Hysterical Fixation
Ice Wave Impedance
Iron Shrapnel
Kinetic Collision
Mesa's Waltz
Power of Three
Prism Guard
Purging Slash
Purifying Flames
Push & Pull
Recharge Barrier
Rumbled
Sapping Reach
Shield Overload
Signal Flare
Singularity
Tear Gas
Ward Recovery
Adept Surge
Adrenaline Boost
Air Thrusters
Anticipation
Anti-Flak Plating
Armored Acrobatics
Armored Evade
Armored Recovery
Calculated Spring
Final Act
Follow Through
Hastened Steps
Heightened Reflexes
No Current Leap
Overcharge Detectors
Overcharged
Quick Charge
Rime Vault
Rising Skill
Searing Leap
Surplus Diverters
Tactical Retreat
Tempered Bound
Venomous Rise
Vital Systems Bypass
Voltaic Lance

Ambush Optics
Brain Storm
Directed Convergence
Double Tap
Draining Gloom
Final Tap
Focused Acceleration
Gorgon Frenzy
Grinloked
Measured Burst
Precision Munition
Shrapnel Rounds
Skull Shots
Spring-Loaded Broadhead
Static Alacrity
Sudden Justice
Thundermiter
Triple Tap

Agile Aim
Apex Predator
Comet Rounds
Deft Tempo
Gun Glide
Hydraulic Gauge
Loose Hatch
Lucky Shot
Maximum Capacity
Overview
Recover
Ripper Rounds
Serrated Rounds
Tactical Reload
Twitch
Vanquished Prey

Bounty Hunter
Broad Eye
Crash Shot
Double-Barrel Drift
Flak Shot
Hydraulic Chamber
Kill Switch
Loaded Capacity
Lock and Load
Loose Chamber
Momentary Pause
Prize Kill
Shred Shot
Snap Shot
Soft Hands

Emergent Aftermath
Lie In Wait

Feathered Arrows
Plan B
Soaring Strike

Air Recon
Blind Shot
Calculated Victory
Eject Magazine
Full Capacity
Heavy Warhead
Hydraulic Barrel
Impaler Munitions
Loose Magazine
Meteor Munitions
Night Stalker
Razor Munitions
Recuperate
Reflex Draw
Secondary Wind
Spry Sights
Strafing Slide

Counterweight
Explosive Demise
Heartseeker
Impenetrable Offense
Martial Fury
Mortal Conduct
Relentless Assault
Serrated Edges
Sharpened Blade
Stand Ground
Sword Alone

Argent Scourge
Biting Piranha
Celestial Nightfall
Crashing Havoc
Crashing Timber
Cunning Aspect
Dividing Blades
Fateful Truth
Lashing Coil
Last Herald
Mafic Rain
Noble Cadence
Piercing Fury
Quaking Hand
Rending Wind
Rising Steel
Scarlet Hurricane
Shadow Harvest
Star Divide
Tainted Hydra
Vicious Approach`.split("\n")
          );

          // 新版 DE 导出新增、但应用静态 mod.data.ts 尚未收录的 MOD，输出给应用追加
          const compatTypeMap: { [key: string]: string } = {
            Pistol: "Secondary",
            WARFRAME: "Warframe",
            Archgun: "Arch-Gun",
            Archmelee: "Arch-Melee",
            COMPANION: "Companion",
            AURA: "Aura",
            BEAST: "Beast",
            ROBOTIC: "Robotic",
            PREDASITE: "Predasite",
            VULPAPHYLA: "Vulpaphyla",
            Moa: "MOA",
            "Thrown Melee": "Glaive",
            PRIMARY: "Primary",
          };
          const toAppModType = (v: any): string => {
            const c = String(v.compatName || "").trim();
            if (!c) return "";
            if (compatTypeMap[c]) return compatTypeMap[c];
            if (c === "PARAZON" || c === "Parazon") return "";
            return c;
          };
          // 同伴/同伴武器 MOD：静态表里的旧分类（如 Maul 曾标为 Beast）已过时。
          // 以官方 compatName 为准输出覆盖表，运行时按名称修正 NormalMod.type。
          const companionCompatTypes = new Set([
            "BEAST",
            "Claws",
            "Kavat Claws",
            "Kubrow Claws",
            "Helminth Claws",
            "Kavat",
            "Kubrow",
            "Helminth Charger",
            "Hound",
            "PREDASITE",
            "VULPAPHYLA",
            "Adarza Kavat",
            "Smeeta Kavat",
            "Vasca Kavat",
            "Chesa Kubrow",
            "Huras Kubrow",
            "Raksa Kubrow",
            "Sahasa Kubrow",
            "Sunika Kubrow",
            "Vizier Predasite",
            "Pharaoh Predasite",
            "Medjay Predasite",
            "Crescent Vulpaphyla",
            "Panzer Vulpaphyla",
            "Sly Vulpaphyla",
          ]);
          const companionCompat: { [name: string]: string } = {};
          for (const m of rawmods.ExportUpgrades || []) {
            const compat = String(m?.compatName || "").trim();
            if (!m?.name || !companionCompatTypes.has(compat)) continue;
            const type = toAppModType(m);
            if (type) companionCompat[m.name] = type;
          }
          await fs.outputFile(TARGET_PREFIX + "mods-compat.json", await formatJSON(companionCompat));
          let nextKey = debase62("10");
          const allocKey = () => {
            while (usedKeys.has(base62(nextKey))) nextKey++;
            const key = base62(nextKey++);
            usedKeys.add(key);
            return key;
          };
          const extraNames = new Set<string>();
          const extraMods: any[] = [];
          // Claw 武器有独立的 Stance/Posture 槽：
          // - 普通 Claw 近战武器：Four Riders / Malicious Raptor / Vermillion Storm 等架势卡
          // - 野兽利爪：Assassin / Balanced / Elusive / Frenzied / Persistent / Protector Posture
          // 其他 STANCE 暂不进入应用，避免被当成普通 MOD 塞进 8 个普通槽。
          const clawStanceKinds: { [name: string]: "melee" | "beast" } = {};
          for (const v of result) {
            if (v.type !== "STANCE" || v.compatName !== "Claws" || !v.name) continue;
            clawStanceKinds[v.name] = /\/BeastWeapons\/Stances\//.test(String(v.internalName || "")) ? "beast" : "melee";
          }
          for (const v of _.orderBy(result, ["name"])) {
            if (!v.name || names.has(v.name) || extraNames.has(v.name) || pvpmods.has(v.name)) continue;
            if ((v.type === "STANCE" && !clawStanceKinds[v.name]) || !v.props.length) continue;
            const type = toAppModType(v);
            if (!type) continue;
            extraNames.add(v.name);
            extraMods.push(
              [
                allocKey(),
                v.name,
                v.props.map(p => [p.key, p.value].filter(x => x != null)),
                type,
                v.polarity,
                v.rarity,
                v.baseDrain,
                v.fusionLimit === 5 ? null : v.fusionLimit,
              ].filter(x => x != null)
            );
          }
          // DE 导出没有收录的旧版 PvE 战甲 MOD（Flawed 系列）。
          // 这些在 Wiki 的 Module:Mods/data 中有完整条目，但不在官方 ExportUpgrades 里；
          // 按 wiki 的最大等级说明反推出每级数值，保证旧账号/新手 MOD 也能在战甲配装器中使用。
          const wikiModsPath = TMP_PREFIX + "wikia-Mods.json";
          if (await fs.pathExists(wikiModsPath)) {
            const wikiData = JSON.parse(await fs.readFile(wikiModsPath, "utf-8"));
            const wikiMods = (wikiData.Mods || {}) as any;
            const wikiSets = (wikiData.Sets || {}) as any;
            const toNameList = (value: any) =>
              Array.from(new Set<string>((Array.isArray(value) ? value : value ? [value] : []).map(v => String(v || "").trim()).filter(Boolean))).sort();

            // Wiki 的 Incompatible 是“这张卡不能和哪些卡同时装备”的权威表。
            // 输出成独立的轻量 JSON，应用引擎按名称双向判断，而不是把规则写死在 UI 或某几张卡上。
            const incompatible: { [name: string]: string[] } = {};
            const compatTags: {
              [name: string]: { compatibilityTags?: string[]; incompatibilityTags?: string[]; fireRateLock?: boolean };
            } = {};
            const modSets: { [name: string]: string } = {};
            for (const [key, raw] of Object.entries(wikiMods) as [string, any][]) {
              if (!raw) continue;
              const name = raw.Name || key;
              const incompatibleNames = toNameList(raw.Incompatible);
              if (incompatibleNames.length) incompatible[name] = incompatibleNames;

              const compatibilityTags = toNameList(raw.CompatibilityTags);
              const incompatibilityTags = toNameList(raw.IncompatibilityTags);
              const fireRateLock = /Fire Rate cannot be modified/i.test(String(raw.Description || raw.DescriptionPlain || ""));
              if (compatibilityTags.length || incompatibilityTags.length || fireRateLock) {
                compatTags[name] = {
                  ...(compatibilityTags.length ? { compatibilityTags } : {}),
                  ...(incompatibilityTags.length ? { incompatibilityTags } : {}),
                  ...(fireRateLock ? { fireRateLock: true } : {}),
                };
              }
              if (raw.Set) modSets[name] = raw.Set;
            }
            const setEffects: { [id: string]: any } = {};
            for (const [key, raw] of Object.entries(wikiSets) as [string, any][]) {
              if (!raw) continue;
              const name = raw.Name || key;
              setEffects[name] = {
                name,
                size: raw.NumUpgradesInSet || 0,
                effect: raw.Description || "",
                effectPlain: raw.DescriptionPlain || "",
              };
            }
            const sortNames = (value: { [name: string]: any }) =>
              _.fromPairs(_.sortBy(Object.entries(value), ([name]) => name));
            await fs.outputFile(TARGET_PREFIX + "mods-incompatible.json", await formatJSON(sortNames(incompatible)));
            await fs.outputFile(TARGET_PREFIX + "mods-compat-tags.json", await formatJSON(sortNames(compatTags)));
            await fs.outputFile(TARGET_PREFIX + "mods-sets.json", await formatJSON({ sets: sortNames(setEffects), mods: sortNames(modSets) }));
            console.log(chalk.green("[build] wiki mod rules"), Object.keys(incompatible).length, "incompatible,", Object.keys(modSets).length, "set mods");

            const legacyWarframeProps: { [key: string]: any[] } = {
              "Flawed Antitoxin": [["pr", 5]],
              "Flawed Continuity": [["u", 3]],
              "Flawed Diamond Skin": [["rr", 5]],
              "Flawed Enemy Sense": [["er", 3]],
              "Flawed Equilibrium": [["eq", 8]],
              "Flawed Fast Deflection": [["r", 10]],
              "Flawed Flame Repellent": [["fr", 5]],
              "Flawed Flow": [["e", 12.5]],
              "Flawed Insulation": [["cr", 5]],
              "Flawed Intensify": [["t", 3]],
              "Flawed Lightning Rod": [["ir", 5]],
              "Flawed Maglev": [["l", 5], ["i", -5]],
              "Flawed Provoked": [["ddb", 5]],
              "Flawed Quick Thinking": [["z", 20]],
              "Flawed Redirection": [["s", 6.25]],
              "Flawed Reflection": [["ref", 12]],
              "Flawed Rush": [["f", 2.5]],
              "Flawed Steel Fiber": [["a", 8]],
              "Flawed Streamline": [["x", 3]],
              "Flawed Stretch": [["g", 5]],
              "Flawed Thief's Wit": [["lr", 5]],
              "Flawed Vitality": [["h", 6.25]],
              "Flawed Heavy Impact": [["Create 2m seismic shockwaves from heavy landings, dealing 200 Damage and knocking foes off their feet."]],
            };
            const wikiPolarityCode: { [key: string]: string } = {
              Madurai: "r",
              Naramon: "-",
              Vazarin: "d",
              Zenurik: "=",
              Unairu: "t",
              Penjaga: "y",
              Umbra: "w",
              Aura: "o",
            };
            const wikiRarityCode: { [key: string]: string } = { Common: "n", Uncommon: "c", Rare: "r", Legendary: "l" };
            for (const [key, w] of Object.entries(wikiMods) as [string, any][]) {
              if (!w || w.Conclave) continue;
              const name = w.Name || key;
              if (names.has(name) || extraNames.has(name)) continue;
              if (!w.IsFlawed) continue;
              if (!["Warframe", "Aura"].includes(w.Type) && !w.IsAbilityAugment) continue;
              const props = legacyWarframeProps[name] || (w.Description ? [[w.Description]] : null);
              if (!props) continue;
              const baseName = name.replace(/^Flawed /, "");
              const isExilus = w.IsExilus === true || wikiMods[baseName]?.IsExilus === true;
              const type = isExilus ? "Exilus" : w.Type === "Aura" ? "Aura" : "Warframe";
              extraNames.add(name);
              extraMods.push(
                [
                  allocKey(),
                  name,
                  props,
                  type,
                  wikiPolarityCode[w.Polarity] || w.Polarity,
                  wikiRarityCode[w.Rarity] || "c",
                  w.BaseDrain,
                  w.MaxRank === 5 ? null : w.MaxRank,
                ].filter(x => x != null)
              );
            }
          } else {
            addWarning("wikia-Mods.json 缺失：未更新 MOD 兼容/套装/额外数据，沿用 dist 中已有文件");
          }
          await fs.outputFile(TARGET_PREFIX + "mods-extra.json", await formatJSON(extraMods));
          const clawStanceRules = _.fromPairs(_.sortBy(Object.entries(clawStanceKinds).filter(([name]) => extraNames.has(name)), ([name]) => name));
          await fs.outputFile(TARGET_PREFIX + "mods-stances.json", await formatJSON(clawStanceRules));
          console.log(chalk.green("[build] mods-extra"), extraMods.length);

          const missMods = _.orderBy(
            result.filter(v => !names.has(v.name) && !pvpmods.has(v.name) && v.type != "---" && v.type != "STANCE"),
            ["type"]
          ).map((v, i) =>
            [
              base62(debase62("10") + i),
              v.name,
              v.props.map(p => [p.key, p.value].filter(Boolean)),
              _.startCase(v.type.toLowerCase()),
              v.polarity,
              v.rarity,
              v.baseDrain,
              v.fusionLimit === 5 ? null : v.fusionLimit,
            ].filter(v => v != null)
          );

          await fs.outputFile(TMP_PREFIX + "missMods.json", JSON.stringify(missMods));
          return;
        }
        case "wikia-Weapons.json":
        case "wikia-Weapons-primary.json":
        case "wikia-Weapons-secondary.json":
        case "wikia-Weapons-melee.json":
        case "wikia-Weapons-archwing.json":
        case "wikia-Weapons-companion.json":
        case "wikia-Weapons-railjack.json":
        case "wikia-Weapons-modular.json":
        case "wikia-Weapons-misc.json": {
          if (weaponsHandled) return;
          weaponsHandled = true;
          // Module:Weapons/data 是分发器，raw 直下拿不到数据；
          // 真实数据在 wikia-Weapons-<slot>.json 分区里（fetch.ts 按分区拉取）。
          // 有分区文件时合并它们，否则回退旧版整表（早期 scribunto 输出）。
          const partitionFiles = fl.filter(f => f.startsWith("wikia-Weapons-") && f.endsWith(".json") && f !== "wikia-Weapons.json");
          let wikiWeapons: any;
          if (partitionFiles.length) {
            wikiWeapons = Object.assign(
              {},
              ...(await Promise.all(partitionFiles.map(async f => JSON.parse((await fs.readFile(TMP_PREFIX + f, "utf-8")).replace(/\bInfinity\b/g, "9999")))))
            );
          } else {
            wikiWeapons = JSON.parse((await fs.readFile(TMP_PREFIX + "wikia-Weapons.json", "utf-8")).replace(/\bInfinity\b/g, "9999"));
          }
          const patch = JSON.parse(await fs.readFile(PATCH_PREFIX + "weapons.json", "utf-8"));
          const patchWiki = JSON.parse(await fs.readFile(PATCH_PREFIX + "weapons.wiki.json", "utf-8"));
          const patchRiven = await fs.readFile(PATCH_PREFIX + "riven-disposition-updates.txt", "utf-8");
          const [unpatch, result, disposition] = convertWeapons({ ExportWeapons: [] }, _.merge(wikiWeapons, patchWiki), patch);
          // 2026 年 10 月起官方移除了裂罅倾向差异：所有武器的倾向统一为 1.2
          const riven = disposition.map(([name, type]) => [name, type, 1.2] as [string, number, number]);
          const rm = riven.reduce((r, v) => {
            r[v[0]] = v[2];
            return r;
          }, {});
          const weapons = result.map(v => {
            v.disposition = 1.2;
            if (v.variants)
              v.variants = v.variants.map(v => {
                v.disposition = 1.2;
                return v;
              });
            return v;
          });
          await fs.outputFile(TARGET_PREFIX + "weapons.unpatch.json", await formatJSON(unpatch));
          await fs.outputFile(TARGET_PREFIX + "weapons.json", await formatJSON(result));
          await fs.outputFile(TARGET_PREFIX + "disposition.json", await formatJSON(riven));

          // i18n zh-Hans.json（huiji-UserDict.json 可能是 fetch 失败留下的空占位符，跳过即可）
          try {
            const huijiRaw = await fs.readFile(TMP_PREFIX + "huiji-UserDict.json", "utf-8");
            if (!huijiRaw.trim()) {
              console.log(chalk.yellow("[build]"), "skip zh-Hans.json (huiji-UserDict.json is empty placeholder)");
            } else {
              const cn = JSON.parse(huijiRaw);
              const oldcn = JSON.parse(await fs.readFile("../src/i18n/lang/zh-Hans.json", "utf-8"));
              const cnNames = riven.reduce((r, [name]) => ({ ...r, [_.camelCase(name)]: cn.Text[name] }), {});
              await fs.outputFile(TARGET_PREFIX + "zh-Hans.json", await formatJSON(_.merge(oldcn.messages, cnNames)));
            }
          } catch (e) {
            console.error("i18n zh-Hans.json", e);
          }

          // i18n weaponmode.json：武器模式翻译表
          // 英文名直接取自武器数据里的原始 mode 名；中文来自 patch 映射（按 lodash camelCase key 匹配），
          // 缺失回退英文原名。应用侧语言文件据此合并（weaponmode 全部 key 由此导出）。
          {
            const wmPatch = JSON.parse(await fs.readFile(PATCH_PREFIX + "weaponmode.json", "utf-8"));
            const wm: Record<string, { en: string; cn: string }> = {};
            const collectMode = (m: any) => {
              if (!m) return;
              const raw = m.name || m.type || "";
              const key = _.camelCase(m.name || m.type || "default");
              if (!(key in wm)) wm[key] = { en: raw || key, cn: wmPatch[key] || raw || key };
            };
            for (const w of result) {
              (w.modes || []).forEach(collectMode);
              (w.variants || []).forEach((v: any) => (v.modes || []).forEach(collectMode));
            }
            await fs.outputFile(TARGET_PREFIX + "weaponmode.json", await formatJSON(wm));
          }

          return;
        }
        case "huiji-CYDict.json": {
          try {
            const cnRaw = await fs.readFile(TMP_PREFIX + "huiji-UserDict.json", "utf-8");
            const cyRaw = await fs.readFile(TMP_PREFIX + "huiji-CYDict.json", "utf-8");
            if (!cnRaw.trim() || !cyRaw.trim()) {
              console.log(chalk.yellow("[build]"), "skip zh-CY.json (placeholder file)");
              return;
            }
            const cn = JSON.parse(cnRaw);
            const cy = JSON.parse(cyRaw);
            const result = convertCN(cn, cy);
            await fs.outputFile(TARGET_PREFIX + "zh-CY.json", await formatJSON(result));
          } catch (e) {
            console.error("i18n zh-CY.json", e);
          }
          return;
        }
      }
    })
  );
};

const outputTSFormat = false;

const normName = (s: string) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "");

/**
 * 用 DE 官方中文导出补全应用 messages（武器/战甲/MOD/赋能/同伴名）。
 * 旧灰机词典被 Cloudflare 拦截后 zh-Hans 一直不更新，这里改用官方中文导出作为来源。
 */
const buildZhHansMessages = async () => {
  const readJson = async (p: string) => {
    try {
      return JSON.parse(await fs.readFile(p, "utf-8"));
    } catch {
      return null;
    }
  };
  const out: { [key: string]: string } = {};
  const base = (await readJson("../src/i18n/lang/zh-Hans.json"))?.messages || {};
  // 灰机 Wiki 的 Data:UserDict.json；fetch 失败时用 src/patch 里的上一次快照
  const huijiText: { [key: string]: string } = (() => {
    for (const p of [TMP_PREFIX + "huiji-UserDict.json", PATCH_PREFIX + "huiji-UserDict.json"]) {
      try {
        const j = JSON.parse(fs.readFileSync(p, "utf-8"));
        if (j?.Text && Object.keys(j.Text).length > 100) {
          if (p.startsWith(PATCH_PREFIX)) addWarning("zh-Hans 灰机词典本轮 fetch 不可用，回退 src/patch/huiji-UserDict.json 快照");
          return j.Text;
        }
      } catch {}
    }
    addWarning("zh-Hans 灰机词典不可用（tmp 与 patch 均无有效数据），仅使用 DE 中文导出与现有 messages");
    return {};
  })();
  const add = (en: string, zh: string) => {
    if (!en || !zh || en === zh) return;
    if (!/[\u4e00-\u9fff]/.test(zh)) return;
    out[_.camelCase(en)] = zh;
  };
  const normMap = new Map<string, string>();
  const collectExport = async (enFile: string, zhFile: string, listKey: string) => {
    const en = await readJson(TMP_PREFIX + enFile);
    const zh = await readJson(TMP_PREFIX + zhFile);
    const enList = en?.[listKey] || en?.ExportUpgrades || [];
    const zhList = zh?.[listKey] || zh?.ExportUpgrades || [];
    if (!Array.isArray(enList) || !Array.isArray(zhList) || !enList.length) return;
    const zhByUnique = new Map<string, any>();
    for (const z of zhList) if (z?.uniqueName) zhByUnique.set(z.uniqueName, z);
    for (const e of enList) {
      const z = zhByUnique.get(e.uniqueName);
      if (!z?.name) continue;
      add(e.name, z.name);
      normMap.set(normName(e.name), z.name);
    }
  };
  await collectExport("de-Weapons.json", "de-Weapons-zh.json", "ExportWeapons");
  await collectExport("de-Warframes.json", "de-Warframes-zh.json", "ExportWarframes");
  await collectExport("de-Mods.json", "de-Mods-zh.json", "ExportUpgrades");
  await collectExport("de-Arcanes.json", "de-Arcanes-zh.json", "ExportRelicArcane");
  await collectExport("de-Sentinels.json", "de-Sentinels-zh.json", "ExportSentinels");

  // 维基武器名与 DE 名可能只在大小写/连字符上不同，用归一化名兜底
  const weapons = await readJson(TARGET_PREFIX + "weapons.json");
  if (Array.isArray(weapons)) {
    const each = (w: any) => {
      if (!w?.name) return;
      const zh = normMap.get(normName(w.name));
      if (zh) add(w.name, zh);
      for (const v of w.variants || []) {
        const vzh = normMap.get(normName(v.name));
        if (vzh) add(v.name, vzh);
      }
    };
    weapons.forEach(each);
    // 灰机词典收录、但 DE 官方导出未包含的武器名（例如野兽利爪、专属 Hound 武器）
    const eachHuiji = (w: any) => {
      if (!w?.name) return;
      const zh = huijiText[w.name];
      if (zh) add(w.name, zh);
    };
    weapons.forEach(w => {
      eachHuiji(w);
      (w.variants || []).forEach(eachHuiji);
    });
  }
  await fs.outputFile(TARGET_PREFIX + "zh-Hans.json", await formatJSON({ ...base, ...out }));

  // MOD 中文名以灰机 Wiki 为准（官方导出的命名/空格与中文维基不一致），
  // 灰机缺失的极少数 MOD 才回退到官方中文导出。
  const modNames = new Set<string>();
  try {
    const staticMods = (await import("../../src/warframe/codex/mod.data")).default;
    for (const m of staticMods) if (m?.[1]) modNames.add(m[1]);
  } catch {}
  const deMods = await readJson(TMP_PREFIX + "de-Mods.json");
  for (const m of deMods?.ExportUpgrades || []) if (m?.name) modNames.add(m.name);
  const modOverride: { [key: string]: string } = {};
  for (const name of modNames) {
    const key = _.camelCase(name);
    const huijiName = huijiText[name];
    if (huijiName) {
      out[key] = huijiName;
      modOverride[key] = huijiName;
    } else if (out[key]) {
      modOverride[key] = out[key];
    } else if (base[key]) {
      modOverride[key] = base[key];
    }
  }
  await fs.outputFile(TARGET_PREFIX + "zh-Hans-mods.json", await formatJSON(modOverride));
  await fs.outputFile(TARGET_PREFIX + "zh-Hans.json", await formatJSON({ ...base, ...out }));
  console.log(
    chalk.green("[build] zh-Hans messages"),
    Object.keys(out).length,
    "from DE zh exports;",
    Object.keys(modOverride).length,
    "MOD names (huiji preferred)"
  );
};

/** 社区补充数据 / 新增分类：优先用本轮 fetch 的结果，缺失时回退到 src/patch 快照 */
const convertCommunityData = async () => {
  const write = async (name: string, data: any) => {
    if (data == null) return;
    await fs.outputFile(TARGET_PREFIX + name, await formatJSON(data));
  };
  const readPatch = async (name: string) => {
    try {
      return JSON.parse(await fs.readFile(PATCH_PREFIX + name, "utf-8"));
    } catch {
      return null;
    }
  };
  /** 优先用本轮 fetch 的转换结果；失败/为空时回退 src/patch 快照，并把降级原因记入 manifest warnings */
  const resolveCommunity = async (name: string, label: string, convert: () => Promise<any>) => {
    try {
      const data = await convert();
      if (data != null) return data;
      console.warn(`[build] ${label} empty, fallback to src/patch/${name}`);
      addWarning(`${label}: 本轮转换无结果，回退 src/patch/${name} 快照`);
    } catch (e) {
      console.warn(`[build] ${label} failed`, (e as Error).message);
      addWarning(`${label}: 转换失败（${(e as Error).message}），回退 src/patch/${name} 快照`);
    }
    return await readPatch(name);
  };
  await write("arcanes.json", await resolveCommunity("arcanes.json", "arcanes", convertArcanes));
  await write("incarnon.json", await resolveCommunity("incarnon.json", "incarnon", convertIncarnon));
  await write("companions.json", await resolveCommunity("companions.json", "companions", convertCompanions));
  await write("warframes.json", await resolveCommunity("warframes.json", "warframes", convertWarframes));
  await write("riven-advanced.json", await resolveCommunity("riven-advanced.json", "riven-advanced", convertRivenAdvanced));
};

const formatTS = async () => {
  const files = await fs.readdir(TARGET_PREFIX);
  console.log(files);
  const works = files
    .filter(file => file.endsWith(".json"))
    .map(async file => {
      if (outputTSFormat) {
        const target = TARGET_PREFIX + file;
        const source = await fs.readFile(target, "utf-8");
        const pre = "export default ";
        const tsTarget = TARGET_PREFIX + file.replace(".json", ".ts");
        const tsFormated = await prettier.format(pre + source, { parser: "babel" });
        await fs.outputFile(tsTarget, tsFormated);
      }
    });
  await Promise.all(works);
};

const convertProtoBuff = async () =>
  new Promise<void>((resolve, reject) => {
    protobuf.load(PROTO_PREFIX + "weapon.proto", async (err, root) => {
      if (err) {
        console.error(err);
        reject(err);
        return;
      }
      try {
        const Weapons = root.lookupType("Weapons");
        const target = TARGET_PREFIX + "weapons.json";
        const source = await fs.readFile(target, "utf-8");
        const payload = JSON.parse(source).map((v: any) => Weapons.lookupType("Weapon").create(v));
        const message = Weapons.create({ weapons: payload });
        const buffer = Weapons.encode(message).finish();
        await fs.outputFile(TARGET_PREFIX + "weapons.min.json", JSON.stringify(Weapons.toObject(message).weapons));
        await fs.outputFile(TARGET_PREFIX + "weapons.json", await formatJSON(Weapons.toObject(message).weapons));
        await fs.writeFile(TARGET_PREFIX + "weapons.data", buffer);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });

export default async (fast = true) => {
  buildWarnings.length = 0;
  if (!fs.existsSync(TMP_PREFIX)) {
    addWarning("tmp/ 不存在：跳过原始数据转换（STEP2/STEP3），沿用现有 dist 输入重新编码 protobuf；建议先运行 `bun run fetch`");
  }
  if (fast && ["wikia-Warframes.json", "wikia-Weapons.json"].every(v => fs.existsSync(TMP_PREFIX + v))) {
    console.log(chalk.green("[build]"), "STEP1: convertLuaToJSON Skipped (use 'yarn clean' to rebuild)");
  } else {
    console.log(chalk.green("[build]"), "STEP1: convertLuaToJSON Start");
    await convertLuaToJSON();
  }
  console.log(chalk.green("[build]"), "STEP2: fixDEJSONError Start");
  await fixDEJSONError();
  console.log(chalk.green("[build]"), "STEP3: customJSONFormat Start");
  await customJSONFormat();
  await buildZhHansMessages();
  console.log(chalk.green("[build]"), "STEP3.5: community data Start");
  await convertCommunityData();
  console.log(chalk.green("[build]"), "STEP4: convertProtoBuff Start");
  await convertProtoBuff();
  console.log(chalk.green("[build]"), "STEP5: write data manifest Start");
  const manifest = await writeManifest({ warnings: buildWarnings });
  console.log(
    chalk.green("[build]"),
    `manifest: ${manifest.fileCount} files, dataVersion=${manifest.dataVersion}, weapons.data sha256=${manifest.files["weapons.data"].sha256}`
  );
  if (buildWarnings.length) console.log(chalk.yellow("[build]"), `manifest warnings: ${buildWarnings.length}`);
  console.log(chalk.green("[build]"), "All Finished");
};
