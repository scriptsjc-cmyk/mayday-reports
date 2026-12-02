// Mayday Reports 96609d0f7f — hashed assets cache-first; HTML network-first with cache fallback.
const C='mayday-96609d0f7f';
const PRE=["./", "index.html", "manifest.webmanifest", "icon.png", "ver.json", "assets/app.f0fbd94bf6.css", "assets/app.9dd70e7004.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(PRE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&!k.startsWith('mayday-test-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const path=u.pathname;
  if(/\/test(\/|\.html)/.test(path))return;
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
