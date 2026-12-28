import Dexie from "dexie";

const db = new Dexie("riven-mirror-db");
db.version(1).stores({
  version: `id, type, hash, date`,
  release: `id, msg, date`,
  weapons: `name, data, *tags`,
  mods: `name, data, *tags`,
  locale: `name, data`,
});
db.version(2).stores({
  version: `id, type, hash, date`,
  release: `id, msg, date`,
  weapons: `name, data, *tags`,
  mods: `name, data, *tags`,
  locale: `name, data`,
  builds: `id, targetKey, targetType, updatedAt, createdAt, name, [targetKey+updatedAt]`,
  rivens: `id, weaponName, updatedAt, createdAt, name`,
  meta: `key`,
});
db.version(3).stores({
  version: `id, type, hash, date`,
  release: `id, msg, date`,
  weapons: `name, data, *tags`,
  mods: `name, data, *tags`,
  locale: `name, data`,
  builds: `id, targetKey, targetType, updatedAt, createdAt, name, [targetKey+updatedAt]`,
  rivens: `id, weaponName, updatedAt, createdAt`,
  meta: `key`,
});

export default db;
