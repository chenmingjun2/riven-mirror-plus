import { cloneDeep } from "lodash-es";
import db from "@/data";
import { i18n } from "@/i18n";
import { Amp, Kitgun, WarframeDataBase, Weapon, WeaponDatabase, Zaw } from "@/warframe/codex";
import { CompanionBuild, CompanionDataBase } from "@/warframe/companionbuild";
import { Moa } from "@/warframe/codex/moa";
import { RivenMod } from "@/warframe/rivenmod";
import { AmpModBuild } from "@/warframe/ampbuild";
import { GunModBuild } from "@/warframe/gunmodbuild";
import { MeleeModBuild } from "@/warframe/meleemodbuild";
import { KitgunModBuild, ZawModBuild } from "@/warframe/modularbuild";
import { WarframeBuild } from "@/warframe/warframebuild";
import { decodeBuildCode } from "@/warframe/engine/buildCodec";

export type BuildTargetType = "weapon" | "warframe" | "companion";
export type BuildCategory = "weapon" | "warframe" | "companion" | "kitgun" | "zaw" | "amp";

export interface BuildRecordSettings {
  compareMode?: number;
  headShotChance?: number;
  calcCondiOver?: boolean;
  damageModelId?: string;
  modelArmor?: number;
  healthBall?: number;
  energyBall?: boolean;
  healthLinkRef?: number;
  shieldLinkRef?: number;
  armorLinkRef?: number;
  [key: string]: unknown;
}

export interface BuildRecord {
  id: string;
  name: string;
  targetKey: string;
  targetType: BuildTargetType;
  targetId: string;
  modeIndex: number;
  /** 与分享链接相同的 miniCode，是配装配置的唯一来源 */
  code: string;
  settings?: BuildRecordSettings;
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  favorite?: boolean;
  tags?: string[];
}

export interface RivenRecord {
  id: string;
  weaponName: string;
  /** 现有 Riven 压缩串，不保存 Base64 和解析后的对象 */
  qrCode: string;
  notes?: string;
  favorite?: boolean;
  tags?: string[];
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
}

const LIBRARY_SCHEMA_VERSION = 1;
const MIGRATION_KEY = "libraryMigration";
const MIGRATION_VERSION = 1;

const buildTable = () => db.table<BuildRecord, string>("builds");
const rivenTable = () => db.table<RivenRecord, string>("rivens");
const metaTable = () => db.table<{ key: string; value: any }, string>("meta");

const targetLabelCache = new Map<string, string>();
let readyPromise: Promise<void> | null = null;

export function makeTargetKey(targetType: BuildTargetType, targetId: string) {
  return `${targetType}:${targetId}`;
}

export function makeLibraryId(prefix: "b" | "r" = "b") {
  const time = Date.now().toString(36);
  const random = Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(7, "0");
  return `${prefix}_${time}${random}`;
}

function findWeaponById(id: string): Weapon | null {
  try {
    if (id.startsWith("ZAW-")) return new Zaw(id);
    if (id.startsWith("KITGUN-")) return new Kitgun(id);
    if (id.startsWith("AMP-")) return new Amp(id);
    return WeaponDatabase.getWeaponByName(id.replace(/_/g, " ")) || WeaponDatabase.getWeaponByName(id);
  } catch {
    return null;
  }
}

/** 解析目标显示名；管理器列表只需这个轻量结果，不需要创建 ModBuild。 */
export function getTargetLabel(targetType: BuildTargetType, targetId: string) {
  const key = makeTargetKey(targetType, targetId);
  const cached = targetLabelCache.get(key);
  if (cached) return cached;
  let label = targetId;
  try {
    if (targetType === "weapon") {
      const weapon = findWeaponById(targetId);
      label = weapon?.displayName || weapon?.locName || weapon?.name || targetId;
    } else if (targetType === "warframe") {
      const warframe = WarframeDataBase.getWarframeById(targetId.replace(/_/g, " "));
      label = warframe?.name || targetId;
    } else if (targetId.startsWith("MOA-")) {
      const moa = new Moa(targetId);
      label = moa.displayName || moa.name || targetId;
    } else {
      const companion = CompanionDataBase.getCompanionById(targetId.replace(/_/g, " "));
      label = companion?.name || targetId;
    }
  } catch {
    label = targetId;
  }
  targetLabelCache.set(key, label);
  return label;
}

export function getBuildCategory(targetType: BuildTargetType, targetId: string): BuildCategory {
  if (targetType !== "weapon") return targetType;
  if (targetId.startsWith("KITGUN-")) return "kitgun";
  if (targetId.startsWith("ZAW-")) return "zaw";
  if (targetId.startsWith("AMP-")) return "amp";
  return "weapon";
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function resolveLegacyBuildTarget(key: string) {
  const names = Array.from(new Set([key, key.replace(/_/g, " ")]));
  for (const name of names) {
    const weapon = findWeaponById(name);
    if (weapon) return { targetType: "weapon" as const, targetId: weapon.url };
  }
  for (const name of names) {
    try {
      const warframe = WarframeDataBase.getWarframeById(name);
      if (warframe?.id) return { targetType: "warframe" as const, targetId: warframe.url };
    } catch {}
  }
  if (key.startsWith("MOA-")) return { targetType: "companion" as const, targetId: key };
  for (const name of names) {
    const companion = CompanionDataBase.getCompanionById(name);
    if (companion) return { targetType: "companion" as const, targetId: companion.url };
  }
  return null;
}

async function migrateLegacyLibrary() {
  const builds = buildTable();
  const rivens = rivenTable();
  const now = Date.now();
  const existingBuilds = await builds.toArray();
  const seenBuilds = new Set(existingBuilds.map(record => `${record.targetKey}\u0000${record.code}`));
  const legacyBuilds = readLocalJson<Record<string, string>>("savedBuilds", {});
  const buildSeeds: BuildRecord[] = [];

  for (const [legacyKey, code] of Object.entries(legacyBuilds)) {
    if (!code) continue;
    const target = resolveLegacyBuildTarget(legacyKey);
    if (!target) continue;
    const targetKey = makeTargetKey(target.targetType, target.targetId);
    const seenKey = `${targetKey}\u0000${code}`;
    if (seenBuilds.has(seenKey)) continue;
    seenBuilds.add(seenKey);
    buildSeeds.push({
      id: makeLibraryId("b"),
      name: String(i18n.t("library.legacyBuildName", [getTargetLabel(target.targetType, target.targetId)])),
      targetKey,
      targetType: target.targetType,
      targetId: target.targetId,
      modeIndex: 0,
      code,
      schemaVersion: LIBRARY_SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
    });
  }
  if (buildSeeds.length) await builds.bulkPut(buildSeeds);

  const existingRivens = await rivens.toArray();
  const seenRivens = new Set(existingRivens.map(record => record.qrCode));
  const legacyHistory = readLocalJson<string[]>("modHistory", []);
  const lastMod = localStorage.getItem("lastMod");
  const legacyCodes = Array.from(new Set([...(Array.isArray(legacyHistory) ? legacyHistory : []), ...(lastMod ? [lastMod] : [])]));
  const rivenSeeds: RivenRecord[] = [];
  for (const qrCode of legacyCodes) {
    if (!qrCode || seenRivens.has(qrCode)) continue;
    try {
      const riven = new RivenMod(qrCode);
      if (!riven.name) continue;
      seenRivens.add(qrCode);
      rivenSeeds.push({
        id: makeLibraryId("r"),
        weaponName: riven.name,
        qrCode,
        schemaVersion: LIBRARY_SCHEMA_VERSION,
        createdAt: now,
        updatedAt: now,
      });
    } catch {}
  }
  if (rivenSeeds.length) await rivens.bulkPut(rivenSeeds);
}

async function initializeLibrary() {
  await db.open();
  const meta = metaTable();
  const marker = await meta.get(MIGRATION_KEY);
  if (!marker || Number(marker.value) < MIGRATION_VERSION) {
    await migrateLegacyLibrary();
    await meta.put({ key: MIGRATION_KEY, value: MIGRATION_VERSION });
  }
}

/** 打开数据库并执行一次性的旧数据迁移。 */
export function ensureLibraryReady() {
  if (!readyPromise) {
    readyPromise = initializeLibrary().catch(error => {
      readyPromise = null;
      throw error;
    });
  }
  return readyPromise;
}

export async function listBuilds() {
  await ensureLibraryReady();
  return buildTable().orderBy("updatedAt").reverse().toArray();
}

export async function listBuildsByTarget(targetType: BuildTargetType, targetId: string) {
  await ensureLibraryReady();
  return buildTable().where("targetKey").equals(makeTargetKey(targetType, targetId)).toArray();
}

export async function getBuild(id: string) {
  if (!id) return null;
  await ensureLibraryReady();
  return (await buildTable().get(id)) || null;
}

export async function createBuild(input: {
  name: string;
  targetType: BuildTargetType;
  targetId: string;
  modeIndex?: number;
  code: string;
  settings?: BuildRecordSettings;
}) {
  await ensureLibraryReady();
  const now = Date.now();
  const record: BuildRecord = {
    id: makeLibraryId("b"),
    name: input.name,
    targetKey: makeTargetKey(input.targetType, input.targetId),
    targetType: input.targetType,
    targetId: input.targetId,
    modeIndex: input.modeIndex || 0,
    code: input.code,
    settings: input.settings,
    schemaVersion: LIBRARY_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
  };
  await buildTable().put(record);
  return record;
}

export async function updateBuild(
  id: string,
  patch: Partial<Pick<BuildRecord, "name" | "targetType" | "targetId" | "modeIndex" | "code" | "settings" | "favorite" | "tags" | "lastOpenedAt">>
) {
  await ensureLibraryReady();
  const old = await getBuild(id);
  if (!old) throw new Error("Build not found");
  const targetType = patch.targetType || old.targetType;
  const targetId = patch.targetId || old.targetId;
  const next: BuildRecord = {
    ...old,
    ...patch,
    targetType,
    targetId,
    targetKey: makeTargetKey(targetType, targetId),
    modeIndex: typeof patch.modeIndex === "number" ? patch.modeIndex : old.modeIndex || 0,
    schemaVersion: LIBRARY_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };
  await buildTable().put(next);
  return next;
}

export async function deleteBuild(id: string) {
  await ensureLibraryReady();
  await buildTable().delete(id);
}

export async function duplicateBuild(id: string, newName?: string) {
  const old = await getBuild(id);
  if (!old) return null;
  return createBuild({
    name: newName || `${old.name} ${String(i18n.t("library.copySuffix"))}`,
    targetType: old.targetType,
    targetId: old.targetId,
    modeIndex: old.modeIndex,
    code: old.code,
    settings: old.settings,
  });
}

export async function suggestBuildName(targetType: BuildTargetType, targetId: string) {
  const label = getTargetLabel(targetType, targetId);
  const existing = await listBuildsByTarget(targetType, targetId);
  const used = new Set(existing.map(record => record.name));
  let index = 1;
  let name = String(i18n.t("library.defaultBuildName", [label, index]));
  while (used.has(name)) {
    index++;
    name = String(i18n.t("library.defaultBuildName", [label, index]));
  }
  return name;
}

// === 配装库本地 JSON 导出 / 导入 ===

/** 导出文件的格式标记与版本；格式/版本不符时整份文件拒绝导入。 */
export const BUILD_EXPORT_FORMAT = "riven-mirror.builds";
export const BUILD_EXPORT_SCHEMA_VERSION = 1;
export const BUILD_IMPORT_COPY_SUFFIX = "导入副本";
const MAX_IMPORT_BUILDS = 5000;
const BUILD_TARGET_TYPES: BuildTargetType[] = ["weapon", "warframe", "companion"];

export interface BuildExportRecord {
  id: string;
  name: string;
  targetType: BuildTargetType;
  targetId: string;
  modeIndex: number;
  code: string;
  settings?: BuildRecordSettings;
  schemaVersion: number;
  tags?: string[];
  favorite?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface BuildExportFile {
  format: typeof BUILD_EXPORT_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  builds: BuildExportRecord[];
}

export interface BuildImportCandidate extends BuildExportRecord {
  /** 在导入文件 builds 数组中的下标（从 0 开始，用于提示与错误定位）。 */
  index: number;
}

export interface BuildImportIssue {
  index: number;
  name?: string;
  reason: string;
}

export interface BuildImportSkip {
  index: number;
  name?: string;
  reason: string;
}

export interface BuildsExportParseResult {
  ok: boolean;
  error?: string;
  builds: BuildImportCandidate[];
  invalid: BuildImportIssue[];
  warnings: string[];
}

export interface ImportCodeValidation {
  ok: boolean;
  error?: string;
  /** 解码后的标准分享码（旧链接会被规范化）。 */
  code?: string;
  /** 校验后确定的模式下标（越界会被限制）。 */
  modeIndex?: number;
  warnings?: string[];
}

export interface BuildImportPlan {
  added: BuildRecord[];
  copied: BuildRecord[];
  skipped: BuildImportSkip[];
  invalid: BuildImportIssue[];
  warnings: string[];
}

export interface BuildImportResult {
  ok: boolean;
  error?: string;
  added: number;
  copied: number;
  skipped: number;
  invalid: number;
  invalidItems: BuildImportIssue[];
  skippedItems: BuildImportSkip[];
  warnings: string[];
}

function libraryText(key: string, fallback: string) {
  return i18n.te(key) ? i18n.t(key) : fallback;
}

function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function buildContentKey(targetType: BuildTargetType, targetId: string, code: string, modeIndex: number) {
  return `${makeTargetKey(targetType, targetId)}\u0000${code}\u0000${Math.max(0, Number(modeIndex) || 0)}`;
}

/** 把库记录转成可安全 JSON 序列化的导出条目（只保留已知字段）。 */
export function toBuildExportRecord(record: BuildRecord): BuildExportRecord {
  const exported: BuildExportRecord = {
    id: typeof record.id === "string" ? record.id : "",
    name: typeof record.name === "string" ? record.name : "",
    targetType: record.targetType,
    targetId: typeof record.targetId === "string" ? record.targetId : "",
    modeIndex: Number.isFinite(Number(record.modeIndex)) ? Number(record.modeIndex) : 0,
    code: typeof record.code === "string" ? record.code : "",
    schemaVersion: Number.isFinite(Number(record.schemaVersion)) ? Number(record.schemaVersion) : LIBRARY_SCHEMA_VERSION,
  };
  if (isPlainObject(record.settings)) exported.settings = cloneDeep(record.settings);
  if (Array.isArray(record.tags)) exported.tags = record.tags.filter(tag => typeof tag === "string");
  if (typeof record.favorite === "boolean") exported.favorite = record.favorite;
  if (Number.isFinite(Number(record.createdAt))) exported.createdAt = Number(record.createdAt);
  if (Number.isFinite(Number(record.updatedAt))) exported.updatedAt = Number(record.updatedAt);
  return exported;
}

/** 导出全部 BuildRecord 为可序列化对象。 */
export function buildsToExport(records: BuildRecord[], options: { now?: number } = {}): BuildExportFile {
  const now = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
  return {
    format: BUILD_EXPORT_FORMAT,
    schemaVersion: BUILD_EXPORT_SCHEMA_VERSION,
    exportedAt: new Date(now).toISOString(),
    builds: (Array.isArray(records) ? records : []).map(toBuildExportRecord),
  };
}

/** 导出为 JSON 文本（带 format / schemaVersion / exportedAt）。 */
export function serializeBuildsExport(records: BuildRecord[], options: { now?: number } = {}) {
  return JSON.stringify(buildsToExport(records, options), null, 2);
}

/** 从配装库读取全部记录并导出为 JSON 文本。 */
export async function exportBuildsJson() {
  const records = await listBuilds();
  return serializeBuildsExport(records);
}

function normalizeImportedRecord(raw: unknown, index: number): { candidate?: BuildImportCandidate; issue?: BuildImportIssue } {
  if (!isPlainObject(raw)) return { issue: { index, reason: "条目不是对象" } };
  const nameHint = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : undefined;
  const targetType = raw.targetType as BuildTargetType;
  if (!BUILD_TARGET_TYPES.includes(targetType)) return { issue: { index, name: nameHint, reason: "targetType 无效" } };
  const targetId = typeof raw.targetId === "string" ? raw.targetId.trim() : "";
  if (!targetId || targetId.length > 300) return { issue: { index, name: nameHint, reason: "targetId 缺失或过长" } };
  const code = typeof raw.code === "string" ? raw.code.trim() : "";
  if (!code) return { issue: { index, name: nameHint, reason: "code 缺失" } };
  if (code.length > 4096) return { issue: { index, name: nameHint, reason: "code 过长" } };
  const modeIndex = raw.modeIndex == null ? 0 : Number(raw.modeIndex);
  if (!Number.isFinite(modeIndex) || modeIndex < 0) return { issue: { index, name: nameHint, reason: "modeIndex 无效" } };
  if (typeof raw.schemaVersion === "number" && Number.isFinite(raw.schemaVersion) && raw.schemaVersion > BUILD_EXPORT_SCHEMA_VERSION) {
    return { issue: { index, name: nameHint, reason: `记录版本过新（${raw.schemaVersion}）` } };
  }
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 200) : "";
  const id = typeof raw.id === "string" ? raw.id.trim().slice(0, 120) : "";
  const settings = isPlainObject(raw.settings) ? (cloneDeep(raw.settings) as BuildRecordSettings) : undefined;
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter(tag => typeof tag === "string" && tag.trim())
        .map(tag => tag.trim().slice(0, 50))
        .slice(0, 50)
    : undefined;
  const favorite = typeof raw.favorite === "boolean" ? raw.favorite : undefined;
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : undefined;
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : undefined;
  return {
    candidate: {
      index,
      id,
      name,
      targetType,
      targetId,
      modeIndex: Math.max(0, Math.floor(modeIndex)),
      code,
      settings,
      schemaVersion: LIBRARY_SCHEMA_VERSION,
      tags,
      favorite,
      createdAt,
      updatedAt,
    },
  };
}

/**
 * 解析并校验导出文件的外层结构。
 * - 文件级问题（JSON 损坏、格式/版本不符、缺 builds）→ ok:false，不产生任何导入。
 * - 单条格式问题 → 放入 invalid；合法记录仍在 builds 中，由导入层统一规划后再写入。
 */
export function parseBuildsExport(input: string | BuildExportFile | unknown): BuildsExportParseResult {
  const invalid: BuildImportIssue[] = [];
  const warnings: string[] = [];
  let parsed: any;
  try {
    if (typeof input === "string") {
      const text = input.trim();
      if (!text) return { ok: false, error: "导入内容为空", builds: [], invalid, warnings };
      try {
        parsed = JSON.parse(text);
      } catch (error) {
        return { ok: false, error: `JSON 解析失败：${errorText(error)}`, builds: [], invalid, warnings };
      }
    } else if (input && typeof input === "object") {
      parsed = input;
    } else {
      return { ok: false, error: "导入内容必须是 JSON 文本或对象", builds: [], invalid, warnings };
    }
    if (!isPlainObject(parsed)) return { ok: false, error: "导入文件格式错误：顶层必须是对象", builds: [], invalid, warnings };
    if (parsed.format !== BUILD_EXPORT_FORMAT) {
      return { ok: false, error: `导入文件格式不受支持（缺少 ${BUILD_EXPORT_FORMAT} 格式标记）`, builds: [], invalid, warnings };
    }
    if (typeof parsed.schemaVersion !== "number" || !Number.isInteger(parsed.schemaVersion) || parsed.schemaVersion < 1) {
      return { ok: false, error: "导入文件缺少有效的 schemaVersion", builds: [], invalid, warnings };
    }
    if (parsed.schemaVersion > BUILD_EXPORT_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `导入文件版本过新（${parsed.schemaVersion}，当前支持 ${BUILD_EXPORT_SCHEMA_VERSION}）`,
        builds: [],
        invalid,
        warnings,
      };
    }
    if (!Array.isArray(parsed.builds)) return { ok: false, error: "导入文件缺少 builds 数组", builds: [], invalid, warnings };
    if (parsed.builds.length > MAX_IMPORT_BUILDS) {
      return { ok: false, error: `导入文件条目过多（${parsed.builds.length}，最多允许 ${MAX_IMPORT_BUILDS} 条）`, builds: [], invalid, warnings };
    }
    const builds: BuildImportCandidate[] = [];
    parsed.builds.forEach((raw: unknown, index: number) => {
      const normalized = normalizeImportedRecord(raw, index);
      if (normalized.issue) invalid.push(normalized.issue);
      else if (normalized.candidate) builds.push(normalized.candidate);
    });
    return { ok: true, builds, invalid, warnings };
  } catch (error) {
    return { ok: false, error: `解析导入文件异常：${errorText(error)}`, builds: [], invalid, warnings };
  }
}

/** 为目标（武器/战甲/同伴）创建空白配装，用于导入前校验分享码。 */
export function createBuildForTarget(targetType: BuildTargetType, targetId: string): any | null {
  try {
    if (targetType === "weapon") {
      const weapon = findWeaponById(targetId);
      if (!weapon) return null;
      if (weapon.isAmp) return new AmpModBuild(weapon, null, null, false);
      if (weapon.isKitgun) return new KitgunModBuild(weapon, null, null, false);
      if (weapon.isZaw) return new ZawModBuild(weapon, null, null, false);
      if (weapon.isGun) return new GunModBuild(weapon, null, null, false);
      return new MeleeModBuild(weapon, null, null, false);
    }
    if (targetType === "warframe") {
      const core = WarframeDataBase.getWarframeById(targetId.replace(/_/g, " "));
      return core ? new WarframeBuild(core) : null;
    }
    if (targetType === "companion") {
      const core = targetId.startsWith("MOA-") ? (new Moa(targetId) as any) : CompanionDataBase.getCompanionById(targetId.replace(/_/g, " "));
      return core ? new CompanionBuild(core) : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * 导入前的分享码校验：在空白配装上完整解码一次（不写库）。
 * 返回规范化后的 code 与 modeIndex，供导入记录使用。
 */
export function validateImportedBuildCode(candidate: Pick<BuildImportCandidate, "targetType" | "targetId" | "code" | "modeIndex">): ImportCodeValidation {
  const build = createBuildForTarget(candidate.targetType, candidate.targetId);
  if (!build) return { ok: false, error: "无法识别目标武器/战甲/同伴" };
  try {
    const result = decodeBuildCode(build, candidate.code, { modeIndex: candidate.modeIndex });
    if (!result.ok) return { ok: false, error: result.error };
    return {
      ok: true,
      code: result.code,
      modeIndex: typeof build.modeIndex === "number" ? build.modeIndex : 0,
      warnings: result.warnings.map(warning => warning.message),
    };
  } catch (error) {
    return { ok: false, error: `分享码校验异常：${errorText(error)}` };
  }
}

/**
 * 纯规划（不读写数据库）：校验 code、去重、决定新增/副本/跳过/无效。
 * 策略：绝不覆盖已有记录。
 * - 已有相同 target + 规范化 code → 跳过；
 * - 相同 id 但内容不同 → 以新 id 另存为副本（名称追加“导入副本”）；
 * - 其余 → 新增（沿用文件里的 id；缺失/冲突时生成新 id）。
 */
export function planBuildsImport(
  existing: BuildRecord[],
  candidates: BuildImportCandidate[],
  options: { now?: number; validate?: (candidate: BuildImportCandidate) => ImportCodeValidation } = {}
): BuildImportPlan {
  const now = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
  const validate = options.validate || validateImportedBuildCode;
  const added: BuildRecord[] = [];
  const copied: BuildRecord[] = [];
  const skipped: BuildImportSkip[] = [];
  const invalid: BuildImportIssue[] = [];
  const warnings: string[] = [];
  const existingList = (Array.isArray(existing) ? existing : []).filter(record => record && typeof record === "object");
  const byId = new Map<string, BuildRecord>();
  const contentKeys = new Set<string>();
  const usedIds = new Set<string>();
  for (const record of existingList) {
    if (record.id) {
      byId.set(record.id, record);
      usedIds.add(record.id);
    }
    if (record.targetType && record.targetId != null && typeof record.code === "string") {
      contentKeys.add(buildContentKey(record.targetType, record.targetId, record.code, Number(record.modeIndex) || 0));
    }
  }
  const allocateId = () => {
    let id = makeLibraryId("b");
    while (usedIds.has(id) || byId.has(id)) id = makeLibraryId("b");
    usedIds.add(id);
    return id;
  };
  for (const candidate of candidates || []) {
    const index = candidate.index;
    const nameHint = candidate.name || undefined;
    let validation: ImportCodeValidation;
    try {
      validation = validate(candidate);
    } catch (error) {
      validation = { ok: false, error: `分享码校验异常：${errorText(error)}` };
    }
    if (!validation || !validation.ok) {
      invalid.push({ index, name: nameHint, reason: validation?.error || "分享码校验失败" });
      continue;
    }
    const code = typeof validation.code === "string" && validation.code ? validation.code : candidate.code;
    const targetType = candidate.targetType;
    const targetId = candidate.targetId;
    const targetKey = makeTargetKey(targetType, targetId);
    const modeIndex =
      typeof validation.modeIndex === "number" && Number.isFinite(validation.modeIndex) ? Math.max(0, Math.floor(validation.modeIndex)) : candidate.modeIndex;
    const contentKey = buildContentKey(targetType, targetId, code, modeIndex);
    if (contentKeys.has(contentKey)) {
      skipped.push({ index, name: nameHint, reason: "已存在相同目标与分享码的配装" });
      continue;
    }
    const existingById = candidate.id ? byId.get(candidate.id) : undefined;
    let id = candidate.id;
    let isCopy = false;
    if (existingById) {
      isCopy = true;
      id = allocateId();
    } else if (!id || usedIds.has(id)) {
      id = allocateId();
    } else {
      usedIds.add(id);
    }
    const nowRecord = now;
    const baseName = (candidate.name || "").trim() || getTargetLabel(targetType, targetId) || "导入配装";
    const record: BuildRecord = {
      id,
      name: isCopy ? `${baseName} (${libraryText("library.importCopySuffix", BUILD_IMPORT_COPY_SUFFIX)})` : baseName,
      targetKey,
      targetType,
      targetId,
      modeIndex,
      code,
      schemaVersion: LIBRARY_SCHEMA_VERSION,
      createdAt: Number.isFinite(candidate.createdAt) ? Number(candidate.createdAt) : nowRecord,
      updatedAt: nowRecord,
    };
    if (candidate.settings) record.settings = cloneDeep(candidate.settings);
    if (Array.isArray(candidate.tags)) {
      const tags = candidate.tags
        .filter(tag => typeof tag === "string" && tag.trim())
        .map(tag => tag.trim().slice(0, 50))
        .slice(0, 50);
      if (tags.length) record.tags = tags;
    }
    if (typeof candidate.favorite === "boolean") record.favorite = candidate.favorite;
    if (isCopy) copied.push(record);
    else added.push(record);
    contentKeys.add(contentKey);
    byId.set(id, record);
    if (validation.warnings?.length) warnings.push(...validation.warnings.map(message => `#${index + 1} ${message}`));
  }
  return { added, copied, skipped, invalid, warnings };
}

/**
 * 导入 JSON 文本/对象：文件级校验 → 逐条 code 校验与去重 → 一次性写入新增/副本。
 * 失败或文件损坏时不会写入任何记录；已有记录永不覆盖。
 */
export async function importBuildsFromJson(input: string | BuildExportFile | unknown): Promise<BuildImportResult> {
  const parsed = parseBuildsExport(input);
  const fail = (error?: string): BuildImportResult => ({
    ok: false,
    error,
    added: 0,
    copied: 0,
    skipped: 0,
    invalid: parsed.invalid.length,
    invalidItems: parsed.invalid.slice(),
    skippedItems: [],
    warnings: parsed.warnings.slice(),
  });
  if (!parsed.ok) return fail(parsed.error);
  try {
    await ensureLibraryReady();
  } catch (error) {
    return fail(`打开配装库失败：${errorText(error)}`);
  }
  let existing: BuildRecord[];
  try {
    existing = await listBuilds();
  } catch (error) {
    return fail(`读取配装库失败：${errorText(error)}`);
  }
  const plan = planBuildsImport(existing, parsed.builds, { now: Date.now() });
  const invalidItems = [...parsed.invalid, ...plan.invalid];
  const warnings = [...parsed.warnings, ...plan.warnings];
  const toWrite = [...plan.added, ...plan.copied];
  try {
    if (toWrite.length) await buildTable().bulkPut(toWrite);
  } catch (error) {
    return {
      ok: false,
      error: `写入配装库失败：${errorText(error)}`,
      added: 0,
      copied: 0,
      skipped: 0,
      invalid: invalidItems.length,
      invalidItems,
      skippedItems: plan.skipped,
      warnings,
    };
  }
  return {
    ok: true,
    added: plan.added.length,
    copied: plan.copied.length,
    skipped: plan.skipped.length,
    invalid: invalidItems.length,
    invalidItems,
    skippedItems: plan.skipped,
    warnings,
  };
}

export async function listRivens() {
  await ensureLibraryReady();
  return rivenTable().orderBy("updatedAt").reverse().toArray();
}

export async function getRiven(id: string) {
  if (!id) return null;
  await ensureLibraryReady();
  return (await rivenTable().get(id)) || null;
}

export async function createRiven(input: { weaponName: string; qrCode: string; notes?: string }) {
  await ensureLibraryReady();
  const now = Date.now();
  const record: RivenRecord = {
    id: makeLibraryId("r"),
    weaponName: input.weaponName,
    qrCode: input.qrCode,
    notes: input.notes,
    schemaVersion: LIBRARY_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    lastUsedAt: now,
  };
  await rivenTable().put(record);
  return record;
}

export async function updateRiven(id: string, patch: Partial<Pick<RivenRecord, "weaponName" | "qrCode" | "notes" | "favorite" | "tags" | "lastUsedAt">>) {
  await ensureLibraryReady();
  const old = await getRiven(id);
  if (!old) throw new Error("Riven not found");
  const next: RivenRecord = {
    ...old,
    ...patch,
    schemaVersion: LIBRARY_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };
  // 旧版本曾保存过可编辑名称，现在名称统一由 RivenMod.fullLocName 生成。
  delete (next as any).name;
  await rivenTable().put(next);
  return next;
}

/** 从配装/分析器保存紫卡：指定记录时更新原记录，否则同一张紫卡（相同二维码）重复保存时更新原记录 */
export async function saveRivenToLibrary(input: { id?: string; weaponName: string; qrCode: string }) {
  await ensureLibraryReady();
  if (input.id) {
    const existingById = await rivenTable().get(input.id);
    if (existingById) {
      const record = await updateRiven(existingById.id, {
        weaponName: input.weaponName,
        qrCode: input.qrCode,
        lastUsedAt: Date.now(),
      });
      return { record, created: false };
    }
  }
  const existing = await rivenTable()
    .filter(record => record.qrCode === input.qrCode)
    .first();
  if (existing) {
    const record = await updateRiven(existing.id, {
      weaponName: input.weaponName,
      qrCode: input.qrCode,
      lastUsedAt: Date.now(),
    });
    return { record, created: false };
  }
  const record = await createRiven(input);
  return { record, created: true };
}

export async function deleteRiven(id: string) {
  await ensureLibraryReady();
  await rivenTable().delete(id);
}
