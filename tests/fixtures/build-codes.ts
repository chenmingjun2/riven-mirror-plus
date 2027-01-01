/**
 * 固定分享码 fixtures。
 *
 * 这些字符串来自仓库现有测试与真实配卡，用于锁定旧链接兼容性；修改 codec 后必须保持可解码。
 * 说明：
 * - GUN_KUVA_LEGACY_CODE 是旧版「赤毒加成 BUFF」链接，载入后迁移为 progenitor（pHeat:60）。
 * - AMP_LEGACY_BUFF_CODE 是旧版把 Virtuos 赋能当普通 BUFF 保存的链接，载入后迁移到 A 槽。
 * - WARFRAME_LEGACY_CODE / COMPANION_LEGACY_CODE 使用旧 `!` 分隔符（无 `~`）。
 * - KITGUN_RIVEN_LEGACY_CODE 是去掉增强后缀的旧裂罅链接（无 `~`）。
 */
export const GUN_GRAKATA_CODE = "1011120000000000";
export const GUN_GRAKATA_MOD_IDS = ["Serration", "Split Chamber", "Heavy Caliber"];

export const GUN_DUAL_TOXOCYST_CODE = "AaAc379694AJ929J~acascadia_flare:40~x4j~i1.0-2.0-3.0-4.0~w1";
export const GUN_DUAL_TOXOCYST_LEGACY_NO_SUFFIX = "AaAc379694AJ929J";

export const GUN_KUVA_LEGACY_CODE = "_b4:9g";
/** 旧 `!` 标记的赤毒 BUFF 链接（同样不是合法 Base64，但走旧 BUFF 路径）。 */
export const GUN_KUVA_LEGACY_BANG_CODE = "!b4:9g";
export const GUN_KUVA_LEGACY_CANONICAL = "~pHeat:60";

export const MELEE_CLAW_CODE = "DzWLWGDbXCE1W26I~z4V";

export const AMP_CODE = "fmadurai~Mubri_kaneph,hayan_dabor,omn_evi,vikla_safor,vik_anam~QziB:1~AvD:1,vE:1~OmP:7,~Pconfigured";
/** 尚未带 AMP 后缀（无 `~`）的旧增幅器链接：解码后补出默认学派与策略。 */
export const AMP_LEGACY_NO_SUFFIX_CODE = "0000000000000000";
export const AMP_LEGACY_NO_SUFFIX_CANONICAL = "fmadurai~Pconfigured";
export const AMP_LEGACY_BUFF_CODE = "_vA:~fmadurai~Pconfigured";
export const AMP_LEGACY_BUFF_CANONICAL = "fmadurai~AvA:1,~Pconfigured";

export const KITGUN_SPORELACER_CODE = "9496AaAP929Q9N01U3BvcmVsYWNlcnw0MDF8MDB8NEc2LjBHWC4xRzYuWkc4~acascadia_flare:40~e0:10:0~Xpax_charge";
export const KITGUN_RIVEN_LEGACY_CODE = "9496AaAP929Q9N01U3BvcmVsYWNlcnw0MDF8MDB8NEc2LjBHWC4xRzYuWkc4";

export const WARFRAME_CODE = "GOIOGxGlGnGoGmGqHeGp_z:G8_Z:G8";
export const WARFRAME_LEGACY_CODE = "GOIOGxGlGnGoGmGqHeGp!z:G8!Z:G8";

export const COMPANION_CODE = "WJWIWKW8W9WtWUW1W0Wn_aA::5";
export const COMPANION_LEGACY_CODE = "WJWIWKW8W9WtWUW1W0Wn!aA::5";
