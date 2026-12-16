'use strict';
(()=>{
const dbReady=new Promise((resolve,reject)=>{const r=indexedDB.open('staging8-bildraum-sync-v1',1),timer=setTimeout(()=>reject(Error('Lokaler Synchronisationsspeicher antwortet nicht.')),15000);r.onupgradeneeded=()=>r.result.createObjectStore('accounts');r.onsuccess=()=>{clearTimeout(timer);resolve(r.result);};r.onerror=r.onblocked=()=>{clearTimeout(timer);reject(Error('Lokaler Synchronisationsspeicher nicht verfügbar'));};});dbReady.catch(()=>{});
async function store(owner,value){const db=await dbReady;return new Promise((resolve,reject)=>{const tx=db.transaction('accounts',value===undefined?'readonly':'readwrite'),s=tx.objectStore('accounts'),r=value===undefined?s.get(owner):s.put(value,owner);tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Synchronisationsspeicher nicht verfügbar'));});}

const slots=['upgrade-7.10','import','sync-0','sync-1','sync-2'];
const pointKey=slot=>'local:recovery:'+slot;
async function listPoints(){
 const db=await dbReady;
 const tx=db.transaction('accounts','readonly'),table=tx.objectStore('accounts');
 return Promise.all(slots.map(slot=>new Promise((resolve,reject)=>{
  const req=table.get(pointKey(slot)+':date');
  req.onsuccess=()=>resolve({slot,time:req.result||0});
  req.onerror=()=>reject(req.error);
 })));
}
function displayPoints(points){
 const list=$('recoveryList');
 list.replaceChildren();
 for(const {slot,time} of points.filter(p=>p.time).sort((a,b)=>b.time-a.time)){
  const button=document.createElement('button');
  button.type='button';
  button.className='small-action';
  const label=slot==='import'?'Vor Import':slot.startsWith('sync')?'Vor Abgleich':'Erste lokale Sicherung';
  button.textContent=label+' · '+new Date(time).toLocaleString('de-DE');
  button.onclick=async()=>{
   try{downloadMetadata(await store(pointKey(slot)));}
   catch{button.textContent='Sicherung konnte nicht gelesen werden';}
  };
  list.append(button);
 }
 $('recoveryPoints').hidden=!list.childElementCount;
}
async function backup(reason){
 try{
  await Promise.all([storageReady,tagsReady,recentReady]);
  const points=await listPoints();
  displayPoints(points);
  await Metadata.ready();
  if(reason==='upgrade-7.10'&&points[0].time)return true;
  const data=Metadata.payload();
  if(!data.folders.length&&!Object.keys(data.ratings).length&&!Object.keys(data.folderTags).length&&!Object.keys(data.library.albums).length&&!data.library.groups.length)return true;
  const slot=reason==='sync'?points.slice(2).sort((a,b)=>a.time-b.time)[0].slot:reason;
  const db=await dbReady;
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('accounts','readwrite'),table=tx.objectStore('accounts');
   tx.oncomplete=resolve;
   tx.onabort=()=>reject(tx.error);
   table.put(data,pointKey(slot));
   table.put(data.savedAt,pointKey(slot)+':date');
  });
  displayPoints(await listPoints());
  return true;
 }catch(error){console.warn('Bildraum recovery:',error);return false;}
}
const upgradePoint=backup('upgrade-7.10');

window.BildraumSync={backup,schedule(){},render(){},busy:()=>false};
})();