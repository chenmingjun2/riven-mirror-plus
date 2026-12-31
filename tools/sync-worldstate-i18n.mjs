/**
 * 同步世界状态（/alerts）术语翻译。
 *
 * 数据来源：WFCD warframe-worldstate-data（MIT）的英文与官方繁中数据；
 * 官方繁中经 OpenCC 转换为简体，写入 src/i18n/lang/zh-Hans.json，
 * 原始繁中写入 zh-Hant.json 的 worldstate 命名空间。
 *
 * 运行：
 *   bun tools/sync-worldstate-i18n.mjs
 *
 * 说明：
 * - 只写 worldstate 命名空间，不修改 messages / nightwave / 其他语言键；
 * - 新版本 Tau 节点、当前赛季挑战描述、新闻标题等官方数据尚未覆盖的内容
 *   在下方 MANUAL 中维护；
 * - Translator 会把 worldstate 作为 messages / nightwave 的兜底词典。
 */
import fs from "node:fs";
import path from "node:path";
import { camelCase } from "lodash-es";
import OpenCC from "opencc-js";

const VERSION = "3.22.2";
const BASE = `https://unpkg.com/warframe-worldstate-data@${VERSION}/dist/data/`;
const ROOT = path.resolve(import.meta.dirname, "..");
const LANG_DIR = path.join(ROOT, "src", "i18n", "lang");

const toSimplified = OpenCC.Converter({ from: "tw", to: "cn" });
const toTraditional = OpenCC.Converter({ from: "cn", to: "tw" });

const load = async name => {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
};

const [missionEn, missionZh, nodeEn, nodeZh, sortieEn, sortieZh, fissureEn, fissureZh, syndicateEn, syndicateZh, langEn, langZh] =
  await Promise.all([
    load("missionTypes.json"),
    load("zh/missionTypes.json"),
    load("solNodes.json"),
    load("zh/solNodes.json"),
    load("sortieData.json"),
    load("zh/sortieData.json"),
    load("fissureModifiers.json"),
    load("zh/fissureModifiers.json"),
    load("syndicatesData.json"),
    load("zh/syndicatesData.json"),
    load("languages.json"),
    load("zh/languages.json"),
  ]);

const hans = {};
const hant = {};
const eng = {};

/** 写入官方繁中译文（同时生成简体） */
function put(en, zhHantValue) {
  if (!en || !zhHantValue) return;
  const key = camelCase(String(en).trim());
  if (!key) return;
  const value = String(zhHantValue).trim();
  if (!value) return;
  if (!(key in hant)) hant[key] = value;
  if (!(key in hans)) hans[key] = toSimplified(value);
}

/** 直接写入简体译文（同时生成繁体） */
function putHans(en, value) {
  if (!en || !value) return;
  const key = camelCase(String(en).trim());
  if (!key) return;
  if (!(key in hans)) hans[key] = String(value).trim();
  if (!(key in hant)) hant[key] = toTraditional(String(value).trim());
}

/** 从官方 languages.json 按英文显示名反查中文 */
const langIndex = new Map();
for (const [key, value] of Object.entries(langEn)) {
  const en = value?.value;
  const zh = langZh[key]?.value;
  if (typeof en === "string" && typeof zh === "string" && en && zh && !langIndex.has(en)) langIndex.set(en, zh);
}
function putLang(en) {
  const zh = langIndex.get(en);
  if (zh) put(en, zh);
}

// === 手工补充（官方数据尚未覆盖 / 需要与游戏内中文统一） ===
const manualHans = {
  // 资源与物品
  Credits: "现金",
  Gara: "GARA",
  "Narmer Isoplast": "合一众同构体",
  Pustulite: "脓疱石",
  Ganglion: "神经节",
  "H M Syndicate Medallion F": "HighMoon 集团徽章 F",
  "Tau Perita Resource Uncommon": "佩里塔罕见资源",
  "Training Debt-Bond": "训练债务凭证",
  "Shelter Debt-Bond": "庇护债务凭证",
  "Medical Debt-Bond": "医疗债务凭证",
  "Advances Debt-Bond": "预支债务凭证",
  "Familial Debt-Bond": "家族债务凭证",
  // 新任务类型
  Volatile: "爆发",
  Harvest: "收割",
  "Engineer Defense": "工程师防御",
  Convoy: "车队防御",
  Convoy_defense: "车队防御",
  "Convoy Defense": "车队防御",
  // 赏金任务名
  "Spy Catcher": "间谍捕手",
  "Reclaim the Stolen Artifact": "夺回被窃取的神器",
  "Bring Them Home (Narmer)": "带他们回家（合一众）",
  "Core Samples": "核心样本",
  "Anomaly Retrieval": "异常回收",
  "Anomaly Retrieval (Endless)": "异常回收（无尽）",
  "Dirt Unit": "尘土部队",
  "Digging for Narmer (Narmer)": "掘地三尺（合一众）",
  // 赏金奖励物品（官方公开语言包尚未同步进 WFCD 数据的新道具）
  Fergolyte: "铁离石",
  "Entrati Obols": "英择谛硬币",
  "Entrati Lanthorn": "英择谛灯笼",
  Necracoil: "殁世线圈",
  Stela: "虚空石块",
  "Thrax Plasm": "凶魂浆质",
  "Voidgel Orb": "虚空胶丸",
  "Voidplume Down": "虚空绒翎",
  "Voidplume Crest": "虚空冠翎",
  "Voidplume Vane": "虚空片羽",
  "Shrill Voca": "尖锐音魂",
  "Bellow Voca": "雄厚音魂",
  "Echo Voca": "回响音魂",
  "Efervon Sample": "艾弗旺样本",
  "Experimental Arc-Relay": "实验性电弧继电器",
  "Höllvanian Pitchweave Fragment": "霍瓦尼亚沥青布碎片",
  "Techrot Chitin": "科腐者几丁质",
  "Techrot Motherboard": "科腐者主板",
  "The Countessa Comic": "女伯爵漫画",
  "On-Lyne Cd": "线上时代 CD",
  "Chuggin' Along Sixpack": "酌趣六瓶装啤酒",
  "Cheddar Crowns Cereal": "切达芝士皇冠麦片",
  "Big Bytes Pizza": "超级比特披萨",
  "Mood Crystal": "心情水晶",
  Byteryte: "字节卫士",
  "Archgun Arcane Adapter": "曲翼枪械赋能槽连接器",
  Arbucep: "蕈菇",
  "Cleanse the Land": "净化土地",
  "Reclaim What's Ours": "夺回属于我们的一切",
  "Brute Force": "蛮力",
  "Isolation Vault Chamber A": "隔离库密室 A",
  "Isolation Vault Chamber B": "隔离库密室 B",
  "Isolation Vault Chamber C": "隔离库密室 C",
  Archaeology: "考古学",
  "Software Subterfuge": "软件诡计",
  "Network Collapse": "网络崩溃",
  "Financial Liberation": "财务解放",
  "Resource Theft": "资源窃取",
  "Courier Ambush": "伏击信使",
  "Crush the Cult (Narmer)": "粉碎教团（合一众）",
  "Sabotage the Enemy Supply Lines": "破坏敌方补给线",
  "Cull the Enemy": "消灭敌人",
  "Search and Rescue": "搜救",
  "For the Unum (Narmer)": "为了 Unum（合一众）",
  "For Science!": "为了科学！",
  Salvage: "打捞",
  "Hunter-Killer": "猎杀者",
  "Falling Star": "坠星",
  "Protect the Innocent": "保护无辜者",
  "Bury Them": "埋葬他们",
  // 当前午夜电波挑战
  "Whole Arsenal": "全副武装",
  "Get a kill with your Primary, Secondary and Melee weapons within 10 seconds.": "在 10 秒内使用主武器、副武器和近战武器各完成一次击杀。",
  "Mission Complete XXI": "任务完成 XXI",
  "Complete any 15 missions": "完成任意 15 个任务",
  "Eximus Eliminator XXI": "卓越歼灭者 XXI",
  "Not a Warning Shot XXI": "这不是警告射击 XXI",
  "Forward Thinking": "前瞻思想",
  "Destroy a Crewship with Forward Artillery": "使用前装火炮摧毁一艘登陆艇",
  "The Price of Freedom": "自由的代价",
  "Free one Captured Solaris using a Granum Crown": "使用 Granum 王冠解救一名被俘的索拉里斯人",
  "Profit-Taker": "利润收割者",
  "Kill Profit-Taker": "击杀利润收割者",
  "Kill 30 Eximus": "击杀 30 名卓越者",
  "Kill 500 Enemies": "击杀 500 名敌人",
  "Kill 10 Enemies while Sliding": "滑行时击杀 10 名敌人",
  "Complete 3 Assassination missions": "完成 3 次刺杀任务",
  // 当前新闻标题（官方翻译尚未同步时兜底）
  "Join the official Warframe Discord server": "加入 Warframe 官方 Discord 服务器",
  "Check out the official Warframe Wiki": "访问 Warframe 官方 Wiki",
  "Visit the official Warframe Forums!": "访问 Warframe 官方论坛！",
  "Official Community Updates Page!": "官方社区更新页面！",
  "Tau Patch Notes": "Tau 更新说明",
  "Known Issues List": "已知问题列表",
  "Holiday Break Gift of the Lotus Alerts!": "假期福利：Lotus 的赠礼警报！",
  "Tau Twitch Drop Campaign": "Tau Twitch 掉宝活动",
  "Community Streams Return in January": "社区直播将于 1 月回归",
  "PSA: Performance Issues with Reinforced Bond & Tenacious Bond": "公告：强化连结与坚韧连结的性能问题",
  "PSA: Inability to Access the Tau Quest (Workaround)": "公告：无法进入 Tau 任务（临时解决方案）",
  "Tau: Hotfix 45.0.5": "Tau：热修 45.0.5",
  "PSA: Issues When Starting the Tau Alert from a Fornax Hub": "公告：从熔城枢纽启动 Tau 警报时的问题",
  // 新版本 Tau 节点（官方繁中数据暂未收录）
  "TauNode104": "虚空覆涌（熔城）",
  "TauNode124": "生存（熔城）",
  "TauNode151": "橄榄石（佩里塔）",
  "TauNode154": "硅石（佩里塔）",
  "TauNode155": "珊瑚石（佩里塔）",
  "TauNode156": "玄武岩（佩里塔）",
  "SolNode850": "科宾西部",
  "SolNode851": "米契塔工事",
  "SolNode852": "康德鲁克旧城区",
  "SolNode853": "陵墓东城区",
  "SolNode854": "鲁庄园",
  "SolNode855": "下维尔沃德",
  "SolNode856": "凯旋广场",
  "SolNode858": "至日广场",
  Fornax: "熔城",
  Perita: "佩里塔",
  Zariman: "扎里曼",
  Olivine: "橄榄石",
  Silica: "硅石",
  Coral: "珊瑚石",
  Basalt: "玄武岩",
};

// 官方繁中与简中并非逐字对应，人工补充里的这些条目单独使用官方繁中译名
const manualHant = {
  "Dirt Unit": "塵土部隊",
  "Digging for Narmer (Narmer)": "為那爾邁而挖（那爾邁）",
  Fergolyte: "鐵光晶",
  "Entrati Obols": "源拓氏歐寶",
  "Entrati Lanthorn": "源拓氏燈籠",
  Necracoil: "亡骸線圈",
  Stela: "石碑",
  "Thrax Plasm": "戰雄漿質",
  "Voidgel Orb": "虛空膠球",
  "Voidplume Down": "虛空絨羽",
  "Voidplume Crest": "虛空冠羽",
  "Voidplume Vane": "虛空片羽",
  "Shrill Voca": "尖嘯物語",
  "Bellow Voca": "低鳴物語",
  "Echo Voca": "迴響物語",
  "Efervon Sample": "惡沸患樣本",
  "Experimental Arc-Relay": "實驗性弧電驛",
  "Höllvanian Pitchweave Fragment": "霍爾瓦尼亞紕織碎片",
  "Techrot Chitin": "科腐幾丁質",
  "Techrot Motherboard": "科腐主機板",
  "The Countessa Comic": "女伯爵漫畫",
  "On-Lyne Cd": "線上男孩光碟",
  "Chuggin' Along Sixpack": "一口乾了",
  "Cheddar Crowns Cereal": "切達起司冠穀物",
  "Big Bytes Pizza": "巨無派披薩",
  "Mood Crystal": "心靈水晶",
  Byteryte: "資料正確",
  "Archgun Arcane Adapter": "Archwing 槍械賦能槽連接器",
  Arbucep: "蕈菇",
};

// WFCD 数据尚未收录的 1999 节点（英文展示名，官方公开导出的 ExportRegions 名称）
const manualEnglishNodes = {
  SolNode850: "Legacyte Harvest",
  SolNode851: "Hell-Scrub: Scaldra",
  SolNode852: "Hell-Scrub: Techrot",
  SolNode853: "Exterminate: Scaldra",
  SolNode854: "Exterminate: Techrot",
  SolNode855: "Faceoff: Squad VS Squad",
  SolNode856: "Assassinate: H-09 Tank",
  SolNode858: "Solstice Square",
};

// 手工项优先，后续官方数据只补缺失
for (const [en, value] of Object.entries(manualHans)) putHans(en, value);
for (const [en, value] of Object.entries(manualHant)) hant[camelCase(en)] = value;
for (const [id, value] of Object.entries(manualEnglishNodes)) eng[camelCase(id)] = value;
for (const en of ["Narmer Isoplast", "Pustulite", "Ganglion", "Credits"]) putLang(en);
// 当前挑战中官方繁中缺失、但人工已提供简体的条目，用官方繁中覆盖以保持术语一致
for (const [en, value] of Object.entries({
  "Attractive": "吸引力",
  "Kill 150 Enemies with Magnetic damage": "用磁力伤害击杀 150 名敌人",
  "Warning Shot": "开枪警告",
  "Kill 200 Enemies": "击杀 200 名敌人",
})) {
  if (!(camelCase(en) in hant)) putHans(en, value);
}

// === 官方词典 ===
for (const [key, value] of Object.entries(missionEn)) put(value?.value, missionZh[key]?.value);
for (const [key, value] of Object.entries(fissureEn)) put(value?.value, fissureZh[key]?.value);
for (const [key, value] of Object.entries(sortieEn.modifierTypes || {})) put(value, sortieZh.modifierTypes?.[key]);
for (const [key, value] of Object.entries(sortieEn.bosses || {})) put(value?.name, sortieZh.bosses?.[key]?.name);
for (const [key, value] of Object.entries(syndicateEn)) put(value?.name, syndicateZh[key]?.name);

for (const [id, node] of Object.entries(nodeEn)) {
  const zhNode = nodeZh[id];
  const enValue = node?.value;
  const zhValue = zhNode?.value;
  if (!enValue) continue;
  const full = zhValue || enValue;
  put(id, full);
  put(enValue, full);
  // 英文界面需要内部节点 ID -> 英文节点名，否则 browse.wf 会直接显示 SolNode231
  eng[camelCase(id)] = enValue;
  const enMatch = enValue.match(/^(.+?) \((.+)\)$/);
  if (enMatch) {
    const zhMatch = zhValue ? zhValue.match(/^(.+?) \((.+)\)$/) : null;
    put(enMatch[1], zhMatch?.[1] || enMatch[1]);
    put(enMatch[2], zhMatch?.[2] || enMatch[2]);
  }
}

for (const [key, value] of Object.entries(langEn)) {
  if (!/challenges\/seasons/i.test(key)) continue;
  const en = value?.value;
  const zh = langZh[key]?.value;
  if (en && zh && en !== zh) put(en, zh);
}

// 通用任务/物品名词（官方 languages 中已有）
for (const en of ["Lephantis", "Infestation", "Unknown", "Orcus Relay"]) putLang(en);

// === 写回语言包 ===
for (const [file, dictionary] of [
  ["zh-Hans.json", hans],
  ["zh-Hant.json", hant],
  ["en.json", eng],
]) {
  const fullPath = path.join(LANG_DIR, file);
  const raw = fs.readFileSync(fullPath, "utf-8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const json = JSON.parse(raw);
  const sorted = Object.fromEntries(Object.entries(dictionary).sort(([a], [b]) => a.localeCompare(b)));
  json.worldstate = sorted;
  fs.writeFileSync(fullPath, JSON.stringify(json, null, 2).replace(/\n/g, eol) + eol, "utf-8");
  console.log(`${file}: worldstate ${Object.keys(sorted).length} 条`);
}
