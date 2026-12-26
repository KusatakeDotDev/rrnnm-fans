/**
 * 配信スケジュールの更新の通知を受ける Service Worker（ADR-0035「Service Worker は、押した人にだけ登録し、push だけを受け持つ」）。
 * トップの今週の配信予定のカードのスイッチで、通知を受け取るにしたときだけ登録される。
 *
 * **Worker が、決まったパス（SERVICE_WORKER_PATH）で返す。** ビルドが名前にフィンガープリントを付けると、Release のたびに
 * パスが変わり、ブラウザが登録したパスを取り直すと 404 になる。中身を文字列で持つのは、ScheduleCard.tsx の LOAD_THUMBNAIL と同じく、ブラウザで
 * そのまま動かすため（Worker のバンドルは、関数の中に名前を残すための呼び出しを差し込む）。
 */
import { NOTIFICATION_BODY, NOTIFICATION_TITLE, NOTIFICATION_URL } from "../src/data/notify";
import { DEFAULT_URL } from "../src/data/schedule";

/**
 * - push は中身が無いので、決まった文を出す。Safari は、push を受けて通知を出さないと、通知の許可を取り消すので、
 *   いつも出す（ADR-0035「push に中身を持たせない」）
 * - `tag` を同じにして、まだ見ていない通知があれば置き換える。週に1回の知らせを、溜めて並べないため。`renotify` を付けるのは、
 *   付けないと置き換えが音も振動も無く行われ、同じ文なので、新しく更新されたことに気づけないため
 * - `badge`（Android のステータスバーに出る）は、画像の形（アルファ）だけが使われ、1色で塗られる。favicon は背景の四角ごと
 *   塗られて四角になるので、四角を抜き、花がほかの形とつながらないよう周りを空けたもの（public/badge.png）を渡す
 * - `image` に時刻のクエリを付けるのは、YouTube のエッジが、クエリ無しの URL に差し替える前の画像を返し続けうるため
 *   （ADR-0004「サムネイルの URL にクエリを付ける」）
 * - `fetch` は受けない。ページの配り方を変えないため（スコープにはページを置かない。SERVICE_WORKER_SCOPE）
 * - 新しいバージョンは、待たずに入れ替える（skipWaiting）。ページのリクエストを受けないので、入れ替えても開いているページは変わらない
 */
export const SERVICE_WORKER_SOURCE = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification(${JSON.stringify(NOTIFICATION_TITLE)}, {
    body: ${JSON.stringify(NOTIFICATION_BODY)},
    icon: '/favicon-192.png',
    badge: '/badge.png',
    image: ${JSON.stringify(`${DEFAULT_URL}?t=`)} + Date.now(),
    lang: 'ja',
    tag: 'schedule',
    renotify: true,
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(${JSON.stringify(NOTIFICATION_URL)}));
});
`;

export function serviceWorkerResponse(): Response {
  return new Response(SERVICE_WORKER_SOURCE, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      // 中身は Release で替わるので、古いものを覚えさせたままにしない。
      "cache-control": "no-cache",
    },
  });
}
