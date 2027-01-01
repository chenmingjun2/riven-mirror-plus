import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildManifest, getWeaponsDataHash, MANIFEST_FILE, MANIFEST_FORMAT, MANIFEST_VERSION, readManifest, writeManifest } from "../../data/src/manifest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIST_DIR = path.join(ROOT, "data/dist");
const MANIFEST_PATH = path.join(DIST_DIR, MANIFEST_FILE);

const readDistJson = (name: string) => JSON.parse(fs.readFileSync(path.join(DIST_DIR, name), "utf-8"));
const readManifestJson = () => JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
const sha256 = (content: Buffer | string) => createHash("sha256").update(content).digest("hex");

describe("data manifest", () => {
  test("manifest 已生成且 schema 完整", async () => {
    expect(fs.existsSync(MANIFEST_PATH)).toBe(true);
    const manifest = await readManifest(DIST_DIR);
    expect(manifest).toBeTruthy();
    expect(manifest.format).toBe(MANIFEST_FORMAT);
    expect(manifest.version).toBe(MANIFEST_VERSION);
    expect(Number.isNaN(Date.parse(manifest.generatedAt))).toBe(false);
    expect(manifest.integrity).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.dataVersion).toMatch(/^[a-f0-9]{12}$/);
    expect(manifest.dataVersion).toBe(manifest.integrity.slice(0, 12));
    expect(manifest.fileCount).toBe(Object.keys(manifest.files).length);
    expect(manifest.counts.weapons).toBeGreaterThan(0);
    expect(manifest.counts.mods).toBeGreaterThan(0);
    expect(manifest.counts.arcanes).toBeGreaterThan(0);
    expect(manifest.counts.incarnon).toBeGreaterThan(0);
    expect(Array.isArray(manifest.sources)).toBe(true);
    for (const source of manifest.sources) {
      expect(source.id).toBeTruthy();
      expect(source.label.en).toBeTruthy();
      expect(source.label.zh).toBeTruthy();
    }
    expect(Array.isArray(manifest.warnings)).toBe(true);
    expect(getWeaponsDataHash(manifest)).toBe(manifest.files["weapons.data"].sha256);
  });

  test("manifest 覆盖关键 dist 文件且不自包含", () => {
    const manifest = readManifestJson();
    for (const name of [
      "weapons.data",
      "weapons.json",
      "mods.json",
      "mods-extra.json",
      "mods-exilus.json",
      "mods-compat.json",
      "mods-incompatible.json",
      "mods-compat-tags.json",
      "mods-sets.json",
      "mods-stances.json",
      "warframes.json",
      "arcanes.json",
      "incarnon.json",
      "disposition.json",
    ]) {
      expect(manifest.files[name]).toBeTruthy();
    }
    // manifest 不把自身或本地忽略的派生产物纳入 hash/计数
    expect(manifest.files[MANIFEST_FILE]).toBeUndefined();
    expect(manifest.files["weapons.min.json"]).toBeUndefined();
    expect(manifest.files["weapons.unpatch.json"]).toBeUndefined();
    expect(manifest.fileCount).toBe(Object.keys(manifest.files).length);
    expect(Object.keys(manifest.files)).toEqual([...Object.keys(manifest.files)].sort());
  });

  test("每个文件的 sha256/bytes 与 dist 实际内容一致", () => {
    const manifest = readManifestJson();
    for (const [name, entry] of Object.entries(manifest.files) as [string, { sha256: string; bytes: number }][]) {
      const content = fs.readFileSync(path.join(DIST_DIR, name));
      expect(entry.sha256).toBe(sha256(content));
      expect(entry.bytes).toBe(content.byteLength);
    }
    // 独立核对武器二进制文件的 hash（缓存键依赖该值）
    const weaponsData = fs.readFileSync(path.join(DIST_DIR, "weapons.data"));
    expect(manifest.files["weapons.data"].sha256).toBe(sha256(weaponsData));
  });

  test("记录数与 dist 内容一致", () => {
    const manifest = readManifestJson();
    const weapons = readDistJson("weapons.json");
    const warframes = readDistJson("warframes.json");
    expect(manifest.counts.weapons).toBe(weapons.length);
    expect(manifest.counts.weaponVariants).toBe(weapons.reduce((sum: number, weapon: any) => sum + (weapon.variants?.length || 0), 0));
    expect(manifest.counts.warframes).toBe(warframes.warframes.length);
    expect(manifest.counts.archwings).toBe(warframes.archwings.length);
    expect(manifest.counts.necramechs).toBe(warframes.necramechs.length);
    expect(manifest.counts.mods).toBe(readDistJson("mods.json").length);
    expect(manifest.counts.modsExtra).toBe(readDistJson("mods-extra.json").length);
    expect(manifest.counts.arcanes).toBe(readDistJson("arcanes.json").length);
    expect(manifest.counts.incarnon).toBe(readDistJson("incarnon.json").length);
    expect(manifest.counts.companions).toBe(readDistJson("companions.json").length);
    expect(manifest.counts.rivenAdvanced).toBe(readDistJson("riven-advanced.json").length);
    expect(manifest.counts.disposition).toBe(readDistJson("disposition.json").length);
  });

  test("重复生成结果一致且 generatedAt 保持稳定", async () => {
    const current = await readManifest(DIST_DIR);
    const rebuilt = await buildManifest({ distDir: DIST_DIR });
    const rebuiltAgain = await buildManifest({ distDir: DIST_DIR });
    expect(rebuilt).toEqual(current);
    expect(rebuiltAgain).toEqual(current);
  });

  test("写入幂等；内容变化才更新 generatedAt，warnings 可传入/保留/清空", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "riven-manifest-"));
    try {
      fs.cpSync(DIST_DIR, tmpDir, { recursive: true });
      // 固定一个旧时间，验证内容未变时沿用旧 generatedAt（幂等、可重复）
      const seeded = readManifestJson();
      seeded.generatedAt = "2000-01-01T00:00:00.000Z";
      fs.writeFileSync(path.join(tmpDir, MANIFEST_FILE), `${JSON.stringify(seeded, null, 2)}\n`, "utf-8");

      const preserved = await buildManifest({ distDir: tmpDir });
      expect(preserved.generatedAt).toBe("2000-01-01T00:00:00.000Z");
      expect(preserved.integrity).toBe(seeded.integrity);

      // 数据文件变化：hash/integrity 更新，generatedAt 不再沿用旧值
      fs.appendFileSync(path.join(tmpDir, "arcanes.json"), "\n");
      const changed = await buildManifest({ distDir: tmpDir });
      expect(changed.integrity).not.toBe(seeded.integrity);
      expect(changed.files["arcanes.json"].sha256).not.toBe(seeded.files["arcanes.json"].sha256);
      expect(changed.generatedAt).not.toBe("2000-01-01T00:00:00.000Z");
      expect(Number.isNaN(Date.parse(changed.generatedAt))).toBe(false);

      // writeManifest 连续执行应字节级幂等
      const first = await writeManifest({ distDir: tmpDir, warnings: ["test warning"] });
      const rawFirst = fs.readFileSync(path.join(tmpDir, MANIFEST_FILE), "utf-8");
      const second = await writeManifest({ distDir: tmpDir, warnings: ["test warning"] });
      const rawSecond = fs.readFileSync(path.join(tmpDir, MANIFEST_FILE), "utf-8");
      expect(rawSecond).toBe(rawFirst);
      expect(second.generatedAt).toBe(first.generatedAt);
      expect(second.warnings).toEqual(["test warning"]);

      // 不传 warnings 时保留已有构建警告；传空数组时清空
      expect((await buildManifest({ distDir: tmpDir })).warnings).toEqual(["test warning"]);
      expect((await writeManifest({ distDir: tmpDir, warnings: [] })).warnings).toEqual([]);

      // manifest 自身始终不参与 hash 与计数，重新写入不会自我扰动
      const finalManifest = await readManifest(tmpDir);
      expect(finalManifest.files[MANIFEST_FILE]).toBeUndefined();
      expect(finalManifest.fileCount).toBe(seeded.fileCount);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
