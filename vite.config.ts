import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const versionToken = pkg.version.replace(/\./g, "");

const sdkSrc = "https://live.zwidgets.com/js-sdk/1.2/ZohoEmbededAppSDK.min.js";

export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    {
      name: "zoho-sdk-before-bundle",
      transformIndexHtml: {
        order: "post",
        handler(html: string) {
          const sdk = `<script src="${sdkSrc}"></script>`;
          let next = html.replace(sdk, "");
          const cssMatch = next.match(/<link rel="stylesheet" crossorigin href="\.\/assets\/styles-[^"]+">/);
          const css = cssMatch?.[0] ?? "";
          if (css) next = next.replace(css, "");
          const moduleAt = next.search(/<script type="module"/);
          if (moduleAt === -1) return html;
          const insert = `${sdk}\n    ${css ? `${css}\n    ` : ""}`;
          return `${next.slice(0, moduleAt)}${insert}${next.slice(moduleAt)}`;
        },
      },
    },
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "assets",
    rollupOptions: {
      output: {
        entryFileNames: `assets/widget-${stamp}-v${versionToken}-[hash].js`,
        chunkFileNames: `assets/chunk-${stamp}-v${versionToken}-[name]-[hash].js`,
        assetFileNames: (info) => {
          const name = info.names?.[0] ?? info.name ?? "";
          if (name.endsWith(".css")) return `assets/styles-${stamp}-v${versionToken}-[hash].css`;
          return `assets/${stamp}-v${versionToken}-[name]-[hash][extname]`;
        },
      },
    },
  },
});
