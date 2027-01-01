import { camelCase } from "lodash-es";
import { IncarnonDatabase } from "./incarnon";
import { MainTag } from "./weapon";
import type { Weapon } from "./weapon";

export type WeaponTabKind = "primary" | "secondary" | "melee" | "archwing" | "companion";

export interface WeaponGroup {
  id: string;
  labelKey: string;
  weapons: Weapon[];
}

const TAB_TAGS: Record<Exclude<WeaponTabKind, "companion">, MainTag[]> = {
  primary: [MainTag.Rifle, MainTag.Shotgun],
  secondary: [MainTag.Secondary, MainTag.Kitgun],
  melee: [MainTag.Melee, MainTag.Zaw],
  archwing: [MainTag["Arch-Gun"], MainTag["Arch-Melee"]],
};

/** 近战分类顺序参考 WARFRAME Wiki 的近战武器类型；同一种类型只出现一次。 */
const MELEE_TYPE_TAGS = [
  "Sword",
  "Dual Swords",
  "Sword and Shield",
  "Dagger",
  "Dual Daggers",
  "Nikana",
  "Two-Handed Nikana",
  "Dual Nikanas",
  "Rapier",
  "Polearm",
  "Staff",
  "Hammer",
  "Heavy Blade",
  "Scythe",
  "Heavy Scythe",
  "Machete",
  "Fist",
  "Sparring",
  "Claws",
  "Whip",
  "Blade and Whip",
  "Tonfa",
  "Glaive",
  "Gunblade",
  "Nunchaku",
  "Warfan",
  "Assault Saw",
  "Bayonet",
] as const;

/** 能识别为爆炸/范围攻击的模式名（没有 falloff 的少数模式也能覆盖）。 */
const EXPLOSIVE_MODE_NAME = /explosion|radial|aoe|detonation|blast|cloud|bomb|grenade|rocket|cluster|spore|hive|bubble|singularity|pulse|mine/i;
/** 数据中按 (Primary)/(Secondary) 拆出的组件枪条目属于组合武器，不应混入普通主/副武器列表。 */
const KITGUN_CHAMBER_NAMES = new Set(["Catchmoon", "Gaze", "Rattleguts", "Sporelacer", "Tombfinger", "Vermisplicer"]);
const KITGUN_CHAMBER_SUFFIX = /^(.*) \((Primary|Secondary)\)$/;
/** 仅保留在数据中用于能力/旧入口，不作为选择器武器条目展示。 */
const HIDDEN_SELECTOR_WEAPON_NAMES = new Set(["Landslide"]);

function isKitgunChamberEntry(weapon: Weapon): boolean {
  const matched = KITGUN_CHAMBER_SUFFIX.exec(weapon.name);
  return !!matched && KITGUN_CHAMBER_NAMES.has(matched[1]);
}

function isExplosiveMode(mode: { name?: string; falloff?: number[] } | null | undefined) {
  if (!mode) return false;
  if (Array.isArray(mode.falloff) && mode.falloff[0] === 0) return true;
  return EXPLOSIVE_MODE_NAME.test(mode.name || "");
}

/** 是否拥有灵化形态（含变体，例如 Braton 的 Prime/Vandal 灵化）。 */
export function isIncarnonWeapon(weapon: Weapon): boolean {
  const family = weapon.variants?.length ? weapon.variants : [weapon];
  return family.some(item => IncarnonDatabase.has(item.name));
}

/** 是否拥有爆炸/径向攻击模式（含变体，例如 Acceltra Prime 的火箭爆炸）。 */
export function isExplosiveWeapon(weapon: Weapon): boolean {
  const family = weapon.variants?.length ? weapon.variants : [weapon];
  return family.some(item => item.tags.has("Launcher") || (item.modes || []).some(mode => isExplosiveMode(mode as any)));
}

function meleeTypeTag(weapon: Weapon): string | null {
  return MELEE_TYPE_TAGS.find(tag => weapon.tags.has(tag)) || null;
}

/**
 * 将武器按类型分组。分类优先级：灵化 > 显赫 > 爆炸类 > 基础类型。
 * 每件武器只会进入一个分组；普通武器页签不会包含同伴武器。
 */
export function groupWeaponsByType(kind: WeaponTabKind, weapons: Weapon[]): WeaponGroup[] {
  const makeGroup = (id: string, labelKey: string): WeaponGroup => ({ id, labelKey, weapons: [] });
  let groups: WeaponGroup[];
  if (kind === "primary") {
    groups = [
      makeGroup("incarnon", "weaponselector.groups.incarnon"),
      makeGroup("exalted", "tags.exalted"),
      makeGroup("explosive", "weaponselector.groups.explosive"),
      makeGroup("rifle", "tags.rifle"),
      makeGroup("shotgun", "tags.shotgun"),
    ];
  } else if (kind === "secondary") {
    groups = [
      makeGroup("incarnon", "weaponselector.groups.incarnon"),
      makeGroup("exalted", "tags.exalted"),
      makeGroup("explosive", "weaponselector.groups.explosive"),
      makeGroup("pistol", "tags.pistol"),
    ];
  } else if (kind === "melee") {
    groups = [
      makeGroup("incarnon", "weaponselector.groups.incarnon"),
      makeGroup("exalted", "tags.exalted"),
      ...MELEE_TYPE_TAGS.map(tag => makeGroup(camelCase(tag), `tags.${camelCase(tag)}`)),
      makeGroup("other", "weaponselector.groups.other"),
    ];
  } else if (kind === "companion") {
    groups = [makeGroup("claws", "weaponselector.groups.claws"), makeGroup("other", "weaponselector.groups.other")];
  } else {
    groups = [makeGroup("exalted", "tags.exalted"), makeGroup("archGun", "tags.archGun"), makeGroup("archMelee", "tags.archMelee")];
  }

  const byId = new Map(groups.map(group => [group.id, group]));
  for (const weapon of weapons) {
    let id = "";
    if (kind === "primary") {
      id = isIncarnonWeapon(weapon)
        ? "incarnon"
        : weapon.isExalted || weapon.isVirtual
          ? "exalted"
          : isExplosiveWeapon(weapon)
            ? "explosive"
            : weapon.mod === MainTag.Shotgun
              ? "shotgun"
              : "rifle";
    } else if (kind === "secondary") {
      id = isIncarnonWeapon(weapon) ? "incarnon" : weapon.isExalted || weapon.isVirtual ? "exalted" : isExplosiveWeapon(weapon) ? "explosive" : "pistol";
    } else if (kind === "melee") {
      const typeTag = meleeTypeTag(weapon);
      id = isIncarnonWeapon(weapon) ? "incarnon" : weapon.isExalted || weapon.isVirtual ? "exalted" : typeTag ? camelCase(typeTag) : "other";
    } else if (kind === "companion") {
      id = weapon.isBeastClaw ? "claws" : "other";
    } else {
      id = weapon.isExalted || weapon.isVirtual ? "exalted" : weapon.mod === MainTag["Arch-Melee"] ? "archMelee" : "archGun";
    }
    (byId.get(id) || groups[0]).weapons.push(weapon);
  }
  return groups.filter(group => group.weapons.length > 0);
}

/**
 * 某一页签使用的武器列表。
 * 同伴武器只在同伴页签出现；普通页签使用基础武器（变体在弹窗中选择），避免同一武器重复出现。
 */
export function getWeaponTabWeapons(kind: WeaponTabKind, protos: Weapon[]): Weapon[] {
  if (kind === "companion") return protos.filter(weapon => weapon.isCompanionWeapon && weapon.modes);
  return protos.filter(weapon => {
    if (!weapon.modes || weapon.isCompanionWeapon || isKitgunChamberEntry(weapon) || HIDDEN_SELECTOR_WEAPON_NAMES.has(weapon.name)) return false;
    return TAB_TAGS[kind].some(tag => weapon.tags.has(MainTag[tag]));
  });
}
