import { expect, test, type Page } from "@playwright/test";

import { builtRoutes } from "../helpers/dist";

/**
 * src/unreleased/play/4x4x4.astro（言い訳キューブ）。マウスとキーボードで置け、作った形を URL で渡せる。
 * どの面を指したか・どのマスに置くか・URL の文字列は tests/unit/4x4x4.test.ts が見るので、ここでは操作とのつなぎだけを見る。
 */

const ROUTE = "/play/4x4x4/";

test.skip(!builtRoutes().includes(ROUTE), "本番モードではページを生成しない");

const count = (page: Page) => page.locator("[data-cubes-count]");
const length = (page: Page, name: "縦の数" | "横の数", value: number) =>
  page.getByRole("group", { name }).getByRole("radio", { name: String(value) });

/** 図を、上の行から b（黒）・w（白）・n（空き）で読む。 */
const view = (page: Page, name: "top" | "side") =>
  page
    .locator(`[data-cubes-view="${name}"] > span`)
    .evaluateAll((cells) =>
      cells.map((cell, i) => (i && i % 4 === 0 ? " " : "") + cell.dataset.color![0]).join(""),
    );

/** 立体の中の位置（投影と同じ単位）を、画面の座標にする。 */
const at = (page: Page, x: number, y: number) =>
  page.locator("[data-cubes-stage]").evaluate(
    (svg, [px, py]) => {
      const point = new DOMPoint(px, py).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
      return { x: point.x, y: point.y };
    },
    [x, y] as const,
  );

test("マウスで置き、ホイールで縦と横に伸ばし、作った形を URL で渡せる", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(ROUTE);
  await expect(count(page)).toHaveText("黒 0・白 0・空き 64");

  // 真上からは、床のマスが図と同じ並びに見える。左の上のマスを指す。
  await page.getByRole("button", { name: "上から" }).click();
  await expect(async () => {
    const corner = await at(page, -1.5, -1.5);
    await page.mouse.move(corner.x, corner.y);
    await expect(page.locator('[data-cubes-stage] [data-mark="place"]:not([hidden])')).toHaveCount(
      1,
      { timeout: 200 },
    );
  }).toPass();

  const scrolled = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -100);
  await expect(length(page, "縦の数", 2)).toBeChecked();
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, -100);
  await expect(length(page, "横の数", 2)).toBeChecked();
  await page.mouse.wheel(0, -100);
  await expect(length(page, "横の数", 3)).toBeChecked();
  await page.keyboard.up("Shift");
  expect(await page.evaluate(() => scrollY), "立体の上のホイールで、ページが動いた").toBe(scrolled);

  const corner = await at(page, -1.5, -1.5);
  await page.mouse.click(corner.x, corner.y);
  await expect(count(page)).toHaveText("黒 6・白 0・空き 58");
  expect(await view(page, "top")).toBe("bbbn nnnn nnnn nnnn");
  expect(await view(page, "side")).toBe("nnnn nnnn nnnb nnnb");

  // 回すだけでは置かない。
  await page.mouse.down();
  await page.mouse.move(corner.x + 60, corner.y - 60, { steps: 3 });
  await page.mouse.up();
  await expect(count(page)).toHaveText("黒 6・白 0・空き 58");

  await page.getByRole("button", { name: "共有", exact: true }).click();
  await page.getByRole("button", { name: "URL をコピー" }).click();
  await expect(page.locator("[data-cubes-share-message]")).toHaveText("URL をコピーしました");
  await page.getByRole("button", { name: "閉じる" }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/\/play\/4x4x4\/#[\w-]{17}$/);
  // アドレスバーの URL をそのまま渡しても、同じ形が開く。
  expect(page.url()).toBe(url);

  const undo = page.getByRole("button", { name: "元に戻す" });
  const redo = page.getByRole("button", { name: "やり直す" });
  await expect(redo).toBeDisabled();
  await undo.click();
  await expect(count(page)).toHaveText("黒 0・白 0・空き 64");
  expect(new URL(page.url()).hash).toBe("");
  await expect(undo).toBeDisabled();
  await redo.click();
  await expect(count(page)).toHaveText("黒 6・白 0・空き 58");
  expect(page.url()).toBe(url);
  for (const [back, forward] of [
    ["Control+z", "Control+y"],
    ["Meta+z", "Meta+Shift+Z"],
  ] as const) {
    await page.keyboard.press(back);
    await expect(count(page)).toHaveText("黒 0・白 0・空き 64");
    await page.keyboard.press(forward);
    await expect(count(page)).toHaveText("黒 6・白 0・空き 58");
  }

  // 戻したあとに別の形にしたら、前の続きにはやり直せない。
  await undo.click();
  await page.getByRole("button", { name: "全部埋める" }).click();
  await expect(count(page)).toHaveText("黒 64・白 0・空き 0");
  await expect(redo).toBeDisabled();

  // 同じタブに貼っても開く（読み込み直さず、hashchange で受け取る）。
  await page.goto(url);
  await expect(count(page)).toHaveText("黒 6・白 0・空き 58");
  await page.reload();
  await expect(count(page)).toHaveText("黒 6・白 0・空き 58");
  expect(await view(page, "top")).toBe("bbbn nnnn nnnn nnnn");
});

/** PNG の大きさと、黒いキューブの色の画素の数。 */
const readImage = (page: Page, source: "preview" | "clipboard" | "shared") =>
  page.evaluate(async (from) => {
    const sources = {
      preview: async () =>
        (await fetch(document.querySelector<HTMLImageElement>("[data-cubes-preview]")!.src)).blob(),
      clipboard: async () => (await navigator.clipboard.read())[0]!.getType("image/png"),
      shared: async () => (window as unknown as { shared: ShareData }).shared.files![0]!,
    };
    const image = await sources[from]();
    const bitmap = await createImageBitmap(image);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    canvas.drawImage(bitmap, 0, 0);
    const { data } = canvas.getImageData(0, 0, bitmap.width, bitmap.height);
    let black = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] === 0x1a && data[i + 1] === 0x1a && data[i + 2] === 0x1f) black++;
    }
    return { type: image.type, width: bitmap.width, height: bitmap.height, black };
  }, source);

test("今の形の画像と URL を見せ、コピー・保存・アプリでの共有ができる", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (data) => void Object.assign(window, { shared: data });
  });
  await page.goto(ROUTE);
  const openShare = page.getByRole("button", { name: "共有", exact: true });
  const dialog = page.getByRole("dialog", { name: "この形を共有" });
  const preview = dialog.getByRole("img", { name: "今の形を" });
  const url = dialog.getByRole("textbox", { name: "URL" });
  // 上からと横からの図（216px 四方が2つ）が、境目の線を除いて黒い。
  const full = 216 * 216 * 2 * 0.8;

  await expect(preview).toBeHidden();
  await openShare.click();
  await expect(preview).toBeVisible();
  await expect(url).toHaveValue(page.url());
  expect((await readImage(page, "preview")).black).toBeLessThan(full);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // 開き直すと、今の形に替わる。
  await page.getByRole("button", { name: "全部埋める" }).click();
  await expect(count(page)).toHaveText("黒 64・白 0・空き 0");
  await openShare.click();
  await expect(preview).toBeVisible();
  // 開いているあいだは、見せている画像と形が食い違わないよう、後ろの形を変えない。
  await page.keyboard.press("Control+z");
  await expect(count(page)).toHaveText("黒 64・白 0・空き 0");
  const image = await readImage(page, "preview");
  expect(image).toMatchObject({ type: "image/png", width: 1200, height: 675 });
  expect(image.black).toBeGreaterThan(full);

  await expect(url).toHaveValue(/#[\w-]{17}$/);
  await expect(url).toHaveValue(page.url());
  // 手でコピーしやすいよう、クリックで全部を選ぶ。
  await url.click();
  expect(
    await url.evaluate((field: HTMLInputElement) =>
      field.value.slice(field.selectionStart!, field.selectionEnd!),
    ),
  ).toBe(page.url());
  // ドラッグで選んで、ダイアログの外で離しても閉じない。
  await url.hover();
  await page.mouse.down();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(dialog).toBeVisible();

  const copy = page.getByRole("button", { name: "画像をコピー" });
  await copy.click();
  await expect(page.locator("[data-cubes-share-message]")).toHaveText("画像をコピーしました");
  // 押したボタンだけが、しばらくチェックの絵に替わり、元に戻る。
  await expect(page.locator("[data-cubes-done]")).toHaveCount(1);
  await expect(copy.locator(".done")).toBeVisible();
  await expect(copy.locator(".idle")).toBeVisible();
  await expect(copy.locator(".done")).toBeHidden();
  expect(await readImage(page, "clipboard")).toEqual(image);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "画像を保存" }).click();
  expect((await download).suggestedFilename()).toBe("4x4x4.png");

  await page.getByRole("button", { name: "アプリで共有" }).click();
  await page.waitForFunction(() => "shared" in window);
  expect(await page.evaluate(() => (window as unknown as { shared: ShareData }).shared.text)).toBe(
    `言い訳キューブ\n${page.url()}`,
  );
  expect(await readImage(page, "shared")).toEqual(image);

  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
});

test("立体にマウスを乗せているあいだ、スペースで色が、Shift＋スペースでツールが替わる", async ({
  page,
}) => {
  await page.goto(ROUTE);
  const choice = (name: "ツール" | "色", option: string) =>
    page.getByRole("group", { name, exact: true }).getByRole("radio", { name: option });
  const board = page.getByRole("application", { name: "組み立てている立体" });

  // 直前にクリックしたボタンは、スペースで押されない。
  await page.getByRole("button", { name: "選んだ色で全部埋める" }).click();
  await expect(count(page)).toHaveText("黒 64・白 0・空き 0");
  await page.getByRole("button", { name: "元に戻す" }).click();
  await page.getByRole("button", { name: "選んだ色で全部埋める" }).click();
  await board.hover();
  const scrolled = await page.evaluate(() => scrollY);
  await page.keyboard.press("Space");
  await expect(choice("色", "白")).toBeChecked();
  await expect(count(page)).toHaveText("黒 64・白 0・空き 0");
  await page.keyboard.press("Shift+Space");
  await expect(choice("ツール", "塗る")).toBeChecked();
  // 案内のクリックの説明は、選んでいるツールに合わせて替わる。
  const click = page.getByRole("listitem").filter({ hasText: /^\s*クリック/ });
  await expect(click).toHaveText(/塗る$/);
  await board.click();
  await expect(count(page)).toHaveText("黒 63・白 1・空き 0");
  await page.keyboard.press("Shift+Space");
  await expect(choice("ツール", "消す")).toBeChecked();
  await board.click();
  await expect(count(page)).toHaveText("黒 63・白 0・空き 1");
  await page.keyboard.press("Shift+Space");
  await expect(choice("ツール", "置く")).toBeChecked();
  await expect(click, "案内がキーボード用に替わった").toBeVisible();
  await expect(click).toHaveText(/置く$/);
  await page.keyboard.press("Space");
  await expect(choice("色", "黒")).toBeChecked();
  expect(await page.evaluate(() => scrollY), "スペースで、ページが動いた").toBe(scrolled);

  // Tab で選んだボタンは、マウスが立体の上にあっても、スペースで押せる。
  await page.getByRole("button", { name: "元に戻す" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Space");
  await expect(count(page)).toHaveText("黒 63・白 1・空き 0");
  await expect(choice("色", "黒")).toBeChecked();
});

test("キーボードだけで置いて消せ、途中で切れた URL では、そのことを伝える", async ({ page }) => {
  await page.goto(`${ROUTE}#AAAA`);
  await expect(page.locator("[data-cubes-message]")).toContainText("読めませんでした");
  await expect(count(page)).toHaveText("黒 0・白 0・空き 64");

  const board = page.getByRole("application", { name: "組み立てている立体" });
  const cursor = page.locator("[data-cubes-cursor]");
  const floor = page.locator('[data-cubes-stage] [data-kind="floor"]').first();
  const initial = await floor.getAttribute("points");
  await board.focus();
  await page.keyboard.press("ArrowRight");
  await expect(cursor).toHaveText("左から1、奥から4、下から1、空き");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("PageUp");
  await page.keyboard.press("Space");
  await expect(cursor).toHaveText("白");
  await page.keyboard.press("Space");
  await expect(cursor).toHaveText("黒");
  await page.keyboard.press("Enter");
  await expect(cursor).toHaveText("左から2、奥から3、下から2、黒");
  await expect(count(page)).toHaveText("黒 1・白 0・空き 63");
  expect(await view(page, "top")).toBe("nnnn nnnn nbnn nnnn");
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(cursor).toHaveText("左から2、奥から3、下から2、黒");
  await page.keyboard.press("Delete");
  await expect(count(page)).toHaveText("黒 0・白 0・空き 64");
  await page.keyboard.press("Tab");
  await expect(board).not.toBeFocused();

  // 図を押すとその向きから見え、もう一度押すと、はじめの向きに戻る。
  const top = page.getByRole("button", { name: "上から" });
  const turned = await floor.getAttribute("points");
  await top.press("Enter");
  await expect(top).toHaveAttribute("aria-pressed", "true");
  const flat = await floor.getAttribute("points");
  await top.press("Enter");
  await expect(top).toHaveAttribute("aria-pressed", "false");
  await expect(floor).toHaveAttribute("points", initial!);
  expect(new Set([initial, turned, flat]).size).toBe(3);
});
