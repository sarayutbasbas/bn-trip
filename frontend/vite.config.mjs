import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  root: "frontend",
  // The supported PWA browsers all use WOFF2. Avoid downloading the legacy
  // duplicate of every weight during offline installation.
  plugins: [
    {
      name: "local-reader-boot",
      transformIndexHtml() {
        return [
          {
            tag: "script",
            injectTo: "head-prepend",
            children: readFileSync("frontend/reader-boot.js", "utf8"),
          },
        ];
      },
    },
    {
      name: "offline-woff2",
      enforce: "pre",
      transform(css, id) {
        if (!id.includes("/@fontsource/") || !id.endsWith(".css")) return;
        return css.replace(
          /(format\(['"]woff2['"]\)),\s*url\([^)]+\.woff\) format\(['"]woff['"]\)/g,
          "$1",
        );
      },
    },
  ],
  publicDir: "../public",
  envDir: false,
  resolve: {
    alias: {
      "@": resolve("."),
      ...Object.fromEntries(
        ["navigation", "link", "image", "dynamic"].map((name) => [
          "next/" + name,
          resolve("frontend/" + name + ".tsx"),
        ]),
      ),
    },
  },
  build: { outDir: "../dist", emptyOutDir: true, assetsDir: "bundle" },
  preview: {
    host: "0.0.0.0",
    port: 8001,
    strictPort: true,
    proxy: { "/api/": { target: "http://app:8001", xfwd: true } },
  },
});
