import $ from "axios";
import { WebView } from "bun";
import fs from "fs-extra";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import lzma from "lzma";
import { TMP_PREFIX } from "./var";
import chalk from "chalk";

/**
 * 数据源下载
 *
 * 当前有效的三类来源：
 *  1) 官方 Wiki 的结构化 Lua 数据模块（wiki.warframe.com，旧 fandom 域已废弃）
 *  2) DE 官方 Public Export（content.warframe.com，索引为 LZMA 压缩）
 *  3) 社区补充数据（wfsim 的赋能/灵化 YAML、warframe-public-export-plus 的裂罅高级词条）
 *
 * 下载通道：普通 HTTP → 外部无头浏览器（Edge/Chrome/Chromium）→ Bun.WebView。
 * 外部无头浏览器用 `--dump-dom` 拿到 Cloudflare 放行后的 DOM，再提取 <pre> 内的
 * Lua/JSON 原文。相比 Bun.WebView 在新版 Windows 上偶发管道崩溃更稳，也复用一个
 * profile 保留 cf_clearance。
 *
 * 不清 tmp：只覆盖本次成功下载的文件；两个通道都失败的目标写空占位符，
 * build 遇到空文件会跳过。
 */
type FetchTarget = {
  src: string;
  dist: string;
  retries?: number;
  origin: string;
  home: string;
};

const WIKI = "https://wiki.warframe.com";
const wikiHome = `${WIKI}/wiki/WARFRAME_Wiki`;
const wiki = (page: string, dist: string, retries?: number): FetchTarget => ({
  src: `${WIKI}/w/${page}?action=raw`,
  dist,
  origin: WIKI,
  home: wikiHome,
  retries,
});

const fetchTargets: FetchTarget[] = [
  // 武器数据：8 个水平分区（build.ts 合并成完整 wikia-Weapons）
  ...(["primary", "secondary", "melee", "archwing", "companion", "railjack", "modular", "misc"] as const).map(slot =>
    wiki(`Module:Weapons/data/${slot}`, `wikia-Weapons-${slot}.lua`)
  ),
  wiki("Module:Weapons/data", "wikia-Weapons.lua"),
  wiki("Module:Warframes/data", "wikia-Warframes.lua"),
  wiki("Module:Ability/data", "wikia-Ability.lua"),
  wiki("Module:Mods/data", "wikia-Mods.lua", 8),
  wiki("Module:Companions/data", "wikia-Companions.lua"),
  wiki("Module:Arcane/data", "wikia-Arcane.lua"),
  // 灰机中文词典（被 Cloudflare 拦时保持旧值，应用不直接依赖）
  {
    src: "https://warframe.huijiwiki.com/wiki/Data:UserDict.json?action=raw",
    dist: "huiji-UserDict.json",
    origin: "https://warframe.huijiwiki.com",
    home: "https://warframe.huijiwiki.com/wiki/%E9%A6%96%E9%A1%B5",
    retries: 1,
  },
];

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

/** Cloudflare 挑战页特征（含中文灰机 WAF 提示） */
const looksLikeChallenge = (data: string) => {
  const head = data.slice(0, 3000).toLowerCase();
  return (
    head.includes("<!doctype html") ||
    head.includes("<html") ||
    head.includes("cf-mitigated") ||
    head.includes("challenge-platform") ||
    head.includes("attention required") ||
    head.includes("just a moment") ||
    head.includes("checking your browser") ||
    head.includes("请稍候") ||
    head.includes("安全验证") ||
    head.includes("正在验证") ||
    head.includes("ray id")
  );
};

const isValidContent = (dist: string, data: string) => {
  if (dist.endsWith(".lua")) {
    const t = data.trim();
    return t.startsWith("return ") || t.startsWith("local ") || t.startsWith("--") || t.startsWith("{");
  }
  if (dist.endsWith(".json")) {
    try {
      JSON.parse(data);
      return true;
    } catch {
      return false;
    }
  }
  return true;
};

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const withTimeout = <T>(p: Promise<T>, ms: number, what: string): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout: " + what)), ms))]);

/** 本次运行成功写入的目标 */
const downloaded = new Set<string>();

const saveIfValid = async (t: FetchTarget, data: string) => {
  if (looksLikeChallenge(data)) throw new Error("challenge page");
  if (!isValidContent(t.dist, data)) throw new Error("invalid content");
  await fs.outputFile(TMP_PREFIX + t.dist, data);
  downloaded.add(t.dist);
  console.log(chalk.blue("[fetch] Download"), TMP_PREFIX + t.dist, "from", t.src);
};

const decodeHtml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

/** 通道 1：普通 HTTP */
const downloadViaHttp = async (t: FetchTarget): Promise<boolean> => {
  const maxTry = 2;
  for (let i = 0; i < maxTry; i++) {
    try {
      const rst = await $.get(t.src, {
        headers: {
          "user-agent": UA,
          referer: t.origin + "/",
          accept: "*/*",
          "accept-language": "en-US,en;q=0.9",
        },
        validateStatus: () => true,
        timeout: 12e3,
        responseType: "text",
        transformResponse: [(v: any) => v],
      });
      const data = typeof rst.data === "string" ? rst.data : JSON.stringify(rst.data);
      await saveIfValid(t, data);
      return true;
    } catch (e) {
      if (i === maxTry - 1) {
        console.log(chalk.yellow("[fetch] http failed"), t.dist, (e as Error).message);
      } else {
        await sleep(2500);
      }
    }
  }
  return false;
};

/** 查找本机可用的 Chromium 浏览器（外部无头浏览器通道） */
const findBrowser = () => {
  const envPaths = [process.env.CHROME_PATH, process.env.BUN_CHROME_PATH, process.env.BROWSER].filter(Boolean) as string[];
  const candidates = [...envPaths];
  if (process.platform === "win32") {
    const roots = [process.env["PROGRAMFILES(X86)"], process.env.PROGRAMFILES, process.env.LOCALAPPDATA, process.env["PROGRAMFILES"]].filter(
      Boolean
    ) as string[];
    for (const root of roots) {
      candidates.push(
        path.join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
        path.join(root, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(root, "Chromium", "Application", "chrome.exe"),
        path.join(root, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")
      );
    }
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
    );
  } else {
    for (const name of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"]) {
      const rst = spawnSync("which", [name], { encoding: "utf-8" });
      if (rst.status === 0 && rst.stdout.trim()) candidates.push(rst.stdout.trim());
    }
  }
  return candidates.find(p => p && fs.existsSync(p)) || null;
};

const runHeadlessDump = (browser: string, profile: string, url: string, budget = 20000) =>
  new Promise<string>(resolve => {
    const child = spawn(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        `--user-data-dir=${profile}`,
        `--virtual-time-budget=${budget}`,
        "--dump-dom",
        url,
      ],
      { stdio: ["ignore", "pipe", "ignore"] }
    );
    let out = "";
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      resolve(out);
    }, 90_000);
    child.stdout?.on("data", chunk => (out += chunk));
    child.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
  });

const extractPre = (html: string) => {
  const m = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  return decodeHtml(m ? m[1] : html);
};

const getFreePort = () =>
  new Promise<number>(resolve => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as any).port;
      srv.close(() => resolve(port));
    });
  });

/**
 * 有头浏览器通道：少数站点（如灰机 Wiki）会区分 headless 浏览器，
 * 只有正常窗口模式才能通过 Cloudflare 挑战。这里用 CDP 在页面上下文里等挑战结束后读取 innerText。
 */
const downloadViaHeadedBrowser = async (browser: string, profile: string, targets: FetchTarget[]) => {
  const port = await getFreePort();
  const child = spawn(
    browser,
    [
      "--disable-gpu",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--window-position=-2000,-2000",
      "--window-size=900,700",
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  const WS = (globalThis as any).WebSocket;
  let ws: any;
  try {
    let page: any;
    for (let i = 0; i < 80 && !page; i++) {
      try {
        const list = await $.get(`http://127.0.0.1:${port}/json/list`, { timeout: 1000, validateStatus: () => true });
        page = (list.data as any[])?.find?.(v => v.type === "page");
      } catch {}
      if (!page) await sleep(250);
    }
    if (!page) throw new Error("headed browser CDP not ready");
    ws = new WS(page.webSocketDebuggerUrl);
    let id = 0;
    const pending = new Map<number, (v: any) => void>();
    ws.onmessage = (ev: any) => {
      try {
        const msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf-8"));
        if (msg.id && pending.has(msg.id)) {
          pending.get(msg.id)(msg);
          pending.delete(msg.id);
        }
      } catch {}
    };
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = (e: any) => reject(new Error("headed browser WebSocket error"));
    });
    const send = (method: string, params: any = {}) =>
      new Promise<any>((resolve, reject) => {
        const i = ++id;
        pending.set(i, resolve);
        ws.send(JSON.stringify({ id: i, method, params }));
        setTimeout(() => {
          if (pending.delete(i)) reject(new Error("CDP timeout: " + method));
        }, 30_000);
      });
    await send("Page.enable");
    await send("Runtime.enable");
    const readBody = async () => {
      const r = await send("Runtime.evaluate", { expression: "document.body ? document.body.innerText : ''", returnByValue: true });
      return String(r?.result?.result?.value ?? "");
    };
    for (const t of targets) {
      try {
        await send("Page.navigate", { url: t.src });
        let data = "";
        for (let i = 0; i < 25; i++) {
          await sleep(1000);
          data = await readBody();
          if (data.trim() && !looksLikeChallenge(data) && isValidContent(t.dist, data)) break;
        }
        await saveIfValid(t, data);
        console.log(chalk.green("[fetch] headed browser ok"), t.dist);
      } catch (e) {
        console.log(chalk.yellow("[fetch] headed browser failed"), t.dist, (e as Error).message);
      }
    }
  } finally {
    try {
      ws?.close();
    } catch {}
    try {
      child.kill();
    } catch {}
  }
};

/** 通道 2：外部无头浏览器（共享 profile，过 Cloudflare 挑战） */
const downloadViaHeadless = async (browser: string, profile: string, t: FetchTarget) => {
  const maxTry = t.retries ?? 3;
  for (let i = 0; i < maxTry; i++) {
    try {
      const html = await runHeadlessDump(browser, profile, t.src, 25000);
      await saveIfValid(t, extractPre(html));
      return true;
    } catch (e) {
      if (i === maxTry - 1) {
        console.log(chalk.yellow("[fetch] headless failed"), t.dist, (e as Error).message);
      } else {
        await sleep(3000);
      }
    }
  }
  return false;
};

/** 通道 3：Bun.WebView（前两个通道都不可用时兜底） */
const warmUp = async (view: WebView, home: string) => {
  console.log(chalk.cyan("[webview] warming up"), home);
  try {
    await withTimeout(view.navigate(home), 20_000, "navigate");
    await sleep(2000);
  } catch (e) {
    console.log(chalk.yellow("[webview] navigate slow, continuing"), (e as Error).message);
  }
  for (let i = 0; i < 5; i++) {
    try {
      const state = (await withTimeout(
        view.evaluate(
          `(function(){ var t = document.title || ""; var b = (document.body ? document.body.innerText.slice(0, 300) : ""); return { t: t, b: b }; })()`
        ),
        8000,
        "evaluate"
      )) as { t: string; b: string };
      if (!looksLikeChallenge(state.t + "\n" + state.b)) return;
    } catch {}
    await sleep(2000);
  }
};

const downloadViaWebView = async (view: WebView, t: FetchTarget) => {
  const maxTry = t.retries ?? 5;
  for (let i = 0; i < maxTry; i++) {
    try {
      const data = (await withTimeout(
        view.evaluate(`fetch(${JSON.stringify(t.src)}, { credentials: "include" }).then(r => r.text())`),
        20_000,
        "in-page fetch"
      )) as string;
      await saveIfValid(t, data);
      return true;
    } catch (e) {
      if (i === maxTry - 1) {
        console.error(chalk.red(`File ${t.src} download failed, please download manually`), (e as Error).message);
      } else {
        await sleep(3000);
      }
    }
  }
  return false;
};

const decompressLzma = (buf: Buffer) =>
  new Promise<string>((resolve, reject) => {
    lzma.decompress(new Uint8Array(buf), (result: any, error: any) => {
      if (error) reject(new Error(String(error)));
      else resolve(typeof result === "string" ? result : Buffer.from(result).toString("utf-8"));
    });
  });

const DE_EXPORTS: [string, string][] = [
  ["ExportWeapons_en.json", "de-Weapons.json"],
  ["ExportWarframes_en.json", "de-Warframes.json"],
  ["ExportUpgrades_en.json", "de-Mods.json"],
  ["ExportSentinels_en.json", "de-Sentinels.json"],
  ["ExportRelicArcane_en.json", "de-Arcanes.json"],
  ["ExportWeapons_zh.json", "de-Weapons-zh.json"],
  ["ExportWarframes_zh.json", "de-Warframes-zh.json"],
  ["ExportUpgrades_zh.json", "de-Mods-zh.json"],
  ["ExportSentinels_zh.json", "de-Sentinels-zh.json"],
  ["ExportRelicArcane_zh.json", "de-Arcanes-zh.json"],
];

/** DE 官方 Public Export：先下 LZMA 索引，再按其哈希路径下载 */
const fetchPublicExport = async () => {
  console.log(chalk.cyan("[fetch] DE Public Export ..."));
  let lines: string[] = [];
  for (const lang of ["en", "zh"]) {
    let index = "";
    for (const src of [`https://content.warframe.com/PublicExport/index_${lang}.txt.lzma`, `https://origin.warframe.com/PublicExport/index_${lang}.txt.lzma`]) {
      try {
        const rst = await $.get(src, { responseType: "arraybuffer", timeout: 30e3, headers: { "user-agent": UA } });
        index = await decompressLzma(Buffer.from(rst.data));
        if (index.trim()) break;
      } catch (e) {
        console.log(chalk.yellow("[fetch] index failed"), src, (e as Error).message);
      }
    }
    if (!index.trim()) console.log(chalk.yellow("[fetch] DE index unavailable"), lang);
    lines = lines.concat(
      index
        .split(/\r?\n/)
        .map(v => v.trim())
        .filter(Boolean)
    );
  }
  if (!lines.length) {
    console.log(chalk.yellow("[fetch] DE index unavailable, keep existing tmp data"));
    return;
  }
  for (const [file, dist] of DE_EXPORTS) {
    const line = lines.find(v => v.startsWith(file + "!"));
    if (!line) {
      console.log(chalk.yellow("[fetch] DE export not in index"), file);
      continue;
    }
    const src = `https://content.warframe.com/PublicExport/Manifest/${line}`;
    for (let i = 0; i < 2; i++) {
      try {
        const rst = await $.get(src, {
          responseType: "text",
          transformResponse: [(v: any) => v],
          timeout: 180e3,
          headers: { "user-agent": UA },
          validateStatus: () => true,
        });
        const text = typeof rst.data === "string" ? rst.data : JSON.stringify(rst.data);
        JSON.parse(text);
        await fs.outputFile(TMP_PREFIX + dist, text);
        downloaded.add(dist);
        console.log(chalk.blue("[fetch] Download"), TMP_PREFIX + dist, "from", src);
        break;
      } catch (e) {
        if (i === 1) console.log(chalk.yellow("[fetch] DE export failed"), dist, (e as Error).message);
        else await sleep(2000);
      }
    }
  }
};

/** 社区补充数据：wfsim 的赋能/灵化 YAML（git 稀疏检出，仅拉 data 子目录） */
const fetchCommunitySource = async () => {
  console.log(chalk.cyan("[fetch] community data (wfsim arcanes / incarnon) ..."));
  const dir = TMP_PREFIX + "wfsim";
  const git = (args: string[]) => {
    const rst = spawnSync("git", args, { stdio: "inherit" });
    return rst.status === 0;
  };
  try {
    await fs.remove(dir);
    const ok = git(["clone", "--depth", "1", "--filter=blob:none", "--sparse", "https://github.com/magenie33/wfsim.git", dir]);
    if (!ok) throw new Error("git clone failed");
    if (!git(["-C", dir, "sparse-checkout", "set", "data/evolutions", "data/arcanes", "data/weapons", "data/i18n/zh"]))
      throw new Error("sparse-checkout failed");
    console.log(chalk.green("[fetch] community data ready"), dir);
  } catch (e) {
    console.log(chalk.yellow("[fetch] community data failed, build will use src/patch snapshot"), (e as Error).message);
  }
};

/**
 * warframe-public-export-plus 的 ExportUpgrades 比官方导出多出裂罅的
 * isAdvancedTrait / mergeOptions 字段（即裂罅突破/熔接词条）。
 */
const fetchPlusUpgrades = async () => {
  console.log(chalk.cyan("[fetch] warframe-public-export-plus ExportUpgrades ..."));
  const urls = [
    "https://api.github.com/repos/calamity-inc/warframe-public-export-plus/contents/ExportUpgrades.json?ref=senpai",
    "https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/senpai/ExportUpgrades.json",
  ];
  for (const src of urls) {
    try {
      const rst = await $.get(src, {
        responseType: "text",
        transformResponse: [(v: any) => v],
        timeout: 180e3,
        headers: { "user-agent": UA, Accept: "application/vnd.github.raw+json" },
        validateStatus: () => true,
      });
      let text = typeof rst.data === "string" ? rst.data : JSON.stringify(rst.data);
      // GitHub API 的 raw 内容偶尔把换行/制表符再转义成字面量 \n、\t，修正后再校验
      try {
        JSON.parse(text);
      } catch {
        text = text.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
      }
      const json = JSON.parse(text);
      if (!json || typeof json !== "object") throw new Error("invalid json");
      await fs.outputFile(TMP_PREFIX + "de-Mods-plus.json", text);
      downloaded.add("de-Mods-plus.json");
      console.log(chalk.blue("[fetch] Download"), TMP_PREFIX + "de-Mods-plus.json", "from", src);
      return;
    } catch (e) {
      console.log(chalk.yellow("[fetch] plus upgrades failed"), src, (e as Error).message);
    }
  }
  console.log(chalk.yellow("[fetch] keep previous riven-advanced data"));
};

export default async () => {
  console.log(chalk.cyan(`[fetch] ${fetchTargets.length} wiki targets, channel 1 = HTTP ...`));
  let failed: FetchTarget[] = [];
  for (const t of fetchTargets) {
    if (!(await downloadViaHttp(t))) failed.push(t);
  }

  if (failed.length) {
    const browser = findBrowser();
    console.log(chalk.cyan(`[fetch] ${failed.length} targets need browser, using ${browser ? path.basename(browser) : "none"} ...`));
    if (browser) {
      const profile = path.join(os.tmpdir(), "riven-mirror-headless-" + Date.now());
      try {
        await fs.ensureDir(profile);
        for (const t of failed) await downloadViaHeadless(browser, profile, t);
      } finally {
        await fs.remove(profile).catch(() => {});
      }
    }
    failed = failed.filter(t => !downloaded.has(t.dist));
    // 灰机 Wiki 会拦截无头浏览器：用有头窗口过挑战（窗口移到屏幕外）
    if (failed.length && browser) {
      console.log(chalk.cyan(`[fetch] ${failed.length} targets still missing, trying headed browser ...`));
      const headedProfile = path.join(os.tmpdir(), "riven-mirror-headed-" + Date.now());
      try {
        await fs.ensureDir(headedProfile);
        await downloadViaHeadedBrowser(browser, headedProfile, failed);
      } catch (e) {
        console.log(chalk.yellow("[fetch] headed browser unavailable"), (e as Error).message);
      } finally {
        await fs.remove(headedProfile).catch(() => {});
      }
      failed = failed.filter(t => !downloaded.has(t.dist));
    }
    if (failed.length) {
      console.log(chalk.cyan(`[fetch] ${failed.length} targets still missing, trying Bun.WebView ...`));
      const profileDir = "./.webview-profile-" + Date.now();
      for (const old of await fs.readdir(".")) {
        if (old.startsWith(".webview-profile-")) await fs.remove(old).catch(() => {});
      }
      try {
        const view = new WebView({ width: 1280, height: 800, dataStore: { directory: profileDir }, console: () => {} });
        try {
          const byOrigin = new Map<string, FetchTarget[]>();
          for (const t of failed) {
            const list = byOrigin.get(t.origin) || [];
            list.push(t);
            byOrigin.set(t.origin, list);
          }
          for (const [origin, targets] of byOrigin) {
            await warmUp(view, targets[0].home);
            for (const t of targets) await downloadViaWebView(view, t);
          }
        } finally {
          view.close();
        }
      } catch (e) {
        console.log(chalk.yellow("[fetch] WebView unavailable"), (e as Error).message);
      }
      await fs.remove(profileDir).catch(() => {});
    }
  }

  await fetchPublicExport();
  await fetchCommunitySource();
  await fetchPlusUpgrades();

  for (const t of fetchTargets) {
    if (!(await fs.pathExists(TMP_PREFIX + t.dist))) {
      await fs.outputFile(TMP_PREFIX + t.dist, "");
      console.log(chalk.magenta("[fetch] placeholder"), TMP_PREFIX + t.dist, "(download failed)");
    }
  }
  console.log("[fetch] All Finished");
};
