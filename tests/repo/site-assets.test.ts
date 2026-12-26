import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";

import * as siteAssets from "../../src/components/site-assets";

describe("src/components/site-assets.ts — コンポーネントが使う画像のパス", () => {
  it("指している画像が public/ にある", () => {
    const paths = Object.values(siteAssets);
    expect(paths.length).toBeGreaterThan(0);
    const missing = paths.filter(
      (path) => !existsSync(fileURLToPath(new URL(`../../public${path}`, import.meta.url))),
    );
    expect(missing).toEqual([]);
  });
});
