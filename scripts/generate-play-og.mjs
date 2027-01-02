/**
 * ミニゲームのページの OGP の画像（src/pages/play/_<slug>/og.png）を、一覧（/play/）のカードの絵から作り直す。
 *
 * `pnpm og:play [slug...] [--url http://localhost:4321/play/]`。**手動で実行するスクリプト**で、先に `pnpm dev` などで
 * 一覧を配っておき、生成した PNG をコミットする。カードの絵を変えたときと、ゲームを足したときに回す。slug を省くと全部を作る。
 *
 * ブラウザで撮るのは、カードの絵が CSS のトークンと webfont で描かれていて、SVG のままでは sharp で同じ絵にならないため。
 */
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { chromium } from "playwright";
import sharp from "sharp";

import { OG_IMAGE } from "../src/layouts/og-image.ts";

const PAGES = fileURLToPath(new URL("../src/pages/play/", import.meta.url));

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: { url: { type: "string", default: "http://localhost:4321/play/" } },
});

/**
 * サイトの1枚（og-image-svg.ts）と同じ地・枠・影を、同じ倍率で付ける。
 * 幅と translate は、枠と絵が整数の座標に乗る値。端数が出ると、枠の縁がにじむ。
 */
const FRAME_CSS = `
  html { overflow: hidden; }
  body {
    --dot-gap: 42px;
    display: grid;
    place-items: center;
    height: 100vh;
    margin: 0;
  }
  body::before {
    background-image: radial-gradient(
      var(--color-decor) calc(var(--dot-radius) * 1.5),
      transparent calc(var(--dot-edge) * 1.5)
    ) !important;
  }
  body > .art {
    box-sizing: border-box;
    width: 860px;
    border-width: calc(var(--border-card) * 1.5) !important;
    border-radius: calc(var(--radius-card) * 1.5) !important;
    /* box-shadow は枠の下を切り抜くので、角に地の色の線が出る。 */
    filter: drop-shadow(calc(var(--offset-card) * 1.5) calc(var(--offset-card) * 1.5) 0 var(--color-outline));
    translate: -7px -7px;
  }
  /* 開発サーバーのツールバーは、ページを読んだあとに付くので、要素を消すのではなく隠す。 */
  astro-dev-toolbar { display: none !important; }
`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: OG_IMAGE.width, height: OG_IMAGE.height },
  });
  await page.goto(args.url);
  const listed = await page
    .locator("a.game")
    .evaluateAll((links) => links.map((link) => new URL(link.href).pathname.split("/").at(-2)));
  const slugs = positionals.length > 0 ? positionals : listed;
  const unknown = slugs.filter((slug) => !listed.includes(slug));
  if (slugs.length === 0 || unknown.length > 0)
    throw new Error(`一覧（${args.url}）にカードが無い: ${unknown.join("・") || "1枚も無い"}`);

  for (const slug of slugs) {
    const dir = path.join(PAGES, `_${slug}`);
    if (!existsSync(dir)) throw new Error(`${dir} が無い`);
    await page.goto(args.url);
    await page.addStyleTag({ content: FRAME_CSS });
    await page.evaluate(async (href) => {
      const art = document.querySelector(`a.game[href="${href}"] .art`);
      document.body.replaceChildren(art);
      const chars = art.textContent.trim();
      const { fontWeight, fontFamily } = getComputedStyle(art.querySelector("text") ?? art);
      if (chars) await document.fonts.load(`${fontWeight} 40px ${fontFamily}`, chars);
      await document.fonts.ready;
      await Promise.all(
        [...art.querySelectorAll("image")].map(async (image) => {
          const loaded = new Image();
          loaded.src = image.href.baseVal;
          await loaded.decode();
        }),
      );
    }, `/play/${slug}/`);
    const png = await sharp(await page.screenshot({ animations: "disabled" }))
      .png({ compressionLevel: 9, palette: true })
      .toBuffer();
    const out = path.join(dir, "og.png");
    writeFileSync(out, png);
    console.log(
      `${path.relative(process.cwd(), out)}（${(png.length / 1024).toFixed(1)} KiB）を書いた`,
    );
  }
} finally {
  await browser.close();
}
