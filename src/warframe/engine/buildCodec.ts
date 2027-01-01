import { cloneDeep } from "lodash-es";
import { BuffList, Codex, FocusSchoolList, IncarnonDatabase, getArtifactMod, getModularArcane, getWeaponArcane } from "../codex";
import { base62, debase62 } from "../lib/base62";
import { RivenMod } from "../rivenmod";

/**
 * 配装分享码编解码器。
 *
 * 现有 `ModBuild.miniCode` setter / 各子类 setter 是分享码语义的权威实现：合法格式的往返结果
 * 必须保持不变。但 setter 对畸形输入并不安全（未知 MOD 带等级、裂罅槽缺少数据、空战甲码等会
 * 直接抛错，且可能在抛错前已经写入一半状态），也不会告诉调用方哪些 token 被忽略了。
 *
 * 这里在 setter 外层补一层：
 * 1. 纯解析/校验：长度、整体结构、槽位、裂罅段、BUFF、增强后缀；未知/不支持 token 收集为 warnings，
 *    只对会让 setter 抛错或明显越界的部分做最小清洗（未知槽位、缺裂罅的 01 槽、无效裂罅、等级越界等）。
 * 2. 在临时副本上调用原 setter；只有成功后才把状态提交回目标 build，失败时目标状态不变。
 * 3. 校验/解码异常统一转换成可读错误。
 *
 * 正常/旧版合法分享码不会触发清洗：`code === raw`，直接交给原 setter，行为与历史完全一致。
 */

export const MAX_BUILD_CODE_LENGTH = 2048;

const AMP_OWN_PREFIXES = ["f", "M", "Q", "A", "O", "P"];
const CONDITIONAL_POLICIES = ["untriggered", "configured", "assumed_max"];
/** 与 modbuild.ts 的 ProgenitorElementList 保持一致；此处独立声明避免 codec 依赖庞大的 modbuild 模块。 */
const PROGENITOR_ELEMENTS = ["Heat", "Cold", "Toxin", "Electricity", "Impact", "Magnetic", "Radiation"];
const BUFF_ID_SET = new Set(BuffList.map(item => item?.id).filter(Boolean));

/** 解码时保留身份引用、不整体搬运的字段。 */
const COMMIT_SKIP_KEYS = new Set([
  "weapon",
  "data",
  "attackBuild",
  "avaliableMods",
  "_trialCache",
  "_selectionBaseCache",
  "_gainCache",
  "_buildRevision",
  "_damageModel",
  "_target",
  "fastMode",
]);

/** 克隆影子配装时直接复用引用的只读/身份字段。 */
const SHADOW_REFERENCE_KEYS = new Set(["weapon", "data", "attackBuild", "avaliableMods"]);

export type BuildCodecKind = "gun" | "melee" | "warframe" | "companion" | "amp" | "kitgun" | "zaw";

export interface BuildCodeWarning {
  code: string;
  message: string;
  token?: string;
}

/**
 * 校验结果。注意项目 tsconfig 关闭了 strictNullChecks，这里用单一结果对象而不是可判别联合，
 * 避免 `if (!result.ok)` 在 strictNullChecks=false 下无法收窄类型。
 * - ok: true  → code / changed 有效
 * - ok: false → error 为可读错误
 */
export interface BuildCodeValidationResult {
  ok: boolean;
  /** 交给原 setter 的安全分享码；没有需要清洗的内容时与输入（trim 后）完全一致。 */
  code?: string;
  /** 是否对输入做了清洗（未知槽位/无效裂罅/等级越界/去掉不支持的 `~` 后缀等）。 */
  changed?: boolean;
  error?: string;
  warnings: BuildCodeWarning[];
}

/** 解码（应用）结果；成功时 code 为解码后的标准分享码，失败时 error 为可读错误。 */
export interface BuildCodeDecodeResult {
  ok: boolean;
  /** 解码完成后的标准分享码（原 getter 的结果），可用于地址栏/保存时固定旧链接。 */
  code?: string;
  error?: string;
  warnings: BuildCodeWarning[];
}

export interface DecodeBuildCodeOptions {
  /** 载入分享码前切换武器模式；越界会被限制到合法范围。 */
  modeIndex?: number;
}

interface CodecProfile {
  kind: BuildCodecKind;
  slotCount: 8 | 10;
  supportsEnhancedSuffix: boolean;
  supportsRiven: boolean;
  ampExtras: boolean;
  modularExtras: boolean;
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

function pushWarning(warnings: BuildCodeWarning[], code: string, message: string, token?: string) {
  const warning: BuildCodeWarning = { code, message };
  if (token !== undefined) warning.token = token;
  warnings.push(warning);
}

/** 根据配装对象推断类型（不依赖体积大且可能被压缩的 constructor.name）。 */
export function getBuildCodecKind(build: any): BuildCodecKind {
  if (!build || typeof build !== "object") return "gun";
  if (typeof build.setFocusSchool === "function") return "amp";
  if (typeof build.setSpecialArcane === "function") {
    const weapon = build.weapon;
    if (weapon?.isZaw || weapon?.tags?.has?.("Zaw")) return "zaw";
    return "kitgun";
  }
  if ("aura" in build) return "warframe";
  // 部分同伴（如 Carrier）没有 attackBuild 字段，用同伴专属配置字段与 data 兜底判断。
  if ("attackBuild" in build || "healthLinkRef" in build || "shieldLinkRef" in build || "armorLinkRef" in build) return "companion";
  if ("data" in build && !("weapon" in build)) return "companion";
  const weapon = build.weapon;
  if (weapon?.isMelee || weapon?.tags?.has?.("Melee")) return "melee";
  return "gun";
}

function resolveProfile(build: any): CodecProfile {
  const kind = getBuildCodecKind(build);
  const slotCount = kind === "warframe" || kind === "companion" ? 10 : 8;
  return {
    kind,
    slotCount,
    supportsEnhancedSuffix: slotCount === 8,
    supportsRiven: slotCount === 8,
    ampExtras: kind === "amp",
    modularExtras: kind === "kitgun" || kind === "zaw",
  };
}

function clampModeIndex(build: any, value: number) {
  const modes = build?.weapon?.modes;
  const max = Array.isArray(modes) && modes.length ? modes.length - 1 : 0;
  return Math.max(0, Math.min(max, Math.floor(value)));
}

/**
 * 纯语法/结构校验。不读写目标 build 的状态（只读取武器/槽位能力用于判断 token 是否适用）。
 */
export function validateBuildCode(build: any, code: unknown): BuildCodeValidationResult {
  const warnings: BuildCodeWarning[] = [];
  try {
    if (typeof code !== "string") return { ok: false, error: "分享码必须是文本", warnings };
    const raw = code.trim();
    if (!raw) return { ok: false, error: "分享码为空", warnings };
    if (raw.length > MAX_BUILD_CODE_LENGTH) {
      return { ok: false, error: `分享码过长（${raw.length} 个字符，最多允许 ${MAX_BUILD_CODE_LENGTH} 个）`, warnings };
    }
    if (!build || typeof build !== "object" || !("miniCode" in build) || typeof build.calcMods !== "function") {
      return { ok: false, error: "无法识别目标配装，不能载入分享码", warnings };
    }
    const profile = resolveProfile(build);
    const parsed = parseCode(build, profile, raw, warnings);
    if (!parsed.ok) return { ok: false, error: parsed.error, warnings };
    return { ok: true, code: parsed.code, changed: parsed.changed, warnings };
  } catch (error) {
    return { ok: false, error: `分享码校验异常：${toErrorMessage(error)}`, warnings };
  }
}

interface ParsedCodeResult {
  ok: boolean;
  code?: string;
  changed?: boolean;
  error?: string;
}

function parseCode(build: any, profile: CodecProfile, raw: string, warnings: BuildCodeWarning[]): ParsedCodeResult {
  const slotCount = profile.slotCount;
  let base = "";
  let extras: string[] = [];
  let hadSuffix = false;
  let baseWasImplicit = false;
  let changed = false;

  // 1. 拆出增强后缀（~ 之后）。amp / 组合武器允许 base 为空时直接以大写 token 开头。
  if (profile.supportsEnhancedSuffix) {
    const pieces = raw.split("~");
    hadSuffix = pieces.length > 1;
    const rest = pieces.slice();
    if (profile.ampExtras && rest.length && rest[0] && AMP_OWN_PREFIXES.includes(rest[0][0])) {
      base = "";
      extras = rest;
      baseWasImplicit = true;
      hadSuffix = true;
    } else if (profile.modularExtras && rest.length && rest[0].startsWith("X")) {
      base = "";
      extras = rest;
      baseWasImplicit = true;
      hadSuffix = true;
    } else {
      base = rest.shift() || "";
      extras = rest;
    }
  } else {
    const tilde = raw.indexOf("~");
    if (tilde >= 0) {
      base = raw.slice(0, tilde);
      hadSuffix = true;
      const ignored = raw.slice(tilde + 1);
      pushWarning(warnings, "unsupported-suffix", `该配装类型不支持增强后缀「~${ignored}」，已忽略后缀`, ignored);
      changed = true;
    } else {
      base = raw;
    }
  }

  // 2. 按原 setter 的方式切出 MOD 槽位（正则 `..(?:@.)?`，最多 slotCount 个）。
  const markerStart = base.startsWith("_") || base.startsWith("!");
  const slotTokens: string[] = [];
  let remainder = "";
  if (markerStart) {
    remainder = base;
  } else {
    let index = 0;
    while (slotTokens.length < slotCount) {
      // 合法槽位只会是 2 位 alnum + 可选 @base62 等级；用严格正则避免把空格/标点/垃圾数据当成槽位。
      const matched = /^[0-9A-Za-z]{2}(?:@[0-9A-Za-z])?/.exec(base.slice(index));
      if (!matched) break;
      slotTokens.push(matched[0]);
      index += matched[0].length;
    }
    remainder = base.slice(index);
  }

  // base 为空：允许只带后缀的旧链接（如 "~z4V"）；但没有后缀也没有槽位就是空码。
  if (!base && slotTokens.length === 0) {
    if (!extras.some(token => !!token)) return { ok: false, error: "分享码不包含可识别的配装数据" };
    const extraInfo = inspectExtras(build, profile, extras, warnings);
    if (!extraInfo.changed) return { ok: true, code: raw, changed: false };
    // 仅后缀链接：amp/组合武器可以不带 base；普通武器以 "~" 开头，重建时必须保留前导 "~"。
    return { ok: true, code: baseWasImplicit ? extraInfo.extras.join("~") : `~${extraInfo.extras.join("~")}`, changed: true };
  }
  if (!markerStart && slotTokens.length === 0) {
    // 原 setter 在这里 code.match(...) 为 null 后直接 .slice 抛 TypeError。
    return { ok: false, error: "分享码 MOD 段格式无效" };
  }

  if (!markerStart && slotTokens.length < slotCount) {
    // 正常旧链接一定补齐了全部空槽；槽位不足且还有残余数据说明链接被截断/格式错误。
    if (remainder) return { ok: false, error: "分享码 MOD 段格式无效" };
    pushWarning(warnings, "short-slots", `MOD 槽位不足 ${slotCount} 个，已按空槽补齐`, slotTokens.join(""));
    changed = true;
  }

  let buffMarker = "";
  let buffRaw = "";
  let riven = "";

  if (slotCount === 10) {
    // 战甲/同伴：没有裂罅段，槽位后全部是 BUFF 序列。
    if (markerStart) {
      buffMarker = base[0];
      buffRaw = base.slice(1);
    } else if (slotTokens.length === slotCount && remainder) {
      let buffIdx = remainder.indexOf("_");
      if (buffIdx < 0) buffIdx = remainder.indexOf("!");
      if (buffIdx >= 0) {
        if (buffIdx > 0) {
          // 战甲/同伴没有裂罅段，槽位与 BUFF 标记之间不应有数据；出现说明不是本类型分享码。
          return { ok: false, error: `分享码尾部存在无法识别的数据「${remainder.slice(0, buffIdx)}」` };
        }
        buffMarker = remainder[buffIdx];
        buffRaw = remainder.slice(buffIdx + 1);
      } else {
        // 与原 setter 一致：没有标记时整段都按 BUFF 序列解析。
        buffRaw = remainder;
      }
    }
  } else if (markerStart) {
    // 旧式纯 BUFF 链接（无 MOD 段）：setter 会自动补 16 个 0。
    // 混用 `!` 与 `_`（`!` 开头但后面出现 `_`）时原 setter 会把 `!...` 当裂罅数据，统一为 `_` 更安全。
    const underscore = base.indexOf("_");
    if (base[0] === "!" && underscore > 0) {
      buffMarker = "_";
      buffRaw = base.slice(1).replace(/[!_]/g, "_");
      changed = true;
    } else {
      buffMarker = base[0];
      buffRaw = base.slice(1);
    }
  } else if (slotTokens.length === slotCount && remainder) {
    // 8 槽位：槽位后依次是「裂罅 base64」与「BUFF 序列」；镜像 setter 的查找方式（先 `_` 后 `!`）。
    let buffIdx = remainder.indexOf("_");
    if (buffIdx < 0) buffIdx = remainder.indexOf("!");
    let rivenPart = "";
    if (buffIdx >= 0) {
      rivenPart = remainder.slice(0, buffIdx);
      buffMarker = remainder[buffIdx];
      buffRaw = remainder.slice(buffIdx + 1);
    } else {
      rivenPart = remainder;
    }
    if (rivenPart) {
      const checked = checkRivenSegment(rivenPart);
      if (checked.ok) riven = rivenPart;
      else {
        // 裂罅段无法解析时原 setter 会直接抛错或留下半初始化状态；这里作为失败输入处理，保持原配装不变。
        pushWarning(warnings, "invalid-riven", `裂罅数据无法解析：${checked.error}`, rivenPart.slice(0, 32));
        return { ok: false, error: `裂罅数据无法解析：${checked.error}` };
      }
    }
  }

  // 裂罅数据必须对应 01 槽位才有意义；否则载入后 getter 也不会保留它，按格式错误处理而不是静默丢失。
  if (riven && !slotTokens.some(token => token.slice(0, 2) === "01")) {
    pushWarning(warnings, "riven-without-slot", "裂罅数据缺少对应的 01 槽位", riven.slice(0, 32));
    return { ok: false, error: "裂罅数据缺少对应的 01 槽位" };
  }

  // 3. 校验/清洗槽位。
  const normalizedSlots: string[] = [];
  for (const token of slotTokens) {
    const key = token.slice(0, 2);
    const levelChar = token[2] === "@" ? token[3] : "";
    let next = token;
    if (key === "00") {
      if (levelChar) {
        pushWarning(warnings, "invalid-mod-level", `空 MOD 槽位带有等级标记「${token}」，已置空`, token);
        next = "00";
      }
    } else if (key === "01" && profile.supportsRiven) {
      if (!riven) {
        // 原 setter 会访问 this.riven.normalMod 抛 TypeError；按失败输入处理，不产生空配装。
        pushWarning(warnings, "missing-riven", "裂罅槽位「01」缺少有效的裂罅数据", token);
        return { ok: false, error: "裂罅槽位「01」缺少有效的裂罅数据" };
      }
    } else {
      const mod = Codex.getNormalMod(key);
      if (!mod) {
        pushWarning(warnings, "unknown-mod", `未知 MOD「${key}」，已置空该槽位`, token);
        next = "00";
      } else if (levelChar) {
        const level = debase62(levelChar);
        const maxLevel = Number(mod.maxLevel);
        if (Number.isFinite(maxLevel) && level > maxLevel) {
          const clamped = Math.max(0, Math.floor(maxLevel));
          next = clamped === maxLevel ? key : `${key}@${base62(clamped)}`;
          pushWarning(warnings, "invalid-mod-level", `MOD「${mod.id || key}」等级 ${level} 超出上限，已调整为 ${clamped}`, token);
        }
      }
    }
    if (next !== token) changed = true;
    normalizedSlots.push(next);
  }
  while (normalizedSlots.length < slotCount) normalizedSlots.push("00");

  // 4. BUFF 与增强后缀只做告警（原 setter 对未知项本身是安全忽略的）。
  inspectBuffSequence(buffRaw, warnings);
  const extraInfo = inspectExtras(build, profile, extras, warnings);
  if (extraInfo.changed) {
    extras = extraInfo.extras;
    changed = true;
  }

  // 5. 需要清洗时才重建分享码；合法格式保持原样，保证 setter 行为不变。
  if (!changed) return { ok: true, code: raw, changed: false };

  let sanitizedBase = normalizedSlots.join("");
  if (slotCount === 8) sanitizedBase += riven;
  if (buffMarker) sanitizedBase += buffMarker + buffRaw;
  else if (buffRaw) sanitizedBase += buffRaw;

  if (!profile.supportsEnhancedSuffix) return { ok: true, code: sanitizedBase, changed: true };
  if (baseWasImplicit) {
    return { ok: true, code: sanitizedBase ? [sanitizedBase, ...extras].join("~") : extras.join("~"), changed: true };
  }
  if (hadSuffix) return { ok: true, code: `${sanitizedBase}~${extras.join("~")}`, changed: true };
  return { ok: true, code: sanitizedBase, changed: true };
}

function checkRivenSegment(part: string): { ok: boolean; error?: string } {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(part) || part.length % 4 !== 0) return { ok: false, error: "不是有效的 Base64 数据" };
  const decoder = (globalThis as any).atob;
  if (typeof decoder !== "function") return { ok: false, error: "当前环境不支持 Base64 解码" };
  try {
    const decoded = String(decoder(part));
    if (!decoded.includes("|")) return { ok: false, error: "解码后缺少裂罅字段" };
    const riven = new RivenMod(part, true);
    if (!riven?.name || !Array.isArray(riven.properties) || riven.properties.length === 0) return { ok: false, error: "裂罅属性为空" };
    return { ok: true };
  } catch {
    return { ok: false, error: "裂罅内容格式无效（武器、词条或属性无法识别）" };
  }
}

function inspectBuffSequence(buffRaw: string, warnings: BuildCodeWarning[]) {
  if (!buffRaw) return;
  for (const entry of buffRaw.split(/[!_]/g)) {
    if (!entry) continue;
    const id = entry.split(":")[0];
    if (!id || !BUFF_ID_SET.has(id)) {
      pushWarning(warnings, "unknown-buff", `未知 BUFF「${id || entry}」，已忽略`, entry);
    }
  }
}

function inspectArcaneToken(token: string, label: string, warnings: BuildCodeWarning[]) {
  const [id, layerText] = token.split(":");
  if (!id || !BUFF_ID_SET.has(id)) {
    pushWarning(warnings, "unknown-arcane", `未知${label}「${id || token}」，已忽略`, token);
    return;
  }
  if (layerText != null && layerText !== "" && !/^\d+$/.test(layerText)) {
    pushWarning(warnings, "invalid-token", `${label}「${id}」的层数「${layerText}」无效，载入时按 0 层处理`, token);
  }
}

function inspectAmpToken(token: string, warnings: BuildCodeWarning[]) {
  const prefix = token[0];
  const value = token.slice(1);
  if (prefix === "f") {
    if (!FocusSchoolList.includes(value as any)) {
      pushWarning(warnings, "unknown-amp-token", `未知专精学派「${value || "（空）"}」，载入时将使用默认学派`, token);
    }
  } else if (prefix === "M") {
    const ids = value.split(",").filter(Boolean);
    if (ids.length > 5) pushWarning(warnings, "invalid-amp-token", "文物 MOD 超过 5 张，超出部分将被忽略", token);
    for (const id of ids.slice(0, 5)) {
      if (!getArtifactMod(id)) pushWarning(warnings, "unknown-amp-token", `未知文物 MOD「${id}」，已忽略`, token);
    }
  } else if (prefix === "Q") {
    inspectArcaneToken(value, "文物赋能", warnings);
  } else if (prefix === "A") {
    for (const part of value.split(",")) if (part) inspectArcaneToken(part, "增幅器赋能", warnings);
  } else if (prefix === "O") {
    for (const part of value.split(",")) if (part) inspectArcaneToken(part, "指挥赋能", warnings);
  } else if (prefix === "P") {
    if (!CONDITIONAL_POLICIES.includes(value)) {
      pushWarning(warnings, "unknown-amp-token", `未知条件效果策略「${value || "（空）"}」，载入时将使用默认策略`, token);
    }
  }
}

function inspectSpecialArcaneToken(profile: CodecProfile, token: string, warnings: BuildCodeWarning[]) {
  const id = token.slice(1);
  const data = getModularArcane(id);
  const expected = profile.kind === "zaw" ? "zaw" : "kitgun";
  if (!id || !data || data.weaponKind !== expected) {
    pushWarning(warnings, "unknown-special-arcane", `未知 ${expected === "zaw" ? "ZAW" : "组合枪"} 专属赋能「${id || token}」，已忽略`, token);
  }
}

function inspectWeaponArcaneToken(token: string, secondary: boolean, hasSecondarySlot: boolean, warnings: BuildCodeWarning[]) {
  if (secondary && !hasSecondarySlot) {
    pushWarning(warnings, "secondary-arcane-unsupported", `该武器不支持次要赋能，已忽略「${token}」`, token);
    return;
  }
  const [id, stackText] = token.slice(1).split(":");
  const data = getWeaponArcane(id);
  if (!data || (secondary && data.slot !== "secondary")) {
    pushWarning(warnings, "unknown-arcane", `未知${secondary ? "次要" : ""}赋能「${id || token}」，已忽略`, token);
    return;
  }
  if (stackText != null && stackText !== "" && !/^\d+$/.test(stackText)) {
    pushWarning(warnings, "invalid-token", `赋能「${id}」的层数「${stackText}」无效，载入时按 0 层处理`, token);
  }
}

function inspectModSlotToken(token: string, kind: "exilus" | "stance", warnings: BuildCodeWarning[]): string {
  const [key, levelText] = token.slice(1).split("@");
  const mod = key ? Codex.getNormalMod(key) : null;
  const valid = kind === "exilus" ? !!mod?.exilus : !!mod?.stance;
  if (!valid) {
    pushWarning(
      warnings,
      kind === "exilus" ? "unknown-exilus" : "unknown-stance",
      `${kind === "exilus" ? "Exilus" : "架势"} MOD「${key || "（空）"}」不存在或类型不符，已忽略`,
      token
    );
    return token;
  }
  if (levelText == null || levelText === "") return token;
  if (!/^[0-9A-Za-z]+$/.test(levelText)) {
    pushWarning(
      warnings,
      "invalid-mod-level",
      `${kind === "exilus" ? "Exilus" : "架势"} MOD「${mod.id || key}」的等级「${levelText}」无效，已按满级处理`,
      token
    );
    return `${token[0]}${key}`;
  }
  const level = debase62(levelText);
  const maxLevel = Number(mod.maxLevel) || 0;
  if (level > maxLevel) {
    pushWarning(
      warnings,
      "invalid-mod-level",
      `${kind === "exilus" ? "Exilus" : "架势"} MOD「${mod.id || key}」等级 ${level} 超出上限，已调整为 ${maxLevel}`,
      token
    );
    return `${token[0]}${key}`;
  }
  return token;
}

function inspectExtras(build: any, profile: CodecProfile, extras: string[], warnings: BuildCodeWarning[]) {
  if (!extras.length) return { extras, changed: false };
  let changed = false;
  const weapon = build?.weapon;
  const incarnonData = IncarnonDatabase.get(weapon?.name);
  const hasElementalBonus = typeof build?.useElementalBonus === "boolean";
  const hasSecondaryArcaneSlot = !!weapon?.arcaneSlots?.includes?.("secondary");
  const nextExtras: string[] = [];
  for (const token of extras) {
    if (!token) {
      nextExtras.push(token);
      continue;
    }
    const prefix = token[0];
    if (profile.ampExtras && AMP_OWN_PREFIXES.includes(prefix)) {
      inspectAmpToken(token, warnings);
      nextExtras.push(token);
      continue;
    }
    if (profile.modularExtras && prefix === "X") {
      inspectSpecialArcaneToken(profile, token, warnings);
      nextExtras.push(token);
      continue;
    }
    let next = token;
    switch (prefix) {
      case "a":
        inspectWeaponArcaneToken(token, false, hasSecondaryArcaneSlot, warnings);
        break;
      case "s":
        inspectWeaponArcaneToken(token, true, hasSecondaryArcaneSlot, warnings);
        break;
      case "x":
        next = inspectModSlotToken(token, "exilus", warnings);
        break;
      case "z":
        next = inspectModSlotToken(token, "stance", warnings);
        break;
      case "i": {
        if (!incarnonData) {
          pushWarning(warnings, "unsupported-token", `该武器不支持灵化，已忽略「${token}」`, token);
          break;
        }
        for (const part of token.slice(1).split("-")) {
          const matched = /^(\d+)\.(\d+)$/.exec(part);
          const tier = matched ? incarnonData.tiers.find(item => item.tier === Number(matched[1])) : null;
          const option = tier?.options?.[Number(matched?.[2])];
          if (!tier || !option) {
            pushWarning(warnings, "invalid-incarnon", `无法识别灵化选择「${part || token}」，已忽略`, token);
          }
        }
        break;
      }
      case "e": {
        if (!hasElementalBonus) {
          pushWarning(warnings, "unsupported-token", `该配装不支持元素加成段，已忽略「${token}」`, token);
          break;
        }
        const [enabled, viralText, coldText] = token.slice(1).split(":");
        if (enabled !== "0" && enabled !== "1") {
          pushWarning(warnings, "invalid-token", `元素加成段「${token}」格式无效，已忽略`, token);
        } else if ((viralText != null && viralText !== "" && !/^\d+$/.test(viralText)) || (coldText != null && coldText !== "" && !/^\d+$/.test(coldText))) {
          pushWarning(warnings, "invalid-token", `元素加成段「${token}」层数无效，载入时会自动限制到 0–10`, token);
        }
        break;
      }
      case "p": {
        const [element, percentText] = token.slice(1).split(":");
        if (!PROGENITOR_ELEMENTS.includes(element)) {
          pushWarning(warnings, "unknown-progenitor", `未知赤毒/信条元素「${element || "（空）"}」，已忽略`, token);
        } else if (percentText != null && percentText !== "" && !/^\d+(?:\.\d+)?$/.test(percentText)) {
          pushWarning(warnings, "invalid-token", `元素加成数值「${percentText}」无效，已忽略该加成`, token);
        }
        break;
      }
      case "w": {
        const value = token.slice(1);
        if (value !== "0" && value !== "1") {
          pushWarning(warnings, "invalid-token", `武器特效开关「${token}」无效，已忽略`, token);
        }
        break;
      }
      default:
        pushWarning(warnings, "unknown-token", `不支持的分享码增强段「${token}」，已忽略`, token);
        break;
    }
    if (next !== token) changed = true;
    nextExtras.push(next);
  }
  return { extras: nextExtras, changed };
}

/**
 * 创建解码用的影子 build。
 * - gun/melee/amp/kitgun/zaw 继承 ModBuild，有经过验证的 cloneForCalc。
 * - 战甲/同伴没有 cloneForCalc，用同原型的新对象 + 深拷贝可写状态，身份字段保持引用。
 */
function createDecodeShadow(build: any) {
  if (typeof build.cloneForCalc === "function") {
    const shadow = build.cloneForCalc(false);
    if (shadow && typeof shadow === "object") return shadow;
  }
  const shadow = Object.create(Object.getPrototypeOf(build));
  for (const key of Object.keys(build)) {
    const value = build[key];
    if (value === null || typeof value !== "object" || SHADOW_REFERENCE_KEYS.has(key)) shadow[key] = value;
    else shadow[key] = cloneDeep(value);
  }
  return shadow;
}

/**
 * 把影子 build 的状态提交回目标；任何异常都会回滚。提交后重算一次，保证缓存/修订号与状态一致。
 */
function commitShadow(target: any, shadow: any) {
  const before = new Map<string, any>();
  for (const key of Object.keys(target)) before.set(key, target[key]);
  try {
    for (const key of Object.keys(shadow)) {
      if (COMMIT_SKIP_KEYS.has(key)) continue;
      target[key] = shadow[key];
    }
    if (typeof target.calcMods === "function") target.calcMods();
  } catch (error) {
    for (const key of Object.keys(target)) {
      if (!before.has(key)) delete target[key];
    }
    for (const [key, value] of before) target[key] = value;
    throw error;
  }
}

/**
 * 校验并在临时副本上解码；成功后才把状态原子提交到目标 build，失败时目标保持原配装。
 * 未知/不支持 token 收集在 warnings 中；`code` 为解码后的标准分享码。
 */
export function decodeBuildCode(build: any, code: unknown, options: DecodeBuildCodeOptions = {}): BuildCodeDecodeResult {
  const validation = validateBuildCode(build, code);
  if (!validation.ok) return { ok: false, error: validation.error, warnings: validation.warnings };
  const warnings = validation.warnings.slice();
  let shadow: any;
  try {
    shadow = createDecodeShadow(build);
  } catch (error) {
    return { ok: false, error: `无法准备配装副本：${toErrorMessage(error)}`, warnings };
  }
  try {
    if (typeof options.modeIndex === "number" && Number.isFinite(options.modeIndex) && "modeIndex" in shadow) {
      shadow.modeIndex = clampModeIndex(build, options.modeIndex);
    }
    shadow.miniCode = validation.code;
  } catch (error) {
    return { ok: false, error: `分享码无法载入：${toErrorMessage(error)}`, warnings };
  }
  let canonical = validation.code;
  try {
    canonical = String(shadow.miniCode ?? "");
  } catch (error) {
    pushWarning(warnings, "serialize-failed", `分享码已载入，但无法重新生成标准分享码：${toErrorMessage(error)}`);
  }
  try {
    commitShadow(build, shadow);
  } catch (error) {
    return { ok: false, error: `分享码应用失败，配装保持不变：${toErrorMessage(error)}`, warnings };
  }
  return { ok: true, code: canonical, warnings };
}

/** 旧命名别名：parse 只校验，apply/decode 会原子应用。 */
export const parseBuildCode = validateBuildCode;
export const applyBuildCode = decodeBuildCode;

/** 把 warnings 压成一条可读提示（默认最多展示前 3 项）。 */
export function summarizeBuildCodeWarnings(warnings: BuildCodeWarning[], limit = 3): string {
  if (!warnings || !warnings.length) return "";
  const max = Math.max(1, limit);
  const shown = warnings.slice(0, max).map(item => item.message);
  const rest = warnings.length - shown.length;
  return shown.join("；") + (rest > 0 ? `；另有 ${rest} 项` : "");
}
