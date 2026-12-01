// Keeps the app opening even with no signal. Version 8dca04c805
const C='mayday-8dca04c805';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.webmanifest','icon.png','ocr/jsQR.min.js','ver.json'])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const isApp=/\/(index\.html)?$/.test(u.pathname)||/\/ver\.json$/.test(u.pathname)||/\/sw\.js$/.test(u.pathname);
  const req=isApp?new Request(e.request,{cache:'reload'}):e.request;
  e.respondWith(fetch(req).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));});
