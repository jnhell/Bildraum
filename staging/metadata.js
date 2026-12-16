'use strict';
// Preserve v1 keys. Compare the last value read by this window before writing.
const Metadata=(()=>{
 const expected=new Map(), failures=new Set();
 let queue=Promise.resolve(),pending=0,broken=false,conflict=false,retry=0,timer;
 const keys=()=>[storageKey,tagStorageKey];
 const busy=()=>pending>0;
 function problem(){
  if(conflict)return 'Anderes Fenster hat Daten geändert. Ungesicherte Änderungen exportieren und Bildraum neu laden.';
  if(broken)return 'Gespeicherte Daten nicht lesbar. Änderungen und Sync pausiert.';
  if(failures.size)return 'Speichern fehlgeschlagen. Änderungen sind noch nicht gesichert.';
  return '';
 }
 function warn(){
  storageStatus(problem(),true);
  window.BildraumSync?.render();
 }
 function invalid(){broken=true;warn();}
 function remember(key,raw){
  expected.set(key,raw??null);
  return raw==null?null:JSON.parse(raw);
 }
 function compare(key,raw){
  if(!expected.has(key)||expected.get(key)!==(raw??null)){
   conflict=true;
   warn();
   throw Error(problem());
  }
 }
 function localCheck(){
  for(const key of keys())compare(key,localStorage.getItem('staging8:' + key));
 }
 function idbCheck(writes,notify){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('data',writes?'readwrite':'readonly'),s=tx.objectStore('data');
   tx.oncomplete=resolve;
   tx.onabort=()=>reject(tx.error||Error(problem()));
   for(const key of keys()){
    const request=s.get(key);
    request.onsuccess=()=>{
     try{
      compare(key,JSON.stringify(request.result));
      if(writes?.has(key))s.put(JSON.parse(writes.get(key)),key);
     }catch{tx.abort();}
    };
   }
   if(notify)s.put(notify.time,lastSavedKeys[notify.kind]);
  });
 }
 async function ready(){
  await queue;
  if(problem()||busy()||storageType==='none')throw Error(problem()||'Speichern ausstehend');
  if(storageType==='local')localCheck();
  else await idbCheck();
  if(problem()||busy())throw Error(problem()||'Speichern ausstehend');
 }
 function write(kind,notify=false){
  if(broken||conflict){warn();return Promise.resolve(false);}
  const writes=new Map();
  if(kind!=='tags')writes.set(storageKey,JSON.stringify(ratings));
  if(kind!=='ratings')writes.set(tagStorageKey,JSON.stringify(folderTags));
  pending++;
  const stamp=notify?{kind:kind==='tags'?'tags':'ratings',time:Date.now()}:null;
  async function commit(){
   if(conflict||broken)throw Error(problem());
   if(storageType==='local'){
    localCheck();
    const changed=[];
    try{
     for(const [key,value] of writes){
      if(expected.get(key)===value)continue;
      localStorage.setItem('staging8:' + key,value);
      changed.push(key);
     }
    }catch(error){
     for(const key of changed){
      const old=expected.get(key);
      if(localStorage.getItem('staging8:' + key)!==writes.get(key))continue;
      if(old===null)localStorage.removeItem('staging8:' + key);else localStorage.setItem('staging8:' + key,old);
     }
     throw error;
    }
    for(const [key,value] of writes)expected.set(key,value);
   }else if(storageType==='idb'){
    await idbCheck(writes,stamp);
    for(const [key,value] of writes)expected.set(key,value);
   }else throw Error('Speicher nicht verfügbar');
  }
  async function save(){
   let ok=false;
   try{
    if(navigator.locks?.request)await navigator.locks.request('staging8-bildraum-metadata-write',commit);
    else await commit();
    for(const key of writes.keys())failures.delete(key);
    ok=true;
   }catch{
    for(const key of writes.keys())failures.add(key);
    if(!conflict&&!broken&&retry<3){
     clearTimeout(timer);
     timer=setTimeout(()=>{if(failures.size)write('both');},2000*2**retry++);
    }
   }finally{pending--;}
   tagWriteFailed=failures.has(tagStorageKey);
   if(problem()){warn();if(tagWriteFailed)showTagStorageWarning();}
   else if(ok){
    retry=0;
    clearTimeout(timer);
    storageStatus('Bewertungen und Tags lokal gespeichert.');
    if(stamp){
     if(storageType==='local')writeLocalSaved(stamp.kind);
     else showSaved(stamp.time);
    }
    window.BildraumSync?.schedule();
   }
   return ok;
  }
  queue=queue.then(save,save);
  return queue;
 }
 function rate(photo,n){
  const key=metadataKey(photo);
  if(n)ratings[key]=n;else delete ratings[key];
  if(currentFolderId)tagRecord(true).ratingStates[key]=n;
 }
 function payload(){
  return {format:'bildraum-backup',version:1,savedAt:Date.now(),ratings,folderTags,library,
   folders:recentFolders.map(({id,name,prefs,count,driveId,driveAccount,selection})=>
    ({id,name,prefs,count,selection:!!selection,...(driveId?{driveId,driveAccount}:{})}))};
 }
 return {remember,invalid,problem,busy,ready,write,rate,payload,blocked:()=>broken||conflict};
})();
