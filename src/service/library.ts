import db from "@/data";
import { i18n } from "@/i18n";
import { Amp, Kitgun, WarframeDataBase, Weapon, WeaponDatabase, Zaw } from "@/warframe/codex";
import { CompanionDataBase } from "@/warframe/companionbuild";
import { Moa } from "@/warframe/codex/moa";
import { RivenMod } from "@/warframe/rivenmod";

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
  const existing = await rivenTable().filter(record => record.qrCode === input.qrCode).first();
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
