'use strict';
(() => {
 const rootName='bildraum-collab-stage-private-albums-v1';
 const available=()=>typeof navigator.storage?.getDirectory==='function';
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
 const root=async(create=false)=>(await navigator.storage.getDirectory()).getDirectoryHandle(rootName,{create});
 const album=async(id,create=false)=>(await root(create)).getDirectoryHandle(await hash(id),{create});
 async function manifest(dir){
  try{
   const data=JSON.parse(await (await (await dir.getFileHandle('manifest.json')).getFile()).text());
   return data?.version===1&&/^copy-[a-f0-9-]+$/.test(data.copy)&&Array.isArray(data.items)?data:null;
  }catch{return null;}
 }
 async function write(dir,name,blob){
  const handle=await dir.getFileHandle(name,{create:true}),writer=await handle.createWritable();
  try{await writer.write(blob);await writer.close();}
  catch(e){try{await writer.abort();}catch{}throw e;}
 }
 async function read(dir,name){return (await dir.getFileHandle(name)).getFile();}
 async function remove(dir,name){try{await dir.removeEntry(name,{recursive:true});}catch(e){if(e.name!=='NotFoundError')throw e;}}
 let job=null,lastFolder=null,renderEpoch=0;
 const manifests=new Map();
 async function info(id){
  if(!available())return null;
  try{return await manifest(await album(id));}catch{return null;}
 }
 async function restore(id){
  if(!available())return [];
  try{
   const folder=await album(id),data=await manifest(folder);if(!data)return [];
   const dir=await folder.getDirectoryHandle(data.copy),out=[];
   for(const [i,p] of data.items.entries()){
    if(typeof p.key!=='string'||typeof p.name!=='string')throw Error('Kopie beschädigt');
    const blob=await read(dir,i+'.image');
    if(blob.size!==p.bytes)throw Error('Kopie unvollständig');
    const thumb=await read(dir,i+'.thumb');
    if(!thumb.size)throw Error('Vorschau fehlt');
    let rawFile=null;if(p.rawCompanion&&p.rawBytes){const raw=await read(dir,i+'.raw');if(raw.size!==p.rawBytes)throw Error('RAW-Kopie unvollständig');rawFile=new File([raw],p.rawCompanion.name,{type:'application/octet-stream',lastModified:p.rawCompanion.lastModified});}
    out.push({...p,rawFile,file:new File([blob],p.name,{type:p.type,lastModified:p.modified}),privateCopy:true,thumb:new Blob([await thumb.arrayBuffer()],{type:p.thumbType})});
   }
   manifests.set(id,data);
   return out;
  }catch{return [];}
 }
 function same(p,m){return p.key===m.key&&(!p.driveId||p.driveVersion===m.driveVersion);}
 async function get(id,p){
  if(!available()||!id)return null;
  try{
   let data=manifests.get(id);
   if(data===undefined){data=await info(id);manifests.set(id,data);}
   if(!data)return null;
   const i=data.items.findIndex(m=>same(p,m));if(i<0)return null;
   const dir=await (await album(id)).getDirectoryHandle(data.copy),blob=await read(dir,i+'.image'),m=data.items[i];
   return blob.size===m.bytes?new File([blob],m.name,{type:m.type,lastModified:m.modified}):null;
  }catch{return null;}
 }
 async function getRaw(id,p){
  if(!available()||!id||!p.rawCompanion)return null;
  try{const data=manifests.get(id)??await info(id);if(!data)return null;const i=data.items.findIndex(m=>same(p,m)&&m.rawCompanion?.name===p.rawCompanion.name&&m.rawCompanion?.driveVersion===p.rawCompanion.driveVersion&&m.rawCompanion?.lastModified===p.rawCompanion.lastModified&&m.rawCompanion?.size===p.rawCompanion.size&&m.rawBytes);if(i<0)return null;
   const dir=await (await album(id)).getDirectoryHandle(data.copy),blob=await read(dir,i+'.raw');return blob.size===data.items[i].rawBytes?blob:null;
  }catch{return null}
 }
 async function original(p,id){
  if(p.file instanceof Blob&&p.file.size)return p.file;
  const stored=await get(id,p);if(stored)return stored;
  if(p.driveId)return window.BildraumDrive.privateOriginal(p);
  const src=await resolveOriginal(p);
  if(src&&p.file instanceof Blob)return p.file;
  throw Error('Original nicht verfügbar. Ordner erneut freigeben.');
 }
 const format=bytes=>bytes>=1073741824?(bytes/1073741824).toLocaleString('de-DE',{maximumFractionDigits:2})+' GB':(bytes/1048576).toLocaleString('de-DE',{maximumFractionDigits:1})+' MB';
 function alive(run){return job===run&&!run.cancelled&&run.id===currentFolderId&&run.epoch===selectionEpoch&&run.revision===cacheRevision&&!atHome;}
 function validate(run){if(!alive(run))throw Error('Speichern abgebrochen. Die bisherige Kopie bleibt erhalten.');}
 async function save(){
  if(job||!currentFolderId||atHome||processing||loading||syncing||!allPhotos.length)return;
  const run={id:currentFolderId,epoch:selectionEpoch,revision:cacheRevision,photos:allPhotos.slice(),done:0,bytes:0,cancelled:false};
  job=run;let folder,copy,committed=false;
  try{
   await render();
   // Persistence is a browser hint, not a guarantee.
   try{await navigator.storage.persist?.();}catch{}
   validate(run);folder=await album(run.id,true);
   copy='copy-'+crypto.randomUUID();
   const dir=await folder.getDirectoryHandle(copy,{create:true}),items=[];
   for(const [i,p] of run.photos.entries()){
    validate(run);
    const blob=await original(p,run.id);
    validate(run);
    if(!(blob instanceof Blob)||!blob.size)throw Error('Original von '+p.name+' nicht verfügbar.');
    const thumb=p.thumb?.size?p.thumb:await window.BildraumMedia.resize(await BildraumRaw.display(blob,p.name),400);
    if(!thumb?.size)throw Error('Vorschau von '+p.name+' nicht verfügbar.');
    validate(run);await write(dir,i+'.image',blob);await write(dir,i+'.thumb',thumb);
    let rawBytes=0;if(p.rawCompanion&&!BildraumRaw.matchingRaw(p,run.photos)){const raw=await BildraumRaw.original(p);validate(run);await write(dir,i+'.raw',raw);rawBytes=raw.size;}
    const {key,name,modified,ratio,takenAt,driveId,driveVersion,driveSize,sha256,rawCompanion,rawPreviewVersion,driveMetadata}=p;
    items.push({key,name,modified,ratio,takenAt,driveId,driveVersion,driveSize,sha256,rawCompanion,rawPreviewVersion,driveMetadata,rawBytes,type:blob.type,thumbType:thumb.type,bytes:blob.size});
    run.done++;run.bytes+=blob.size+thumb.size+rawBytes;paintJob(run);
   }
   validate(run);
   if(run.photos.length!==allPhotos.length||run.photos.some(p=>!allPhotos.includes(p)))throw Error('Album wurde während des Speicherns geändert. Bitte erneut versuchen.');
   const data={version:1,copy,items,bytes:run.bytes};
   await write(folder,'manifest.json',new Blob([JSON.stringify(data)],{type:'application/json'}));committed=true;manifests.set(run.id,data);
   // Reattach any opened snapshot before dropping its superseded files.
   let reattached=true;
   try{
    if(run.id===currentFolderId&&run.epoch===selectionEpoch)for(const [i,p] of run.photos.entries()){
     if(!p.privateCopy)continue;
     const blob=await read(dir,i+'.image');
     p.file=new File([blob],p.name,{type:items[i].type,lastModified:p.modified});
     dropFullURL(p);
    }
   }catch{reattached=false;}
   if(reattached)try{for await(const [name] of folder.entries())if(name.startsWith('copy-')&&name!==copy)await remove(folder,name);}catch{}
   navNotice('Private Offline-Kopie gespeichert · '+items.length+' Bilder');
  }catch(e){
   if(folder&&copy&&!committed)try{await remove(folder,copy);}catch{}
   if(run.id===currentFolderId)navNotice(e.name==='QuotaExceededError'?'Nicht genügend Browserspeicher. Vorhandene Kopie bleibt erhalten.':e.message||'Offline-Speicherung fehlgeschlagen.');
  }finally{if(job===run)job=null;await render();void updateCacheStatus();}
 }
 function paintJob(run){
  if(run.id!==currentFolderId)return;
  $('privateAlbumProgress').hidden=false;$('privateAlbumProgress').max=run.photos.length;$('privateAlbumProgress').value=run.done;
  $('privateAlbumStatus').textContent=run.done+' / '+run.photos.length+' Bilder · '+format(run.bytes);
 }
 async function render(){
  const rev=++renderEpoch,id=currentFolderId,box=$('privateAlbumSettings'),visible=!!id&&!atHome;
  box.hidden=!visible;if(!visible)return;
  const button=$('privateAlbumSave'),del=$('privateAlbumRemove'),status=$('privateAlbumStatus'),summary=$('privateAlbumSummary');
  button.disabled=true;del.disabled=true;summary.hidden=true;$('privateAlbumProgress').hidden=true;
  if(!available()){status.textContent='Privater Browserspeicher ist auf diesem Gerät nicht verfügbar.';del.hidden=true;return;}
  if(job?.id===id){button.textContent='Speichern läuft …';del.hidden=true;paintJob(job);return;}
  const data=await info(id);if(rev!==renderEpoch||id!==currentFolderId)return;
  manifests.set(id,data);
  del.hidden=!data;del.disabled=!!job;summary.hidden=!data;
  if(data)summary.textContent='Gespeichert';
  const current=data&&data.items.length===allPhotos.length&&allPhotos.every(p=>data.items.some(m=>same(p,m)));
  status.textContent=data?data.items.length+' Bilder · '+format(data.bytes)+(current?' · Offline verfügbar':' · Gespeicherter Stand weicht ab'):'Noch keine private Kopie auf diesem Gerät.';
  button.textContent=data?'Private Kopie aktualisieren':'Album privat speichern';
  button.disabled=!!job||loading||processing||syncing||!allPhotos.length;
 }
 async function clear(id=null){
  if(!available())return true;
  if(job&&(!id||job.id===id)){job.cancelled=true;while(job)await new Promise(r=>setTimeout(r,60));}
  try{
   if(id){const base=await root();await remove(base,await hash(id));manifests.delete(id);}
   else{await remove(await navigator.storage.getDirectory(),rootName);manifests.clear();}
   void render();return true;
  }catch(e){return e.name==='NotFoundError';}
 }
 async function size(id=null){
  if(!available())return 0;
  if(id)return (await info(id))?.bytes||0;
  try{let total=0;for await(const dir of (await root()).values()){if(dir.kind!=='directory')continue;total+=(await manifest(dir))?.bytes||0;}return total;}catch{return 0;}
 }
 $('privateAlbumSave').onclick=()=>void save();
 $('privateAlbumRemove').onclick=async()=>{
  const id=currentFolderId;if(job||!id||!confirm('Private Offline-Kopie dieses Albums entfernen? Die Originale am ursprünglichen Speicherort bleiben unverändert.'))return;
  if(await clear(id)){navNotice('Private Offline-Kopie entfernt.');if(currentFolderId===id){goHome();}}
  else navNotice('Private Kopie konnte nicht vollständig entfernt werden.');
 };
 window.BildraumPrivate={restore,get,getRaw,render,clear,size,albumChanged(){
  const id=atHome?null:currentFolderId;if(id===lastFolder)return;lastFolder=id;
  if(job&&job.id!==id)job.cancelled=true;
  void render();
 }};
})();
