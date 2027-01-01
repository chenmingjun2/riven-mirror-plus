import { describe, expect, test } from "bun:test";
import { encode } from "base64-arraybuffer";
import fs from "node:fs";
import path from "node:path";
import protobuf from "protobufjs";
import { loadRuntime } from "../helpers/load-codex";

const runtime = (await loadRuntime()) as any;
const {
  getWeaponDataCacheKey,
  getWeaponDataHash,
  getWeaponDataManifest,
  loadWeaponData,
  LEGACY_WEAPON_DATA_CACHE_KEY,
  WEAPON_DATA_CACHE_PREFIX,
  WEAPON_DATA_MANIFEST_FORMAT,
} = runtime;

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const CACHE_KEY_A = `weapons.data:${HASH_A}`;
const manifestWithHash = (hash: string) => ({ files: { "weapons.data": { sha256: hash } } });
const b64 = (bytes: number[]) => encode(new Uint8Array(bytes).buffer);
const offline = async () => {
  throw new Error("offline in test");
};
const online = (bytes: number[]) => async () => ({ data: new Uint8Array(bytes).buffer });
const fakeDecode = (calls?: Uint8Array[]) => (bytes: Uint8Array) => {
  calls?.push(bytes);
  if (bytes[0] === 9) throw new Error("bad payload");
  if (bytes[0] === 0) return [] as any;
  return [{ name: `Weapon-${bytes[0]}` }] as any;
};
const createStorage = () => {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    key: (index: number) => [...map.keys()][index] ?? null,
  };
};

describe("weapons.data 按 hash 缓存", () => {
  test("真实 manifest 提供 weapons.data hash，缓存键包含该 hash", () => {
    const manifest = getWeaponDataManifest();
    const rawManifest = JSON.parse(fs.readFileSync(path.resolve("data/dist/manifest.json"), "utf-8"));
    expect(manifest).toBeTruthy();
    expect(manifest.format).toBe(WEAPON_DATA_MANIFEST_FORMAT);
    const hash = getWeaponDataHash(manifest);
    expect(hash).toBe(rawManifest.files["weapons.data"].sha256);
    expect(getWeaponDataCacheKey(hash)).toBe(`${WEAPON_DATA_CACHE_PREFIX}${hash}`);
    expect(getWeaponDataCacheKey(hash)).toBe(CACHE_KEY_A.replace(HASH_A, hash));
    expect(WEAPON_DATA_CACHE_PREFIX).toBe("weapons.data:");
    expect(LEGACY_WEAPON_DATA_CACHE_KEY).toBe("weapons.data");
  });

  test("网络成功：写入 weapons.data:<hash>，同时清理旧固定键", async () => {
    const storage = createStorage();
    storage.setItem(LEGACY_WEAPON_DATA_CACHE_KEY, b64([7]));
    const result = await loadWeaponData({
      manifest: manifestWithHash(HASH_A),
      storage,
      get: online([2]),
      decode: fakeDecode(),
      assetUrl: "test://weapons.data",
    });
    expect(result.source).toBe("network");
    expect(result.dataHash).toBe(HASH_A);
    expect(result.cacheKey).toBe(CACHE_KEY_A);
    expect(result.cacheKey).toContain(HASH_A);
    expect(result.cache).toBe("miss");
    expect(result.weapons).toEqual([{ name: "Weapon-2" }]);
    expect(storage.map.get(CACHE_KEY_A)).toBe(b64([2]));
    expect(storage.map.has(LEGACY_WEAPON_DATA_CACHE_KEY)).toBe(false);
    expect(result.diagnostics.some(message => message.startsWith("legacy-cache-removed"))).toBe(true);
  });

  test("网络失败且 hash 匹配：使用当前 hash 键下的缓存", async () => {
    const storage = createStorage();
    storage.setItem(CACHE_KEY_A, b64([1]));
    storage.setItem(LEGACY_WEAPON_DATA_CACHE_KEY, b64([7]));
    const result = await loadWeaponData({
      manifest: manifestWithHash(HASH_A),
      storage,
      get: offline,
      decode: fakeDecode(),
      assetUrl: "test://weapons.data",
    });
    expect(result.source).toBe("cache");
    expect(result.cache).toBe("hit");
    expect(result.weapons).toEqual([{ name: "Weapon-1" }]);
    expect(result.diagnostics.some(message => message.startsWith("cache-fallback"))).toBe(true);
    // 旧固定键内容（7）没有被读取，且已被清理
    expect(storage.map.has(CACHE_KEY_A)).toBe(true);
    expect(storage.map.has(LEGACY_WEAPON_DATA_CACHE_KEY)).toBe(false);
  });

  test("hash 不匹配：网络失败时不复用旧 hash 缓存或旧固定键，清理过期 hash 缓存并抛出带当前 hash 的可诊断错误", async () => {
    const storage = createStorage();
    storage.setItem(`weapons.data:${HASH_B}`, b64([1]));
    storage.setItem(LEGACY_WEAPON_DATA_CACHE_KEY, b64([7]));
    const decoded: Uint8Array[] = [];
    await expect(
      loadWeaponData({
        manifest: manifestWithHash(HASH_A),
        storage,
        get: offline,
        decode: fakeDecode(decoded),
        assetUrl: "test://weapons.data",
      })
    ).rejects.toThrow(HASH_A);
    expect(decoded).toHaveLength(0);
    // 不匹配的缓存不会被读取；旧 hash 缓存与固定键都会被清理并记录诊断
    expect(storage.map.has(`weapons.data:${HASH_B}`)).toBe(false);
    expect(storage.map.has(LEGACY_WEAPON_DATA_CACHE_KEY)).toBe(false);
    expect(storage.map.has(CACHE_KEY_A)).toBe(false);
    expect(storage.map.size).toBe(0);
  });

  test("当前 hash 缓存损坏且网络失败：删除损坏缓存并报错，不回退旧固定键", async () => {
    const storage = createStorage();
    storage.setItem(CACHE_KEY_A, b64([9])); // 可 base64 解码，但业务解码失败
    storage.setItem(LEGACY_WEAPON_DATA_CACHE_KEY, b64([1]));
    const decoded: Uint8Array[] = [];
    let error: Error | null = null;
    try {
      await loadWeaponData({
        manifest: manifestWithHash(HASH_A),
        storage,
        get: offline,
        decode: fakeDecode(decoded),
        assetUrl: "test://weapons.data",
      });
    } catch (e) {
      error = e as Error;
    }
    expect(error).toBeTruthy();
    expect(error!.message).toContain(HASH_A);
    expect(error!.message).toContain("cache-corrupt");
    expect(error!.message).toContain("network-failed");
    expect(decoded).toHaveLength(1);
    expect(decoded[0][0]).toBe(9);
    expect(storage.map.has(CACHE_KEY_A)).toBe(false);
    expect(storage.map.has(LEGACY_WEAPON_DATA_CACHE_KEY)).toBe(false);
  });

  test("当前 hash 缓存解码为空武器列表时也视为损坏并报错", async () => {
    const storage = createStorage();
    storage.setItem(CACHE_KEY_A, b64([0]));
    storage.setItem(LEGACY_WEAPON_DATA_CACHE_KEY, b64([1]));
    let error: Error | null = null;
    try {
      await loadWeaponData({
        manifest: manifestWithHash(HASH_A),
        storage,
        get: offline,
        decode: fakeDecode(),
        assetUrl: "test://weapons.data",
      });
    } catch (e) {
      error = e as Error;
    }
    expect(error).toBeTruthy();
    expect(error!.message).toContain("cache-corrupt");
    expect(error!.message).toContain(HASH_A);
    expect(storage.map.has(CACHE_KEY_A)).toBe(false);
    expect(storage.map.has(LEGACY_WEAPON_DATA_CACHE_KEY)).toBe(false);
  });

  test("网络加载后写入当前 hash 键，同时清理旧 hash 缓存", async () => {
    const storage = createStorage();
    storage.setItem(`weapons.data:${HASH_B}`, b64([5]));
    storage.setItem("other.app.key", "keep");
    const result = await loadWeaponData({
      manifest: manifestWithHash(HASH_A),
      storage,
      get: online([2]),
      decode: fakeDecode(),
      assetUrl: "test://weapons.data",
    });
    expect(result.cacheKey).toBe(CACHE_KEY_A);
    expect(storage.map.get(CACHE_KEY_A)).toBe(b64([2]));
    expect(storage.map.has(`weapons.data:${HASH_B}`)).toBe(false);
    expect(storage.map.get("other.app.key")).toBe("keep"); // 不碰其它应用的 key
    expect(result.diagnostics.some(message => message.startsWith("stale-cache-removed"))).toBe(true);
  });

  test("网络响应无法解码时保留匹配缓存并回退使用，不覆盖有效缓存", async () => {
    const storage = createStorage();
    storage.setItem(CACHE_KEY_A, b64([1]));
    const decoded: Uint8Array[] = [];
    const result = await loadWeaponData({
      manifest: manifestWithHash(HASH_A),
      storage,
      get: online([9]),
      decode: fakeDecode(decoded),
      assetUrl: "test://weapons.data",
    });
    expect(result.source).toBe("cache");
    expect(result.weapons).toEqual([{ name: "Weapon-1" }]);
    expect(storage.map.get(CACHE_KEY_A)).toBe(b64([1]));
    expect(decoded.map(bytes => bytes[0])).toEqual([9, 1]);
    expect(result.diagnostics.some(message => message.startsWith("network-failed"))).toBe(true);
  });

  test("manifest 缺少 weapons.data hash：不使用缓存也不写缓存，旧固定键被清理", async () => {
    const storage = createStorage();
    storage.setItem(LEGACY_WEAPON_DATA_CACHE_KEY, b64([7]));
    storage.setItem(`weapons.data:${HASH_B}`, b64([1]));
    const result = await loadWeaponData({
      manifest: { files: {} },
      storage,
      get: online([2]),
      decode: fakeDecode(),
      assetUrl: "test://weapons.data",
    });
    expect(result.source).toBe("network");
    expect(result.dataHash).toBeNull();
    expect(result.cacheKey).toBeNull();
    expect(result.cache).toBe("skipped");
    expect(result.diagnostics.some(message => message.startsWith("manifest-missing-hash"))).toBe(true);
    expect(storage.map.has(LEGACY_WEAPON_DATA_CACHE_KEY)).toBe(false);
    expect(storage.map.has(`weapons.data:${HASH_B}`)).toBe(true); // 其它 hash 的缓存不动
    expect([...storage.map.keys()]).toEqual([`weapons.data:${HASH_B}`]);
  });

  test("禁止缓存（storage=null）时仍可正常网络加载", async () => {
    const result = await loadWeaponData({
      manifest: manifestWithHash(HASH_A),
      storage: null,
      get: online([3]),
      decode: fakeDecode(),
      assetUrl: "test://weapons.data",
    });
    expect(result.source).toBe("network");
    expect(result.cache).toBe("skipped");
    expect(result.cacheKey).toBe(CACHE_KEY_A);
    expect(result.weapons).toEqual([{ name: "Weapon-3" }]);
  });

  test("真实 weapons.data 经 protobuf 解码后可写入缓存并离线复用（不联网）", async () => {
    // Bun 没有 Vite 的 .proto 插件，这里与 tests/helpers/load-codex.ts 一致，用 protobufjs 直接解码真实数据
    const protoRoot = await protobuf.load(path.resolve("data/src/proto/weapon.proto"));
    const ProtoWeapons = protoRoot.lookupType("Weapons");
    const decodeReal = (bytes: Uint8Array) => (ProtoWeapons.toObject(ProtoWeapons.decode(bytes)) as any).weapons as any[];
    const bytes = fs.readFileSync(path.resolve("data/dist/weapons.data"));
    const storage = createStorage();
    const result = await loadWeaponData({
      storage,
      get: async () => ({ data: new Uint8Array(bytes) }),
      decode: decodeReal,
      assetUrl: "test://weapons.data",
    });
    expect(result.source).toBe("network");
    expect(result.dataHash).toBe(getWeaponDataHash(getWeaponDataManifest()));
    expect(result.weapons.length).toBeGreaterThan(400);
    expect(result.weapons.some(weapon => weapon.name === "Braton")).toBe(true);
    expect(storage.map.get(result.cacheKey!)).toBeTruthy();
    // 写入的缓存可被下一次离线加载复用
    const offlineResult = await loadWeaponData({
      manifest: getWeaponDataManifest(),
      storage,
      get: offline,
      decode: decodeReal,
    });
    expect(offlineResult.source).toBe("cache");
    expect(offlineResult.weapons.length).toBe(result.weapons.length);
  });
});
