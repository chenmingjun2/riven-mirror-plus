import fs from "node:fs";
import path from "node:path";
import protobuf from "protobufjs";

/**
 * Bun 测试没有 Vite 的 .data/.proto 插件和浏览器存储，这里只补齐加载 Codex 所需的边界。
 * 断言仍然跑在应用实际使用的类与数据上。
 */
export async function loadRuntime() {
  const g = globalThis as any;
  g.window ||= g;
  g.localStorage ||= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  // Codex 初始化会为数据里尚未翻译的 weaponmode 打几百条提示；测试只屏蔽初始化期间的 warn，异常仍会抛出。
  const warn = console.warn;
  const log = console.log;
  console.warn = () => {};
  console.log = () => {};
  try {
    const root = await protobuf.load(path.resolve("data/src/proto/weapon.proto"));
    const Weapons = root.lookupType("Weapons");
    const bytes = fs.readFileSync(path.resolve("data/dist/weapons.data"));
    const decoded = Weapons.toObject(Weapons.decode(bytes), { arrays: true, objects: true });
    const [codex, gun, melee, rivenmod, ampbuild, modularbuild] = await Promise.all([
      import("../../src/warframe/codex/index"),
      import("../../src/warframe/gunmodbuild"),
      import("../../src/warframe/meleemodbuild"),
      import("../../src/warframe/rivenmod"),
      import("../../src/warframe/ampbuild"),
      import("../../src/warframe/modularbuild"),
    ]);
    codex.WeaponDatabase.load(decoded.weapons as any);
    codex.RivenDatabase.reload();
    return {
      ...codex,
      ...rivenmod,
      GunModBuild: gun.GunModBuild,
      MeleeModBuild: melee.MeleeModBuild,
      AmpModBuild: ampbuild.AmpModBuild,
      KitgunModBuild: modularbuild.KitgunModBuild,
      ZawModBuild: modularbuild.ZawModBuild,
    };
  } finally {
    console.warn = warn;
    console.log = log;
  }
}
