import type { StorybookConfig } from "@storybook/react-vite";

import { cssTarget } from "../src/styles/browser-targets.mjs";

// コンポーネントの一覧（Issue rurino-nemo-fansite#96）。サイトのビルドとは別に、src/components の .tsx を React のまま描く。
// Astro の設定は読まない。ルートの vite.config.ts は読み込まれるが、Vite+ の lint と整形の設定だけなので、Vite の設定はここで足す。
// .storybook/ はドットのディレクトリで tsconfig.json の `**/*` に入らないので、include に名指しで足して型検査に入れている。
const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  // a11y: story ごとに axe を回す。テストとしては pnpm test:storybook で回す（vitest.storybook.config.ts）。
  // docs: デザイントークンのページ（stories/Tokens.mdx）を描く。
  // addon-vitest はここに入れない。入れると一覧にテストを回す欄が出るが、その欄は決まった名前の設定
  // （vitest.config.* など）からしか storybookTest を探さず、vitest.storybook.config.ts を見つけられない。
  // テストのほうは vitest.storybook.config.ts が storybookTest を直接読むので、ここに無くても回る。
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  // story は src/components に置かない。あそこの .tsx は全部がコンポーネントとして数えられ、
  // 同じ名前の story を求められる（tests/repo/story-coverage.test.ts）。
  stories: ["../stories/**/*.mdx", "../stories/**/*.stories.tsx"],
  core: { disableTelemetry: true },
  // Controls（args を変えて描き直す欄）は出さない。story は見本を render で描いて args を使わないので、
  // 欄で値を変えても画面が変わらず、壊れているように見える。
  features: { controls: false },
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    // ADR-0025「ブラウザの下限は1か所に書き、サイトと Storybook に同じ値を渡す」。
    build: { ...viteConfig.build, cssTarget },
  }),
};

export default config;
