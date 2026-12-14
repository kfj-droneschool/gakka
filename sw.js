// 電波のない所でも開けるように、画面と問題のファイルを端末にしまっておく（ドローン手帳 v12 と同じ作り）
const CACHE = "kfj-gakka-v2"; // 2026-12-15 模試の残り時間の直し
const FILES = ["./", "./index.html", "./mondai.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./kfj-logo.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 画面（index.html）と問題（mondai.js）は、まず新しい版を取りに行く。電波が無い・遅い（3.5秒）ときだけ、端末にしまった版を出す
  const own = url.origin === self.location.origin;
  const isPage = req.mode === "navigate" || (own && /\/(index\.html)?$/.test(url.pathname));
  const isData = own && /\/mondai\.js$/.test(url.pathname);
  if (isPage || isData) {
    const key = isPage ? "./index.html" : "./mondai.js";
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(url.origin + url.pathname, { cache: "no-store", credentials: "same-origin" }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 3500))
        ]);
        if (res && res.ok) { cache.put(req, res.clone()); cache.put(key, res.clone()); }
        return res;
      } catch (err) {
        return (await caches.match(req, { ignoreSearch: true })) || (await caches.match(key)) || Response.error();
      }
    })());
    return;
  }
  // そのほかの自分のファイルと文字（フォント）は、まず端末から出し、裏で新しくする
  e.respondWith(
    caches.match(req, { ignoreSearch: own }).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === "opaque")) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
