/**
 * 「今週の配信スケジュール」動画の videoId。docs/adr/0004-schedule-thumbnail.md。
 *
 * 本人が概ね週替わりで更新する、スケジュール表を掲げた配信の動画ID。
 * タイトル・サムネイルは YouTube 側で更新されるが、動画自体（URL）は
 * 使い回されている運用（2026-09-09 時点で確認)。差し替わったときは
 * この1行を書き換える。
 */
export const SCHEDULE_VIDEO_ID = "HlrD3dR_Xh8";

/**
 * oEmbed が作者名を返さないときに、出典の行に出す名前（ADR-0004「出典の行に作者名を出す」）。
 * 待機所の oEmbed は作者名を返さない（RRNNM-106）が、上の動画は手で置いていて、いつもご本人のチャンネルにある。
 */
export const SCHEDULE_AUTHOR = "瑠璃野ねも";

/**
 * schedule-oembed.ts ではなくここに置くのは、コンポーネントがビルド時の取得のモジュールを値として
 * 読まずに済むようにするため（型だけ読めば、実行時には何も入らない）。
 */
export const WATCH_URL = `https://www.youtube.com/watch?v=${SCHEDULE_VIDEO_ID}`;

/** カードに敷く画像。差し替えても URL は変わらない（ADR-0004）。 */
export const MAXRES_URL = `https://i.ytimg.com/vi/${SCHEDULE_VIDEO_ID}/maxresdefault.jpg`;

/**
 * 差し替わったかを Worker が見る画像（ADR-0035「「変わった」は、サムネイルの差し替えだけで見る」）。maxresdefault ではなく
 * こちらを見るのは、maxresdefault は動画によっては無く、無いと黙って検知が止まるため。
 */
export const HQ_URL = `https://i.ytimg.com/vi/${SCHEDULE_VIDEO_ID}/hqdefault.jpg`;

/** 更新の通知に載せる画像（120×90。ADR-0035「通知に、サムネイルを載せる」）。 */
export const DEFAULT_URL = `https://i.ytimg.com/vi/${SCHEDULE_VIDEO_ID}/default.jpg`;

/**
 * サムネイルの URL のクエリ `t` が変わる間隔。番号は端末の時計から作るので、時計のずれた端末では外れうる
 * （長さの理由は ADR-0004「サムネイルの URL にクエリを付ける」。外れうることも、同じ節で受け入れている）。
 */
export const T_WINDOW_MS = 5 * 60_000;
