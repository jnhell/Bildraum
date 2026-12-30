'use strict';
(()=>{
 const MARK='bildraum-collab-live-v1', FOLDER='application/vnd.google-apps.folder', V2='bildraum-shared-registers-v2';
 const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
 const clean=s=>String(s??'').trim().slice(0,160);
 const email=s=>String(s||'').trim().toLowerCase();
 const isWriter=p=>['writer','owner','organizer','fileOrganizer'].includes(p?.role);
 const isReader=p=>p?.role==='reader'||p?.role==='commenter';
 const map=()=>Object.create(null), own=(o,k)=>Object.hasOwn(o,k), key=(...x)=>JSON.stringify(x), eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sameMap=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&eq(a[k],b[k]));
 const timelineFields={timeNote:'timeNotes',timeRange:'timeCollections',timeDeletion:'deletedTimeEvents'};
 function invitePlan(perms,target){
  const who=email(target);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who))throw Error('Bitte eine gültige E-Mail-Adresse eingeben.');
  if(perms.some(p=>!p.deleted&&p.type!=='user'&&isWriter(p)))throw Error('Der Fotoordner hat eine Gruppen- oder öffentliche Schreibfreigabe. Bitte zuerst in Google Drive prüfen.');
  const matching=perms.filter(p=>!p.deleted&&p.type==='user'&&email(p.emailAddress)===who);
  if(matching.some(isWriter))throw Error('Diese Person darf die Originale bereits bearbeiten. Bitte ändere die bestehende Freigabe in Google Drive auf Betrachter.');
  return {who,reader:matching.find(isReader)||null};
 }
 function photoId(k,account){
  try{const p=JSON.parse(k),pre='drive:'+account+':';return typeof p[0]==='string'&&p[0].startsWith(pre)&&validId(p[0].slice(pre.length))?p[0].slice(pre.length):null}catch{return null}
 }
 const localPhotoKey=(account,id)=>key('drive:'+account+':'+id,0,0);
 function validEntry(k,v){
  let p;try{p=JSON.parse(k)}catch{return false}
  if(!Array.isArray(p)||p.some(x=>typeof x!=='string'||!x||x.length>4096))return false;
  const [kind,a,b]=p,n=p.length;
  if(kind==='name')return n===1&&(v===null||typeof v==='string'&&v.length<=160);
  if(kind==='albumTags')return n===1&&(v===null||Array.isArray(v)&&v.length<=40&&v.every(s=>typeof s==='string'&&s.length<=60));
  if(kind==='rating')return n===2&&validId(a)&&(v===null||Number.isInteger(v)&&v>=0&&v<=5);
  if(kind==='tag')return n===2&&(v===null||typeof v==='string'&&v.length<=80&&!!v.trim());
  if(kind==='group')return n===2&&(v===null||v&&typeof v.name==='string'&&v.name.length<=80&&Number.isSafeInteger(v.order)&&v.order>=0);
  if(kind==='groupOf')return n===2&&(v===null||typeof v==='string'&&!!v&&v.length<=4096);
  if(kind==='assign')return n===3&&validId(a)&&(v===null||v===true);
  if(own(timelineFields,kind))return n===2&&(v===null||v&&v.id===a&&a.length<=150&&JSON.stringify(v).length<=65536);
  return false;
 }
 function delta(before,after){
  const out=map();for(const k of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
   if(!own(after,k)){if(own(before||{},k))out[k]=null}
   else if(!own(before||{},k)||!eq(before[k],after[k]))out[k]=after[k];
  }return out
 }
 function applyDelta(base,changes){
  const out=Object.assign(map(),base);
  for(const [k,v] of Object.entries(changes||{}))if(validEntry(k,v)){if(v===null||JSON.parse(k)[0]==='rating'&&v===0||JSON.parse(k)[0]==='albumTags'&&v.length===0||JSON.parse(k)[0]==='name'&&!v)delete out[k];else out[k]=v}
  return out
 }
 function mergeEvents(events,source){
  let result=map();
  for(const event of events.slice().sort((a,b)=>a.createdTime.localeCompare(b.createdTime)||a.id.localeCompare(b.id))){
   const d=event.data;if(d?.source!==source)continue;
   if(d.format===V2&&d.entries&&typeof d.entries==='object'&&!Array.isArray(d.entries))result=applyDelta(result,d.entries);
   // Preserve the ratings/name/album-tags from the first test version. Old
   // isolated photo tag strings and custom moments are migrated below.
   if(d.format===MARK){
    const p=String(d.key||'').split('.'),v=d.value,entries=map();
    if(d.key==='album.name')entries[key('name')]=v;
    else if(d.key==='album.tags')entries[key('albumTags')]=v;
    else if(p[0]==='photo'&&validId(p[1])&&p[2]==='rating')entries[key('rating',p[1])]=v;
    else if(p[0]==='photo'&&validId(p[1])&&p[2]==='tags'&&Array.isArray(v)){
     for(const k of Object.keys(result)){const a=JSON.parse(k);if(a[0]==='assign'&&a[1]===p[1])entries[k]=null}
     for(const name of v.filter(s=>typeof s==='string'&&s.trim()).slice(0,40)){const label=name.trim().slice(0,80),id='legacy:'+label.toLocaleLowerCase('de');entries[key('tag',id)]=label;entries[key('assign',p[1],id)]=true}
    }else if(p[0]==='moment'&&validId(p[1])){
     const id='legacy:'+p[1];if(v===null)entries[key('timeRange',id)]=null;
     else if(v&&typeof v.name==='string'&&Number.isFinite(Date.parse(v.from))&&Number.isFinite(Date.parse(v.to))&&v.from<=v.to)entries[key('timeRange',id)]={id,title:v.name.slice(0,80),start:Date.parse(v.from+'T00:00:00Z'),end:Date.parse(v.to+'T23:59:59.999Z')};
    }
    result=applyDelta(result,entries);
   }
  }return result
 }
 function incomingActivity(changed,owned,visited){
  const ownedBySource=new Map(owned.map(f=>[f.source,f])),counts=new Map();
  for(const e of changed){
   const f=ownedBySource.get(e.appProperties?.source),t=Date.parse(e.createdTime);
   const other=Array.isArray(e.owners)&&e.owners.length?e.owners.every(o=>o.me===false):e.lastModifyingUser?.me===false;
   if(!f||!e.parents?.includes(f.meta)||!other||!Number.isFinite(t)||t<=(visited[f.id]?.last||0))continue;
   const prev=counts.get(f.id)||{...f,count:0,latest:0};prev.count++;prev.latest=Math.max(prev.latest,t);counts.set(f.id,prev)
  }
  return [...counts.values()].sort((a,b)=>b.latest-a.latest)
 }
 if(typeof module==='object'&&module.exports){module.exports={invitePlan,validId,validEntry,delta,applyDelta,mergeEvents,photoId,localPhotoKey,key,incomingActivity};return}
 if(window.BildraumCollabStage)return;
 const $c=id=>document.getElementById(id),api=()=>window.BildraumDrive,session=()=>api()?.syncSession(), current=()=>currentAlbumRecord();
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-8a4 4 0 1 0 0 8"/></svg>';
 const entry=document.createElement('button');entry.type='button';entry.id='collabEntry';entry.hidden=true;entry.innerHTML=icon+'<span><strong>Teilen</strong><small>Personen einladen</small></span><span class="collab-arrow">›</span>';$c('albumFolderTags').after(entry);
 const action=document.createElement('button');action.type='button';action.id='collabAlbumAction';action.innerHTML=icon+'<span>Teilen</span>';$c('albumActionsList').append(action);
 const home=document.createElement('button');home.type='button';home.id='collabHomeEntry';home.textContent='Mit mir geteilt';$c('firstUseHint').after(home);
 const indicator=document.createElement('button');indicator.type='button';indicator.id='collabSyncNotice';indicator.hidden=true;indicator.setAttribute('aria-live','polite');document.body.append(indicator);
 const dialog=document.createElement('dialog');dialog.id='collabDialog';dialog.setAttribute('aria-labelledby','collabTitle');
 dialog.innerHTML=`
 <div class="collab-head"><h2 id="collabTitle">Teilen</h2><button id="collabClose" type="button" aria-label="Schließen">×</button></div>
 <p id="collabContext"></p>
 <div id="collabConnectPanel" hidden><button type="button" class="primary" id="collabConnect">Mit Google verbinden</button></div>
 <div id="collabSharePanel" hidden>
  <form id="collabShareForm"><label for="collabEmail">Person hinzufügen</label><input id="collabEmail" name="email" type="email" inputmode="email" placeholder="E-Mail-Adresse" autocomplete="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" required><p class="collab-role">Kann Sterne, Tags und Momente bearbeiten. Originalfotos bleiben geschützt.</p><p id="collabConsentHint" hidden>Beim ersten Teilen fragt Google nach Zugriff auf deine Drive-Dateien. Bildraum verwendet diese Freigabe hier nur für die Zugriffsverwaltung und Albumdaten.</p><button class="primary collab-full" id="collabInvite" type="submit">Teilen</button></form>
  <div class="collab-section" id="collabPeople"><h3>Personen mit Zugriff</h3><div id="collabPerms" class="collab-perms"></div></div>
 </div>
 <div id="collabParticipantPanel" hidden><p>Alle sehen und bearbeiten dieselben Sterne, Tags und Momente.</p></div>
 <div id="collabSharedPanel" hidden><div id="collabSharedList"></div><button id="collabRefreshShared" type="button">Aktualisieren</button></div>
 <div id="collabJoinPanel" hidden><button id="collabJoin" class="primary collab-full" type="button">Album öffnen</button></div>
 <p id="collabStatus" role="status" aria-live="polite"></p>`;
 document.body.append(dialog);
 let dialogMode='share',dialogRecord=null,sourceInfo=null,shareMeta=null,invite=null,busy=false,applying=false,discoverySerial=0,reconcileTimer=0,sharedList=[];
 const contexts=new Map(),preferredMeta=new Map(),eventCache=new Map(),storage='bildraum.collab.contexts.v2';
 const status=s=>$c('collabStatus').textContent=s;
 const get=(path,params={})=>{if(!session())throw Error('Bitte Google Drive verbinden.');return api().syncRequest(path,params)};
 const write=(ctx,path,params,options)=>api().collaborationRequest(path,params,options,{source:ctx.source,meta:ctx.meta});
 const json=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const info=id=>get('files/'+id,{fields:'id,name,mimeType,trashed,ownedByMe,driveId,appProperties,capabilities(canEdit,canShare,canAddChildren)'});
 const hasMeta=(m,s)=>m?.id!==s&&m?.mimeType===FOLDER&&!m.trashed&&m.appProperties?.bildraumCollab===MARK&&m.appProperties?.source===s;
 function loadContexts(){
  try{const raw=JSON.parse(localStorage.getItem(storage)||'[]');
   for(const c of raw){if(!validId(c.source)||!validId(c.meta)||!validId(c.account)||!c.id||!Array.isArray(c.photos))continue;contexts.set(c.id,{...c,base:applyDelta(map(),c.base),pending:Object.fromEntries(Object.entries(c.pending||{}).filter(([k,v])=>validEntry(k,v))),ready:true,active:false,running:false,notice:'',broad:false})}
  }catch{}
 }
 function persistContexts(){
  try{localStorage.setItem(storage,JSON.stringify([...contexts.values()].filter(c=>c.ready).map(({id,source,meta,account,photos,base,pending,owned})=>({id,source,meta,account,photos,base,pending,owned}))))}
  catch{navNotice('Gemeinsame Änderungen konnten nicht lokal vorgemerkt werden.')}
 }
 loadContexts();
 async function list(q,fields,max=3000){
  let items=[],pageToken;do{const r=await get('files',{q,fields:'nextPageToken,files('+fields+')',pageSize:1000,spaces:'drive',...(pageToken?{pageToken}:{})});items.push(...(r.files||[]));pageToken=r.nextPageToken;if(items.length>max)throw Error('Bitte einen kleinen Testordner verwenden.')}while(pageToken);return items
 }
 async function permissions(id){
  const rows=[];let pageToken;do{const r=await get('files/'+id+'/permissions',{fields:'nextPageToken,permissions(id,type,role,emailAddress,displayName,deleted)',pageSize:100,...(pageToken?{pageToken}:{})});rows.push(...(r.permissions||[]));pageToken=r.nextPageToken}while(pageToken);return rows
 }
 async function verifySource(id){
  if(!validId(id))throw Error('Ungültiger Ordner.');
  const m=await info(id);
  if(m.mimeType!==FOLDER||m.trashed||m.driveId||m.appProperties?.bildraumCollab)throw Error('Bitte einen normalen Google-Drive-Fotoordner auswählen.');
  return m
 }
 async function inspectMeta(ctx){const m=await info(ctx.meta);if(!hasMeta(m,ctx.source))throw Error('Der gemeinsame Bereich ist nicht mehr verfügbar.');return m}
 const markerQuery="trashed = false and mimeType = '"+FOLDER+"' and appProperties has { key='bildraumCollab' and value='"+MARK+"' }";
 async function discover(source){
  const rows=await list(markerQuery+" and appProperties has { key='source' and value='"+source+"' }",'id,name,mimeType,trashed,appProperties,ownedByMe',25);
  const found=rows.filter(m=>hasMeta(m,source));if(found.length>1)throw Error('Mehrere Freigaben für dieses Album. Bitte den ursprünglichen Einladungslink verwenden.');return found[0]?.id||null
 }
 function cleanTimeline(kind,value){
  if(kind==='timeNote')return BildraumTimeline.cleanNotes(value);
  if(kind==='timeRange')return normalizeTimeCollections(value);
  return BildraumTimeline.cleanDeletedEvents(value)
 }
 function ensureUnlinked(id){
  const r=folderTags[id];if(r?.linkedTo||r?.identity||Object.values(folderTags).some(x=>x?.linkedTo===id))throw Error('Dieses Album verwendet verknüpfte oder identitätsbasierte Metadaten. Vor dem Teilen bitte eine Sicherung erstellen und die Verknüpfung in Bildraum lösen.');
 }
 function snapshot(c){
  const out=map(),r=folderTags[metadataFolder(c.id)],a=library.albums[c.id]||{};
  for(const t of r?.tags||[])out[key('tag',t.id)]=t.name;
  for(const [order,g] of (r?.tagGroups||[]).entries())out[key('group',g.id)]={name:g.name,order};
  for(const [t,g] of Object.entries(r?.tagGroupOf||{}))out[key('groupOf',t)]=g;
  const photoSet=new Set(c.photos);
  for(const [k,ts] of Object.entries(r?.images||{})){
   const id=photoId(k,c.account);if(id&&photoSet.has(id))for(const t of ts)out[key('assign',id,t)]=true;
  }
  for(const id of photoSet){const p=localPhotoKey(c.account,id),n=r?.identity&&own(r.ratingStates,p)?r.ratingStates[p]:ratings[p]||r?.ratingStates?.[p]||0;if(n>0)out[key('rating',id)]=n}
  // A linked local record may use aliases. Resolve them on initial sharing
  // without publishing account-specific keys or unrelated folder metadata.
  if(c.id===currentFolderId&&r?.identity)for(const p of allPhotos){
   if(!validId(p.driveId)||!photoSet.has(p.driveId))continue;
   for(const t of tagsOf(p))out[key('assign',p.driveId,t)]=true;
   const n=ratingOf(p);if(n)out[key('rating',p.driveId)]=n;
  }
  if(a.name)out[key('name')]=a.name;
  if(a.albumTags?.length)out[key('albumTags')]=BildraumAlbumTags.clean(a.albumTags);
  for(const [kind,field] of Object.entries(timelineFields))for(const value of cleanTimeline(kind,a[field])){
   // Notes can reference an account-specific photo key; use the actual Drive ID.
   const v={...value};if(kind==='timeNote'&&v.anchor){const id=photoId(v.anchor,c.account);v.anchor=id?'drive-photo:'+id:''}
   out[key(kind,v.id)]=v
  }
  return applyDelta(map(),out)
 }
 function capture(c){
  if(!c.ready||applying)return;
  const next=snapshot(c),changes=delta(c.base,next);
  if(!Object.keys(changes).length)return;
  c.pending={...c.pending,...changes};c.base=next;persistContexts();c.notice='Änderungen werden synchronisiert …';paintNotice();
 }
 function captureAll(){if(applying)return;for(const c of contexts.values())if(c.ready&&recentFolders.some(r=>r.id===c.id))capture(c);schedule()}
 // The regular tag editor, rating controls, and timeline all write through
 // these existing storage APIs. No separate collaboration editor exists.
 const originalWrite=Metadata.write;
 Metadata.write=function(...args){const suppress=applying,p=originalWrite.apply(this,args);if(!suppress)void p.then(ok=>{if(ok)captureAll()});return p};
 const originalSave=saveLibrary;
 saveLibrary=function(...args){const suppress=applying,p=originalSave(...args);if(!suppress)void p.then(ok=>{if(ok)captureAll()});return p};
 function schedule(){clearTimeout(reconcileTimer);reconcileTimer=setTimeout(()=>{for(const c of contexts.values())if(c.ready&&c.account===session()?.owner&&Object.keys(c.pending).length)void reconcile(c)},650)}
 function project(c,values){
  const local=folderTags[c.id]||{},raw={...local,tags:[],tagGroups:[],tagGroupOf:map(),images:map(),ratingStates:map()};
  delete raw.linkedTo;delete raw.identity;
  const album={...library.albums[c.id],name:'',albumTags:[],timeNotes:[],timeCollections:[],deletedTimeEvents:[]},groups=[];
  // A duplicate tag name can be created concurrently. Use the same canonical
  // ID on every device, and fold assignments into that ID.
  const aliases=new Map(),names=new Map(),tags=Object.entries(values).filter(([k])=>JSON.parse(k)[0]==='tag').sort((a,b)=>JSON.parse(a[0])[1].localeCompare(JSON.parse(b[0])[1]));
  for(const [k,name] of tags){const id=JSON.parse(k)[1],norm=String(name).toLocaleLowerCase('de');if(names.has(norm))aliases.set(id,names.get(norm));else{names.set(norm,id);raw.tags.push({id,name})}}
  const known=new Set(c.photos);
  for(const [k,v] of Object.entries(values)){
   const [kind,a,b]=JSON.parse(k);
   if(kind==='group')groups.push({id:a,name:v.name,order:v.order});
   else if(kind==='groupOf')raw.tagGroupOf[aliases.get(a)||a]=v;
   else if(kind==='assign'&&known.has(a)){const pk=localPhotoKey(c.account,a),t=aliases.get(b)||b;(raw.images[pk]??=[]).push(t)}
   else if(kind==='rating'&&known.has(a))raw.ratingStates[localPhotoKey(c.account,a)]=v;
   else if(kind==='name')album.name=v;
   else if(kind==='albumTags')album.albumTags=BildraumAlbumTags.clean(v);
   else if(own(timelineFields,kind)){
    const row={...v};if(kind==='timeNote'&&typeof row.anchor==='string'&&row.anchor.startsWith('drive-photo:'))row.anchor=localPhotoKey(c.account,row.anchor.slice(12));
    album[timelineFields[kind]].push(row)
   }
  }
  raw.tagGroups=groups.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id)).map(({id,name})=>({id,name}));
  for(const [kind,field] of Object.entries(timelineFields))album[field]=cleanTimeline(kind,album[field]);
  raw.updatedAt=Date.now();folderTags[c.id]=cleanTagRecord(raw);
  for(const id of known){const pk=localPhotoKey(c.account,id),n=values[key('rating',id)]||0;if(n)ratings[pk]=n;else delete ratings[pk]}
  library.albums[c.id]=album;library.albumTagCatalog=BildraumAlbumTags.clean([...library.albumTagCatalog,...album.albumTags],500);
 }
 async function loadRemote(c){
  const m=await inspectMeta(c);if(!m.capabilities?.canAddChildren)throw Error('Du hast keine Bearbeitungsfreigabe mehr.');
  const src=await verifySource(c.source);
  if(!src.ownedByMe&&(src.capabilities?.canEdit||src.capabilities?.canAddChildren))throw Error('Die Originale sind für dieses Konto nicht schreibgeschützt. Bitte Freigaben in Google Drive prüfen.');
  const rows=await list("'"+c.meta+"' in parents and trashed = false and appProperties has { key='bildraumCollabEvent' and value='"+MARK+"' }",'id,createdTime,modifiedTime,size,appProperties');
  const events=[];
  for(let i=0;i<rows.length;i+=8){
   const chunk=await Promise.all(rows.slice(i,i+8).filter(r=>validId(r.id)&&r.createdTime&&Number(r.size)<=262144&&r.appProperties?.source===c.source).map(async r=>{
    const k=c.account+':'+r.id,old=eventCache.get(k);if(old&&old.modified===r.modifiedTime)return old.event;
    const event={id:r.id,createdTime:r.createdTime,data:await get('files/'+r.id,{alt:'media'})};eventCache.set(k,{modified:r.modifiedTime,event});return event
   }));
   events.push(...chunk)
  }
  c.hasV2=events.some(e=>e.data?.format===V2);return mergeEvents(events,c.source)
 }
 async function send(c,changes){
  const items=Object.entries(changes),batches=[];let batch=map(),bytes=0;
  for(const [k,v] of items){const size=new Blob([JSON.stringify([k,v])]).size;if(size>200000)throw Error('Eine Änderung ist zu groß.');if(bytes+size>120000&&Object.keys(batch).length){batches.push(batch);batch=map();bytes=0}batch[k]=v;bytes+=size}
  if(Object.keys(batch).length)batches.push(batch);
  for(const entries of batches){
   const boundary='bildraum_'+crypto.randomUUID().replaceAll('-',''),event={format:V2,source:c.source,entries};
   const file={name:'Bildraum-Ereignis-'+crypto.randomUUID()+'.json',mimeType:'application/json',parents:[c.meta],appProperties:{bildraumCollabEvent:MARK,source:c.source}};
   const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(file)+'\r\n--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(event)+'\r\n--'+boundary+'--';
   await write(c,'https://www.googleapis.com/upload/drive/v3/files',{uploadType:'multipart',fields:'id'},{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
   // Only clear entries that were not changed while the upload was running.
   for(const [k,v] of Object.entries(entries))if(own(c.pending,k)&&eq(c.pending[k],v))delete c.pending[k];
   persistContexts()
  }
 }
 async function reconcile(c,initial=false){
  if(c.running||c.account!==session()?.owner)return;c.running=true;
  try{
   ensureUnlinked(c.id);
   const initialLocal=!c.ready?snapshot(c):null;
   if(!c.ready&&!await window.BildraumSync.backup('sync'))throw Error('Albumdaten konnten vor dem Abgleich nicht gesichert werden.');
   if(c.ready)capture(c);
   let remote=await loadRemote(c);if(session()?.owner!==c.account)throw Error('Google-Konto gewechselt.');
   if(c.ready)capture(c);
   else if(initialLocal&&c.owned&&!c.hasV2){for(const [k,v] of Object.entries(initialLocal))if(!own(remote,k))c.pending[k]=v}
   if(Object.keys(c.pending).length&&api().collaborationReady()){
    try{const sent={...c.pending};await send(c,sent);remote=await loadRemote(c);c.broad=false}
    catch(e){if([403,404].includes(e.httpStatus)&&!api().collaborationReady(true)){c.broad=true;c.notice='Google-Freigabe ergänzen';remote=await loadRemote(c);}else throw e}
   }
   if(c.ready)capture(c);
   else if(initialLocal){const d=delta(initialLocal,snapshot(c));c.pending={...c.pending,...d};}
   const desired=applyDelta(remote,c.pending);
   // Changes made while the network was pending are captured above, not overwritten.
   const before=snapshot(c);
   if(c.ready&&sameMap(before,desired)&&!folderTags[c.id]?.identity&&!folderTags[c.id]?.linkedTo){c.base=before;persistContexts();c.notice=Object.keys(c.pending).length?(c.broad?'Google-Freigabe ergänzen':api().collaborationReady()?'Änderungen werden synchronisiert …':'Gemeinsame Änderungen sichern'):'';return}
   let saved;applying=true;
   try{project(c,desired);c.base=snapshot(c);c.ready=true;persistContexts();saved=Promise.all([originalWrite.call(Metadata,'both',false),originalSave(false)])}finally{applying=false}
   await saved;
   if(c.id===currentFolderId&&!atHome&&!loading&&!sameMap(before,c.base)){
    albumCardsSignature='';renderGridTags();renderTagSettings();applyFilter(false,true);
    if(active)updateRatingPanel();if(BildraumTimeline.isOpen())BildraumTimeline.render();
   }
   c.notice=Object.keys(c.pending).length?(c.broad?'Google-Freigabe ergänzen':api().collaborationReady()?'Änderungen werden synchronisiert …':'Gemeinsame Änderungen sichern'):'';
  }catch(e){c.notice=e.message||'Synchronisation fehlgeschlagen';if(initial)throw e}
  finally{c.running=false;paintNotice();if(Object.keys(c.pending).length&&api().collaborationReady()&&!c.broad&&c.notice==='Änderungen werden synchronisiert …')schedule()}
 }
 async function albumOpened(record,items){
  if(record.driveAccount!==session()?.owner)return;
  const run=++discoverySerial,old=contexts.get(record.id);
  if(old){old.photos=[...new Set([...old.photos,...items.map(p=>p.driveId).filter(validId)])];old.active=true;paintNotice()}
  try{
   const id=preferredMeta.get(record.id)||old?.meta||await discover(record.driveId);if(run!==discoverySerial||record.id!==currentFolderId)return;
   if(!id){updateVisibility();return}
   const m=await verifySource(record.driveId);
   if(run!==discoverySerial||record.id!==currentFolderId)return;
   const c=old&&old.meta===id?old:{id:record.id,source:record.driveId,meta:id,account:record.driveAccount,owned:!!m.ownedByMe,base:map(),pending:map(),ready:false,running:false};
   preferredMeta.delete(record.id);c.photos=[...new Set([...(c.photos||[]),...items.map(p=>p.driveId).filter(validId)])];c.active=true;c.notice='Album wird synchronisiert …';contexts.set(c.id,c);paintNotice();updateVisibility();
   await reconcile(c,true)
  }catch(e){const c=contexts.get(record.id);if(c){c.notice=e.message;paintNotice()}else if(record.id===currentFolderId)console.warn('Bildraum Zusammenarbeit:',e.message)}
 }
 function paintNotice(){
  const c=contexts.get(currentFolderId);indicator.hidden=!c||atHome||!c.notice;indicator.textContent=c?.notice||'';
  if(!indicator.hidden)indicator.setAttribute('aria-label',c.notice+' · Synchronisieren');
 }
 indicator.onclick=()=>{const c=contexts.get(currentFolderId);if(!c||c.running)return;void (async()=>{try{
  if(!api().collaborationReady()||c.broad){if(c.broad&&!confirm('Google benötigt für diesen gemeinsam genutzten Ordner eine weitergehende Drive-Freigabe. Bildraum nutzt sie nur für Albumdaten und Zugriffsverwaltung. Fortfahren?'))return;await api().authorizeCollaboration(!!c.broad||!!c.owned)}
  await reconcile(c)
 }catch(e){c.notice=e.message;paintNotice()}})()};
 function inviteUrl(ctx){const u=new URL(location.href);u.search='';u.hash='collab='+ctx.source+'.'+ctx.meta;return u.href}
 function parseInvite(raw){const u=new URL(raw,location.href);if(u.origin!==location.origin||u.pathname!==location.pathname)return null;const p=u.hash.match(/^#collab=([A-Za-z0-9_-]{1,200})\.([A-Za-z0-9_-]{1,200})$/);return p&&p[1]!==p[2]?{source:p[1],meta:p[2]}:null}
 function showPanels(){
  const connected=!!session();$c('collabConnectPanel').hidden=connected;
  $c('collabSharePanel').hidden=dialogMode!=='share'||!connected||!sourceInfo?.ownedByMe||!sourceInfo?.capabilities?.canShare;
  $c('collabParticipantPanel').hidden=dialogMode!=='share'||!connected||!sourceInfo||sourceInfo.ownedByMe;
  $c('collabSharedPanel').hidden=dialogMode!=='shared'||!connected;
  $c('collabJoinPanel').hidden=dialogMode!=='join'||!connected;
  $c('collabConsentHint').hidden=api()?.collaborationReady(true)||!sourceInfo?.ownedByMe;
  $c('collabTitle').textContent=dialogMode==='shared'?'Mit mir geteilt':dialogMode==='join'?'Geteiltes Album':'Teilen';
  $c('collabContext').textContent=dialogMode==='share'?(sourceInfo?.name||dialogRecord?.name||''):dialogMode==='join'?'Du wurdest zu einem Album eingeladen.':'';
 }
 async function run(fn){
  if(busy)return;busy=true;const buttons=[...dialog.querySelectorAll('button:not(#collabClose)')];buttons.forEach(b=>b.disabled=true);
  status('Wird verarbeitet …');
  try{await fn()}catch(e){status(e.message||'Aktion fehlgeschlagen.')}
  finally{busy=false;buttons.forEach(b=>b.disabled=false);showPanels()}
 }
 function show(mode){dialogMode=mode;sourceInfo=null;shareMeta=null;status('');showPanels();if(!dialog.open)dialog.showModal();fitOpenDialogs()}
 async function renderPerms(){
  const el=$c('collabPerms');el.replaceChildren();if(!shareMeta){el.textContent='Nur du';return}
  const [original,shared]=await Promise.all([permissions(dialogRecord.driveId),permissions(shareMeta)]),ul=document.createElement('ul');
  for(const p of shared.filter(p=>p.type==='user'&&p.role!=='owner'&&!p.deleted)){
   const existing=original.filter(a=>a.type==='user'&&a.id===p.id&&!a.deleted);
   const li=document.createElement('li'),span=document.createElement('span');span.textContent=(p.emailAddress||p.displayName||'Google-Nutzer')+' · '+(existing.some(isWriter)?'Original-Schreibrecht prüfen':p.role==='writer'?'Kann bearbeiten':'Kann ansehen');li.append(span);
   if(p.role==='writer'&&validId(p.id)){
    const b=document.createElement('button');b.type='button';b.textContent='Bearbeitung entziehen';b.onclick=()=>void run(async()=>{
     if(!confirm('Gemeinsame Bearbeitung für diese Person entfernen? Bestehende reine Google-Drive-Freigaben bleiben erhalten.')){status('');return}
     if(!api().collaborationReady(true))await api().authorizeCollaboration(true);
     const ctx={source:dialogRecord.driveId,meta:shareMeta};const s=await verifySource(ctx.source),m=await inspectMeta(ctx);
     if(!s.ownedByMe||!m.ownedByMe)throw Error('Nur der Eigentümer kann den Zugriff verwalten.');
     await write(ctx,'files/'+ctx.meta+'/permissions/'+p.id,{}, {method:'DELETE'});await renderPerms();status('Bearbeitungszugriff entfernt.')
    });li.append(b)
   }ul.append(li)
  }
  if(!ul.children.length)el.textContent='Nur du';else el.append(ul)
 }
 async function openShare(){
  dialogRecord=current();if(!dialogRecord?.driveId)return;show('share');$c('collabEmail').value='';
  if(!session())return;
  await run(async()=>{sourceInfo=await verifySource(dialogRecord.driveId);shareMeta=contexts.get(dialogRecord.id)?.meta||await discover(dialogRecord.driveId);showPanels();if(sourceInfo.ownedByMe&&sourceInfo.capabilities?.canShare){await renderPerms();status('')}else status('Nur der Eigentümer mit Freigaberecht kann weitere Personen einladen.')})
 }
 async function initShared(record){
  const src=await verifySource(record.driveId),root=await get('files/root',{fields:'id'});
  if(!src.ownedByMe||!src.capabilities?.canShare||src.id===root.id||record.driveId===root.id)throw Error('Bitte einen eigenen Foto-Unterordner auswählen.');
  ensureUnlinked(record.id);if(!await window.BildraumSync.backup('sync'))throw Error('Albumdaten konnten vor dem Teilen nicht gesichert werden.');
  let meta=await discover(record.driveId),fresh=!meta;
  const c={id:record.id,source:record.driveId,meta,account:record.driveAccount,owned:true,photos:allPhotos.map(p=>p.driveId).filter(validId),base:map(),pending:map(),ready:false,running:false,notice:''};
  if(fresh){
   const m=await write(c,'files',{fields:'id,appProperties,mimeType'},json('POST',{name:'.Bildraum-Album – '+clean(src.name),mimeType:FOLDER,writersCanShare:false,appProperties:{bildraumCollab:MARK,source:c.source}}));
   if(!validId(m.id)||m.id===c.source)throw Error('Gemeinsamer Bereich konnte nicht angelegt werden.');c.meta=m.id;
   // Publish all existing album data BEFORE granting the recipient access.
   c.base=snapshot(c);c.pending={...c.base};c.ready=true;contexts.set(c.id,c);persistContexts();await send(c,c.pending);
  }else if(contexts.has(c.id)){const existing=contexts.get(c.id);await reconcile(existing,true);return existing}
  else {contexts.set(c.id,c);await reconcile(c,true)}
  c.ready=true;contexts.set(c.id,c);persistContexts();return c
 }
 async function invitePerson(target){
  const record=dialogRecord;if(!record||record.id!==currentFolderId)throw Error('Bitte das Album öffnen.');if(loading||syncing||window.BildraumSync?.busy())throw Error('Das Album wird noch synchronisiert. Bitte gleich erneut teilen.');ensureUnlinked(record.id);
  const who=email(target);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who))throw Error('Bitte eine gültige E-Mail-Adresse eingeben.');
  // Clicking Teilen is the one user gesture; launch Google consent immediately
  // rather than requiring a separate setup button or API key.
  if(!api().collaborationReady(true))await api().authorizeCollaboration(true);
  if(window.BildraumSync?.busy())throw Error('Bitte warte, bis die persönliche Sicherung abgeschlossen ist.');
  const src=await verifySource(record.driveId);if(!src.ownedByMe)throw Error('Nur der Eigentümer kann einladen.');
  const plan=invitePlan(await permissions(record.driveId),who);
  const c=await initShared(record);shareMeta=c.meta;
  const m=await inspectMeta(c);if(!m.ownedByMe||!m.capabilities?.canShare)throw Error('Freigaberechte fehlen.');
  if(Object.keys(c.pending).length){await send(c,c.pending);if(Object.keys(c.pending).length)throw Error('Änderungen noch nicht vollständig gesichert. Bitte erneut versuchen.')}
  let created=null,notified=false;
  try{
   // Only the metadata invitation sends a Google email, with the direct album link.
   if(!plan.reader)created=await write(c,'files/'+c.source+'/permissions',{fields:'id,role',sendNotificationEmail:false},json('POST',{type:'user',role:'reader',emailAddress:who}));
   const old=(await permissions(c.meta)).find(p=>p.type==='user'&&!p.deleted&&email(p.emailAddress)===who);
   if(old?.role!=='writer'){
    if(old)throw Error('Diese Person hat bereits eine abweichende Freigabe. Bitte in Google Drive prüfen.');
    await write(c,'files/'+c.meta+'/permissions',{fields:'id,role',sendNotificationEmail:true,emailMessage:'Du wurdest zu einem Bildraum-Album eingeladen. Öffne es hier: '+inviteUrl(c)},json('POST',{type:'user',role:'writer',emailAddress:who}));notified=true;
   }
  }catch(e){
   if(created?.id&&validId(created.id))try{await write(c,'files/'+c.source+'/permissions/'+created.id,{}, {method:'DELETE'})}catch{throw Error('Einladung nicht vollständig. Bitte die Betrachter-Freigabe in Google Drive prüfen.')}
   throw e
  }
  const confirmed=invitePlan(await permissions(c.source),who),shared=(await permissions(c.meta)).some(p=>p.type==='user'&&!p.deleted&&email(p.emailAddress)===who&&p.role==='writer');
  if(!confirmed.reader||!shared)throw Error('Google hat beide Freigaben noch nicht bestätigt. Bitte erneut prüfen.');
  $c('collabEmail').value='';await renderPerms();updateVisibility();window.BildraumHomeCollections?.invalidateRemote();status(notified?'Mit '+who+' geteilt. Die Einladung wurde per E-Mail verschickt.':who+' hat bereits Zugriff.');
 }
 async function personalSyncProtection(owner){
  if(session()?.owner!==owner)throw Error('Google-Konto gewechselt.');
  const rows=await list(markerQuery,'id,mimeType,trashed,appProperties,ownedByMe',3000);
  if(session()?.owner!==owner)throw Error('Google-Konto gewechselt.');
  const folders=new Set(rows.filter(m=>validId(m.appProperties?.source)&&hasMeta(m,m.appProperties.source)).map(m=>'drive:'+owner+':'+m.appProperties.source));
  const photos=new Set();
  for(const c of contexts.values())if(c.account===owner){folders.add(c.id);for(const id of c.photos)photos.add(localPhotoKey(owner,id))}
  return {folders,photos}
 }
 async function sharedAlbums(){
  const rows=await list(markerQuery+" and sharedWithMe = true",'id,name,mimeType,trashed,appProperties,ownedByMe',500),result=[];
  for(const m of rows){
   const id=m.appProperties?.source;if(!validId(id)||!hasMeta(m,id))continue;
   try{const s=await verifySource(id);if(!s.ownedByMe&&!s.capabilities?.canEdit)result.push({source:id,meta:m.id,name:s.name})}catch{}
  }return result
 }
 // Read-only dashboard discovery, only for the currently connected account.
 async function homeShared(visited={}){
  const owner=session()?.owner;if(!owner)return {folders:[],activity:[]};
  const rows=await list(markerQuery,'id,name,mimeType,trashed,appProperties,ownedByMe,shared',500);
  const folders=[];
  for(let i=0;i<rows.length;i+=6){
   if(session()?.owner!==owner)throw Error('Google-Konto gewechselt.');
   const matches=await Promise.all(rows.slice(i,i+6).map(async m=>{
    const source=m.appProperties?.source;
    if(!validId(source)||!hasMeta(m,source)||m.ownedByMe&&m.shared!==true)return null;
    if(albumHidden('drive:'+owner+':'+source))return null;
    try{const src=await verifySource(source);if(!src.ownedByMe&&src.capabilities?.canEdit)return null;return {id:'drive:'+owner+':'+source,source,meta:m.id,name:src.name,owner,owned:!!src.ownedByMe}}catch{return null}
   }));folders.push(...matches.filter(Boolean))
  }
  const unique=[...new Map(folders.map(f=>[f.id,f])).values()],owned=unique.filter(f=>f.owned);
  let activity=[],activityError="";
  if(owned.length)try{
   // Event files are created once; Drive supplies their authenticated author.
   // Never infer an author from the payload or count one's own event as new.
   const since=Math.min(...owned.map(f=>Number(visited[f.id]?.last)||0));
   const changed=await list("trashed = false and appProperties has { key='bildraumCollabEvent' and value='"+MARK+"' }"+(since?" and createdTime > '"+new Date(since).toISOString()+"'":''),'id,createdTime,parents,appProperties,owners(me),lastModifyingUser(me)',6000);
   activity=incomingActivity(changed,owned,visited)
  }catch(e){activityError=e.message||"Aktivitäten konnten nicht geladen werden."}
  if(session()?.owner!==owner)throw Error('Google-Konto gewechselt.');
  return {folders:unique,activity,activityError}
 }
 async function renderShared(){
  sharedList=await sharedAlbums();const el=$c('collabSharedList');el.replaceChildren();
  for(const item of sharedList){const b=document.createElement('button');b.type='button';b.className='collab-shared-row';b.textContent=item.name+' ›';b.onclick=()=>void run(()=>openInvited(item));el.append(b)}
  if(!el.children.length)el.textContent='Noch keine geteilten Alben.';status('');
 }
 async function openInvited(item){
  if(!atHome)throw Error('Bitte zuerst zur Startseite zurückkehren.');
  const s=await verifySource(item.source),m=await inspectMeta(item);
  if(!m.capabilities?.canAddChildren||!s.ownedByMe&&s.capabilities?.canEdit)throw Error('Die Freigabe ist nicht verfügbar oder die Originale sind nicht geschützt.');
  const owner=session()?.owner;if(!owner)throw Error('Bitte Google verbinden.');
  dialog.close();invite=null;history.replaceState(history.state,'',location.pathname+location.search);
  preferredMeta.set('drive:'+owner+':'+item.source,item.meta);await api().openCatalog({id:item.source,name:s.name,owner});
 }
 function openShared(){dialogRecord=null;show('shared');if(session())void run(renderShared)}
 function openJoin(){dialogRecord=null;show('join');if(session()&&invite)void run(()=>openInvited(invite))}
 $c('collabClose').onclick=()=>{if(!busy)dialog.close()};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 entry.onclick=()=>void openShare();action.onclick=()=>{$c('albumActionsDialog').close();void openShare()};home.onclick=openShared;
 $c('collabConnect').onclick=()=>{dialog.close();api().connectExplorer()};
 $c('collabRefreshShared').onclick=()=>void run(renderShared);$c('collabJoin').onclick=()=>void run(()=>openInvited(invite));
 $c('collabShareForm').onsubmit=e=>{e.preventDefault();const value=$c('collabEmail').value;void run(()=>invitePerson(value))};
 function updateVisibility(){
  const r=current(),c=r&&contexts.get(r.id);entry.hidden=!r?.driveId;action.hidden=!r?.driveId;home.hidden=!atHome;
  entry.querySelector('small').textContent=c?'Sterne, Tags und Momente gemeinsam':'Personen einladen';paintNotice()
 }
 function connected(){window.BildraumHomeCollections?.invalidateRemote();eventCache.clear();if(invite&&atHome)openJoin();else if(dialogMode==='shared'&&atHome)openShared();else if(dialogMode==='share'&&!atHome&&current()?.driveId)void openShare()}
 function disconnected(){window.BildraumHomeCollections?.invalidateRemote();eventCache.clear();if(dialog.open)dialog.close();paintNotice()}
 window.BildraumCollab={personalSyncProtection,shareBusy:()=>busy&&dialogMode==='share',albumOpened,connected,disconnected,homeShared,openHomeShared:async item=>{try{await openInvited(item)}catch(e){navNotice(e.message||"Album konnte nicht geöffnet werden.")}}};
 const observe=new MutationObserver(updateVisibility);observe.observe(document.body,{attributes:true,attributeFilter:['class']});observe.observe($c('albumTitle'),{childList:true});
 window.addEventListener('online',()=>{const c=contexts.get(currentFolderId);if(c)void reconcile(c)});
 window.addEventListener('focus',()=>{const c=contexts.get(currentFolderId);if(c&&!document.hidden)void reconcile(c)});
 setInterval(()=>{const c=contexts.get(currentFolderId);if(c&&!document.hidden&&!atHome)void reconcile(c)},15000);
 updateVisibility();
 if(location.hash.startsWith('#collab=')){invite=parseInvite(location.href);if(invite)openJoin()}
})();
