import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const versionToken = pkg.version.replace(/\./g, "");

export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: "app",
    emptyOutDir: true,
    assetsDir: "assets",
    rollupOptions: {
      output: {
        entryFileNames: `assets/widget-${stamp}-v${versionToken}.js`,
        chunkFileNames: `assets/chunk-${stamp}-v${versionToken}-[name].js`,
        assetFileNames: (info) => {
          const name = info.names?.[0] ?? info.name ?? "";
          if (name.endsWith(".css")) return `assets/styles-${stamp}-v${versionToken}.css`;
          return `assets/${stamp}-v${versionToken}-[name][extname]`;
        },
      },
    },
  },
});
