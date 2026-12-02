#!/usr/bin/env node
/**
 * Masam'ı TEK bir HTML dosyası olarak üretir (sunucu gerekmez, çift tıklayınca açılır).
 *   • JS: esbuild ile tek pakete (React + tüm ekranlar + kayıtlı örnek veriler)
 *   • CSS: Tailwind derlemesi
 *   • İkon yazı tipi (Material Symbols) dosyaya gömülür → internetsiz de ikonlar görünür
 * Çıktı: ../../Masam.html  (repo kökü)
 *
 * Kullanım: npm run build:static
 * Örnek verileri yenilemek için önce (backend açıkken): node scripts/record-fixtures.mjs
 */
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "../../Masam.html");
const cacheDir = resolve(root, "scripts/.cache");
mkdirSync(cacheDir, { recursive: true });

// 1) JavaScript
const js = await build({
  entryPoints: [resolve(root, "src/static/main.tsx")],
  bundle: true, write: false, minify: true, format: "iife", platform: "browser", target: ["es2020"],
  jsx: "automatic", loader: { ".json": "json" }, tsconfig: resolve(root, "tsconfig.json"), legalComments: "none",
  alias: {
    "next/link": resolve(root, "src/static/shims/next-link.tsx"),
    "next/navigation": resolve(root, "src/static/shims/next-navigation.ts"),
  },
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_STATIC_DEMO": '"1"',
    "process.env.NEXT_PUBLIC_API_URL": "undefined",
    "process.env.NEXT_PUBLIC_EVAL_SOURCE": '"mock"',
    "process.env.NEXT_PUBLIC_SESTEK_API_URL": "undefined",
  },
  logLevel: "warning",
});
const bundle = js.outputFiles[0].text;

// 2) CSS (Tailwind)
const css = execFileSync(resolve(root, "node_modules/.bin/tailwindcss"), ["-i", "src/app/globals.css", "-c", "tailwind.config.ts", "--minify"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

// 3) İkon yazı tipi (ilk çalıştırmada indirilir, sonra önbellekten)
async function iconFontCss() {
  const fontFile = resolve(cacheDir, "material-symbols.woff2");
  if (!existsSync(fontFile)) {
    const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
    const cssText = await (await fetch("https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block", { headers: { "User-Agent": ua } })).text();
    const url = cssText.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
    if (!url) throw new Error("Material Symbols yazı tipi adresi bulunamadı");
    writeFileSync(fontFile, Buffer.from(await (await fetch(url)).arrayBuffer()));
  }
  const b64 = readFileSync(fontFile).toString("base64");
  return `@font-face{font-family:'Material Symbols Outlined';font-style:normal;font-weight:100 700;font-display:block;src:url(data:font/woff2;base64,${b64}) format('woff2')}` +
    `.material-symbols-outlined{font-family:'Material Symbols Outlined';font-weight:normal;font-style:normal;font-size:24px;line-height:1;letter-spacing:normal;text-transform:none;display:inline-block;white-space:nowrap;word-wrap:normal;direction:ltr;-webkit-font-feature-settings:'liga';-webkit-font-smoothing:antialiased}`;
}
const icons = await iconFontCss();

const favicon = `data:image/svg+xml,${encodeURIComponent(readFileSync(resolve(root, "src/app/icon.svg"), "utf8"))}`;
const safeJs = bundle.replace(/<\/script/gi, "<\\/script");

const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Masam</title>
<meta name="description" content="Masam — çağrı merkezi operasyon, eğitim, çağrı değerlendirme ve koçluk platformu (çevrimdışı demo)" />
<link rel="icon" href="${favicon}" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Spline+Sans+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
<style>${icons}</style>
<style>${css}</style>
</head>
<body class="bg-surface text-on-surface font-body antialiased">
<div id="root"></div>
<script>${safeJs}</script>
</body>
</html>`;

writeFileSync(out, html);
console.log(`✓ ${out} (${(html.length / 1024 / 1024).toFixed(1)} MB)`);
