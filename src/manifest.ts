import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 数据 manifest：只读取当前 dist/ 产物，不联网、不重建。
 * build 结束时会调用 writeManifest()，也可以单独执行 `bun run manifest`。
 */
export const MANIFEST_FILE = "manifest.json";
export const MANIFEST_FORMAT = "riven-mirror-data-manifest";
export const MANIFEST_VERSION = 1;

const DEFAULT_DIST_DIR = fileURLToPath(new URL("../dist", import.meta.url));
const DATA_EXTENSIONS = new Set([".json", ".data"]);
/**
 * 不进入 manifest 的文件：
 * - manifest.json 自身（避免自引用 hash）
 * - weapons.min.json / weapons.unpatch.json 是本地派生产物，已被 data/.gitignore 忽略，不随数据分发
 */
const EXCLUDED_FILES = new Set([MANIFEST_FILE, "weapons.min.json", "weapons.unpatch.json"]);
/** 缺任意一个就拒绝生成 manifest，避免发布不完整/陈旧的清单 */
const REQUIRED_FILES = [
  "arcanes.json",
  "companions.json",
  "disposition.json",
  "incarnon.json",
  "mods-compat-tags.json",
  "mods-compat.json",
  "mods-exilus.json",
  "mods-extra.json",
  "mods-incompatible.json",
  "mods-sets.json",
  "mods-stances.json",
  "mods.json",
  "riven-advanced.json",
  "warframes.json",
  "weaponmode.json",
  "weapons.data",
  "weapons.json",
];

export interface DataManifestFile {
  sha256: string;
  bytes: number;
}

export interface DataManifestSource {
  id: string;
  label: { en: string; zh: string };
}

export interface DataManifestCounts {
  weapons: number;
  weaponVariants: number;
  weaponModes: number;
  warframes: number;
  archwings: number;
  necramechs: number;
  operators: number;
  mods: number;
  modsExtra: number;
  exilusMods: number;
  arcanes: number;
  incarnon: number;
  companions: number;
  rivenAdvanced: number;
  disposition: number;
}

export interface DataManifest {
  format: typeof MANIFEST_FORMAT;
  version: typeof MANIFEST_VERSION;
  generatedAt: string;
  /** 由 integrity 截取的内容版本，便于 UI 展示 */
  dataVersion: string;
  /** 全部数据文件 hash 的聚合摘要（sha256） */
  integrity: string;
  fileCount: number;
  files: Record<string, DataManifestFile>;
  counts: DataManifestCounts;
  sources: DataManifestSource[];
  warnings: string[];
}

export interface BuildManifestOptions {
  /** dist 目录，默认 data/dist（按本文件位置解析，不依赖 cwd） */
  distDir?: string;
  /** 显式指定生成时间（测试用）；不传时内容未变则沿用已有 manifest 的时间 */
  generatedAt?: string;
  /** 构建过程收集到的警告；传入空数组表示清空旧警告，不传则沿用已有 manifest 的警告 */
  warnings?: string[];
}

const SOURCES: DataManifestSource[] = [
  { id: "de-mobile-export", label: { en: "DE MobileExport API", zh: "DE 官方 MobileExport API" } },
  { id: "warframe-wiki", label: { en: "Official WARFRAME Wiki", zh: "官方 WARFRAME Wiki" } },
  { id: "huiji-wiki", label: { en: "Warframe Huiji Wiki", zh: "灰机 Wiki" } },
  { id: "wfsim", label: { en: "WFSim data (arcanes / incarnon)", zh: "WFSim 数据（赋能 / 灵化）" } },
  { id: "warframe-public-export-plus", label: { en: "warframe-public-export-plus (riven advanced traits)", zh: "warframe-public-export-plus（裂罅高级词条）" } },
  { id: "riven-mirror-data", label: { en: "riven-mirror-data patch snapshots", zh: "riven-mirror-data 补丁快照" } },
];

const sha256Hex = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");

/** 计算单个文件的 sha256（测试与外部校验使用） */
export async function sha256File(filePath: string): Promise<string> {
  return sha256Hex(await readFile(filePath));
}

/** 读取已有 manifest；格式/版本不符或损坏时返回 null */
export async function readManifest(distDir: string = DEFAULT_DIST_DIR): Promise<DataManifest | null> {
  try {
    const parsed = JSON.parse(await readFile(path.join(distDir, MANIFEST_FILE), "utf-8"));
    if (!parsed || parsed.format !== MANIFEST_FORMAT || parsed.version !== MANIFEST_VERSION) return null;
    return parsed as DataManifest;
  } catch {
    return null;
  }
}

const readDistJson = async (distDir: string, name: string) => JSON.parse(await readFile(path.join(distDir, name), "utf-8"));
const countArray = (value: unknown, name: string) => {
  if (!Array.isArray(value)) throw new Error(`[manifest] ${name} 不是数组，无法统计记录数`);
  return value.length;
};
const countObject = (value: unknown) => (value && typeof value === "object" ? Object.keys(value).length : 0);

const listDataFiles = async (distDir: string) => {
  const entries = await readdir(distDir, { withFileTypes: true });
  return entries
    .filter(entry => entry.isFile() && DATA_EXTENSIONS.has(path.extname(entry.name)) && !EXCLUDED_FILES.has(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
};

const collectCounts = async (distDir: string): Promise<DataManifestCounts> => {
  const [weapons, disposition, mods, modsExtra, modsExilus, warframes, arcanes, incarnon, companions, rivenAdvanced, weaponmode] = await Promise.all([
    readDistJson(distDir, "weapons.json"),
    readDistJson(distDir, "disposition.json"),
    readDistJson(distDir, "mods.json"),
    readDistJson(distDir, "mods-extra.json"),
    readDistJson(distDir, "mods-exilus.json"),
    readDistJson(distDir, "warframes.json"),
    readDistJson(distDir, "arcanes.json"),
    readDistJson(distDir, "incarnon.json"),
    readDistJson(distDir, "companions.json"),
    readDistJson(distDir, "riven-advanced.json"),
    readDistJson(distDir, "weaponmode.json"),
  ]);
  const rootWeapons = Array.isArray(weapons) ? weapons : [];
  return {
    weapons: countArray(weapons, "weapons.json"),
    // weapons.json 中根武器 + 变体的总数与 weapons.data 解码后的武器数量一致
    weaponVariants: rootWeapons.reduce((sum: number, weapon: any) => sum + (Array.isArray(weapon?.variants) ? weapon.variants.length : 0), 0),
    weaponModes: countObject(weaponmode),
    warframes: countArray(warframes?.warframes, "warframes.json.warframes"),
    archwings: countArray(warframes?.archwings, "warframes.json.archwings"),
    necramechs: countArray(warframes?.necramechs, "warframes.json.necramechs"),
    operators: countObject(warframes?.operators),
    mods: countArray(mods, "mods.json"),
    modsExtra: countArray(modsExtra, "mods-extra.json"),
    exilusMods: countArray(modsExilus, "mods-exilus.json"),
    arcanes: countArray(arcanes, "arcanes.json"),
    incarnon: countArray(incarnon, "incarnon.json"),
    companions: countArray(companions, "companions.json"),
    rivenAdvanced: countArray(rivenAdvanced, "riven-advanced.json"),
    disposition: countArray(disposition, "disposition.json"),
  };
};

/** 聚合摘要：按文件名排序后对 `<name>:<sha256>\n` 求 sha256，避免依赖 JSON 字段顺序 */
const aggregateIntegrity = (files: Record<string, DataManifestFile>) =>
  sha256Hex(
    Object.keys(files)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      .map(name => `${name}:${files[name].sha256}\n`)
      .join("")
  );

/** 从 manifest 读取 weapons.data 的 sha256；运行时缓存键使用该值 */
export function getWeaponsDataHash(manifest: DataManifest | null | undefined): string | null {
  const hash = manifest?.files?.["weapons.data"]?.sha256;
  return typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash) ? hash : null;
}

/**
 * 根据当前 dist 计算 manifest。
 * 若已有 manifest 且除 generatedAt 外的内容完全一致，则沿用其 generatedAt，
 * 因此对同一份 dist 重复生成（`bun run manifest` 或再次 build）是幂等的。
 */
export async function buildManifest(options: BuildManifestOptions = {}): Promise<DataManifest> {
  const distDir = options.distDir ?? DEFAULT_DIST_DIR;
  const existing = await readManifest(distDir);
  const names = await listDataFiles(distDir);
  const missing = REQUIRED_FILES.filter(name => !names.includes(name));
  if (missing.length) throw new Error(`[manifest] 缺少必需的数据文件：${missing.join(", ")}（请先完成 data build）`);

  const files: Record<string, DataManifestFile> = {};
  for (const name of names) {
    const content = await readFile(path.join(distDir, name));
    files[name] = { sha256: sha256Hex(content), bytes: content.byteLength };
  }
  const integrity = aggregateIntegrity(files);
  const counts = await collectCounts(distDir);
  const warnings = options.warnings !== undefined ? [...options.warnings] : [...(existing?.warnings || [])];
  const dataVersion = integrity.slice(0, 12);

  // 仅比较内容字段；generatedAt 不参与比较，内容未变时沿用旧时间以保持幂等。
  const comparable = (manifest: DataManifest | null) =>
    manifest
      ? JSON.stringify({
          format: MANIFEST_FORMAT,
          version: MANIFEST_VERSION,
          dataVersion,
          integrity: manifest.integrity,
          fileCount: manifest.fileCount,
          files: manifest.files,
          counts: manifest.counts,
          sources: manifest.sources,
          warnings: manifest.warnings,
        })
      : null;
  const sameContent =
    comparable(existing) ===
    JSON.stringify({
      format: MANIFEST_FORMAT,
      version: MANIFEST_VERSION,
      dataVersion,
      integrity,
      fileCount: names.length,
      files,
      counts,
      sources: SOURCES,
      warnings,
    });
  const generatedAt = options.generatedAt ?? (sameContent ? existing.generatedAt : new Date().toISOString());

  return {
    format: MANIFEST_FORMAT,
    version: MANIFEST_VERSION,
    generatedAt,
    dataVersion,
    integrity,
    fileCount: names.length,
    files,
    counts,
    sources: SOURCES,
    warnings,
  };
}

/** 生成并写入 dist/manifest.json，返回写入的 manifest（无自引用 hash） */
export async function writeManifest(options: BuildManifestOptions = {}): Promise<DataManifest> {
  const distDir = options.distDir ?? DEFAULT_DIST_DIR;
  const manifest = await buildManifest({ ...options, distDir });
  await writeFile(path.join(distDir, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
  return manifest;
}
