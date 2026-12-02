// Mayday Reports 0de4a95699 — hashed assets cache-first; HTML network-first with cache fallback.
const C='mayday-0de4a95699';
const PRE=["./", "index.html", "manifest.webmanifest", "icon.png", "ver.json", "assets/app.60b7015d30.css", "assets/app.4437507458.js"];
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
    // Fresh copy if the network answers quickly; otherwise open the saved copy straight away
    // (a weak or waking-up phone signal used to leave a black screen for up to a minute).
    const net=fetch(e.request.url,{cache:'no-store'}).then(r=>{if(r&&r.ok){const cp=r.clone();caches.open(C).then(c=>{c.put(e.request,cp);c.put('index.html',cp.clone());c.put('./',cp.clone());});}return r;});
    const saved=()=>caches.match(e.request).then(r=>r||caches.match('index.html')).then(r=>r||caches.match('./'));
    e.respondWith(new Promise(res=>{let done=false;const go=r=>{if(!done&&r){done=true;res(r);}};
      const t=setTimeout(()=>saved().then(go),2500);
      net.then(r=>{clearTimeout(t);go(r);},()=>{clearTimeout(t);saved().then(r=>r?go(r):net.then(go,()=>{}));});
      setTimeout(()=>{if(!done)net.then(go,()=>saved().then(r=>go(r||Response.error())));},2600);
    }));
    e.waitUntil(net.catch(()=>{}));
    return;
  }
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match('index.html'))));
});
