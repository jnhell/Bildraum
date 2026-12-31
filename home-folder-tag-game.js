'use strict';
(()=>{
 const folderMime='application/vnd.google-apps.folder';
 const allowed=(entry,owner,hidden)=>!!entry&&/^[\w-]{1,200}$/.test(entry.id)&&typeof entry.name==='string'&&!entry.virtual&&!entry.name.startsWith('.Bildraum-')&&!entry.appProperties?.bildraumCollab&&!hidden('drive:'+owner+':'+entry.id);
 function children(folder,path,owner,seen,hidden){return (folder.folders||[]).filter(f=>allowed(f,owner,hidden)&&!seen.has(f.id)).map(f=>({id:f.id,name:f.name,path:[...path,f.name]}))}
 function dates(rows){
  const values=rows.map(r=>{const t=r.imageMediaMetadata?.time;if(typeof t!=='string')return NaN;return Date.parse(t.replace(/^(\d{4}):(\d{2}):(\d{2})/,'$1-$2-$3').replace(' ','T'))}).filter(Number.isFinite);
  return values.length?{first:values.reduce((a,b)=>Math.min(a,b),Infinity),last:values.reduce((a,b)=>Math.max(a,b),-Infinity),known:values.length}:null;
 }
 if(typeof module==='object'&&module.exports){module.exports={allowed,children,dates};return}
 const el=id=>document.getElementById(id),dialog=el('brFolderTagGame'),body=el('brTagGameBody'),status=el('brTagGameStatus'),preview=el('brTagGamePreviews'),tags=el('brTagGameTags'),input=el('brTagGameInput'),skip=el('brTagGameSkip'),save=el('brTagGameSave'),retry=el('brTagGameRetry');
 if(!dialog)return;
 const drive=()=>window.BildraumDrive,api=()=>window.BildraumAlbumTags,format=t=>new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',year:'numeric'}).format(t);
 let controller=null,previewController=null,state=null,urls=[],busy=false,current=null,draft=[],run=0;
 const valid=(job=run)=>!!state&&dialog.open&&job===run&&!controller?.signal.aborted&&drive()?.explorerOwner()===state.owner;
 function cancel(){run++;controller?.abort();controller=null;previewController?.abort();previewController=null;state=null;current=null;busy=false;for(const url of urls)URL.revokeObjectURL(url);urls=[];preview.replaceChildren()}
 function close(){if(busy&&current&&save.disabled&&save.dataset.saving==='true')return;dialog.close();cancel()}
 el('brTagGameClose').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',cancel);
 function resetPreview(){for(const url of urls)URL.revokeObjectURL(url);urls=[];preview.replaceChildren()}
 function buttons(enabled){skip.disabled=save.disabled=!enabled;skip.hidden=save.hidden=!current;retry.hidden=true}
 function info(message){status.textContent=message}
 function startInfo(){return state.saved+' bearbeitet · '+state.skipped+' übersprungen'}
 function renderTags(){
  const selected=new Set(draft.map(t=>t.toLocaleLowerCase('de')));tags.replaceChildren();
  const names=api().clean([...draft,...api().allTags()],540).sort((a,b)=>a.localeCompare(b,'de'));
  if(!names.length){const p=document.createElement('p');p.className='subtle';p.textContent='Lege einen globalen Ordner-Tag an.';tags.append(p)}
  for(const name of names){const b=document.createElement('button');b.type='button';b.className='album-tag-chip';b.textContent=name;const key=name.toLocaleLowerCase('de');b.setAttribute('aria-pressed',String(selected.has(key)));b.disabled=busy;b.onclick=()=>{if(busy)return;if(selected.has(key))draft=draft.filter(t=>t.toLocaleLowerCase('de')!==key);else if(draft.length<40)draft.push(name);else{info('Maximal 40 Tags pro Ordner.');return}renderTags();[...tags.children].find(t=>t.textContent===name)?.focus({preventScroll:true})};tags.append(b)}
 }
 el('brTagGameNew').onsubmit=e=>{e.preventDefault();if(!current||busy)return;const value=api().clean([input.value])[0];if(!value)return;const canonical=api().allTags().find(t=>t.toLocaleLowerCase('de')===value.toLocaleLowerCase('de'))||value;const next=api().clean([...draft,canonical]);if(next.length>40)return;draft=next;input.value='';renderTags()};
 async function advance(){
  if(!state||busy)return;
  if(!valid()){info('Google Drive ist getrennt. Verbinde dein Konto erneut und starte das Spiel neu.');body.hidden=true;return}
  const job=run;previewController?.abort();previewController=null;current=null;resetPreview();body.hidden=true;buttons(false);busy=true;info(startInfo()+' · Suche im Ordnerbaum …');
  try{
   while(valid(job)&&state.queue.length){
    const target=state.queue.shift();if(state.seen.has(target.id)||!allowed(target,state.owner,albumHidden))continue;
    let folder;try{folder=await drive().inspectCatalog(target,controller.signal)}catch(e){if(!valid(job)){if(dialog.open&&job===run)info('Drive-Verbindung unterbrochen.');return}state.queue.unshift(target);info('Ordner „'+target.name+'“ konnte nicht gelesen werden. '+startInfo());retry.hidden=false;return}
    if(!valid(job))return;
    state.seen.add(target.id);
    state.queue.push(...children(folder,target.path,state.owner,state.seen,albumHidden));
    // The chosen parent itself is not a task; only actual photo-bearing descendants are.
    if(target.id===state.parent.id||!folder.pictures?.length)continue;
    const record={id:'drive:'+state.owner+':'+folder.id,driveId:folder.id,driveAccount:state.owner,name:folder.name};
    if(albumHidden(record.id))continue;
    current={folder,target,record};draft=api().tags(record.id);input.value='';body.hidden=false;
    el('brTagGameName').textContent=folder.name;el('brTagGamePath').textContent=target.path.join(' / ');
    const range=dates(folder.pictures),count=folder.pictures.length;
    el('brTagGameDate').textContent=count.toLocaleString('de-DE')+' '+(count===1?'Bild':'Bilder')+(range?' · '+format(range.first)+(range.first===range.last?'':' – '+format(range.last))+(range.known<count?' (bekannte Aufnahmedaten)':''):' · Kein Aufnahmedatum verfügbar');
    info(startInfo());busy=false;buttons(true);renderTags();
    const waiting=document.createElement('p');waiting.textContent='Vorschauen werden geladen …';waiting.className='subtle';preview.append(waiting);
    // Do not block tagging while the four previews arrive.
    const shown=current;
    previewController=new AbortController();void drive().dashboardPreviews(record,folder.pictures,previewController.signal,{limit:4}).then(items=>{
     if(!valid(job)||current!==shown)return;resetPreview();
     for(const p of items){const url=URL.createObjectURL(p.thumb);urls.push(url);const image=document.createElement('img');image.src=url;image.alt=p.name;image.decoding='async';image.loading='eager';preview.append(image)}
     if(!items.length){const p=document.createElement('p');p.className='subtle';p.textContent='Keine Vorschau verfügbar. Dateien: '+folder.pictures.slice(0,4).map(p=>p.name).join(' · ');preview.append(p)}
    }).catch(()=>{if(valid(job)&&current===shown){waiting.textContent='Vorschauen nicht verfügbar.'}});
    return
   }
   if(valid(job))info('Geschafft! '+startInfo()+'. Du hast alle erreichbaren Foto-Unterordner durchgesehen.');
  }finally{if(job===run)busy=false}
 }
 async function start(parent){
  if(!parent||!drive()?.explorerConnected()||drive().explorerOwner()!==parent.owner||!navigator.onLine){navNotice('Verbinde Google Drive und wähle einen Überordner.');return}
  cancel();controller=new AbortController();const job=run;state={parent,owner:parent.owner,seen:new Set(),queue:[],saved:0,skipped:0};
  body.hidden=true;buttons(false);dialog.showModal();fitOpenDialogs();info('Ordnerpfad wird geladen …');
  let path=[parent.name];try{const full=await drive().resolveCatalogPath({driveId:parent.id,driveAccount:parent.owner},controller.signal);if(full?.length)path=full.map(f=>f.name)}catch{}
  if(!valid(job)){if(dialog.open&&job===run)info('Google Drive ist getrennt. Starte das Spiel nach der erneuten Verbindung.');return}state.queue.push({id:parent.id,name:parent.name,path});void advance()
 }
 skip.onclick=()=>{if(!current||busy)return;state.skipped++;void advance()};
 retry.onclick=()=>void advance();
 save.onclick=async()=>{
  if(!current||busy||!valid())return;const job=run,snapshot=current,owner=state.owner;busy=true;save.dataset.saving='true';buttons(false);renderTags();input.disabled=true;info('Tags werden gespeichert …');
  try{
   // Register the exact Drive folder but never favorite it or change its originals.
   const record=await drive().registerCatalog(snapshot.folder);
   if(!valid(job)||state.owner!==owner)return;
   if(!await api().saveForAlbum(record.id,draft))throw Error('Tags konnten nicht gespeichert werden.');
   if(!valid(job))return;state.saved++;busy=false;save.dataset.saving='false';input.disabled=false;window.BildraumHomeCollections?.queue();void advance()
  }catch(e){if(valid(job)){info(e.message||'Tags konnten nicht gespeichert werden.');busy=false;buttons(true);renderTags()}}
  finally{if(job===run){save.dataset.saving='false';input.disabled=false;if(busy&&current===snapshot){busy=false;buttons(true);renderTags()}}}
 };
 window.BildraumFolderTagGame={start};
})();
