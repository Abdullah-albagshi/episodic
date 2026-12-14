// Moves assets that `expo export -p web` writes under dist/assets/node_modules
// (icon fonts from @expo/vector-icons, images from packages) to
// dist/assets/vendor, and rewrites the references in the build.
//
// Vercel and Cloudflare Pages skip any folder named node_modules when they
// upload the build, so without this the icon fonts 404 and icons render blank.
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dist = process.argv[2] ?? "dist";
const from = join(dist, "assets", "node_modules");
if (!existsSync(from)) process.exit(0);
renameSync(from, join(dist, "assets", "vendor"));

const textExt = /\.(js|html|json|css|map|webmanifest)$/;
let files = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (textExt.test(name)) {
      const s = readFileSync(p, "utf8");
      const out = s.replaceAll("/assets/node_modules/", "/assets/vendor/");
      if (out !== s) {
        writeFileSync(p, out);
        files++;
      }
    }
  }
}
walk(dist);
console.log(`fix-web-assets: moved assets/node_modules -> assets/vendor, updated ${files} file(s)`);
