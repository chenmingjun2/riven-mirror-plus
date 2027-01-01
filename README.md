# riven-mirror-data

Data source and build tools used by [Riven Mirror](https://github.com/pa001024/riven-mirror)

[极镜](https://github.com/pa001024/riven-mirror)所使用的游戏数据及构建工具

## Usage (使用)

Using `bun`:

```bash
bun install
bun run fetch
bun run build
```

## Reference (参考)

### DE Official API List (官方 API)

#### Weapons (武器)

http://content.warframe.com/MobileExport/Manifest/ExportWeapons.json

#### Warframes (战甲)

http://content.warframe.com/MobileExport/Manifest/ExportWarframes.json

#### MOD

http://content.warframe.com/MobileExport/Manifest/ExportUpgrades.json

#### Image (图片)

http://content.warframe.com/MobileExport/Manifest/ExportManifest.json

#### Sentinels (同伴)

http://content.warframe.com/MobileExport/Manifest/ExportSentinels.json

#### Resources (资源)

http://content.warframe.com/MobileExport/Manifest/ExportResources.json

#### Drones (挖掘机)

http://content.warframe.com/MobileExport/Manifest/ExportDrones.json

#### Customs (皮肤)

http://content.warframe.com/MobileExport/Manifest/ExportCustoms.json

#### Flavour (站姿)

http://content.warframe.com/MobileExport/Manifest/ExportFlavour.json

#### Keys (钥匙)

http://content.warframe.com/MobileExport/Manifest/ExportKeys.json

#### Gear (装备物品)

http://content.warframe.com/MobileExport/Manifest/ExportGear.json

#### RelicArcane (遗物)

http://content.warframe.com/MobileExport/Manifest/ExportRelicArcane.json

#### Regions (星图节点)

http://content.warframe.com/MobileExport/Manifest/ExportRegions.json

### Official WARFRAME Wiki（英文 Wiki 资源）

- 武器（8 个槽位分区）https://wiki.warframe.com/w/Module:Weapons/data?action=raw
- 战甲 https://wiki.warframe.com/w/Module:Warframes/data?action=raw
- 技能 https://wiki.warframe.com/w/Module:Ability/data?action=raw
- MOD https://wiki.warframe.com/w/Module:Mods/data?action=raw

### Huiji Resource (中文 WIKI 资源)

- 翻译 https://warframe.huijiwiki.com/index.php?title=UserDict&action=raw

## Current pipeline (2026-12)

`bun run fetch` now pulls from three sources:

1. **Official WARFRAME Wiki Lua modules** (`wiki.warframe.com`): weapons (8 slot
   partitions), warframes, abilities, mods, companions and arcanes. The legacy
   `warframe.fandom.com` host is no longer used. Cloudflare challenges are
   handled by an external headless Chromium/Edge (with `Bun.WebView` as a last
   resort). On Linux/macOS the browser must be on `PATH`; or set
   `CHROME_PATH` / `BUN_CHROME_PATH`.
2. **DE Public Export** (`content.warframe.com`, indexed by the LZMA-compressed
   `index_en.txt.lzma` / `index_zh.txt.lzma`): `ExportWeapons`, `ExportWarframes`,
   `ExportUpgrades`, `ExportSentinels` and `ExportRelicArcane` in both English
   and Chinese. The Chinese exports refresh the app's `messages` localisation;
   `levelStats` is parsed into per-rank MOD props (the old `description` field is
   gone from the current export).
3. **Community supplements**:
   - `magenie33/wfsim` (`data/arcanes`, `data/evolutions`, `data/weapons`) —
     machine-readable weapon arcane effects and Incarnon evolution tiers.
     Fetched with a git blob-less sparse clone into `tmp/wfsim`.
   - `calamity-inc/warframe-public-export-plus` `ExportUpgrades.json` —
     the `isAdvancedTrait` / `mergeOptions` fields for Riven advanced
     (“spliced”) traits, which the official export does not carry.

Build outputs added for these categories:

| File | Contents |
| --- | --- |
| `dist/arcanes.json` | weapon arcanes (primary / secondary / melee, with normalized effects) |
| `dist/incarnon.json` | Incarnon tiers and perks per compatible weapon (innate vs Genesis) |
| `dist/companions.json` | companions from `Module:Companions/data`, with exclusive beast/Hound weapon names linked through the companion weapon table's `Users` / `Link` fields |
| `dist/warframes.json` | warframes / archwings / necramechs from `Module:Warframes/data` |
| `dist/riven-advanced.json` | advanced Riven traits and their merge ingredients |
| `dist/mods-extra.json` | MODs present in the current DE export but absent from the static app table |
| `dist/mods-exilus.json` | DE `ExportUpgrades.isUtility` names, used to route Warframe / weapon Exilus MODs |
| `dist/mods-compat.json` | DE `ExportUpgrades.compatName` for companion / companion-weapon MODs (e.g. `Claws`, `Kavat Claws`, `Kubrow Claws`), used to correct legacy static MOD types |
| `dist/zh-Hans.json` | official Chinese names for weapons / warframes / MODs / arcanes |

Every weapon's Riven disposition is emitted as `1.2` (the post-disposition-removal
unified value). Snapshots used when a
fetch target is unavailable live in `src/patch/` (`arcanes.json`,
`incarnon.json`, `companions.json`, `warframes.json`, `riven-advanced.json`).

Companion weapons carry `Companion Weapon` in `tags`; Sentinel / MOA weapons also
carry `Robotic Weapon`, Hound weapons carry `Hound Weapon` + `Melee`, and beast
claws carry `Beast Weapon` + `Claws` plus the subtype tags from the Wiki
`CompatibilityTags` (`Kavat Claws`, `Kubrow Claws`, `Helminth Claws`).

Weapon entries also carry `exilusPolarity` from the Wiki `ExilusPolarity` field
(`None` / empty is omitted). Universal / Omni / Aura polarities are encoded as `o`
in both `polarities` and `exilusPolarity`.
