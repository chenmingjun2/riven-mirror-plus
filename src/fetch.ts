import $ from "axios";
import { WebView } from "bun";
import fs from "fs-extra";
import { TMP_PREFIX } from "./var";
import chalk from "chalk";

/**
 * 数据源下载（双通道）：
 *  1) 先试普通 HTTP raw（居民网络灰机/fandom 都不设防时最快、零依赖）
 *  2) HTTP 失败的（403 挑战 / 网络限制）用 Bun.WebView 真实浏览器过 Cloudflare 挑战再抓
 *
 * 说明：
 * - **不清 tmp**：只覆盖本次成功下载的文件，已有旧文件保留。
 * - 两个通道都没成功的目标会写**空占位符**（tmp/<dist>），build 据此优雅跳过、不报 ENOENT。
 * - `Module:Weapons/data` 本身是分发器（通过 mw.loadData 加载水平分区），直接 raw 拿不到数据；
 *   真实武器数据在 `Module:Weapons/data/<slot>` 八个分区里，全部拉下来由 build.ts 合并。
 * - fandom 的 api.php（scribunto-console）已失效，统一改用 `?action=raw` 直链。
 * - Cloudflare 挑战是概率性的，且可能 403 却带真实数据，因此判定成败一律看 **body 内容**，不按 HTTP 状态码。
 * - WebView 每次运行用独立 profile（避免残留 Chrome 锁），navigate/evaluate 都带超时防挂死。
 * - 数据中心 IP 可能被灰机按 IP 信誉拦截（Under Attack Mode，浏览器也过不了），此时 zh-* 优雅降级。
 */
const fetchTargets: {
  src: string;
  dist: string;
  retries?: number;
  origin: string;
  home: string;
}[] = [
  // 武器数据：8 个水平分区（build.ts 把它们合并成完整的 wikia-Weapons）
  ...(["primary", "secondary", "melee", "archwing", "companion", "railjack", "modular", "misc"] as const).map(slot => ({
    src: `https://warframe.fandom.com/wiki/Module:Weapons/data/${slot}?action=raw`,
    dist: `wikia-Weapons-${slot}.lua`,
    origin: "https://warframe.fandom.com",
    home: "https://warframe.fandom.com/wiki/WARFRAME_Wiki",
  })),
  // 武器分发器本体（raw 是空壳，但 build.ts 以 wikia-Weapons.json 是否存在作为重生成开关）
  {
    src: "https://warframe.fandom.com/wiki/Module:Weapons/data?action=raw",
    dist: "wikia-Weapons.lua",
    origin: "https://warframe.fandom.com",
    home: "https://warframe.fandom.com/wiki/WARFRAME_Wiki",
  },
  {
    src: "https://warframe.fandom.com/wiki/Module:Warframes/data?action=raw",
    dist: "wikia-Warframes.lua",
    origin: "https://warframe.fandom.com",
    home: "https://warframe.fandom.com/wiki/WARFRAME_Wiki",
  },
  {
    src: "https://warframe.fandom.com/wiki/Module:Ability/data?action=raw",
    dist: "wikia-Ability.lua",
    origin: "https://warframe.fandom.com",
    home: "https://warframe.fandom.com/wiki/WARFRAME_Wiki",
  },
  {
    src: "https://warframe.fandom.com/wiki/Module:Mods/data?action=raw",
    dist: "wikia-Mods.lua",
    origin: "https://warframe.fandom.com",
    home: "https://warframe.fandom.com/wiki/WARFRAME_Wiki",
    retries: 8,
  },
  {
    src: "https://warframe.huijiwiki.com/wiki/Data:UserDict.json?action=raw",
    dist: "huiji-UserDict.json",
    origin: "https://warframe.huijiwiki.com",
    home: "https://warframe.huijiwiki.com/wiki/%E9%A6%96%E9%A1%B5",
  },
  // Data:DictCY.tab 已确认 404（页面不存在），zh-CY 保持旧值
  // {
  //   src: "https://warframe.huijiwiki.com/index.php?title=Data:DictCY.tab&action=raw",
  //   dist: "huiji-CYDict.json",
  //   origin: "https://warframe.huijiwiki.com",
  //   home: "https://warframe.huijiwiki.com/wiki/%E9%A6%96%E9%A1%B5",
  // },
];

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

/** Cloudflare 挑战页特征（body 内容判定，不依赖 HTTP 状态码；含中文灰机 WAF 提示） */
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

/** 给 WebView 调用加超时：挑战页/被占用时 navigate/evaluate 可能永远不 resolve，绝不能卡死整个 fetch */
const withTimeout = <T>(p: Promise<T>, ms: number, what: string): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout: " + what)), ms))]);

/** 内容合法则保存并打印成功，否则抛错（挑战页 / 空内容 / 格式不符） */
const saveIfValid = async (t: (typeof fetchTargets)[number], data: string) => {
  if (looksLikeChallenge(data)) throw new Error("challenge page");
  if (!isValidContent(t.dist, data)) throw new Error("invalid content");
  await fs.outputFile(TMP_PREFIX + t.dist, data);
  console.log(chalk.blue("[fetch] Download"), TMP_PREFIX + t.dist, "from", t.src);
};

/** 通道 1：普通 HTTP raw（居民网络最快；数据中心 IP 大概率 403/挂起，快速失败交给 WebView） */
const downloadViaHttp = async (t: (typeof fetchTargets)[number]): Promise<boolean> => {
  const maxTry = 2;
  for (let i = 0; i < maxTry; i++) {
    try {
      const rst = await $.get(t.src, {
        headers: {
          "user-agent": UA,
          referer: "https://warframe.fandom.com/",
          accept: "*/*",
          "accept-language": "en-US,en;q=0.9",
        },
        // 403 也可能是真实数据，绝不按状态码抛错
        validateStatus: () => true,
        timeout: 12e3,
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

/** 访问站点首页解 Cloudflare 挑战。不阻塞：navigate 超时或挑战未清也继续，页内 fetch 自带 cookie 重试兜底 */
const warmUp = async (view: WebView, home: string) => {
  console.log(chalk.cyan("[webview] warming up"), home);
  try {
    await withTimeout(view.navigate(home), 20_000, "navigate");
    await sleep(2000);
  } catch (e) {
    console.log(chalk.yellow("[webview] navigate slow, continuing"), (e as Error).message);
  }
  // 短轮询看挑战是否已清（仅作日志，不决定成败）
  for (let i = 0; i < 6; i++) {
    try {
      const state = (await withTimeout(
        view.evaluate(
          `(function(){ var t = document.title || ""; var b = (document.body ? document.body.innerText.slice(0, 300) : ""); return { t: t, b: b }; })()`
        ),
        8000,
        "evaluate"
      )) as { t: string; b: string };
      if (!looksLikeChallenge(state.t + "\n" + state.b)) {
        console.log(chalk.green("[webview]"), "challenge cleared on", home);
        return;
      }
    } catch {
      // 页面仍在切换，继续等
    }
    await sleep(2000);
  }
  console.log(chalk.yellow("[webview]"), "warning: challenge may not be cleared on", home);
};

/** 通道 2：在已过挑战的页面上下文里 fetch 目标 URL（携带 cf_clearance cookie），按 body 内容判定成败 */
const downloadViaWebView = async (view: WebView, t: (typeof fetchTargets)[number]) => {
  const maxTry = t.retries ?? 5;
  for (let i = 0; i < maxTry; i++) {
    try {
      const data = (await withTimeout(
        view.evaluate(`fetch(${JSON.stringify(t.src)}, { credentials: "include" }).then(r => r.text())`),
        20_000,
        "in-page fetch"
      )) as string;
      await saveIfValid(t, data);
      return;
    } catch (e) {
      if (i === maxTry - 1) {
        console.error(chalk.red(`File ${t.src} download failed, please download manually`), (e as Error).message);
      } else {
        console.log(chalk.yellow("[fetch] retry"), t.dist, `${i + 1}/${maxTry}`, (e as Error).message);
        await sleep(3000);
      }
    }
  }
};

export default async () => {
  console.log(chalk.cyan(`[fetch] ${fetchTargets.length} targets, channel 1 = HTTP ...`));
  // 通道 1：HTTP 直下（居民网络灰机/fandom 都秒过，无需浏览器）
  const failed: (typeof fetchTargets)[number][] = [];
  for (const t of fetchTargets) {
    if (!(await downloadViaHttp(t))) failed.push(t);
  }

  // 通道 2：HTTP 失败的用真实浏览器过 Cloudflare 挑战
  if (failed.length) {
    console.log(chalk.cyan(`[fetch] ${failed.length} targets need browser (Cloudflare challenge), launching WebView...`));
    // WebView 在 Windows 默认走 Chrome 后端。profile 每次运行用独立目录：
    // 上次被杀进程残留的 Chrome 会锁住同一目录导致新实例挂死（Chrome 配置锁竞争）。
    const profileDir = "./.webview-profile-" + Date.now();
    // 顺带清理历史 profile
    for (const old of await fs.readdir(".")) {
      if (old.startsWith(".webview-profile-")) await fs.remove(old).catch(() => {});
    }
    const view = new WebView({
      width: 1280,
      height: 800,
      dataStore: { directory: profileDir },
      console: () => {},
    });
    try {
      // 按 origin 分组：先过首页挑战，再批量在页面上下文内 fetch
      const byOrigin = new Map<string, (typeof fetchTargets)[number][]>();
      for (const t of failed) {
        const list = byOrigin.get(t.origin) || [];
        list.push(t);
        byOrigin.set(t.origin, list);
      }
      for (const [origin, targets] of byOrigin) {
        await warmUp(view, targets[0].home);
        for (const t of targets) {
          await downloadViaWebView(view, t);
        }
      }
    } finally {
      view.close();
    }
  }

  // 没下成功的目标留空占位符（已有旧文件则保留），build 据此优雅跳过、不报 ENOENT；
  // 且 fetch 不清 tmp，只覆盖本次成功下载的文件
  for (const t of fetchTargets) {
    if (!(await fs.pathExists(TMP_PREFIX + t.dist))) {
      await fs.outputFile(TMP_PREFIX + t.dist, "");
      console.log(chalk.magenta("[fetch] placeholder"), TMP_PREFIX + t.dist, "(download failed)");
    }
  }
  console.log("[fetch] All Finished");
};
