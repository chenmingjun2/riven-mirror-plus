/**
 * 同步赏金奖励池（扎里曼 / 科维兽 / 六人组 / 深矿）。
 *
 * 数据来源：WFCD warframe-drop-data（官方掉落表解析，gh-pages/data/all.json）。
 * 世界状态接口只给 Ostrons / Solaris United / Entrati 的 rewardPoolDrops；
 * 扎里曼、科维兽、六人组由 oracle.browse.wf 提供节点与目标，深矿为静态常驻任务，
 * 这些面板的奖励需要从官方掉落表补齐。
 *
 * 运行：
 *   bun tools/sync-bounty-rewards.mjs
 *
 * 输出：
 *   src/warframe/codex/bountyrewards.data.ts
 */
import fs from "node:fs";
import path from "node:path";

const URL = "https://raw.githubusercontent.com/WFCD/warframe-drop-data/gh-pages/data/all.json";
const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "src", "warframe", "codex", "bountyrewards.data.ts");

// 某些环境（例如 Windows + Bun）直连 raw.githubusercontent.com 会被重置，
// 可先手动下载 all.json，再通过参数或 BOUNTY_DROP_DATA 传入本地路径。
const localFile = process.argv[2] || process.env.BOUNTY_DROP_DATA;
let raw;
if (localFile) {
  raw = await fs.promises.readFile(localFile, "utf8");
} else {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`failed to fetch drop data: HTTP ${res.status}`);
  raw = await res.text();
}
const data = JSON.parse(raw.replace(/^\uFEFF/, ""));

const uniqueItems = rewards => Array.from(new Set((rewards || []).map(v => v?.itemName).filter(Boolean)));

/** 把 WFCD 的赏金表按等级排序，整理为「每档等级 + 各轮换奖励池」 */
function normalizeTiers(table) {
  return Object.keys(table || {})
    .sort((a, b) => Number(a) - Number(b))
    .map(key => {
      const entry = table[key] || {};
      const rotations = {};
      for (const [rotation, rewards] of Object.entries(entry.rewards || {})) {
        const items = uniqueItems(rewards);
        if (items.length) rotations[rotation] = items;
      }
      const match = String(entry.bountyLevel || "").match(/Level\s+(\d+)\s*-\s*(\d+)/i);
      return {
        levels: match ? [Number(match[1]), Number(match[2])] : [],
        rotations,
      };
    });
}

const oracleTables = {
  zariman: normalizeTiers(data.zarimanRewards),
  entratiLab: normalizeTiers(data.entratiLabRewards),
  hex: normalizeTiers(data.hexRewards),
};

const transient = data.transientRewards || [];
function findDeepmine(name) {
  return transient.find(v => !/steel path/i.test(v?.objectiveName || "") && (v?.objectiveName || "").includes(name));
}
function deepmineRewards(name) {
  const entry = findDeepmine(name);
  if (!entry) throw new Error(`missing deepmines reward table: ${name}`);
  return uniqueItems(entry.rewards);
}

const deepmines = {
  critterLiberation: deepmineRewards("Critter Liberation"),
  corporateRestructuring: deepmineRewards("Corporate Restructuring"),
  weedTheGarden: deepmineRewards("Weed The Gardens"),
};

const file = `// 由 tools/sync-bounty-rewards.mjs 自动生成，数据来自 WFCD warframe-drop-data（官方掉落表解析）。
// 不要手改本文件；更新掉落表后运行：bun tools/sync-bounty-rewards.mjs
export interface BountyRewardTier {
  levels: number[];
  /** rotation -> 奖励名称（已去重） */
  rotations: Record<string, string[]>;
}

export const BOUNTY_REWARDS: {
  zariman: BountyRewardTier[];
  entratiLab: BountyRewardTier[];
  hex: BountyRewardTier[];
} = ${JSON.stringify(oracleTables, null, 2)};

export const DEEPMINES_REWARDS: {
  critterLiberation: string[];
  corporateRestructuring: string[];
  weedTheGarden: string[];
} = ${JSON.stringify(deepmines, null, 2)};
`;

fs.writeFileSync(OUT, file, "utf8");
console.log(`${path.relative(ROOT, OUT)}: zariman ${oracleTables.zariman.length}, entratiLab ${oracleTables.entratiLab.length}, hex ${oracleTables.hex.length}, deepmines ${deepmines.critterLiberation.length}/${deepmines.corporateRestructuring.length}/${deepmines.weedTheGarden.length}`);
