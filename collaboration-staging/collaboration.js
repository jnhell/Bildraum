'use strict';
(()=>{
 const MARK='bildraum-collab-staging-v1', FOLDER='application/vnd.google-apps.folder';
 const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
 const clean=s=>String(s??'').trim().slice(0,160);
 const cleanTags=s=>[...new Set((Array.isArray(s)?s:[]).map(clean).filter(Boolean))].slice(0,40);
 const email=s=>String(s||'').trim().toLowerCase();
 const isWriter=p=>['writer','owner','organizer','fileOrganizer'].includes(p?.role);
 const isReader=p=>p?.role==='reader'||p?.role==='commenter';
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s));
 function normalOp(key,value){
  if(key==='album.name')return typeof value==='string'&&clean(value)?clean(value):undefined;
  if(key==='album.tags')return Array.isArray(value)?cleanTags(value):undefined;
  const [type,id,field,...extra]=key.split('.');
  if(extra.length||!validId(id))return;
  if(type==='photo'&&field==='rating')return Number.isInteger(value)&&value>=0&&value<=5?value:undefined;
  if(type==='photo'&&field==='tags')return Array.isArray(value)?cleanTags(value):undefined;
  if(type==='moment'&&!field){if(value===null)return null;if(value&&clean(value.name)&&date(value.from)&&date(value.to)&&value.from<=value.to)return {name:clean(value.name),from:value.from,to:value.to}}
 }
 function merge(events,source){
  const values=Object.create(null),sorted=events.slice().sort((a,b)=>a.createdTime.localeCompare(b.createdTime)||a.id.localeCompare(b.id));
  for(const e of sorted){if(e.data?.format!==MARK||e.data.source!==source||typeof e.data.key!=='string')continue;const val=normalOp(e.data.key,e.data.value);if(val!==undefined)values[e.data.key]=val}
  return values;
 }
 function invitePlan(perms,target){
  const who=email(target);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who))throw Error('Bitte eine gültige Google-E-Mail-Adresse eingeben.');
  if(perms.some(p=>!p.deleted&&p.type!=='user'&&isWriter(p)))throw Error('Der Originalordner hat eine Gruppen-, Domain- oder öffentliche Schreibfreigabe. Bitte zuerst in Google Drive prüfen.');
  const matching=perms.filter(p=>!p.deleted&&p.type==='user'&&email(p.emailAddress)===who);
  if(matching.some(isWriter))throw Error('Diese Person hat bereits Schreibrechte an den Originalen. Bestehende Rechte werden nicht automatisch verändert.');
  return {who,reader:matching.find(isReader)||null};
 }
 if(typeof module==='object'&&module.exports){module.exports={normalOp,merge,invitePlan,validId};return}
 if(!window.BildraumCollabStage)return;
 const $c=id=>document.getElementById(id);
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-8a4 4 0 0 1 0 8"/></svg>';
 const entry=document.createElement('button');entry.type='button';entry.id='collabEntry';entry.hidden=true;entry.innerHTML=icon+'<span><strong>Gemeinsam</strong><small>Personen einladen · Gemeinsame Metadaten</small></span><span class="collab-arrow">›</span>';
 $c('albumFolderTags').after(entry);
 const action=document.createElement('button');action.type='button';action.id='collabAlbumAction';action.innerHTML=icon+'<span>Zugriff & Zusammenarbeit</span>';$c('albumActionsList').append(action);
 const detail=document.createElement('button');detail.type='button';detail.id='collabDetailEntry';detail.textContent='Gemeinsame Bewertung';detail.hidden=true;$c('tagWorkPanel').querySelector('.tag-work-rating').after(detail);
 const home=document.createElement('button');home.type='button';home.id='collabHomeEntry';home.textContent='Gemeinsamen Ordner öffnen';home.style.cssText='display:block;width:100%;margin:12px 0;padding:12px;background:#28282b;border:1px solid #444;color:#eee;border-radius:10px';$c('firstUseHint').after(home);
 const dialog=document.createElement('dialog');dialog.id='collabDialog';dialog.setAttribute('aria-labelledby','collabTitle');
 dialog.innerHTML=`
 <div class="collab-head"><h2 id="collabTitle">Gemeinsam</h2><button id="collabClose" type="button" aria-label="Schließen">×</button></div>
 <p id="collabContext"></p>
 <div id="collabConnectPanel" hidden><button type="button" class="primary" id="collabConnect">Mit Google verbinden</button><p>Nutze dein eigenes Google-Konto.</p></div>
 <div id="collabJoinPanel" hidden><label for="collabInviteInput">Bildraum-Einladungslink</label><input id="collabInviteInput" type="url" placeholder="Einladungslink einfügen"><button id="collabJoin" class="primary">Freigabe prüfen und öffnen</button></div>
 <div id="collabSetupPanel" hidden><h3>Gemeinsamen Bereich einrichten</h3><p>Die Originale bleiben im bisherigen Google-Drive-Ordner. Gemeinsame Metadaten werden in einem getrennten Testordner in deinem Drive gespeichert.</p><button id="collabAuthorize" class="primary">Zusätzliche Google-Freigabe erlauben</button><button id="collabCreate" class="primary">Gemeinsamen Bereich erstellen</button></div>
 <div id="collabPickerPanel" hidden class="collab-section"><h3>Google-Ordner für Bildraum freigeben</h3><p id="collabPickerHint"></p><label for="collabPickerKey">Google-Picker-API-Key (nur wenn erforderlich)</label><input id="collabPickerKey" type="password" autocomplete="off" placeholder="API-Key aus Google Cloud"><button id="collabPicker">Ordner im Google Picker auswählen</button><p><a id="collabDriveLink" target="_blank" rel="noopener noreferrer">In Google Drive öffnen</a></p></div>
 <div id="collabReadyPanel" hidden>
  <div class="collab-row"><button id="collabRefresh">Aktualisieren</button><button id="collabCopy">Einladungslink kopieren</button><button id="collabAuthAgain">Google-Schreibfreigabe</button></div>
  <div id="collabOwnerPanel" class="collab-section" hidden><h3>Personen einladen</h3><p>Originale: Betrachter · gemeinsame Metadaten: Bearbeiter. Bestehende Freigaben werden nicht herabgestuft.</p><label for="collabEmail">Google-Konto der Person</label><div class="collab-row"><input id="collabEmail" type="email" placeholder="name@gmail.com"><button class="primary" id="collabInvite">Einladen</button></div><div id="collabPerms" class="collab-perms"></div><p><a id="collabSourceLink" target="_blank" rel="noopener noreferrer">Originalfreigaben in Google Drive verwalten</a></p></div>
  <div class="collab-section"><h3>Gemeinsames Album</h3><label for="collabName">Gemeinsamer Name</label><div class="collab-row"><input id="collabName" maxlength="160"><button id="collabSaveName">Speichern</button></div><label for="collabAlbumTags">Gemeinsame Ordner-Tags (Komma-getrennt)</label><div class="collab-row"><input id="collabAlbumTags" placeholder="Urlaube, Ausflüge"><button id="collabSaveAlbumTags">Speichern</button></div></div>
  <div class="collab-section"><h3>Fotos einordnen</h3><label for="collabPhoto">Foto</label><select id="collabPhoto"></select><p id="collabPersonal">Deine Bewertung: –</p><label>Gemeinsame Bewertung</label><div class="collab-stars" id="collabStars"></div><button id="collabClearRating">Gemeinsame Bewertung entfernen</button><label for="collabPhotoTags" style="margin-top:12px">Gemeinsame Bild-Tags (Komma-getrennt)</label><div class="collab-row"><input id="collabPhotoTags" placeholder="Strand, Sonnenuntergang"><button id="collabSavePhotoTags">Speichern</button></div></div>
  <div class="collab-section"><h3>Gemeinsame Momente</h3><ul id="collabMoments"></ul><label for="collabMomentName">Name eines Moments</label><input id="collabMomentName" maxlength="160" placeholder="Ankunft am Meer"><div class="collab-row"><div style="flex:1"><label for="collabMomentFrom">Von</label><input id="collabMomentFrom" type="date"></div><div style="flex:1"><label for="collabMomentTo">Bis einschließlich</label><input id="collabMomentTo" type="date"></div></div><button id="collabAddMoment">Moment speichern</button></div>
 </div><p id="collabStatus" role="status" aria-live="polite"></p>`;
 document.body.append(dialog);
 let source=null,meta=null,state=Object.create(null),sourceInfo=null,metaInfo=null,owner=false,writeTarget=null,busy=false,selectPhoto='',joinMode=false,invite=null;
 const api=()=>window.BildraumDrive, session=()=>api()?.syncSession(), status=s=>$c('collabStatus').textContent=s;
 const get=(path,params={})=>{if(!session())throw Error('Google Drive bitte verbinden.');return api().syncRequest(path,params)};
 const write=(path,params,options)=>{if(!session()||!api().filmReady())throw Error('Bitte zuerst die zusätzliche Google-Schreibfreigabe erlauben.');return api().collaborationRequest(path,params,options)};
 const json=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const info=id=>get('files/'+id,{fields:'id,name,mimeType,trashed,ownedByMe,driveId,appProperties,capabilities(canEdit,canShare,canAddChildren)'});
 const hasMeta=(m,s)=>m?.id!==s&&m?.mimeType===FOLDER&&!m.trashed&&m.appProperties?.bildraumCollab===MARK&&m.appProperties?.source===s;
 async function list(q,fields,max=1200){
  let items=[],pageToken;
  do{const r=await get('files',{q,fields:'nextPageToken,files('+fields+')',pageSize:1000,spaces:'drive',...(pageToken?{pageToken}:{})});items.push(...(r.files||[]));pageToken=r.nextPageToken;if(items.length>max)throw Error('Dieses Staging-Albumspektrum ist zu groß. Bitte einen kleinen Testordner verwenden.')}while(pageToken);
  return items;
 }
 async function permissions(id){
  const rows=[];let pageToken;
  do{const r=await get('files/'+id+'/permissions',{fields:'nextPageToken,permissions(id,type,role,emailAddress,displayName,deleted)',pageSize:100,...(pageToken?{pageToken}:{})});rows.push(...(r.permissions||[]));pageToken=r.nextPageToken}while(pageToken);
  return rows;
 }
 async function verifySource(id){
  if(!validId(id))throw Error('Ungültiger Ordner.');
  const m=await info(id);
  if(m.mimeType!==FOLDER||m.trashed||m.driveId||m.appProperties?.bildraumCollab)throw Error('Nur normale Google-Drive-Fotoordner werden im Staging unterstützt.');
  return m;
 }
 async function inspectMeta(id){
  if(!validId(id)||id===source)throw Error('Ungültiger Metadatenordner.');
  const m=await info(id);if(!hasMeta(m,source))throw Error('Einladungslink passt nicht zu diesem Fotoordner.');return m;
 }
 async function discover(){
  const rows=await list("trashed = false and mimeType = '"+FOLDER+"' and appProperties has { key='bildraumCollab' and value='"+MARK+"' } and appProperties has { key='source' and value='"+source+"' }",'id,name,mimeType,trashed,appProperties,ownedByMe',25);
  const found=rows.filter(m=>hasMeta(m,source));if(found.length>1)throw Error('Mehrere gemeinsame Testordner gefunden. Bitte den konkreten Einladungslink verwenden.');return found[0]?.id||null;
 }
 async function ensureWritable(){
  metaInfo=await inspectMeta(meta);
  if(!metaInfo.capabilities?.canAddChildren)throw Error('Du hast keine Schreibfreigabe für gemeinsame Metadaten.');
  try{await write('files/'+meta,{fields:'id,appProperties,capabilities(canAddChildren)'});writeTarget=null;$c('collabPickerPanel').hidden=true;}
  catch(e){if([403,404].includes(e.httpStatus)){offerPicker(meta,'Wähle den getrennten Metadatenordner im Google Picker aus.');}throw e}
 }
 async function refresh(){
  metaInfo=await inspectMeta(meta);
  sourceInfo=await verifySource(source);
  if(!sourceInfo.ownedByMe&&(sourceInfo.capabilities?.canEdit||sourceInfo.capabilities?.canAddChildren))throw Error('Dieses Google-Konto besitzt bereits Schreibrechte am Fotoordner. Der Schutz der Originale kann so nicht zugesichert werden.');
  owner=!!sourceInfo.ownedByMe&&!!metaInfo.ownedByMe&&!!sourceInfo.capabilities?.canShare&&!!metaInfo.capabilities?.canShare;
  const rows=await list("'"+meta+"' in parents and trashed = false and appProperties has { key='bildraumCollabEvent' and value='"+MARK+"' }",'id,createdTime,size,appProperties');
  const events=[];
  for(let i=0;i<rows.length;i+=8){
   const chunk=await Promise.all(rows.slice(i,i+8).filter(r=>validId(r.id)&&r.createdTime&&Number(r.size)<=32768&&r.appProperties?.source===source).map(async r=>({id:r.id,createdTime:r.createdTime,data:await get('files/'+r.id,{alt:'media'})})));
   events.push(...chunk);
  }
  state=merge(events,source);
  renderReady();
  if(owner)await renderPerms();
 }
 function offerPicker(id,message){
  writeTarget=id;$c('collabPickerPanel').hidden=false;$c('collabPickerHint').textContent=message;
  $c('collabDriveLink').href='https://drive.google.com/drive/folders/'+id;
 }
 function invitation(){
  const url=new URL(location.href);url.search='';url.hash='';url.hash='collab='+source+'.'+meta;return url.href;
 }
 function parseInvite(raw){
  const url=new URL(raw,location.href);
  if(url.origin!==location.origin||url.pathname!==location.pathname)throw Error('Bitte einen Einladungslink dieses Staging verwenden.');
  const m=url.hash.match(/^#collab=([A-Za-z0-9_-]{1,200})\.([A-Za-z0-9_-]{1,200})$/);
  if(!m||m[1]===m[2])throw Error('Der Einladungslink ist ungültig.');return {source:m[1],meta:m[2]};
 }
 function current(){return currentAlbumRecord()}
 function showPanels(){
  $c('collabConnectPanel').hidden=!!session();$c('collabJoinPanel').hidden=!joinMode;
  $c('collabSetupPanel').hidden=joinMode||!source||!!meta||!session()||!sourceInfo?.ownedByMe;
  $c('collabReadyPanel').hidden=!meta||!metaInfo||joinMode;
  $c('collabAuthorize').hidden=!!api()?.filmReady();$c('collabCreate').disabled=!api()?.filmReady();
  $c('collabContext').textContent=joinMode?'Einladung für einen bestehenden Google-Drive-Ordner':sourceInfo?.name||current()?.name||'Google Drive';
 }
 function renderReady(){
  showPanels();
  $c('collabOwnerPanel').hidden=!owner;
  $c('collabSourceLink').href='https://drive.google.com/drive/folders/'+source;
  $c('collabName').value=state['album.name']||sourceInfo.name;
  $c('collabAlbumTags').value=(state['album.tags']||[]).join(', ');
  const p=$c('collabPhoto');p.replaceChildren();const photosHere=current()?.driveId===source?allPhotos.filter(p=>validId(p.driveId)):[];
  for(const photo of photosHere){const o=document.createElement('option');o.value=photo.driveId;o.textContent=photo.name;p.append(o)}
  if(photosHere.some(p=>p.driveId===selectPhoto))p.value=selectPhoto;selectPhoto=p.value;renderPhoto();
  const moments=$c('collabMoments');moments.replaceChildren();
  for(const [k,v] of Object.entries(state).filter(([k,v])=>k.startsWith('moment.')&&v).sort((a,b)=>a[1].from.localeCompare(b[1].from))){
   const li=document.createElement('li'),label=document.createElement('span'),del=document.createElement('button');label.textContent=v.name+' · '+v.from+' – '+v.to;del.textContent='Entfernen';del.style.marginLeft='8px';del.onclick=()=>{if(confirm('Gemeinsamen Moment entfernen?'))void run(()=>append(k,null))};li.append(label,del);moments.append(li);
  }
  if(!moments.children.length){const li=document.createElement('li');li.textContent='Noch keine gemeinsamen Momente';moments.append(li)}
 }
 function renderPhoto(){
  const id=$c('collabPhoto').value,photo=allPhotos.find(p=>p.driveId===id),rating=state['photo.'+id+'.rating']||0;
  $c('collabPersonal').textContent='Deine Bewertung: '+(photo?ratingOf(photo)+' von 5 (nur persönlich)':'–');
  const stars=$c('collabStars');stars.replaceChildren();
  for(let n=1;n<=5;n++){const b=document.createElement('button');b.type='button';b.textContent=n<=rating?'★':'☆';b.disabled=!id;b.setAttribute('aria-label',n+' gemeinsame Sterne');b.setAttribute('aria-pressed',String(n<=rating));b.onclick=()=>void run(()=>append('photo.'+id+'.rating',n));stars.append(b)}
  $c('collabPhotoTags').value=(state['photo.'+id+'.tags']||[]).join(', ');$c('collabClearRating').disabled=!id;$c('collabSavePhotoTags').disabled=!id;
 }
 async function renderPerms(){
  const [original,shared]=await Promise.all([permissions(source),permissions(meta)]);
  const el=$c('collabPerms');el.replaceChildren();const ul=document.createElement('ul');
  for(const p of shared.filter(p=>p.type==='user'&&p.role!=='owner'&&!p.deleted)){
   const existing=original.filter(a=>a.type==='user'&&a.id===p.id&&!a.deleted);
   const li=document.createElement('li'),span=document.createElement('span');
   const label=existing.some(isWriter)?'Achtung: Original-Schreibrecht vorhanden':existing.some(isReader)?'Originale: Betrachter':'Originalzugriff nicht direkt bestätigt';
   span.textContent=(p.emailAddress||p.displayName||'Google-Nutzer')+' · '+label+' · Metadaten: '+(p.role==='writer'?'Bearbeiter':'Betrachter');li.append(span);
   if(p.role==='writer'&&validId(p.id)){
    const b=document.createElement('button');b.textContent='Metadaten-Zugriff entfernen';b.style.marginTop='5px';b.onclick=()=>{if(confirm('Metadaten-Zugriff entfernen? Bereits vorhandener Zugriff auf Originale bleibt unverändert.'))void run(async()=>{await inspectMeta(meta);if(!owner)throw Error('Nur Eigentümer darf Freigaben verwalten.');await write('files/'+meta+'/permissions/'+p.id,{}, {method:'DELETE'});await refresh();status('Metadaten-Zugriff entfernt. Originalfreigabe bei Bedarf separat in Drive entfernen.')})};li.append(b);
   }ul.append(li);
  }
  if(!ul.children.length){const li=document.createElement('li');li.textContent='Noch niemand eingeladen';ul.append(li)}el.append(ul);
 }
 async function append(key,value){
  if(!meta||!source||normalOp(key,value)===undefined)throw Error('Bitte gültige Angaben machen.');
  if(key.startsWith('photo.')&&!allPhotos.some(p=>p.driveId===key.split('.')[1])||current()?.driveId!==source)throw Error('Bitte den zugehörigen Fotoordner öffnen.');
  await ensureWritable();
  const event={format:MARK,source,key,value:normalOp(key,value)},boundary='bildraum_'+crypto.randomUUID().replaceAll('-','');
  const file={name:'Bildraum-Ereignis-'+crypto.randomUUID()+'.json',mimeType:'application/json',parents:[meta],appProperties:{bildraumCollabEvent:MARK,source}};
  const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(file)+'\r\n--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(event)+'\r\n--'+boundary+'--';
  await write('https://www.googleapis.com/upload/drive/v3/files',{uploadType:'multipart',fields:'id'}, {method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
  await refresh();status('Gemeinsame Änderung gespeichert.');
 }
 async function authorize(){
  if(!session())throw Error('Bitte zuerst mit Google verbinden.');
  if(!window.google?.accounts?.oauth2){await api().prepareFilmAuth();status('Google ist bereit. Bitte noch einmal auf die Freigabe tippen.');return}
  await api().authorizeFilm();if(!api().filmReady())throw Error('Schreibfreigabe fehlt.');showPanels();status('Separate Google-Freigabe ist aktiv.');
 }
 async function create(){
  sourceInfo=await verifySource(source);
  const root=await get('files/root',{fields:'id'});
  if(!sourceInfo.ownedByMe||source===root.id||!sourceInfo.capabilities?.canShare)throw Error('Bitte einen eigenen Foto-Unterordner auswählen, nicht die Drive-Hauptebene.');
  const existing=await discover();if(existing){meta=existing;await refresh();return}
  if(!confirm('Einen getrennten gemeinsamen Testordner in deinem Google Drive erstellen? Es wird kein Original verändert.'))return;
  const m=await write('files',{fields:'id,appProperties,mimeType'},json('POST',{name:'Bildraum Staging – '+clean(sourceInfo.name),mimeType:FOLDER,writersCanShare:false,appProperties:{bildraumCollab:MARK,source}}));
  if(!validId(m.id)||m.id===source)throw Error('Metadatenordner konnte nicht bestätigt werden.');
  meta=m.id;await refresh();status('Gemeinsamer Testbereich erstellt. Nun kannst du eine Person einladen.');
 }
 async function invitePerson(){
  if(!owner)throw Error('Nur der Eigentümer kann Personen einladen.');
  sourceInfo=await verifySource(source);metaInfo=await inspectMeta(meta);
  if(!sourceInfo.ownedByMe||!metaInfo.ownedByMe||!sourceInfo.capabilities?.canShare||!metaInfo.capabilities?.canShare||source===(await get('files/root',{fields:'id'})).id)throw Error('Freigaberechte fehlen oder Drive-Hauptebene ausgewählt.');
  const plan=invitePlan(await permissions(source),$c('collabEmail').value);
  if(!confirm('Einladen: '+plan.who+'\nOriginalordner: Betrachter · Metadatenordner: Bearbeiter. Die Person erhält Google-Freigaben.'))return;
  // Check metadata authorisation before mutating any ACL.
  await ensureWritable();
  let created=null;
  try{
   if(!plan.reader){
    try{created=await write('files/'+source+'/permissions',{fields:'id,role',sendNotificationEmail:true},json('POST',{type:'user',role:'reader',emailAddress:plan.who}))}
    catch(e){if([403,404].includes(e.httpStatus)){offerPicker(source,'Google erlaubt die Freigabe dieses bestehenden Fotoordners noch nicht. Wähle genau diesen Ordner im Picker aus oder gib in Drive manuell nur Betrachter-Zugriff, dann erneut einladen.');throw Error('Google verlangt die Autorisierung des Fotoordners. Keine Metadatenfreigabe erteilt.')}throw e}
   }
   const shared=await permissions(meta);
   const old=shared.find(p=>p.type==='user'&&!p.deleted&&email(p.emailAddress)===plan.who);
   if(old?.role!=='writer'){
    if(old)throw Error('Für diese Person besteht bereits eine andere Metadatenfreigabe. Bitte in Google Drive überprüfen.');
    await write('files/'+meta+'/permissions',{fields:'id,role',sendNotificationEmail:true,emailMessage:'Öffne Bildraum Staging: '+invitation()},json('POST',{type:'user',role:'writer',emailAddress:plan.who}));
   }
  }catch(e){
   if(created?.id&&validId(created.id)){
    try{await write('files/'+source+'/permissions/'+created.id,{}, {method:'DELETE'})}catch{throw Error('Einladung nicht vollständig. Original-Betrachterfreigabe wurde bereits erstellt und konnte nicht zurückgenommen werden. Bitte in Google Drive prüfen.')}
   }
   throw e;
  }
  await refresh();const verifiedSource=invitePlan(await permissions(source),plan.who),verifiedMeta=(await permissions(meta)).find(p=>p.type==='user'&&!p.deleted&&email(p.emailAddress)===plan.who&&p.role==='writer');if(!verifiedSource.reader||!verifiedMeta)throw Error('Freigaben wurden noch nicht vollständig bestätigt. Bitte in Google Drive prüfen und aktualisieren.');status('Freigaben eingerichtet und bestätigt. Kopiere den Einladungslink und sende ihn der Person.');
 }
 async function openAlbum(photoId){
  const r=current();if(!r?.driveId||!validId(r.driveId))return;
  joinMode=false;source=r.driveId;meta=null;metaInfo=null;sourceInfo=null;state=Object.create(null);selectPhoto=photoId||'';owner=false;writeTarget=null;
  $c('collabPickerPanel').hidden=true;$c('collabReadyPanel').hidden=true;showPanels();if(!dialog.open)dialog.showModal();
  await run(async()=>{sourceInfo=await verifySource(source);meta=await discover();if(meta)await refresh();else{showPanels();if(!sourceInfo.ownedByMe)status('Noch kein gemeinsamer Bereich vorhanden oder du benötigst den Einladungslink.');else status('Gemeinsamen Bereich für diesen Testordner einrichten.')}});
 }
 function openJoin(raw=''){
  joinMode=true;source=null;meta=null;metaInfo=null;sourceInfo=null;owner=false;$c('collabPickerPanel').hidden=true;$c('collabInviteInput').value=raw;showPanels();if(!dialog.open)dialog.showModal();status('Google-Zugriff und Metadatenfreigabe werden beim Öffnen geprüft.');
 }
 async function join(){
  const link=parseInvite($c('collabInviteInput').value);source=link.source;meta=link.meta;await refresh();
  if(!atHome)throw Error('Bitte zuerst zur Startseite zurückkehren.');
  if(!metaInfo?.capabilities?.canAddChildren)throw Error('Du hast noch keine Bearbeitungsfreigabe für gemeinsame Metadaten.');
  const s=session();if(!s)throw Error('Google bitte verbinden.');
  const folder={id:source,name:sourceInfo.name,owner:s.owner};
  // register/open uses the recipient’s own local album and photo keys.
  dialog.close();joinMode=false;await api().openCatalog(folder);
  history.replaceState(history.state,'',location.pathname+location.search);
 }
 async function run(fn){
  if(busy)return;busy=true;const buttons=[...dialog.querySelectorAll('button:not(#collabClose)')];buttons.forEach(b=>{b.dataset.wasDisabled=String(b.disabled);b.disabled=true});status('Wird verarbeitet …');
  try{await fn()}catch(e){status(e.message||'Aktion fehlgeschlagen.');}
  finally{busy=false;for(const b of buttons){b.disabled=b.dataset.wasDisabled==='true';delete b.dataset.wasDisabled}showPanels();if(metaInfo&&!joinMode)renderPhoto()}
 }
 $c('collabClose').onclick=()=>{if(!busy)dialog.close()};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 entry.onclick=()=>void openAlbum();action.onclick=()=>{$c('albumActionsDialog').close();void openAlbum()};detail.onclick=()=>void openAlbum(photos[index]?.driveId);
 home.onclick=()=>openJoin(invite||'');
 $c('collabConnect').onclick=()=>{dialog.close();api().connectExplorer();status('Bitte nach Google-Anmeldung erneut öffnen.');};
 $c('collabJoin').onclick=()=>void run(join);
 $c('collabAuthorize').onclick=$c('collabAuthAgain').onclick=()=>void run(authorize);
 $c('collabCreate').onclick=()=>void run(create);
 $c('collabInvite').onclick=()=>void run(invitePerson);
 $c('collabRefresh').onclick=()=>void run(async()=>{await refresh();status('Gemeinsame Metadaten aktualisiert.')});
 $c('collabCopy').onclick=()=>void run(async()=>{if(!meta||!source)throw Error('Kein Einladungslink verfügbar.');await navigator.clipboard.writeText(invitation());status('Einladungslink kopiert. Der Link ersetzt keine Google-Freigabe.')});
 $c('collabPicker').onclick=()=>void run(async()=>{if(!writeTarget)throw Error('Kein Ordner zur Auswahl.');await api().collaborationPickFolder(writeTarget,$c('collabPickerKey').value);$c('collabPickerPanel').hidden=true;writeTarget=null;status('Ordner autorisiert. Bitte die gewünschte Aktion erneut ausführen.')});
 $c('collabPhoto').onchange=()=>{selectPhoto=$c('collabPhoto').value;renderPhoto()};
 const comma=id=>cleanTags($c(id).value.split(','));
 $c('collabSaveName').onclick=()=>void run(()=>append('album.name',$c('collabName').value));
 $c('collabSaveAlbumTags').onclick=()=>void run(()=>append('album.tags',comma('collabAlbumTags')));
 $c('collabClearRating').onclick=()=>void run(()=>append('photo.'+selectPhoto+'.rating',0));
 $c('collabSavePhotoTags').onclick=()=>void run(()=>append('photo.'+selectPhoto+'.tags',comma('collabPhotoTags')));
 $c('collabAddMoment').onclick=()=>void run(()=>append('moment.'+crypto.randomUUID(),{name:$c('collabMomentName').value,from:$c('collabMomentFrom').value,to:$c('collabMomentTo').value}));
 function updateVisibility(){const r=current();entry.hidden=!r?.driveId;detail.hidden=!r?.driveId;action.hidden=!r?.driveId;home.hidden=!atHome}
 const observe=new MutationObserver(updateVisibility);observe.observe(document.body,{attributes:true,attributeFilter:['class']});observe.observe($c('albumTitle'),{childList:true});updateVisibility();
 if(location.hash.startsWith('#collab=')){invite=location.href;openJoin(invite);}
})();
