'use strict';
(() => {
const marker='bildraum-metadata-v1', limit=12*1024*1024, wait=1800;
let timer=0,running=false,again=false,retries=0,retryTimer=0,message='Tags und Bewertungen werden lokal gespeichert.', lastOwner='', lastError='';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const map=()=>Object.create(null);
const key=(...parts)=>JSON.stringify(parts);
const device=(()=>{try{let d=localStorage.getItem('bildraum.sync.device.v1');if(!d){d=crypto.randomUUID();localStorage.setItem('bildraum.sync.device.v1',d);}return d;}catch{return crypto.randomUUID();}})();
const dbReady=new Promise((resolve,reject)=>{const r=indexedDB.open('bildraum-sync-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('accounts');r.onsuccess=()=>resolve(r.result);r.onerror=r.onblocked=()=>reject(Error('Lokaler Synchronisationsspeicher nicht verfügbar'));});dbReady.catch(()=>{});
async function store(owner,value){const db=await dbReady;return new Promise((resolve,reject)=>{const tx=db.transaction('accounts',value===undefined?'readonly':'readwrite'),s=tx.objectStore('accounts'),r=value===undefined?s.get(owner):s.put(value,owner);tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Synchronisationsspeicher nicht verfügbar'));});}
function status(){const session=window.BildraumDrive?.syncSession();if(!navigator.onLine)return 'Offline · Änderungen bleiben lokal gespeichert.';if(!session)return lastOwner?'Lokal gespeichert · bei Verbindung wird synchronisiert.':'Tags und Bewertungen werden lokal gespeichert.';if(!session.canAppData)return 'Automatische Sicherung erlauben · bisher lokal gespeichert.';return message;}
function render(){const el=$('syncNavStatus'),text=status(),session=window.BildraumDrive?.syncSession();$('accountStorageNote').textContent=text;const manual=$('syncNow');if(manual){manual.disabled=running||!session?.canAppData||!navigator.onLine;manual.textContent=running?'Wird synchronisiert …':'Jetzt synchronisieren';}const detail=$('syncDetail');if(detail){detail.textContent=lastError;detail.hidden=!lastError;}if(el){const known=!!session||recentFolders.some(r=>r.driveId);el.hidden=!known;el.textContent=!navigator.onLine?'Offline · lokal gespeichert':running?'Synchronisiere …':text.startsWith('Alles synchronisiert')?'Synchronisiert':!session?'Lokal · Drive getrennt':!session.canAppData?'Lokal gespeichert':text.startsWith('Lokal gespeichert')?'Abgleich ausstehend':'Lokal gespeichert';el.title=text;}}
function say(s){message=s;render();}
function snapshot(owner){
 const out=map(),prefix='drive:'+owner+':',ids=new Set(recentFolders.filter(r=>r.driveAccount===owner&&r.id===prefix+r.driveId).map(r=>r.id));
 for(const id of Object.keys(folderTags))if(id.startsWith(prefix))ids.add(id);
 for(const id of ids){
  const rec=recentFolders.find(r=>r.id===id),r=folderTags[metadataFolder(id)];
  if(rec){out[key('folder',id)]={name:rec.name,driveId:rec.driveId};if(rec.prefs){const {sort,randomSeed,filter,threshold,orientation,dates,single,gap}=rec.prefs;out[key('prefs',id)]={sort,randomSeed,filter,threshold,orientation,dates,single,gap};}}
  if(!r)continue;
  for(const t of r.tags)out[key('tag',id,t.id)]=t.name;
  for(const [k,ts] of Object.entries(r.images))for(const t of ts)out[key('assign',id,k,t)]=true;
  for(const [k,n] of Object.entries(r.ratingStates))out[key('rating',id,k)]=n;
  if(r.identity){for(const [k,v] of Object.entries(r.identity.aliases||{}))out[key('alias',id,k)]=v;for(const [k,v] of Object.entries(r.identity.hashes||{}))out[key('hash',id,k)]=v;}
 }
 for(const [k,n] of Object.entries(ratings)){try{if(JSON.parse(k)[0].startsWith(prefix))out[key('direct',k)]=n;}catch{}}
 return out;
}
function validEntry(k,v,owner){
 let p;try{p=JSON.parse(k);}catch{return false;}if(!Array.isArray(p)||typeof p[0]!=='string'||p.some(x=>typeof x!=='string'||x.length>4096))return false;
 const prefix='drive:'+owner+':',kind=p[0],id=p[1],n=p.length;
 if(kind==='direct'){if(n!==2||!validRatingKey(id)||!JSON.parse(id)[0].startsWith(prefix))return false;return v===null||Number.isInteger(v)&&v>=1&&v<=5;}
 if(typeof id!=='string'||!id.startsWith(prefix)||!/^[A-Za-z0-9_-]{1,200}$/.test(id.slice(prefix.length)))return false;
 if(kind==='folder')return n===2&&(v===null||v&&typeof v.name==='string'&&v.name.length<=1024&&v.driveId===id.slice(prefix.length));
 if(kind==='prefs')return n===2&&(v===null||v&&typeof v==='object'&&!Array.isArray(v));
 if(kind==='tag')return n===3&&(v===null||typeof v==='string'&&!!normalTag(v));
 if(kind==='assign')return n===4&&validRatingKey(p[2])&&(v===null||v===true);
 if(kind==='rating')return n===3&&validRatingKey(p[2])&&(v===null||Number.isInteger(v)&&v>=0&&v<=5);
 if(kind==='alias')return n===3&&validRatingKey(p[2])&&(v===null||validRatingKey(v)&&v.startsWith('["bildraum:'));
 if(kind==='hash')return n===3&&/^[a-f0-9]{64}$/.test(p[2])&&(v===null||validRatingKey(v)&&v.startsWith('["bildraum:'));
 return false;
}
function newer(a,b){return !b||a.t>b.t||a.t===b.t&&a.id>b.id;}
function merge(target,entries,owner){for(const [k,e] of Object.entries(entries||{})){if(!e||!Number.isSafeInteger(e.t)||e.t<0||typeof e.id!=='string'||e.id.length>200||!validEntry(k,e.v,owner))throw Error('Ungültige Synchronisationsdaten');if(newer(e,target[k]))target[k]=e;}return target;}
function changes(before,after,stamp,id){const out=map();for(const k of new Set([...Object.keys(before||{}),...Object.keys(after)])){if(!own(after,k)){if(own(before||{},k))out[k]={v:null,t:stamp,id};}else if(!own(before||{},k)||!equal(before[k],after[k]))out[k]={v:after[k],t:stamp,id};}return out;}
// Persist duplicate-tag reconciliation in the existing v1 register format.
// The newest assignment or removal wins, including removals on the canonical ID.
function normalizeDuplicates(owner,registers,stamp,eventId){
 const byName=new Map(),remaps=new Map(),out=map(),prefix='drive:'+owner+':';
 for(const [k,e] of Object.entries(registers)){const [kind,folder,id]=JSON.parse(k);if(kind!=='tag'||!folder.startsWith(prefix)||e.v===null)continue;const norm=key(folder,normalTag(e.v).toLocaleLowerCase('de'));if(!byName.has(norm))byName.set(norm,[]);byName.get(norm).push(id);}
 for(const [k,ids] of byName){if(ids.length<2)continue;const [folder]=JSON.parse(k);ids.sort((a,b)=>a<b?-1:a>b?1:0);const canonical=ids[0];for(const id of ids){remaps.set(key(folder,id),canonical);if(id!==canonical)out[key('tag',folder,id)]={v:null,t:stamp,id:eventId};}}
 if(!remaps.size)return out;
 const best=new Map();
 for(const [k,e] of Object.entries(registers)){const [kind,folder,photo,tag]=JSON.parse(k);if(kind!=='assign')continue;const canonical=remaps.get(key(folder,tag));if(!canonical)continue;const target=key('assign',folder,photo,canonical);if(newer(e,best.get(target)))best.set(target,e);if(tag!==canonical&&e.v!==null)out[k]={v:null,t:stamp,id:eventId};}
 for(const [k,e] of best){const current=registers[k];if((current?.v??null)!==e.v)out[k]={v:e.v,t:stamp,id:eventId};}
 return out;
}
function apply(owner,registers){
 const prefix='drive:'+owner+':',byFolder=new Map(),direct=map();
 for(const [k,e] of Object.entries(registers)){const [kind,id,a,b]=JSON.parse(k),v=e.v;if(kind==='direct'){direct[id]=v;continue;}if(!byFolder.has(id))byFolder.set(id,[]);byFolder.get(id).push([kind,a,b,v]);}
 for(const [k,v] of Object.entries(direct)){if(v===null)delete ratings[k];else ratings[k]=v;}
 for(const [id,rows] of byFolder){
  const old=folderTags[metadataFolder(id)],r=cleanTagRecord(old),tagMap=new Map(r.tags.map(t=>[t.id,t.name])),assign=map();
  for(const [k,ts] of Object.entries(r.images))assign[k]=new Set(ts);
  let rec=recentFolders.find(x=>x.id===id),folderChange=rows.find(x=>x[0]==='folder');
  if(folderChange){const v=folderChange[3];if(v===null){if(id!==currentFolderId)recentFolders=recentFolders.filter(x=>x.id!==id);}else if(!rec){rec={id,name:v.name,driveId:v.driveId,driveAccount:owner,handle:null,prefs:null,count:null};recentFolders.push(rec);}else rec.name=v.name;}
  for(const [kind,a,b,v] of rows){
   if(kind==='prefs'&&rec&&v){const p={};if(['newest','oldest','nameAsc','nameDesc','random'].includes(v.sort))p.sort=v.sort;if(Number.isInteger(v.randomSeed))p.randomSeed=v.randomSeed;if(['all','eq','min','max'].includes(v.filter))p.filter=v.filter;if(/^[0-5]$/.test(String(v.threshold)))p.threshold=String(v.threshold);if(['all','portrait','landscape'].includes(v.orientation))p.orientation=v.orientation;if(typeof v.dates==='boolean')p.dates=v.dates;if(typeof v.single==='boolean')p.single=v.single;if(Number.isFinite(v.gap))p.gap=Math.max(0,Math.min(48,v.gap));rec.prefs={...rec.prefs,...p};}
   if(kind==='tag'){if(v===null)tagMap.delete(a);else tagMap.set(a,v);}
   if(kind==='assign'){if(!assign[a])assign[a]=new Set();if(v===null)assign[a].delete(b);else assign[a].add(b);}
   if(kind==='rating'){const ownReg=registers[key('rating',id,a)],directReg=registers[key('direct',a)];const value=directReg&&newer(directReg,ownReg)?directReg.v:v;if(value===null){delete r.ratingStates[a];delete ratings[a];}else{r.ratingStates[a]=value;if(value)ratings[a]=value;else delete ratings[a];}}
   if(kind==='alias'||kind==='hash'){r.identity ||= {aliases:map(),hashes:map()};const target=kind==='alias'?r.identity.aliases:r.identity.hashes;if(v===null)delete target[a];else target[a]=v;}
  }
  // Coalesce independently created tags of the same name without losing their assignments.
  const names=new Map(),remap=new Map();r.tags=[];
  for(const [id,name] of [...tagMap].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)){const norm=normalTag(name).toLocaleLowerCase('de');if(names.has(norm))remap.set(id,names.get(norm));else{names.set(norm,id);r.tags.push({id,name:normalTag(name)});}}
  const valid=new Set(r.tags.map(t=>t.id));
  // Keep the device's tag grouping when an equivalent ID is retired by reconciliation.
  for(const t of old?.tags||[]){if(valid.has(t.id))continue;const dest=remap.get(t.id)||names.get(normalTag(t.name).toLocaleLowerCase('de')),group=r.tagGroupOf?.[t.id];if(dest&&group&&!r.tagGroupOf[dest])r.tagGroupOf[dest]=group;}
  r.images=map();for(const [k,ts] of Object.entries(assign)){const a=[...new Set([...ts].map(t=>remap.get(t)||t).filter(t=>valid.has(t)))];if(a.length)r.images[k]=a;}
  r.include=r.include.map(t=>remap.get(t)||t).filter(t=>valid.has(t));r.exclude=r.exclude.map(t=>remap.get(t)||t).filter(t=>valid.has(t));r.updatedAt=Math.max(r.updatedAt,Date.now());
  if(rows.some(x=>['tag','assign','rating','alias','hash'].includes(x[0])))folderTags[metadataFolder(id)]=cleanTagRecord(r);
 }
 saveRatings(false);persistTags(false);void persistRecents();renderRecents();if(!atHome&&!loading&&!active)applyFilter(false);if(active)updateRatingPanel();if(!$('filterPanel').hidden)renderTagSettings();
}
function session(owner){const s=window.BildraumDrive?.syncSession();if(!s||s.owner!==owner||!s.canAppData||!navigator.onLine)throw Error('Verbindung erneuern');return s;}
async function req(owner,path,params={},options={}){session(owner);const r=await window.BildraumDrive.syncRequest(path,params,undefined,false,options);session(owner);return r;}
async function list(owner){let pageToken='',files=[];do{const r=await req(owner,'files',{spaces:'appDataFolder',q:"appProperties has { key='bildraumSync' and value='"+marker+"' }",fields:'nextPageToken,files(id,size,appProperties)',pageSize:1000,...(pageToken?{pageToken}:{})});files.push(...(r.files||[]));pageToken=r.nextPageToken||'';}while(pageToken);return files;}
async function upload(owner,entries,eventId){
 const payload=JSON.stringify({format:marker,owner,entries});if(new Blob([payload]).size>limit)throw Error('Änderungspaket zu groß');
 const boundary='bildraum_'+crypto.randomUUID().replaceAll('-',''),meta={name:'bildraum-sync-'+eventId+'.json',parents:['appDataFolder'],mimeType:'application/json',appProperties:{bildraumSync:marker,event:eventId}};
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',JSON.stringify(meta),'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n',payload,'\r\n--'+boundary+'--\r\n']);
 await req(owner,'https://www.googleapis.com/upload/drive/v3/files',{uploadType:'multipart',fields:'id'},{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
}
async function run(owner){
 await Promise.all([storageReady,tagsReady,recentReady]);session(owner);
 const state=await store(owner)||{base:null,registers:map(),seen:[],clock:0};
 const registers=map();merge(registers,state.registers,owner);
 const initial=snapshot(owner),seen=new Set(state.seen||[]),files=await list(owner);
 for(const f of files){if(seen.has(f.id))continue;if(!/^[A-Za-z0-9_-]{1,200}$/.test(f.id)||Number(f.size)>limit)throw Error('Synchronisationsdatei nicht lesbar');const p=await req(owner,'files/'+f.id,{alt:'media'});if(p?.format!==marker||p.owner!==owner||!p.entries||Array.isArray(p.entries))throw Error('Ungültige Synchronisationsdatei');merge(registers,p.entries,owner);seen.add(f.id);}
 session(owner);
 const now=snapshot(owner),id=device+'-'+crypto.randomUUID(),maxTime=Object.values(registers).reduce((n,e)=>Math.max(n,e.t),state.clock||0),stamp=Math.max(Date.now(),maxTime+1);
 // First import is additive: never infer deletions from a device with no prior baseline.
 const seed=state.base===null?changes(map(),initial,0,id):changes(state.base,initial,stamp,id);
 const edits=changes(initial,now,stamp,id);Object.assign(seed,edits);
 if(Object.keys(seed).length){await upload(owner,seed,id);merge(registers,seed,owner);}
 session(owner);const cleanupId=device+'-'+crypto.randomUUID(),cleanup=normalizeDuplicates(owner,registers,stamp+1,cleanupId);if(Object.keys(cleanup).length){await upload(owner,cleanup,cleanupId);merge(registers,cleanup,owner);}
 session(owner);
 // Capture any edits made while the network request was running; retry instead of overwriting.
 if(!equal(now,snapshot(owner))){again=true;return;}
 const prior=snapshot(owner);
 // Preserve the first pre-sync state, rather than overwriting the recovery copy each cycle.
 if(state.base===null&&Object.keys(prior).length&&!await store(owner+':recovery'))await store(owner+':recovery',{at:Date.now(),data:prior});
 session(owner);if(!equal(now,snapshot(owner))){again=true;return;}
 const remoteChanged=Object.entries(registers).some(([k,e])=>!equal(state.registers?.[k],e)&& (e.v===null?own(now,k):!equal(now[k],e.v)));
 if(remoteChanged)apply(owner,registers);
 const base=snapshot(owner);
 await Promise.all([saveQueue.catch(()=>{}),tagQueue.catch(()=>{}),recentQueue.catch(()=>{})]);
 if(storageType==='none'||tagWriteFailed)throw Error('Lokaler Speicher nicht verfügbar');
 await store(owner,{base,registers,seen:[...seen],clock:stamp+1});
 retries=0;lastError='';clearTimeout(retryTimer);say('Alles synchronisiert · '+new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));
}
async function sync(){
 if(running){again=true;return;}const s=window.BildraumDrive?.syncSession();if(!s||!s.canAppData||!navigator.onLine){say(status());return;}
 lastOwner=s.owner;running=true;say('Wird synchronisiert …');
 try{if(navigator.locks?.request)await navigator.locks.request('bildraum-sync-'+s.owner,()=>run(s.owner));else await run(s.owner);}
 catch(e){lastError=String(e?.message||'Unbekannter Fehler').slice(0,180);say('Lokal gespeichert · Synchronisation ausstehend.');console.warn('Bildraum sync:',e);if(navigator.onLine&&window.BildraumDrive?.syncSession()?.canAppData&&!document.hidden){clearTimeout(retryTimer);retries++;retryTimer=setTimeout(()=>schedule(0),Math.min(60000,3000*2**Math.min(retries,5)));}}
 finally{running=false;render();if(again){again=false;schedule();}}
}
function schedule(delay=wait){if(delay===wait&&!running&&window.BildraumDrive?.syncSession()?.canAppData)say('Lokal gespeichert · Synchronisation ausstehend.');if(timer&&delay!==0)return;clearTimeout(timer);timer=setTimeout(()=>{timer=0;void sync();},delay);}
window.BildraumSync={schedule,status,render,busy:()=>running};
$('syncNow').onclick=()=>{lastError='';schedule(0);};
void recentReady.then(render);
window.addEventListener('online',()=>{retries=0;render();schedule(0);});window.addEventListener('offline',render);window.addEventListener('focus',()=>schedule(300));document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(300);});
setInterval(()=>{if(!document.hidden&&window.BildraumDrive?.syncSession()?.canAppData)schedule(0);},60000);
})();