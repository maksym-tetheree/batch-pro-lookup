import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const manifestPath = new URL("../plugin-manifest.json", import.meta.url);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.version = pkg.version;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
copyFileSync(new URL("../dist/index.html", import.meta.url), new URL("../dist/widget.html", import.meta.url));
console.log(`Widget package ready at version ${pkg.version}`);
