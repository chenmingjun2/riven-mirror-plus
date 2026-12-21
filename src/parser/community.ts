import fs from "fs-extra";
import path from "node:path";
import { TMP_PREFIX } from "../var";

/**
 * 社区维护的补充数据（wfsim 数据仓库）：
 *  - data/arcanes 提供武器赋能的机器可读效果（官方导出只有描述文本）
 *  - data/evolutions 提供灵化进化各阶词条（Wiki 没有对应的结构化模块）
 *
 * 这里只保留事实字段（名称、数值、效果），不复制注释/来源等排版内容。
 * 抓取失败时 build 会回退到 src/patch/ 下的上一版快照。
 */
const WFSIM_PREFIX = TMP_PREFIX + "wfsim/";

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

/** 读取 wfsim 的武器赋能，规范化成应用使用的 arcanes.json */
export const convertArcanes = async (): Promise<any[] | null> => {
  const base = WFSIM_PREFIX + "data/arcanes";
  if (!(await fs.pathExists(base))) return null;
  const zhNames = await readZhNames();
  const result: any[] = [];
  for (const slot of ["primary", "secondary", "melee"]) {
    const dir = path.join(base, slot);
    if (!(await fs.pathExists(dir))) continue;
    for (const file of (await fs.readdir(dir)).filter(f => f.endsWith(".yaml")).sort()) {
      try {
        const y: any = await readYaml(path.join(dir, file));
        if (!y?.id) continue;
        result.push({
          id: y.id,
          name: y.name,
          nameZh: zhNames[y.id] || undefined,
          slot,
          rarity: y.rarity,
          maxRank: y.max_rank ?? 5,
          internalName: y.internal_name,
          equipClasses: y.equip_classes,
          description: y.description || "",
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
          options: sorted.map(v => ({
            id: v.id,
            name: v.name,
            description: v.description || "",
            effects: cleanEffects(v.effects),
          })),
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
  const list = Object.values(raw?.Companions || {});
  return list
    .map((w: any) => ({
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
    }))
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
    shield: w.Shield,
    armor: w.Armor,
    energy: w.Energy,
    initialEnergy: w.InitialEnergy,
    sprint: w.Sprint,
    masteryReq: w.MasteryRank ?? w.Mastery,
    maxRank: w.MaxRank,
    polarities: w.Polarities,
    aura: w.AuraPolarity,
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
