// Mayday Reports 1edb00293b — hashed assets cache-first; HTML network-first with cache fallback; page and app files always the same version.
const V='1edb00293b',P='mayday-',C=P+V,OC='mayday-ocr-43436b1b2b';
const PRE=["./", "index.html", "manifest.webmanifest", "icon.png", "ver.json", "assets/app.6e93d89e37.css", "assets/app.a645b902f8.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(PRE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!==OC&&!k.startsWith('mayday-test-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
const good=r=>r&&r.ok&&r.status===200&&(r.type==='basic'||r.type==='default');
const verOf=t=>{const m=/MAYDAY_VER="([0-9A-Za-z]+)"/.exec(t);return m?m[1]:'';};
const html=t=>new Response(t,{status:200,headers:{'Content-Type':'text/html; charset=utf-8'}});
// The app files a page needs, on the phone already or fetched now (stored in that version's cache).
function haveAssets(t,base,v){
  const list=(t.match(/assets\/app\.[0-9a-f]+\.(?:js|css)/g)||[]).filter((x,i,a)=>a.indexOf(x)===i);
  if(!list.length)return Promise.reject(new Error('no assets'));
  return caches.open(P+v).then(c=>Promise.all(list.map(a=>{const u=new URL(a,base).href;
    return caches.match(u).then(hit=>hit||fetch(u,{cache:'no-store'}).then(r=>{if(!good(r))throw new Error('asset '+r.status);return c.put(u,r);}));
  })));
}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const path=u.pathname;
  if(/\/test(\/|\.html)/.test(path))return;
  if(/\/ocr\//.test(path)){
    // Ticket scanner: its own cache that survives app updates (only replaced when the scanner files change).
    e.respondWith(caches.open(OC).then(c=>c.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(good(r))c.put(e.request,r.clone());return r;}))));
    return;
  }
  const isVer=/\/ver\.json$/.test(path)||/\/sw\.js$/.test(path);
  const isShell=e.request.mode==='navigate'||/\/(index\.html)?$/.test(path);
  if(isVer){
    e.respondWith(fetch(e.request.url,{cache:'no-store'}).then(r=>{if(/\/ver\.json$/.test(path)&&good(r)){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));}return r;}).catch(()=>caches.match(e.request)));
    return;
  }
  if(isShell){
    // Fresh copy if the network answers quickly; otherwise open the saved copy straight away
    // (a weak or waking-up phone signal used to leave a black screen for up to a minute).
    const saved=()=>caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true}).then(r=>r||c.match('index.html')).then(r=>r||c.match('./')));
    const net=fetch(e.request.url,{cache:'no-store'}).then(r=>{
      if(!good(r))return saved().then(s=>s||r);
      return r.text().then(t=>{
        const v=verOf(t);
        if(!v||v===V)return html(t);
        // A newer (or older) build: only open it if its app files are on the phone, else keep the matching old pair.
        return haveAssets(t,e.request.url,v).then(()=>html(t),()=>saved().then(s=>s||html(t)));
      });
    });
    e.respondWith(new Promise(res=>{let done=false;const go=r=>{if(!done&&r){done=true;res(r);}};
      const t=setTimeout(()=>saved().then(go),2500);
      net.then(r=>{clearTimeout(t);go(r);},()=>{clearTimeout(t);saved().then(r=>r?go(r):net.then(go,()=>{}));});
      setTimeout(()=>{if(!done)net.then(go,()=>saved().then(r=>go(r||Response.error())));},2600);
    }));
    e.waitUntil(net.catch(()=>{}));
    return;
  }
  // App files and anything else: saved copy first, else the network. Only good answers are saved, and a failure
  // is a failure (never the page HTML in place of a script).
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(r=>{if(good(r)){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));}return r;})));
});
