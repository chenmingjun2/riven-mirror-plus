# Riven Mirror

<p align="center">
  <a href="https://riven-im.vercel.app"><img alt="Website" src="https://img.shields.io/website/https/riven-im.vercel.app"></a>
  <a href="https://github.com/chenmingjun2/riven-mirror-plus/actions/workflows/ci.yml"><img src="https://github.com/chenmingjun2/riven-mirror-plus/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <br>
  <a href="https://github.com/chenmingjun2/riven-mirror-plus"><img src="https://img.shields.io/github/license/chenmingjun2/riven-mirror-plus" alt="License"></a>
  <a href="https://discord.gg/m8pGvfP"><img src="https://img.shields.io/badge/chat-on%20discord-7289da.svg" alt="Chat"></a>
  <img alt="GitHub code size in bytes" src="https://img.shields.io/github/languages/code-size/chenmingjun2/riven-mirror-plus">
</p>

> A Warframe Riven MOD analyzer and loadout calculator.

Riven Mirror is a Warframe Riven MOD analyzer and build calculator. The current version is **2.0.0**, shipped as a web app / PWA with an optional Electron desktop build. Most numbers are **expected values under explicit assumptions**, not a frame-by-frame combat simulation — read [docs/UNMODELLED.md](./docs/UNMODELLED.md) before treating a result as an in-game measurement.

## Documentation

- [docs/RULES.md](./docs/RULES.md) — source priority, field authority, data/rule separation and golden evidence rules.
- [docs/UNMODELLED.md](./docs/UNMODELLED.md) — known unmodelled, approximate or context-dependent mechanics.
- [AGENTS.md](./AGENTS.md) — repository guide for contributors and coding agents (commands, architecture, conventions).
- [data/README.md](./data/README.md) — data sources, fetch pipeline and build outputs.

## Features

- **Riven MODs**: parse text input, edit properties manually, roll random values, and keep a local Riven library.
- **Loadout calculator**: primary / secondary / melee weapons, Kitguns, Zaws, Amps, Warframes and companions.
- **Rules**: MODs, arcanes, Incarnon evolutions and conditional weapon passives; expected panel damage, critical hits, status procs, elemental combinations and comparison modes.
- **Other tools**: alerts / world state, Shawzin editor, share codes and build library.
- **Platforms**: Web / PWA (offline cache) and Electron; Chinese / English UI.

## Development

Requirements: [Bun](https://bun.sh/) (lockfile `bun.lock`, CI pins 1.5.0) and Node.js `>= 20.19.0` (for Vite / Electron tooling; CI uses Node 22). The `data/` directory is a git submodule.

```bash
git clone --recurse-submodules https://github.com/chenmingjun2/riven-mirror-plus.git
cd riven-mirror-plus
bun install
bun run dev
```

Checks (the same commands run in CI on every push and pull request):

```bash
bun run type-check   # vue-tsc --noEmit; the build does not type-check
bun test             # golden rule tests + existing regression tests
bun run build        # production build -> dist/
```

Electron:

```bash
bun run electron:build   # renderer + main process + electron-builder
bun run electron:start   # run an already built app
```

Data pipeline (only needed when refreshing game data):

```bash
cd data
bun install
bun run fetch      # official Wiki + DE Public Export + community supplements -> tmp/
bun run build      # data/dist/*.json + data/dist/weapons.data
```

Other scripts are defined in [package.json](./package.json) (`bun run si`, `bun run sync:bounty`, `bun run sync:worldstate`, `bun run format`).

## Contribution

Fork, create a branch and open a pull request. Before sending it:

- run `bun run type-check`, `bun test` and `bun run build`;
- when changing a formula, condition or data source, add or update a golden case in [tests/warframe/golden-rules.test.ts](./tests/warframe/golden-rules.test.ts) with its source type and boundary, and update [docs/RULES.md](./docs/RULES.md) / [docs/UNMODELLED.md](./docs/UNMODELLED.md) when the rule or known limitation changes;
- do not hand-edit generated data (see [AGENTS.md](./AGENTS.md) and [data/README.md](./data/README.md)).

## See also

- [riven-mirror-data](https://github.com/pa001024/riven-mirror-data) — upstream data pipeline; this repository's `data` submodule points at the `data` branch of `chenmingjun2/riven-mirror-plus`.
- Historical introduction: [RivenMirror (Huiji Wiki)](https://warframe.huijiwiki.com/wiki/%E5%8D%9A%E5%AE%A2:RivenMirror).
