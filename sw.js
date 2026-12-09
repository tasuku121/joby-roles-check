/* オフラインで起動するためのキャッシュ（アプリのファイルだけ。スタッフのデータはここに入れない）
 * ファイルを直したら VERSION を上げる */
const VERSION = 'ken-salon-roles-11';
const FILES = ['./', './index.html', './manifest.webmanifest', './css/app.css', './icons/icon.svg',
  './js/ladder.js', './js/model.js', './js/vault.js', './js/lockbox.js', './js/i18n.js', './js/xlsx.js', './js/app.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 同じ場所のファイルだけ扱う。つながれば、ブラウザの一時保存も通さずに最新を取る。つながらなければキャッシュで起動する
// （だから VERSION を上げ忘れても、ネットにつながれば最新版が出る。上げると、古いキャッシュがすぐ消える）
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
