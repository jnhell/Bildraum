'use strict';
(() => {
const MiB=1048576,soft=160*MiB,hard=512*MiB,entryMax=4*MiB;
let pins=Object.create(null),queue=Promise.resolve(),revision=0;
try{pins=JSON.parse(localStorage.getItem('bildraum.offline.folders.v1')||'{}')||{};}catch{}
const dbReady=new Promise((resolve,reject)=>{const r=indexedDB.open('bildraum-screen-v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('images',{keyPath:'key'});r.result.createObjectStore('meta',{keyPath:'key'});};r.onsuccess=()=>resolve(r.result);r.onerror=r.onblocked=()=>reject(Error('Bildspeicher nicht verfügbar'));});dbReady.catch(()=>{});
function tx(mode,fn){return dbReady.then(db=>new Promise((resolve,reject)=>{const t=db.transaction(['images','meta'],mode),s=t.objectStore('images'),m=t.objectStore('meta');let r;try{r=fn(s,m);}catch(e){reject(e);return;}t.oncomplete=()=>resolve(r?.result);t.onerror=t.onabort=()=>reject(t.error||Error('Bildspeicher nicht verfügbar'));}));}
const key=(folder,p)=>p.driveId?JSON.stringify([folder,p.driveId,p.driveVersion,...(window.BildraumRaw?.isRaw(p.name)?['rw2-preview-v2']:[])]):JSON.stringify([folder,'local',p.key]);
function pinned(folder){return Object.prototype.hasOwnProperty.call(pins,folder)&&pins[folder]===true;}
function pin(folder,on){if(on)pins[folder]=true;else delete pins[folder];try{localStorage.setItem('bildraum.offline.folders.v1',JSON.stringify(pins));}catch{}}
async function get(folder,p){try{const k=key(folder,p),r=await tx('readonly',s=>s.get(k));if(!(r?.blob instanceof Blob)||!r.blob.size)return null;if(Date.now()-r.used>3600000){void tx('readwrite',(s,m)=>{const req=m.get(k);req.onsuccess=()=>{if(req.result){req.result.used=Date.now();m.put(req.result);}};return req;}).catch(()=>{});}return r.blob;}catch{return null;}}
async function inventory(){const db=await dbReady;return new Promise((resolve,reject)=>{const t=db.transaction('meta','readonly'),r=t.objectStore('meta').openCursor(),out=[];r.onsuccess=()=>{const c=r.result;if(c){const {key,folder,bytes,used}=c.value;out.push({key,folder,bytes,used});c.continue();}};t.oncomplete=()=>resolve(out);t.onerror=t.onabort=()=>reject(t.error);});}
function put(folder,p,blob){if(!(blob instanceof Blob)||!blob.size||blob.size>entryMax)return Promise.resolve(false);const k=key(folder,p),rev=revision;const task=queue.catch(()=>{}).then(async()=>{if(rev!==revision)return false;const rows=await inventory();let total=rows.reduce((n,r)=>n+(r.key===k?0:r.bytes),0)+blob.size;let loose=rows.reduce((n,r)=>n+(r.key!==k&&!pinned(r.folder)?r.bytes:0),pinned(folder)?0:blob.size);const remove=[];for(const r of rows.filter(r=>r.key!==k&&!pinned(r.folder)).sort((a,b)=>a.used-b.used)){if(total<=hard&&loose<=soft)break;remove.push(r.key);total-=r.bytes;loose-=r.bytes;}if(total>hard||loose>soft||rev!==revision)return false;await tx('readwrite',(s,m)=>{for(const k of remove){s.delete(k);m.delete(k);}const meta={key:k,folder,bytes:blob.size,used:Date.now()};m.put(meta);return s.put({...meta,blob});});return true;}).catch(()=>false);queue=task;return task;}
async function resize(blob,edge=1440){
 let im,url='',bitmap=false;
 try{if(typeof createImageBitmap==='function'){try{im=await createImageBitmap(blob);bitmap=true;}catch{}}
 if(!im){url=URL.createObjectURL(blob);im=new Image();im.src=url;await decodeOriginal(im);}
 const w=im.width||im.naturalWidth,h=im.height||im.naturalHeight;if(!w||!h)throw Error('Bild nicht lesbar');
 const scale=Math.min(1,edge/Math.max(w,h));if(scale===1&&blob.size<=400000&&/^image\/(?:jpeg|png|webp)$/.test(blob.type))return blob;
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));const ctx=c.getContext('2d',{alpha:false});if(!ctx)throw Error('Bildverarbeitung nicht verfügbar');ctx.drawImage(im,0,0,c.width,c.height);
 return await new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),5000);c.toBlob(b=>{clearTimeout(timer);resolve(b);},'image/jpeg',.84);});
 }catch{return null;}finally{if(bitmap)im?.close?.();if(url)URL.revokeObjectURL(url);}
}
async function clear(folder){revision++;const task=queue.catch(()=>{}).then(async()=>{try{if(folder){const rows=await inventory();await tx('readwrite',(s,m)=>{for(const r of rows)if(r.folder===folder){s.delete(r.key);m.delete(r.key);}});pin(folder,false);}else{await tx('readwrite',(s,m)=>{m.clear();return s.clear();});pins=Object.create(null);try{localStorage.removeItem('bildraum.offline.folders.v1');}catch{}}return true;}catch{return false;}});queue=task;return task;}
async function count(folder,items){try{const rows=await inventory(),keys=new Set(rows.filter(r=>r.folder===folder).map(r=>r.key));return items.filter(p=>keys.has(key(folder,p))).length;}catch{return 0;}}
async function size(folder=null){try{return (await inventory()).reduce((n,r)=>n+(!folder||r.folder===folder?r.bytes:0),0);}catch{return 0;}}
function reconcile(folder,items){const keys=new Set(items.map(p=>key(folder,p))),rev=revision;const task=queue.catch(()=>{}).then(async()=>{if(rev!==revision)return;const rows=await inventory();if(rev!==revision)return;await tx('readwrite',(s,m)=>{for(const r of rows)if(r.folder===folder&&!keys.has(r.key)){s.delete(r.key);m.delete(r.key);}});}).catch(()=>{});queue=task;return task;}
async function available(){try{return new Set((await inventory()).map(r=>r.key));}catch{return new Set();}}
window.BildraumMedia={get,put,resize,clear,count,size,pinned,pin,reconcile,available,key};
})();