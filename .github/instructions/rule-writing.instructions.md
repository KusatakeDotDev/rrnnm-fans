---
applyTo: "CLAUDE.md,.claude/**,.github/copilot-instructions.md,.github/instructions/**"
---

# 決まりの置き場所と書き方

CLAUDE.md・`.claude/`・`.github/` の指示ファイル・docs に、ルールを足す・直す・移すときの決まり。

## 決まりの置き場所

### 文章のルールにする前に、書かずに済むかを見る

文章のルールは、長くなるほど守られにくく、守ったかも機械では確かめられないため。

- 機械で見分けられるものは、lint（`vite.config.ts` の Oxlint・`stylelint.config.mjs`）・テスト・`.claude/settings.json` の permissions か hook で守り、なぜは違反のメッセージかそばのコメントに書く
- コードや設定を読めば分かることと、「丁寧に」「必ず確認する」のような一般の心がけは書かない
- 守られないルールに、強調（IMPORTANT・絶対に）や例を足さない。短くするか、機械で守るほうに移す
- 出どころ: RRNNM-36・https://claude.dev/blog/rethinking-claude-code-best-practices/

### 決まりは、誰が当てはめるかと、いつ当てはめるかで分けて置く

| 決まり | 置き場所 |
| --- | --- |
| 書く側もレビューする側も、いつも当てはめる | CLAUDE.md |
| 書く側もレビューする側も、特定のファイルを触るときだけ当てはめる | `.github/instructions/<名前>.instructions.md`（`applyTo:`）。Claude Code 向けには、同じ範囲の `paths:` を付けた `.claude/rules/<名前>.md` から、そのファイルを指す |
| Claude Code だけが、特定の作業のときに使う手順 | `.claude/skills/<名前>/SKILL.md` |
| Claude Code だけが、特定のファイルを触るときに当てはめる | `.claude/rules/<名前>.md`（`paths:` あり） |
| Claude Code だけが、いつも当てはめる | `.claude/rules/<名前>.md`（`paths:` なし） |
| レビューする側だけ | `.github/copilot-instructions.md` |

Copilot のコードレビューは CLAUDE.md・`.github/copilot-instructions.md`・当てはまる `.github/instructions/` を読むが `.claude/` は読まず、Claude Code は CLAUDE.md・`.claude/` を読むが `.github/` は読まないため。そのうえで、毎回読み込まれる CLAUDE.md と `paths:` の無い rule を、その場面でしか使わない決まりで埋めないため。

- 見直す条件: Copilot のコードレビューが `.claude/` を読むようになったとき、または CLAUDE.md を読まなくなったとき。Claude Code が `.github/instructions/` を読むか、`paths:` 付きの rule の中の `@import` を展開するようになったとき（指す rule を挟まずに済む）
- 出どころ: RRNNM-105・RRNNM-107・ADR-0030

### 指す rule は、「そのファイルで何をするときに読むか」を条件にして書く

条件が無いと、関係の無い作業でそのファイルを開いただけで読みに行き、読み込む分が増えるため。

- 出どころ: RRNNM-107

## ルールの書き方

ルールを書くときの形。出どころ: ADR-0012

```
### <ルールを1文で>

<なぜ: 何を防ぐ・守るためか。1〜2文>

- 見直す条件: <どの前提が崩れたら外すか>（あれば）
- 出どころ: <#PR・Issue の番号、または ADR-番号>
```

- **なぜを1〜2文で書けないルールは、消す候補にする。** 意味の分からないルールに縛られないため
- **なぜは、ルールを作るときに書く。** 後からは取り出せない
- **出どころは、PR・Issue・ADR の番号で書く。** `git blame` は、文を移したコミットを指して辿れないことがある。手元のメモ（`review-threads.local.md` など）は、ほかの人も CI も読めないので指さない。番号の書き方は CLAUDE.md「参照の書き方」に従う
- **見直す条件は、前提が外の具体的なもの（道具や仕様の動き、バージョン、料金や時間など、変わったかを外から確かめられるもの）に頼るルールにだけ書く。** そのときだけ、前提が崩れたことに外から気付けるため。出どころ: RRNNM-36
- **ルールは、この節のように「ルール。なぜ」の箇条で並べてもよい。** 見出しが増えすぎないため。出どころは、同じなら頭に1つ、違うものが混ざるなら箇条の終わりに書く。見直す条件は、なぜの後ろに書く
- **CLAUDE.md・`.claude/`・`.github/` の指示ファイル・docs・ADR のどれにも、追記は足さない。** 本文を今に合わせて書き換える。どれも今の姿を書く場所で、経緯は PR（ADR は末尾の「経緯」）が持つため

具体的な話は、ルールの本文に足さず、次の場所に置いて番号やパスで指す。本文に溜まると、どれがルールなのか読み取れなくなる。

| 具体的な話 | 置き場所 |
| --- | --- |
| 案を比べて決めたこと | ADR |
| 事故や実測から生まれたルールの経緯 | 起きた PR・Issue |
| 今の動き方・設定の細かいところ | コードそのもの（型・構造・テスト）か docs。コードのコメントに書けるものは CLAUDE.md「コードのコメント」に従う |
| 手順（コマンド） | `docs/OPERATIONS.md` など。CLAUDE.md からは指すだけ |

ADR は `docs/README.md` の「ADR の書き方」に従う。

docs の今あるルール（ADR を除く。ADR は上のとおり）は、触るときにこの形に直す。一度に直すと、差分が大きくなり、経緯もまとめて見えなくなるため。
