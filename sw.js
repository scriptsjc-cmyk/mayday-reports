// Mayday Reports 5a2de8f477 — hashed assets cache-first; HTML network-first with cache fallback.
const C='mayday-5a2de8f477';
const PRE=["./", "index.html", "manifest.webmanifest", "icon.png", "ver.json", "assets/app.66c4553bd2.css", "assets/app.f993d34aa3.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(PRE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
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
