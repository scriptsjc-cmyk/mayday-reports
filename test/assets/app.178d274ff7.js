(function(){
const STORE_PFX=(typeof window.MAYDAY_STORE_PFX==='string'&&window.MAYDAY_STORE_PFX)||'mayday-';
const IS_TEST_PAGE=!!window.MAYDAY_TEST_PAGE;
function sk(k){
k=String(k||'');
if(k.indexOf('mayday-demo-')===0)return k;
if(!STORE_PFX||STORE_PFX==='mayday-')return k;
if(k.indexOf('mayday-')===0)return STORE_PFX+k.slice('mayday-'.length);
return STORE_PFX+k;
}
if(IS_TEST_PAGE)try{document.body.classList.add('kb-test');}catch(e){}
const KEY=sk('mayday-job-report-v1');
const $=id=>document.getElementById(id);
const form=$('form'),fs=$('fs'),partsBody=$('partsBody'),photosEl=$('photos');
const pform=$('ppmForm'),pfs=$('pfs'),jobsEl=$('jobs');
const API_URL=(typeof window.MAYDAY_API==='string'&&/^https:\/\//.test(window.MAYDAY_API))?window.MAYDAY_API:'';
const IN_GOOGLE=(typeof google!=='undefined'&&google.script&&google.script.run);
const HAS_GS=!!(IN_GOOGLE||API_URL);
const PKEY=sk('mayday-pin');
let PIN='';try{PIN=localStorage.getItem(PKEY)||'';}catch(e){}
const GS_LONG=/^(submitReport|updateReport|uploadPhoto|uploadVideoChunk|startVideoUpload|videoUploadStatus|getPdf|previewPdf|customPdf|emailReports|emailDraft|kbRebuild|kbTidySheet|kbUploadFile|kbHarvestTicket|nightlyRunNow|guidesSeed|guidesSetPdf|aiNotesSeed|listReports|getReport|getReportPhotos|ai\w+)$/;
const gsLive=new Set();let gsHiddenAt=0;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){gsHiddenAt=Date.now();return;}
const away=gsHiddenAt?Date.now()-gsHiddenAt:0,since=gsHiddenAt;gsHiddenAt=0;if(away<10000)return;
gsLive.forEach(c=>{if(c.t0<since){c.resumed=true;try{c.ctl.abort();}catch(e){}}});});
const gsRawInner=(fn,...a)=>IN_GOOGLE?new Promise((res,rej)=>google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...a)):
(async()=>{const ctl=typeof AbortController!=='undefined'?new AbortController():null;const t=ctl?setTimeout(()=>ctl.abort(),GS_LONG.test(fn)?340000:120000):0;
const live=ctl?{ctl,t0:Date.now(),fn}:null;if(live)gsLive.add(live);
let resp;try{resp=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({fn,args:a}),redirect:'follow',signal:ctl?ctl.signal:undefined});}
catch(e){throw new Error('NetworkError: '+(e&&e.name==='AbortError'?(live&&live.resumed?'connection lost while the app was in the background':'timed out'):'connection failed'));}finally{clearTimeout(t);if(live)gsLive.delete(live);}
const txt=await resp.text().catch(()=>'');let j=null;try{j=JSON.parse(txt);}catch(e){
if(/doPost|Script function not found/i.test(txt))throw new Error('The Google side needs updating – in Apps Script deploy a new version with the latest Code.gs');
throw new Error('NetworkError: unavailable ('+resp.status+')');}
if(!j||!j.ok)throw new Error((j&&j.error)||'Something went wrong');return j.r;})();
let lastApiMs=0,submitWaiting=false,slowChoice=null,slowNow=0,reportsSlow=false,navGen=0;
const GS_USER_WAIT=/^(deleteReport|emailReports|emailDraft|customPdf|previewPdf|saveConfig|saveClients|saveWorkers|kbSaveMachine|kbAddMachine|kbMergeMachine|kbSetParent|kbRebuild|kbUploadFile|kbGroupApply|kbTidySheet|guidesSave|guidesSetPdf|guidesSeed|guidesRemove|aiNotesSave|aiNotesSeed|aiSuggestAct|aiSugReply|nightlyRunNow|adminUnlock|lookupPermit|getReport|aiReadTicket|aiSortTickets|aiReadPart|aiReadPlate|aiTidy|aiVoice|aiAskAsset|aiTicketAsk|aiSuggestParts)$/;
const SLOW_PILL_MAX=90000;const slowCalls=new Set();let gsWaitNext=false;
function netOnline(){try{if(localStorage.getItem('mayday-demo-nosignal')==='1')return false;}catch(e){}return navigator.onLine!==false;}
function netLooksSlow(){
try{const c=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
if(c){if(c.effectiveType&&/^(slow-2g|2g)$/.test(c.effectiveType))return true;
if(typeof c.rtt==='number'&&c.rtt>=2000)return true;
if(typeof c.downlink==='number'&&c.downlink>0&&c.downlink<0.4)return true;}}catch(e){}
return lastApiMs>=6000;}
function renderNetStatus(){
const el=$('netStatus');if(!el)return;
if(!netOnline()){el.hidden=false;el.className='netstat off';el.textContent='No internet connection';return;}
if(slowNow>0){el.hidden=false;el.className='netstat slow';el.textContent='Taking longer than usual…';return;}
el.hidden=true;el.textContent='';}
function hideSlowModal(){const m=$('slowModal');if(m)m.classList.remove('show');}
function showSlowModal(canPhone){
const m=$('slowModal');if(!m)return;
if($('slowPhone'))$('slowPhone').hidden=!canPhone;
if($('slowText'))$('slowText').textContent='Taking longer than usual – still sending…';
m.classList.add('show');}
async function needNet(opts){
opts=opts||{};
renderNetStatus();
if(netOnline())return true;
if(opts.phoneSave){
const go=await ask('This needs an internet connection. You can save to this phone and it will send when you have signal.','Keep on phone','Cancel');
if(go)await opts.phoneSave();
return false;}
toast(opts.msg||'This needs an internet connection');
return false;}
const gsRaw=(fn,...a)=>{
const t0=Date.now();
try{if(localStorage.getItem('mayday-demo-nosignal')==='1')return Promise.reject(new Error('NetworkError: connection failed'));}catch(e){}
let delay=0;try{const x=localStorage.getItem('mayday-demo-slow');if(x)delay=Math.max(0,Number(x)||0);}catch(e){}
try{if(fn==='listReports'){const x=localStorage.getItem('mayday-demo-slowlist');if(x)delay=Math.max(delay,Number(x)||0);}}catch(e){}
const run=async()=>{if(delay)await new Promise(r=>setTimeout(r,delay));return gsRawInner(fn,...a);};
const waitNow=submitWaiting||gsWaitNext||GS_USER_WAIT.test(fn);gsWaitNext=false;
const slot={};let released=false,capT=0;
const release=capped=>{if(released)return;released=true;clearTimeout(capT);if(slowCalls.delete(slot)){slowNow=slowCalls.size;if(!slowCalls.size&&!(capped===true&&submitWaiting))hideSlowModal();renderNetStatus();}};
const t=waitNow?setTimeout(()=>{if(released)return;slowCalls.add(slot);slowNow=slowCalls.size;let cap=SLOW_PILL_MAX;try{const x=Number(localStorage.getItem('mayday-demo-slowcap'));if(x>0)cap=x;}catch(e){}capT=setTimeout(()=>release(true),cap);
if(submitWaiting)showSlowModal(true);else toast('Taking longer than usual – still trying…');renderNetStatus();},6000):0;
const done=()=>{clearTimeout(t);lastApiMs=Date.now()-t0;release();};
return Promise.resolve().then(run).then(r=>{
done();renderNetStatus();try{if(typeof dlGs_==='function')dlGs_(fn,a,r,null,Date.now()-t0);}catch(x){}return r;
},e=>{
done();try{if(typeof dlGs_==='function')dlGs_(fn,a,null,e,Date.now()-t0);}catch(x){}
const m=String((e&&e.message)||e||'');
if(waitNow&&/NetworkError|failed|timed out|unavailable/i.test(m)&&Date.now()-t0>=6000)toast('The connection is too slow or has dropped. Try again, or save to this phone.');
renderNetStatus();
throw e;
});
};
try{if(API_URL&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});}catch(e){}
const errMsg=e=>String((e&&e.message)||e||'');
const PARKKEY=sk('mayday-parked');
let parked=[];try{parked=JSON.parse(localStorage.getItem(PARKKEY)||'[]')||[];}catch(e){parked=[];}
let editT=null,editSnap=null,editDirty=false,editRev=null;
try{editSnap=JSON.parse(localStorage.getItem(sk('mayday-edit'))||'null');}catch(e){}
const gsUser=(fn,...a)=>{gsWaitNext=true;return gs(fn,...a);};
const gs=(fn,...a)=>gsRaw(fn,PIN,...a).catch(e=>{if(/WRONG_PIN/.test(errMsg(e)))showPin('That PIN is no longer right – it may have been changed. Enter the team PIN.');throw e;});
function showPin(msg){try{localStorage.removeItem(PKEY);}catch(e){}PIN='';$('pinMsg').textContent=msg||'';$('pinScreen').hidden=false;$('pinInput').value='';setTimeout(()=>$('pinInput').focus(),50);}
let UNLOCK_V28=null;
async function tryPin(p){const b=$('pinGo');b.disabled=true;b.textContent='Checking…';
try{
let r=null;
if(UNLOCK_V28!==false){
try{r=await gsRaw('unlockCode',p);UNLOCK_V28=true;}
catch(e){const m=errMsg(e);if(/Unknown request|Unknown function|needs updating|Script function not found/i.test(m)){UNLOCK_V28=false;}else throw e;}}
if(UNLOCK_V28===false){const c=await gsRaw('checkPin',p);r={admin:false,session:c&&c.session};}
if(r&&r.admin&&r.pin&&r.token){PIN=String(r.pin);setAdminTok(r.token);}
else{PIN=(r&&r.session)?String(r.session):p;if(adminTok())setAdminTok('');}
try{localStorage.setItem(PKEY,PIN);}catch(e){}
$('pinScreen').hidden=true;startData();admPaint();}
catch(e){const m=errMsg(e);$('pinMsg').textContent=/WRONG_PIN/.test(m)?'Wrong code – try again.':m.replace(/^Error:\s*/,'');}
finally{b.disabled=false;b.textContent='Unlock';}}
const N=40;
const MJ_PH=10,MJ_PH_AS=10,MJ_VID=3;
function mjAs(){try{return typeof asS!=='undefined'&&!!asS;}catch(e){return false;}}
function mjJobOf(i){try{const el=form['pj'+i];return el?(+el.value||1):1;}catch(e){return 1;}}
function mjJobPhotos(n){let c=0;for(let i=0;i<N;i++)if(state.photos[i]&&mjJobOf(i)===n)c++;return c;}
function mjTotalPhotos(){return(state.photos||[]).filter(Boolean).length;}
function mjPhotoRoom(n){return mjJobPhotos(n)<MJ_PH;}
let state={photos:Array(N).fill(null),photoOrig:Array(N).fill(null),sigs:{},parts:5};
let reports=[],reportsStatus='loading',reportsCached=false,reportsGen=0,reportsTimer=0,mode='new',viewing=null,viewData=null,kind='job';
const LISTKEY=sk('mayday-report-list-v1');
const STATUS={complete:'Complete',temp:'Temporary fix',further:'Further work needed'};
function toastBottom(){let el=$('submitBtn'),bar=null;while(el&&el!==document.body){if(getComputedStyle(el).position==='fixed'){bar=el;break;}el=el.parentElement;}
let top=innerHeight;[bar,$('dbRetBtn'),document.querySelector('.listbar')].forEach(b=>{if(!b||b.hidden)return;const r=b.getBoundingClientRect();if(r.height&&r.top<innerHeight&&r.bottom>innerHeight-200&&getComputedStyle(b).display!=='none'&&getComputedStyle(b).visibility!=='hidden')top=Math.min(top,r.top);});
return top<innerHeight?Math.max(16,innerHeight-top+12):24;}
function toast(t){const e=$('toast');e.textContent=t;try{e.style.bottom=toastBottom()+'px';}catch(x){}e.classList.add('show');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),3200);}
function setSubmitLabel(t){const lab=$('submitLab');if(lab)lab.textContent=t;else if($('submitBtn'))$('submitBtn').textContent=t;}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const reduceMotion=()=>window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function scrollToEl(el,block){if(!el||!el.scrollIntoView)return;try{reveal(el);}catch(e){}const fs=el.closest&&el.closest('section.folded');if(fs)unfoldSec(fs);el.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:block||'center'});}
const isPic=p=>!!p&&!String(p).startsWith('pending:');
const safeSrc=u=>{u=String(u||'');return/^(data:image\/|blob:|https:\/\/|\.?\/|[\w-]+\.(png|jpe?g|webp|svg)$)/i.test(u)?esc(u):'';};
const isPend=p=>String(p||'').startsWith('pending:');
function showOpenSkel(on,msg){const s=$('openSkel');if(!s)return;if(msg){const m=s.querySelector('.sk-msg');if(m)m.textContent=msg;}s.hidden=!on;}
function addPartRow(){const i=partsBody.children.length;const tr=document.createElement('tr');
tr.innerHTML=`<td><input type="text" name="pDesc${i}"></td><td><input type="text" name="pNo${i}"></td><td><input type="text" inputmode="decimal" name="pQty${i}"></td><td><input type="text" name="pBin${i}" autocomplete="off"></td>`;
partsBody.appendChild(tr);}
function setParts(n){partsBody.innerHTML='';for(let i=0;i<Math.max(1,n||1);i++)addPartRow();}
function trimParts(){const rows=[...partsBody.querySelectorAll('tr')];for(let i=rows.length-1;i>0;i--){if([...rows[i].querySelectorAll('input')].some(x=>x.value.trim()))break;rows[i].remove();}}
const PHOTO_TAGS=['Before','After','Asset tag','Nameplate','Problem'];
for(let i=0;i<N;i++){
const d=document.createElement('div');d.className='ph';
d.innerHTML=`<span class="num">Photo ${i+1}</span>
      <div class="box" data-i="${i}"><span class="hint">+ Add photo</span><img alt="" hidden>
        <input type="file" accept="image/*" multiple><button type="button" class="rm" aria-label="Remove photo">×</button></div>
      <div class="capchips no-print">${PHOTO_TAGS.map(x=>`<button type="button" data-cap="${x}">${x}</button>`).join('')}</div>
      <textarea name="cap${i}" placeholder="Describe photo…"></textarea><input type="hidden" name="pj${i}">`;
photosEl.appendChild(d);
}
function showPhoto(i){const box=photosEl.querySelector(`.box[data-i="${i}"]`);const img=box.querySelector('img');const src=state.photos[i];const hint=box.querySelector('.hint');
if(isPic(src)){img.src=src;img.hidden=false;box.classList.add('has');box.classList.remove('pending');hint.hidden=true;}
else if(isPend(src)){img.removeAttribute('src');img.hidden=true;box.classList.remove('has');box.classList.add('pending');hint.hidden=false;hint.textContent='Loading…';}
else{img.removeAttribute('src');img.hidden=true;box.classList.remove('has','pending');hint.hidden=false;hint.textContent='+ Add photo';}if(isPic(src)){let mk=box.querySelector('.mkbtn');if(!mk){mk=document.createElement('button');mk.type='button';mk.className='mkbtn no-print';mk.textContent='Mark up';box.appendChild(mk);}mk.dataset.i=String(i);}else{const mk=box.querySelector('.mkbtn');if(mk)mk.remove();}photoSlots();}
function showPhotos(){for(let i=0;i<N;i++)showPhoto(i);}
function photoSlots(){let spare=mode!=='view';const nPic=state.photos.filter(isPic).length;const multi=typeof xjCount==='function'&&xjCount()>0;photosEl.querySelectorAll('.ph').forEach((ph,i)=>{const has=!!state.photos[i];
const tag=form['pj'+i];if(tag&&!has&&!(typeof xjPendPhoto!=='undefined'&&xjPendPhoto[i]))tag.value='';const other=multi&&tag&&+tag.value>1;
if(other){ph.hidden=true;return;}if(!multi&&tag&&+tag.value>1&&has)tag.value='';
const show=has||(spare&&mjPhotoRoom(1));if(!has&&spare&&mjPhotoRoom(1)){spare=false;const h=ph.querySelector('.hint');if(h&&!ph.querySelector('.box.pending'))h.textContent='+ Add a photo';
}ph.hidden=!show;
const cap=form['cap'+i];const cur=cap?String(cap.value):'';ph.querySelectorAll('.capchips button').forEach(b=>b.classList.toggle('on',cur.indexOf(b.dataset.cap)===0));});
const multi2=typeof xjCount==='function'&&xjCount()>0;const n=state.photos.filter((p,i)=>isPic(p)&&(!multi2||!(form['pj'+i]&&+form['pj'+i].value>1))).length;const h=photosEl.closest('section').querySelector('h2');if(h)h.textContent='Photos'+(n?' ('+n+'/'+MJ_PH+')':'');if(typeof xjThumbs==='function')xjThumbs();}
function shrinkURL(src,max,q){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{
let w=im.width,h=im.height;const s=Math.min(1,max/Math.max(w,h));w=Math.round(w*s);h=Math.round(h*s);
const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,0,0,w,h);res(c.toDataURL('image/jpeg',q));};
im.onerror=rej;im.src=src;});}
function squareURL(src,size,q){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{
const s=Math.min(im.width,im.height),o=size;const c=document.createElement('canvas');c.width=o;c.height=o;
c.getContext('2d').drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,o,o);res(c.toDataURL('image/jpeg',q));};im.onerror=rej;im.src=src;});}
function readFile(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);});}
photosEl.addEventListener('click',e=>{const b=e.target.closest('.capchips button');if(!b)return;e.preventDefault();
const ph=b.closest('.ph');const i=[...photosEl.querySelectorAll('.ph')].indexOf(ph);const cap=form['cap'+i];if(!cap)return;
const tag=b.dataset.cap;let v=String(cap.value);const was=PHOTO_TAGS.find(x=>v.indexOf(x)===0);
if(was===tag)v=v.slice(tag.length).replace(/^\s*[–:-]\s*/,'');
else{if(was)v=v.slice(was.length).replace(/^\s*[–:-]\s*/,'');v=tag+(v.trim()?' – '+v.trim():'');}
cap.value=v;cap.dispatchEvent(new Event('input',{bubbles:true}));photoSlots();});
photosEl.addEventListener('change',async e=>{if(e.target.type!=='file')return;const box=e.target.closest('.box');const i=+box.dataset.i;const files=[...(e.target.files||[])];if(!files.length)return;
const job=(typeof xjPendPhoto!=='undefined'&&xjPendPhoto[i])||1,wasHas=!!state.photos[i];let left=0;
try{for(let q=0;q<files.length;q++){let k=i;
if(q>0){k=-1;for(let z=0;z<N;z++)if(!state.photos[z]&&!(typeof xjPendPhoto!=='undefined'&&xjPendPhoto[z]&&z!==i)){k=z;break;}}
if(k<0||(!(q===0&&state.photos[i])&&!mjPhotoRoom(job))){left=files.length-q;break;}
const f=files[q];
try{state.photos[k]=await squareURL(await readFile(f),1000,.8);}catch(err){toast('Could not load that image');continue;}
if(state.photoIds)state.photoIds[k]=null;if(state.photoOrig)state.photoOrig[k]=null;
if(form['pj'+k]&&!(q===0&&wasHas))form['pj'+k].value=job>1?String(job):'';
if(typeof xjPendPhoto!=='undefined')delete xjPendPhoto[k];
showPhoto(k);try{save(true);}catch(x){}}
if(left)toast(MJ_PH+' photos is the most for one job'+(left>1?' – '+left+' not added':''));
photoSlots();save();}catch(err){toast('Could not load that image');}e.target.value='';});
photosEl.addEventListener('click',e=>{const bx=e.target.closest('.box');if(bx&&!e.target.classList.contains('rm')&&typeof xjPendPhoto!=='undefined'&&!xjOwnClick){const i=+bx.dataset.i;if(!state.photos[i]){delete xjPendPhoto[i];if(form['pj'+i])form['pj'+i].value='';}}if(e.target.classList.contains('rm')){e.preventDefault();const i=+e.target.closest('.box').dataset.i;state.photos[i]=null;if(state.photoIds)state.photoIds[i]=null;if(state.photoOrig)state.photoOrig[i]=null;showPhoto(i);save();}});
function sizePads(){}
const WKEY=sk('mayday-workers');
const DEFAULT_WORKERS=['Joshua C','Joshua P','David D','Clive P','Drew G','Paul S','Mark D','Andy H','Brad W','Kalon P','Cory S.H','Chance B','Lee P','Eugene B','Chris H','Tim T','Kish K'];
let workers=DEFAULT_WORKERS.slice();
try{const w=JSON.parse(localStorage.getItem(WKEY)||'null');if(Array.isArray(w)&&w.length)workers=w;}catch(e){}
const compSel=$('completedBy');
function makeTeam(fm,el,countEl,onChange){
const tick=()=>[...el.querySelectorAll('input:checked')].map(i=>i.value);
function sync(quiet){const t=tick();el.querySelectorAll('label').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked));
el.classList.toggle('any',t.length>0);
const other=fm.teamOther.value.split(',').map(x=>x.trim()).filter(Boolean);
fm.engineers.value=t.concat(other).join(', ');fm.teamTicked.value=t.join('|');
const n=t.length+other.length;countEl.textContent=n>2?'('+n+')':'';
const bar=el.closest('.f').querySelector('.tnames');if(bar){const all=t.concat(other);bar.textContent=all.length?all.join(', '):'Tap to choose…';bar.classList.toggle('none',!all.length);}
if(!quiet)onChange();}
function render(sel){const names=workers.concat(sel.filter(n=>!workers.includes(n)));
el.innerHTML=names.map(n=>`<label class="${sel.includes(n)?'on':''}"><input type="checkbox" value="${esc(n)}"${sel.includes(n)?' checked':''}>${esc(n)}</label>`).join('');sync(true);}
el.addEventListener('change',e=>{e.stopPropagation();sync();});
fm.teamOther.addEventListener('input',()=>sync());
return{render,sync};}
const jobTeam=makeTeam(form,$('team'),$('teamCount'),()=>save());
function renderSel(sel,v){const names=workers.concat(v&&!workers.includes(v)?[v]:[]);
sel.innerHTML='<option value="">Choose…</option>'+names.map(n=>`<option${n===v?' selected':''}>${esc(n)}</option>`).join('');sel.value=v||'';}
function renderCompleted(v){renderSel(compSel,v);}
function applyExtras(f){jobTeam.render(String(f.teamTicked||'').split('|').filter(Boolean));renderCompleted(f.completedBy||'');if(typeof renderChips==='function')renderChips(form);
$('notTestedBox').hidden=(f.tested!=='no');setTimeout(xjNtwSync,0);}
form.addEventListener('change',e=>{if(e.target.name==='status')$('statusBox').classList.remove('missing');});
form.addEventListener('change',e=>{if(e.target.name==='tested'){$('notTestedBox').hidden=(e.target.value!=='no');try{thowPaint();}catch(x){}grow();}else if(/^j\d_tested$/.test(e.target.name||''))xjNtwSync();});
function thowPaint(){document.querySelectorAll('#form [data-thow]').forEach(b=>{const pre=b.dataset.thow||'';const r=[...document.querySelectorAll('#form [name="'+pre+'tested"]')].find(x=>x.checked);b.hidden=!(r&&r.value==='yes');
const h=form.elements[pre+'testedHow'];const v=String(h&&h.value||'').toLowerCase().split(/[,|+&\/]/).map(x=>x.trim());b.querySelectorAll('[data-thv]').forEach(c=>{c.checked=v.includes(c.dataset.thv.toLowerCase());});});}
form.addEventListener('change',e=>{const c=e.target.closest&&e.target.closest('[data-thv]');if(!c)return;e.stopPropagation();const b=c.closest('[data-thow]');const h=form.elements[(b.dataset.thow||'')+'testedHow'];if(!h)return;
h.value=[...b.querySelectorAll('[data-thv]')].filter(x=>x.checked).map(x=>x.dataset.thv).join(', ');h.dispatchEvent(new Event('input',{bubbles:true}));if(typeof save==='function')save();},true);
function xjNtwSync(){try{thowPaint();}catch(e){}document.querySelectorAll('[data-ntw]').forEach(b=>{const r=[...document.querySelectorAll('#form [name="j'+b.dataset.ntw+'_tested"]')].find(x=>x.checked);b.hidden=!(r&&r.value==='no');});}
async function loadWorkers(){if(!HAS_GS)return;
gs('getClients').then(x=>{if(Array.isArray(x)&&x.length){clients=x;try{localStorage.setItem(sk('mayday-clients'),JSON.stringify(x));}catch(e){}renderChips(form);renderChips(pform);}}).catch(()=>{});try{const w=await gs('getWorkers');if(Array.isArray(w)&&w.length){
workers=w;try{localStorage.setItem(WKEY,JSON.stringify(w));}catch(e){}
if(mode==='new'){applyExtras(collect());const pf=collectP();ppmExtras(pf);}}}catch(e){}}
document.addEventListener('click',e=>{const bar=e.target.closest('.teambar'),done=e.target.closest('.teamdone');
if(!bar&&!done)return;const f=(bar||done).closest('.f'),box=f.querySelector('.teambox'),b=f.querySelector('.teambar');
const open=bar?box.hidden:false;box.hidden=!open;b.classList.toggle('open',open);if(!open)b.scrollIntoView({block:'nearest'});else requestAnimationFrame(()=>{const d=f.querySelector('.teamdone');if(d)d.scrollIntoView({block:'nearest',behavior:reduceMotion()?'auto':'smooth'});});});
function closeTeams(){document.querySelectorAll('.teambox').forEach(x=>x.hidden=true);document.querySelectorAll('.teambar').forEach(x=>x.classList.remove('open'));}
const MAXV=3,MAXVSIZE=1024*1024*1024,CHUNK=2*1024*1024;
let videos=[];
const mb=n=>n>=1048576?(n/1048576).toFixed(n>=104857600?0:1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
function keepCaps(){videos.forEach((v,i)=>{const t=form.querySelector('[name=vcap'+i+']');if(t)v.cap=t.value;});}
var vidPendJob=1;
function vidJob(v){return+(v&&v.job)||1;}
function mjJobVideos(n){return videos.filter(v=>vidJob(v)===n).length;}
function mjVidRoom(n){return mjJobVideos(n)<MJ_VID;}
try{const vj=document.createElement('input');vj.type='hidden';vj.name='videoJobs';form.appendChild(vj);}catch(e){}
function vidJobsSync(){try{let el=form.elements['videoJobs'];if(!el){el=document.createElement('input');el.type='hidden';el.name='videoJobs';form.appendChild(el);}
const jobs=videos.map(vidJob);el.value=jobs.some(j=>j>1)?jobs.join('|'):'';}catch(e){}}
function vidJobsLoad(f){try{const a=String((f&&f.videoJobs)||'').split('|');videos.forEach((v,i)=>{v.job=+a[i]||1;});}catch(e){}}
function vidHtml(i,ro){const v=videos[i];return`<div class="vid"><div class="vrow"><span>🎥 Video ${i+1}${v.name?': '+esc(v.name):''}${v.size?' ('+mb(v.size)+')':''}</span>
      ${v.url?`<a href="${esc(v.url)}" target="_blank" rel="noopener">Watch</a>`:''}${ro?'':'<button type="button" class="vrm" data-i="'+i+'">Remove</button>'}</div>
      <textarea name="vcap${i}" placeholder="Describe video…"></textarea></div>`;}
function renderVideos(){const ro=(mode==='view');
keepCaps();vidJobsSync();
const idx=n=>videos.map((v,i)=>i).filter(i=>vidJob(videos[i])===n);
$('vidList').innerHTML=idx(1).map(i=>vidHtml(i,ro)).join('')||(ro?'<p class="vnote">No videos on this report.</p>':'');
document.querySelectorAll('.xjvlist').forEach(b=>{const n=+b.dataset.xjvlist;b.innerHTML=idx(n).map(i=>vidHtml(i,ro)).join('');});
videos.forEach((v,i)=>{form.querySelectorAll('[name=vcap'+i+']').forEach(t=>{t.value=v.cap||'';});});
$('vidAdd').hidden=ro||!mjVidRoom(1);
document.querySelectorAll('[data-xjaddvid]').forEach(b=>{const n=+b.dataset.xjaddvid,c=mjJobVideos(n);b.hidden=ro;
b.innerHTML=(c?'🎥 Add another video':'🎥 Add a video')+' <small>'+('up to '+MJ_VID+' videos for this job'+(c?' · '+c+'/'+MJ_VID:''))+'</small>';});}
$('vidInput').addEventListener('change',e=>{const files=[...(e.target.files||[])];e.target.value='';if(!files.length)return;
const job=vidPendJob||1;vidPendJob=1;keepCaps();let left=0,big=false;
files.forEach(f=>{if(f.size>MAXVSIZE){toast('That video is over 1 GB – trim it or record a shorter clip');return;}
if(!mjVidRoom(job)){left++;return;}
if(f.size>300*1024*1024)big=true;
videos.push({file:f,name:f.name,size:f.size,cap:'',job:job});});
if(left)toast(MJ_VID+' videos is the most for one job');
renderVideos();save();
if(big)toast('Big video – it may take a few minutes to upload');});
document.addEventListener('click',e=>{const r=e.target.closest&&e.target.closest('.vrm');if(!r||!r.closest('#vidList,.xjvlist'))return;keepCaps();videos.splice(+r.dataset.i,1);renderVideos();save();});
$('vidList').addEventListener('input',e=>{if(e.target.name&&e.target.name.startsWith('vcap'))keepCaps();});
function blobB64(b){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=rej;r.readAsDataURL(b);});}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function uploadVideo(v,i,onPct,onSess){
const total=v.file.size;let url=null,s=0;
if(v.sess&&v.sess.url&&v.sess.total===total){try{const st=await gs('videoUploadStatus',v.sess.url,total);if(st&&st.done)return st.id;url=v.sess.url;s=Math.max(0,+st.next||0);}catch(err){if(!/expired|Bad upload/i.test(errMsg(err)))throw err;}}
if(!url){url=await gs('startVideoUpload',v.name||('Video '+(i+1)),v.file.type||'video/mp4',total);s=0;}
v.sess={url,next:s,total};if(onSess)onSess();
if(s)onPct(Math.round(s/total*100));
let res=null,fails=0;
while(s<total){const e=Math.min(s+CHUNK,total);
try{const b64=await blobB64(v.file.slice(s,e));res=await gs('uploadVideoChunk',url,b64,s,total);fails=0;
if(res&&res.done){v.sess=null;return res.id;}s=e;v.sess.next=s;if(onSess)onSess();onPct(Math.round(e/total*100));}
catch(err){if(++fails>4||/expired|Bad upload/i.test(errMsg(err)))throw err;
await sleep(2000*fails);
try{const st=await gs('videoUploadStatus',url,total);if(st.done){v.sess=null;return st.id;}s=st.next;v.sess.next=s;}catch(x){}}}
const st=await gs('videoUploadStatus',url,total);if(st.done)return st.id;
throw new Error('upload did not finish');}
const IDB=(()=>{let dbp=null;
function open(){if(dbp)return dbp;dbp=new Promise((res,rej)=>{try{const r=indexedDB.open(sk('mayday-reports'),1);
r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');if(!d.objectStoreNames.contains('outbox'))d.createObjectStore('outbox',{keyPath:'id'});};
r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('storage'));}catch(e){rej(e);}});dbp.catch(()=>{dbp=null;});return dbp;}
function req(store,mode,make){return open().then(d=>new Promise((res,rej)=>{const t=d.transaction(store,mode);const r=make(t.objectStore(store));
t.oncomplete=()=>res(r?r.result:undefined);t.onerror=t.onabort=()=>rej(t.error||new Error('storage'));}));}
return{get:k=>req('kv','readonly',s=>s.get(k)),set:(k,v)=>req('kv','readwrite',s=>s.put(v,k)),del:k=>req('kv','readwrite',s=>s.delete(k)),
all:()=>req('outbox','readonly',s=>s.getAll()),put:v=>req('outbox','readwrite',s=>s.put(v)),rm:id=>req('outbox','readwrite',s=>s.delete(id))};})();
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){}
const isNet=m=>!m||/network|HTTP 0|failed to fetch|timed? ?out|timeout|connection|load failed|offline|unavailable|ScriptError: We're sorry/i.test(m);
function plainErr(m){m=String(m||'');
if(/^EDIT_CONFLICT/.test(m))return'Someone else saved this report while you were editing it, so your save was stopped and nothing of theirs was changed. Your changes are still on this phone: go back, open the report again to see their version, then redo your change.';
if(/^TOO_BIG:/.test(m))return m.replace(/^TOO_BIG:\s*/,'');
return m;}
function saveErrShow(m){if(/^EDIT_CONFLICT/.test(m))ask(plainErr(m),'OK','Close');else toast(plainErr(m));}
let obItems=[],running=null,retryT=null,retryDelay=20000;
async function sendItem(it,step){
const tot=it.photos.filter(Boolean).length;let n=0;
for(let i=0;i<it.photos.length;i++){if(!it.photos[i])continue;n++;if(it.up[i])continue;
step('Photo '+n+' of '+tot+'…');it.up[i]=await gs('uploadPhoto',it.photos[i]);await IDB.put(it).catch(()=>{});}
const tix=it.ticketPhotos||[];if(!it.tup)it.tup=tix.map(()=>null);
const ttot=tix.filter(Boolean).length;let tn=0;
for(let i=0;i<tix.length;i++){if(!tix[i]||/^id:|^tmp:/.test(tix[i]))continue;tn++;if(it.tup[i])continue;
step('Ticket photo '+(ttot>1?tn+' of '+ttot+'…':'…'));it.tup[i]=await gs('uploadPhoto',tix[i]);await IDB.put(it).catch(()=>{});}
let wl=null;const vids=it.videos.filter(v=>!v.id&&v.file);
if(vids.length)wl=await wakeOn();
try{for(let i=0;i<it.videos.length;i++){const v=it.videos[i];if(v.id||!v.file)continue;
const big=v.file.size>50*1024*1024?' – keep Mayday open':'';
step('Video '+(i+1)+'… '+(v.sess&&v.sess.next&&v.file.size?Math.round(v.sess.next/v.file.size*100):0)+'%'+big);
let lastPut=Date.now();
v.id=await uploadVideo(v,i,p=>step('Video '+(i+1)+'… '+p+'%'+big),()=>{if(Date.now()-lastPut>8000){lastPut=Date.now();IDB.put(it).catch(()=>{});}});
v.sess=null;await IDB.put(it).catch(()=>{});}}
finally{wakeOff(wl);}
step(it.emailNow&&it.fields.clientEmail?'Sending & emailing…':'Sending…');
return gs('submitReport',{pdfLater:true,fields:it.fields,parts:it.parts,emailNow:it.emailNow,subId:it.id,
videoIds:it.videos.map(v=>v.id).filter(Boolean),photos:it.photos.map((p,i)=>p?(it.up[i]?'tmp:'+it.up[i]:p):null),
photoOrig:it.photoOrig||[],
ticketPhotos:(it.ticketPhotos||[]).map((p,i)=>p?(it.tup&&it.tup[i]?'tmp:'+it.tup[i]:p):null)});}
async function wakeOn(){try{if(navigator.wakeLock&&document.visibilityState==='visible')return await navigator.wakeLock.request('screen');}catch(e){}return null;}
function wakeOff(w){try{if(w)w.release();}catch(e){}}
function tooBigForRow(it){try{const ids=(a,per)=>(a||[]).reduce((n,x)=>n+(x?per:5),0);
const n=JSON.stringify(it.fields||{}).length+260+ids(it.photos,36)+ids(it.ticketPhotos,36)+ids(it.photoOrig,36)+ids((it.videos||[]).filter(v=>v.id||v.file),150);
return n>49500;}catch(e){return false;}}
const PERMANENT=/^TOO_BIG|Nothing to save|too many (photos|boxes)|too much text|wrong form|Not a photo|Photo too large|Video must be|not a video|EDIT_CONFLICT|Report not found/i;
const OB_TRIES=4;
const hasVid=it=>(it.videos||[]).some(v=>v&&v.file&&!v.id);
function runOutbox(opts){opts=opts||{};
if(running)return running.then(()=>runOutbox(opts));
running=(async()=>{const out={sent:{},failed:{},later:{},net:false};
if(!HAS_GS||!PIN){out.net=true;return out;}
clearTimeout(retryT);
try{obItems=((await IDB.all())||[]).sort((a,b)=>a.created-b.created);}catch(e){obItems=[];}
const queue=obItems.slice().sort((a,b)=>((b.id===opts.watch)-(a.id===opts.watch))||(hasVid(a)-hasVid(b))||(a.created-b.created));
for(const it of queue){if(it.status==='failed'&&it.id!==opts.watch)continue;
if(it.status==='waiting'&&it.retryAt&&it.retryAt>Date.now()&&it.id!==opts.watch&&!opts.all)continue;
it.status='sending';it.error='';renderOutbox();
try{if(tooBigForRow(it))throw new Error('TOO_BIG: This report is too big for one row of the Google Sheet. Tap Edit, shorten the longest boxes or move some jobs or inspections into a second report, then send again. Nothing was lost.');
const res=await sendItem(it,s=>{it.step=s;renderOutbox();if(it.id===opts.watch&&opts.step)opts.step(s);});
if(res&&res.photosMissing)toast('⚠️ '+res.reportNo+': '+res.photosMissing+' photo'+(res.photosMissing>1?'s':'')+' could not be attached – add '+(res.photosMissing>1?'them':'it')+' again by editing the report');
await IDB.rm(it.id).catch(()=>{});obItems.splice(obItems.indexOf(it),1);out.sent[it.id]=res;noteKb(res);retryDelay=20000;
if(it.id!==opts.watch)toast('✅ '+res.reportNo+' sent'+(res.emailed?' & emailed':'')+' from the outbox');}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');it.step='';
if(/WRONG_PIN|Too many/.test(m)){it.status='waiting';await IDB.put(it).catch(()=>{});out.net=true;break;}
if(isNet(m)){it.status='waiting';await IDB.put(it).catch(()=>{});out.net=true;
if(!netOnline())break;
continue;}
it.tries=(it.tries||0)+1;
if(!PERMANENT.test(m)&&it.tries<OB_TRIES){it.status='waiting';it.error=m;it.retryAt=Date.now()+Math.min(300000,30000*Math.pow(2,it.tries-1));out.later[it.id]=m;await IDB.put(it).catch(()=>{});continue;}
it.status='failed';it.error=plainErr(m);out.failed[it.id]=m;await IDB.put(it).catch(()=>{});}}
renderOutbox();
if(obItems.some(i=>i.status==='waiting')){if(Object.keys(out.later).length&&!out.net)retryDelay=Math.min(retryDelay,30000);scheduleRetry();}
if(Object.keys(out.sent).length&&(mode==='list'||mode==='home'))refresh();
return out;})();
return running.finally(()=>{running=null;});}
async function kbQueue(id){if(!id)return;let a=[];try{a=(await IDB.get('kb-retry'))||[];}catch(e){a=[];}if(!Array.isArray(a))a=[];
if(a.indexOf(id)<0){a.push(id);try{await IDB.set('kb-retry',a);}catch(e){}}}
async function kbFlush(){if(!HAS_GS||!PIN||!netOnline())return;
let a=[];try{a=(await IDB.get('kb-retry'))||[];}catch(e){a=[];}if(!Array.isArray(a)||!a.length)return;
const left=[];
for(const id of a){try{await gs('kbRetryReport',id);}catch(e){left.push(id);}}
try{await IDB.set('kb-retry',left);}catch(e){}}
async function kbFlushAll(){try{await kbFlush();}catch(e){}try{if(typeof hvFlush==='function')await hvFlush();}catch(e){}}
function noteKb(res){if(!res)return res;try{if(res.id&&res.pdf!==false&&typeof pdfPrefetch==='function')pdfPrefetch(res.id,true);}catch(e){}try{if(res.kbOk===false&&res.id)kbQueue(res.id).then(()=>kbFlushAll()).catch(()=>{});else kbFlushAll();}catch(e){}return res;}
function scheduleRetry(){clearTimeout(retryT);retryT=setTimeout(()=>runOutbox(),retryDelay);retryDelay=Math.min(retryDelay*2,300000);}
async function loadOutbox(){try{obItems=((await IDB.all())||[]).sort((a,b)=>a.created-b.created);}catch(e){obItems=[];}renderOutbox();}
function renderOutbox(){const el=$('outbox');if(!el)return;const n=obItems.length;el.hidden=!n||mode==='home';if(mode==='home')renderHome();if(!n){el.classList.remove('openp');return;}
const sendingIt=obItems.find(i=>i.status==='sending'),failed=obItems.filter(i=>i.status==='failed').length;
$('obHead').innerHTML=`<span>📤 <b>${n}</b> report${n>1?'s':''} ${sendingIt?'sending…':failed&&failed===n?(n>1?'need':'needs')+' attention':'waiting to send'}</span>`+
`<span class="obsub">${sendingIt?esc(sendingIt.step||''):failed?failed+' couldn\'t send – tap to see':'Sends by itself when you have signal'}</span>`;
$('obList').innerHTML=obItems.map(i=>`<div class="obrow" data-id="${esc(i.id)}"><div class="obtxt"><b>${esc(i.label)}</b>
      <small>${i.status==='sending'?esc(i.step||'Sending…'):i.status==='failed'?'❌ Couldn’t send: '+esc(i.error)+' – your report is safe on this phone. Tap Edit to fix it, or Send now to try again.':i.error?'Couldn’t send yet – will try again by itself · '+esc(i.error):'Waiting for signal · saved '+new Date(i.created).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</small></div>
      ${i.status==='failed'?'<button type="button" class="obdraft">Edit</button>':''}<button type="button" class="obdel">Delete</button></div>`).join('');}
$('obHead').addEventListener('click',()=>$('outbox').classList.toggle('openp'));
$('obSend').addEventListener('click',e=>{e.stopPropagation();obItems.forEach(i=>{if(i.status==='failed')i.status='waiting';i.tries=0;i.retryAt=0;});retryDelay=20000;
Promise.all(obItems.map(i=>IDB.put(i).catch(()=>{}))).then(()=>runOutbox({all:true})).then(r=>{if(r&&r.net)toast('Still no signal – will keep trying automatically');});});
const obClick=async e=>{const row=e.target.closest('.obrow');if(!row)return;const it=obItems.find(i=>i.id===row.dataset.id);if(!it||it.status==='sending')return;
if(e.target.classList.contains('obdel')){if(!e.target.classList.contains('sure')){e.target.classList.add('sure');e.target.textContent='Delete for good?';setTimeout(()=>{e.target.classList.remove('sure');e.target.textContent='Delete';},3000);return;}
await IDB.rm(it.id).catch(()=>{});obItems=obItems.filter(i=>i!==it);renderOutbox();toast('Removed from outbox');}
if(e.target.classList.contains('obdraft'))outboxToDraft(it);};
$('obList').addEventListener('click',obClick);
window.addEventListener('online',()=>{retryDelay=20000;runOutbox();kbFlush();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&obItems.length)runOutbox();});
function collect(){try{vidJobsSync();}catch(e){}const f={};form.querySelectorAll('input,select,textarea').forEach(el=>{if(!el.name||el.type==='file')return;
if(el.type==='checkbox')f[el.name]=el.checked;else if(el.type==='radio'){if(el.checked)f[el.name]=el.value;}else f[el.name]=el.value;});return packFieldExtras(tidyPermitFields(f),form);}
let dupAsked='';
function sameDayDup(){
if(kind!=='job'||!(mode==='new'||mode==='edit'))return null;
const site=String(form.site.value||'').trim(),name=dbNorm(form.machine.value),day=String(form.date.value||'').slice(0,10);
if(!site||name.length<3||!day)return null;
let names=[name];
try{const o=dbxGet();const ms=(dbxSite&&dbxSite.machines)||[];const m=o.machineId&&ms.find(x=>x.id===o.machineId);
if(m)names=names.concat([m.name].concat(String(m.aliases||'').split('|')).map(dbNorm).filter(Boolean));}catch(e){}
return(reports||[]).find(r=>r.kind!=='ppm'&&r.id!==viewing&&String(r.date||'').slice(0,10)===day&&String(r.site||'').trim().toLowerCase()===site.toLowerCase()&&names.indexOf(dbNorm(r.machine))>=0)||null;}
function paintDup(){
let el=$('dupNote');const anchor=form.machine&&form.machine.closest('.f');if(!anchor)return;
if(!el){el=document.createElement('div');el.id='dupNote';el.className='dupnote no-print f full';anchor.after(el);}
const d=sameDayDup();
if(!d){el.hidden=true;el.innerHTML='';return;}
el.hidden=false;el.innerHTML=`<b>⚠️ Already reported today</b><span>${esc(d.reportNo)}${d.engineers?' – '+esc(String(d.engineers).split(',').slice(0,2).join(', ')):''} is on this asset today. Check it isn\u2019t the same job before you write it up again.</span><button type="button" data-dupopen="${esc(d.id)}">Open ${esc(d.reportNo)} ›</button>`;}
let dupT=null;form.addEventListener('input',e=>{if(!/^(machine|site|date|asset)$/.test(e.target.name||''))return;clearTimeout(dupT);dupT=setTimeout(paintDup,400);});
form.addEventListener('click',e=>{const b=e.target.closest('[data-dupopen]');if(b){e.preventDefault();save(true);openReport(b.dataset.dupopen);return;}if(e.target.closest('.chips[data-for=site]'))setTimeout(paintDup,300);});
function clearHidden(fm){fm.querySelectorAll('input[type=hidden][name]').forEach(el=>{el.value='';});}
function fill(fields){form.reset();clearHidden(form);xjBuild(fields);if(form.asset&&form.asset.dataset)delete form.asset.dataset.hist;histLast='';form.querySelectorAll('input,select,textarea').forEach(el=>{if(!el.name||el.type==='file')return;const v=fields&&fields[el.name];if(v===undefined)return;
if(el.type==='checkbox')el.checked=!!v;else if(el.type==='radio')el.checked=(el.value===v);else el.value=(v==null?'':(typeof v==='object'?JSON.stringify(v):v));});
writePermitFields(form,fields||{});applyExtras(fields||{});unpackFieldExtras(form,fields||{});syncJobTypePick();syncPartsSum();syncContactVis();syncTimePh();if(typeof scheduleAssetHist==='function'&&form.asset)scheduleAssetHist(form.asset);if(typeof dbxPaint==='function')dbxPaint();setTimeout(()=>{try{opInit();}catch(e){}},0);}
var XJ_MAX=4,XJ_TEXT=['jobNo','line','area','asset','machine','procArea','requested','workDone','cause','further','team','workBoxes'];
var xjPendPhoto={},xjOwnClick=false;
function xjTypes(){return[...document.querySelectorAll('#jobTypeChecks input[type=checkbox]')].map(c=>[c.name,(c.closest('label')||{}).textContent||c.name]);}
function xjCard(n){const nm=k=>'j'+n+'_'+k;
const ta=(k,lab,cls,ph)=>`<div class="f full" data-wb="${k}"><label>${lab}</label><div class="micwrap"><textarea name="${nm(k)}"${cls?' class="'+cls+'"':''}${ph?' placeholder="'+ph+'"':''}></textarea><button type="button" class="micbtn no-print" data-mic="${nm(k)}" aria-label="Dictate">🎤</button></div></div>`;
const types=xjTypes().map(([id,lab])=>`<label><input type="checkbox" name="${nm(id)}">${esc(lab.trim())}</label>`).join('');
const st=[['complete','Complete'],['temp','Temporary fix'],['further','Further work needed']].map(([v,l])=>`<label><input type="radio" name="${nm('status')}" value="${v}">${l}</label>`).join('');
return`<div class="xjob" data-xj="${n}"><button type="button" class="xjhead"><span class="xjnum">🔧 Job ${n}</span><span class="xjsum"></span><span class="jpedit">✎ Edit</span><span class="xjchev">▾</span></button>
<div class="xjbody">
<div data-xpart="job">
<div class="xjsub">Job details</div>
<button type="button" class="xjscan no-print" data-scan="job" data-scanjob="${n}">📷 Scan this job's ticket <small>every sheet for this job (up to 6) – fills the boxes below</small></button><input type="hidden" name="${nm('tkScanned')}"><div class="tkdone no-print" data-tkdone="j${n}_" hidden></div>
<input type="hidden" name="${nm('checks')}"><div class="chkslot no-print" data-chkfor="j${n}_"></div>
<div class="grid">
<div class="f"><label>Job / WO no.</label><input type="text" name="${nm('jobNo')}"></div><div class="f"><label>Date</label><input type="date" name="${nm('date')}"></div>
<div class="f"><label>Area</label><input type="text" name="${nm('area')}"></div><div class="f"><label>Line</label><input type="text" name="${nm('line')}" placeholder="e.g. 3"><small class="lnhint no-print">Just the number</small></div>
<div class="f full"><label>Asset</label><input type="text" name="${nm('machine')}" placeholder="e.g. De-oiler outfeed belt"></div>
<div class="f"><label>Asset No. / Motor</label><input type="text" name="${nm('asset')}"></div>
<div class="f" data-field="procArea"><label>Process area <button type="button" class="painfo no-print" data-painfo aria-label="What is the process area?">ⓘ</button></label><input type="text" name="${nm('procArea')}" list="procList" placeholder="e.g. Frying" autocomplete="off"></div>
<div class="f full"><label>Team on Job</label><div class="checks"><label><input type="checkbox" name="${nm('sameTeam')}" checked>Same team as on the permit</label></div><input type="text" name="${nm('team')}" class="xjteam" placeholder="Who worked on this job" hidden></div>
<div class="f"><label>Time Start</label><input type="time" name="${nm('tStart')}"></div><div class="f"><label>Time Finish</label><input type="time" name="${nm('tFinish')}"></div>
<div class="f full"><label>Job Type</label><div class="checks">${types}</div></div>
</div>
<button type="button" class="xjdel no-print">Remove Job ${n}</button>
</div>
<div data-xpart="work">
<div class="xjsub">Work done</div><input type="hidden" name="${nm('workBoxes')}">
<div class="grid">${ta('requested','Work Requested')}${ta('workDone','Work Carried Out','tall')}${ta('cause','Root Cause / Issues Found')}</div>
<div class="xjfin"><div class="xjsub">Job status <span class="req">* required</span></div>
<div class="grid"><div class="f full"><div class="checks">${st}</div></div>
<div class="f full hovrow"><label>Handover</label><div class="checks"><label><input type="checkbox" name="${nm('handback')}">Asset handed back</label></div></div><div class="f full hovrow"><label>Tested?</label><div class="checks seg2"><label><input type="radio" name="${nm('tested')}" value="yes">Asset tested</label><label class="negopt"><input type="radio" name="${nm('tested')}" value="no">Asset unable to test</label></div><div class="thow" data-thow="j${n}_" hidden><label style="margin-top:6px">How was it tested? <small>tick either or both</small></label><div class="checks"><label><input type="checkbox" data-thv="Motor">Motor</label><label><input type="checkbox" data-thv="Drill">Drill</label></div><input type="hidden" name="${nm('testedHow')}"></div><div class="xjntw" data-ntw="${n}" hidden><label style="margin-top:6px">Reason not tested</label><textarea name="${nm('notTestedWhy')}" style="min-height:50px"></textarea></div></div>
${ta('further','Further Work / Recommendations')}</div></div>
</div>
<div data-xpart="pics">
<div class="xjsub xjs-ph">Photos <small>for this job</small></div>
<div class="xjphotos" data-xjph="${n}"></div><button type="button" class="xjaddph no-print" data-xjaddph="${n}">📷 Add a photo for Job ${n}</button>
<div class="xjsub xjs-pa">Parts &amp; materials</div>
<div class="xjparts" data-xjparts="${n}"></div><button type="button" class="xjaddpart no-print" data-xjaddpart="${n}">+ Add a part</button>
<div class="xjsub xjs-vd">Videos</div>
<div class="xjvlist" data-xjvlist="${n}"></div><button type="button" class="xjaddvid no-print" data-xjaddvid="${n}">🎥 Add a video <small>up to 3 videos for this job</small></button>
</div>
<div class="jpfoot no-print"><button type="button" class="jpdone" data-jpdone="${n}">Done with job ${n} ✓</button></div>
</div></div>`;}
function xjPartRow(n,k){return`<div class="xjprow"><label class="xjpl xjpd"><span>Description</span><input type="text" name="j${n}_pd${k}" placeholder="Description"></label><label class="xjpl xjpn"><span>Part no.</span><input type="text" name="j${n}_pn${k}" placeholder="Part no."></label><label class="xjpl xjpq"><span>Qty</span><input type="text" name="j${n}_pq${k}" inputmode="decimal" placeholder="Qty"></label><label class="xjpl xjpb"><span>Bin location</span><input type="text" name="j${n}_pb${k}" placeholder="Bin (optional)"></label><button type="button" class="xjprm no-print" aria-label="Clear this part">×</button></div>`;}
function xjCount(){return $('moreJobs')?$('moreJobs').children.length:0;}
function xjCardOf(n){return $('moreJobs')&&$('moreJobs').querySelector('.xjob[data-xj="'+n+'"]');}
function xjData(card){const o={};card.querySelectorAll('[name]').forEach(el=>{const k=el.name.replace(/^j\d_/,'');if(el.type==='checkbox')o[k]=el.checked;else if(el.type==='radio'){if(el.checked)o[k]=el.value;else if(!(k in o))o[k]='';}else o[k]=el.value;});return o;}
function xjHas(o){return!!o&&(XJ_TEXT.some(k=>String(o[k]||'').trim())||Object.keys(o).some(k=>/^p[dnqb]\d+$/.test(k)&&String(o[k]||'').trim())||!!o.status);}
function xjApply(card,n,o){o=o||{};const parts=Object.keys(o).filter(k=>/^pd\d+$/.test(k)).map(k=>+k.slice(2));const rows=Math.max(1,parts.length?Math.max(...parts)+1:1);
card.querySelector('.xjparts').innerHTML=Array.from({length:rows},(_,k)=>xjPartRow(n,k)).join('');
card.querySelectorAll('[name]').forEach(el=>{const k=el.name.replace(/^j\d_/,'');if(!(k in o))return;const v=o[k];
if(el.type==='checkbox')el.checked=!!v;else if(el.type==='radio')el.checked=(el.value===v);else el.value=v==null?'':v;});
const tm=card.querySelector('.xjteam');if(tm)tm.hidden=card.querySelector('[name$="_sameTeam"]').checked;}
function xjSum(card){const o=xjData(card);card.querySelector('.xjsum').textContent=jpSumOf(o);
card.classList.toggle('xjneed',!o.status&&xjHas(o));}
function xjSync(){setTimeout(()=>{try{chkPaint();}catch(e){}},0);const n=xjCount();if($('addJobBtn')){$('addJobBtn').hidden=n+1>=XJ_MAX;$('addJobBtn').innerHTML='＋ Add job '+(n+2)+' <small>same permit · up to '+XJ_MAX+' jobs on one report</small>';}
document.body.classList.toggle('multijob',n>0);if($('job1Band'))$('job1Band').hidden=!n;
if($('job1Sum'))$('job1Sum').textContent=[form.machine&&form.machine.value,form.jobNo&&form.jobNo.value].filter(Boolean).join(' · ');
const pn=String((form.permit&&form.permit.value)||'').trim();if($('xjNote'))$('xjNote').textContent=(pn?'Every job on this report is under permit '+pn+'.':'Every job on this report is under the same permit.')+' Different permit? Start a separate job report.';
if($('moreJobs'))[...$('moreJobs').children].forEach(xjSum);
if(typeof photoSlots==='function'&&photosEl)xjThumbs();try{hubSoon();}catch(e){}}
form.addEventListener('input',e=>{if(/^(permit|machine|jobNo)$/.test(e.target.name||'')||/^j\d_/.test(e.target.name||''))xjSync();});
form.addEventListener('change',e=>{const nm=e.target.name||'';if(/^j\d_sameTeam$/.test(nm)){const c=e.target.closest('.xjob');const tm=c.querySelector('.xjteam');tm.hidden=e.target.checked;if(!e.target.checked)tm.focus();}if(/^j\d_/.test(nm))xjSync();});
function xjRender(list){const box=$('moreJobs');if(!box)return;const open=[...box.children].map(c=>!c.classList.contains('xjshut'));
box.innerHTML=list.map((_,i)=>xjCard(i+2)).join('');[...box.children].forEach((c,i)=>{xjApply(c,i+2,list[i]);if(list[i]&&list[i]._shut)c.classList.add('xjshut');});
if(typeof addAiBars==='function')addAiBars(box);try{wbPaintAll();}catch(e){}xjSync();}
function xjValues(){return[...$('moreJobs').children].map(c=>Object.assign(xjData(c),{_shut:c.classList.contains('xjshut')}));}
function xjBuild(fields){fields=fields||{};let last=0;for(let n=2;n<=XJ_MAX;n++)if(Object.keys(fields).some(k=>k.indexOf('j'+n+'_')===0))last=n;
const list=[];for(let n=2;n<=last;n++){const o={};Object.keys(fields).forEach(k=>{if(k.indexOf('j'+n+'_')===0)o[k.slice(3)]=fields[k];});o._shut=n<last;list.push(o);}xjRender(list);}
function pjOf(i){const el=form['pj'+i];const v=el?+el.value||1:1;return v;}
function xjThumbs(){const multi=xjCount()>0;
document.querySelectorAll('.xjphotos').forEach(box=>{const n=+box.dataset.xjph;const items=[];(state.photos||[]).forEach((src,i)=>{if(isPic(src)&&pjOf(i)===n)items.push(i);});
box.innerHTML=items.map(i=>`<div class="xjph"><img src="${safeSrc(state.photos[i])}" alt=""><button type="button" class="xjphrm" data-xjrm="${i}" aria-label="Remove photo">×</button><input type="text" data-capfor="${i}" value="${esc((form['cap'+i]||{}).value||'')}" placeholder="Describe photo…"></div>`).join('')||'<p class="xjnone">No photos for this job yet.</p>';});
document.querySelectorAll('.xjaddph').forEach(b=>{const n=+b.dataset.xjaddph,c=mjJobPhotos(n),full=!mjPhotoRoom(n);b.disabled=full;
b.textContent=full?(MJ_PH+' photos is the most for one job'):(c?'📷 Add another photo for Job '+n+' ('+c+'/'+MJ_PH+')':'📷 Add a photo for Job '+n);});
document.body.classList.toggle('pjmulti',multi);}
function xjAddPhoto(n){if(!mjPhotoRoom(n)){toast(MJ_PH+' photos is the most for Job '+n);return;}
let i=-1;for(let k=0;k<N;k++){if(!state.photos[k]&&!xjPendPhoto[k]){i=k;break;}}
if(i<0){toast('All '+N+' photo spaces on this report are used');return;}
xjPendPhoto={};xjPendPhoto[i]=n;form['pj'+i].value=String(n);const inp=photosEl.querySelector('.box[data-i="'+i+'"] input[type=file]');if(inp){xjOwnClick=true;try{inp.click();}finally{xjOwnClick=false;}}}
if($('addJobBtn'))$('addJobBtn').addEventListener('click',()=>{const n=xjCount();if(n+1>=XJ_MAX)return;const v=xjValues().map(o=>Object.assign(o,{_shut:true}));
const prev=n?v[n-1]:{tFinish:form.tFinish.value};const o={date:form.date.value,sameTeam:true,tStart:(prev&&prev.tFinish)||''};
xjTypes().forEach(([id])=>{o[id]=!!(form[id]&&form[id].checked);});v.push(o);xjRender(v);if($('job1Panel'))$('job1Panel').classList.add('xjshut');try{jpPaint();}catch(e){}
const c=$('moreJobs').lastElementChild;if(typeof tabsOn==='function'&&tabsOn())tabGo('job','job',n+2);else if(c){c.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'start'});}save();const pn=String(form.permit.value||'').trim();toast('Job '+(n+2)+' added'+(pn?' – under permit '+pn:'')+'. Different permit? Start a separate report.');});
if($('moreJobs')){
$('moreJobs').addEventListener('click',async e=>{const h=e.target.closest('.xjhead');if(h){e.preventDefault();const c=h.closest('.xjob');if(c.classList.contains('xjshut'))jpOpen(+c.dataset.xj,true);else jpShut(+c.dataset.xj);return;}
const av=e.target.closest('[data-xjaddvid]');if(av){e.preventDefault();const n=+av.dataset.xjaddvid;if(!mjVidRoom(n)){toast(MJ_VID+' videos is the most for Job '+n);return;}
vidPendJob=n;const vi=$('vidInput');if(vi&&!vi.disabled)vi.click();return;}
const ap=e.target.closest('[data-xjaddph]');if(ap){e.preventDefault();xjAddPhoto(+ap.dataset.xjaddph);return;}
const rm=e.target.closest('[data-xjrm]');if(rm){e.preventDefault();const i=+rm.dataset.xjrm;const x=photosEl.querySelector('.box[data-i="'+i+'"] .rm');if(x)x.click();form['pj'+i].value='';xjThumbs();return;}
const prm=e.target.closest('.xjprm');if(prm){e.preventDefault();prm.closest('.xjprow').querySelectorAll('input').forEach(x=>{x.value='';x.dispatchEvent(new Event('input',{bubbles:true}));});return;}
const pa=e.target.closest('[data-xjaddpart]');if(pa){e.preventDefault();const n=+pa.dataset.xjaddpart;const box=pa.previousElementSibling;const k=box.children.length;if(k>=12){toast('12 parts is the most for one job');return;}box.insertAdjacentHTML('beforeend',xjPartRow(n,k));box.lastElementChild.querySelector('input').focus();return;}
const b=e.target.closest('.xjdel');if(!b)return;e.preventDefault();const c=b.closest('.xjob');const i=[...$('moreJobs').children].indexOf(c);const n=i+2;
const v=xjValues();const tagged=[];for(let k=0;k<N;k++)if(isPic(state.photos[k])&&pjOf(k)===n)tagged.push(k);
if((xjHas(v[i])||tagged.length)&&!await ask('Remove Job '+n+' and everything in it'+(tagged.length?' (its '+tagged.length+' photo'+(tagged.length>1?'s move':' moves')+' to Job 1)':'')+'?','Remove','Keep it'))return;
for(let k=0;k<N;k++){const t=pjOf(k);if(t===n)form['pj'+k].value='';else if(t>n)form['pj'+k].value=String(t-1);}
try{videos.forEach(v=>{const t=vidJob(v);if(t===n)v.job=1;else if(t>n)v.job=t-1;});}catch(e){}
v.splice(i,1);if(typeof tabSt!=='undefined')tabSt.job.j=1;xjRender(v);try{renderVideos();}catch(e){}save();if(typeof tabsOn==='function'&&tabsOn())tabGo('job','ov',1);});
$('moreJobs').addEventListener('input',e=>{const c=e.target.dataset&&e.target.dataset.capfor;if(c!==undefined&&form['cap'+c]){form['cap'+c].value=e.target.value;save();}});}
var opPin=null,opT={};
const OP_OK=sk('mayday-permit-ok');
function opLoc(){return form.client&&form.client.closest('section');}
function opActive(){return kind==='job'&&(mode==='new'||mode==='edit')&&!form.classList.contains('tabmode');}
function opV(name){const el=form.elements[name];if(!el)return'';if(!el.tagName&&el.length){const c=[...el].find(x=>x.checked);return c?c.value:'';}return String(el.value||'').trim();}
function opIds(){try{return missingIds('job',collect())||[];}catch(e){return[];}}
function opSecMiss(sec,ids){return(ids||[]).filter(id=>{if(/^j\d_/.test(id))return false;let el=null;try{el=fieldEl('job',id);}catch(e){}return!!(el&&sec&&sec.contains(el));});}
function opAgreed(){const pn=opV('permit');if(!pn)return false;try{return localStorage.getItem(OP_OK)===pn;}catch(e){return false;}}
function opTicks(){const s=$('permitSec');return s?[...s.querySelectorAll('.checks input[type=checkbox]:checked')].map(c=>((c.closest('label')||{}).textContent||'').trim()).filter(Boolean):[];}
function opLocDone(ids){return!!(opV('client')&&opV('site'))&&!opSecMiss(opLoc(),ids).length;}
function opPermDone(ids){return opAgreed()&&!opSecMiss($('permitSec'),ids).length;}
function opLocText(){return'📍 '+[opV('client'),opV('site'),opV('contact')?'for '+opV('contact'):''].filter(Boolean).join(' · ');}
function opPermText(){const t=opTicks();const tm=opV('engineers').split(',').map(x=>x.trim()).filter(Boolean).length;return'🦺 Permit '+opV('permit')+(opV('permitWriter')?' ('+opV('permitWriter')+')':'')+(tm?' · '+tm+(tm===1?' person':' people'):'')+(t.length?' · '+(t.length>1?t.length+' safety ticks':t[0]):'')+' · Safety agreed';}
function opFold(sec,txt){if(!sec)return;const sum=sec.querySelector(':scope>.foldsum');if(sum)sum.innerHTML='<span class="fs-t">'+esc(txt)+'</span><span class="fs-e">✎ Edit</span>';
if(sec.classList.contains('folded'))return;const r=sec.getBoundingClientRect(),nx=sec.nextElementSibling,b=nx?nx.getBoundingClientRect().top:0;
delete sec.dataset.opv;sec.classList.add('folded','opfold');if(r.top<0&&nx){const d=nx.getBoundingClientRect().top-b;if(d)window.scrollBy(0,d);}}
function opOpen(sec){if(sec){sec.classList.remove('folded');delete sec.dataset.opv;}}
function opSig(sec){return sec===opLoc()?[opV('client'),opV('site'),opV('contact')].join('|'):[opV('permit'),opV('permitWriter'),opTicks().join(',')].join('|');}
function opSoon(sec,ms){if(!sec)return;const k=sec.id||'loc';clearTimeout(opT[k]);opT[k]=setTimeout(()=>{if(!opActive()||sec.classList.contains('folded'))return;
const a=document.activeElement;if(a&&sec.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&!/^(checkbox|radio|button|hidden)$/.test(a.type||''))return;
if(sec.dataset.opv!=null&&sec.dataset.opv===opSig(sec))return;
const ids=opIds();if(sec===opLoc()&&opLocDone(ids))opFold(sec,opLocText());},ms||900);}
function opAgreeEl(){const s=$('permitSec');if(!s)return null;let el=s.querySelector('.opagree');if(!el){const inner=s.querySelector('.secbody-in')||s;el=document.createElement('div');el.className='opagree no-print';el.hidden=true;
el.innerHTML='<button type="button" class="opagreebtn">✓ Permit checked – safety agreed</button><small>Tick the safety boxes that apply, then tap this. It folds the permit away – tap it again any time to change it.</small>';inner.appendChild(el);}return el;}
function jpBuild(){if($('job1Panel'))return $('job1Panel');const a=$('jobSec');if(!a)return null;
const parts=[a,form.querySelector('section[data-step="2"]:not(#jobSec)'),$('safeSec'),form.querySelector('section.photo-sec'),$('videoSec'),$('partsTable')&&$('partsTable').closest('section'),$('statusSec'),$('dbxSec')].filter(Boolean);
const p=document.createElement('div');p.id='job1Panel';p.className='jpanel';
p.innerHTML='<button type="button" class="jphead no-print" data-jphead="1"><span class="xjnum">🔧 Job 1</span><span class="xjsum"></span><span class="jpedit">✎ Edit</span><span class="xjchev">▾</span></button><div class="jpbody"></div>';
a.before(p);const body=p.querySelector('.jpbody');parts.forEach(x=>body.appendChild(x));
const f=document.createElement('div');f.className='jpfoot no-print';f.innerHTML='<button type="button" class="jpdone" data-jpdone="1">Done with job 1 ✓</button>';body.appendChild(f);return p;}
function jpAll(){const a=[];if($('job1Panel'))a.push($('job1Panel'));if($('moreJobs'))a.push(...$('moreJobs').children);return a;}
function jpNum(p){return p.id==='job1Panel'?1:+p.dataset.xj;}
function jpOf(n){return jpAll().find(p=>jpNum(p)===n)||null;}
function jpScrollTo(p){if(!p)return;const y=p.getBoundingClientRect().top+window.scrollY-72;window.scrollTo({top:Math.max(0,y),behavior:reduceMotion()?'auto':'smooth'});}
function jpOpen(n,scroll){jpBuild();if(!jpOf(n))n=1;jpAll().forEach(p=>p.classList.toggle('xjshut',jpNum(p)!==n));jpPaint();if(scroll)jpScrollTo(jpOf(n));}
function jpShut(n,scroll){const p=jpOf(n);if(!p)return;p.classList.add('xjshut');jpPaint();if(scroll)jpScrollTo(p);}
function jpVals(n){if(n===1)return{machine:opV('machine'),jobNo:opV('jobNo'),status:opV('status'),requested:opV('requested'),workDone:opV('workDone')};const c=xjCardOf(n);return c?xjData(c):{};}
function jpSumOf(o){o=o||{};const what=String(o.machine||'').trim()||String(o.requested||o.workDone||'').trim().split(/\n/)[0].slice(0,40);const wo=String(o.jobNo||'').trim();
return[what,o.status?STATUS[o.status]:((what||wo)?'Not finished':''),wo?'WO '+wo:''].filter(Boolean).join(' · ')||'Not filled in yet';}
function jpMiss(n,ids){if(n>1)return(ids||[]).filter(id=>id.indexOf('j'+n+'_')===0);const p=$('job1Panel');return(ids||[]).filter(id=>{if(/^j\d_/.test(id))return false;let el=null;try{el=fieldEl('job',id);}catch(e){}return!!(el&&p&&p.contains(el));});}
function jpComplete(n,ids){const o=jpVals(n);return!!o.status&&!jpMiss(n,ids).length;}
function jpPaint(){const p1=$('job1Panel');if(!p1||kind!=='job')return;const ids=opIds();
jpAll().forEach(p=>{const n=jpNum(p);const ok=jpComplete(n,ids);const sum=p.querySelector(':scope>.jphead .xjsum,:scope>.xjhead .xjsum');if(sum)sum.textContent=jpSumOf(jpVals(n));
p.classList.toggle('jpok',ok);const d=p.querySelector('.jpdone[data-jpdone="'+n+'"]');if(d)d.textContent=ok?'✓ Job '+n+' is complete – done':'Done with job '+n+' ✓';});
const multi=xjCount()>0;if(photosEl)photosEl.querySelectorAll('.box[data-i]').forEach(b=>{const i=+b.dataset.i;b.classList.toggle('pjother',multi&&isPic(state.photos[i])&&pjOf(i)!==1);});}
function jfSec(){return[...form.querySelectorAll('section[data-step="5"]')].find(s=>s.id!=='dbxSec'&&s.querySelector('[name=completedBy]'))||null;}
function jfBar(){const s=jfSec();if(!s)return null;let b=form.querySelector('.jfready');if(!b){b=document.createElement('button');b.type='button';b.className='pvready jfready no-print';
b.innerHTML='<span class="pvrico">✉️</span><span class="pvrt"><b>Ready to finish</b><small></small></span><span class="pvrg">›</span>';s.before(b);}return b;}
function jfFinOpen(open){const s=jfSec();if(!s)return;const asj=document.body.classList.contains('asjob');const shut=!open&&!asj&&opActive();s.classList.toggle('jfshut',shut);const b=jfBar();if(b){b.hidden=!shut;
const who=opV('completedBy');b.querySelector('small').textContent=(who?'Your name: '+who+' · ':'')+'Tap to check and send';}}
function opPaint(){if(kind!=='job'||!$('job1Panel'))return;const ag=opAgreeEl();if(ag){const pn=opV('permit');ag.hidden=!pn||mode==='view';const b=ag.querySelector('.opagreebtn');if(b)b.textContent=opAgreed()?'✓ Safety agreed – fold it away':'✓ Permit checked – safety agreed';}
const ids=opIds();const loc=opLoc(),ps=$('permitSec');
if(loc&&loc.classList.contains('folded')){if(opLocDone(ids))opFold(loc,opLocText());}
if(ps&&ps.classList.contains('folded')&&opV('permit'))opFold(ps,opPermText());
jpPaint();}
function opInit(){if(kind!=='job')return;jpBuild();opAgreeEl();try{teamPlace();}catch(e){}if(form.classList.contains('tabmode'))return;
const ids=opIds(),loc=opLoc(),ps=$('permitSec');
if(mode==='view'){opOpen(loc);opOpen(ps);jpAll().forEach(p=>p.classList.remove('xjshut'));jpPaint();try{jfFinOpen(true);}catch(e){}return;}
if(!(mode==='new'||mode==='edit'))return;
if(opLocDone(ids))opFold(loc,opLocText());else opOpen(loc);
const pn=opV('permit');if(pn&&!opAgreed()&&opTicks().length){try{localStorage.setItem(OP_OK,pn);}catch(e){}}
if(opPermDone(ids))opFold(ps,opPermText());else opOpen(ps);
let n=0;if(opPin&&Date.now()-opPin.t<4000)n=opPin.n;else{const all=jpAll().map(jpNum);n=all.find(k=>!jpComplete(k,ids))||0;if(!n&&all.length===1)n=1;}
if(n)jpOpen(n);else{jpAll().forEach(p=>p.classList.add('xjshut'));jpPaint();}try{jfFinOpen(false);}catch(e){}opPaint();}
jpBuild();opAgreeEl();try{teamPlace();}catch(e){}
form.addEventListener('focusout',e=>{if(e.target.classList&&e.target.classList.contains('foldsum'))return;const sec=e.target.closest&&e.target.closest('section');if(sec&&sec===opLoc()&&opActive())opSoon(sec,700);});
form.addEventListener('click',e=>{const loc=opLoc();if(loc&&loc.contains(e.target)&&e.target.closest('.chips button:not(.other),.sameday')&&opActive())opSoon(loc,900);},true);
form.addEventListener('click',e=>{
const ag=e.target.closest('.opagreebtn');if(ag){e.preventDefault();const pn=opV('permit');if(!pn)return;try{localStorage.setItem(OP_OK,pn);}catch(x){}
const ps=$('permitSec');const miss=opSecMiss(ps,opIds());if(miss.length){try{showMissing('job',collect());}catch(x){}return;}opFold(ps,opPermText());opPaint();return;}
const h=e.target.closest('[data-jphead]');if(h){e.preventDefault();const p=$('job1Panel');if(p.classList.contains('xjshut'))jpOpen(1,true);else jpShut(1);return;}
const d=e.target.closest('[data-jpdone]');if(d){e.preventDefault();jpShut(+d.dataset.jpdone,true);save();return;}
const rb=e.target.closest('.jfready');if(rb){e.preventDefault();jfFinOpen(true);let miss=[];try{miss=opIds();}catch(x){}
if(miss.length){try{showMissing('job',collect());}catch(x){}return;}
const bar=$('submitBtn');const fs=jfSec();const tgt=(bar&&bar.offsetParent!==null)?bar:fs;if(tgt){const y=tgt.getBoundingClientRect().top+window.scrollY-(tgt===bar?innerHeight-120:72);window.scrollTo({top:Math.max(0,y),behavior:reduceMotion()?'auto':'smooth'});}return;}});
form.addEventListener('input',e=>{if(e.target.name==='permit'){const ps=$('permitSec');if(ps&&ps.classList.contains('folded')&&!opAgreed())opOpen(ps);}});
const PV_OK=sk('mayday-ppm-permit-ok');
var pvT=null;
function pvVisit(){return $('ppmVisit');}
function pvActive(){return kind==='ppm'&&(mode==='new'||mode==='edit')&&!pform.classList.contains('tabmode');}
function pvV(name){const el=pform.elements[name];if(!el)return'';if(!el.tagName&&el.length){const c=[...el].find(x=>x.checked);return c?c.value:'';}return String(el.value||'').trim();}
function pvAgreed(){const pn=pvV('permit');if(!pn)return true;try{return localStorage.getItem(PV_OK)===pn;}catch(e){return false;}}
function pvIds(){try{return missingIds('ppm',collectP())||[];}catch(e){return[];}}
function pvSecMiss(sec,ids){return(ids||[]).filter(id=>{let el=null;try{el=fieldEl('ppm',id);}catch(e){}return!!(el&&sec&&sec.contains(el));});}
function pvVisitDone(ids){return!!(pvV('client')&&pvV('site'))&&pvAgreed()&&!pvSecMiss(pvVisit(),ids).length;}
function pvVisitText(){const d=pvV('date');let dd='';try{if(d)dd=d.split('-').reverse().join('/');}catch(e){}
return'📋 '+[pvV('client'),pvV('site'),pvV('area'),dd,pvV('permit')?'Permit '+pvV('permit'):''].filter(Boolean).join(' · ');}
function pvSig(){return['client','site','date','area','permit','permitWriter','teamOther'].map(pvV).join('|');}
function pvAgreeEl(){const s=pvVisit();if(!s)return null;let el=s.querySelector('.opagree');if(!el){const inner=s.querySelector('.secbody-in')||s;el=document.createElement('div');el.className='opagree no-print';el.hidden=true;
el.innerHTML='<button type="button" class="opagreebtn pvagree">✓ Permit checked – fold visit details away</button><small>Folds this section away. Tap the summary row any time to change it.</small>';inner.appendChild(el);}return el;}
function pvBar(){const s=$('ppmFinish');if(!s)return null;let b=pform.querySelector('.pvready');if(!b){b=document.createElement('button');b.type='button';b.className='pvready no-print';
b.innerHTML='<span class="pvrico">✉️</span><span class="pvrt"><b>Ready to finish</b><small></small></span><span class="pvrg">›</span>';s.before(b);}return b;}
function pvFinOpen(open){const s=$('ppmFinish');if(!s)return;s.classList.toggle('pvshut',!open);const b=pvBar();if(b){b.hidden=open||mode==='view';
const who=pvV('completedBy');b.querySelector('small').textContent=(who?'Your name: '+who+' · ':'')+'Tap to check and send';}}
function finOpenFor(el){const s=el&&el.closest&&el.closest('section.pvshut,section.jfshut');if(!s)return;if(s.id==='ppmFinish')pvFinOpen(true);else jfFinOpen(true);}
function pvSoon(ms){const sec=pvVisit();if(!sec)return;clearTimeout(pvT);pvT=setTimeout(()=>{if(!pvActive()||sec.classList.contains('folded'))return;
const a=document.activeElement;if(a&&sec.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&!/^(checkbox|radio|button|hidden)$/.test(a.type||''))return;
if(sec.dataset.opv!=null&&sec.dataset.opv===pvSig())return;
if(pvVisitDone(pvIds()))opFold(sec,pvVisitText());},ms||900);}
function pvPaintAgree(){const ag=pvAgreeEl();if(!ag)return;const pn=pvV('permit');ag.hidden=!pn||mode==='view';let ok=false;try{ok=!!pn&&localStorage.getItem(PV_OK)===pn;}catch(e){}
ag.querySelector('.opagreebtn').textContent=ok?'✓ Permit checked – fold it away':'✓ Permit checked – fold visit details away';}
function pvInit(){if(kind!=='ppm'||pform.classList.contains('tabmode'))return;const sec=pvVisit();if(!sec)return;pvPaintAgree();
const b=pvBar();
if(mode==='view'){opOpen(sec);if(b)b.hidden=true;$('ppmFinish').classList.remove('pvshut');return;}
if(!(mode==='new'||mode==='edit'))return;
if(pvVisitDone(pvIds()))opFold(sec,pvVisitText());else opOpen(sec);
pvFinOpen(false);}
pform.addEventListener('focusout',e=>{if(e.target.classList&&e.target.classList.contains('foldsum'))return;const sec=e.target.closest&&e.target.closest('section');if(sec&&sec===pvVisit()&&pvActive())pvSoon(800);});
pform.addEventListener('click',e=>{const sec=pvVisit();if(sec&&sec.contains(e.target)&&e.target.closest('.chips button:not(.other),.sameday')&&pvActive())pvSoon(900);},true);
pform.addEventListener('click',e=>{
const ag=e.target.closest('.pvagree');if(ag){e.preventDefault();const pn=pvV('permit');if(pn){try{localStorage.setItem(PV_OK,pn);}catch(x){}}
const sec=pvVisit();if(!pvVisitDone(pvIds())){if(!(pvV('client')&&pvV('site')))toast('Pick the client and site first');else{try{showMissing('ppm',collectP());}catch(x){}}return;}
opFold(sec,pvVisitText());return;}
const rb=e.target.closest('.pvready');if(rb){e.preventDefault();pvFinOpen(true);
const miss=pvIds();
const vs=pvVisit();if(miss.length&&vs&&pvSecMiss(vs,miss).length)opOpen(vs);
if(miss.length){try{showMissing('ppm',collectP());}catch(x){}return;}
const bar=$('submitBtn');const tgt=(bar&&bar.offsetParent!==null)?bar:$('ppmFinish');const y=tgt.getBoundingClientRect().top+window.scrollY-(tgt===bar?innerHeight-120:72);window.scrollTo({top:Math.max(0,y),behavior:reduceMotion()?'auto':'smooth'});return;}});
pform.addEventListener('input',e=>{if(e.target.name==='permit'){const sec=pvVisit();if(sec&&sec.classList.contains('folded')&&!pvAgreed())opOpen(sec);}try{pvPaintAgree();}catch(x){}});
var TAB_ICON={
ov:'<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="11" height="11" rx="3" fill="#c8102e"/><rect x="18" y="3" width="11" height="11" rx="3" fill="#f5a524"/><rect x="3" y="18" width="11" height="11" rx="3" fill="#5fb37a"/><rect x="18" y="18" width="11" height="11" rx="3" fill="#8fb4ff"/></svg>',
site:'<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="M6 6h14l6 6v16H6z" fill="#e9edf2"/><path d="M20 6v6h6" fill="#c9d1db"/><path d="M10 16h10M10 20h7" stroke="#6b7480" stroke-width="2" stroke-linecap="round"/><circle cx="23" cy="23" r="6" fill="#1b9a4a"/><path d="m20.4 23 1.8 1.8 3.4-3.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 3.5c-2.6 0-4.5 2-4.5 4.4C6.5 11.4 11 15 11 15s4.5-3.6 4.5-7.1c0-2.4-1.9-4.4-4.5-4.4z" fill="#c8102e"/><circle cx="11" cy="8" r="1.8" fill="#fff"/></svg>',
job:'<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="18" width="26" height="7" rx="3.5" fill="#3a414b"/><circle cx="7" cy="21.5" r="2.2" fill="#9aa3ae"/><circle cx="25" cy="21.5" r="2.2" fill="#9aa3ae"/><rect x="9" y="12" width="7" height="6" rx="1" fill="#f5a524"/><rect x="17" y="10" width="7" height="8" rx="1" fill="#e08a00"/><path d="m22 3 3 3-7.5 7.5-3.2.4.4-3.2z" fill="#c8102e"/><path d="m24 2.5 2.5 2.5" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>',
work:'<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="5" width="17" height="23" rx="3" fill="#e9edf2"/><rect x="9" y="3" width="9" height="5" rx="2" fill="#6b7480"/><path d="M9 13h9M9 17h9M9 21h5" stroke="#9aa3ae" stroke-width="2" stroke-linecap="round"/><rect x="20" y="13" width="7" height="11" rx="3.5" fill="#c8102e"/><path d="M18 21a5.5 5.5 0 0 0 11 0M23.5 26.5V29" fill="none" stroke="#f5a524" stroke-width="2" stroke-linecap="round"/></svg>',
pics:'<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="9" width="21" height="16" rx="4" fill="#3a414b"/><rect x="8" y="6" width="8" height="5" rx="2" fill="#3a414b"/><circle cx="13.5" cy="17" r="5" fill="#8fb4ff"/><circle cx="13.5" cy="17" r="2.4" fill="#2a4c8f"/><path d="M24 17l5 2.2-2.4 5.4-2.4-1.1-1.5 3.3-2.3-1 1.5-3.4-2.4-1z" fill="#f5a524"/></svg>',
insp:'<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="5" width="20" height="24" rx="3" fill="#e9edf2"/><rect x="10" y="3" width="10" height="5" rx="2" fill="#6b7480"/><path d="m9 13 2 2 3-3.5M9 20l2 2 3-3.5" fill="none" stroke="#1b9a4a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 14h5M17 21h5" stroke="#9aa3ae" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="24" r="5.5" fill="#f5a524"/><path d="M24 21.5v3M24 26.6v.1" stroke="#3b2500" stroke-width="2" stroke-linecap="round"/></svg>'};
const TAB_DEF={job:[['ov','Overview'],['site','Site'],['job','Job'],['work','Work'],['pics','Photos']],ppm:[['ov','Overview'],['site','Site'],['insp','Inspections']]};
var tabSt={job:{tab:'ov',j:1},ppm:{tab:'ov',j:1}},tabTagged=false;
function jobTabsOk(){return!!(window.__demo&&/[?&]jobtabs=1/.test(location.search));}
function tabsOn(k){if(window.__demo&&!/[?&]tabs=1/.test(location.search))return false;if(!jobTabsOk())return false;return featOn('tabLayout');}
function tabTag(){if(tabTagged)return;tabTagged=true;
const T=(el,t)=>{if(el)el.dataset.tab=t;};
T(form.client&&form.client.closest('section'),'site');T($('permitSec'),'site');T($('safeSec'),'site');
T($('job1Band'),'job');T($('jobSec'),'job');T(form.querySelector('section[data-step="2"]:not(#jobSec)'),'work');T($('statusSec'),'work');T($('dbxSec'),'work');
T(form.querySelector('section.photo-sec'),'pics');T($('videoSec'),'pics');T($('partsTable')&&$('partsTable').closest('section'),'pics');
T($('moreJobsWrap'),'xj');T(form.completedBy&&form.completedBy.closest('section'),'ov');
T($('ppmVisit'),'site');T($('psafeSec'),'site');T($('ppmInsp'),'insp');T($('ppmNotes'),'insp');T(pform.querySelector('.scanhero'),'insp');T($('ppmFinish'),'ov');
[[form,'job'],[pform,'ppm']].forEach(([fm,k])=>{const top=document.createElement('div');top.className='ttop no-print';top.id=k==='ppm'?'pTabTop':'tabTop';
const fs0=fm.querySelector('fieldset');fs0.before(top);const hd=fs0.querySelector(':scope > header');if(hd)hd.dataset.tab='ov';
const ov=document.createElement('div');ov.className='ovpanel no-print';ov.id=k==='ppm'?'pOvPanel':'ovPanel';ov.dataset.tab='ov';top.after(ov);});}
function tabFields(k){return k==='ppm'?collectP():collect();}
function missWhere(k,id){const fm=k==='ppm'?pform:form;const m=String(id).match(/^j(\d)_(.+)$/);
if(m){const el=fm.querySelector('[name="'+id+'"]');const p=el&&el.closest('[data-xpart]');return{j:+m[1],tab:p?p.dataset.xpart:'work'};}
let el=null;try{el=fieldEl(k,id);}catch(e){}const sec=el&&el.closest('[data-tab]');let tab=sec?sec.dataset.tab:'ov';if(tab==='xj')tab='work';return{j:1,tab};}
function tabState(k){const f=tabFields(k);let miss=[];try{miss=missingIds(k,f).map(id=>Object.assign({id,label:missLabel(k,id)},missWhere(k,id)));}catch(e){}
const nJobs=k==='job'?xjCount()+1:1;const has=(j,tab)=>miss.some(x=>x.j===j&&x.tab===tab);
const jf=(j,key)=>String((j===1?f[key]:f['j'+j+'_'+key])||'').trim();
const parts=[];parts.push({j:0,tab:'site',ok:!!(f.client&&f.site)&&!has(1,'site')});
if(k==='job'){for(let j=1;j<=nJobs;j++){parts.push({j,tab:'job',ok:!!(jf(j,'machine')||jf(j,'jobNo'))&&!has(j,'job')});parts.push({j,tab:'work',ok:!!jf(j,'workDone')&&!!jf(j,'status')&&!has(j,'work')});}}
else parts.push({j:1,tab:'insp',ok:(pjobs||[]).filter(jobHas).length>0&&!has(1,'insp')});
parts.push({j:0,tab:'ov',ok:!!f.completedBy&&!has(1,'ov')});
const LBL={site:'Client and site',job:'asset or job no.',work:'what you did and how it ended',insp:'At least one inspection',ov:'Your name'};
const left=miss.slice();parts.forEach(p=>{if(p.ok)return;const j=p.j||1;if(left.some(x=>x.j===j&&x.tab===p.tab))return;
left.push({id:'part_'+p.tab+j,j,tab:p.tab,label:(p.tab==='job'||p.tab==='work')?((nJobs>1?'Job '+j+' – ':'')+LBL[p.tab]):LBL[p.tab]});});
return{f,miss:left,nJobs,parts,done:parts.filter(p=>p.ok).length,total:parts.length};}
function tabPics(j){const out=[];(state.photos||[]).forEach((p,i)=>{if(!isPic(p))return;const t=form['pj'+i]?(+form['pj'+i].value||1):1;if(t===j)out.push(p);});return out;}
function tabParts(f,j){let n=0;if(j===1){for(let i=0;f['pDesc'+i]!==undefined;i++)if(String(f['pDesc'+i]||f['pNo'+i]||'').trim())n++;}else{for(let i=0;f['j'+j+'_pd'+i]!==undefined;i++)if(String(f['j'+j+'_pd'+i]||f['j'+j+'_pn'+i]||'').trim())n++;}return n;}
function tabRender(k){tabTag();const fm=k==='ppm'?pform:form;const top=$(k==='ppm'?'pTabTop':'tabTop'),ov=$(k==='ppm'?'pOvPanel':'ovPanel');
const on=tabsOn(k)&&(mode==='new'||mode==='edit'||mode==='view');fm.classList.toggle('tabmode',on);
if(!on){document.body.classList.remove('tabsui');fm.querySelectorAll('.tabhide').forEach(el=>el.classList.remove('tabhide'));if(top)top.hidden=true;if(ov)ov.hidden=true;return false;}
top.hidden=false;ov.hidden=false;const st=tabSt[k];const S=tabState(k);if(st.j>S.nJobs)st.j=1;
const f=S.f,defs=TAB_DEF[k],idx=Math.max(0,defs.findIndex(d=>d[0]===st.tab));
const tabMiss=t=>S.miss.some(x=>x.tab===t);const tabOk=t=>S.parts.filter(p=>p.tab===t).every(p=>p.ok);
const C=2*Math.PI*21,off=C-C*S.done/Math.max(1,S.total),all=S.done===S.total;
const title=k==='ppm'?([f.site,f.area].filter(Boolean).join(' · ')||'Inspections'):([f.machine,f.site].filter(Boolean).join(' · ')||'Jobs');
const left=S.miss.length;
document.body.classList.toggle('tabsui',true);
top.innerHTML=`<div class="ttrow"><button type="button" class="tthome" data-tthome="1" aria-label="Home"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/></svg><span>Home</span></button><svg width="54" height="54" viewBox="0 0 48 48" role="img" aria-label="${S.done} of ${S.total} parts done"><circle cx="24" cy="24" r="21" fill="none" stroke="#2b3037" stroke-width="5"/><circle cx="24" cy="24" r="21" fill="none" stroke="${all?'#2fb35c':'#e23a52'}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 24 24)" class="ttring"/><text x="24" y="29" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${S.done}/${S.total}</text></svg>
<div class="tttxt"><span class="ttk">${mode==='view'?'Saved report':(mode==='edit'?'Editing':(k==='ppm'?'New report · Inspections':'New report · Jobs'))}</span><b>${esc(title)}</b><span>${mode==='view'?esc(f.reportNo||''):(left?left+' thing'+(left>1?'s':'')+' left':'Ready to save')}</span></div></div>
<div class="ttabs" style="grid-template-columns:repeat(${defs.length},minmax(0,1fr))">${defs.map(([id,lab],i)=>{const sel=id===st.tab;const opt=id==='pics';const ok=id==='ov'||tabOk(id);const mis=tabMiss(id);
const dot=id==='ov'?'':(mis?'<span class="tdot tmiss">!</span>':(opt?((tabPics(1).length||tabParts(f,1))?'<span class="tdot tok"></span>':'<span class="tdot topt"></span>'):(ok?'<span class="tdot tok"></span>':'')));
return`<button type="button" class="ttab${sel?' on':''}" data-tgo="${id}" aria-label="${esc(lab)}"${sel?' aria-current="page"':''}><span class="tico">${TAB_ICON[id]}${dot}</span><span class="tlab">${esc(lab)}</span></button>`;}).join('')}
<span class="tline" style="width:${100/defs.length}%;transform:translateX(${idx*100}%)"><i></i></span></div>
${(k==='job'&&S.nJobs>1&&['job','work','pics'].includes(st.tab))?`<div class="tjobs">${Array.from({length:S.nJobs},(_,i)=>{const j=i+1;const nm=String((j===1?f.machine:f['j'+j+'_machine'])||'').trim();const mis=S.miss.some(x=>x.j===j);return`<button type="button" class="tjob${st.j===j?' on':''}" data-tj="${j}"><b>Job ${j}</b>${nm?' · '+esc(nm.length>14?nm.slice(0,13)+'…':nm):''}${mis?'<span class="tjdot"></span>':''}</button>`;}).join('')}</div>`:''}`;
fm.querySelectorAll('[data-tab]').forEach(el=>{const t=el.dataset.tab;let show;
if(t==='xj')show=k==='job'&&st.j>1&&['job','work','pics'].includes(st.tab);else if(k==='job'&&['job','work','pics'].includes(t))show=st.tab===t&&st.j===1;else show=st.tab===t;
el.classList.toggle('tabhide',!show);});
if(k==='job'&&$('moreJobs'))[...$('moreJobs').children].forEach(c=>{c.classList.toggle('tabhide',+c.dataset.xj!==st.j);c.classList.remove('xjshut');c.querySelectorAll('[data-xpart]').forEach(p=>p.classList.toggle('tabhide',p.dataset.xpart!==st.tab));});
if(st.tab==='ov')ovRender(k,S);
return true;}
function ovMini(k,S){const f=S.f;const st=(j,tab)=>{const p=S.parts.find(x=>x.j===j&&x.tab===tab);const m=S.miss.some(x=>x.j===(j||1)&&x.tab===tab);return m?'miss':(p&&p.ok?'ok':'');};
const card=(tab,j,label,body,i,cls)=>`<button type="button" class="ovc ${cls||''} ovc-${st(j,tab)}" data-tgo="${tab}" data-tj="${j||1}" style="animation-delay:${i*60}ms"><span class="ovl">${label}</span>${body}</button>`;
const safe=['loto','confined','hotwork','height','roof','guards','safeHandover'].filter(x=>f[x]).length;
let h=`<div class="ovgrid">`;let i=0;
h+=card('site',0,'Site &amp; permit',`<span class="ovchips">${[f.client,f.site].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')||'<em>Tap to pick</em>'}</span>${f.permit?`<span class="ovpermit">${esc(f.permit)}</span>`:'<span class="ovsoft">No permit yet</span>'}<span class="ovbars">${Array.from({length:Math.min(safe,7)},()=>'<i></i>').join('')}</span><span class="ovsoft">${safe} safety tick${safe===1?'':'s'}</span>`,i++);
if(k==='job'){for(let j=1;j<=S.nJobs;j++){const g=key=>String((j===1?f[key]:f['j'+j+'_'+key])||'').trim();
if(S.nJobs>1)h+=`<div class="ovjob">Job ${j}${g('machine')?' · '+esc(g('machine')):''}</div>`;
const ts=g('tStart'),tf=g('tFinish');const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));const pct=(ts&&tf)?Math.max(8,Math.min(100,((mins(tf)-mins(ts)+1440)%1440)/600*100)):0;
h+=card('job',j,'The job',`<b class="ovbig">${esc(g('machine')||'No asset yet')}</b><span class="ovsoft">${esc([g('line'),g('jobNo')].filter(Boolean).join(' · ')||'Line and job no. not set')}</span><span class="ovtime"><span><i style="width:${pct}%"></i></span>${ts||tf?esc((ts||'?')+'–'+(tf||'?')):'No times'}</span>`,i++);
const s=g('status');const SL={complete:['Complete','#1b7a3a','#fff'],temp:['Temporary fix','#b45309','#fff'],further:['More work needed','#c8102e','#fff']}[s]||['Status needed','#fff3dc','#7a4a00'];
const wd=g('workDone');h+=card('work',j,'What you did',`<span class="ovtext">${esc(wd?(wd.length>70?wd.slice(0,68)+'…':wd):'Nothing written yet')}</span><span class="ovbadge" style="background:${SL[1]};color:${SL[2]}">${SL[0]}</span>`,i++);
const pics=tabPics(j),np=tabParts(f,j);h+=card('pics',j,'Photos &amp; parts',`<span class="ovthumbs">${pics.slice(0,3).map(p=>`<img src="${safeSrc(p)}" alt="">`).join('')}${pics.length<3?'<span class="ovadd">+</span>':''}</span><span class="ovsoft">${pics.length} photo${pics.length===1?'':'s'} · ${np} part${np===1?'':'s'}</span>`,i++,'ovopt');}}
else{const list=(pjobs||[]).filter(jobHas);const iss=list.filter(isIssue).length;
h+=card('insp',1,'Inspections',`<b class="ovbig">${list.length} inspection${list.length===1?'':'s'}</b><span class="ovsoft">${list.length?(iss?iss+' with issues':'All OK so far'):'Scan a ticket or add one'}</span><span class="ovlist">${list.slice(0,4).map(j=>`<span><i class="${isIssue(j)?'bad':''}"></i>${esc(String(j.asset||j.line||j.wo||'Inspection'))}</span>`).join('')}${list.length>4?`<span class="ovsoft">+${list.length-4} more</span>`:''}</span>`,i++,'ovwide');}
h+='</div>';return h;}
function ovRender(k,S){const ov=$(k==='ppm'?'pOvPanel':'ovPanel');if(!ov)return;
const left=S.miss;const ban=left.length?`<div class="ovban ovban-miss"><span><b>${left.length} thing${left.length>1?'s':''} left</b><small>${esc(left.slice(0,3).map(x=>x.label).join(' · '))}${left.length>3?' …':''}</small></span><button type="button" data-tgo="${left[0].tab}" data-tj="${left[0].j}">Fix it</button></div>`
:`<div class="ovban ovban-ok"><span><b>${mode==='view'?'Saved report':'All done – ready to save'}</b><small>${mode==='view'?'Tap any card to see it':'Check it over, then Save'}</small></span></div>`;
const add=(k==='job'&&mode!=='view'&&S.nJobs<XJ_MAX)?`<button type="button" class="ovaddjob" data-ovadd="1">${'<svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="6" width="20" height="20" rx="5" fill="#dfe3e9"/><rect x="10" y="2" width="20" height="20" rx="5" fill="#fff" stroke="#b9c0ca" stroke-width="1.5"/><path d="M20 7v10M15 12h10" stroke="#c8102e" stroke-width="2.4" stroke-linecap="round"/></svg>'}<span><b>Another job, same permit</b><small>Up to ${XJ_MAX} · different permit = a new report</small></span></button>`:'';
ov.innerHTML=(mode==='new'||mode==='view'?`<div class="partbar">${partBarHtml(k)}</div>`:'')+(k==='job'?tqBanner()+bfAll():'')+(mode==='view'?'':ban)+ovMini(k,S)+add;if(k==='job')bfPastLoad();}try{jgRepaint();}catch(e){}
function tabGo(k,tab,j){const st=tabSt[k];st.tab=tab;if(j)st.j=j;if(typeof unfoldAll==='function')unfoldAll();tabRender(k);setTimeout(()=>{try{jgRepaint();}catch(e){}},350);
const fm=k==='ppm'?pform:form;fm.querySelectorAll('[data-tab]:not(.tabhide),[data-xpart]:not(.tabhide)').forEach((el,i)=>{el.classList.remove('tabin');void el.offsetWidth;el.style.animationDelay=(i*50)+'ms';el.classList.add('tabin');});
const top=$(k==='ppm'?'pTabTop':'tabTop');if(top){const y=top.getBoundingClientRect().top+window.scrollY-4;if(window.scrollY>y)window.scrollTo({top:y,behavior:reduceMotion()?'auto':'smooth'});}}
document.addEventListener('click',e=>{if(!tabsOn())return;const fmx=e.target.closest('#form,#ppmForm');if(!fmx)return;const k=fmx===pform?'ppm':'job';
if(e.target.closest('[data-tthome]')){e.preventDefault();$('tabHome').click();return;}
const a=e.target.closest('[data-ovadd]');if(a){e.preventDefault();if($('addJobBtn'))$('addJobBtn').click();return;}
const tj=e.target.closest('[data-tj]:not([data-tgo])');if(tj){e.preventDefault();tabGo(k,tabSt[k].tab,+tj.dataset.tj);return;}
const g=e.target.closest('[data-tgo]');if(g){e.preventDefault();tabGo(k,g.dataset.tgo,g.dataset.tj?Math.max(1,+g.dataset.tj):tabSt[k].j);}});
function grow(){document.querySelectorAll('form textarea').forEach(t=>{t.style.height='auto';t.style.height=(t.scrollHeight+2)+'px';});}
form.addEventListener('input',e=>{if(e.target.tagName==='TEXTAREA'){e.target.style.height='auto';e.target.style.height=(e.target.scrollHeight+2)+'px';}});
let saveT;
const newSubId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
function jsonHasUser_(v){if(v==null||v===false||v==='')return false;if(typeof v==='object'){if(Array.isArray(v))return v.some(jsonHasUser_);return Object.keys(v).some(k=>jsonHasUser_(v[k]));}const s=String(v).trim();if(!s||s==='{}'||s==='[]'||s==='null')return false;if(s.charAt(0)==='{'||s.charAt(0)==='['){try{return jsonHasUser_(JSON.parse(s));}catch(e){return true;}}return true;}
function customHasUser_(c){if(!c||typeof c!=='object')return false;return Object.keys(c).some(id=>{const x=c[id];const val=x&&typeof x==='object'&&'value'in x?x.value:x;if(val==null||val===''||val===false)return false;if(x&&x.type==='yesno'&&/^no$/i.test(String(val)))return false;return jsonHasUser_(val);});}
function lastCompletedBy_(){const names=[];try{['job','ppm'].forEach(k=>{const L=typeof lastOf==='function'?lastOf(k):null;if(L&&L.completedBy)names.push(String(L.completedBy));});}catch(e){}return names;}
function onlyDefaultType_(f,pre){pre=pre||'';const types=['type_breakdown','type_pm','type_project','type_fab','type_other'];const on=types.filter(t=>!!f[pre+t]);return!on.length||(on.length===1&&on[0]==='type_pm');}
function fieldHasUser_(k,v,f){
if(v==null||v===false||v==='')return false;
if(k==='custom')return customHasUser_(v);
if(k==='safeToStart')return typeof safeStartHas==='function'?safeStartHas(v):jsonHasUser_(v);
if(/^(ticketx|dbx|checks|permitExtra|permitUrl|safeHazards|safeControls|workBoxes)$/.test(k)||/^j[2-4]_(checks|workBoxes)$/.test(k))return jsonHasUser_(v);
if(/^(pDesc|pNo|pQty|pBin)\d+$/.test(k)||/^j[2-4]_p[dnqb]\d+$/.test(k))return String(v).trim()!=='';
if(k==='completedBy'){const n=String(v).trim();return!!n&&lastCompletedBy_().indexOf(n)<0;}
if(k==='reportNo'){const n=String(v).trim();return!!n&&n.toLowerCase()!=='auto';}
if(/^(j[2-4]_)?date$/.test(k))return false;
if(/^(j[2-4]_)?sameTeam$/.test(k))return v===false||v==='false';
if(/^(j[2-4]_)?type_/.test(k)){if(onlyDefaultType_(f,String(k).replace(/type_.*$/,'')))return false;return!!v;}
if(/^(bundle|subId|parts|kind)$/.test(k))return false;
if(/^(gps|lat|lng|lon|latitude|longitude|geo|geolat|geolng|geolon|accuracy|coords)$/i.test(k))return false;
if(/^pj\d+$/.test(k))return false;
if(typeof v==='boolean')return v===true;
if(typeof v==='object')return jsonHasUser_(v);
return String(v).trim()!=='';}
function asDraftHas_(d){if(!d||typeof d!=='object')return false;const c=Object.assign({},d);if(d.fields)c.fields=Object.assign({},d.fields,{client:'',site:''});else{c.client='';c.site='';}return hasUserData(c);}
function hasUserData(d){
if(!d||typeof d!=='object')return false;
const fromDraft='fields'in d||'photos'in d||'photoOrig'in d||'jobs'in d||'videos'in d||'subId'in d;
const f=(fromDraft?(d.fields||{}):d)||{};
if((d.photos||[]).some(Boolean))return true;
if((d.photoOrig||[]).some(Boolean))return true;
if((d.videos||[]).some(v=>v&&(v.file||v.id||v.url||v.name)))return true;
if((d.jobs||[]).some(j=>j&&(j.wo||j.asset||j.motor||(j.issues||[]).some(x=>x&&(String(x.text||'').trim()||(x.photos||[])[0]||(x.photos||[])[1]))||(j.parts||[]).some(p=>p&&(String(p.name||'').trim()||String(p.partNo||p.no||'').trim()||String(p.qty||'').trim()))||j.ticketPhoto||j.tk||jsonHasUser_(j.checks))))return true;
if(d.sigs&&Object.keys(d.sigs).some(k=>d.sigs[k]))return true;
return Object.keys(f).some(k=>fieldHasUser_(k,f[k],f));}
function mergeDraftPhotos_(d,x){d=d?Object.assign({},d):{fields:{}};
if(x){d.photos=(d.photos||[]).map((p,i)=>p||(x.photos||[])[i]||null);if((x.photos||[]).length>(d.photos||[]).length)d.photos=(d.photos||[]).concat(x.photos.slice((d.photos||[]).length));
if(x.photoOrig){d.photoOrig=(d.photoOrig||[]).map((p,i)=>p||(x.photoOrig||[])[i]||null);}
if(x.videos&&x.videos.length)d.videos=x.videos;
if(x.tickets&&d.jobs)x.tickets.forEach((tp,i)=>{if(d.jobs[i]&&tp&&!d.jobs[i].ticketPhoto)d.jobs[i].ticketPhoto=tp;});
if(x.photos&&d.jobs&&Array.isArray(x.photos[0]))x.photos.forEach((ps,i)=>{const j=d.jobs[i];if(!j||!ps)return;(j.issues||[]).forEach((iss,q)=>{const pp=ps[q];if(!iss||!pp)return;iss.photos=[0,1].map(p=>(iss.photos&&iss.photos[p])||pp[p]||null);});});}
return d;}
async function sweepEmptyDrafts(){let changed=false;
try{const d=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){return null;}})();
const x=await IDB.get('draft-job');
if((d||x)&&!hasUserData(mergeDraftPhotos_(d,x))){clearDraft();changed=true;}}catch(e){}
try{const p=(()=>{try{return JSON.parse(localStorage.getItem(PPMKEY)||'null');}catch(e){return null;}})();
const y=await IDB.get('draft-ppm');
if((p||y)&&!hasUserData(mergeDraftPhotos_(p,y))){clearPpmDraft();changed=true;}}catch(e){}
try{const all=await parkedAll(true);const keep=all.filter(e=>hasUserData(e.data||e));
if(keep.length!==all.length){await IDB.set('parked',keep);parked=keep.map(p=>({id:p.id,kind:p.kind,label:p.label,at:p.at}));parkIndex();changed=true;}}catch(e){}
if(changed&&typeof renderHome==='function')try{renderHome();}catch(e){}
return changed;}
const storeBad={};
function storeWarn(k,bad){storeBad[k]=!!bad;const any=Object.keys(storeBad).some(x=>storeBad[x]);let el=document.getElementById('storeWarn');
if(!any){if(el)el.hidden=true;return;}
if(!el){el=document.createElement('div');el.id='storeWarn';el.className='storewarn';el.setAttribute('role','alert');document.body.appendChild(el);}
el.textContent='⚠️ This phone’s storage is full – your report is NOT being saved on the phone. Send it now if you can, or free up space (old photos/videos), then carry on.';el.hidden=false;}
function save(now){if(mode!=='new'||kind!=='job')return;clearTimeout(saveT);saveT=null;const doSave=()=>{saveT=null;const data={fields:collect(),photos:state.photos,photoOrig:state.photoOrig||[],parts:partsBody.children.length,subId:state.subId,videos:(videos||[]).filter(v=>v&&(v.file||v.id||v.url))};
if(!hasUserData(data)){clearDraft();return;}
let lsOk=true;const media=(state.photos||[]).some(Boolean)||videos.some(v=>v.file);
try{const store={fields:data.fields,photos:data.photos,photoOrig:data.photoOrig,parts:data.parts,subId:data.subId};localStorage.setItem(KEY,JSON.stringify(store));}catch(e){try{localStorage.setItem(KEY,JSON.stringify({fields:data.fields,photos:Array(N).fill(null),parts:data.parts,subId:data.subId}));}catch(e2){lsOk=false;}}
IDB.set('draft-job',{subId:state.subId,photos:state.photos,photoOrig:state.photoOrig||[],videos:videos.filter(v=>v.file).map(v=>({file:v.file,name:v.name,size:v.size,cap:v.cap||'',job:v.job||1}))}).then(()=>storeWarn('job',!lsOk),()=>storeWarn('job',!lsOk||media));};if(now===true)doSave();else saveT=setTimeout(doSave,300);}
function loadDraft(){let d=null;try{d=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
const keep=!!(d&&hasUserData(d));
state={photos:(keep&&d.photos)||Array(N).fill(null),photoOrig:(keep&&d.photoOrig)||Array(N).fill(null),sigs:(keep&&d.sigs)||{},parts:5,subId:(d&&d.subId)||newSubId()};
setParts(keep?d.parts:undefined);
hubNotes.job='';if(keep)fill(d.fields);else{const L=lastOf('job');fill(L&&L.completedBy?{completedBy:L.completedBy}:{});form.date.value=todayISO();
if(!form.type_breakdown.checked&&!form.type_pm.checked&&!form.type_project.checked&&!form.type_fab.checked&&!form.type_other.checked)form.type_pm.checked=true;if(typeof syncJobTypePick==='function')syncJobTypePick();}
trimParts();showPhotos();
const sid=state.subId;
IDB.get('draft-job').then(x=>{if(!x||x.subId!==sid||state.subId!==sid||mode!=='new'||kind!=='job')return;
(x.photos||[]).forEach((p,i)=>{if(p&&!state.photos[i])state.photos[i]=p;});if(x.photoOrig){if(!state.photoOrig)state.photoOrig=Array(N).fill(null);x.photoOrig.forEach((p,i)=>{if(p&&!state.photoOrig[i])state.photoOrig[i]=p;});}showPhotos();
if(x.videos&&x.videos.length&&!videos.some(v=>v.file)){videos=x.videos.map(v=>({file:v.file,name:v.name,size:v.size,cap:v.cap,job:v.job||1}));renderVideos();}}).catch(()=>{});}
const DRAFTED=k=>{try{return localStorage.getItem(sk('mayday-drafted-'+k))==='1';}catch(e){return false;}};
const markDraft=(k,on)=>{try{on?localStorage.setItem(sk('mayday-drafted-'+k),'1'):localStorage.removeItem(sk('mayday-drafted-'+k));}catch(e){}};
function clearDraft(){markDraft('job',false);clearTimeout(saveT);try{localStorage.removeItem(KEY);}catch(e){}IDB.del('draft-job').catch(()=>{});}
form.addEventListener('input',save);form.addEventListener('change',e=>{if(e.target.type!=='file')save();});
form.addEventListener('submit',e=>e.preventDefault());
const PPMKEY=sk('mayday-ppm-v1');
const ppmTeam=makeTeam(pform,$('pteam'),$('pteamCount'),()=>psave());
let pjobs=[],pk=0,psubId=null,openK=null;
const MAXISS=5,PER=MAXISS*2;
const issStatus=s=>s==='fixed'?'fixed':s==='temp'?'temp':'open';
const MAXPARTS=20;
const partHas=p=>!!(String(p&&p.name||'').trim()||String(p&&p.partNo||'').trim()||String(p&&p.qty||'').trim());
const cleanParts=arr=>(Array.isArray(arr)?arr:[]).slice(0,MAXPARTS).map(p=>({name:String((p&&p.name)||'').trim(),partNo:String((p&&(p.partNo||p.no))||'').trim(),qty:String((p&&p.qty)!=null?p.qty:'').trim()})).filter(partHas);
const newPart=p=>({name:(p&&p.name)||'',partNo:(p&&(p.partNo||p.no))||'',qty:(p&&p.qty)!=null&&String(p.qty)!==''?String(p.qty):'1'});
const newIss=x=>({text:(x&&x.text)||'',status:issStatus(x&&x.status),photos:((x&&x.photos)||[null,null]).slice(0,2),photoIds:((x&&x.photoIds)||[null,null]).slice(0,2)});
function asSessionEmpty_(){try{if(!asS)return false;if(asS.saving||asCapturing||asBusyOn)return false;
if((asS.tickets||[]).length||(asS.manual||[]).length||String(asS.note||'').trim())return false;
if(Object.keys(asS.ticks||{}).some(k=>asS.ticks[k]&&Object.keys(asS.ticks[k]).length))return false;
const b=asS.bundle;
for(const k of['job','ppm']){const d=partDraft(k);if(!d)continue;if(b&&d.fields&&d.fields.bundle&&d.fields.bundle!==b)continue;if(asDraftHas_(d))return false;
try{}catch(e){}}
if(mode==='new'&&((state.photos||[]).some(Boolean)||(state.videos||[]).some(Boolean)))return false;
try{if(asItems().items.length)return false;}catch(e){return false;}
return true;}catch(e){return false;}}
async function asDropEmpty_(){if(!asSessionEmpty_())return false;
for(const k of['job','ppm']){const d=partDraft(k);if(!d)continue;let x=null;try{x=await IDB.get(k==='ppm'?'draft-ppm':'draft-job');}catch(e){return false;}
if(asDraftHas_(mergeDraftPhotos_(d,x)))return false;}
if(!asSessionEmpty_())return false;
const b=asS.bundle;asEnd();
['job','ppm'].forEach(k=>{const d=partDraft(k);if(d&&(!b||!d.fields||!d.fields.bundle||d.fields.bundle===b)&&!asDraftHas_(d)){if(k==='ppm')clearPpmDraft();else clearDraft();}});
return true;}
function newJob(src){src=src||{};let iss=src.issues;
if(!iss&&(src.notes||(src.photos&&(src.photos[0]||src.photos[1]))))iss=[{text:src.notes||'',photos:src.photos,photoIds:src.photoIds,status:(src.issueStatuses&&src.issueStatuses[0])||'open'}];
return{k:++pk,wo:src.wo||'',asset:src.asset||src.line||'',motor:src.motor||src.machine||'',procArea:src.procArea||'',task:src.task||'',note:src.note||'',extra:src.extra||'',
itype:src.itype==='visual'?'visual':src.itype===''?'':'full',ireason:src.ireason||'',issues:(iss||[]).map(newIss),
result:src.result==='notdone'?'notdone':src.result==='issue'?'issue':'',moreOpen:!!src.moreOpen,
parts:cleanParts(src.parts),partsOpen:!!src.partsOpen,
ticketPhoto:src.ticketPhoto||null,ticketPhotoId:src.ticketPhotoId||null,extraOpen:!!(src.extraOpen||src.extra),tk:src.tk||null,checks:src.checks||null};}
function jobFromSaved(j,i,photos,ids,v,tickets,ticketIds){const per=v?PER:2,ph=n=>(photos||[])[i*per+n]||null,id=n=>(ids||[])[i*per+n]||null;
const iss=v?(j.issues||[]).map((t,q)=>({text:t||'',status:(j.issueStatuses||[])[q],photos:[ph(q*2),ph(q*2+1)],photoIds:[id(q*2),id(q*2+1)]}))
:((j.notes||ph(0)||ph(1))?[{text:j.notes||'',photos:[ph(0),ph(1)],photoIds:[id(0),id(1)]}]:[]);
return newJob({wo:j.wo,asset:j.asset||j.line,motor:j.motor||j.machine,procArea:j.procArea,itype:j.itype||'',ireason:j.ireason,task:j.task,note:j.note,extra:j.extra,issues:iss,
result:j.result,parts:j.parts,ticketPhoto:(tickets||[])[i]||null,ticketPhotoId:(ticketIds||[])[i]||null,tk:j.tk||null,checks:j.checks||null});}
const issHas=x=>!!(String(x.text||'').trim()||x.photos[0]||x.photos[1]);
const jobHas=j=>!j.fresh&&!!(j.wo||j.asset||j.motor||j.issues.some(issHas)||(j.parts||[]).some(partHas));
const isIssue=j=>j.issues.some(issHas);
const jobResult=j=>{if(j.result==='notdone')return'notdone';const iss=j.issues.filter(issHas);if(!iss.length)return j.result==='issue'?'issue':'ok';return iss.every(x=>x.status==='fixed')?'fixed':'issue';};
const nPh=j=>j.issues.reduce((t,x)=>t+(x.photos[0]?1:0)+(x.photos[1]?1:0),0);
const idText=j=>[j.wo?(/^wo/i.test(j.wo)?j.wo:'WO '+j.wo):'',j.asset,j.motor].filter(Boolean).join(' · ')||'(no work order / asset)';
function miniHtml(j,i){const iss=j.issues.filter(issHas),n=iss.length;
const thumbs=mode==='view'?iss.map(x=>x.photos.map(p=>isPic(p)?`<img class="mthumb" src="${safeSrc(p)}" alt="">`:isPend(p)?`<span class="mthumb ph-pending">…</span>`:'').join('')).join(''):'';
const res=jobResult(j),badge=res==='notdone'?'Not done':res==='issue'?(n>1?n+' issues':'Issue'):res==='fixed'?'Fixed':'OK';
return`<div class="job mini ${res==='notdone'?'r-notdone':res==='issue'?'r-issue':'r-ok'}" data-k="${j.k}"><button type="button" class="jopen">
      <span class="jn">${i+1}</span><span class="jtxt"><b>${esc(idText(j))}</b>${j.task?`<small>${esc(j.task)}</small>`:''}${String(j.procArea||'').trim()?`<small class="jpa">Process area: ${esc(j.procArea)}</small>`:''}${j.itype==='visual'?`<small class="jvis">👁 Visual only${j.ireason?' – '+esc(j.ireason):''}</small>`:''}${j.note?`<small>${res==='notdone'?'Not done – ':''}${esc(j.note)}</small>`:''}${iss.map((x,q)=>`<small class="jprob">${n>1?(q+1)+'. ':''}${esc(x.text||'(photo only)')}${x.status==='fixed'?' (fixed)':x.status==='temp'?' (temporary fix)':n?' (not fixed)':''}</small>`).join('')}</span>
      <span class="jside"><span class="jbadge ${res==='notdone'?'notdone':res==='issue'?'issue':res==='fixed'?'ok':'ok'}">${badge}</span>${nPh(j)&&mode!=='view'?`<small>📷 ${nPh(j)}</small>`:''}${j.ticketPhoto?`<small>🎫 Ticket</small>`:''}${(j.parts||[]).filter(partHas).length?`<small>🔧 ${(j.parts||[]).filter(partHas).length} part${(j.parts||[]).filter(partHas).length>1?'s':''}</small>`:''}</span></button>${thumbs?`<div class="mthumbs">${thumbs}</div>`:''}${j.ticketPhoto&&mode==='view'?(isPic(j.ticketPhoto)?`<div class="mthumbs"><img class="mthumb" src="${safeSrc(j.ticketPhoto)}" alt="Job ticket"></div>`:isPend(j.ticketPhoto)?`<div class="mthumbs"><span class="mthumb ph-pending">…</span></div>`:''):''}${mode==='view'&&(j.parts||[]).some(partHas)?`<table class="mparts"><thead><tr><th>Part</th><th>Part No.</th><th>Qty</th></tr></thead><tbody>${(j.parts||[]).filter(partHas).map(pr=>`<tr><td>${esc(pr.name)}</td><td>${esc(pr.partNo)}</td><td>${esc(pr.qty)}</td></tr>`).join('')}</tbody></table>`:''}</div>`;}
function cardHtml(j,i){
const ph=x=>[0,1].map(p=>`<div class="box${isPic(x.photos[p])?' has':''}${isPend(x.photos[p])?' pending':''}" data-p="${p}"${p===1&&!x.photos[0]&&!x.photos[1]?' hidden':''}><span class="hint"${isPic(x.photos[p])||isPend(x.photos[p])?' hidden':''}>${isPend(x.photos[p])?'Loading…':'+ Photo'}</span><img alt=""${isPic(x.photos[p])?` src="${safeSrc(x.photos[p])}"`:' hidden'}>
      <input type="file" accept="image/*"><button type="button" class="rm" aria-label="Remove photo">×</button><button type="button" class="mkbtn no-print" data-kind="ppm">Mark up</button></div>`).join('');
const many=j.issues.length>1;
const res=jobResult(j);
const pick=j.result==='notdone'?'notdone':(j.result==='issue'||res==='issue')?'issue':(res==='ok'||res==='fixed')?'ok':'ok';
const more=!!j.moreOpen;
const showMotor=!more&&!!String(j.motor||'').trim();
const showTask=!more&&!!String(j.task||'').trim();
const issuesHtml=res==='notdone'?'':j.issues.map((x,q)=>`<div class="jprobbox" data-q="${q}"><div class="plbl"><span>${many?'Issue '+(q+1):'Issue found'}</span><button type="button" class="jissdel">Remove</button></div>
        <div class="micwrap"><textarea class="jnotes" placeholder="What's the issue?">${esc(x.text)}</textarea><button type="button" class="micbtn no-print" data-mic="jnotes" aria-label="Dictate">🎤</button></div>
        <div class="istatus" role="radiogroup" aria-label="Issue status"><button type="button" class="st fixed${x.status==='fixed'?' on':''}" data-s="fixed" aria-pressed="${x.status==='fixed'}">Fixed</button><button type="button" class="st temp${x.status==='temp'?' on':''}" data-s="temp" aria-pressed="${x.status==='temp'}">Temporary fix</button><button type="button" class="st open${x.status==='open'?' on':''}" data-s="open" aria-pressed="${x.status==='open'}">Not fixed</button></div>
        <div class="jph">${ph(x)}</div></div>`).join('');
return`<div class="job open ${pick==='notdone'?'r-notdone':pick==='issue'?'r-issue':'r-ok'}" data-k="${j.k}"><div class="jhead"><b>Inspection ${i+1}</b>
      <button type="button" class="jcopy">Copy</button><button type="button" class="jdel">Remove</button></div>
      ${j.checks&&j.checks.items&&j.checks.items.length?chkBtnHtml(j.checks,`data-pchk="${j.k}"`):''}
      ${j.ticketPhoto?`<div class="jticket">${isPic(j.ticketPhoto)?`<img src="${safeSrc(j.ticketPhoto)}" alt="Job ticket">`:`<span class="ph-pending">Loading ticket…</span>`}<span>Scanned job ticket</span><button type="button" class="rmtix">Remove</button></div>`:''}
      <div class="jgrid"><input type="text" class="jwo" placeholder="Work order" value="${esc(j.wo)}" enterkeyhint="next" autocapitalize="characters"><input type="text" class="jasset" placeholder="Asset" value="${esc(j.asset)}" enterkeyhint="next" autocapitalize="characters"></div>
      <div class="jprocrow"><input type="text" class="jproc" list="procList" placeholder="Process area, e.g. Frying" value="${esc(j.procArea||'')}" enterkeyhint="next" autocomplete="off"><button type="button" class="painfo no-print" data-painfo aria-label="What is the process area?">ⓘ</button></div>
      ${showMotor?`<div class="assetrow"><input type="text" class="jmotor" placeholder="Motor / ID number" value="${esc(j.motor)}" enterkeyhint="next" autocapitalize="characters"><button type="button" class="ascan jscanasset no-print" title="Scan asset tag">📷</button></div>`:''}
      ${showTask?`<input type="text" class="jtask" placeholder="Task / Description" value="${esc(j.task)}" enterkeyhint="next">`:''}
      <div class="jres" role="radiogroup" aria-label="Result"><button type="button" class="ok${pick==='ok'?' on':''}" data-r="ok" aria-pressed="${pick==='ok'}">OK</button><button type="button" class="issue${pick==='issue'?' on':''}" data-r="issue" aria-pressed="${pick==='issue'}">Issue</button><button type="button" class="notdone${pick==='notdone'?' on':''}" data-r="notdone" aria-pressed="${pick==='notdone'}">Not done</button></div>
      ${res==='notdone'?`<textarea class="jnote" rows="2" placeholder="Why wasn't this inspection done?">${esc(j.note)}</textarea>`:''}
      ${res==='fixed'&&!j.issues.filter(issHas).length?'':issuesHtml}
      ${res==='issue'||(res!=='notdone'&&j.issues.length)?(j.issues.length<MAXISS?`<button type="button" class="jaddprob">${j.issues.filter(issHas).length?'+ Add another issue':'Add issue'}</button>`:''):''}
      ${!more&&j.itype==='visual'?`<p class="jvis" style="margin:6px 0 0;font-size:13px;font-weight:700">Visual only${j.ireason?' – '+esc(j.ireason):''}</p>`:''}
      <button type="button" class="jmorelnk">${more?'Hide details':'More details'}</button>
      <div class="jmore"${more?'':' hidden'}>
        ${showMotor?'':`<div class="assetrow"><input type="text" class="jmotor" placeholder="Motor / ID number" value="${esc(j.motor)}" enterkeyhint="next" autocapitalize="characters"><button type="button" class="ascan jscanasset no-print" title="Scan asset tag">📷</button></div>`}
        ${showTask?'':`<input type="text" class="jtask" placeholder="Task / Description" value="${esc(j.task)}" enterkeyhint="next">`}
        <div class="jtype" role="radiogroup" aria-label="Type of inspection"><button type="button" class="jt${j.itype==='full'?' on':''}" data-t="full" aria-pressed="${j.itype==='full'}">Full inspection</button><button type="button" class="jt${j.itype==='visual'?' on':''}" data-t="visual" aria-pressed="${j.itype==='visual'}">Visual only</button></div>
        ${j.itype==='visual'?`<textarea class="jreason" rows="2" placeholder="Why visual only? e.g. line running, no access to guards">${esc(j.ireason)}</textarea>`:''}
        ${res==='notdone'?'':`<textarea class="jnote" rows="2" placeholder="Notes for this inspection – optional">${esc(j.note)}</textarea>`}
        <div class="jparts${(j.parts||[]).some(partHas)?' has':''}${j.partsOpen||(j.parts||[]).some(partHas)?'':' shut'}"><button type="button" class="ptog">${(j.parts||[]).some(partHas)?'Parts'+( (j.parts||[]).filter(partHas).length?' ('+(j.parts||[]).filter(partHas).length+')':'') :'Add parts'}</button>
        <div class="pbody">${(j.parts||[]).map((pr,pi)=>`<div class="prow" data-i="${pi}"><input type="text" class="pname" placeholder="Part / description" value="${esc(pr.name)}" enterkeyhint="next" autocomplete="off"><input type="text" class="pno" placeholder="Part number" value="${esc(pr.partNo)}" enterkeyhint="next" autocomplete="off"><input type="text" class="pqty" placeholder="Qty" inputmode="decimal" value="${esc(pr.qty)}" enterkeyhint="next"><button type="button" class="prm" aria-label="Remove part">×</button></div>`).join('')}<button type="button" class="padd">+ Add part</button></div></div>
        <div class="jextra${j.extra?' has':''}${j.extraOpen===false&&!j.extra?' shut':''}"><button type="button" class="xtog">${j.extra?'Extra information':'Add extra information'}</button>
        <textarea class="jex" rows="5" placeholder="Functional location, equipment description, revision, plan, notification…">${esc(j.extra)}</textarea></div>
      </div>
      <div class="jfoot"><span></span><button type="button" class="jdone">Done</button></div></div>`;
}
function renderJobs(){
const ro=mode==='view';
jobsEl.innerHTML=pjobs.map((j,i)=>(!ro&&j.k===openK)?cardHtml(j,i):miniHtml(j,i)).join('')||
(ro?'<p class="vnote" style="padding:0 0 8px">No inspections on this sheet.</p>':'<p class="jempty">No inspections yet – tap <b>Add inspection</b> or <b>Scan job ticket</b>.</p>');
if($('addJob'))$('addJob').textContent=pjobs.length?'Add inspection':'Add inspection';
updSum();}try{jgPaintPpm();}catch(e){}
function updSum(){const list=pjobs.filter(jobHas),n=list.length,iss=list.filter(j=>jobResult(j)==='issue').length,fix=list.filter(j=>jobResult(j)==='fixed').length,nd=list.filter(j=>jobResult(j)==='notdone').length,ok=n-iss-fix-nd;
$('psum').innerHTML=n?`${n} inspection${n>1?'s':''} &nbsp;${ok?`<span class="ok">${ok} OK</span>`:''}${fix?`<span class="ok">${fix} fixed</span>`:''}${iss?`<span class="issue">${iss} issue${iss>1?'s':''}</span>`:''}${nd?`<span class="notdone">${nd} not done</span>`:''}`:'';}
const jobOf=el=>{const card=el.closest('.job');return card?pjobs.find(j=>j.k===+card.dataset.k):null;};
const cardOf=k=>jobsEl.querySelector(`.job[data-k="${k}"]`);
function openJob(k,focusSel){
pjobs=pjobs.filter(j=>j.k===k||!j.fresh);
openK=k;renderJobs();const card=cardOf(k);
if(card){const el=focusSel?card.querySelector(focusSel):null;scrollToEl(el||card);}}
function closeJob(){const j=pjobs.find(x=>x.k===openK);if(j)j.issues=j.issues.filter(issHas);psave(true);
openK=null;pjobs=pjobs.filter(x=>!x.fresh);renderJobs();psave();}
jobsEl.addEventListener('input',e=>{const j=jobOf(e.target);if(!j)return;const t=e.target;j.fresh=false;
if(t.classList.contains('jwo'))j.wo=t.value;else if(t.classList.contains('jproc')){j.procArea=t.value;}else if(t.classList.contains('jasset')){j.asset=t.value;if(typeof scheduleAssetHist==='function')scheduleAssetHist(t);}else if(t.classList.contains('jmotor')){j.motor=t.value;if(typeof scheduleAssetHist==='function')scheduleAssetHist(t);}else if(t.classList.contains('jtask'))j.task=t.value;else if(t.classList.contains('jnote'))j.note=t.value;else if(t.classList.contains('jex')){j.extra=t.value;t.closest('.jextra').classList.toggle('has',!!t.value.trim());}else if(t.classList.contains('jreason')){j.ireason=t.value;t.classList.remove('need');}
else if(t.classList.contains('pname')||t.classList.contains('pno')||t.classList.contains('pqty')){
const row=t.closest('.prow'),i=+row.dataset.i;if(!j.parts)j.parts=[];if(!j.parts[i])j.parts[i]=newPart({qty:''});
if(t.classList.contains('pname'))j.parts[i].name=t.value;else if(t.classList.contains('pno'))j.parts[i].partNo=t.value;else j.parts[i].qty=t.value;
const n=j.parts.filter(partHas).length,box=t.closest('.jparts'),tog=box&&box.querySelector('.ptog');
if(box)box.classList.toggle('has',n>0);if(tog)tog.textContent=n?'Add / see parts ('+n+')':'Add / see parts';}
else if(t.classList.contains('jnotes')){j.issues[+t.closest('.jprobbox').dataset.q].text=t.value;t.style.height='auto';t.style.height=(t.scrollHeight+2)+'px';}else return;
updSum();psave();});
jobsEl.addEventListener('keydown',e=>{if(e.key!=='Enter'||e.target.tagName!=='INPUT')return;e.preventDefault();const t=e.target,card=t.closest('.job'),j=jobOf(t);
if(t.classList.contains('jwo'))card.querySelector('.jasset').focus();else if(t.classList.contains('jasset'))card.querySelector('.jmotor').focus();
else if(t.classList.contains('jmotor')){const ta=card.querySelector('.jnotes');if(ta){ta.focus();}else{t.blur();addJob();}}});
jobsEl.addEventListener('change',async e=>{e.stopPropagation();const j=jobOf(e.target);if(!j)return;const t=e.target;j.fresh=false;
if(t.type==='file'){const f=t.files[0];t.value='';if(!f)return;const box=t.closest('.box'),p=+box.dataset.p;
const x=j.issues[+box.closest('.jprobbox').dataset.q];
try{x.photos[p]=await squareURL(await readFile(f),800,.75);x.photoIds[p]=null;const img=box.querySelector('img');img.src=x.photos[p];box.parentElement.querySelectorAll('.box').forEach(bx=>bx.hidden=false);img.hidden=false;box.classList.add('has');box.querySelector('.hint').hidden=true;psave();}
catch(err){toast('Could not load that image');}}});
jobsEl.addEventListener('click',e=>{const tb=e.target.closest('.jt');if(!tb)return;const jj=jobOf(tb);if(!jj)return;e.stopImmediatePropagation();jj.fresh=false;jj.itype=tb.dataset.t;if(jj.itype==='visual')jj.moreOpen=true;psave();openJob(jj.k,jj.itype==='visual'?'.jreason':null);});
jobsEl.addEventListener('click',e=>{const t=e.target,j=jobOf(t);if(!j)return;const i=pjobs.indexOf(j);
if(t.closest('.jopen')){if(mode==='view')return;openJob(j.k);return;}
if(t.classList.contains('st')&&t.closest('.istatus')){const x=j.issues[+t.closest('.jprobbox').dataset.q];if(!x)return;x.status=t.dataset.s;j.fresh=false;renderJobs();psave();return;}
if(t.classList.contains('ptog')){j.partsOpen=!j.partsOpen;j.fresh=false;
if(j.partsOpen&&!(j.parts&&j.parts.length)){j.parts=[newPart()];renderJobs();psave();const inp=cardOf(j.k)&&cardOf(j.k).querySelector('.pname');if(inp)scrollToEl(inp);return;}
t.parentElement.classList.toggle('shut',!j.partsOpen);return;}
if(t.classList.contains('padd')){if((j.parts||[]).length>=MAXPARTS){toast(MAXPARTS+' parts is the most on one inspection');return;}
j.parts=(j.parts&&j.parts.length?j.parts:[]).concat([newPart()]);j.partsOpen=true;j.fresh=false;renderJobs();psave();
const rows=cardOf(j.k)&&cardOf(j.k).querySelectorAll('.prow .pname');if(rows&&rows.length)scrollToEl(rows[rows.length-1]);return;}
if(t.classList.contains('prm')){const i=+t.closest('.prow').dataset.i;j.parts=(j.parts||[]).slice();j.parts.splice(i,1);j.partsOpen=true;j.fresh=false;renderJobs();psave();return;}
if(t.classList.contains('xtog')){j.extraOpen=!(j.extraOpen===false?false:true);t.parentElement.classList.toggle('shut');return;}
if(t.classList.contains('jmorelnk')){j.moreOpen=!j.moreOpen;renderJobs();psave();return;}
if(t.closest('.jres')){
const r=(t.closest('button[data-r]')||t).dataset.r;if(!r)return;
if(r==='notdone'){j.result='notdone';}
else if(r==='issue'){j.result='issue';if(!j.issues.length)j.issues.push(newIss());}
else if(r==='ok'){const live=j.issues.filter(issHas);if(live.length&&!live.every(x=>x.status==='fixed')){toast('Fix or remove the issues first to mark this OK.');return;}j.result='';j.issues=j.issues.filter(issHas);}
j.fresh=false;renderJobs();psave();return;}
if(t.classList.contains('jscanbtn')){$('ticketFile').click();return;}
if(t.classList.contains('rmtix')){j.ticketPhoto=null;j.ticketPhotoId=null;renderJobs();psave();return;}
if(t.classList.contains('mkbtn')||t.closest('.mkbtn')){e.preventDefault();e.stopPropagation();const box=t.closest('.box'),p=+box.dataset.p,x=j.issues[+box.closest('.jprobbox').dataset.q];if(x&&isPic(x.photos[p]))openMarkup(p,'ppm',{issue:x,p:p,src:x.photos[p]});return;}
if(t.classList.contains('rm')){e.preventDefault();const box=t.closest('.box'),p=+box.dataset.p,x=j.issues[+box.closest('.jprobbox').dataset.q];x.photos[p]=null;x.photoIds[p]=null;if(x.orig)x.orig=null;
const img=box.querySelector('img');img.removeAttribute('src');img.hidden=true;box.classList.remove('has');box.querySelector('.hint').hidden=false;psave();return;}
if(t.classList.contains('jaddprob')){j.fresh=false;j.issues=j.issues.filter((x,q)=>issHas(x)||q===j.issues.length-1&&false);
if(j.issues.length>=MAXISS){toast(MAXISS+' issues is the most on one inspection');return;}
j.issues.push(newIss());renderJobs();const tas=cardOf(j.k).querySelectorAll('.jnotes');if(tas.length)scrollToEl(tas[tas.length-1]);return;}
if(t.classList.contains('jissdel')){const q=+t.closest('.jprobbox').dataset.q;
if(issHas(j.issues[q])&&!t.classList.contains('sure')){t.classList.add('sure');t.textContent='Tap to confirm';setTimeout(()=>{t.classList.remove('sure');t.textContent='Remove';},3000);return;}
j.issues.splice(q,1);renderJobs();psave();return;}
if(t.classList.contains('jdone')){if(j.fresh||!jobHas(j)){j.fresh=true;closeJob();return;}
if(!(j.wo||j.asset||j.motor)){cardOf(j.k).classList.add('missing');toast('Add a work order, asset or motor / ID number');return;}closeJob();return;}
if(t.classList.contains('jcopy')){const nj=newJob({wo:j.wo,asset:j.asset,motor:j.motor,procArea:j.procArea||'',itype:j.itype,ireason:j.ireason,task:j.task,note:j.note,extra:j.extra,result:j.result,ticketPhoto:j.ticketPhoto,ticketPhotoId:j.ticketPhotoId});pjobs.splice(i+1,0,nj);psave();openJob(nj.k,'.jwo');
toast('Copied – change the work order or asset if this is a different asset');return;}
if(t.classList.contains('jdel')){if(jobHas(j)&&!t.classList.contains('sure')){t.classList.add('sure');t.textContent='Tap to confirm';setTimeout(()=>{t.classList.remove('sure');t.textContent='Remove';},3000);return;}
pjobs.splice(i,1);openK=null;renderJobs();psave();}});
function addJob(){if(pjobs.length>=40){toast('40 inspections is the maximum on one sheet');return;}
const open=pjobs.find(j=>j.k===openK);
if(open&&open.fresh){openJob(open.k,'.jwo');return;}
if(open&&jobHas(open)&&!(open.wo||open.asset||open.motor)){cardOf(open.k).classList.add('missing');toast('Add a work order, asset or motor / ID number first');return;}
if(open)open.issues=open.issues.filter(issHas);
const nj=newJob();nj.fresh=true;pjobs.push(nj);openJob(nj.k,'.jwo');}
$('addJob').addEventListener('click',addJob);
function collectP(){const f={};pform.querySelectorAll('input[name],select[name],textarea[name]').forEach(el=>{if(el.type==='file')return;
if(el.type==='checkbox')f[el.name]=el.checked;else if(el.type==='radio'){if(el.checked)f[el.name]=el.value;}else f[el.name]=el.value;});return packFieldExtras(tidyPermitFields(f),pform);}
function ppmExtras(f){ppmTeam.render(String(f.teamTicked||'').split('|').filter(Boolean));renderSel($('pCompletedBy'),f.completedBy||'');if(typeof renderChips==='function')renderChips(pform);}
function fillP(f){pform.reset();clearHidden(pform);pform.querySelectorAll('input[name],select[name],textarea[name]').forEach(el=>{if(el.type==='file')return;const v=f&&f[el.name];if(v===undefined)return;
if(el.type==='checkbox')el.checked=!!v;else el.value=(v==null?'':(typeof v==='object'?JSON.stringify(v):v));});writePermitFields(pform,f||{});ppmExtras(f||{});unpackFieldExtras(pform,f||{});setTimeout(()=>{try{pvInit();}catch(e){}},0);}
let psaveT;
function psave(now){if(mode!=='new'||kind!=='ppm')return;clearTimeout(psaveT);psaveT=null;const doSave=()=>{psaveT=null;
const d={fields:collectP(),jobs:pjobs.filter(jobHas).map(j=>({wo:j.wo,asset:j.asset,motor:j.motor,procArea:j.procArea||'',itype:j.itype,ireason:j.ireason,task:j.task,note:j.note,extra:j.extra,
result:j.result||'',parts:cleanParts(j.parts),issues:j.issues.map(x=>({text:x.text,status:x.status,photos:x.photos,orig:x.orig||null})),ticketPhoto:j.ticketPhoto,ticketPhotoId:j.ticketPhotoId,tk:j.tk||null,checks:j.checks||null})),subId:psubId};
if(!hasUserData(d)){clearPpmDraft();return;}
const media=d.jobs.some(j=>j.ticketPhoto||j.issues.some(x=>(x.photos||[]).some(Boolean)));
const idbP=IDB.set('draft-ppm',{subId:psubId,photos:d.jobs.map(j=>j.issues.map(x=>x.photos)),tickets:d.jobs.map(j=>j.ticketPhoto||null)});
let lsOk=true;try{localStorage.setItem(PPMKEY,JSON.stringify(d));}catch(e){try{d.jobs.forEach(j=>{j.issues.forEach(x=>x.photos=[null,null]);j.ticketPhoto=null;});localStorage.setItem(PPMKEY,JSON.stringify(d));}catch(e2){lsOk=false;}}
idbP.then(()=>{if(typeof storeWarn==='function')storeWarn('ppm',!lsOk);},()=>{if(typeof storeWarn==='function')storeWarn('ppm',!lsOk||media);});};if(now===true)doSave();else psaveT=setTimeout(doSave,250);}
function clearPpmDraft(){markDraft('ppm',false);clearTimeout(psaveT);try{localStorage.removeItem(PPMKEY);}catch(e){}IDB.del('draft-ppm').catch(()=>{});}
function loadPpmDraft(){let d=null;try{d=JSON.parse(localStorage.getItem(PPMKEY)||'null');}catch(e){}
const keep=!!(d&&hasUserData(d));
psubId=(d&&d.subId)||newSubId();openK=null;hubNotes.ppm='';
if(keep){fillP(d.fields);pjobs=(d.jobs||[]).map(newJob);}
else{const L=lastOf('ppm');fillP(L&&L.completedBy?{completedBy:L.completedBy}:{});pform.date.value=todayISO();pjobs=[];}
renderJobs();
const sid=psubId;
IDB.get('draft-ppm').then(x=>{if(!x||x.subId!==sid||psubId!==sid)return;let ch=false;
(x.photos||[]).forEach((ps,i)=>{const j=pjobs[i];if(!j||!ps)return;
(Array.isArray(ps[0])||ps[0]==null&&Array.isArray(ps[1])?ps:[ps]).forEach((pp,q)=>{const s=j.issues[q];if(!s||!pp)return;[0,1].forEach(p=>{if(pp[p]&&!s.photos[p]){s.photos[p]=pp[p];ch=true;}});});});
(x.tickets||[]).forEach((tp,i)=>{const j=pjobs[i];if(j&&tp&&!j.ticketPhoto){j.ticketPhoto=tp;ch=true;}});
if(ch)renderJobs();}).catch(()=>{});}
pform.addEventListener('input',e=>{if(!e.target.closest('#jobs'))psave();});
pform.addEventListener('change',e=>{if(!e.target.closest('#jobs')&&e.target.type!=='file')psave();});
pform.addEventListener('submit',e=>e.preventDefault());
const OCR_BASE=IS_TEST_PAGE?'../ocr':'ocr';
let scanWorker=null,ticketDraft=null;
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Could not load '+src));document.head.appendChild(s);});}
async function loadScanner(step){if(step)step('Loading the scanner…');
if(!window.MaydayTicket||!window.Tesseract){if(!netOnline()){toast('Downloading the ticket scanner needs an internet connection the first time.');throw new Error('This needs an internet connection');}}
if(!window.MaydayTicket)await loadScript(OCR_BASE+'/parse-ticket.js');
if(!window.Tesseract)await loadScript(OCR_BASE+'/tesseract.min.js');
if(!scanWorker){const base=new URL(OCR_BASE+'/',location.href).href;
scanWorker=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-simd-lstm.wasm.js',langPath:base.replace(/\/$/,''),workerBlobURL:false});}
return scanWorker;}
function cropPaper(img){const maxW=700,scale=Math.min(1,maxW/img.width),sw=Math.max(1,Math.round(img.width*scale)),sh=Math.max(1,Math.round(img.height*scale));
const c=document.createElement('canvas');c.width=sw;c.height=sh;const x=c.getContext('2d');x.drawImage(img,0,0,sw,sh);
const d=x.getImageData(0,0,sw,sh).data,xs=[],ys=[];
for(let y=0;y<sh;y++)for(let w=0;w<sw;w++){const i=(y*sw+w)*4,g=d[i]*0.3+d[i+1]*0.59+d[i+2]*0.11;if(g>170){xs.push(w);ys.push(y);}}
if(xs.length<80)return{x:0,y:0,w:img.width,h:img.height};
xs.sort((a,b)=>a-b);ys.sort((a,b)=>a-b);
const pct=(a,p)=>a[Math.min(a.length-1,Math.floor((a.length-1)*p))],pad=10;
const x0=Math.max(0,(pct(xs,0.01)-pad)/scale),y0=Math.max(0,(pct(ys,0.01)-pad)/scale);
const x1=Math.min(img.width,(pct(xs,0.99)+pad)/scale),y1=Math.min(img.height,(pct(ys,0.99)+pad)/scale);
return{x:x0,y:y0,w:Math.max(10,x1-x0),h:Math.max(10,y1-y0)};}
function regionCanvas(img,crop,y0,y1,targetH){const sy=crop.y+crop.h*y0,sh=crop.h*(y1-y0),scale=targetH/sh;
const c=document.createElement('canvas');c.width=Math.max(8,Math.round(crop.w*scale));c.height=targetH;
const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
if(ctx.filter!==undefined)ctx.filter='contrast(1.28) saturate(0) brightness(1.02)';
ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
ctx.drawImage(img,crop.x,sy,crop.w,sh,0,0,c.width,c.height);ctx.filter='none';
return c;}
function loadImage(src){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=src;});}
const CODE_RE=/\bM\s?-?\s?(\d{3,6})\b/gi;
function assetCodes(s){const out=[];String(s||'').replace(CODE_RE,(x,d)=>{const c='M'+(+d);if(!out.some(o=>codeKey(o)===codeKey(c)))out.push(c);return x;});return out;}
function codeKey(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/\d+/g,d=>String(+d));}
function ticketExtras(text){const t=String(text||'');const lines=t.split(/\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
const tags=assetCodes(t);
const fq=t.match(/\b(\d{1,3})\s?D(?:AY)?S?\b\s*[-,]/i)||t.match(/\b(\d{1,3})\s?DAYS?\b/i);const freqDays=fq?String(+fq[1]):'';
const parts=[];lines.forEach(l=>{const m=l.match(/\b((?:8|9)0{2,}\d{4,6})\b/);if(!m||m[1].length!==9)return;
const bin=(l.match(/\b([A-Z][A-Z0-9]{2,8}-\d{2})\b/)||[])[1]||'';const store=(l.match(/\b(\d{4}-\d{4})\b/)||[])[1]||'';
let desc=l.slice(l.indexOf(m[1])+m[1].length).replace(/\b\d{4}-\d{4}\b.*$/,'').replace(bin,'').replace(/\s+(EA|M|KG|L|PC|SET)\b.*$/,'').trim();
if(!parts.some(p=>p.material===m[1]))parts.push({material:m[1],desc:desc.slice(0,120),bin,plantStore:store,nonStock:/non[- ]?stock/i.test(l)});});
const safety=lines.filter(l=>/\b(PERMIT|LOCK ?OFF|LOCKED OFF|ISOLAT|CONFINED|STEAM|CROWN VALVE|DANGER|HOT SURFACE|NO ACCESS|SWP|LOTO)\b/i.test(l)&&l.length>12).map(l=>l.replace(/^\d{1,2}[,.)]\s*/,'')).slice(0,6);
const tools=[];const ti=lines.findIndex(l=>/TOOLS?\s+REQUIRED/i.test(l));if(ti>=0){const after=lines[ti].replace(/.*TOOLS?\s+REQUIRED\s*:?/i,'');(after?[after]:[]).concat(lines.slice(ti+1,ti+8)).forEach(l=>{if(/^(parts|operation|object|component)/i.test(l))return;l.split(/\s*,\s*|\s+-\s+/).forEach(x=>{x=x.trim();if(x.length>2&&tools.length<10)tools.push(x);});});}
const steps=lines.filter(l=>/^\d{1,2}\s*[,.)]\s+\S/.test(l)).map(l=>l.replace(/^\d{1,2}\s*[,.)]\s+/,'')).slice(0,15);
const hst=(t.match(/header\s*short\s*text\s*:?\s*([^\n]+)/i)||[])[1]||'';
return{tags,freqDays,parts:parts.slice(0,20),safety,tools,steps,shortText:hst.trim()};}
async function readTicket(src,step){const im=await loadImage(src);const crop=cropPaper(im);
const header=regionCanvas(im,crop,0,0.42,1800),body=regionCanvas(im,crop,0,0.58,2000);
const worker=await loadScanner(step);
if(step)step('Reading the ticket…');
const a=await worker.recognize(header,{tessedit_pageseg_mode:'4'});
if(step)step('Reading the asset list…');
const b=await worker.recognize(body,{tessedit_pageseg_mode:'4'});
let text=((a.data&&a.data.text)||'')+'\n'+((b.data&&b.data.text)||'');
let parsed=MaydayTicket.parseJobTicket(text);
if(!parsed.ok||!parsed.assets.length){if(step)step('Trying another reading…');
const c=await worker.recognize(body,{tessedit_pageseg_mode:'6'});
text+='\n'+((c.data&&c.data.text)||'');parsed=MaydayTicket.parseJobTicket(text);}
parsed._text=text;try{parsed.more=ticketExtras(text);}catch(e){parsed.more={};}return parsed;}
function tAssetHtml(a,i){return`<div class="tasset" data-i="${i}"><b>Asset ${i+1}</b>
      <label>Asset</label><input type="text" class="ta-asset" value="${esc(a.flocName||'')}" autocapitalize="characters">
      <label>Motor / ID</label><input type="text" class="ta-motor" value="${esc(a.motor||'')}" autocapitalize="characters">
      <label>Extra information</label><textarea class="ta-extra" rows="5">${esc(a.extra||'')}</textarea>
      <button type="button" class="rmtix tadel" style="margin-top:4px">Remove this asset</button></div>`;}
function motorFix(parsed){if(!parsed||!Array.isArray(parsed.assets))return parsed;const all=((parsed.more&&parsed.more.tags)||[]).slice();const A=parsed.assets;
A.forEach(a=>{const raw=String(a.motor||'').trim();const flat=raw.replace(/\s/g,'');const isEq=/^\d{6,}$/.test(flat);if(isEq&&!a.equipNo)a.equipNo=flat;
let m=a.tag||assetCodes(raw)[0]||assetCodes(a.equipDesc)[0]||assetCodes(a.machineName)[0]||assetCodes(a.flocName)[0]||'';
if(!m&&A.length===1)m=all[0]||'';
a.motor=m||(isEq?'':raw);if(m&&!a.tag)a.tag=m;});return parsed;}
function chkFromParsed(p){if(!p)return null;const cs=p.checkSheet;const mo=p.more||{};
const steps=(p.simpleSteps&&p.simpleSteps.length?p.simpleSteps:(mo.steps||[])).slice(0,15).map(t=>({t:String(t).slice(0,160),done:false}));
const items=cs&&cs.items?cs.items.map(x=>({t:x.t,kind:x.kind||'check',unit:x.unit||'',exp:x.exp||'',v:'',r:'',n:''})):[];
if(!items.length&&!steps.length&&!p.brief)return null;
const src=String(p._text||'').slice(0,8000);
return{wo:p.wo||'',title:(cs&&cs.title)||'Check sheet',brief:p.brief||p.requested||'',keyPoints:p.keyPoints||[],items,steps,
parts:(mo.parts||[]).filter(x=>x.material||x.desc).slice(0,25).map(x=>({material:x.material||'',desc:x.desc||'',qty:x.qty||'',bin:[x.plantStore,x.bin].filter(Boolean).join(' '),used:false})),qa:null,src};}
function chkRead(v){if(!v)return null;let o=v;if(typeof v!=='object'){try{o=JSON.parse(v);}catch(e){return null;}}return o&&((o.items&&o.items.length)||(o.steps&&o.steps.length)||o.brief)?o:null;}
function chkCount(c){const it=((c&&c.items)||[]).filter(x=>x.kind!=='note');const done=it.filter(x=>x.kind==='reading'?(String(x.r||'').trim()||x.v):x.v).length;return{done,all:it.length,bad:it.filter(x=>x.v==='bad').length};}
function chkBtnHtml(c,attr){const k=chkCount(c);const full=k.done>=k.all;
return`<div role="button" tabindex="0" class="chkbtn${full?' full':''}${k.bad?' bad':''}" ${attr}><span class="chkic">📋</span><span class="chkt"><b>Check sheet</b><small>${esc(c.title||'')}</small></span><span class="chkn">${k.done}/${k.all}${k.bad?`<em>${k.bad} not OK</em>`:''}</span><span class="go">›</span></div>`;}
function chkPaint(){try{tkScanPaint();}catch(e){}document.querySelectorAll('.chkslot').forEach(s=>{const pre=s.dataset.chkfor||'';const el=form.elements[pre+'checks'];const c=chkRead(el&&el.value);
s.innerHTML=(!pre&&!tabsOn()?tqBanner():'')+(c?(`<div role="button" tabindex="0" class="bfbtn" data-bopen="${pre}"><span class="chkic">🧭</span><span class="chkt"><b>Job briefing</b><small>${esc(c.brief||'What the ticket asks for')}</small></span>${(c.steps||[]).length?`<span class="chkn">${c.steps.filter(x=>x.done).length}/${c.steps.length}</span>`:''}<span class="go">›</span></div>`+((c.items||[]).length?chkBtnHtml(c,`data-chkopen="${pre}"`):'')):'');});try{jgPaintForms();}catch(e){}}
function tqBanner(){if(mode==='view'||kind==='ppm')return'';const q=tqGet();if(!q.length)return'';return`<div role="button" tabindex="0" class="tqbar" data-tqopen><span>📚</span><span><b>${q.length} sorted ticket${q.length>1?'s':''} waiting</b><small>${esc(q.slice(0,3).map(x=>(x.parsed&&((x.parsed.assets||[])[0]||{}).machineName)||x.parsed.task||'Job').join(' · '))}</small></span><span class="go">›</span></div>`;}
document.addEventListener('click',e=>{if(e.target.closest('[data-tqopen]')){e.preventDefault();tqOpen();}},true);
function bfPres(){const out=[''];document.querySelectorAll('#moreJobs .xjob').forEach(x=>out.push('j'+x.dataset.xj+'_'));return out;}
function bfGet(pre){const el=form.elements[pre+'checks'];return chkRead(el&&el.value);}
function bfSet(pre,c){const el=form.elements[pre+'checks'];if(!el)return;el.value=JSON.stringify(c);el.dispatchEvent(new Event('input',{bubbles:true}));if(typeof save==='function')save(true);}
function bfAll(){return bfPres().map(pre=>{const c=bfGet(pre);return c?bfCard(pre,c):'';}).join('');}
function bfCard(pre,c){const ro=mode==='view';const n=pre?Number(pre.slice(1,-1)):1;const multi=bfPres().length>1;const st=c.steps||[];const done=st.filter(x=>x.done).length;
return`<section class="bfcard" data-bpre="${pre}"><div class="bfhd"><span class="bfic">🧭</span><span><b>Job briefing${multi?' · Job '+n:''}</b><small>${esc([c.wo&&'WO '+c.wo,'from the client’s job ticket'].filter(Boolean).join(' · '))}</small></span></div>
${c.brief?`<p class="bfbrief">${esc(c.brief)}</p>`:''}
${st.length?`<div class="bfsec"><div class="bfsh"><b>✅ Do it like this</b><span>${done}/${st.length}</span></div><div class="bfprog"><i style="width:${Math.round(100*done/st.length)}%"></i></div>
<ol class="bfsteps">${st.map((x,i)=>`<li><div role="button" tabindex="0" class="bfstep${x.done?' on':''}" data-bstep="${i}" data-bp="${pre}"${ro?' aria-disabled="true"':''}><span class="bftick">${x.done?'✓':i+1}</span><span>${esc(x.t)}</span></div></li>`).join('')}</ol></div>`:''}
${(c.items||[]).length?`<div class="bfsec">${chkBtnHtml(c,`data-chkopen="${pre}"`)}</div>`:''}
${(c.parts||[]).length?`<div class="bfsec"><div class="bfsh"><b>🔩 Parts on the ticket</b></div>${c.parts.map((x,i)=>`<div class="bfpart"><span class="bfpn">${esc(x.material||'—')}</span><span class="bfpd">${esc(x.desc||'')}${x.bin?`<small>Bin ${esc(x.bin)}</small>`:''}</span><span class="bfpq">${x.qty?'× '+esc(x.qty):''}</span>${ro?'':`<div role="button" tabindex="0" class="bfuse${x.used?' on':''}" data-bpart="${i}" data-bp="${pre}">${x.used?'Added ✓':'Use'}</div>`}</div>`).join('')}</div>`:''}
<div class="bfsec bfpast" data-bpast="${pre}"></div>
<div class="bfsec bfqa">${c.qa&&c.qa.q?`<div class="bfq"><small>You asked</small>${esc(c.qa.q)}</div><div class="bfa"><small>🤖 From the ticket</small>${esc(c.qa.a)}</div>`:(ro?'':`<div class="bfsh"><b>❓ Ask one question about this job</b></div><div class="bfask"><input type="text" data-bq="${pre}" placeholder="e.g. What torque for the bearing bolts?" maxlength="300"><div role="button" tabindex="0" class="bfgo" data-bask="${pre}">Ask</div></div><small class="bfnote">Answered from the ticket only. One question per job.</small>`)}</div></section>`;}
document.addEventListener('input',e=>{if(e.target&&e.target.matches&&e.target.matches('[data-bq]'))e.stopPropagation();},true);
document.addEventListener('change',e=>{if(e.target&&e.target.matches&&e.target.matches('[data-bq]'))e.stopPropagation();},true);
var bfPast={};
async function bfPastLoad(){if(!HAS_GS)return;if(typeof dbxLoadSite==='function'&&form.site&&form.site.value.trim()&&!(dbxSite&&dbxSite.machines)){try{await dbxLoadSite();}catch(e){}}for(const pre of bfPres()){const box=document.querySelector(`[data-bpast="${pre}"]`);if(!box)continue;
const o=pre?null:(typeof dbxGet==='function'?dbxGet():null);let id=o&&o.machineId;
if(!id){const nm=String((form.elements[pre+'machine']||{}).value||'').trim().toLowerCase(),mn=String((form.elements[pre+'asset']||{}).value||'').replace(/\s/g,'').toUpperCase();const ms=(typeof dbxSite!=='undefined'&&dbxSite&&dbxSite.machines)||[];
const g=ms.find(m=>(mn&&String(m.tags||'').replace(/\s/g,'').toUpperCase().split(/[,;]/).includes(mn))||(nm&&String(m.name||'').toLowerCase()===nm));id=g&&g.id;}
if(!id){box.hidden=true;continue;}
let d=bfPast[id];if(!d){d=await dbLoadCache('db-m-'+id);if(!d&&netOnline()){try{d=await gsDb('kbMachine',id);dbSaveCache('db-m-'+id,d);}catch(e){}}if(d)bfPast[id]=d;}
if(!d||!d.log){box.hidden=true;continue;}
const jobs=d.log.filter(l=>/job|ppm|report/.test(l.type)).slice(0,3),probs=d.log.filter(l=>l.type==='problem').slice(0,3);
if(!jobs.length&&!probs.length){box.hidden=true;continue;}
box.hidden=false;box.innerHTML=`<div class="bfsh"><b>🕘 Last time on ${esc(d.machine&&d.machine.name||'this asset')}</b></div>${probs.length?`<div class="bfwarn"><b>Check these – found before:</b><ul>${probs.map(p=>`<li>${esc(p.title||p.text)}${p.date?` <small>${esc(dbDate?dbDate(p.date):p.date)}</small>`:''}</li>`).join('')}</ul></div>`:''}
${jobs.map(l=>`<div class="bfprev"><small>${esc(typeof dbDate==='function'?dbDate(l.date):l.date)}${l.by?' · '+esc(l.by):''}${l.reportNo?' · '+esc(l.reportNo):''}</small>${esc(l.title||'')}${l.text?`<span>${esc(String(l.text).slice(0,140))}</span>`:''}</div>`).join('')}`;}}
function bfRepaint(pre){const card=document.querySelector(`.bfcard[data-bpre="${pre}"]`);const c=bfGet(pre);if(!card||!c)return;card.outerHTML=bfCard(pre,c);bfPastLoad();chkPaint();}
function bfAddPart(pre,x){const v=(el,val)=>{if(el&&val&&!String(el.value||'').trim()){el.value=val;el.dispatchEvent(new Event('input',{bubbles:true}));}};
if(!pre){let i=0;for(;form.elements['pDesc'+i];i++){if(!String(form.elements['pDesc'+i].value||form.elements['pNo'+i].value||'').trim())break;}if(!form.elements['pDesc'+i])addPartRow();
v(form.elements['pDesc'+i],x.desc||x.material);v(form.elements['pNo'+i],x.material);v(form.elements['pQty'+i],x.qty||'1');v(form.elements['pBin'+i],x.bin);}
else{const n=Number(pre.slice(1,-1));const box=document.querySelector(`[data-xjparts="${n}"]`);if(!box)return;let k=0;for(;form.elements[pre+'pd'+k];k++){if(!String(form.elements[pre+'pd'+k].value||form.elements[pre+'pn'+k].value||'').trim())break;}
if(!form.elements[pre+'pd'+k]){if(k>=12){toast('12 parts is the most for one job');return;}box.insertAdjacentHTML('beforeend',xjPartRow(n,k));}
v(form.elements[pre+'pd'+k],x.desc||x.material);v(form.elements[pre+'pn'+k],x.material);v(form.elements[pre+'pq'+k],x.qty||'1');v(form.elements[pre+'pb'+k],x.bin);}
if(typeof save==='function')save(true);}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-bstep],[data-bpart],[data-bask],[data-bopen]');if(!b)return;
if(b.dataset.bopen!==undefined){e.preventDefault();if(tabsOn&&tabsOn())tabGo('job','ov',1);else{const c=bfGet(b.dataset.bopen);if(c)bfModal(b.dataset.bopen);}return;}
if(mode==='view')return;e.preventDefault();const pre=b.dataset.bp!=null?b.dataset.bp:b.dataset.bask;const c=bfGet(pre);if(!c)return;
if(b.dataset.bstep!==undefined){const s=c.steps[+b.dataset.bstep];s.done=!s.done;bfSet(pre,c);b.classList.toggle('on',s.done);b.querySelector('.bftick').textContent=s.done?'✓':(+b.dataset.bstep+1);
const card=b.closest('.bfcard');if(card){const d=c.steps.filter(x=>x.done).length;const h=card.querySelector('.bfsh span');if(h)h.textContent=d+'/'+c.steps.length;const pr=card.querySelector('.bfprog i');if(pr)pr.style.width=Math.round(100*d/c.steps.length)+'%';if(d===c.steps.length)toast('All steps ticked ✔');}chkPaint();return;}
if(b.dataset.bpart!==undefined){const x=c.parts[+b.dataset.bpart];if(x.used)return;bfAddPart(pre,x);x.used=true;bfSet(pre,c);b.classList.add('on');b.textContent='Added ✓';toast('Part added to the report');return;}
if(b.dataset.bask!==undefined){const inp=document.querySelector(`[data-bq="${pre}"]`);const q=inp?inp.value.trim():'';if(!q){if(inp)inp.focus();return;}
if(!(await needNet({msg:'Asking the AI needs signal'})))return;b.textContent='…';b.setAttribute('aria-disabled','true');
try{const r=await gs('aiTicketAsk',c.src||JSON.stringify({brief:c.brief,steps:c.steps,parts:c.parts,items:c.items}),q);c.qa={q,a:r.answer};bfSet(pre,c);bfRepaint(pre);}
catch(err){const m=errMsg(err);toast(/AI_OFF/.test(m)?'The AI is switched off in Admin':m.replace(/^Error:\s*/,''));b.textContent='Ask';b.removeAttribute('aria-disabled');}}},true);
function bfModal(pre){const c=bfGet(pre);if(!c)return;chkModalEl();const m=$('chkModal');m.innerHTML=`<div class="chkbox"><div class="chkhd"><div class="chktop"><b>🧭 Job briefing</b><button type="button" class="chkx" data-bfclose>Done</button></div></div><div class="chkscroll">${bfCard(pre,c)}</div></div>`;
m.classList.add('show');document.body.classList.add('chkopen');bfPastLoad();m.querySelector('[data-bfclose]').onclick=()=>{m.classList.remove('show');document.body.classList.remove('chkopen');m.innerHTML='';chkPaint();};}
var chkCur=null;
function chkOpen(pre){const el=form.elements[pre+'checks'];const c=chkRead(el&&el.value);if(!c)return;
const ro=mode==='view'||!!(el.closest&&el.closest('fieldset:disabled'));const n=pre?Number(pre.slice(1,-1)):1;
chkShow(c,{ro,label:(document.querySelector('.xjob')||pre)?'Job '+n:'',save:o=>{el.value=JSON.stringify(o);el.dispatchEvent(new Event('input',{bubbles:true}));if(typeof save==='function')save(true);chkPaint();}});}
function chkOpenPpm(k){const j=(pjobs||[]).find(x=>String(x.k)===String(k));if(!j||!j.checks)return;const ro=mode==='view';
chkShow(j.checks,{ro,label:j.asset||j.motor||'',save:o=>{j.checks=o;psave(true);renderJobs();}});}
function chkModalEl(){let m=$('chkModal');if(m)return m;m=document.createElement('div');m.id='chkModal';m.className='chkmodal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');document.body.appendChild(m);
m.addEventListener('click',e=>{const b=e.target.closest('[data-cv],[data-chkdone],[data-chkbrief]');if(!b||!chkCur)return;
if(b.dataset.chkdone!==undefined){chkClose();return;}
if(b.dataset.chkbrief!==undefined){chkCur.briefOpen=!chkCur.briefOpen;chkRender();return;}
if(chkCur.ro)return;const i=+b.dataset.i;const it=chkCur.c.items[i];it.v=it.v===b.dataset.cv?'':b.dataset.cv;chkCur.dirty=1;chkRender(i);});
m.addEventListener('input',e=>{const t=e.target;if(!chkCur||chkCur.ro||t.dataset.i==null)return;const it=chkCur.c.items[+t.dataset.i];if(t.dataset.f==='r'){it.r=t.value;const row=t.closest('.chkrow');if(row&&!it.v)row.classList.toggle('ok',!!t.value.trim());}else it.n=t.value;chkCur.dirty=1;chkHead();clearTimeout(chkCur.t);chkCur.t=setTimeout(()=>chkCur&&chkCur.opts.save(chkCur.c),600);});
return m;}
function chkShow(c,opts){chkCur={c:JSON.parse(JSON.stringify(c)),opts,ro:!!opts.ro,briefOpen:!!(c.brief||(c.keyPoints||[]).length)&&!chkCount(c).done};chkModalEl();chkRender();$('chkModal').classList.add('show');document.body.classList.add('chkopen');}
function chkClose(){if(!chkCur)return;if(chkCur.dirty&&!chkCur.ro)chkCur.opts.save(chkCur.c);const k=chkCount(chkCur.c);$('chkModal').classList.remove('show');document.body.classList.remove('chkopen');$('chkModal').innerHTML='';
if(!chkCur.ro&&chkCur.dirty)toast(k.done>=k.all?(k.bad?'Check sheet done – '+k.bad+' not OK, add it to the report':'Check sheet done – all OK ✔'):'Saved – '+k.done+' of '+k.all+' done');chkCur=null;}
function chkHead(){const h=$('chkModal').querySelector('.chkhd .chkprog');if(!h||!chkCur)return;const k=chkCount(chkCur.c);h.innerHTML=`<i style="width:${Math.round(100*k.done/Math.max(1,k.all))}%"></i>`;
const t=$('chkModal').querySelector('.chkhd .chkcnt');if(t)t.textContent=(chkCur.opts.label?chkCur.opts.label+' · ':'')+k.done+' of '+k.all+' done'+(k.bad?' · '+k.bad+' not OK':'');}
function chkExp(x){const e=String(x.exp||''),u=String(x.unit||'');return e&&u&&e.toLowerCase().includes(u.toLowerCase())?e:[e,u].filter(Boolean).join(' ');}
function chkRowHtml(x,i,ro){return`<div class="chkrow ${x.v||(x.kind==='reading'&&String(x.r||'').trim()?'ok':'')}${x.kind==='note'?' note':''}" data-row="${i}"><div class="chkq"><span class="chkno">${x.kind==='note'?'✎':i+1-chkCur.c.items.slice(0,i).filter(y=>y.kind==='note').length}</span><span>${esc(x.t)}${x.exp?`<small>${esc(x.exp)}</small>`:''}</span></div>
${x.kind==='note'?`<textarea rows="2" data-i="${i}" data-f="n" placeholder="Write here (optional)"${ro?' disabled':''}>${esc(x.n||'')}</textarea>`:`<div class="chkans">${x.kind==='reading'?`<label class="chkread"><input type="text" inputmode="decimal" data-i="${i}" data-f="r" value="${esc(x.r||'')}" placeholder="Reading"${ro?' disabled':''}>${x.unit?`<span>${esc(x.unit)}</span>`:''}</label>`:''}
${[['ok','OK'],['bad','Not OK'],['na','N/A']].filter(([v])=>x.kind!=='reading'||v!=='ok').map(([v,l])=>`<button type="button" class="cv cv-${v}${x.v===v?' on':''}" data-i="${i}" data-cv="${v}"${ro?' disabled':''}>${l}</button>`).join('')}</div>
${x.v==='bad'||String(x.n||'').trim()?`<textarea rows="2" data-i="${i}" data-f="n" placeholder="What's wrong?"${ro?' disabled':''}>${esc(x.n||'')}</textarea>`:''}`}</div>`;}
function chkRender(focusI){const m=$('chkModal');const c=chkCur.c,ro=chkCur.ro;
if(focusI!=null){const row=m.querySelector(`.chkrow[data-row="${focusI}"]`);if(row){row.outerHTML=chkRowHtml(c.items[focusI],focusI,ro);chkHead();const ta=m.querySelector(`.chkrow[data-row="${focusI}"] textarea`);if(ta&&c.items[focusI].v==='bad'&&!ta.value)ta.focus();return;}}
const k=chkCount(c);const hasBrief=c.brief||(c.keyPoints||[]).length;const sc=m.querySelector('.chkscroll');const top=sc?sc.scrollTop:0;
let box=m.querySelector('.chkbox');if(!box){box=document.createElement('div');box.className='chkbox';m.appendChild(box);}
box.innerHTML=`<div class="chkhd"><div class="chktop"><b>📋 ${esc(c.title||'Check sheet')}</b><button type="button" class="chkx" data-chkdone aria-label="Close">Done</button></div>
<small class="chkcnt">${chkCur.opts.label?esc(chkCur.opts.label)+' · ':''}${k.done} of ${k.all} done${k.bad?' · '+k.bad+' not OK':''}</small><div class="chkprog"><i style="width:${Math.round(100*k.done/Math.max(1,k.all))}%"></i></div></div>
<div class="chkscroll">${hasBrief?`<div class="chkbrief${chkCur.briefOpen?' open':''}"><button type="button" data-chkbrief>🧭 What this job wants you to do <span>${chkCur.briefOpen?'▴':'▾'}</span></button>${chkCur.briefOpen?`${c.brief?`<p>${esc(c.brief)}</p>`:''}${(c.keyPoints||[]).length?`<ol>${c.keyPoints.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:''}`:''}</div>`:''}
${c.items.map((x,i)=>chkRowHtml(x,i,ro)).join('')}
${ro?'':`<button type="button" class="dbbtn primary chkfin" data-chkdone>Done</button>`}</div>`;
const sc2=box.querySelector('.chkscroll');if(sc2&&top)sc2.scrollTop=top;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-chkopen],[data-pchk]');if(!b)return;e.preventDefault();e.stopPropagation();if(b.dataset.pchk!==undefined)chkOpenPpm(b.dataset.pchk);else chkOpen(b.dataset.chkopen||'');},true);
function showTicketModal(parsed,photo){motorFix(parsed);ticketDraft={parsed,photo};
$('ticketPrev').src=photo;$('tWo').value=parsed.wo||'';$('tTask').value=parsed.task||'';
{const jr=scanFor==='job';$('tReq').value=parsed.requested||'';$('tReq').hidden=$('tReqL').hidden=!jr;}
$('tAssets').innerHTML=(parsed.assets||[]).map(tAssetHtml).join('')||tAssetHtml({flocName:'',motor:'',extra:parsed.extra||''},0);
const n=(parsed.assets||[]).length;
$('ticketMsg').textContent=n>1?('Found '+n+' assets on this ticket – check each one, then add them as inspections.'):(parsed.ok?'Check these details, then add them to the sheet.':'Could not read everything – fill in what you can and add the inspection.');
$('tAccept').textContent=n>1?'Add '+n+' inspections':'Add inspection';
const mo=parsed.more||{};const bits=[mo.tags&&mo.tags.length&&('M-number: '+mo.tags.join(', ')),mo.freqDays&&('Every '+mo.freqDays+' days'),mo.parts&&mo.parts.length&&(mo.parts.length+' part'+(mo.parts.length>1?'s':'')+' listed'),mo.safety&&mo.safety.length&&(mo.safety.length+' safety note'+(mo.safety.length>1?'s':'')),mo.tools&&mo.tools.length&&'tools list',mo.steps&&mo.steps.length&&(mo.steps.length+' task steps')].filter(Boolean);
$('tFound').hidden=!bits.length;$('tFound').innerHTML=bits.length?'<b>Also found for the asset database</b><span>'+esc(bits.join(' · '))+'</span>':'';
if(scanFor==='job'){$('ticketMsg').textContent=n>1?'This ticket has '+n+' assets – the first one goes on this report. Check the details, then use them.':(parsed.ok?'Check these details, then use them for this report.':'Could not read everything – fix what you can, then use it.');
$('tAccept').textContent='Use for this report';$('tAddAsset').hidden=true;}else $('tAddAsset').hidden=false;
{const br=parsed.brief||parsed.requested||'';const kp=parsed.keyPoints||[];const sf=((parsed.more||{}).safety||[]).slice(0,4);
$('tBrief').hidden=!(br||kp.length);$('tBrief').innerHTML=(br||kp.length)?`<b>🧭 What this job wants you to do</b>${br?`<p>${esc(br)}</p>`:''}${kp.length?`<ol>${kp.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:''}${sf.length?`<div class="tbsafe">⚠️ ${sf.map(esc).join(' · ')}</div>`:''}`:'';
const cs=parsed.checkSheet;$('tChk').hidden=!cs;$('tChk').innerHTML=cs?`<b>📋 This job has a check sheet – ${cs.items.length} checks</b><span>${esc(cs.title||'')}</span><ul>${cs.items.slice(0,5).map(x=>`<li>${esc(x.t)}${x.kind==='reading'?` <small>(${esc(chkExp(x)||'reading')})</small>`:''}</li>`).join('')}${cs.items.length>5?`<li class="more">…and ${cs.items.length-5} more</li>`:''}</ul><small>It opens as soon as you tap <i>${scanFor==='job'?'Use for this report':'Add inspection'}</i> – tick each one off as you go.</small>`:'';}
{
const manualNow=!(typeof asS!=='undefined'&&asS);
const want=manualNow?scanFor:scanForcePpm?'ppm':(parsed.ticketSure===false)?scanFor:parsed.ticketType==='inspection'?'ppm':parsed.ticketType==='job'?'job':scanFor;scanForcePpm=false;if(ticketDraft)ticketDraft.route=want;tRoutePaint();}
$('ticketModal').classList.add('show');}
function tRoutePaint(){let el=$('tRoute');if(!el){el=document.createElement('div');el.id='tRoute';el.className='troute';$('tBrief').before(el);}
const r=ticketDraft&&ticketDraft.route||scanFor;const insp=r==='ppm';
el.innerHTML=`<span>${insp?'📋':'🔧'}</span><span><b>${insp?'This is an inspection':'This is a job'}</b><small>${insp?'It goes in Inspections on this report':'It goes in Jobs on this report'}</small></span><button type="button" data-troute="${insp?'job':'ppm'}">${insp?'Make it a job':'Make it an inspection'}</button>`;
const n=((ticketDraft&&ticketDraft.parsed&&ticketDraft.parsed.assets)||[]).length;const acc=$('tAccept');if(acc)acc.textContent=insp?(n>1?'Add '+n+' inspections':'Add inspection'):'Use for this report';$('tAddAsset').hidden=!insp;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-troute]');if(!b||!ticketDraft)return;ticketDraft.route=b.dataset.troute;tRoutePaint();});
function jobTicketApply(d,parsed,show){const pre=(typeof scanJob!=='undefined'&&scanJob>1)?'j'+scanJob+'_':'';const cs=chkFromParsed(parsed);
{const m=form.elements[pre+'tkScanned'];if(m){m.value='1';m.dispatchEvent(new Event('input',{bubbles:true}));}}
fillJobFromTicket(d,parsed);
if(cs){const el=form.elements[pre+'checks'];if(el){el.value=JSON.stringify(cs);el.dispatchEvent(new Event('input',{bubbles:true}));if(typeof save==='function')save(true);}chkPaint();
if(show){const n=pre?Number(pre.slice(1,-1)):1;if(tabsOn())setTimeout(()=>tabGo('job','ov',n),200);if(cs.items.length)setTimeout(()=>chkOpen(pre),450);else if(!tabsOn())setTimeout(()=>{const s=document.querySelector(`.chkslot[data-chkfor="${pre}"] .bfbtn`);if(s){s.scrollIntoView({block:'center',behavior:'smooth'});s.classList.add('pulse');setTimeout(()=>s.classList.remove('pulse'),2400);}},300);}}
else chkPaint();try{tkScanPaint();}catch(e){}}
function ticketD(parsed,photo){motorFix(parsed);return{wo:parsed.wo||'',task:parsed.task||'',requested:parsed.requested||'',assets:(parsed.assets||[]).map(a=>({flocName:a.flocName||'',motor:a.motor||a.tag||'',extra:a.extra||''})),photo};}
const TQ_KEY='mayday-ticket-queue';
function tqGet(){try{return JSON.parse(localStorage.getItem(TQ_KEY)||'[]')||[];}catch(e){return[];}}
function tqSet(a){try{if(a&&a.length)localStorage.setItem(TQ_KEY,JSON.stringify(a.slice(0,20)));else localStorage.removeItem(TQ_KEY);}catch(e){toast('Phone storage is full – the extra tickets could not be kept');}}
var sortCur=null;
function jobFree(){const filled=[];const has=pre=>!!String((form.elements[pre+'machine']||{}).value||(form.elements[pre+'jobNo']||{}).value||(form.elements[pre+'workDone']||{}).value||'').trim();
if(!has(''))filled.push(1);document.querySelectorAll('#moreJobs .xjob').forEach(x=>{if(!has('j'+x.dataset.xj+'_'))filled.push(+x.dataset.xj);});
const n=1+document.querySelectorAll('#moreJobs .xjob').length;return{empty:filled,room:filled.length+Math.max(0,XJ_MAX-n)};}
function sortShow(jobs,skipped,fromQueue){sortCur={jobs:jobs.map(j=>Object.assign({on:true},j)),skipped:skipped||[],fromQueue:!!fromQueue};chkModalEl();sortRender();$('chkModal').classList.add('show');document.body.classList.add('chkopen');}
function sortType(j){return j.type||(j.parsed&&j.parsed.ticketType==='inspection'?'ppm':j.parsed&&j.parsed.ticketType==='job'?'job':(scanFor==='ppm'?'ppm':'job'));}
function sortRender(){const m=$('chkModal');const S=sortCur;const on=S.jobs.filter(j=>j.on);const jo=on.filter(j=>sortType(j)==='job'),io=on.filter(j=>sortType(j)==='ppm');
const room=kind==='job'?jobFree().room:(()=>{const b=partBundle();return Math.max(0,XJ_MAX-partCount('job',b));})();
const use=Math.min(jo.length,room),wait=jo.length-use;
let box=m.querySelector('.chkbox');if(box)m.classList.add('still');else{m.classList.remove('still');box=document.createElement('div');box.className='chkbox';m.innerHTML='';m.appendChild(box);}const top=(box.querySelector('.chkscroll')||{}).scrollTop||0;
const pl=(n,w)=>n+' '+w+(n===1?'':'s');
box.innerHTML=`<div class="chkhd"><div class="chktop"><b>📚 ${S.fromQueue?'Tickets waiting':'Sorted into '+pl(S.jobs.length,'ticket')}</b><button type="button" class="chkx" data-sortx>Cancel</button></div>
<small class="chkcnt">${S.fromQueue?'From the pile you scanned earlier':pl(S.jobs.filter(j=>sortType(j)==='job').length,'job')+' · '+pl(S.jobs.filter(j=>sortType(j)==='ppm').length,'inspection')+' – tap 🔧/📋 to change'}</small></div>
<div class="chkscroll">${S.skipped.length?`<div class="sortskip">🗑 Left out: ${S.skipped.map(s=>'page '+s.page+(s.why?' ('+esc(s.why)+')':'')).join(' · ')}</div>`:''}
${S.jobs.map((j,i)=>{const p=j.parsed,a=(p.assets||[])[0]||{};const cs=p.checkSheet;const ty=sortType(j);return`<div role="button" tabindex="0" class="sortjob${j.on?' on':''}" data-sortj="${i}">
<span class="sorttick">${j.on?'✓':''}</span>${j.thumb?`<img src="${safeSrc(j.thumb)}" alt="">`:'<span class="sortnoimg">📄</span>'}
<span class="sortinfo"><b>${esc(a.machineName||p.task||'Ticket '+(i+1))}</b><small>${esc([p.wo&&'WO '+p.wo,(a.motor||a.tag)&&(a.tag||a.motor),a.line].filter(Boolean).join(' · '))}</small>
<small class="sortbr">${esc(p.brief||p.requested||p.task||'')}</small>
<span class="sorttags"><em class="ty ${ty}" data-sortt="${i}">${ty==='ppm'?'📋 Inspection':'🔧 Job'}</em>${j.pages&&j.pages.length?`<em>${pl(j.pages.length,'page')}</em>`:''}${cs?`<em class="g">📋 check sheet</em>`:''}${(p.more&&p.more.parts||[]).length?`<em>🔩 ${pl(p.more.parts.length,'part')}</em>`:''}</span></span></div>`;}).join('')}
${wait>0?`<div class="sortnote">🔧 <b>${use}</b> job${use===1?'':'s'} fit on this report (up to ${XJ_MAX}, same permit). The other <b>${wait}</b> will wait – you’ll see them when you start your next report.${io.length?' All '+pl(io.length,'inspection')+' go on this report.':''}</div>`:''}
<button type="button" class="dbbtn primary" data-sortgo ${on.length?'':'disabled'}>${[use&&('Add '+pl(use,'job')),io.length&&('Add '+pl(io.length,'inspection')),wait&&('keep '+wait+' for later')].filter(Boolean).join(' · ')||'Nothing ticked'}</button></div>`;
const sc=box.querySelector('.chkscroll');if(sc&&top)sc.scrollTop=top;}
var sortDupWo=[];
function woKey(w){let s=String(w==null?'':w).toUpperCase().replace(/\s+/g,'').replace(/^W\/?O[#:.\-]*/,'');if(/^\d+$/.test(s))s=s.replace(/^0+(?=\d)/,'');return s;}
function woToday(skipSlot){const out=new Map();let D;try{D=asData();}catch(e){return out;}let f=D.jf||{},pl=D.pl||[];
if(!asS&&f.bundle&&D.pf&&D.pf.bundle&&f.bundle!==D.pf.bundle){if(kind==='ppm')f={};else pl=[];}
for(let n=1;n<=XJ_MAX;n++){if(n===skipSlot)continue;const k=woKey(f[(n===1?'':'j'+n+'_')+'jobNo']);if(k)out.set(k,'j'+n);}
pl.forEach((x,i)=>{const k=woKey(x&&x.wo);if(k&&!out.has(k))out.set(k,'p'+i);});return out;}
function woDupMsg(list){list=(list||[]).filter(Boolean);if(!list.length)return'';return list.length===1?'This job (WO '+list[0]+') has already been added today':'These jobs (WO '+list.join(', ')+') have already been added today';}
async function sortGo(){const S=sortCur;if(!S)return;const on=S.jobs.filter(j=>j.on);closeSort();
{const seen=woToday(0),dup=[],keep=[];on.forEach(j=>{const w=String((j.parsed&&j.parsed.wo)||'').replace(/\s+/g,'');const k=woKey(w);if(k&&seen.has(k)){if(!dup.includes(w))dup.push(w);return;}if(k)seen.set(k,'new');keep.push(j);});on.length=0;keep.forEach(j=>on.push(j));sortDupWo=dup;}
const jo=on.filter(j=>sortType(j)==='job'),io=on.filter(j=>sortType(j)==='ppm');let ni=0,nu=0,nw=0;
const doIns=async()=>{if(!io.length)return;if(kind!=='ppm')await partSwitch('ppm',{quiet:true});io.forEach(j=>{ni+=ppmTicketApply(ticketD(j.parsed,j.photo||j.thumb||null),j.parsed)||0;});};
const doJobs=async()=>{if(!jo.length&&!S.fromQueue)return;if(kind!=='job')await partSwitch('job',{quiet:true});
let free=jobFree();const use=jo.slice(0,free.room),rest=jo.slice(free.room);nu=use.length;nw=rest.length;
const q=tqGet().filter(x=>!S.fromQueue||!S.jobs.some(j=>j.qid&&j.qid===x.qid));
rest.forEach(j=>{try{hvOthers(ticketD(j.parsed,null),j.parsed,form.site&&form.site.value,0);}catch(e){}});
rest.forEach(j=>q.push({qid:j.qid||('q'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),parsed:j.parsed,thumb:j.thumb||null,pages:j.pages||[]}));tqSet(q);
use.forEach(j=>{free=jobFree();let slot=free.empty[0];if(!slot){$('addJobBtn')&&$('addJobBtn').click();slot=1+document.querySelectorAll('#moreJobs .xjob').length;}
scanJob=slot;jobTicketApply(ticketD(j.parsed,null),j.parsed,false);});scanJob=1;chkPaint();};
if(kind==='ppm'){await doIns();await doJobs();}else{await doJobs();await doIns();}
partPaint();if(tabsOn())setTimeout(()=>tabGo(kind,'ov',1),250);
const bits=[nu&&(nu+' job'+(nu===1?'':'s')),ni&&(ni+' inspection'+(ni===1?'':'s'))].filter(Boolean);
const dm=woDupMsg(sortDupWo);toast(!bits.length&&dm?dm:(bits.length?'Added '+bits.join(' and ')+' from the tickets':'Nothing added')+(nw?' · '+nw+' waiting for your next report':'')+(dm?' · '+dm:''));}
function closeSort(){$('chkModal').classList.remove('show','still');document.body.classList.remove('chkopen');$('chkModal').innerHTML='';sortCur=null;}
document.addEventListener('click',e=>{if(!sortCur)return;const ty=e.target.closest('[data-sortt]');if(ty){e.stopPropagation();const j=sortCur.jobs[+ty.dataset.sortt];j.type=sortType(j)==='ppm'?'job':'ppm';sortRender();return;}const j=e.target.closest('[data-sortj]');if(j){sortCur.jobs[+j.dataset.sortj].on=!sortCur.jobs[+j.dataset.sortj].on;sortRender();return;}
if(e.target.closest('[data-sortx]')){closeSort();return;}if(e.target.closest('[data-sortgo]')){sortGo();}},true);
function tqOpen(){const q=tqGet();if(!q.length)return;scanFor='job';sortShow(q.map(x=>({qid:x.qid,parsed:x.parsed,thumb:x.thumb,pages:x.pages})),[],true);}
function collectTicketModal(){const assets=[...$('tAssets').querySelectorAll('.tasset')].map(el=>({
flocName:el.querySelector('.ta-asset').value.trim(),motor:el.querySelector('.ta-motor').value.trim(),extra:el.querySelector('.ta-extra').value.trim()}));
return{wo:$('tWo').value.trim(),task:$('tTask').value.trim(),requested:$('tReq')&&!$('tReq').hidden?$('tReq').value.trim():'',assets,photo:ticketDraft&&ticketDraft.photo};}
$('tAddAsset').addEventListener('click',()=>{const el=document.createElement('div');
$('tAssets').insertAdjacentHTML('beforeend',tAssetHtml({flocName:'',motor:'',extra:($('tAssets').querySelector('.ta-extra')||{}).value||''},$('tAssets').children.length));});
$('tAssets').addEventListener('click',e=>{if(!e.target.classList.contains('tadel'))return;const box=e.target.closest('.tasset');if(box&&$('tAssets').children.length>1)box.remove();
[...$('tAssets').querySelectorAll('.tasset')].forEach((el,i)=>{const b=el.querySelector('b');if(b)b.textContent='Asset '+(i+1);});});
$('tCancel').addEventListener('click',()=>{$('ticketModal').classList.remove('show');ticketDraft=null;});
$('tAccept').addEventListener('click',async()=>{const d=collectTicketModal();$('ticketModal').classList.remove('show');
if(!d.assets.length){toast('Add at least one asset');return;}
{const route=(ticketDraft&&ticketDraft.route)||scanFor;if(route!==scanFor){const keep=ticketDraft;await partSwitch(route,{quiet:true});scanFor=route;ticketDraft=keep;
if(route==='job'){let fr=jobFree();if(!fr.empty.length&&fr.room>0){$('addJobBtn')&&$('addJobBtn').click();fr=jobFree();}if(!fr.empty.length){toast('This report already has '+XJ_MAX+' jobs – start a new report for this one');ticketDraft=null;return;}scanJob=fr.empty[0];}}}
{const w=String(d.wo||'').replace(/\s+/g,'');const k=woKey(w);if(k&&woToday(scanFor==='job'?(scanJob||1):0).has(k)){toast(woDupMsg([w]));ticketDraft=null;return;}}
if(scanFor==='job'){const parsed=(ticketDraft&&ticketDraft.parsed)||{};ticketDraft=null;jobTicketApply(d,parsed,true);return;}
const added=ppmTicketApply(d,(ticketDraft&&ticketDraft.parsed)||{},true);ticketDraft=null;if(added===false)return;});
function ppmTicketApply(d,parsed,show){
const mo=(parsed&&parsed.more)||{};
const pa=(parsed&&parsed.assets)||[];
const cs0=chkFromParsed(parsed||{});
const jobs=d.assets.map((a,i)=>newJob({wo:d.wo,asset:a.flocName,motor:a.motor,task:d.task,extra:a.extra,ticketPhoto:d.photo,itype:'full',checks:cs0&&(i===0||d.assets.length<=4)?JSON.parse(JSON.stringify(cs0)):null,
tk:ticketDbData(d,Object.assign({},pa[i]||{},a),mo,parsed||{})}));
try{jobs.forEach((j,i)=>hvAdd(j.tk,{multi:jobs.length>1,tag:(pa[i]&&pa[i].tag)||j.motor||'',site:pform.site&&pform.site.value,line:pform.line&&pform.line.value,machine:(pa[i]&&pa[i].machineName)||j.asset}));}catch(e){}
pjobs=pjobs.filter(j=>jobHas(j));
const room=Math.max(0,40-pjobs.length);const dropped=jobs.length-room;if(dropped>0)jobs.length=room;
pjobs=pjobs.concat(jobs);psave(true);openK=null;renderJobs();
if(dropped>0){toast('40 inspections is the most on one sheet – '+dropped+' from this ticket were not added. Start a second PPM sheet for them.');return jobs.length;}
if(!show)return jobs.length;
if(jobs.length===1)openJob(jobs[0].k,'.jnote');
if(cs0&&cs0.items.length&&jobs[0]&&jobs[0].checks){setTimeout(()=>chkOpenPpm(jobs[0].k),350);return jobs.length;}
toast(jobs.length>1?('Added '+jobs.length+' inspections from the ticket'):'Inspection added from the ticket – add any issues or notes');
return jobs.length;}
let scanFor='ppm';
function ticketDbData(d,a,mo,parsed){const h=(parsed&&parsed.header)||{};const tags=(mo.tags||[]).slice();
assetCodes(a&&a.equipDesc).reverse().forEach(c=>{if(!tags.some(x=>codeKey(x)===codeKey(c)))tags.unshift(c);});if(a&&a.tag){const i=tags.indexOf(a.tag);if(i>0)tags.splice(i,1);if(i!==0)tags.unshift(a.tag);}
return{wo:d.wo||'',task:d.task||'',freqDays:mo.freqDays||'',tags,equipNo:(a&&a.equipNo)||((a&&/^\d{6,}$/.test(String(a.motor||'').replace(/\s/g,'')))?String(a.motor).replace(/\s/g,''):''),funcLoc:(a&&a.floc)||'',station:(a&&a.flocName)||'',equipDesc:(a&&a.equipDesc)||'',
plan:h.plan||'',planDesc:h.planDesc||'',activity:h.activity||'',parts:mo.parts||[],safety:mo.safety||[],tools:mo.tools||[],steps:mo.steps||[],
item:String(h.item||'').replace(/\s/g,''),motor:tkMotor([a&&a.tag].concat(tags)),area:tkArea((a&&a.flocName)||tkAreaFromText(parsed&&parsed._text)),machineName:(a&&a.machineName)||''};}
function tkArea(s){const a=String(s||'').replace(/\s+/g,' ').trim().replace(/\s*\b(area|zone)\b\s*$/i,'').trim();return a?a.charAt(0).toUpperCase()+a.slice(1).toLowerCase():'';}
function tkAreaFromText(t){const m=String(t||'').match(/\b([A-Z]{3,20})\s+AREA\b/);return m&&!/^(WORK|THE|CONFINED|SAFE|ISOLATION|DANGER|HAZARD)$/.test(m[1])?m[0]:'';}
function tkMotor(list){const t=[];(list||[]).forEach(x=>assetCodes(x).forEach(c=>{if(!t.some(o=>codeKey(o)===codeKey(c)))t.push(c);}));return t.find(x=>/^M\d{4}$/.test(x))||t[0]||'';}
function tkPartsOk(parts){return(parts||[]).filter(p=>p&&(String(p.material||'').trim()||String(p.bin||'').trim()));}
function tkAddParts(pre,parts){const L=tkPartsOk(parts);if(!L.length)return 0;
const rows=()=>{const out=[];if(!pre){for(let i=0;form.elements['pDesc'+i];i++)out.push([form.elements['pDesc'+i],form.elements['pNo'+i],form.elements['pQty'+i],form.elements['pBin'+i]]);}
else{for(let k=0;form.elements[pre+'pd'+k];k++)out.push([form.elements[pre+'pd'+k],form.elements[pre+'pn'+k],form.elements[pre+'pq'+k],form.elements[pre+'pb'+k]]);}return out;};
const nk=x=>String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'');const val=el=>String((el&&el.value)||'').trim();let n=0;
for(const p of L){const no=String(p.material||'').replace(/\s/g,'');const bin=[p.plantStore,p.bin].filter(Boolean).join(' ').trim();const d0=String(p.desc||'').trim();
const desc=(d0||(no?'':'Part')).slice(0,160);
if(rows().some(r=>(no&&nk(val(r[1]))===nk(no))||(!no&&d0&&nk(val(r[0])).indexOf(nk(d0))===0)||(!no&&!d0&&nk(val(r[0]))===nk(desc))))continue;
let r=rows().find(r=>!val(r[0])&&!val(r[1])&&!val(r[2])&&!val(r[3]));
if(!r){if(!pre)addPartRow();else{const nn=Number(pre.slice(1,-1));const box=document.querySelector(`[data-xjparts="${nn}"]`);const k=rows().length;if(!box||k>=12)break;box.insertAdjacentHTML('beforeend',xjPartRow(nn,k));}r=rows().pop();}
const put=(el,v)=>{if(el&&v){el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));}};
put(r[0],desc);put(r[1],no);put(r[3],bin.slice(0,60));put(r[2],(String(p.qty||'').match(/\d+(?:\.\d+)?/)||[''])[0]);n++;}
return n;}
function hvOthers(d,parsed,site,from){const pa=(parsed&&parsed.assets)||[];for(let i=from||0;i<pa.length&&i<12;i++){const a=Object.assign({},pa[i],(d.assets||[])[i]||{});
hvAdd(ticketDbData(d,a,(parsed&&parsed.more)||{},parsed),{multi:pa.length>1,tag:pa[i].tag||'',site,line:pa[i].line||'',machine:pa[i].machineName||tidyMachineName(d.task,pa[i].equipDesc)});}}
const HV_KEY='mayday-harvest-q';let hvOld=false,hvBusy=false;
function hvGet(){try{const a=JSON.parse(localStorage.getItem(sk(HV_KEY))||'[]');return Array.isArray(a)?a:[];}catch(e){return[];}}
function hvSet(a){try{if(a.length)localStorage.setItem(sk(HV_KEY),JSON.stringify(a.slice(-40)));else localStorage.removeItem(sk(HV_KEY));}catch(e){}}
function hvBy(){try{return String((kind==='ppm'?pform:form).completedBy.value||'').trim();}catch(e){return'';}}
function hvAdd(tk,ctx){try{if(!tk||typeof tk!=='object')return;ctx=ctx||{};const t=JSON.parse(JSON.stringify(tk));['priority','finish','finishDate','warranty','start'].forEach(k=>delete t[k]);
if(ctx.multi){const own=assetCodes(ctx.tag||'')[0]||'';t.motor=own;t.tags=own?[own]:[];}
const machine=String(ctx.machine||'').trim();if(!t.equipNo&&!t.funcLoc&&!t.motor&&!(t.tags||[]).length&&!machine)return;
const date=todayISO();const key=[t.equipNo||t.funcLoc||t.motor||machine,t.item||'',t.wo||'',date].join('|');
const it={hid:'h'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),key,site:String(ctx.site||'').trim(),line:String(ctx.line||'').trim(),machine,date,by:hvBy(),tk:t,tries:0};
const q=hvGet().filter(x=>x.key!==key);q.push(it);hvSet(q);setTimeout(hvFlush,50);hvRepaint();}catch(e){}}
const HVS_KEY='mayday-harvest-st';
function hvStGet(){try{const o=JSON.parse(localStorage.getItem(sk(HVS_KEY))||'{}');return o&&typeof o==='object'?o:{};}catch(e){return{};}}
function hvStOk(wo,parts){try{const k=woKey(wo);if(!k)return;const o=hvStGet(),cut=Date.now()-3*864e5;Object.keys(o).forEach(x=>{if(!(o[x]&&o[x].at>cut))delete o[x];});
const was=o[k];o[k]={at:Date.now(),parts:Math.max(parts||0,(was&&was.parts)||0)};localStorage.setItem(sk(HVS_KEY),JSON.stringify(o));}catch(e){}}
function hvStatus(wo){const k=woKey(wo);if(!k)return null;const q=hvGet().filter(it=>woKey(it.tk&&it.tk.wo)===k);const np=it=>tkPartsOk(it.tk&&it.tk.parts).length;
if(q.some(it=>it.needSite))return{st:'site',parts:Math.max(0,...q.map(np))};if(q.length)return{st:'q',parts:Math.max(0,...q.map(np))};const o=hvStGet()[k];return o?{st:'ok',parts:o.parts||0}:null;}
function hvSiteNow(){try{return String((form.site&&form.site.value)||(typeof pform!=='undefined'&&pform.site&&pform.site.value)||'').trim();}catch(e){return'';}}
function hvRepaint(){try{if(typeof asScreen!=='undefined'&&asScreen==='board'&&typeof asPaint==='function')asPaint();}catch(e){}}
async function hvFlush(){if(hvBusy||hvOld||!HAS_GS||!PIN||!netOnline())return;if(!hvGet().length)return;hvBusy=true;
try{for(const it of hvGet()){let site=it.site;if(!site&&it.date===todayISO())site=hvSiteNow();if(!site&&it.needSite)continue;
try{const r=await gs('kbHarvestTicket',{site,line:it.line,machine:it.machine,date:it.date,by:it.by,tk:it.tk});
if(r&&r.needSite){const q=hvGet();const x=q.find(y=>y.hid===it.hid);if(x){x.needSite=true;hvSet(q);}continue;}
hvSet(hvGet().filter(x=>x.hid!==it.hid));
if(r&&r.ok&&r.machineId){hvStOk(it.tk&&it.tk.wo,tkPartsOk(it.tk&&it.tk.parts).length);try{dbIns&&delete dbIns[r.machineId];}catch(e){}}}
catch(e){const m=errMsg(e);if(/Unknown request|Unknown function|needs updating|Script function not found/i.test(m)){hvOld=true;break;}if(isNet(m))break;
const q=hvGet();const x=q.find(y=>y.hid===it.hid);if(x){x.tries=(x.tries||0)+1;hvSet(x.tries>=5?q.filter(y=>y.hid!==it.hid):q);}}}}
finally{hvBusy=false;hvRepaint();}}
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{const t=e.target;if(t&&t.name==='site'&&String(t.value||'').trim()&&hvGet().some(x=>x.needSite||!x.site))setTimeout(()=>{try{hvFlush();}catch(x){}},500);},true));
window.addEventListener('online',()=>{hvFlush();});setTimeout(()=>{try{hvFlush();}catch(e){}},6000);
const SAP_WORDS={OILR:'OILER',OUTFD:'OUTFEED',INFD:'INFEED',CONVR:'CONVEYOR',CONV:'CONVEYOR',BLT:'BELT',BELT:'BELT',ARLK:'AIRLOCK',AUGR:'AUGER',FLTR:'FILTER',GBOX:'GEARBOX',MTR:'MOTOR',PCKR:'PACKER',SEALR:'SEALER',CONVBEL:'CONVEYOR BELT'};
function sapWords(x){return String(x||'').split(/[\s-]+/).map(w=>{const u=w.toUpperCase();return SAP_WORDS[u]||(u.length>2&&SAP_WORDS[u.replace(/^DE/,'')]?'DE-'+SAP_WORDS[u.replace(/^DE/,'')]:w);}).join(' ').replace(/DE OILER|DE-OILER/gi,'DE-OILER');}
function tidyMachineName(task,desc){let t=String(task||'').replace(/^\s*\d{1,3}\s?D(AY)?S?\s*[-,]?\s*/i,'').replace(/^[A-Z]{2,4}\s*,\s*/,'').replace(/\b[A-Z]{4,8}\s*,\s*/g,'').replace(/\bM\s?-?\s?\d{3,6}\b/gi,'').replace(/[,;]+/g,' ').replace(/\s+/g,' ').trim();
if(t.length<4){const bits=String(desc||'').split(/[;,]/).map(x=>x.trim()).filter(Boolean);const kind=(bits[0]||'').split(':')[1]||'';
t=sapWords(bits.slice(1).filter(x=>!/^(L\d|PC\d|M\d)/i.test(x)).join(' ')+' '+kind).replace(/\s+/g,' ').trim();}
return t.toLowerCase().replace(/(^|[\s-])([a-z])/g,(m,a,b)=>a+b.toUpperCase()).replace(/Deoiler/g,'De-oiler');}
function fillJobFromTicket(d,parsed){const a=Object.assign({},(parsed.assets||[])[0]||{},d.assets[0]||{});const mo=parsed.more||{};if(!d.task&&mo.shortText)d.task=mo.shortText;const tk=ticketDbData(d,a,mo,parsed);
const pre=(typeof scanJob!=='undefined'&&scanJob>1)?'j'+scanJob+'_':'';const set=(name,v)=>{const el=form[pre+name];if(!el||!v)return;if(String(el.value||'').trim())return;el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));};
set('jobNo',d.wo);
if(a.line)set('line',a.line);const lm=String(a.equipDesc||'').match(/\bL0?(\d{1,2})\b/);if(lm)set('line','Line '+(+lm[1]));
set('area',a.flocName?a.flocName.charAt(0)+a.flocName.slice(1).toLowerCase():'');
set('machine',a.machineName||tidyMachineName(d.task,a.equipDesc));
set('asset',a.motor||a.tag||(d.assets.length<2&&tk.tags[0])||'');
set('workedOn',d.task);
set('requested',d.requested);
if(!form.client.value.trim()&&/PEPSICO|WALKERS|GB-5052|PM-GB-/i.test(String(parsed._text||'')+' '+(a.floc||''))){const w=(clients||[]).find(c=>/walkers/i.test(c[0]));if(w){form.client.value=w[0];form.client.dispatchEvent(new Event('input',{bubbles:true}));}}
if(!pre){form.ticketx.value=JSON.stringify(tk);form.ticketx.dispatchEvent(new Event('input',{bubbles:true}));}
try{tkAddParts(pre,mo.parts);}catch(e){}
try{hvAdd(tk,{multi:((parsed.assets||[]).length>1),tag:a.tag||'',site:form.site&&form.site.value,line:(form[pre+'line']||{}).value,machine:(form[pre+'machine']||{}).value});hvOthers(d,parsed,form.site&&form.site.value,1);}catch(e){}
renderChips(form);if(pre&&typeof xjSync==='function')xjSync();if(typeof save==='function')save(true);
if(typeof dbxPaint==='function')dbxPaint();
toast((pre?'Job '+scanJob+' filled in':'Filled in')+' from the ticket – check it, then carry on');scanJob=1;
if(!pre&&typeof dbxAutoMatch==='function')setTimeout(dbxAutoMatch,400);}
const AIKEY=sk('mayday-ai-on');
const AI_KEYS=['aiTicket','aiVoice','aiTidy','aiPlate','aiPart','aiSummary','aiAsk','aiDupes','aiParts','aiNightly'];
function aiCached(){let c=null;try{c=JSON.parse(localStorage.getItem(AIKEY)||'null');}catch(e){}return c;}
function aiOkNow(k){const c=aiCached();if(!c||!c.on)return false;if(c.feats&&c.feats[k]===false)return false;if(!c.feats&&k!=='aiTicket')return false;return featOn(k);}
async function aiRefresh(force){if(!HAS_GS||!PIN||!netOnline())return aiCached();const c=aiCached();if(!force&&c&&Date.now()-c.at<30*60*1000)return c;
try{const r=await gs('aiStatus');const v={on:!!(r&&r.on),feats:(r&&r.feats)||null,at:Date.now()};try{localStorage.setItem(AIKEY,JSON.stringify(v));}catch(e){}aiPaint();return v;}catch(e){return c;}}
function aiPaint(){AI_KEYS.forEach(k=>document.body.classList.toggle('ai-'+k,aiOkNow(k)&&HAS_GS));}
async function aiOk(k){await aiRefresh();return netOnline()&&aiOkNow(k);}
async function aiAvailable(){return aiOk('aiTicket');}
function ticketKind(p,sure){p=p||{};const t0=String(p.ticketType||'').toLowerCase();if(/insp|ppm|check|prevent|planned/.test(t0))return'inspection';if(/job|repair|break|correct|fault/.test(t0))return'job';
const h=p.header||{},mo=p.more||{};const head=[h.workType,h.activity,h.plan].join(' ');const words=[p.task,p.requested,head,p._text].join(' ');let ins=0,job=0;
if(/\bPM0?2\b|\bPM0?6\b|prevent|routine|inspection|\bPPM\b|planned\s*maint|condition\s*monitor|lubric/i.test(head))ins+=2;
if(/\bPM0?1\b|break\s*down|corrective|repair|emergency|\bfault\b|urgent|defect/i.test(head))job+=2;
if(/\binspect(ion)?s?\b|\bPPM\b|check\s*-?sheet|checklist|\bservice\b|routine|\bweekly\b|\bmonthly\b|\bquarterly\b|\bannual\b|\b\d{1,3}[\s-]?(D|DAY|DAYS|W|WK|WEEK|M|MTH|MONTH)\b(?![a-z])/i.test(String(p.task||'')+' '+String(p.requested||'')))ins+=2;
if(/\bbroken\b|break\s*down|not working|\bfault(y)?\b|\brepair\b|\breplace\b|\bfix\b|\bleak(ing)?\b|\bjammed?\b|\btripp(ing|ed)\b|\bnoisy\b|\bdamaged?\b/i.test(String(p.task||'')+' '+String(p.requested||'')))job+=2;
if(mo.freqDays||h.plan)ins+=1;
if(p.checkSheet)ins+=2;
const st=(mo.steps||[]).map(String);if(st.length>=3&&st.filter(x=>/\b(check|inspect|measure|record|verify|examine|grease|lubricate)\b/i.test(x)).length>=Math.ceil(st.length*0.6))ins+=1;
const need=sure?3:2;if(ins-job>=need)return'inspection';if(job-ins>=need)return'job';return'';}
function fromAi(ai){const A=(ai&&ai.assets)||[];const tags=assetCodes(A.map(a=>a.mNumber||'').concat(ai.mNumbers||[]).join(' ')+' '+[ai.shortText,ai.handwrittenNotes].concat(ai.safety||[],ai.steps||[],A.map(a=>a.equipmentText||'')).join(' '));
const h={priority:ai.priority||'',workType:ai.workType||'',activity:ai.activityType||'',plan:ai.maintenancePlan||'',planDesc:'',item:String(ai.maintenanceItem||'').replace(/\s/g,''),start:ai.startDate||'',finish:ai.finishDate||''};
const assets=A.map(a=>{const t=assetCodes(a.mNumber)[0]||'';return{floc:a.functionalLocation||'',flocName:a.area||'',motor:String(a.equipmentNo||'').replace(/\s/g,''),equipDesc:a.equipmentText||'',
tag:t,equipNo:String(a.equipmentNo||'').replace(/\s/g,''),line:a.line||'',machineName:a.machineName||'',
extra:[a.functionalLocation&&('Functional Location: '+a.functionalLocation),a.equipmentText&&('Equipment: '+a.equipmentText),h.workType&&('Work Type: '+h.workType),h.priority&&('Priority: '+h.priority),h.activity&&('Maint. Activity Type: '+h.activity),h.plan&&('Maintenance Plan: '+h.plan),h.start&&('Basic Start Date: '+h.start),ai.handwrittenNotes&&('Handwritten: '+ai.handwrittenNotes)].filter(Boolean).join('\n')};});
const fq=String(ai.frequencyDays||'').match(/\d+/);
const cs=ai.checkSheet||{};const csItems=(cs.items||[]).filter(x=>x&&String(x.text||'').trim()).slice(0,80).map(x=>({t:String(x.text).trim().slice(0,200),kind:/read/i.test(x.kind||'')?'reading':/note/i.test(x.kind||'')?'note':'check',unit:String(x.unit||'').slice(0,12),exp:String(x.expected||'').slice(0,40)}));
const tkArgs={ticketType:ai.ticketType,header:h,task:ai.shortText,requested:ai.workRequested,more:{freqDays:fq?fq[0]:'',steps:ai.steps||[]},checkSheet:csItems.length>=2,_text:[ai.workType,ai.activityType,ai.maintenancePlan,ai.shortText,ai.workRequested].join(' ')};
return{wo:String(ai.workOrder||'').replace(/\s/g,''),task:ai.shortText||'',requested:String(ai.workRequested||'').trim(),assets,header:h,extra:'',ok:!!(ai.workOrder||assets.length),ai:true,ticketType:ticketKind(tkArgs),ticketSure:!!ticketKind(tkArgs,true),simpleSteps:(ai.simpleSteps||[]).map(x=>String(x||'').trim()).filter(Boolean).slice(0,15),brief:String(ai.brief||'').trim().slice(0,600),keyPoints:(ai.keyPoints||[]).map(x=>String(x||'').trim()).filter(Boolean).slice(0,6),checkSheet:(cs.present!==false&&csItems.length>=2)?{title:String(cs.title||'Check sheet').slice(0,80),items:csItems}:null,_text:JSON.stringify(ai),
more:{tags,freqDays:fq?fq[0]:'',shortText:ai.shortText||'',safety:(ai.safety||[]).slice(0,8),tools:(ai.tools||[]).slice(0,12),steps:(ai.steps||[]).slice(0,20),
parts:(ai.parts||[]).map(p=>({material:String(p.material||'').replace(/\s/g,''),desc:p.description||'',bin:p.bin||'',plantStore:p.storeLocation||'',nonStock:!!p.nonStock,qty:String(p.qtyRequired||'').trim(),unit:String(p.unit||'').trim()})).filter(p=>p.material||p.desc).slice(0,20)}};}
let scanPrepQ=Promise.resolve();
function scanPrep(f,x){const run=()=>readFile(f).then(async raw=>{try{if(typeof qsGrab==='function'){const im=await loadImage(raw);const fr=qsGrab(im);const g=qsFrame(fr.cv);const q=g&&qsDetect(g.g,g.W,g.H);
if(q){q.W=g.W;q.H=g.H;const P=qsFullQuad(fr,q);const u=qsWarpFrame(fr,P);if(x){x.orig=f;x.qn=P.map(p=>[p[0]/fr.W,p[1]/fr.H]);x.cut=1;}return u;}}}catch(e){}return shrinkURL(raw,1400,.78);});
const pr=scanPrepQ.then(run,run);scanPrepQ=pr.catch(()=>{});return pr;}
async function scanTicketFile(file,more,preps){if(!file)return;const n=1+Math.min(SCAN_MAX-1,(more||[]).length);toast(n>1?'Reading '+n+' pages…':'Reading the job ticket…');
try{const raw=await readFile(file);const photo=(preps&&preps[0])?await preps[0].catch(()=>shrinkURL(raw,1400,.78)):await shrinkURL(raw,1400,.78);
const multi=!!(typeof asCapturing!=='undefined'&&asCapturing)&&n>1;
if(multi&&!(await aiAvailable())){asSortFailed(n,netOnline()?'ticket reading is switched off':'no signal');return'keep';}
if(await aiAvailable()){try{const big=(more||[]).length>=10;let pics=[];
if(preps&&preps.length){pics=(await Promise.all(preps.map(p=>p.catch(()=>null)))).filter(Boolean);if(big)pics=await Promise.all(pics.map(d=>shrinkURL(d,1280,.72).catch(()=>d)));}
if(!pics.length){pics=[await shrinkURL(raw,big?1280:1400,big?.72:.78)];for(const f2 of(more||[]).slice(0,SCAN_MAX-1)){try{pics.push(await shrinkURL(await readFile(f2),big?1280:1400,big?.72:.78));}catch(e){}}}
if(pics.length>1&&asCapturing){toast('Reading '+pics.length+' pages and sorting them into jobs…');let r=null;
for(let k=0;k<2&&!r;k++){try{r=await gs('aiSortTickets',pics,scanSiteCtx());}catch(e){if(k===0){toast('Sorting didn’t work – trying once more…');await new Promise(z=>setTimeout(z,1500));}}}
if(!r){asSortFailed(pics.length,'');return'keep';}
const jobs=(r.jobs||[]).filter(j=>j.pages&&j.pages.length);
const sk=(r.skipped||[]).slice();
{const used=new Set();jobs.forEach(j=>j.pages.forEach(x=>used.add(+x)));sk.forEach(x=>used.add(+x.page));for(let pg=1;pg<=pics.length;pg++)if(!used.has(pg))sk.push({page:pg,why:'not matched to any job – check it, scan it again if it belongs to a job'});sk.sort((a,b)=>a.page-b.page);}
if(!jobs.length){asSortFailed(pics.length,'no job tickets found in them');return'keep';}
asSortSum=pics.length+' pages · '+jobs.length+' job'+(jobs.length===1?'':'s')+' found'+(sk.length?' · '+sk.length+' page'+(sk.length===1?'':'s')+' left out':'');if(jobs.length===1){const pg=pics[jobs[0].pages[0]-1]||photo;if(asCapturing){asScanned([{parsed:fromAi(jobs[0].ticket),photo:pg,pages:jobs[0].pages}],sk);return;}if(sk.length)setTimeout(()=>toast('Left out page '+sk.map(s=>s.page).join(', ')+(sk[0].why?' – '+sk[0].why:'')),1200);showTicketModal(fromAi(jobs[0].ticket),pg);return;}
if(jobs.length>1){const out=[];for(const j of jobs){const pg=pics[j.pages[0]-1];let th=null;try{th=pg?await shrinkURL(pg,520,.7):null;}catch(e){}out.push({parsed:fromAi(j.ticket),photo:pg,thumb:th,pages:j.pages});}if(asCapturing){asScanned(out,sk);return;}sortShow(out,sk,false);return;}}
const ai=await gs('aiReadTicket',pics,scanSiteCtx());if(asCapturing){asScanned([{parsed:fromAi(ai),photo}],[]);return;}showTicketModal(fromAi(ai),photo);return;}
catch(e){if(multi){asSortFailed(n,'');return'keep';}}}
let parsed=await readTicket(raw,s=>toast(s));
const extra=(more||[]).slice(0,9);
if(extra.length){let text=parsed._text||'';const worker=await loadScanner();
for(let i=0;i<extra.length;i++){toast('Reading page '+(i+2)+' of '+(extra.length+1)+'…');
try{const im=await loadImage(await readFile(extra[i]));const c=regionCanvas(im,cropPaper(im),0,1,2000);const r=await worker.recognize(c,{tessedit_pageseg_mode:'4'});text+='\n'+((r.data&&r.data.text)||'');}catch(e){}}
const all=MaydayTicket.parseJobTicket(text);
['wo','task','client','site','line'].forEach(k=>{if(!all[k]&&parsed[k])all[k]=parsed[k];});if(!(all.assets||[]).length)all.assets=parsed.assets;
all.ok=all.ok||parsed.ok;all._text=text;try{all.more=ticketExtras(text);}catch(e){all.more=parsed.more||{};}parsed=all;}
if(!parsed.ticketType)try{const ta={header:parsed.header,task:parsed.task,requested:parsed.requested,more:parsed.more,checkSheet:!!parsed.checkSheet,_text:''};parsed.ticketType=ticketKind(ta);parsed.ticketSure=!!ticketKind(ta,true);}catch(e){}
if(asCapturing){asScanned([{parsed,photo}],[]);return;}showTicketModal(parsed,photo);}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');if(asCapturing)asScanFailed('');toast(/load|scanner|ocr|tesseract|failed to fetch|network/i.test(m)?'Could not load the ticket scanner. Try again when you have signal (it is saved on the phone after the first time).':(m||'Could not read that photo'));}}
$('scanTicket').addEventListener('click',()=>{scanFor='ppm';scanForcePpm=true;if(qsCan())qsOpen();else $('ticketFile').click();});
let scanJob=1,scanForcePpm=false;
document.addEventListener('click',e=>{const b=e.target.closest('[data-scan]');if(!b)return;scanForcePpm=false;scanFor=b.dataset.scan==='job'?'job':'ppm';scanJob=+(b.dataset.scanjob||1);if(scanFor==='job'&&tkScanned(scanJob>1?'j'+scanJob+'_':'')){toast('This job already has its ticket – add a new job for the next one');tkScanPaint();return;}if(scanPages.length>SCAN_MAX_JOB&&!asCapturing){toast('Finish or cancel the pages already waiting first');scanTray();scanPaint();scanTray().classList.add('show');return;}if(qsCan())qsOpen();else $('ticketFile').click();});
const SCAN_MAX=24;let scanPages=[];
const SCAN_MAX_JOB=6,SCAN_JOB_MSG="Scan every sheet for this job (up to 6). Only this job's ticket: add a new job for the next one. Reading isn't 100% accurate, so check it over.";
function scanMaxNow(){return(typeof asCapturing!=='undefined'&&asCapturing)?SCAN_MAX:SCAN_MAX_JOB;}
function tkScanned(pre){const m=form.elements[(pre||'')+'tkScanned'];return!!(m&&m.value);}
function tkScanPaint(){const h=document.querySelector('#form [data-scanhero="job"]');const one=tkScanned('');if(h)h.hidden=one;
document.querySelectorAll('#form .xjscan[data-scanjob]').forEach(b=>{b.hidden=tkScanned('j'+b.dataset.scanjob+'_');});
document.querySelectorAll('#form [data-tkdone]').forEach(d=>{const on=tkScanned(d.dataset.tkdone);d.hidden=!on;if(on&&!d.innerHTML)d.innerHTML='<b>✓ Ticket scanned for this job</b><span>Got another job? Add a new job for its ticket.</span>';});}
function scanSiteCtx(){try{const f=(typeof kind!=='undefined'&&kind==='ppm'&&typeof pform!=='undefined')?pform:form;return{client:String((f.client&&f.client.value)||'').trim(),site:String((f.site&&f.site.value)||'').trim()};}catch(e){return{};}}
function scanTray(){let s=$('scanTray');if(!s){s=document.createElement('div');s.id='scanTray';s.className='helpsheet no-print';s.innerHTML='<div class="hsin" role="dialog" aria-modal="true"></div>';document.body.appendChild(s);
const cam=document.createElement('input');cam.type='file';cam.accept='image/*';cam.setAttribute('capture','environment');cam.id='ticketCam';cam.hidden=true;document.body.appendChild(cam);
cam.addEventListener('change',e=>{const fl=[...(e.target.files||[])];e.target.value='';scanAdd(fl);});
s.addEventListener('click',e=>{const b=e.target.closest('[data-st]');if(!b)return;const a=b.dataset.st;
if(a==='cam'){if(scanPages.length>=scanMaxNow()){toast(scanMaxNow()+' pages is the most');return;}if(qsCan()){s.classList.remove('show');qsOpen();}else $('ticketCam').click();}
else if(a==='lib'){$('ticketFile').click();}
else if(a==='adj'){if(typeof qsAdjust==='function')qsAdjust(+b.dataset.i);}
else if(a==='rm'){const gone=scanPages.splice(+b.dataset.i,1);scanDrop(gone.map(x=>x.id));scanPaint();if(!scanPages.length)s.classList.remove('show');}
else if(a==='cancel'){const gone=scanPages;scanPages=[];scanDrop(gone.map(x=>x.id));s.classList.remove('show');asScanCancel();}
else if(a==='read'){if(scanPages.length)scanReadNow();}});}
return s;}
function scanAdd(files){const mx=scanMaxNow(),room=mx-scanPages.length;if(files.length>room)toast('Only '+mx+' pages – the first '+Math.max(0,room)+' were added');
files.slice(0,Math.max(0,room)).forEach(f=>{const x={id:qsId(),file:f,url:URL.createObjectURL(f)};x.prep=scanPrep(f,x);x.prep.then(u=>{if(x.cut&&u&&scanPages.includes(x)){x.file=dataFile(u,'ticket-'+x.id+'.jpg');x.url=URL.createObjectURL(x.file);if(qs&&$('qsView')&&$('qsView').classList.contains('show'))qsPaint();else{const t=$('scanTray');if(t&&t.classList.contains('show'))scanPaint();}}}).catch(()=>{});scanPages.push(x);scanKeep(x);});if(!scanPages.length)return;if(qs&&$('qsView')&&$('qsView').classList.contains('show')){qsPaint();return;}scanPaint();scanTray().classList.add('show');}
function scanPaint(){const s=scanTray();const n=scanPages.length;
s.querySelector('.hsin').innerHTML=`<h3>📄 Job ticket – ${n} of ${scanMaxNow()} page${scanMaxNow()===1?'':'s'}</h3>
      ${scanMaxNow()===SCAN_MAX?`<p class="hsb">Photograph <b>every page</b> (up to ${SCAN_MAX}). <b>Got a pile of tickets?</b> Add them all, in any order – even mixed with other paperwork. The AI sorts them into jobs.</p>`:`<p class="scanjobmsg">${esc(SCAN_JOB_MSG)}</p>`}
      <div class="scanpages">${scanPages.map((p,i)=>`<div class="scanpg"><img src="${safeSrc(p.url)}" alt=""><span>${i+1}</span><button type="button" data-st="rm" data-i="${i}" aria-label="Remove page ${i+1}">×</button><button type="button" class="scanadj" data-st="adj" data-i="${i}" aria-label="Adjust page ${i+1}">✂</button></div>`).join('')}</div>
      <div class="aibtns"><button type="button" class="hsok ghost" data-st="cam" ${n>=scanMaxNow()?'disabled':''}>📷 Next page</button><button type="button" class="hsok ghost" data-st="lib" ${n>=scanMaxNow()?'disabled':''}>🖼 From photos</button></div>
      <div class="aibtns"><button type="button" class="hsok ghost" data-st="cancel">Cancel</button><button type="button" class="hsok" data-st="read" ${n?'':'disabled'}>Read ${n} page${n===1?'':'s'}</button></div>`;}
$('ticketFile').addEventListener('change',e=>{const fl=[...(e.target.files||[])];e.target.value='';if(fl.length)scanAdd(fl);});
function qsOtsu(hist,n){let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sB=0,wB=0,best=-1,t=128;
for(let i=0;i<256;i++){wB+=hist[i];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=i*hist[i];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)*(mB-mF);if(v>best){best=v;t=i;}}return t;}
function qsDetectBlob(g,W,H){const n=W*H,hist=new Uint32Array(256);for(let i=0;i<n;i++)hist[g[i]]++;
const t=qsOtsu(hist,n);let acc=0,p97=255;for(let i=255;i>=0;i--){acc+=hist[i];if(acc>=n*0.03){p97=i;break;}}
const thr=Math.max(t,p97*0.66,80);if(p97-thr<12)return null;
const m=new Uint8Array(n);for(let i=0;i<n;i++)m[i]=g[i]>thr?1:0;
const e=new Uint8Array(n);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;e[i]=m[i]&m[i-1]&m[i+1]&m[i-W]&m[i+W];}
const lab=new Int32Array(n),st=new Int32Array(n);let best=null,id=0;
for(let s0=0;s0<n;s0++){if(!e[s0]||lab[s0])continue;id++;let sp=0;st[sp++]=s0;lab[s0]=id;
const c={n:0,sx:0,sy:0,a:[1e9,0,0],b:[-1e9,0,0],c:[-1e9,0,0],d:[1e9,0,0]};
while(sp){const i=st[--sp],x=i%W,y=(i-x)/W;c.n++;c.sx+=x;c.sy+=y;const s=x+y,d=x-y;
if(s<c.a[0])c.a=[s,x,y];if(s>c.b[0])c.b=[s,x,y];if(d>c.c[0])c.c=[d,x,y];if(d<c.d[0])c.d=[d,x,y];
if(x>0&&e[i-1]&&!lab[i-1]){lab[i-1]=id;st[sp++]=i-1;}if(x<W-1&&e[i+1]&&!lab[i+1]){lab[i+1]=id;st[sp++]=i+1;}
if(y>0&&e[i-W]&&!lab[i-W]){lab[i-W]=id;st[sp++]=i-W;}if(y<H-1&&e[i+W]&&!lab[i+W]){lab[i+W]=id;st[sp++]=i+W;}}
if(!best||c.n>best.n)best=c;}
if(!best||best.n<n*0.06)return null;
const cx=best.sx/best.n,cy=best.sy/best.n;
const pts=[best.a,best.c,best.b,best.d].map(p=>{const dx=p[1]-cx,dy=p[2]-cy,l=Math.hypot(dx,dy)||1;return[Math.min(W-1,Math.max(0,p[1]+dx/l*1.4)),Math.min(H-1,Math.max(0,p[2]+dy/l*1.4))];});
let A=0;for(let i=0;i<4;i++){const p=pts[i],q=pts[(i+1)%4];A+=p[0]*q[1]-q[0]*p[1];}A=Math.abs(A)/2;
if(A<n*0.1)return null;const fill=best.n/A;if(fill<0.45)return null;
for(let i=0;i<4;i++){const p=pts[(i+3)%4],q=pts[i],r=pts[(i+1)%4];const ax=p[0]-q[0],ay=p[1]-q[1],bx=r[0]-q[0],by=r[1]-q[1];
const la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);if(la<Math.min(W,H)*0.2||lb<Math.min(W,H)*0.2)return null;
const ang=Math.acos(Math.max(-1,Math.min(1,(ax*bx+ay*by)/(la*lb))))*180/Math.PI;if(ang<62||ang>124)return null;}
let sg=0;for(let i=0;i<4;i++){const a=pts[i],b=pts[(i+1)%4],c=pts[(i+2)%4];const cr=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(cr)<1e-6)continue;const v=cr>0?1:-1;if(!sg)sg=v;else if(v!==sg)return null;}
const dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),top=dd(pts[0],pts[1]),bot=dd(pts[3],pts[2]),lft=dd(pts[0],pts[3]),rgt=dd(pts[1],pts[2]);
const r1=top/bot,r2=lft/rgt;if(r1<0.4||r1>2.5||r2<0.4||r2>2.5)return null;
const asp=((top+bot)/2)/((lft+rgt)/2);if(asp<0.3||asp>3.3)return null;
if(best.n/A*(1+4*(1/((top+bot)/2)+1/((lft+rgt)/2)))<0.7)return null;
const pip=(P,x,y)=>{let in_=false;for(let i=0,j=3;i<4;j=i++){const xi=P[i][0],yi=P[i][1],xj=P[j][0],yj=P[j][1];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))in_=!in_;}return in_;};
const qx=pts.reduce((a,p)=>a+p[0],0)/4,qy=pts.reduce((a,p)=>a+p[1],0)/4;
const inP=pts.map(p=>[qx+(p[0]-qx)*0.85,qy+(p[1]-qy)*0.85]),oA=pts.map(p=>[qx+(p[0]-qx)*1.06,qy+(p[1]-qy)*1.06]),oB=pts.map(p=>[qx+(p[0]-qx)*1.25,qy+(p[1]-qy)*1.25]);
const I=[],O=[];
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const px=x+.5,py=y+.5;if(pip(inP,px,py))I.push(g[y*W+x]);else if(!pip(oA,px,py)&&pip(oB,px,py))O.push(g[y*W+x]);}
if(I.length<12)return null;I.sort((a,b)=>a-b);O.sort((a,b)=>a-b);
const iMed=I[I.length>>1],iLo=I[Math.floor(I.length*0.1)],iHi=I[Math.floor(I.length*0.9)];
if(iHi-iLo>110)return null;
if(O.length>=12&&iMed-O[O.length>>1]<45)return null;
return{pts,area:A/n,fill};}
function qsHomog(src,dst){const A=[],b=[];for(let i=0;i<4;i++){const x=src[i][0],y=src[i][1],u=dst[i][0],v=dst[i][1];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v);}
for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;let tA=A[c];A[c]=A[p];A[p]=tA;let tb=b[c];b[c]=b[p];b[p]=tb;
const d=A[c][c];if(Math.abs(d)<1e-12)return null;for(let r=0;r<8;r++){if(r===c)continue;const f=A[r][c]/d;if(!f)continue;for(let k=c;k<8;k++)A[r][k]-=f*A[c][k];b[r]-=f*b[c];}}
const h=b.map((v,i)=>v/A[i][i]);h.push(1);return h;}
function qsSig(g,W,H,pts){const SW=10,SH=14,K=6,m=0.06,h=qsHomog([[0,0],[1,0],[1,1],[0,1]],pts);if(!h)return null;const o=new Float32Array(SW*SH);let s=0,s2=0;
for(let y=0;y<SH;y++)for(let x=0;x<SW;x++){let val=0;for(let j=0;j<K;j++)for(let i=0;i<K;i++){const u=m+(1-2*m)*(x+(i+.5)/K)/SW,v=m+(1-2*m)*(y+(j+.5)/K)/SH,w=h[6]*u+h[7]*v+1,sx=Math.round((h[0]*u+h[1]*v+h[2])/w),sy=Math.round((h[3]*u+h[4]*v+h[5])/w);
val+=g[Math.min(H-1,Math.max(0,sy))*W+Math.min(W-1,Math.max(0,sx))];}val/=K*K;o[y*SW+x]=val;s+=val;s2+=val*val;}
const N=SW*SH,mu=s/N,sd=Math.sqrt(Math.max(1,s2/N-mu*mu));for(let i=0;i<N;i++)o[i]=(o[i]-mu)/sd;return o;}
function qsSigDiff(a,b){if(!a||!b)return 9;let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);return d/a.length;}
const QS_ASP_LO=1.12,QS_ASP_HI=1.85;
function qsQuadOk(pts,W,H){const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
let sg=0;for(let i=0;i<4;i++){const a=pts[i],b=pts[(i+1)%4],c=pts[(i+2)%4];const cr=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(cr)<1e-6)return false;const v=cr>0?1:-1;if(!sg)sg=v;else if(v!==sg)return false;}
for(let i=0;i<4;i++){const p=pts[(i+3)%4],q=pts[i],r=pts[(i+1)%4];const ax=p[0]-q[0],ay=p[1]-q[1],bx=r[0]-q[0],by=r[1]-q[1];const la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);
if(la<Math.min(W,H)*0.18||lb<Math.min(W,H)*0.18)return false;const ang=Math.acos(Math.max(-1,Math.min(1,(ax*bx+ay*by)/(la*lb))))*180/Math.PI;if(ang<66||ang>114)return false;}
const top=d(pts[0],pts[1]),bot=d(pts[3],pts[2]),lft=d(pts[0],pts[3]),rgt=d(pts[1],pts[2]);
const r1=top/bot,r2=lft/rgt;if(r1<0.66||r1>1.5||r2<0.66||r2>1.5)return false;
const asp=((lft+rgt)/2)/((top+bot)/2);if(!((asp>=QS_ASP_LO&&asp<=QS_ASP_HI)||(asp>=1/QS_ASP_HI&&asp<=1/QS_ASP_LO)))return false;
let A=0;for(let i=0;i<4;i++){const p=pts[i],q=pts[(i+1)%4];A+=p[0]*q[1]-q[0]*p[1];}A=Math.abs(A)/2;if(A<W*H*0.12)return false;
const m=-0.03;for(const p of pts){if(p[0]<W*m||p[1]<H*m||p[0]>W*(1-m)||p[1]>H*(1-m))return false;}
return true;}
function qsPx(g,W,H,x,y){x=x<0?0:x>W-1?W-1:x|0;y=y<0?0:y>H-1?H-1:y|0;return g[y*W+x];}
function qsEdgeScore(g,W,H,pts){const cx=pts.reduce((a,p)=>a+p[0],0)/4,cy=pts.reduce((a,p)=>a+p[1],0)/4;const per=[],stepsAll=[];
for(let s=0;s<4;s++){const a=pts[s],b=pts[(s+1)%4],L=Math.hypot(b[0]-a[0],b[1]-a[1]);let nx=(b[1]-a[1])/L,ny=-(b[0]-a[0])/L;
const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;if((mx-cx)*nx+(my-cy)*ny<0){nx=-nx;ny=-ny;}
const N=Math.max(8,Math.round(L/2)),st=[];for(let k=0;k<N;k++){const t=0.08+0.84*(k+0.5)/N,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;
const o=(qsPx(g,W,H,x+nx*2,y+ny*2)+qsPx(g,W,H,x+nx*3,y+ny*3))/2,i=(qsPx(g,W,H,x-nx*2,y-ny*2)+qsPx(g,W,H,x-nx*3,y-ny*3))/2;st.push(i-o);}
per.push(st);stepsAll.push(...st);}
const sorted=stepsAll.slice().sort((a,b)=>a-b);const med=sorted[sorted.length>>1];const pol=med>=0?1:-1;
const sides=per.map(st=>st.filter(v=>v*pol>=6).length/st.length);
const mean=per.map(st=>{const v=st.map(x=>x*pol).sort((a,b)=>a-b);return v[v.length>>1];});
return{sides,pol,mean,min:Math.min(...sides),avg:sides.reduce((a,b)=>a+b,0)/4};}
function qsLines(g,W,H){const n=W*H,TB=90,dT=Math.PI/TB,RM=Math.ceil(Math.hypot(W,H)),RB=2*RM+1;const acc=new Float32Array(TB*RB);
const cs=new Float32Array(TB),sn=new Float32Array(TB);for(let t=0;t<TB;t++){cs[t]=Math.cos(t*dT);sn[t]=Math.sin(t*dT);}
const mags=new Float32Array(n);let mmax=0;
for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;const gx=(g[i-W+1]+2*g[i+1]+g[i+W+1])-(g[i-W-1]+2*g[i-1]+g[i+W-1]),gy=(g[i+W-1]+2*g[i+W]+g[i+W+1])-(g[i-W-1]+2*g[i-W]+g[i-W+1]);const m=Math.hypot(gx,gy);mags[i]=m;if(m>mmax)mmax=m;}
const thr=Math.max(24,mmax*0.06);
for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,m=mags[i];if(m<thr)continue;
const gx=(g[i-W+1]+2*g[i+1]+g[i+W+1])-(g[i-W-1]+2*g[i-1]+g[i+W-1]),gy=(g[i+W-1]+2*g[i+W]+g[i+W+1])-(g[i-W-1]+2*g[i-W]+g[i-W+1]);
let th=Math.atan2(gy,gx);if(th<0)th+=Math.PI;const t0=Math.round(th/dT);const w=Math.min(m,160);
for(let dt=-2;dt<=2;dt++){const t=((t0+dt)%TB+TB)%TB;const r=Math.round(x*cs[t]+y*sn[t])+RM;acc[t*RB+r]+=w*(dt===0?1:0.6);}}
const peaks=[];for(let t=0;t<TB;t++)for(let r=1;r<RB-1;r++){const v=acc[t*RB+r];if(v<W*25)continue;let mx=true;
for(let dt=-2;dt<=2&&mx;dt++)for(let dr=-3;dr<=3;dr++){if(!dt&&!dr)continue;const tt=((t+dt)%TB+TB)%TB,rr=(t+dt<0||t+dt>=TB)?2*RM-r:r+dr;if(rr<0||rr>=RB)continue;if(acc[tt*RB+rr]>v){mx=false;break;}}
if(mx)peaks.push({t:t*dT,r:r-RM,v});}
peaks.sort((a,b)=>b.v-a.v);const out=[];
for(const p of peaks){if(out.some(q=>{let da=Math.abs(q.t-p.t);let dr=Math.abs(q.r-p.r);if(da>Math.PI/2){da=Math.PI-da;dr=Math.abs(q.r+p.r);}return da<0.09&&dr<5;}))continue;out.push(p);if(out.length>=18)break;}
return out;}
function qsInside(g,W,H,pts,pol){const h=qsHomog([[0,0],[1,0],[1,1],[0,1]],pts);if(!h)return 0;const at=(u,v)=>{const w=h[6]*u+h[7]*v+1;return qsPx(g,W,H,(h[0]*u+h[1]*v+h[2])/w,(h[3]*u+h[4]*v+h[5])/w);};
const I=[],O=[];for(let j=0;j<20;j++)for(let i=0;i<14;i++)I.push(at(0.05+0.9*(i+.5)/14,0.05+0.9*(j+.5)/20));
for(let k=0;k<40;k++){const t=(k+.5)/40;for(const d of[-0.07,1.07]){O.push(at(t,d));O.push(at(d,t));}}
const med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];const mi=med(I),mo=med(O),thr=(mi+mo)/2;
if((mi-mo)*pol<6)return 0;return I.filter(v=>(v-thr)*pol>0).length/I.length;}
function qsCross(a,b){const d=Math.cos(a.t)*Math.sin(b.t)-Math.sin(a.t)*Math.cos(b.t);if(Math.abs(d)<1e-6)return null;
return[(a.r*Math.sin(b.t)-b.r*Math.sin(a.t))/d,(b.r*Math.cos(a.t)-a.r*Math.cos(b.t))/d];}
function qsOrder(P){const cx=P.reduce((a,p)=>a+p[0],0)/4,cy=P.reduce((a,p)=>a+p[1],0)/4;const s=P.slice().sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));
let k=0;for(let i=1;i<4;i++)if(s[i][0]+s[i][1]<s[k][0]+s[k][1])k=i;return[0,1,2,3].map(i=>s[(k+i)%4]);}
function qsDetect(g,W,H){const cands=[];
try{const b=qsDetectBlob(g,W,H);if(b)cands.push(b.pts);}catch(e){}
const L=qsLines(g,W,H);const pairs=[];
for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){let da=Math.abs(L[i].t-L[j].t),opp=false;if(da>Math.PI/2){da=Math.PI-da;opp=true;}if(da>0.42)continue;
const ri=L[i].r,rj=opp?-L[j].r:L[j].r;if(Math.abs(ri-rj)<Math.min(W,H)*0.25)continue;pairs.push([L[i],L[j],L[i].t]);}
for(let a=0;a<pairs.length;a++)for(let b=a+1;b<pairs.length;b++){const A=pairs[a],B=pairs[b];let da=Math.abs(A[2]-B[2]);if(da>Math.PI/2)da=Math.PI-da;if(da<1.0)continue;
const P=[qsCross(A[0],B[0]),qsCross(A[0],B[1]),qsCross(A[1],B[0]),qsCross(A[1],B[1])];if(P.some(p=>!p))continue;cands.push(qsOrder(P));}
let best=null;
for(const pts of cands){if(!qsQuadOk(pts,W,H))continue;const e=qsEdgeScore(g,W,H,pts);if(e.min<0.3||e.avg<0.55)continue;
const fi=qsInside(g,W,H,pts,e.pol);if(fi<0.6)continue;
let A=0;for(let i=0;i<4;i++){const p=pts[i],q=pts[(i+1)%4];A+=p[0]*q[1]-q[0]*p[1];}A=Math.abs(A)/2;const sc=(e.avg+e.min)/2*fi*fi*fi*Math.sqrt(A/(W*H));
if(!best||sc>best.sc)best={pts,sc,e,A};}
if(!best)return null;
return{pts:best.pts.map(p=>[Math.min(W-1,Math.max(0,p[0])),Math.min(H-1,Math.max(0,p[1]))]),area:best.A/(W*H),fill:best.e.avg,pol:best.e.pol,sure:true};}
function qsRefine(G,W,H,pts,pol){try{const S=Math.min(W,H),band=Math.max(6,S*0.025),cx=pts.reduce((a,p)=>a+p[0],0)/4,cy=pts.reduce((a,p)=>a+p[1],0)/4;
const av=(x,y)=>(G(x,y)+G(x+1,y)+G(x-1,y)+G(x,y+1)+G(x,y-1))/5,off=Math.max(2,Math.round(S/400));const lines=[];
for(let s=0;s<4;s++){const a=pts[s],b=pts[(s+1)%4],L=Math.hypot(b[0]-a[0],b[1]-a[1]);let nx=(b[1]-a[1])/L,ny=-(b[0]-a[0])/L;const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;if((mx-cx)*nx+(my-cy)*ny<0){nx=-nx;ny=-ny;}
const P=[];for(let k=0;k<48;k++){const t=0.12+0.76*(k+0.5)/48,x0=a[0]+(b[0]-a[0])*t,y0=a[1]+(b[1]-a[1])*t;let best=0,bd=0;
for(let d=-band;d<=band;d+=1){const x=x0+nx*d,y=y0+ny*d;const st=(av(x-nx*off,y-ny*off)-av(x+nx*off,y+ny*off))*(pol||1);if(st>best){best=st;bd=d;}}
if(best>=8)P.push([x0+nx*bd,y0+ny*bd]);}
if(P.length<14){lines.push(null);continue;}
let Q=P;for(let it=0;it<2;it++){const f=qsFit(Q);if(!f)break;const r=P.map(p=>Math.abs((p[0]-f.x)*f.nx+(p[1]-f.y)*f.ny));const lim=r.slice().sort((x,y)=>x-y)[Math.floor(r.length*0.7)];Q=P.filter((p,i)=>r[i]<=lim+0.5);}
const f=qsFit(Q);lines.push(f);}
const out=pts.map(p=>p.slice());
for(let c=0;c<4;c++){const l1=lines[(c+3)%4],l2=lines[c];if(!l1||!l2)continue;const det=l1.nx*l2.ny-l1.ny*l2.nx;if(Math.abs(det)<1e-6)continue;
const r1=l1.nx*l1.x+l1.ny*l1.y,r2=l2.nx*l2.x+l2.ny*l2.y;const X=(r1*l2.ny-r2*l1.ny)/det,Y=(l1.nx*r2-l2.nx*r1)/det;
if(Math.hypot(X-pts[c][0],Y-pts[c][1])<S*0.06)out[c]=[X,Y];}
return out;}catch(e){return pts;}}
function qsFit(P){if(P.length<2)return null;let x=0,y=0;P.forEach(p=>{x+=p[0];y+=p[1];});x/=P.length;y/=P.length;let a=0,b=0,c=0;P.forEach(p=>{const dx=p[0]-x,dy=p[1]-y;a+=dx*dx;b+=dx*dy;c+=dy*dy;});
const th=0.5*Math.atan2(2*b,a-c);return{x,y,nx:-Math.sin(th),ny:Math.cos(th)};}
const QS_KEY='mayday-qs-pages',QS_DUP=0.26,QS_STEADY=700,QS_GONE=450;
let qs=null,qsDenied=false,qsAC=null,scanReading=[];
function qsId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
function qsCan(){try{if(localStorage.getItem(sk('mayday-qs-off'))==='1')return false;}catch(e){}if(window.__demo&&!window.__cam&&!/[?&]qs=1/.test(location.search))return false;return!qsDenied&&!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);}
function dataFile(u,name){const p=String(u).split(','),mime=(p[0].match(/:(.*?);/)||[])[1]||'image/jpeg',b=atob(p[1]||''),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);
try{return new File([a],name,{type:mime});}catch(e){const bl=new Blob([a],{type:mime});bl.name=name;return bl;}}
let qsIdxP=Promise.resolve();
function scanIdx(){const ids=scanPages.map(p=>p.id).concat(scanReading).filter(Boolean);qsIdxP=qsIdxP.then(()=>IDB.set(sk(QS_KEY),ids)).catch(()=>{});return qsIdxP;}
function scanKeep(x){if(!x.id)x.id=qsId();x.prep.then(u=>u&&IDB.set(sk(QS_KEY)+':'+x.id,x.sig?{u,sig:Array.from(x.sig,v=>Math.round(v*100)/100)}:u)).then(scanIdx).catch(()=>{});}
function scanDrop(ids){(ids||[]).forEach(id=>{IDB.del(sk(QS_KEY)+':'+id).catch(()=>{});});scanReading=scanReading.filter(id=>!(ids||[]).includes(id));scanIdx();}
async function scanRestore(){try{const ids=await IDB.get(sk(QS_KEY));if(!Array.isArray(ids)||!ids.length)return;let n=0;
for(const id of ids){if(scanPages.length>=SCAN_MAX||scanPages.some(p=>p.id===id))continue;const r=await IDB.get(sk(QS_KEY)+':'+id);const u=r&&typeof r==='object'?r.u:r;if(!u||typeof u!=='string')continue;const f=dataFile(u,'ticket-'+id+'.jpg');scanPages.push({id,file:f,url:URL.createObjectURL(f),prep:Promise.resolve(u),sig:r&&r.sig?Float32Array.from(r.sig):null});n++;}
scanReading=[];scanIdx();if(n)setTimeout(()=>toast('📄 '+n+' scanned page'+(n===1?' is':'s are')+' still saved on this phone – tap Scan to carry on'),1800);}catch(e){}}
function scanReadNow(){const pg=scanPages.slice();if(!pg.length)return;try{if(!asCapturing&&asS&&asS.on&&(asScreen==='capture'||asScreen==='board'||(!asScreen&&asS.screen!=='job')))asCapturing=true;}catch(e){}scanPages=[];const s=$('scanTray');if(s)s.classList.remove('show');const ids=pg.map(p=>p.id).filter(Boolean);scanReading=scanReading.concat(ids);scanIdx();
asBusy(pg.length);Promise.resolve(scanTicketFile(pg[0].file,pg.slice(1).map(x=>x.file),pg.map(x=>x.prep))).catch(()=>{}).then(res=>{
if(res==='keep'){scanReading=scanReading.filter(id=>!ids.includes(id));scanPages=pg.concat(scanPages.filter(p=>!pg.includes(p))).slice(0,SCAN_MAX);scanIdx();return;}scanDrop(ids);});}
function qsEl(){let v=$('qsView');if(v)return v;v=document.createElement('div');v.id='qsView';v.className='qsview no-print';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Quick scan');
v.innerHTML=`<canvas id="qsPrev" aria-hidden="true"></canvas><canvas id="qsOver" aria-hidden="true"></canvas><div class="qsflash" id="qsFlash"></div>
<div class="qstop"><button type="button" class="qsx" data-qs="close" aria-label="Close quick scan">✕</button><button type="button" class="qstorch" data-qs="torch" id="qsTorch" hidden aria-pressed="false" aria-label="Turn the torch on">🔦</button><div class="qsmode" id="qsMode" role="radiogroup" aria-label="How photos are taken"><span class="qsknob" aria-hidden="true"></span><button type="button" role="radio" data-qs="mode" data-m="auto" aria-checked="true">Auto</button><button type="button" role="radio" data-qs="mode" data-m="manual" aria-checked="false">Manual</button></div></div>
<span class="qscount" id="qsCount" aria-live="polite">0</span>
<div class="qsjobmsg" id="qsJobMsg" hidden></div>
<div class="qshint" id="qsHint" aria-live="polite">Starting the camera…</div>
<div class="qsstrip" id="qsStrip"></div>
<div class="qsbar"><button type="button" class="qsside" data-qs="undo" id="qsUndo">↶ Undo</button><button type="button" class="qsshoot" data-qs="shoot" aria-label="Take the photo now"><span></span></button><button type="button" class="qsside qsdone" data-qs="done" id="qsDone">Done</button></div>
<button type="button" class="qslib" data-qs="lib">🖼 From photos</button><button type="button" class="qsadjb" data-qs="adj" id="qsAdjBtn" hidden>✂ Adjust</button>`;
document.body.appendChild(v);
v.addEventListener('click',e=>{const b=e.target.closest('[data-qs]');if(!b)return;const a=b.dataset.qs;
if(a==='close')qsClose(false);else if(a==='done')qsClose(true);else if(a==='torch')qsTorch();else if(a==='undo')qsUndo();else if(a==='shoot')qsShoot(true);
else if(a==='mode'){if(!qs)return;qs.auto=b.dataset.m==='auto';try{localStorage.setItem(sk('mayday-qs-auto'),qs.auto?'1':'0');}catch(x){}qs.hist=[];qs.holdUntil=Date.now()+600;qsPaint();qsHint(qs.auto?'Auto: hold the ticket still and it takes it by itself':'Manual: tap the big button to take each ticket');}
else if(a==='lib'){$('ticketFile').click();}
else if(a==='adj'){qsAdjust(b.dataset.i!=null?+b.dataset.i:null);}});
return v;}
function camTorchTrack(st){try{const t=st&&st.getVideoTracks&&st.getVideoTracks()[0];if(!t||typeof t.getCapabilities!=='function'||typeof t.applyConstraints!=='function')return null;const c=t.getCapabilities()||{};return c.torch?t:null;}catch(e){return null;}}
async function camTorchSet(st,on){const t=camTorchTrack(st);if(!t)return false;try{await t.applyConstraints({advanced:[{torch:!!on}]});return true;}catch(e){return false;}}
function camTorchBtn(btn,st,on){if(!btn)return;const ok=!!camTorchTrack(st);btn.hidden=!ok;btn.classList.toggle('on',!!on&&ok);btn.setAttribute('aria-pressed',on&&ok?'true':'false');btn.setAttribute('aria-label',on&&ok?'Turn the torch off':'Turn the torch on');}
function qsTorchInit(){if(!qs)return;qs.torchOn=false;camTorchBtn($('qsTorch'),qs.stream,false);}
async function qsTorch(){if(!qs||!qs.stream)return;const want=!qs.torchOn;const ok=await camTorchSet(qs.stream,want);if(!qs)return;if(ok)qs.torchOn=want;else toast('The torch isn’t available on this camera');camTorchBtn($('qsTorch'),qs.stream,qs.torchOn);}
function camTorchAdd(v,st){if(!v||!v.parentNode)return;let b=v.parentNode.querySelector(':scope>.camtorch');
if(!b){b=document.createElement('button');b.type='button';b.className='camtorch no-print';b.textContent='🔦 Torch';v.after(b);
b.addEventListener('click',async e=>{e.preventDefault();const s=b.__st;if(!s)return;const want=!b.classList.contains('on');const ok=await camTorchSet(s,want);if(!ok)toast('The torch isn’t available on this camera');camTorchBtn(b,s,ok?want:false);});}
b.__st=st;camTorchBtn(b,st,false);}
function camTorchDrop(v){const b=v&&v.parentNode&&v.parentNode.querySelector(':scope>.camtorch');if(b){if(b.__st&&b.classList.contains('on'))camTorchSet(b.__st,false);b.__st=null;b.hidden=true;b.classList.remove('on');}}
var qsInl=false;
function qsUninline(){qsInl=false;const v=$('qsView');if(v&&v.classList.contains('inl')){v.classList.remove('inl');document.body.appendChild(v);}}
async function qsOpen(){if(!qsCan()){qsUninline();scanTray();scanPaint();scanTray().classList.add('show');return false;}
const v=qsEl();if(qsInl){const h=typeof asEl==='function'&&asScreen==='board'?asEl().querySelector('.asqshold'):null;if(h){h.appendChild(v);v.classList.add('inl');}else qsUninline();}let auto=true;try{auto=localStorage.getItem(sk('mayday-qs-auto'))!=='0';}catch(e){}
qs={auto,stream:null,timer:null,hist:[],armed:true,lastSig:null,goneAt:0,holdUntil:Date.now()+600,sharpMax:0,quad:null,busy:false,shots:0};
try{const AC=window.AudioContext||window.webkitAudioContext;if(AC&&!qsAC)qsAC=new AC();if(qsAC&&qsAC.resume)qsAC.resume().catch(()=>{});qs.ac=qsAC;}catch(e){}
v.classList.add('show');if(!v.classList.contains('inl'))document.documentElement.classList.add('qson');else[80,520].forEach(t=>setTimeout(()=>{try{if(v.classList.contains('inl'))v.scrollIntoView({block:'end',behavior:t>100&&!reduceMotion()?'smooth':'auto'});}catch(e){}},t));qsOutline(null);qsHint('Starting the camera…');qsPaint();
const ok=await qsStart();if(!ok){const msg=qs&&qs.err;qsStop();v.classList.remove('show');document.documentElement.classList.remove('qson');qs=null;qsDenied=true;qsUninline();if(asScreen)asPaint(true);
toast(msg||'The camera isn’t available – take or choose photos instead');scanTray();scanPaint();scanTray().classList.add('show');return false;}
return true;}
async function qsStart(){if(!qs)return false;
let st0=null;try{st0=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:2560},height:{ideal:1440}}});}
catch(e){try{st0=await navigator.mediaDevices.getUserMedia({audio:false,video:true});}catch(e2){if(qs)qs.err=/NotAllowed|Permission|denied/i.test(String(e2&&e2.name||e2))?'Camera blocked – allow the camera for this app in Settings, or choose photos instead':'';return false;}}
if(!qs){try{st0.getTracks().forEach(t=>t.stop());}catch(e){}return false;}
qs.stream=st0;
let vid=$('qsVid');if(!vid){vid=document.createElement('video');vid.id='qsVid';vid.setAttribute('playsinline','');vid.setAttribute('muted','');$('qsView').insertBefore(vid,$('qsView').firstChild);}
vid.setAttribute('playsinline','');vid.setAttribute('webkit-playsinline','');vid.setAttribute('autoplay','');vid.muted=true;vid.setAttribute('muted','');vid.srcObject=qs.stream;
if(!vid.__qsEv){vid.__qsEv=1;['loadedmetadata','loadeddata','playing','resize'].forEach(ev=>vid.addEventListener(ev,()=>qsLayout()));}
try{await vid.play();}catch(e){}
const t0=Date.now();while(qs&&!vid.videoWidth&&Date.now()-t0<4000)await new Promise(r=>setTimeout(r,60));
if(!qs||!vid.videoWidth){if(qs)qs.err='';return false;}
qsTorchInit();qsHint('Point the camera at a ticket');qsLayout();if(qs&&!qs.raf)qs.raf=requestAnimationFrame(qsPrevLoop);qsLoop();return true;}
function qsStop(){if(!qs)return;if(qs.torchOn&&qs.stream)camTorchSet(qs.stream,false);qs.torchOn=false;{const tb=$('qsTorch');if(tb){tb.hidden=true;tb.classList.remove('on');tb.setAttribute('aria-pressed','false');}}clearTimeout(qs.timer);qs.timer=null;if(qs.raf){cancelAnimationFrame(qs.raf);qs.raf=null;}if(qs.stream){try{qs.stream.getTracks().forEach(t=>t.stop());}catch(e){}qs.stream=null;}const vid=$('qsVid');if(vid&&vid.srcObject)vid.srcObject=null;}
function qsClose(read){const v=$('qsView');qsStop();qs=null;if(v)v.classList.remove('show');document.documentElement.classList.remove('qson');{const was=qsInl;qsUninline();if(was&&asScreen)asPaint(true);}
if(!scanPages.length){if(typeof asScanCancel==='function')asScanCancel();return;}
if(read){scanReadNow();return;}scanPaint();scanTray().classList.add('show');}
document.addEventListener('visibilitychange',()=>{if(!qs)return;if(document.visibilityState==='hidden')qsStop();else if(!qs.stream)qsStart().then(ok=>{if(!ok&&qs)qsClose(false);});});
function qsCover(bw,bh,vw,vh){const s=Math.max(bw/vw,bh/vh);return{s,ox:(bw-vw*s)/2,oy:(bh-vh*s)/2};}
function qsFitCanvas(c){const r=c.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,3),cw=Math.max(1,Math.round(r.width*dpr)),ch=Math.max(1,Math.round(r.height*dpr));
if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch;}return{cw,ch,dpr};}
let qsPrevT=-1;
function qsDrawPrev(force){const c=$('qsPrev'),vid=$('qsVid');if(!c)return;const{cw,ch}=qsFitCanvas(c);const x=c.getContext('2d');
if(!vid||!vid.videoWidth||vid.readyState<2){if(force){x.fillStyle='#000';x.fillRect(0,0,cw,ch);}return;}
if(!force&&vid.currentTime===qsPrevT)return;qsPrevT=vid.currentTime;
const m=qsCover(cw,ch,vid.videoWidth,vid.videoHeight);try{x.drawImage(vid,m.ox,m.oy,vid.videoWidth*m.s,vid.videoHeight*m.s);}catch(e){}}
function qsPrevLoop(){if(!qs||!qs.stream){if(qs)qs.raf=null;return;}qsDrawPrev(false);qs.raf=requestAnimationFrame(qsPrevLoop);}
function qsLayout(){qsPrevT=-1;qsDrawPrev(true);const o=$('qsOver');if(o&&qs)qsOutline(qs.quad,qs.col);}
['resize','orientationchange'].forEach(ev=>window.addEventListener(ev,()=>{if(qs)setTimeout(qsLayout,60);}));
if(window.visualViewport)window.visualViewport.addEventListener('resize',()=>{if(qs)setTimeout(qsLayout,60);});
function qsHint(t,cls){const h=$('qsHint');if(h&&h.textContent!==t){h.textContent=t;}if(h)h.className='qshint'+(cls?' '+cls:'');}
function qsPaint(){if(!qs)return;const n=scanPages.length;$('qsCount').textContent=n?(n+' of '+scanMaxNow()+' saved'+(n>=scanMaxNow()?' (full)':'')):'No pages yet';
$('qsView').classList.toggle('man',!qs.auto);{const jm=$('qsJobMsg');if(jm){const on=scanMaxNow()===SCAN_MAX_JOB;jm.hidden=!on;if(on)jm.textContent=SCAN_JOB_MSG;}}$('qsMode').querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-checked',String((b.dataset.m==='auto')===qs.auto)));
$('qsUndo').disabled=!n;$('qsDone').textContent=n?'Done ('+n+')':'Done';
$('qsStrip').innerHTML=scanPages.map((p,i)=>`<img src="${safeSrc(p.url)}" alt="Page ${i+1} – tap to adjust" data-qs="adj" data-i="${i}">`).join('');{const ab=$('qsAdjBtn');if(ab)ab.hidden=!n;}const st=$('qsStrip');st.scrollLeft=st.scrollWidth;}
function qsOutline(q,col){const c=$('qsOver'),vid=$('qsVid');if(!c||!vid)return;if(qs){if(col)qs.col=col;col=col||qs.col;}col=col||'rgba(255,200,0,1)';const{cw,ch,dpr}=qsFitCanvas(c);
const x=c.getContext('2d');x.clearRect(0,0,cw,ch);if(!q||!vid.videoWidth)return;
const vw=vid.videoWidth,vh=vid.videoHeight,{s,ox,oy}=qsCover(cw,ch,vw,vh),k=vw/q.W;
x.beginPath();q.pts.forEach((p,i)=>{const X=ox+p[0]*k*s,Y=oy+p[1]*k*s;i?x.lineTo(X,Y):x.moveTo(X,Y);});x.closePath();
x.lineWidth=4*dpr;x.strokeStyle=col;x.fillStyle=col.replace(/[\d.]+\)$/,'0.14)');x.fill();x.stroke();}
const qsCv=document.createElement('canvas');
function qsFrame(src){const vid=src||$('qsVid');const vw=vid.videoWidth||vid.width,vh=vid.videoHeight||vid.height;if(!vw)return null;const W=200,H=Math.max(8,Math.round(W*vh/vw)),W3=W*3,H3=H*3;
if(qsCv.width!==W3||qsCv.height!==H3){qsCv.width=W3;qsCv.height=H3;}const x=qsCv.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(vid,0,0,W3,H3);
const d=x.getImageData(0,0,W3,H3).data,g=new Uint8Array(W*H);
for(let y=0;y<H;y++)for(let X=0;X<W;X++){let t=0;for(let j=0;j<3;j++){let k=((y*3+j)*W3+X*3)*4;for(let i=0;i<3;i++,k+=4)t+=d[k]*77+d[k+1]*150+d[k+2]*29;}g[y*W+X]=(t/9)>>8;}return{g,W,H};}
function qsSharp(q){const vid=$('qsVid'),k=vid.videoWidth/q.W;let cx=0,cy=0;q.pts.forEach(p=>{cx+=p[0]/4;cy+=p[1]/4;});const S=160,c=document.createElement('canvas');c.width=S;c.height=S;
const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(vid,Math.max(0,cx*k-S/2),Math.max(0,cy*k-S/2),S,S,0,0,S,S);const d=x.getImageData(0,0,S,S).data,g=new Float32Array(S*S);
for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=d[j]*.3+d[j+1]*.59+d[j+2]*.11;let s=0,s2=0,n=0;
for(let y=1;y<S-1;y++)for(let X=1;X<S-1;X++){const i=y*S+X,l=4*g[i]-g[i-1]-g[i+1]-g[i-S]-g[i+S];s+=l;s2+=l*l;n++;}return s2/n-(s/n)*(s/n);}
function qsLoop(){if(!qs||!qs.stream)return;qs.timer=setTimeout(qsLoop,95);if(qs.busy||qs.adj||document.visibilityState==='hidden')return;
let f;try{f=qsFrame();}catch(e){return;}if(!f)return;const now=Date.now();const q=qsDetect(f.g,f.W,f.H);if(q){q.W=f.W;q.H=f.H;}qs.quad=q;qs.frame=f;
if(!q){qs.hist=[];if(!qs.goneAt)qs.goneAt=now;if(now-qs.goneAt>QS_GONE){qs.armed=true;}qsOutline(null);
qsHint(scanPages.length>=scanMaxNow()?scanMaxNow()+' pages is the most – tap Done':(qs.auto&&qs.goneAt&&now-qs.goneAt>5000?'Can’t find the edges – try a darker surface, or switch to Manual and use ✂ Adjust':(scanPages.length?'Put the next ticket in view':'Point the camera at a ticket')+(qs.auto?'':', then tap the big button')));return;}
qs.goneAt=0;if(!qs.auto){qsOutline(q,'rgba(255,255,255,1)');if(now>=qs.holdUntil)qsHint(scanPages.length>=scanMaxNow()?scanMaxNow()+' pages is the most – tap Done':'Ticket found – tap the big button to take it');qs.hist=[];return;}
qs.hist.push({t:now,pts:q.pts});qs.hist=qs.hist.filter(h=>now-h.t<=QS_STEADY+200);
const tol=f.W*0.025,old=qs.hist.filter(h=>now-h.t>=QS_STEADY);const moved=qs.hist.some(h=>h.pts.some((p,i)=>Math.hypot(p[0]-q.pts[i][0],p[1]-q.pts[i][1])>tol));
const steady=!!old.length&&!moved;const sig=qsSig(f.g,f.W,f.H,q.pts);
if(!qs.armed&&steady&&qsSigDiff(sig,qs.lastSig)>QS_DUP)qs.armed=true;
const seen=scanPages.some(p=>p.sig&&qsSigDiff(p.sig,sig)<=QS_DUP);
if(!qs.armed||seen){qsOutline(q,'rgba(46,160,67,1)');qsHint(seen&&qs.armed?'Already got this one – put the next ticket down (or tap the button to add it again)':'✓ Saved – put the next ticket down','ok');return;}
if(scanPages.length>=scanMaxNow()){qsOutline(q,'rgba(255,255,255,1)');qsHint(scanMaxNow()+' pages is the most – tap Done');return;}
if(!steady||now<qs.holdUntil){qsOutline(q,'rgba(255,200,0,1)');qsHint('Hold still…');return;}
let sh=0;try{sh=qsSharp(q);}catch(e){sh=999;}qs.sharpMax=Math.max(qs.sharpMax*0.97,sh);
if(sh<Math.max(20,qs.sharpMax*0.45)){qsOutline(q,'rgba(255,200,0,1)');qsHint('Hold still – focusing…');return;}
qsShoot(false,q,sig);}
async function qsShoot(manual,q,sig){if(!qs||qs.busy)return;if(scanPages.length>=scanMaxNow()){toast(scanMaxNow()+' pages is the most');return;}const vid=$('qsVid');if(!vid||!vid.videoWidth)return;
qs.busy=true;try{q=q||qs.quad;const f=qs.frame;if(q&&!sig&&f)sig=qsSig(f.g,f.W,f.H,q.pts);
const fr=qsGrab(vid);const P=q?qsFullQuad(fr,q):null;const url=P?qsWarpFrame(fr,P):qsWholeFrame(fr);qsCue();const file=dataFile(url,'ticket-'+qsId()+'.jpg');
const x={id:qsId(),file,url:URL.createObjectURL(file),sig:sig||null,qs:1,qn:P?P.map(p=>[p[0]/fr.W,p[1]/fr.H]):null};x.prep=Promise.resolve(url);qsKeepOrig(x,fr);scanPages.push(x);scanKeep(x);
if(!P)setTimeout(()=>toast('Couldn’t find the edges – kept the whole photo. Tap ✂ Adjust to crop it'),300);
qs.armed=false;qs.lastSig=sig||null;qs.hist=[];qs.shots++;qs.holdUntil=Date.now()+700;qsPaint();qsHint('✓ Saved – put the next ticket down','ok');}
catch(e){toast('Could not take that photo – try again');}finally{if(qs)qs.busy=false;}}
function qsUndo(){const i=scanPages.length-1;if(i<0)return;const p=scanPages.splice(i,1)[0];scanDrop([p.id]);if(qs){qs.armed=true;qs.lastSig=null;qs.hist=[];qs.holdUntil=Date.now()+1500;}qsPaint();qsHint('Removed the last page','');}
function qsCue(){const fl=$('qsFlash');if(fl){fl.classList.remove('go');void fl.offsetWidth;fl.classList.add('go');}
try{if(navigator.vibrate)navigator.vibrate(35);}catch(e){}
try{const ac=qs&&qs.ac;if(ac){const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=1320;g.gain.setValueAtTime(0.0001,ac.currentTime);g.gain.exponentialRampToValueAtTime(0.12,ac.currentTime+0.01);g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+0.09);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+0.1);}}catch(e){}}
const QS_OUT=2200,QS_GRAB=3000;
function qsGrab(src){const w=src.videoWidth||src.naturalWidth||src.width,h=src.videoHeight||src.naturalHeight||src.height,s=Math.min(1,QS_GRAB/Math.max(w,h));
const W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s)),cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,W,H);
const d=x.getImageData(0,0,W,H).data;const G=(X,Y)=>{X=X<0?0:X>W-1?W-1:X|0;Y=Y<0?0:Y>H-1?H-1:Y|0;const i=(Y*W+X)*4;return(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;};return{cv,W,H,d,G};}
function qsFullQuad(fr,q){const k=fr.W/q.W;const P=q.pts.map(p=>[p[0]*k,p[1]*k]);let R=P;try{R=qsRefine(fr.G,fr.W,fr.H,P,q.pol||1);if(!qsQuadOk(R,fr.W,fr.H))R=P;}catch(e){R=P;}return R;}
function qsWarpFrame(fr,P0,max){const vw=fr.W,vh=fr.H,src=fr.d;const cx=P0.reduce((a,p)=>a+p[0],0)/4,cy=P0.reduce((a,p)=>a+p[1],0)/4;const P=P0.map(p=>[cx+(p[0]-cx)*1.012,cy+(p[1]-cy)*1.012]);
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);let ow=(d(P[0],P[1])+d(P[3],P[2]))/2,oh=(d(P[0],P[3])+d(P[1],P[2]))/2;const s=Math.min(1,(max||QS_OUT)/Math.max(ow,oh));ow=Math.max(8,Math.round(ow*s));oh=Math.max(8,Math.round(oh*s));
const h=qsHomog([[0,0],[ow,0],[ow,oh],[0,oh]],P);const oc=document.createElement('canvas');oc.width=ow;oc.height=oh;const ox=oc.getContext('2d');const out=ox.createImageData(ow,oh),o=out.data;
for(let y=0;y<oh;y++){for(let x=0;x<ow;x++){const u=x+.5,v=y+.5,w=h[6]*u+h[7]*v+1;let X=(h[0]*u+h[1]*v+h[2])/w-.5,Y=(h[3]*u+h[4]*v+h[5])/w-.5;
X=X<0?0:X>vw-1.001?vw-1.001:X;Y=Y<0?0:Y>vh-1.001?vh-1.001:Y;const x0=X|0,y0=Y|0,fx=X-x0,fy=Y-y0,i00=(y0*vw+x0)*4,i10=i00+4,i01=i00+vw*4,i11=i01+4,oi=(y*ow+x)*4;
for(let c=0;c<3;c++)o[oi+c]=(src[i00+c]*(1-fx)+src[i10+c]*fx)*(1-fy)+(src[i01+c]*(1-fx)+src[i11+c]*fx)*fy;o[oi+3]=255;}}
qsEnhance(o);ox.putImageData(out,0,0);return oc.toDataURL('image/jpeg',0.85);}
function qsWholeFrame(fr){const s=Math.min(1,QS_OUT/Math.max(fr.W,fr.H)),c=document.createElement('canvas');c.width=Math.round(fr.W*s);c.height=Math.round(fr.H*s);c.getContext('2d').drawImage(fr.cv,0,0,c.width,c.height);return c.toDataURL('image/jpeg',0.85);}
function qsWarp(vid,q){const fr=qsGrab(vid);return qsWarpFrame(fr,qsFullQuad(fr,q));}
function qsKeepOrig(x,fr){try{fr.cv.toBlob(b=>{if(b)x.orig=b;},'image/jpeg',0.9);}catch(e){}const old=scanPages.slice(0,-9);old.forEach(p=>{if(p.qs)p.orig=null;});}
function qsEnhance(o){const n=o.length/4,H=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)],L=new Uint32Array(256);
for(let i=0;i<o.length;i+=4){H[0][o[i]]++;H[1][o[i+1]]++;H[2][o[i+2]]++;L[(o[i]*77+o[i+1]*150+o[i+2]*29)>>8]++;}
const pct=(h,p,top)=>{let a=0;if(top){for(let i=255;i>=0;i--){a+=h[i];if(a>=n*p)return i;}return 255;}for(let i=0;i<256;i++){a+=h[i];if(a>=n*p)return i;}return 0;};
const lo=pct(L,0.01,false);const luts=[0,1,2].map(c=>{const hi=pct(H[c],0.25,true);const t=new Uint8ClampedArray(256);if(hi-lo<40){for(let i=0;i<256;i++)t[i]=i;return t;}
for(let i=0;i<256;i++){let v=(i-lo)/(hi-lo);v=v<0?0:v>1?1:v;t[i]=Math.round(255*Math.pow(v,1.15));}return t;});
for(let i=0;i<o.length;i+=4){o[i]=luts[0][o[i]];o[i+1]=luts[1][o[i+1]];o[i+2]=luts[2][o[i+2]];}}
function qsWhole(vid){return qsWholeFrame(qsGrab(vid));}
let qsAdjCur=null;
function qsAdjEl(){let v=$('qsAdj');if(v)return v;v=document.createElement('div');v.id='qsAdj';v.className='qsadj no-print';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Adjust the corners');
v.innerHTML=`<div class="qsadjtop"><b>Drag the corners onto the ticket</b><small>Then tap Use. The page is cut again from your photo.</small></div>
<div class="qsadjwrap" id="qsAdjWrap"><img id="qsAdjImg" alt=""><svg id="qsAdjSvg" aria-hidden="true"><polygon points=""/></svg>${[0,1,2,3].map(i=>`<span class="qsadjh" data-h="${i}" role="slider" aria-label="Corner ${i+1}" tabindex="0"><i></i></span>`).join('')}</div>
<div class="qsadjbar"><button type="button" class="qsside" data-adj="cancel">Cancel</button><button type="button" class="qsside" data-adj="whole">Whole photo</button><button type="button" class="qsside qsdone" data-adj="use">Use</button></div>`;
document.body.appendChild(v);
v.addEventListener('click',e=>{const b=e.target.closest('[data-adj]');if(!b)return;const a=b.dataset.adj;if(a==='cancel')qsAdjClose();else qsAdjApply(a==='whole');});
let drag=null;
v.addEventListener('pointerdown',e=>{const h=e.target.closest('.qsadjh');if(!h||!qsAdjCur)return;e.preventDefault();drag=+h.dataset.h;try{h.setPointerCapture(e.pointerId);}catch(x){}});
v.addEventListener('pointermove',e=>{if(drag==null||!qsAdjCur)return;e.preventDefault();const r=qsAdjCur.box;const wr=$('qsAdjWrap').getBoundingClientRect();
const X=Math.min(1,Math.max(0,(e.clientX-wr.left-r.x)/r.w)),Y=Math.min(1,Math.max(0,(e.clientY-wr.top-r.y)/r.h));qsAdjCur.c[drag]=[X,Y];qsAdjDraw();});
const up=()=>{drag=null;};v.addEventListener('pointerup',up);v.addEventListener('pointercancel',up);
window.addEventListener('resize',()=>{if(qsAdjCur)setTimeout(qsAdjLayout,60);});
return v;}
async function qsAdjust(i){if(i==null)i=scanPages.length-1;const p=scanPages[i];if(!p)return;const v=qsAdjEl();
const blob=p.orig||p.file;const c=(p.orig&&p.qn)?p.qn.map(q=>q.slice()):[[0.04,0.04],[0.96,0.04],[0.96,0.96],[0.04,0.96]];
if(qs)qs.adj=true;qsAdjCur={i,id:p.id,blob,c,url:URL.createObjectURL(blob),box:{x:0,y:0,w:1,h:1}};const im=$('qsAdjImg');im.onload=()=>qsAdjLayout();im.src=qsAdjCur.url;
v.classList.add('show');document.documentElement.classList.add('qsadjon');}
function qsAdjLayout(){if(!qsAdjCur)return;const im=$('qsAdjImg'),wr=$('qsAdjWrap');if(!im.naturalWidth)return;const W=wr.clientWidth,H=wr.clientHeight,s=Math.min(W/im.naturalWidth,H/im.naturalHeight);
const w=im.naturalWidth*s,h=im.naturalHeight*s;qsAdjCur.box={x:(W-w)/2,y:(H-h)/2,w,h};Object.assign(im.style,{left:qsAdjCur.box.x+'px',top:qsAdjCur.box.y+'px',width:w+'px',height:h+'px'});qsAdjDraw();}
function qsAdjDraw(){const C=qsAdjCur;if(!C)return;const b=C.box;const pts=C.c.map(p=>[b.x+p[0]*b.w,b.y+p[1]*b.h]);
$('qsAdj').querySelectorAll('.qsadjh').forEach((h,k)=>{h.style.left=pts[k][0]+'px';h.style.top=pts[k][1]+'px';});
const pg=$('qsAdjSvg').querySelector('polygon');pg.setAttribute('points',pts.map(p=>p.join(',')).join(' '));}
function qsAdjClose(){const v=$('qsAdj');if(v)v.classList.remove('show');document.documentElement.classList.remove('qsadjon');if(qsAdjCur){try{URL.revokeObjectURL(qsAdjCur.url);}catch(e){}}qsAdjCur=null;
if(qs){qs.adj=false;qs.hist=[];qs.holdUntil=Date.now()+900;}}
async function qsAdjApply(whole){const C=qsAdjCur;if(!C)return;const p=scanPages.find(x=>x.id===C.id);if(!p){qsAdjClose();return;}
try{const im=$('qsAdjImg');const fr=qsGrab(im);let url;
if(whole)url=qsWholeFrame(fr);else{const P=qsOrder(C.c.map(q=>[q[0]*fr.W,q[1]*fr.H]));let A=0;for(let k=0;k<4;k++){const a=P[k],b=P[(k+1)%4];A+=a[0]*b[1]-b[0]*a[1];}
if(Math.abs(A)/2<fr.W*fr.H*0.02){toast('Spread the corners out over the ticket');return;}url=qsWarpFrame(fr,P,QS_OUT);}
const file=dataFile(url,'ticket-'+p.id+'.jpg');try{URL.revokeObjectURL(p.url);}catch(e){}p.file=file;p.url=URL.createObjectURL(file);p.prep=Promise.resolve(url);
if(!p.orig)p.orig=C.blob;p.qn=whole?null:C.c.map(q=>q.slice());scanKeep(p);qsAdjClose();if(qs)qsPaint();const t=$('scanTray');if(t&&t.classList.contains('show'))scanPaint();toast(whole?'Whole photo kept':'Page cut again');}
catch(e){toast('Could not cut that page – try again');}}
if(window.__demo)window.__qsTest={adjust:qsAdjust,adjApply:qsAdjApply,adjCur:()=>qsAdjCur&&{c:qsAdjCur.c,box:qsAdjCur.box},open:qsOpen,warp:qsWarp,refine:qsRefine,quadOk:qsQuadOk,grab:qsGrab,frame:qsFrame,detect:qsDetect,sig:qsSig,diff:qsSigDiff,pages:()=>scanPages.map(p=>({id:p.id,qs:!!p.qs,url:p.url})),state:()=>qs&&{armed:qs.armed,auto:qs.auto,shots:qs.shots,pts:qs.quad?qs.quad.pts.map(p=>p.slice()):null,qW:qs.quad?qs.quad.W:0,hint:($('qsHint')||{}).textContent,quad:!!qs.quad},prep:i=>scanPages[i]&&scanPages[i].prep,restore:scanRestore,idx:()=>IDB.get(sk(QS_KEY))};
scanRestore();
if(window.__demo){window.__maydayScanFile=scanTicketFile;window.__maydayTicketFor=k=>{scanFor=k;};window.__maydayTicketExtras=ticketExtras;window.__maydayReadTicket=readTicket;window.__maydayParse=txt=>MaydayTicket.parseJobTicket(txt);window.__maydayShowTicket=showTicketModal;}
const PERMIT_HOST='https://pepsico.e-ptw.co.uk/qr-plaques/permit/';
const PERMIT_RE=/https:\/\/pepsico\.e-ptw\.co\.uk\/qr-plaques\/permit\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
function canonicalPermitLink(u){const s=String(u||'').trim().split('#')[0].trim();const m=s.match(/^https:\/\/pepsico\.e-ptw\.co\.uk\/qr-plaques\/permit\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i);return m?PERMIT_HOST+m[1].toLowerCase():'';}
function extractPermitLink(text){const m=String(text||'').match(PERMIT_RE);return m?canonicalPermitLink(m[0]):'';}
function walkersSites(){const row=clients.find(c=>String(c[0]||'').toLowerCase()==='walkers');return(row&&row[1]||['Bursom','Leycroft','Coventry']).map(s=>String(s).toLowerCase());}
function isWalkersForm(fm){if(!fm||!fm.client)return false;const c=fm.client.value.trim().toLowerCase(),s=fm.site.value.trim().toLowerCase();if(!c)return true;if(c==='walkers'||c.indexOf('walkers')===0)return true;return!!s&&walkersSites().indexOf(s)>=0;}
function tidyPermitFields(f){if(!f)return f;if(typeof f.permitExtra==='string'){const s=f.permitExtra.trim();if(!s)delete f.permitExtra;else{try{f.permitExtra=JSON.parse(s);}catch(e){delete f.permitExtra;}}}if(f.permitExtra&&typeof f.permitExtra==='object'&&!Object.keys(f.permitExtra).length)delete f.permitExtra;if(!String(f.permitUrl||'').trim())delete f.permitUrl;else f.permitUrl=String(f.permitUrl).trim();return f;}
function writePermitFields(fm,f){if(!fm||!fm.permitExtra)return;setTimeout(()=>{if(typeof xjSync==='function')xjSync();if(typeof startPaint==='function'&&startOn)startPaint();},0);const ex=f&&f.permitExtra;fm.permitExtra.value=ex?(typeof ex==='string'?ex:JSON.stringify(ex)):'';if(fm.permitUrl)fm.permitUrl.value=(f&&f.permitUrl)||'';renderPermitDetails(fm);pxPaint(fm);syncPermitScan(fm);}
function syncPermitScan(fm){if(!fm)return;fm.classList.remove('nowalkers');}
const PERMIT_KINDS=[['confined',/confined/i,'A confined space permit was also used on this job.'],['hotwork',/\bhot\s*-?\s*work/i,'A hot work permit was also used on this job.'],['height',/work(ing)?\s+at\s+height|\bwah\b|\bheight/i,'A working at height permit was also used on this job.'],['roof',/\broof/i,'A roof access permit was also used on this job.']];
const PERMIT_LOTO=/\bloto\b|lock\s*-?\s*out|tag\s*-?\s*out|isolation/i;
function permitSentences(ex,withType){if(!ex||typeof ex!=='object')return[];const out=[],seen={};
const iso=(Array.isArray(ex.isolations)?ex.isolations:[]).map(x=>String(x||'').trim()).filter(Boolean),hz=(Array.isArray(ex.hazards)?ex.hazards:[]).map(x=>String(x||'').trim()).filter(Boolean),sf=Array.isArray(ex.safety)?ex.safety.map(String):[];
if(withType&&String(ex.permitType||'').trim())out.push('Permit type: '+String(ex.permitType).trim().replace(/\.$/,'')+'.');
if(iso.length||hz.some(h=>PERMIT_LOTO.test(h)))out.push('LOTO was applied to this job'+(iso.length?' (isolations: '+iso.join(', ')+')':'')+'.');
hz.forEach(h=>{if(/authority to work|permit to work/i.test(h)||PERMIT_LOTO.test(h))return;const k=PERMIT_KINDS.find(x=>x[1].test(h));if(k){if(!seen[k[0]]){seen[k[0]]=1;out.push(k[2]);}return;}
const nm=h.replace(/\s*certificate\s*$/i,'').trim();if(nm&&!seen['c:'+nm.toLowerCase()]){seen['c:'+nm.toLowerCase()]=1;out.push((/^[aeiou]/i.test(nm)?'An ':'A ')+nm+' certificate was also used on this job.');}});
PERMIT_KINDS.forEach(k=>{if(sf.includes(k[0])&&!seen[k[0]]){seen[k[0]]=1;out.push(k[2]);}});return out;}
const PS_ANS=/^(yes|no|n\/?a)\b(?:\s*[–—-]\s*\S.*)?$/i;
function psSplitJoined(s){const A='(?:yes|no|n\\/?a)\\b(?:\\s*[–—-]\\s*[^,]+?)?';
const re=new RegExp('(?<=\\?)\\s*,\\s+|(?<=\\))\\s*,\\s+|(?<=\\.)\\s*,\\s+(?='+A+'\\s*(?:,|$))|(?<='+A+')\\s*,\\s+','gi');
const toks=[];let last=0,m;while((m=re.exec(s))){toks.push(s.slice(last,m.index).trim());last=m.index+m[0].length;}toks.push(s.slice(last).trim());
const out=[];toks.forEach(t=>{const mm=t.match(/^(.{1,30}?),\s+(?=(?:[A-Z(…]|If No))/);if(mm&&!/[?.]$/.test(mm[1])&&!PS_ANS.test(mm[1])){out.push(mm[1]);out.push(t.slice(mm[0].length));}else out.push(t);});
return out.filter(Boolean);}
function psIsoTokens(ex){let iso=(Array.isArray(ex&&ex.isolations)?ex.isolations:[]).map(x=>String(x||'').replace(/\s+/g,' ').trim()).filter(Boolean);
if(iso.length===1&&iso[0].length>80&&/,\s*(yes|no|n\/?a)\b/i.test(iso[0]))iso=psSplitJoined(iso[0]);
return iso;}
function psQKey(q){return String(q).toLowerCase().replace(/\(add details if applicable\)|\(reason for any no responses\)/g,'').replace(/\(this should be[^)]*\)/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
function psIsoRows(ex){const toks=psIsoTokens(ex),rows=[],seen={};
for(let i=0;i<toks.length;i++){let t=toks[i];
if(/^if no has been selected/i.test(t)){if(i+1<toks.length&&PS_ANS.test(toks[i+1])&&toks[i+1].length<70)i++;continue;}
if(/^\(?\s*(reason for any no responses|add details if applicable)\s*\)?\.?$/i.test(t))continue;
t=t.replace(/\s*\((add details if applicable|reason for any no responses)\)\s*/ig,' ').replace(/\s+/g,' ').trim();if(!t)continue;
const nx=toks[i+1];
if(nx!==undefined&&PS_ANS.test(nx)&&nx.length<70&&!PS_ANS.test(t)){const k=psQKey(t);
if(k&&!seen[k]){seen[k]=1;rows.push({q:t,a:nx.replace(/\s*[–—-]\s*/,' – ')});}i++;continue;}
if(PS_ANS.test(t))continue;
const k=psQKey(t);if(k&&seen[k])continue;
if(t.length<=30&&!/[?.]$/.test(t)){rows.push({h:t});continue;}
rows.push({t:t});}
return rows;}
function permitHeads(ps){const out=[];ps.forEach(s=>{s=String(s||'').trim();let h='';
if(/^LOTO was applied/i.test(s))h='LOTO applied';
else{const m=s.match(/^An?\s+(.+?)\s+(?:permit|certificate)\s+was also used on this job\.?$/i);if(m)h=m[1].charAt(0).toUpperCase()+m[1].slice(1).toLowerCase();}
if(!h)h=s.replace(/\s*\(isolations:[\s\S]*$/,'').replace(/\.$/,'');
if(h&&out.indexOf(h)<0)out.push(h);});return out;}
function permitSentHtml(ex){const ps=permitSentences(ex,false);if(!ps.length)return'';
const old='<div class="psent"><b>From the permit</b><ul>'+ps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';
try{
const heads=permitHeads(ps),rows=psIsoRows(ex);
const sum=heads.map(h=>h.replace(/applied$/,'')).join(' · ');
let body=heads.length?'<ul class="psheads">'+heads.map(h=>'<li>'+esc(h)+'</li>').join('')+'</ul>':'';
const qa=rows.some(r=>r.q);
if(qa){body+='<div class="psiso">'+rows.map(r=>r.h?'<div class="pssub">'+esc(r.h)+'</div>':r.q?'<div class="psqa"><span>'+esc(r.q)+'</span><b class="'+(typeof psAnsCls==='function'?psAnsCls(r.a):'')+'">'+esc(r.a)+'</b></div>':'<div class="pstxt">'+esc(r.t)+'</div>').join('')+'</div>';}
else{const raw=psIsoTokens(ex).join(', ');if(raw)body+='<div class="pstxt">'+esc(raw)+'</div>';}
return'<details class="psent psfold"><summary><b>From the permit</b>'+(sum?'<span class="pssum">'+esc(sum)+'</span>':'')+'<span class="pscar" aria-hidden="true">▸</span></summary><div class="psbody">'+body+'</div></details>';
}catch(e){return old;}}
function renderPermitDetails(fm){const box=fm.querySelector('.pdetails');if(!box)return;let ex=null;try{ex=fm.permitExtra&&fm.permitExtra.value?JSON.parse(fm.permitExtra.value):null;}catch(e){ex=null;}const url=(fm.permitUrl&&fm.permitUrl.value)||(ex&&ex.url)||'';if(!ex&&!url){box.hidden=true;box.querySelector('.pdetbody').innerHTML='';return;}
const rows=[['Type',ex&&ex.permitType],['Valid from',ex&&ex.startsOn],['Valid to',ex&&ex.expiresOn],['Supervisor',ex&&ex.supervisor],['Job',ex&&ex.jobDetails],['Workers',ex&&ex.workers&&ex.workers.length&&ex.workers.join(', ')],['Isolations',ex&&ex.isolations&&ex.isolations.length&&ex.isolations.join(', ')],['Certificates',ex&&ex.hazards&&ex.hazards.length&&ex.hazards.join(', ')]]
.filter(x=>x[1]).filter(x=>x[0]==='Isolations'||x[0]==='Certificates').filter(x=>!(permitSentences(ex).length));
const href=url?esc(url):'';
box.querySelector('.pdetbody').innerHTML=permitSentHtml(ex)+'<div class="psummary">'+rows.map(([l,v],i)=>'<div class="psrow'+(String(v).length>42||l==='Job'||l==='Isolations'||l==='Certificates'?' full':'')+'"><span>'+esc(l)+'</span><b>'+esc(v)+'</b></div>').join('')+(href?'<div class="psrow full"><a href="'+href+'" target="_blank" rel="noopener">Open e-PTW permit</a></div>':'')+'</div>';
box.hidden=!String(box.querySelector('.pdetbody').textContent||'').trim()&&!href;box.classList.remove('shut');}
document.addEventListener('click',e=>{
const b=e.target.closest('[data-permit-scan]');if(!b)return;const fm=b.closest('form');openPermitScan(fm);});
let permitForm=null,permitStream=null,permitTimer=null,decodedPermitUrl='';
const permitModal=$('permitModal');
function stopPermitCam(){if(permitTimer){clearTimeout(permitTimer);permitTimer=null;}const v=$('permitCam');camTorchDrop(v);if(permitStream){permitStream.getTracks().forEach(tr=>tr.stop());permitStream=null;}if(v){v.srcObject=null;v.hidden=true;}$('permitStartCam').textContent='Use camera';}
function closePermitModal(){stopPermitCam();permitModal.classList.remove('show');if(typeof asOnPermit==='function')setTimeout(asOnPermit,80);if(typeof startOn!=='undefined'&&startOn&&mode==='new'&&kind==='job')setTimeout(showStart,60);}
function showPermitPane(which){$('permitScanPane').hidden=which!=='scan';$('permitConfirmPane').hidden=which!=='confirm';$('permitTitle').textContent=which==='confirm'?'Confirm permit details':'Scan permit QR';$('permitMsg').textContent=which==='confirm'?'Check these details, then add them to the sheet.':'Point the camera at the Walkers e-PTW QR plaque, or paste the link.';}
function openPermitScan(fm){if(fm&&fm.querySelector('fieldset')&&fm.querySelector('fieldset').disabled)return;permitForm=fm;decodedPermitUrl=(fm&&fm.permitUrl&&fm.permitUrl.value)||'';$('permitLink').value=decodedPermitUrl;$('permitMsg').textContent='Point the camera at the Walkers e-PTW QR plaque, or paste the link.';$('permitCamErr').hidden=true;$('permitCamErr').textContent='';showPermitPane('scan');permitModal.classList.add('show');}
async function loadJsQR(){if(window.jsQR)return;await loadScript(OCR_BASE+'/jsQR.min.js');if(!window.jsQR)throw new Error('Could not load the QR scanner');}
function qrFromCanvas(cv){try{const ctx=cv.getContext('2d');const img=ctx.getImageData(0,0,cv.width,cv.height);if(window.jsQR){const r=window.jsQR(img.data,cv.width,cv.height,{inversionAttempts:'attemptBoth'});return r&&r.data||'';}}catch(e){}return'';}
async function decodeQrSource(src){let text='';
if(window.BarcodeDetector){try{const det=new BarcodeDetector({formats:['qr_code']});let bitmap;if(typeof src==='string'){const blob=await(await fetch(src)).blob();bitmap=typeof createImageBitmap==='function'?await createImageBitmap(blob):null;}else if(src instanceof Blob){bitmap=typeof createImageBitmap==='function'?await createImageBitmap(src):null;}else{bitmap=typeof createImageBitmap==='function'?await createImageBitmap(src):src;}if(bitmap){const codes=await det.detect(bitmap);if(bitmap.close)bitmap.close();if(codes&&codes[0]&&codes[0].rawValue)text=codes[0].rawValue;}}catch(e){}}
if(extractPermitLink(text))return extractPermitLink(text);
await loadJsQR();
const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('Could not read that photo'));if(typeof src==='string')i.src=src;else{const u=URL.createObjectURL(src);i.onload=()=>{URL.revokeObjectURL(u);res(i);};i.src=u;}});
const max=1400,scale=Math.min(1,max/Math.max(img.width,img.height));
const cv=$('permitFrame')||document.createElement('canvas');
cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
const ctx=cv.getContext('2d');ctx.drawImage(img,0,0,cv.width,cv.height);
text=qrFromCanvas(cv)||text;
return extractPermitLink(text);}
async function startPermitCam(){const err=$('permitCamErr');err.hidden=true;const v=$('permitCam');
try{await loadJsQR();}catch(e){}
if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){err.textContent='Camera is not available in this browser – take a photo of the QR or paste the link.';err.hidden=false;return;}
try{permitStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}});}
catch(e){err.textContent='Could not open the camera. Take a photo of the QR plaque or paste the link instead.';err.hidden=false;return;}
v.srcObject=permitStream;v.hidden=false;v.setAttribute('playsinline','');v.muted=true;await v.play().catch(()=>{});camTorchAdd(v,permitStream);
$('permitStartCam').textContent='Stop camera';
const tick=async()=>{if(!permitStream)return;if(v.readyState>=2&&v.videoWidth){const cv=$('permitFrame');cv.width=v.videoWidth;cv.height=v.videoHeight;cv.getContext('2d').drawImage(v,0,0);let text='';if(window.BarcodeDetector){try{const det=new BarcodeDetector({formats:['qr_code']});const codes=await det.detect(v);if(codes&&codes[0])text=codes[0].rawValue;}catch(e){}}if(!extractPermitLink(text)){try{await loadJsQR();text=qrFromCanvas(cv)||text;}catch(e){}}const link=extractPermitLink(text);if(link){stopPermitCam();lookupPermitUrl(link);return;}}permitTimer=setTimeout(tick,180);};
tick();}
$('permitStartCam').addEventListener('click',()=>{if(permitStream){stopPermitCam();return;}startPermitCam();});
$('permitPhotoBtn').addEventListener('click',()=>$('permitPhotoFile').click());
$('permitPhotoFile').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;toast('Reading the QR code…');
try{const raw=await readFile(f);const link=await decodeQrSource(raw);if(!link){toast('Could not find a Walkers e-PTW QR in that photo');return;}await lookupPermitUrl(link);}
catch(err){toast(errMsg(err).replace(/^Error:\s*/,'')||'Could not read that photo');}});
$('permitCancel').addEventListener('click',()=>closePermitModal());
$('permitBack').addEventListener('click',()=>{showPermitPane('scan');$('permitLink').value=decodedPermitUrl||$('permitLink').value;});
$('permitLookup').addEventListener('click',()=>lookupPermitUrl($('permitLink').value));
$('permitLink').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();lookupPermitUrl($('permitLink').value);}});
async function lookupPermitUrl(raw){const link=canonicalPermitLink(raw)||extractPermitLink(raw);if(!link){toast("That doesn't look like a Walkers e-PTW permit link");return;}
decodedPermitUrl=link;$('permitLink').value=link;if(permitForm&&permitForm.permitUrl){permitForm.permitUrl.value=link;if(kind==='ppm')psave();else save();}
if(!HAS_GS){toast('The Google side is not connected – paste the details in by hand.');return;}
if(!netOnline()){toast('Looking up a permit needs an internet connection. The link is saved – try again when you have signal, or enter the details by hand.');return;}
$('permitLookup').disabled=true;$('permitLookup').textContent='Looking up…';
try{const data=await gs('lookupPermit',link);showPermitConfirm(data,link);}
catch(e){const m=errMsg(e);if(/NetworkError|no signal|HTTP 0|connection failed|timed out|offline/i.test(m)||(typeof navigator!=='undefined'&&navigator.onLine===false))toast('No signal — QR decoded, link saved. Try again when online or enter manually.');
else toast(m.replace(/^Error:\s*/,'')||'Could not look up that permit');}
finally{$('permitLookup').disabled=false;$('permitLookup').textContent='Look up';}}
function showPermitConfirm(data,link){stopPermitCam();const d=data||{};
$('pcNo').value=d.permitNumber||'';$('pcWriter').value=d.permitWriter||'';$('pcSite').value=d.site||'';$('pcArea').value=d.area||'';$('pcLine').value=d.line||'';$('pcJob').value=d.jobDetails||'';
$('pcOverwrite').checked=false;
const w=$('permitWarn');let msg='';
if(d.notYetStarted)msg='This permit has not started yet'+(d.startsOn?(' (starts '+d.startsOn+')'):'.');
else if(d.isExpired||d.status==='Expired')msg='This permit has expired'+(d.expiresOn?(' (ended '+d.expiresOn+')'):'.');
else if(d.startsOn||d.expiresOn)msg='Valid '+(d.startsOn||'?')+' – '+(d.expiresOn||'?')+(d.permitType?(' · '+d.permitType):'');
if(d.hazards&&d.hazards.length){const hz=d.hazards.filter(h=>!/authority to work/i.test(h));if(hz.length)msg+=(msg?' · ':'')+'Certificates: '+hz.join(', ')+((d.safety||[]).length?' (ticked in Safety)':'');}
if(d.workers&&d.workers.length)msg+=(msg?' · ':'')+'On the permit: '+d.workers.join(', ')+' (added to the team)';
w.textContent=msg;w.hidden=!msg;w.classList.toggle('bad',!!(d.isExpired||d.notYetStarted||d.status==='Expired'));
$('permitConfirmPane').dataset.extra=JSON.stringify(Object.assign({},d,{url:link||d.url||''}));
showPermitPane('confirm');permitModal.classList.add('show');}
function teamPlace(){const f=$('teamField'),home=$('teamHomeJob');if(!f||!home)return;const asj=document.body.classList.contains('asjob');
const hint=$('teamHint');const lbl={set textContent(t){const l=$('teamLbl');if(!l)return;const n=[...l.childNodes].find(x=>x.nodeType===3);if(n)n.nodeValue=t;else l.insertBefore(document.createTextNode(t),l.firstChild);}};
if(asj){if(f.previousElementSibling!==home)home.after(f);if(lbl)lbl.textContent='Team on Job';if(hint)hint.hidden=true;return;}
const ps=$('permitSec');const pc=ps&&ps.querySelector('.permit-card');const anchor=pc&&pc.closest('.f');
if(anchor&&f.previousElementSibling!==anchor)anchor.after(f);if(lbl)lbl.textContent='Who’s on the permit';if(hint)hint.hidden=false;}
function teamNameKey(n){const p=String(n||'').replace(/[^A-Za-z\s.'-]/g,' ').trim().split(/\s+/).filter(Boolean);if(!p.length)return null;
const first=p[0].toLowerCase().replace(/[^a-z]/g,''),rest=p.slice(1).join(' ');const ini=rest.split(/[\s.\-']+/).filter(Boolean).map(x=>x[0].toLowerCase()).join('');return{first,ini,full:p.join(' ').toLowerCase()};}
function teamEd(a,b){if(a===b)return 0;if(Math.abs(a.length-b.length)>1)return 9;const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;
for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length];}
function teamMatch(name,list){const k=teamNameKey(name);if(!k)return'';const exact=list.filter(w=>String(w).trim().toLowerCase()===k.full);if(exact.length===1)return exact[0];
const hits=list.filter(w=>{const q=teamNameKey(w);if(!q||!q.first||!k.first)return false;const firstOk=q.first===k.first||(q.first.length>=4&&k.first.length>=4&&teamEd(q.first,k.first)<=1);
if(!firstOk)return false;if(!q.ini)return true;return!!k.ini&&(k.ini===q.ini||k.ini.indexOf(q.ini)===0);});return hits.length===1?hits[0]:'';}
function permitTeamFill(fm,names){names=(Array.isArray(names)?names:[]).map(x=>String(x||'').replace(/\s+/g,' ').trim()).filter(Boolean);if(!names.length||!fm||!fm.teamOther)return 0;
const team=fm===pform?ppmTeam:jobTeam;const box=fm===pform?$('pteam'):$('team');if(!team||!box)return 0;
const ticked=String(fm.teamTicked.value||'').split('|').filter(Boolean);const other=String(fm.teamOther.value||'').split(',').map(x=>x.trim()).filter(Boolean);
let added=0;names.forEach(n=>{const w=teamMatch(n,workers||[]);if(w){if(!ticked.includes(w)){ticked.push(w);added++;}return;}
const low=n.toLowerCase();if(!other.some(o=>o.toLowerCase()===low)&&!ticked.some(t=>t.toLowerCase()===low)){other.push(n);added++;}});
if(!added)return 0;fm.teamOther.value=other.join(', ');team.render(ticked);team.sync();return added;}
$('permitApply').addEventListener('click',()=>{
const fm=permitForm||(kind==='ppm'?pform:form);if(!fm)return;
const no=$('pcNo').value.trim(),writer=$('pcWriter').value.trim(),site=$('pcSite').value.trim(),area=$('pcArea').value.trim(),line=$('pcLine').value.trim(),job=$('pcJob').value.trim();
if(!no){toast('Enter the permit number');return;}
const ow=$('pcOverwrite').checked;
const empty=v=>!String(v||'').trim();
fm.permit.value=no;if(fm.permitWriter)fm.permitWriter.value=writer;
if(site&&(ow||empty(fm.site.value))){fm.site.value=site;delete fm.site.dataset.typing;}
if(area&&fm.permitArea&&(ow||empty(fm.permitArea.value))){fm.permitArea.value=area;fm.permitArea.dispatchEvent(new Event('input',{bubbles:true}));}
if(line&&fm.line&&(ow||empty(fm.line.value)))fm.line.value=line;
if(ow||empty(fm.client.value)){fm.client.value='Walkers';delete fm.client.dataset.typing;}
let extra=null;try{extra=JSON.parse($('permitConfirmPane').dataset.extra||'null');}catch(e){extra=null;}
if(extra){if(job)extra.jobDetails=job;if(site)extra.site=site;if(area)extra.area=area;if(line)extra.line=line;if(writer)extra.permitWriter=writer;extra.permitNumber=no;}
const url=decodedPermitUrl||(extra&&extra.url)||'';
{const old=pxRead(fm);if(extra){PX_KEYS.forEach(k=>{const v=extra[k];if((v==null||v===''||(Array.isArray(v)&&!v.length))&&old[k])extra[k]=old[k];});}else if(Object.keys(old).length)extra=old;}
writePermitFields(fm,{permitUrl:url,permitExtra:extra});
let teamAdded=0;try{teamAdded=permitTeamFill(fm,extra&&extra.workers);}catch(e){}
const subFound=subPermitScan(extra);
const ticked=[];subFound.filter(x=>x.on).forEach(x=>{const k=x.cb;const cb=fm.querySelector('input[type=checkbox][name="'+k+'"]');if(cb&&!cb.checked){cb.checked=true;cb.dispatchEvent(new Event('change',{bubbles:true}));ticked.push(cb.parentElement.textContent.trim());}});
try{subPermitFill(fm,subFound);}catch(e){}
if(typeof renderChips==='function')renderChips(fm);
closePermitModal();
if(kind==='ppm'&&fm===pform)psave(true);else if(fm===form)save(true);
toast('Permit '+no+' added'+(ticked.length?' · ticked '+ticked.join(', '):'')+(teamAdded?' · '+teamAdded+' '+(teamAdded===1?'person':'people')+' from the permit added to the team':''));});
const SUBP=[['confined','confined',/confined/i,'Confined space'],['hotwork','hotWorks',/\bhot\s*-?\s*works?\b/i,'Hot works'],['height','height',/work(ing)?\s+at\s+height|\bwah\b/i,'Working at height'],['roof','roof',/\broof\b/i,'Roof access']];
function subPermitTitle(h){h=String(h||'').replace(/\s+/g,' ').trim();
if(!h||h.length>60||/[?]/.test(h))return false;
if(/^(is|are|has|have|do|does|was|were|will|if|please|step\b)/i.test(h))return false;
return true;}
function subPermitNoIn(text,main){const m=String(text||'').match(/\b(?:permit|certificate|cert|no\.?|number|#)\s*(?:no\.?|number)?\s*[:#-]?\s*([A-Z]{0,5}-?\d{3,}[A-Z0-9-]*)\b/i)||String(text||'').match(/\b([A-Z]{2,5}-\d{2,8})\b/);
const no=m?m[1].toUpperCase():'';return no&&no!==String(main||'').toUpperCase()?no:'';}
function subPermitScan(ex){const hz=(ex&&Array.isArray(ex.hazards)?ex.hazards:[]).map(x=>String(x||'').trim()).filter(Boolean);
const main=ex&&ex.permitNumber||'';
return SUBP.map(([cb,key,re,label])=>{const hits=hz.filter(h=>subPermitTitle(h)&&re.test(h)&&!/authority to work|permit to work/i.test(h));
let no='';hits.forEach(h=>{if(!no)no=subPermitNoIn(h,main);});
return{cb,key,label,on:hits.length>0,no};});}
function subPermitBox(fm){if(!fm)return null;let box=fm.querySelector('.subpnos');if(box)return box;
const cb=fm.querySelector('input[type=checkbox][name="confined"]');if(!cb)return null;const checks=cb.closest('.checks');if(!checks)return null;
box=document.createElement('div');box.className='subpnos';
box.innerHTML=SUBP.map(([c,key,re,label])=>'<label class="subpno" data-subp="'+c+'" hidden><span>'+label+' permit no.</span><input type="text" name="subNo_'+key+'" placeholder="Optional" autocomplete="off" autocapitalize="characters"></label>').join('');
checks.after(box);return box;}
function subPermitSync(fm){const box=subPermitBox(fm);if(!box)return;let any=false;
SUBP.forEach(([c])=>{const on=!!(fm[c]&&fm[c].checked);const row=box.querySelector('[data-subp="'+c+'"]');if(row)row.hidden=!on;if(on)any=true;});
const sp=fm.querySelector('#specPermits');if(sp){const has=!!String(fm.permit&&fm.permit.value||'').trim()||any||!!(fm.permitExtra&&fm.permitExtra.value);sp.classList.toggle('spoff',!has);const h=sp.querySelector('.sphint');if(h)h.textContent=has?'Tick any other permit used on this job.':'Add the permit number above (or scan it) to use this.';sp.querySelectorAll('input[type=checkbox]').forEach(c=>{c.disabled=!has&&!c.checked;});}}
function subPermitFill(fm,found){const box=subPermitBox(fm);if(!box)return;
found.forEach(x=>{if(!x.on||!x.no)return;const inp=fm['subNo_'+x.key];if(inp&&!String(inp.value||'').trim()){inp.value=x.no;inp.dispatchEvent(new Event('input',{bubbles:true}));}});
subPermitSync(fm);}
function subPermitPack(f,fm){try{const o=(f.subPermitNos&&typeof f.subPermitNos==='object'&&!Array.isArray(f.subPermitNos))?Object.assign({},f.subPermitNos):{};
SUBP.forEach(([c,key])=>{const inp=fm.elements['subNo_'+key];if(!inp)return;const v=String(inp.value||'').trim();
if(v&&fm[c]&&fm[c].checked)o[key]=v;else delete o[key];delete f['subNo_'+key];});
if(Object.keys(o).length)f.subPermitNos=o;else delete f.subPermitNos;}catch(e){}return f;}
function subPermitUnpack(fm,f){try{subPermitBox(fm);const o=f&&f.subPermitNos&&typeof f.subPermitNos==='object'?f.subPermitNos:{};
SUBP.forEach(([c,key])=>{const inp=fm.elements['subNo_'+key];if(inp)inp.value=String(o[key]||f&&f['subNo_'+key]||'').trim();});
subPermitSync(fm);}catch(e){}}
document.addEventListener('change',e=>{const t=e.target;if(!t||t.type!=='checkbox')return;if(SUBP.some(x=>x[0]===t.name))subPermitSync(t.form);});
if(window.__demo){window.__maydayTeamMatch=teamMatch;window.__maydayPermitTeamFill=(k,n)=>permitTeamFill(k==='ppm'?pform:form,n);window.__maydayPermitSentences=permitSentences;window.__maydayRenderPermit=renderPermitDetails;window.__maydayTicketKind=ticketKind;window.__maydayOpenAssetFromReport=(inp,m)=>openAssetFromReport(inp,m);window.__maydayNav=()=>({hist:navHist.slice(),mode});window.__maydayOpenPermitScan=openPermitScan;window.__maydayShowPermitConfirm=showPermitConfirm;window.__maydayLookupPermitUrl=lookupPermitUrl;window.__maydayDecodeQr=decodeQrSource;}
const PX_KEYS=['permitType','startsOn','expiresOn','supervisor','jobDetails','workers','extraInfo'];
function pxRead(fm){let ex=null;try{ex=fm&&fm.permitExtra&&fm.permitExtra.value?JSON.parse(fm.permitExtra.value):null;}catch(e){ex=null;}return ex&&typeof ex==='object'&&!Array.isArray(ex)?ex:{};}
function pxPaint(fm){if(!fm||!fm.querySelector)return;const ex=pxRead(fm);let more=false;
fm.querySelectorAll('[data-px]').forEach(el=>{const k=el.dataset.px;let v=ex[k];if(k==='workers')v=Array.isArray(v)?v.join(', '):(v||'');v=v==null?'':String(v);if(el!==document.activeElement)el.value=v;if(v&&/^(supervisor|jobDetails|workers)$/.test(k))more=true;});
if(typeof subPermitSync==='function')subPermitSync(fm);}
document.addEventListener('input',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.px)return;const fm=t.form;if(!fm||!fm.permitExtra)return;const ex=pxRead(fm);const k=t.dataset.px;let v=String(t.value||'');
if(k==='workers'){const a=v.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);if(a.length)ex.workers=a;else delete ex.workers;}else if(v.trim())ex[k]=v;else delete ex[k];
fm.permitExtra.value=Object.keys(ex).length?JSON.stringify(ex):'';if(typeof renderPermitDetails==='function')renderPermitDetails(fm);fm.permitExtra.dispatchEvent(new Event('input',{bubbles:true}));},true);
document.addEventListener('input',e=>{const t=e.target;if(t&&t.form&&(t.name==='permit'||t.name==='permitExtra')&&typeof subPermitSync==='function')subPermitSync(t.form);},true);
try{subPermitSync(form);}catch(e){}
async function ppmSubmit(){if(busy)return;
const f=collectP(),jobs=pjobs.filter(jobHas);
jobsEl.querySelectorAll('.job.missing').forEach(x=>x.classList.remove('missing'));
if(!jobs.length){showStep(2);toast('Add at least one inspection');return;}
const miss=jobs.find(j=>!(j.wo||j.asset||j.motor));
if(miss){showStep(2,true);openJob(miss.k);const card=cardOf(miss.k);if(card)card.classList.add('missing');
toast('Inspection '+(pjobs.indexOf(miss)+1)+' needs a work order, asset or motor / ID number');return;}
const noWhy=jobs.find(j=>j.itype==='visual'&&!String(j.ireason||'').trim());
if(noWhy){showStep(2,true);noWhy.moreOpen=true;openJob(noWhy.k,'.jreason');const card=cardOf(noWhy.k);if(card){card.classList.add('missing');const r=card.querySelector('.jreason');if(r)r.classList.add('need');}
toast('Inspection '+(pjobs.indexOf(noWhy)+1)+' is visual only – say why a full inspection wasn\'t done');return;}
if(f.emailNow&&f.clientEmail&&!/^[^@\s]+@[^@\s]+\.[^@\s]+/.test(f.clientEmail)){toast("Client email doesn't look right");return;}
hideMissing();if(missingFor('ppm',f).length){showMissing('ppm',f);return;}
if(!netOnline()){if(mode==='edit'){toast('This needs an internet connection to save changes to the server.');return;}
const go=await ask('This needs an internet connection. Save to this phone and it will send automatically when you have signal?','Keep on phone','Cancel');if(!go)return;}
const editing=(mode==='edit'),idleLabel=editing?'Save changes':'Send report';
busy=true;submitWaiting=true;const btn=$('submitBtn');btn.disabled=true;setSubmitLabel((editing?'Saving':'Sending')+(f.emailNow&&f.clientEmail?' & emailing…':'…'));
try{
f.kind='ppm';f.issuesV=1;if(!f.completedDate)f.completedDate=todayISO();
jobs.forEach(j=>{j.issues=j.issues.filter(issHas);});
f.jobs=jobs.map(j=>{const n=j.issues.length;return{wo:j.wo,asset:j.asset,motor:j.motor,procArea:j.procArea||'',itype:j.itype,ireason:j.itype==='visual'?String(j.ireason||'').trim():'',
task:j.task||'',note:j.note||'',extra:j.extra||'',parts:cleanParts(j.parts),issues:j.issues.map(x=>x.text.trim()),issueStatuses:j.issues.map(x=>issStatus(x.status)),
notes:(j.issues.length?j.issues.map((x,q)=>(n>1?(q+1)+') ':'')+(x.text.trim()||'see photo')).join('\n'):(j.result==='issue'?'Issue marked – no details written':'')),result:jobResult(j),tk:j.tk||undefined,checks:j.checks||undefined};});
const slots=pick=>[].concat(...jobs.map(j=>{const a=[];for(let q=0;q<MAXISS;q++)for(let p=0;p<2;p++){const x=j.issues[q];a.push(x?pick(x,p):null);}return a;}));
const tix=jobs.map(j=>j.ticketPhotoId?'id:'+j.ticketPhotoId:(j.ticketPhoto||null));
if(!editing){const ph=slots((x,p)=>x.photos[p]||null);
await submitNew({id:psubId||newSubId(),kind:'ppm',label:['PPM sheet',f.client,f.site,jobs.length+' inspection'+(jobs.length>1?'s':'')].filter(Boolean).join(' · '),
fields:f,parts:0,emailNow:!!f.emailNow,photos:ph,up:ph.map(()=>null),ticketPhotos:tix,tup:tix.map(()=>null),videos:[]},btn);return;}
const payload={fields:f,emailNow:!!f.emailNow,photos:slots((x,p)=>x.photoIds[p]?'id:'+x.photoIds[p]:(x.photos[p]||null)),ticketPhotos:tix};
let res;
if(editing){payload.id=viewing;payload.pdfLater=true;if(editRev!==null)payload.rev=editRev;res=await gs('updateReport',payload);noteKb(res);editDrop();editRev=null;}
else{payload.subId=psubId;payload.pdfLater=true;res=await gs('submitReport',payload);noteKb(res);clearPpmDraft();}
let msg='PPM sheet '+res.reportNo+(editing?' – changes saved':' sent');
if(res.pdf==='later')msg+=(res.emailed?'':' – PDF on its way');else if(!res.pdf)msg+=' – but the PDF failed';else if(res.emailed)msg+=' & emailed to '+res.emailed;else if(res.emailError)msg+=' – email failed: '+res.emailError;else msg+=' – PDF saved';
toast(msg);{const g=navGen;await refresh();if(navGen===g)openReport(res.id);}
}catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');const net=!m||/network|HTTP 0|failed to fetch|timed? ?out|connection/i.test(m);
if(net)toast(editing?'No signal – could not save to the server. Your changes are on this phone.':'No signal – saved to phone and will send automatically.');else saveErrShow(m);}
finally{busy=false;submitWaiting=false;hideSlowModal();btn.disabled=false;setSubmitLabel(idleLabel);}}
const HELP={
contact:['Requested by','Who asked for the job on site – the person you’d go back to with questions.',['Dave (shift engineer)','Line 1 team leader','Planned via SAP – no name']],
area:['Area','The part of the factory the asset is in. Use the site’s own name for it if you know it.',['Fryer','Packaging','Processing','Seasoning','Goods in']],
line:['Line','Which line. You only need to type the number, e.g. 3 – no need to write “Line”. Leave blank if it isn’t on a line.',['3','2/7','5']],
machine:['Asset','What you worked on, in plain words. If the asset is already in the database the app suggests it and uses that name, so everyone’s reports land on the same record.',['De-oiler outfeed belt','Fryer fines box','Seasoning drum','Casepacker 07']],
asset:['Asset No. / Motor','The tag or number on the asset – the M-number is best. Tap 📷 to scan the tag. Not a report number (MJR-/MJL-…).',['M4106','M 5120','Motor 12000000029747 (SAP equipment no.)']],
jobNo:['Job / WO no.','The work-order number from the job ticket or SAP. Scanning the ticket fills it in.',['42001406735','WO 42001422523']],
date:['Date','The day the work was done. It is today unless you change it.',['Night shift finishing after midnight? Use the date you started.']],
engineers:['Who’s on the permit','Everyone from Mayday working under this permit (the team on the job). Scanning the permit QR ticks the people the permit lists. Tap names to change it, add anyone else at the bottom.',['Joshua C, Clive P','Joshua C + agency fitter (type their name)']],
tStart:['Times','When you started and finished on this job. Tap the box to set the time.',['07:00 – 14:00','22:15 – 03:40 (nights)']],
type_breakdown:['Job type','Pick what kind of job it was. You can pick more than one.',['Breakdown – line stopped, called out','Planned maint. – PPM / SAP work order','Project / install – new kit or modification','Fabrication / welding – made or repaired a part']],
requested:['Work requested','What work you were asked to do, before you touched it. Scanning the job ticket fills this in.',['Belt tracking off to the drive side, tripping on overload','84-day PM – inspect and grease bearings']],
workDone:['Work carried out','What you actually did, step by step, in short lines. Tap a quick chip or the 🎤 to talk instead of typing.',['Isolated and locked off. Removed guard, replaced 2× UCF208 bearings, re-tensioned belt, refitted guard. Ran on test 15 min, no noise.','Visual inspection only – line running, no access to drive end.']],
cause:['Root cause / issues found','Why it went wrong, and anything else you noticed that the client should know.',['Bearing ran dry – grease line blocked','Belt worn on edges from misaligned return roller','Guard bolt missing on LHS']],
permit:['Permit','The site permit number and who issued it. On Walkers sites tap "Scan permit QR" on the permit plaque and it fills everything in – including confined space, hot works, working at height and roof access – but only when that permit is attached.',['PEP17575 – Mark Coyles','McCain hot-work permit HW-1032']],
permitArea:['Permit area','The area written on the permit – where the permit was issued. It fills in when you scan the permit. It is NOT the asset’s location or process area.',['Process','Intake']],
procArea:['Process area','The stage of the line the asset is in. Please fill this in as accurately as possible – it keeps the asset database right.',['Intake','Slicing','Cutting','Receiving','Bagging','Frying','Seasoning','Direct feed','Packaging']],
permitWriter:['Permit writer','The person who issued the permit (not your supervisor).',['Mark Coyles','Shift engineer on nights']],
loto:['Safety','Tick everything that applied to this job. Scanning a permit ticks confined space, hot works, working at height and roof access only if that permit is attached, and fills its number when it can read it.',['LOTO applied – you locked off the isolator','Guards refitted – every guard back on before handover','Safe for handover / use – the asset is safe to run']],
status:['Job status','Required. Complete = finished. Temporary fix = running but needs proper repair. Further work needed = could not finish – say what in "Further work".',['Complete – new bearings fitted, running fine','Temporary fix – belt clipped, new belt on order']],
handback:['Handover','How you left it with the client. If you couldn’t test it, say why.',['Asset handed back to Line 1 team leader','Unable to test – line down for clean']],
further:['Further work / recommendations','Anything that still needs doing, or that you’d recommend. This goes on the client’s PDF.',['Replace drive chain at next shutdown – stretched 2%','Order 2× spare UCF208 bearings for stores']],
completedBy:['Your name','Who is sending this report. It goes on the PDF as "Completed by".',['Joshua C']],
clientEmail:['Email PDF to','The client’s email if they want the PDF straight away. Several? Put a comma between them. Tick the box below to send it when you save.',['shift.engineer@client.com','a@x.com, b@x.com']]
};
const HELP_SEC={
'Client & location':['Client & location','Who and where. Pick the client, then the site – only tap Other… for somewhere new. Scanning the job ticket at the top fills most of this in.',['Walkers → Leycroft → Line 1 → Fryer fines box']],
'Job information':['Job information','The paperwork side: work-order number, date, who was on it, times and type of job.',[]],
'Work done':['Work done','The most important part for the client – what was wrong, what you did and why it happened. Short clear lines beat one long paragraph.',[]],
'Safety & status':['Safety & status','Permit, safety ticks, whether it’s finished and how you handed it back.',[]],
'Photos':['Photos','Before / after photos help most. Tap a photo to draw on it (circle the problem). Photos go on the PDF.',['Before: worn sprocket','After: new sprocket fitted','The asset tag, so the database learns its number']],
'Videos':['Videos','Up to 3 short clips, e.g. a noise or vibration. Keep the app open while it sends.',[]],
'Parts & materials used':['Parts & materials','Every part or material you fitted. The part number lets the database tell the next person exactly what fits.',['Bearing UCF208 – 800064512 – qty 2','Food-grade grease cartridge – qty 1']],
'For the asset database':['For the asset database','Optional, and never on the client’s PDF. Tap “＋ Add” only if you have something for the next person: a problem you spotted, a tip, details off the nameplate or a setting you changed.',['Problem: guard bracket cracked (not fixed)','Tip: only reachable from the fryer side – take the long ratchet','Gearbox: SEW R47, ratio 28.7']],
'Finish & send':['Finish & send','Your name, then Send report. If there’s no signal it saves on the phone and sends itself later.',[]],
'Visit details':['Visit details','Where the PPM round is and the permit for it. Scan the permit QR to fill it in.',['Walkers → Coventry → Packaging (Valve Set 2) → PEP17575']],
'Inspections':['Inspections','One inspection per asset. Scan the job ticket to add them all at once, or tap Add inspection. Each one: work order, Asset (its name), Motor / ID (M-number or SAP equipment no.), then OK or the issues found.',['WO 42001422523 · CASEPACK 07 · 12000000029747 · OK','WO 42001422428 · CASESEAL · M5120 · Loose guard – open']]
};
const HELP_DB={
home:['Asset database','Every asset Mayday has worked on, built automatically from the reports. Tap an asset to see its full history: every job, part fitted, problem, reading, photo and tip.',['Walkers → Leycroft → Line 1 → Fryer fines box','Search "M4106" or a part number like "800064512"']],
filter:['Set filter','Pick a client, then a site, then a line to see just those assets. Clear it (✕) to see every asset again. The phone remembers your filter.',['Leycroft · Line 1','All McCain sites']],
problems:['Open problems','Just for reference – no need to chase these. Every asset where something is still wrong: a problem logged and not fixed, or the last report said Further work needed / Temporary fix / issues not fixed. Newest first; "New this week" ones are marked. Tap Share to send the list on WhatsApp or email.',['Guard bracket cracked – Line 1 de-oiler – 3 days','Temporary fix – belt clipped, new belt on order']],
log:['Add to log','Anything worth knowing about this asset that isn\u2019t a full report: a problem you spotted, a tip, a photo, a part fitted. It\u2019s saved straight to the asset – never on a client PDF.',['Problem: oil leak from gearbox (not fixed)','Tip: isolator is behind the fryer on the mezzanine','Part: new UCF208 bearing, drive side']],
tabs:['Log · Details · Jobs · Parts · Files','Log = everything in date order. Details = nameplate info (make, model, sizes). Jobs = every report on it. Parts = every part fitted, with part numbers. Files = manuals, drawings, PDFs.',[]],
edit:['Edit details','Fix the name, line or area, add its M-number or SAP equipment number, or what it\u2019s also called on job sheets. If it was saved twice, use "Same asset as another one" at the bottom to join them.',['Also called: L1 spoiler conv, Seasoning spoiler','M-number: M4106']]
};
function helpBtn(key,sec){const b=document.createElement('button');b.type='button';b.className='ihelp no-print'+(sec?' secinfo':'');b.dataset.help=key;b.setAttribute('aria-label','What goes here?');b.textContent='i';return b;}
function addHelp(root){if(!root)return;
root.querySelectorAll('.f, .pcard-f').forEach(f=>{if(f.querySelector(':scope>label .ihelp, :scope>.lbl .ihelp'))return;
const lab=f.querySelector(':scope>label, :scope>.lbl');if(!lab)return;
const inp=f.querySelector('input[name],select[name],textarea[name]');const key=inp&&inp.name;if(!key||!HELP[key])return;
lab.appendChild(helpBtn(key));});
root.querySelectorAll('section').forEach(s=>{const h=s.querySelector(':scope>h2');if(!h||s.querySelector(':scope>.secinfo'))return;
const t=Object.keys(HELP_SEC).find(k=>h.textContent.trim().indexOf(k)===0);if(!t)return;s.classList.add('hashelp');s.insertBefore(helpBtn('s:'+t,true),h.nextSibling);});}
function areaHelpFor(site){const s=dbNorm(site||'');if(s.indexOf('leycroft')>=0||s.indexOf('laycroft')>=0)return['Area – Leycroft','Lines 1, 2 and 3 each have their own: '+LEY_AREAS.join(', ')+'. Intake is different: there is only ONE Intake, shared by Lines 1, 2 and 3 (and Bursom). Pick Intake, then say which line it feeds (1, 2 or 3).',['Fryer – Line 2','Optisort – Line 1','Intake – then Line 3']];
if(s.indexOf('bursom')>=0||s.indexOf('bursum')>=0)return['Area – Bursom','Intake is shared between Bursom and Leycroft Lines 1, 2 and 3 – there is only one Intake. Pick Intake as the area, then say which line it feeds. (Leycroft Lines 1–3 each have: '+LEY_AREAS.join(', ')+'.)',['Intake – then the line']];return null;}
function openHelp(key,src){let h=key.indexOf('s:')===0?HELP_SEC[key.slice(2)]:key.indexOf('d:')===0?HELP_DB[key.slice(2)]:HELP[key];
if(key==='area'){try{const fm=src&&src.closest&&src.closest('form');const ah=fm&&fm.site?areaHelpFor(fm.site.value):null;if(ah)h=ah;}catch(e){}}if(!h)return;
let sh=$('helpSheet');
if(!sh){sh=document.createElement('div');sh.id='helpSheet';sh.className='helpsheet no-print';sh.innerHTML='<div class="hsin" role="dialog" aria-modal="true"><h3></h3><p class="hsb"></p><div class="hsex"></div><button type="button" class="hsok">Got it</button></div>';document.body.appendChild(sh);
sh.addEventListener('click',e=>{if(e.target===sh||e.target.closest('.hsok'))sh.classList.remove('show');});}
sh.querySelector('h3').textContent=h[0];sh.querySelector('.hsb').textContent=h[1];
sh.querySelector('.hsex').innerHTML=h[2]&&h[2].length?'<b>Examples</b><ul>'+h[2].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
sh.classList.add('show');}
document.addEventListener('click',e=>{const b=e.target.closest('.ihelp');if(!b)return;e.preventDefault();e.stopPropagation();openHelp(b.dataset.help,b);},true);
addHelp(form);addHelp(pform);
let step=0;const hubNotes={job:'',ppm:''};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
function jobInfo(){const f=collect();const ph=state.photos.filter(Boolean).length,vd=videos.length;
const pt=[...partsBody.querySelectorAll('tr')].filter(r=>[...r.querySelectorAll('input')].some(i=>i.value.trim())).length;
const sf=['loto','confined','hotwork','height','roof','guards','safeHandover'].filter(k=>f[k]).length;
const xn=typeof xjCount==='function'?xjCount():0;
return[{sum:[f.client,f.site,f.permit?'permit '+f.permit:''].filter(Boolean).join(' · ')||'Client, site, permit, safety',done:!!(f.client||f.site)},
{sum:(xn?(xn+1)+' jobs · ':'')+([f.machine,(f.workDone||f.requested||'').replace(/\s+/g,' ').slice(0,60)].filter(Boolean).join(' – ')||'Asset, team, times, what you did'),done:!!(f.workDone||f.requested)},
{sum:[ph?plural(ph,'photo'):'',vd?plural(vd,'video'):'',pt?plural(pt,'part'):''].filter(Boolean).join(' · ')||'Optional',done:!!(ph||vd||pt)},
{sum:f.status?STATUS[f.status]+(sf?' · '+sf+' safety ticked':''):'Job status needed',done:!!f.status,need:!f.status},
{sum:[f.completedBy,f.emailNow&&f.clientEmail?'email to '+f.clientEmail:''].filter(Boolean).join(' · ')||'Your name and who gets the PDF',done:!!f.completedBy}];}
function ppmInfo(){const f=collectP();const list=pjobs.filter(jobHas),iss=list.filter(isIssue).length;
return[{sum:[f.client,f.site,f.permit?'permit '+f.permit:''].filter(Boolean).join(' · ')||'Client, site, permit, team',done:!!(f.client||f.site)},
{sum:list.length?plural(list.length,'inspection')+(iss?' · '+plural(iss,'issue'):' · all OK'):'Add your inspections',done:list.length>0,need:!list.length},
{sum:[f.completedBy,f.emailNow&&f.clientEmail?'email to '+f.clientEmail:''].filter(Boolean).join(' · ')||'Your name and who gets the PDF',done:!!f.completedBy}];}
var GUIDE_STRIP=false;
const HUB_NAMES={job:['Site & permit','Job','Photos & parts','Status','Finish'],ppm:['Visit','Inspections','Finish']};
function renderHub(){
if(typeof tabRender==='function'&&(mode==='new'||mode==='edit'||mode==='view')&&tabRender(kind==='ppm'?'ppm':'job'))return;
const ppm=kind==='ppm';const el=$(ppm?'phub':'hub');if(!el)return;
if(!GUIDE_STRIP){el.classList.remove('gon');el.innerHTML='';try{opPaint();}catch(e){}return;}
if(!(mode==='new'||mode==='edit')){el.classList.remove('gon');return;}
let info;try{info=ppm?ppmInfo():jobInfo();}catch(e){return;}
const names=HUB_NAMES[ppm?'ppm':'job'];const done=info.filter(x=>x.done).length;
const next=info.findIndex(x=>!x.done);
el.classList.add('gon');
el.innerHTML='<div class="gstrip"><div class="gtop"><b>'+(next<0?'All parts filled in – ready to save':'Next: '+esc(names[next]))+'</b><span>'+done+' of '+info.length+'</span></div><div class="gsteps">'+
info.map((x,i)=>'<button type="button" class="gstep'+(x.done?' gdone':'')+(x.need?' gneed':'')+(i===next?' gnext':'')+'" data-gstep="'+(ppm?i+1:[1,2,3,4,5][i])+'"><span class="gd">'+(x.done?'✓':i+1)+'</span><span class="gn">'+esc(names[i])+'</span></button>').join('')+'</div></div>';}
let hubT=null;const hubSoon=()=>{clearTimeout(hubT);hubT=setTimeout(renderHub,250);};
[form,pform].forEach(f=>{f.addEventListener('input',hubSoon);f.addEventListener('change',hubSoon);f.addEventListener('click',e=>{if(!e.target.closest('.gstep'))hubSoon();});});
document.addEventListener('click',e=>{const b=e.target.closest('.gstep');if(!b)return;const n=b.dataset.gstep;
let sec=curForm().querySelector('section[data-step="'+n+'"]');
if(n==='5'&&kind!=='ppm'){const all=curForm().querySelectorAll('section[data-step="5"]');sec=all[all.length-1];}
if(sec){const fs=sec.classList.contains('folded');if(fs&&typeof unfoldSec==='function')unfoldSec(sec);sec.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'start'});}});
function showStep(n,quiet){step=n;document.body.classList.remove('athub');
if(n&&!quiet){const sec=curForm().querySelector('section[data-step="'+n+'"]');if(sec)sec.scrollIntoView({behavior:'smooth',block:'start'});}}
document.addEventListener('click',e=>{const c=e.target.closest('.hcard');if(c){showStep(+c.dataset.go);return;}});
function reveal(el){if(!el||!el.closest)return;const s=el.closest('section.folded');if(s)unfoldSec(s);const pf=el.closest('section.pvshut,section.jfshut');if(pf){try{finOpenFor(el);}catch(e){pf.classList.remove('pvshut','jfshut');}}const p=el.closest('.jpanel.xjshut,.xjob.xjshut');if(p){try{if(typeof jpOpen==='function'&&!(typeof tabsOn==='function'&&tabsOn()))jpOpen(jpNum(p));else p.classList.remove('xjshut');}catch(e){p.classList.remove('xjshut');}}}
function secSummary(sec){const bits=[];
sec.querySelectorAll('.chips button.on').forEach(b=>bits.push(b.textContent.trim()));
sec.querySelectorAll('input[type=text],input[type=date],input[type=time],input[type=number],input[type=email],textarea,select').forEach(el=>{
if(el.offsetParent===null&&!el.closest('.secbody'))return;if(el.classList.contains('chipfilled'))return;const v=String(el.value||'').trim();if(v&&bits.length<6)bits.push(v.replace(/\s+/g,' ').slice(0,40));});
sec.querySelectorAll('.checks input:checked').forEach(c=>{const l=c.closest('label');if(l&&bits.length<6)bits.push(l.textContent.trim());});
const ph=sec.querySelectorAll('.box.has').length;if(ph)bits.push(ph+' photo'+(ph>1?'s':''));
const t=[...new Set(bits)].join(' · ');return t.length>90?t.slice(0,88)+'…':t;}
function foldSec(sec){const sum=sec.querySelector(':scope>.foldsum');if(sum){const t=secSummary(sec);sum.innerHTML='<span class="fs-t">'+esc(t||'Nothing filled in yet')+'</span><span class="fs-e">Edit</span>';}
sec.classList.add('folded');}
function unfoldSec(sec){if(sec.classList.contains('opfold')&&sec.classList.contains('folded'))sec.dataset.opv=opSig(sec);sec.classList.remove('folded');}
function unfoldAll(){document.querySelectorAll('section.folded').forEach(unfoldSec);}
function addDoneButtons(fm,only){(only||fm.querySelectorAll('section[data-step]')).forEach(sec=>{if(!sec||sec.querySelector(':scope .secdone,:scope>.foldsum'))return;
const inner=sec.querySelector('.secbody-in')||sec.querySelector('.secbody');const h=sec.querySelector(':scope>h2');if(!inner||!h)return;
const sum=document.createElement('button');sum.type='button';sum.className='foldsum no-print';h.insertAdjacentElement('afterend',sum);
if(only)return;const row=document.createElement('div');row.className='donerow no-print';row.innerHTML='<button type="button" class="secdone">Done ✓</button>';inner.appendChild(row);});}
addDoneButtons(form,[form.client&&form.client.closest('section'),$('permitSec')]);
addDoneButtons(pform,[$('ppmVisit')]);
document.addEventListener('click',e=>{
const d=e.target.closest('.secdone');
if(d){const sec=d.closest('section');if(!sec)return;foldSec(sec);
let nx=sec.nextElementSibling;while(nx&&(nx.tagName!=='SECTION'||nx.hidden||nx.offsetParent===null))nx=nx.nextElementSibling;
const go=nx||sec;const y=go.getBoundingClientRect().top+window.scrollY-72;window.scrollTo({top:Math.max(0,y),behavior:reduceMotion()?'auto':'smooth'});return;}
const f=e.target.closest('section.folded>.foldsum,section.folded>h2');
if(f){const sec=f.closest('section');unfoldSec(sec);const y=sec.getBoundingClientRect().top+window.scrollY-72;window.scrollTo({top:Math.max(0,y),behavior:reduceMotion()?'auto':'smooth'});}});
document.addEventListener('focusin',e=>{const sec=e.target.closest&&e.target.closest('section.folded');if(sec&&!e.target.classList.contains('foldsum'))unfoldSec(sec);});
const DEFAULT_CLIENTS=[['Walkers',['Bursom','Leycroft','Coventry']],['McCain',['Whittlesey','Scarborough']],['Mayday',['Unit']]];
let clients=DEFAULT_CLIENTS;try{const x=JSON.parse(localStorage.getItem(sk('mayday-clients'))||'null');if(Array.isArray(x)&&x.length)clients=x;}catch(e){}
function renderChips(fm){const cv=fm.client.value.trim().toLowerCase(),sv=fm.site.value.trim().toLowerCase();
const cBox=fm.querySelector('.chips[data-for=client]'),sBox=fm.querySelector('.chips[data-for=site]');if(!cBox)return;
const cl=clients.find(c=>c[0].toLowerCase()===cv),sm=cl&&cl[1].find(x=>x.toLowerCase()===sv);
cBox.innerHTML=clients.map(c=>`<button type="button" data-v="${esc(c[0])}" class="${c[0].toLowerCase()===cv?'on':''}">${esc(c[0])}</button>`).join('')+`<button type="button" class="other" data-other="client">Other…</button>`;
sBox.innerHTML=cl&&cl[1].length?cl[1].map(x=>`<button type="button" data-v="${esc(x)}" class="${x.toLowerCase()===sv?'on':''}">${esc(x)}</button>`).join('')+`<button type="button" class="other" data-other="site">Other…</button>`:'';
const cType=!!fm.client.dataset.typing||(!!cv&&!cl);
const sType=!!fm.site.dataset.typing||(!!sv&&!sm)||cType||(!!cl&&!cl[1].length);
fm.client.classList.toggle('chipfilled',!cType);fm.site.classList.toggle('chipfilled',!sType);
if(sBox&&!cl&&!cType&&!sv)sBox.innerHTML='<span class="shint">Pick the client first</span>';
if(typeof syncPermitScan==='function')syncPermitScan(fm);}
document.addEventListener('click',e=>{const b=e.target.closest('.chips button');if(!b)return;const box=b.parentElement,fm=b.closest('form');
if(!fm||fm.querySelector('fieldset').disabled)return;const inp=fm[box.dataset.for],v=b.dataset.v;
if(b.dataset.other){inp.dataset.typing='1';inp.value='';if(box.dataset.for==='client'){fm.site.value='';fm.site.dataset.typing='1';}inp.dispatchEvent(new Event('input',{bubbles:true}));renderChips(fm);inp.classList.remove('chipfilled');scrollToEl(inp);return;}
delete inp.dataset.typing;
inp.value=(inp.value===v)?'':v;
if(box.dataset.for==='client'){const cl=clients.find(c=>c[0]===inp.value);if(fm.site.value&&!(cl&&cl[1].includes(fm.site.value)))fm.site.value='';if(!fm.site.value)delete fm.site.dataset.typing;}
inp.dispatchEvent(new Event('input',{bubbles:true}));renderChips(fm);});
[form,pform].forEach(fm=>{fm.client.addEventListener('input',()=>renderChips(fm));fm.site.addEventListener('input',()=>renderChips(fm));
fm.client.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement===fm.site)return;if(!fm.client.value.trim()){delete fm.client.dataset.typing;if(!fm.site.value.trim())delete fm.site.dataset.typing;}renderChips(fm);},150));
fm.site.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement===fm.client)return;if(!fm.site.value.trim()&&!fm.client.dataset.typing)delete fm.site.dataset.typing;renderChips(fm);},150));});
const LASTKEY={job:sk('mayday-last-job'),ppm:sk('mayday-last-ppm')};
function rememberLast(item){const f=item.fields||{},o={};
(item.kind==='ppm'?['client','site','area','engineers','teamTicked','teamOther','completedBy','permit','permitWriter','permitArea','date']:['client','site','area','line','contact','engineers','teamTicked','teamOther','completedBy','permit','permitWriter','permitArea','date'])
.forEach(k=>{if(f[k])o[k]=f[k];});o.at=todayISO();
try{localStorage.setItem(LASTKEY[item.kind],JSON.stringify(o));}catch(e){}
learnSuggest(f);try{localStorage.setItem(sk('mayday-last-today'),JSON.stringify({kind:item.kind||'job',...o}));}catch(e){}}
function lastOf(k){try{return JSON.parse(localStorage.getItem(LASTKEY[k])||'null');}catch(e){return null;}}
function todayISO(){const n=new Date(),z=n.getTimezoneOffset();const d=new Date(n.getTime()-z*60000);return d.toISOString().slice(0,10);}
function lastToday(k){let o=null;try{o=JSON.parse(localStorage.getItem(sk('mayday-last-today'))||'null');}catch(e){}
if(o&&o.at===todayISO()&&(!k||!o.kind||o.kind===k||k==='job'||k==='ppm'))return o;
const L=lastOf(k||'job');if(L&&(L.at||L.date)===todayISO())return L;
const rows=(reports||[]).filter(r=>r.date===todayISO());
if(!rows.length)return null;
const r=rows[0];
return{client:r.client,site:r.site,engineers:r.engineers,date:r.date,at:r.date,kind:r.kind};}
function applySameDay(k){const L=lastToday(k);if(!L){toast('No report from today to copy from yet');return;}
const fm=k==='ppm'?pform:form;
['client','site','area','engineers','teamTicked','teamOther'].forEach(key=>{if(L[key]){const el=fm.querySelector('[name="'+key+'"]');if(el)el.value=L[key];}});
if(k!=='ppm'&&L.line){form.line.value=L.line;}
if(k!=='ppm'&&L.contact){form.contact.value=L.contact;}
renderChips(fm);
const ticks=String(L.teamTicked||'').split('|').filter(Boolean);
if(k==='ppm'){ppmTeam.render(ticks);if(L.completedBy)renderSel(pform.completedBy,L.completedBy);psave();}
else{jobTeam.render(ticks);if(L.completedBy)renderCompleted(L.completedBy);save();}
toast('Filled from today’s last report – change anything that’s different');}
function showSameDayBtns(){document.querySelectorAll('.sameday').forEach(b=>{
const k=b.dataset.same||kind,L=lastToday(k);b.hidden=!(mode==='new'&&L&&(L.client||L.site||L.teamTicked||L.permit));});}
let empSweepT=null;
function renderHome(){if(!empSweepT)empSweepT=setTimeout(()=>{empSweepT=null;Promise.resolve().then(()=>asDropEmpty_()).then(()=>sweepEmptyDrafts()).catch(()=>{});},50);
let d=null,p=null;try{d=JSON.parse(localStorage.getItem(KEY)||'null');p=JSON.parse(localStorage.getItem(PPMKEY)||'null');}catch(e){}
const jf=d&&d.fields||{},jh=hasUserData(d);
const jd=$('homeJobDraft');jd.textContent='Planned maintenance and repairs';jd.classList.remove('draft');
const pn=p&&p.jobs?p.jobs.length:0,pdr=hasUserData(p)&&!pn,pd=$('homePpmDraft');pd.textContent='A round of quick inspections';pd.classList.toggle('draft',!!pn||pdr);
const tm=x=>new Date(x).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
let loc='';
if(jh)loc+=`<div class="obrow"><button type="button" class="hrow" data-open="job"><span><b>🔧 Job report</b><small>${esc(jobLabel(jf))} · in progress</small></span><span class="tagd">On phone</span></button><button type="button" class="pdel" data-wdel="job">Delete</button></div>`;
if(pn||pdr)loc+=`<div class="obrow"><button type="button" class="hrow" data-open="ppm"><span><b>📋 PPM sheet</b><small>${esc([p.fields&&p.fields.client,p.fields&&p.fields.site,pn?plural(pn,'inspection'):'No inspections yet'].filter(Boolean).join(' · '))}</small></span><span class="tagd">On phone</span></button><button type="button" class="pdel" data-wdel="ppm">Delete</button></div>`;
loc+=parked.map(d=>`<div class="obrow"><button type="button" class="hrow" data-park="${esc(d.id)}"><span><b>${d.kind==='ppm'?'📋 PPM sheet':'🔧 Job report'}</b><small>${esc(d.label)} · saved ${tm(d.at)}</small></span><span class="tagd">On phone</span></button><button type="button" class="pdel" data-pdel="${esc(d.id)}">Delete</button></div>`).join('');
if(editSnap)loc+=`<div class="obrow"><button type="button" class="hrow" data-open="edit"><span><b>✏️ Changes to ${esc(editSnap.no)}</b><small>Not saved yet – tap to carry on</small></span><span class="tagd">Not saved</span></button></div>`;
loc+=obItems.map(i=>`<div class="obrow" data-id="${esc(i.id)}"><span class="hrow" style="cursor:default"><span><b>📤 ${esc(i.label)}</b>
      <small>${i.status==='sending'?esc(i.step||'Sending…'):i.status==='failed'?'❌ '+esc(i.error):'No signal yet – will send automatically · saved '+tm(i.created)}</small></span>
      <span class="tagd ${i.status==='failed'?'tagf':'tago'}">${i.status==='sending'?'Sending':i.status==='failed'?'Not sent':'Waiting'}</span></span>
      ${i.status==='failed'?'<button type="button" class="obdraft">Edit</button>':''}${i.status!=='sending'?'<button type="button" class="obdel">Delete</button>':''}</div>`).join('');
$('homeLocal').innerHTML=loc;$('homeLocalSec').hidden=!loc;$('homeSend').hidden=!obItems.some(i=>i.status!=='sending');
const t=new Date(),iso=t.toISOString().slice(0,10),uk=t.toLocaleDateString('en-GB');
updateCntLine();
const head=reportsHeadHtml();
if(reportsStatus!=='ok'&&!reportsCached){$('homeToday').innerHTML=head||reportsLoadHtml();return;}
const rows=reports.filter(r=>r.date===iso||String(r.submitted||'').indexOf(uk)===0).slice(0,8);
const body=rows.length?rows.map(r=>{const st=r.status||'';return`<button type="button" class="hrow" data-id="${esc(r.id)}"><span><b>${r.kind==='ppm'?'📋 ':''}${esc(r.reportNo)} · ${esc(r.client||'')}</b>
      <small>${esc(r.kind==='ppm'?(r.machine||r.site||''):[r.line,r.machine].filter(Boolean).join(' · '))}</small></span><span class="pill ${st==='complete'?'':st||'none'}">${esc(STATUS[st]||'')}</span></button>`;}).join(''):(reportsStatus==='ok'?'<p class="hnone">Nothing saved today yet.</p>':'');
$('homeToday').innerHTML=head+body;try{admPaint();}catch(e){}}
$('homeLocal').addEventListener('click',e=>{const pk=e.target.closest('[data-park]');if(pk){openParked(pk.dataset.park);return;}const pdl=e.target.closest('[data-pdel]');if(pdl){const d=parked.find(x=>x.id===pdl.dataset.pdel);ask('Delete this draft'+(d?' ('+d.label+')':'')+'? It can\'t be brought back.','Delete','Keep').then(y=>{if(y)deleteParked(pdl.dataset.pdel);});return;}const wd=e.target.closest('[data-wdel]');if(wd){workingDelete(wd.dataset.wdel==='ppm'?'ppm':'job');return;}const o=e.target.closest('[data-open]');if(o){if(o.dataset.open==='edit'){resumeEdit();return;}openWorking(o.dataset.open==='ppm'?'ppm':'job');return;}obClick(e);});
async function workingDelete(k){let d=null;try{d=JSON.parse(localStorage.getItem(k==='ppm'?PPMKEY:KEY)||'null');}catch(e){}
const sid=d&&d.subId;const inOb=(obItems||[]).some(i=>i&&(i.kind==='ppm')===(k==='ppm')&&sid&&i.subId===sid);
const what=k==='ppm'?'this PPM sheet':'this job report';
const msg='Delete '+what+' from this phone? Everything typed and its photos on this phone go, and it can’t be brought back. Reports already sent to the office are not touched.'+(inOb?' A copy of it is waiting to send in the outbox – that copy stays and will still send.':'')+(typeof asS!=='undefined'&&asS&&asS.on&&d&&d.fields&&d.fields.bundle&&asS.bundle===d.fields.bundle?' It is also on today’s job board – those jobs will be empty after this.':'');
if(!await ask(msg,'Delete','Keep'))return;
if(k==='ppm'){clearPpmDraft();try{loadPpmDraft();}catch(e){}}
else{clearDraft();videos=[];try{loadDraft();renderVideos();}catch(e){}}
toast((k==='ppm'?'PPM sheet':'Job report')+' deleted from this phone');renderHome();}
$('homeSend').addEventListener('click',e=>$('obSend').click());
$('homeToday').addEventListener('click',e=>{if(e.target.closest('[data-retry-reports]')){refresh();return;}const r=e.target.closest('.hrow');if(r)openReport(r.dataset.id);});
$('homeAll').addEventListener('click',()=>{setMode('list');refresh();});
$('tabHome').addEventListener('click',async()=>{if(mode==='admin'||mode==='adminlock'){closeAdmin();return;}if(mode==='settings'&&sDirty&&!await ask('You haven\'t saved your changes to the lists. Leave without saving?','Leave','Stay'))return;
if(mode==='edit'){editSave(true);toast('Your changes are kept on this phone – carry on from Home');}
if(selecting)endSelect();if(mode==='new'&&kind==='job')keepCaps();viewing=null;setMode('home');refresh();});
let navHist=[],navBacking=false,navBackAt=0;
function navTrack(from,fromKind,to){if(navBacking||Date.now()-navBackAt<1200)return;if(from==='view'&&to==='view')return;
if(to==='home'){navHist=[];return;}if(!from||from===to&&from!=='view')return;
if(from==='home'||from==='adminlock'){navHist=[];return;}
const e={m:from,k:fromKind,id:from==='view'?viewing:null};const t=navHist[navHist.length-1];if(t&&t.m===e.m&&t.k===e.k&&t.id===e.id)return;navHist.push(e);if(navHist.length>20)navHist.shift();}
async function navLeaveOk(){if(mode==='settings'&&sDirty&&!await ask('You haven\'t saved your changes to the lists. Leave without saving?','Leave','Stay'))return false;
if(mode==='edit'){editSave(true);toast('Your changes are kept on this phone');}if(selecting)endSelect();if(mode==='new'&&kind==='job')keepCaps();return true;}
async function navBack(){
if(typeof sugFrom!=='undefined'&&sugFrom&&(mode==='view'||mode==='edit'||(mode==='kbpeek'&&dbStack.length>1&&(dbStack[dbStack.length-1]||[])[0]!=='aisug'))){const f=sugFrom;if(f.h){try{history.back();return;}catch(e){}}await sugReturnTo();return;}
if(mode==='kbpeek'&&typeof dbStack!=='undefined'&&dbStack.length>1){dbBack();return;}
if(mode==='kbpeek'&&typeof dbFromReport!=='undefined'&&dbFromReport){backToReport();return;}
if(mode==='admin'||mode==='adminlock'){closeAdmin();return;}
let t=navHist.pop();while(t&&t.m===mode&&t.m!=='view')t=navHist.pop();
if(!t){$('tabHome').click();return;}
if(!await navLeaveOk()){navHist.push(t);return;}
navBacking=true;navBackAt=Date.now();try{
if(t.m==='list'){viewing=null;setMode('list');refresh();}
else if(t.m==='kbpeek'){viewing=null;setMode('kbpeek');}
else if(t.m==='settings'){openSettings();}
else if(t.m==='new'){openWorking(t.k==='ppm'?'ppm':'job');}
else if(t.m==='view'&&t.id&&netOnline()){openReport(t.id);}
else{navBacking=false;navHist=[];viewing=null;setMode('home');refresh();}
}finally{navBacking=false;}}
if($('tabBack'))$('tabBack').addEventListener('click',()=>{navBack();});
let sWork=[],sCli=[],sDirty=false;
function setDirty(d){sDirty=d;$('setSave').disabled=!d;$('setSave').textContent=d?'Save changes':'Saved';}
function openSettings(){try{admPaint();}catch(e){}if(selecting)endSelect();viewing=null;sWork=workers.slice();sCli=clients.map(c=>[c[0],c[1].slice()]);
$('setAdminRow').hidden=true;$('setAdminPin').value='';$('setMsg').textContent=HAS_GS?'':'Lists can only be changed with signal.';
renderSettings();setDirty(false);setMode('settings');}
const tagHtml=(t,a)=>`<span class="tag">${esc(t)}<button type="button" ${a} aria-label="Remove ${esc(t)}">×</button></span>`;
function renderSettings(){
$('setTeam').innerHTML=sWork.map((n,i)=>tagHtml(n,`data-rmname="${i}"`)).join('')||'<p class="shint">No names yet.</p>';
$('setClients').innerHTML=sCli.map((c,i)=>`<div class="cli" data-c="${i}"><div class="clihead"><b>${esc(c[0])}</b><button type="button" data-rmcli="${i}">Remove client</button></div>
      <div class="taglist">${c[1].map((s,k)=>tagHtml(s,`data-rmsite="${k}"`)).join('')||'<span class="shint">No sites yet</span>'}</div>
      <div class="addrow"><input type="text" class="newsite" placeholder="Add a site" autocapitalize="words" enterkeyhint="done"><button type="button" data-addsite="${i}">Add</button></div></div>`).join('');}
const twoTap=b=>{if(b.classList.contains('sure'))return true;b.classList.add('sure');const t=b.textContent;b.textContent=b.textContent==='×'?'✓':'Tap to confirm';setTimeout(()=>{b.classList.remove('sure');b.textContent=t;},2500);return false;};
function addName(){const v=$('newName').value.replace(/\s+/g,' ').trim();if(!v)return;
if(sWork.some(n=>n.toLowerCase()===v.toLowerCase())){toast(v+' is already on the list');return;}sWork.push(v);$('newName').value='';renderSettings();setDirty(true);}
function addClient(){const v=$('newClient').value.replace(/\s+/g,' ').trim();if(!v)return;
if(sCli.some(c=>c[0].toLowerCase()===v.toLowerCase())){toast(v+' is already on the list');return;}sCli.push([v,[]]);$('newClient').value='';renderSettings();setDirty(true);
const ins=$('setClients').querySelectorAll('.newsite');if(ins.length)scrollToEl(ins[ins.length-1]);}
function addSite(i,inp){const v=inp.value.replace(/\s+/g,' ').replace(/,/g,' ').trim();if(!v)return;
if(sCli[i][1].some(s=>s.toLowerCase()===v.toLowerCase())){toast(v+' is already there');return;}sCli[i][1].push(v);renderSettings();setDirty(true);
const again=$('setClients').querySelector(`.cli[data-c="${i}"] .newsite`);if(again)scrollToEl(again);}
$('addName').addEventListener('click',addName);$('addClient').addEventListener('click',addClient);
$('newName').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addName();}});
$('newClient').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addClient();}});
$('setView').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('newsite')){e.preventDefault();addSite(+e.target.closest('.cli').dataset.c,e.target);}});
$('setView').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
if(b.dataset.rmname!=null){if(!twoTap(b))return;sWork.splice(+b.dataset.rmname,1);renderSettings();setDirty(true);}
else if(b.dataset.rmsite!=null){const i=+b.closest('.cli').dataset.c;sCli[i][1].splice(+b.dataset.rmsite,1);renderSettings();setDirty(true);}
else if(b.dataset.rmcli!=null){if(!twoTap(b))return;sCli.splice(+b.dataset.rmcli,1);renderSettings();setDirty(true);}
else if(b.dataset.addsite!=null){addSite(+b.dataset.addsite,b.previousElementSibling);}});
$('setSave').addEventListener('click',async()=>{if(!sDirty)return;
if($('newName').value.trim())addName();if($('newClient').value.trim())addClient();
if(!sWork.length){toast('Keep at least one name on the list');return;}
const b=$('setSave');b.disabled=true;b.textContent='Saving…';const ap=$('setAdminPin').value.trim()||adminTok();
try{const w=await gs('saveWorkers',sWork,ap);const cl=await gs('saveClients',sCli,ap);
workers=w;clients=cl;try{localStorage.setItem(WKEY,JSON.stringify(w));localStorage.setItem(sk('mayday-clients'),JSON.stringify(cl));}catch(e){}
applyExtras(collect());ppmExtras(collectP());renderChips(form);renderChips(pform);
sWork=w.slice();sCli=cl.map(c=>[c[0],c[1].slice()]);renderSettings();setDirty(false);$('setAdminRow').hidden=true;
toast('Saved – everyone gets the new lists next time they open the app');}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');b.disabled=false;b.textContent='Save changes';
if(/ADMIN_PIN_REQUIRED/.test(m)){$('setAdminRow').hidden=false;scrollToEl($('setAdminPin'));toast('Enter the admin password, then press Save');}
else toast(isNet(m)?'No signal – could not save the lists. Try again when you have signal.':m);}});
$('tabSet').addEventListener('click',openSettings);
if($('tabKb')){
$('tabKb').hidden=false;
$('tabKb').addEventListener('click',()=>{dbStack=[['home']];dbForm=null;dbQ='';dbOnlyOpen=false;setMode('kbpeek');});
}
const DB_TYPES=[
{k:'problem',ic:'⚠️',t:'Problem',ph:'e.g. Belt edge fraying'},
{k:'note',ic:'📝',t:'Note',ph:'e.g. Checked after clean-down'},
{k:'part',ic:'🔩',t:'Part fitted',ph:'e.g. New bearing, non-drive side'},
{k:'setting',ic:'⚙️',t:'Setting',ph:'e.g. Belt tension adjusted'},
{k:'tip',ic:'💡',t:'Tip',ph:'e.g. Take the long ratchet'},
{k:'photo',ic:'📷',t:'Photos',ph:'e.g. Drive end, before clean'},
{k:'file',ic:'📄',t:'File / PDF',ph:'e.g. Belt drawing'},
{k:'detail',ic:'🛠',t:'Detail',ph:''}];
const DB_TYPE=k=>DB_TYPES.find(x=>x.k===k)||{k:'report',ic:'📋',t:'Report'};
const DB_SEV={watch:['Watch it','warn'],soon:['Fix soon','soon'],urgent:['Urgent','bad'],fixed:['Fixed now','ok']};
const DB_READ=[['Motor current','A'],['Motor temp','°C'],['Gearbox temp','°C'],['Bearing temp','°C'],['Vibration','mm/s'],['Pressure','bar'],['Speed','rpm'],['Belt tension',''],['Oil level',''],['Other','']];
const DB_DETAILS=['Description','Process stage','Make','Model','Serial no.','Year fitted','Motor','Gearbox','Belt / chain','Bearings','Seals','Lubricant','Isolation point','Guarding / access','Supplier','Manual / drawing ref'];
const DB_IDENT=[['name','Asset name'],['tags','M-number (e.g. M4106)'],['equipNo','Equipment no.'],['funcLoc','Functional location'],['line','Line'],['area','Area'],['aliases','Also called']];
let dbF={client:'',site:'',line:''},dbFOpen=false,dbOnlyOpen=false,dbSite='',dbData=null,dbStack=[],dbM=null,dbTab='log',dbFilter='all',dbQ='',dbList='machines',dbQueue=[],dbBusy=false,dbForm=null,dbFlushing=false;
const dbImg={};
const DBQ='db-queue';
const dbBy=()=>{try{return localStorage.getItem(sk('mayday-db-by'))||'';}catch(e){return'';}};
const dbSetBy=v=>{try{localStorage.setItem(sk('mayday-db-by'),v);}catch(e){}};
const dbNorm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const dbToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const dbQid=()=>'q'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
function dbDate(d){const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return String(d||'');const M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const y=+m[1],now=new Date().getFullYear();return(+m[3])+' '+M[+m[2]-1]+(y!==now?' '+y:'');}
function dbClientOf(site){const c=(clients||[]).find(x=>(x[1]||[]).some(s=>s.toLowerCase()===String(site||'').toLowerCase()));return c?c[0]:'';}
function dbSites(){const out=[];(clients||[]).forEach(c=>{(c[1]||[]).forEach(s=>{if(s&&out.indexOf(s)<0)out.push(s);});});return out;}
function dbRoot(){return $('dbRoot');}
const LEY_AREAS=['Fryer','Cutting','Peeling','Packing','Seasoning','Optisort','Sizing','Direct feed'];
const LEY_LINES=['Line 1','Line 2','Line 3'];
const LEY_INTAKE='Intake (shared by Lines 1–3)';
function isLey(site){const s=String(site||'').toLowerCase().replace(/[^a-z]/g,'');return s.indexOf('leycroft')>=0||s.indexOf('laycroft')>=0;}
function leyArea(a){const s=String(a||'').toLowerCase().replace(/\barea\b/g,' ').replace(/[^a-z]+/g,' ').trim();if(!s)return'';
if(/\bintake|\breception\b|goods in/.test(s))return'Intake';if(/optisort|opti sort/.test(s))return'Optisort';if(/\bfryer|\bfrying/.test(s))return'Fryer';
if(/\bcut|\bslic/.test(s))return'Cutting';if(/\bpeel/.test(s))return'Peeling';if(/\bpack|\bbagg|\bweigher/.test(s))return'Packing';if(/\bseason/.test(s))return'Seasoning';
if(/\bsiz|\bgrad/.test(s))return'Sizing';if(/direct ?feed/.test(s))return'Direct feed';return'';}
let dbIntakeLine='';
function tipTopicOf(t){return String((t&&t.topic)||'').trim()||'General';}
function tipGroups(tips){const g={},order=[];(tips||[]).forEach(t=>{const k=tipTopicOf(t);const kk=k.toLowerCase();if(!g[kk]){g[kk]={name:k,list:[]};order.push(kk);}g[kk].list.push(t);});
return order.map(k=>g[k]).sort((a,b)=>(a.name==='General')-(b.name==='General')||b.list.length-a.list.length||a.name.localeCompare(b.name));}
function tipGroupsHtml(tips,rowFn,cls){const gs=tipGroups(tips);if(!gs.length)return'';const one=gs.length===1;
return gs.map(g=>`<details class="tipgrp ${cls||''}"${one?' open':''}><summary><span class="tgn">💡 ${esc(g.name)}</span><span class="tgc">${g.list.length} tip${g.list.length===1?'':'s'}</span></summary><div class="tgl">${g.list.map(rowFn).join('')}</div></details>`).join('');}
function tipTopicChoices(){const s=new Set();try{((dbM&&dbM.plans)||[]).forEach(p=>{const n=aoPlanName(p);if(n&&n!=='Planned job')s.add(n);});((dbM&&dbM.tips)||[]).forEach(t=>{const k=String(t.topic||'').trim();if(k)s.add(k);});}catch(e){}return[...s].slice(0,8);}
function dbMach(id){return(dbData&&dbData.machines||[]).find(m=>m.id===id)||(dbM&&dbM.machine&&dbM.machine.id===id?dbM.machine:null);}
function dbMName(m){return(m&&(m.name||m.tags))||'Asset';}
async function dbSaveCache(k,v){try{await IDB.set(k,v);}catch(e){}}
const DB_NUMS={nLog:1,nJobs:1,n:1,times:1,_row:1};
function dbClean(d,depth){depth=depth||0;if(d==null||depth>6)return d;if(Array.isArray(d))return d.map(x=>dbClean(x,depth+1));
if(typeof d==='object'){const o={};Object.keys(d).forEach(k=>{const v=d[k];o[k]=typeof v==='number'&&!DB_NUMS[k]?String(v):dbClean(v,depth+1);});return o;}
return d;}
async function gsDb(fn,...a){return dbClean(await gs(fn,...a));}
async function dbLoadCache(k){const r=await dbLoadCache0(k);return/^db-/.test(String(k))?dbClean(r):r;}
async function dbLoadCache0(k){try{return await IDB.get(k);}catch(e){return null;}}
let dbQLoaded=false;
async function dbLoadQueue(){if(dbQLoaded)return dbQueue;const q=await dbLoadCache(DBQ);if(!dbQLoaded){dbQueue=(Array.isArray(q)?q:[]).concat(dbQueue);dbQLoaded=true;}return dbQueue;}
async function dbSaveQueue(){await dbSaveCache(DBQ,dbQueue);}
async function dbEnqueue(item){item.qid=item.qid||dbQid();item.at=Date.now();item.up=item.up||{};await dbLoadQueue();dbQueue.push(item);await dbSaveQueue();dbFlush();return item;}
async function dbFlush(){
if(dbFlushing||!HAS_GS||!PIN)return;await dbLoadQueue();if(!dbQueue.length){dbPaintQueue();return;}if(!netOnline()){dbPaintQueue();return;}
dbFlushing=true;let sent=0;const tried={};
try{
for(;;){
const it=dbQueue.find(x=>!tried[x.qid]&&!x.err);if(!it)break;tried[it.qid]=1;
try{
const photos=it.photos||[],files=it.files||[];
for(let i=0;i<photos.length;i++){if(!it.up['p'+i]){it.up['p'+i]=await gs('uploadPhoto',photos[i]);await dbSaveQueue();}}
for(let i=0;i<files.length;i++){if(!it.up['f'+i]){it.up['f'+i]=await gs('kbUploadFile',files[i].name,files[i].data);await dbSaveQueue();}}
const up=[].concat(photos.map((_,i)=>({tmp:'tmp:'+it.up['p'+i],kind:'photo'})),files.map((f,i)=>({tmp:'tmp:'+it.up['f'+i],kind:'file',name:f.name})));
if(it.op==='log'){await gs('kbAddLog',Object.assign({},it.entry,{qid:it.qid,files:up}));}
else if(it.op==='save'){const ch=Object.assign({},it.changes);if(up.length)ch.photo=up[0].tmp;await gs('kbSaveMachine',it.machineId,ch,it.by||'');}
dbQueue=dbQueue.filter(x=>x.qid!==it.qid);await dbSaveQueue();sent++;
if(dbM&&dbM.machine&&dbM.machine.id===it.machineId)dbM.stale=true;
}catch(e){
const m=errMsg(e);it.tries=(it.tries||0)+1;
if(isNet(m)||/NetworkError|timed out|unavailable|Slow/i.test(m)){await dbSaveQueue();break;}
it.err=m.replace(/^Error:\s*/,'');await dbSaveQueue();
}
}
}finally{dbFlushing=false;}
if(netOnline()&&dbQueue.some(x=>!x.err&&!tried[x.qid]))setTimeout(dbFlush,300);
if(sent){toast('✅ Sent '+sent+' job-database '+(sent===1?'entry':'entries'));
const top=dbStack[dbStack.length-1];
if(mode==='kbpeek'&&top&&top[0]==='machine')dbOpenMachine(top[1],true);else if(mode==='kbpeek'&&top&&top[0]==='home')dbLoadSite(true);}
else dbPaintQueue();}
function dbPaintQueue(){const el=$('dbQueueBar');if(!el)return;const n=dbQueue.length,bad=dbQueue.filter(x=>x.err).length;
el.hidden=!n;if(!n)return;
el.innerHTML=`<span>📱 ${n} ${n===1?'entry':'entries'} waiting to send${bad?` · <b>${bad} need${bad===1?'s':''} a look</b>`:''}</span><button type="button" data-db="flush">Send now</button>`;}
function dbGo(scr){dbStack.push(scr);dbRender();window.scrollTo(0,0);}
function dbBack(){dbStack.pop();if(!dbStack.length)dbStack=[['home']];dbRender();window.scrollTo(0,0);}
var dbAnimKey='';
function dbRender(){try{dbRender0();}catch(e){dbShowErr(e);}}
function dbShowErr(e){const r=dbRoot();if(!r)return;const msg=String(e&&e.message||e).slice(0,160);
r.insertAdjacentHTML('afterbegin',`<div class="dberr"><b>Something went wrong showing this screen</b><span>Please send Josh a screenshot of this box:</span><code>${esc(msg)}</code><button type="button" class="dbbtn" onclick="location.reload()">Try again</button></div>`);}
function dbSafe(f){return function(...a){try{return f.apply(this,a);}catch(e){console.error(e);dbShowErr(e);}};}
dbPaintHome=dbSafe(dbPaintHome);dbPaintMachine=dbSafe(dbPaintMachine);dbPaintSug=dbSafe(dbPaintSug);
function dbRender0(){const top=dbStack[dbStack.length-1]||['home'];
{const k=top.join('|');const r=dbRoot();if(r&&k!==dbAnimKey){dbAnimKey=k;r.classList.add('anim');clearTimeout(dbRender.t);dbRender.t=setTimeout(()=>r.classList.remove('anim'),700);}}
if(top[0]==='home')dbPaintHome();else if(top[0]==='machine')dbPaintMachine();else if(top[0]==='add')dbPaintAdd();else if(top[0]==='edit')dbPaintEdit();else if(top[0]==='newm')dbPaintNewM();else if(top[0]==='merge')dbPaintMerge();else if(top[0]==='problems')dbPaintProblems();else if(top[0]==='dupes')dbPaintDupes();else if(top[0]==='aisug')dbPaintSug();else if(top[0]==='amgr')amPaint();dbPaintQueue();}
async function kbRenderPeek(){
if(!dbStack.length)dbStack=[['home']];
await dbLoadQueue();
try{const f=JSON.parse(localStorage.getItem(sk('mayday-db-filter'))||'null');if(f&&typeof f==='object')dbF={client:f.client||'',site:f.site||'',line:f.line||''};}catch(e){}
dbSite=dbF.site;
const top=dbStack[dbStack.length-1];
if(top[0]==='machine')dbOpenMachine(top[1]);else dbLoadSite();
dbFlush();}
async function dbLoadSite(quiet){
const site='';if(!quiet){dbData=await dbLoadCache('db-site-*all');dbPaintHome(!dbData);}
if(!HAS_GS||!PIN){dbPaintHome(false,'Needs the team PIN and a connection.');return;}
if(!netOnline()){dbPaintHome(false,dbData?'No signal – showing what was on this phone last time.':'No signal – open this once with signal to keep a copy on the phone.');return;}
try{const d=await gsDb('kbSite2','');dbData=d;dbSaveCache('db-site-*all',d);dbPaintHome();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');
dbPaintHome(false,/kbSite2|Unknown request|needs updating/i.test(m)?'The Google side needs the new job-database code. Paste the new Code.gs and deploy a new version.':(isNet(m)?'No signal – showing what was on this phone last time.':m));}}
function dbSaveF(){dbSite=dbF.site;try{localStorage.setItem(sk('mayday-db-filter'),JSON.stringify(dbF));}catch(e){}}
const dbSameSite=(a,b)=>dbNorm(a)===dbNorm(b);
function dbClientOfAny(site){return dbClientOf(site)||(()=>{const c=(clients||[]).find(x=>(x[1]||[]).some(s=>dbSameSite(s,site)));return c?c[0]:'';})();}
function dbInF(site,line){if(dbF.site&&!dbSameSite(site,dbF.site))return false;
if(!dbF.site&&dbF.client){const cc=dbClientOfAny(site);if(cc?dbNorm(cc)!==dbNorm(dbF.client):true)return false;}
if(dbF.line&&dbNorm(line)!==dbNorm(dbF.line))return false;return true;}
function dbFSites(d){const out=[];const add=s=>{s=String(s||'').trim();if(s&&!out.some(x=>dbSameSite(x,s)))out.push(s);};
if(dbF.client){(((clients||[]).find(x=>x[0]===dbF.client)||[])[1]||[]).forEach(add);(d.machines||[]).forEach(m=>{if(dbNorm(dbClientOfAny(m.site))===dbNorm(dbF.client))add(m.site);});}
else{dbSites().forEach(add);(d.machines||[]).forEach(m=>add(m.site));}
return out;}
function dbFLabel(){return[dbF.client&&!dbF.site?dbF.client:'',dbF.site,dbF.line].filter(Boolean).join(' · ');}
function dbFilterPanel(d){const cl=(clients||[]);const sites=dbFSites(d);
const lines=[...new Set((d.machines||[]).filter(m=>dbInF(m.site,'')).map(m=>m.line).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
return`<div class="dbcard dbfp">
      <div class="dblbl">Client</div><div class="dbchips small"><button type="button" data-db="fset" data-k="client" data-v="" class="${!dbF.client?'on':''}">All</button>${cl.map(c=>`<button type="button" data-db="fset" data-k="client" data-v="${esc(c[0])}" class="${dbF.client===c[0]?'on':''}">${esc(c[0])}</button>`).join('')}</div>
      <div class="dblbl">Site</div><div class="dbchips small"><button type="button" data-db="fset" data-k="site" data-v="" class="${!dbF.site?'on':''}">All</button>${sites.map(x=>`<button type="button" data-db="fset" data-k="site" data-v="${esc(x)}" class="${dbF.site&&dbSameSite(dbF.site,x)?'on':''}">${esc(x)}</button>`).join('')}</div>
      <div class="dblbl">Line</div><div class="dbchips small"><button type="button" data-db="fset" data-k="line" data-v="" class="${!dbF.line?'on':''}">All</button>${lines.map(x=>`<button type="button" data-db="fset" data-k="line" data-v="${esc(x)}" class="${dbF.line===x?'on':''}">${esc(x)}</button>`).join('')||'<span class="dbmuted">No lines yet</span>'}</div>
      <div class="dbpair"><button type="button" class="dbbtn ghost" data-db="fclear">Clear filter</button><button type="button" class="dbbtn primary small2" data-db="fdone">Show ${(()=>{const n=(d.machines||[]).filter(m=>dbInF(m.site,m.line)).length;return n+' asset'+(n===1?'':'s');})()}</button></div></div>`;}
function dbMatch(m,q){if(!q)return true;const hay=dbNorm([m.name,m.tags,m.aliases,m.equipNo,m.funcLoc,m.line,m.area,m.type].join(' '));return q.split(/\s+/).filter(Boolean).every(w=>hay.indexOf(dbNorm(w))>=0);}
function dbPartMatch(p,q){const hay=dbNorm([p.material,p.desc,p.bin,p.plantStore].join(' '));return q.split(/\s+/).filter(Boolean).every(w=>hay.indexOf(dbNorm(w))>=0);}
function dbResChip(m){const r=String(m.lastResult||'');if(!r)return'';const cls=/no access|not done|further|issue found|temporary/i.test(r)?'warn':/ok|fixed|complete/i.test(r)?'ok':'';
return`<span class="dbchip ${cls}">${esc(r.length>28?r.slice(0,26)+'…':r)}${m.lastResultDate?' · '+esc(dbDate(m.lastResultDate)):''}</span>`;}
function dbStatus(m){const r=String(m.lastResult||'');
if(!r)return'none';return/no access|not done|further|issue found|temporary/i.test(r)?'warn':'ok';}
function dbIsOpen(m){return!!m.openProblem||dbStatus(m)==='warn';}
function dbAge(d){const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return'';const days=Math.floor((Date.now()-new Date(+m[1],+m[2]-1,+m[3]).getTime())/864e5);
return days<=0?'today':days===1?'yesterday':days<14?days+' days':days<60?Math.floor(days/7)+' weeks':Math.floor(days/30)+' months';}
function dbProblems(){const d0=dbData||{machines:[]};
return(d0.machines||[]).filter(m=>dbInF(m.site,m.line)&&dbIsOpen(m)).map(m=>{const p=m.openProblem;
return{m:m,what:p?p.title:(m.lastResult||'Needs more work'),date:p?p.date:(m.lastResultDate||''),urgent:!!(p&&p.severity==='urgent'),kind:p?'Problem logged':'Last report'};})
.sort((a,b)=>(b.urgent-a.urgent)||String(b.date).localeCompare(String(a.date)));}
function dbProblemsText(list){const fl=dbFLabel()||'All sites';const by={};list.forEach(x=>{const k=(x.m.site||'No site')+(x.m.line?' · '+x.m.line:'');(by[k]=by[k]||[]).push(x);});
return'Open problems – '+fl+' ('+dbDate(todayISO())+')\n'+Object.keys(by).sort().map(k=>'\n'+k+'\n'+by[k].map(x=>'• '+dbMName(x.m)+' – '+x.what+(x.urgent?' (URGENT)':'')+(x.date?' – '+dbAge(x.date):'')).join('\n')).join('\n');}
function dbPaintProblems(){const el=dbRoot();el.dataset.scr='problems';const list=dbProblems();
const wk=x=>{const m=String(x.date||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m&&(Date.now()-new Date(+m[1],+m[2]-1,+m[3]).getTime())<7*864e5;};
const by={};list.forEach(x=>{const k=x.m.site||'No site';(by[k]=by[k]||[]).push(x);});const sites=Object.keys(by).sort();
const nNew=list.filter(wk).length;
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="back">‹ ${esc(dbFLabel()||'All assets')}</button><b>Open problems</b><button type="button" class="ihelp" data-help="d:problems" aria-label="What is this?">i</button></div>
      <div class="dbhead"><h1>${list.length} open</h1><div class="dbsubh">${esc(dbFLabel()||'Every site')}${nNew?' · '+nNew+' new this week':''}</div></div>
      ${list.length?`<button type="button" class="dbbtn ghost" data-db="pshare">Share this list</button>`:''}
      ${list.length?sites.map(s=>`<div class="dbline"><h3>${esc(s)} <span>${by[s].length}</span></h3>${by[s].map(x=>`<button type="button" class="dbprob ${x.urgent?'urgent':''}" data-db="open" data-id="${esc(x.m.id)}">
        <span class="dbpt"><b>${esc(dbMName(x.m))}</b><small>${esc([x.m.line,x.m.area].filter(Boolean).join(' · '))}</small></span>
        <span class="dbpw">${x.urgent?'<span class="dbpill bad">Urgent</span> ':''}${wk(x)?'<span class="dbpill new">New this week</span> ':''}${esc(x.what)}</span>
        <span class="dbpa">${esc(x.kind)}${x.date?' · '+esc(dbDate(x.date))+' ('+esc(dbAge(x.date))+')':''}</span></button>`).join('')}</div>`).join('')
      :`<p class="dbempty">Nothing open${dbFLabel()?' for '+esc(dbFLabel()):''}. 👍</p>`}`;}
var dbIns={},dbHowAll=false;
const AO_ICON={
conv:'<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="20" width="40" height="10" rx="5" fill="#3a414b"/><circle cx="9" cy="25" r="3" fill="#9aa3ae"/><circle cx="39" cy="25" r="3" fill="#9aa3ae"/><rect x="12" y="13" width="9" height="7" rx="1.5" fill="#f5a524"/><rect x="24" y="11" width="9" height="9" rx="1.5" fill="#e08a00"/><path d="M10 30v12M38 30v12M7 42h34" stroke="#6b7480" stroke-width="2.5" stroke-linecap="round"/></svg>',
fryer:'<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="18" width="38" height="18" rx="4" fill="#3a414b"/><path d="M10 18c2-6 6-6 8 0M20 18c2-6 6-6 8 0M30 18c2-6 6-6 8 0" fill="none" stroke="#f5a524" stroke-width="2.5" stroke-linecap="round"/><path d="M9 36v7M39 36v7" stroke="#6b7480" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="27" r="4" fill="#c8102e"/></svg>',
pump:'<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><circle cx="19" cy="25" r="12" fill="#3a414b"/><circle cx="19" cy="25" r="5" fill="#8fb4ff"/><rect x="29" y="19" width="15" height="12" rx="2" fill="#6b7480"/><path d="M3 25h4M19 9v4" stroke="#f5a524" stroke-width="3" stroke-linecap="round"/><rect x="7" y="38" width="26" height="5" rx="2" fill="#9aa3ae"/></svg>',
pack:'<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="8" width="36" height="30" rx="4" fill="#3a414b"/><rect x="11" y="13" width="26" height="12" rx="2" fill="#8fb4ff"/><path d="M17 31h14" stroke="#f5a524" stroke-width="3" stroke-linecap="round"/><path d="M12 38v5M36 38v5" stroke="#6b7480" stroke-width="3" stroke-linecap="round"/><path d="m19 19 4 3 6-5" fill="none" stroke="#2a4c8f" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
gear:'<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 6l3 5 6-2 1 6 6 1-2 6 5 3-5 3 2 6-6 1-1 6-6-2-3 5-3-5-6 2-1-6-6-1 2-6-5-3 5-3-2-6 6-1 1-6 6 2z" fill="#3a414b"/><circle cx="24" cy="24" r="7" fill="#f5a524"/><circle cx="24" cy="24" r="3" fill="#3a414b"/></svg>'};
function aoKind(m){const s=String([m.name,m.type,m.area].join(' ')).toLowerCase();
return/pump|fan|blower|compress|gearbox/.test(s)?'pump':/conv|belt|elevat|auger|vibrat|outfeed|infeed|spoiler/.test(s)?'conv':/fryer|oil|heat|seasoning|drum|oven/.test(s)?'fryer':/motor/.test(s)?'pump':/pack|bag|seal|weigh|case|wrap|label|palleti/.test(s)?'pack':'gear';}
function aoDesc(m){const d=(m&&m.details)||{};return String(d.Description||[d.Make,d.Model].filter(Boolean).join(' ')||m.type||'').trim();}
function aoTag(m){return String(m.tags||'').split(/[,|]/).map(x=>x.trim()).filter(Boolean)[0]||'';}
function dbDueTag(m){try{const ds=((dbData&&dbData.plans)||[]).filter(p=>String(p.machineId)===String(m.id)).map(aoDue).filter(Boolean).sort((a,b)=>a.days-b.days);const d=ds[0];if(!d||d.days>14)return'';
return d.days<0?` <b class="aoduetag late">· overdue</b>`:` <b class="aoduetag soon">· due ${d.days===0?'today':'in '+d.days+'d'}</b>`;}catch(e){return'';}}
function dbMachCard(m){const pend=dbQueue.filter(x=>x.machineId===m.id).length;const tag=aoTag(m);const desc=aoDesc(m);
return`<button type="button" class="dbm aocard" data-db="open" data-id="${esc(m.id)}">
      <span class="aothumb${m.photo?' has':''}">${m.photo?`<img alt="" data-fid="${esc(m.photo)}">`:AO_ICON[aoKind(m)]}</span>
      <span class="aotxt"><b>${esc(dbMName(m))}</b>${tag&&dbMName(m).indexOf(tag)<0?`<span class="aotag">${esc(tag)}</span>`:''}<span class="aodesc">${esc(desc||m.area||'')}${dbDueTag(m)}${pend?' <b>· '+pend+' waiting to send</b>':''}</span></span>
      <span class="dbgo">›</span></button>`;}
function aoDate(d){const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?new Date(Number(m[1]),Number(m[2])-1,Number(m[3])):null;}
function aoDue(p){const f=Number(p.freqDays)||0;const last=aoDate(p.lastDone);if(!f||!last)return null;const next=new Date(last.getTime()+f*864e5);const t=new Date();t.setHours(0,0,0,0);
const days=Math.round((next-t)/864e5);return{p,f,last,next,days};}
function aoPlanName(p){const f=Number(p.freqDays)||0;const t=String(p.title||'').trim();return f?(f+'-day PM'):(t.length>40?t.slice(0,38)+'…':t||'Planned job');}
function aoTicketItems(plans){const L=plans.filter(p=>p.maintItem||(p.parts||[]).length||(p.history||[]).length);if(!L.length)return'';const many=L.length>1;
return`<div class="aodue quiet aotk"><div class="aoph"><b>FROM THE JOB TICKETS</b><span>${L.length} maintenance item${L.length===1?'':'s'}</span></div>${L.slice(0,8).map(p=>{const d=aoDue(p);
const st=d?(d.days<0?`<em class="aotkb late">Overdue ${-d.days}d</em>`:d.days<=14?`<em class="aotkb soon">Due in ${d.days}d</em>`:`<em class="aotkb">Due ${esc(aoNice(d.next))}</em>`):'';
const steps=(p.steps||[]),parts=(p.parts||[]),hist=(p.history||[]);
return`<div class="aotki"><div class="aotkh"><b>${esc(String(p.title||aoPlanName(p)).slice(0,80))}</b>${st}</div>
<small>${esc([p.maintItem&&('Maint. item '+p.maintItem),p.freqDays&&('every '+p.freqDays+' days'),p.lastDone&&('last done '+dbDate(p.lastDone)),d&&('next due '+aoNice(d.next)),p.lastWO&&('WO '+p.lastWO)].filter(Boolean).join(' · '))}</small>
${steps.length&&many?`<details><summary>📋 What to do (${steps.length} step${steps.length===1?'':'s'})</summary><ol>${steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></details>`:''}
${parts.length?`<details><summary>🔩 Parts on the ticket (${parts.length})</summary><ul>${parts.map(x=>`<li>${esc([x.material,x.desc,(x.plantStore||x.bin)&&('bin '+[x.plantStore,x.bin].filter(Boolean).join(' ')),x.qty&&('qty '+x.qty+(x.unit?' '+x.unit:''))].filter(Boolean).join(' · '))}</li>`).join('')}</ul></details>`:''}
${hist.length>1?`<details><summary>🕘 Ticket history (${hist.length})</summary><ul>${hist.map(x=>`<li>${esc([x.date&&dbDate(x.date),x.wo&&('WO '+x.wo),x.freqDays&&('every '+x.freqDays+'d'),x.freqWas&&('was '+x.freqWas+'d'),x.by].filter(Boolean).join(' · '))}</li>`).join('')}</ul></details>`:''}</div>`;}).join('')}</div>`;}
function aoNice(d){return d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});}
function aoKey(s){return String(s||'').toLowerCase().replace(/[^a-z ]+/g,' ').replace(/\b(the|a|an|on|of|and|to|was|is|found|job report|ppm inspection|work done|root cause|issues)\b/g,' ').replace(/\s+/g,' ').trim().split(' ').slice(0,4).join(' ');}
function aoFallback(dm){const log=dm.log||[];const prob={},jobs={};
log.forEach(e=>{if(e.type==='problem'){const k=aoKey(e.title||e.text);if(k)(prob[k]=prob[k]||{what:e.title||e.text,times:0}).times++;}
if(e.type==='report'){const t=String(e.title||'').split('·').slice(1).join('·').trim();const k=aoKey(t);if(k)(jobs[k]=jobs[k]||{what:t,times:0}).times++;
String(e.text||'').split('\n').forEach(l=>{const m=l.match(/^(Found|Root cause \/ issues):\s*(.+)/i);if(m){const k2=aoKey(m[2]);if(k2)(prob[k2]=prob[k2]||{what:m[2],times:0}).times++;}});}});
const top=o=>Object.values(o).sort((a,b)=>b.times-a.times).slice(0,4).map(x=>Object.assign({},x,{what:x.what.length>48?x.what.slice(0,46)+'…':x.what}));
const J=top(jobs);return{problems:top(prob),jobs:J.some(x=>x.times>1)?J.filter(x=>x.times>1):[]};}
async function aoLoadIns(m){if(!m||dbIns[m.id]!==undefined||!aiOkNow('aiSummary')||!netOnline())return;dbIns[m.id]=null;
try{dbIns[m.id]=await gs('aiAssetInsight',m.id);}catch(e){dbIns[m.id]=false;}
const t=dbStack[dbStack.length-1];if(t&&t[0]==='machine'&&t[1]===m.id&&dbM&&dbM.machine&&dbM.machine.id===m.id)dbPaintMachine();}
function aoOverview(dm){const m=dm.machine,det=m.details||{},log=dm.log||[];const reps=log.filter(e=>e.type==='report');
const tags=String(m.tags||'').split(/[,|]/).map(x=>x.trim()).filter(Boolean);
const ins=dbIns[m.id]&&dbIns[m.id].problems?dbIns[m.id]:null;const fb=aoFallback(dm);const P=(ins&&ins.problems.length?ins.problems:fb.problems),J=(ins&&ins.jobs.length?ins.jobs:fb.jobs);
const sugg=ins&&ins.description&&!det.Description?ins.description:'';
const copy=(lab,v)=>v?`<button type="button" class="aoid" data-db="aocopy" data-v="${esc(v)}"><b>${lab}</b>${esc(v)}</button>`:'';
let h=`<div class="aoplate"><i></i><i></i><i></i><i></i><div class="aoph"><b>IDENTIFICATION</b><span>tap a number to copy</span></div>
${tags.length?`<div class="aobig"><button type="button" class="aom" data-db="aocopy" data-v="${esc(tags[0])}">${esc(tags[0])}</button><span>${det['Isolation point']?esc(det['Isolation point']):'Isolator / motor no.'}${tags.length>1?'<br>also '+esc(tags.slice(1,4).join(', ')):''}</span></div>`:`<div class="aobig"><span class="aonone">No M-number yet</span><button type="button" class="aolink" data-db="edit">Add it</button></div>`}
<div class="aoids">${copy('SAP EQUIPMENT',m.equipNo)}${copy('FUNC. LOCATION',m.funcLoc)}${m.area?`<span class="aoid aoarea"><b>AREA</b>${esc(m.area)}</span>`:''}${copy('MAKE',[det.Make,det.Model].filter(Boolean).join(' · '))}${copy('ALSO CALLED',m.aliases&&String(m.aliases).split(/\s*\|\s*/).slice(0,3).join(', '))}</div></div>`;
const dues=(dm.plans||[]).map(aoDue).filter(Boolean).sort((a,b)=>a.days-b.days);
if(dues.length){const d=dues[0];const over=d.days<0,soon=d.days<=14;const col=over?'#e23a52':soon?'#f5a524':'#2fb35c';const C=2*Math.PI*28;const frac=Math.min(1,Math.max(0.03,1-d.days/d.f));
const marks=[];dues.forEach((x,i)=>{for(let k=0;k<6;k++){const dd=x.days+k*x.f;if(dd>90)break;if(dd>=0)marks.push({pct:Math.min(96,dd/90*100),c:i===0?col:'#8fb4ff',dim:k>0});}});
h+=`<div class="aodue"><div class="aoph"><b>COMING UP</b><span>from Walkers' planned jobs</span></div>
<div class="aoduem"><svg width="74" height="74" viewBox="0 0 64 64" role="img" aria-label="${over?'Overdue':'Due in '+d.days+' days'}"><circle cx="32" cy="32" r="28" fill="none" stroke="#2b3037" stroke-width="7"/><circle class="aoring" cx="32" cy="32" r="28" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C-C*frac).toFixed(1)}" transform="rotate(-90 32 32)"/><text x="32" y="${over?36:34}" text-anchor="middle" font-size="${over?13:20}" font-weight="800" fill="#fff">${over?'LATE':Math.abs(d.days)}</text>${over?'':'<text x="32" y="46" text-anchor="middle" font-size="9" fill="#aab1ba">DAYS</text>'}</svg>
<span><b>${esc(aoPlanName(d.p))} · ${esc(aoNice(d.next))}</b><small>${over?'Overdue by '+(-d.days)+' day'+(d.days===-1?'':'s'):'Every '+d.f+' days'}${d.p.activityType?' · '+esc(d.p.activityType):''}</small><small>Last done ${esc(dbDate(d.p.lastDone))}${d.p.lastWO?' · WO '+esc(d.p.lastWO):''}</small></span></div>
<div class="aotl"><span class="aotl-l"></span><span class="aotl-now"></span>${marks.map(x=>`<span class="aotl-m" style="left:${x.pct}%;background:${x.c};opacity:${x.dim?.5:1}"></span>`).join('')}</div><div class="aotl-k"><span>Today</span><span>next 90 days</span></div>
${dues.slice(1,4).map(x=>`<div class="aodue2"><i style="background:${x.days<0?'#e23a52':'#8fb4ff'}"></i><b>${esc(aoPlanName(x.p))}</b><span>${x.days<0?'overdue':esc(aoNice(x.next))} · every ${x.f}d</span></div>`).join('')}</div>`;}
else if((dm.plans||[]).length)h+=`<div class="aodue quiet"><div class="aoph"><b>PLANNED JOBS</b></div>${(dm.plans||[]).slice(0,3).map(p=>`<div class="aodue2"><i></i><b>${esc(aoPlanName(p))}</b><span>${p.freqDays?'every '+esc(p.freqDays)+'d':''}</span></div>`).join('')}<small>Scan a ticket on this asset to work out when it's next due.</small></div>`;
h+=aoTicketItems(dm.plans||[]);
const nJ=reps.filter(e=>!/^PPM/i.test(e.title)).length,nI=reps.filter(e=>/^PPM/i.test(e.title)).length;
h+=`<div class="aostats"><span><b>${nJ}</b>job${nJ===1?'':'s'}</span><span><b>${nI}</b>inspection${nI===1?'':'s'}</span><span><b>${reps[0]?esc(dbDate(reps[0].date)):'–'}</b>last visit</span></div>`;
if(sugg)h+=`<div class="aosugg"><span><small>✨ Suggested description</small>${esc(sugg)}</span><button type="button" data-db="aodesc" data-v="${esc(sugg)}">Use this</button></div>`;
if(P.length){const mx=Math.max(...P.map(x=>x.times));h+=`<div class="aobox"><div class="aoph"><b>COMMON PROBLEMS</b>${ins?'<span>grouped by AI</span>':''}</div>${P.map((x,i)=>`<div class="aoprob"><div><b>${esc(x.what)}</b><span>${x.times} time${x.times===1?'':'s'}</span></div><span class="aobar"><i style="width:${Math.round(x.times/mx*100)}%;background:${['#c8102e','#e0662f','#f5a524','#9aa3ae'][i]||'#9aa3ae'}"></i></span>${x.fix?`<small>Usually: ${esc(x.fix)}</small>`:''}</div>`).join('')}</div>`;}
const plan=(dm.plans||[]).find(p=>(p.steps||[]).length)||null;const safety=(dm.tips||[]).filter(t=>t.source==='ticket');const tips=(dm.tips||[]).filter(t=>t.source!=='ticket');
if(plan||safety.length||tips.length){const steps=plan?plan.steps:[];const tools=plan&&plan.tools?String(plan.tools).split(/\s*,\s*/).filter(Boolean).slice(0,8):[];
h+=`<div class="aobox"><div class="aoph"><b>HOW TO${plan?' · '+esc(aoPlanName(plan).toUpperCase()):''}</b>${plan?'<span>from the job ticket</span>':''}</div>
${safety.length||tools.length?`<div class="aochips">${tags[0]?`<span class="red">LOTO at ${esc(tags[0])}</span>`:''}${safety.slice(0,4).map(t=>`<span class="amb" title="${esc(t.text)}">${esc(t.text.length>34?t.text.slice(0,32)+'…':t.text)}</span>`).join('')}${tools.map(x=>`<span class="blu">${esc(x)}</span>`).join('')}</div>`:''}
${steps.length?`<ol class="aosteps">${steps.slice(0,dbHowAll?30:3).map(s=>`<li>${esc(s)}</li>`).join('')}</ol>${steps.length>3?`<button type="button" class="aolink" data-db="aohow">${dbHowAll?'Show fewer steps':'+ '+(steps.length-3)+' more step'+(steps.length-3===1?'':'s')}</button>`:''}`:''}
${tipGroupsHtml(tips,t=>`<div class="aotip"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" fill="#f5a524"/></svg><span><b>Tip:</b> ${esc(t.text)} <small>${esc([t.by,dbDate(t.date)].filter(Boolean).join(' · '))}</small></span></div>`,'aogrp')}</div>`;}
if(J.length)h+=`<div class="aobox"><div class="aoph"><b>COMMON JOBS</b></div><div class="aojobs">${J.map((x,i)=>`<span class="${i===0?'on':''}">${esc(x.what)} ×${x.times}</span>`).join('')}</div></div>`;
const pf={};(dm.parts||[]).filter(p=>String(p.material||'').trim()).forEach(p=>{const k=(p.material||'')+'|'+String(p.desc||'').toLowerCase();const x=pf[k]||(pf[k]={desc:p.desc||p.material||'Part',no:p.material,times:0,last:''});x.times++;if(p.date>x.last)x.last=p.date;});
const PF=Object.values(pf).sort((a,b)=>b.times-a.times||String(b.last).localeCompare(a.last)).slice(0,5);
if(PF.length)h+=`<div class="aobox"><div class="aoph"><b>PARTS FITTED BEFORE</b></div>${PF.map(x=>`<div class="aopart"><b>×${x.times}</b><span><strong>${esc(x.desc)}</strong><small>${esc([x.no,x.last&&('last '+dbDate(x.last))].filter(Boolean).join(' · '))}</small></span></div>`).join('')}</div>`;
return h;}
function dbPaintHome(loading,msg){
const top=dbStack[dbStack.length-1];if(mode!=='kbpeek'||!top||top[0]!=='home')return;
const el=dbRoot();const d0=dbData||{machines:[],parts:[],tips:[]};
const d={machines:(d0.machines||[]).filter(m=>dbInF(m.site,m.line)),parts:(d0.parts||[]).filter(p=>dbInF(p.site,'')),tips:(d0.tips||[]).filter(t=>{const m=t.machineId&&(d0.machines||[]).find(x=>x.id===t.machineId);const s=t.site||(m&&m.site)||'';return s?dbInF(s,''):!dbF.site&&!dbF.client;})};
if(dbF.line){const ids={};d.machines.forEach(m=>ids[m.id]=1);d.tips=d.tips.filter(t=>!t.machineId||ids[t.machineId]);}
const q=dbQ.trim();
const mach=(d.machines||[]).filter(m=>dbMatch(m,q)&&(!dbOnlyOpen||dbIsOpen(m)));
const openN=(d.machines||[]).filter(dbIsOpen).length;
const byLine={};mach.forEach(m=>{const pre=(dbF.site?'':(m.site||'No site')+' · ');const k=pre+(isLey(m.site)&&leyArea(m.area)==='Intake'?LEY_INTAKE:(m.line||'No line given'));(byLine[k]=byLine[k]||[]).push(m);});
const lkey=k=>k.replace(LEY_INTAKE,'Line 0');
const lines=Object.keys(byLine).sort((a,b)=>/No line given$/.test(a)&&!/No line given$/.test(b)?1:/No line given$/.test(b)&&!/No line given$/.test(a)?-1:lkey(a).localeCompare(lkey(b),undefined,{numeric:true}));
lines.forEach(l=>byLine[l].sort((a,b)=>String(a.area||'~').localeCompare(String(b.area||'~'))||dbMName(a).localeCompare(dbMName(b),undefined,{numeric:true})));
let lineHtml=l=>{let out='',cur=null,run=[];const flush=()=>{if(run.length){out+=mmListHtml(run);run=[];}};byLine[l].forEach(m=>{const ar=m.area||'';if(ar!==cur){flush();cur=ar;if(ar)out+=`<div class="dbarea">${esc(ar)}</div>`;}run.push(m);});flush();return out;};
const lineHtml0=lineHtml;
lineHtml=l=>{const list=byLine[l]||[];const m0=list[0];if(!m0||!isLey(m0.site))return lineHtml0(l);
if(l.slice(-LEY_INTAKE.length)===LEY_INTAKE){const cnt=x=>list.filter(m=>x===''?true:x==='-'?!LEY_LINES.includes(m.line):m.line===x).length;
const sel=dbIntakeLine;const shown=list.filter(m=>!sel||(sel==='-'?!LEY_LINES.includes(m.line):m.line===sel));
return`<div class="dbintake"><div class="dblbl">Which line does it feed?</div><div class="dbchips small">${[['','All'],...LEY_LINES.map(x=>[x,x]),...(cnt('-')?[['-','Line not set']]:[])].map(x=>`<button type="button" data-db="intline" data-v="${esc(x[0])}" class="${sel===x[0]?'on':''}">${esc(x[1])} <span>${cnt(x[0])}</span></button>`).join('')}</div></div>`+(shown.length?mmListHtml(shown):'<p class="dbmuted">No intake assets on this line yet.</p>');}
const by={};list.forEach(m=>{const k=leyArea(m.area)||String(m.area||'').trim();(by[k]=by[k]||[]).push(m);});
const keys=Object.keys(by).sort((a,b)=>{const ia=LEY_AREAS.indexOf(a),ib=LEY_AREAS.indexOf(b);return(a==='')-(b==='')||(ia<0)-(ib<0)||ia-ib||a.localeCompare(b);});
let out=keys.map(k=>(k?`<div class="dbarea">${esc(k)} <span>${by[k].length}</span></div>`:(keys.length>1?'<div class="dbarea">No area given</div>':''))+mmListHtml(by[k])).join('');
const gone=LEY_LINES.includes(m0.line)?LEY_AREAS.filter(a=>!by[a]):[];if(gone.length)out+=`<p class="dbmuted dbleygap">No assets yet in: ${esc(gone.join(', '))}</p>`;return out;};
const stgMap=(d0&&d0.stages&&typeof d0.stages==='object')?d0.stages:{};const stgSites=Object.keys(stgMap).filter(x=>(stgMap[x]||[]).length);
const stageAvail=stgSites.length&&mach.some(m=>stgSites.some(x=>dbNorm(x)===dbNorm(m.site)));
let byStageOn=false;try{byStageOn=localStorage.getItem(sk('mayday-db-bystage'))==='1';}catch(e){}
const stageOf=m=>String(((m&&m.details)||{})['Process stage']||'').trim();
const stageRank=(site,st)=>{const list=stgMap[Object.keys(stgMap).find(x=>dbNorm(x)===dbNorm(site))||'']||[];const n=(String(st).match(/^\s*(\d{1,2})/)||[])[1];if(n)return+n;const i=list.findIndex(x=>dbNorm(x.name)===dbNorm(st));return i<0?500:list[i].n;};
if(stageAvail&&byStageOn){
const bySt={};mach.forEach(m=>{const st=stageOf(m);const k=st||'~No process stage yet';(bySt[k]=bySt[k]||[]).push(m);});
const keys=Object.keys(bySt).sort((a,b)=>(a[0]==='~')-(b[0]==='~')||stageRank(bySt[a][0].site,a)-stageRank(bySt[b][0].site,b)||a.localeCompare(b,undefined,{numeric:true}));
keys.forEach(k=>bySt[k].sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||dbMName(a).localeCompare(dbMName(b),undefined,{numeric:true})));
lines.length=0;keys.forEach(k=>{byLine[k]=bySt[k];lines.push(k);});
lineHtml=l=>mmListHtml(byLine[l]);}
const parts=(d.parts||[]).filter(p=>!q||dbPartMatch(p,q));
const tips=(d.tips||[]);
const nameOf=id=>{const m=(d.machines||[]).find(x=>x.id===id);return m?dbMName(m):'';};
const top2=dbStack[dbStack.length-1];
const fl=dbFLabel();
if(!dbRoot().querySelector('#dbSearch')||dbRoot().dataset.scr!=='home'||!dbPaintHome.typing){
dbRoot().dataset.scr='home';
dbRoot().innerHTML=`
      <div class="dbhead"><div class="co">Mayday Maintenance · Asset database <button type="button" class="ihelp" data-help="d:home" aria-label="What is this?">i</button></div><h1>${esc(dbF.site||dbF.client||'All assets')}</h1><div class="dbsubh">${esc(dbF.site?[dbClientOf(dbF.site),dbF.line].filter(Boolean).join(' · '):dbF.line?dbF.line:(dbF.client?'All '+dbF.client+' sites':'Every site'))}</div></div>
      <div id="dbQueueBar" class="dbqueue" hidden></div>
      <div class="dbfrow"><button type="button" class="dbfbtn ${fl?'on':''}" data-db="fopen">⚙︎ ${fl?'Filter: '+esc(fl):'Set filter'}</button>${fl?'<button type="button" class="dbfx" data-db="fclear" aria-label="Clear filter">✕</button>':''}<button type="button" class="ihelp" data-help="d:filter" aria-label="What is this?">i</button></div>
      ${dbFOpen?dbFilterPanel(d0):''}
      <div class="dbsearch"><input type="search" id="dbSearch" placeholder="Search assets, M-numbers, part numbers…" value="${esc(dbQ)}" autocomplete="off" autocorrect="off" enterkeyhint="search"><button type="button" class="dbqx" data-db="qclear" aria-label="Clear the search"${dbQ.trim()?'':' hidden'}>✕</button></div>
      ${adminTok()?'<div id="dbSugBar"></div>':''}
      <div id="dbHomeList"></div>
      <button type="button" class="dbbtn" data-db="newm">＋ Add an asset${dbF.site?' to '+esc(dbF.site):''}</button>
      <details class="dbmore"${dbMoreOpen?' open':''}><summary>More</summary>
        ${adminTok()?'<button type="button" class="dbbtn ghost" data-db="amgr" id="dbAmgr">🗂 Asset manager (admin)</button>':''}
        ${adminTok()?`<button type="button" class="dbbtn ghost" data-ai="aiDupes" style="--aid:flex" data-db="aidupes">✨ Find assets saved twice</button>
        <p class="dbmuted" data-ai="aiDupes" style="--aid:block">The AI looks for the same asset saved under two names. You check each one and tap Join.</p>`:''}
        ${stageAvail?`<div class="dbgrp"><span>Group assets by</span><button type="button" data-db="grp" data-k="line" class="${!byStageOn?'on':''}">Line</button><button type="button" data-db="grp" data-k="stage" class="${byStageOn?'on':''}">Process stage</button></div>`:''}
        <button type="button" class="dbbtn ghost" data-db="problems">Open problems list${openN?' ('+openN+')':''}</button>
        <p class="dbmuted">Assets where the last report or a logged problem says something still needs doing.</p>
        ${adminTok()?`<button type="button" class="dbbtn ghost" data-db="nightnow">✨ Check new reports now</button>
        <p class="dbmuted" id="dbNightTxt">Every night the app checks new job reports and PPM sheets and makes sure the database has every job and inspection. The AI's ideas wait under AI review for you (admin only).</p>`:''}
        <button type="button" class="dbbtn ghost" data-db="fill">↻ Fill from existing reports</button>
        <p class="dbmuted">Reads every saved report again and adds anything missing. Safe to run more than once.</p>
        <button type="button" class="dbbtn ghost" data-db="tidy">▦ Tidy the Google Sheet</button>
        <p class="dbmuted">Colours, column widths and sorting on the database tabs. Doesn't change any data.</p></details>`;
const s=$('dbSearch');if(s)s.addEventListener('input',()=>{dbQ=s.value;{const x=dbRoot().querySelector('.dbqx');if(x)x.hidden=!dbQ.trim();}dbPaintHome.typing=true;try{dbPaintHome();}finally{dbPaintHome.typing=false;}});{const dm=dbRoot().querySelector('details.dbmore');if(dm)dm.addEventListener('toggle',()=>{dbMoreOpen=dm.open;});}dbNightLoad();}
let list='';
if(loading)list='<p class="dbempty"><span class="rspinner" aria-hidden="true"></span> Loading…</p>';
else if(dbList==='machines'){
list=(dbOnlyOpen?`<div class="dbfilter">Showing assets with an open problem <button type="button" data-db="allassets">Show all</button></div>`:'')+
(q?`<div class="dbfilter on">Showing ${mach.length} asset${mach.length===1?'':'s'} matching “${esc(q)}” <button type="button" data-db="qclear">Show all ${(d0.machines||[]).length}</button></div>`:'')+
(fl?`<div class="dbfilter on">Filter on: ${esc(fl)} <button type="button" data-db="fclear">Show all</button></div>`:'')+
(lines.length?lines.map(l=>`<div class="dbline"><h3>${esc(l[0]==='~'?l.slice(1):l)} <span>${byLine[l].length}</span></h3>${lineHtml(l)}</div>`).join(''):
`<p class="dbempty">${dbOnlyOpen?'No open problems'+(fl?' for '+esc(fl):'')+'.':q?'No assets match “'+esc(q)+'”.':'No assets'+(fl?' for '+esc(fl):'')+' yet. Save a report, or add one below.'}</p>`);
if(q&&parts.length)list+=`<div class="dbline"><h3>Parts matching “${esc(q)}”</h3>${parts.slice(0,20).map(dbPartRow).join('')}</div>`;
}else if(dbList==='parts'){
list=parts.length?`<div class="dbcard">${parts.map(dbPartRow).join('')}</div>`:`<p class="dbempty">${q?'No parts match “'+esc(q)+'”.':'No parts recorded'+(fl?' for '+esc(fl):'')+' yet.'}</p>`;
}else{
list=tips.length?`<div class="dbcard">${tipGroupsHtml(tips,t=>`<div class="dbrow"><b>${esc(t.text)}</b><small>${esc([nameOf(t.machineId)||'Whole site',t.by,dbDate(t.date)].filter(Boolean).join(' · '))}</small></div>`)}</div>`:`<p class="dbempty">No tips or watch-outs${fl?' for '+esc(fl):''} yet.</p>`;
}
$('dbHomeList').innerHTML=`
      <div class="dbstats">
        <button type="button" data-db="list" data-k="machines" class="${dbList==='machines'&&!dbOnlyOpen?'on':''}"><b>${mach.length}</b><span>Assets${mach.length!==(d0.machines||[]).length?' <i class="dbof">of '+(d0.machines||[]).length+'</i>':''}</span></button>
        <button type="button" data-db="list" data-k="parts" class="${dbList==='parts'?'on':''}"><b>${parts.length}</b><span>Parts${parts.length!==(d0.parts||[]).length?' <i class="dbof">of '+(d0.parts||[]).length+'</i>':''}</span></button>
        <button type="button" data-db="list" data-k="tips" class="${dbList==='tips'?'on':''}"><b>${tips.length}</b><span>Tips</span></button></div>
      <div class="dbtabs" hidden>${[['machines','Assets',(d.machines||[]).length],['parts','Parts',(d.parts||[]).length],['tips','Tips',tips.length]].map(t=>`<button type="button" data-db="list" data-k="${t[0]}" class="${dbList===t[0]?'on':''}">${t[1]} <span>${t[2]}</span></button>`).join('')}</div>
      ${msg?`<p class="dbnote">${esc(msg)}</p>`:''}
      ${list}`;
dbPaintQueue();try{mmSugPaint();}catch(e){}}
function dbPartRow(p){const on=(p.usedOn?String(p.usedOn).split(/\s*,\s*/):[]).map(id=>{const m=(dbData&&dbData.machines||[]).find(x=>x.id===id);return m?dbMName(m):'';}).filter(Boolean);
return`<div class="dbrow"><b>${esc(p.desc||p.material||'Part')}</b><small>${esc([p.material,p.bin&&('Bin '+p.bin),p.nonStock==='yes'&&'Non-stock – order ahead',on.length&&('Used on '+on.slice(0,3).join(', ')+(on.length>3?'…':''))].filter(Boolean).join(' · '))}</small></div>`;}
async function dbOpenMachine(id,quiet){
const top=dbStack[dbStack.length-1];if(!top||top[0]!=='machine'||top[1]!==id)dbStack.push(['machine',id]);
if(!quiet){dbM=await dbLoadCache('db-m-'+id);if(dbM&&dbM.machine&&dbM.machine.id!==id)dbM=null;dbPaintMachine(!dbM);window.scrollTo(0,0);}
if(!HAS_GS||!PIN||!netOnline()){dbPaintMachine(false,dbM?'No signal – showing what was on this phone last time.':'No signal – open this asset once with signal to keep a copy on the phone.');return;}
try{const d=await gsDb('kbMachine',id);const t2=dbStack[dbStack.length-1];dbM=d;dbSaveCache('db-m-'+id,d);if(t2&&t2[0]==='machine'&&t2[1]===id)dbPaintMachine();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');dbPaintMachine(false,isNet(m)?'No signal – showing what was on this phone last time.':m);}}
function dbIcon(t){return DB_TYPE(t).ic;}
function dbThumbs(files){const pics=(files||[]).filter(f=>f.kind==='photo'||/^image\//.test(f.mime||''));const docs=(files||[]).filter(f=>!(f.kind==='photo'||/^image\//.test(f.mime||'')));
return(pics.length?`<div class="dbth">${pics.map(f=>`<button type="button" class="dbimg" data-db="pic" data-fid="${esc(f.id)}" aria-label="Open photo"><img alt="" data-fid="${esc(f.id)}"></button>`).join('')}</div>`:'')+
(docs.length?`<div class="dbfiles">${docs.map(f=>`<button type="button" class="dbfile" data-db="file" data-fid="${esc(f.id)}" data-name="${esc(f.name)}">📄 ${esc(f.name||'File')}</button>`).join('')}</div>`:'');}
function dbEntry(e,pending){
const sev=DB_SEV[e.severity];const rep=e.type==='report';
const head=rep?(e.reportNo?e.reportNo+' · ':'')+(e.title||'Report'):(e.title||DB_TYPE(e.type).t);
const txt=String(e.text||'');const long=txt.length>260;
return`<div class="dbe ${pending?'pending':''}" data-type="${esc(e.type)}">
      <span class="dbic t-${esc(e.type)}">${dbIcon(e.type)}</span>
      <div class="dbe-b">
        <b>${esc(head)}</b>
        <small>${esc([e.by,dbDate(e.date)].filter(Boolean).join(' · '))}${pending?' · <i>waiting to send</i>':''}${e.err?' · <i class="bad">'+esc(e.err)+'</i>':''}</small>
        ${rep&&e.severity?`<span class="dbchip ${/ok|fixed|complete/i.test(e.severity)?'ok':'warn'}">${esc(e.severity)}</span>`:''}
        ${!rep&&sev?`<span class="dbchip ${sev[1]}">${sev[0]}</span>`:''}
        ${txt?`<p class="${long?'clip':''}">${esc(txt)}</p>${long?'<button type="button" class="dblink" data-db="more">Show all</button>':''}`:''}
        ${(e.readings||[]).length?`<div class="dbreads">${e.readings.map(r=>`<span>${esc(r.label)} <b>${esc(r.value)}${r.unit?' '+esc(r.unit):''}</b></span>`).join('')}</div>`:''}
        ${(e.parts||[]).length?`<div class="dbparts">${e.parts.map(p=>`<div>🔩 ${esc([p.qty&&(p.qty+' ×'),p.desc,p.material&&('('+p.material+')')].filter(Boolean).join(' '))}</div>`).join('')}</div>`:''}
        ${pending?(e.nPhotos||e.nFiles?`<small>${[e.nPhotos&&(e.nPhotos+' photo'+(e.nPhotos>1?'s':'')),e.nFiles&&(e.nFiles+' file'+(e.nFiles>1?'s':''))].filter(Boolean).join(', ')} to upload</small>`:''):dbThumbs(e.files)}
        ${rep&&e.reportId?`<button type="button" class="dbbtn small ghost" data-db="report" data-id="${esc(e.reportId)}">Open ${esc(e.reportNo||'report')} ›</button>`:''}
        ${pending&&e.err?`<button type="button" class="dbbtn small ghost" data-db="dropq" data-q="${esc(e.qid)}">Remove from phone</button>`:''}
      </div></div>`;}
function dbPendingFor(id){return dbQueue.filter(x=>x.machineId===id&&x.op==='log').map(x=>Object.assign({},x.entry,{qid:x.qid,err:x.err,nPhotos:(x.photos||[]).length,nFiles:(x.files||[]).length}));}
function dbPaintMachine(loading,msg){
const top=dbStack[dbStack.length-1];if(mode!=='kbpeek'||!top||top[0]!=='machine')return;
const el=dbRoot();const id=top[1];
const back=`<button type="button" class="dbback" data-db="back">‹ ${esc(dbFLabel()||'All assets')}</button>`;
if(!dbM||!dbM.machine||dbM.machine.id!==id){el.dataset.scr='machine';el.innerHTML=back+(loading?'<p class="dbempty"><span class="rspinner" aria-hidden="true"></span> Loading…</p>':`<p class="dbnote">${esc(msg||'Could not open this asset.')}</p>`);return;}
const m=dbM.machine,log=dbM.log||[],have={};log.forEach(e=>have[e.id]=1);const pend=dbPendingFor(m.id).filter(e=>!have[e.qid]);
const reports=log.filter(e=>e.type==='report');
const lastRep=reports[0];
const open=log.find(e=>e.type==='problem'&&e.severity!=='fixed'&&(!lastRep||(e.date+e.at)>(lastRep.date+lastRep.at)));
const tips=(dbM.tips||[]);
const det=m.details||{};
const filt={all:()=>true,problem:e=>e.type==='problem'||(e.type==='report'&&/issue|further|no access|not done/i.test(e.severity||'')),reading:e=>e.type==='reading',part:e=>e.type==='part'||(e.parts||[]).length,photo:e=>(e.files||[]).length||e.nPhotos,report:e=>e.type==='report',note:e=>['note','tip','setting','detail'].indexOf(e.type)>=0};
const shown=pend.concat(log).filter(filt[dbFilter]||filt.all);
const files=[];log.forEach(e=>(e.files||[]).forEach(f=>files.push(Object.assign({},f,{date:e.date,title:e.title}))));
const where=[dbClientOf(m.site),m.site,m.line,m.area].filter(Boolean).filter((x,i,a)=>!a.some((y,j)=>j!==i&&String(y).toLowerCase().includes(String(x).toLowerCase())&&String(y).length>String(x).length)).join(' · ');
const nums=[m.equipNo&&('Equip. '+m.equipNo),m.funcLoc&&('FL '+m.funcLoc)].filter(Boolean).join(' · ');
const tab=dbTab;
let body='';
if(tab==='log'){
body=`<div class="dbchips small">${[['all','All'],['problem','Problems'],['part','Parts'],['photo','Photos'],['report','Reports'],['note','Notes']].map(f=>`<button type="button" data-db="filter" data-k="${f[0]}" class="${dbFilter===f[0]?'on':''}">${f[1]}</button>`).join('')}</div>
        <div class="dbcard">${shown.length?shown.slice(0,dbM.more?999:25).map(e=>dbEntry(e,!!e.qid)).join(''):'<p class="dbempty">Nothing recorded here yet. Use ＋ Add to log.</p>'}
        ${shown.length>25&&!dbM.more?`<button type="button" class="dbbtn ghost" data-db="older">Show older (${shown.length-25})</button>`:''}</div>`;
}else if(tab==='details'){
const id1=DB_IDENT.filter(x=>x[0]!=='name').map(x=>[x[1],m[x[0]]]);
const keys=DB_DETAILS.concat(Object.keys(det).filter(k=>DB_DETAILS.indexOf(k)<0&&k!=='parentId'&&k!=='sort'&&k!=='bin'));
body=`<div class="dbcard"><div class="dbkv">${id1.concat(keys.map(k=>[k,det[k]])).map(r=>`<div><span>${esc(r[0])}</span><b class="${r[1]?'':'nil'}">${esc(r[1]||'—')}</b></div>`).join('')}</div>
        <button type="button" class="dbbtn ghost" data-db="edit">✎ Edit details</button></div>`;
}else if(tab==='jobs'){
const plans=dbM.plans||[];
body=(plans.length?`<div class="dbline"><h3>Planned jobs</h3><div class="dbcard">${plans.map(p=>`<div class="dbrow"><b>${esc(p.title||'Job')}</b><small>${esc([p.freqDays&&('Every '+p.freqDays+' days'),p.lastWO&&('Last WO '+p.lastWO),p.lastDone&&dbDate(p.lastDone),p.lastResult].filter(Boolean).join(' · '))}</small></div>`).join('')}</div></div>`:'')+
`<div class="dbline"><h3>Reports on this asset</h3><div class="dbcard">${reports.length?reports.map(e=>dbEntry(e)).join(''):'<p class="dbempty">No reports linked to this asset yet.</p>'}</div></div>`;
}else if(tab==='parts'){
const used=(dbM.parts||[]).filter(p=>String(p.material||'').trim());
const tkp=[],tks={};(dbM.plans||[]).forEach(pl=>(pl.parts||[]).forEach(x=>{if(!x||!(String(x.material||'').trim()||String(x.bin||'').trim()))return;const k=String(x.material||'').toUpperCase()+'|'+String(x.desc||'').toLowerCase()+'|'+String(x.bin||'').toUpperCase();if(tks[k])return;tks[k]=1;tkp.push(x);}));
body=`<div class="dbcard">${used.length?used.map(p=>`<div class="dbrow"><b>${esc(p.desc||p.material||'Part')}</b><small>${esc([p.material,p.qty&&('Qty '+p.qty),p.bin&&('Bin '+p.bin),p.nonStock==='yes'&&'Non-stock – order ahead',dbDate(p.date),p.reportNo].filter(Boolean).join(' · '))}</small></div>`).join(''):`<p class="dbempty">${tkp.length?'No parts fitted on this asset yet.':'No parts recorded on this asset yet.'}</p>`}</div>
        ${tkp.length?`<div class="dbline dbtkparts"><h3>🔩 On the job tickets</h3><p class="dbempty">Listed on this asset’s job tickets – not counted as fitted.</p><div class="dbcard">${tkp.slice(0,40).map(x=>`<div class="dbrow"><b>${esc(x.desc||x.material||'Part')}</b><small>${esc([x.material&&('Part no. '+x.material),(x.plantStore||x.bin)&&('Bin '+[x.plantStore,x.bin].filter(Boolean).join(' ')),x.qty&&('Qty '+x.qty+(x.unit?' '+x.unit:'')),x.nonStock&&'Non-stock – order ahead'].filter(Boolean).join(' · '))}</small></div>`).join('')}</div></div>`:''}
        <button type="button" class="dbbtn ghost" data-db="add" data-k="part">🔩 Record a part fitted</button>`;
}else{
body=`<div class="dbcard">${files.length?dbThumbs(files):'<p class="dbempty">No photos or files yet.</p>'}</div>
        <button type="button" class="dbbtn ghost" data-db="add" data-k="file">📄 Add a file or PDF</button>`;
}
el.dataset.scr='machine';
el.innerHTML=`<div class="aohero${m.photo?' has':''}">${m.photo?`<img alt="" data-fid="${esc(m.photo)}" data-full="1">`:`<span class="aoheroart">${AO_ICON[aoKind(m)]}</span>`}
        <div class="aohero-top">${back}<button type="button" class="aopic" data-db="mainpic">${m.photo?'Change photo':'＋ Add a photo'}</button></div>
        <div class="aohero-b"><span class="aowhere">${esc(where)}</span><h1>${esc(dbMName(m))}</h1>${aoDesc(m)?`<p>${esc(aoDesc(m))}</p>`:''}</div></div>
      <div id="dbQueueBar" class="dbqueue" hidden></div>
      ${msg?`<p class="dbnote">${esc(msg)}</p>`:''}
      <div class="aoview">${aoOverview(dbM)}</div>
      ${open?`<div class="dbalert quiet"><b>Noted problem${open.severity&&DB_SEV[open.severity]?' · '+DB_SEV[open.severity][0]:''}</b><span>${esc(open.title||open.text)}</span><small>${esc([open.by,dbDate(open.date)].filter(Boolean).join(' · '))}</small></div>`:''}
      ${dbAiBlock(m)}
      <div class="aoacts"><button type="button" class="dbbtn primary" data-db="startrep">📝 New report here</button><button type="button" class="dbbtn ghost" data-db="add">＋ Add to log</button></div>
      <div class="dbfrow"><button type="button" class="dbbtn ghost" data-db="edit">✎ Edit details</button><button type="button" class="ihelp" data-help="d:log" aria-label="What is this?">i</button></div>
      <h3 class="aoeverything">Everything recorded</h3>
      <div class="dbtabsrow"><div class="dbtabs">${[['log','Log'],['details','Details'],['jobs','Jobs'],['parts','Parts'],['files','Files']].map(t=>`<button type="button" data-db="tab" data-k="${t[0]}" class="${tab===t[0]?'on':''}">${t[1]}</button>`).join('')}</div><button type="button" class="ihelp" data-help="d:tabs" aria-label="What is this?">i</button></div>
      ${body}`;
dbPaintQueue();dbLoadImgs();dbAiLoadSum(m);aoLoadIns(m);try{mmPaintMachine();mmPaintLog();}catch(e){}}
async function dbLoadImgs(){
const imgs=[...dbRoot().querySelectorAll('img[data-fid]')].filter(i=>!i.src);
for(const img of imgs){const fid=img.dataset.fid;
if(dbImg[fid]){img.src=dbImg[fid];continue;}
const c=await dbLoadCache('db-img-'+fid);if(c){dbImg[fid]=c;img.src=c;continue;}
if(!HAS_GS||!PIN||!netOnline())continue;
try{const r=await gs('kbFile',fid,img.dataset.full==='1');if(r&&r.b64){const u='data:'+(r.mime||'image/jpeg')+';base64,'+r.b64;dbImg[fid]=u;dbSaveCache('db-img-'+fid,u);
document.querySelectorAll('img[data-fid="'+fid+'"]').forEach(x=>{x.src=u;});}}catch(e){}}}
async function dbOpenPic(fid){
const all=[...dbRoot().querySelectorAll('img[data-fid]')].map(i=>i.dataset.fid).filter((v,i,a)=>a.indexOf(v)===i);
toast('Opening photo…');
const full=async f=>{const k='db-full-'+f;let u=dbImg[k]||await dbLoadCache(k);if(u)return u;
if(!netOnline())return dbImg[f]||null;
try{const r=await gs('kbFile',f,true);if(r&&r.b64){u='data:'+(r.mime||'image/jpeg')+';base64,'+r.b64;dbImg[k]=u;dbSaveCache(k,u);return u;}}catch(e){}return dbImg[f]||null;};
const src=await full(fid);if(!src){toast('Could not open that photo');return;}
pvList=[{src,cap:'',el:null}];pvI=0;pvScale=1;pvX=0;pvY=0;$('photoViewer').hidden=false;showPv();
for(const f of all){if(f===fid)continue;const u=await full(f);if(u&&!$('photoViewer').hidden)pvList.push({src:u,cap:'',el:null});}
if(!$('photoViewer').hidden)showPv();}
async function dbOpenFile(fid,name){
if(!await needNet({msg:'Opening a file needs an internet connection'}))return;toast('Opening '+(name||'file')+'…');
try{const r=await gs('kbFile',fid,true);
if(r.tooBig){toast('That file is too big to open on the phone – it is in the Google Drive folder');return;}
const bin=atob(r.b64||''),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
const blob=new Blob([u8],{type:r.mime||'application/octet-stream'});
try{const file=new File([blob],r.name||name||'file',{type:blob.type});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return;}}catch(e){if(e&&e.name==='AbortError')return;}
const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=r.name||name||'file';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);}
catch(e){toast(errMsg(e).replace(/^Error:\s*/,''));}}
function dbNewForm(type){return{type:type||'',title:'',text:'',severity:'',readings:[],parts:[{material:'',desc:'',qty:'1'}],before:'',after:'',field:'',value:'',photos:[],files:[],by:dbBy(),date:dbToday()};}
function dbByChips(sel){const list=(workers||[]).slice();if(sel&&list.indexOf(sel)<0)list.unshift(sel);
return`<div class="dbchips">${list.map(w=>`<button type="button" data-db="by" data-v="${esc(w)}" class="${w===sel?'on':''}">${esc(w)}</button>`).join('')}</div>`;}
function dbPaintAdd(){
const top=dbStack[dbStack.length-1];const m=dbMach(top[1]);const F=dbForm||(dbForm=dbNewForm(top[2]));
const T=DB_TYPE(F.type);const el=dbRoot();
let extra='';
if(F.type==='problem')extra=`<div class="dblbl">How bad?</div><div class="dbsev">${Object.keys(DB_SEV).map(k=>`<button type="button" data-db="sev" data-k="${k}" class="${F.severity===k?'on '+DB_SEV[k][1]:''}">${DB_SEV[k][0]}</button>`).join('')}</div>`;
else if(F.type==='reading')extra=`<div class="dblbl">Readings</div>${F.readings.map((r,i)=>`<div class="dbread"><input type="text" data-r="${i}" data-f="label" value="${esc(r.label)}" placeholder="What"><input type="text" inputmode="decimal" data-r="${i}" data-f="value" value="${esc(r.value)}" placeholder="Value"><input type="text" data-r="${i}" data-f="unit" value="${esc(r.unit)}" placeholder="Unit"><button type="button" class="dbx" data-db="rmread" data-i="${i}" aria-label="Remove">×</button></div>`).join('')}
      <div class="dblbl light">Tap to add</div><div class="dbchips small">${DB_READ.map(r=>`<button type="button" data-db="addread" data-l="${esc(r[0])}" data-u="${esc(r[1])}">＋ ${esc(r[0])}</button>`).join('')}</div>`;
else if(F.type==='part')extra=`<button type="button" class="aib" data-ai="aiPart" data-db="aipartlbl" style="margin-bottom:10px">📷 Read a part label</button><div class="dblbl">Parts fitted</div>${F.parts.map((p,i)=>`<div class="dbpart"><input type="text" list="dbPartList" data-p="${i}" data-f="material" value="${esc(p.material)}" placeholder="Part no. (needed)" inputmode="text"><input type="text" data-p="${i}" data-f="desc" value="${esc(p.desc)}" placeholder="Description"><input type="text" inputmode="numeric" data-p="${i}" data-f="qty" value="${esc(p.qty)}" placeholder="Qty"><button type="button" class="dbx" data-db="rmpart" data-i="${i}" aria-label="Remove">×</button></div>`).join('')}
      <datalist id="dbPartList">${(dbData&&dbData.parts||[]).filter(p=>p.material).map(p=>`<option value="${esc(p.material)}">${esc(p.desc||'')}</option>`).join('')}</datalist>
      <button type="button" class="dbbtn ghost small" data-db="addpart">＋ Another part</button>`;
else if(F.type==='setting')extra=`<div class="dbtwo"><label class="dbf"><span>Before</span><input type="text" data-k="before" value="${esc(F.before)}" placeholder="e.g. 3 turns"></label><label class="dbf"><span>After</span><input type="text" data-k="after" value="${esc(F.after)}" placeholder="e.g. 5 turns"></label></div>`;
else if(F.type==='detail')extra=`<div class="dblbl">Which detail?</div><div class="dbchips small">${DB_DETAILS.map(k=>`<button type="button" data-db="field" data-v="${esc(k)}" class="${F.field===k?'on':''}">${esc(k)}</button>`).join('')}</div>
      <label class="dbf"><span>Or type your own</span><input type="text" data-k="field" value="${esc(F.field)}" placeholder="e.g. Chain size"></label>
      <label class="dbf"><span>Value</span><input type="text" data-k="value" value="${esc(F.value)}" placeholder="e.g. SKF 6205-2RS"></label>`;
const showTitle=F.type&&F.type!=='detail';
el.dataset.scr='add';
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="cancel">Cancel</button><b>Add to log</b></div>
      <p class="dbmuted">${esc(dbMName(m))}${m&&m.site?' · '+esc(m.site):''}${m&&m.line?' · '+esc(m.line):''}</p>
      <div class="dbcard"><div class="dblbl">What are you adding?</div>
        <div class="dbtypes">${DB_TYPES.map(t=>`<button type="button" data-db="type" data-k="${t.k}" class="${F.type===t.k?'on':''}"><span>${t.ic}</span>${t.t}</button>`).join('')}</div></div>
      ${F.type?`<div class="dbcard">
        ${showTitle&&F.type==='tip'?`<label class="dbf"><span>Which job is this tip for?</span><input type="text" data-k="title" value="${esc(F.title)}" placeholder="e.g. Belt change – leave blank for General" maxlength="60"></label>${tipTopicChoices().length?`<div class="dbchips small">${tipTopicChoices().map(x=>`<button type="button" data-db="tiptopic" data-v="${esc(x)}" class="${F.title===x?'on':''}">${esc(x)}</button>`).join('')}</div>`:''}`:showTitle?`<label class="dbf"><span>Short title${F.type==='photo'||F.type==='file'?' (optional)':''}</span><input type="text" data-k="title" value="${esc(F.title)}" placeholder="${esc(T.ph)}" maxlength="140"></label>`:''}
        ${extra}
        ${F.type!=='detail'?`<label class="dbf"><span>${F.type==='problem'?'What did you find?':F.type==='tip'?'Your tip for the next person':F.type==='setting'?'What changed and why':'Notes'}</span><textarea data-k="text" rows="4" placeholder="${F.type==='tip'?'e.g. Only reachable from the fryer side':''}">${esc(F.text)}</textarea></label>
        <p class="dbhint">🎤 Tap the mic on your keyboard to talk instead of typing.</p>`:''}
      </div>
      <div class="dbcard"><div class="dblbl">Photos${F.type==='file'?' and files':''}</div>
        <div class="dbshots">${F.photos.map((p,i)=>`<div class="dbshot"><img src="${safeSrc(p)}" alt=""><button type="button" class="dbx" data-db="rmphoto" data-i="${i}" aria-label="Remove photo">×</button></div>`).join('')}
          ${F.photos.length<8?`<label class="dbshot add"><input type="file" accept="image/*" multiple id="dbPhotoIn"><span>＋<small>Photo</small></span></label>`:''}</div>
        ${F.files.map((f,i)=>`<div class="dbfilerow">📄 ${esc(f.name)} <small>${Math.round(f.size/1024)} KB</small><button type="button" class="dbx" data-db="rmfile" data-i="${i}" aria-label="Remove file">×</button></div>`).join('')}
        ${F.files.length<4?`<label class="dbbtn ghost small dbfilebtn"><input type="file" id="dbFileIn" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,application/pdf">📄 Add a PDF or document</label>`:''}
      </div>
      <div class="dbcard"><div class="dblbl">Your name</div>${dbByChips(F.by)}
        <label class="dbf"><span>Date</span><input type="date" data-k="date" value="${esc(F.date)}"></label></div>
      <button type="button" class="dbbtn save" data-db="savelog">Save to log</button>
      <p class="dbmuted center">No signal? It's kept on this phone and sent later.</p>`:''}`;
const pin=$('dbPhotoIn');if(pin)pin.addEventListener('change',async e=>{const fl=[...e.target.files].slice(0,8-F.photos.length);e.target.value='';
for(const f of fl){try{F.photos.push(await dbFit(await readFile(f),1600,.8));}catch(x){toast('Could not read that photo');}}if(!F.type)F.type='photo';dbPaintAdd();});
const fin=$('dbFileIn');if(fin)fin.addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
if(f.size>10*1024*1024){toast('That file is too big – keep it under 10 MB');return;}
try{const data=await readFile(f);const mime=(data.match(/^data:([^;]+)/)||[])[1]||'';
if(!/^(application\/pdf|application\/msword|application\/vnd\.openxmlformats|application\/vnd\.ms-excel|text\/|image\/)/.test(mime)){toast('Use a PDF, Word, Excel or text file');return;}
F.files.push({name:f.name,size:f.size,data});if(!F.type)F.type='file';dbPaintAdd();}catch(x){toast('Could not read that file');}});}
function dbFit(src,max,q){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{let w=im.naturalWidth,h=im.naturalHeight;const s=Math.min(1,max/Math.max(w,h));w=Math.round(w*s);h=Math.round(h*s);
const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);res(c.toDataURL('image/jpeg',q));};im.onerror=rej;im.src=src;});}
async function dbSaveLog(){
const top=dbStack[dbStack.length-1];const mid=top[1];const F=dbForm;if(!F)return;
if(!F.type){toast('Pick what you are adding first');return;}
if(!F.by){toast('Tap your name first');const c=dbRoot().querySelector('[data-db="by"]');if(c)scrollToEl(c);return;}
const readings=F.readings.filter(r=>String(r.label).trim()&&String(r.value).trim());
const parts=F.parts.filter(p=>String(p.material).trim()||String(p.desc).trim());
let text=F.text.trim();
if(F.type==='setting'&&(F.before.trim()||F.after.trim()))text=[F.before.trim()&&('Before: '+F.before.trim()),F.after.trim()&&('After: '+F.after.trim()),text].filter(Boolean).join('\n');
if(F.type==='problem'&&!F.title.trim()&&!text){toast('Say what the problem is');return;}
if(F.type==='reading'&&!readings.length){toast('Add at least one reading');return;}
if(F.type==='part'&&parts.some(p=>!String(p.material||'').trim())){toast('Add the part number – parts without one aren’t kept in the database');return;}
if(F.type==='part'&&!parts.length){toast('Add the part number');return;}
if(F.type==='photo'&&!F.photos.length){toast('Add a photo');return;}
if(F.type==='file'&&!F.files.length){toast('Add a file');return;}
if(F.type==='detail'&&!F.field.trim()){toast('Pick which detail');return;}
if(['note','tip','setting'].indexOf(F.type)>=0&&!F.title.trim()&&!text){toast('Write something first');return;}
dbSetBy(F.by);
const entry={machineId:mid,type:F.type,title:F.title.trim()||(F.type==='part'&&parts[0]?('Part fitted · '+(parts[0].desc||parts[0].material)):''),text,severity:F.type==='problem'?F.severity:'',readings,parts:F.type==='part'?parts:[],by:F.by,date:F.date||dbToday()};
if(F.type==='detail'){entry.field=F.field.trim();entry.value=F.value.trim();}
if(F.type==='tip'){entry.topic=F.title.trim();if(!text){toast('Write the tip itself in the box below');return;}}
await dbEnqueue({op:'log',machineId:mid,entry,photos:F.photos.slice(),files:F.files.map(f=>({name:f.name,data:f.data}))});
dbForm=null;dbFilter='all';dbTab='log';dbStack.pop();
toast(netOnline()?'Saved – sending…':'Saved on this phone – it will send when you have signal');
if(entry.type==='detail'&&dbM&&dbM.machine){dbM.machine.details=Object.assign({},dbM.machine.details);if(entry.value)dbM.machine.details[entry.field]=entry.value;}
dbRender();window.scrollTo(0,0);}
function dbPaintEdit(){
const top=dbStack[dbStack.length-1];const m=dbMach(top[1])||{};const el=dbRoot();
if(!dbForm){const det=Object.assign({},m.details||{});dbForm={ident:{},det:det,extra:[],photo:null,by:dbBy()};DB_IDENT.forEach(x=>dbForm.ident[x[0]]=String(m[x[0]]||''));}
const F=dbForm;const keys=DB_DETAILS.concat(Object.keys(F.det).filter(k=>DB_DETAILS.indexOf(k)<0&&k!=='sort'&&k!=='bin'));
el.dataset.scr='edit';
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="cancel">Cancel</button><b>Edit details</b><button type="button" class="ihelp" data-help="d:edit" aria-label="What is this?">i</button></div>
      <div class="dbcard"><div class="dblbl">Main photo</div>
        <div class="dbshots">${F.photo?`<div class="dbshot"><img src="${safeSrc(F.photo)}" alt=""><button type="button" class="dbx" data-db="rmmain" aria-label="Remove">×</button></div>`:''}
        <label class="dbshot add"><input type="file" accept="image/*" id="dbMainIn"><span>${F.photo?'↻':'＋'}<small>${F.photo?'Change':m.photo?'Replace':'Photo'}</small></span></label></div></div>
      <div class="dbcard">${DB_IDENT.map(x=>`<label class="dbf"><span>${esc(x[1])}</span><input type="text" data-i="${x[0]}" value="${esc(F.ident[x[0]])}" ${x[0]==='equipNo'?'inputmode="numeric"':''}${x[0]==='line'?' placeholder="e.g. 3 (just the number)"':''}></label>`).join('')}
        ${isLey(m.site)?`<div class="dblbl">Area at Leycroft</div><div class="dbchips small">${['Intake'].concat(LEY_AREAS).map(x=>`<button type="button" data-db="earea" data-v="${esc(x)}" class="${leyArea(F.ident.area)===x?'on':''}">${esc(x)}</button>`).join('')}</div>${leyArea(F.ident.area)==='Intake'?`<div class="dblbl">Intake is shared – which line does it feed?</div><div class="dbchips small">${LEY_LINES.map(x=>`<button type="button" data-db="eline" data-v="${esc(x)}" class="${F.ident.line===x?'on':''}">${esc(x)}</button>`).join('')}</div>`:''}`:''}
        <p class="dbhint">Changing the name keeps the old one under “Also called”, so reports still find it.</p></div>
      <div class="dbcard"><div class="dblbl">Asset details</div>${keys.map(k=>`<label class="dbf"><span>${esc(k)}</span><input type="text" data-d="${esc(k)}" value="${esc(F.det[k]||'')}"></label>`).join('')}
        ${F.extra.map((x,i)=>`<div class="dbtwo"><label class="dbf"><span>New detail</span><input type="text" data-x="${i}" data-f="k" value="${esc(x.k)}" placeholder="e.g. Chain size"></label><label class="dbf"><span>Value</span><input type="text" data-x="${i}" data-f="v" value="${esc(x.v)}"></label></div>`).join('')}
        <button type="button" class="dbbtn ghost small" data-db="addfield">＋ Add another detail</button>
        <button type="button" class="aib" data-ai="aiPlate" data-db="aiplate" style="margin-top:10px">📷 Read a nameplate</button></div>
      <div class="dbcard"><div class="dblbl">Your name</div>${dbByChips(F.by)}</div>
      <button type="button" class="dbbtn save" data-db="saveedit">Save details</button>
      <p class="dbmuted center">No signal? It's kept on this phone and sent later.</p>
      ${adminTok()?`<div class="dbcard dbmergebox"><div class="dblbl">Saved twice?</div><p class="dbhint">If this is the same asset as another one on the list (e.g. saved once by its name and once by its code), join them so all its history is in one place.</p>
        <button type="button" class="dbbtn ghost" data-db="merge">⇄ Same asset as another one…</button></div>`:''}`;
const mi=$('dbMainIn');if(mi)mi.addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{F.photo=await dbFit(await readFile(f),1600,.8);dbPaintEdit();}catch(x){toast('Could not read that photo');}});try{mmPaintEdit();}catch(e){}try{bgPaintEdit();}catch(e){}try{bgTickPaint();}catch(e){}}
let dbMergeTo='',dbMergeQ='';
function dbPaintMerge(){const top=dbStack[dbStack.length-1];const m=dbMach(top[1])||{};const el=dbRoot();el.dataset.scr='merge';
const q=dbNorm(dbMergeQ);
const others=((dbData&&dbData.machines)||[]).filter(x=>x.id!==m.id&&x.site===m.site&&(!q||dbNorm([x.name,x.tags,x.aliases,x.line].join(' ')).indexOf(q)>=0))
.sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||dbMName(a).localeCompare(dbMName(b)));
const to=dbMergeTo&&((dbData&&dbData.machines)||[]).find(x=>x.id===dbMergeTo);
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="cancel">Cancel</button><b>Same asset</b></div>
      <div class="dbcard"><div class="dblbl">This one</div><div class="dbxm on"><span><b>${esc(dbMName(m))}</b><small>${esc([m.line,m.tags].filter(Boolean).join(' · '))}</small></span></div>
        <p class="dbhint">Pick the asset it really is. Its log, parts, tips and photos move onto that one, and “${esc(dbMName(m))}” is kept under “Also called” so reports still find it. Nothing is deleted.</p></div>
      <div class="dbsearch"><input type="search" id="dbMergeQ" placeholder="Search name or code" value="${esc(dbMergeQ)}" autocomplete="off" autocorrect="off"></div>
      <div class="dbcard">${others.length?others.map(x=>`<button type="button" class="dbxm pick ${dbMergeTo===x.id?'on':''}" data-db="mpick" data-id="${esc(x.id)}"><span><b>${esc(dbMName(x))}</b><small>${esc([x.line,x.tags,x.nJobs?x.nJobs+' job'+(x.nJobs>1?'s':''):''].filter(Boolean).join(' · '))}</small></span></button>`).join(''):`<p class="dbempty">No other assets on ${esc(m.site||'this site')}${q?' match':''}.</p>`}</div>
      ${to?`<div class="dbalert"><b>Join them?</b><span>“${esc(dbMName(m))}” goes into <b>${esc(dbMName(to))}</b>${to.line?' ('+esc(to.line)+')':''}. The kept asset keeps its own name and line.</span></div>
      <label class="dbf"><span>Your name</span></label>${dbByChips(dbForm&&dbForm.by||dbBy())}
      <button type="button" class="dbbtn save" data-db="mgo">⇄ Join into ${esc(dbMName(to))}</button>`:''}`;
const s=$('dbMergeQ');if(s)s.addEventListener('input',e=>{dbMergeQ=e.target.value;const pos=e.target.selectionStart;dbPaintMerge();const s2=$('dbMergeQ');if(s2){s2.focus();try{s2.setSelectionRange(pos,pos);}catch(x){}}});}
async function dbDoMerge(b){const top=dbStack[dbStack.length-1];const from=top[1];const by=(dbForm&&dbForm.by)||dbBy();
if(!by){toast('Tap your name first');return;}if(!dbMergeTo)return;
if(!netOnline()){toast('Needs signal – try again when you have it');return;}
b.disabled=true;b.textContent='Joining…';
try{const r=await gs('kbMergeMachine',from,dbMergeTo,by,adminTok());dbSetBy(by);
const into=r&&r.id||dbMergeTo;dbMergeTo='';dbMergeQ='';dbForm=null;
if(dbData&&dbData.machines)dbData.machines=dbData.machines.filter(x=>x.id!==from);
dbStack=[['home']];toast('Joined – all its history is on one asset now');dbTab='log';dbOpenMachine(into);dbLoadSite(true);}
catch(x){b.disabled=false;b.textContent='Try again';toast(errMsg(x).replace(/^Error:\s*/,''));}}
async function dbSaveEdit(){
const top=dbStack[dbStack.length-1];const mid=top[1];const m=dbMach(mid)||{};const F=dbForm;if(!F)return;
if(!F.by){toast('Tap your name first');return;}
if(!String(F.ident.name||'').trim()){toast('The asset needs a name');return;}
const ch={};DB_IDENT.forEach(x=>{const v=String(F.ident[x[0]]||'').trim();if(v!==String(m[x[0]]||''))ch[x[0]]=v;});
const det={};const old=m.details||{};
Object.keys(F.det).forEach(k=>{const v=String(F.det[k]||'').trim();if(v!==String(old[k]||''))det[k]=v;});
F.extra.forEach(x=>{const k=String(x.k||'').trim(),v=String(x.v||'').trim();if(k&&v)det[k]=v;});
if(MM_SRV&&F.parent!==undefined&&String(F.parent||'')!==String(old[MM_KEY]||''))det[MM_KEY]=String(F.parent||'');
if(F.isBig!==undefined&&!!F.isBig!==(((old||{}).isBig===true)||((old||{}).isBig==='true')))det.isBig=F.isBig?'true':'';
if(Object.keys(det).length)ch.details=det;
if(!Object.keys(ch).length&&!F.photo){toast('Nothing changed');dbForm=null;dbStack.pop();dbRender();return;}
dbSetBy(F.by);
await dbEnqueue({op:'save',machineId:mid,changes:ch,by:F.by,photos:F.photo?[F.photo]:[],files:[]});
if(dbM&&dbM.machine&&dbM.machine.id===mid){Object.keys(ch).forEach(k=>{if(k!=='details')dbM.machine[k]=ch[k];});dbM.machine.details=Object.assign({},dbM.machine.details,det);
Object.keys(dbM.machine.details).forEach(k=>{if(!dbM.machine.details[k])delete dbM.machine.details[k];});}
dbForm=null;dbTab='details';dbStack.pop();toast(netOnline()?'Saved – sending…':'Saved on this phone – it will send when you have signal');dbRender();window.scrollTo(0,0);}
function dbPaintNewM(){
const el=dbRoot();if(!dbForm)dbForm={site:dbF.site,line:dbF.line,area:'',name:'',tags:'',equipNo:'',by:dbBy()};const F=dbForm;
const lines=[...new Set((dbData&&dbData.machines||[]).filter(m=>!F.site||m.site===F.site).map(m=>m.line).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
el.dataset.scr='newm';
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="cancel">Cancel</button><b>Add an asset</b></div>
      <div class="dbcard">
        <div class="dblbl">Site</div><div class="dbchips small">${dbSites().map(x=>`<button type="button" data-db="nsite" data-v="${esc(x)}" class="${F.site===x?'on':''}">${esc(x)}</button>`).join('')}</div>
        <div class="dblbl">Line</div><div class="dbchips small">${lines.map(l=>`<button type="button" data-db="nline" data-v="${esc(l)}" class="${F.line===l?'on':''}">${esc(l)}</button>`).join('')}</div>
        <label class="dbf"><span>${lines.length?'Or type a line':'Line'} – just the number</span><input type="text" data-n="line" value="${esc(F.line)}" placeholder="e.g. 3"></label>
        ${isLey(F.site)?`<div class="dblbl">Area at Leycroft</div><div class="dbchips small">${['Intake'].concat(LEY_AREAS).map(x=>`<button type="button" data-db="narea" data-v="${esc(x)}" class="${leyArea(F.area)===x?'on':''}">${esc(x)}</button>`).join('')}</div>
        ${leyArea(F.area)==='Intake'?`<div class="dblbl">Intake is shared – which line does it feed?</div><div class="dbchips small">${LEY_LINES.map(x=>`<button type="button" data-db="nline" data-v="${esc(x)}" class="${F.line===x?'on':''}">${esc(x)}</button>`).join('')}</div>`:''}`:''}
        <label class="dbf"><span>${isLey(F.site)?'Or type an area':'Area (optional)'}</span><input type="text" data-n="area" value="${esc(F.area)}" placeholder="e.g. Deoiling"></label>
        <label class="dbf"><span>Asset name</span><input type="text" data-n="name" value="${esc(F.name)}" placeholder="e.g. De-oiler outfeed belt"></label>
        <label class="dbf"><span>M-number / tag (optional)</span><input type="text" data-n="tags" value="${esc(F.tags)}" placeholder="e.g. M4106"></label>
        <label class="dbf"><span>Equipment no. (optional)</span><input type="text" inputmode="numeric" data-n="equipNo" value="${esc(F.equipNo)}" placeholder="e.g. 12000000010639"></label></div>
      <div class="dbcard"><div class="dblbl">Your name</div>${dbByChips(F.by)}</div>
      <button type="button" class="dbbtn save" data-db="savenewm">Add asset</button>`;
try{mmPaintEdit();}catch(e){}}
async function dbSaveNewM(force){
const F=dbForm;if(!F)return;if(!F.site){toast('Pick the site first');return;}if(!F.name.trim()){toast('Give the asset a name');return;}if(!F.by){toast('Tap your name first');return;}
if(!await needNet({msg:'Adding an asset needs signal (so it isn\'t added twice). Try again when you have signal.'}))return;
dbSetBy(F.by);const b=dbRoot().querySelector('[data-db="savenewm"]');if(b){b.disabled=true;b.textContent='Adding…';}
try{const r=await gs('kbAddMachine',{site:F.site,line:F.line.trim(),area:F.area.trim(),name:F.name.trim(),tags:F.tags.trim(),equipNo:F.equipNo.trim(),force:!!force},F.by);
if(r&&r.duplicate){const d=r.duplicate;
const go=await ask('This looks like “'+dbMName(d)+'”'+(d.line?' on '+d.line:'')+', which is already on the list. Open that one instead?','Open it','Add new anyway');
if(go){dbForm=null;dbStack.pop();dbOpenMachine(d.id);return;}return dbSaveNewM(true);}
if(F.parent&&r&&r.machine){try{const pr=await gs('kbSetParent',r.machine.id,F.parent,F.by);if(pr&&pr.machine)r.machine=pr.machine;}catch(x){toast('Asset added, but not linked as a part – '+errMsg(x));}}
dbForm=null;dbStack.pop();if(dbData&&r&&r.machine)dbData.machines.push(r.machine);toast('Asset added');dbOpenMachine(r.machine.id);}
catch(e){toast(errMsg(e).replace(/^Error:\s*/,''));if(b){b.disabled=false;b.textContent='Add asset';}}}
if($('dbRetBtn')){document.body.appendChild($('dbRetBtn'));$('dbRetBtn').addEventListener('click',()=>backToReport());}
if($('kbPeekView')){
$('kbPeekView').addEventListener('click',async e=>{const b=e.target.closest('[data-db]');if(!b)return;const a=b.dataset.db;const top=dbStack[dbStack.length-1]||['home'];
if(a==='fopen'){dbFOpen=!dbFOpen;dbPaintHome();}
else if(a==='tiptopic'){if(dbForm){dbForm.title=dbForm.title===b.dataset.v?'':b.dataset.v;dbPaintAdd();}}
else if(a==='intline'){dbIntakeLine=b.dataset.v||'';dbPaintHome();}
else if(a==='grp'){try{localStorage.setItem(sk('mayday-db-bystage'),b.dataset.k==='stage'?'1':'0');}catch(e){}dbPaintHome();}
else if(a==='fset'){const k=b.dataset.k,v=b.dataset.v;dbF[k]=v;if(k==='client'){dbF.site='';dbF.line='';}if(k==='site'){dbF.line='';if(v)dbF.client=dbClientOfAny(v)||dbF.client;}dbSaveF();dbOnlyOpen=false;
const d0=dbData||{machines:[]};const hasLines=(d0.machines||[]).some(m=>dbInF(m.site,'')&&m.line);
if((k==='line'&&v)||(k==='site'&&v&&!hasLines))dbFOpen=false;
dbPaintHome();if(!dbFOpen)window.scrollTo(0,0);}
else if(a==='fclear'){dbF={client:'',site:'',line:''};dbSaveF();dbFOpen=false;dbOnlyOpen=false;dbPaintHome();}
else if(a==='fdone'){dbFOpen=false;dbPaintHome();}
else if(a==='nsite'){dbForm.site=b.dataset.v;dbForm.line='';dbPaintNewM();}
else if(a==='list'){dbList=b.dataset.k;dbOnlyOpen=false;dbPaintHome();}
else if(a==='openonly'){dbList='machines';dbOnlyOpen=!dbOnlyOpen;dbPaintHome();}
else if(a==='problems'){dbGo(['problems']);}
else if(a==='aiask'){dbAiAsk();}
else if(a==='aiplate'){dbAiPlate();}
else if(a==='aiplateadd'){dbAiPlateAdd();}
else if(a==='aipartlbl'){dbAiPartLabel();}
else if(a==='aidupes'){dbDupes=null;dbGo(['dupes']);dbLoadDupes();}
else if(a==='aocopy'){const v=b.dataset.v||'';try{navigator.clipboard.writeText(v).then(()=>toast('Copied '+v),()=>toast(v));}catch(x){toast(v);}}
else if(a==='aohow'){dbHowAll=!dbHowAll;dbPaintMachine();}
else if(a==='aodesc'){const v=b.dataset.v||'';const mm=dbM&&dbM.machine;if(!mm)return;if(!(await needNet({msg:'Saving needs signal'})))return;
b.disabled=true;try{await gs('kbSaveMachine',mm.id,{details:{Description:v}},dbBy()||'');mm.details=Object.assign({},mm.details||{},{Description:v});const lm=dbData&&(dbData.machines||[]).find(x=>x.id===mm.id);if(lm)lm.details=mm.details;toast('Description saved');dbPaintMachine();}catch(x){b.disabled=false;toast(errMsg(x).replace(/^Error:\s*/,''));}}
else if(a==='aisug'){dbSug=null;dbGo(['aisug']);dbLoadSug();}
else if(a==='sugyes'||a==='sugno'){dbSugAct(b.dataset.id,a==='sugyes');}
else if(a==='sitenew'){const s0=(dbSug||[]).find(x=>x.id===b.dataset.id);if(s0){s0.siteNew=!s0.siteNew;dbPaintSug();}}
else if(a==='sitepick'||a==='sitenewgo'){dbSugSite(b.dataset.id,a==='sitenewgo',b.dataset.site);}
else if(a==='sugdiff'){dbSugDiff(b.dataset.id);}
else if(a==='sugsort'){dbSugSortOne(b.dataset.id);}
else if(a==='grpsave'||a==='grpsort'||a==='grpleave'){dbSugGrp(a.slice(3),b.dataset.key);}
else if(a==='grpnot'){dbSugNot(b.dataset.key,'');}
else if(a==='sugnot'){dbSugNot('',b.dataset.id);}
else if(a==='sugsortall'){dbSugSortAll(b.dataset.kind);}
else if(a==='sugrep'){dbSugRep(b.dataset.id);}
else if(a==='sugok'){dbSug=(dbSug||[]).filter(x=>x.id!==b.dataset.id);dbPaintSug();}
else if(a==='sugtalk'){sugTalk[b.dataset.id]=1;dbPaintSug();const ta=document.querySelector('[data-talk="'+b.dataset.id+'"]');if(ta)ta.focus();}
else if(a==='sugsend'){dbSugSend(b.dataset.id);}
else if(a==='sugdo'){dbSugDo(b.dataset.id);}
else if(a==='nightnow'){dbNightNow(b);}
else if(a==='dupjoin'){const p=(dbDupes||[])[+b.dataset.i];if(p){dbStack=[['home'],['machine',p.a.id],['merge',p.a.id]];dbMergeTo=p.b.id;dbMergeQ='';dbForm={by:dbBy()};dbRender();window.scrollTo(0,0);}}
else if(a==='dupnot'){const p=(dbDupes||[])[+b.dataset.i];if(p){dbDupNot(p);dbDupes.splice(+b.dataset.i,1);dbPaintDupes();}}
else if(a==='pshare'){const txt=dbProblemsText(dbProblems());
if(navigator.share){navigator.share({title:'Open problems',text:txt}).catch(()=>{});}
else if(navigator.clipboard){navigator.clipboard.writeText(txt).then(()=>toast('Copied – paste it into WhatsApp or an email'),()=>toast('Could not copy'));}
else toast('Sharing is not available on this phone');}
else if(a==='allassets'){dbOnlyOpen=false;dbPaintHome();}
else if(a==='qclear'){dbQ='';dbOnlyOpen=false;dbList='machines';dbPaintHome();}
else if(a==='tidy'){b.disabled=true;b.textContent='Tidying the Google Sheet…';try{await gs('kbTidySheet');toast('Google Sheet tidied');}catch(x){toast(errMsg(x).replace(/^Error:\s*/,''));}finally{b.disabled=false;b.textContent='▦ Tidy the Google Sheet';}}
else if(a==='open'){if((dbStack[dbStack.length-1]||[])[0]==='aisug'&&typeof sugMarkFrom==='function')sugMarkFrom();dbTab='log';dbFilter='all';dbOpenMachine(b.dataset.id);}
else if(a==='back'){dbBack();if((dbStack[dbStack.length-1]||[])[0]==='home')dbLoadSite(true);}
else if(a==='cancel'){if(dbForm&&(dbForm.photos&&dbForm.photos.length||dbForm.text||dbForm.title)){if(!await ask('Throw away what you have typed?','Throw away','Keep going'))return;}dbForm=null;dbBack();}
else if(a==='tab'){dbTab=b.dataset.k;dbPaintMachine();}
else if(a==='filter'){dbFilter=b.dataset.k;dbPaintMachine();}
else if(a==='older'){if(dbM)dbM.more=true;dbPaintMachine();}
else if(a==='more'){const p=b.previousElementSibling;if(p)p.classList.remove('clip');b.remove();}
else if(a==='add'){dbForm=dbNewForm(b.dataset.k||'');dbGo(['add',top[1],b.dataset.k||'']);}
else if(a==='edit'){dbForm=null;dbGo(['edit',top[1]]);}
else if(a==='newm'){dbForm=null;dbGo(['newm']);}
else if(a==='merge'){dbMergeTo='';dbMergeQ='';dbForm=dbForm||{};dbGo(['merge',top[1]]);}
else if(a==='mpick'){dbMergeTo=b.dataset.id;dbPaintMerge();const g=dbRoot().querySelector('[data-db="mgo"]');if(g)setTimeout(()=>scrollToEl(g),60);}
else if(a==='mgo'){dbDoMerge(b);}
else if(a==='type'){dbForm.type=b.dataset.k;dbPaintAdd();const t=dbRoot().querySelector('[data-k="title"],[data-k="text"]');if(t)setTimeout(()=>scrollToEl(t),60);}
else if(a==='sev'){dbForm.severity=dbForm.severity===b.dataset.k?'':b.dataset.k;dbPaintAdd();}
else if(a==='addread'){dbForm.readings.push({label:b.dataset.l==='Other'?'':b.dataset.l,value:'',unit:b.dataset.u||''});dbPaintAdd();const ins=dbRoot().querySelectorAll('[data-f="value"]');if(ins.length)ins[ins.length-1].focus();}
else if(a==='rmread'){dbForm.readings.splice(+b.dataset.i,1);dbPaintAdd();}
else if(a==='addpart'){dbForm.parts.push({material:'',desc:'',qty:'1'});dbPaintAdd();}
else if(a==='rmpart'){dbForm.parts.splice(+b.dataset.i,1);if(!dbForm.parts.length)dbForm.parts.push({material:'',desc:'',qty:'1'});dbPaintAdd();}
else if(a==='rmphoto'){dbForm.photos.splice(+b.dataset.i,1);dbPaintAdd();}
else if(a==='rmfile'){dbForm.files.splice(+b.dataset.i,1);dbPaintAdd();}
else if(a==='field'){dbForm.field=b.dataset.v;const cur=dbM&&dbM.machine&&dbM.machine.details&&dbM.machine.details[b.dataset.v];if(cur&&!dbForm.value)dbForm.value=cur;dbPaintAdd();}
else if(a==='by'){dbForm.by=b.dataset.v;const t=top[0];if(t==='add')dbPaintAdd();else if(t==='edit')dbPaintEdit();else if(t==='merge')dbPaintMerge();else dbPaintNewM();}
else if(a==='savelog')dbSaveLog();
else if(a==='saveedit')dbSaveEdit();
else if(a==='addfield'){dbForm.extra.push({k:'',v:''});dbPaintEdit();}
else if(a==='rmmain'){dbForm.photo=null;dbPaintEdit();}
else if(a==='nline'){dbForm.line=b.dataset.v;dbPaintNewM();}
else if(a==='narea'){dbForm.area=b.dataset.v;dbPaintNewM();}
else if(a==='earea'||a==='eline'){const F=dbForm;if(F&&F.ident){F.ident[a==='earea'?'area':'line']=b.dataset.v;dbPaintEdit();}}
else if(a==='savenewm')dbSaveNewM(false);
else if(a==='pic')dbOpenPic(b.dataset.fid);
else if(a==='mainpic'){const img=b.querySelector('img[data-fid]');if(img)dbOpenPic(img.dataset.fid);else{dbForm=null;dbGo(['edit',top[1]]);}}
else if(a==='file')dbOpenFile(b.dataset.fid,b.dataset.name);
else if(a==='report'){openReport(b.dataset.id);}
else if(a==='startrep'){const m=dbM&&dbM.machine;if(!m)return;
const tag=String(m.tags||'').split(/\s*,\s*/)[0]||'';
await copyToNew({client:dbClientOf(m.site),site:m.site,line:m.line||'',machine:m.name||'',asset:tag||m.equipNo||''},'job',{parts:1});toast('New report started for '+dbMName(m));}
else if(a==='flush'){if(!netOnline()){toast('No signal yet – it will send when you have signal');return;}toast('Sending…');dbQueue.forEach(x=>{delete x.err;});await dbSaveQueue();dbFlush();}
else if(a==='dropq'){if(!await ask('Remove this entry from the phone? It has not been saved to the database.','Remove','Keep'))return;dbQueue=dbQueue.filter(x=>x.qid!==b.dataset.q);await dbSaveQueue();dbRender();}
else if(a==='fill'){b.disabled=true;b.textContent='Filling – this can take a minute…';
try{const r=await gs('kbRebuild');toast('Filled from '+(r&&r.reports!=null?r.reports+' report'+(r.reports===1?'':'s'):'existing reports'));await dbLoadSite(true);}
catch(x){toast(errMsg(x).replace(/^Error:\s*/,''));}finally{b.disabled=false;b.textContent='↻ Fill from existing reports';}}
});
$('kbPeekView').addEventListener('input',e=>{const t=e.target;const F=dbForm;if(!F)return;
if(t.dataset.k!==undefined&&t.dataset.k&&!t.closest('.dbtypes'))F[t.dataset.k]=t.value;
else if(t.dataset.r!==undefined)F.readings[+t.dataset.r][t.dataset.f]=t.value;
else if(t.dataset.p!==undefined){F.parts[+t.dataset.p][t.dataset.f]=t.value;
if(t.dataset.f==='material'&&!F.parts[+t.dataset.p].desc){const hit=(dbData&&dbData.parts||[]).find(p=>dbNorm(p.material)===dbNorm(t.value));if(hit&&hit.desc){F.parts[+t.dataset.p].desc=hit.desc;const d=t.parentNode.querySelector('[data-f="desc"]');if(d)d.value=hit.desc;}}}
else if(t.dataset.i!==undefined&&F.ident)F.ident[t.dataset.i]=t.value;
else if(t.dataset.d!==undefined&&F.det)F.det[t.dataset.d]=t.value;
else if(t.dataset.x!==undefined&&F.extra)F.extra[+t.dataset.x][t.dataset.f]=t.value;
else if(t.dataset.n!==undefined)F[t.dataset.n]=t.value;});
}
let dbxSite=null,dbxSiteName='',dbxPick=false;
function dbxGet(){let o=null;try{o=JSON.parse(form.dbx.value||'null');}catch(e){}o=o&&typeof o==='object'?o:{};
o.readings=Array.isArray(o.readings)?o.readings:[];o.problems=Array.isArray(o.problems)?o.problems:[];o.details=o.details&&typeof o.details==='object'?o.details:{};o.setting=o.setting||{what:'',before:'',after:''};return o;}
function dbxSet(o,quiet){const clean=JSON.parse(JSON.stringify(o));
const empty=!clean.machineId&&!clean.readings.length&&!clean.problems.length&&!String(clean.tip||'').trim()&&!Object.keys(clean.details).length&&!String(clean.setting.what||clean.setting.before||clean.setting.after||'').trim();
form.dbx.value=empty?'':JSON.stringify(clean);if(!quiet)form.dbx.dispatchEvent(new Event('input',{bubbles:true}));}
async function dbxLoadSite(){const site=form.site.value.trim();if(!site){dbxSite=null;dbxSiteName='';return;}
if(site===dbxSiteName&&dbxSite)return;dbxSiteName=site;dbxSite=await dbLoadCache('db-site-'+site);dbxPaintMach();dbxTryAuto();
if(HAS_GS&&PIN&&netOnline()){try{const d=await gsDb('kbSite2',site);if(dbxSiteName===site){dbxSite=d;dbSaveCache('db-site-'+site,d);dbxPaintMach();dbxTryAuto();}}catch(e){}}}
function dbxGuess(strongOnly){const ms=(dbxSite&&dbxSite.machines)||[];if(!ms.length)return null;
let tk={};try{tk=JSON.parse(form.ticketx&&form.ticketx.value||'{}')||{};}catch(e){}
const codes=assetCodes([form.asset.value,form.machine.value,(tk.tags||[]).join(' '),tk.equipDesc||''].join(' ')).map(codeKey);
const one=f=>{const hit=ms.filter(f);return hit.length===1?hit[0]:null;};
let g=codes.length?one(m=>assetCodes([m.tags,m.name,m.aliases].join(' ')).some(c=>codes.indexOf(codeKey(c))>=0)):null;if(g)return g;
const eq=String(tk.equipNo||form.asset.value||'').replace(/\D/g,'');if(eq.length>=8){g=one(m=>String(m.equipNo||'').replace(/\D/g,'')===eq);if(g)return g;}
const fl=dbNorm(tk.funcLoc||'');if(fl.length>=8){g=one(m=>dbNorm(m.funcLoc)===fl);if(g)return g;}
const nm=dbNorm(form.machine.value);if(nm.length>=4){const line=form.line.value.trim();g=one(m=>(!strongOnly||!line||!m.line||dbNorm(m.line)===dbNorm(line))&&[m.name].concat(String(m.aliases||'').split('|')).some(x=>dbNorm(x)===nm));if(g)return g;}
return null;}
function dbxUseDbDetails(m){if(!m||mode==='view')return;
const put=(name,v)=>{const el=form[name];if(!el||!v||String(el.value).trim()===String(v))return;el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));};
put('machine',m.name);put('line',m.line);put('area',m.area);if(form.procArea&&!String(form.procArea.value).trim())put('procArea',m.area);
const codes=assetCodes(m.tags);if(codes.length&&!assetCodes(form.asset.value).some(c=>codes.some(x=>codeKey(x)===codeKey(c))))put('asset',codes[0]);
if(typeof renderChips==='function')renderChips(form);if(typeof save==='function')save(true);}
async function dbxAutoMatch(){try{await dbxLoadSite();dbxTryAuto();}catch(e){}}
function dbxTryAuto(){if(mode==='view'||!form.ticketx||!form.ticketx.value)return;const o=dbxGet();if(o.machineId||dbxPick)return;const g=dbxGuess(true);if(!g)return;
o.machineId=g.id;o.machineName=dbMName(g);dbxPick=false;dbxSet(o);dbxUseDbDetails(g);dbxPaintMach();toast('Matched to '+dbMName(g)+(g.line?' · '+g.line:'')+' in the asset database');}
function dbxPaintMach(){const el=$('dbxMach');if(!el)return;const o=dbxGet();const ro=mode==='view';
const ms=((dbxSite&&dbxSite.machines)||[]).slice();const line=form.line.value.trim();
const chosen=o.machineId?(ms.find(m=>m.id===o.machineId)||{id:o.machineId,name:o.machineName||'Chosen asset'}):null;
const guess=!chosen?dbxGuess():null;
el.classList.toggle('keep',!!(chosen||(guess&&!dbxPick)));
let h='<div class="dblbl">Which asset is this?</div>';
if(chosen)h+=`<div class="dbxm on"><span><b>${esc(dbMName(chosen))}</b><small>${esc([chosen.line,chosen.tags&&chosen.name&&chosen.name.indexOf(chosen.tags)<0?chosen.tags:''].filter(Boolean).join(' · ')||'From the asset database')}</small></span>${ro?'':'<button type="button" class="dbbtn small ghost" data-dbx="unpick">Change</button>'}</div>`;
else if(guess&&!dbxPick)h+=`<div class="dbxm"><span><b>Is it ${esc(dbMName(guess))}?</b><small>${esc([guess.line,guess.nJobs?guess.nJobs+' job'+(guess.nJobs>1?'s':'')+' before':''].filter(Boolean).join(' · '))}</small></span>${ro?'':`<button type="button" class="dbbtn small" data-dbx="pick" data-id="${esc(guess.id)}">Yes</button>`}</div>${ro?'':'<button type="button" class="dblink" data-dbx="list">No – choose another</button>'}`;
else if(!ro){
const near=ms.filter(m=>!line||!m.line||dbNorm(m.line)===dbNorm(line));
if(!form.site.value.trim())h+='<p class="dbmuted">Pick the site first and the assets worked on there will show here.</p>';
else if(!ms.length)h+=`<p class="dbmuted">${dbxSite?'No assets saved for '+esc(form.site.value)+' yet – this report will add it.':'Loading the assets for '+esc(form.site.value)+'…'}</p>`;
else h+=`<p class="dbmuted">${near.length?'Tap it if it is one of these'+(line?' on '+esc(line):'')+':':'None saved on '+esc(line)+' yet.'}</p><div class="dbxlist">${(dbxPick?ms:near).slice(0,30).map(m=>`<button type="button" class="dbxm btn" data-dbx="pick" data-id="${esc(m.id)}"><span><b>${esc(dbMName(m))}</b><small>${esc([m.line,m.tags&&m.name&&m.name.indexOf(m.tags)<0?m.tags:''].filter(Boolean).join(' · '))}</small></span><span class="dbgo">›</span></button>`).join('')}</div>
        <p class="dbhint">Not there? Leave it – a new asset is added from the details at the top.</p>`;}
else h+='<p class="dbmuted">Matched automatically when the report was saved.</p>';
el.innerHTML=h;}
function dbxAutoTopic(){try{let tk={};try{tk=JSON.parse(form.ticketx&&form.ticketx.value||'{}')||{};}catch(e){}
const fq=Number(tk.freqDays||tk.intervalDays||0);if(fq)return fq+'-day PM';
const cut=s=>{s=String(s||'').split(/\n/)[0].replace(/^\s*(\d+\s*-?\s*day\s*pm)\b.*$/i,'$1').trim();s=s.split(/[.;:–—]/)[0].trim();return s.length>40?s.slice(0,38).replace(/\s+\S*$/,'')+'…':s;};
const w=cut(form.workedOn&&form.workedOn.value)||cut(form.requested&&form.requested.value);if(w)return w;
const jt=((APP_CFG&&APP_CFG.lists&&APP_CFG.lists.jobTypes)||[]).filter(t=>form[t.id]&&form[t.id].checked).map(t=>t.label);return jt[0]||'';}catch(e){return'';}}
function dbxHas(){const o=dbxGet();return!!((o.readings||[]).length||(o.problems||[]).some(p=>p.text)||o.tip||Object.keys(o.details||{}).length||(o.setting&&(o.setting.what||o.setting.before||o.setting.after)));}
let dbxOpened=false;
function dbxSetOpen(){const s=$('dbxSec');if(!s)return;s.classList.toggle('dbxclosed',!(dbxOpened||dbxHas()));}
if($('dbxOpen'))$('dbxOpen').addEventListener('click',()=>{dbxOpened=true;dbxSetOpen();dbxPaint();});
function dbxPaint(){dbxSetOpen();dbxPaintMach();dbxPaintRest();if(form.site.value.trim()!==dbxSiteName)dbxLoadSite();}
function dbxPaintRest(){const el=$('dbxRest');if(!el)return;const o=dbxGet();const ro=mode==='view';
if(ro){const bits=[];if(o.readings.length)bits.push('<b>Readings:</b> '+o.readings.map(r=>esc(r.label+' '+r.value+(r.unit?' '+r.unit:''))).join(', '));
o.problems.forEach(p=>bits.push('<b>Problem'+(DB_SEV[p.severity]?' ('+DB_SEV[p.severity][0]+')':'')+':</b> '+esc(p.text)));
if(o.tip)bits.push('<b>Tip:</b> '+esc(o.tip));Object.keys(o.details).forEach(k=>bits.push('<b>'+esc(k)+':</b> '+esc(o.details[k])));
if(o.setting.what||o.setting.before||o.setting.after)bits.push('<b>Setting:</b> '+esc([o.setting.what,o.setting.before&&('before '+o.setting.before),o.setting.after&&('after '+o.setting.after)].filter(Boolean).join(' – ')));
el.innerHTML=bits.length?'<div class="dbxro">'+bits.map(b=>'<p>'+b+'</p>').join('')+'</div>':'<p class="dbmuted">Nothing extra was added for the database.</p>';return;}
el.innerHTML=`
      <div class="dbxblk"><div class="dblbl">Problems spotted <small>– even if not fixed today</small></div>${o.problems.map((p,i)=>`<div class="dbxprob"><textarea data-dbxp="${i}" rows="2" placeholder="e.g. Belt edge starting to fray, drive side">${esc(p.text)}</textarea>
          <div class="dbsev four">${Object.keys(DB_SEV).filter(k=>k!=='fixed').map(k=>`<button type="button" data-dbx="sev" data-i="${i}" data-k="${k}" class="${p.severity===k?'on '+DB_SEV[k][1]:''}">${DB_SEV[k][0]}</button>`).join('')}<button type="button" class="dbx" data-dbx="rmprob" data-i="${i}" aria-label="Remove">×</button></div></div>`).join('')}
        <button type="button" class="dbbtn ghost small" data-dbx="addprob">＋ Add a problem</button></div>
      <div class="dbxblk"><label class="dbf"><span>Tip for the next person</span><textarea data-dbxk="tip" rows="2" placeholder="e.g. Only reachable from the fryer side – take the long ratchet">${esc(o.tip||'')}</textarea></label>
        <label class="dbf"><span>Which job is the tip for?</span><input type="text" data-dbxk="tipTopic" value="${esc(o.tipTopic!=null?o.tipTopic:dbxAutoTopic())}" placeholder="e.g. Belt change – blank = General" maxlength="60"></label></div>
      <div class="dbxblk"><div class="dblbl">Asset details you spotted</div>${Object.keys(o.details).map(k=>`<div class="dbtwo dbxdet"><label class="dbf"><span>${esc(k)}</span><input type="text" data-dbxd="${esc(k)}" value="${esc(o.details[k])}"></label><button type="button" class="dbx" data-dbx="rmdet" data-k="${esc(k)}" aria-label="Remove">×</button></div>`).join('')}
        <div class="dbchips small">${DB_DETAILS.filter(k=>!(k in o.details)).map(k=>`<button type="button" data-dbx="adddet" data-k="${esc(k)}">＋ ${esc(k)}</button>`).join('')}</div></div>
      <div class="dbxblk"><div class="dblbl">Setting changed</div><label class="dbf"><span>What</span><input type="text" data-dbxs="what" value="${esc(o.setting.what||'')}" placeholder="e.g. Belt tension take-up"></label>
        <div class="dbtwo"><label class="dbf"><span>Before</span><input type="text" data-dbxs="before" value="${esc(o.setting.before||'')}"></label><label class="dbf"><span>After</span><input type="text" data-dbxs="after" value="${esc(o.setting.after||'')}"></label></div></div>
      <p class="dbhint">🎤 Tap the mic on your keyboard to talk instead of typing.</p>`;}
if($('dbxSec')){
$('dbxSec').addEventListener('click',e=>{const b=e.target.closest('[data-dbx]');if(!b||mode==='view')return;const a=b.dataset.dbx;const o=dbxGet();
if(a==='pick'){const m=((dbxSite&&dbxSite.machines)||[]).find(x=>x.id===b.dataset.id);o.machineId=b.dataset.id;o.machineName=m?dbMName(m):'';dbxPick=false;dbxSet(o);dbxUseDbDetails(m);dbxPaintMach();return;}
if(a==='unpick'){delete o.machineId;delete o.machineName;dbxPick=true;dbxSet(o);dbxPaintMach();return;}
if(a==='list'){dbxPick=true;dbxPaintMach();return;}
if(a==='addread')o.readings.push({label:b.dataset.l==='Other'?'':b.dataset.l,value:'',unit:b.dataset.u||''});
else if(a==='rmread')o.readings.splice(+b.dataset.i,1);
else if(a==='addprob')o.problems.push({text:'',severity:''});
else if(a==='rmprob')o.problems.splice(+b.dataset.i,1);
else if(a==='sev'){const p=o.problems[+b.dataset.i];p.severity=p.severity===b.dataset.k?'':b.dataset.k;}
else if(a==='adddet')o.details[b.dataset.k]='';
else if(a==='rmdet')delete o.details[b.dataset.k];
dbxSet(o);dbxPaintRest();
if(a==='addread'){const ins=$('dbxRest').querySelectorAll('[data-f="value"]');if(ins.length)ins[ins.length-1].focus();}
if(a==='addprob'){const t=$('dbxRest').querySelectorAll('[data-dbxp]');if(t.length)t[t.length-1].focus();}
if(a==='adddet'){const t=$('dbxRest').querySelector('[data-dbxd="'+b.dataset.k.replace(/"/g,'')+'"]');if(t)t.focus();}});
$('dbxSec').addEventListener('input',e=>{const t=e.target;if(t===form.dbx)return;const o=dbxGet();
if(t.dataset.dbxr!==undefined)o.readings[+t.dataset.dbxr][t.dataset.f]=t.value;
else if(t.dataset.dbxp!==undefined)o.problems[+t.dataset.dbxp].text=t.value;
else if(t.dataset.dbxk){o[t.dataset.dbxk]=t.value;if(t.dataset.dbxk==='tip'&&o.tipTopic==null){o.tipTopic=dbxAutoTopic();}}
else if(t.dataset.dbxd!==undefined)o.details[t.dataset.dbxd]=t.value;
else if(t.dataset.dbxs)o.setting[t.dataset.dbxs]=t.value;else return;
e.stopPropagation();dbxSet(o);});
['site','line','machine','asset'].forEach(n=>{if(form[n])form[n].addEventListener('input',()=>{if(n==='site')dbxLoadSite();else dbxPaintMach();});});
form.addEventListener('reset',()=>setTimeout(()=>{dbxPick=false;dbxPaint();},0));
setTimeout(dbxPaint,0);
}
window.addEventListener('online',()=>dbFlush());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')dbFlush();});
const JOBINFO=['reportNo','jobNo','date','engineers','teamTicked','teamOther','tStart','tFinish','dbx','ticketx'];
const PPMINFO=['reportNo','date','engineers','teamTicked','teamOther'];
function parkIndex(){try{localStorage.setItem(PARKKEY,JSON.stringify(parked.map(p=>({id:p.id,kind:p.kind,label:p.label,at:p.at}))));}catch(e){}}
async function parkedAll(strict){let a;try{a=await IDB.get('parked');}catch(e){if(strict)throw e;return[];}return Array.isArray(a)?a:[];}
function parkFail(){toast('⚠️ This phone couldn’t put the draft aside (storage problem). It is still open – nothing was lost. Send it, or free up some space.');const er=new Error('PARK_FAILED');er.parkFailed=true;return er;}
window.addEventListener('unhandledrejection',e=>{if(e.reason&&e.reason.parkFailed)e.preventDefault();});
function jobLabel(f){const w=String(f.workDone||'').trim().replace(/\s+/g,' ');return[f.client,f.site,f.line||f.machine,f.jobNo&&('Job '+f.jobNo)].filter(Boolean).join(' · ')||(w?(w.length>32?w.slice(0,30)+'…':w):'No details yet');}
async function parkStored(k){
let entry=null;
if(k==='ppm'){psave(true);let d=null;try{d=JSON.parse(localStorage.getItem(PPMKEY)||'null');}catch(e){}if(!d)return;
let x=null;try{x=await IDB.get('draft-ppm');}catch(er){throw parkFail();}
if(x&&x.subId===d.subId)(x.photos||[]).forEach((ps,i)=>{const j=d.jobs&&d.jobs[i];if(!j||!ps)return;ps.forEach((pp,q)=>{const s=j.issues[q];if(s&&pp)s.photos=[0,1].map(p=>s.photos[p]||pp[p]||null);});});
const n=(d.jobs||[]).length;
entry={kind:'ppm',label:[d.fields&&d.fields.client,d.fields&&d.fields.site,n?n+' inspection'+(n>1?'s':''):'No inspections yet'].filter(Boolean).join(' · '),data:d,clear:clearPpmDraft};}
else{if(mode==='new'&&kind==='job')keepCaps();save(true);let d=null;try{d=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}if(!d)return;
let x=null;try{x=await IDB.get('draft-job');}catch(er){throw parkFail();}
if(x&&x.subId===d.subId){d.photos=(d.photos||[]).map((p,i)=>p||(x.photos||[])[i]||null);d.videos=x.videos||[];
if(x.photoOrig||d.photoOrig)d.photoOrig=Array.from({length:N},(_,i)=>(d.photoOrig||[])[i]||(x.photoOrig||[])[i]||null);}
entry={kind:'job',label:jobLabel(d.fields||{}),data:d,clear:clearDraft};}
entry.id='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);entry.at=Date.now();
const clear=entry.clear;delete entry.clear;
let all;try{all=await parkedAll(true);all.unshift(entry);await IDB.set('parked',all);}catch(er){throw parkFail();}
clear();
parked=all.map(p=>({id:p.id,kind:p.kind,label:p.label,at:p.at}));parkIndex();}
const workingHas=k=>k==='ppm'?ppmDraftHas():jobDraftHas();
async function openParked(id){
const e=(await parkedAll()).find(p=>p.id===id);if(!e){parked=parked.filter(p=>p.id!==id);parkIndex();renderHome();toast('That draft could not be found');return;}
if(workingHas(e.kind))await parkStored(e.kind);
let all;try{all=await parkedAll(true);}catch(er){toast('⚠️ Couldn’t read the drafts on this phone – try again');return;}
const d=e.data,sid=newSubId();let wrote=false;
if(e.kind==='ppm'){const st={fields:d.fields,jobs:(d.jobs||[]).map(j=>({wo:j.wo,asset:j.asset,motor:j.motor,procArea:j.procArea||'',itype:j.itype,ireason:j.ireason,task:j.task,note:j.note,extra:j.extra,
parts:cleanParts(j.parts),issues:(j.issues||[]).map(x=>({text:x.text,status:x.status,photos:[null,null],orig:x.orig||null})),ticketPhoto:null,ticketPhotoId:j.ticketPhotoId})),subId:sid};
try{localStorage.setItem(PPMKEY,JSON.stringify(st));}catch(er){}
wrote=await IDB.set('draft-ppm',{subId:sid,photos:(d.jobs||[]).map(j=>(j.issues||[]).map(x=>x.photos||[null,null])),tickets:(d.jobs||[]).map(j=>j.ticketPhoto||null)}).then(()=>true,()=>false);}
else{try{localStorage.setItem(KEY,JSON.stringify({fields:d.fields,photos:Array(N).fill(null),parts:d.parts,subId:sid}));}catch(er){}
wrote=await IDB.set('draft-job',{subId:sid,photos:d.photos||[],photoOrig:d.photoOrig||[],videos:d.videos||[]}).then(()=>true,()=>false);}
markDraft(e.kind,true);
if(wrote){const rest=all.filter(p=>p.id!==id);await IDB.set('parked',rest).catch(()=>{});parked=rest.map(p=>({id:p.id,kind:p.kind,label:p.label,at:p.at}));parkIndex();}
else toast('⚠️ Storage problem – the photos may not show. The draft is also kept under “On this phone”, so nothing is lost.');
openWorking(e.kind);}
async function deleteParked(id){let all;try{all=await parkedAll(true);}catch(e){toast('⚠️ Couldn’t read the drafts on this phone – nothing was deleted');return;}const rest=all.filter(p=>p.id!==id);await IDB.set('parked',rest);
parked=rest.map(p=>({id:p.id,kind:p.kind,label:p.label,at:p.at}));parkIndex();renderHome();}
function openWorking(k){if(selecting)endSelect();viewing=null;
if(k==='ppm'){kind='ppm';loadPpmDraft();setMode('new');}
else{if(mode==='view')videos=newVideos;kind='job';videos=[];loadDraft();setMode('new');renderVideos();}}
async function copyToNew(src,k,extra){
const f=Object.assign({},src);(k==='ppm'?PPMINFO:JOBINFO).forEach(x=>delete f[x]);Object.keys(f).forEach(x=>{if(/^j[2-4]_/.test(x)||/^pj\d+$/.test(x))delete f[x];});delete f.jobs;delete f.issuesV;delete f.kind;['permit','permitWriter','permitArea','permitUrl','permitExtra'].forEach(x=>delete f[x]);
const today=todayISO();
if(workingHas(k))await parkStored(k);
viewing=null;
if(k==='ppm'){clearPpmDraft();kind='ppm';mode='new';psubId=newSubId();fillP(f);pform.date.value=today;
pjobs=(extra.jobs||[]).map(j=>newJob({wo:j.wo,asset:j.asset||j.line,motor:j.motor||j.machine,procArea:j.procArea,itype:j.itype,ireason:j.ireason,task:j.task,note:j.note,extra:j.extra,ticketPhoto:j.ticketPhoto,ticketPhotoId:j.ticketPhotoId}));openK=null;setMode('new');renderJobs();psave(true);}
else{clearDraft();kind='job';mode='new';state={photos:Array(N).fill(null),sigs:{},parts:5,subId:newSubId()};setParts(extra.parts||1);fill(f);form.date.value=today;trimParts();showPhotos();
videos=[];newVideos=[];setMode('new');renderVideos();grow();save(true);}
markDraft(k,true);scrollTo(0,0);}
function ask(text,yes,no){return new Promise(res=>{const m=$('askModal');$('askText').textContent=text;$('askYes').textContent=yes||'OK';$('askNo').textContent=no||'Cancel';
const done=v=>{m.classList.remove('show');$('askYes').onclick=$('askNo').onclick=null;res(v);};$('askYes').onclick=()=>done(true);$('askNo').onclick=()=>done(false);m.classList.add('show');});}
const jobDraftHas=()=>{let d=null;try{d=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}return hasUserData(d);};
const ppmDraftHas=()=>{let p=null;try{p=JSON.parse(localStorage.getItem(PPMKEY)||'null');}catch(e){}return hasUserData(p);};
async function okToReplaceDraft(k){if(!(k==='ppm'?ppmDraftHas():jobDraftHas()))return true;
return ask('You already have a '+(k==='ppm'?'PPM sheet':'job report')+' draft on this phone that hasn\'t been saved. Replace it? The draft will be lost.','Replace draft','Keep my draft');}
function editSnapshot(){if(mode!=='edit'||!viewing)return null;const no=(viewData&&viewData.fields&&viewData.fields.reportNo)||'report';
if(kind==='ppm')return{id:viewing,kind:'ppm',no,at:Date.now(),rev:editRev,fields:collectP(),pjobs:JSON.parse(JSON.stringify(pjobs))};
keepCaps();return{id:viewing,kind:'job',no,at:Date.now(),rev:editRev,fields:collect(),photos:state.photos.slice(),photoIds:(state.photoIds||[]).slice(),parts:partsBody.children.length,
videos:videos.map(v=>({id:v.id||null,url:v.url||'',cap:v.cap||'',name:v.name||'',size:v.size||0,file:v.file||null,job:v.job||1}))};}
function editSave(now){if(mode!=='edit')return;editDirty=true;clearTimeout(editT);
const go=()=>{editT=null;editDirty=false;const s=editSnapshot();if(!s)return;editSnap={id:s.id,kind:s.kind,no:s.no,at:s.at};
try{localStorage.setItem(sk('mayday-edit'),JSON.stringify(editSnap));}catch(e){}IDB.set('edit',s).then(()=>storeWarn('edit',false),()=>storeWarn('edit',true));};
if(now===true)go();else editT=setTimeout(go,700);}
function editDrop(){clearTimeout(editT);editT=null;editDirty=false;editSnap=null;try{localStorage.removeItem(sk('mayday-edit'));}catch(e){}IDB.del('edit').catch(()=>{});}
['input','change'].forEach(ev=>{form.addEventListener(ev,()=>editSave());pform.addEventListener(ev,()=>editSave());});
pform.addEventListener('click',e=>{if(mode==='edit'&&e.target.closest('button'))editSave();});
form.addEventListener('click',e=>{if(mode==='edit'&&e.target.closest('button'))editSave();});
setInterval(()=>{if(mode==='edit'&&editDirty&&!editT)editSave(true);},4000);
async function resumeEdit(){const s=await IDB.get('edit').catch(()=>null);
if(!s){editDrop();renderHome();toast('Those changes could not be found on this phone');return;}
await openReport(s.id);if(viewing!==s.id||!viewData){toast('Could not open '+s.no+' – check signal and try again. Your changes are still kept.');return;}
editSnap=null;$('vEdit').click();if(s.rev!==undefined&&s.rev!==null)editRev=s.rev;
if(s.kind==='ppm'){fillP(s.fields);pjobs=s.pjobs||[];pk=Math.max(pk,...pjobs.map(j=>j.k||0));openK=null;renderJobs();}
else{state.photos=s.photos;state.photoIds=s.photoIds;setParts(s.parts);fill(s.fields);showPhotos();videos=s.videos||[];renderVideos();grow();}
editSave(true);toast('Your unsaved changes to '+s.no+' are back – press Save changes when you\'re done');}
function roEmpty(){
const view=mode==='view';
document.querySelectorAll('#form .f,#ppmForm .f').forEach(f=>{let empty=view;
if(view){if(f.querySelector('.photos,.vids,#jobs,table,.sig'))empty=false;
else f.querySelectorAll('input,textarea,select').forEach(i=>{if(i.type==='checkbox'||i.type==='radio'){if(i.checked)empty=false;}else if(i.type!=='file'&&i.type!=='hidden'&&String(i.value||'').trim())empty=false;});}
f.classList.toggle('roempty',empty);});
document.querySelectorAll('#form .pxw').forEach(w=>{const i=w.querySelector('[data-px]');w.classList.toggle('roempty',view&&!(i&&String(i.value||'').trim()));});document.querySelectorAll('#form .pxfold').forEach(d=>d.classList.toggle('roempty',view&&!d.querySelector('.pxw:not(.roempty)')));document.querySelectorAll('#form .sprow').forEach(r=>{const c=r.querySelector('input[type=checkbox]');r.classList.toggle('roempty',view&&!(c&&c.checked));});
document.querySelectorAll('#form section,#ppmForm section').forEach(sec=>{const fs_=sec.querySelectorAll('.f');
sec.classList.toggle('roempty',view&&fs_.length>0&&!sec.querySelector('#jobs,.photos,.vids,table')&&[...fs_].every(f=>f.classList.contains('roempty')));});
if(view)requestAnimationFrame(grow);
const ro=view&&kind!=='ppm';
const ph=$('photos').closest('section'),vs=$('videoSec'),pt=partsBody.closest('section');
ph.classList.toggle('roempty',ro&&!state.photos.some(Boolean));vs.classList.toggle('roempty',ro&&!videos.length);
pt.classList.toggle('roempty',ro&&![...partsBody.querySelectorAll('input')].some(i=>i.value.trim()));}
let emailAfter=false;
function sheet(open){$('moreSheet').hidden=!open;$('moreBack').hidden=!open;}
$('moreBtn').addEventListener('click',()=>sheet(true));$('barPdf').addEventListener('click',()=>$('pdfBtn').click());
$('moreBack').addEventListener('click',()=>sheet(false));$('moreClose').addEventListener('click',()=>sheet(false));
$('moreSheet').addEventListener('click',e=>{if(e.target.closest('button'))sheet(false);},true);
$('draftBtn').addEventListener('click',async()=>{const k=kind==='ppm'?'ppm':'job';markDraft(k,true);await parkStored(k);
viewing=null;setMode('home');toast('Saved to phone – open it again from Home');});
$('mCopy').addEventListener('click',async()=>{
if(mode==='view'){$('vCopy').click();return;}if(mode!=='new')return;
if(kind==='ppm'){const src=collectP(),jobs=pjobs.filter(jobHas).map(j=>({wo:j.wo,asset:j.asset,motor:j.motor,procArea:j.procArea||'',itype:j.itype,ireason:j.ireason,task:j.task,note:j.note,extra:j.extra,ticketPhoto:j.ticketPhoto,ticketPhotoId:j.ticketPhotoId}));markDraft('ppm',true);await parkStored('ppm');await copyToNew(src,'ppm',{jobs});}
else{keepCaps();const src=collect(),parts=partsBody.children.length;markDraft('job',true);await parkStored('job');await copyToNew(src,'job',{parts});}
renderHome();toast('📄 Copy started – the first one is saved as a draft on Home. Fill in the Job information for this one.');});
$('mEmail').addEventListener('click',()=>{if(mode==='view'){$('vEmail').click();return;}
if(mode!=='new')return;emailAfter=true;$('submitBtn').click();emailAfter=false;});
function pdfPayload(){
if(kind!=='ppm'){keepCaps();return{fields:collect(),photos:state.photos.map((p,i)=>state.photoIds&&state.photoIds[i]?'id:'+state.photoIds[i]:p),photoOrig:(state.photoOrig||[]).map((p,i)=>p?p:null)};}
const f=collectP();f.kind='ppm';f.issuesV=1;if(!f.completedDate)f.completedDate=todayISO();
const js=pjobs.filter(jobHas).map(j=>Object.assign({},j,{issues:j.issues.filter(issHas)}));
f.jobs=js.map(j=>{const n=j.issues.length;return{wo:j.wo,asset:j.asset,motor:j.motor,procArea:j.procArea||'',itype:j.itype,ireason:j.itype==='visual'?String(j.ireason||'').trim():'',
task:j.task||'',note:j.note||'',extra:j.extra||'',parts:cleanParts(j.parts),issues:j.issues.map(x=>x.text.trim()),issueStatuses:j.issues.map(x=>issStatus(x.status)),
notes:(j.issues.length?j.issues.map((x,q)=>(n>1?(q+1)+') ':'')+(x.text.trim()||'see photo')).join('\n'):(j.result==='issue'?'Issue marked – no details written':'')),result:jobResult(j),tk:j.tk||undefined,checks:j.checks||undefined};});
const ph=[].concat(...js.map(j=>{const a=[];for(let q=0;q<MAXISS;q++)for(let p=0;p<2;p++){const x=j.issues[q];a.push(!x?null:(x.photoIds&&x.photoIds[p]?'id:'+x.photoIds[p]:(x.photos[p]||null)));}return a;}));
return{fields:f,photos:ph,ticketPhotos:js.map(j=>j.ticketPhotoId?'id:'+j.ticketPhotoId:(j.ticketPhoto||null))};}
function saveFile(res){
if(res.html&&window.__demoOpenDoc){window.__demoOpenDoc(res.name,res.html);return;}
const bin=atob(res.b64||''),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
const url=URL.createObjectURL(new Blob([u8],{type:'application/pdf'}));
const a=document.createElement('a');a.href=url;a.download=res.name||'report.pdf';document.body.appendChild(a);a.click();a.remove();
setTimeout(()=>URL.revokeObjectURL(url),120000);toast('⬇️ '+(res.name||'PDF')+' downloaded');}
var PDF_KEEP=25,pdfQ=Promise.resolve();
const pdfUrlOf=id=>{const r=(reports||[]).find(x=>x.id===id);return r&&r.pdfUrl||'';};
async function pdfCacheGet(id){try{return await IDB.get('pdf:'+id);}catch(e){return null;}}
async function pdfCacheSet(id,res){if(!res||!res.b64)return;try{const u=/^https:/.test(res.url||'')?res.url:pdfUrlOf(id);const li=(reports||[]).find(x=>x.id===id);if(li&&u)li.pdfUrl=u;await IDB.set('pdf:'+id,{name:res.name,b64:res.b64,url:u,at:Date.now()});
let idx=(await IDB.get('pdfidx'))||[];idx=idx.filter(x=>x!==id);idx.push(id);while(idx.length>PDF_KEEP){const old=idx.shift();await IDB.del('pdf:'+old).catch(()=>{});}await IDB.set('pdfidx',idx);}catch(e){}}
const pdfFresh=(c,id)=>!!(c&&c.b64)&&(!pdfUrlOf(id)||c.url===pdfUrlOf(id));
function pdfPrefetch(id,changed){if(!id||!HAS_GS)return;pdfQ=pdfQ.then(async()=>{
if(changed){try{await IDB.del('pdf:'+id);}catch(e){}}else{const c=await pdfCacheGet(id);if(pdfFresh(c,id))return;}
if(!netOnline())return;try{const r=await gs('getPdf',id);await pdfCacheSet(id,r);}catch(e){}}).catch(()=>{});}
const pdfRace=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('NetworkError: timed out')),ms))]);
async function pdfOnPhone(why){if(!await ask(why+' You can make a copy on this phone instead: tap the share button, then Print (or Save to Files) and it saves as a PDF.','Make it on this phone','Cancel'))return;
closePdfModal();setTimeout(()=>window.print(),300);}
async function pdfStandard(){if(mode==='view'&&!viewing)return;
if(mode==='view'){const id=viewing;const c=await pdfCacheGet(id);
if(pdfFresh(c,id)){saveFile(c);closePdfModal();return;}
if(!netOnline()){if(c&&c.b64){saveFile(c);closePdfModal();toast('No signal – this is the copy saved on your phone (it may be from before the last change)');return;}
pdfOnPhone('No signal, and this PDF isn’t saved on this phone yet.');return;}
toast('Getting the PDF…');const job=gsUser('getPdf',id);job.then(r=>pdfCacheSet(id,r)).catch(()=>{});
try{const res=await pdfRace(job,30000);saveFile(res);closePdfModal();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');if(!isNet(m)){toast(m);return;}
if(c&&c.b64){saveFile(c);closePdfModal();toast('Weak signal – this is the copy saved on your phone');return;}
job.then(r=>{if(r&&r.b64)toast('The PDF for this report is ready now – tap Download PDF again');}).catch(()=>{});
pdfOnPhone('The signal is too weak to get the PDF right now (it will keep trying in the background).');}
return;}
if(!netOnline()){pdfOnPhone('No signal to make the PDF.');return;}
toast('Making the PDF…');const pl=pdfPayload();delete pl.photoOrig;
try{const res=await pdfRace(gs('previewPdf',pl),45000);saveFile(res);closePdfModal();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');if(isNet(m))pdfOnPhone('The signal is too weak to make the PDF right now.');else toast(m);}}
const PDF_SECS_JOB=[['Job Information','Job information'],['Client','Client & location'],['Job Details','Job details'],['Parts','Parts used'],['Safety','Safety & status'],['Videos','Videos'],['Photos','Photos'],['Report Completed By','Completed by']];
const PDF_SECS_PPM=[['Needs Attention','Needs attention list']];
const PDF_SECS_MULTI=[['Report Details','Report details'],['Permit','Permit & safety'],['Parts','Parts (in each job)'],['Photos','Photos (in each job)'],['Videos','Videos'],['Report Completed By','Completed by']];
const PDF_EDIT=[['requested','Work requested'],['workDone','Work carried out'],['cause','Root cause / issues found'],['further','Further work / recommendations']];
let pdfO=null;
function collectForPdf(){return mode==='view'&&viewData?(viewData.fields||{}):collect();}
function pdfJobList(f){f=f||{};const out=[{n:1,label:[f.machine,f.jobNo].filter(Boolean).join(' · ')||'(first job)'}];
for(let n=2;n<=4;n++){const o={};Object.keys(f).forEach(k=>{if(k.indexOf('j'+n+'_')===0)o[k.slice(3)]=f[k];});if(xjHas(o))out.push({n:n,label:[o.machine,o.jobNo].filter(Boolean).join(' · ')||'(no asset yet)'});}return out;}
function closePdfModal(){$('pdfModal').classList.remove('show');pdfO=null;}
function pdfPhotoList(){if(kind==='ppm'){const out=[];pjobs.filter(jobHas).forEach((j,ji)=>(j.issues||[]).slice(0,MAXISS).forEach((iss,q)=>[0,1].forEach(p=>{const src=iss.photos&&iss.photos[p];if(isPic(src))out.push({i:ji*PER+q*2+p,src});})));return out;}
return(state.photos||[]).map((p,i)=>isPic(p)?{i,src:p}:null).filter(Boolean);}
function openPdfModal(){if(!HAS_GS){window.print();return;}
pdfO=null;sheet(false);
$('pdfBody').innerHTML=`<p class="pdfhint">The client gets the standard PDF unless you change it here. Changes are only for this one download – the saved report doesn't change.</p>
      <button type="button" class="pdfbig primary" data-pdf="std">⬇️ Download PDF<small id="pdfStdSub">As the client normally gets it</small></button>
      <button type="button" class="pdfbig" data-pdf="custom">✎ Change before downloading<small>Leave bits out, pick photos, change the layout, add a note</small></button>`;
$('pdfModal').classList.add('show');
if(mode==='view'&&viewing){const id=viewing;pdfCacheGet(id).then(c=>{const s=$('pdfStdSub');if(s&&pdfFresh(c,id))s.textContent='Saved on this phone – opens straight away, even with no signal';else pdfPrefetch(id);});}}
function paintPdfOpts(){const f=kind==='ppm'?collectP():collect();
if(!pdfO){pdfO={hide:[],drop:[],photos:pdfPhotoList().map(p=>p.i),photoCols:'',photoSize:'',density:'',noteTitle:'Additional Information',note:'',fields:{}};PDF_EDIT.forEach(x=>pdfO.fields[x[0]]=f[x[0]]||'');}
const pjl=kind==='ppm'?[]:pdfJobList(f);const multi=pjl.length>1;
const secs=kind==='ppm'?PDF_SECS_PPM:(multi?PDF_SECS_MULTI:PDF_SECS_JOB);const pics=pdfPhotoList();
$('pdfBody').innerHTML=`<button type="button" class="pdfback" data-pdf="back">‹ Back</button>
      ${multi?`<div class="pdfsec"><b>Jobs on this PDF <small>untick a job to leave it out</small></b>${pjl.map(j=>`<label class="pdfchk pdfjob"><input type="checkbox" data-dropjob="${j.n}" ${pdfO.drop.indexOf(j.n)<0?'checked':''}><span><b>Job ${j.n}</b> ${esc(j.label)}</span></label>`).join('')}</div>`:''}
      <div class="pdfsec"><b>What goes in</b>${secs.map(s=>`<label class="pdfchk"><input type="checkbox" data-hide="${esc(s[0])}" ${pdfO.hide.indexOf(s[0])<0?'checked':''}><span>${esc(s[1])}</span></label>`).join('')}</div>
      ${pics.length?`<div class="pdfsec"><b>Photos <small>tap to leave one out</small></b><div class="pdfpics">${pics.map(p=>`<button type="button" class="pdfpic ${pdfO.photos.indexOf(p.i)>=0?'on':''}" data-pic="${p.i}"><img src="${safeSrc(p.src)}" alt=""><span>${pdfO.photos.indexOf(p.i)>=0?'✓':'✕'}</span></button>`).join('')}</div></div>`:''}
      <div class="pdfsec"><b>Layout</b>
        <div class="pdfrow"><span>Photos per row</span><div class="pdfseg">${[['','Normal'],['1','1'],['2','2'],['3','3']].map(o=>`<button type="button" data-k="photoCols" data-v="${o[0]}" class="${pdfO.photoCols===o[0]?'on':''}">${o[1]}</button>`).join('')}</div></div>
        <div class="pdfrow"><span>Photo size</span><div class="pdfseg">${[['','Normal'],['small','Small'],['large','Large']].map(o=>`<button type="button" data-k="photoSize" data-v="${o[0]}" class="${pdfO.photoSize===o[0]?'on':''}">${o[1]}</button>`).join('')}</div></div>
        <div class="pdfrow"><span>Text</span><div class="pdfseg">${[['','Normal'],['compact','Compact']].map(o=>`<button type="button" data-k="density" data-v="${o[0]}" class="${pdfO.density===o[0]?'on':''}">${o[1]}</button>`).join('')}</div></div></div>
      ${kind!=='ppm'?`<div class="pdfsec"><b>Change the wording <small>this PDF only</small></b>${PDF_EDIT.map(x=>`<label class="pdff"><span>${multi&&x[0]!=='further'?'Job 1 – ':''}${esc(x[1])}</span><textarea data-fld="${x[0]}" rows="3">${esc(pdfO.fields[x[0]]||'')}</textarea></label>`).join('')}</div>`:''}
      <div class="pdfsec"><b>Add a note</b><label class="pdff"><span>Heading</span><input type="text" data-note="title" value="${esc(pdfO.noteTitle)}"></label><label class="pdff"><span>Note</span><textarea data-note="text" rows="3" placeholder="e.g. Quote for the new bearing to follow">${esc(pdfO.note)}</textarea></label></div>
      <button type="button" class="pdfbig primary" data-pdf="go">⬇️ Download with these changes</button>`;}
async function pdfCustomGo(){if(!await needNet({msg:'Making a PDF needs an internet connection'}))return;const b=$('pdfBody').querySelector('[data-pdf="go"]');if(b){b.disabled=true;b.textContent='Making the PDF…';}
const all=pdfPhotoList().map(p=>p.i);
if(pdfO.drop&&pdfO.drop.length){const n=pdfJobList(collectForPdf()).length;if(pdfO.drop.length>=n){toast('Keep at least one job on the PDF');if(b){b.disabled=false;b.textContent='⬇️ Download with these changes';}return;}}
const opts={dropJobs:(pdfO.drop||[]).slice(),hide:pdfO.hide.slice(),photos:pdfO.photos.length===all.length?null:pdfO.photos.slice(),photoCols:pdfO.photoCols,photoSize:pdfO.photoSize,density:pdfO.density,note:{title:pdfO.noteTitle,text:pdfO.note},fields:kind==='ppm'?{}:pdfO.fields};
if(!opts.photos)delete opts.photos;
try{const pl=mode==='view'?null:pdfPayload();if(pl)delete pl.photoOrig;const res=await pdfRace(mode==='view'?gs('customPdf',viewing,null,opts):gs('customPdf',null,pl,opts),60000);saveFile(res);closePdfModal();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');toast(/customPdf|Unknown request/.test(m)?'The Google side needs the new code for this – deploy the latest Code.gs':(isNet(m)?'No signal – try again when you have signal':m));if(b){b.disabled=false;b.textContent='⬇️ Download with these changes';}}}
$('pdfBtn').addEventListener('click',()=>{if(mode==='view'&&!viewing)return;openPdfModal();});
$('pdfClose').addEventListener('click',closePdfModal);
$('pdfModal').addEventListener('click',e=>{if(e.target===$('pdfModal')){closePdfModal();return;}const b=e.target.closest('button');
if(!b){const dj=e.target.closest('input[data-dropjob]');if(dj){const n=+dj.dataset.dropjob;pdfO.drop=pdfO.drop.filter(x=>x!==n);if(!dj.checked)pdfO.drop.push(n);return;}const c=e.target.closest('input[data-hide]');if(c){const k=c.dataset.hide;pdfO.hide=pdfO.hide.filter(x=>x!==k);if(!c.checked)pdfO.hide.push(k);}return;}
if(b.dataset.pdf==='std')pdfStandard();else if(b.dataset.pdf==='custom')paintPdfOpts();else if(b.dataset.pdf==='back')openPdfModal();else if(b.dataset.pdf==='go')pdfCustomGo();
else if(b.dataset.pic!==undefined){const i=+b.dataset.pic;pdfO.photos=pdfO.photos.indexOf(i)>=0?pdfO.photos.filter(x=>x!==i):pdfO.photos.concat(i);paintPdfOpts();}
else if(b.dataset.k){pdfO[b.dataset.k]=b.dataset.v;paintPdfOpts();}});
$('pdfModal').addEventListener('input',e=>{const t=e.target;if(!pdfO)return;if(t.dataset.fld)pdfO.fields[t.dataset.fld]=t.value;else if(t.dataset.note==='title')pdfO.noteTitle=t.value;else if(t.dataset.note==='text')pdfO.note=t.value;});
try{if(localStorage.getItem(sk('mayday-dark'))==='1')document.body.classList.add('dark');}catch(e){}
$('darkToggle').checked=document.body.classList.contains('dark');
$('darkToggle').addEventListener('change',e=>{document.body.classList.toggle('dark',e.target.checked);try{localStorage.setItem(sk('mayday-dark'),e.target.checked?'1':'0');}catch(x){}});
function curForm(){return kind==='ppm'?pform:form;}
function setMode(m){setTimeout(()=>{try{chkPaint();partPaint();}catch(e){}try{asAfterMode(m);}catch(e){}try{opInit();}catch(e){}try{pvInit();}catch(e){}},0);setTimeout(()=>{try{if((m==='new'||m==='edit')&&netOnline()&&Date.now()-(JG.at||0)>6e5)jgFetch();jgRepaint();}catch(e){}},60);navGen++;const prevMode=mode,prevKind=kind;try{navTrack(prevMode,prevKind,m);}catch(e){}mode=m;closeTeams();if(prevMode!==m||prevKind!==kind)unfoldAll();const list=m==='list',edit=m==='edit',ppm=kind==='ppm',home=m==='home';
const sett=m==='settings';
const peek=m==='kbpeek';
if(!peek&&prevMode==='kbpeek'&&m!==(dbFromReport&&dbFromReport.mode))dbFromReport=null;
if($('dbRetBtn'))$('dbRetBtn').hidden=!(peek&&dbFromReport);document.body.classList.toggle('dbfromrep',!!(peek&&dbFromReport));
const admin=m==='admin',alock=m==='adminlock',adminish=admin||alock;
if($('adminLock'))$('adminLock').hidden=!alock;if($('adminView'))$('adminView').hidden=!admin;if($('missBox')&&m!=='new'&&m!=='edit')hideMissing();
$('listView').hidden=!list;$('homeView').hidden=!home;$('setView').hidden=!sett;if($('kbPeekView'))$('kbPeekView').hidden=!peek;form.hidden=list||home||sett||ppm||adminish||peek;pform.hidden=list||home||sett||adminish||!ppm||peek;document.querySelector('.bar').hidden=list||home||sett||adminish||peek;
$('tabHome').hidden=home;if($('tabBack'))$('tabBack').hidden=home;renderOutbox();document.body.classList.toggle('offhome',!home);if(!(m==='new'||m==='edit'||m==='view'))document.body.classList.remove('tabsui');
document.body.classList.remove('hubmode');document.body.classList.toggle('editing',edit);
if(m==='new'||edit)showStep(0,true);else document.body.classList.remove('athub');
if((m!==prevMode||kind!==prevKind)&&typeof tabSt!=='undefined'){tabSt[kind==='ppm'?'ppm':'job']={tab:'ov',j:1};}
if(home)renderHome();if(peek)kbRenderPeek();renderHub();
if((m==='new'||m==='edit')){dupAsked='';setTimeout(paintDup,50);}
if(m!==prevMode){dbxOpened=false;}if(typeof dbxSetOpen==='function')dbxSetOpen();
if((m==='new'||m==='edit')&&typeof hideHistNear==='function'){[form.asset].concat([...pform.querySelectorAll('.jasset,.jmotor')]).forEach(i=>{if(i&&!String(i.value||'').trim())hideHistNear(i);});}
photoSlots();
partsBody.querySelectorAll('tr').forEach(tr=>{tr.hidden=m==='view'&&![...tr.querySelectorAll('input')].some(i=>i.value.trim());});
document.body.classList.toggle('ro',m==='view');fs.disabled=pfs.disabled=(m==='view');
$('viewBanner').hidden=!(m==='view'||edit);
$('vEmail').hidden=$('vCopy').hidden=$('vEdit').hidden=!HAS_GS||edit;
$('vBack').textContent=edit?'Cancel':'Back';
$('submitBtn').hidden=!(HAS_GS&&(m==='new'||edit));{const L=edit?'Save changes':'Send report';if($('submitLab'))$('submitLab').textContent=L;else $('submitBtn').textContent=L;}
$('addPart').hidden=true;$('draftBtn').hidden=m!=='new';
$('newBtn').hidden=!(m==='new'||(m==='view'&&HAS_GS));$('newBtn').querySelector('span').textContent=m==='view'?'Delete report':'Clear form';
$('mEmail').hidden=!HAS_GS||edit;$('mEmail').querySelector('span').textContent=m==='new'?'Save & email report…':'Email report…';
$('mCopy').hidden=!(m==='new'||(m==='view'&&HAS_GS));$('pdfBtn').hidden=!HAS_GS;$('barPdf').hidden=!(HAS_GS&&m==='view');sheet(false);roEmpty();
[form,pform].forEach(fm=>{const rn=fm.reportNo;rn.readOnly=(m!=='edit')&&!(m==='new'&&rn.value);rn.placeholder=m==='new'?'Auto':'';});
$('rnHint').hidden=(m!=='new');pform.querySelector('.rnHint').hidden=(m!=='new');
if(!list)requestAnimationFrame(()=>{sizePads();grow();});
pform.classList.toggle('ppm-read',m==='view'&&ppm&&featOn('compactPpmView'));
if(ppm){['ppmVisit','ppmInsp','ppmNotes','ppmFinish','psafeSec'].forEach(id=>{const el=$(id);if(el)el.classList.remove('shut');});}
showSameDayBtns();syncTimePh();
const shown=home?$('homeView'):peek?$('kbPeekView'):list?$('listView'):sett?$('setView'):alock?$('adminLock'):admin?$('adminView'):ppm?pform:form;
if(shown&&!shown.hidden&&(prevMode!==m||prevKind!==kind)&&!reduceMotion()){shown.classList.remove('view-in');void shown.offsetWidth;shown.classList.add('view-in');}
if(!form.hidden&&typeof dbxPaint==='function')dbxPaint();
window.scrollTo(0,0);}
[form,pform].forEach(fm=>fm.reportNo.addEventListener('click',()=>{const rn=fm.reportNo;if(mode==='new'&&rn.readOnly){rn.readOnly=false;rn.placeholder='Your number';rn.focus();
toast('Type your own report number, or leave it blank for automatic');}}));
let newVideos=[];
function applyReportPhotos(r){if(!r||viewing!==r.id)return;
if(r.kind==='ppm'||kind==='ppm'){
const f=(viewData&&viewData.fields)||(r.fields)||{};
pjobs=(f.jobs||[]).map((j,i)=>jobFromSaved(j,i,r.photos,r.photoIds,f.issuesV,r.ticketPhotos,r.ticketPhotoIds));
openK=null;renderJobs();roEmpty();return;}
state={photos:(r.photos||[]).concat(Array(N).fill(null)).slice(0,N),photoIds:(r.photoIds||[]).concat(Array(N).fill(null)).slice(0,N),photoOrig:state.photoOrig||Array(N).fill(null),sigs:state.sigs||{},parts:r.parts||state.parts||5};
showPhotos();roEmpty();}
async function loadReportPhotos(id){
try{const media=await gs('getReportPhotos',id);if(viewing!==id||!media)return;
if(viewData){viewData.photos=media.photos;viewData.ticketPhotos=media.ticketPhotos;viewData.photosPending=false;}
applyReportPhotos({id,kind:kind,fields:viewData&&viewData.fields,photos:media.photos,photoIds:media.photoIds,ticketPhotos:media.ticketPhotos,ticketPhotoIds:media.ticketPhotoIds,parts:viewData&&viewData.parts});}
catch(e){}}
async function openReport(id){if(!HAS_GS){toast('This needs an internet connection');return;}if(!netOnline()){toast('This needs an internet connection');return;}if(mode==='new'&&kind==='job'){keepCaps();newVideos=videos;}const s=reports.find(x=>x.id===id)||{};viewing=id;viewData=null;
kind=s.kind==='ppm'?'ppm':'job';
$('viewText').textContent='Loading '+(s.reportNo||'report')+'…';
showOpenSkel(true,'Opening '+(s.reportNo||'report')+'…');
state={photos:Array(N).fill(null),sigs:{},parts:5};setParts(5);fill({});showPhotos();videos=[];setMode('view');renderVideos();
try{let r;try{r=await gs('getReport',id,{skipPhotos:true});}catch(e){r=await gs('getReport',id);}
if(viewing!==id)return;
if(!r){$('viewText').textContent='Report not found – it may have been deleted';showOpenSkel(false);['vEdit','vCopy','vEmail'].forEach(k=>{const b=$(k);if(b)b.hidden=true;});return;}
const pending=!!(r.photosPending||(r.photos||[]).some(isPend)||(r.ticketPhotos||[]).some(isPend));
if(r.kind==='ppm'){kind='ppm';const f=r.fields||{};fillP(f);
pjobs=(f.jobs||[]).map((j,i)=>jobFromSaved(j,i,r.photos,r.photoIds,f.issuesV,r.ticketPhotos,r.ticketPhotoIds));
openK=null;setMode('view');renderJobs();viewData=r;roEmpty();$('viewText').textContent=(f.reportNo||'PPM sheet')+(r.emailedTo?' · emailed':'');
showOpenSkel(false);learnSuggest(f);if(pending)await loadReportPhotos(id);return;}
if(kind!=='job'){kind='job';setMode('view');}
state={photos:(r.photos||[]).concat(Array(N).fill(null)).slice(0,N),photoIds:(r.photoIds||[]).concat(Array(N).fill(null)).slice(0,N),sigs:{},parts:r.parts||5};
setParts(r.parts);fill(r.fields||{});showPhotos();
videos=(r.videos||[]).map(v=>({id:v.id,url:v.url,cap:v.cap||'',name:'',size:0}));vidJobsLoad(r.fields||{});renderVideos();sizePads();grow();roEmpty();
viewData=r;
$('viewText').textContent=((r.fields&&r.fields.reportNo)||'Report')+(r.emailedTo?' · emailed':'');
showOpenSkel(false);learnSuggest(r.fields||{});setTimeout(partPaint,0);if(pending)await loadReportPhotos(id);
}catch(e){$('viewText').textContent='Could not load report';showOpenSkel(false);}}
$('tabNew').addEventListener('click',async()=>{if(typeof asChooserOn==='function'&&asChooserOn()){asShow('choose');return;}if(!jobDraftHas()&&ppmDraftHas()){openWorking('ppm');return;}if(!(mode==='new'&&kind==='job')&&jobDraftHas())await parkStored('job');openWorking('job');maybeStart();});
let scanAuto=false;
const PART_SHARED=['client','site','date','area','permit','permitWriter','permitArea','permitUrl','permitExtra','engineers','teamTicked','teamOther','safeHazText','safeHazards','safeCtrlText','safeControls','completedBy','clientEmail','bundle'];
function partBundle(){let b=(form.bundle&&form.bundle.value)||(pform.bundle&&pform.bundle.value)||'';if(!b)b='b'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
[form,pform].forEach(f=>{if(f.bundle&&f.bundle.value!==b){f.bundle.value=b;}});try{if(kind==='ppm')psave(true);else save(true);}catch(e){}return b;}
function partDraft(k){try{return JSON.parse(localStorage.getItem(k==='ppm'?PPMKEY:KEY)||'null');}catch(e){return null;}}
function partCount(k,b){const d=partDraft(k);if(!d||!d.fields||(b&&d.fields.bundle!==b))return 0;
if(k==='ppm')return(d.jobs||[]).filter(j=>j.wo||j.asset||j.motor).length;
const f=d.fields;let n=0;['',...[2,3,4].map(x=>'j'+x+'_')].forEach(p=>{if(String(f[p+'machine']||f[p+'jobNo']||f[p+'workDone']||'').trim())n++;});return n;}
function partOtherHas(k,b){return partCount(k,b)>0;}
async function partSwitch(target,opts){opts=opts||{};const b=partBundle();
const src=kind==='ppm'?collectP():collect();try{if(kind==='ppm')psave(true);else save(true);}catch(e){}
const d=partDraft(target);if(d&&d.fields&&d.fields.bundle!==b&&workingHas(target))await parkStored(target);
openWorking(target);
const cur=target==='ppm'?collectP():collect();const m=Object.assign({},cur);
PART_SHARED.forEach(k=>{if(src[k]!==undefined&&src[k]!==''&&(k==='bundle'||!String(cur[k]||'').trim()||cur.bundle!==b))m[k]=src[k];});m.bundle=b;
if(target==='ppm'){fillP(m);renderChips(pform);psave(true);renderJobs();}else{fill(m);renderChips(form);save(true);try{xjSync();}catch(e){}}
partPaint();if(!opts.quiet)toast(target==='ppm'?'Inspections on this report – same site and permit':'Jobs on this report – same site and permit');window.scrollTo(0,0);}
function partNext(k){setTimeout(async()=>{await partSwitch(k,{quiet:true});setTimeout(()=>$('submitBtn').click(),400);},700);}
var partLinks={};
function partBarHtml(k){if(mode==='view'){const b=String(((k==='ppm'?pform:form).bundle||{}).value||'');if(!b)return'';const L=partLinks[b];
if(!L){if(HAS_GS&&netOnline()){partLinks[b]='…';gs('bundleOf',b).then(r=>{partLinks[b]=r||[];partPaint();}).catch(()=>{delete partLinks[b];});}return'';}
const other=(Array.isArray(L)?L:[]).filter(x=>x.id!==viewing);if(!other.length)return'';
return`<div class="partlinks">${other.map(x=>`<div role="button" tabindex="0" class="plink" data-plink="${esc(x.id)}"><span>${x.kind==='ppm'?'📋':'🔧'}</span><span><b>${x.kind==='ppm'?'Inspections':'Jobs'} on this visit</b><small>${esc(x.reportNo)} – same report, its own PDF</small></span><span class="go">›</span></div>`).join('')}</div>`;}
if(mode!=='new')return'';const b=(k==='ppm'?pform:form).bundle.value;const nj=k==='job'?partNow('job'):partCount('job',b),np=k==='ppm'?partNow('ppm'):partCount('ppm',b);
return`<div class="partpills"><div role="button" tabindex="0" class="ppill${k==='job'?' on':''}" data-part="job"><span>🔧</span><b>Jobs</b><em>${nj||'＋'}</em></div><div role="button" tabindex="0" class="ppill${k==='ppm'?' on':''}" data-part="ppm"><span>📋</span><b>Inspections</b><em>${np||'＋'}</em></div></div>
${nj&&np?`<small class="partnote">One report, two PDFs – Save sends both.</small>`:''}`;}
function partNow(k){if(k==='ppm')return(pjobs||[]).filter(j=>j.wo||j.asset||j.motor).length;let n=0;['',...[2,3,4].map(x=>'j'+x+'_')].forEach(p=>{const g=x=>String((form.elements[p+x]||{}).value||'').trim();if(g('machine')||g('jobNo')||g('workDone'))n++;});return n;}
function partPaint(){document.querySelectorAll('[data-partbar]').forEach(s=>{s.innerHTML=s.dataset.partbar===kind?partBarHtml(s.dataset.partbar):'';});document.querySelectorAll('#ovPanel .partbar').forEach(s=>{s.innerHTML=partBarHtml(kind);});}
document.addEventListener('click',e=>{const l=e.target.closest('[data-plink]');if(l){e.preventDefault();openReport(l.dataset.plink);}},true);
document.addEventListener('click',e=>{const p=e.target.closest('[data-part]');if(!p)return;e.preventDefault();if(p.dataset.part===kind)return;partSwitch(p.dataset.part);},true);
let startOn=false;
var START_SHEET=false;
function maybeStart(){if(!START_SHEET)return;if(window.__demo&&!/[?&]start=1/.test(location.search))return;
if(mode!=='new'||kind!=='job')return;const v=n=>String((form[n]&&form[n].value)||'').trim();if(v('client')||v('site')||v('permit'))return;showStart();}
function startPaint(){const cv=form.client.value.trim(),sv=form.site.value.trim();const cl=clients.find(c=>c[0].toLowerCase()===cv.toLowerCase());
const cOther=!!cv&&!cl||$('stClientOther').dataset.open==='1';
$('stClient').innerHTML=clients.map(c=>`<button type="button" data-stc="${esc(c[0])}" class="${cl&&c[0]===cl[0]?'on':''}">${esc(c[0])}</button>`).join('')+`<button type="button" class="other${cOther?' on':''}" data-stc="">Other…</button>`;
$('stClientOther').hidden=!cOther;if(cOther&&document.activeElement!==$('stClientOther'))$('stClientOther').value=cl?'':cv;
const sites=cl?cl[1]:[];const sm=sites.find(x=>x.toLowerCase()===sv.toLowerCase());const sOther=(!!sv&&!sm)||$('stSiteOther').dataset.open==='1'||(cOther&&!!cv);
$('stSite').innerHTML=!cv?'<span class="shint">Pick the client first</span>':sites.map(x=>`<button type="button" data-sts="${esc(x)}" class="${sm===x?'on':''}">${esc(x)}</button>`).join('')+`<button type="button" class="other${sOther?' on':''}" data-sts="">Other…</button>`;
$('stSiteOther').hidden=!sOther;if(sOther&&document.activeElement!==$('stSiteOther'))$('stSiteOther').value=sm?'':sv;
$('stScan').hidden=!isWalkersForm(form);
if(document.activeElement!==$('stPermit'))$('stPermit').value=form.permit.value;if(document.activeElement!==$('stWriter'))$('stWriter').value=form.permitWriter.value;
let ex=null;try{ex=form.permitExtra.value?JSON.parse(form.permitExtra.value):null;}catch(e){}
const certs=((ex&&ex.hazards)||[]).filter(h=>!/authority to work|permit to work/i.test(h));
const rows=[['Type',ex&&ex.permitType],['Valid',ex&&(ex.startsOn||ex.expiresOn)&&((ex.startsOn||'?')+' – '+(ex.expiresOn||'?'))],['Job',ex&&ex.jobDetails],['Certificates',certs.join(', ')]].filter(r=>r[1]);
$('stInfo').hidden=!rows.length;$('stInfo').innerHTML=rows.map(r=>`<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')+(certs.length?'<small>Ticked in Safety for you</small>':'');
}
function showStart(){startOn=true;startPaint();$('startModal').classList.add('show');}
function endStart(){startOn=false;$('startModal').classList.remove('show');renderChips(form);syncPermitScan(form);xjSync();save(true);}
function stSet(n,v){form[n].value=v;if(n==='client'||n==='site')delete form[n].dataset.typing;form[n].dispatchEvent(new Event('input',{bubbles:true}));}
$('startModal').addEventListener('click',e=>{if(e.target===$('startModal'))return;const b=e.target.closest('button');if(!b)return;
if(b.dataset.stc!==undefined){const v=b.dataset.stc;$('stSiteOther').dataset.open='';if(!v){$('stClientOther').dataset.open='1';stSet('client','');stSet('site','');startPaint();$('stClientOther').focus();return;}
$('stClientOther').dataset.open='';const same=form.client.value===v;stSet('client',same?'':v);const cl=clients.find(c=>c[0]===v);if(!same&&form.site.value&&!(cl&&cl[1].includes(form.site.value)))stSet('site','');
if(!same&&cl&&cl[1].length===1)stSet('site',cl[1][0]);startPaint();return;}
if(b.dataset.sts!==undefined){const v=b.dataset.sts;if(!v){$('stSiteOther').dataset.open='1';stSet('site','');startPaint();$('stSiteOther').focus();return;}$('stSiteOther').dataset.open='';stSet('site',form.site.value===v?'':v);startPaint();return;}
if(b.id==='stScan'){$('startModal').classList.remove('show');openPermitScan(form);return;}
if(b.id==='stGo'||b.id==='stSkip')endStart();
if(b.id==='stGoScan'){endStart();partBundle();setTimeout(()=>{scanFor='job';scanJob=1;scanAuto=true;const fi=$('jobTicketFile')||document.querySelector('#form [data-scan="job"]');const btn=document.querySelector('#form [data-scan="job"]');if(btn)btn.click();},150);}
if(b.id==='stGoInsp'){endStart();partSwitch('ppm');}});
$('stClientOther').addEventListener('input',e=>{form.client.dataset.typing='1';form.client.value=e.target.value;startPaint();});
$('stSiteOther').addEventListener('input',e=>{form.site.dataset.typing='1';form.site.value=e.target.value;});
$('stPermit').addEventListener('input',e=>{form.permit.value=e.target.value;});
$('stWriter').addEventListener('input',e=>{form.permitWriter.value=e.target.value;});
if(window.__demo)window.__maydayShowStart=showStart;
$('tabPpm').addEventListener('click',async()=>{if(!(mode==='new'&&kind==='ppm')&&ppmDraftHas())await parkStored('ppm');openWorking('ppm');});
$('tabList').addEventListener('click',()=>{setMode('list');refresh();});
$('vBack').addEventListener('click',async()=>{if(mode==='edit'){if(editSnap&&editSnap.id===viewing&&!await ask('Throw away your changes to '+editSnap.no+'?','Throw away','Keep editing'))return;editDrop();openReport(viewing);return;}if(typeof sugFrom!=='undefined'&&sugFrom){const f=sugFrom;if(f.h){try{history.back();return;}catch(e){}}sugReturnTo();return;}
viewing=null;setMode('list');renderList();});
$('refresh').addEventListener('click',refresh);
function readCachedReports(){try{const d=JSON.parse(localStorage.getItem(LISTKEY)||'null');if(d&&Array.isArray(d.reports)){reports=d.reports;reportsCached=true;}}catch(e){}}
function writeCachedReports(){try{localStorage.setItem(LISTKEY,JSON.stringify({at:Date.now(),reports}));}catch(e){}}
function reportsLoadHtml(){return'<p class="rload empty"><span class="rspinner" aria-hidden="true"></span> '+(reportsSlow?'Still loading – taking longer than usual…':'Loading reports…')+'</p>';}
function reportsFailHtml(){return'<div class="rfail"><p>No connection, can\'t load reports right now</p><button type="button" class="rretry" data-retry-reports>Retry</button></div>';}
function reportsCacheHtml(){return'<p class="rcache">Showing last saved list</p>';}
function reportsHeadHtml(){
if(reportsStatus==='loading'&&!reportsCached)return reportsLoadHtml();
if(reportsStatus==='loading'&&reportsCached)return'<p class="rload hnone"><span class="rspinner" aria-hidden="true"></span> '+(reportsSlow?'Still loading…':'Loading reports…')+'</p>'+reportsCacheHtml();
if(reportsStatus==='offline')return reportsFailHtml()+(reportsCached?reportsCacheHtml():'');
return'';}
function updateCntLine(){const el=$('cntLine');if(!el)return;
if(reportsStatus==='ok'||reportsCached)el.innerHTML='<span id="cnt">'+reports.length+'</span> saved';
else if(reportsStatus==='offline')el.textContent='No connection';
else el.innerHTML='<span class="rspinner" aria-hidden="true"></span> Loading reports…';}
function showReportsUi(){updateCntLine();renderList();if(mode==='home')renderHome();}
async function refresh(){
if(!HAS_GS){reportsStatus='ok';showReportsUi();return;}
if(!netOnline()){reportsStatus='offline';showReportsUi();return;}
const gen=++reportsGen;
if(reportsStatus!=='ok'){reportsStatus='loading';showReportsUi();}
if(reportsTimer)clearTimeout(reportsTimer);
reportsTimer=setTimeout(()=>{if(gen===reportsGen&&reportsStatus==='loading'){reportsSlow=true;showReportsUi();}},8000);
try{
const list=await gs('listReports')||[];
if(gen!==reportsGen)return;
if(reportsTimer)clearTimeout(reportsTimer);
reports=list;reportsCached=false;reportsStatus='ok';reportsSlow=false;
writeCachedReports();updateClients();learnFromList();showReportsUi();showSameDayBtns();
}catch(e){
if(gen!==reportsGen)return;
if(reportsTimer)clearTimeout(reportsTimer);
if(reports.length)reportsCached=true;
reportsSlow=false;reportsStatus='offline';showReportsUi();
}}
function renderList(){const el=$('list');
if(!HAS_GS){el.innerHTML='<p class="empty">Shared reports aren\'t available here.</p>';return;}
updateCntLine();
const head=reportsHeadHtml();
if(reportsStatus!=='ok'&&!reportsCached){el.innerHTML=head||reportsLoadHtml();return;}
const norm=t=>String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,'').replace(/\d+/g,d=>String(+d));
const raw=$('q').value,fc=$('fClient').value,qAll=norm(raw),words=raw.split(/\s+/).map(norm).filter(Boolean);
const rows=reports.filter(r=>{if(listKind&&r.kind!==listKind)return false;if(fc&&(r.client||'')!==fc)return false;if(!qAll)return true;
const parts=[r.reportNo,r.jobNo,r.client,r.site,r.line,r.machine,r.engineers,r.area];const hay=norm(parts.join(' ')),each=parts.map(norm).join(' ');
return hay.includes(qAll)||words.every(w=>each.includes(w)||hay.includes(w));});
if(!reports.length){el.innerHTML=head+(reportsStatus==='ok'?'<p class="empty">No reports saved yet.<br>Start one from the Home screen and press Send report.</p>':'');return;}
if(!rows.length){el.innerHTML=head+'<p class="empty">No reports match that search.</p>';return;}
el.innerHTML=head+rows.map(r=>{const st=r.status||'';const d=r.date&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)?new Date(r.date+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):(r.date||'');
return`<button type="button" class="card${selected.has(r.id)?' sel':''}" data-id="${esc(r.id)}"><span class="tick"></span><div class="cbody"><div class="top"><span>${r.kind==='ppm'?'📋 ':''}${esc(r.reportNo||'—')} · ${esc(r.client||'No client')}</span><span class="pill ${st==='complete'?'':st||'none'}">${esc(STATUS[st]||'No status')}</span></div>
      <div class="meta">${esc(d)}${r.kind==='ppm'?(r.site?' · '+esc(r.site):'')+(r.machine?' · '+esc(r.machine):''):(r.line?' · Line: '+esc(r.line):'')+(r.machine?' · '+esc(r.machine):'')}</div>
      <div class="meta">${[r.jobNo?'Job '+esc(r.jobNo):'',esc(r.engineers||''),r.videos?'🎥 '+r.videos:''].filter(Boolean).join(' · ')}</div></div></button>`;}).join('');}
let selecting=false;const selected=new Set();
function updSel(){$('selCount').textContent=selected.size+' selected';$('selEmail').disabled=!selected.size;
$('list').querySelectorAll('.card').forEach(c=>c.classList.toggle('sel',selected.has(c.dataset.id)));}
function startSelect(){selecting=true;selected.clear();$('listView').classList.add('selecting');$('listBar').hidden=false;$('selBtn').hidden=true;updSel();}
function endSelect(){selecting=false;selected.clear();$('listView').classList.remove('selecting');$('listBar').hidden=true;$('selBtn').hidden=false;updSel();}
$('selBtn').addEventListener('click',startSelect);$('selCancel').addEventListener('click',endSelect);
$('selAll').addEventListener('click',()=>{const t=todayISO();
reports.filter(r=>r.date===t).forEach(r=>selected.add(r.id));updSel();if(!selected.size)toast('No reports dated today');});
$('selEmail').addEventListener('click',()=>{if(!selected.size)return;const ids=[...selected];
const rs=ids.map(id=>reports.find(r=>r.id===id)).filter(Boolean);
const ems=[...new Set(rs.map(r=>r.clientEmail).filter(Boolean))];
openEmail(ids,ems.join(', '),rs.map(r=>r.reportNo).join(', '));});
$('list').addEventListener('click',e=>{if(e.target.closest('[data-retry-reports]')){refresh();return;}const c=e.target.closest('.card');if(!c)return;
if(selecting){const id=c.dataset.id;selected.has(id)?selected.delete(id):selected.add(id);updSel();return;}
openReport(c.dataset.id);});
$('q').addEventListener('input',renderList);$('fClient').addEventListener('change',renderList);
function updateClients(){const sel=$('fClient'),cur=sel.value;const cs=[...new Set(reports.map(r=>r.client).filter(Boolean))].sort();
sel.innerHTML='<option value="">All clients</option>'+cs.map(c=>`<option>${esc(c)}</option>`).join('');sel.value=cs.includes(cur)?cur:'';}
let busy=false,saveGate=false;
$('submitBtn').addEventListener('click',async()=>{if(busy||saveGate)return;saveGate=true;try{if(kind==='ppm')return await ppmSubmit();return await jobSubmit();}finally{saveGate=false;}});
async function jobSubmit(){if(busy)return;
const f=collect();
hideMissing();
{const sx=sendIdsMissing(f);if(missingFor('job',f).length||sx.length){showMissing('job',f,sx);if(sx.length)toast('Pick the client and site, and fill in the asset (or job / WO no.), before sending');return;}}
if(!featOn('requiredChecks')){
if(!f.client&&!f.jobNo&&!f.workDone){showStep(1);toast('Fill in at least the client, job no. or work carried out');return;}
if(!f.status){const sb=$('statusBox');reveal(sb);sb.classList.add('missing');sb.scrollIntoView({behavior:'smooth',block:'center'});
toast('Pick a Job Status before submitting');return;}
}
{const dup=mode==='new'?sameDayDup():null;
if(dup&&dupAsked!==dup.id){if(!await ask(dup.reportNo+(dup.engineers?' ('+String(dup.engineers).split(',')[0]+')':'')+' is already a report on '+(f.machine||'this asset')+' today. Save this as another report anyway?','Save anyway','Go back'))return;dupAsked=dup.id;}}
if(!netOnline()){if(mode==='edit'){toast('This needs an internet connection to save changes to the server.');return;}
const go=await ask('This needs an internet connection. Save to this phone and it will send automatically when you have signal?','Keep on phone','Cancel');if(!go)return;}
const editing=(mode==='edit'),idleLabel=editing?'Save changes':'Send report';
busy=true;submitWaiting=true;const btn=$('submitBtn');btn.disabled=true;setSubmitLabel(editing?'Saving…':'Sending…');
try{
if(f.emailNow&&f.clientEmail&&!/^[^@\s]+@[^@\s]+\.[^@\s]+/.test(f.clientEmail)){toast("Client email doesn't look right");return;}
keepCaps();Object.assign(f,collect());
if(!editing){await submitNew({id:state.subId||newSubId(),kind:'job',label:'Job report · '+[f.client,f.line,f.machine].filter(Boolean).join(' · '),
fields:f,parts:partsBody.children.length,emailNow:!!f.emailNow,photos:state.photos.slice(),photoOrig:(state.photoOrig||[]).slice(),up:state.photos.map(()=>null),
videos:videos.filter(v=>v.file||v.id).map(v=>({file:v.file||null,name:v.name,size:v.size,cap:v.cap||'',id:v.id||null,job:v.job||1}))},btn);return;}
for(let i=0;i<videos.length;i++){const v=videos[i];if(v.id||!v.file)continue;
setSubmitLabel('Uploading video '+(i+1)+'… 0%');
try{v.id=await uploadVideo(v,i,p=>{setSubmitLabel('Uploading video '+(i+1)+'… '+p+'%');});}
catch(err){toast('Video '+(i+1)+' failed to upload – check signal and press Send report again (photos and text are safe)');return;}}
setSubmitLabel((editing?'Saving':'Sending')+(f.emailNow&&f.clientEmail?' & emailing…':'…'));
const payload={fields:f,parts:partsBody.children.length,emailNow:!!f.emailNow,videoIds:videos.map(v=>v.id).filter(Boolean),
photos:state.photos.map((p,i)=>state.photoIds&&state.photoIds[i]?'id:'+state.photoIds[i]:p),photoOrig:(state.photoOrig||[]).map((p,i)=>p?p:null)};
let res;
if(!state.subId)state.subId=newSubId();
if(editing){payload.id=viewing;payload.pdfLater=true;if(editRev!==null)payload.rev=editRev;res=await gs('updateReport',payload);noteKb(res);editDrop();editRev=null;}
else{payload.subId=state.subId;payload.pdfLater=true;res=await gs('submitReport',payload);noteKb(res);clearDraft();}
videos=[];
let msg='Report '+res.reportNo+(editing?' – changes saved':' sent');
if(res.pdf==='later')msg+=(res.emailed?'':' – PDF on its way');else if(!res.pdf)msg+=' – but the PDF failed';
else if(res.emailed)msg+=' & PDF emailed to '+res.emailed;
else if(res.emailError)msg+=' – email failed: '+res.emailError;
else msg+=' – PDF saved';
toast(msg+(mode==='new'?'':''));
{const g=navGen;await refresh();if(navGen===g)openReport(res.id);}
}catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');
const net=!m||/network|HTTP 0|failed to fetch|timed? ?out|connection/i.test(m);
if(net)toast(editing?'No signal – could not save to the server. Your changes are on this phone.':'No signal – saved to phone and will send automatically.');else saveErrShow(m);}
finally{busy=false;submitWaiting=false;hideSlowModal();btn.disabled=false;setSubmitLabel(idleLabel);}
}
async function submitNew(item,btn){const wantEmail=emailAfter;emailAfter=false;item.created=Date.now();item.status='waiting';rememberLast(item);
let stored=true;try{await IDB.put(item);}catch(e){stored=false;}
if(!stored){toast('This phone won\'t let the app save offline – sending now, keep signal');}
else{obItems=obItems.filter(i=>i.id!==item.id).concat([item]);renderOutbox();}
const resetForm=()=>{if(item.kind==='ppm'){clearPpmDraft();if(mode==='new'&&kind==='ppm')loadPpmDraft();}else{clearDraft();videos=[];if(mode==='new'&&kind==='job'){loadDraft();renderVideos();}}};
let res=null,fail='',net=false,later='';
if(stored){const r=await runOutbox({watch:item.id,step:s=>{setSubmitLabel(s);}});res=r.sent[item.id]||null;fail=r.failed[item.id]||'';later=(r.later&&r.later[item.id])||'';net=!res&&!fail;}
else{try{res=await sendItem(item,s=>{setSubmitLabel(s);});}catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');if(isNet(m))net=true;else fail=m;}}
const otherK=item.kind==='ppm'?'job':'ppm',bun=(item.fields||{}).bundle||'';const goOn=()=>bun&&partOtherHas(otherK,bun);
if(res){resetForm();
let msg=(item.kind==='ppm'?'Inspections ':'Report ')+res.reportNo+' sent';
if(goOn()){toast(msg+' – now saving the '+(otherK==='ppm'?'inspections':'jobs')+' on this report…');partNext(otherK);return;}
if(res.pdf==='later')msg+=(res.emailed?'':' – PDF on its way');else if(!res.pdf)msg+=' – but the PDF failed';else if(res.emailed)msg+=' & emailed to '+res.emailed;else if(res.emailError)msg+=' – email failed: '+res.emailError;else msg+=' – PDF saved';
toast(msg);{const g=navGen;await refresh();if(navGen===g)await openReport(res.id);}
if(wantEmail&&!res.emailed&&viewing===res.id&&viewData)$('vEmail').click();return;}
if(fail){if(stored){await IDB.rm(item.id).catch(()=>{});obItems=obItems.filter(i=>i.id!==item.id);renderOutbox();}
saveErrShow(fail);return;}
if(stored&&goOn()){resetForm();toast('No signal – saved to phone. Now the '+(otherK==='ppm'?'inspections':'jobs')+'…');partNext(otherK);return;}
if(stored){resetForm();if(mode==='new'){viewing=null;setMode('home');}toast((later?'Couldn’t send just now ('+plainErr(later).slice(0,80)+') – it’s saved on this phone and will try again by itself.':'No signal – saved to phone and will send automatically.')+(wantEmail?' Email it from All reports once it has gone.':''));window.scrollTo(0,0);}
else toast('No signal – saved to phone. Press Send report again when you have signal.');}
async function outboxToDraft(it){const ok_=it.kind==='ppm'?'ppm':'job';if(workingHas(ok_))await parkStored(ok_);
if(it.kind==='ppm'){clearPpmDraft();const f=it.fields||{};const ph=it.photos||[];
const d={fields:Object.assign({},f,{jobs:undefined}),jobs:(f.jobs||[]).map((j,i)=>{const nj=jobFromSaved(j,i,ph,null,f.issuesV,it.ticketPhotos,null);
return{wo:nj.wo,asset:nj.asset,motor:nj.motor,itype:nj.itype,ireason:nj.ireason,task:nj.task,note:nj.note,extra:nj.extra,
parts:cleanParts(nj.parts),issues:nj.issues.map(x=>({text:x.text,status:x.status,photos:x.photos})),ticketPhoto:nj.ticketPhoto};}),subId:newSubId()};
try{localStorage.setItem(PPMKEY,JSON.stringify(d));}catch(e){}
if(!await IDB.set('draft-ppm',{subId:d.subId,photos:d.jobs.map(j=>j.issues.map(x=>x.photos)),tickets:d.jobs.map(j=>j.ticketPhoto||null)}).then(()=>true,()=>false)){toast('⚠️ Storage problem – the report stays in the outbox so nothing is lost. Try again in a moment.');return;}
await IDB.rm(it.id).catch(()=>{});obItems=obItems.filter(i=>i!==it);renderOutbox();
viewing=null;kind='ppm';loadPpmDraft();setMode('new');}
else{clearDraft();const d={fields:it.fields,photos:it.photos,parts:it.parts,subId:newSubId()};
try{localStorage.setItem(KEY,JSON.stringify(Object.assign({},d,{photos:Array(N).fill(null)})));}catch(e){}
if(!await IDB.set('draft-job',{subId:d.subId,photos:it.photos,photoOrig:it.photoOrig||[],videos:(it.videos||[]).map((v,i)=>({file:v.file,name:v.name,size:v.size,cap:v.cap||'',job:v.job||vjOf(it,i)})).filter(v=>v.file)}).then(()=>true,()=>false)){toast('⚠️ Storage problem – the report stays in the outbox so nothing is lost. Try again in a moment.');return;}
await IDB.rm(it.id).catch(()=>{});obItems=obItems.filter(i=>i!==it);renderOutbox();
viewing=null;kind='job';videos=[];loadDraft();setMode('new');}
function vjOf(it,i){const l=String((it&&it.fields&&it.fields.videoJobs)||'').split('|');const n=Number(l[i])||1;return n>=1&&n<=4?n:1;}
$('outbox').classList.remove('openp');toast('Back in the form – fix it and press Send report again');}
$('vEdit').addEventListener('click',async()=>{if(!viewData){toast('Still loading – try again in a moment');return;}
if(editSnap&&editSnap.id!==viewing&&!await ask('You have unsaved changes to '+editSnap.no+'. Throw them away and edit this report instead?','Throw away','Keep them'))return;
if(editSnap&&editSnap.id!==viewing)editDrop();
editRev=(viewData&&viewData.rev!==undefined&&viewData.rev!==null)?viewData.rev:null;
curForm().emailNow.checked=false;setMode('edit');if(kind==='ppm'){openK=null;renderJobs();}else renderVideos();
$('viewText').textContent='Editing '+((viewData.fields&&viewData.fields.reportNo)||'report');});
const CARRY=['date','engineers','teamTicked','teamOther','client','site','contact','area','line','completedBy','clientEmail','emailNow','tStart','tFinish'];
$('vCopy').addEventListener('click',async()=>{if(!viewData){toast('Still loading – try again in a moment');return;}
const src=viewData.fields||{};
if(kind==='ppm'){const jobs=(src.jobs||[]).map((j,i)=>Object.assign({},j,{ticketPhoto:(viewData.ticketPhotos||[])[i]||null,ticketPhotoId:(viewData.ticketPhotoIds||[])[i]||null}));await copyToNew(src,'ppm',{jobs});toast('📄 Copy started – same details and inspections. Fill in the date and team.');return;}
await copyToNew(src,'job',{parts:viewData.parts||1});
toast('📄 Copy started – everything except the Job information. Fill that in for this job.');});
const em=$('emailModal');
let emailIds=[];
let eDraft=null;
function openEmail(ids,to,prev){emailIds=ids;eDraft=null;$('emailTitle').textContent=ids.length>1?'Email '+ids.length+' reports in one email':'Email report';
$('emailTo').value=to||'';$('emailPrev').textContent=prev||'';$('emailReset').hidden=true;
$('emailSubj').value='';$('emailBody').value='Loading the email…';$('emailSubj').disabled=$('emailBody').disabled=true;$('eSend').disabled=true;
em.classList.add('show');
gs('emailDraft',ids).then(d=>{if(emailIds!==ids)return;eDraft=d;$('emailSubj').value=d.subject;$('emailBody').value=d.body;requestAnimationFrame(()=>{const t=$('emailSubj');t.style.height='auto';t.style.height=(t.scrollHeight+2)+'px';});}).catch(e=>{if(emailIds!==ids)return;
$('emailBody').value='';toast(isNet(errMsg(e))?'No signal – write your message, it sends when you press Send with signal':errMsg(e));})
.finally(()=>{if(emailIds!==ids)return;$('emailSubj').disabled=$('emailBody').disabled=false;$('eSend').disabled=false;});}
const eChanged=()=>{$('emailReset').hidden=!eDraft||($('emailSubj').value===eDraft.subject&&$('emailBody').value===eDraft.body);};
$('emailSubj').addEventListener('input',eChanged);$('emailBody').addEventListener('input',eChanged);
$('emailReset').addEventListener('click',()=>{if(!eDraft)return;$('emailSubj').value=eDraft.subject;$('emailBody').value=eDraft.body;eChanged();});
$('vEmail').addEventListener('click',()=>{if(!viewData){toast('Still loading – try again in a moment');return;}
openEmail([viewing],(viewData.fields&&viewData.fields.clientEmail)||'',viewData.emailedTo?'Already sent to: '+viewData.emailedTo.replace(/\n/g,'; '):'');});
$('eCancel').addEventListener('click',()=>em.classList.remove('show'));
$('eSend').addEventListener('click',async()=>{const to=$('emailTo').value.trim();if(!to){toast('Enter an email address');return;}if(!await needNet({msg:'Sending email needs an internet connection'}))return;
const b=$('eSend');b.disabled=true;b.textContent='Sending…';
try{const r=await gs('emailReports',emailIds,to,{subject:$('emailSubj').value,body:$('emailBody').value});em.classList.remove('show');
toast((r.count>1?r.count+' reports':'PDF')+' emailed to '+r.to);
if(viewData&&emailIds.length===1&&emailIds[0]===viewing)viewData.emailedTo=(viewData.emailedTo?viewData.emailedTo+'\n':'')+r.to;
if(selecting)endSelect();}
catch(e){toast('Email failed: '+((e&&e.message)||e));}
finally{b.disabled=false;b.textContent='Send';}});
const modal=$('modal');
let delMode=false;
$('newBtn').addEventListener('click',()=>{delMode=(mode==='view');
const no=viewData&&viewData.fields&&viewData.fields.reportNo;
$('mText').textContent=delMode?'Delete '+(no||'this report')+' for everyone? Its photos, videos and PDF go to the Google Drive bin (recoverable for 30 days).':(kind==='ppm'?'Clear this PPM sheet and start a new blank one?':'Clear this report and start a new blank one?');
$('mOk').textContent=delMode?'Delete':'Clear';$('adminRow').hidden=true;$('adminPin').value='';$('mErr').textContent='';
modal.classList.add('show');});
$('mCancel').addEventListener('click',()=>modal.classList.remove('show'));
$('mOk').addEventListener('click',async()=>{
if(!delMode){modal.classList.remove('show');if(kind==='ppm'){clearPpmDraft();loadPpmDraft();toast('New blank PPM sheet');return;}clearDraft();videos=[];renderVideos();loadDraft();sizePads();toast('New blank report');return;}
const b=$('mOk');b.disabled=true;b.textContent='Deleting…';
try{const r=await gs('deleteReport',viewing,$('adminPin').value.trim()||adminTok());modal.classList.remove('show');
toast('Report '+r.deleted+' deleted');viewing=null;viewData=null;setMode('list');await refresh();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');
if(/ADMIN_PIN_REQUIRED/.test(m)){$('adminRow').hidden=false;$('mErr').textContent='Enter the admin password to delete.';scrollToEl($('adminPin'));}
else $('mErr').textContent=m||'Could not delete';}
finally{b.disabled=false;b.textContent='Delete';}});
$('addPart').addEventListener('click',()=>{if(kind==='ppm'){if(step!==2)showStep(2,true);addJob();return;}
if(step!==3&&document.body.classList.contains('hubmode'))showStep(3,true);addPartRow();save();const r=partsBody.lastElementChild;if(r)scrollToEl(r);});
$('addPartIn').addEventListener('click',()=>{addPartRow();save();const r=partsBody.lastElementChild;if(r)scrollToEl(r);});
document.addEventListener('click',e=>{if(e.target.closest('[data-clear]')&&mode==='new')$('newBtn').click();});
$('printBtn').addEventListener('click',()=>{grow();try{window.print();}catch(e){}});
window.addEventListener('beforeprint',grow);
const sb1=$('submitBtn'),sb2=$('submitBtn2');
const sb3=$('submitBtn3');
const mirror=()=>{[sb2,sb3].forEach(b=>{b.hidden=true;});};
new MutationObserver(mirror).observe(sb1,{attributes:true,childList:true,characterData:true,subtree:true});
sb2.addEventListener('click',()=>sb1.click());sb3.addEventListener('click',()=>sb1.click());
document.addEventListener('click',e=>{const f=e.target.closest('.f');if(!f||e.target.closest('input,select,textarea,button,label,.team,.checks,.sig'))return;
const el=f.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea');if(el&&!el.disabled&&!el.readOnly)el.focus();});
const SUGKEY=sk('mayday-suggest');
const SUG_FIELDS=['client','site','area','line','contact','asset','clientEmail'];
function tidyVal(s){return String(s||'').replace(/\s+/g,' ').trim();}
function loadSuggest(){try{return JSON.parse(localStorage.getItem(SUGKEY)||'{}')||{};}catch(e){return{};}}
function saveSuggest(o){try{localStorage.setItem(SUGKEY,JSON.stringify(o));}catch(e){}}
function learnSuggest(f){if(!f)return;const o=loadSuggest();
SUG_FIELDS.forEach(k=>{const v=tidyVal(f[k==='clientEmail'?'clientEmail':k]||f[k]);if(!v)return;
const key=k==='clientEmail'?'email':k;const arr=o[key]||[];
const low=v.toLowerCase();const next=[v].concat(arr.filter(x=>tidyVal(x).toLowerCase()!==low));
o[key]=next.slice(0,12);});
saveSuggest(o);}
function learnFromList(){const o=loadSuggest();
(reports||[]).forEach(r=>{['client','site','line','clientEmail'].forEach(k=>{
const v=tidyVal(r[k]);if(!v)return;const key=k==='clientEmail'?'email':k;
const arr=o[key]||[],low=v.toLowerCase();
if(!arr.some(x=>tidyVal(x).toLowerCase()===low))o[key]=[v].concat(arr).slice(0,12);
});});saveSuggest(o);}
function suggestValues(field){const key=field==='clientEmail'?'email':field;const o=loadSuggest();
const fromMem=o[key]||[];
const fromList=(reports||[]).map(r=>{
if(field==='client')return r.client;if(field==='site')return r.site;if(field==='line')return r.line;
if(field==='clientEmail')return r.clientEmail;return'';}).filter(Boolean);
const seen=new Set();const out=[];
fromMem.concat(fromList).forEach(v=>{const t=tidyVal(v);if(!t)return;const k=t.toLowerCase();if(seen.has(k))return;seen.add(k);out.push(t);});
return out.slice(0,8);}
function renderSuggest(inp){if(!inp||!inp.name||inp.disabled||mode==='view'){const box=inp&&inp.parentElement&&inp.parentElement.querySelector('.suggest');if(box)box.remove();return;}
const field=inp.name;if(!SUG_FIELDS.includes(field))return;
const q=tidyVal(inp.value).toLowerCase();
const official=field==='client'||field==='site'?[...((inp.form&&inp.form.querySelector('.chips[data-for="'+field+'"]'))||{querySelectorAll:()=>[]}).querySelectorAll('button[data-v]')].map(b=>b.dataset.v.toLowerCase()):[];
let vals=suggestValues(field).filter(v=>{
const low=v.toLowerCase();if(official.includes(low))return false;
if(q&&low===q)return false;if(q)return low.includes(q);return true;});
if(field==='client'||field==='site')vals=vals.filter(v=>!q?true:v.toLowerCase().includes(q));
let box=inp.parentElement.querySelector(':scope > .suggest');
if(!vals.length){if(box)box.remove();return;}
if(!box){box=document.createElement('div');box.className='suggest no-print';inp.insertAdjacentElement('afterend',box);}
box.innerHTML=vals.map(v=>'<button type="button" data-v="'+esc(v)+'">'+esc(v)+'</button>').join('');}
document.addEventListener('input',e=>{const inp=e.target;if(inp&&inp.matches&&inp.matches('input[name]'))renderSuggest(inp);});
document.addEventListener('focusin',e=>{const inp=e.target;if(inp&&inp.matches&&inp.matches('input[name]'))renderSuggest(inp);});
document.addEventListener('click',e=>{
const sg=e.target.closest('.suggest button');
if(sg){const box=sg.parentElement,wrap=box.parentElement,inp=wrap.querySelector('input,textarea');
if(inp){inp.value=sg.dataset.v||sg.textContent;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));}box.remove();return;}
const tb=e.target.closest('.qchips button');
if(tb&&tb.dataset.t){const name=tb.parentElement.dataset.time,fm=tb.closest('form'),el=fm&&fm.querySelector('[name="'+name+'"]');
if(el){el.value=tb.dataset.t;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));if(kind==='job')save();}return;}
const sn=e.target.closest('.qchips button[data-s]');
if(sn){const text=sn.dataset.s,area=sn.closest('.f,.jprobbox,form')&&(sn.parentElement.dataset.snippets==='jnotes'?sn.parentElement.previousElementSibling:sn.closest('.f')&&sn.closest('.f').querySelector('textarea[name="'+sn.parentElement.dataset.snippets+'"]'));
const ta=sn.parentElement.dataset.snippets==='jnotes'?sn.parentElement.parentElement.querySelector('textarea.jnotes'):(sn.closest('.f')&&sn.closest('.f').querySelector('textarea[name="'+sn.parentElement.dataset.snippets+'"]'));
if(ta){const cur=ta.value.trim();if(!cur)ta.value=text;else if(cur.toLowerCase().indexOf(text.toLowerCase())<0)ta.value=cur.replace(/\s*$/,'; ')+text;ta.dispatchEvent(new Event('input',{bubbles:true}));ta.dispatchEvent(new Event('change',{bubbles:true}));}return;}
const same=e.target.closest('.sameday');if(same){applySameDay(same.dataset.same||kind);return;}
});
const CFGKEY=sk('mayday-config');
const ADMTOK=sk('mayday-admin-token');
let APP_CFG=null;
try{APP_CFG=JSON.parse(localStorage.getItem(CFGKEY)||'null');}catch(e){APP_CFG=null;}
const FEAT_DEFAULTS={suggestions:true,sameDayPrefill:true,timeChips:true,faultSnippets:true,photoMarkup:true,assetHistory:true,requiredChecks:true,safeToStart:false,micButton:true,permitQr:true,ticketScanner:true,compactPpmView:true,requestedBy:false,aiTicket:true,aiVoice:true,aiTidy:true,aiPlate:true,aiPart:true,aiSummary:true,aiAsk:true,aiDupes:true,aiParts:true,aiNightly:true,tabLayout:true};
function featOn(k){if(k==='safeToStart')return false;if(k==='permitQr')return true;const f=(APP_CFG&&APP_CFG.features)||{};if(f[k]===false)return false;if(f[k]===true)return true;return FEAT_DEFAULTS[k]!==false;}
const JOB_FLABELS={notTestedWhy:'Reason not tested',client:'Client',site:'Site',contact:'Requested by',area:'Area',line:'Line',machine:'Asset',asset:'Asset No. / Motor',jobNo:'Job / WO no.',date:'Date',engineers:'Team on Job',tStart:'Time start',tFinish:'Time finish',jobType:'Job type',requested:'Work requested',workDone:'Work carried out',cause:'Root cause',permit:'Permit no.',permitWriter:'Permit writer',safety:'Safety',status:'Job status',handover:'Handover',further:'Further work',photos:'Photos',videos:'Videos',parts:'Parts & materials',completedBy:'Completed by',clientEmail:'Email PDF to'};
const PPM_FLABELS={client:'Client',site:'Site',area:'Area / department',date:'Date',permit:'Permit no.',permitWriter:'Permit writer',engineers:'Team on Job',completedBy:'Completed by',clientEmail:'Email PDF to'};
const FEAT_LABELS={suggestions:'Tap-to-pick suggestions',sameDayPrefill:'Same as last job today',photoMarkup:'Photo markup',assetHistory:'Asset / site history',requiredChecks:'Required-field checks before save',micButton:'Dictate button on long text',permitQr:'Scan permit QR',ticketScanner:'Scan job ticket',compactPpmView:'Compact PPM read view',requestedBy:'Show “Requested by” on the form',aiTicket:'AI: read job tickets',aiVoice:'AI: talk-to-type (🎤 on text boxes)',aiTidy:'AI: “Tidy up” button on text boxes',aiPlate:'AI: read nameplate photos',aiPart:'AI: read part labels',aiSummary:'AI: short summary on each asset',aiAsk:'AI: ask a question about an asset',aiDupes:'AI: find assets saved twice',aiParts:'AI: parts used before on this asset',aiNightly:'AI: nightly database check (job reports + PPM sheets)',tabLayout:'Tabs + overview layout (pictures along the top)'};
function defaultCfgClient(){return{v:1,features:Object.assign({},FEAT_DEFAULTS),fields:{job:{},ppm:{}},required:{job:['workDone','status','completedBy','tStart','tFinish'],ppm:[]},customBoxes:[],lists:{jobTypes:[{id:'type_breakdown',label:'Breakdown'},{id:'type_pm',label:'Planned maint.'},{id:'type_project',label:'Project / install'},{id:'type_fab',label:'Fabrication / welding'},{id:'type_other',label:'Other'}],partsCatalogue:[],faultSnippets:['Belt worn','Sprockets worn','Belt slack','Replace bearings','Wear strips worn'],timeChips:{tStart:['07:00','08:00','09:00'],tFinish:['14:00','16:00','16:30']}},pdf:{density:'comfortable',photoSize:'medium',photoCols:3,showSafety:true,showParts:true,showPermit:true,showSignatures:false,headerText:'',accent:'#c8102e'},style:{accent:'#c8102e',density:'comfortable',theme:'system',fontSize:'medium'}};}
if(!APP_CFG)APP_CFG=defaultCfgClient();
function cfgLabelFix(l){return/^\s*fault\s*reported\s*:?\s*$/i.test(String(l||''))?'Work requested':l;}
function cfgFixLabels(c){try{const f=c&&c.fields;if(f)Object.keys(f).forEach(k=>{const m=f[k]||{};Object.keys(m).forEach(id=>{if(m[id]&&m[id].label)m[id].label=cfgLabelFix(m[id].label);});});
((c&&c.customBoxes)||[]).forEach(b=>{if(b&&b.label)b.label=cfgLabelFix(b.label);});}catch(e){}return c;}
function cboxNamed(b){const l=String((b&&b.label)||'').trim();return!!l&&!/^(new field|custom field|field)$/i.test(l);}
cfgFixLabels(APP_CFG);
function isAdminUrl(){try{const q=new URLSearchParams(location.search);if(q.has('admin')||q.has('desk'))return true;const h=(location.hash||'').replace(/^#/,'').split('?')[0].split('/')[0];return h==='admin';}catch(e){return false;}}
function stripAdminUrl(){try{const u=new URL(location.href);u.searchParams.delete('admin');const h=(u.hash||'').replace(/^#/,'');if(h==='admin'||h.indexOf('admin')===0)u.hash='';history.replaceState(null,'',u.pathname+u.search+(u.hash||''));}catch(e){}}
function closeAdmin(){stripAdminUrl();if(mode==='admin'||mode==='adminlock'){viewing=null;setMode('home');}}
function adminTok(){try{const l=localStorage.getItem(ADMTOK);if(l)return l;const o=sessionStorage.getItem(ADMTOK);if(o){localStorage.setItem(ADMTOK,o);sessionStorage.removeItem(ADMTOK);return o;}return'';}catch(e){try{return sessionStorage.getItem(ADMTOK)||'';}catch(x){return'';}}}
function setAdminTok(t){try{if(t)localStorage.setItem(ADMTOK,t);else localStorage.removeItem(ADMTOK);}catch(e){}try{sessionStorage.removeItem(ADMTOK);}catch(e){}}
function applyAppConfig(){
const c=APP_CFG||defaultCfgClient(),st=c.style||{},pdf=c.pdf||{};
const accent=st.accent||pdf.accent||'#c8102e';
document.documentElement.style.setProperty('--accent',accent);
document.body.classList.toggle('density-compact',st.density==='compact');
document.body.classList.remove('size-small','size-large');
if(st.fontSize==='small'||st.fontSize==='large')document.body.classList.add('size-'+st.fontSize);
Object.keys(FEAT_DEFAULTS).forEach(k=>document.body.classList.toggle('feat-off-'+k,!featOn(k)));
document.body.classList.toggle('show-requested',featOn('requestedBy'));
applyFieldConfig();
applyListConfig();
renderCustomBoxes();
syncJobTypePick();
syncPartsSum();
applyThemeDefault();
syncContactVis();
if(typeof syncLegacyBlocks==='function')syncLegacyBlocks();
}
function applyThemeDefault(){
let pref=null;try{pref=localStorage.getItem(sk('mayday-dark'));}catch(e){}
if(pref==='1'||pref==='0')return;
const th=(APP_CFG&&APP_CFG.style&&APP_CFG.style.theme)||'system';
const dark=th==='dark'||(th==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);
document.body.classList.toggle('dark',dark);
const t=$('darkToggle');if(t)t.checked=dark;
}
function applyFieldConfig(){
const set=(root,kind)=>{
const map=(APP_CFG&&APP_CFG.fields&&APP_CFG.fields[kind])||{};
root.querySelectorAll('[data-field]').forEach(el=>{
const id=el.getAttribute('data-field'),cfg=map[id];
if(cfg&&cfg.label){const lab=el.querySelector('label,.lbl');if(lab){const req=lab.querySelector('.req');lab.textContent=cfgLabelFix(cfg.label);if(req)lab.appendChild(req);}}
const forceShow=kind==='job'&&id==='contact'&&(mode==='view'||mode==='edit')&&root.contact&&root.contact.value.trim();
if(cfg&&cfg.show===false&&!forceShow)el.hidden=true;else if(id!=='contact')el.hidden=false;
});
};
set(form,'job');set(pform,'ppm');
}
function applyListConfig(){
const lists=(APP_CFG&&APP_CFG.lists)||{};
const snips=lists.faultSnippets||[];
document.querySelectorAll('[data-snippets]').forEach(box=>{
if(!snips.length)return;
box.innerHTML=snips.map(s=>`<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('');
});
const tc=lists.timeChips||{};
[['tStart',tc.tStart],['tFinish',tc.tFinish]].forEach(([name,arr])=>{
if(!arr||!arr.length)return;
const box=document.querySelector('.qchips[data-time="'+name+'"]');
if(box)box.innerHTML=arr.map(t=>`<button type="button" data-t="${esc(t)}">${esc(t)}</button>`).join('');
});
}
function cacheConfig(c){APP_CFG=cfgFixLabels(c||defaultCfgClient());try{localStorage.setItem(CFGKEY,JSON.stringify(APP_CFG));}catch(e){}applyAppConfig();if(typeof aiPaint==='function')try{aiPaint();}catch(e){}try{renderHub();}catch(e){}}
async function refreshConfig(){if(!HAS_GS||!PIN){applyAppConfig();return;}try{const c=await gs('getConfig');cacheConfig(c);}catch(e){applyAppConfig();}}
function packFieldExtras(f,fm){
const boxes=((APP_CFG&&APP_CFG.customBoxes)||[]).filter(b=>b&&!b.hidden&&cboxNamed(b)&&(b.kind==='both'||b.kind===(fm===pform?'ppm':'job')||!b.kind));
const custom=Object.assign({},f.custom&&typeof f.custom==='object'&&!Array.isArray(f.custom)?f.custom:{});
boxes.forEach(b=>{const el=fm.querySelector('[name="custom__'+b.id+'"]');if(!el)return;const val=el.type==='checkbox'?(el.checked?'Yes':'No'):String(el.value||'').trim();
custom[b.id]={id:b.id,label:b.label||b.id,type:b.type||'text',value:val};});
if(f.custom&&typeof f.custom==='object')Object.keys(f.custom).forEach(id=>{if(!custom[id])custom[id]=f.custom[id];});
f.custom=custom;
const hz=(fm.safeHazards&&fm.safeHazards.value||'').split('|').map(x=>x.trim()).filter(Boolean);
const ct=(fm.safeControls&&fm.safeControls.value||'').split('|').map(x=>x.trim()).filter(Boolean);
f.safeToStart={hazards:hz,hazardsText:fm.safeHazText?String(fm.safeHazText.value||'').trim():'',controls:ct,controlsText:fm.safeCtrlText?String(fm.safeCtrlText.value||'').trim():''};
if(fm===form&&typeof subPermitPack==='function')subPermitPack(f,fm);
return f;
}
function unpackFieldExtras(fm,f){
f=f||{};
if(f.safeToStart){
const s=f.safeToStart;
if(fm.safeHazards)fm.safeHazards.value=(s.hazards||[]).join('|');
if(fm.safeControls)fm.safeControls.value=(s.controls||[]).join('|');
if(fm.safeHazText)fm.safeHazText.value=s.hazardsText||fm.safeHazText.value||'';
if(fm.safeCtrlText)fm.safeCtrlText.value=s.controlsText||fm.safeCtrlText.value||'';
}
if(f.custom){Object.keys(f.custom).forEach(id=>{const el=fm.querySelector('[name="custom__'+id+'"]');const v=f.custom[id];const val=v&&typeof v==='object'?v.value:v;if(!el||val==null||val==='')return;if(el.type==='checkbox')el.checked=/^yes$/i.test(String(val));else el.value=String(val);});}
syncLegacyBlocks(fm);
if(fm===form&&typeof subPermitUnpack==='function')subPermitUnpack(fm,f);
if(fm===form&&typeof wbPaintAll==='function')wbPaintAll();
}
function safeStartHas(s){if(!s||typeof s!=='object')return false;return!!(((s.hazards||[]).length)||String(s.hazardsText||'').trim()||((s.controls||[]).length)||String(s.controlsText||'').trim());}
function syncLegacyBlocks(fm){
if(!fm){syncLegacyBlocks(form);syncLegacyBlocks(pform);syncLegacyNotes();return;}
const sec=fm===pform?$('psafeSec'):(fm===form?$('safeSec'):null);
if(sec){
const s={hazards:(fm.safeHazards&&fm.safeHazards.value||'').split('|').map(x=>x.trim()).filter(Boolean),hazardsText:fm.safeHazText?String(fm.safeHazText.value||'').trim():'',controls:(fm.safeControls&&fm.safeControls.value||'').split('|').map(x=>x.trim()).filter(Boolean),controlsText:fm.safeCtrlText?String(fm.safeCtrlText.value||'').trim():''};
const has=safeStartHas(s),sum=sec.querySelector('.legacy-sum');
sec.hidden=!has;
if(sum){
if(!has)sum.innerHTML='';
else{
const hz=[].concat(s.hazards,s.hazardsText?[s.hazardsText]:[]);
const ct=[].concat(s.controls,s.controlsText?[s.controlsText]:[]);
sum.innerHTML='<div class="legacy-head">Safe to start</div><p class="legacy-hint">Saved with this report</p>'+(hz.length?'<div class="psrow"><span>Hazards</span><b>'+esc(hz.join(' · '))+'</b></div>':'')+(ct.length?'<div class="psrow"><span>Controls in place</span><b>'+esc(ct.join(' · '))+'</b></div>':'');
}
}
}
if(fm===pform)syncLegacyNotes();
}
function syncLegacyNotes(){
const sec=$('ppmNotes');if(!sec)return;
const val=pform.notes?String(pform.notes.value||'').trim():'';
const sum=sec.querySelector('.legacy-sum');
sec.hidden=!val;
if(sum)sum.innerHTML=val?'<div class="legacy-head">Notes</div><p class="legacy-hint">Saved with this sheet</p><div class="psrow"><b>'+esc(val)+'</b></div>':'';
}
function syncSafeChips(fm){}
function renderCustomBoxes(){
const boxes=(APP_CFG&&APP_CFG.customBoxes)||[];
const draw=(host,kind,fm)=>{
if(!host)return;
const list=boxes.filter(b=>b&&!b.hidden&&cboxNamed(b)&&(b.kind==='both'||b.kind===kind||!b.kind));
host.innerHTML=list.map(b=>{
const name='custom__'+b.id,lab=esc(b.label||'Field'),req=b.required?' <span class="req">* required</span>':'';
if(b.type==='longtext')return`<div class="f full" data-cbox="${esc(b.id)}"><label>${lab}${req}</label><div class="micwrap"><textarea name="${name}"></textarea><button type="button" class="micbtn no-print" data-mic="${name}" aria-label="Dictate">🎤</button></div></div>`;
if(b.type==='yesno')return`<div class="f full" data-cbox="${esc(b.id)}"><label>${lab}${req}</label><div class="checks"><label><input type="checkbox" name="${name}">Yes</label></div></div>`;
if(b.type==='number')return`<div class="f full" data-cbox="${esc(b.id)}"><label>${lab}${req}</label><input type="number" name="${name}" inputmode="decimal"></div>`;
if(b.type==='dropdown'){const opts=['<option value=""></option>'].concat((b.options||[]).map(o=>`<option>${esc(o)}</option>`)).join('');return`<div class="f full" data-cbox="${esc(b.id)}"><label>${lab}${req}</label><select name="${name}">${opts}</select></div>`;}
return`<div class="f full" data-cbox="${esc(b.id)}"><label>${lab}${req}</label><input type="text" name="${name}"></div>`;
}).join('');
};
draw($('jobCustom'),'job',form);draw($('ppmVisitCustom'),'ppm',pform);draw($('ppmCustom'),'ppm',pform);
}
function fieldLabel(kind,id){const map=kind==='ppm'?PPM_FLABELS:JOB_FLABELS;const cfg=((APP_CFG&&APP_CFG.fields&&APP_CFG.fields[kind])||{})[id];return cfgLabelFix((cfg&&cfg.label)||map[id]||id);}
function requiredIds(kind){
const set={};
((APP_CFG&&APP_CFG.required&&APP_CFG.required[kind])||[]).forEach(id=>set[id]=true);
const fmap=(APP_CFG&&APP_CFG.fields&&APP_CFG.fields[kind])||{};
Object.keys(fmap).forEach(id=>{if(fmap[id]&&fmap[id].required)set[id]=true;});
((APP_CFG&&APP_CFG.customBoxes)||[]).forEach(b=>{if(b&&b.required&&!b.hidden&&cboxNamed(b)&&(b.kind==='both'||b.kind===kind||!b.kind))set['custom__'+b.id]=true;});
return Object.keys(set).filter(id=>id!=='safeToStart'&&id!=='notes');
}
function valueMissing(f,id){
if(id==='safeToStart'||id==='notes')return false;
if(id==='jobType')return!(f.type_breakdown||f.type_pm||f.type_project||f.type_fab||f.type_other);
if(id==='status')return!f.status;
if(typeof wbIsHidden==='function'&&wbIsHidden(f,'',id))return false;
const v=f[id];
if(v===true||v===false)return!v;
return!String(v==null?'':v).trim();
}
function missingIds(kind,f){
const out=[];
if(featOn('requiredChecks')){
const req=requiredIds(kind);req.filter(id=>valueMissing(f,id)).forEach(id=>out.push(id));
if(kind==='job'&&typeof xjCount==='function')for(let n=2;n<=xjCount()+1;n++)['tStart','tFinish','workDone','status'].forEach(id=>{if(req.indexOf(id)<0)return;if(typeof wbIsHidden==='function'&&wbIsHidden(f,'j'+n+'_',id))return;const v=f['j'+n+'_'+id];if(!String(v==null?'':v).trim())out.push('j'+n+'_'+id);});
}
if(kind==='job'){const ntw=p=>f[p+'tested']==='no'&&!String(f[p+'notTestedWhy']==null?'':f[p+'notTestedWhy']).trim();
if(ntw(''))out.push('notTestedWhy');
if(typeof xjCount==='function')for(let n=2;n<=xjCount()+1;n++)if(ntw('j'+n+'_'))out.push('j'+n+'_notTestedWhy');}
return out;
}
function sendIdsMissing(f){if(typeof mjAs==='function'&&mjAs())return[];const v=k=>String((f&&f[k])==null?'':f[k]).trim();const out=[];
if(!v('client'))out.push('client');if(!v('site'))out.push('site');if(!v('asset')&&!v('machine')&&!v('jobNo'))out.push('asset');return out;}
function missLabel(kind,id){if(id==='asset'&&kind==='job')return'Asset – machine or asset no. (or job / WO no.)';const m=String(id).match(/^j(\d)_(.+)$/);if(m)return'Job '+m[1]+' – '+(fieldLabel(kind,m[2])||m[2]);return fieldLabel(kind,id.replace(/^custom__/,''))||id;}
function missingFor(kind,f){return missingIds(kind,f).map(id=>missLabel(kind,id));}
function fieldEl(kind,id){
const root=kind==='ppm'?pform:form;
const xm=String(id).match(/^j(\d)_(.+)$/);if(xm){const c=typeof xjCardOf==='function'&&xjCardOf(+xm[1]);if(c){c.classList.remove('xjshut');const el=c.querySelector('[name="'+id+'"]');return el&&(el.closest('.f')||el.closest('.grid')||el);}}
if(id==='status')return $('statusBox')||root.querySelector('[data-field="status"]');
if(id==='jobType')return $('jobTypePick')||root.querySelector('[data-field="jobType"]');
if(id==='safeToStart')return(kind==='ppm'?$('psafeSec'):$('safeSec'))||root.querySelector('[data-field="safeToStart"]');
if(String(id).indexOf('custom__')===0)return root.querySelector('[name="'+id+'"]')||root.querySelector('[data-cbox="'+id.slice(8)+'"]');
const wrap=root.querySelector('[data-field="'+id+'"]');
if(wrap)return wrap;
return root.querySelector('[name="'+id+'"]');
}
function showMissing(kind,f,extra){
const ids=missingIds(kind,f).concat(extra||[]).filter((x,i,a)=>a.indexOf(x)===i),list=ids.map(id=>missLabel(kind,id));
const box=$('missBox'),ul=$('missList');
if(ids.length&&typeof tabsOn==='function'&&tabsOn()){const w=missWhere(kind,ids[0]);tabGo(kind==='ppm'?'ppm':'job',w.tab,w.j);}
(kind==='ppm'?pform:form).querySelectorAll('.need').forEach(el=>el.classList.remove('need'));
let first=null;
ids.forEach(id=>{
const el=fieldEl(kind,id);if(!el)return;
const mark=el.closest('.f,[data-field],#statusBox,#safeSec,#psafeSec,.job')||el;
mark.classList.add('need');if(id==='status')mark.classList.add('missing');
reveal(mark);if(!first)first=mark;
});
if(!box||!ul){toast('Fill in: '+list.join(', '));if(first)scrollToEl(first);return;}
ul.innerHTML=list.map(x=>'<li>'+esc(x)+'</li>').join('');
box.hidden=false;
scrollToEl(first||box);
toast('Fill in the missing items before saving the report');
}
function hideMissing(){const box=$('missBox');if(box)box.hidden=true;[form,pform].forEach(fm=>{if(fm)fm.querySelectorAll('.need').forEach(el=>el.classList.remove('need'));});}
function syncContactVis(){
const el=form.querySelector('.fld-contact');if(!el)return;
const has=!!(form.contact&&form.contact.value.trim());
el.classList.toggle('has-val',has);
}
function syncJobTypePick(){
const b=$('jobTypePick');if(!b)return;
const types=((APP_CFG&&APP_CFG.lists&&APP_CFG.lists.jobTypes)||[]).filter(t=>form[t.id]&&form[t.id].checked).map(t=>t.label);
if(!types.length){['type_breakdown','type_pm','type_project','type_fab','type_other'].forEach((id,i)=>{if(form[id]&&form[id].checked)types.push((['Breakdown','Planned maint.','Project / install','Fabrication / welding','Other'])[i]);});}
b.textContent=types.length?types.join(', '):'Tap to choose…';
}
function openTypeSheet(){
if(mode==='view')return;
const hold=$('typeOpts'),types=((APP_CFG&&APP_CFG.lists&&APP_CFG.lists.jobTypes)||[]);
const list=types.length?types:[{id:'type_breakdown',label:'Breakdown'},{id:'type_pm',label:'Planned maint.'},{id:'type_project',label:'Project / install'},{id:'type_fab',label:'Fabrication / welding'},{id:'type_other',label:'Other'}];
hold.innerHTML=list.map(t=>`<label><input type="checkbox" data-tid="${esc(t.id)}" ${form[t.id]&&form[t.id].checked?'checked':''}>${esc(t.label)}</label>`).join('');
$('typeSheet').hidden=false;
}
function closeTypeSheet(){
$('typeOpts').querySelectorAll('input[data-tid]').forEach(inp=>{if(form[inp.dataset.tid])form[inp.dataset.tid].checked=inp.checked;});
$('typeSheet').hidden=true;syncJobTypePick();save();
}
function partsFromForm(){const rows=[];[...partsBody.querySelectorAll('tr')].forEach(tr=>{const i=[...tr.querySelectorAll('input')];const name=(i[0]&&i[0].value||'').trim(),no=(i[1]&&i[1].value||'').trim(),qty=(i[2]&&i[2].value||'').trim(),bin=(i[3]&&i[3].value||'').trim();if(name||no||qty||bin){const r={name,partNo:no,qty};if(bin)r.bin=bin;rows.push(r);}});return rows;}
function writePartsToForm(rows){setParts(Math.max(1,rows.length||1));[...partsBody.querySelectorAll('tr')].forEach((tr,i)=>{const r=rows[i]||{};const inp=tr.querySelectorAll('input');if(inp[0])inp[0].value=r.name||r.desc||'';if(inp[1])inp[1].value=r.partNo||r.no||'';if(inp[2])inp[2].value=r.qty||'';if(inp[3])inp[3].value=r.bin||'';});syncPartsSum();save();}
function syncPartsSum(){const el=$('partsSum');if(!el)return;const rows=partsFromForm();el.innerHTML=rows.length?('<ul>'+rows.map(r=>'<li>'+esc([r.name,r.partNo,r.qty&&('× '+r.qty),r.bin&&('bin '+r.bin)].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>'):'<p class="shint" style="margin:0">No parts added yet.</p>';}
function openPartsPage(){
if(mode==='view')return;
const rows=partsFromForm();
renderPartRows(rows);
$('partsSheet').hidden=false;
}
function renderPartRows(rows){
const hold=$('partRows');
hold.innerHTML=rows.map((r,i)=>`<div class="prow pr4" data-i="${i}"><input type="text" class="pn" value="${esc(r.name||'')}" placeholder="Description"><input type="text" class="pno" value="${esc(r.partNo||'')}" placeholder="Part no."><input type="text" class="pb" value="${esc(r.bin||'')}" placeholder="Bin location"><input type="text" class="pq" inputmode="decimal" value="${esc(r.qty||'')}" placeholder="Qty"><button type="button" class="ascan pr" aria-label="Remove">×</button></div>`).join('')||'<p class="shint">Nothing added yet.</p>';
}
function readPartRows(){return[...$('partRows').querySelectorAll('.prow')].map(row=>({name:row.querySelector('.pn').value.trim(),partNo:row.querySelector('.pno').value.trim(),qty:row.querySelector('.pq').value.trim(),bin:row.querySelector('.pb').value.trim()})).filter(r=>r.name||r.partNo||r.qty||r.bin).map(r=>{if(!r.bin)delete r.bin;return r;});}
function closePartsPage(){writePartsToForm(readPartRows());$('partsSheet').hidden=true;}
function canWebSpeech(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return false;const ua=navigator.userAgent||'';const ios=/iP(hone|ad|od)/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);if(ios)return false;return true;}
function aiPickPhoto(){return new Promise((res)=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.setAttribute('capture','environment');i.style.display='none';document.body.appendChild(i);
i.onchange=async()=>{const f=i.files&&i.files[0];i.remove();if(!f)return res(null);try{res(await shrinkURL(await readFile(f),1600,.82));}catch(e){toast('Could not load that photo');res(null);}};i.click();});}
const dbAiSum={};let dbAiAns={};
function dbAiBlock(m){const s=dbAiSum[m.id];const a=dbAiAns[m.id];
return`<div class="aisum" data-ai="aiSummary" style="--aid:block" id="dbAiSum">${s&&s.text?`<b>✨ In short</b><p>${esc(s.text)}</p>`:s&&s.loading?'<b>✨ In short</b><p class="dbmuted"><span class="rspinner" aria-hidden="true"></span> Reading the history…</p>':''}</div>
      <details class="aiask" data-ai="aiAsk" style="--aid:block" ${a?'open':''}><summary>✨ Ask about this asset</summary>
        <div class="aiaskin"><input type="text" id="dbAskQ" placeholder="e.g. What bearings are fitted? When was the belt last changed?" value="${esc(a&&a.q||'')}" enterkeyhint="send"><button type="button" class="dbbtn primary small2" data-db="aiask">Ask</button></div>
        ${a?`<div class="aians">${a.loading?'<span class="rspinner" aria-hidden="true"></span> Looking through the records…':esc(a.text)}</div>`:''}</details>`;}
async function dbAiLoadSum(m){if(!m||!m.id||!aiOkNow('aiSummary'))return;const nLog=(dbM&&dbM.machine&&dbM.machine.id===m.id&&dbM.log?dbM.log.length:0)||m.nLog||0;
const key=m.id+':'+nLog;const s=dbAiSum[m.id];if(s&&(s.key===key||s.loading))return;
if(nLog<2)return;
dbAiSum[m.id]={key:key,loading:true};const el=$('dbAiSum');if(el)el.innerHTML='<b>✨ In short</b><p class="dbmuted"><span class="rspinner" aria-hidden="true"></span> Reading the history…</p>';
try{const r=await gs('aiAssetSummary',m.id);dbAiSum[m.id]={key:key,text:(r&&r.text)||''};}catch(e){dbAiSum[m.id]={key:key,text:''};}
const el2=$('dbAiSum');if(el2&&dbRoot().dataset.scr==='machine')el2.innerHTML=dbAiSum[m.id].text?`<b>✨ In short</b><p>${esc(dbAiSum[m.id].text)}</p>`:'';}
async function dbAiAsk(){const top=dbStack[dbStack.length-1];const id=top&&top[1];const q=($('dbAskQ')&&$('dbAskQ').value||'').trim();if(!id||!q){toast('Type a question first');return;}
if(!(await aiOk('aiAsk'))){toast(netOnline()?'Ask is switched off':'Needs signal');return;}
dbAiAns[id]={q:q,loading:true};dbPaintMachine();
try{const r=await gs('aiAskAsset',id,q);dbAiAns[id]={q:q,text:(r&&r.answer)||'No answer'};}catch(e){dbAiAns[id]={q:q,text:'No reply from the AI – try again.'};}
if(dbRoot().dataset.scr==='machine')dbPaintMachine();}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='dbAskQ'){e.preventDefault();dbAiAsk();}});
let dbPlate=null;
async function dbAiPlate(){const pick=aiPickPhoto();if(!(await aiOk('aiPlate'))){toast('Needs signal');return;}const img=await pick;if(!img)return;
toast('Reading the nameplate…');
try{const r=await gs('aiReadPlate',img);dbPlate=(r&&r.items)||[];if(!dbPlate.length){toast('Couldn’t read anything – try a closer, sharper photo');return;}
const s=aiSheet();const box=s.querySelector('.hsin');s.classList.add('show');
box.innerHTML=`<h3>📷 Found on the nameplate${r.kind?' ('+esc(r.kind)+')':''}</h3><p class="hsb">Untick anything that’s wrong.</p><div class="aiitems">${dbPlate.map((x,i)=>`<label class="aiitem"><input type="checkbox" data-pi="${i}" checked><span><b>${esc(x.label)}</b> ${esc(x.value)}</span></label>`).join('')}</div>
        <div class="aibtns"><button type="button" class="hsok ghost" data-aix="cancel">Cancel</button><button type="button" class="hsok" data-aix="add">Add to details</button></div>`;
box.onclick=e=>{const b=e.target.closest('[data-aix]');if(!b)return;if(b.dataset.aix==='add'){const keep=[...box.querySelectorAll('[data-pi]')].filter(c=>c.checked).map(c=>dbPlate[+c.dataset.pi]);
if(dbForm&&dbForm.det){keep.forEach(x=>{const k=DB_DETAILS.find(d=>dbNorm(d)===dbNorm(x.label))||x.label;dbForm.det[k]=x.value;});dbPaintEdit();toast(keep.length+' detail'+(keep.length===1?'':'s')+' added – tap Save details');}}
aiClose();};}
catch(e){toast(/AI_OFF/.test(errMsg(e))?'Reading nameplates is switched off':'Couldn’t read it – try again');}}
function dbAiPlateAdd(){}
async function dbAiPartLabel(){const pick=aiPickPhoto();if(!(await aiOk('aiPart'))){toast('Needs signal');return;}const img=await pick;if(!img)return;toast('Reading the label…');
try{const r=await gs('aiReadPart',img);if(!r||!(r.partNo||r.desc)){toast('Couldn’t read the label – try a closer photo');return;}
const F=dbForm;if(F&&F.parts){let i=F.parts.findIndex(p=>!p.material&&!p.desc);if(i<0){F.parts.push({material:'',desc:'',qty:''});i=F.parts.length-1;}
F.parts[i].material=r.partNo||F.parts[i].material;F.parts[i].desc=[r.desc,r.make&&r.desc&&r.desc.indexOf(r.make)<0?'('+r.make+')':''].filter(Boolean).join(' ');if(r.qty&&!F.parts[i].qty)F.parts[i].qty='1';
dbPaintAdd();toast('Filled in from the label – check it');}}
catch(e){toast(/AI_OFF/.test(errMsg(e))?'Reading part labels is switched off':'Couldn’t read it – try again');}}
let dbDupes=null;const DUPNOT_KEY=sk('mayday-dup-not');
function dbDupNotList(){try{return JSON.parse(localStorage.getItem(DUPNOT_KEY)||'[]')||[];}catch(e){return[];}}
function dbDupNot(p){const l=dbDupNotList();l.push([p.a.id,p.b.id].sort().join('|'));try{localStorage.setItem(DUPNOT_KEY,JSON.stringify(l.slice(-300)));}catch(e){}}
async function dbLoadDupes(){if(!(await aiOk('aiDupes'))){dbDupes=[];dbDupErr='AI is off or there’s no signal.';dbPaintDupes();return;}
dbDupErr='';try{const r=await gs('aiDupes',dbF.site||'',adminTok());const not=dbDupNotList();dbDupes=((r&&r.pairs)||[]).filter(p=>not.indexOf([p.a.id,p.b.id].sort().join('|'))<0);}
catch(e){dbDupes=[];dbDupErr='No reply from the AI – try again.';}
if(dbRoot().dataset.scr==='dupes')dbPaintDupes();}
let dbDupErr='';
var dbMoreOpen=false,dbNight=null,dbNightAt=0,dbSug=null,dbSugErr='';
function dbNightPaint(){const bar=$('dbSugBar');const n=dbNight&&dbNight.open||0;
const nc=dbNight&&dbNight.checks||0;
if(bar)bar.innerHTML=n?`<button type="button" class="dbsugbar" data-db="aisug"><span>✨ <b>${n} AI suggestion${n>1?'s':''}</b>${dbNight&&dbNight.joins?` · <b>🔗 ${dbNight.joins} saved twice</b>`:''}${nc?` · <b>❓ ${nc} to check</b>`:''} from checking new reports</span><span class="go">Review ›</span></button>`:'';
const tx=$('dbNightTxt');const L=dbNight&&dbNight.last;
if(tx&&L){const a=L.added||{};const bits=[a.Log?a.Log+' history':'',a.Machines?a.Machines+' asset'+(a.Machines>1?'s':''):'',a.PartsUsed?a.PartsUsed+' part'+(a.PartsUsed>1?'s':'')+' used':''].filter(Boolean);
tx.textContent='Last check '+new Date(L.at).toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'})+': '+L.checked+' report'+(L.checked===1?'':'s')+' checked'+(bits.length?', added '+bits.join(', '):', nothing missing')+(L.suggestions?', '+L.suggestions+' suggestion'+(L.suggestions>1?'s':''):'')+(L.left?' – '+L.left+' more tomorrow':'')+'.'+(dbNight.setUp?'':' (Not set to run every night yet.)');}}
async function dbNightLoad(force){if(!HAS_GS||!netOnline()||!adminTok())return;if(!force&&dbNight&&Date.now()-dbNightAt<120000){dbNightPaint();return;}
try{dbNight=await gs('nightlyStatus',adminTok());dbNightAt=Date.now();}catch(e){return;}dbNightPaint();}
async function dbNightNow(b){if(!(await needNet({msg:'Checking reports needs signal'})))return;b.disabled=true;const was=b.textContent;b.textContent='Checking new reports…';
try{const r=await gs('nightlyRunNow',adminTok());if(r&&r.busy)toast('A check is already running – try again in a few minutes');else if(r&&r.off)toast('The nightly check is switched off in Admin');
else{const a=(r&&r.added)||{};const add=(a.Log||0)+(a.Machines||0)+(a.PartsUsed||0);toast(r.checked?('Checked '+r.checked+' report'+(r.checked>1?'s':'')+(add?' – added '+add+' missing item'+(add>1?'s':''):' – nothing missing')+(r.suggestions?', '+r.suggestions+' suggestion'+(r.suggestions>1?'s':''):'')):'No new reports to check');}
await dbNightLoad(true);}
catch(e){toast(errMsg(e).replace(/^Error:\s*/,'')||'Could not check – try again');}finally{b.disabled=false;b.textContent=was;}}
async function dbLoadSug(){dbSugErr='';try{dbSug=await gs('aiSuggestions',dbF.site||'',adminTok());}catch(e){dbSug=[];const m=errMsg(e);dbSugErr=isNet(m)?'No signal – try again.':/ADMIN_ONLY/.test(m)?'AI review is for the admin only – open Admin settings and unlock first.':m.replace(/^Error:\s*/,'');}if(dbRoot().dataset.scr==='aisug')dbPaintSug();}
const SUG_ICON={join:'🔗',part:'🔩',tip:'💡',check:'❓',stage:'🏭'};
const CHK_EDIT=['M-number','Name','Line','Area','Description'];
var sugTalk={};
function sugChat(s){const open=sugTalk[s.id]||(s.chat&&s.chat.length);const pend=s.pending;
return`<div class="sugtalk">${open?`<div class="chatlog">${(s.chat||[]).map(c=>`<div class="cb ${c.who==='ai'?'ai':'me'}"><small>${c.who==='ai'?'🤖 AI':'You'}</small>${esc(c.text)}</div>`).join('')}${s.thinking?'<div class="cb ai"><small>🤖 AI</small><span class="rspinner" aria-hidden="true"></span> Thinking…</div>':''}</div>
${pend?`<button type="button" class="dbbtn primary sugdo" data-db="sugdo" data-id="${esc(s.id)}">✔ ${esc(pend.label||'Do it')}</button>`:''}
<div class="chatin"><textarea rows="2" data-talk="${esc(s.id)}" placeholder="Tell the AI (or tap 🎤 on the keyboard and speak)…"></textarea><button type="button" class="dbbtn small2" data-db="sugsend" data-id="${esc(s.id)}">Send</button></div>`:`<button type="button" class="suglink" data-db="sugtalk" data-id="${esc(s.id)}">💬 Talk to the AI about this</button>`}</div>`;}
function sugNotLinked(s){return s&&s.type==='check'&&!s.machineId&&/not linked to any asset/i.test(s.text||'');}
function sugAiFix(s){const c=s.check||{};return s&&s.type==='check'&&!!s.machineId&&CHK_EDIT.indexOf(c.field)>=0&&String(c.suggest||'').trim()?'suggest':sugNotLinked(s)?'link':'';}
function sugTools(s){const fx=sugAiFix(s);const id=esc(s.id);let h='';
if(fx==='link'&&s.reportId===undefined)h+='<small class="sugnote">“Let AI sort it” needs a server update (not on this server yet) – use Open report to fix it by hand.</small>';
else if(fx)h+=`<button type="button" class="dbbtn primary sugai" data-db="sugsort" data-id="${id}"${s.sorting?' disabled':''}>${s.sorting?'Sorting…':'✨ Let AI sort it'}</button>`;
const q=[];if(s.reportNo)q.push(`<button type="button" class="dbbtn small ghost" data-db="sugrep" data-id="${id}">📄 Open report</button>`);
if(s.machineId)q.push(`<button type="button" class="dbbtn small ghost" data-db="open" data-id="${esc(s.machineId)}">🏭 Open asset</button>`);
if(q.length)h+=`<div class="sugquick">${q.join('')}</div>`;
if(s.err)h+=`<p class="sugerr">${esc(s.err)}</p>`;
return h?`<div class="sugtools">${h}</div>`:'';}
function sugAllBar(){const out=[];[['link','not linked to an asset'],['suggest','with an AI best guess']].forEach(([k,t])=>{const n=(dbSug||[]).filter(x=>!x.doneMsg&&sugAiFix(x)===k&&(k!=='link'||x.reportId!==undefined)).length;if(n>=2)out.push(`<button type="button" class="dbbtn small ghost" data-db="sugsortall" data-kind="${k}">✨ Let AI sort all ${n} ${t}</button>`);});return out.length?`<div class="sugall">${out.join('')}</div>`:'';}
function sugDoneCard(s){return`<div class="dbcard sugcard sugdone"><div class="sughead"><span class="sugico">✅</span><b>${esc(s.title||'Check this')}</b><small>${esc([s.reportNo,s.site].filter(Boolean).join(' · '))}</small></div><p class="sugres">${esc(s.doneMsg)}</p>${sugTools(Object.assign({},s,{err:''}))}<div class="dbpair"><button type="button" class="dbbtn primary small2" data-db="sugok" data-id="${esc(s.id)}">OK</button></div></div>`;}
async function dbSugSortOne(id,quiet){const s=(dbSug||[]).find(x=>x.id===id);if(!s||s.sorting||s.doneMsg)return false;const fx=sugAiFix(s);if(!fx)return false;
if(!(await needNet({msg:'This needs signal'})))return false;
sugKeepTyped();const typed=s.typed!=null?String(s.typed).trim():'';
s.sorting=1;s.err='';dbPaintSug();
try{let msg='';
if(fx==='suggest'){const v=String(typed||s.check.suggest).trim();await gs('aiSuggestAct',id,'accept',dbBy()||'',v,adminTok());msg=s.check.field+' set to “'+v+'”';}
else{const r=await gs('aiSortIt',id,dbBy()||'',adminTok());msg=(r&&r.result)||'Sorted';if(r&&r.machineId)s.machineId=r.machineId;}
s.doneMsg=msg;if(dbNight)dbNight.open=Math.max(0,(dbNight.open||1)-1);try{dbLoadSite(true);}catch(e){}
if(!quiet)toast(msg);return true;}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');s.err=/unknown|not a function|no such|API_/i.test(m)&&fx==='link'?'Needs a server update – not on this server yet.':(m||'Could not sort it – try again');return false;}
finally{s.sorting=0;dbPaintSug();}}
async function dbSugSortAll(kind){const list=(dbSug||[]).filter(x=>!x.doneMsg&&sugAiFix(x)===kind&&(kind!=='link'||x.reportId!==undefined));if(!list.length)return;
if(!await ask('Let the AI sort all '+list.length+' like this? Each one is checked on its own. Nothing is deleted.','Sort them','Cancel'))return;
let ok=0;for(const x of list){if(await dbSugSortOne(x.id,true))ok++;}toast(ok+' of '+list.length+' sorted');}
var sugFrom=null;
function sugMarkFrom(){sugFrom={y:window.scrollY||0,h:false};try{history.pushState({sugBack:1},'');sugFrom.h=true;}catch(e){}}
async function sugReturnTo(){const f=sugFrom;if(!f)return false;sugFrom=null;viewing=null;
if(mode==='kbpeek'){while(dbStack.length>1&&(dbStack[dbStack.length-1]||[])[0]!=='aisug')dbStack.pop();dbRender();}
else setMode('kbpeek');
setTimeout(()=>window.scrollTo(0,f.y||0),60);return true;}
window.addEventListener('popstate',()=>{if(!sugFrom)return;
if(mode==='view'||mode==='edit'){sugReturnTo();return;}
if(mode==='kbpeek'&&dbStack.length>1&&(dbStack[dbStack.length-1]||[])[0]!=='aisug')sugReturnTo();
else sugFrom=null;});
async function dbSugRep(id){const s=(dbSug||[]).find(x=>x.id===id);if(!s)return;let rid=s.reportId||'';
if(!rid){if(!(await needNet({msg:'This needs signal'})))return;try{const l=await gs('listReports')||[];const h=l.find(x=>String(x.reportNo)===String(s.reportNo));rid=h?h.id:'';}catch(e){}}
if(!rid){s.err='Couldn’t find report '+(s.reportNo||'')+' – find it under Reports.';dbPaintSug();return;}
sugMarkFrom();openReport(rid);}
function sugCheckCard(s,gkey){if(s.doneMsg)return sugDoneCard(s);const c=s.check||{};const ed=CHK_EDIT.indexOf(c.field)>=0&&s.machineId;
return`<div class="dbcard sugcard sugchk"><div class="sughead"><span class="sugico">❓</span><b>Check this${c.field&&c.field!=='Other'?' · '+esc(c.field):''}</b><small>${esc([s.reportNo,s.site].filter(Boolean).join(' · '))}</small></div>
<p class="chknow">${esc(s.text)}</p>${c.why?`<div class="chkwhy"><b>Why the AI isn’t sure</b><span>${esc(c.why)}</span></div>`:''}${c.how?`<div class="chkhow"><b>How to fix it</b><span>${esc(c.how)}</span></div>`:''}
${ed?`<label class="chkfix"><span>${esc(c.field)}${c.suggest?' – AI’s best guess, change it if wrong':''}</span><input type="text" data-chk="${esc(s.id)}" value="${esc(s.typed!=null?s.typed:(c.suggest||c.now||''))}" autocomplete="off"></label>`:''}
${sugIsPick(c)?sugSiteBlock(s):''}${sugTools(s)}${gkey?`<div class="sugquick">${sugNotBtn(gkey)}</div>`:''}
<div class="dbpair"><button type="button" class="dbbtn ghost" data-db="sugno" data-id="${esc(s.id)}">${ed||sugIsPick(c)?'Leave it':'Ignore'}</button>${sugIsPick(c)?'':`<button type="button" class="dbbtn primary small2" data-db="sugyes" data-id="${esc(s.id)}">${ed?'Save':'Done – sorted'}</button>`}</div>${sugChat(s)}</div>`;}
function sugKeepTyped(){try{document.querySelectorAll('[data-chk]').forEach(i=>{const s=(dbSug||[]).find(x=>x.id===i.dataset.chk);if(s)s.typed=i.value;});}catch(e){}}
var SUG_NOT_RX=/\b(not\s+(an?\s+|a\s+real\s+)?(asset|machine)|isn'?t\s+(an?\s+)?(asset|machine)|is\s+not\s+(an?\s+)?(asset|machine)|(don'?t|do\s+not|dont|never|no\s+need\s+to)\s+(add|record|save|log|put|keep|create)|(remove|delete)\s+(it|this|the\s+asset))\b/i;
function sugGroupKey(s){return String(s.reportNo||s.reportId||'')+'|'+String(s.machineId||'');}
function sugRowSig(s){const c=s.check||{};return[c.field||'',c.now||'',c.suggest||'',s.text||''].join('|').toLowerCase().replace(/\s+/g,' ');}
function sugLayout(){const list=dbSug||[];const groups={},out=[];
list.forEach(s=>{if(s.type!=='check'||s.doneMsg)return;const k=sugGroupKey(s);let g=groups[k];
if(!g){g=groups[k]={key:k,rows:[],joins:[],dupes:[],sigs:{}};out.push({t:'g',g});}
const sg=sugRowSig(s);if(g.sigs[sg]){g.dupes.push(s.id);return;}g.sigs[sg]=1;g.rows.push(s);});
const gl=Object.keys(groups).map(k=>groups[k]);const used={};
list.forEach(s=>{if(s.type!=='join'||s.doneMsg)return;
const g=gl.find(x=>{const r=x.rows[0];return r&&r.machineId&&((s.fromId&&s.fromId===r.machineId)||(s.intoId&&s.intoId===r.machineId)||(!s.fromId&&r.machine&&(s.from===r.machine||s.into===r.machine)));});
if(g){g.joins.push(s);used[s.id]=1;}});
const res=[];const done={};
list.forEach(s=>{if(used[s.id])return;
if(s.type==='check'&&!s.doneMsg){const k=sugGroupKey(s);if(done[k])return;done[k]=1;res.push({t:'g',g:groups[k]});return;}
res.push({t:'s',s});});
return res;}
function sugGroupFind(key){const it=sugLayout().find(x=>x.t==='g'&&x.g.key===key);return it&&it.g;}
function sugGroupOfId(id){const it=sugLayout().find(x=>x.t==='g'&&(x.g.rows.concat(x.g.joins).some(r=>r.id===id)||x.g.dupes.indexOf(id)>=0));return it&&it.g;}
function sugNotBtn(key,sid){return`<button type="button" class="dbbtn small ghost sugnot" data-db="${key?'grpnot':'sugnot'}" ${key?'data-key="'+esc(key)+'"':'data-id="'+esc(sid)+'"'}>🚫 Not an asset – don’t add to database</button>`;}
function sugRowHtml(s){const c=s.check||{};const ed=CHK_EDIT.indexOf(c.field)>=0&&s.machineId;const id=esc(s.id);
return`<div class="grprow"><div class="grprh"><b>${esc(c.field&&c.field!=='Other'?c.field:'Check')}</b><span class="chknow">${esc(s.text)}</span></div>${c.why?`<div class="chkwhy"><b>Why the AI isn’t sure</b><span>${esc(c.why)}</span></div>`:''}${c.how?`<div class="chkhow"><b>How to fix it</b><span>${esc(c.how)}</span></div>`:''}
${ed?`<label class="chkfix"><span>${esc(c.field)}${c.suggest?' – AI’s best guess, change it if wrong':''}</span><input type="text" data-chk="${id}" value="${esc(s.typed!=null?s.typed:(c.suggest||c.now||''))}" autocomplete="off"></label>`:''}
${sugIsPick(c)?sugSiteBlock(s):''}${s.err?`<p class="sugerr">${esc(s.err)}</p>`:''}
<div class="dbpair"><button type="button" class="dbbtn ghost" data-db="sugno" data-id="${id}">${ed||sugIsPick(c)?'Leave it':'Ignore'}</button>${sugIsPick(c)?'':`<button type="button" class="dbbtn primary small2" data-db="sugyes" data-id="${id}">${ed?'Save':'Done – sorted'}</button>`}</div></div>`;}
function sugIsPick(c){return!!c&&(c.field==='Site'||c.field==='ProcArea');}
function sugSiteBlock(s){const c=s.check||{};const id=esc(s.id);const opts=c.options||[];const isA=c.field==='ProcArea';
return`<div class="sitepick"><div class="sitepicks">${opts.map(o=>`<button type="button" class="dbbtn small ${c.suggest===o?'primary':'ghost'}" data-db="sitepick" data-id="${id}" data-site="${esc(o)}">${esc(o)}${c.suggest===o?' (best guess)':''}</button>`).join('')}<button type="button" class="dbbtn small ghost" data-db="sitenew" data-id="${id}">${isA?'＋ Add new area':'＋ Add new site'}</button></div>
${s.siteNew?`<div class="sitenew"><input type="text" data-sitenew="${id}" placeholder="${isA?'New process area':'New site name'}" autocomplete="off"><button type="button" class="dbbtn small primary" data-db="sitenewgo" data-id="${id}">Create and use</button></div>`:''}
${c.clue&&!isA?`<label class="siteredl"><input type="checkbox" data-sitered="${id}" checked> Remember “${esc(c.clue)}” as that site, for next time</label>`:''}
${c.clues&&c.clues.length?`<div class="chkhow"><b>What the report says</b><span>${esc(c.clues.join(' · ').slice(0,300))}</span></div>`:''}</div>`;}
async function dbSugSite(id,isNew,site){const s=(dbSug||[]).find(x=>x.id===id);if(!s)return;const q=k=>document.querySelector('['+k+'="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"]');
if(isNew){const i=q('data-sitenew');site=i?i.value.trim():'';if(!site){toast('Type the new name');if(i)i.focus();return;}}
if(!(await needNet({msg:'This needs signal'})))return;const rc=q('data-sitered');const red=!rc||rc.checked;
try{await gs('aiSuggestAct',id,'accept',dbBy()||'',JSON.stringify({site:site,area:site,add:!!isNew,redirect:red}),adminTok());sugDrop([id]);toast('Filed under '+site);try{dbLoadSite(true);}catch(e){}dbPaintSug();}
catch(e){s.err=errMsg(e).replace(/^Error:\s*/,'');dbPaintSug();}}
function sugGroupCard(g){const r0=g.rows[0]||g.joins[0];const key=esc(g.key);
const nEd=g.rows.filter(s=>CHK_EDIT.indexOf((s.check||{}).field)>=0&&s.machineId).length;const nFx=g.rows.filter(s=>sugAiFix(s)&&!(sugAiFix(s)==='link'&&s.reportId===undefined)).length;
const q=[];if(r0.reportNo)q.push(`<button type="button" class="dbbtn small ghost" data-db="sugrep" data-id="${esc(r0.id)}">📄 Open report</button>`);if(r0.machineId)q.push(`<button type="button" class="dbbtn small ghost" data-db="open" data-id="${esc(r0.machineId)}">🏭 Open asset</button>`);
const joins=g.joins.map(j=>`<div class="grprow grpjoin"><div class="grprh"><b>🔗 Same asset?</b><span class="chknow">${esc(j.text)}</span></div><div class="dbpair"><button type="button" class="dbbtn ghost" data-db="sugdiff" data-id="${esc(j.id)}">Different assets</button><button type="button" class="dbbtn primary small2" data-db="sugyes" data-id="${esc(j.id)}">Same – join…</button></div></div>`).join('');
return`<div class="dbcard sugcard sugchk suggrp"><div class="sughead"><span class="sugico">❓</span><b>Check this · ${esc((g.rows[0]&&g.rows[0].machine)||(g.rows[0]&&!g.rows[0].machineId?'Not linked to an asset':'')||'asset')}</b><small>${esc([r0.reportNo,r0.site].filter(Boolean).join(' · '))}</small></div>
${g.rows.map(sugRowHtml).join('')}${joins}
<div class="suggrpbar">${nEd?`<button type="button" class="dbbtn small primary" data-db="grpsave" data-key="${key}">Save all</button>`:''}${nFx?`<button type="button" class="dbbtn small primary sugai" data-db="grpsort" data-key="${key}">✨ Let AI sort all</button>`:''}<button type="button" class="dbbtn small ghost" data-db="grpleave" data-key="${key}">Leave all</button></div>
${q.length?`<div class="sugquick">${q.join('')}</div>`:''}<div class="sugquick">${sugNotBtn(g.key)}</div>${g.rows[0]?sugChat(g.rows[0]):''}</div>`;}
function sugItemHtml(it){if(it.t==='g'){const g=it.g;return(g.rows.length+g.joins.length>1)?sugGroupCard(g):sugCheckCard(g.rows[0],g.key);}
const s=it.s;if(s.doneMsg)return sugDoneCard(s);
return`<div class="dbcard sugcard"><div class="sughead"><span class="sugico">${SUG_ICON[s.type]||'✨'}</span><b>${esc(s.title)}</b><small>${esc([s.reportNo,s.site].filter(Boolean).join(' · '))}</small></div>
<p>${esc(s.text)}</p>${sugTools(s)}<div class="dbpair">${s.type==='join'?`<button type="button" class="dbbtn ghost" data-db="sugdiff" data-id="${esc(s.id)}">Different assets</button>`:`<button type="button" class="dbbtn ghost" data-db="sugno" data-id="${esc(s.id)}">Ignore</button>`}<button type="button" class="dbbtn primary small2" data-db="sugyes" data-id="${esc(s.id)}">${s.type==='join'?'Same – join…':'Accept'}</button></div>${s.type==='join'?`<div class="sugquick">${sugNotBtn('',s.id)}</div>`:''}${sugChat(s)}</div>`;}
function sugDrop(ids){const set={};ids.forEach(i=>set[i]=1);dbSug=(dbSug||[]).filter(x=>!set[x.id]);if(dbNight)dbNight.open=Math.max(0,(dbNight.open||0)-ids.length);}
async function dbSugGrp(act,key){const g=sugGroupFind(key);if(!g)return;const by=dbBy()||'';
const all=g.rows.concat(g.joins).map(x=>x.id).concat(g.dupes);
if(act==='sort'){for(const s of g.rows){if(sugAiFix(s)&&!(sugAiFix(s)==='link'&&s.reportId===undefined))await dbSugSortOne(s.id,true);}return;}
if(act==='leave'){if(!await ask('Leave all '+g.rows.length+' check'+(g.rows.length>1?'s':'')+(g.joins.length?' and the “same asset?” question':'')+' as they are? Nothing is changed.','Leave all','Cancel'))return;
if(!(await needNet({msg:'This needs signal'})))return;let n=0;for(const id of all){try{await gs('aiSuggestAct',id,'ignore',by,'',adminTok());n++;}catch(e){}}
sugDrop(all);toast('Left as they are');dbPaintSug();return;}
if(act==='save'){if(!(await needNet({msg:'This needs signal'})))return;sugKeepTyped();let n=0,miss=0;const saved=[];
for(const s of g.rows){if(!(CHK_EDIT.indexOf((s.check||{}).field)>=0&&s.machineId))continue;const v=String(s.typed!=null?s.typed:((s.check||{}).suggest||'')).trim();if(!v){miss++;s.err='Type the right '+s.check.field+' first';continue;}
try{await gs('aiSuggestAct',s.id,'accept',by,v,adminTok());saved.push(s.id);n++;}catch(e){s.err=errMsg(e).replace(/^Error:\s*/,'');}}
if(saved.length){sugDrop(saved);try{dbLoadSite(true);}catch(e){}}toast(n?'Saved '+n+(miss?' – '+miss+' still need a value':''):'Nothing to save – type the right values first');dbPaintSug();}}
async function dbSugNot(key,sid){let ids=[],nm='';
if(key){const g=sugGroupFind(key);if(!g)return;ids=g.rows.concat(g.joins).map(x=>x.id).concat(g.dupes);nm=(g.rows[0]&&g.rows[0].machine)||(g.joins[0]&&g.joins[0].from)||'';}
else{const s=(dbSug||[]).find(x=>x.id===sid);if(!s)return;ids=[s.id];nm=s.from||s.machine||'';}
if(!await ask('Not an asset – don’t add'+(nm?' “'+nm+'”':' this')+' to the database? This removes the asset entry made from this report, dismisses its checks, and the AI will never add or check it again. The report itself is not changed.','Remove it','Cancel'))return;
if(!(await needNet({msg:'This needs signal'})))return;
try{const r=await gs('aiNotAsset',ids,dbBy()||'',adminTok());sugDrop(ids);toast((r&&r.result)||'Removed');try{dbLoadSite(true);}catch(e){}dbPaintSug();dbLoadSug();}
catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');toast(/unknown|not a function|no such|API_/i.test(m)?'Needs a server update (V36) – not on this server yet.':m||'Could not do it – try again');}}
function dbPaintSug(){sugKeepTyped();const el=dbRoot();el.dataset.scr='aisug';
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="back">‹ ${esc(dbFLabel()||'All assets')}</button><b>AI review</b></div>
      <p class="dbhint">Admin only – the team never sees this. Nothing has been changed yet. Unsure or want to explain? Tap <b>💬 Talk to the AI</b> – it answers, remembers what you tell it, and only acts when you tap ✔.</p>
      ${dbSug==null?'<p class="dbempty"><span class="rspinner" aria-hidden="true"></span> Loading…</p>':dbSug.length?sugAllBar()+sugLayout().map(sugItemHtml).join(''):`<p class="dbempty">${esc(dbSugErr||'Nothing to look at. 👍')}</p>`}`;}
function sugDone(id,msg){toast(msg);if(dbNight)dbNight.open=Math.max(0,(dbNight.open||1)-1);const fin=()=>{dbSug=(dbSug||[]).filter(x=>x.id!==id);try{dbLoadSite(true);}catch(e){}dbPaintSug();};
const c=document.querySelector('[data-db="sugyes"][data-id="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"]');const card=c&&c.closest('.sugcard');if(card&&!matchMedia('(prefers-reduced-motion: reduce)').matches){card.classList.add('gone');setTimeout(fin,280);}else fin();}
async function dbSugDiff(id){if(!(await needNet({msg:'This needs signal'})))return;
try{await gs('aiSuggestAct',id,'different',dbBy()||'','',adminTok(),'');sugDone(id,'Kept separate – the AI won’t ask about these two again');}catch(e){toast(errMsg(e).replace(/^Error:\s*/,''));}}
async function dbSugSend(id){const s=(dbSug||[]).find(x=>x.id===id);const ta=document.querySelector('[data-talk="'+id+'"]');const msg=ta?ta.value.trim():'';if(!s||!msg){if(ta)ta.focus();return;}
if(SUG_NOT_RX.test(msg)){if(ta)ta.value='';const g=sugGroupOfId(id);dbSugNot(g?g.key:'',id);return;}
if(!(await needNet({msg:'Talking to the AI needs signal'})))return;
s.chat=(s.chat||[]).concat([{who:'admin',text:msg}]);s.thinking=1;s.pending=null;dbPaintSug();
try{const r=await gs('aiSugReply',id,msg,dbBy()||'',adminTok());s.chat=r.chat||s.chat;s.pending=r.pending||null;}
catch(e){const m=errMsg(e);s.chat=s.chat.slice(0,-1);toast(/AI_OFF/.test(m)?'The AI check is switched off in Admin':m.replace(/^Error:\s*/,''));const t2=document.querySelector('[data-talk="'+id+'"]');}
finally{s.thinking=0;dbPaintSug();if(!s.chat.length||s.chat[s.chat.length-1].who!=='ai'){const t3=document.querySelector('[data-talk="'+id+'"]');if(t3)t3.value=msg;}}}
async function dbSugDo(id){const s=(dbSug||[]).find(x=>x.id===id);const p=s&&s.pending;if(!p)return;
if(p.action==='accept'&&s.type==='join'&&!await ask('Join these two assets? All the history moves onto the one you keep. Nothing is deleted.','Join','Cancel'))return;
if(!(await needNet({msg:'This needs signal'})))return;
try{await gs('aiSuggestAct',id,p.action,dbBy()||'',p.value||'',adminTok(),p.note||'');
sugDone(id,p.action==='different'?'Kept separate – the AI will remember why':p.action==='ignore'?'Dropped':s.type==='join'?'Joined':'Done');}
catch(e){toast(errMsg(e).replace(/^Error:\s*/,''));}}
async function dbSugAct(id,yes){const s=(dbSug||[]).find(x=>x.id===id);if(!s)return;
if(yes&&s.type==='join'&&!await ask('Join these two assets? All the history moves onto the existing one. Nothing is deleted.','Join','Cancel'))return;
if(!(await needNet({msg:'This needs signal'})))return;
const inp=document.querySelector('[data-chk="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"]');const val=inp?inp.value.trim():'';
if(yes&&s.type==='check'&&inp&&!val){toast('Type the right '+((s.check&&s.check.field)||'value')+' first');inp.focus();return;}
const gg=s.type==='check'?sugGroupOfId(id):null;const dupIds=gg?(dbSug||[]).filter(x=>gg.dupes.indexOf(x.id)>=0&&sugRowSig(x)===sugRowSig(s)).map(x=>x.id):[];
try{await gs('aiSuggestAct',id,yes?'accept':'ignore',dbBy()||(form.completedBy&&form.completedBy.value)||'',val,adminTok());dbSug=dbSug.filter(x=>x.id!==id&&dupIds.indexOf(x.id)<0);dupIds.forEach(d=>{try{gs('aiSuggestAct',d,'ignore',dbBy()||'','',adminTok()).catch(()=>{});}catch(e){}});if(dbNight)dbNight.open=Math.max(0,(dbNight.open||1)-1);
toast(yes?(s.type==='join'?'Joined':s.type==='check'?(inp?'Saved':'Ticked off'):s.type==='stage'?'Process stage saved':'Added to the database'):(s.type==='check'?'Left as it is':'Ignored'));if(yes){try{dbLoadSite(true);}catch(e){}}dbPaintSug();}
catch(e){toast(errMsg(e).replace(/^Error:\s*/,''));}}
function dbPaintDupes(){const el=dbRoot();el.dataset.scr='dupes';
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="back">‹ ${esc(dbFLabel()||'All assets')}</button><b>Saved twice?</b></div>
      <p class="dbhint">The AI thinks these might be the same asset under two names. Only join them if you’re sure – the history moves onto the second one and nothing is deleted.</p>
      ${dbDupes==null?'<p class="dbempty"><span class="rspinner" aria-hidden="true"></span> Looking through '+esc(dbF.site||'all sites')+'…</p>':
        dbDupes.length?dbDupes.map((p,i)=>`<div class="dbcard dupcard"><div class="duppair"><span><b>${esc(p.a.name)}</b><small>${esc([p.a.line,p.a.tags].filter(Boolean).join(' · '))}</small></span><span class="dupeq">=</span><span><b>${esc(p.b.name)}</b><small>${esc([p.b.line,p.b.tags].filter(Boolean).join(' · '))}</small></span></div>
          <p class="dbmuted">${esc(p.site)}${p.why?' – '+esc(p.why):''}</p><div class="dbpair"><button type="button" class="dbbtn ghost" data-db="dupnot" data-i="${i}">Not the same</button><button type="button" class="dbbtn primary small2" data-db="dupjoin" data-i="${i}">Join…</button></div></div>`).join('')
        :`<p class="dbempty">${esc(dbDupErr||'Nothing looks saved twice. 👍')}</p>`}`;}
if($('partLabelBtn'))$('partLabelBtn').addEventListener('click',async()=>{const pick=aiPickPhoto();if(!(await aiOk('aiPart'))){toast('Needs signal');return;}const img=await pick;if(!img)return;toast('Reading the label…');
try{const r=await gs('aiReadPart',img);if(!r||!(r.partNo||r.desc)){toast('Couldn’t read the label – try a closer photo');return;}
$('partFreeName').value=[r.desc,r.make&&r.desc&&r.desc.indexOf(r.make)<0?'('+r.make+')':''].filter(Boolean).join(' ');$('partFreeNo').value=r.partNo||'';if(!$('partFreeQty').value)$('partFreeQty').value='1';
toast('Filled in – check it, then tap +');}catch(e){toast(/AI_OFF/.test(errMsg(e))?'Reading part labels is switched off':'Couldn’t read it – try again');}});
const AI_FIELD={workDone:'workDone',requested:'requested',cause:'cause',further:'further'};
function aiFieldOf(ta){if(!ta)return'note';if(ta.name&&AI_FIELD[ta.name])return AI_FIELD[ta.name];if(ta.classList.contains('jnotes')||ta.classList.contains('jnote'))return'issue';return'note';}
function addAiBars(root){if(!root)return;root.querySelectorAll('.micwrap').forEach(w=>{if(w.nextElementSibling&&w.nextElementSibling.classList.contains('aibar'))return;
const bar=document.createElement('div');bar.className='aibar no-print';
bar.innerHTML='<button type="button" class="aib" data-ai="aiTidy" data-aiact="tidy">✨ Tidy up</button>';
const mic=w.querySelector('.micbtn');if(mic){mic.classList.add('micunder');mic.innerHTML='🎤 Dictate';bar.appendChild(mic);}
w.after(bar);});}
[form,pform].forEach(f=>{addAiBars(f);try{new MutationObserver(()=>addAiBars(f)).observe(f,{childList:true,subtree:true});}catch(e){}});
function aiTarget(btn){const bar=btn.closest('.aibar');const w=bar&&bar.previousElementSibling;return w&&w.querySelector('textarea');}
function aiSheet(){let s=$('aiSheet');if(!s){s=document.createElement('div');s.id='aiSheet';s.className='helpsheet aisheet no-print';s.innerHTML='<div class="hsin" role="dialog" aria-modal="true"></div>';document.body.appendChild(s);
s.addEventListener('click',e=>{if(e.target===s&&!s.dataset.busy)aiClose();});}return s;}
function aiClose(){const s=$('aiSheet');if(s){s.classList.remove('show');delete s.dataset.busy;const hb=s.querySelector('.hsin');if(hb)hb.onpointerup=null;}if(aiRec&&aiRec.stop)try{aiRec.cancel=true;aiRec.stop();}catch(e){}aiRec=null;clearInterval(aiTick);}
function aiPutText(ta,txt,mode){if(!ta)return;const v=mode==='append'&&ta.value.trim()?ta.value.replace(/\s*$/,'')+'\n'+txt:txt;ta.value=v;ta.dispatchEvent(new Event('input',{bubbles:true}));ta.dispatchEvent(new Event('change',{bubbles:true}));
try{ta.style.height='auto';ta.style.height=ta.scrollHeight+'px';}catch(e){}}
let aiRec=null,aiTick=null;
async function aiWav(blob){try{const AC=window.AudioContext||window.webkitAudioContext,OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
const ab=await blob.arrayBuffer();const ac=new AC();const buf=await new Promise((res,rej)=>{const pr=ac.decodeAudioData(ab,res,rej);if(pr&&pr.catch)pr.catch(()=>{});}).catch(e=>{try{ac.close();}catch(x){}throw e;});try{ac.close();}catch(e){}
const sr=16000,len=Math.max(1,Math.ceil(buf.duration*sr));const off=new OAC(1,len,sr);const src=off.createBufferSource();src.buffer=buf;src.connect(off.destination);src.start(0);
const r=await off.startRendering();const d=r.getChannelData(0);const out=new DataView(new ArrayBuffer(44+d.length*2));
const w=(o,s)=>{for(let i=0;i<s.length;i++)out.setUint8(o+i,s.charCodeAt(i));};
w(0,'RIFF');out.setUint32(4,36+d.length*2,true);w(8,'WAVE');w(12,'fmt ');out.setUint32(16,16,true);out.setUint16(20,1,true);out.setUint16(22,1,true);out.setUint32(24,sr,true);out.setUint32(28,sr*2,true);out.setUint16(32,2,true);out.setUint16(34,16,true);w(36,'data');out.setUint32(40,d.length*2,true);
for(let i=0;i<d.length;i++){const v=Math.max(-1,Math.min(1,d[i]));out.setInt16(44+i*2,v<0?v*0x8000:v*0x7fff,true);}
return new Blob([out.buffer],{type:'audio/wav'});}catch(e){return blob;}}
const blobURL=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(b);});
async function aiVoiceStart(ta){
if(!(await aiOk('aiVoice'))){toast(netOnline()?'Talk-to-type is switched off':'Needs signal – use the keyboard mic instead');return;}
if(!navigator.mediaDevices||!window.MediaRecorder){toast('This phone can’t record here – use the keyboard mic');return;}
let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true});}catch(e){toast('Allow the microphone to use Talk');return;}
const s=aiSheet();const box=s.querySelector('.hsin');const t0=Date.now();
const chunks=[];const rec=new MediaRecorder(stream);aiRec=rec;rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
const fmt=sec=>Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
box.innerHTML=`<h3>🎙 Listening…</h3><p class="hsb">Say what you did. Tap <b>Done</b> when you’ve finished.</p><div class="aitime"><b class="aitnum">0:00</b><span> / 2:00</span></div><div class="aibtns"><button type="button" class="hsok ghost" data-aix="cancel">Cancel</button><button type="button" class="hsok" data-aix="stop">Done</button></div>`;
const num=box.querySelector('.aitnum');let lastSec=-1,ended=false;
const stopRec=()=>{if(ended)return;ended=true;clearInterval(aiTick);try{if(rec.state!=='inactive')rec.stop();}catch(x){}};
const capOf=()=>(IS_TEST_PAGE&&Number(window.__maydayVoiceMax))||120;
const tick=()=>{if(ended)return;const cap=capOf();const sec=Math.min(cap,Math.max(0,Math.floor((Date.now()-t0)/1000)));if(sec!==lastSec){lastSec=sec;if(num)num.textContent=fmt(sec);}if(sec>=cap)stopRec();};
tick();clearInterval(aiTick);aiTick=setInterval(tick,1000);s.classList.add('show');
let lastAct=0;const act=e=>{const b=e.target.closest&&e.target.closest('[data-aix]');if(!b||!box.contains(b))return;const now=Date.now();if(Math.abs(now-lastAct)<600)return;lastAct=now;
if(b.dataset.aix==='cancel'){ended=true;if(e.type==='pointerup'){const sw=ev=>{ev.stopPropagation();ev.preventDefault();};document.addEventListener('click',sw,true);setTimeout(()=>document.removeEventListener('click',sw,true),450);}aiClose();}else if(b.dataset.aix==='stop')stopRec();};
box.onpointerup=e=>{if(e.pointerType==='mouse'&&e.button!==0)return;act(e);};box.onclick=act;
rec.onstop=async()=>{ended=true;clearInterval(aiTick);stream.getTracks().forEach(x=>x.stop());if(rec.cancel)return;
box.onpointerup=null;box.onclick=e=>{if(e.target.closest('[data-aix]'))aiClose();};
if(!chunks.length){aiVoiceResult(ta,'');return;}
s.dataset.busy='1';box.innerHTML='<h3>Writing it out…</h3><p class="hsb"><span class="rspinner" aria-hidden="true"></span> A few seconds.</p>';
try{const raw=new Blob(chunks,{type:rec.mimeType||chunks[0]&&chunks[0].type||'audio/mp4'});const wav=await aiWav(raw);
const r=await gs('aiVoice',await blobURL(wav),{field:aiFieldOf(ta),site:String((form.site&&form.site.value)||(pform.site&&pform.site.value)||'')});
delete s.dataset.busy;aiVoiceResult(ta,(r&&r.text)||'');}
catch(e){delete s.dataset.busy;box.innerHTML=`<h3>Couldn’t write that out</h3><p class="hsb">${esc(/AI_OFF/.test(errMsg(e))?'Talk-to-type is switched off.':'No reply from the AI – try again, or use the keyboard mic.')}</p><button type="button" class="hsok" data-aix="cancel">OK</button>`;}};
rec.start();}
function aiVoiceResult(ta,txt){const s=aiSheet();const box=s.querySelector('.hsin');
if(!txt.trim()){box.innerHTML='<h3>Didn’t catch anything</h3><p class="hsb">Try again a bit closer to the phone.</p><button type="button" class="hsok" data-aix="cancel">OK</button>';box.onclick=e=>{if(e.target.closest('[data-aix]'))aiClose();};return;}
box.innerHTML=`<h3>Here’s what you said</h3><p class="hsb">Change anything that’s wrong, then add it.</p><textarea class="aitext" rows="5">${esc(txt)}</textarea>
      <div class="aibtns"><button type="button" class="hsok ghost" data-aix="cancel">Cancel</button>${aiOkNow('aiTidy')?'<button type="button" class="hsok ghost" data-aix="tidy">✨ Tidy up</button>':''}<button type="button" class="hsok" data-aix="add">Add it</button></div>`;
box.onclick=e=>{const b=e.target.closest('[data-aix]');if(!b)return;const v=box.querySelector('.aitext').value.trim();
if(b.dataset.aix==='cancel')aiClose();else if(b.dataset.aix==='add'){aiPutText(ta,v,'append');aiClose();toast('Added');}
else if(b.dataset.aix==='tidy')aiTidyRun(ta,v,true);};}
async function aiTidyRun(ta,text,fromVoice){
text=String(text==null?(ta&&ta.value):text).trim();if(!text){toast('Type or say something first, then tidy it up');return;}
if(!(await aiOk('aiTidy'))){toast(netOnline()?'Tidy up is switched off':'Needs signal');return;}
const s=aiSheet();const box=s.querySelector('.hsin');s.classList.add('show');s.dataset.busy='1';
box.innerHTML='<h3>Tidying up…</h3><p class="hsb"><span class="rspinner" aria-hidden="true"></span> A few seconds.</p>';
try{const r=await gs('aiTidy',text,aiFieldOf(ta),{});delete s.dataset.busy;const out=(r&&r.text||'').trim();
if(!out){box.innerHTML='<h3>Nothing to change</h3><button type="button" class="hsok" data-aix="cancel">OK</button>';box.onclick=e=>{if(e.target.closest('[data-aix]'))aiClose();};return;}
box.innerHTML=`<h3>✨ Tidied up</h3><div class="aicmp"><div class="aiold"><b>Yours</b><p>${esc(text).replace(/\n/g,'<br>')}</p></div>
        <div class="ainew"><b>Tidied up – you can change it</b><textarea class="aitext" rows="5">${esc(out)}</textarea></div></div>
        <div class="aibtns"><button type="button" class="hsok ghost" data-aix="keep">Keep mine</button><button type="button" class="hsok" data-aix="use">Use this</button></div>`;
box.onclick=e=>{const b=e.target.closest('[data-aix]');if(!b)return;const v=box.querySelector('.aitext').value.trim();
if(b.dataset.aix==='use'){aiPutText(ta,fromVoice?v:v,fromVoice?'append':'replace');aiClose();toast('Updated');}
else if(b.dataset.aix==='keep'){if(fromVoice)aiPutText(ta,text,'append');aiClose();}};}
catch(e){delete s.dataset.busy;box.innerHTML=`<h3>Couldn’t tidy that up</h3><p class="hsb">${esc(/AI_OFF/.test(errMsg(e))?'Tidy up is switched off.':'No reply from the AI – your words are unchanged.')}</p><button type="button" class="hsok" data-aix="cancel">OK</button>`;box.onclick=x=>{if(x.target.closest('[data-aix]'))aiClose();};}}
document.addEventListener('click',e=>{const b=e.target.closest('.aib[data-aiact]');if(!b)return;e.preventDefault();const ta=aiTarget(b);if(!ta)return;
if(b.dataset.aiact==='voice')aiVoiceStart(ta);else aiTidyRun(ta);});
window.__maydayAiVoiceResult=(name,txt)=>{const ta=form[name]||document.querySelector('[name="'+name+'"]');aiSheet().classList.add('show');aiVoiceResult(ta,txt);};
function startMic(name,btn){
const el=(btn&&btn.closest('.micwrap')&&btn.closest('.micwrap').querySelector('textarea,input,select'))||(btn&&btn.closest('.aibar')&&aiTarget(btn))||document.querySelector('[name="'+name+'"]')||document.querySelector('.'+name);
if(el&&el.tagName==='TEXTAREA'&&aiOkNow('aiVoice')&&netOnline()){aiVoiceStart(el);return;}
if(el){el.focus();try{el.click();}catch(e){}}
const c=aiCached();
if(c&&c.on&&!c.feats)toast('AI talk needs the latest Google update – ask your manager. Use the keyboard mic for now.');
else if(c&&c.on&&c.feats&&c.feats.aiVoice===false)toast('AI talk is switched off in settings – use the microphone on the keyboard');
else if(c&&c.on&&!netOnline())toast('No signal – use the microphone on the keyboard');
if(!canWebSpeech()){if(!(c&&c.on))toast('Use the microphone on the keyboard to dictate');return;}
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
try{
const rec=new SR();rec.lang='en-GB';rec.interimResults=false;rec.continuous=false;
rec.onresult=e=>{const t=Array.from(e.results).map(r=>r[0].transcript).join(' ').trim();if(!t||!el)return;el.value=(el.value?el.value.replace(/\s*$/,'')+' ':'')+t;el.dispatchEvent(new Event('input',{bubbles:true}));};
rec.onerror=()=>toast('Could not dictate – use the microphone on the keyboard');
rec.start();if(btn){btn.classList.add('on');rec.onend=()=>btn.classList.remove('on');}
}catch(e){toast('Use the microphone on the keyboard to dictate');}
}
function normAsset(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9]+/g,'');}
let histT=null,histLast='';
function scheduleAssetHist(src){
if(!featOn('assetHistory'))return;
clearTimeout(histT);
histT=setTimeout(()=>runAssetHist(src),400);
}
async function runAssetHist(src){
const inp=src&&src.closest?(src.matches('input')?src:src.querySelector('input[name=asset],.jmotor,.jasset')):(form.asset);
if(!inp||!PIN)return;
const q=normAsset(inp.value);if(q.length<3){hideHistNear(inp);return;}
const card0=histCardFor(inp);
if(q===histLast&&inp.dataset.hist===q&&card0&&!card0.hidden&&card0.textContent)return;
if(!netOnline()){hideHistNear(inp);return;}
try{
const rows=await gs('assetHistory',inp.value);
histLast=q;inp.dataset.hist=q;
showHistNear(inp,rows||[]);
}catch(e){}
}
function hideHistNear(inp){const card=histCardFor(inp);if(card){card.hidden=true;card.innerHTML='';}}
function histCardFor(inp){
if(inp.name==='asset')return $('assetHist');
let card=inp.parentElement&&inp.parentElement.querySelector('.jhist');
if(!card){card=document.createElement('div');card.className='histcard jhist no-print';card.hidden=true;inp.insertAdjacentElement('afterend',card);}
return card;
}
function showHistNear(inp,rows){
const card=histCardFor(inp);if(!card)return;
if(dbOn()){
dbFindForReport(inp).then(m=>{
if(!String(inp.value||'').trim()||(!rows.length&&!m)){card.hidden=true;card.innerHTML='';return;}
const last=rows[0];const n=m&&m.nJobs!=null?m.nJobs:rows.length;
card.hidden=false;card.classList.add('dbjump');
card.innerHTML=`<button type="button" class="dbjumpbtn" data-dbjump="1"><span class="dji">🗂</span><span class="djt"><b>View asset data</b><small>${esc([m?dbMName(m):'',n?n+' job'+(n>1?'s':'')+' on file':'',last&&last.date?'last '+last.date.split('-').reverse().join('/'):''].filter(Boolean).join(' · '))}</small></span><span class="djg">›</span></button>`;
card.querySelector('[data-dbjump]').onclick=()=>dbFindForReport(inp).then(mm=>dbOpenFromReport_(inp,mm),()=>dbOpenFromReport_(inp,m));});
if(!window.__dbTapView){window.__dbTapView=1;let sx=0,sy=0,st=0;
document.addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY;st=Date.now();},true);
document.addEventListener('pointerup',e=>{try{const j=e.target.closest&&e.target.closest('[data-dbjump]');if(!j||!j.matches(':disabled')||mode!=='view')return;
if(Math.abs(e.clientX-sx)>12||Math.abs(e.clientY-sy)>12||Date.now()-st>800)return;
const card=j.closest('.histcard');let inp=card&&card.previousElementSibling;if(inp&&inp.tagName!=='INPUT')inp=inp.querySelector('input');
if(!inp&&card&&card.id==='assetHist')inp=form.asset;if(!inp||inp.tagName!=='INPUT')return;
dbFindForReport(inp).then(m=>dbOpenFromReport_(inp,m),()=>dbOpenFromReport_(inp,null));}catch(x){}},true);}
return;}
if(!rows.length){card.hidden=true;card.innerHTML='';return;}
card.hidden=false;
card.innerHTML='<b>Last time on this asset</b>'+rows.slice(0,5).map(r=>`<button type="button" class="hitem" data-hid="${esc(r.id)}"><div class="hmeta">${esc(r.date?r.date.split('-').reverse().join('/'):'')} · ${esc(r.reportNo)} · ${esc(r.client||'')}</div><div class="hsum">${esc(r.summary||'')}</div></button>`).join('');
}
function dbOn(){const b=$('tabKb');return!!b&&!b.hidden&&!!$('kbPeekView');}
async function dbFindForReport(inp){
const fm=inp.closest('form')||curForm();const site=String(fm.site&&fm.site.value||'').trim();
let all=(dbData&&dbData.machines)||null;if(!all){const c=await dbLoadCache('db-site-*all');all=c&&c.machines||null;}
if(!all&&site){try{const c=await dbLoadCache('db-site-'+site);if(c&&c.machines)all=c.machines;}catch(e){}}
if(!all&&dbxSite&&dbxSite.machines)all=dbxSite.machines;
if(!all&&HAS_GS&&PIN&&netOnline()){try{const d=await gsDb('kbSite2','');if(d&&d.machines){all=d.machines;try{dbSaveCache('db-site-*all',d);}catch(e){}}}catch(e){}}
if(!all)return null;
const live=all.filter(m=>!(m.details&&m.details.bin)&&!m.bin);
try{if(fm===form&&(inp.name==='asset'||inp===form.asset)){const o=dbxGet();if(o.machineId){const k=live.find(m=>String(m.id)===String(o.machineId));if(k)return k;}}}catch(e){}
const v=String(inp.value||'').trim();if(!v)return null;
const find=ms=>{
const one=f=>{const h=ms.filter(f);return h.length===1?h[0]:null;};
const codes=assetCodes(v).map(codeKey);
let g=codes.length?one(m=>assetCodes([m.tags,m.name,m.aliases].join(' ')).some(c=>codes.indexOf(codeKey(c))>=0)):null;if(g)return g;
const eq=v.replace(/\D/g,'');if(eq.length>=8){g=one(m=>String(m.equipNo||'').replace(/\D/g,'')===eq);if(g)return g;}
const nm=dbNorm(v);if(nm.length>=3)g=one(m=>[m.name].concat(String(m.aliases||'').split('|')).some(x=>dbNorm(x)===nm));
return g||null;};
let g=find(live.filter(m=>!site||m.site===site));
if(!g&&site)g=find(live);
return g;}
let dbFromReport=null;
function openAssetFromReport(inp,m){
dbFromReport={mode:mode,kind:kind,inp:inp};
dbForm=null;dbTab='log';dbFilter='all';
if(m){dbStack=[['home'],['machine',m.id]];}
else{dbStack=[['home']];dbQ=String(inp.value||'').trim();dbFromReport.q=1;}
setMode('kbpeek');}
function backToReport(){const r=dbFromReport;dbFromReport=null;if(r&&r.q)dbQ='';if(!r){setMode('home');return;}
setMode(r.mode==='kbpeek'?'new':r.mode);
setTimeout(()=>{if(document.body.classList.contains('asjob')){window.scrollTo(0,0);return;}if(r.inp&&r.inp.isConnected){scrollToEl(r.inp);}},80);}
let assetTarget=null,assetStream=null,assetTimer=null;
function openAssetScan(inp){
assetTarget=inp||form.asset;
let sh=$('assetScanSheet');
if(!sh){sh=document.createElement('div');sh.id='assetScanSheet';sh.className='asheet no-print';
sh.innerHTML='<div class="sheetin"><h2>Scan asset tag</h2><p class="shint">Point the camera at the barcode or QR on the asset, or pick a photo.</p><video id="assetCam" playsinline muted autoplay hidden style="width:100%;border-radius:8px;background:#000"></video><p id="assetCamErr" style="color:#9b1c1c" hidden></p><button type="button" class="pscanbtn" id="assetStartCam">Use camera</button> <button type="button" id="assetPhotoBtn">Scan from photo</button><input type="file" id="assetPhotoFile" accept="image/*" hidden><button type="button" class="done" id="assetScanClose" style="background:#fff;color:var(--ink);border:1px solid var(--line)">Cancel</button></div>';
document.body.appendChild(sh);
$('assetStartCam').onclick=startAssetCam;
$('assetPhotoBtn').onclick=()=>$('assetPhotoFile').click();
$('assetPhotoFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const raw=await readFile(f);const t=await decodeCodeSource(raw);if(!t){toast('Could not read a code in that photo');return;}acceptAssetCode(t);}catch(err){toast('Could not read that photo');}};
$('assetScanClose').onclick=closeAssetScan;
}
sh.hidden=false;
}
function closeAssetScan(){stopAssetCam();const sh=$('assetScanSheet');if(sh)sh.hidden=true;}
function stopAssetCam(){if(assetTimer){clearTimeout(assetTimer);assetTimer=null;}camTorchDrop($('assetCam'));if(assetStream){assetStream.getTracks().forEach(t=>t.stop());assetStream=null;}const v=$('assetCam');if(v){v.hidden=true;v.srcObject=null;}}
async function decodeCodeSource(src){
let text='';
const formats=['qr_code','code_128','code_39','code_93','ean_13','ean_8','upc_a','upc_e','itf','codabar'];
if(window.BarcodeDetector){try{const det=new BarcodeDetector({formats:formats});let bitmap;if(typeof src==='string'){const blob=await(await fetch(src)).blob();bitmap=typeof createImageBitmap==='function'?await createImageBitmap(blob):null;}else if(src instanceof Blob){bitmap=typeof createImageBitmap==='function'?await createImageBitmap(src):null;}else{bitmap=typeof createImageBitmap==='function'?await createImageBitmap(src):src;}if(bitmap){const codes=await det.detect(bitmap);if(bitmap.close)bitmap.close();if(codes&&codes[0]&&codes[0].rawValue)text=codes[0].rawValue;}}catch(e){}}
if(!text){try{if(typeof decodeQrSource==='function')text=await decodeQrSource(src)||'';}catch(e){}}
return String(text||'').trim();
}
async function startAssetCam(){
const err=$('assetCamErr');if(err){err.hidden=true;}
const v=$('assetCam');
try{assetStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});v.srcObject=assetStream;v.hidden=false;await v.play();camTorchAdd(v,assetStream);}
catch(e){if(err){err.hidden=false;err.textContent='Could not open the camera – try Scan from photo.';}return;}
const tick=async()=>{if(!assetStream)return;if(v.readyState>=2&&v.videoWidth){try{let text='';if(window.BarcodeDetector){const det=new BarcodeDetector({formats:['qr_code','code_128','code_39','code_93','ean_13','itf']});const codes=await det.detect(v);if(codes&&codes[0])text=codes[0].rawValue;}if(!text){const cv=document.createElement('canvas');cv.width=v.videoWidth;cv.height=v.videoHeight;cv.getContext('2d').drawImage(v,0,0);if(typeof qrFromCanvas==='function')text=qrFromCanvas(cv)||'';}if(text){acceptAssetCode(text);return;}}catch(e){}}assetTimer=setTimeout(tick,200);};
tick();
}
function acceptAssetCode(raw){
let t=String(raw||'').trim();
const m=t.match(/https?:\/\/\S+/i);if(m){try{const u=new URL(m[0]);const parts=u.pathname.split('/').filter(Boolean);t=parts[parts.length-1]||t;}catch(e){}}
t=t.replace(/\s+/g,' ').slice(0,80);
closeAssetScan();
if(!assetTarget)return;
assetTarget.value=t;assetTarget.dispatchEvent(new Event('input',{bubbles:true}));
scheduleAssetHist(assetTarget);
toast('Asset number filled in from the tag');
}
let mkState=null;
async function dbOpenFromReport_(inp,m){
if(m){dbMissHide_();openAssetFromReport(inp,m);return;}
let rows=[];try{rows=await gs('assetHistory',inp.value)||[];}catch(e){rows=[];}
dbMissShow_(inp,rows);}
function dbMissHide_(){const el=$('dbMiss');if(el)el.hidden=true;}
function dbMissShow_(inp,rows){
let el=$('dbMiss');
if(!el){el=document.createElement('div');el.id='dbMiss';el.className='no-print';el.setAttribute('role','dialog');document.body.appendChild(el);
el.addEventListener('click',e=>{if(e.target===el||e.target.closest('[data-dm="close"]')){dbMissHide_();return;}
const h=e.target.closest('[data-hid]');if(h){dbMissHide_();try{openReport(h.dataset.hid);}catch(x){}return;}
if(e.target.closest('[data-dm="add"]')){dbMissHide_();try{const inp=el._inp;dbFromReport={mode:mode,kind:kind,inp:inp};dbForm=null;dbStack=[['home']];dbQ='';setMode('kbpeek');dbGo(['newm']);}catch(x){}return;}
if(e.target.closest('[data-dm="list"]')){dbMissHide_();try{openAssetFromReport(el._inp,null);}catch(x){}}});}
el._inp=inp;const v=String(inp.value||'').trim();
el.innerHTML=`<div class="dmbox"><button type="button" class="dmclose" data-dm="close" aria-label="Close">✕</button>
<h3>This asset isn’t in the database yet</h3><p class="shint">${esc(v)} – no asset with this number or name was found.</p>
${(rows||[]).length?`<div class="dblbl">Past jobs on this asset</div>`+rows.slice(0,8).map(r=>`<button type="button" class="hitem" data-hid="${esc(r.id)}"><div class="hmeta">${esc(r.date?r.date.split('-').reverse().join('/'):'')} · ${esc(r.reportNo||'')} · ${esc(r.client||'')}</div><div class="hsum">${esc(r.summary||'')}</div></button>`).join(''):'<p class="shint">No past jobs found.</p>'}
${adminTok()?'<button type="button" class="dbbtn" data-dm="add">＋ Add it to the database</button>':''}
<button type="button" class="dbbtn ghost" data-dm="list">Open the asset database list</button></div>`;
el.hidden=false;}
function openMarkup(i,kind,extra){
if(!featOn('photoMarkup')||mode==='view')return;
const src=kind==='ppm'?(extra&&extra.src):state.photos[i];
if(!isPic(src))return;
mkState={i,kind,extra,tool:'pen',color:'#c8102e',undo:[],drawing:false,start:null};
const cv=$('mkCanvas'),im=new Image();
im.onload=()=>{
const max=1000,s=Math.min(1,max/Math.max(im.width,im.height));
cv.width=Math.round(im.width*s);cv.height=Math.round(im.height*s);
const x=cv.getContext('2d');x.drawImage(im,0,0,cv.width,cv.height);
mkState.undo=[];mkSnap();
$('markupModal').hidden=false;
};
im.src=src;
document.querySelectorAll('#markupModal .mktools [data-mk]').forEach(b=>b.classList.toggle('on',b.dataset.mk==='pen'));
const row=$('mkTextRow');if(row)row.classList.remove('on');if($('mkTextInput'))$('mkTextInput').value='';
}
function mkSnap(){if(!mkState)return;const cv=$('mkCanvas'),c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;c.getContext('2d').drawImage(cv,0,0);mkState.undo.push(c);if(mkState.undo.length>20)mkState.undo.shift();}
function mkRestore(src){if(!src)return;const cv=$('mkCanvas'),x=cv.getContext('2d');x.clearRect(0,0,cv.width,cv.height);x.drawImage(src,0,0);}
function mkPos(e){const cv=$('mkCanvas'),r=cv.getBoundingClientRect();if(!r.width||!r.height)return{x:0,y:0};const t=(e.changedTouches&&e.changedTouches[0])||(e.touches&&e.touches[0])||e;return{x:(t.clientX-r.left)*cv.width/r.width,y:(t.clientY-r.top)*cv.height/r.height};}
function closeMarkup(){$('markupModal').hidden=true;mkState=null;}
async function saveMarkup(){
if(!mkState)return;
const data=$('mkCanvas').toDataURL('image/jpeg',0.85);
if(mkState.kind==='ppm'&&mkState.extra){
const x=mkState.extra.issue;if(x){if(!x.orig)x.orig=x.photos[mkState.extra.p]||null;x.photos[mkState.extra.p]=data;x.photoIds[mkState.extra.p]=null;psave();}
}else{
if(!state.photoOrig)state.photoOrig=Array(N).fill(null);
if(!state.photoOrig[mkState.i])state.photoOrig[mkState.i]=state.photos[mkState.i];
state.photos[mkState.i]=data;if(state.photoIds)state.photoIds[mkState.i]=null;showPhoto(mkState.i);save();
}
closeMarkup();toast('Marked-up photo saved on this report');
}
let pvList=[],pvI=0,pvScale=1,pvX=0,pvY=0,pvLast=null;
function viewPhotosOf(){
if(kind==='ppm'){
const out=[];pjobs.forEach((j,ji)=>{
(j.issues||[]).forEach((iss,q)=>[0,1].forEach(p=>{if(isPic(iss.photos[p]))out.push({src:iss.photos[p],cap:(iss.text||('Issue '+(q+1)))+' – photo '+(p+1),el:null});}));
if(isPic(j.ticketPhoto))out.push({src:j.ticketPhoto,cap:'Job ticket',el:null});
});
return out;
}
return state.photos.map((p,i)=>isPic(p)?{src:p,cap:(form['cap'+i]&&form['cap'+i].value)||('Photo '+(i+1)),i}:null).filter(Boolean);
}
function openPhotoViewer(startSrc){
pvList=viewPhotosOf();if(!pvList.length)return;
pvI=Math.max(0,pvList.findIndex(p=>p.src===startSrc));if(pvI<0)pvI=0;
pvScale=1;pvX=0;pvY=0;$('photoViewer').hidden=false;showPv();
}
function showPv(){const it=pvList[pvI];if(!it)return;$('pvTitle').textContent='Photo '+(pvI+1)+' of '+pvList.length;$('pvCap').textContent=it.cap||'';const img=$('pvImg');img.src=it.src;img.style.transform='translate(-50%,-50%) scale(1)';pvScale=1;pvX=0;pvY=0;}
function closePhotoViewer(){$('photoViewer').hidden=true;pvList=[];}
window.__maydayTest={cfgLabelFix,openPhotoViewer,viewPhotosOf,closePhotoViewer,openReport,refresh,getMode:()=>mode,setMode,openMarkup,closeMarkup,saveMarkup,setJobPhoto(i,src){state.photos[i]=src;if(typeof showPhotos==='function')showPhotos();},kbRenderPeek,STORE_PFX,sk,IS_TEST_PAGE,hasUserData,sweepEmptyDrafts,jobDraftHas,ppmDraftHas,KEY,PPMKEY,PARKKEY,todayISO,IDB};
function applyPv(){const img=$('pvImg');img.style.transform='translate(calc(-50% + '+pvX+'px), calc(-50% + '+pvY+'px)) scale('+pvScale+')';}
['gesturestart','gesturechange','gestureend'].forEach(ev=>document.addEventListener(ev,e=>{if($('photoViewer')&&!$('photoViewer').hidden)return;e.preventDefault();},{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches&&e.touches.length>1&&!($('photoViewer')&&!$('photoViewer').hidden))e.preventDefault();},{passive:false});
let adminDraft=null,cboxFresh={};
function renderAdmin(){
const c=JSON.parse(JSON.stringify(adminDraft||APP_CFG||defaultCfgClient()));
adminDraft=c;
const feats=Object.keys(FEAT_LABELS).filter(k=>k!=='tabLayout').map(k=>`<label class="tog"><span>${esc(FEAT_LABELS[k])}</span><input type="checkbox" data-feat="${k}" ${c.features[k]!==false&&(c.features[k]===true||FEAT_DEFAULTS[k])?'checked':''}></label>`).join('');
const fld=(kind,labels)=>{
const map=c.fields[kind]||{},req=new Set(c.required[kind]||[]);
return Object.keys(labels).map(id=>{
const cfg=map[id]||{};const show=cfg.show!==false;const required=!!cfg.required||req.has(id);
return`<div class="fldrow" data-fk="${kind}" data-fid="${id}"><input type="text" data-flab value="${esc(cfgLabelFix(cfg.label||labels[id]))}"><label><input type="checkbox" data-fshow ${show?'checked':''}> Show</label><label><input type="checkbox" data-freq ${required?'checked':''}> Required</label></div>`;
}).join('');
};
const boxes=(c.customBoxes||[]).map((b,i)=>`<div class="cboxed" data-bi="${i}" data-bid="${esc(b.id||'')}">
      <div class="prow cboxrow"><input type="text" data-blab value="${esc(b.label||'')}" placeholder="Label"><select data-btype><option value="text"${b.type==='text'?' selected':''}>Text</option><option value="longtext"${b.type==='longtext'?' selected':''}>Long text</option><option value="dropdown"${b.type==='dropdown'?' selected':''}>Dropdown</option><option value="yesno"${b.type==='yesno'?' selected':''}>Yes / no</option><option value="number"${b.type==='number'?' selected':''}>Number</option></select><select data-bkind><option value="both"${b.kind==='both'?' selected':''}>Job &amp; PPM</option><option value="job"${b.kind==='job'?' selected':''}>Job only</option><option value="ppm"${b.kind==='ppm'?' selected':''}>PPM only</option></select><button type="button" class="ascan" data-bhide>${b.hidden?'Show':'Hide'}</button>${(cboxFresh[b.id]||!cboxNamed(b))?'<button type="button" class="ascan cboxdel" data-bdel>Delete</button>':''}</div>
      ${!cboxNamed(b)?'<p class="cboxwarn">Not shown on reports – it has no proper name. Type a name, or tap Delete'+(cboxFresh[b.id]?'':' (old reports keep anything typed in it)')+'.</p>':''}
      <label class="tog"><span>Required</span><input type="checkbox" data-breq ${b.required?'checked':''}></label>
      <label class="tog"><span>Show on PDF</span><input type="checkbox" data-bpdf ${b.showOnPdf!==false?'checked':''}></label>
      <input type="text" data-bopts value="${esc((b.options||[]).join(', '))}" placeholder="Dropdown options, comma separated">
    </div>`).join('')||'<p class="shint">No custom boxes yet.</p>';
const types=(c.lists.jobTypes||[]).map(t=>t.label).join('\n');
const cat=(c.lists.partsCatalogue||[]).map(p=>[p.name,p.partNo].filter(Boolean).join(' | ')).join('\n');
const snips=(c.lists.faultSnippets||[]).join('\n');
const tStart=(c.lists.timeChips&&c.lists.timeChips.tStart||[]).join(', ');
const tFinish=(c.lists.timeChips&&c.lists.timeChips.tFinish||[]).join(', ');
const pdf=c.pdf||{},st=c.style||{};
$('adminBody').innerHTML=`<button type="button" class="admairev" id="admAiRev"><span>🤖</span><span><b>AI review</b><small id="admAiN">Saved twice, same numbers and things the AI isn’t sure about – only you see this. You can talk to the AI on each one.</small></span><span class="go">›</span></button><button type="button" class="admairev" id="admAmgr"><span>🗂</span><span><b>Asset manager</b><small>Organise assets into main machines and parts, join, move, reorder and bin – only you see this.</small></span><span class="go">›</span></button>
      <div class="adminsec shut" id="snSec"><h2>Site notes &amp; AI rules <span class="chev">▾</span></h2><div class="abody" id="snBody"></div></div>
      <div class="adminsec shut" id="jgSec"><h2>Job guides <span class="chev">▾</span></h2><div class="abody" id="jgBody"></div></div>
      <div class="adminsec"><h2>Features <span class="chev">▾</span></h2><div class="abody">${feats}</div></div>
      <div class="adminsec shut"><h2>Job form fields <span class="chev">▾</span></h2><div class="abody"><p class="shint">Rename a field, hide it, or mark it required. Hiding a box does not delete values already saved.</p>${fld('job',JOB_FLABELS)}</div></div>
      <div class="adminsec shut"><h2>PPM form fields <span class="chev">▾</span></h2><div class="abody">${fld('ppm',PPM_FLABELS)}</div></div>
      <div class="adminsec"><h2>Custom information boxes <span class="chev">▾</span></h2><div class="abody" id="adminBoxes">${boxes}<div class="cboxnew" id="cboxNew" hidden><label for="cboxName">Name of the new box</label><div class="prow"><input type="text" id="cboxName" placeholder="e.g. Line speed" maxlength="80" autocapitalize="sentences"><button type="button" class="ascan" id="cboxAddGo">Add</button><button type="button" class="ascan" id="cboxAddNo">Cancel</button></div></div><button type="button" id="addCbox" class="partsadd">+ Add a custom box</button></div></div>
      <div class="adminsec shut"><h2>Dropdown lists <span class="chev">▾</span></h2><div class="abody">
        <label>Job types (one per line)</label><textarea id="alTypes" style="min-height:90px">${esc(types)}</textarea>
        <label>Parts &amp; materials catalogue (name | part no., one per line)</label><textarea id="alCat" style="min-height:90px">${esc(cat)}</textarea>
        <div hidden><!-- next-update item 3: quick picks + snippet chips retired; kept so saved lists round-trip unchanged --><textarea id="alSnips">${esc(snips)}</textarea><input type="text" id="alTStart" value="${esc(tStart)}"><input type="text" id="alTFinish" value="${esc(tFinish)}"></div>
        <p class="shint">Team names and clients &amp; sites are still edited in the ordinary Settings page.</p>
      </div></div>
      <div class="adminsec shut"><h2>PDF layout <span class="chev">▾</span></h2><div class="abody">
        <label>Header text</label><input type="text" id="apHead" value="${esc(pdf.headerText||'')}" placeholder="Mayday Maintenance">
        <label>Accent colour</label><input type="text" id="apAccent" value="${esc(pdf.accent||'#c8102e')}">
        <label>Density</label><select id="apDens"><option value="comfortable"${pdf.density!=='compact'?' selected':''}>Comfortable</option><option value="compact"${pdf.density==='compact'?' selected':''}>Compact</option></select>
        <label>Photo size</label><select id="apPSize"><option value="small"${pdf.photoSize==='small'?' selected':''}>Small</option><option value="medium"${pdf.photoSize!=='small'&&pdf.photoSize!=='large'?' selected':''}>Medium</option><option value="large"${pdf.photoSize==='large'?' selected':''}>Large</option></select>
        <label>Photo columns (job reports)</label><select id="apCols"><option value="2"${Number(pdf.photoCols)===2?' selected':''}>2</option><option value="3"${Number(pdf.photoCols)!==2&&Number(pdf.photoCols)!==1?' selected':''}>3</option></select>
        <label class="tog"><span>Show safety section</span><input type="checkbox" id="apSafety" ${pdf.showSafety!==false?'checked':''}></label>
        <label class="tog"><span>Show parts section</span><input type="checkbox" id="apParts" ${pdf.showParts!==false?'checked':''}></label>
        <label class="tog"><span>Show permit</span><input type="checkbox" id="apPermit" ${pdf.showPermit!==false?'checked':''}></label>
      </div></div>
      <div class="adminsec shut"><h2>App style <span class="chev">▾</span></h2><div class="abody">
        <label>Accent colour</label><input type="text" id="asAccent" value="${esc(st.accent||'#c8102e')}">
        <label>Density</label><select id="asDens"><option value="comfortable"${st.density!=='compact'?' selected':''}>Comfortable</option><option value="compact"${st.density==='compact'?' selected':''}>Compact</option></select>
        <label>Default theme</label><select id="asTheme"><option value="system"${st.theme==='system'||!st.theme?' selected':''}>Follow the phone</option><option value="light"${st.theme==='light'?' selected':''}>Light</option><option value="dark"${st.theme==='dark'?' selected':''}>Dark</option></select>
        <label>Font size</label><select id="asFont"><option value="small"${st.fontSize==='small'?' selected':''}>Small</option><option value="medium"${st.fontSize!=='small'&&st.fontSize!=='large'?' selected':''}>Medium</option><option value="large"${st.fontSize==='large'?' selected':''}>Large</option></select>
        <p class="shint">Inputs stay at 16px so iPhone does not zoom in. People can still override dark mode in ordinary Settings.</p>
      </div></div>`;
if(typeof syncCboxOptVis==='function')syncCboxOptVis($('adminBody'));
}
function harvestAdmin(){
const c=adminDraft||defaultCfgClient();
c.features=c.features||{};
$('adminBody').querySelectorAll('[data-feat]').forEach(inp=>{c.features[inp.dataset.feat]=inp.checked;});
c.fields={job:{},ppm:{}};c.required={job:[],ppm:[]};
$('adminBody').querySelectorAll('.fldrow').forEach(row=>{
const kind=row.dataset.fk,id=row.dataset.fid;
const label=row.querySelector('[data-flab]').value.trim();
const show=row.querySelector('[data-fshow]').checked;
const required=row.querySelector('[data-freq]').checked;
c.fields[kind][id]={show,required,label};
if(required)c.required[kind].push(id);
});
const boxes=[];
$('adminBody').querySelectorAll('.cboxed').forEach(el=>{
boxes.push({id:el.dataset.bid||('c'+Math.random().toString(36).slice(2,7)),label:el.querySelector('[data-blab]').value.trim()||'Custom field',type:el.querySelector('[data-btype]').value,kind:el.querySelector('[data-bkind]').value,required:el.querySelector('[data-breq]').checked,showOnPdf:el.querySelector('[data-bpdf]').checked,hidden:el.querySelector('[data-bhide]').textContent==='Show',options:(el.querySelector('[data-bopts]').value||'').split(',').map(s=>s.trim()).filter(Boolean)});
});
c.customBoxes=boxes;
const typ=$('alTypes').value.split(/\n+/).map(s=>s.trim()).filter(Boolean);
const ids=['type_breakdown','type_pm','type_project','type_fab','type_other'];
c.lists.jobTypes=typ.map((label,i)=>({id:(c.lists.jobTypes[i]&&c.lists.jobTypes[i].id)||ids[i]||('type_x'+i),label}));
c.lists.partsCatalogue=$('alCat').value.split(/\n+/).map(s=>s.trim()).filter(Boolean).map(line=>{const[name,...rest]=line.split('|');return{name:name.trim(),partNo:rest.join('|').trim()};});
c.lists.faultSnippets=$('alSnips').value.split(/\n+/).map(s=>s.trim()).filter(Boolean);
c.lists.timeChips={tStart:$('alTStart').value.split(/[,]+/).map(s=>s.trim()).filter(Boolean),tFinish:$('alTFinish').value.split(/[,]+/).map(s=>s.trim()).filter(Boolean)};
c.pdf=Object.assign({},c.pdf,{headerText:$('apHead').value.trim(),accent:$('apAccent').value.trim(),density:$('apDens').value,photoSize:$('apPSize').value,photoCols:Number($('apCols').value)||3,showSafety:$('apSafety').checked,showParts:$('apParts').checked,showPermit:$('apPermit').checked});
c.style=Object.assign({},c.style,{accent:$('asAccent').value.trim(),density:$('asDens').value,theme:$('asTheme').value,fontSize:$('asFont').value});
adminDraft=c;return c;
}
function admAiRevGo(){dbStack=[['home']];dbForm=null;setMode('kbpeek');dbSug=null;dbGo(['aisug']);dbLoadSug();}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#admAiRev'))admAiRevGo();});
async function admAiCount(){if(!HAS_GS||!netOnline()||!adminTok())return;try{const s=await gs('nightlyStatus',adminTok());const el=$('admAiN');if(el&&s&&s.open)el.textContent=[s.joins?s.joins+' saved twice / same number':'',s.checks?s.checks+' to check':'',(s.open-(s.joins||0)-(s.checks||0))>0?(s.open-(s.joins||0)-(s.checks||0))+' other ideas':''].filter(Boolean).join(' · ')+' – only you see this.';}catch(e){}}
async function openAdminSettings(){
adminDraft=JSON.parse(JSON.stringify(APP_CFG||defaultCfgClient()));
renderAdmin();setMode('admin');admAiCount();
}
async function tryAdminCode(){
if(!netOnline()){$('adminLockMsg').textContent='This needs an internet connection';return;}
const code=$('adminCode').value;const b=$('adminGo');b.disabled=true;b.textContent='Checking…';
$('adminLockMsg').textContent='';
try{
const r=await gs('adminUnlock',code);
setAdminTok(r.token);$('adminCode').value='';
await refreshConfig();if(isDeskUrl())deskOpen();else openAdminSettings();
}catch(e){
const m=errMsg(e).replace(/^Error:\s*/,'');
$('adminLockMsg').textContent=/ADMIN_CODE_NOT_SET/.test(m)?'The admin code has not been set on the server yet.':/Wrong admin/.test(m)?'Wrong admin code – try again.':m;
}finally{b.disabled=false;b.textContent='Unlock';}
}
async function enterAdminIfUrl(){
if(!isAdminUrl()||!PIN)return;
if(adminTok()){await refreshConfig();if(isDeskUrl())deskOpen();else openAdminSettings();return;}
setMode('adminlock');
}
async function afterUnlocked(){await refreshConfig();enterAdminIfUrl();aiPaint();aiRefresh(true);}
window.__maydayAdmin=t=>{if(window.__demo)setAdminTok(t);};
window.__maydayRefreshAll=async()=>{await refreshConfig();await aiRefresh(true);aiPaint();};
window.addEventListener('hashchange',()=>{if(PIN&&isAdminUrl())enterAdminIfUrl();});
window.addEventListener('popstate',()=>{if(PIN&&isAdminUrl())enterAdminIfUrl();});
const typPick=$('jobTypePick');if(typPick)typPick.addEventListener('click',openTypeSheet);
if($('typeDone'))$('typeDone').addEventListener('click',closeTypeSheet);
if($('typeSheet'))$('typeSheet').addEventListener('click',e=>{if(e.target.id==='typeSheet')closeTypeSheet();});
if($('openPartsPage'))$('openPartsPage').addEventListener('click',openPartsPage);
if($('partsDone'))$('partsDone').addEventListener('click',closePartsPage);
if($('partsSheet'))$('partsSheet').addEventListener('click',e=>{if(e.target.id==='partsSheet')closePartsPage();});
if($('partFreeAdd'))$('partFreeAdd').addEventListener('click',()=>{const name=$('partFreeName').value.trim(),no=$('partFreeNo').value.trim(),qty=$('partFreeQty').value.trim(),bin=$('partFreeBin').value.trim();if(!name&&!no)return;const rows=readPartRows();const r={name,partNo:no,qty:qty||'1'};if(bin)r.bin=bin;rows.push(r);renderPartRows(rows);$('partFreeName').value=$('partFreeNo').value=$('partFreeBin').value=$('partFreeQty').value='';});
if($('partRows'))$('partRows').addEventListener('click',e=>{if(!e.target.classList.contains('pr'))return;e.target.closest('.prow').remove();if(!$('partRows').querySelector('.prow'))renderPartRows([]);});
document.addEventListener('click',e=>{
const mic=e.target.closest('.micbtn');if(mic){e.preventDefault();startMic(mic.dataset.mic,mic);return;}
const scan=e.target.closest('[data-asset-scan],.jscanasset');if(scan){e.preventDefault();const inp=scan.closest('.assetrow,.job')?scan.parentElement.querySelector('input[name=asset],.jmotor,.jasset'):form.asset;openAssetScan(inp||form.asset);return;}
const mk=e.target.closest('.mkbtn');if(mk){e.preventDefault();if(mk.dataset.kind==='ppm')return;openMarkup(+mk.dataset.i,'job');return;}
const hitem=e.target.closest('.hitem');if(hitem&&hitem.dataset.hid){e.preventDefault();openReport(hitem.dataset.hid);return;}
const sc=e.target.closest('.safechips button');if(sc){e.preventDefault();const box=sc.closest('.safechips');const fm=box.closest('form');const key=box.dataset.safe==='hazards'?'safeHazards':'safeControls';sc.classList.toggle('on');if(fm&&fm[key])fm[key].value=[...box.querySelectorAll('button.on')].map(b=>b.dataset.v).join('|');if(fm===form)save();else psave();return;}
if(e.target.id==='addCbox'){e.preventDefault();const nb=$('cboxNew');if(nb){nb.hidden=false;e.target.hidden=true;const ni=$('cboxName');if(ni){ni.value='';ni.focus();}}return;}
if(e.target.id==='cboxAddNo'){e.preventDefault();const nb=$('cboxNew');if(nb)nb.hidden=true;if($('addCbox'))$('addCbox').hidden=false;return;}
if(e.target.id==='cboxAddGo'){e.preventDefault();const nm=String(($('cboxName')||{}).value||'').trim();
if(!cboxNamed({label:nm})){toast('Type a name for the box first (e.g. Line speed)');const ni=$('cboxName');if(ni)ni.focus();return;}
harvestAdmin();adminDraft.customBoxes=adminDraft.customBoxes||[];const id='c'+Math.random().toString(36).slice(2,7);cboxFresh[id]=1;
adminDraft.customBoxes.push({id,kind:'both',type:'text',label:nm.slice(0,80),required:false,showOnPdf:true,hidden:false,options:[]});renderAdmin();toast('Box added – press Save settings to keep it');return;}
if(e.target.dataset&&e.target.dataset.bdel!=null){e.preventDefault();const row=e.target.closest('.cboxed');if(!row)return;const lab=(row.querySelector('[data-blab]')||{}).value||'this box';
ask('Delete the custom box “'+lab+'”?'+(cboxFresh[row.dataset.bid]?'':' Reports already saved keep anything typed in it.'),'Delete','Keep').then(y=>{if(!y)return;harvestAdmin();const i=+row.dataset.bi;if(adminDraft.customBoxes&&adminDraft.customBoxes[i]&&adminDraft.customBoxes[i].id===row.dataset.bid)adminDraft.customBoxes.splice(i,1);renderAdmin();toast('Deleted – press Save settings to keep the change');});return;}
if(e.target.dataset&&e.target.dataset.bhide!=null){e.target.textContent=e.target.textContent==='Hide'?'Show':'Hide';return;}
const h2=e.target.closest('#adminView .adminsec>h2');if(h2){h2.parentElement.classList.toggle('shut');return;}
});
function assetInp(el){return el&&(el.name==='asset'||el.name==='machine'||el.name==='line'||/^j\d_(asset|machine)$/.test(el.name||'')||el.classList.contains('jmotor')||el.classList.contains('jasset'));}
[form,pform].forEach(fm=>['input','change'].forEach(ev=>fm.addEventListener(ev,e=>{if(assetInp(e.target))scheduleAssetHist(e.target);})));
if(window.__demo)window.__maydayHist=runAssetHist;
const mkc=$('mkCanvas');
if(mkc){
const mkStyle=x=>{x.strokeStyle=mkState.color;x.fillStyle=mkState.color;x.lineWidth=5;x.lineCap='round';x.lineJoin='round';};
const start=e=>{if(!mkState||$('markupModal').hidden)return;if(e.pointerType==='mouse'&&e.button!=null&&e.button!==0)return;if(mkState.drawing)return;if(e.cancelable)e.preventDefault();if(e.stopPropagation)e.stopPropagation();if(e.pointerId!=null&&mkc.setPointerCapture){try{mkc.setPointerCapture(e.pointerId);}catch(err){}}const p=mkPos(e);mkState.drawing=true;mkState.start=p;if(mkState.tool==='text'){const t=(($('mkTextInput')&&$('mkTextInput').value)||'').trim();if(t){mkSnap();const x=mkc.getContext('2d');x.fillStyle=mkState.color;x.font='bold 56px sans-serif';x.textBaseline='middle';x.fillText(t,p.x,p.y);}else{toast('Type a label in the box, then tap the photo');}mkState.drawing=false;return;}mkSnap();const x=mkc.getContext('2d');mkStyle(x);x.beginPath();x.moveTo(p.x,p.y);};
const move=e=>{if(!mkState||!mkState.drawing)return;if(e.cancelable)e.preventDefault();if(e.stopPropagation)e.stopPropagation();const p=mkPos(e),x=mkc.getContext('2d');
if(mkState.tool==='pen'){mkStyle(x);x.lineTo(p.x,p.y);x.stroke();}
else if(mkState.tool==='arrow'||mkState.tool==='circle'){mkRestore(mkState.undo[mkState.undo.length-1]);mkStyle(x);const s=mkState.start;if(mkState.tool==='circle'){x.beginPath();const rx=p.x-s.x,ry=p.y-s.y;x.ellipse((s.x+p.x)/2,(s.y+p.y)/2,Math.max(1,Math.abs(rx)/2),Math.max(1,Math.abs(ry)/2),0,0,Math.PI*2);x.stroke();}else{x.beginPath();x.moveTo(s.x,s.y);x.lineTo(p.x,p.y);x.stroke();const ang=Math.atan2(p.y-s.y,p.x-s.x),ah=Math.max(16,Math.min(36,Math.hypot(p.x-s.x,p.y-s.y)/4));x.beginPath();x.moveTo(p.x,p.y);x.lineTo(p.x-ah*Math.cos(ang-0.4),p.y-ah*Math.sin(ang-0.4));x.lineTo(p.x-ah*Math.cos(ang+0.4),p.y-ah*Math.sin(ang+0.4));x.closePath();x.fill();}}
};
const end=e=>{if(e&&e.pointerId!=null&&mkc.releasePointerCapture){try{if(!mkc.hasPointerCapture||mkc.hasPointerCapture(e.pointerId))mkc.releasePointerCapture(e.pointerId);}catch(err){}}if(mkState)mkState.drawing=false;};
mkc.addEventListener('pointerdown',start);mkc.addEventListener('pointermove',move);mkc.addEventListener('pointerup',end);mkc.addEventListener('pointercancel',end);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
mkc.addEventListener('touchstart',start,{passive:false});mkc.addEventListener('touchmove',move,{passive:false});mkc.addEventListener('touchend',end);mkc.addEventListener('touchcancel',end);window.addEventListener('touchend',end);window.addEventListener('touchcancel',end);
}
document.querySelectorAll('#markupModal [data-mk]').forEach(b=>b.addEventListener('click',()=>{mkState&&(mkState.tool=b.dataset.mk);document.querySelectorAll('#markupModal [data-mk]').forEach(x=>x.classList.toggle('on',x===b));const row=$('mkTextRow');if(row)row.classList.toggle('on',b.dataset.mk==='text');if(b.dataset.mk==='text'&&$('mkTextInput'))$('mkTextInput').focus();}));
document.querySelectorAll('#markupModal [data-col]').forEach(b=>b.addEventListener('click',()=>{if(mkState)mkState.color=b.dataset.col;document.querySelectorAll('#markupModal [data-col]').forEach(x=>x.classList.toggle('on',x===b));}));
if($('mkUndo'))$('mkUndo').addEventListener('click',()=>{if(!mkState||mkState.undo.length<2)return;mkState.undo.pop();mkRestore(mkState.undo[mkState.undo.length-1]);});
if($('mkCancel'))$('mkCancel').addEventListener('click',closeMarkup);
if($('mkSave'))$('mkSave').addEventListener('click',saveMarkup);
const stage=$('pvStage');
if(stage){
let sx=0,sy=0,lx=0,ly=0,startDist=0,startScale=1,moved=false;
const dist=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
stage.addEventListener('touchstart',e=>{if(!e.touches.length)return;moved=false;if(e.touches.length===2){startDist=dist(e.touches[0],e.touches[1]);startScale=pvScale;}else{sx=e.touches[0].clientX;sy=e.touches[0].clientY;lx=pvX;ly=pvY;}},{passive:true});
stage.addEventListener('touchmove',e=>{if($('photoViewer').hidden)return;e.preventDefault();if(e.touches.length===2){pvScale=Math.min(4,Math.max(1,startScale*dist(e.touches[0],e.touches[1])/startDist));moved=true;applyPv();}else if(e.touches.length===1){const dx=e.touches[0].clientX-sx,dy=e.touches[0].clientY-sy;if(Math.abs(dx)>8||Math.abs(dy)>8)moved=true;if(pvScale>1.05){pvX=lx+dx;pvY=ly+dy;applyPv();}}},{passive:false});
stage.addEventListener('touchend',e=>{if($('photoViewer').hidden)return;if(e.touches.length)return;if(!moved){if(pvScale>1.05){pvScale=1;pvX=0;pvY=0;applyPv();return;}closePhotoViewer();return;}
const dx=(e.changedTouches[0].clientX-sx);
if(pvScale<=1.05&&Math.abs(dx)>50){if(dx<0&&pvI<pvList.length-1)pvI++;else if(dx>0&&pvI>0)pvI--;showPv();}});
stage.addEventListener('click',e=>{if(e.target.id==='pvClose')return;if(!moved)closePhotoViewer();});
}
if($('pvClose'))$('pvClose').addEventListener('click',closePhotoViewer);
let lastTap=0,holdT=null;
function bindPhotoOpen(root){
root.addEventListener('pointerdown',e=>{
const img=e.target.closest('.box.has img, .jph .box.has img, .jticket img, #photos img, #jobs img');
if(!img||!img.src||!img.src.indexOf||img.src.indexOf('data:')!==0&&img.src.indexOf('blob:')!==0&&img.src.indexOf('http')!==0)return;
if(mode!=='view'&&!e.target.closest('body.ro')&&mode!=='view'){
}
const src=img.src;
holdT=setTimeout(()=>{holdT=null;if(mode==='view')openPhotoViewer(src);},450);
});
root.addEventListener('pointerup',e=>{if(holdT){clearTimeout(holdT);holdT=null;}
const img=e.target.closest('.box.has img, .jph .box.has img, .jticket img, #photos img, #jobs img');
if(!img||mode!=='view')return;
openPhotoViewer(img.src);
});
root.addEventListener('pointercancel',()=>{if(holdT){clearTimeout(holdT);holdT=null;}});
}
bindPhotoOpen(form);bindPhotoOpen(pform);
if($('adminGo'))$('adminGo').addEventListener('click',tryAdminCode);
if($('adminCode'))$('adminCode').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();tryAdminCode();}});
if($('adminLockClose'))$('adminLockClose').addEventListener('click',closeAdmin);
if($('adminSave'))$('adminSave').addEventListener('click',async()=>{
const cfg=harvestAdmin();const b=$('adminSave');b.disabled=true;b.textContent='Saving…';$('adminMsg').textContent='';
if(!netOnline()){$('adminMsg').textContent='This needs an internet connection';b.disabled=false;b.textContent='Save settings';return;}
try{const saved=await gs('saveConfig',adminTok(),cfg);cacheConfig(saved);$('adminMsg').textContent='Saved – other phones pick this up the next time they have signal.';toast('Admin settings saved');}
catch(e){const m=errMsg(e);if(/ADMIN_REQUIRED/.test(m)){setAdminTok('');setMode('adminlock');toast('Admin session ended – enter the code again');}else $('adminMsg').textContent=isNet(m)?'No signal – could not save. Try again when you have signal.':m.replace(/^Error:\s*/,'');}
finally{b.disabled=false;b.textContent='Save settings';}
});
if($('adminReset'))$('adminReset').addEventListener('click',async()=>{
if(!await ask('Reset all admin settings to the built-in defaults?','Reset','Cancel'))return;
adminDraft=defaultCfgClient();renderAdmin();toast('Defaults loaded – press Save settings to apply them');
});
let listKind='';
if($('kindBar'))$('kindBar').addEventListener('click',e=>{const b=e.target.closest('button[data-kind]');if(!b)return;listKind=b.dataset.kind||'';$('kindBar').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));renderList();});
const AS_KEY=sk('mayday-assist'),AS_PICK=sk('mayday-newpick');
var asLastScr=null,asS=null,asScreen=null,asCapturing=false,asBusyOn=null,asCurK=null,asEditing=false,asSig='',asStepSig='',asBusyT=null;
function asLoad(){try{const o=JSON.parse(localStorage.getItem(AS_KEY)||'null');return o&&o.v===1&&o.on?o:null;}catch(e){return null;}}
function asSave(){if(!asS)return;asS.at=Date.now();try{localStorage.setItem(AS_KEY,JSON.stringify(asS));}catch(e){}}
function asEnd(){asS=null;asCurK=null;try{localStorage.removeItem(AS_KEY);}catch(e){}asPillPaint();asStepsPaint();}
function asPick(v){try{localStorage.setItem(AS_PICK,v);}catch(e){}}
function asPicked(){try{return localStorage.getItem(AS_PICK)||'';}catch(e){return'';}}
function asChooserOn(){return!(window.__demo&&!/[?&]assist=1/.test(location.search));}
function asFlush(){try{if(mode==='new'){if(kind==='ppm')psave(true);else save(true);}}catch(e){}}
function asSlim(p){const o={};['wo','task','requested','assets','header','ticketType','simpleSteps','brief','keyPoints','checkSheet','more','ok','ai'].forEach(k=>{if(p&&p[k]!==undefined)o[k]=p[k];});return JSON.parse(JSON.stringify(o));}
function asTicket(wo){wo=String(wo||'').replace(/\s/g,'');if(!wo||!asS)return null;const t=(asS.tickets||[]).find(x=>x.wo===wo);return t?t.parsed:null;}
function asNice(t){t=String(t||'').trim();return t&&t===t.toUpperCase()?t.charAt(0)+t.slice(1).toLowerCase():t;}
function asRing(pct,size,label){const r=(size/2)-4,c=2*Math.PI*r,o=c*(1-Math.max(0,Math.min(1,pct)));
return`<span class="asring" style="width:${size}px;height:${size}px" aria-hidden="true"><svg viewBox="0 0 ${size} ${size}"><circle cx="${size/2}" cy="${size/2}" r="${r}" class="bg"/><circle cx="${size/2}" cy="${size/2}" r="${r}" class="fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${o.toFixed(1)}"/></svg><b>${label}</b></span>`;}
function asData(){const live=mode==='new';let jf={},jp=[],pf={},pl=[];
if(live&&kind==='job'){jf=collect();jp=state.photos||[];}else{const d=partDraft('job');jf=(d&&d.fields)||{};jp=(d&&d.photos)||[];}
if(live&&kind==='ppm'){pf=collectP();pl=(pjobs||[]).filter(jobHas);}else{const d=partDraft('ppm');pf=(d&&d.fields)||{};pl=(d&&d.jobs)||[];}
const b=asS&&asS.bundle;if(b){if(jf.bundle&&jf.bundle!==b){jf={};jp=[];}if(pf.bundle&&pf.bundle!==b){pf={};pl=[];}}
return{jf,jp,pf,pl};}
function asJobSlots(f){const out=[];const man=(asS&&asS.manual)||[];for(let n=1;n<=XJ_MAX;n++){const p=n===1?'':'j'+n+'_';if(n>1&&!((p+'machine')in f))break;
const g=x=>String(f[p+x]==null?'':f[p+x]).trim();if(g('machine')||g('jobNo')||g('workDone')||g('requested')||g('asset')||chkRead(f[p+'checks'])||man.includes('j'+n))out.push(n);}return out;}
function asPhotoCount(f,ph,n){let c=0;(ph||[]).forEach((x,i)=>{if(!x)return;const t=+(f['pj'+i]||1)||1;if(t===n)c++;});return c;}
function asJobSteps(f,ph,n,key){const p=n===1?'':'j'+n+'_';const g=x=>String(f[p+x]==null?'':f[p+x]).trim();const c=chkRead(f[p+'checks']);const T=(asS&&asS.ticks&&asS.ticks[key])||{};const S=[];
S.push({id:'id',ic:'🏷',t:'Check the asset and work order',s:[g('machine'),g('jobNo')&&'WO '+g('jobNo'),g('asset')].filter(Boolean).join(' · ')||'Asset, WO number and Motor / ID (the isolator M-number)',done:!!((g('machine')||g('asset'))&&g('jobNo')),req:1,go:{f:(g('machine')||g('asset'))?'jobNo':'machine'}});
if(c&&(c.steps||[]).length){const d=c.steps.filter(x=>x.done).length;S.push({id:'how',ic:'🧭',t:'Follow “Do it like this”',s:d+' of '+c.steps.length+' ticked',done:d===c.steps.length||!!T.how,tick:'Skip',go:{bf:1}});}
if(c&&(c.items||[]).length){const k=chkCount(c);S.push({id:'sheet',ic:'☑️',t:'Fill in the check sheet',s:k.done+' of '+k.all+' done'+(k.bad?' · '+k.bad+' not OK':''),done:k.all>0&&k.done>=k.all,bad:!!k.bad,go:{chk:1}});}
S.push({id:'work',ic:'✍️',t:'Write what you did',s:g('workDone')?g('workDone').slice(0,80):'Work carried out – plain words are fine',done:!!g('workDone'),req:1,go:{f:'workDone'}});
const ntw=g('tested')==='no'&&!g('notTestedWhy');S.push({id:'status',ic:'🏁',t:'Say how it ended',s:ntw?'Say why it couldn’t be tested':g('status')?(STATUS[g('status')]||g('status')):'Complete, temporary fix or further work needed',done:!!g('status')&&!ntw,req:1,go:{f:ntw?'notTestedWhy':'status'}});
const by=String(f.completedBy||'').trim();S.push({id:'sign',ic:'🖊',t:'Sign off with your name',s:by||'Completed by',done:!!by,req:1,go:{f:'completedBy'}});return S;}
function asPpmSteps(x,pf,key){const T=(asS&&asS.ticks&&asS.ticks[key])||{};const S=[];const c=x.checks||null;
S.push({id:'id',ic:'🏷',t:'Check the work order and asset',s:[x.wo&&'WO '+x.wo,x.asset,x.motor].filter(Boolean).join(' · ')||'WO number, asset and Motor / ID',done:!!(x.wo&&(x.asset||x.motor)),req:1,go:{pp:'id'}});
const items=((c&&c.items)||[]).map((it,i)=>Object.assign({i},it)).filter(it=>it.kind!=='note');
items.forEach(it=>{const d=it.kind==='reading'?!!(String(it.r||'').trim()||it.v):!!it.v;S.push({id:'c'+it.i,ic:it.kind==='reading'?'📏':'☑️',t:it.t,s:d?(it.v==='bad'?'Not OK':it.kind==='reading'&&it.r?it.r+(it.unit?' '+it.unit:''):'OK'):[it.exp&&'Expect '+it.exp,it.unit].filter(Boolean).join(' · ')||'Check it',done:d,bad:it.v==='bad',go:{pp:'sheet'},item:1});});
const iss=(x.issues||[]).filter(i=>String(i.text||'').trim());
if(!items.length)S.push({id:'look',ic:'🔍',t:'Inspect it and note anything wrong',s:iss.length?iss.length+' issue'+(iss.length>1?'s':''):x.result==='notdone'?'Not done':'Tap “OK” if all is well',done:!!(x.result||iss.length||String(x.note||'').trim())||!!T.look,tick:'OK',go:{pp:'card'}});
if(x.result==='issue'||iss.length)S.push({id:'issue',ic:'⚠️',t:'A note and a photo for each issue',s:iss.length?iss.length+' issue'+(iss.length>1?'s':''):'Say what you found',done:iss.length>0&&iss.every(i=>i.photos&&(i.photos[0]||i.photos[1])),go:{pp:'card'}});
const by=String(pf.completedBy||'').trim();S.push({id:'sign',ic:'🖊',t:'Sign off with your name',s:by||'Completed by',done:!!by,req:1,go:{pp:'sign'}});return S;}
function asJobCounts(f,ph,n){const p=n===1?'':'j'+n+'_';const rx=n===1?/^(pDesc|pNo)\d+$/:new RegExp('^'+p+'p[dn]\\d+$');const np=new Set(Object.keys(f).filter(k=>rx.test(k)&&String(f[k]||'').trim()).map(k=>k.replace(/\D+/g,'').slice(-2))).size;return{np,nph:asPhotoCount(f,ph,n)};}
function asStatus(S){const done=S.filter(s=>s.done).length,total=S.length;const work=S.filter(s=>s.done&&s.id!=='id'&&s.id!=='sign').length;
return{done,total,pct:total?done/total:0,st:done===total?'done':work?'prog':'new',left:S.filter(s=>s.req&&!s.done)};}
const AS_COVER=['machine','jobNo','workDone','status','completedBy','asset'];
function asMiss(k,f){try{return missingIds(k,f)||[];}catch(e){return[];}}
function asMustStep(k,ids){if(!ids.length)return null;return{id:'must',ic:'❗',t:'Fill in the must-have boxes',s:ids.slice(0,4).map(id=>{try{return missLabel(k,id);}catch(e){return id;}}).join(', ')+(ids.length>4?' +'+(ids.length-4)+' more':''),done:false,req:1,go:{miss:ids[0],k}};}
function asAddMust(S,st){if(!st)return S;const i=S.findIndex(x=>x.id==='sign');S.splice(i<0?S.length:i,0,st);return S;}
function asItems(){const D=asData();const out=[];const slots=asJobSlots(D.jf);
const mj=slots.length?asMiss('job',D.jf).filter(id=>!AS_COVER.includes(String(id).replace(/^j\d_/,''))):[];const mp=D.pl.length?asMiss('ppm',D.pf).filter(id=>!AS_COVER.includes(id)):[];
slots.forEach((n,ix)=>{const f=D.jf,p=n===1?'':'j'+n+'_';const g=x=>String(f[p+x]==null?'':f[p+x]).trim();const c=chkRead(f[p+'checks']);const key='j'+n;
const mine=mj.filter(id=>n===1?(!/^j\d_/.test(id)||!slots.includes(+String(id).slice(1,2))):String(id).indexOf(p)===0);const S=asAddMust(asJobSteps(f,D.jp,n,key),asMustStep('job',mine));
out.push(Object.assign({key,type:'job',n,miss:mine,wo:g('jobNo'),name:g('machine')||g('requested').slice(0,40)||'New job',mno:g('asset'),line:g('line'),want:(c&&c.brief)||g('requested'),cs:c&&(c.items||[]).length?chkCount(c):null,parts:((c&&c.parts)||[]).length,steps:S,started:!!(g('workDone')||g('status'))},asJobCounts(f,D.jp,n),asStatus(S)));});
D.pl.forEach((x,i)=>{const key='p'+i;const S=asAddMust(asPpmSteps(x,D.pf,key),i===0?asMustStep('ppm',slots.length?mp.filter(id=>!PART_SHARED.includes(id)):mp):null);const c=x.checks;const tt=asTicket(x.wo);const tn=tt&&((tt.assets||[])[0]||{}).machineName;
out.push(Object.assign({key,type:'ppm',n:i,wo:x.wo||'',name:tn||x.asset||asNice(x.task)||'Inspection',mno:x.motor||'',line:'',want:(c&&c.brief)||x.task||'',cs:c&&(c.items||[]).length?chkCount(c):null,parts:((c&&c.parts)||[]).length,steps:S,started:!!(x.result||(x.issues||[]).length||String(x.note||'').trim())},asStatus(S)));});
const ord=(asS&&asS.order)||[];out.sort((a,b)=>{const ia=ord.indexOf(a.key),ib=ord.indexOf(b.key);return(ia<0?999:ia)-(ib<0?999:ib)||(a.type===b.type?a.n-b.n:a.type==='job'?-1:1);});
return{items:out,D};}
function asRemap(kind_,gone){if(!asS)return;const re=kind_==='job'?/^j(\d+)$/:/^p(\d+)$/;const lo=kind_==='job'?1:0;
const mv=k=>{const m=String(k).match(re);if(!m)return k;const v=+m[1];if(v===gone)return null;return v>gone?(kind_==='job'?'j':'p')+(v-1):k;};
asS.order=(asS.order||[]).map(mv).filter(Boolean);asS.manual=(asS.manual||[]).map(mv).filter(Boolean);const t={};Object.keys(asS.ticks||{}).forEach(k=>{const n=mv(k);if(n)t[n]=asS.ticks[k];});asS.ticks=t;if(asS.cur&&mv(asS.cur)!==asS.cur)asS.cur=mv(asS.cur);asSave();}
function asEl(){let v=$('asView');if(!v){v=document.createElement('div');v.id='asView';v.className='asview no-print';v.hidden=true;document.body.appendChild(v);}return v;}
var asSetupOnly=false;
function asShow(screen,setupOnly){asSetupOnly=screen==='capture'&&!!setupOnly;asScreen=screen;const v=asEl();v.hidden=false;document.body.classList.add('asopen');if(asS&&(screen==='board'||screen==='capture')){asS.screen=screen;asS.cur=null;asS.sheet=null;asSave();}
asPaint(true);v.scrollTop=0;asPillPaint();asStepsPaint();}
function asHide(){asScreen=null;asLastScr=null;const v=asEl();v.hidden=true;v.innerHTML='';document.body.classList.remove('asopen');asPillPaint();}
function asPaint(force){try{jgPaintAssisted();}catch(e){}if(!asScreen)return;const v=asEl();let h='';
if(asScreen==='choose')h=asChooseHtml();else if(asScreen==='capture')h=asCaptureHtml();else if(asScreen==='board')h=asBoardHtml();
if(!force&&h===asSig)return;asSig=h;const y=v.scrollTop;const ae=document.activeElement;const keep=ae&&v.contains(ae)&&ae.id;const enter=asLastScr!==asScreen;asLastScr=asScreen;const qv=$('qsView');const keepQ=qv&&v.contains(qv)?qv:null;if(keepQ)keepQ.remove();v.innerHTML=`<div class="asin as-${asScreen}${enter?' enter':''}">${h}</div>`;v.scrollTop=y;
if(keepQ){const hq=v.querySelector('.asqshold');if(hq)hq.appendChild(keepQ);else{keepQ.classList.remove('inl');document.body.appendChild(keepQ);}const vd=$('qsVid');if(vd&&vd.play)vd.play().catch(()=>{});}
if(keep&&$(keep)){const el=$(keep);el.focus({preventScroll:true});try{const L=el.value.length;el.setSelectionRange(L,L);}catch(e){}}}
function asChooseHtml(){const last=asPicked();if(asS&&asSessionEmpty_()){asDropEmpty_().then(x=>{if(x&&asScreen==='choose')asPaint(true);}).catch(()=>{});}const s=asS&&!asSessionEmpty_()?asS:null;let res='';
if(s){const it=asItems().items;const dn=it.filter(x=>x.st==='done').length;res=`<div role="button" tabindex="0" class="asresume" data-as="resume"><span class="asri">📋</span><span><b>Carry on – your job board</b><small>${it.length?it.length+' job'+(it.length>1?'s':'')+' · '+dn+' done':'Nothing scanned yet'}</small></span><span class="go">›</span></div>`;}
return`<div class="ashero"><div class="astop"><button type="button" class="asnav" data-as="home" aria-label="Back to Home">‹ Back</button></div><h1>New report</h1><p>How do you want to do it?</p></div>
<div class="aspad">${res}
<div class="aschoice manual${last==='manual'?' last':''}"><div role="button" tabindex="0" class="aschit" data-as="manual-job"><span class="asci">✍️</span><span class="asct"><b>Manual</b><span>Fill it in yourself</span><small>The classic report, just like now. Pick the client and site, then type it in.</small></span>${last==='manual'?'<em class="aslast">Last time</em>':''}</div>
<div class="asmbtns"><button type="button" data-as="manual-job" data-strict="1">🔧 Job report</button><button type="button" data-as="manual-ppm">📋 PPM inspections</button></div></div>
<div role="button" tabindex="0" class="aschoice assist${last==='assist'?' last':''}" data-as="assist"><div class="aschit"><span class="asci">✨</span><span class="asct"><b>Job board view</b><span>Scan your tickets and permit – we’ll set it all up</span><small>Every job laid out for you, with the steps to finish each one.</small></span>${last==='assist'?'<em class="aslast">Last time</em>':''}</div>
<ol class="asflow"><li><i>1</i>Scan the permit</li><li><i>2</i>Scan all your tickets</li><li><i>3</i>Tap a job and follow the steps</li></ol><span class="asgo">Start ›</span></div>
</div>`;}
function asCaptureHtml(){const cv=String(form.client.value||'').trim(),sv=String(form.site.value||'').trim();const cl=clients.find(c=>c[0].toLowerCase()===cv.toLowerCase());
const cOther=(!!cv&&!cl)||(asS&&asS.cOther);const sites=cl?cl[1]:[];const sm=sites.find(x=>x.toLowerCase()===sv.toLowerCase());const sOther=(!!sv&&!sm)||(asS&&asS.sOther)||(cOther&&!!cv);
const pn=String(form.permit.value||'').trim(),pw=String(form.permitWriter.value||'').trim();let ex=null;try{ex=form.permitExtra.value?JSON.parse(form.permitExtra.value):null;}catch(e){}
const rows=[['Type',ex&&ex.permitType],['Valid',ex&&(ex.startsOn||ex.expiresOn)&&((ex.startsOn||'?')+' – '+(ex.expiresOn||'?'))],['Job',ex&&ex.jobDetails]].filter(r=>r[1]);
const n1=!!cv,n2=!!sv,n3=!!pn;const busy=asBusyOn;const nItems=asS?asItems().items.length:0;
const step=(n,done,title,body,on)=>`<section class="ascap${done?' done':''}${on?' on':''}"><div class="ascaph"><span class="asnum">${done?'✓':n}</span><b>${title}</b></div>${body}</section>`;
const so=asSetupOnly&&nItems>0;
return`<div class="ashero sm"><div class="astop"><button type="button" class="asnav" data-as="${nItems?'board':'choose'}">‹ ${nItems?'Job board':'Back'}</button><span class="astag">✨ Job board view</span></div><h1>${so?'Permit, client &amp; site':'Set up today’s report'}</h1><p>${so?'Change the permit, client or site for today’s jobs.':'Four quick things – then we lay out your jobs.'}</p>
<div class="asdots">${(so?[n1,n2,n3]:[n1,n2,n3,nItems>0]).map(x=>`<i class="${x?'on':''}"></i>`).join('')}</div></div>
<div class="aspad">
${step(1,n1,'Client',`<div class="aschips">${clients.map(c=>`<button type="button" data-as="client" data-v="${esc(c[0])}" class="${cl&&c[0]===cl[0]?'on':''}">${esc(c[0])}</button>`).join('')}<button type="button" class="other${cOther?' on':''}" data-as="client" data-v="">Other…</button></div>${cOther?`<input type="text" id="asClientOther" class="asinput" placeholder="Client name" value="${esc(cl?'':cv)}" autocomplete="off">`:''}`,!n1)}
${step(2,n2,'Site',!cv?'<p class="ashint">Pick the client first</p>':`<div class="aschips">${sites.map(x=>`<button type="button" data-as="site" data-v="${esc(x)}" class="${sm===x?'on':''}">${esc(x)}</button>`).join('')}<button type="button" class="other${sOther?' on':''}" data-as="site" data-v="">Other…</button></div>${sOther?`<input type="text" id="asSiteOther" class="asinput" placeholder="Site name" value="${esc(sm?'':sv)}" autocomplete="off">`:''}`,n1&&!n2)}
${step(3,n3,'Permit',`<button type="button" class="asbig ghost" data-as="permit"><span>🪪</span><span><b>${pn?'Scan the permit again':'Scan the permit'}</b><small>Point the camera at the QR code – or take a photo</small></span></button>
<div class="asgrid"><label>Permit no.<input type="text" id="asPermit" class="asinput" value="${esc(pn)}" autocomplete="off"></label><label>Permit writer<input type="text" id="asWriter" class="asinput" value="${esc(pw)}" autocomplete="off"></label><label class="asfull">Permit area<input type="text" id="asPArea" class="asinput" value="${esc(String((form.permitArea&&form.permitArea.value)||''))}" placeholder="e.g. Process, Intake" autocomplete="off"></label></div>
${rows.length?`<div class="asinfo">${rows.map(r=>`<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`:''}${permitSentHtml(ex)}`,n2&&!n3)}
${so?'':step(4,nItems>0,'Your tickets',busy?asBusyHtml():`<button type="button" class="asbig" data-as="scan"><span>📷</span><span><b>${nItems?'Scan more tickets':'Scan your tickets'}</b><small>Every page, any order – up to ${SCAN_MAX}. Mixed paperwork is fine, we sort it.</small></span></button>
<div class="asrow"><button type="button" class="aslink" data-as="scanlib">🖼 Choose photos instead</button></div>`,n2)}
${nItems?`<button type="button" class="asprimary" data-as="board">${so?'Done – back to today’s jobs ›':`See your ${nItems} job${nItems>1?'s':''} ›`}</button>`:''}
</div>`;}
function asBusyHtml(){const b=asBusyOn||{n:1,t:Date.now()};const s=Math.floor((Date.now()-b.t)/2600);const ST=['Reading the pages','Finding the work orders','Sorting them into jobs','Writing the steps for each job'];
return`<div class="asbusy" role="status" aria-live="polite"><div class="asscan"><i></i></div><b>Reading ${b.n} page${b.n>1?'s':''}…</b><ul>${ST.map((x,i)=>`<li class="${i<s?'ok':i===s||(i===ST.length-1&&s>=ST.length)?'now':''}">${i<s?'✓':'•'} ${x}</li>`).join('')}</ul><small>Keep the app open – this takes a few seconds per page.</small></div>`;}
function asBoardHtml(){const R=asItems();const it=R.items,D=R.D,f=D.jf.client?D.jf:D.pf;const done=it.filter(x=>x.st==='done').length;
const sum=it.reduce((a,x)=>a+x.done,0),tot=it.reduce((a,x)=>a+x.total,0);const left=it.filter(x=>x.left.length);
const team=String(f.engineers||'').split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);const q=tqGet();const sk_=(asS.skipped||[]);
const nj=it.filter(x=>x.type==='job').length,ni=it.length-nj;
const card=(x,i)=>{const unf=x.st!=='done'&&x.done<x.total;return`<article class="ascard st-${x.st}${unf?' unf':''}${asEditing?' edit':''}" data-k="${x.key}">${unf?`<span class="asunf" role="img" aria-label="${x.total-x.done} still to fill in" title="Still to fill in">!</span>`:''}
<div role="button" tabindex="0" class="ascardb" data-as="open" data-k="${x.key}">${asRing(x.pct,52,x.st==='done'?'✓':x.done+'/'+x.total)}
<span class="ascinfo"><span class="astags"><em class="ty ${x.type}">${x.type==='ppm'?'📋 Inspection':'🔧 Job'}</em>${x.cs?`<em class="g${x.cs.bad?' bad':''}">☑️ Check sheet ${x.cs.done}/${x.cs.all}</em>`:''}${x.parts?`<em>🔩 ${x.parts} part${x.parts>1?'s':''}</em>`:''}</span>
<b class="asname">${esc(x.name)}</b><small class="asmeta">${esc([x.wo&&'WO '+x.wo,x.mno,x.line].filter(Boolean).join(' · ')||'Tap to fill in')}</small>${x.wo?asHvLine(x.wo):''}${x.want?`<span class="aswant">${esc(String(x.want).slice(0,140))}</span>`:''}
<span class="asstat ${x.st}">${x.st==='done'?'✓ Done':x.st==='prog'?'In progress':'Not started'}<i>${x.done} of ${x.total} steps${x.st!=='done'&&x.done<x.total?' · '+(x.total-x.done)+' to fill in':''}</i></span></span><span class="go">›</span></div>
${x.type==='job'&&!asEditing?asIcoHtml(x,'board'):''}
${asEditing?`<div class="astools"><button type="button" data-as="up" data-k="${x.key}" ${i===0?'disabled':''} aria-label="Move up">↑</button><button type="button" data-as="down" data-k="${x.key}" ${i===it.length-1?'disabled':''} aria-label="Move down">↓</button><button type="button" data-as="type" data-k="${x.key}">${x.type==='ppm'?'🔧 Make it a job':'📋 Make it an inspection'}</button><button type="button" class="rm" data-as="rm" data-k="${x.key}">Remove</button></div>`:''}</article>`;};
return`<div class="ashero board"><div class="astop"><button type="button" class="asnav" data-as="home" aria-label="Back to Home">‹ Back</button><span class="astag">✨ Job board view</span>${it.length?`<button type="button" class="asnav" data-as="edit">${asEditing?'Done':'✎ Arrange'}</button>`:''}</div>
<div class="ashrow">${asRing(tot?sum/tot:0,64,it.length?Math.round(100*(tot?sum/tot:0))+'%':'–')}<div><h1>Today’s jobs</h1><p>${it.length?`${nj?nj+' job'+(nj>1?'s':''):''}${nj&&ni?' · ':''}${ni?ni+' inspection'+(ni>1?'s':''):''} · ${done} done`:'Nothing on the board yet'}</p></div></div>
<div role="button" tabindex="0" class="asstrip" data-as="capture"><span><i>🏭</i><b>${esc([f.client,f.site].filter(Boolean).join(' · ')||'Pick the site')}</b></span><span><i>🪪</i><b>${esc(f.permit?'Permit '+f.permit:'No permit yet')}</b></span>${team.length?`<span><i>👷</i><b>${esc(team.slice(0,3).join(', '))}${team.length>3?' +'+(team.length-3):''}</b></span>`:''}<em>Edit ›</em></div></div>
<div class="aspad">
${asS.sum?`<div class="asnote assum">📄 <span><b>${esc(asS.sum)}</b></span><button type="button" data-as="dropsum" aria-label="Dismiss">×</button></div>`:''}
${asS.note?`<div class="asnote warn">${esc(asS.note)}<button type="button" data-as="dropnote" aria-label="Dismiss">×</button></div>`:''}
${sk_.length?`<details class="asskip"><summary>🗑 ${sk_.length} page${sk_.length>1?'s':''} left out</summary><ul>${sk_.map(s=>`<li><b>Page ${esc(s.page)}</b> – ${esc(s.why||'not a job ticket')}</li>`).join('')}</ul></details>`:''}
${q.length?`<div role="button" tabindex="0" class="asnote" data-as="queue">📚 <span><b>${q.length} ticket${q.length>1?'s':''} waiting</b> – a report holds ${XJ_MAX} jobs (one permit). They’ll be ready for your next report.</span></div>`:''}
${it.length?`<div class="ascards">${it.map(card).join('')}</div>`:`<div class="asempty"><span>📄</span><b>No jobs yet</b><small>Scan your tickets – every job goes on this board.</small></div>`}
${qsInl?`<div class="asqshold" aria-label="Camera"></div>`:asBusyOn?`<div class="asinl${asBusyOn.shown?'':' enter'}">${(asBusyOn.shown=1,asBusyHtml())}</div>`:`<div class="asadd one"><button type="button" data-as="scan">📷 Scan more tickets</button><button type="button" data-as="scanlib">🖼 From photos</button></div>`}
<p class="asfine">The board is kept on this phone, even if the app closes.</p>
</div>
${it.length&&!qsInl?`<div class="asfoot">${left.length?`<button type="button" class="asprimary wait" data-as="nextleft"><b>${left.reduce((a,x)=>a+x.left.length,0)} must-do step${left.reduce((a,x)=>a+x.left.length,0)>1?'s':''} left</b><small>Tap to go to the next one</small></button>`:`<button type="button" class="asprimary" data-as="saveall"><b>Send report</b><small>${[nj&&nj+' job'+(nj>1?'s':''),ni&&ni+' inspection'+(ni>1?'s':'')].filter(Boolean).join(' + ')} – one report</small></button>`}</div>`:''}`;}
async function asNewClassic(strict){if(!strict&&!jobDraftHas()&&ppmDraftHas()){openWorking('ppm');return;}if(!(mode==='new'&&kind==='job')&&jobDraftHas())await parkStored('job');openWorking('job');maybeStart();}
async function asLeaveSession(){if(!asS)return true;if(!await ask('You have a job board report on the go. Start a new one? The one on the go is kept under “On this phone”.','Start new','Keep going'))return false;
asFlush();if(jobDraftHas())await parkStored('job');if(ppmDraftHas())await parkStored('ppm');asEnd();return true;}
async function asStart(){asPick('assist');if(asS){asOpenSession();return;}
if(jobDraftHas())await parkStored('job');if(ppmDraftHas())await parkStored('ppm');
openWorking('job');if(form.bundle)form.bundle.value='';if(pform.bundle)pform.bundle.value='';const b=partBundle();
asS={v:1,on:true,bundle:b,screen:'board',cur:null,order:[],ticks:{},skipped:[],tickets:[],manual:[],note:'',at:Date.now()};asSave();asShow('board');}
async function asOpenSession(){if(!asS)return;if(mode!=='new')openWorking((partDraft('job')||{}).fields?'job':(partDraft('ppm')||{}).fields?'ppm':'job');asShow('board');}
function asBoot(){asS=asLoad();if(!asS)return;const b=asS.bundle;
if(asS.saving&&!partCount('job',b)&&!partCount('ppm',b)&&!(asS.manual||[]).length){asEnd();return;}
const jd=partDraft('job'),pd=partDraft('ppm');const mine=d=>d&&d.fields&&d.fields.bundle===b;if(!mine(jd)&&!mine(pd)&&(asS.tickets||[]).length){asEnd();return;}
openWorking(mine(jd)||!mine(pd)?'job':'ppm');asShow('board');}
function asScanBegin(how){asCapturing=true;if(how==='lib'){scanTray();$('ticketFile').click();}else{scanTray();if(qsCan()){if(asScreen==='board'){qsInl=true;asPaint(true);}qsOpen();}else $('ticketCam').click();}}
function asBusy(n){if(!asCapturing)return;asBusyOn={n,t:Date.now()};if(asScreen==='board'){asPaint(true);setTimeout(()=>{const el=asEl().querySelector('.asinl');if(el&&el.scrollIntoView)el.scrollIntoView({block:'center',behavior:reduceMotion()?'auto':'smooth'});},60);}else if(asScreen!=='capture')asShow('capture');else asPaint(true);clearInterval(asBusyT);asBusyT=setInterval(()=>{if(asBusyOn)asPaint();else clearInterval(asBusyT);},700);}
function asScanCancel(){asCapturing=false;asBusyOn=null;if(asScreen)asPaint(true);}
async function asScanned(items,skipped){asCapturing=false;asBusyOn=null;clearInterval(asBusyT);if(!asS)return;asS.sum=asSortSum||'';asSortSum='';
asS.skipped=(asS.skipped||[]).concat((skipped||[]).map(s=>({page:s.page,why:s.why||''}))).slice(-30);
const good=items.filter(j=>j.parsed&&(j.parsed.ok||j.parsed.wo||(j.parsed.assets||[]).length));const bad=items.length-good.length;
good.forEach(j=>{const p=j.parsed;if(p.wo&&!asTicket(p.wo))asS.tickets.push({wo:String(p.wo).replace(/\s/g,''),parsed:asSlim(p)});});asS.tickets=asS.tickets.slice(-40);asSave();
const before=asItems().items.map(x=>x.key);
if(good.length){scanFor='job';chkModalEl();sortCur={jobs:good.map(j=>({on:true,parsed:j.parsed,photo:j.photo||null,thumb:j.thumb||null,pages:j.pages||[]})),skipped:[],fromQueue:false};
sortDupWo=[];try{await sortGo();}catch(e){}}
const dm=woDupMsg(good.length?sortDupWo:[]);asS.note=[dm&&dm+' – it’s already on the board.',(bad||!good.length)&&('We couldn’t read '+(good.length?'one of the tickets':'the ticket')+' – scan it again. A job with no ticket can be done with Manual.')].filter(Boolean).join(' ');asSave();
asFlush();setTimeout(()=>{const now=asItems().items.map(x=>x.key);asS.order=(asS.order||[]).filter(k=>now.includes(k)).concat(now.filter(k=>!(asS.order||[]).includes(k)));asS.screen='board';asSave();asShow('board');},350);}
var asSortSum='';
function asHvLine(wo){let h=null;try{h=hvStatus(wo);}catch(e){}if(!h)return'';const n=h.parts||0,pt=n?' · '+n+' part'+(n===1?'':'s'):'';
return h.st==='ok'?`<small class="ashv ok">🗂 Saved to asset${pt}</small>`:h.st==='site'?`<small class="ashv wait">🗂 Waiting for a site – pick the site to save it to the asset</small>`:`<small class="ashv q">🗂 ${netOnline()?'Saving to the asset…':'Will save to the asset when there’s signal'}${pt}</small>`;}
function asSortFailed(n,why){asCapturing=false;asBusyOn=null;clearInterval(asBusyT);asSortSum='';if(!asS)return;asS.sum='';asS.note='Couldn’t sort these '+n+' pages into jobs'+(why?' ('+why+')':'')+' – try again. Your pages are kept: tap “Scan more tickets”, then Done.';asSave();asShow('board');}
function asScanFailed(m){asCapturing=false;asBusyOn=null;clearInterval(asBusyT);if(!asS)return;asS.note='The tickets couldn’t be read'+(m?' ('+m+')':'')+'. Try the scan again when you have signal – or use Manual for today.';asSave();
asShow('board');}
const AS_J1=k=>XJ_TEXT.concat(['status','checks','ticketx','tkScanned','tested','testedHow','handback','notTestedWhy','tStart','tFinish']).includes(k)||/^type_/.test(k)||/^(pDesc|pNo|pQty|pBin)\d+$/.test(k);
function asJobPhotos(n){const a=[];for(let i=0;i<N;i++){if(!state.photos[i])continue;const t=+((form['pj'+i]||{}).value||1)||1;if(t===n)a.push(i);}return a;}
async function asRemoveJob(n){if(kind!=='job'||mode!=='new')await partSwitch('job',{quiet:true});save(true);const f=collect();
const jobs=[{}];Object.keys(f).forEach(k=>{if(AS_J1(k)&&k!=='area')jobs[0][k.replace(/^pDesc/,'pd').replace(/^pNo/,'pn').replace(/^pQty/,'pq').replace(/^pBin/,'pb')]=f[k];});
for(let m=2;m<=XJ_MAX;m++){const pre='j'+m+'_';if(!((pre+'machine')in f))break;const o={};Object.keys(f).forEach(k=>{if(k.indexOf(pre)===0)o[k.slice(pre.length)]=f[k];});jobs.push(o);}
jobs.splice(n-1,1);if(!jobs.length)jobs.push({});const g={};Object.keys(f).forEach(k=>{if((!AS_J1(k)||k==='area')&&!/^j\d_/.test(k))g[k]=f[k];});
Object.keys(jobs[0]).forEach(k=>{const kk=k.replace(/^pd(\d+)$/,'pDesc$1').replace(/^pn(\d+)$/,'pNo$1').replace(/^pq(\d+)$/,'pQty$1').replace(/^pb(\d+)$/,'pBin$1');if(AS_J1(kk)&&kk!=='area')g[kk]=jobs[0][k];});
jobs.slice(1).forEach((o,i)=>{Object.keys(o).forEach(k=>{if(k!=='_shut')g['j'+(i+2)+'_'+k]=o[k];});});
const gone=asJobPhotos(n);gone.forEach(i=>{state.photos[i]=null;if(state.photoIds)state.photoIds[i]=null;if(state.photoOrig)state.photoOrig[i]=null;g['cap'+i]='';g['pj'+i]='';});
for(let i=0;i<N;i++){const k='pj'+i;if(!(k in g)||gone.includes(i))continue;const t=+(g[k]||1)||1;if(t===n)g[k]='';else if(t>n)g[k]=String(t-1);}
if(gone.length)try{showPhotos();}catch(e){}
try{keepCaps();videos=videos.filter(v=>vidJob(v)!==n);videos.forEach(v=>{const t=vidJob(v);if(t>n)v.job=t-1;});renderVideos();}catch(e){}
const rows=Object.keys(g).filter(k=>/^pDesc\d+$/.test(k)).length;setParts(Math.max(1,rows));fill(g);try{xjSync();xjThumbs();}catch(e){}save(true);try{chkPaint();partPaint();}catch(e){}asRemap('job',n);}
async function asRemovePpm(i){if(kind!=='ppm'||mode!=='new')await partSwitch('ppm',{quiet:true});pjobs=pjobs.filter(jobHas);pjobs.splice(i,1);openK=null;psave(true);renderJobs();try{partPaint();}catch(e){}asRemap('ppm',i);}
async function asSwitchType(key){const R=asItems();const x=R.items.find(y=>y.key===key);if(!x)return;
if(x.type==='job'){if(x.started||x.steps.some(s=>(s.id==='parts'||s.id==='pics')&&s.done&&!(asS.ticks[key]||{})[s.id])){toast('This job has work written on it – remove it first if it’s really an inspection');return;}
const f=R.D.jf,p=x.n===1?'':'j'+x.n+'_';const g=k=>String(f[p+k]||'').trim();const t=asTicket(g('jobNo'));const cs=chkRead(f[p+'checks']);
const d=t?ticketD(JSON.parse(JSON.stringify(t)),null):{wo:g('jobNo'),task:g('requested')||g('machine'),requested:'',assets:[{flocName:g('machine'),motor:g('asset'),extra:''}],photo:null};
await asRemoveJob(x.n);await partSwitch('ppm',{quiet:true});const n0=pjobs.filter(jobHas).length;ppmTicketApply(d,t?JSON.parse(JSON.stringify(t)):{});
if(!t&&cs){const nj=pjobs[pjobs.length-1];if(nj&&!nj.checks){nj.checks=cs;psave(true);}}asS.order=(asS.order||[]).concat(['p'+n0]);asSave();toast('Now an inspection');}
else{if(x.started){toast('This inspection has notes or issues on it – remove it first if it’s really a job');return;}const src=R.D.pl[x.n];const t=asTicket(src.wo);
if(kind!=='job'||mode!=='new')await partSwitch('job',{quiet:true});let fr=jobFree();if(!fr.empty.length&&fr.room>0&&$('addJobBtn')){$('addJobBtn').click();fr=jobFree();}
if(!fr.empty.length){toast('This report already has '+XJ_MAX+' jobs (one permit) – it stays an inspection');return;}const slot=fr.empty[0];
const d=t?ticketD(JSON.parse(JSON.stringify(t)),null):{wo:src.wo,task:src.task,requested:'',assets:[{flocName:'',machineName:src.asset,motor:src.motor,extra:src.extra||''}],photo:null};
scanJob=slot;jobTicketApply(d,t?JSON.parse(JSON.stringify(t)):{assets:[]},false);scanJob=1;const pre=slot>1?'j'+slot+'_':'';if(!t&&src.checks&&form.elements[pre+'checks']&&!form.elements[pre+'checks'].value){form.elements[pre+'checks'].value=JSON.stringify(src.checks);}save(true);
await asRemovePpm(x.n);asS.order=(asS.order||[]).concat(['j'+slot]);asSave();toast('Now a job');}
asFlush();asShow('board');}
async function asOpen(key,fresh){asFlush();asS.cur=key;asS.screen='job';asS.sheet=null;asSave();
if(key[0]==='j'){const n=+key.slice(1);if(kind!=='job'||mode!=='new')await partSwitch('job',{quiet:true});asHide();
if(tabsOn())tabGo('job',fresh?'job':'job',n);else{try{opPin={n:n,t:Date.now()};opInit();jpOpen(n);}catch(e){}}}
else{const i=+key.slice(1);if(kind!=='ppm'||mode!=='new')await partSwitch('ppm',{quiet:true});asHide();const j=(pjobs||[]).filter(jobHas)[i];if(tabsOn())tabGo('ppm','insp');if(j){asCurK=j.k;openJob(j.k);}}
asStepsPaint(true);window.scrollTo({top:0,behavior:'auto'});}
async function asSaveAll(){const R=asItems();if(!R.items.length)return;const hasJ=R.items.some(x=>x.type==='job');
asS.saving=Date.now();asS.screen='board';asS.cur=null;asSave();const first=hasJ?'job':'ppm';if(kind!==first||mode!=='new')await partSwitch(first,{quiet:true});asHide();
setTimeout(()=>{const b=$('submitBtn');if(b)b.click();},250);}
function asCurItem(){if(!asS||!asS.cur)return null;const R=asItems();let x=R.items.find(y=>y.key===asS.cur);
if(!x&&kind==='ppm'&&asCurK!=null){const j=(pjobs||[]).find(y=>y.k===asCurK);if(j){const S=asPpmSteps(j,R.D.pf,asS.cur);x=Object.assign({key:asS.cur,type:'ppm',n:-1,wo:j.wo,name:j.asset||j.task||'New inspection',mno:j.motor,want:(j.checks&&j.checks.brief)||j.task,steps:S},asStatus(S));}}
if(x&&x.type==='ppm'&&kind==='ppm'){const live=(pjobs||[]).filter(jobHas);if(live[x.n])asCurK=live[x.n].k;}
return x?Object.assign(x,{of:R.items.length,pos:R.items.indexOf(x)+1,next:R.items.slice(R.items.indexOf(x)+1).concat(R.items.slice(0,Math.max(0,R.items.indexOf(x)))).find(y=>y.st!=='done')}):null;}
function asStepsPaint(force){let el=$('asSteps');const on=!!(asS&&asS.screen==='job'&&asS.cur&&mode==='new'&&!asScreen);
if(!on){asBody(null);if(el){el.hidden=true;el.innerHTML='';}asStepSig='';return;}
const x=asCurItem();if(!x||(x.type==='job')!==(kind==='job')){asBody(null);if(el)el.hidden=true;return;}asBody(x);
if(!el){el=document.createElement('div');el.id='asSteps';el.className='assteps no-print';}el.classList.toggle('r8',x.type==='job'||x.type==='ppm');
const fm=kind==='ppm'?pform:form;const anchor=$(kind==='ppm'?'pTabTop':'tabTop')||fm.querySelector('fieldset');if(anchor&&el.nextElementSibling!==anchor&&!(el.nextElementSibling&&el.nextElementSibling.id==='asBoardLine'&&el.nextElementSibling.nextElementSibling===anchor))anchor.before(el);
const many=x.steps.length>9&&x.steps.filter(s=>s.item).length>6;let list=x.steps;let more=0;if(many){const it=x.steps.filter(s=>s.item);const firstOpen=it.filter(s=>!s.done).slice(0,6);more=it.length-firstOpen.length;list=x.steps.filter(s=>!s.item||firstOpen.includes(s));}
const html=(x.type==='job'||x.type==='ppm')?asOneHtml(x):`<div class="ashd2"><button type="button" class="asback" data-as="board">‹ Job board</button>${x.type==='job'?asIcoHtml(x,'job'):`<span>Inspection ${x.pos||''}${x.of?' of '+x.of:''}</span>`}</div>
<div class="astitle">${asRing(x.pct,56,x.st==='done'?'✓':x.done+'/'+x.total)}<div><b>${esc(x.name)}</b><small>${esc([x.wo&&'WO '+x.wo,x.mno].filter(Boolean).join(' · '))}${x.type==='ppm'?' · 📋 Inspection':' · 🔧 Job '+(x.pos||'')+(x.of?' of '+x.of:'')}</small></div></div>
${x.want?`<p class="aswant2"${x.type==='job'?' data-as="brief"':''}>${esc(String(x.want).slice(0,260))}</p>${x.type==='job'?'<button type="button" class="asmore no-print" data-as="brief" hidden>More ›</button>':''}`:''}
${x.type==='job'&&chkRead((form.elements[(x.n>1?'j'+x.n+'_':'')+'checks']||{}).value)?`<button type="button" class="asbrief" data-as="brief"><span>🧭</span><span><b>Briefing</b><small>What the ticket asks, the steps, parts, last time on this asset – and ask a question</small></span><span class="go">›</span></button>`:''}
<h3>Steps to finish this report</h3><ol class="aslist">${list.map(s=>`<li class="${s.done?'on':''}${s.bad?' bad':''}"><div role="button" tabindex="0" class="asstep" data-as="go" data-s="${s.id}"><span class="astk">${s.done?'✓':esc(s.ic||'')}</span><span class="asst"><b>${esc(s.t)}</b><small>${esc(s.s||'')}</small></span><span class="go">›</span></div>${s.tick&&!(s.done&&!((asS.ticks[x.key]||{})[s.id]))?`<button type="button" class="astick${(asS.ticks[x.key]||{})[s.id]?' on':''}" data-as="tick" data-s="${s.id}">${(asS.ticks[x.key]||{})[s.id]?'Undo':esc(s.tick)}</button>`:''}</li>`).join('')}</ol>
${more?`<button type="button" class="aslink" data-as="go" data-s="sheetall">…and ${more} more check${more>1?'s':''} – open the check sheet</button>`:''}
${x.st==='done'?`<div class="asdone">✓ This ${x.type==='ppm'?'inspection':'job'} is ready${x.next?`<button type="button" data-as="openn" data-k="${x.next.key}">Next: ${esc(x.next.name)} ›</button>`:`<button type="button" data-as="board">Back to the board – Send report ›</button>`}</div>`:''}`;
if(!force&&html===asStepSig&&!el.hidden)return;asStepSig=html;el.innerHTML=html;el.hidden=false;asMoreCheck(el);try{jgPaintAssisted();}catch(e){}}
function asIcoHtml(x,where){return`<span class="asico${where==='board'?' brd':''}"><button type="button" data-as="fparts" data-k="${x.key}" data-from="${where}" aria-label="Add parts to this job"><i>🔩</i>Parts${x.np?`<em>${x.np}</em>`:''}</button><button type="button" data-as="fpics" data-k="${x.key}" data-from="${where}" aria-label="Photos for this job"><i>📷</i>Photos${x.nph?`<em>${x.nph}</em>`:''}</button></span>`;}
const AS_SH={info:['✏️','Job info','Filled in from the ticket – change anything that’s wrong'],write:['✍️','Write up the job','What was asked, what you did, what you found'],parts:['🔩','Parts','Every part you used on this job'],pics:['📷','Photos','Before and after – tap a photo to describe or mark it up'],fin:['🏁','Finish the job','How it ended, handover and testing, recommendations, your name']};
function asMissSheet(id){const k=String(id).replace(/^j\d_/,'').replace(/^custom__/,'');if(['requested','workDone','cause'].includes(k))return'write';if(['status','tested','handback','further','notTestedWhy','completedBy','clientEmail'].includes(k))return'fin';if(['permit','permitWriter'].includes(k))return'setup';return'info';}
function asRadio(nm){const e=form.elements[nm];if(!e)return'';if(!e.tagName&&e.length){const c=[...e].find(r=>r.checked);return c?c.value:'';}return e.type==='checkbox'?(e.checked?'1':''):String(e.value||'').trim();}
function asJobScreenHtml(x){const n=x.n,p=n>1?'j'+n+'_':'';const st=id=>x.steps.find(s=>s.id===id)||null;const T=(asS.ticks&&asS.ticks[x.key])||{};
const miss={};(x.miss||[]).forEach(id=>{const k=asMissSheet(id);(miss[k]=miss[k]||[]).push(id);});
const lab=id=>{try{return missLabel('job',id).replace(/^Job \d – /,'');}catch(e){return id;}};
const sId=st('id'),sW=st('work'),sS=st('status'),sG=st('sign'),sH=st('how'),sC=st('sheet');
const stat=asRadio(p+'status'),tested=asRadio(p+'tested'),hb=asRadio(p+'handback');
const tile=(o)=>`<button type="button" class="astile${o.done?' on':''}${o.need?' need':''}${o.wide?' wide':''}" data-as="${o.as}"${o.sh?` data-sh="${o.sh}"`:''}${o.s?` data-s="${o.s}"`:''} data-k="${x.key}" data-from="job" aria-label="${esc(o.aria||o.t)}"><span class="atic">${o.ic}</span><span class="att"><b>${esc(o.t)}</b><small>${esc(o.sub||'')}</small></span><span class="atst">${o.done?'✓':o.count?`<em>${o.count}</em>`:o.need?'!':''}</span></button>`;
const fin=[stat&&(STATUS[stat]||stat),tested==='yes'?('tested'+((form.elements[p+'testedHow']||{}).value?' ('+form.elements[p+'testedHow'].value+')':'')):tested==='no'?'not tested':'',hb?'handed back':''].filter(Boolean).join(' · ');
const tiles=[
tile({as:'sheet',sh:'info',ic:'✏️',t:'Edit job info',aria:'Edit job info',done:!!(sId&&sId.done)&&!miss.info,need:!!miss.info,sub:miss.info?'Needs: '+miss.info.slice(0,2).map(lab).join(', '):[x.wo&&'WO '+x.wo,x.mno].filter(Boolean).join(' · ')||'Check the asset and WO'}),
tile({as:'sheet',sh:'write',ic:'✍️',t:'Write up the job',done:!!(sW&&sW.done)&&!miss.write,need:!!miss.write,sub:sW&&sW.done?String(asRadio(p+'workDone')).slice(0,40):'What you did, in plain words'}),
tile({as:'fparts',ic:'🔩',t:'Parts',aria:'Add parts to this job',count:x.np||0,sub:x.np?x.np+' added':'None yet'}),
tile({as:'fpics',ic:'📷',t:'Photos',aria:'Photos for this job',count:x.nph||0,sub:x.nph?x.nph+' of '+MJ_PH+' photos':'Before and after'}),
tile({as:'sheet',sh:'fin',ic:'🏁',t:'Finish the job',done:!!(sS&&sS.done&&sG&&sG.done)&&!miss.fin,need:!!miss.fin||(tested==='no'&&!asRadio(p+'notTestedWhy')),sub:tested==='no'&&!asRadio(p+'notTestedWhy')?'Say why it couldn’t be tested':fin||'Status, handover, testing'}),
dbOn()?tile({as:'godb',ic:'🗂',t:'Go to database',aria:'Go to database – this asset',sub:x.mno||x.name||'This asset’s record'}):''];
if(sC)tiles.push(tile({as:'go',s:'sheet',ic:'☑️',t:'Check sheet',done:sC.done,need:!!sC.bad,sub:sC.s,wide:1}));
const brief=x.type==='job'&&chkRead((form.elements[p+'checks']||{}).value);
return`<div class="ascardtop"><div class="ashd2"><button type="button" class="asback" data-as="board">‹ Job board</button><span>Job ${x.pos||''}${x.of?' of '+x.of:''}</span></div>
<div class="astitle">${asRing(x.pct,52,x.st==='done'?'✓':x.done+'/'+x.total)}<div><b>${esc(x.name)}</b><small>${esc([x.wo&&'WO '+x.wo,x.mno,x.line].filter(Boolean).join(' · '))}</small></div></div>
${x.want?`<p class="aswant2"${x.type==='job'?' data-as="brief"':''}>${esc(String(x.want).slice(0,220))}</p>${x.type==='job'?'<button type="button" class="asmore no-print" data-as="brief" hidden>More ›</button>':''}`:''}
${brief?`<div class="asbrow"><button type="button" class="asbrief" data-as="brief"><span>🧭</span><span><b>Briefing</b><small>${sH?'Do it like this · '+esc(sH.s):'What the ticket asks, last time on this asset'}</small></span>${sH&&sH.done?'<span class="asbok">✓</span>':'<span class="go">›</span>'}</button>${sH&&!(sH.done&&!T.how)?`<button type="button" class="astick${T.how?' on':''}" data-as="tick" data-s="how">${T.how?'Undo':'Skip'}</button>`:''}</div>`:''}
${miss.setup?`<button type="button" class="asneed" data-as="capture">❗ ${esc(miss.setup.map(lab).join(', '))} – fill in on the set-up page ›</button>`:''}</div>
<div class="astiles">${tiles.join('')}</div>
${x.st==='done'?`<div class="asdone">✓ This job is ready${x.next?`<button type="button" data-as="openn" data-k="${x.next.key}">Next: ${esc(x.next.name)} ›</button>`:`<button type="button" data-as="board">Back to the board – Send report ›</button>`}</div>`:''}`;}
const AS_MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function asBoardLineText(){const fm=kind==='ppm'?pform:form;const g=n=>{const e=fm.elements[n];return String((e&&e.value)||'').trim();};
const d=g('date');const m=d.match(/^(\d{4})-(\d{2})-(\d{2})$/);const ds=m?(+m[3])+' '+AS_MON[+m[2]-1]:d;
const c=g('client'),si=g('site'),pn=g('permit');
if(!c&&!si)return{none:true,t:'No client / site yet'+(ds?' · '+ds:'')};
return{none:false,t:[c,si,ds,pn?'Permit '+pn:''].filter(Boolean).join(' · ')};}
function asBoardLinePaint(on){let el=$('asBoardLine');
if(!on){if(el)el.hidden=true;return;}
if(!el){el=document.createElement('div');el.id='asBoardLine';el.className='asbline no-print';}
const steps=$('asSteps');const fm=kind==='ppm'?pform:form;const anchor=steps&&steps.parentElement&&fm.contains(steps)?steps:(fm.querySelector('fieldset'));
if(anchor&&el.previousElementSibling!==anchor)anchor.after(el);
const L=asBoardLineText();const h=`<span class="asbltxt${L.none?' none':''}">${L.none?'⚠️ ':'🏭 '}${esc(L.t)}</span><button type="button" data-as="capture">${L.none?'Set up on board ›':'Edit on board ›'}</button>`;
if(el.__h!==h){el.innerHTML=h;el.__h=h;}el.hidden=false;}
function asOneHtml(x){const job=x.type==='job';const p=job&&x.n>1?'j'+x.n+'_':'';
const g=n=>{const e=form.elements[p+n];return String((e&&e.value)||'').trim();};
let rows=[],np=x.np||0,nph=x.nph||0,nvd=0,j=null;
if(job){let tk={};try{tk=JSON.parse(g('ticketx')||'{}')||{};}catch(e){}
rows=[['Area',g('area')],['Line',g('line')],['Process area',g('procArea')],['Functional location',tk.funcLoc||''],['M number',g('asset')],['Asset',g('machine')],['WO',g('jobNo')],['Description',g('requested')||String(x.want||'')]];
try{nvd=mjJobVideos(x.n)||0;}catch(e){}}
else{j=asInsJob(x)||{};let tk={};try{tk=JSON.parse(j.ticketx||'{}')||{};}catch(e){}
rows=[['Process area',j.procArea||''],['Functional location',tk.funcLoc||''],['M number',j.motor||''],['Asset',j.asset||''],['WO',j.wo||''],['Description',j.task||'']];
const iss=(j.issues||[]).filter(i=>{try{return issHas(i);}catch(e){return true;}});nph=iss.reduce((a,i)=>a+((i.photos||[]).filter(Boolean).length),0);
np=(j.parts||[]).filter(q=>{try{return partHas(q);}catch(e){return true;}}).length;}
rows=rows.filter(r=>String(r[1]||'').trim());
const info=`<div class="asinfo"><div class="asinfoh"><b>${job?'Job info':'Inspection info'}</b><button type="button" class="aslink" data-as="${job?'sheet':'isheet'}" data-sh="info" data-k="${x.key}" data-from="job">Edit ›</button></div>${rows.length?`<dl>${rows.map(r=>`<div><dt>${esc(r[0])}</dt><dd>${esc(String(r[1]).slice(0,r[0]==='Description'?200:60))}</dd></div>`).join('')}</dl>`:'<p class="asnone">Nothing filled in yet – tap Edit.</p>'}</div>`;
const ib=(as,sh,ic,t,n)=>`<button type="button" data-as="${as}"${sh?` data-sh="${sh}"`:''} data-k="${x.key}" data-from="job" aria-label="${esc(t)}"><i>${ic}</i><span>${esc(t)}</span>${n?`<em>${n}</em>`:''}</button>`;
const isl=`<div class="asisland no-print">${job?ib('fpics','','📷','Photo',nph)+ib('fpics','','🎥','Video',nvd)+ib('fparts','','🔩','Part',np):ib('isheet','pics','📷','Photo',nph)+ib('isheet','parts','🔩','Part',np)}</div>`;
return`<div class="ascardtop"><div class="ashd2"><button type="button" class="asback" data-as="board">‹ Job board</button><span>${job?'Job':'Inspection'} ${x.pos||''}${x.of?' of '+x.of:''}</span></div>
<div class="astitle">${asRing(x.pct,52,x.st==='done'?'✓':x.done+'/'+x.total)}<div><b>${esc(x.name)}</b><small>${esc([x.wo&&'WO '+x.wo,x.mno,job?x.line:'📋 Inspection'].filter(Boolean).join(' · '))}</small></div></div></div>
${isl}${info}${job?asOneExtra(x,g):''}${x.st==='done'?`<div class="asdone">✓ This ${job?'job':'inspection'} is ready${x.next?`<button type="button" data-as="openn" data-k="${x.next.key}">Next: ${esc(x.next.name)} ›</button>`:`<button type="button" data-as="board">Back to the board – Send report ›</button>`}</div>`:''}`;}
function asOneExtra(x,g){const c=chkRead(g('checks'));if(!c)return'';let h='';
if((c.items||[]).length&&x.cs)h+=`<button type="button" class="asonebtn" data-as="go" data-s="sheet"><span>☑️ Check sheet</span><em>${x.cs.done}/${x.cs.all}</em></button>`;
if(c.brief||(c.steps||[]).length){const sH=x.steps.find(q=>q.id==='how');const T=(asS.ticks&&asS.ticks[x.key])||{};h+=`<div class="asbrow"><button type="button" class="asonebtn asbrief" data-as="brief"><span>🧭 Briefing</span><small>What the ticket asks, the steps, parts</small></button>${sH&&!(sH.done&&!T.how)?`<button type="button" class="astick${T.how?' on':''}" data-as="tick" data-s="how">${T.how?'Undo':esc(sH.tick||'Skip')}</button>`:''}</div>`;}
return h?`<div class="asonerow">${h}</div>`:'';}
function asFinPaint(x){let el=$('asFinBar');if(!x){if(el)el.hidden=true;return;}
if(!el){el=document.createElement('div');el.id='asFinBar';el.className='asfinbar no-print';document.body.appendChild(el);}
const h=`<button type="button" class="asfinbtn" data-as="${x.type==='job'?'sheet':'isheet'}" data-sh="fin" data-k="${x.key}" data-from="job">🏁 Finish</button>`;
if(el.__h!==h){el.innerHTML=h;el.__h=h;}el.hidden=false;}
const AS_ISH={info:['✏️','Inspection info','Asset, work order and task'],check:['📋','Result','OK / Issue / Not done'],write:['✍️','Write up / notes','Result, issues and notes'],parts:['🔩','Parts','Parts used on this inspection'],pics:['📷','Photos','Photos of any issues'],fin:['🏁','Finish','Your name']};
function asInsJob(x){const live=(pjobs||[]).filter(jobHas);return(x&&x.n>=0&&live[x.n])||(pjobs||[]).find(y=>y.k===asCurK)||null;}
function asInsScreenHtml(x){const j=asInsJob(x)||{};const st=id=>x.steps.find(s=>s.id===id)||null;
const tile=(o)=>`<button type="button" class="astile${o.done?' on':''}${o.need?' need':''}${o.wide?' wide':''}" data-as="${o.as}"${o.sh?` data-sh="${o.sh}"`:''} data-k="${x.key}" data-from="job" aria-label="${esc(o.aria||o.t)}"><span class="atic">${o.ic}</span><span class="att"><b>${esc(o.t)}</b><small>${esc(o.sub||'')}</small></span><span class="atst">${o.done?'✓':o.count?`<em>${o.count}</em>`:o.need?'!':''}</span></button>`;
const c=j.checks&&j.checks.items&&j.checks.items.length?j.checks:null;let cc=null;try{cc=c?chkCount(c):null;}catch(e){}
const iss=(j.issues||[]).filter(i=>{try{return issHas(i);}catch(e){return true;}});
const nph=iss.reduce((a,i)=>a+((i.photos||[]).filter(Boolean).length),0);
const np=(j.parts||[]).filter(p=>{try{return partHas(p);}catch(e){return true;}}).length;
const res=j.result||'';const resT={ok:'OK',issue:'Issue',notdone:'Not done',fixed:'Fixed'}[res]||'';
const by=String(pform.completedBy&&pform.completedBy.value||'').trim();
const sId=st('id');
const tiles=[
tile({as:'isheet',sh:'info',ic:'✏️',t:'Inspection info',done:!!(sId&&sId.done),need:!!(sId&&!sId.done),sub:[j.wo&&'WO '+j.wo,j.motor||j.asset].filter(Boolean).join(' · ')||'Work order, asset, task'}),
c?tile({as:'ichk',ic:'☑️',t:'Check sheet',done:!!(cc&&cc.done>=cc.all),need:!!(cc&&cc.bad),count:cc&&cc.done<cc.all?cc.done+'/'+cc.all:'',sub:cc?cc.done+' of '+cc.all+' checked':'Each check: OK / Issue'}):'',
tile({as:'isheet',sh:'check',ic:'📋',t:'Result',done:!!resT,sub:resT||'OK / Issue / Not done'}),
tile({as:'isheet',sh:'write',ic:'✍️',t:'Write up / notes',done:!!(String(j.note||'').trim()||iss.length),sub:iss.length?iss.length+' issue'+(iss.length>1?'s':''):String(j.note||'').trim()?String(j.note).slice(0,40):'Issues and notes'}),
tile({as:'isheet',sh:'parts',ic:'🔩',t:'Parts',count:np||0,sub:np?np+' added':'None yet'}),
tile({as:'isheet',sh:'pics',ic:'📷',t:'Photos',count:nph||0,sub:nph?nph+' photo'+(nph>1?'s':''):'Photos of any issues'}),
tile({as:'isheet',sh:'fin',ic:'🏁',t:'Finish',done:!!by,need:!by,sub:by||'Sign off with your name'})].filter(Boolean);
return`<div class="ascardtop"><div class="ashd2"><button type="button" class="asback" data-as="board">‹ Job board</button><span>Inspection ${x.pos||''}${x.of?' of '+x.of:''}</span></div>
<div class="astitle">${asRing(x.pct,52,x.st==='done'?'✓':x.done+'/'+x.total)}<div><b>${esc(x.name)}</b><small>${esc([x.wo&&'WO '+x.wo,x.mno].filter(Boolean).join(' · '))} · 📋 Inspection</small></div></div>
${x.want?`<p class="aswant2">${esc(String(x.want).slice(0,220))}</p>`:''}</div>
<div class="astiles">${tiles.join('')}</div>
${x.st==='done'?`<div class="asdone">✓ This inspection is ready${x.next?`<button type="button" data-as="openn" data-k="${x.next.key}">Next: ${esc(x.next.name)} ›</button>`:`<button type="button" data-as="board">Back to the board – Send report ›</button>`}</div>`:''}`;}
function asBody(x){const B=document.body.classList;const j=!!(x&&x.type==='job'&&kind==='job');const ins=!!(x&&x.type==='ppm'&&kind==='ppm');const sh=(j||ins)&&asS?(asS.sheet||''):'';
B.toggle('asjob',j);try{teamPlace();}catch(e){}B.toggle('asins',!!(x&&x.type==='ppm'&&kind==='ppm'));B.toggle('assh',!!sh&&j);Object.keys(AS_SH).forEach(k=>B.toggle('assh-'+k,!!sh&&j&&sh===k));B.toggle('assone',(j||ins)&&!sh&&!!asS&&asS.screen==='job'&&!asScreen);B.toggle('asish',!!sh&&ins);Object.keys(AS_ISH).forEach(k=>B.toggle('asish-'+k,!!sh&&ins&&sh===k));if(ins){try{const jj=asInsJob(x);if(jj&&openK!==jj.k){openK=jj.k;renderJobs();}}catch(e){}}B.remove('asfparts','asfpics');const asbOn=!!(x&&asS&&asS.screen==='job'&&!asScreen&&mode==='new');B.toggle('asb',asbOn);try{asBoardLinePaint(asbOn);}catch(e){}
if(j){const t=$('partsTable');const sc=t&&t.closest('section');if(sc)sc.classList.add('jparts');const w=document.querySelector('#job1Panel .jpbody>section[data-step="2"]:not(#jobSec)');if(w)w.classList.add('jwrite');xjNtwSync();}
asSheetBar(sh,x,ins);try{asFinPaint(((j||ins)&&!sh&&asS&&asS.screen==='job'&&!asScreen)?x:null);}catch(e){}}
function asSheetBar(sh,x,ins){let b=$('asSheetBar');if(!sh||!x){if(b)b.hidden=true;return;}
if(!b){b=document.createElement('div');b.id='asSheetBar';b.className='asshbar no-print';b.setAttribute('role','toolbar');document.body.appendChild(b);asVV();}
const S=(ins&&AS_ISH[sh])||AS_SH[sh];const h=`<span class="asshi">${S[0]}</span><span class="assht"><b>${esc(S[1])}</b><small>${esc([x.name,x.wo&&'WO '+x.wo].filter(Boolean).join(' · '))}</small></span><button type="button" class="asshdone" data-as="shdone">Done</button>`;
if(b.__h!==h){b.innerHTML=h;b.__h=h;}b.hidden=false;asMoreCheck(b);}
function asVV(){const vv=window.visualViewport;if(!vv)return;const f=()=>{const b=$('asSheetBar');if(b)b.style.transform=vv.offsetTop>0?'translateY('+Math.round(vv.offsetTop)+'px)':'';};vv.addEventListener('resize',f);vv.addEventListener('scroll',f);window.addEventListener('scroll',f,{passive:true});}
async function asSheetOpen(key,what,from){if(!asS||!(AS_SH[what]||AS_ISH[what]))return;if(asS.cur!==key||asScreen||asS.screen!=='job')await asOpen(key);asS.sheet=what;asS.sheetFrom=from==='board'?'board':'job';asSave();asStepsPaint(true);window.scrollTo({top:0,behavior:'auto'});}
function asSheetDone(){if(!asS)return;const x=asCurItem();
if(asS.sheet==='fin'&&x&&x.type==='job'){const p=x.n>1?'j'+x.n+'_':'';const r=form.elements[p+'notTestedWhy'];if(asRadio(p+'tested')==='no'&&r&&!String(r.value||'').trim()){toast('Say why it couldn’t be tested');try{r.focus({preventScroll:true});}catch(e){}scrollToEl(r);asFlash(r.parentElement||r);return;}}
const back=asS.sheetFrom;asS.sheet=null;asS.sheetFrom=null;asFlush();if(back==='board'){asShow('board');return;}asSave();asStepsPaint(true);window.scrollTo({top:0,behavior:'auto'});}
async function asGoDb(){const x=asCurItem();if(!x||x.type!=='job')return;if(!dbOn()){toast('The asset database isn’t switched on');return;}asFlush();const p=x.n>1?'j'+x.n+'_':'';
const a=form.elements[p+'asset'],mc=form.elements[p+'machine'];let m=null;try{if(a&&String(a.value||'').trim())m=await dbFindForReport(a);if(!m&&mc&&String(mc.value||'').trim())m=await dbFindForReport(mc);}catch(e){}
openAssetFromReport(a&&String(a.value||'').trim()?a:(mc||a),m);}
function asPillPaint(){let p=$('asPill');const on=!!(asS&&mode==='new'&&!asScreen);if(!on){if(p)p.hidden=true;return;}
if(!p){p=document.createElement('button');p.type='button';p.id='asPill';p.className='aspill no-print';p.dataset.as='board';document.body.appendChild(p);}
const it=asItems().items;p.innerHTML=`<span>‹</span> Job board <em>${it.filter(x=>x.st==='done').length}/${it.length}</em>`;p.hidden=false;asPillVis();}
function asPillVis(){const p=$('asPill');if(!p||p.hidden)return;const c=$('asSteps');const r=c&&!c.hidden?c.getBoundingClientRect():null;p.classList.toggle('away',!!(r&&r.bottom>60&&r.top<window.innerHeight));}
let asPillRaf=0;window.addEventListener('scroll',()=>{if(asPillRaf)return;asPillRaf=requestAnimationFrame(()=>{asPillRaf=0;asPillVis();});},{passive:true});
function asJump(sid){const x=asCurItem();if(!x)return;const s=x.steps.find(y=>y.id===sid)||(sid==='sheetall'?{go:{pp:'sheet',chk:1}}:null);if(!s)return;const go=s.go||{};
if(x.type==='job'&&!tabsOn()&&!go.chk&&!go.bf){const nm=go.miss||(go.f?(go.f==='completedBy'?'':(x.n>1?'j'+x.n+'_':''))+go.f:'');const sh=go.miss?asMissSheet(go.miss):sid==='id'?'info':sid==='work'?'write':(sid==='status'||sid==='sign')?'fin':go.parts?'parts':go.pics?'pics':'info';
if(sh==='setup'){toast('Fill it in on the set-up page');asShow('capture',true);return;}
asSheetOpen(x.key,sh,'job').then(()=>setTimeout(()=>{let el=null;try{el=go.miss?fieldEl('job',go.miss):form.elements[nm];}catch(e){}if(el&&!el.tagName&&el.length)el=el[0];if(!el)return;const t=el.closest&&el.closest('.f,.checks')||el;scrollToEl(t);if(/^(INPUT|TEXTAREA)$/.test(el.tagName)&&!/radio|checkbox/.test(el.type))try{el.focus({preventScroll:true});}catch(e){}asFlash(t);},60));return;}
if(go.miss){const k=go.k||'job';let w={j:1,tab:'ov'};try{w=missWhere(k,go.miss);}catch(e){}if(tabsOn())tabGo(k,w.tab,w.j);setTimeout(()=>{let el=null;try{el=fieldEl(k,go.miss);}catch(e){}if(el&&document.body.classList.contains('asjob')&&el.closest&&el.closest('#fs>section[data-step="1"]')){toast('Fill it in on the set-up page');asShow('capture',true);return;}if(el){scrollToEl(el);asFlash(el);}},tabsOn()?280:40);return;}
if(x.type==='ppm'){const k=asCurK;if(go.pp==='sheet'){chkOpenPpm(k);return;}if(go.pp==='sign'){if(tabsOn())tabGo('ppm','ov');setTimeout(()=>{const el=pform.completedBy;scrollToEl(el);asFlash(el);},tabsOn()?260:30);return;}
if(tabsOn())tabGo('ppm','insp');openJob(k,go.pp==='id'?'.jwo':null);return;}
const n=x.n,pre=n>1?'j'+n+'_':'';if(go.chk){chkOpen(pre);return;}if(go.bf){bfModal(pre);return;}
let el=null,tab='job';if(go.f){const nm=(go.f==='completedBy'?'':pre)+go.f;el=form.elements[nm];if(el&&!el.tagName&&el.length)el=el[0];try{tab=missWhere('job',nm).tab;}catch(e){}if(go.f==='completedBy')tab='ov';else if(go.f==='status'&&n===1)tab='work';}
if(go.pics){el=n===1?form.querySelector('section.photo-sec'):document.querySelector('[data-xjaddph="'+n+'"]');tab='pics';}
if(go.parts){el=n===1?($('partsTable')||{}).closest&&$('partsTable').closest('section'):document.querySelector('[data-xjaddpart="'+n+'"]');tab='pics';}
if(tabsOn())tabGo('job',tab,n);else{try{jpOpen(n);}catch(e){}}
setTimeout(()=>{if(!el)return;const t=el.closest&&el.closest('.f,.checks,section')||el;scrollToEl(t);if(/^(INPUT|TEXTAREA)$/.test(el.tagName)&&!/radio|checkbox/.test(el.type))try{el.focus({preventScroll:true});}catch(e){}asFlash(t);},tabsOn()?280:40);}
function asFlash(el){if(!el||!el.classList)return;el.classList.remove('asflash');void el.offsetWidth;el.classList.add('asflash');setTimeout(()=>el.classList.remove('asflash'),1700);}
function asAfterMode(m){asPillPaint();asStepsPaint();if(asS&&asS.saving&&m!=='new'){const b=asS.bundle;if(!partCount('job',b)&&!partCount('ppm',b)){asEnd();toast('All saved – the job board is cleared');}}}
function asOnPermit(){if(asScreen==='capture')asPaint(true);}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-as]');if(!b)return;const a=b.dataset.as;if(b.disabled)return;e.preventDefault();
if(a==='home'){asHide();viewing=null;setMode('home');try{asDropEmpty_().then(()=>sweepEmptyDrafts()).catch(()=>{});}catch(e){}renderHome();return;}
if(a==='manual-job'||a==='manual-ppm'){if(asS&&!await asLeaveSession())return;asPick('manual');asHide();if(a==='manual-ppm'){if(!(mode==='new'&&kind==='ppm')&&ppmDraftHas())await parkStored('ppm');openWorking('ppm');}else await asNewClassic(!!b.dataset.strict);return;}
if(a==='assist'){asStart();return;}
if(a==='resume'){asOpenSession();return;}
if(a==='choose'){asShow('choose');return;}
if(a==='board'){if(asS){asS.cur=null;asFlush();if(mode!=='new')openWorking('job');asShow('board');}return;}
if(a==='capture'){const it=asS?asItems().items.length:0;asShow('capture',it>0);return;}
if(a==='client'){const v=b.dataset.v;if(!v){asS.cOther=1;asS.sOther=1;stSet('client','');stSet('site','');asSave();asPaint(true);setTimeout(()=>$('asClientOther')&&$('asClientOther').focus(),30);return;}
asS.cOther=0;asS.sOther=0;asSave();const same=form.client.value===v;stSet('client',same?'':v);const cl=clients.find(c=>c[0]===v);if(!same&&form.site.value&&!(cl&&cl[1].includes(form.site.value)))stSet('site','');if(!same&&cl&&cl[1].length===1)stSet('site',cl[1][0]);save(true);asPaint(true);return;}
if(a==='site'){const v=b.dataset.v;if(!v){asS.sOther=1;stSet('site','');asSave();asPaint(true);setTimeout(()=>$('asSiteOther')&&$('asSiteOther').focus(),30);return;}asS.sOther=0;asSave();stSet('site',form.site.value===v?'':v);save(true);asPaint(true);return;}
if(a==='permit'){openPermitScan(form);return;}
if(a==='scan'){asScanBegin('cam');return;}if(a==='scanlib'){asScanBegin('lib');return;}
if(a==='edit'){asEditing=!asEditing;asPaint(true);return;}
if(a==='dropnote'){asS.note='';asSave();asPaint(true);return;}if(a==='dropsum'){asS.sum='';asSave();asPaint(true);return;}
if(a==='queue'){tqOpen();return;}
if(a==='open'){if(asEditing)return;asOpen(b.dataset.k);return;}
if(a==='openn'){asOpen(b.dataset.k);return;}
if(a==='up'||a==='down'){const keys=asItems().items.map(x=>x.key);const i=keys.indexOf(b.dataset.k),j=a==='up'?i-1:i+1;if(i<0||j<0||j>=keys.length)return;[keys[i],keys[j]]=[keys[j],keys[i]];asS.order=keys;asSave();asPaint(true);return;}
if(a==='rm'){const k=b.dataset.k;const x=asItems().items.find(y=>y.key===k);if(!x)return;const np=x.type==='job'?asJobPhotos(x.n).length:0,nv=x.type==='job'?videos.filter(v=>vidJob(v)===x.n).length:0;
if(!await ask('Remove “'+x.name+'” from this report?'+(x.started?' What you wrote for it goes too.':'')+(np?' Its '+np+' photo'+(np>1?'s go':' goes')+' too.':'')+(nv?' Its '+nv+' video'+(nv>1?'s go':' goes')+' too.':''),'Remove','Keep it'))return;
if(x.type==='job')await asRemoveJob(x.n);else await asRemovePpm(x.n);asFlush();asShow('board');return;}
if(a==='type'){await asSwitchType(b.dataset.k);return;}
if(a==='nextleft'){const it=asItems().items.find(x=>x.left.length);if(it){await asOpen(it.key);setTimeout(()=>asJump(it.left[0].id),350);}return;}
if(a==='saveall'){asSaveAll();return;}
if(a==='brief'){const x=asCurItem();if(x&&x.type==='job')bfModal(x.n>1?'j'+x.n+'_':'');return;}
if(a==='go'){asJump(b.dataset.s);return;}
if(a==='fparts'||a==='fpics'){if(asEditing)return;await asSheetOpen(b.dataset.k,a==='fparts'?'parts':'pics',b.dataset.from);return;}
if(a==='sheet'){await asSheetOpen(b.dataset.k,b.dataset.sh,'job');return;}
if(a==='isheet'){await asSheetOpen(b.dataset.k,b.dataset.sh,'job');return;}
if(a==='ichk'){try{const x=asCurItem();const j=asInsJob(x);if(j)chkOpenPpm(j.k);}catch(e){}return;}
if(a==='shdone'||a==='unfocus'){asSheetDone();return;}
if(a==='godb'){asGoDb();return;}
if(a==='tick'){const x=asCurItem();if(!x)return;const t=asS.ticks[x.key]||(asS.ticks[x.key]={});if(t[b.dataset.s])delete t[b.dataset.s];else t[b.dataset.s]=1;asSave();asStepsPaint(true);return;}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.matches&&e.target.matches('[data-as][role="button"]')){e.preventDefault();e.target.click();}});
document.addEventListener('input',e=>{const t=e.target;if(!t||!t.id)return;
if(t.id==='asClientOther'){form.client.dataset.typing='1';form.client.value=t.value;form.client.dispatchEvent(new Event('input',{bubbles:true}));save();}
else if(t.id==='asSiteOther'){form.site.dataset.typing='1';form.site.value=t.value;form.site.dispatchEvent(new Event('input',{bubbles:true}));save();}
else if(t.id==='asPermit'){form.permit.value=t.value;form.permit.dispatchEvent(new Event('input',{bubbles:true}));save();}
else if(t.id==='asWriter'){form.permitWriter.value=t.value;form.permitWriter.dispatchEvent(new Event('input',{bubbles:true}));save();}
else if(t.id==='asPArea'&&form.permitArea){form.permitArea.value=t.value;form.permitArea.dispatchEvent(new Event('input',{bubbles:true}));save();}});
document.addEventListener('change',e=>{const t=e.target;if(t&&/^as(ClientOther|SiteOther|Permit|Writer|PArea)$/.test(t.id||'')){try{renderChips(form);syncPermitScan(form);xjSync();}catch(x){}save(true);setTimeout(()=>asPaint(),450);}});
setInterval(()=>{if(!asS)return;try{if(asScreen==='board')asPaint();else if(asScreen==='capture'&&!asBusyOn&&!(document.activeElement&&/^as/.test(document.activeElement.id||'')))asPaint();asStepsPaint();if(!asScreen&&mode==='new')asPillPaint();}catch(e){}},900);
window.addEventListener('pagehide',()=>{asFlush();asSave();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){asFlush();asSave();}});
if(window.__demo){window.__maydayAssist=()=>({s:asS,screen:asScreen,items:asS?asItems().items.map(x=>({key:x.key,type:x.type,name:x.name,wo:x.wo,st:x.st,done:x.done,total:x.total,steps:x.steps.map(s=>s.id+(s.done?'+':'-'))})):[]});}
function asMoreCheck(root){if(!root)return;requestAnimationFrame(()=>{try{root.querySelectorAll('.aswant2').forEach(p=>{const b=p.nextElementSibling;if(b&&b.classList.contains('asmore'))b.hidden=!(p.scrollHeight>p.clientHeight+2);});}catch(e){}});}
var snData=null,snSel='',snBusy=false,snMissing=false;
function snSiteList(){const out=[];(clients||[]).forEach(c=>(c[1]||[]).forEach(st=>out.push({client:c[0],site:st})));(snData&&snData.sites||[]).forEach(x=>{if(!out.some(o=>snKey(o.client,o.site)===x.key))out.push({client:x.client,site:x.site});});return out;}
const snKey=(c,s)=>String(c||'').toLowerCase().replace(/[^a-z0-9]+/g,'')+'|'+String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
function snCur(){const[c,st]=snSel.split('|');const k=snKey(c,st);return(snData&&snData.sites||[]).find(x=>x.key===k||x.key.split('|')[1]===k.split('|')[1])||{client:c,site:st,notes:'',rules:'',stages:[]};}
function snStagesText(st){return(st||[]).map(x=>(x.n?x.n+'. ':'')+x.name+(x.lines?' | '+x.lines:'')).join('\n');}
function snStagesParse(t){return String(t||'').split(/\n+/).map(l=>l.trim()).filter(Boolean).map((l,i)=>{const m=l.match(/^(\d{1,3})[.):]?\s*(.*)$/);const rest=m?m[2]:l;const p=rest.split('|');return{n:m?+m[1]:i+1,name:p[0].trim(),lines:(p[1]||'').trim()};});}
function snHtml(){
if(snMissing)return`<p class="shint">Site notes need the new server code (V26). Nothing here until that is deployed.</p>`;
if(!snData)return`<p class="shint"><span class="rspinner" aria-hidden="true"></span> Loading…</p>`;
const sites=snSiteList();if(!snSel&&sites.length)snSel=sites[0].client+'|'+sites[0].site;const c=snCur();
const seed=(snData.seedAvailable||[]);
return`<p class="shint">Tell the AI how a site is laid out, and list rules it must always follow. Only added to AI answers about that site. The ticket or report always wins if they disagree.</p>
${seed.length?`<button type="button" class="dbbtn" data-sn="seed">＋ Add Josh’s Walkers Leycroft site notes</button>`:''}
<label>Site</label><select id="snSite">${sites.map(o=>`<option value="${esc(o.client+'|'+o.site)}" ${o.client+'|'+o.site===snSel?'selected':''}>${esc(o.client+' – '+o.site)}</option>`).join('')}</select>
<label>Site notes – how this site is laid out, line differences, names staff use</label><textarea id="snNotes" style="min-height:170px" maxlength="7000">${esc(c.notes||'')}</textarea>
<label>Process stages in order (one per line: number. name | which lines)</label><textarea id="snStages" style="min-height:120px">${esc(snStagesText(c.stages))}</textarea>
<label>AI rules for this site only</label><textarea id="snRules" style="min-height:70px" maxlength="3000">${esc(c.rules||'')}</textarea>
<button type="button" class="dbbtn primary" data-sn="save">Save site notes</button>
<label style="margin-top:14px">Standing AI rules – every site</label><textarea id="snAll" style="min-height:70px" maxlength="3000">${esc(snData.allRules||'')}</textarea>
<button type="button" class="dbbtn primary" data-sn="saveall">Save standing AI rules</button>
<p class="shint" id="snMsg"></p>`;}
async function snLoad(){if(!adminTok()||snBusy)return;snBusy=true;try{snData=await gs('aiNotesList',adminTok());snMissing=false;}catch(e){if(/Unknown request|needs updating/i.test(errMsg(e)))snMissing=true;else toast(errMsg(e));}finally{snBusy=false;}const b=$('snBody');if(b)b.innerHTML=snHtml();}
function snPaint(){const b=$('snBody');if(b)b.innerHTML=snHtml();if(!snData&&!snMissing)snLoad();}
document.addEventListener('click',e=>{const h=e.target.closest&&e.target.closest('#snSec>h2');if(h)setTimeout(()=>{if(!$('snSec').classList.contains('shut'))snPaint();},0);});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='snSite'){snSel=e.target.value;const b=$('snBody');if(b)b.innerHTML=snHtml();}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-sn]');if(!b)return;
const msg=t=>{const m=$('snMsg');if(m)m.textContent=t;};
try{
if(b.dataset.sn==='seed'){if(!await ask('Add Josh’s Walkers Leycroft site notes? Nothing already written for Leycroft is overwritten.','Add','Cancel'))return;const r=await gs('aiNotesSeed',adminTok(),'leycroft');snData=await gs('aiNotesList',adminTok());snSel='Walkers|Leycroft';snPaint();toast(r&&r.added?'Leycroft site notes added':(r&&r.why)||'Nothing changed');return;}
if(b.dataset.sn==='save'){const[c,st]=snSel.split('|');snData=await gs('aiNotesSave',adminTok(),{client:c,site:st,notes:$('snNotes').value,rules:$('snRules').value,stages:snStagesParse($('snStages').value),by:dbBy?dbBy():''});snPaint();msg('Saved – the AI uses it from the next question.');return;}
if(b.dataset.sn==='saveall'){snData=await gs('aiNotesSave',adminTok(),{all:true,rules:$('snAll').value,by:dbBy?dbBy():''});snPaint();msg('Saved.');return;}
}catch(err){msg(errMsg(err).replace(/^Error:\s*/,''));}});
var JG={list:[],ok:false,loaded:false,loading:null,content:{},files:{},t:0};
const JG_KEY='jg-guides-v1';
function jgNorm(s){return String(s||'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();}
function jgWords(s){return jgNorm(s).split(' ').filter(Boolean);}
function jgSiteKey(s){let k=jgNorm(s).replace(/\s+/g,'');const ty={laycroft:'leycroft',leycraft:'leycroft',laycraft:'leycroft'};return ty[k]||k;}
function jgLineNums(s){const out=[];String(s||'').replace(/\b(?:l|line|lines)\s*\.?\s*0*(\d{1,2})(?:\s*(?:\/|,|&|and|\+)\s*0*(\d{1,2}))?/gi,(m,a,b)=>{out.push(+a);if(b)out.push(+b);return m;});
String(s||'').replace(/\b0*(\d{1,2})\s*(?:\/|&)\s*0*(\d{1,2})\b/g,(m,a,b)=>{out.push(+a,+b);return m;});return[...new Set(out)];}
function jgLoadLocal(){try{const o=JSON.parse(localStorage.getItem(sk(JG_KEY))||'null');if(o&&Array.isArray(o.guides)){JG.list=o.guides;JG.ok=true;}}catch(e){}}
async function jgFetch(force){if(!HAS_GS||!PIN)return;if(JG.loading)return JG.loading;
JG.loading=(async()=>{try{const r=await gs('guidesList');if(r&&Array.isArray(r.guides)){JG.list=r.guides;JG.ok=true;JG.loaded=true;JG.at=Date.now();mmSrvSet(true);try{localStorage.setItem(sk(JG_KEY),JSON.stringify({guides:r.guides,at:Date.now()}));}catch(e){}
for(const g of r.guides){if(g.hasSteps)jgContent(g.id).catch(()=>{});}jgRepaint();}}
catch(e){const m=errMsg(e);if(/Unknown request|Unknown function|needs updating/i.test(m)){JG.ok=false;JG.list=[];try{localStorage.removeItem(sk(JG_KEY));}catch(x){}mmSrvSet(false);}}})();
try{await JG.loading;}finally{JG.loading=null;}}
let MM_SRV=(()=>{try{return localStorage.getItem(sk('jg-srv'))==='1';}catch(e){return false;}})();
function mmSrvSet(v){v=!!v;if(v===MM_SRV)return;MM_SRV=v;try{localStorage.setItem(sk('jg-srv'),v?'1':'0');}catch(e){}
try{const el=dbRoot();if(el&&(el.dataset.scr==='edit'||el.dataset.scr==='newm'))mmPaintEdit();if(el&&el.dataset.scr==='machine'){mmPaintMachine();mmPaintLog();}if(el&&el.dataset.scr==='home')dbPaintHome();}catch(e){}}
async function jgContent(id){if(JG.content[id])return JG.content[id];
try{const c=await dbLoadCache0('jg-content-'+id);if(c)JG.content[id]=c;}catch(e){}
if(netOnline()&&HAS_GS){try{const r=await gs('guideGet',id);if(r){JG.content[id]=r;dbSaveCache('jg-content-'+id,r);}}catch(e){}}
return JG.content[id]||null;}
const JG_PARTS_=[{asset:'fryer',re:/\b(sub ?merg\w*|paddles?|catch box(es)?|oil pumps?|spray ?balls?)\b/}];
function jgAssetText(text){let t=text;JG_PARTS_.forEach(p=>{if(p.re.test(text))t+=' '+p.asset+' ';});return t;}
function jgPartText(text){let t=text;const all=(typeof dbData!=='undefined'&&dbData&&dbData.machines)||[];
all.forEach(m=>{const pid=String(((m.details)||{})['parentId']||'');if(!pid)return;const nm=jgNorm(dbMName(m));if(nm.length<4)return;
if(text.indexOf(' '+nm+' ')>=0){const par=all.find(x=>String(x.id)===pid);if(par)t+=' '+jgNorm(dbMName(par))+' ';}});
return t;}
function jgMatch(job){
if(!JG.ok||!JG.list.length)return[];
const text=' '+jgNorm(job.text)+' ',tj=text.split(' ').join('');
const site=jgSiteKey(job.site),lines=jgLineNums(job.line);
const res=[];
JG.list.forEach(g=>{
const m=g.match||{};const kws=(m.keywords||[]).map(jgNorm).filter(Boolean);
let kwHit='',kwLen=0;kws.forEach(k=>{if(!k)return;const hit=text.indexOf(' '+k+' ')>=0||(k.split(' ').join('').length>=8&&tj.indexOf(k.split(' ').join(''))>=0);
if(hit&&k.length>kwLen){kwHit=k;kwLen=k.length;}});
const src=jgNorm(g.sourceTitle);if(!kwHit&&src&&src.length>=8&&text.indexOf(' '+src+' ')>=0){kwHit=src;kwLen=src.length;}
if(!kwHit)return;
if((m.exclude||[]).some(x=>{const e=jgNorm(x);return e&&text.indexOf(' '+e+' ')>=0;}))return;
let score=10+Math.min(10,kwLen/3),siteOk=true,lineOk=true,siteKnown=false;
const ap=g.applies||[];
if(ap.length&&site){siteKnown=true;const hit=ap.filter(a=>jgSiteKey(a.site)===site);
if(!hit.length)siteOk=false;else{score+=4;const gl=[].concat(...hit.map(a=>jgLineNums((a.lines||[]).join(' '))));
if(gl.length&&lines.length){if(lines.some(l=>gl.includes(l)))score+=3;else lineOk=false;}}}
if(!siteOk||!lineOk)return;
let at=jgAssetText(text);try{at=jgPartText(at);}catch(e){}const assets=(g.assets||[]).map(jgNorm).filter(Boolean);if(assets.some(a=>at.indexOf(' '+a+' ')>=0))score+=2;
res.push({g,score,siteKnown});});
res.sort((a,b)=>b.score-a.score);
return res.slice(0,2).map(x=>x.g);}
function jgFv(fm,name){try{const el=fm.elements[name];if(!el)return'';if(!el.tagName&&el.length)return String(el[0].value||'');return String(el.value||'');}catch(e){return'';}}
function jgSiteOf(k){const fm=k==='ppm'?pform:form;const other=k==='ppm'?form:pform;const s=jgFv(fm,'site')||(((form.bundle&&form.bundle.value)||(pform.bundle&&pform.bundle.value)||(typeof asS!=='undefined'&&asS&&asS.bundle))?jgFv(other,'site'):'');return{site:s,client:jgFv(fm,'client')||jgFv(other,'client')};}
function jgTkText(tk){if(!tk)return'';try{if(typeof tk==='string')tk=JSON.parse(tk);}catch(e){return'';}return[tk.task,tk.planDesc,tk.equipDesc,tk.station].filter(Boolean).join(' ');}
function jgJobCtx(pre){pre=pre||'';const f=form;const s=jgSiteOf('job');
const checks=jgFv(f,pre+'checks');let cb='';try{const c=JSON.parse(checks);cb=[c.brief,c.title].filter(Boolean).join(' ');}catch(e){}
let tx='';if(!pre)tx=jgTkText(jgFv(f,'ticketx'));
const line=jgFv(f,pre+'line');
return{key:'job:'+pre,type:'job',client:s.client,site:s.site,line:line,text:[jgFv(f,pre+'requested'),jgFv(f,pre+'machine'),jgFv(f,pre+'asset'),jgFv(f,pre+'area'),tx,cb].join(' ')};}
function jgPpmCtx(j,i){const s=jgSiteOf('ppm');const c=j.checks||{};
return{key:'ppm:'+j.k,type:'ppm',client:s.client,site:s.site,line:(String(j.asset||'').match(/\bl(?:ine)?\s*\d{1,2}\b/i)||[''])[0],text:[j.task,j.asset,j.extra,j.note,c.brief,c.title,jgTkText(j.tk)].filter(Boolean).join(' ')};}
function jgDisGet(){try{return JSON.parse(localStorage.getItem(sk('jg-dismiss'))||'{}')||{};}catch(e){return{};}}
function jgScope(){let b='';try{b=(asS&&asS.bundle)||(form.bundle&&form.bundle.value)||(pform.bundle&&pform.bundle.value)||'';}catch(e){}
if(!b){try{b=(viewing&&(viewing.subId||viewing.id))||'';}catch(e){}}return b||'draft';}
function jgDismissed(jobKey,gid){const d=jgDisGet();return!!(d[jgScope()+'|'+jobKey]||[]).includes(gid);}
function jgDismiss(jobKey,gid){const d=jgDisGet();const k=jgScope()+'|'+jobKey;d[k]=(d[k]||[]).concat([gid]).filter((x,i,a)=>a.indexOf(x)===i);
const ks=Object.keys(d);if(ks.length>200)delete d[ks[0]];try{localStorage.setItem(sk('jg-dismiss'),JSON.stringify(d));}catch(e){}}
function jgFor(ctx){return jgMatch(ctx).filter(g=>!jgDismissed(ctx.key,g.id));}
function jgCardHtml(ctx,where){const gs_=jgFor(ctx);if(!gs_.length)return'';
return gs_.map(g=>`<div class="jgcard no-print" data-jg-where="${where}" data-jg-job="${esc(ctx.key)}"><span class="jgic"><svg class="jgbook" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 6.2C10 4.6 7.2 4 3.5 4v14.5c3.7 0 6.5.6 8.5 2.2 2-1.6 4.8-2.2 8.5-2.2V4c-3.7 0-6.5.6-8.5 2.2z" fill="#dbeafe" stroke="#1f5fbf" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.2v14.5" stroke="#1f5fbf" stroke-width="1.6"/></svg></span><span class="jgtxt"><b>There’s a Mayday guide for this job</b><small>${esc(g.title)}</small></span>
<button type="button" class="jgopen" data-jg="open" data-id="${esc(g.id)}">Open guide</button><button type="button" class="jgx" data-jg="dismiss" data-id="${esc(g.id)}" data-job="${esc(ctx.key)}" aria-label="Not this job – hide">×</button></div>`).join('');}
function jgSlot(el,html,cls){if(!el)return;let s=el.querySelector(':scope > .jgsl.'+(cls||'a'));
if(!html){if(s)s.remove();return;}
if(!s){s=document.createElement('div');s.className='jgsl '+(cls||'a');el.appendChild(s);}
if(s.innerHTML!==html)s.innerHTML=html;}
function jgRepaint(){try{jgPaintForms();}catch(e){}try{jgPaintPpm();}catch(e){}try{jgPaintAssisted();}catch(e){}}
function jgPaintForms(){
if(mode!=='new'&&mode!=='edit'&&mode!=='view')return;
document.querySelectorAll('.chkslot[data-chkfor]').forEach(slot=>{const pre=slot.dataset.chkfor||'';const html=jgCardHtml(jgJobCtx(pre),'form');
let n=slot.nextElementSibling;if(n&&!(n.classList.contains('jgsl')&&n.classList.contains('f')))n=null;
if(!html){if(n)n.remove();return;}
if(!n){n=document.createElement('div');n.className='jgsl f';slot.after(n);}
if(n.innerHTML!==html)n.innerHTML=html;});
const ov=$('ovPanel');if(ov&&tabsOn()){const pres=(typeof bfPres==='function')?bfPres():[''];let h='';pres.forEach(pre=>{h+=jgCardHtml(jgJobCtx(pre),'ov');});
jgSlot(ov,h,'o');}}
function jgPaintPpm(){const box=$('jobs');if(!box)return;
[...box.querySelectorAll('.job[data-k]')].forEach(card=>{const j=(pjobs||[]).find(x=>x.k===+card.dataset.k);if(!j)return;jgSlot(card,jgCardHtml(jgPpmCtx(j),'ppm'),'p');});
const ov=$('pOvPanel');if(ov&&tabsOn()){let h='';(pjobs||[]).filter(jobHas).forEach(j=>{h+=jgCardHtml(jgPpmCtx(j),'ppmov');});jgSlot(ov,h,'o');}}
function jgAssistedCtx(x,D){const f=D.jf.client||D.jf.site?D.jf:D.pf;const client=String(f.client||'').trim(),site=String(f.site||'').trim();
if(x.type==='job'){const c=jgJobCtx(x.n>1?'j'+x.n+'_':'');return Object.assign(c,{key:'j'+x.n,client:client||c.client,site:site||c.site});}
let all=(D&&Array.isArray(D.pl))?D.pl.slice():[];try{const d=partDraft('ppm');if(d&&Array.isArray(d.jobs))d.jobs.forEach(y=>{if(!all.some(z=>String(z.wo||'')===String(y.wo||'')))all.push(y);});}catch(e){}
const ki=+String(x.key||'').replace(/^\D+/,'');const ix=(x.n!=null&&!isNaN(x.n))?+x.n:ki;
const j=(x.wo&&all.find(y=>String(y.wo||'').trim()===String(x.wo).trim()))||all[ix]||null;
const ws=(site&&/\s(L?\d{1,2}(?:\s*[,&+\/]\s*L?\d{1,2})*)\s*$/i.exec(site)||['',''])[1];
const line=x.line||(String(j&&j.asset||'').match(/\bl(?:ine)?\s*\d{1,2}\b/i)||[ws])[0];
if(!j)return{key:x.key,text:[x.name,x.want].join(' '),client,site,line};
const c=j.checks||{};
return{key:x.key,type:'ppm',client,site:site.replace(/\s+L?\d{1,2}(?:\s*[,&+\/]\s*L?\d{1,2})*\s*$/i,''),line,
text:[j.task,j.asset,j.extra,j.note,x.name,x.want,c.brief,c.title,jgTkText(j.tk)].filter(Boolean).join(' ')};}
function jgPaintAssisted(){if(!asS)return;const R=asItems();
document.querySelectorAll('#asView .ascard[data-k]').forEach(card=>{const x=R.items.find(y=>y.key===card.dataset.k);if(!x)return;const html=jgCardHtml(jgAssistedCtx(x,R.D),'board');const body=card.querySelector('.ascardb');
let n=card.querySelector(':scope > .jgsl.b');
if(!html){if(n)n.remove();return;}
if(!n){n=document.createElement('div');n.className='jgsl b';if(body)body.after(n);else card.appendChild(n);}
if(n.innerHTML!==html)n.innerHTML=html;});
const st=$('asSteps');if(st&&!st.hidden){const x=asCurItem();jgSlot(st,x?jgCardHtml(jgAssistedCtx(x,R.D),'steps'):'','s');}}
function jgViewEl(){let v=$('jgView');if(!v){v=document.createElement('div');v.id='jgView';v.className='jgview no-print';v.hidden=true;document.body.appendChild(v);}return v;}
var jgCur=null;
function jgTicks(id){try{return JSON.parse(localStorage.getItem(sk('jg-ticks-'+id))||'{}')||{};}catch(e){return{};}}
function jgTickSet(id,n,on){const t=jgTicks(id);if(on)t[n]=1;else delete t[n];try{localStorage.setItem(sk('jg-ticks-'+id),JSON.stringify(t));}catch(e){}}
function jgPhotoRef(c,name){if(!name)return'';const ph=(c&&c.photos)||{};return ph[name]||'';}
async function jgFileUrl(ref){if(!ref)return'';if(JG.files[ref])return JG.files[ref];
try{const c=await dbLoadCache0('jg-file-'+ref);if(c){JG.files[ref]=c;return c;}}catch(e){}
if(!netOnline()||!HAS_GS)return'';
try{const r=await gs('guideFile',ref);if(r&&r.b64){const u='data:'+(r.mime||'image/jpeg')+';base64,'+r.b64;JG.files[ref]=u;if(u.length<1500000)dbSaveCache('jg-file-'+ref,u);return u;}}catch(e){}
return'';}
async function jgOpen(id){const g=JG.list.find(x=>x.id===id)||{id,title:'Job guide'};jgCur=id;const v=jgViewEl();v.hidden=false;document.body.classList.add('jgopen');
v.innerHTML=`<div class="jgvhd"><button type="button" class="jgvback" data-jg="close">‹ Back</button><b>Job guide</b><span></span></div><div class="jgvbody"><p class="jgload">Loading the guide…</p></div>`;
const r=await jgContent(id);if(jgCur!==id)return;jgPaintView(g,r);}
function jgClose(){jgCur=null;const v=$('jgView');if(v){v.hidden=true;v.innerHTML='';}document.body.classList.remove('jgopen');}
function jgPaintView(g,r){const v=jgViewEl();const c=(r&&r.content)||null;const t=jgTicks(g.id);
const pdf=g.pdfFileId?`<button type="button" class="jgvpdf" data-jg="pdf" data-id="${esc(g.id)}">📄 Open PDF</button>`:`<span class="jgnopdf">PDF not added yet</span>`;
let body='';
if(c&&Array.isArray(c.steps)&&c.steps.length){const info=c.info||{};const done=c.steps.filter(s=>t[s.n]).length;
body=`<div class="jgvhero">${c.coverPhoto&&jgPhotoRef(c,c.coverPhoto)?`<img class="jgcover" data-jgimg="${esc(jgPhotoRef(c,c.coverPhoto))}" alt="">`:''}<div class="jgvtag">MAYDAY MAINTENANCE · JOB GUIDE</div><h1>${esc(c.title||g.title)}</h1>
<div class="jgvinfo">${[['Asset',info.asset],['Site',info.site],['Time',info.time],['People',info.people]].filter(x=>x[1]).map(x=>`<span><small>${esc(x[0])}</small>${esc(x[1])}</span>`).join('')}</div>${pdf}</div>
${c.where?`<section class="jgvsec"><h3>📍 Where it is</h3><p>${esc(c.where)}</p>${(c.flow||[]).length?`<div class="jgflow">${c.flow.map(esc).join('<i>›</i>')}</div>`:''}</section>`:''}
${(c.ppe||[]).length||(c.tools||[]).length?`<section class="jgvsec jgvtwo">${(c.ppe||[]).length?`<div><h3>🦺 PPE</h3><ul>${c.ppe.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}${(c.tools||[]).length?`<div><h3>🔧 Tools</h3><ul>${c.tools.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}</section>`:''}
${(c.safety||[]).length?`<section class="jgvsec jgvsafe"><h3>⚠️ Safety – before you start</h3><ul>${c.safety.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${(c.hazards||[]).length?`<div class="jghz">${c.hazards.map(x=>`<em>${esc(x)}</em>`).join('')}</div>`:''}</section>`:''}
${c.confined&&(c.confined.text||(c.confined.requires||[]).length)?`<section class="jgvsec jgvconf"><h3>⛔ ${esc(c.confined.heading||'Confined space')}</h3>${c.confined.text?`<p>${esc(c.confined.text)}</p>`:''}${(c.confined.requires||[]).length?`<ul>${c.confined.requires.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}</section>`:''}
${(c.lookFor||[]).length||(c.standards||[]).length?`<section class="jgvsec jgvtwo">${(c.lookFor||[]).length?`<div><h3>🔎 Things to look for</h3><ul>${c.lookFor.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}${(c.standards||[]).length?`<div><h3>✨ Cleaning standards</h3><ul>${c.standards.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}</section>`:''}
<section class="jgvsec"><div class="jgvsh"><h3>🪜 Steps</h3><span class="jgvprog">${done}/${c.steps.length} ticked</span></div><p class="jgfine">Ticks are just for you on this phone – they never stop you saving the report.</p>
<ol class="jgvsteps">${c.steps.map(s=>{const ref=jgPhotoRef(c,s.photo);return`<li class="${t[s.n]?'on':''}"><div class="jgvstep"><button type="button" class="jgvtick" data-jg="tick" data-n="${s.n}" aria-label="Tick step ${s.n}">${t[s.n]?'✓':esc(s.n)}</button>
<div class="jgvst"><b>${esc(s.title)}</b>${s.time?`<small class="jgtime">⏱ ${esc(s.time)}</small>`:''}${s.addedByMayday?'<small class="jgadded">Added by Mayday</small>':''}${s.confinedSpace?'<small class="jgconf">⛔ Confined space</small>':''}
${(s.text||[]).length?`<ul>${s.text.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${ref?`<img class="jgvimg" data-jgimg="${esc(ref)}" alt="">`:''}${s.caption?`<small class="jgcap">${esc(s.caption)}</small>`:''}</div></div></li>`;}).join('')}</ol></section>${(c.closeOut||[]).length?`<section class="jgvsec"><h3>✅ When you’ve finished</h3><ul>${c.closeOut.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`:''}`;
}else{body=`<div class="jgvhero"><div class="jgvtag">MAYDAY MAINTENANCE · JOB GUIDE</div><h1>${esc(g.title)}</h1>${g.sourceTitle?`<p class="jgfine">Walkers task: ${esc(g.sourceTitle)}</p>`:''}${pdf}</div>
<section class="jgvsec"><p>${g.pdfFileId?'Open the PDF to follow the guide.':'This guide has no steps or PDF in the app yet. The admin can add them in Admin → Job guides.'}</p></section>`;}
v.querySelector('.jgvbody').innerHTML=body;
v.querySelectorAll('[data-jgimg]').forEach(async img=>{const u=await jgFileUrl(img.dataset.jgimg);if(u)img.src=u;else img.remove();});}
async function jgOpenPdf(id){const g=JG.list.find(x=>x.id===id);if(!g||!g.pdfFileId)return;
let u=JG.files['pdf-'+g.pdfFileId];if(!u){try{u=await dbLoadCache0('jg-file-'+g.pdfFileId);}catch(e){}}
if(!u){if(!netOnline()){toast('The PDF needs signal the first time – the steps above work with no signal');return;}
toast('Getting the PDF…');try{const r=await gsUser('guideFile',g.pdfFileId);if(r&&r.tooBig){toast('That PDF is too big to open on the phone');return;}if(r&&r.b64){u='data:application/pdf;base64,'+r.b64;JG.files['pdf-'+g.pdfFileId]=u;if(u.length<6000000)dbSaveCache('jg-file-'+g.pdfFileId,u);}}catch(e){toast('Couldn’t get the PDF – '+errMsg(e));return;}}
if(!u)return;try{saveFile({name:g.pdfName||g.title+'.pdf',b64:u.split(',')[1]});}catch(e){}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-jg]');if(!b)return;e.preventDefault();e.stopPropagation();const a=b.dataset.jg;
if(a==='open')jgOpen(b.dataset.id);
else if(a==='dismiss'){jgDismiss(b.dataset.job,b.dataset.id);jgRepaint();toast('Guide hidden for this job');}
else if(a==='close')jgClose();
else if(a==='pdf')jgOpenPdf(b.dataset.id);
else if(a==='tick'){const t=jgTicks(jgCur);jgTickSet(jgCur,b.dataset.n,!t[b.dataset.n]);const g=JG.list.find(x=>x.id===jgCur)||{id:jgCur,title:'Job guide'};jgPaintView(g,JG.content[jgCur]);}
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&jgCur)jgClose();});
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{const t=e.target;if(!t||!t.name)return;if(/^(client|site|line|requested|machine|asset|area|j\d_(line|requested|machine|asset|area)|checks|j\d_checks)$/.test(t.name)||/jtask|jasset/.test(t.className||'')){clearTimeout(JG.t);JG.t=setTimeout(jgRepaint,350);}},true));
jgLoadLocal();
setTimeout(()=>{jgFetch();jgRepaint();},1500);
window.__jgTest={cached:async id=>{const c=await dbLoadCache0('jg-content-'+id);const g=c&&(c.content||c);return g&&Array.isArray(g.steps)?g.steps.length:0;},match:j=>{return jgMatch(j).map(g=>g.id);},repaint:()=>jgRepaint(),state:()=>({ok:JG.ok,n:JG.list.length}),fetch:()=>jgFetch(true)};
var jgAdm=null,jgAdmMissing=false,jgAdmBusy=false,jgAdmEdit=null;
function jgAdmAppliesText(ap){return(ap||[]).map(a=>[a.client,a.site].filter(Boolean).join(' ')+(a.lines&&a.lines.length?' | '+a.lines.join(', '):'')).join('\n');}
function jgAdmAppliesParse(t){return String(t||'').split(/\n+/).map(l=>l.trim()).filter(Boolean).map(l=>{const p=l.split('|');const cs=p[0].trim();const m=cs.match(/^(.*?)\s+(\S+)$/);
return{client:m?m[1].trim():'',site:m?m[2].trim():cs,lines:(p[1]||'').split(/[,;]+/).map(x=>x.trim()).filter(Boolean)};});}
function jgAdmHtml(){const b=$('jgBody');if(!b)return;
if(jgAdmMissing){b.innerHTML='<p class="shint">Job guides need the new server code (V27). Nothing here until that is deployed.</p>';return;}
if(!jgAdm){b.innerHTML='<p class="shint">Loading…</p>';return;}
const list=jgAdm.guides||[];
let h=`<p class="shint">Mayday job guides (PDFs) for jobs that come round again. When a job’s ticket, work requested, asset or task matches a guide’s keywords (and site / line), the phone shows “There’s a Mayday guide for this job”.</p>`;
if((jgAdm.seedAvailable||[]).length)h+=`<button type="button" class="dbbtn" data-jga="seed">＋ Add Josh’s job guides (${jgAdm.seedAvailable.map(esc).join(' · ')})</button>`;
h+=list.map(g=>`<div class="jgarow${g.status==='hidden'?' hid':''}"><div><b>${esc(g.title)}</b><small>${esc([(g.match.keywords||[]).length+' keyword'+((g.match.keywords||[]).length===1?'':'s'),g.pdfFileId?'PDF ✓':'no PDF yet',g.hasSteps?'steps ✓':'no steps',g.status==='hidden'?'removed':''].filter(Boolean).join(' · '))}</small></div>
<button type="button" class="dbbtn ghost small" data-jga="edit" data-id="${esc(g.id)}">Edit</button></div>`).join('')||'<p class="shint">No job guides yet.</p>';
h+=`<button type="button" class="dbbtn ghost" data-jga="new">＋ New guide</button><p class="shint" id="jgAdmMsg"></p>`;
if(jgAdmEdit){const g=jgAdmEdit;
h+=`<div class="jgaedit"><h3>${g.id?'Edit guide':'New guide'}</h3>
<label>Title</label><input type="text" id="jgaTitle" value="${esc(g.title||'')}">
<label>Original task title (Walkers)</label><input type="text" id="jgaSrc" value="${esc(g.sourceTitle||'')}">
<label>Match keywords – one per line (e.g. SPRAY BALL). Any one of them in the ticket / work requested / task / asset = this guide</label><textarea id="jgaKw" rows="3">${esc(((g.match||{}).keywords||[]).join('\n'))}</textarea>
<label>Don’t show if the job says – one per line (optional)</label><textarea id="jgaEx" rows="2">${esc(((g.match||{}).exclude||[]).join('\n'))}</textarea>
<label>Sites and lines – one per line: “Walkers Leycroft | Line 1, Line 2” (no lines = all lines)</label><textarea id="jgaAp" rows="3">${esc(jgAdmAppliesText(g.applies))}</textarea>
<label>Assets – one per line (optional)</label><textarea id="jgaAs" rows="2">${esc((g.assets||[]).join('\n'))}</textarea>
<label>Structured steps (guide.json) – optional</label><textarea id="jgaJson" rows="6" spellcheck="false">${esc(g.guide?JSON.stringify(g.guide,null,1):'')}</textarea>
<div class="jgapdf"><b>PDF:</b> ${g.pdfFileId?esc(g.pdfName||'attached'):'none yet'} ${g.id?`<label class="dbbtn ghost small dbfilebtn">📄 ${g.pdfFileId?'Replace':'Upload'} PDF<input type="file" id="jgaPdf" accept="application/pdf,.pdf" hidden></label>`:'<small>Save the guide first, then upload the PDF.</small>'}</div>
<div class="jgabtns"><button type="button" class="dbbtn" data-jga="save">Save guide</button><button type="button" class="dbbtn ghost" data-jga="cancel">Cancel</button>${g.id&&g.status!=='hidden'?`<button type="button" class="dbbtn ghost rm" data-jga="remove" data-id="${esc(g.id)}">Remove guide</button>`:''}</div></div>`;}
b.innerHTML=h;}
async function jgAdmLoad(){if(!adminTok()||jgAdmBusy)return;jgAdmBusy=true;try{jgAdm=await gs('guidesAdminList',adminTok());jgAdmMissing=false;}catch(e){if(/Unknown request|Unknown function|needs updating/i.test(errMsg(e)))jgAdmMissing=true;else toast(errMsg(e));}finally{jgAdmBusy=false;}jgAdmHtml();}
document.addEventListener('click',async e=>{const h=e.target.closest&&e.target.closest('#jgSec>h2');if(h){setTimeout(()=>{if(!$('jgSec').classList.contains('shut')){jgAdmHtml();jgAdmLoad();}},0);return;}
const b=e.target.closest&&e.target.closest('[data-jga]');if(!b)return;const a=b.dataset.jga;
const msg=t=>{const m=$('jgAdmMsg');if(m)m.textContent=t;};
try{
if(a==='seed'){if(!await ask('Add Josh’s job guides (De-oiler sensor pipes, Fryer CIP spray ball)? Guides already there are not changed.','Add','Cancel'))return;jgAdm=await gs('guidesSeed',adminTok());jgAdmHtml();toast('Job guides added');jgFetch(true);}
else if(a==='new'){jgAdmEdit={id:'',title:'',match:{keywords:[],exclude:[]},applies:[],assets:[]};jgAdmHtml();}
else if(a==='edit'){const g=(jgAdm.guides||[]).find(x=>x.id===b.dataset.id);jgAdmEdit=JSON.parse(JSON.stringify(g||{}));jgAdmHtml();}
else if(a==='cancel'){jgAdmEdit=null;jgAdmHtml();}
else if(a==='save'){const g=jgAdmEdit||{};let guide=$('jgaJson').value.trim();if(guide){try{guide=JSON.parse(guide);}catch(x){msg('The structured steps are not valid JSON – check the brackets and commas.');return;}}
const o={id:g.id||'',title:$('jgaTitle').value,sourceTitle:$('jgaSrc').value,match:{keywords:$('jgaKw').value.split(/\n+/).map(x=>x.trim()).filter(Boolean),exclude:$('jgaEx').value.split(/\n+/).map(x=>x.trim()).filter(Boolean)},
applies:jgAdmAppliesParse($('jgaAp').value),assets:$('jgaAs').value.split(/\n+/).map(x=>x.trim()).filter(Boolean),guide:guide||null,pdfFileId:g.pdfFileId||'',pdfName:g.pdfName||'',status:g.status||''};
jgAdm=await gs('guidesSave',adminTok(),o,'admin');jgAdmEdit=null;jgAdmHtml();toast('Guide saved');jgFetch(true);}
else if(a==='remove'){if(!await ask('Remove this guide? It stops popping up. Nothing is deleted from Drive.','Remove','Cancel'))return;jgAdm=await gs('guidesRemove',adminTok(),b.dataset.id);jgAdmEdit=null;jgAdmHtml();jgFetch(true);}
}catch(x){toast(errMsg(x));}});
document.addEventListener('change',async e=>{if(!e.target||e.target.id!=='jgaPdf')return;const f=e.target.files[0];e.target.value='';if(!f||!jgAdmEdit||!jgAdmEdit.id)return;
try{const raw=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(f);});
const data='data:application/pdf;base64,'+String(raw).split(',')[1];
toast('Uploading the PDF…');const keep=jgAdmEdit.id;jgAdm=await gs('guidesSetPdf',adminTok(),keep,{dataUrl:data,name:f.name});
const g=(jgAdm.guides||[]).find(x=>x.id===keep);jgAdmEdit=JSON.parse(JSON.stringify(g||jgAdmEdit));jgAdmHtml();toast('PDF added to the guide');jgFetch(true);}catch(x){toast('PDF not added – '+errMsg(x));}});
const MM_KEY='parentId';
function mmAll(){const a=((dbData&&dbData.machines)||[]).slice();if(dbM&&dbM.machine&&!a.some(x=>x.id===dbM.machine.id))a.push(dbM.machine);return a;}
function mmParentId(m){return String(((m&&m.details)||{})[MM_KEY]||'').trim();}
function mmFind(id){return id?mmAll().find(x=>String(x.id)===String(id))||null:null;}
function mmParentOf(m){const p=mmFind(mmParentId(m));return p&&String(p.id)!==String(m.id)?p:null;}
function mmPartsOf(m){if(!m)return[];return((dbData&&dbData.machines)||[]).filter(x=>mmParentId(x)===String(m.id)&&String(x.id)!==String(m.id))
.sort((a,b)=>dbMName(a).localeCompare(dbMName(b),undefined,{numeric:true}));}
function mmLabel(m){return m?dbMName(m)+(m.line?' – '+m.line:''):'';}
const mmOpen=(()=>{try{return JSON.parse(localStorage.getItem(sk('mm-open'))||'{}')||{};}catch(e){return{};}})();
function mmOpenSave(){try{localStorage.setItem(sk('mm-open'),JSON.stringify(mmOpen));}catch(e){}}
let mmInclParts=false;try{mmInclParts=localStorage.getItem(sk('mm-incl'))==='1';}catch(e){}
function mmPaintMachine(){
const el=dbRoot();if(!el||el.dataset.scr!=='machine'||!dbM||!dbM.machine)return;
if(!MM_SRV){el.querySelectorAll(':scope > .mmup, :scope > .mmparts').forEach(x=>x.remove());return;}
const m=dbM.machine;const par=mmParentOf(m);const parts=mmPartsOf(m);
let up=el.querySelector(':scope > .mmup');
if(par){const h=`<button type="button" class="mmupbtn" data-mm="open" data-id="${esc(par.id)}">⬆ Part of: <b>${esc(mmLabel(par))}</b> ›</button>`;
if(!up){up=document.createElement('div');up.className='mmup';const hero=el.querySelector('.aohero');if(hero)hero.after(up);else el.prepend(up);}
if(up.innerHTML!==h)up.innerHTML=h;}else if(up)up.remove();
let box=el.querySelector(':scope > .mmparts');
const isPart=!!par;
if(isPart&&!parts.length){if(box)box.remove();return;}
const h=`<div class="dbline mmhead"><h3>Parts of this ${isPart?'machine':'asset'} <span>${parts.length}</span></h3></div>
<div class="dbcard mmlist">${parts.length?parts.map(p=>`<button type="button" class="mmrow" data-mm="open" data-id="${esc(p.id)}"><span><b>${esc(dbMName(p))}</b>${p.tags?`<small class="mmpm">${esc(p.tags)}</small>`:''}${p.line&&p.line!==m.line?`<small>${esc(p.line)}</small>`:''}</span><span class="dbgo">›</span></button>`).join(''):'<p class="dbempty">No parts linked yet. Add the bits of this machine (e.g. paddles, submerger belt, sensors) as parts.</p>'}
<button type="button" class="dbbtn ghost small" data-mm="addpart" data-id="${esc(m.id)}">＋ Add part</button></div>`;
if(!box){box=document.createElement('div');box.className='mmparts';const a=el.querySelector('.aoacts');if(a)a.after(box);else el.appendChild(box);}
if(box.innerHTML!==h)box.innerHTML=h;}
async function mmPaintLog(){
const el=dbRoot();if(!el||el.dataset.scr!=='machine'||!dbM||!dbM.machine||dbTab!=='log')return;
const parts=MM_SRV?mmPartsOf(dbM.machine):[];let t=el.querySelector(':scope > .mmincl');
if(!parts.length){if(t)t.remove();const old=el.querySelector(':scope > .mmpartlog');if(old)old.remove();return;}
const h=`<label class="mmincllbl"><input type="checkbox" data-mm="incl" ${mmInclParts?'checked':''}> Include parts’ entries (${parts.length} part${parts.length===1?'':'s'})</label>`;
if(!t){t=document.createElement('div');t.className='mmincl';const tabs=el.querySelector('.dbtabsrow');if(tabs)tabs.after(t);else el.appendChild(t);}
if(t.innerHTML!==h)t.innerHTML=h;
let pl=el.querySelector(':scope > .mmpartlog');
if(!mmInclParts){if(pl)pl.remove();return;}
const rows=[];
for(const p of parts){let d=null;try{d=await dbLoadCache('db-m-'+p.id);}catch(e){}
if(!d&&HAS_GS&&PIN&&netOnline()){try{d=await gsDb('kbMachine',p.id);dbSaveCache('db-m-'+p.id,d);}catch(e){}}
((d&&d.log)||[]).forEach(e=>rows.push(Object.assign({},e,{_part:dbMName(p),_partId:p.id})));}
rows.sort((a,b)=>((b.date||'')+(b.at||'')).localeCompare((a.date||'')+(a.at||'')));
const html=`<div class="dbline mmhead"><h3>From the parts</h3></div><div class="dbcard">${rows.length?rows.slice(0,30).map(e=>`<div class="mmpartof">↳ ${esc(e._part)}</div>${dbEntry(e)}`).join(''):'<p class="dbempty">Nothing recorded on the parts yet'+(netOnline()?'':', or not kept on this phone')+'.</p>'}</div>`;
if(!pl){pl=document.createElement('div');pl.className='mmpartlog';t.after(pl);}
if(pl.innerHTML!==html)pl.innerHTML=html;}
function mmPaintEdit(){
const el=dbRoot();if(!el||!dbForm)return;const scr=el.dataset.scr;if(scr!=='edit'&&scr!=='newm')return;
if(!MM_SRV){const w=el.querySelector(':scope > .mmpar');if(w)w.remove();el.querySelectorAll('input[data-d="'+MM_KEY+'"]').forEach(i=>{const l=i.closest('label');if(l)l.hidden=true;});return;}
el.querySelectorAll('input[data-d="'+MM_KEY+'"]').forEach(i=>{const l=i.closest('label');if(l)l.hidden=true;});
const top=dbStack[dbStack.length-1];
let m,site,line,cur;
if(scr==='edit'){m=dbMach(top[1])||{};site=m.site;line=dbForm.ident&&dbForm.ident.line||m.line;if(dbForm.parent===undefined)dbForm.parent=mmParentId(m);cur=dbForm.parent;}
else{site=dbForm.site;line=dbForm.line;if(dbForm.parent===undefined)dbForm.parent=dbForm.parentPreset||'';cur=dbForm.parent;m={id:''};}
if(scr==='edit'&&mmPartsOf(m).length){
let w=el.querySelector(':scope > .mmpar');if(w)w.remove();return;}
const cands=((dbData&&dbData.machines)||[]).filter(x=>String(x.id)!==String(m.id)&&(!site||x.site===site)&&!mmParentId(x))
.sort((a,b)=>((String(a.line||'')===String(line||''))?0:1)-((String(b.line||'')===String(line||''))?0:1)||dbMName(a).localeCompare(dbMName(b),undefined,{numeric:true}));
const curP=mmFind(cur);
const h=`<div class="dblbl">Part of (main machine) – optional</div>
<select class="mmsel" data-mm="pick"><option value="">Not a part – this is its own machine</option>${cands.map(x=>`<option value="${esc(x.id)}" ${String(x.id)===String(cur)?'selected':''}>${esc(mmLabel(x))}${x.site&&x.site!==site?' ('+esc(x.site)+')':''}</option>`).join('')}${cur&&!cands.some(x=>String(x.id)===String(cur))?`<option value="${esc(cur)}" selected>${esc(curP?mmLabel(curP):'Current main machine')}</option>`:''}</select>
<p class="dbhint">E.g. the submerger belt, paddles, catch boxes and oil pumps are parts of the Fryer. Same site only; machines on the same line are listed first.</p>`;
let box=el.querySelector(':scope > .mmpar');
if(!box){box=document.createElement('div');box.className='dbcard mmpar';const cards=el.querySelectorAll(':scope > .dbcard');const last=cards[cards.length-1];if(last)last.before(box);else el.appendChild(box);}
if(box.dataset.sig!==h){box.innerHTML=h;box.dataset.sig=h;}}
function mmListHtml(list){if(!MM_SRV)return list.map(m=>dbMachCard(m)).join('');
const ids=new Set(list.map(m=>String(m.id)));const partsOf={};const placed=new Set();
list.forEach(m=>{const p=mmParentId(m);if(p&&ids.has(p)&&p!==String(m.id)){(partsOf[p]=partsOf[p]||[]).push(m);}});
let out='';
list.forEach(m=>{const id=String(m.id);if(placed.has(id))return;
const p=mmParentId(m);if(p&&ids.has(p)&&p!==id)return;
placed.add(id);out+=dbMachCard(m);
const kids=partsOf[id]||[];
if(kids.length){const open=!!mmOpen[id];
out+=`<div class="mmkids"><button type="button" class="mmktoggle" data-mm="ktoggle" data-id="${esc(id)}">${open?'▾':'▸'} ${kids.length} part${kids.length===1?'':'s'}</button>${open?`<div class="mmklist">${kids.map(k=>{placed.add(String(k.id));return dbMachCard(k);}).join('')}</div>`:''}</div>`;}});
return out;}
let mmSug=null,mmSugBusy=false;
async function mmSugLoad(){if(mmSugBusy)return;mmSugBusy=true;try{mmSug=await gs('kbGroupSuggest',dbF.site||'Leycroft',adminTok());}catch(e){mmSug={err:errMsg(e)};}finally{mmSugBusy=false;mmSugPaint();}}
function mmSugPaint(){
const el=dbRoot();const host=el&&el.querySelector('details.dbmore');if(!host||!adminTok())return;
let box=host.querySelector('.mmsug');
if(!box){box=document.createElement('div');box.className='mmsug';host.appendChild(box);}
let h=`<button type="button" class="dbbtn ghost" data-mm="sug">🧩 Suggest grouping under Fryer / De-oiler (preview)</button><p class="dbmuted">Looks at asset names on each line and suggests which ones are parts of the Fryer or De-oiler. Nothing changes until you tick and apply.</p>`;
if(mmSug){if(mmSug.err)h+=`<p class="dbnote">${/Unknown/i.test(mmSug.err)?'This needs the new server code (V27).':esc(mmSug.err)}</p>`;
else{const gs_=(mmSug.groups||[]);
h+=gs_.map((g,i)=>`<div class="mmsugg"><b>${esc(mmSug.site)} · ${esc(g.line)} · ${esc(g.mainName)}</b>${g.note?`<small class="mmwarn">${esc(g.note)}</small>`:''}
${g.main?`<label class="mmck"><input type="checkbox" data-mm="gall" data-i="${i}" checked> Parts to put under <b>${esc(g.main.name)}</b>:</label>`:''}
${g.parts.map((p,j)=>`<label class="mmck sub"><input type="checkbox" data-mm="gp" data-i="${i}" data-j="${j}" ${g.main?'checked':''} ${g.main?'':'disabled'}> ${esc(p.name)}</label>`).join('')||'<small>No parts found by name.</small>'}</div>`).join('')||'<p class="dbmuted">Nothing to suggest.</p>';
if(gs_.some(g=>g.main&&g.parts.length))h+=`<button type="button" class="dbbtn" data-mm="sapply">Apply ticked groupings</button>`;}}
if(box.innerHTML!==h)box.innerHTML=h;}
document.addEventListener('change',e=>{const s=e.target&&e.target.closest&&e.target.closest('[data-mm]');if(!s)return;const a=s.dataset.mm;
if(a==='pick'&&dbForm){dbForm.parent=s.value;}
else if(a==='incl'){mmInclParts=s.checked;try{localStorage.setItem(sk('mm-incl'),mmInclParts?'1':'0');}catch(x){}mmPaintLog();}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-mm]');if(!b)return;const a=b.dataset.mm;
if(b.tagName==='INPUT'||b.tagName==='SELECT')return;
e.preventDefault();
if(a==='open'){dbOpenMachine(b.dataset.id);}
else if(a==='ktoggle'){const id=b.dataset.id;mmOpen[id]=!mmOpen[id];mmOpenSave();dbPaintHome();}
else if(a==='addpart'){const p=mmFind(b.dataset.id);dbForm={site:p?p.site:dbF.site,line:p?p.line:dbF.line,area:'',name:'',tags:'',equipNo:'',by:dbBy(),parentPreset:b.dataset.id};dbGo(['newm']);}
else if(a==='sug'){mmSug={loading:true};mmSugLoad();}
else if(a==='sapply'){const groups=[];(mmSug.groups||[]).forEach((g,i)=>{if(!g.main)return;const parts=g.parts.filter((p,j)=>{const c=dbRoot().querySelector(`[data-mm="gp"][data-i="${i}"][data-j="${j}"]`);return c&&c.checked;}).map(p=>p.id);if(parts.length)groups.push({mainId:g.main.id,parts});});
if(!groups.length){toast('Nothing ticked');return;}
if(!await ask('Link '+groups.reduce((n,g)=>n+g.parts.length,0)+' asset(s) as parts? You can unlink them later in Edit details.','Link','Cancel'))return;
try{const r=await gs('kbGroupApply',groups,dbBy()||'admin',adminTok());toast(r.linked+' linked'+(r.errors&&r.errors.length?' · '+r.errors[0]:''));mmSug=null;dbLoadHome&&dbLoadHome(true);}catch(x){toast(errMsg(x));}}
});
applyAppConfig();
const flush=()=>{if(mode==='edit'){if(editT||editDirty)editSave(true);return;}if(mode!=='new')return;if(kind==='ppm'){if(psaveT)psave(true);}else if(saveT)save(true);};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush();});
window.addEventListener('pagehide',flush);
const HOWTO_KEY=sk('mayday-howto-v1');
const HOWTO=[
['📷','Scan the job ticket','The big red button at the top of a report reads the ticket and fills in the work order, asset, line and more. Quicker for you, and it builds the asset database.'],
['✅','Follow the strip','Where · Work · Photos & parts · Safety · Finish. Each one ticks off as you fill it in. Tap one to jump straight there. Tap “Done” at the end of a section to fold it away.'],
['ⓘ','Not sure what to put?','Tap the little ⓘ next to any box. It tells you what goes there, with real examples.'],
['📶','No signal? No problem','Save anyway – it keeps the report on your phone and sends it by itself when you get signal. Nothing is lost.'],
['🗂','The asset database','Every report adds to the history of that asset: jobs, parts, problems, tips. On a report, tap “View asset data” to see it, then “Back to report”.']
];
let howtoI=0;
let am={d:null,site:'',line:'',f:'all',q:'',pq:'',sel:{},shut:{},panel:'',busy:false,err:'',reload:false,join:''};
function amErr(e){const m=errMsg(e).replace(/^Error:\s*/,'');return/unknown|not a function|no such|API_|amList|amBulk/i.test(m)?'Needs a server update (V37) – the asset manager is ready here but the Google side has not got the new code yet.':(isNet(m)?'No signal – try again with signal.':m);}
function amGo(){if(!adminTok()){toast('Admin only');return;}dbForm=null;am.sel={};am.panel='';dbGo(['amgr']);amLoad();}
async function amLoad(quiet){if(!quiet){am.busy=true;am.err='';amPaint();}
if(!HAS_GS||!PIN||!netOnline()){am.busy=false;am.err='Needs signal and the team PIN.';amPaint();return;}
try{amSet(await gs('amList',adminTok()));am.err='';}catch(e){am.err=amErr(e);}am.busy=false;amPaint();}
function amSet(r){if(!r||!Array.isArray(r.machines))return;am.d=r;const s=r.sites||[];if(!am.site||s.indexOf(am.site)<0)am.site=(dbF.site&&s.indexOf(dbF.site)>=0)?dbF.site:(s[0]||'');
const ids={};r.machines.forEach(m=>ids[m.id]=m);Object.keys(am.sel).forEach(k=>{if(!ids[k]||ids[k].binned!==(am.f==='bin'))delete am.sel[k];});}
function amMs(){return(am.d&&am.d.machines)||[];}
function amBy(){const o={};amMs().forEach(m=>o[m.id]=m);return o;}
function amSortV(m){return m.sort||1e9;}
function amCmp(a,b){return amSortV(a)-amSortV(b)||String(a.name||'').localeCompare(String(b.name||''),undefined,{numeric:true});}
function amSiteMs(){return amMs().filter(m=>!m.binned&&m.site===am.site);}
function amIsMain(m,by){const p=m.parentId&&by[m.parentId];return!p||p.binned||p.site!==m.site;}
function amKids(id,list){return list.filter(m=>m.parentId===id).sort(amCmp);}
function amSibs(m){const list=amSiteMs(),by=amBy();if(!amIsMain(m,by))return amKids(m.parentId,list);return list.filter(x=>amIsMain(x,by)&&String(x.line||'')===String(m.line||'')).sort(amCmp);}
function amNoM(m){return!/\bM\s?\d{3,}/i.test([m.tags,m.name].join(' '));}
function amNoName(m){const n=String(m.name||'').trim();return!n||/^M?\s?\d+$/i.test(n);}
function amMatch(m){const q=dbNorm(am.q);if(q&&dbNorm([m.name,m.tags,m.equipNo,m.funcLoc,m.area,m.line,m.desc].join(' ')).indexOf(q)<0)return false;
if(am.line&&String(m.line||'')!==am.line)return false;const f=am.f,by=amBy();
return f==='main'?amIsMain(m,by):f==='part'?!amIsMain(m,by):f==='nom'?amNoM(m):f==='noname'?amNoName(m):true;}
function amRow(m,kid,nk){const on=!!am.sel[m.id];const bits=[m.tags,m.area,m.equipNo?'Eq '+m.equipNo:'',m.hist?m.hist+' log':'',nk?nk+' part'+(nk>1?'s':''):''].filter(Boolean);
return`<div class="amrow${kid?' kid':''}${on?' on':''}" data-amrow="${esc(m.id)}"><label class="amck"><input type="checkbox" data-am="sel" data-id="${esc(m.id)}"${on?' checked':''} aria-label="Tick ${esc(m.name||'asset')}"></label>
${am.f==='bin'?'':`<span class="amh" data-amh="${esc(m.id)}" title="Hold and drag" aria-label="Hold and drag to move">⠿</span>`}
<button type="button" class="amname" ${am.f==='bin'?'data-am="sel" data-id="'+esc(m.id)+'"':'data-db="open" data-id="'+esc(m.id)+'"'}><b>${esc(m.name||'(no name)')}</b><small>${esc(bits.join(' · ')||'No M-number yet')}${am.f==='bin'?' · '+esc(m.site)+(m.binAt?' · binned '+esc(String(m.binAt).slice(0,10)):''):''}</small></button>
${am.f==='bin'?`<button type="button" class="amsm" data-am="restore1" data-id="${esc(m.id)}">Restore</button>`:`<span class="amud"><button type="button" data-am="up" data-id="${esc(m.id)}" aria-label="Move up">↑</button><button type="button" data-am="dn" data-id="${esc(m.id)}" aria-label="Move down">↓</button></span>`}</div>`;}
function amTree(){const list=amSiteMs(),by=amBy();const mains=list.filter(m=>amIsMain(m,by));const lines={};mains.forEach(m=>{const l=String(m.line||'');(lines[l]=lines[l]||[]).push(m);});
const keys=Object.keys(lines).filter(l=>!am.line||l===am.line).sort((a,b)=>!a?1:!b?-1:a.localeCompare(b,undefined,{numeric:true}));
if(!keys.length)return'<p class="dbmuted">No assets on this site yet.</p>';
return keys.map(l=>{const ms=lines[l].sort(amCmp);const shut=am.shut['l:'+l];const n=ms.reduce((t,m)=>t+1+amKids(m.id,list).length,0);
return`<div class="amline" data-amline="${esc(l)}"><button type="button" class="amlh" data-am="shut" data-k="${esc('l:'+l)}">${shut?'▸':'▾'} ${esc(l||'No line given')} <span>${n}</span></button></div>
${shut?'':`<div class="amlb">${amAreaGroups(ms).map(g=>`<div class="amarea">${g.a?esc(g.a):'<i>Unassigned area</i>'} <span>${g.ms.length}</span></div>`+g.ms.map(m=>{const ks=amKids(m.id,list);const ms2=am.shut['m:'+m.id];
return`<div class="amgrp">${amRow(m,false,ks.length)}${ks.length?`<button type="button" class="amtog" data-am="shut" data-k="${esc('m:'+m.id)}">${ms2?'▸ Show':'▾ Hide'} ${ks.length} part${ks.length>1?'s':''}</button>${ms2?'':`<div class="amkids">${ks.map(k=>amRow(k,true)).join('')}</div>`}`:''}</div>`;}).join('')).join('')}</div>`}`;}).join('');}
function amAreaGroups(ms){const AL=(am.d&&am.d.areas&&am.d.areas[am.site])||[];const G={};ms.forEach(m=>{const a=String(m.area||'');const k=a&&AL.indexOf(a)>=0?a:'';(G[k]=G[k]||[]).push(m);});return AL.filter(a=>G[a]).concat(G['']?['']:[]).map(a=>({a:a,ms:G[a]}));}
function amFlat(){const by=amBy();const list=am.f==='bin'?amMs().filter(m=>m.binned).sort((a,b)=>String(b.binAt).localeCompare(String(a.binAt))):amSiteMs().filter(amMatch).sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||amCmp(a,b));
if(am.f==='bin'&&am.q){const q=dbNorm(am.q);list.splice(0,list.length,...list.filter(m=>dbNorm([m.name,m.tags,m.line,m.site].join(' ')).indexOf(q)>=0));}
if(!list.length)return`<p class="dbmuted">${am.f==='bin'?'The bin is empty.':'Nothing matches.'}</p>`;
return`<div class="amlb">${list.map(m=>amRow(m,am.f!=='bin'&&!amIsMain(m,by))).join('')}</div>`;}
function amPanel(){const by=amBy();const ids=Object.keys(am.sel).filter(k=>by[k]);const sel=ids.map(k=>by[k]);
if(am.panel==='join'){if(!am.join||!am.sel[am.join])am.join=(sel.slice().sort((a,b)=>(b.hist||0)-(a.hist||0))[0]||{}).id||'';
return`<div class="amsheet" id="amSheet"><b>Join into one – which one do you keep?</b><p class="dbhint">The others' log, parts, tips and photos move onto the one you keep and their names go under “Also called”. Nothing is deleted.</p>
${sel.map(m=>`<button type="button" class="dbxm pick ${am.join===m.id?'on':''}" data-am="jpick" data-id="${esc(m.id)}"><span><b>${esc(m.name||'(no name)')}</b><small>${esc([m.line,m.tags,m.hist?m.hist+' log':''].filter(Boolean).join(' · '))}</small></span></button>`).join('')}
<div class="amsrow"><button type="button" class="dbbtn" data-am="dojoin">Join ${sel.length-1} into the one ticked</button><button type="button" class="dbbtn ghost" data-am="pclose">Cancel</button></div></div>`;}
if(am.panel==='put'){const q=dbNorm(am.pq);const mains=amSiteMs().filter(m=>amIsMain(m,by)&&!am.sel[m.id]&&(!q||dbNorm([m.name,m.tags,m.line].join(' ')).indexOf(q)>=0)).sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||amCmp(a,b)).slice(0,60);
return`<div class="amsheet" id="amSheet"><b>Put ${ids.length} under a bigger machine</b><div class="dbsearch"><input type="search" id="amPQ" placeholder="Search main machines" value="${esc(am.pq)}" autocomplete="off"></div>
<div class="amplist">${mains.map(m=>`<button type="button" class="dbxm pick" data-am="doput" data-id="${esc(m.id)}"><span><b>${esc(m.name||'(no name)')}</b><small>${esc([m.line,m.tags].filter(Boolean).join(' · '))}</small></span></button>`).join('')||'<p class="dbmuted">No main machines found.</p>'}</div>
<button type="button" class="dbbtn ghost" data-am="pclose">Cancel</button></div>`;}
if(am.panel==='move'){const sites=(am.d&&am.d.sites)||[];const lines=[...new Set(amMs().filter(m=>!m.binned&&m.site===am.site&&m.line).map(m=>m.line))].sort();
return`<div class="amsheet" id="amSheet"><b>Move ${ids.length} – leave a box empty to keep it as it is</b>
<label class="amlab">Site<select id="amMvSite"><option value="">(keep)</option>${sites.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label>
<label class="amlab">Or a new site name<input id="amMvSite2" autocomplete="off" placeholder="Only if it isn't in the list"></label>
<label class="amlab">Line<input id="amMvLine" list="amLines" autocomplete="off" placeholder="(keep)"><datalist id="amLines">${lines.map(l=>`<option value="${esc(l)}">`).join('')}</datalist></label>
<label class="amlab">Process area<input id="amMvArea" list="amAreasL" autocomplete="off" placeholder="(keep)"><datalist id="amAreasL">${((am.d&&am.d.areas&&am.d.areas[am.site])||[]).map(a=>`<option value="${esc(a)}">`).join('')}</datalist></label>
<p class="dbhint">Main machines take their parts with them. A part moved to another site stops being a part.</p>
<div class="amsrow"><button type="button" class="dbbtn" data-am="domove">Move</button><button type="button" class="dbbtn ghost" data-am="pclose">Cancel</button></div></div>`;}
return'';}
function amBar(){const n=Object.keys(am.sel).length;if(!n)return'';
if(am.f==='bin')return`<div class="ambar" id="amBar"><span>${n} ticked</span><button type="button" data-am="restore">↩︎ Restore</button><button type="button" data-am="clear">✕</button></div>`;
return`<div class="ambar" id="amBar"><span>${n} ticked</span>${n>1?'<button type="button" data-am="join">⧉ Join into one</button>':''}<button type="button" data-am="put">↳ Put under…</button><button type="button" data-am="main">⇧ Make main</button><button type="button" data-am="move">⇄ Move…</button><button type="button" data-am="bin">🗑 Bin</button><button type="button" data-am="clear" aria-label="Untick all">✕</button></div>`;}
function amPaint(){const top=dbStack[dbStack.length-1]||[];if(mode!=='kbpeek'||top[0]!=='amgr')return;const el=dbRoot();if(!el)return;el.dataset.scr='amgr';
if(am.reload){am.reload=false;amLoad(true);}
const d=am.d,sites=(d&&d.sites)||[],nb=amMs().filter(m=>m.binned).length;
const lines=[...new Set(amSiteMs().map(m=>String(m.line||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
const F=[['all','All'],['main','Main machines'],['part','Parts'],['nom','No M-number'],['noname','No proper name'],['bin','🗑 Bin'+(nb?' ('+nb+')':'')]];
const flat=am.q||am.f!=='all';
const keepQ=document.activeElement&&document.activeElement.id==='amQ';const pos=keepQ?document.activeElement.selectionStart:0;
el.innerHTML=`<div class="dbtop"><button type="button" class="dbback" data-db="back">‹ Back</button><b>Asset manager</b></div>
<div class="dbhead"><div class="co">Admin only · organise the asset list</div><h1>${esc(am.f==='bin'?'Bin':(am.site||'Asset manager'))}</h1></div>
${am.err?`<div class="dbalert"><b>${esc(am.err)}</b></div>`:''}${am.busy?'<p class="dbmuted" id="amBusy">Loading…</p>':''}
${d?`<div class="amf">${am.f==='bin'?'':`<select id="amSite" aria-label="Site">${sites.map(s=>`<option${s===am.site?' selected':''}>${esc(s)}</option>`).join('')}</select>
<select id="amLine" aria-label="Line"><option value="">All lines</option>${lines.map(l=>`<option${l===am.line?' selected':''}>${esc(l)}</option>`).join('')}</select>`}</div>
<div class="amchips">${F.map(f=>`<button type="button" data-am="f" data-k="${f[0]}" class="${am.f===f[0]?'on':''}">${esc(f[1])}</button>`).join('')}</div>
<div class="dbsearch"><input type="search" id="amQ" placeholder="Search name, M-number, equipment no.…" value="${esc(am.q)}" autocomplete="off" autocorrect="off" enterkeyhint="search"></div>
<p class="dbhint">${am.f==='bin'?'Binned assets are hidden from reports and the nightly check. Their history is kept – Restore puts them back where they were.':'Tick to act on several. Hold ⠿ and drag to reorder, drop in the middle of a main machine to put it under it, or onto a line name to move it there. ↑↓ also reorder. Tap a name to edit everything (photo, description, codes).'}</p>
<div id="amList">${flat?amFlat():amTree()}</div>`:''}
${amPanel()}${amBar()}`;
if(keepQ){const q=$('amQ');if(q){q.focus();try{q.setSelectionRange(pos,pos);}catch(e){}}}
document.body.classList.toggle('amsel',!!Object.keys(am.sel).length);}
async function amDo(op,ids,arg,ok){if(am.busy)return;if(!netOnline()){toast('No signal – try again with signal');return;}
am.busy=true;amPaint();
try{const r=await gs('amBulk',op,ids,arg||{},dbBy()||'Admin',adminTok());amSet(r);am.sel={};am.panel='';am.join='';
const er=(r&&r.errors)||[];toast(er.length?(ok+' – '+er.length+' not done: '+er[0]).slice(0,180):ok);}
catch(e){toast(amErr(e));}
am.busy=false;amPaint();}
function amOrder(list,moved,extra){const items=list.map((m,i)=>({id:m.id,sort:(i+1)*10}));items.forEach(it=>{const m=amBy()[it.id];if(m)m.sort=it.sort;});
amDo('order',[],Object.assign({items:items,moved:moved},extra||{}),'Order saved');}
function amUpDn(id,dir){const m=amBy()[id];if(!m)return;const s=amSibs(m);const i=s.findIndex(x=>x.id===id);const j=i+dir;if(i<0||j<0||j>=s.length)return;s.splice(i,1);s.splice(j,0,m);amOrder(s,id);}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-am],#admAmgr,[data-db="amgr"],[data-db="open"]');if(!b)return;
if(b.id==='admAmgr'){e.preventDefault();dbStack=[['home']];setMode('kbpeek');amGo();return;}
const top=dbStack[dbStack.length-1]||[];
if(b.dataset.db==='amgr'){amGo();return;}
if(top[0]!=='amgr')return;
if(b.dataset.db==='open'){am.reload=true;return;}
const a=b.dataset.am,id=b.dataset.id;
if(a==='sel'){if(b.tagName==='BUTTON'||b.checked!==!!am.sel[id]){if(am.sel[id])delete am.sel[id];else am.sel[id]=1;}am.panel=am.panel&&Object.keys(am.sel).length?am.panel:'';amPaint();}
else if(a==='clear'){am.sel={};am.panel='';amPaint();}
else if(a==='f'){am.f=am.f===b.dataset.k&&b.dataset.k!=='all'?'all':b.dataset.k;am.sel={};am.panel='';amPaint();}
else if(a==='shut'){const k=b.dataset.k;am.shut[k]=!am.shut[k];amPaint();}
else if(a==='up'||a==='dn')amUpDn(id,a==='up'?-1:1);
else if(a==='pclose'){am.panel='';amPaint();}
else if(a==='join'||a==='put'||a==='move'){am.panel=a;am.pq='';amPaint();const s=$('amSheet');if(s)s.scrollIntoView({block:'nearest'});}
else if(a==='jpick'){am.join=id;amPaint();}
else if(a==='dojoin'){const by=amBy();const ids=Object.keys(am.sel);const keep=by[am.join];if(!keep)return;
if(ids.some(k=>by[k]&&by[k].site!==keep.site)){toast('They must all be on the same site to join');return;}
if(!await ask('Join '+(ids.length-1)+' asset'+(ids.length>2?'s':'')+' into “'+(keep.name||'this one')+'”? Their history moves onto it. This is hard to undo.','Join','Cancel'))return;
amDo('join',ids,{intoId:keep.id},'Joined into '+(keep.name||'one asset'));}
else if(a==='doput'){const p=amBy()[id];amDo('parent',Object.keys(am.sel),{parentId:id},'Put under '+(p&&p.name||'the main machine'));}
else if(a==='main'){amDo('unlink',Object.keys(am.sel),{},'Now main machines');}
else if(a==='domove'){const site=($('amMvSite2').value.trim()||$('amMvSite').value).trim(),line=$('amMvLine').value.trim(),area=$('amMvArea').value.trim();
if(!site&&!line&&!area){toast('Fill in a site, line or area');return;}const arg={};if(site)arg.site=site;if(line)arg.line=line;if(area)arg.area=area;
amDo('move',Object.keys(am.sel),arg,'Moved');if(site&&am.d&&am.d.sites.indexOf(site)<0)am.site=site;}
else if(a==='bin'){const n=Object.keys(am.sel).length;if(!await ask('Put '+n+' asset'+(n>1?'s':'')+' in the bin? They are hidden, not deleted – you can restore them from the Bin.','Bin','Cancel'))return;amDo('bin',Object.keys(am.sel),{},'In the bin – restore from 🗑 Bin');}
else if(a==='restore')amDo('restore',Object.keys(am.sel),{},'Restored');
else if(a==='restore1')amDo('restore',[id],{},'Restored');});
document.addEventListener('input',e=>{const t=e.target;if(!t||(dbStack[dbStack.length-1]||[])[0]!=='amgr')return;
if(t.id==='amQ'){am.q=t.value;clearTimeout(amPaint.t);amPaint.t=setTimeout(()=>{const l=$('amList');if(l)l.innerHTML=(am.q||am.f!=='all')?amFlat():amTree();},150);}
else if(t.id==='amPQ'){am.pq=t.value;clearTimeout(amPaint.p);amPaint.p=setTimeout(()=>{const s=$('amSheet');if(!s)return;const box=document.createElement('div');box.innerHTML=amPanel();const nl=box.querySelector('.amplist'),ol=s.querySelector('.amplist');if(nl&&ol)ol.replaceWith(nl);},150);}});
document.addEventListener('change',e=>{const t=e.target;if(!t||(dbStack[dbStack.length-1]||[])[0]!=='amgr')return;
if(t.id==='amSite'){am.site=t.value;am.line='';am.sel={};am.panel='';amPaint();}else if(t.id==='amLine'){am.line=t.value;amPaint();}});
(function(){let D=null;
function clr(){document.querySelectorAll('.am-before,.am-after,.am-into,.am-lineover').forEach(x=>x.classList.remove('am-before','am-after','am-into','am-lineover'));}
function target(x,y){const el=document.elementFromPoint(x,y);if(!el)return null;const ln=el.closest('[data-amline]');if(ln)return{kind:'line',el:ln,line:ln.dataset.amline};
const r=el.closest('[data-amrow]');if(!r||r.dataset.amrow===D.id)return null;const by=amBy();const t=by[r.dataset.amrow];if(!t)return null;
const rc=r.getBoundingClientRect();const rel=(y-rc.top)/Math.max(1,rc.height);const canInto=amIsMain(t,by)&&!amKids(D.id,amSiteMs()).length;
return{kind:canInto&&rel>0.3&&rel<0.7?'into':(rel<0.5?'before':'after'),el:r,t:t};}
function end(drop){if(!D)return;clearTimeout(D.timer);const d=D;D=null;document.body.classList.remove('amdragging');if(d.ghost)d.ghost.remove();if(d.row)d.row.classList.remove('drag');clr();
if(!drop||!d.on||!d.tg)return;const by=amBy(),m=by[d.id],tg=d.tg;if(!m)return;
if(tg.kind==='into'){amDo('parent',[d.id],{parentId:tg.t.id},'Put under '+(tg.t.name||'the main machine'));return;}
if(tg.kind==='line'){const list=amSiteMs().filter(x=>amIsMain(x,by)&&String(x.line||'')===tg.line&&x.id!==d.id).sort(amCmp);list.push(m);amOrder(list,d.id,{parentId:'',line:tg.line});return;}
const t=tg.t;const main=amIsMain(t,by);const list=(main?amSiteMs().filter(x=>amIsMain(x,by)&&String(x.line||'')===String(t.line||'')):amKids(t.parentId,amSiteMs())).filter(x=>x.id!==d.id).sort(amCmp);
let i=list.findIndex(x=>x.id===t.id);if(tg.kind==='after')i++;list.splice(i,0,m);amOrder(list,d.id,main?{parentId:'',line:String(t.line||'')}:{parentId:t.parentId});}
document.addEventListener('pointerdown',e=>{const h=e.target.closest&&e.target.closest('[data-amh]');if(!h||(dbStack[dbStack.length-1]||[])[0]!=='amgr'||am.busy)return;e.preventDefault();
D={id:h.dataset.amh,x:e.clientX,y:e.clientY,on:false,row:h.closest('[data-amrow]'),pid:e.pointerId,h:h};try{h.setPointerCapture(e.pointerId);}catch(x){}
D.timer=setTimeout(()=>{if(!D)return;D.on=true;document.body.classList.add('amdragging');D.row.classList.add('drag');const g=D.row.cloneNode(true);g.className='amghost';g.style.width=D.row.offsetWidth+'px';g.style.top=(D.y-20)+'px';document.body.appendChild(g);D.ghost=g;try{navigator.vibrate&&navigator.vibrate(15);}catch(x){}},220);});
document.addEventListener('pointermove',e=>{if(!D||e.pointerId!==D.pid)return;if(!D.on){if(Math.abs(e.clientY-D.y)+Math.abs(e.clientX-D.x)>10)end(false);return;}
e.preventDefault();D.ghost.style.top=(e.clientY-20)+'px';clr();D.tg=target(e.clientX,e.clientY);if(D.tg)D.tg.el.classList.add(D.tg.kind==='line'?'am-lineover':'am-'+D.tg.kind);
if(e.clientY<60)window.scrollBy(0,-12);else if(e.clientY>innerHeight-120)window.scrollBy(0,12);},{passive:false});
document.addEventListener('pointerup',e=>{if(D&&e.pointerId===D.pid)end(true);});
document.addEventListener('pointercancel',e=>{if(D&&e.pointerId===D.pid)end(false);});
document.addEventListener('touchmove',e=>{if(D&&D.on)e.preventDefault();},{passive:false});})();
let dk={d:null,site:'',line:'',f:'all',q:'',tick:{},active:'',target:'',anchor:'',shut:{},q2:[],run:false,undo:[],cur:null,vis:[],drag:null,ed:null,det:{},err:'',savedAt:0,modal:'',focusAdd:false,open:false};
const dkE=id=>document.getElementById(id);
function isDeskUrl(){try{const q=new URLSearchParams(location.search);if(q.has('desk'))return true;return/(^|[#&/?])desk(&|$)/.test((location.hash||'').replace(/^#/,''));}catch(e){return false;}}
const dkMs=()=>(dk.d&&dk.d.machines)||[];
const dkBy=()=>{const o={};dkMs().forEach(m=>o[m.id]=m);return o;};
const dkLive=()=>dkMs().filter(m=>!m.binned);
const dkSite=()=>dkLive().filter(m=>m.site===dk.site);
const dkKids=(id,list)=>list.filter(m=>m.parentId===id).sort(amCmp);
const dkTickIds=()=>Object.keys(dk.tick).filter(k=>dk.tick[k]);
const dkNm=m=>m?(m.name||'(no name)'):'';
async function deskOpen(){
if(!adminTok()){toast('Admin only');return;}
let el=dkE('deskApp');if(!el){el=document.createElement('div');el.id='deskApp';document.body.appendChild(el);dkBuild(el);}
el.hidden=false;dk.open=true;document.body.classList.add('dkon');await dkReload();}
function deskClose(){const el=dkE('deskApp');if(el)el.hidden=true;dk.open=false;document.body.classList.remove('dkon');
try{const u=new URL(location.href);u.searchParams.delete('desk');history.replaceState(null,'',u.pathname+u.search+u.hash);}catch(e){}}
function dkBuild(el){el.innerHTML=`<header class="dkbar"><b class="dklogo">MAYDAY</b><span class="dktitle">Asset manager</span><span id="dkInd" class="dkind"></span><span class="dksp"></span>
<button type="button" class="dkb pri" data-dk="newbig" title="N">＋ New big asset <kbd>N</kbd></button>
<button type="button" class="dkb" data-dk="sites" title="Rename, merge, add or delete sites">🏭 Sites</button>
<button type="button" class="dkb" data-dk="areas" title="Add, rename, reorder or delete the process areas of this site">🧩 Process areas</button>
<button type="button" class="dkb" data-dk="undo" id="dkUndoB" title="Ctrl+Z">↶ Undo <kbd>Ctrl+Z</kbd></button>
<button type="button" class="dkb" data-dk="reload" title="Reload from the sheet">↻</button>
<button type="button" class="dkb" data-dk="help">⌨ Keys</button>
<button type="button" class="dkb" data-dk="exit">Exit</button></header>
<div id="dkNewForm" class="dknew" hidden><b>New big asset</b>
<input id="dkNN" placeholder="Name, e.g. Fryer" autocomplete="off"><select id="dkNS"></select><input id="dkNL" list="dkLines" placeholder="Line" autocomplete="off"><datalist id="dkLines"></datalist>
<button type="button" class="dkb pri" data-dk="newgo">Create</button><button type="button" class="dkb" data-dk="newx">Cancel</button><small>Enter creates it and selects it – then tick rows and press Enter, or drag them onto it.</small></div>
<div class="dkcols"><aside class="dkleft"><input type="search" id="dkQ" placeholder="Search name, M-number, equipment no.  ( / )" autocomplete="off"><div id="dkFil"></div><div id="dkTree"></div></aside>
<main class="dkmid"><div id="dkAct" class="dkact"></div><div class="dkquick"><label id="dkAddL" for="dkAdd">＋ Add part</label><input id="dkAdd" autocomplete="off" disabled></div><div id="dkMid" class="dkscroll"></div></main><aside class="dkright" id="dkRight"></aside></div>
<footer class="dkfoot">Click = open · Ctrl/Shift-click = tick · Space tick · Enter / U put under big asset · J join · Del bin · F2 or double-click edit · drag rows onto a big asset, between rows or onto a line · Ctrl+Z undo</footer><div id="dkModal" class="dkmodal" hidden></div>`;}
async function dkReload(){dk.err='';dkInd();
if(!HAS_GS||!PIN||!netOnline()){dk.err='Needs signal and the team PIN.';dkPaint();return;}
try{dkSetData(await gs('amList',adminTok()));}catch(e){dk.err=amErr(e);dkPaint();}}
function dkSetData(r){if(!r||!Array.isArray(r.machines))return;dk.d=r;const by=dkBy(),s=r.sites||[];
if(!dk.site||s.indexOf(dk.site)<0)dk.site=s[0]||'';
Object.keys(dk.tick).forEach(k=>{if(!by[k])delete dk.tick[k];});if(dk.active&&!by[dk.active])dk.active='';if(dk.target&&!by[dk.target])dk.target='';
dkPaint();}
function dkInd(){const e=dkE('dkInd');if(!e)return;const n=dk.q2.length;
e.className='dkind'+(dk.err?' bad':n?' busy':'');e.textContent=dk.err?('⚠ '+dk.err):n?('Saving… ('+n+')'):(dk.savedAt?'Saved ✓ '+new Date(dk.savedAt).toTimeString().slice(0,5):'');
const u=dkE('dkUndoB');if(u)u.disabled=!dk.undo.length;}
function dkQueue(fn){dk.q2.push(fn);dkInd();if(!dk.run)dkPump();}
async function dkPump(){dk.run=true;
while(dk.q2.length){const fn=dk.q2[0];let r;
try{r=await fn();dk.q2.shift();dk.err='';if(r&&Array.isArray(r.machines)&&dk.q2.length===0)dkSetData(r);else if(r&&r.errors&&r.errors.length)toast(String(r.errors[0]).slice(0,160));
}
catch(e){dk.q2.length=0;dk.err=amErr(e);toast(dk.err.slice(0,160));try{dkSetData(await gs('amList',adminTok()));}catch(x){}}
dkInd();}
dk.run=false;if(!dk.err)dk.savedAt=Date.now();dkInd();}
async function dkIdle(){while(dk.run||dk.q2.length)await new Promise(r=>setTimeout(r,60));}
function dkSnap(ids){const by=dkBy(),o={};ids.forEach(i=>{const m=by[i];if(!m)return;o[i]=1;dkMs().forEach(k=>{if(k.parentId===i)o[k.id]=1;});});
return Object.keys(o).map(i=>{const m=by[i];return{id:i,parentId:m.parentId||'',site:m.site,line:m.line||'',area:m.area||'',sort:m.sort||0};});}
function dkCanParent(c,p,by){if(!c)return'That asset is not in the database any more';if(!p)return'That big asset is not in the database any more';
if(c.id===p.id)return'An asset cannot be a part of itself';if(p.parentId&&by[p.parentId]&&!by[p.parentId].binned&&by[p.parentId].site===p.site)return'"'+dkNm(p)+'" is itself a part – pick its big asset';
if(dkMs().some(k=>!k.binned&&k.parentId===c.id))return'"'+dkNm(c)+'" has parts of its own – make them main first';if(c.site!==p.site)return'"'+dkNm(c)+'" is on another site';return'';}
function dkApply(op,ids,arg){const by=dkBy(),done=[];const kidsOf=id=>dkMs().filter(k=>!k.binned&&k.parentId===id);
if(op==='parent'){const p=by[arg.parentId];let err='';ids.forEach(i=>{const c=by[i],e=dkCanParent(c,p,by);if(e){err=e;return;}c.parentId=p.id;if(p.line&&c.line!==p.line)c.line=p.line;done.push(i);});if(!done.length&&err)toast(err.slice(0,160));else if(err)toast(err.slice(0,160));}
else if(op==='unlink'){ids.forEach(i=>{const c=by[i];if(c&&c.parentId){c.parentId='';done.push(i);}});}
else if(op==='move'){const mv=(m,w)=>{if(arg.site)m.site=arg.site;if(arg.line!==undefined)m.line=String(arg.line);if(arg.area!==undefined)m.area=String(arg.area);
const p=by[m.parentId];if(p&&p.site!==m.site&&ids.indexOf(p.id)<0)m.parentId='';if(w)kidsOf(m.id).forEach(k=>{if(ids.indexOf(k.id)<0)mv(k,false);});};ids.forEach(i=>{if(by[i]){mv(by[i],true);done.push(i);}});}
else if(op==='bin'){ids.forEach(i=>{const m=by[i];if(!m||m.binned)return;const ks=kidsOf(i);m._bk=ks.map(k=>k.id);m._bp=m.parentId;ks.forEach(k=>k.parentId='');m.binned=true;m.binAt=new Date().toISOString();done.push(i);if(dk.tick[i])delete dk.tick[i];});}
else if(op==='restore'){ids.forEach(i=>{const m=by[i];if(!m||!m.binned)return;m.binned=false;m.binAt='';const p=by[m._bp];if(m._bp&&p&&!p.binned)m.parentId=m._bp;else m.parentId='';
(m._bk||[]).forEach(k=>{const c=by[k];if(c&&!c.binned&&!c.parentId&&!m.parentId)c.parentId=m.id;});done.push(i);if(dk.tick[i])delete dk.tick[i];});}
else if(op==='order'){(arg.items||[]).forEach(it=>{const m=by[it.id];if(m){m.sort=it.sort;done.push(it.id);}});}
return done;}
function dkRun(op,ids,arg,label,noUndo){if(!netOnline()){toast('No signal – try again with signal');return false;}
arg=arg||{};const by=dkBy();ids=(ids||[]).filter(i=>by[i]);
const snapIds=op==='order'?(arg.items||[]).map(x=>x.id):ids;const snap=(op==='bin'||op==='restore')?null:dkSnap(snapIds);
const done=dkApply(op,ids,arg);if(!done.length)return false;
if(!noUndo){const step=op==='bin'?{op:'restore',ids:done}:op==='restore'?{op:'bin',ids:done}:{snap:snap};if(dk.cur)dk.cur.steps.push(step);else{dk.undo.push({label:label||op,steps:[step]});if(dk.undo.length>30)dk.undo.shift();}}
const a=op==='order'?arg:Object.assign({},arg);
dkQueue(()=>gs('amBulk',op,op==='order'?[]:done,a,dkBy2(),adminTok()));
dkPaint();return true;}
const dkBy2=()=>dbBy()||'Admin';
function dkGroup(label,fn){dk.cur={label:label,steps:[]};try{fn();}finally{const c=dk.cur;dk.cur=null;if(c.steps.length){dk.undo.push(c);if(dk.undo.length>30)dk.undo.shift();}dkInd();}}
function dkUndo(){const u=dk.undo.pop();if(!u){toast('Nothing to undo');return;}
const steps=u.steps.slice().reverse();
steps.forEach(s=>{if(s.edit){dkEdit(s.edit,s.field,s.old,true);return;}
if(s.op){dkRun(s.op,s.ids,{},'undo',true);return;}
if(s.snap){const by=dkBy(),sn=s.snap.filter(x=>by[x.id]);const g={};sn.forEach(x=>{(g[x.parentId]=g[x.parentId]||[]).push(x.id);});
Object.keys(g).forEach(p=>{if(p)dkRun('parent',g[p],{parentId:p},'undo',true);else dkRun('unlink',g[p].filter(i=>by[i].parentId),{},'undo',true);});
const m={};sn.forEach(x=>{const k=[x.site,x.line,x.area].join('\u0001');(m[k]=m[k]||{a:{site:x.site,line:x.line,area:x.area},ids:[]}).ids.push(x.id);});
Object.keys(m).forEach(k=>{const b=dkBy();const ch=m[k].ids.filter(i=>b[i]&&(b[i].site!==m[k].a.site||(b[i].line||'')!==m[k].a.line||(b[i].area||'')!==m[k].a.area));if(ch.length)dkRun('move',ch,m[k].a,'undo',true);});
const items=sn.filter(x=>(by[x.id].sort||0)!==x.sort).map(x=>({id:x.id,sort:x.sort}));if(items.length)dkRun('order',[],{items:items},'undo',true);}});
toast('Undone: '+u.label);dkInd();dkPaint();}
function dkEdit(id,f,val,noUndo){const m=dkBy()[id];if(!m)return;val=String(val==null?'':val).trim();
if(f==='name'&&!val){toast('The name can’t be empty');dkPaint();return;}
if(f==='site'||f==='line'||f==='area'){if(String(m[f]||'')===val){return;}if(f==='site'&&!val)return;const old=m[f]||'';dkRun('move',[id],{[f]:val},'Edit '+f,noUndo);return;}
let old;if(f==='desc'){old=dk.det[id]==null?m.desc:dk.det[id];if(old===val)return;dk.det[id]=val;m.desc=val.slice(0,120);}
else{old=String(m[f]||'');if(old===val)return;m[f]=val;}
if(!netOnline()){toast('No signal – your change is only on screen');}
if(!noUndo){const step={edit:id,field:f,old:old};if(dk.cur)dk.cur.steps.push(step);else{dk.undo.push({label:'edit',steps:[step]});}}
const ch=f==='desc'?{details:{Description:val}}:{[f]:val};
dkQueue(()=>gs('kbSaveMachine',id,ch,dkBy2(),adminTok()));dkPaint();}
function dkFromOut(o,parentId){const d=o.details||{};return{id:String(o.id),site:String(o.site||''),line:String(o.line||''),area:String(o.area||''),name:String(o.name||''),tags:String(o.tags||''),equipNo:String(o.equipNo||''),funcLoc:String(o.funcLoc||''),photo:0,desc:String(d.Description||'').slice(0,120),parentId:parentId||String(d.parentId||''),isBig:(o.isBig||d.isBig===true||d.isBig==='true')?1:0,sort:0,binned:false,hist:0};}
async function dkCreateBig(name,site,line){name=String(name||'').trim();if(!name){toast('Give it a name');return;}if(!site){toast('Pick a site');return;}
await dkIdle();dk.err='';dkInd();
try{const r=await gs('kbAddMachine',{site:site,line:String(line||'').trim(),name:name,isBig:true},dkBy2());
let m=r&&r.machine;
if(!m&&r&&r.duplicate){const d=r.duplicate;if(!await ask('“'+d.name+'” already exists'+(d.line?' on '+d.line:'')+'. Use that one?','Use it','Make a new one'))r=await gs('kbAddMachine',{site:site,line:String(line||'').trim(),name:name,force:true,isBig:true},dkBy2()),m=r&&r.machine;else{await dkReload();dkSelect(d.id);return;}}
if(!m)throw new Error('Not created');
const n=dkFromOut(m);dk.d.machines.push(n);if(dk.d.sites.indexOf(n.site)<0){dk.d.sites.push(n.site);dk.d.sites.sort();}
dk.site=n.site;if(dk.line&&dk.line!==n.line)dk.line='';dk.f='all';dk.q='';const q=dkE('dkQ');if(q)q.value='';
dk.undo.push({label:'new asset',steps:[{op:'bin',ids:[n.id]}]});dk.savedAt=Date.now();
dkNewClose();dkSelect(n.id,true);dk.focusAdd=true;dkPaint();toast('Created “'+n.name+'” – now tick rows and press Enter, or drag them onto it');}
catch(e){dk.err=amErr(e);dkInd();toast(dk.err.slice(0,160));}}
async function dkAddPart(parentId,text){text=String(text||'').trim();if(!text)return;const mm=text.match(/\bM\s?\d{3,}\b/i);const tags=mm?mm[0].replace(/\s/g,'').toUpperCase():'';const name=text.replace(mm?mm[0]:'','').replace(/[-–,]\s*$/,'').trim()||text;
await dkIdle();
try{let o={name:name,tags:tags};let r=await gs('kbAddPart',parentId,o,dkBy2());
if(r&&r.duplicate){const d=r.duplicate;if(!await ask('“'+d.name+'” is already in the list'+(d.line?' ('+d.line+')':'')+'. Add another one anyway?','Add anyway','Cancel'))return;o.force=true;r=await gs('kbAddPart',parentId,o,dkBy2());}
const m=r&&r.machine;if(!m)throw new Error('Not added');const p=dkBy()[parentId];
const n=dkFromOut(m,parentId);if(p&&p.line)n.line=p.line;dk.d.machines.push(n);dk.undo.push({label:'new part',steps:[{op:'bin',ids:[n.id]}]});dk.savedAt=Date.now();dk.focusAdd=true;dkPaint();}
catch(e){dk.err=amErr(e);dkInd();toast(dk.err.slice(0,160));}}
function dkMark(){const box=dkE('dkMid');if(!box)return;const by=dkBy();
box.querySelectorAll('tr.dkr').forEach(r=>{const id=r.dataset.id;r.classList.toggle('tick',!!dk.tick[id]);r.classList.toggle('act',dk.active===id);r.classList.toggle('tgt',dk.target===id);const c=r.querySelector('input[data-dk="tk"]');if(c)c.checked=!!dk.tick[id];});}
function dkQuick(){const q=dkE('dkAdd'),t=dkBy()[dk.target],l=dkE('dkAddL');if(!q)return;q.dataset.parent=t?t.id:'';q.disabled=!t||dk.f==='bin';
q.placeholder=t?'type a new part’s name (add its M-number if you know it) and press Enter':'pick or create a big asset first';if(l)l.innerHTML=t?'＋ Add part to <b>“'+esc(dkNm(t))+'”</b>':'＋ Add part';}
function dkSel(){dkMark();dkQuick();dkPaintRight();dkPaintAct();}
function dkSelect(id,quiet){const m=dkBy()[id];if(!m)return;dk.active=id;
if(m.parentId&&dkBy()[m.parentId]&&!dkBy()[m.parentId].binned)dk.target=m.parentId;else if(!m.binned)dk.target=id;
dkLoadDesc(id);if(!quiet)dkSel();}
function dkLoadDesc(id){if(dk.det[id]!==undefined)return;dk.det[id]=null;
gs('kbMachine',id).then(r=>{const d=(r&&r.machine&&r.machine.details)||{};dk.det[id]=String(d.Description||'');if(dk.active===id&&!dkInRight())dkPaintRight();}).catch(()=>{dk.det[id]=undefined;});}
const dkInRight=()=>{const a=document.activeElement,r=dkE('dkRight');return!!(a&&r&&r.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName));};
function dkRange(a,b){const v=dk.vis,i=v.indexOf(a),j=v.indexOf(b);if(i<0||j<0){dk.tick[b]=1;return;}const[s,e]=i<j?[i,j]:[j,i];for(let k=s;k<=e;k++)dk.tick[v[k]]=1;}
function dkPaint(){if(!dk.open||!dkE('dkMid'))return;dkPaintFil();dkPaintMid();dkPaintRight();dkPaintAct();dkInd();dkPaintNewOpts();}
function dkFlat(){return dk.q||dk.f!=='all';}
function dkMatch(m){const q=dbNorm(dk.q);if(q&&dbNorm([m.name,m.tags,m.equipNo,m.funcLoc,m.area,m.line,m.desc].join(' ')).indexOf(q)<0)return false;
if(dk.line&&String(m.line||'')!==dk.line)return false;if(dk.area&&dkAreaKey(m)!==dk.area)return false;const by=dkBy(),f=dk.f;
return f==='main'?amIsMain(m,by):f==='part'?!amIsMain(m,by):f==='nom'?amNoM(m):f==='noname'?amNoName(m):true;}
function dkPaintFil(){const live=dkLive(),nb=dkMs().filter(m=>m.binned).length,by=dkBy();
const F=[['all','All assets'],['main','Big assets (main)'],['part','Parts'],['nom','No M-number'],['noname','No proper name'],['bin','🗑 Bin'+(nb?' ('+nb+')':'')]];
dkE('dkFil').innerHTML=F.map(f=>`<button type="button" data-dk="f" data-k="${f[0]}" class="${dk.f===f[0]?'on':''}">${esc(f[1])}</button>`).join('');
const sites=(dk.d&&dk.d.sites)||[];
const cl=(dk.d&&dk.d.clients)||{};let lastC=null;
dkE('dkTree').innerHTML=dkSitesByClient(sites).map(s=>{const ms=live.filter(m=>m.site===s);const on=s===dk.site&&dk.f!=='bin';const c=s==='Unsorted'?'':(cl[s]||'Other');const ch=c!==lastC&&s!=='Unsorted'?`<div class="dkcli">${esc(c)}</div>`:'';lastC=c;
let h=`<button type="button" class="dksite${on&&!dk.line?' on':''}" data-dk="site" data-site="${esc(s)}" data-drop="site">▾ ${esc(s)} <span>${ms.length}</span></button>`;
if(on){const L={};ms.forEach(m=>{const l=String(m.line||'');L[l]=(L[l]||0)+1;});
h+=Object.keys(L).sort((a,b)=>!a?1:!b?-1:a.localeCompare(b,undefined,{numeric:true})).map(l=>`<button type="button" class="dkline${dk.line===l&&dk.line!==''?' on':''}" data-dk="line" data-line="${esc(l)}" data-drop="line">${esc(l||'No line given')} <span>${L[l]}</span></button>`+(dk.line===l&&l!==''?dkAreaBtns(ms.filter(m=>String(m.line||'')===l),l):'')).join('');}
return ch+h;}).join('')||'<p class="dkmuted">No sites yet.</p>';}
function dkRowHtml(m,kind,nk){const on=!!dk.tick[m.id],by=dkBy();const p=m.parentId&&by[m.parentId]&&!by[m.parentId].binned?by[m.parentId]:null;
const cell=(f,v)=>`<td class="c-${f}" data-f="${f}">${esc(v||'')}</td>`;
const tg=kind==='main'&&nk?`<button type="button" class="dktg" data-dk="shut" data-id="${esc(m.id)}">${dk.shut[m.id]?'▸':'▾'}</button>`:'<span class="dktg0"></span>';
const nm=`<td class="c-name" data-f="name">${kind==='main'?tg:kind==='kid'?'<span class="dkel">↳</span>':''}<span class="nm">${esc(dkNm(m))}</span>${kind==='flat'&&p?`<small class="dkpo"> ↳ ${esc(dkNm(p))}</small>`:''}</td>`;
return`<tr class="dkr ${kind}${on?' tick':''}${dk.active===m.id?' act':''}${dk.target===m.id?' tgt':''}" data-id="${esc(m.id)}" data-kind="${kind}" draggable="${dk.f==='bin'?'false':'true'}">
<td class="c-ck"><input type="checkbox" data-dk="tk" ${on?'checked':''} tabindex="-1" aria-label="Tick"></td><td class="c-gp">${dk.f==='bin'?'':'⠿'}</td>${nm}${cell('tags',m.tags)}${cell('line',m.line)}${cell('area',m.area)}${cell('equipNo',m.equipNo)}<td class="c-n">${nk||''}</td><td class="c-n">${m.hist||''}</td></tr>`;}
function dkPaintMid(){const box=dkE('dkMid'),st=box.scrollTop,by=dkBy();const head=`<thead><tr><th class="c-ck"></th><th class="c-gp"></th><th>Name</th><th>M-number</th><th>Line</th><th>Area</th><th>Equipment no.</th><th class="c-n">Parts</th><th class="c-n">Logs</th></tr></thead>`;
let rows=[],vis=[];
if(dk.err&&!dk.d){box.innerHTML=`<p class="dkmuted dkbig">${esc(dk.err)}</p>`;return;}
if(!dk.d){box.innerHTML='<p class="dkmuted dkbig">Loading…</p>';return;}
if(dk.f==='bin'){const L=dkMs().filter(m=>m.binned).filter(m=>{const q=dbNorm(dk.q);return!q||dbNorm([m.name,m.tags,m.line,m.site].join(' ')).indexOf(q)>=0;}).sort((a,b)=>String(b.binAt).localeCompare(String(a.binAt)));
L.forEach(m=>{vis.push(m.id);rows.push(dkRowHtml(m,'flat',0).replace('</tr>',`<td class="c-rs"><button type="button" class="dkb sm" data-dk="restore1" data-id="${esc(m.id)}">Restore</button></td></tr>`));});
if(!L.length)rows.push('<tr><td colspan="9" class="dkmuted dkbig">The bin is empty.</td></tr>');}
else if(dkFlat()){const L=dkSite().filter(dkMatch).sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||amCmp(a,b));
L.forEach(m=>{vis.push(m.id);rows.push(dkRowHtml(m,'flat',dkKids(m.id,dkSite()).length));});if(!L.length)rows.push('<tr><td colspan="9" class="dkmuted dkbig">Nothing matches.</td></tr>');}
else{const list=dkSite(),mains=list.filter(m=>amIsMain(m,by)),Ls={};mains.forEach(m=>{const l=String(m.line||'');(Ls[l]=Ls[l]||[]).push(m);});
const keys=Object.keys(Ls).filter(l=>!dk.line||l===dk.line).sort((a,b)=>!a?1:!b?-1:a.localeCompare(b,undefined,{numeric:true}));
keys.forEach(l=>{const ms=Ls[l].sort(amCmp);const n=ms.reduce((t,m)=>t+1+dkKids(m.id,list).length,0);
rows.push(`<tr class="dklh" data-line="${esc(l)}" data-drop="line"><td colspan="9">${esc(l||'No line given')} <span>${n}</span></td></tr>`);
const AL=dkAreas(),G={};ms.forEach(m=>{const a=dkAreaKey(m,AL);(G[a]=G[a]||[]).push(m);});
AL.filter(a=>G[a]).concat(G[DK_UNA]?[DK_UNA]:[]).filter(a=>!dk.area||a===dk.area).forEach(a=>{const gm=G[a];const na=gm.reduce((t,m)=>t+1+dkKids(m.id,list).length,0);
rows.push(`<tr class="dkah" data-line="${esc(l)}" data-area="${esc(a===DK_UNA?'':a)}" data-drop="area"><td colspan="9">${a===DK_UNA?'<i>Unassigned area</i>':esc(a)} <span>${na}</span></td></tr>`);
gm.forEach(m=>{const ks=dkKids(m.id,list);vis.push(m.id);rows.push(dkRowHtml(m,'main',ks.length));
if(!dk.shut[m.id])ks.forEach(k=>{vis.push(k.id);rows.push(dkRowHtml(k,'kid',0));});
});});});
if(!keys.length)rows.push('<tr><td colspan="9" class="dkmuted dkbig">No assets here yet – press <b>N</b> to make a big asset.</td></tr>');}
dk.vis=vis;box.innerHTML=`<table class="dkt">${head}<tbody>${rows.join('')}</tbody></table>`;box.scrollTop=st;
dkQuick();if(dk.focusAdd){dk.focusAdd=false;const a=dkE('dkAdd');if(a&&!a.disabled)a.focus();}}
function dkPaintAct(){const n=dkTickIds().length,t=dkBy()[dk.target],bin=dk.f==='bin';const ok=n>0;
dkE('dkAct').innerHTML=`<span class="dkn">${n?n+' ticked':'Nothing ticked'}</span>`+(bin?`<button type="button" class="dkb" data-dk="restore" ${ok?'':'disabled'}>↩︎ Restore</button>`
:`<button type="button" class="dkb pri" data-dk="putt" ${ok&&t&&!dk.tick[t.id]?'':'disabled'} title="Enter">↳ Put under ${t?'“'+esc(dkNm(t))+'”':'…'} <kbd>Enter</kbd></button>
<button type="button" class="dkb" data-dk="putp" ${ok?'':'disabled'} title="Shift+U">Put under…</button>
<button type="button" class="dkb" data-dk="join" ${n>1?'':'disabled'} title="J">⧉ Join <kbd>J</kbd></button>
<button type="button" class="dkb" data-dk="main" ${ok?'':'disabled'}>⇧ Make main</button>
<button type="button" class="dkb" data-dk="bin" ${ok||dk.active?'':'disabled'} title="Del">🗑 Bin <kbd>Del</kbd></button>`)
+`<button type="button" class="dkb" data-dk="tickall" title="Ctrl+A">Tick all shown</button><button type="button" class="dkb" data-dk="clear" ${ok?'':'disabled'}>Clear ticks</button>`;}
function dkSiteOpts(sel,noUns){return((dk.d&&dk.d.sites)||[]).filter(s=>!(noUns&&s==='Unsorted')).map(s=>`<option${s===sel?' selected':''}>${esc(s)}</option>`).join('');}
function dkPaintNewOpts(){const s=dkE('dkNS');if(s&&!dkE('dkNewForm').hidden===false){s.innerHTML=dkSiteOpts(s.value||dk.site,true);}
const dl=dkE('dkLines');if(dl)dl.innerHTML=[...new Set(dkLive().filter(m=>m.site===(s&&s.value||dk.site)&&m.line).map(m=>m.line))].sort().map(l=>`<option value="${esc(l)}">`).join('');}
function dkPaintRight(){const box=dkE('dkRight');if(!box)return;if(dkInRight())return;const by=dkBy(),m=by[dk.active];
if(!m){box.innerHTML='<div class="dkempty"><b>Nothing selected</b><p>Click an asset to edit it here.</p><p>Press <b>N</b> to make a new big asset, then tick rows and press <b>Enter</b> to put them under it.</p></div>';return;}
const kids=dkKids(m.id,dkLive()),p=m.parentId&&by[m.parentId]&&!by[m.parentId].binned?by[m.parentId]:null;
const mains=dkLive().filter(x=>x.site===m.site&&amIsMain(x,by)&&x.id!==m.id).sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||amCmp(a,b));
const lines=[...new Set(dkLive().filter(x=>x.site===m.site&&x.line).map(x=>x.line))].sort();
const inp=(f,l,v,x)=>`<label>${l}<input data-rf="${f}" value="${esc(v||'')}" autocomplete="off" ${x||''}></label>`;
const desc=dk.det[m.id];
const roll=p?[]:dkMotorRoll(kids);
box.innerHTML=`<div class="dkrh"><span class="dkbadge ${p?'part':'main'}">${p?'Part':(!p&&(m.isBig||kids.length))?'Big asset':'Asset'}</span><h2>${esc(dkNm(m))}</h2><small>${esc([m.site,m.line,m.area].filter(Boolean).filter((x,i,a)=>a.findIndex(y=>String(y).trim().toLowerCase()===String(x).trim().toLowerCase())===i).join(' · '))}${m.hist?' · '+m.hist+' log entries':''}</small>${m.binned?'<div class="dkwarn">In the bin – hidden from reports and the nightly check. History is kept.</div>':''}</div>
<div class="dkfields">${p?`${inp('name','Name',m.name)}${inp('tags','M-number',m.tags)}
<label>Site<select data-rf="site">${dkSiteOpts(m.site)}</select></label>
<label>Line<input data-rf="line" list="dkRL" value="${esc(m.line)}" autocomplete="off"><datalist id="dkRL">${lines.map(l=>`<option value="${esc(l)}">`).join('')}</datalist></label>
${inp('area','Area',m.area)}${inp('equipNo','SAP equipment no.',m.equipNo)}${inp('funcLoc','Functional location',m.funcLoc)}
`:(!p&&(m.isBig||kids.length)?dkBigFields(m,kids,lines):`${inp('name','Name',m.name)}${inp('tags','M-number',m.tags)}
<label>Site<select data-rf="site">${dkSiteOpts(m.site)}</select></label>
<label>Line<input data-rf="line" list="dkRL" value="${esc(m.line)}" autocomplete="off"><datalist id="dkRL">${lines.map(l=>`<option value="${esc(l)}">`).join('')}</datalist></label>
${inp('area','Area',m.area)}${inp('equipNo','SAP equipment no.',m.equipNo)}${inp('funcLoc','Functional location',m.funcLoc)}
`)}
<label class="wide">Description<textarea data-rf="desc" rows="3" ${desc==null?'disabled placeholder="Loading…"':''}>${esc(desc==null?'':desc)}</textarea></label>
${!p&&(m.isBig||kids.length)?'<div class="wide dkmotors"><span class="dklbl">Motor numbers in this group</span>${roll.length?`<div class="dkmlist">${roll.map(x=>`<span class="dkm">${esc(x)}</span>`).join(\'\')}</div>`:`<p class="dkmuted">${kids.length?\'The parts have no M-numbers yet.\':\'No parts yet\'}</p>`}</div>\n<label class="wide dkother">Other numbers <small>(numbers saved on this big asset itself – kept as they are)</small><input data-rf="tags" value="${esc(m.tags||\'\')}" autocomplete="off"></label>\n<details class="wide dksap"><summary>Group / SAP numbers (optional)</summary><label>Functional location<input data-rf="funcLoc" value="${esc(m.funcLoc||\'\')}" autocomplete="off"></label><label>SAP equipment no.<input data-rf="equipNo" value="${esc(m.equipNo||\'\')}" autocomplete="off"></label></details>':''}
<label class="wide">Part of<select data-rf="parent" ${kids.length?'disabled title="It has parts of its own"':''}><option value="">— none (it is a big asset) —</option>${mains.map(x=>`<option value="${esc(x.id)}"${x.id===m.parentId?' selected':''}>${esc(dkNm(x)+(x.line?' – '+x.line:''))}</option>`).join('')}</select></label>${!p?`<label class="wide dkbigck"><input type="checkbox" data-dkbig="${esc(m.id)}" ${m.isBig?'checked':''}> Big asset / group <small>(several smaller assets working together – shows the group card)</small></label>`:''}</div>
${!p&&!m.binned?`<div class="dkparts"><h3>Parts of this asset (${kids.length})</h3>${kids.map((k,i)=>`<div class="dkpr"><button type="button" class="dkl" data-dk="open" data-id="${esc(k.id)}">${esc(dkNm(k))}<small class="dkpm">${esc(k.tags||'no M-number')}</small></button><span><button type="button" class="dkb sm" data-dk="kup" data-id="${esc(k.id)}" ${i?'':'disabled'}>↑</button><button type="button" class="dkb sm" data-dk="kdn" data-id="${esc(k.id)}" ${i<kids.length-1?'':'disabled'}>↓</button><button type="button" class="dkb sm" data-dk="kunlink" data-id="${esc(k.id)}" title="Make it a big asset again">✕</button></span></div>`).join('')||'<p class="dkmuted">No parts yet. Drag rows onto it, or type below.</p>'}
<input data-rf="addpart" data-parent="${esc(m.id)}" class="dkaddp" placeholder="＋ new part name, Enter" autocomplete="off"></div>`:''}
<div class="dkrbtns">${m.binned?`<button type="button" class="dkb pri" data-dk="restore1" data-id="${esc(m.id)}">↩︎ Restore</button>`:`<button type="button" class="dkb" data-dk="joinme">⧉ Join with other ticked…</button><button type="button" class="dkb" data-dk="bin1" data-id="${esc(m.id)}">🗑 Bin</button>`}</div>`;}
function dkNewOpen(){const f=dkE('dkNewForm');f.hidden=false;dkE('dkNS').innerHTML=dkSiteOpts(dk.site==='Unsorted'?'':dk.site,true);dkE('dkNL').value=dk.line||'';dkE('dkNN').value='';dkPaintNewOpts();dkE('dkNN').focus();}
function dkNewClose(){const f=dkE('dkNewForm');if(f)f.hidden=true;}
function dkModal(html,kind){const m=dkE('dkModal');dk.modal=kind;m.innerHTML=`<div class="dkdlg">${html}</div>`;m.hidden=false;const i=m.querySelector('input,button.dkb.pri');if(i)i.focus();}
function dkModalX(){const m=dkE('dkModal');if(m)m.hidden=true;dk.modal='';}
function dkPicker(q){const ids=dkTickIds(),by=dkBy();const nq=dbNorm(q||'');
const first=by[ids[0]]||by[dk.active]||{};const site=first.site||dk.site;
const L=dkLive().filter(m=>m.site===site&&amIsMain(m,by)&&!dk.tick[m.id]&&(!nq||dbNorm([m.name,m.tags,m.line].join(' ')).indexOf(nq)>=0)).sort((a,b)=>String(a.line||'').localeCompare(String(b.line||''),undefined,{numeric:true})||amCmp(a,b)).slice(0,60);
dk.pick={list:L.map(m=>m.id),i:0};
return`<b>Put ${ids.length} under which big asset?</b><input id="dkPQ" placeholder="Type to search…" value="${esc(q||'')}" autocomplete="off"><div class="dkplist" id="dkPL">${L.map((m,i)=>`<button type="button" class="dkpi${i?'':' on'}" data-dk="pickgo" data-id="${esc(m.id)}">${esc(dkNm(m))}<small>${esc([m.line,m.tags].filter(Boolean).join(' · '))}</small></button>`).join('')||'<p class="dkmuted">No big assets found on this site.</p>'}</div><div class="dkdb"><small>↑↓ choose · Enter put under · Esc cancel</small><button type="button" class="dkb" data-dk="modalx">Cancel</button></div>`;}
function dkPickOpen(){if(!dkTickIds().length){toast('Tick some rows first');return;}dkModal(dkPicker(''),'pick');}
function dkPutUnder(pid,ids){ids=(ids||dkTickIds()).filter(i=>i!==pid);if(!ids.length)return;const p=dkBy()[pid];
dkGroup('put under '+dkNm(p),()=>{dkRun('parent',ids,{parentId:pid},'put under');});dk.tick={};dk.target=pid;dk.focusAdd=true;dkPaint();toast('Put under “'+dkNm(p)+'”');}
function dkJoinOpen(ids){ids=ids||dkTickIds();const by=dkBy();ids=ids.filter(i=>by[i]&&!by[i].binned);if(ids.length<2){toast('Tick two or more to join');return;}
if(ids.some(i=>by[i].site!==by[ids[0]].site)){toast('They must all be on the same site to join');return;}
const best=ids.slice().sort((a,b)=>((by[b].tags?1e4:0)+(by[b].hist||0))-((by[a].tags?1e4:0)+(by[a].hist||0)))[0];dk.join={ids:ids,keep:best};
dkModal(dkJoinHtml(),'join');}
function dkJoinHtml(){const by=dkBy(),j=dk.join;return`<b>Join ${j.ids.length} into one – which one do you keep?</b><p class="dkmuted">The others’ log, parts, tips and photos move onto the one you keep and their names go under “Also called”. This can’t be undone here.</p>
${j.ids.map(i=>{const m=by[i];return`<button type="button" class="dkpi${j.keep===i?' on':''}" data-dk="jpick" data-id="${esc(i)}">${j.keep===i?'● ':'○ '}${esc(dkNm(m))}<small>${esc([m.line,m.tags,m.hist?m.hist+' log':''].filter(Boolean).join(' · '))}</small></button>`;}).join('')}
<div class="dkdb"><small>↑↓ choose · Enter join · Esc cancel</small><button type="button" class="dkb" data-dk="modalx">Cancel</button><button type="button" class="dkb pri" data-dk="dojoin">Join ${j.ids.length-1} into the one kept</button></div>`;}
async function dkDoJoin(){const j=dk.join;if(!j)return;dkModalX();const by=dkBy();const others=j.ids.filter(i=>i!==j.keep);
others.forEach(i=>{dkMs().forEach(k=>{if(k.parentId===i)k.parentId=j.keep===k.id?'':j.keep;});});
dk.d.machines=dk.d.machines.filter(m=>others.indexOf(m.id)<0);dk.tick={};if(others.indexOf(dk.active)>=0)dk.active=j.keep;
dkQueue(()=>gs('amBulk','join',j.ids,{intoId:j.keep},dkBy2(),adminTok()));dkPaint();toast('Joined into “'+dkNm(by[j.keep])+'”');}
function dkBinNow(ids){const by=dkBy();ids=(ids||[]).filter(i=>by[i]&&!by[i].binned);if(!ids.length)return;
const nk=ids.reduce((t,i)=>t+dkKids(i,dkLive()).length,0);
dkGroup('bin',()=>dkRun('bin',ids,{},'bin'));toast(ids.length+' in the bin'+(nk?' – '+nk+' part(s) became big assets':'')+' · Ctrl+Z undoes');
if(ids.indexOf(dk.active)>=0)dk.active='';dkPaint();}
function dkStep(dir){const v=dk.vis;if(!v.length)return;let i=v.indexOf(dk.active);i=i<0?(dir>0?0:v.length-1):Math.max(0,Math.min(v.length-1,i+dir));return v[i];}
function dkKidMove(id,dir){const m=dkBy()[id];if(!m)return;const s=dkKids(m.parentId,dkLive());const i=s.findIndex(x=>x.id===id),j=i+dir;if(i<0||j<0||j>=s.length)return;s.splice(i,1);s.splice(j,0,m);
dkGroup('reorder',()=>dkRun('order',[],{items:s.map((x,k)=>({id:x.id,sort:(k+1)*10}))},'reorder'));}
function dkPlace(ids,parentId,line,siblings,at){const by=dkBy();
dkGroup('move',()=>{
if(parentId){const need=ids.filter(i=>by[i].parentId!==parentId);if(need.length)dkRun('parent',need,{parentId:parentId});}
else{const kids=ids.filter(i=>by[i].parentId);if(kids.length)dkRun('unlink',kids,{});const ch=ids.filter(i=>String(by[i].line||'')!==String(line));if(ch.length)dkRun('move',ch,{line:line});}
if(siblings){const list=siblings.filter(i=>ids.indexOf(i)<0);list.splice(at<0?list.length:Math.min(at,list.length),0,...ids);dkRun('order',[],{items:list.map((id,k)=>({id,sort:(k+1)*10}))},'reorder');}});}
function dkZone(tr,y){const by=dkBy();const id=tr.dataset.id;if(!id)return null;const t=by[id];if(!t||!dk.drag||dk.drag.indexOf(id)>=0)return null;
const rc=tr.getBoundingClientRect(),rel=(y-rc.top)/Math.max(1,rc.height);
const canInto=tr.dataset.kind==='main'&&!dk.drag.some(i=>dkMs().some(k=>!k.binned&&k.parentId===i));
return canInto&&rel>0.28&&rel<0.72?'into':(rel<0.5?'before':'after');}
function dkClrDrop(){document.querySelectorAll('#deskApp .d-before,#deskApp .d-after,#deskApp .d-into,#deskApp .d-over').forEach(x=>x.classList.remove('d-before','d-after','d-into','d-over'));}
function dkDropExec(e){const by=dkBy();const ids=(dk.drag||[]).filter(i=>by[i]);if(!ids.length){dk.drag=null;return;}try{dkDropExec2(e,by,ids);}finally{dk.drag=null;}}
function dkDropExec2(e,by,ids){
const lh=e.target.closest('[data-drop]');const tr=e.target.closest('tr.dkr');
if(lh&&lh.dataset.drop==='site'){const s=lh.dataset.site;if(s!==dk.site)dkGroup('move',()=>dkRun('move',ids,{site:s},'move site'));toast('Moved to '+s);return;}
if(lh&&lh.dataset.drop==='area'){const l=lh.dataset.line,a=lh.dataset.area===DK_UNA?'':lh.dataset.area;dkGroup('move',()=>{const kids=ids.filter(i=>by[i].parentId&&ids.indexOf(by[i].parentId)<0);if(kids.length)dkRun('unlink',kids,{});dkRun('move',ids,{line:l,area:a},'move area');});toast('Moved to '+(a||'Unassigned area'));dkPaint();return;}
if(lh&&lh.dataset.drop==='line'){const l=lh.dataset.line;dkPlace(ids,'',l,dkSite().filter(m=>amIsMain(m,by)&&String(m.line||'')===l).sort(amCmp).map(m=>m.id),-1);toast('Moved to '+(l||'no line'));return;}
if(!tr)return;const z=dkZone(tr,e.clientY);if(!z)return;const t=by[tr.dataset.id];
if(z==='into'){dkPutUnder(t.id,ids);return;}
const main=amIsMain(t,by);const sib=(main?dkSite().filter(x=>amIsMain(x,by)&&String(x.line||'')===String(t.line||'')):dkKids(t.parentId,dkLive())).sort(amCmp).map(x=>x.id).filter(i=>ids.indexOf(i)<0);
let at=sib.indexOf(t.id);if(z==='after')at++;
dkPlace(ids,main?'':t.parentId,main?String(t.line||''):'',sib,at);dkPaint();}
const DK_COLS=['name','tags','line','area','equipNo'];
function dkCellEdit(id,f){const tr=dkE('dkMid').querySelector('tr[data-id="'+CSS.escape(id)+'"]');if(!tr)return;const td=tr.querySelector('td[data-f="'+f+'"]');if(!td||td.querySelector('input'))return;
const m=dkBy()[id];if(!m)return;const old=String(m[f]||'');const inp=document.createElement('input');inp.className='dkcell';inp.value=old;
if(f==='line'){inp.setAttribute('list','dkLines');dkPaintNewOpts();}
const keep=f==='name'?td.querySelector('.dktg,.dkel'):null;td.textContent='';if(keep)td.appendChild(keep);td.appendChild(inp);dk.ed=inp;inp.focus();inp.select();
let fin=false;const done=(save,next)=>{if(fin)return;fin=true;dk.ed=null;const v=inp.value;dkPaint();if(save&&v.trim()!==old)dkEdit(id,f,v);if(next){const i=DK_COLS.indexOf(f)+next;if(i>=0&&i<DK_COLS.length)dkCellEdit(id,DK_COLS[i]);}};
inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();done(true);const r=dkE('dkMid');if(r)r.focus();}else if(e.key==='Escape'){e.preventDefault();done(false);}else if(e.key==='Tab'){e.preventDefault();done(true,e.shiftKey?-1:1);}});
inp.addEventListener('blur',()=>done(true));}
document.addEventListener('click',async e=>{const root=dkE('deskApp');if(!root||root.hidden||!root.contains(e.target))return;
const b=e.target.closest('[data-dk]');const tr=e.target.closest('tr.dkr');
if(b){const a=b.dataset.dk,id=b.dataset.id;
if(a==='tk'){e.stopPropagation();const rid=tr.dataset.id;if(e.shiftKey&&dk.anchor)dkRange(dk.anchor,rid);else dk.tick[rid]=b.checked?1:0;dk.anchor=rid;dkSel();return;}
if(a==='exit'){deskClose();openAdminSettings();return;}
if(a==='newbig'){dkNewOpen();return;}if(a==='newx'){dkNewClose();return;}
if(a==='newgo'){dkCreateBig(dkE('dkNN').value,dkE('dkNS').value,dkE('dkNL').value);return;}
if(a==='undo'){dkUndo();return;}if(a==='reload'){await dkIdle();dkReload();return;}
if(a==='help'){dkModal('<b>Keyboard</b><table class="dkkeys"><tr><td>↑ ↓</td><td>move through the list</td></tr><tr><td>Shift + ↑ ↓</td><td>tick as you go</td></tr><tr><td>Space</td><td>tick / untick</td></tr><tr><td>Ctrl-click · Shift-click</td><td>tick one · tick a range</td></tr><tr><td>Enter · U</td><td>put ticked rows under the big asset shown in the bar</td></tr><tr><td>Shift+U</td><td>choose a different big asset</td></tr><tr><td>J</td><td>join ticked rows into one</td></tr><tr><td>Del</td><td>bin ticked (or the open row)</td></tr><tr><td>F2 · double-click</td><td>edit a cell (Enter saves, Esc cancels, Tab next cell)</td></tr><tr><td>← →</td><td>fold / unfold a big asset</td></tr><tr><td>N</td><td>new big asset</td></tr><tr><td>/</td><td>search</td></tr><tr><td>Ctrl+Z</td><td>undo (put under, unlink, bin, move, order, edits)</td></tr></table><div class="dkdb"><button type="button" class="dkb pri" data-dk="modalx">OK</button></div>','help');return;}
if(a==='f'){dk.f=dk.f===b.dataset.k?'all':b.dataset.k;dk.tick={};dkPaint();return;}
if(a==='areas'){dkaOpen();return;}
if(a==='area'){dk.area=dk.area===b.dataset.area?'':b.dataset.area;dkPaint();return;}
if(a==='site'){dk.site=b.dataset.site;dk.line='';dk.area='';dk.f=dk.f==='bin'?'all':dk.f;dkPaint();return;}
if(a==='line'){dk.area='';dk.line=dk.line===b.dataset.line&&b.dataset.line!==''?'':b.dataset.line;if(b.dataset.line===''&&dk.line==='')dk.line='';dkPaint();return;}
if(a==='shut'){e.stopPropagation();dk.shut[id]=!dk.shut[id];dkPaint();return;}
if(a==='putt'){if(dk.target)dkPutUnder(dk.target);return;}if(a==='putp'){dkPickOpen();return;}
if(a==='join'||a==='joinme'){dkJoinOpen(a==='joinme'&&dk.active&&!dk.tick[dk.active]?dkTickIds().concat(dk.active):null);return;}
if(a==='main'){const ids=dkTickIds();dkGroup('make main',()=>dkRun('unlink',ids,{},'make main'));dk.tick={};dkPaint();toast('Now big assets');return;}
if(a==='bin'){dkBinNow(dkTickIds().length?dkTickIds():(dk.active?[dk.active]:[]));return;}
if(a==='bin1'){dkBinNow([id]);return;}
if(a==='restore'||a==='restore1'){const ids=a==='restore'?dkTickIds():[id];dkGroup('restore',()=>dkRun('restore',ids,{},'restore'));dkPaint();toast('Restored');return;}
if(a==='tickall'){dk.vis.forEach(i=>dk.tick[i]=1);dkSel();return;}if(a==='clear'){dk.tick={};dkSel();return;}
if(a==='open'){dkSelect(id);return;}
if(a==='kup'||a==='kdn'){dkKidMove(id,a==='kup'?-1:1);return;}
if(a==='kunlink'){dkGroup('unlink',()=>dkRun('unlink',[id],{},'unlink'));dkPaint();return;}
if(a==='sites'||a.slice(0,2)==='s-'){dksClick(a,b);return;}
if(a==='modalx'){dkModalX();return;}
if(a==='pickgo'){dkModalX();dkPutUnder(id);return;}
if(a==='jpick'){dk.join.keep=id;dkE('dkModal').firstChild.innerHTML=dkJoinHtml();return;}
if(a==='dojoin'){dkDoJoin();return;}
return;}
if(tr&&!e.target.closest('input')){const id=tr.dataset.id;
if(e.shiftKey){if(dk.anchor)dkRange(dk.anchor,id);else dk.tick[id]=1;dk.anchor=id;dkSel();}
else if(e.ctrlKey||e.metaKey){dk.tick[id]=dk.tick[id]?0:1;dk.anchor=id;dkSel();}
else{dk.anchor=id;dkSelect(id);}}});
document.addEventListener('dblclick',e=>{const td=e.target.closest&&e.target.closest('#dkMid td[data-f]');if(!td)return;const tr=td.closest('tr.dkr');if(!tr||dk.f==='bin')return;dkCellEdit(tr.dataset.id,td.dataset.f);});
document.addEventListener('input',e=>{if(e.target.id==='dkQ'){dk.q=e.target.value;clearTimeout(dkPaint.t);dkPaint.t=setTimeout(()=>{dkPaintMid();dkPaintAct();},120);}
else if(e.target.dataset&&e.target.dataset.sf){dks.form[e.target.dataset.sf]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(e.target.dataset.sf==='to'){dks.prev=null;}}
else if(e.target.id==='dkPQ'){clearTimeout(dkPaint.p);dkPaint.p=setTimeout(()=>{const q=e.target.value;dkE('dkModal').firstChild.innerHTML=dkPicker(q);const i=dkE('dkPQ');i.focus();i.setSelectionRange(q.length,q.length);},100);}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.sf==='keep'||t.dataset&&t.dataset.sf==='join'){dks.form[t.dataset.sf]=t.checked;return;}if(!t.dataset||!t.dataset.rf||!dk.active)return;const f=t.dataset.rf,id=dk.active;
if(f==='parent'){if(t.value)dkGroup('put under',()=>dkRun('parent',[id],{parentId:t.value},'put under'));else dkGroup('unlink',()=>dkRun('unlink',[id],{},'unlink'));dkPaint();return;}
if(f==='addpart')return;
dkGroup('edit',()=>dkEdit(id,f,t.value));dkPaintRight();});
document.addEventListener('keydown',e=>{const root=dkE('deskApp');if(!root||root.hidden)return;const t=e.target,typing=t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName);
if(t&&t.id==='dkAdd'&&e.key==='Enter'){e.preventDefault();const v=t.value;t.value='';dkAddPart(t.dataset.parent,v);return;}
if(t&&t.dataset&&t.dataset.rf==='addpart'&&e.key==='Enter'){e.preventDefault();const v=t.value;t.value='';dkAddPart(t.dataset.parent,v).then(()=>dkPaintRight());return;}
if(t&&t.id==='dkNN'&&e.key==='Enter'){e.preventDefault();dkCreateBig(t.value,dkE('dkNS').value,dkE('dkNL').value);return;}
if(t&&t.id==='dkNL'&&e.key==='Enter'){e.preventDefault();dkCreateBig(dkE('dkNN').value,dkE('dkNS').value,t.value);return;}
if(dk.modal){if(e.key==='Escape'){e.preventDefault();dkModalX();return;}
if(dk.modal==='pick'){const L=dk.pick&&dk.pick.list||[];if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();dk.pick.i=Math.max(0,Math.min(L.length-1,dk.pick.i+(e.key==='ArrowDown'?1:-1)));dkE('dkPL').querySelectorAll('.dkpi').forEach((x,i)=>{x.classList.toggle('on',i===dk.pick.i);if(i===dk.pick.i)x.scrollIntoView({block:'nearest'});});}
else if(e.key==='Enter'){e.preventDefault();const id=L[dk.pick.i];if(id){dkModalX();dkPutUnder(id);}}}
else if(dk.modal==='join'){const ids=dk.join.ids;let i=ids.indexOf(dk.join.keep);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();i=Math.max(0,Math.min(ids.length-1,i+(e.key==='ArrowDown'?1:-1)));dk.join.keep=ids[i];dkE('dkModal').firstChild.innerHTML=dkJoinHtml();}else if(e.key==='Enter'){e.preventDefault();dkDoJoin();}}
return;}
if(e.key==='Escape'){if(!dkE('dkNewForm').hidden){dkNewClose();return;}if(typing){t.blur();return;}if(dkTickIds().length){dk.tick={};dkSel();}return;}
if(e.key==='z'&&(e.ctrlKey||e.metaKey)&&!typing){e.preventDefault();dkUndo();return;}
if(typing)return;
const k=e.key;
if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault();const to=dkStep(k==='ArrowDown'?1:-1);if(!to)return;if(e.shiftKey){if(!dk.anchor)dk.anchor=dk.active||to;dk.tick[to]=1;if(dk.active)dk.tick[dk.active]=1;}dkSelect(to);const r=dkE('dkMid').querySelector('tr[data-id="'+CSS.escape(to)+'"]');if(r)r.scrollIntoView({block:'nearest'});return;}
if(k==='ArrowLeft'||k==='ArrowRight'){const m=dkBy()[dk.active];if(m&&!m.parentId){dk.shut[m.id]=k==='ArrowLeft';dkPaint();}return;}
if(k===' '){e.preventDefault();if(dk.active){dk.tick[dk.active]=dk.tick[dk.active]?0:1;dk.anchor=dk.active;dkSel();}return;}
if(k==='Enter'){e.preventDefault();if(dkTickIds().length&&dk.target&&!dk.tick[dk.target])dkPutUnder(dk.target);else if(dkTickIds().length)dkPickOpen();return;}
if(k==='F2'){e.preventDefault();if(dk.active)dkCellEdit(dk.active,'name');return;}
if(k==='Delete'||k==='Backspace'){e.preventDefault();if(dk.f==='bin')return;dkBinNow(dkTickIds().length?dkTickIds():(dk.active?[dk.active]:[]));return;}
if(k==='a'&&(e.ctrlKey||e.metaKey)){e.preventDefault();dk.vis.forEach(i=>dk.tick[i]=1);dkPaint();return;}
if(e.ctrlKey||e.metaKey||e.altKey)return;
if(k==='n'||k==='N'){e.preventDefault();dkNewOpen();return;}
if(k==='j'||k==='J'){e.preventDefault();dkJoinOpen();return;}
if(k==='u'||k==='U'){e.preventDefault();if(!dkTickIds().length){toast('Tick some rows first');return;}if(!e.shiftKey&&dk.target&&!dk.tick[dk.target])dkPutUnder(dk.target);else dkPickOpen();return;}
if(k==='/'){e.preventDefault();dkE('dkQ').focus();return;}});
document.addEventListener('dragstart',e=>{const tr=e.target.closest&&e.target.closest('#dkMid tr.dkr');if(!tr||dk.f==='bin'){return;}const id=tr.dataset.id;dk.drag=dk.tick[id]?dkTickIds():[id];
try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dk.drag.join(','));}catch(x){}
const n=dk.drag.length;if(n>1){const g=document.createElement('div');g.className='dkghost';g.textContent=n+' assets';document.body.appendChild(g);try{e.dataTransfer.setDragImage(g,10,10);}catch(x){}setTimeout(()=>g.remove(),0);}
document.body.classList.add('dkdragging');});
document.addEventListener('dragend',()=>{dk.drag=null;dkClrDrop();document.body.classList.remove('dkdragging');});
document.addEventListener('dragover',e=>{if(!dk.drag)return;const root=dkE('deskApp');if(!root||!root.contains(e.target))return;
const lh=e.target.closest('[data-drop]'),tr=e.target.closest('tr.dkr');dkClrDrop();
if(lh){e.preventDefault();e.dataTransfer.dropEffect='move';lh.classList.add('d-over');return;}
if(tr){const z=dkZone(tr,e.clientY);if(z){e.preventDefault();e.dataTransfer.dropEffect='move';tr.classList.add('d-'+z);}}
const sc=dkE('dkMid').getBoundingClientRect();if(e.clientY<sc.top+40)dkE('dkMid').scrollTop-=14;else if(e.clientY>sc.bottom-40)dkE('dkMid').scrollTop+=14;});
document.addEventListener('drop',e=>{if(!dk.drag)return;const root=dkE('deskApp');if(!root||!root.contains(e.target))return;e.preventDefault();dkClrDrop();document.body.classList.remove('dkdragging');dkDropExec(e);});
let dks={list:null,mode:'',site:'',form:{},prev:null,busy:false,msg:'',err:''};
async function dksCall(op,arg){dks.busy=true;dks.err='';dksPaint();
try{await dkIdle();const r=await gs('amSiteOp',op,arg||{},dkBy2(),adminTok());dks.list=r;dks.busy=false;return r;}
catch(e){dks.busy=false;const m=errMsg(e).replace(/^Error:\s*/,'');dks.err=/unknown|not a function|no such|API_|amSite/i.test(m)?'Needs a server update (V38) – paste the new Code.gs and update the deployment.':m;dksPaint();return null;}}
async function dksOpen(){dks.mode='';dks.prev=null;dks.msg='';dks.err='';dkModal('<div id="dksBox"></div>','sites');dkE('dkModal').firstChild.classList.add('wide');dks.busy=true;dksPaint();
try{await dkIdle();dks.list=await gs('amSites',adminTok());}catch(e){const m=errMsg(e).replace(/^Error:\s*/,'');dks.err=/unknown|not a function|no such|API_|amSites/i.test(m)?'Needs a server update (V38) – paste the new Code.gs and update the deployment.':m;}
dks.busy=false;dksPaint();}
function dksPaint(){const box=dkE('dksBox');if(!box||dk.modal!=='sites')return;const L=dks.list,F=dks.form;
let h=`<div class="dksh"><b>Sites</b><small>Asset database only – the staff site buttons, reports and clients are not touched.</small></div>${dks.err?`<div class="dkwarn">${esc(dks.err)}</div>`:''}${dks.msg?`<div class="dkok">${esc(dks.msg)}</div>`:''}${dks.busy?'<p class="dkmuted">Working…</p>':''}`;
if(L){h+=`<table class="dkst"><thead><tr><th>Site</th><th>Assets</th><th>Parts</th><th>Bin</th><th>Lines</th><th>Old names redirected here</th><th></th></tr></thead><tbody>${L.sites.map(x=>`<tr${dks.site===x.name?' class="sel"':''}><td><b>${esc(x.name)}</b></td><td>${x.n}</td><td>${x.parts}</td><td>${x.bin}</td><td>${esc(x.lines.map(l=>l.line+' ('+l.n+')').join(', '))}</td><td>${esc((x.redirects||[]).join(', '))}</td>
<td class="act"><button type="button" class="dkb sm" data-dk="s-move" data-site="${esc(x.name)}">Move / rename…</button>${x.n?`<button type="button" class="dkb sm" data-dk="s-bin" data-site="${esc(x.name)}">Bin all…</button>`:''}<button type="button" class="dkb sm" data-dk="s-del" data-site="${esc(x.name)}" ${x.empty?'':'disabled title="Only an empty site can be deleted"'}>Delete</button></td></tr>`).join('')}</tbody></table>
<div class="dksadd"><input data-sf="newsite" id="dksNew" placeholder="New empty site name" value="${esc(F.newsite||'')}" autocomplete="off"><button type="button" class="dkb" data-dk="s-add">＋ Add site</button>${L.undo?`<button type="button" class="dkb" data-dk="s-undo" title="${esc(L.undo.label)}">↶ Undo last move (${esc(L.undo.label)})</button>`:''}</div>`;
if(L.redirects&&L.redirects.length)h+=`<div class="dksred"><b>Redirects</b> – a report or ticket that says the old name is filed under the new one:${L.redirects.map(r=>`<span class="dkchip">${esc(r.from)} → ${esc(r.to)} <button type="button" data-dk="s-rdel" data-from="${esc(r.from)}" aria-label="Remove redirect">✕</button></span>`).join('')}</div>`;
if(dks.mode==='move'){const p=dks.prev;h+=`<div class="dksform"><b>Move everything from “${esc(dks.site)}” to:</b><div class="dksrow"><input data-sf="to" id="dksTo" list="dksSites" placeholder="Type a new name to rename, or pick an existing site to merge" value="${esc(F.to||'')}" autocomplete="off"><datalist id="dksSites">${L.sites.filter(x=>x.name!==dks.site).map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist><button type="button" class="dkb pri" data-dk="s-prev">Preview</button><button type="button" class="dkb" data-dk="s-cancel">Cancel</button></div>
<label class="dkck"><input type="checkbox" data-sf="keep" ${F.keep===false?'':'checked'}> Keep a redirect “${esc(dks.site)}” → new name, so future reports and tickets that say “${esc(dks.site)}” land on the new site</label>`;
if(p)h+=`<div class="dkprev"><b>${p.toExists?'Merge into existing site “'+esc(p.to)+'”':'Rename to “'+esc(p.to)+'”'}</b><p>${p.assets} asset${p.assets===1?'':'s'} move (${p.parts} of them parts), ${p.bin} in the bin, on ${p.lines.length} line${p.lines.length===1?'':'s'}: ${esc(p.lines.map(l=>l.line+' ('+l.n+')').join(', ')||'–')}. Lines, parts, order and history go with them (also ${p.rows['Log']||0} log rows, ${p.rows['PartsUsed']||0} parts-used rows, ${p.rows['Tips']||0} tips, ${p.rows['Parts']||0} parts-list rows).</p>
${p.nClashes?`<p class="dkwarnt"><b>${p.nClashes} name clash${p.nClashes===1?'':'es'}</b> – the same asset already exists on “${esc(p.to)}”:</p><div class="dkclash">${p.clashes.map(c=>`<div>${esc(c.fromName||'(no name)')} <small>${esc(c.line)}</small> ⇄ ${esc(c.toName||'(no name)')} <small>${esc(c.toLine)} · ${esc(c.why)}</small></div>`).join('')}</div>
<label class="dkck"><input type="checkbox" data-sf="join" ${F.join?'checked':''}> Join these exact clashes automatically (history moves onto the one already on “${esc(p.to)}”). Can’t be undone. Leave unticked to keep both.</label>`:'<p class="dkmuted">No name clashes.</p>'}
<div class="dksrow"><button type="button" class="dkb pri" data-dk="s-go" ${dks.busy||!p.assets&&!p.bin?'disabled':''}>Move ${p.assets+p.bin} asset${p.assets+p.bin===1?'':'s'} to “${esc(p.to)}”</button><small>${F.join&&p.nClashes?'Joining is permanent.':'This can be undone straight afterwards.'}</small></div></div>`;h+='</div>';}
}
h+='<div class="dkdb"><button type="button" class="dkb" data-dk="modalx">Close</button></div>';box.innerHTML=h;}
async function dksClick(a,b){const site=b&&b.dataset.site;
if(a==='sites'){dksOpen();return;}
if(a==='s-move'){dks.mode='move';dks.site=site;dks.prev=null;dks.form={to:'',keep:true,join:false};dks.msg='';dksPaint();const i=dkE('dksTo');if(i)i.focus();return;}
if(a==='s-cancel'){dks.mode='';dks.prev=null;dksPaint();return;}
if(a==='s-prev'){const to=(dks.form.to||'').trim();if(!to){dks.err='Type the new name first';dksPaint();return;}const r=await dksCall('preview',{from:dks.site,to:to});if(r){dks.prev=r.preview;dksPaint();}return;}
if(a==='s-go'){const p=dks.prev;if(!p)return;if(p.nClashes&&dks.form.join&&!await ask('Join '+p.nClashes+' clashing asset'+(p.nClashes>1?'s':'')+' automatically? This cannot be undone.','Join them','Cancel'))return;
const r=await dksCall('move',{from:dks.site,to:p.to,join:!!dks.form.join,alias:dks.form.keep!==false});if(r){const x=r.result||{};dks.msg='Moved '+(x.moved||0)+' asset'+(x.moved===1?'':'s')+' to “'+(x.target||p.to)+'”'+(x.joined?' · '+x.joined+' joined':'')+(x.errors&&x.errors.length?' · '+x.errors.length+' problem(s): '+x.errors[0]:'')+'.';dks.mode='';dks.prev=null;dks.form={};dkSelectSiteAfter(x.target||p.to);await dkReload();dksPaint();}return;}
if(a==='s-undo'){const r=await dksCall('undo',{});if(r){dks.msg='Undone: '+((r.result&&r.result.undone)||'last move');dkSelectSiteAfter('');await dkReload();dksPaint();}return;}
if(a==='s-add'){const n=(dks.form.newsite||'').trim();if(!n){dks.err='Type the site name';dksPaint();return;}const r=await dksCall('add',{name:n});if(r){dks.msg='Added “'+n+'”';dks.form.newsite='';await dkReload();dksPaint();}return;}
if(a==='s-del'){if(!await ask('Delete the empty site “'+site+'”?','Delete','Cancel'))return;const r=await dksCall('delete',{name:site});if(r){dks.msg='Deleted “'+site+'”';await dkReload();dksPaint();}return;}
if(a==='s-bin'){if(!await ask('Put EVERY asset on “'+site+'” in the bin? They are hidden, not deleted – restore them from the Bin.','Bin all','Cancel'))return;const r=await dksCall('binall',{name:site});if(r){dks.msg=((r.result&&r.result.binned)||0)+' asset(s) from “'+site+'” are in the bin.';await dkReload();dksPaint();}return;}
if(a==='s-rdel'){const r=await dksCall('redirect',{from:b.dataset.from,to:''});if(r){dks.msg='Redirect removed';dksPaint();}return;}}
function dkSelectSiteAfter(name){if(name)dk.site=name;dk.line='';dk.tick={};dk.active='';dk.target='';}
document.addEventListener('keydown',e=>{if(dk.modal!=='sites'||e.key!=='Enter')return;const t=e.target;if(t.id==='dksTo'){e.preventDefault();dksClick('s-prev',null);}else if(t.id==='dksNew'){e.preventDefault();dksClick('s-add',null);}});
const DK_UNA='__unassigned__';
function dkAreas(site){site=site||dk.site;const a=dk.d&&dk.d.areas&&dk.d.areas[site];return Array.isArray(a)?a:[];}
function dkAreaKey(m,list){list=list||dkAreas(m.site);const a=String(m.area||'');return a&&list.indexOf(a)>=0?a:DK_UNA;}
function dkSitesByClient(sites){const cl=(dk.d&&dk.d.clients)||{};return sites.slice().sort((a,b)=>(a==='Unsorted')-(b==='Unsorted')||String(cl[a]||'~').localeCompare(String(cl[b]||'~'))||a.localeCompare(b));}
function dkAreaBtns(ms,l){const AL=dkAreas(),n={};ms.forEach(m=>{const k=dkAreaKey(m,AL);n[k]=(n[k]||0)+1;});
return AL.concat([DK_UNA]).filter(a=>a!==DK_UNA||n[DK_UNA]).map(a=>`<button type="button" class="dkarea${dk.area===a?' on':''}" data-dk="area" data-area="${esc(a)}" data-line="${esc(l)}" data-drop="area">${a===DK_UNA?'<i>Unassigned area</i>':esc(a)} <span>${n[a]||0}</span></button>`).join('');}
const dka={list:null,busy:false,err:'',ren:''};
async function dkaCall(op,arg){if(!netOnline()){toast('No signal – try again with signal');return;}dka.busy=true;dka.err='';dkaPaint();
try{const r=op?await gs('amAreaOp',op,Object.assign({site:dk.site},arg||{}),dkBy2(),adminTok()):await gs('amAreas',adminTok());dka.list=r;dka.ren='';if(op){await dkReload();}}catch(e){dka.err=amErr(e);}dka.busy=false;dkaPaint();}
function dkaOpen(){if(!dk.site||dk.site==='Unsorted'){toast('Pick a site first');return;}dka.list=null;dka.err='';dka.ren='';dkModal('<div id="dkaBox"></div>','areas');dkE('dkModal').firstChild.classList.add('dksites');dkaPaint();dkaCall('',null);}
function dkaPaint(){const box=dkE('dkaBox');if(!box||dk.modal!=='areas')return;const S=dka.list&&(dka.list.sites||[]).find(x=>x.site===dk.site);
const L=S?S.areas:[];box.innerHTML=`<div class="dkshead"><b>Process areas – ${esc((S&&S.client?S.client+' · ':'')+dk.site)}</b><button type="button" class="dkb" data-dka="x">Close</button></div>
<p class="dkmuted">The stages of the line, in order (shared by all of ${esc(dk.site)}’s lines). Reports fill the process area from the asset, or from what the engineer types – only names in this list are used; anything else goes to “Unassigned area” and the nightly check asks you.</p>
${dka.err?`<p class="dkerr">${esc(dka.err)}</p>`:''}${!dka.list?'<p class="dkmuted">Loading…</p>':''}
<table class="dkst"><tbody>${L.map((a,i)=>`<tr data-i="${i}"><td>${dka.ren===a.name?`<input id="dkaRen" value="${esc(a.name)}" autocomplete="off">`:`<b>${esc(a.name)}</b>`}</td><td class="c-n">${a.n} asset${a.n===1?'':'s'}</td>
<td class="dksact"><button type="button" class="dkb sm" data-dka="up" data-i="${i}" ${i?'':'disabled'} title="Move up">↑</button><button type="button" class="dkb sm" data-dka="dn" data-i="${i}" ${i<L.length-1?'':'disabled'} title="Move down">↓</button>
${dka.ren===a.name?`<button type="button" class="dkb sm pri" data-dka="rengo" data-i="${i}">Save</button>`:`<button type="button" class="dkb sm" data-dka="ren" data-i="${i}">Rename</button>`}<button type="button" class="dkb sm" data-dka="del" data-i="${i}">Delete</button></td></tr>`).join('')}</tbody></table>
${S&&S.unassigned?`<p class="dkmuted">${S.unassigned} asset${S.unassigned===1?' has':'s have'} no process area yet (Unassigned area) – drag them onto an area in the list.</p>`:''}
<div class="dksadd"><input id="dkaNew" placeholder="New process area, e.g. Frying" autocomplete="off"><button type="button" class="dkb pri" data-dka="add">＋ Add</button></div>${dka.busy?'<p class="dkmuted">Saving…</p>':''}`;
const r=dkE('dkaRen');if(r){r.focus();r.select();}}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-dka]');if(!b||dk.modal!=='areas'||dka.busy)return;const a=b.dataset.dka;
const S=dka.list&&(dka.list.sites||[]).find(x=>x.site===dk.site);const L=S?S.areas.map(x=>x.name):[];const i=+b.dataset.i,nm=L[i];
if(a==='x'){dkModalX();return;}
if(a==='add'){const v=(dkE('dkaNew').value||'').trim();if(!v){toast('Type the area name');return;}dkaCall('add',{name:v});return;}
if(a==='up'||a==='dn'){const j=a==='up'?i-1:i+1;if(j<0||j>=L.length)return;const o=L.slice();[o[i],o[j]]=[o[j],o[i]];dkaCall('order',{areas:o});return;}
if(a==='ren'){dka.ren=nm;dkaPaint();return;}
if(a==='rengo'){const v=(dkE('dkaRen').value||'').trim();if(!v||v===nm){dka.ren='';dkaPaint();return;}dkaCall('rename',{from:nm,name:v});return;}
if(a==='del'){const n=S.areas[i].n;if(!(await ask('Delete the process area “'+nm+'”?'+(n?' Its '+n+' asset'+(n===1?'':'s')+' go to Unassigned area (nothing else changes).':''),'Delete')))return;dkaCall('delete',{from:nm});return;}});
document.addEventListener('keydown',e=>{if(dk.modal!=='areas')return;if(e.key==='Enter'&&e.target&&e.target.id==='dkaNew'){e.preventDefault();const b=document.querySelector('[data-dka="add"]');if(b)b.click();}else if(e.key==='Enter'&&e.target&&e.target.id==='dkaRen'){e.preventDefault();const b=document.querySelector('[data-dka="rengo"]');if(b)b.click();}});
function dkMotorRoll(kids){const o=[];kids.forEach(k=>String(k.tags||'').split(/[,;|\/]+/).map(x=>x.trim()).filter(Boolean).forEach(x=>{if(!o.some(y=>y.toUpperCase().replace(/\s+/g,'')===x.toUpperCase().replace(/\s+/g,'')))o.push(x);}));return o;}
function dkBigFields(m,kids,lines){const AL=dkAreas(m.site),roll=dkMotorRoll(kids);
return`${`<label>Name<input data-rf="name" value="${esc(m.name||'')}" autocomplete="off"></label>`}
<label>Site<select data-rf="site">${dkSiteOpts(m.site)}</select></label>
<label>Line<input data-rf="line" list="dkRL" value="${esc(m.line)}" autocomplete="off"><datalist id="dkRL">${lines.map(l=>`<option value="${esc(l)}">`).join('')}</datalist></label>
<label>Process area<input data-rf="area" list="dkPA" value="${esc(m.area)}" autocomplete="off"><datalist id="dkPA">${AL.map(a=>`<option value="${esc(a)}">`).join('')}</datalist></label>
`;}
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.dkbig)return;const m=dkBy()[t.dataset.dkbig];if(!m)return;const on=t.checked?1:0;if(!netOnline()){toast('No signal – try again with signal');t.checked=!on;return;}
m.isBig=on;dkQueue(()=>gs('kbSaveMachine',m.id,{details:{isBig:on?'true':''}},dkBy2(),adminTok()));try{t.blur();}catch(x){}dkPaint();});
const PA_INFO='The process area is the stage of the line the asset is in, e.g. Intake, Slicing, Cutting, Receiving, Bagging, Frying, Seasoning, Direct feed, Packaging. Please fill this in as accurately as possible – it keeps the asset database right.';
const paMem={};let paT=null;
async function paSite(site){site=String(site||'').trim();if(!site)return null;if(paMem[site]&&paMem[site].at>Date.now()-5*60e3)return paMem[site].d;
let d=null;try{d=await dbLoadCache('db-site-'+site);}catch(e){}if(d)paMem[site]={d:d,at:0};
if(typeof HAS_GS!=='undefined'&&HAS_GS&&PIN&&netOnline()){try{d=await gsDb('kbSite2',site);paMem[site]={d:d,at:Date.now()};try{dbSaveCache('db-site-'+site,d);}catch(e){}}catch(e){}}
return d;}
function paAreasOf(d){if(!d)return[];if(Array.isArray(d.procAreas)&&d.procAreas.length)return d.procAreas.map(String);const o={};(d.machines||[]).forEach(m=>{const a=String(m.area||'').trim();if(a)o[a]=(o[a]||0)+1;});return Object.keys(o).sort((a,b)=>o[b]-o[a]);}
function paSiteOf(el){const fm=el&&el.closest?el.closest('form'):null;const s=fm&&fm.elements&&fm.elements.site;return s?String(s.value||'').trim():'';}
async function paFillList(el){const d=await paSite(paSiteOf(el));const dl=$('procList');if(!dl)return;const list=paAreasOf(d);const h=list.map(a=>`<option value="${esc(a)}"></option>`).join('');if(dl.__h!==h){dl.innerHTML=h;dl.__h=h;}}
function paFind(d,codesTxt,name){const ms=(d&&d.machines)||[];if(!ms.length)return null;const one=f=>{const h=ms.filter(f);return h.length===1?h[0]:null;};
const codes=assetCodes(codesTxt).map(codeKey);let g=codes.length?one(m=>assetCodes([m.tags,m.name,m.aliases].join(' ')).some(c=>codes.indexOf(codeKey(c))>=0)):null;if(g)return g;
const eq=String(codesTxt||'').replace(/\D/g,'');if(eq.length>=8){g=one(m=>String(m.equipNo||'').replace(/\D/g,'')===eq);if(g)return g;}
const nm=dbNorm(name);if(nm.length>=4)g=one(m=>[m.name].concat(String(m.aliases||'').split('|')).some(x=>dbNorm(x)===nm));return g;}
async function paAuto(el){try{if(typeof mode!=='undefined'&&mode==='view')return;const site=paSiteOf(el);if(!site)return;
if(el.closest('#jobs')){const card=el.closest('.job');const box=card&&card.querySelector('.jproc');if(!box||String(box.value).trim())return;const d=await paSite(site);
const m=paFind(d,[(card.querySelector('.jasset')||{}).value,(card.querySelector('.jmotor')||{}).value].join(' '),(card.querySelector('.jasset')||{}).value);
if(m&&String(m.area||'').trim()&&!String(box.value).trim()){box.value=m.area;box.dispatchEvent(new Event('input',{bubbles:true}));}return;}
const fm=el.form;if(!fm)return;const p=(String(el.name||'').match(/^j\d_/)||[''])[0];const box=fm.elements[p+'procArea'];if(!box||String(box.value).trim())return;const d=await paSite(site);
const m=paFind(d,[(fm.elements[p+'asset']||{}).value,(fm.elements[p+'machine']||{}).value].join(' '),(fm.elements[p+'machine']||{}).value);
if(m&&String(m.area||'').trim()&&!String(box.value).trim()){box.value=m.area;box.dispatchEvent(new Event('input',{bubbles:true}));}}catch(e){}}
document.addEventListener('input',e=>{const t=e.target;if(!t)return;const nm=String(t.name||'');
if(/^(j\d_)?(asset|machine)$/.test(nm)||(t.classList&&(t.classList.contains('jasset')||t.classList.contains('jmotor')))){clearTimeout(paT);paT=setTimeout(()=>paAuto(t),700);}});
document.addEventListener('focusin',e=>{const t=e.target;if(t&&(/^(j\d_)?procArea$/.test(String(t.name||''))||(t.classList&&t.classList.contains('jproc'))))paFillList(t);});
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-painfo]');if(!b)return;e.preventDefault();e.stopPropagation();
const host=b.closest('.f')||b.closest('.jprocrow');if(!host)return;let box=host.querySelector('.painfobox');if(box){box.remove();return;}
box=document.createElement('div');box.className='painfobox no-print';box.setAttribute('role','note');box.textContent=PA_INFO;host.appendChild(box);},true);
function bgFlag(m){const d=(m&&m.details)||{};return d.isBig===true||d.isBig==='true';}
function bgIsBig(m){try{return!!m&&!mmParentOf(m)&&(bgFlag(m)||mmPartsOf(m).length>0);}catch(e){return false;}}
function bgMotors(parts){const o=[];parts.forEach(k=>String(k.tags||'').split(/[,;|\/]+/).map(x=>x.trim()).filter(Boolean).forEach(x=>{if(!o.some(y=>y.toUpperCase().replace(/\s+/g,'')===x.toUpperCase().replace(/\s+/g,'')))o.push(x);}));return o;}
function bgPaintEdit(){const el=dbRoot();if(!el||el.dataset.scr!=='edit')return;const top=dbStack[dbStack.length-1];const m=dbMach(top[1]);if(!bgIsBig(m))return;
const card=[...el.querySelectorAll('.dbcard')].find(c=>c.querySelector('[data-i="name"]'));if(!card||card.dataset.bg)return;card.dataset.bg='1';
const lab=k=>card.querySelector('[data-i="'+k+'"]')&&card.querySelector('[data-i="'+k+'"]').closest('label');
const L={};['name','tags','equipNo','funcLoc','line','area','aliases'].forEach(k=>L[k]=lab(k));
const dcard=L.name.closest('.dbcard').nextElementSibling;const desc=dcard&&[...dcard.querySelectorAll('[data-d]')].find(i=>i.dataset.d==='Description');const descL=desc&&desc.closest('label');
if(L.area){L.area.querySelector('span').textContent='Process area';const inp=L.area.querySelector('input');inp.setAttribute('list','procList');paFillList(inp);}
const order=[L.name,L.line,L.area,descL].filter(Boolean);let anchor=card.firstChild;order.forEach(x=>{card.insertBefore(x,anchor);anchor=x.nextSibling;});
const parts=mmPartsOf(m),roll=bgMotors(parts);
const mot=document.createElement('div');mot.className='bgmotors';mot.innerHTML=`<div class="dblbl">Motor numbers in this group</div>${roll.length?`<div class="bgmlist">${roll.map(x=>`<span class="bgm">${esc(x)}</span>`).join('')}</div>`:`<p class="dbmuted">${parts.length?'The parts have no M-numbers yet.':'No parts yet'}</p>`}`;
card.insertBefore(mot,anchor);
if(L.tags){L.tags.querySelector('span').textContent='Other numbers (saved on this big asset itself – kept as they are)';card.insertBefore(L.tags,anchor);}
const det=document.createElement('details');det.className='bgsap';det.innerHTML='<summary>Group / SAP numbers (optional)</summary>';
[L.funcLoc,L.equipNo].filter(Boolean).forEach(x=>det.appendChild(x));card.insertBefore(det,anchor);
if(true){const pl=document.createElement('div');pl.className='dbcard bgparts';pl.innerHTML=`<div class="dblbl">Parts of this asset (${parts.length})</div>${parts.length?parts.map(k=>`<button type="button" class="bgprow" data-db="open" data-id="${esc(k.id)}"><b>${esc(dbMName(k))}</b><span>${esc(k.tags||'no M-number')}</span></button>`).join(''):'<p class="dbmuted">No parts yet.</p>'}`;card.after(pl);}
}
function bgTickPaint(){const el=dbRoot();if(!el||el.dataset.scr!=='edit'||!dbForm)return;const top=dbStack[dbStack.length-1];const m=dbMach(top[1]);if(!m||mmParentOf(m))return;
const card=[...el.querySelectorAll('.dbcard')].find(c=>c.querySelector('[data-i="name"]'));if(!card||card.querySelector('.bgbigck'))return;
if(dbForm.isBig===undefined)dbForm.isBig=bgFlag(m)||(String((dbForm.det||{}).isBig||'')==='true');
const l=document.createElement('label');l.className='bgbigck';l.innerHTML=`<input type="checkbox" data-bgbig ${dbForm.isBig?'checked':''}> <b>Big asset / group</b><small>Several smaller assets working together – shows the group card</small>`;
const sap=card.querySelector('.bgsap');if(sap)sap.after(l);else card.appendChild(l);}
document.addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.bgbig!==undefined&&dbForm)dbForm.isBig=!!t.checked;});
const DL={buf:[],pend:[],t:0,dbp:null,seq:0,MAX:2000,BYTES:1000000};
function dlDb_(){if(DL.dbp)return DL.dbp;DL.dbp=new Promise((res,rej)=>{try{const r=indexedDB.open(sk('mayday-activity-log'),1);
r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('log'))d.createObjectStore('log',{autoIncrement:true});};
r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('log'));}catch(e){rej(e);}});DL.dbp.catch(()=>{DL.dbp=null;});return DL.dbp;}
const DL_SECRET=/^(pin|teampin|adminpin|admin|admincode|password|pass|token|admintoken|key|apikey|secret|authorization|code)$/i;
function dlClean_(v,depth){depth=depth||0;
if(typeof v==='string'&&/^admT\./.test(v))return'[hidden]';
if(v==null||typeof v==='number'||typeof v==='boolean')return v;
if(typeof v==='string'){if(/^data:/.test(v)||v.length>2000&&/^[A-Za-z0-9+/=\s]+$/.test(v.slice(0,200)))return'[data '+Math.round(v.length/1024)+' KB]';return v.length>400?v.slice(0,400)+'…('+v.length+')':v;}
if(typeof v==='function')return undefined;
try{if(typeof Blob!=='undefined'&&v instanceof Blob)return'['+(v.type||'file')+' '+Math.round(v.size/1024)+' KB]';}catch(e){}
if(depth>4)return'[…]';
if(Array.isArray(v)){const a=v.slice(0,40).map(x=>dlClean_(x,depth+1));if(v.length>40)a.push('…'+(v.length-40)+' more');return a;}
if(typeof v==='object'){const o={};let n=0;for(const k of Object.keys(v)){if(++n>40){o['…']='more';break;}
if(DL_SECRET.test(k)){o[k]='[hidden]';continue;}
if(/^(photos|photoOrig|ticketPhotos|videos|photo|image|img|base64|b64)$/i.test(k)&&Array.isArray(v[k])){o[k+'Count']=v[k].filter(Boolean).length;continue;}
const c=dlClean_(v[k],depth+1);if(c!==undefined)o[k]=c;}return o;}
return String(v);}
function dlog(type,msg,data){try{
const e={t:Date.now(),y:String(type||'app'),m:String(msg||'').slice(0,300)};
if(data!==undefined){try{e.d=dlClean_(data);}catch(x){e.d='[unreadable]';}}
DL.buf.push(e);if(DL.buf.length>DL.MAX)DL.buf.splice(0,DL.buf.length-DL.MAX);
DL.pend.push(e);if(!DL.t)DL.t=setTimeout(dlFlush_,800);
}catch(x){}}
function dlFlush_(){DL.t=0;const add=DL.pend;DL.pend=[];if(!add.length)return Promise.resolve();
return dlDb_().then(d=>new Promise(res=>{try{const tx=d.transaction('log','readwrite'),s=tx.objectStore('log');
add.forEach(e=>{try{s.add(e);}catch(x){}});
tx.oncomplete=()=>res();tx.onerror=()=>res();tx.onabort=()=>res();}catch(x){res();}})).then(()=>dlTrim_()).catch(()=>{});}
function dlTrim_(){return dlDb_().then(d=>new Promise(res=>{try{const tx=d.transaction('log','readwrite'),s=tx.objectStore('log');const c=s.count();
c.onsuccess=()=>{const n=c.result;if(n>DL.MAX){let left=n-DL.MAX;const cur=s.openCursor();cur.onsuccess=ev=>{const k=ev.target.result;if(k&&left-->0){k.delete();k.continue();}};}};
let bytes=0;const ca=s.openCursor(null,'prev');ca.onsuccess=ev=>{const k=ev.target.result;if(!k)return;let z=0;try{z=JSON.stringify(k.value).length;}catch(x){z=200;}bytes+=z;if(bytes>DL.BYTES)k.delete();k.continue();};
tx.oncomplete=()=>res();tx.onerror=()=>res();}catch(x){res();}})).catch(()=>{});}
function dlAll_(){dlFlush_();return dlDb_().then(d=>new Promise(res=>{try{const r=d.transaction('log','readonly').objectStore('log').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res(DL.buf.slice());}catch(x){res(DL.buf.slice());}})).catch(()=>DL.buf.slice());}
function dlLoad_(){return dlAll_().then(a=>{try{const seen=new Set(DL.buf.map(e=>e.t+'|'+e.m));const old=a.filter(e=>!seen.has(e.t+'|'+e.m));DL.buf=old.concat(DL.buf).sort((x,y)=>x.t-y.t).slice(-DL.MAX);}catch(e){}}).catch(()=>{});}
function dlClear_(){DL.buf=[];DL.pend=[];return dlDb_().then(d=>new Promise(res=>{try{const tx=d.transaction('log','readwrite');tx.objectStore('log').clear();tx.oncomplete=()=>res();tx.onerror=()=>res();}catch(x){res();}})).catch(()=>{});}
try{window.addEventListener('pagehide',()=>{try{clearTimeout(DL.t);dlFlush_();}catch(e){}});
document.addEventListener('visibilitychange',()=>{try{if(document.visibilityState==='hidden'){clearTimeout(DL.t);dlFlush_();}}catch(e){}});}catch(e){}
try{window.addEventListener('error',e=>{try{dlog('error','JavaScript error: '+String(e.message||''),{file:String(e.filename||'').split('/').pop(),line:e.lineno,col:e.colno});}catch(x){}});}catch(e){}
try{window.addEventListener('unhandledrejection',e=>{try{const r=e.reason;dlog('error','Unhandled promise rejection: '+String(r&&r.message||r||'').slice(0,200));}catch(x){}});}catch(e){}
try{window.addEventListener('online',()=>dlog('net','Back online'));window.addEventListener('offline',()=>dlog('net','Lost signal (offline)'));}catch(e){}
function dlSum_(fn,a){try{const out=[];for(let i=1;i<a.length;i++){const v=a[i];
if(v&&typeof v==='object'&&!Array.isArray(v)){const o={};for(const k of Object.keys(v)){if(DL_SECRET.test(k))continue;
if(k==='fields'&&v[k]&&typeof v[k]==='object'){const f=v[k];o.fields={client:f.client,site:f.site,permit:f.permit,permitArea:f.permitArea,bundle:f.bundle,kind:f.kind,reportNo:f.reportNo};continue;}
if(/base64|data|image/i.test(k)&&typeof v[k]==='string'&&v[k].length>500){o[k]='['+Math.round(v[k].length/1024)+' KB]';continue;}
o[k]=v[k];}out.push(o);}
else if(typeof v==='string'&&v.length>300)out.push('['+Math.round(v.length/1024)+' KB text/data]');
else if(Array.isArray(v))out.push({items:v.length});
else out.push(v);}
return out.length===1?out[0]:out;}catch(e){return undefined;}}
function dlRes_(fn,r){try{if(r==null||typeof r!=='object')return r;
const pick=['ok','reportNo','id','saved','error','reason','why','confidence','conf','note','message','status','site','area','procArea','machine','machineId','matched','match','isNew','duplicate','dup','count','added','updated','skipped','groups','jobs','tickets','pages','permit','permitNo','permitArea','ai','used','model','text','sorted','result'];
const o={};let any=false;for(const k of pick){if(k in r){o[k]=r[k];any=true;}}
if(Array.isArray(r))return{items:r.length,first:r.slice(0,5)};
if(!any){const ks=Object.keys(r).slice(0,12);ks.forEach(k=>{if(!DL_SECRET.test(k))o[k]=r[k];});}
return o;}catch(e){return undefined;}}
const DL_AI=/^(ai|nightly)|Sort|Read|Tidy|Voice|Insight|Dupes/i;
const DL_SKIP=/^(listReports|getConfig|aiStatus|getWorkers|getClients|guidesList|checkPin|videoUploadStatus|getPdf|getReportPhotos|customPdf|previewPdf)$/;
try{const sv=save;save=function(now){const r=sv.apply(this,arguments);try{const n=Date.now();if(!DL.ls||n-DL.ls>30000){DL.ls=n;const f=collect();dlog('draft','Job draft saved on the phone',{client:f.client,site:f.site,permit:f.permit,photos:(state.photos||[]).filter(Boolean).length,videos:videos.filter(v=>v.file).length});}}catch(e){}return r;};}catch(e){}
try{const cd=clearDraft;clearDraft=function(){try{if(localStorage.getItem(KEY))dlog('draft','Job draft cleared from the phone');}catch(e){}return cd.apply(this,arguments);};}catch(e){}
try{const cp=clearPpmDraft;clearPpmDraft=function(){try{if(localStorage.getItem(PPMKEY))dlog('draft','PPM draft cleared from the phone');}catch(e){}return cp.apply(this,arguments);};}catch(e){}
try{const sw=sweepEmptyDrafts;sweepEmptyDrafts=async function(){const r=await sw.apply(this,arguments);try{if(r)dlog('draft','Empty-draft sweep removed an empty draft / parked draft (nothing filled in)');}catch(e){}return r;};}catch(e){}
try{const ad=asDropEmpty_;asDropEmpty_=async function(){const r=await ad.apply(this,arguments);try{if(r)dlog('draft','Empty job board dropped (nothing scanned, typed or added)');}catch(e){}return r;};}catch(e){}
try{const pk=parkStored;parkStored=async function(k){const r=await pk.apply(this,arguments);try{dlog('draft','Draft parked on the phone ('+k+')');}catch(e){}return r;};}catch(e){}
try{const sn=submitNew;submitNew=async function(item){try{const f=item&&item.fields||{};dlog('outbox','Report queued to send',{kind:item&&item.kind||'job',client:f.client,site:f.site,photos:(item&&item.photos||[]).filter(Boolean).length,videos:(item&&item.videos||[]).length});}catch(e){}return sn.apply(this,arguments);};}catch(e){}
try{const ro=runOutbox;runOutbox=function(){const p=ro.apply(this,arguments);try{Promise.resolve(p).then(o=>{try{if(!o)return;const s=Object.keys(o.sent||{}),f=Object.keys(o.failed||{}),l=Object.keys(o.later||{});
if(s.length||f.length||l.length||o.net)dlog('outbox','Outbox run: '+s.length+' sent, '+l.length+' to retry later, '+f.length+' failed'+(o.net?' (no signal / PIN)':''),{sent:s.map(id=>{const r=o.sent[id]||{};return r.reportNo||id;}),failed:o.failed,later:o.later});}catch(x){}},()=>{});}catch(e){}return p;};}catch(e){}
try{const rt=readTicket;readTicket=async function(){const t0=Date.now();try{const r=await rt.apply(this,arguments);try{const txt=r&&(r.text||r.raw||'')||'';dlog('scan','Ticket read on the phone ('+(Date.now()-t0)+' ms)',{text:String(txt).slice(0,300),wo:r&&r.wo,asset:r&&(r.asset||r.machine),motor:r&&r.motor,confidence:r&&r.confidence});}catch(e){}return r;}
catch(e){try{dlog('error','Ticket read failed: '+String(e&&e.message||e));}catch(x){}throw e;}};}catch(e){}
try{const asc=asScanned;asScanned=async function(items,skipped){const r=await asc.apply(this,arguments);try{
dlog('sort','Job board scan sorted into jobs',{pages:(items||[]).length,skipped:(skipped||[]).map(x=>({page:x.page,why:x.why})),
read:(items||[]).map(j=>{const p=j.parsed||{};return{wo:p.wo,assets:(p.assets||[]).map(a=>a&&(a.name||a.asset||a.tag||a.motor)).slice(0,5),ok:p.ok,why:p.why||p.reason};}),
board:asS?asItems().items.map(x=>({key:x.key,st:x.st,title:x.title||x.label})):null,summary:asS&&asS.sum,note:asS&&asS.note});}catch(e){}return r;};}catch(e){}
try{const asf=asSortFailed;asSortFailed=function(n,why){try{dlog('sort','Job board sort failed for '+n+' pages',{why:why});}catch(e){}return asf.apply(this,arguments);};}catch(e){}
try{dlLoad_().then(()=>{let st='';try{st=(navigator.standalone?'home-screen app':'browser');}catch(e){}
dlog('app','App started – version '+(window.MAYDAY_VER||'?'),{ua:navigator.userAgent,mode:st,online:navigator.onLine,admin:!!adminTok(),screen:screen.width+'x'+screen.height});});}catch(e){}
function dlGs_(fn,a,r,err,ms){try{if(/^(adminUnlock|unlockCode|checkPin|adminLeave)$/.test(fn))a=[fn];if(DL_SKIP.test(fn)&&!err)return;
const ai=DL_AI.test(fn)||/^kb/.test(fn),save=/^(submitReport|updateReport|uploadPhoto|startVideoUpload|uploadVideoChunk|emailReports)$/.test(fn);
if(err){dlog('error',fn+' → failed ('+ms+' ms): '+String(err&&err.message||err||'').replace(/^Error:\s*/,'').slice(0,200),{sent:dlSum_(fn,a||[])});return;}
dlog(ai?'ai':save?'send':'server',fn+' → ok ('+ms+' ms)',ai||save?{sent:dlSum_(fn,a||[]),got:dlRes_(fn,r)}:{got:dlRes_(fn,r)});}catch(e){}}
const dlIso_=t=>{try{const d=new Date(t);const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(d).reduce((o,x)=>(o[x.type]=x.value,o),{});
const ms=String(d.getMilliseconds()).padStart(3,'0');return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'.'+ms+' UK';}catch(e){return new Date(t).toISOString();}};
function dlLine_(e){let j='';try{if(e.d!==undefined)j=' '+JSON.stringify(e.d);}catch(x){j=' [unreadable]';}return dlIso_(e.t)+' ['+e.y+'] '+e.m+j;}
async function dlText_(){const a=(await dlAll_()).slice().sort((x,y)=>x.t-y.t);
const head=['Mayday Job Reports – activity log (this phone only)',
'App version: '+(window.MAYDAY_VER||'?')+(window.MAYDAY_TEST_PAGE?' (test page)':''),
'Device: '+navigator.userAgent,
'Exported: '+dlIso_(Date.now()),
'Events: '+a.length+(a.length?' – from '+dlIso_(a[0].t)+' to '+dlIso_(a[a.length-1].t):''),
'Oldest first. Format: time [type] message {details}. PINs, passwords and photo data are never recorded.',
'------------------------------------------------------------'];
return head.concat(a.map(dlLine_)).join('\n')+'\n';}
function dlName_(){const d=new Date();return'mayday-activity-log-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0')+'.txt';}
async function dlShare_(){try{const txt=await dlText_();const name=dlName_();
try{const f=new File([txt],name,{type:'text/plain'});
if(navigator.share&&navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Mayday activity log'});return;}}catch(e){if(e&&e.name==='AbortError')return;}
const u=URL.createObjectURL(new Blob([txt],{type:'text/plain'}));const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);toast('Log saved as '+name);
}catch(e){toast('Could not share the log');}}
async function dlCopy_(){try{const txt=await dlText_();let ok=false;
try{await navigator.clipboard.writeText(txt);ok=true;}catch(e){}
if(!ok){const ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{ok=document.execCommand('copy');}catch(e){}ta.remove();}
toast(ok?'Log copied – paste it to the agent':'Could not copy – use Share log');}catch(e){toast('Could not copy the log');}}
let dlF={type:'',q:''};
async function dlPaint_(){const box=$('dlList');if(!box)return;const a=(await dlAll_()).slice().sort((x,y)=>x.t-y.t);
DL.buf=a.length>=DL.buf.length?a:DL.buf;
const types=[...new Set(a.map(e=>e.y))].sort();const sel=$('dlType');if(sel){const cur=dlF.type;sel.innerHTML='<option value="">All types</option>'+types.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join('');sel.value=cur;}
const q=dlF.q.trim().toLowerCase();
const list=a.filter(e=>(!dlF.type||e.y===dlF.type)&&(!q||dlLine_(e).toLowerCase().includes(q))).reverse();
$('dlCount').textContent=list.length+' of '+a.length+' events (newest first)';
box.innerHTML=list.slice(0,500).map(e=>'<div class="dlrow"><small>'+esc(dlIso_(e.t).replace('.','·').slice(0,-3))+'</small> <b class="dlt dlt-'+esc(e.y)+'">'+esc(e.y)+'</b> '+esc(e.m)+(e.d!==undefined?'<pre>'+esc((()=>{try{return JSON.stringify(e.d);}catch(x){return'';}})())+'</pre>':'')+'</div>').join('')||'<p class="shint">Nothing logged yet.</p>';}
function dlOpen_(){if(!admIsOn()){toast('Admin only');return;}
let el=$('dlView');if(!el){el=document.createElement('div');el.id='dlView';
el.innerHTML='<div class="dlbox"><div class="dlhead"><b>📜 Activity log</b><button type="button" class="dkb" id="dlClose">✕ Close</button></div>'+
'<p class="shint">What this phone’s app did, newest first. Only you (admin) can see this. Share or copy it to send to an agent.</p>'+
'<div class="dlbtns"><button type="button" id="dlShare">📤 Share log</button><button type="button" id="dlCopy">📋 Copy</button><button type="button" id="dlClear" class="danger">🗑 Clear log</button></div>'+
'<div class="dlfil"><select id="dlType"></select><input type="search" id="dlQ" placeholder="Search…" autocomplete="off"></div>'+
'<p class="shint" id="dlCount"></p><div id="dlList"></div></div>';
document.body.appendChild(el);
el.addEventListener('click',async ev=>{const b=ev.target.closest('button');if(!b)return;
if(b.id==='dlClose'){el.hidden=true;}
else if(b.id==='dlShare')dlShare_();
else if(b.id==='dlCopy')dlCopy_();
else if(b.id==='dlClear'){if(await ask('Clear the activity log on this phone? Share or copy it first if you need it.','Clear log','Keep')){await dlClear_();dlPaint_();}}});
el.addEventListener('input',ev=>{if(ev.target.id==='dlQ'){dlF.q=ev.target.value;dlPaint_();}if(ev.target.id==='dlType'){dlF.type=ev.target.value;dlPaint_();}});
el.addEventListener('change',ev=>{if(ev.target.id==='dlType'){dlF.type=ev.target.value;dlPaint_();}});}
el.hidden=false;dlPaint_();}
function dlButtons_(){try{const on=admIsOn();
const box=$('admSetBox');if(box&&on&&!$('dlSetBtn')){const b=document.createElement('button');b.type='button';b.className='forgetpin';b.id='dlSetBtn';b.textContent='📜 Activity log';box.appendChild(b);}
const home=$('homeView');if(home&&on&&!$('dlHomeBtn')){const anchor=$('admHomeBtn');if(anchor){const b=document.createElement('button');b.type='button';b.id='dlHomeBtn';b.className='bigbtn admentry';
b.innerHTML='<span class="bi">📜</span><span class="bt"><b>Activity log</b><small>Admin only – what the app did, to share for fault finding</small></span><span class="go">›</span>';anchor.after(b);}}
if(!on){['dlSetBtn','dlHomeBtn'].forEach(id=>{const x=$(id);if(x)x.remove();});const v=$('dlView');if(v)v.hidden=true;}
const bar=document.querySelector('#deskApp .dkbar');if(bar&&adminTok()&&!$('dlDeskBtn')){const b=document.createElement('button');b.type='button';b.className='dkb';b.id='dlDeskBtn';b.textContent='📜 Activity log';const ex=bar.querySelector('[data-dk="exit"]');if(ex)ex.before(b);else bar.appendChild(b);}
}catch(e){}}
try{const ap=admPaint;admPaint=function(){const r=ap.apply(this,arguments);dlButtons_();return r;};}catch(e){}
try{const dbo=deskOpen;deskOpen=async function(){const r=await dbo.apply(this,arguments);dlButtons_();return r;};}catch(e){}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('#dlSetBtn,#dlHomeBtn,#dlDeskBtn');if(!t)return;e.preventDefault();dlOpen_();});
setTimeout(dlButtons_,1500);
try{const st=document.createElement('style');st.id='dlCss';st.textContent=`
#dlView{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;justify-content:center}
#dlView[hidden]{display:none}
#dlView .dlbox{background:#fff;color:#1c2430;width:100%;max-width:900px;height:100%;overflow:auto;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 20px;box-sizing:border-box;font-size:14px}
#dlView .dlhead{display:flex;justify-content:space-between;align-items:center;font-size:18px}
#dlView .dlbtns{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
#dlView button,#dlView select{font:inherit;min-height:44px;border:1px solid #c9ced6;border-radius:8px;background:#f4f6f8;padding:6px 12px}
#dlView #dlShare{background:#1f7a3a;color:#fff;border-color:#1f7a3a}
#dlView .danger{color:#c8102e}
#dlView .dlfil{display:flex;gap:8px}#dlView .dlfil input{flex:1;font:inherit;min-height:44px;border:1px solid #c9ced6;border-radius:8px;padding:6px 10px}
#dlView .dlrow{border-top:1px solid #e5e8ec;padding:6px 0;word-break:break-word}
#dlView .dlrow small{color:#5b6470}
#dlView .dlt{font-size:12px;background:#eef1f4;border-radius:4px;padding:1px 5px}
#dlView .dlt-error{background:#fde2e2;color:#c8102e}#dlView .dlt-ai{background:#e6e0fb}#dlView .dlt-scan,#dlView .dlt-sort{background:#fff1cc}
#dlView pre{margin:3px 0 0;white-space:pre-wrap;font-size:12px;color:#3a4350}`;document.head.appendChild(st);}catch(e){}
const VB_ITEMS=[
{id:'vEdit',ico:'✏️',lab:'Edit'},
{id:'vCopy',ico:'📄',lab:'Copy to a new report'},
{id:'vEmail',ico:'✉️',lab:'Email report'},
{id:'pdfBtn',ico:'⬇️',lab:'Download PDF'},
{id:'printBtn',ico:'🖨️',lab:'Print'},
{id:'newBtn',ico:'🗑️',lab:'Delete report',dang:true},
{id:'vBack',ico:'‹',lab:'Back'}];
let vbOpen=false;
function vbBuild_(){if($('vbRoot'))return;
const r=document.createElement('div');r.id='vbRoot';r.className='no-print';r.hidden=true;
r.innerHTML='<div id="vbBack" hidden></div><div id="vbMenu" role="menu" aria-label="Report options"></div>'+
'<button type="button" id="vbBtn" aria-label="Report options" aria-haspopup="menu" aria-expanded="false"><span class="vbdrift"><span class="vbd">⋯</span><span class="vbx">✕</span></span></button>';
document.body.appendChild(r);
$('vbBtn').addEventListener('click',e=>{e.preventDefault();vbToggle_(!vbOpen);});
$('vbBack').addEventListener('click',()=>vbToggle_(false));
$('vbMenu').addEventListener('click',e=>{const b=e.target.closest('[data-vb]');if(!b)return;e.preventDefault();const id=b.dataset.vb;vbToggle_(false);
setTimeout(()=>{try{const t=$(id);if(t)t.click();}catch(x){}},140);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&vbOpen)vbToggle_(false);});}
function vbItems_(){return VB_ITEMS.filter(it=>{const t=$(it.id);if(!t)return false;if(it.id==='vBack')return true;return!t.hidden;});}
function vbPaint_(){const m=$('vbMenu');const its=vbItems_();const n=its.length;
m.innerHTML=its.map((it,i)=>{const up=(n-1-i);return`<button type="button" role="menuitem" class="vbitem${it.dang?' dang':''}" data-vb="${it.id}" style="--i:${up};--n:${n}"><span class="vblab">${esc(it.lab)}</span><span class="vbico" aria-hidden="true">${it.ico}</span></button>`;}).join('');}
function vbToggle_(on){vbOpen=!!on;const r=$('vbRoot');if(!r)return;if(vbOpen)vbPaint_();
r.classList.toggle('open',vbOpen);$('vbBack').hidden=!vbOpen;$('vbBtn').setAttribute('aria-expanded',vbOpen?'true':'false');$('vbBtn').setAttribute('aria-label',vbOpen?'Close report options':'Report options');}
function vbSync_(){try{vbBuild_();const on=mode==='view';const r=$('vbRoot');
document.body.classList.toggle('vbm',on);
if(!on&&vbOpen)vbToggle_(false);
r.hidden=!on;}catch(e){}}
try{const sm=setMode;setMode=function(){const x=sm.apply(this,arguments);vbSync_();return x;};}catch(e){}
try{const st=document.createElement('style');st.id='vbCss';st.textContent=`
body.vbm #viewBanner .vbtns{display:none!important}
body.vbm #viewBanner{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.7);border-radius:999px;padding:5px 14px;margin:6px 0 8px;font-weight:700;color:#1f3b57;box-shadow:0 2px 8px rgba(20,40,70,.08)}
body.vbm .bar{display:none!important}
body.vbm{padding-bottom:calc(110px + env(safe-area-inset-bottom,0px))!important}
#vbRoot{position:fixed;inset:0;z-index:9000;pointer-events:none}
#vbRoot[hidden]{display:none}
#vbBack{position:fixed;inset:0;background:rgba(12,18,28,.38);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);pointer-events:auto;opacity:0;animation:vbfade .22s ease forwards}
@keyframes vbfade{to{opacity:1}}
#vbBtn{pointer-events:auto;position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(22px + env(safe-area-inset-bottom,0px));width:58px;height:58px;border-radius:50%;border:1px solid rgba(255,255,255,.65);padding:0;
background:rgba(255,255,255,.55);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);box-shadow:0 8px 24px rgba(15,25,40,.22),inset 0 1px 0 rgba(255,255,255,.8);color:#1c2430;font-size:30px;line-height:1;display:flex;align-items:center;justify-content:center;transition:background .2s,transform .2s}
#vbBtn .vbdrift{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;animation:vbdrift 5.5s ease-in-out infinite}
@keyframes vbdrift{0%,100%{transform:translate(0,0)}25%{transform:translate(-2px,-3px)}50%{transform:translate(1px,-5px)}75%{transform:translate(3px,-2px)}}
#vbRoot.open #vbBtn .vbdrift{animation-play-state:paused}
#vbBtn .vbd,#vbBtn .vbx{position:absolute;transition:opacity .2s,transform .3s cubic-bezier(.3,1.4,.5,1)}
#vbBtn .vbd{transform:translateY(-3px)}
#vbBtn .vbx{font-size:22px;opacity:0;transform:rotate(-90deg) scale(.5)}
#vbRoot.open #vbBtn{background:rgba(28,36,48,.78);color:#fff;border-color:rgba(255,255,255,.35)}
#vbRoot.open #vbBtn .vbd{opacity:0;transform:rotate(90deg) scale(.5)}
#vbRoot.open #vbBtn .vbx{opacity:1;transform:rotate(0) scale(1)}
#vbMenu{position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(92px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:none}
#vbRoot.open #vbMenu{pointer-events:auto}
.vbitem{display:flex;align-items:center;gap:10px;background:none;border:0;padding:0;min-height:48px;opacity:0;transform:translateY(calc((var(--i) + 1) * 14px)) scale(.4);transform-origin:100% 100%;transition:opacity .18s ease,transform .34s cubic-bezier(.25,1.5,.45,1);transition-delay:calc((var(--n) - 1 - var(--i)) * 12ms);pointer-events:none}
#vbRoot.open .vbitem{opacity:1;transform:translateY(0) scale(1);transition-delay:calc(var(--i) * 40ms);pointer-events:auto}
.vbitem .vblab{background:rgba(255,255,255,.86);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);color:#1c2430;font:600 15px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:11px 14px;border-radius:999px;box-shadow:0 4px 14px rgba(15,25,40,.18);white-space:nowrap}
.vbitem .vbico{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:21px;background:rgba(255,255,255,.8);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 4px 14px rgba(15,25,40,.2);border:1px solid rgba(255,255,255,.7)}
.vbitem.dang .vblab{color:#c8102e}
.vbitem:active .vbico,.vbitem:active .vblab{transform:scale(.95)}
@media (prefers-reduced-motion:reduce){#vbBtn .vbdrift{animation:none}.vbitem,#vbBtn .vbd,#vbBtn .vbx{transition-duration:.01ms;transition-delay:0ms!important}#vbBack{animation-duration:.01ms}}
@media print{#vbRoot{display:none!important}}
`;document.head.appendChild(st);}catch(e){}
setTimeout(vbSync_,300);
const WB_DEF={requested:'Work Requested',workDone:'Work Carried Out',cause:'Root Cause / Issues Found'};
const WB_MAXX=8;
function wbIsHidden(f,pre,id){try{if(!WB_DEF[id])return false;let o=f[pre+'workBoxes'];if(typeof o==='string')o=o?JSON.parse(o):null;return!!(o&&Array.isArray(o.hide)&&o.hide.indexOf(id)>=0);}catch(e){return false;}}
function wbInps(){return[...document.querySelectorAll('#form input[type=hidden][name$="workBoxes"]')];}
function wbGridOf(inp){return inp&&inp.parentElement?inp.parentElement.querySelector(':scope>.grid'):null;}
function wbInpOf(el){const g=el.closest('.grid');return g&&g.parentElement?g.parentElement.querySelector(':scope>input[type=hidden][name$="workBoxes"]'):null;}
function wbGet(inp){let o=null;try{o=inp&&inp.value?JSON.parse(inp.value):null;}catch(e){o=null;}if(!o||typeof o!=='object')o={};
return{labels:(o.labels&&typeof o.labels==='object'&&!Array.isArray(o.labels))?o.labels:{},hide:Array.isArray(o.hide)?o.hide.filter(x=>WB_DEF[x]):[],order:Array.isArray(o.order)?o.order.map(String):[],
extra:(Array.isArray(o.extra)?o.extra:[]).filter(x=>x&&x.id).slice(0,WB_MAXX).map(x=>({id:String(x.id),label:String(x.label||''),text:String(x.text||'')}))};}
function wbPut(inp,st){const o={};if(Object.keys(st.labels).length)o.labels=st.labels;if(st.hide.length)o.hide=st.hide;if(st.order.length)o.order=st.order;if(st.extra.length)o.extra=st.extra;
inp.value=Object.keys(o).length?JSON.stringify(o):'';inp.dispatchEvent(new Event('input',{bubbles:true}));}
function wbIds(st){const ids=Object.keys(WB_DEF).filter(k=>st.hide.indexOf(k)<0).concat(st.extra.map(x=>x.id));const out=[];st.order.forEach(i=>{if(ids.indexOf(i)>=0&&out.indexOf(i)<0)out.push(i);});ids.forEach(i=>{if(out.indexOf(i)<0)out.push(i);});return out;}
function wbLabelOf(st,id){if(WB_DEF[id])return String(st.labels[id]||'').trim()||WB_DEF[id];const x=st.extra.find(e=>e.id===id);return(x&&x.label.trim())||'Extra notes';}
function wbLabelText(f,txt){const lab=f.querySelector(':scope>label');if(!lab)return;let n=[...lab.childNodes].find(c=>c.nodeType===3);if(!n){n=document.createTextNode('');lab.insertBefore(n,lab.firstChild);}if(n.nodeValue!==txt)n.nodeValue=txt;}
function wbPaint(inp,keepEdit){const grid=wbGridOf(inp);if(!grid)return;const st=wbGet(inp);const edit=!!keepEdit&&grid.dataset.wbedit==='1';
grid.dataset.wbedit=edit?'1':'0';grid.classList.toggle('wbedit',edit);
grid.querySelectorAll(':scope>.wbx,:scope>.wbfoot').forEach(x=>x.remove());grid.querySelectorAll(':scope>.f>.wbbar').forEach(x=>x.remove());
Object.keys(WB_DEF).forEach(k=>{const f=grid.querySelector(':scope>[data-wb="'+k+'"]');if(!f)return;f.classList.toggle('wbgone',st.hide.indexOf(k)>=0);wbLabelText(f,wbLabelOf(st,k));});
st.extra.forEach(x=>{const f=document.createElement('div');f.className='f full wbx';f.dataset.wb=x.id;
f.innerHTML='<label></label><div class="micwrap"><textarea class="wbta"></textarea><button type="button" class="micbtn no-print" data-mic="wbx" aria-label="Dictate">🎤</button></div>';
f.querySelector('label').textContent=wbLabelOf(st,x.id);f.querySelector('textarea').value=x.text;grid.appendChild(f);});
const ids=wbIds(st);ids.forEach(id=>{const f=grid.querySelector(':scope>[data-wb="'+id+'"]');if(f)grid.appendChild(f);});
if(edit){ids.forEach((id,i)=>{const f=grid.querySelector(':scope>[data-wb="'+id+'"]');if(!f)return;const bar=document.createElement('div');bar.className='wbbar no-print';
bar.innerHTML='<input type="text" class="wbl" maxlength="60" aria-label="Box name" autocomplete="off"><button type="button" data-wbact="up" aria-label="Move up"'+(i?'':' disabled')+'>▲</button><button type="button" data-wbact="down" aria-label="Move down"'+(i<ids.length-1?'':' disabled')+'>▼</button><button type="button" data-wbact="del" class="wbdel" aria-label="Remove this box">🗑</button>';
bar.querySelector('.wbl').value=wbLabelOf(st,id);f.insertBefore(bar,f.firstChild);});
const foot=document.createElement('div');foot.className='wbfoot no-print';
const back=Object.keys(WB_DEF).filter(k=>st.hide.indexOf(k)>=0);
foot.innerHTML=(st.extra.length<WB_MAXX?'<div class="wbnew"><input type="text" class="wbnn" maxlength="60" placeholder="Name of a new box, e.g. Parts they asked for" autocomplete="off"><button type="button" data-wbact="add">＋ Add box</button></div>':'<p class="shint">8 extra boxes is the most.</p>')+
(back.length?'<div class="wbback"><span>Put back:</span>'+back.map(k=>'<button type="button" data-wbact="back" data-k="'+k+'">'+esc(WB_DEF[k])+'</button>').join('')+'</div>':'')+'<button type="button" class="wbdone" data-wbact="done">✓ Done editing</button>';
grid.appendChild(foot);}
wbPens();}
function wbPens(){wbInps().forEach(inp=>{const grid=wbGridOf(inp);if(!grid)return;const edit=grid.dataset.wbedit==='1';const host=inp.parentElement.matches('[data-xpart="work"]')?inp.parentElement:inp.closest('section');if(!host)return;let b=host.querySelector('.wbpen');
if(!b){b=document.createElement('button');b.type='button';b.className='wbpen no-print';
const sec=host;const sub=inp.parentElement.matches('[data-xpart="work"]')?inp.parentElement.querySelector(':scope>.xjsub'):null;
if(sub){b.classList.add('inl');sub.appendChild(b);}else if(sec){const info=sec.querySelector(':scope>.secinfo');if(info)info.after(b);else sec.appendChild(b);}else return;}
b.textContent=edit?'✓':'✏️';b.title=edit?'Finish editing the boxes':'Edit the boxes';b.setAttribute('aria-label',edit?'Finish editing the boxes':'Edit the Work done boxes');b.classList.toggle('on',edit);});}
function wbPaintAll(){wbInps().forEach(i=>{const g=wbGridOf(i);if(g)g.dataset.wbedit='0';wbPaint(i,false);});}
function wbPenInp(b){const sec=b.closest('[data-xpart="work"]')||b.closest('section');return sec?sec.querySelector('input[type=hidden][name$="workBoxes"]'):null;}
document.addEventListener('click',async e=>{
const pen=e.target.closest('.wbpen');if(pen){e.preventDefault();const inp=wbPenInp(pen);const g=wbGridOf(inp);if(!g)return;g.dataset.wbedit=g.dataset.wbedit==='1'?'0':'1';wbPaint(inp,true);if(g.dataset.wbedit==='1'){const f=g.querySelector('.wbl');if(f)setTimeout(()=>{try{g.scrollIntoView({block:'nearest'});}catch(_){}},30);}return;}
const b=e.target.closest('[data-wbact]');if(!b)return;e.preventDefault();const inp=wbInpOf(b);if(!inp)return;const grid=wbGridOf(inp);const st=wbGet(inp);const act=b.dataset.wbact;
const box=b.closest('.f');const id=box&&box.dataset.wb;
if(act==='done'){grid.dataset.wbedit='0';wbPaint(inp,true);return;}
if(act==='up'||act==='down'){const ids=wbIds(st);const i=ids.indexOf(id),j=act==='up'?i-1:i+1;if(i<0||j<0||j>=ids.length)return;const t=ids[i];ids[i]=ids[j];ids[j]=t;st.order=ids;wbPut(inp,st);wbPaint(inp,true);return;}
if(act==='back'){st.hide=st.hide.filter(k=>k!==b.dataset.k);wbPut(inp,st);wbPaint(inp,true);return;}
if(act==='add'){const nn=grid.querySelector('.wbnn');const label=String(nn&&nn.value||'').replace(/\s+/g,' ').trim().slice(0,60);if(st.extra.length>=WB_MAXX)return;
let n=1;while(st.extra.some(x=>x.id==='x'+n))n++;st.extra.push({id:'x'+n,label:label||'Extra notes',text:''});st.order=wbIds(st);wbPut(inp,st);wbPaint(inp,true);
const ta=grid.querySelector('[data-wb="x'+n+'"] textarea');if(ta)setTimeout(()=>{try{ta.focus();}catch(_){}},30);return;}
if(act==='del'){if(!id)return;const ta=box.querySelector('textarea');const has=!!(ta&&String(ta.value||'').trim());
if(has&&!(await ask('This box has text in it. Remove it and the text?','Remove','Keep')))return;
if(WB_DEF[id]){if(ta&&ta.value){ta.value='';ta.dispatchEvent(new Event('input',{bubbles:true}));}if(st.hide.indexOf(id)<0)st.hide.push(id);delete st.labels[id];}
else st.extra=st.extra.filter(x=>x.id!==id);
st.order=st.order.filter(x=>x!==id);wbPut(inp,st);wbPaint(inp,true);}});
document.addEventListener('input',e=>{const t=e.target;if(!t||!t.closest)return;
if(t.classList.contains('wbl')){const box=t.closest('.f'),inp=wbInpOf(t);if(!box||!inp)return;const st=wbGet(inp);const id=box.dataset.wb;const v=t.value.replace(/\s+/g,' ').trim().slice(0,60);
if(WB_DEF[id]){if(v&&v!==WB_DEF[id])st.labels[id]=v;else delete st.labels[id];}else{const x=st.extra.find(e2=>e2.id===id);if(x)x.label=v;}
wbPut(inp,st);const lab=box.querySelector(':scope>label');if(lab&&box.classList.contains('wbx'))lab.textContent=v||'Extra notes';else wbLabelText(box,v||WB_DEF[id]);return;}
if(t.classList.contains('wbta')){const box=t.closest('.f'),inp=wbInpOf(t);if(!box||!inp)return;const st=wbGet(inp);const x=st.extra.find(e2=>e2.id===box.dataset.wb);if(x){x.text=t.value;wbPut(inp,st);}}},true);
try{wbPaintAll();}catch(e){}
function showHowto(force){
if(!force){try{if(localStorage.getItem(HOWTO_KEY))return;}catch(e){return;}if(window.__demo&&!/[?&]howto=1/.test(location.search))return;}
let el=$('howto');
if(!el){el=document.createElement('div');el.id='howto';el.className='howto no-print';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);
el.addEventListener('click',e=>{const b=e.target.closest('[data-ht]');if(!b)return;const a=b.dataset.ht;
if(a==='skip'||(a==='next'&&howtoI>=HOWTO.length-1)){try{localStorage.setItem(HOWTO_KEY,'1');}catch(x){}el.classList.remove('show');return;}
if(a==='next')howtoI++;else if(a==='prev')howtoI=Math.max(0,howtoI-1);else if(a==='dot')howtoI=+b.dataset.i;paintHowto();});}
howtoI=0;paintHowto();el.classList.add('show');}
function paintHowto(){const el=$('howto');const s=HOWTO[howtoI];const last=howtoI===HOWTO.length-1;
el.innerHTML=`<div class="htcard"><div class="htcount">${howtoI+1} of ${HOWTO.length}</div><div class="hticon">${s[0]}</div><h2>${esc(s[1])}</h2><p>${esc(s[2])}</p>
      <div class="htdots">${HOWTO.map((x,i)=>`<button type="button" data-ht="dot" data-i="${i}" class="${i===howtoI?'on':''}" aria-label="Page ${i+1}"></button>`).join('')}</div>
      <div class="htbtns">${howtoI?'<button type="button" class="htprev" data-ht="prev">‹ Back</button>':'<button type="button" class="htprev" data-ht="skip">Skip</button>'}<button type="button" class="htnext" data-ht="next">${last?'Start using the app':'Next ›'}</button></div></div>`;}
window.__maydayHowto=()=>showHowto(true);
if($('showHowto'))$('showHowto').addEventListener('click',()=>showHowto(true));
function startData(){setTimeout(()=>showHowto(false),600);refresh();loadWorkers();loadOutbox().then(()=>{if(obItems.length)runOutbox();kbFlushAll();});checkAppVer();afterUnlocked();renderNetStatus();syncTimePh();sweepEmptyDrafts();setTimeout(()=>{try{asBoot();}catch(e){}},60);}
function showVerBanner(){const b=$('verBanner');if(!b)return;b.hidden=false;b.onclick=()=>{const u=new URL(location.href);u.searchParams.set('v',window.MAYDAY_VER||Date.now());location.replace(u.href);};}
window.__maydayShowVerBanner=showVerBanner;
async function checkAppVer(){
if(!window.MAYDAY_VER)return;
try{const r=await fetch('ver.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;
const j=await r.json();if(j&&j.ver&&j.ver!==window.MAYDAY_VER)showVerBanner();}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkAppVer();renderNetStatus();});
window.addEventListener('focus',()=>{checkAppVer();renderNetStatus();});
window.addEventListener('online',()=>{renderNetStatus();if(typeof obItems!=='undefined'&&obItems.length)runOutbox();});
window.addEventListener('offline',renderNetStatus);
if($('forgetPin'))$('forgetPin').addEventListener('click',async()=>{
if(!await ask('Forget the team PIN on this phone? You will need to enter it the next time you open the app.','Forget PIN','Cancel'))return;
try{localStorage.removeItem(PKEY);}catch(e){}PIN='';setAdminTok('');try{admPaint();}catch(e){}setMode('home');showPin('Enter your code to continue.');});
function syncTimePh(){
document.querySelectorAll('.timewrap').forEach(w=>{
const inp=w.querySelector('input[type=time]');const ph=w.querySelector('.timeph');if(!inp||!ph)return;
ph.hidden=!!inp.value;});}
document.addEventListener('input',e=>{if(e.target&&e.target.matches&&e.target.matches('input[type=time]'))syncTimePh();});
document.addEventListener('change',e=>{if(e.target&&e.target.matches&&e.target.matches('input[type=time]'))syncTimePh();});
function syncCboxOptVis(root){(root||document).querySelectorAll('.cboxed').forEach(box=>{const t=box.querySelector('[data-btype]');box.classList.toggle('is-dropdown',!!(t&&t.value==='dropdown'));});}
document.addEventListener('change',e=>{if(e.target&&e.target.matches&&e.target.matches('[data-btype]'))syncCboxOptVis(e.target.closest('.cboxed')||document);});
if($('slowWait'))$('slowWait').addEventListener('click',hideSlowModal);
if($('slowPhone'))$('slowPhone').addEventListener('click',async()=>{hideSlowModal();submitWaiting=false;const k=kind==='ppm'?'ppm':'job';markDraft(k,true);await parkStored(k);viewing=null;setMode('home');toast('Saved to phone – it will send when you have signal.');});
$('pinForm').addEventListener('submit',e=>{e.preventDefault();const p=$('pinInput').value.trim();if(p)tryPin(p);});
readCachedReports();loadPpmDraft();loadDraft();setMode('home');loadOutbox();sweepEmptyDrafts();
if(!HAS_GS)$('offline').hidden=false;
else if(!PIN)showPin('');
else gsRaw('checkPin',PIN).then(r=>{if(r&&r.session){PIN=String(r.session);try{localStorage.setItem(PKEY,PIN);}catch(x){}}startData();admPaint();}).catch(e=>{if(/WRONG_PIN/.test(errMsg(e))){try{localStorage.removeItem(PKEY);}catch(x){}setAdminTok('');showPin('The team PIN has changed. Enter the new one.');}else{startData();admPaint();}});
if(!HAS_GS||!PIN){try{admPaint();}catch(e){}}
let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(sizePads,150);});
function admIsOn(){return!!adminTok()&&!!PIN;}
function admPaint(){
const on=admIsOn();
try{const home=$('homeView');if(home){let b=$('admHomeBtn');
if(on&&!b){b=document.createElement('button');b.type='button';b.id='admHomeBtn';b.className='bigbtn admentry';
b.innerHTML='<span class="bi">🔐</span><span class="bt"><b>Admin settings</b><small>Only you see this – app settings, AI review, site notes, job guides</small></span><span class="go">›</span>';
const tiles=home.querySelector('.htiles');if(tiles)tiles.after(b);else home.appendChild(b);}
if(!on&&b)b.remove();}}catch(e){}
try{const sv=$('setView');if(sv){let box=$('admSetBox');
if(on&&!box){box=document.createElement('div');box.className='sset admset';box.id='admSetBox';
box.innerHTML='<h3>Admin</h3><p class="shint">This phone is in admin mode. It stays in admin mode until you tap “Lock / leave admin”.</p><button type="button" class="forgetpin" id="admOpenBtn">Open Admin settings</button><button type="button" class="forgetpin" id="admLeaveBtn">Lock / leave admin</button>';
const first=sv.querySelector('.sset');if(first)first.after(box);else sv.appendChild(box);}
if(!on&&box)box.remove();}}catch(e){}
document.body.classList.toggle('adm-on',on);}
async function admOpen(){if(!admIsOn())return;try{await refreshConfig();}catch(e){}openAdminSettings();}
async function admLeave(){
if(!await ask('Lock / leave admin on this phone? You will see the normal app. To get admin back, use Settings → “Forget PIN on this phone”, then enter your admin code on the unlock screen.','Leave admin','Stay'))return;
const t=adminTok();setAdminTok('');admPaint();if(t&&HAS_GS&&PIN&&netOnline())gs('adminLeave',t).catch(()=>{});if(mode==='admin'||mode==='adminlock'){viewing=null;setMode('home');}toast('Admin locked on this phone');}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('#admHomeBtn,#admOpenBtn,#admLeaveBtn');if(!t)return;e.preventDefault();if(t.id==='admLeaveBtn')admLeave();else admOpen();});
})();
