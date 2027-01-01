import fs from "fs-extra";
import path from "node:path";
import { PATCH_PREFIX, TMP_PREFIX } from "../var";

/**
 * 社区维护的补充数据（wfsim 数据仓库）：
 *  - data/arcanes 提供武器赋能的机器可读效果（官方导出只有描述文本）
 *  - data/evolutions 提供灵化进化各阶词条（Wiki 没有对应的结构化模块）
 *
 * 这里只保留事实字段（名称、数值、效果），不复制注释/来源等排版内容。
 * 抓取失败时 build 会回退到 src/patch/ 下的上一版快照。
 */
const WFSIM_PREFIX = TMP_PREFIX + "wfsim/";

const cleanGameText = (s: string) =>
  String(s || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\r\n/g, "\n")
    .trim();

/** DE 中文导出缺失的 8 个 Kitgun 赋能中文描述（灰机/游戏文本） */
const ARCANE_ZH_FALLBACK: { [key: string]: string } = {
  pax_bolt: "爆头击杀时：下一次技能获得 X% 技能强度与技能效率提升。",
  pax_charge: "使弹匣可自动充能，充能延迟降低 X%。",
  pax_seeker: "爆头击杀时：释放 X 枚追踪弹。",
  pax_soar: "空中时：精准度与后坐力提升 X%，并增加飞身瞄准 / 壁面攀附持续时间。",
  residual_boils: "击杀时：20% 几率生成易爆蜂巢，敌人靠近时爆炸，造成 80 火焰伤害。",
  residual_malodor: "击杀时：20% 几率生成冰冷薄雾，造成 40 冰冻伤害。",
  residual_shock: "击杀时：20% 几率生成带电尖刺，造成 200 电击伤害。",
  residual_viremia: "击杀时：20% 几率生成毒血池，造成 40 毒素伤害。",
};

const parseYaml = (src: string) => {
  const BunYaml = (globalThis as any).Bun?.YAML;
  if (!BunYaml) throw new Error("当前运行时没有 Bun.YAML，请使用 bun 运行数据构建");
  try {
    return BunYaml.parse(src);
  } catch {
    // 个别词条的 description 是跨行双引号标量（YAML 语法上不合法），修掉后重试
    const repaired = src.replace(/^description: "([\s\S]*?)"\s*$/m, (_m: string, body: string) => {
      const escaped = body.replace(/\r?\n/g, "\\n").replace(/(^|[^\\])"/g, '$1\\"');
      return `description: "${escaped}"`;
    });
    return BunYaml.parse(repaired);
  }
};

const readYaml = async (file: string) => parseYaml(await fs.readFile(file, "utf-8"));

/** 个别下载源会把 JSON 的换行再转义成字面量 \n，容错解析 */
const parseJsonLoose = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return JSON.parse(text.replace(/\\n/g, "\n").replace(/\\t/g, "\t"));
  }
};

const cleanEffect = (e: any) => {
  if (!e || typeof e !== "object") return null;
  const { clause, reason, misprint, from, to, ...rest } = e;
  return rest;
};

const cleanEffects = (effects: any[]) => (effects || []).map(cleanEffect).filter(Boolean);

const readZhNames = async () => {
  const file = WFSIM_PREFIX + "data/i18n/zh/names.yaml";
  if (!(await fs.pathExists(file))) return {} as Record<string, string>;
  try {
    const names: any = await readYaml(file);
    return (names?.arcanes || {}) as Record<string, string>;
  } catch {
    return {} as Record<string, string>;
  }
};

const readHuijiText = async (): Promise<Record<string, string>> => {
  for (const p of [TMP_PREFIX + "huiji-UserDict.json", PATCH_PREFIX + "huiji-UserDict.json"]) {
    try {
      const j = JSON.parse(await fs.readFile(p, "utf-8"));
      if (j?.Text && Object.keys(j.Text).length > 100) return j.Text;
    } catch {}
  }
  return {};
};

/**
 * wfsim 的中文灵化翻译是两个手写 YAML 段（evolutions / evolution_descriptions），
 * 其中跨行双引号值和块标量不符合严格 YAML，逐行解析。
 */
const readEvolutionZh = async () => {
  const out = { names: {} as Record<string, string>, descriptions: {} as Record<string, string> };
  const file = WFSIM_PREFIX + "data/i18n/zh/evolutions.yaml";
  if (!(await fs.pathExists(file))) return out;
  const lines = (await fs.readFile(file, "utf-8")).split(/\r?\n/);
  let section: "names" | "descriptions" | null = null;
  let key = "";
  let buf: string[] = [];
  const flush = () => {
    if (!section || !key) return;
    let value = buf.join("\n").trim();
    if (/^[|>][-+]?$/.test((buf[0] || "").trim()))
      value = buf
        .slice(1)
        .map(l => l.replace(/^    /, ""))
        .join("\n")
        .trim();
    else if (value.startsWith('"')) value = value.replace(/^"/, "").replace(/"$/, "").replace(/\\n/g, "\n").replace(/\\"/g, '"');
    else if (value.startsWith("'")) value = value.slice(1, -1).replace(/''/g, "'");
    value = value.replace(/\s*\|-\s*$/, "").trim();
    if (section === "names") out.names[key] = value.trim();
    else out.descriptions[key] = value.trim();
    key = "";
    buf = [];
  };
  for (const line of lines) {
    if (/^evolutions:\s*$/.test(line)) {
      flush();
      section = "names";
      continue;
    }
    if (/^evolution_descriptions:\s*$/.test(line)) {
      flush();
      section = "descriptions";
      continue;
    }
    if (!section) continue;
    if (line.trim().startsWith("#")) continue;
    const m = line.match(/^  ([a-z0-9_]+):\s?(.*)$/);
    if (m) {
      flush();
      key = m[1];
      buf = [m[2]];
    } else if (key) buf.push(line);
  }
  flush();
  return out;
};

/** 读取 wfsim 的武器赋能，规范化成应用使用的 arcanes.json */
export const convertArcanes = async (): Promise<any[] | null> => {
  const base = WFSIM_PREFIX + "data/arcanes";
  if (!(await fs.pathExists(base))) return null;
  const zhNames = await readZhNames();
  // 灰机 UserDict 的赋能中文名（比 wfsim 更准确，且补齐 Pax / Residual 8 个）
  const huijiText = await readHuijiText();
  // DE 官方中文导出的 max-rank 描述
  const zhArcanes = new Map<string, any>();
  try {
    const file = TMP_PREFIX + "de-Arcanes-zh.json";
    if (await fs.pathExists(file)) {
      const raw = JSON.parse(await fs.readFile(file, "utf-8"));
      for (const z of raw?.ExportRelicArcane || []) if (z?.uniqueName) zhArcanes.set(z.uniqueName, z);
    }
  } catch {}
  const result: any[] = [];
  for (const slot of ["primary", "secondary", "melee"]) {
    const dir = path.join(base, slot);
    if (!(await fs.pathExists(dir))) continue;
    for (const file of (await fs.readdir(dir)).filter(f => f.endsWith(".yaml")).sort()) {
      try {
        const y: any = await readYaml(path.join(dir, file));
        if (!y?.id) continue;
        const z: any = y.internal_name ? zhArcanes.get(y.internal_name) : null;
        const zhStats = z?.levelStats?.[z.levelStats.length - 1]?.stats;
        const descriptionZh = (zhStats?.length ? cleanGameText(zhStats.join("\n")) : "") || ARCANE_ZH_FALLBACK[y.id] || undefined;
        result.push({
          id: y.id,
          name: y.name,
          nameZh: huijiText[y.name] || zhNames[y.id] || z?.name || undefined,
          slot,
          rarity: y.rarity,
          maxRank: y.max_rank ?? 5,
          internalName: y.internal_name,
          requires: y.requires,
          equipClasses: y.equip_classes,
          description: y.description || "",
          descriptionZh,
          effects: cleanEffects(y.effects),
        });
      } catch (e) {
        console.warn("[build] skip arcane yaml", file, (e as Error).message);
      }
    }
  }
  return result.sort((a, b) => a.slot.localeCompare(b.slot) || a.name.localeCompare(b.name));
};

/** 读取 wfsim 的灵化进化表，规范化成应用使用的 incarnon.json */
export const convertIncarnon = async (): Promise<any[] | null> => {
  const evoDir = WFSIM_PREFIX + "data/evolutions";
  if (!(await fs.pathExists(evoDir))) return null;
  const huijiText = await readHuijiText();
  const evoZh = await readEvolutionZh();
  let zhPatch: Record<string, { nameZh?: string; descriptionZh?: string }> = {};
  try {
    zhPatch = JSON.parse(await fs.readFile(PATCH_PREFIX + "incarnon-zh.json", "utf-8"));
  } catch {}

  // 武器 id -> 展示名（只需要读取每个 yaml 头部的 id/name 两行）
  const weaponNames = new Map<string, string>();
  const weaponDir = WFSIM_PREFIX + "data/weapons";
  if (await fs.pathExists(weaponDir)) {
    const walk = async (dir: string) => {
      for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) await walk(full);
        else if (ent.name.endsWith(".yaml")) {
          const text = await fs.readFile(full, "utf-8");
          const id = /^id:\s*(.+?)\s*$/m.exec(text)?.[1];
          const name = /^name:\s*(.+?)\s*$/m.exec(text)?.[1];
          if (id && name) weaponNames.set(id, name.replace(/^["']|["']$/g, ""));
        }
      }
    };
    await walk(weaponDir);
  }

  const groups = new Map<string, any[]>();
  for (const file of (await fs.readdir(evoDir)).filter(f => f.endsWith(".yaml")).sort()) {
    try {
      const y: any = await readYaml(path.join(evoDir, file));
      if (!y?.weapon || !y?.id) continue;
      if (!groups.has(y.weapon)) groups.set(y.weapon, []);
      groups.get(y.weapon).push(y);
    } catch (e) {
      console.warn("[build] skip evolution yaml", file, (e as Error).message);
    }
  }

  const result: any[] = [];
  for (const [weaponId, list] of groups) {
    const name = weaponNames.get(weaponId) || weaponId;
    const tierMap = new Map<number, any[]>();
    for (const y of list) {
      if (!tierMap.has(y.tier)) tierMap.set(y.tier, []);
      tierMap.get(y.tier).push(y);
    }
    const tiers = Array.from(tierMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([tier, options]) => {
        const sorted = options.sort((a, b) => (a.position_in_tier || 0) - (b.position_in_tier || 0));
        return {
          tier,
          fixed: sorted.every(v => v.selection === "fixed"),
          options: sorted.map(v => {
            const patch = zhPatch[v.id] || {};
            return {
              id: v.id,
              name: v.name,
              nameZh: huijiText[v.name] || patch.nameZh || evoZh.names[v.id] || undefined,
              description: v.description || "",
              descriptionZh: evoZh.descriptions[v.id] || patch.descriptionZh || undefined,
              effects: cleanEffects(v.effects),
            };
          }),
        };
      });
    const genesis = list.some(y => (y.effects || []).some((e: any) => e?.kind === "unlocks_weapon"));
    result.push({ id: weaponId, name, genesis, tiers });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
};

/** 读取 Wiki Module:Companions/data（经 lua2json 转出的 wikia-Companions.json） */
export const convertCompanions = async (): Promise<any[] | null> => {
  const file = TMP_PREFIX + "wikia-Companions.json";
  if (!(await fs.pathExists(file))) return null;
  const raw = parseJsonLoose(await fs.readFile(file, "utf-8"));
  // 同伴的专属武器（野兽利爪 / 薇娜丽利爪 / Laika 的 Stena-Zix）在 Wiki 武器表里用 Users 反向关联
  const companionWeapons: { [name: string]: any } = {};
  const weaponFile = TMP_PREFIX + "wikia-Weapons-companion.json";
  if (await fs.pathExists(weaponFile)) {
    const weaponText = (await fs.readFile(weaponFile, "utf-8")).replace(/\bInfinity\b/g, "9999");
    const weapons = parseJsonLoose(weaponText);
    for (const [key, weapon] of Object.entries(weapons || {}) as [string, any][]) {
      const name = weapon?.Name || key;
      // Wiki 个别 Users 拼写有误（如 Crescent Vulpaphyla 写成 Cresent），Link 字段是修正后的同伴名
      for (const user of [...(weapon?.Users || []), weapon?.Link].filter(Boolean)) {
        if (!companionWeapons[user]) companionWeapons[user] = { ...weapon, Name: name };
      }
    }
  }
  const list = Object.values(raw?.Companions || {});
  return list
    .map((w: any) => {
      const weapon = companionWeapons[w.Name];
      return {
        name: w.Name,
        type: w.Type,
        category: w.Category,
        description: w.Description,
        health: w.Health,
        shield: w.Shield,
        armor: w.Armor,
        energy: w.Energy,
        stamina: w.Stamina,
        polarities: w.Polarities,
        introduced: w.Introduced,
        internalName: w.InternalName,
        image: w.Image,
        icon: w.Icon,
        attacks: w.Attacks,
        weapon: weapon?.Name,
        weaponInternalName: weapon?.InternalName,
      };
    })
    .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
};

/** 读取 Wiki Module:Warframes/data */
export const convertWarframes = async (): Promise<any | null> => {
  const file = TMP_PREFIX + "wikia-Warframes.json";
  if (!(await fs.pathExists(file))) return null;
  const raw = JSON.parse(await fs.readFile(file, "utf-8"));
  const warp = (w: any) => ({
    name: w.Name,
    type: w.Type,
    description: w.Description,
    health: w.Health,
    healthRank30: w.HealthRank30,
    shield: w.Shield,
    shieldRank30: w.ShieldRank30,
    armor: w.Armor,
    armorRank30: w.ArmorRank30,
    energy: w.Energy,
    energyRank30: w.EnergyRank30,
    initialEnergy: w.InitialEnergy,
    sprint: w.Sprint,
    masteryReq: w.MasteryRank ?? w.Mastery,
    maxRank: w.MaxRank,
    polarities: w.Polarities,
    aura: w.AuraPolarity,
    exilus: w.ExilusPolarity,
    ...({ sex: w.Sex, playstyle: w.Playstyle, ignore: w._IgnoreEntry } as any),
    introduced: w.Introduced,
    internalName: w.InternalName,
    abilities: w.Abilities,
    passive: w.Passive,
    image: w.Image,
    portrait: w.Portrait,
  });
  return {
    warframes: Object.values(raw?.Warframes || {}).map(warp),
    archwings: Object.values(raw?.Archwings || {}).map(warp),
    necramechs: Object.values(raw?.Necramechs || {}).map(warp),
    operators: raw?.Operators,
  };
};

/**
 * 读取裂罅「突破」（高级/熔接）词条：
 * 官方 ExportUpgrades 没有 isAdvancedTrait / mergeOptions，这两项由
 * warframe-public-export-plus 的 ExportUpgrades.json 补充（fetch 时保存为 de-Mods-plus.json）。
 */
export const convertRivenAdvanced = async (): Promise<any[] | null> => {
  let file = TMP_PREFIX + "de-Mods-plus.json";
  if (!(await fs.pathExists(file))) {
    const legacy = TMP_PREFIX + "de-Mods.json";
    if (!(await fs.pathExists(legacy))) return null;
    const raw = JSON.parse(await fs.readFile(legacy, "utf-8"));
    const list = raw?.ExportUpgrades || Object.values(raw || {});
    if (!Array.isArray(list) || !list.some((m: any) => m?.mergeOptions || m?.upgradeEntries?.some((e: any) => e.isAdvancedTrait))) return null;
    file = legacy;
    const classes: any[] = [];
    const seen = new Set<string>();
    for (const m of list) {
      if (!m?.uniqueName?.includes("/Randomized/")) continue;
      if (seen.has(m.uniqueName) || !m.upgradeEntries?.length) continue;
      seen.add(m.uniqueName);
      const merges = m.mergeOptions || [];
      classes.push({
        name: m.name,
        internalName: m.uniqueName,
        traits: m.upgradeEntries.map((e: any) => ({
          tag: e.tag,
          advanced: !!e.isAdvancedTrait,
          values: (e.upgradeValues || []).map((v: any) => v.value),
          merges: merges.filter((o: any) => o.resultTag === e.tag).map((o: any) => ({ primary: o.primaryIngredient, secondary: o.secondaryIngredient })),
        })),
      });
    }
    return classes;
  }
  const raw = parseJsonLoose(await fs.readFile(file, "utf-8"));
  const official = new Map<string, string>();
  const legacy = TMP_PREFIX + "de-Mods.json";
  if (await fs.pathExists(legacy)) {
    try {
      const o = JSON.parse(await fs.readFile(legacy, "utf-8"));
      for (const m of o?.ExportUpgrades || []) if (m?.uniqueName) official.set(m.uniqueName, m.name);
    } catch {}
  }
  const classes: any[] = [];
  for (const [key, m] of Object.entries(raw || {}) as [string, any][]) {
    if (!m?.mergeOptions && !m?.upgradeEntries?.some((e: any) => e.isAdvancedTrait)) continue;
    const merges = m.mergeOptions || [];
    classes.push({
      name: official.get(key) || m.name || key.split("/").pop(),
      internalName: key,
      traits: (m.upgradeEntries || []).map((e: any) => ({
        tag: e.tag,
        advanced: !!e.isAdvancedTrait,
        values: (e.upgradeValues || []).map((v: any) => v.value),
        merges: merges.filter((o: any) => o.resultTag === e.tag).map((o: any) => ({ primary: o.primaryIngredient, secondary: o.secondaryIngredient })),
      })),
    });
  }
  return classes;
};
