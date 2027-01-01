import fetch from "./fetch";
import build from "./build";
import clean from "./clean";
import { MANIFEST_FILE, writeManifest } from "./manifest";

const main = async () => {
  if (process.argv[2] === "fetch") {
    await fetch();
  } else if (process.argv[2] === "clean") {
    await clean();
  } else if (process.argv[2] === "manifest") {
    const manifest = await writeManifest();
    console.log(`[manifest] wrote ${MANIFEST_FILE}: ${manifest.fileCount} files, dataVersion=${manifest.dataVersion}`);
    console.log(`[manifest] weapons.data sha256=${manifest.files["weapons.data"].sha256}`);
    console.log(`[manifest] integrity=${manifest.integrity}`);
  } else {
    await build(process.argv[2] === "dev" || process.argv[3] === "fast");
  }
};

main()
  .then(() => process.exit(0))
  .catch(e => {
    console.error(e);
    process.exit(1);
  });
