'use strict';
(()=>{
 const X=window.BildraumXMP,section=$('xmpSettings'),status=$('xmpStatus'),download=$('xmpDownload'),exportButton=$('xmpExport'),importButton=$('xmpImport'),importFolder=$('xmpImportFolder'),sourceButton=$('xmpExisting');
 let folder=null,epoch=-1,selected=[],manual=[],busy=false,url='';
 const message=s=>{status.textContent=s;};
 function resetDownload(){if(url)URL.revokeObjectURL(url);url='';download.hidden=true;download.removeAttribute('href');}
 function sync(){
  if(folder!==currentFolderId||epoch!==selectionEpoch){
   folder=currentFolderId;epoch=selectionEpoch;selected=[];manual=[];busy=false;resetDownload();message('');$('xmpExistingCount').textContent='';
  }
  section.hidden=!currentFolderId||atHome;
  $('rawDownloadEnabled').checked=library.albums[currentFolderId]?.rawDownload!==false;
  $('rawDownloadEnabled').disabled=!currentFolderId||atHome;
  importFolder.hidden=sourceMode!=='drive'&&sourceMode!=='live'&&!selected.length;
  for(const b of [exportButton,importButton,importFolder,sourceButton])b.disabled=busy||!currentFolderId||!allPhotos.length||loading||processing||syncing;
 }
 function rememberFiles(files){sync();selected=[...files].filter(f=>/\.xmp$/i.test(f.name)&&(!f.webkitRelativePath||f.webkitRelativePath.split('/').length===2));sync();}
 const context=()=>({folder:currentFolderId,epoch:selectionEpoch,photos:allPhotos.slice(),record:tagRecord()});
 const alive=c=>c.folder===currentFolderId&&c.epoch===selectionEpoch;
 async function readFiles(files,names){
  const wanted=new Set(names.map(X.lower)),out=new Map();
  for(const f of files){
   const key=X.lower(f.name);if(!wanted.has(key))continue;
   if(out.has(key)){out.set(key,{error:'Mehrere gleichnamige XMP-Dateien'});continue;}
   try{if(f.size>X.MAX)throw Error('XMP zu groß');out.set(key,{text:await f.text()});}catch(e){out.set(key,{error:e.message||'XMP nicht lesbar'});}
  }
  return out;
 }
 async function existing(c,names){
  let map=new Map(),checked=false;
  if(sourceMode==='drive'){
   const remote=await window.BildraumDrive?.xmpFiles(names);
   if(remote){map=remote;checked=true;}
  }else if(folderHandle&&sourceMode==='live'){
   const files=[];const wanted=new Set(names.map(X.lower));
   for await(const entry of folderHandle.values()){
    if(!alive(c))throw Error('Ordner gewechselt');
    if(entry.kind==='file'&&wanted.has(X.lower(entry.name)))try{files.push(await entry.getFile());}catch{map.set(X.lower(entry.name),{error:'XMP nicht lesbar'});}
   }
   for(const [k,v] of await readFiles(files,names))map.set(k,v);
   checked=true;
  }else if(selected.length){
   map=await readFiles(selected,names);checked=sourceMode==='snapshot';
  }
  // Manually selected, potentially newer ACR sidecars have precedence.
  for(const [k,v] of await readFiles(manual,names))map.set(k,v);
  return {map,checked};
 }
 function prepareZip(entries,c){
  resetDownload();url=URL.createObjectURL(X.zip(entries));download.href=url;
  const name=recentFolders.find(r=>r.id===c.folder)?.name||'Ordner';
  download.download='Bildraum-XMP-'+name.replace(/[^\p{L}\p{N}._-]/gu,'_')+'.zip';download.hidden=false;
 }
 async function runExport(){
  if(busy)return;const c=context(),targets=X.targets(c.photos);
  const items=targets.items.map(t=>({...t,data:X.collect(t,c.record,p=>metadataKey(p,c.record),ratingOf)})).filter(t=>t.data.rating!==null||t.data.tags.length);
  resetDownload();if(!items.length){message('Keine bewerteten oder getaggten RW2-Fotos für den XMP-Export.');return;}
  busy=true;sync();message('Vorhandene XMP-Dateien werden geprüft …');
  try{
   const {map,checked}=await existing(c,items.map(t=>t.name));if(!alive(c))return;
   const entries=[];let skipped=targets.duplicates,merged=0;
   for(const t of items){
    const old=map.get(t.key);if(old?.error){skipped++;continue;}
    try{entries.push({name:t.name,text:X.merge(old?.text,t.data)});if(old)merged++;}catch{skipped++;}
   }
   if(!entries.length){message('Keine XMP-Dateien erstellt. Bestehende oder mehrdeutige XMP-Dateien wurden nicht verändert.');return;}
   prepareZip(entries,c);message(entries.length+' XMP-Dateien bereit · '+merged+' vorhandene zusammengeführt.'+(skipped?' '+skipped+' übersprungen.':'')+(!checked?' Der Zielordner konnte nicht vollständig geprüft werden. Keine vorhandene XMP ungeprüft ersetzen.':''));
  }catch(e){if(alive(c))message(e.message||'XMP-Export fehlgeschlagen.');}
  finally{if(alive(c)){busy=false;sync();}}
 }
 function importTagsData(record,photo,data){
  const ids=new Set(record.images[metadataKey(photo,record)]||[]),byTag=new Map();
  for(const path of data.hierarchy){
   const parts=path.split('|').map(normalTag).filter(Boolean);if(parts.length<2)continue;
   const name=parts.pop(),group=normalTag(parts.join(' / '));if(name&&group&&!byTag.has(name.toLocaleLowerCase('de')))byTag.set(name.toLocaleLowerCase('de'),group);
  }
  const names=new Set([...data.tags,...data.hierarchy.map(path=>path.split('|').at(-1))].map(normalTag).filter(Boolean));
  for(const name of names){
   const tag=ensureAlbumTag(record,name),groupName=byTag.get(name.toLocaleLowerCase('de'));
   if(groupName&&!record.tagGroupOf[tag.id]){
    let group=record.tagGroups.find(g=>g.name.toLocaleLowerCase('de')===groupName.toLocaleLowerCase('de'));
    if(!group){group={id:crypto.randomUUID(),name:groupName};record.tagGroups.push(group);}
    record.tagGroupOf[tag.id]=group.id;
   }
   ids.add(tag.id);
  }
  if(ids.size)record.images[metadataKey(photo,record)]=[...ids];
 }
 async function runImport(files=null){
  if(busy)return;const c=context(),targets=X.targets(c.photos);
  busy=true;sync();message('XMP-Dateien werden gelesen …');
  try{
   const names=targets.items.map(t=>t.name),map=files?await readFiles(files,names):(await existing(c,names)).map;
   if(!alive(c))return;
   let skipped=targets.duplicates;const changes=[];
   for(const item of targets.items){
    const row=map.get(item.key);if(!row)continue;if(row.error){skipped++;continue;}
    try{const data=X.read(row.text);if(data.rating!==null||data.tags.length||data.hierarchy.length)changes.push({item,data});else skipped++;}catch{skipped++;}
   }
   if(!changes.length){message('Keine passenden XMP-Dateien mit Sternen oder Schlagwörtern gefunden.');return;}
   if(!confirm(changes.length+' RW2-Aufnahmen übernehmen? XMP-Sterne ersetzen die RAW-Bewertung. Schlagwörter werden ergänzt; eigene JPEG-Bewertungen bleiben erhalten.')){message('Import abgebrochen.');return;}
   if(!await allowMetadataImport()||!alive(c)||changes.some(({item})=>!allPhotos.includes(item.raw))){if(alive(c))message('Import nicht durchgeführt.');return;}
   const record=tagRecord(true);
   for(const {item,data} of changes){
    for(const photo of [item.raw,item.jpeg].filter(Boolean)){
     const key=metadataKey(photo,record);
     if(data.rating!==null&&(photo===item.raw||!Object.hasOwn(record.ratingStates,key)&&!ratingOf(photo)))Metadata.rate(photo,data.rating);
     importTagsData(record,photo,data);
    }
   }
   record.updatedAt=Math.max(Date.now(),record.updatedAt+1);scheduleTagFile();
   saveQueue=tagQueue=Metadata.write('both',true);const ok=await tagQueue;if(!alive(c))return;
   applyFilter(false);renderTagSettings();message(ok?changes.length+' Aufnahmen übernommen.'+(skipped?' '+skipped+' XMP-Dateien übersprungen.':''):'Speichern fehlgeschlagen. Bitte Sicherung erstellen.');
  }catch(e){if(alive(c))message(e.message||'XMP-Import fehlgeschlagen.');}
  finally{if(alive(c)){busy=false;sync();}}
 }
 $('rawDownloadEnabled').onchange=()=>{if(!currentFolderId||atHome)return;library.albums[currentFolderId]={...library.albums[currentFolderId],rawDownload:$('rawDownloadEnabled').checked};void saveLibrary();};
 exportButton.onclick=()=>void runExport();
 importButton.onclick=()=>{$('xmpImportFiles').value='';$('xmpImportFiles').click();};
 $('xmpImportFiles').onchange=()=>{const files=[...$('xmpImportFiles').files];if(files.length)void runImport(files);};
 importFolder.onclick=()=>void runImport();
 sourceButton.onclick=()=>{$('xmpExistingFiles').value='';$('xmpExistingFiles').click();};
 $('xmpExistingFiles').onchange=()=>{manual=[...$('xmpExistingFiles').files];resetDownload();$('xmpExistingCount').textContent=manual.length?manual.length+' XMP-Dateien ausgewählt':'';};
 window.BildraumXMPUI={sync,rememberFiles};sync();
})();
