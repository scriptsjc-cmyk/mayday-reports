// Mayday Reports 1103e08f52 — hashed assets cache-first; HTML network-first with cache fallback.
const C='mayday-test-1103e08f52';
const PRE=["./", "index.html", "ver.json", "assets/app.a56f08eaf9.css", "assets/app.fe2dc1487d.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(PRE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('mayday-test-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const path=u.pathname;
  const isVer=/\/ver\.json$/.test(path)||/\/sw\.js$/.test(path);
  const isShell=e.request.mode==='navigate'||/\/(index\.html)?$/.test(path);
  if(isVer){
    e.respondWith(fetch(e.request.url,{cache:'no-store'}).then(r=>{if(/\/ver\.json$/.test(path)){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));}return r;}).catch(()=>caches.match(e.request)));
    return;
  }
  if(isShell){
    e.respondWith(fetch(e.request.url,{cache:'no-store'}).then(r=>{const cp=r.clone();caches.open(C).then(c=>{c.put(e.request,cp);c.put('index.html',cp.clone());c.put('./',cp.clone());});return r;}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html')||caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match('index.html'))));
});
