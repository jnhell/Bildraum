'use strict';
// Staging is served from the same origin as the live PWA. No app script runs
// before this namespace and the initial read-only metadata snapshot are ready.
(function(root){
 const prefix='__bildraum9alpha__:',dbPrefix='bildraum-stage9-';
 function scopedStorage(native,ns){
  const keys=()=>Array.from({length:native.length},(_,i)=>native.key(i)).filter(k=>k?.startsWith(ns)).map(k=>k.slice(ns.length));
  return Object.freeze({
   getItem:key=>native.getItem(ns+String(key)),
   setItem:(key,value)=>native.setItem(ns+String(key),String(value)),
   removeItem:key=>native.removeItem(ns+String(key)),
   key:i=>keys()[i]??null,
   get length(){return keys().length},
   clear:()=>keys().forEach(k=>native.removeItem(ns+k))
  });
 }
 function scopeDatabase(factory){
  const open=factory.open.bind(factory),remove=factory.deleteDatabase.bind(factory);
  return {openSource:open,api:Object.freeze({open:(name,...args)=>open(dbPrefix+String(name),...args),deleteDatabase:name=>remove(dbPrefix+String(name)),cmp:factory.cmp.bind(factory)})};
 }
 if(typeof module==='object'&&module.exports){module.exports={scopedStorage,scopeDatabase,prefix,dbPrefix};return}
 const status=document.getElementById('stageBootstrapStatus');
 async function sourceRead(open,name,store,keys){
  return new Promise((resolve,reject)=>{
   const r=open(name);let absent=false;
   r.onupgradeneeded=()=>{absent=true;r.transaction.abort()};
   r.onerror=()=>absent?resolve({}):reject(r.error);
   r.onblocked=()=>reject(Error('Lokaler Ausgangsspeicher ist blockiert.'));
   r.onsuccess=()=>{
    const db=r.result;
    if(!db.objectStoreNames.contains(store)){db.close();resolve({});return}
    const tx=db.transaction(store,'readonly'),table=tx.objectStore(store),out={};
    for(const key of keys){const q=table.get(key);q.onsuccess=()=>{if(q.result!==undefined)out[key]=q.result}}
    tx.oncomplete=()=>{db.close();resolve(out)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('Ausgangsdaten nicht lesbar.'))}
   };
  });
 }
 async function initialCopy(native,stage,source){
  if(stage.getItem('stage.seed.v1')==='done')return;
  const entries=new Map();
  // Only application metadata. No file handles, original images, offline flags
  // or credentials/API keys are duplicated into the isolated testing area.
  for(let i=0;i<native.length;i++){
   const k=native.key(i);
   if(!k||!/^bildraum[.:]/i.test(k)||/sync\.device|offline\.folders|film.*api|api.*key/i.test(k))continue;
   const v=native.getItem(k);if(v!==null)entries.set(k,v);
  }
  const records=['bildraum.recentFolders.v1','bildraum.library.v1'];
  const meta=['bildraum.ratings.v1','bildraum.folderTags.v1','bildraum.lastSaved.ratings.v1','bildraum.lastSaved.tags.v1'];
  const [folders,ratings]=await Promise.all([sourceRead(source,'bildraum-folders','folders',records),sourceRead(source,'bildraum-local','data',meta)]);
  for(const key of records)if(Object.hasOwn(folders,key)){
   const v=folders[key];
   entries.set(key,JSON.stringify(key===records[0]&&Array.isArray(v)?v.map(({handle,...r})=>r):v));
  }
  for(const key of meta)if(!entries.has(key)&&Object.hasOwn(ratings,key))entries.set(key,JSON.stringify(ratings[key]));
  // Isolated storage may run out of space; fail before running application code.
  const written=[];
  try{
   for(const [k,v] of entries){if(stage.getItem(k)!==null)continue;stage.setItem(k,v);written.push(k)}
   stage.setItem('stage.seed.v1','done');
  }catch(e){for(const k of written)stage.removeItem(k);throw Error('Zu wenig Browserspeicher für die getrennte Staging-Kopie. Live-Daten wurden nicht verändert.')}
 }
 async function start(){
  const native=root.localStorage,session=root.sessionStorage,db=scopeDatabase(root.indexedDB);
  const local=scopedStorage(native,prefix), tab=scopedStorage(session,prefix);
  Object.defineProperties(root,{localStorage:{value:local,configurable:true},sessionStorage:{value:tab,configurable:true},indexedDB:{value:db.api,configurable:true}});
  if(root.localStorage!==local||root.indexedDB!==db.api)throw Error('Der Test-Speicher konnte nicht isoliert werden.');
  root.BildraumStaging=Object.freeze({version:'9.0-alpha',readOnly:true});
  if(root.parent===root)await initialCopy(native,local,db.openSource);
  // Preserve the original script order, including the classic global bindings.
  let bootError=null;const capture=e=>{if(e.error)bootError=e.error};root.addEventListener('error',capture);
  for(const original of document.querySelectorAll('script[type="text/plain"][data-stage-script]')){
   const script=document.createElement('script');
   if(original.dataset.src){
    await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(Error('Datei fehlt: '+original.dataset.src));script.src=original.dataset.src;document.head.append(script)});
   }else{script.textContent=original.textContent;document.head.append(script)}
   if(bootError){root.removeEventListener('error',capture);throw bootError}
  }
  root.removeEventListener('error',capture);
  if(root.parent===root&&document.getElementById('driveExplorer')&&!root.BildraumExplorer)throw Error('Die neue Navigation wurde nicht geladen.');
  status?.remove();
  document.documentElement.classList.add('stage-ready');
  if(root.parent!==root)root.parent.postMessage({kind:'bildraum-stage-preview-ready'},location.origin);
 }
 start().catch(error=>{console.error('Bildraum Staging:',error);if(status){status.textContent='Staging konnte nicht sicher gestartet werden. '+error.message;status.setAttribute('role','alert')}});
})(globalThis);
