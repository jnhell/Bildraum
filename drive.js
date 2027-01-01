'use strict';
(() => {
const scope='https://www.googleapis.com/auth/drive.readonly', appScope='https://www.googleapis.com/auth/drive.appdata', root='https://www.googleapis.com/drive/v3/', clientKey='bildraum.drive.client.v1', ownerKey='bildraum.drive.owner.v1', loginHintKey='bildraum.drive.loginHint.v1';
// Public OAuth web client ID: set once for the deployed app, never put a client secret here.
const publicClientId='539112242363-ucrokqu2uigsge3hehb8cantf0k6tg0f.apps.googleusercontent.com';
let rememberedOwner='',rememberedEmail='';
try{rememberedOwner=localStorage.getItem(ownerKey)||'';rememberedEmail=localStorage.getItem(loginHintKey)||'';}catch{}
const d=$('driveDialog'), input=$('driveClient'), status=$('driveStatus'), browser=$('driveBrowser'), connect=$('driveConnect'), disconnect=$('driveDisconnect'), folders=$('driveFolders');
const placeholder='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%224%22 height=%224%22%3E%3Cpath fill=%22%23191b1e%22 d=%22M0 0h4v4H0z%22/%3E%3C/svg%3E';
let explorerAuth=false;const catalogMemo=new Map();
let canAppData=false, token='', expires=0, account='', gisJob=null, authBusy=false, chooseAccountNext=false, authEpoch=0, browseEpoch=0, trail=[], browseRows=[], reconnect=null, ctx=null, obs=null, queue=new Set(), fallbackQueue=new Set(), wanted=new Set(), jobs=0, fallbackJobs=0, thumbRetryAt=0, anonymousRetryAt=0;
const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
const connected=()=>!!token&&Date.now()<expires&&!!account;
let profile=null,profileTimer=0;
function profileURL(value){try{const u=new URL(value);return u.protocol==='https:'&&/^lh[3-6]\.googleusercontent\.com$/.test(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:''}catch{return ''}}
function renderProfile(){
 const live=connected(),user=live&&profile?.owner===account?profile:null,src=user?.photo||'';
 for(const id of ['brNavProfile','brSettingsProfileImage']){const image=$(id);if(!image)continue;if(src){if(image.getAttribute('src')!==src){image.hidden=true;image.onload=()=>{if(image.getAttribute('src')===src&&connected()&&profile?.owner===account)image.hidden=false};image.onerror=()=>{image.hidden=true};image.src=src}}else{image.onload=image.onerror=null;image.hidden=true;image.removeAttribute('src')}}
 if($('brSettingsProfileName'))$('brSettingsProfileName').textContent=user?.name||'Google-Konto';
 clearTimeout(profileTimer);if(live)profileTimer=setTimeout(()=>updateAccount(),Math.max(100,expires-Date.now()+30));
}
const say=s=>{status.textContent=s;};
const cacheOn=$('driveCacheOn'),cacheAuto=$('driveCacheAuto'),cacheInfo=$('driveCacheInfo');
try{cacheOn.checked=localStorage.getItem('bildraum.drive.cache')!=='0';cacheAuto.checked=localStorage.getItem('bildraum.drive.cache.auto')!=='0';}catch{}
function cacheSay(s){cacheInfo.textContent=s;}
function note(c,key,n=1){if(!belongs(c))return;c.stats??=Object.create(null);c.stats[key]=(c.stats[key]||0)+n;}
function diagnostic(c){
 if(!belongs(c))return 'Kein Drive-Album geöffnet.';
 const stats=c.stats||{},n=allPhotos.filter(p=>p.thumb).length,failed=allPhotos.filter(p=>p.previewFailed&&!p.thumb).length;
 return ['Bildraum 9.0.0 · Bildlade-Diagnose',n+' / '+allPhotos.length+' lokale Vorschauen · '+allPhotos.filter(p=>p.stageRemotePreview).length+' direkte Vorschauen · '+failed+' fehlgeschlagen',
  'Große Originale zurückgestellt: '+allPhotos.filter(p=>p.stageDeferred).length,
  'Kleine Vorschauen: '+jobs+' aktiv / '+queue.size+' warten', 'Originale: '+fallbackJobs+' aktiv / '+fallbackQueue.size+' warten',
  'Verbindung: '+(connected()?'Google verbunden':'Google-Zugriff abgelaufen')+' · '+(slowConnection()?'Sparmodus':'Normal'),
  ...Object.entries(stats).filter(([k])=>k!=='Original-Bytes').map(([k,v])=>k+': '+v),
  'Originaldaten: '+((stats['Original-Bytes']||0)/1048576).toFixed(1)+' MB'].join('\n');
}
function progress(c){if(!belongs(c))return;const eligible=allPhotos.filter(p=>backgroundPreview(p,c)),n=eligible.filter(hasPreview).length,total=eligible.length,failed=eligible.filter(p=>p.previewFailed&&!p.thumb).length,el=$('driveCacheProgress');if(el){el.textContent='Vorschauen: '+n+' / '+total+(fallbackJobs?' · Vorschauen erstellen':failed?' · '+failed+' offen':'');el.hidden=!total;el.title='Bildlade-Diagnose kopieren';}void updateOffline(c);}
function copyDiagnostic(){if(!belongs(ctx))return;const summary=diagnostic(ctx);if(navigator.clipboard?.writeText){navigator.clipboard.writeText(summary).then(()=>navNotice('Lade-Diagnose kopiert'),()=>alert(summary));}else alert(summary);}
$('driveCacheProgress').onclick=$('stageLoadDiagnostic').onclick=copyDiagnostic;
function cacheControls(){ $('driveCacheBuild').disabled=!online(ctx)||!cacheOn.checked||!canAppData||!!ctx?.cacheBuilding||!!ctx?.cloudSaving||!!ctx?.busy||!ctx?.synced; $('driveCacheDelete').disabled=!online(ctx)||!canAppData||!!ctx?.cacheBuilding||!!ctx?.cloudSaving||!!ctx?.cloudLoading; }
cacheOn.onchange=()=>{try{localStorage.setItem('bildraum.drive.cache',cacheOn.checked?'1':'0');}catch{}if(!cacheOn.checked){clearTimeout(ctx?.cloudTimer);if(ctx)ctx.cloudTimer=0;cacheSay('Drive-Cache deaktiviert. Vorhandene Dateien bleiben erhalten.');}else if(!canAppData){cacheSay('Zum Speichern bitte Google erneut verbinden und die automatische Sicherung erlauben.');}else if(online(ctx)){const c=ctx;void loadCloud(c).then(()=>{scheduleCloud(c);scheduleFill(c);});}controls();};
cacheAuto.onchange=()=>{try{localStorage.setItem('bildraum.drive.cache.auto',cacheAuto.checked?'1':'0');}catch{}if(cacheAuto.checked&&ctx){scheduleCloud(ctx);scheduleFill(ctx);}else if(ctx){clearTimeout(ctx.cloudTimer);ctx.cloudTimer=0;}};
try{input.value=publicClientId||localStorage.getItem(clientKey)||'';}catch{input.value=publicClientId;}
function updateAccount(){renderProfile();const live=connected(),known=recentFolders.some(r=>r.driveId);$('accountSummary').textContent=live?'Verbunden':known?'Lokal verfügbar':'Nicht verbunden';$('accountDot').classList.toggle('connected',live);$('accountState').textContent=live?'Verbunden':known?'Verbindung erneuern, wenn nötig':'Nicht verbunden';$('driveSettings').textContent=live?'Verbindung ansehen':known?'Verbindung erneuern':'Mit Google verbinden';$('accountStorageNote').textContent=window.BildraumSync?.status()||'Tags und Bewertungen werden auf diesem Gerät gespeichert.';window.BildraumSync?.render?.();}
function controls(){cacheControls();disconnect.hidden=!connected();connect.hidden=connected()&&canAppData;connect.textContent=connected()?'Automatische Sicherung erlauben':recentFolders.some(r=>r.driveId)?'Verbindung erneuern':'Mit Google verbinden';browser.hidden=true;updateAccount();$('driveSetup').hidden=connected()||!!publicClientId;$('driveSetup').open=!input.value.trim()&&!publicClientId;}
function openDialog(record=null){reconnect=record;trail=[];browseRows=[];folders.replaceChildren();$('drivePath').textContent='';$('driveSearch').value='';$('driveSearch').hidden=true;$('driveUseFolder').disabled=true;$('driveUp').disabled=true;controls();if(!d.open)d.showModal();if(!navigator.onLine&&!connected()){say('Keine Internetverbindung. Deine gespeicherten Bilder kannst du weiterhin öffnen.');return;}if(!connected()&&input.value.trim()&&!window.google?.accounts?.oauth2){connect.disabled=true;void loadGIS().catch(()=>{}).finally(()=>{if(!authBusy)connect.disabled=false;});}if(connected()&&!record){say('Dein Google Drive ist verbunden.');}else if(record){say(connected()?'Dein Google Drive ist verbunden.':'Erneuere die Verbindung. Gespeicherte Vorschauen bleiben verfügbar.');}else if(!input.value)say('Bildraum muss einmal eingerichtet werden. Öffne dazu „Einrichtung“.');else say('Verbinde dein Google-Konto, um Bilder zu öffnen.');}
function loadGIS(){if(window.google?.accounts?.oauth2)return Promise.resolve();if(gisJob)return gisJob;gisJob=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;const fail=()=>{clearTimeout(timer);s.remove();gisJob=null;reject(Error('Google-Anmeldung konnte nicht geladen werden.'));};const timer=setTimeout(fail,15000);s.onload=()=>{clearTimeout(timer);if(window.google?.accounts?.oauth2)resolve();else fail();};s.onerror=fail;document.head.append(s);});return gisJob;}
async function request(path,params={},signal,asBlob=false,options={}){
 if(!token||Date.now()>=expires)throw Error('Google-Zugriff abgelaufen. Bitte erneut verbinden.');
 const current=token,u=new URL(path,root);if(u.origin!==new URL(root).origin||!u.pathname.startsWith('/drive/v3/')&&!u.pathname.startsWith('/upload/drive/v3/'))throw Error('Ungültiger API-Pfad');
 Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));
 const {onBytes:ignoredOnBytes,...fetchOptions}=options;
 let r;const retryable=!options.method||options.method==='GET';for(let attempt=0;;attempt++){try{r=await fetch(u,{...fetchOptions,headers:{Authorization:'Bearer '+current,...options.headers},cache:'no-store',credentials:'omit',signal});if(!retryable||![429,500,502,503,504].includes(r.status)||attempt>=2)break;}catch(e){if(!retryable||attempt>=2||signal?.aborted||!navigator.onLine||token!==current)throw e;}await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));if(signal?.aborted||token!==current||!navigator.onLine||Date.now()>=expires)throw Error('Verbindung unterbrochen');}
 if(token!==current)throw Error('Google-Konto wurde gewechselt.');
 if(r.status===401){token='';expires=0;account='';canAppData=false;controls();catalogMemo.clear();catalogRoots.clear();window.BildraumExplorer?.disconnected();throw Error('Google-Zugriff abgelaufen. Bitte erneut verbinden.');}
 if(!r.ok){const e=Error('Google Drive: HTTP '+r.status);if(r.status===403||r.status===429){try{const reason=(await r.json())?.error?.errors?.[0]?.reason;if(['rateLimitExceeded','userRateLimitExceeded','downloadQuotaExceeded','fileNotDownloadable','insufficientFilePermissions','forbidden','dailyLimitExceeded'].includes(reason))e.driveReason=reason;}catch{}}throw e;}
 if(options.requirePartial&&r.status!==206){try{await r.body?.cancel()}catch{}throw Error('Dateibereich nicht verfügbar');}
 if(asBlob&&options.maxBytes){
  const reader=r.body?.getReader();if(!reader)return null;
  let length=0;const chunks=[];try{while(length<options.maxBytes){const {done,value}=await reader.read();if(done)break;const part=value.subarray(0,options.maxBytes-length);chunks.push(part);length+=part.byteLength;}}finally{void reader.cancel().catch(()=>{});}
  return new Blob(chunks);
 }
 if(asBlob&&typeof options.onBytes==='function'&&r.body&&typeof TransformStream==='function'){
  const stream=r.body.pipeThrough(new TransformStream({transform(chunk,controller){options.onBytes(chunk.byteLength);controller.enqueue(chunk)}}));
  return new Response(stream,{headers:{'content-type':r.headers.get('content-type')||'application/octet-stream'}}).blob();
 }
 return asBlob?r.blob():r.status===204?null:r.json();
}
async function pages(q,fields,signal,spaces='drive'){let pageToken='',all=[];do{const r=await request('files',{q,fields:'nextPageToken,files('+fields+')',pageSize:1000,spaces,...(pageToken?{pageToken}:{})},signal);all.push(...(r.files||[]));pageToken=r.nextPageToken||'';}while(pageToken);return all;}
function renderBrowse(){const query=$('driveSearch').value.trim().toLocaleLowerCase('de');folders.replaceChildren();for(const f of browseRows){if(query&&!f.name.toLocaleLowerCase('de').includes(query))continue;const b=document.createElement('button');b.type='button';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';b.querySelector('span').textContent=f.name;b.onclick=()=>browse([...trail,{id:f.id,name:f.name}]);folders.append(b);}if(query&&!folders.children.length){const p=document.createElement('p');p.textContent='Keine passenden Unterordner.';folders.append(p);}}
$('driveSearch').addEventListener('input',renderBrowse);
async function browse(next){const run=++browseEpoch;trail=next;const id=next.at(-1).id;if(!validId(id))return;folders.replaceChildren();browseRows=[];$('driveSearch').value='';$('driveSearch').hidden=true;$('drivePath').textContent=next.map(p=>p.name).join(' / ');$('driveUp').disabled=next.length<2;$('driveUseFolder').disabled=true;say('Ordner werden geladen …');try{const rows=await pages("'"+id+"' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'","id,name");if(run!==browseEpoch||!d.open)return;browseRows=rows.filter(x=>validId(x.id)&&typeof x.name==='string'&&!x.name.startsWith('.Bildraum-Cache')).sort((a,b)=>a.name.localeCompare(b.name,'de'));$('driveSearch').hidden=browseRows.length<6;renderBrowse();$('driveUseFolder').disabled=false;say(browseRows.length?'Wähle einen Unterordner oder öffne den aktuellen Ordner.':'Keine Unterordner. Du kannst diesen Ordner öffnen.');}catch(e){if(run===browseEpoch)say(e.message);}}
connect.onclick=()=>{
 if(authBusy)return;
 const id=publicClientId||input.value.trim();if(!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)){$('driveSetup').open=true;say('Die App-Verbindung fehlt oder ist ungültig. Bitte einmal unter Einrichtung ergänzen.');return;}
 try{localStorage.setItem(clientKey,id);}catch{}
 if(!window.google?.accounts?.oauth2){connect.disabled=true;say('Google-Anmeldung wird vorbereitet …');loadGIS().then(()=>{say('Google ist bereit. Tippe auf die Verbindungsschaltfläche.');}).catch(e=>say(e.message)).finally(()=>{connect.disabled=false;});return;}
 const run=++authEpoch;authBusy=true;connect.disabled=true;const fail=(err)=>{if(run!==authEpoch)return;authBusy=false;connect.disabled=false;const code=String(err?.type||err?.name||'unknown').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80)||'unknown';const hints={popup_failed_to_open:'Google-Anmeldefenster konnte nicht geöffnet werden. Prüfe Pop-up-Berechtigungen in Chrome.',popup_closed:'Google-Anmeldefenster wurde vor Abschluss geschlossen.',unknown:'Google-Anmeldung konnte nicht abgeschlossen werden.'};say((hints[code]||'Google-Anmeldung konnte nicht gestartet werden.')+' (Fehler: '+code+')');};
 try{const c=google.accounts.oauth2.initTokenClient({client_id:id,scope:scope+' '+appScope,include_granted_scopes:false,error_callback:fail,callback:async r=>{
  if(run!==authEpoch)return;if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,scope)){const code=String(r.error||'scope_missing').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);authBusy=false;connect.disabled=false;say('Der Lesezugriff wurde nicht erteilt. (Fehler: '+code+')');return;}
  if(ctx){ctx.abort.abort();ctx.abort=new AbortController();ctx.media.clear();}stopObserving();
  const previous={token,expires,account,canAppData};const restorePrevious=()=>{if(previous.account&&previous.token&&Date.now()<previous.expires){({token,expires,account,canAppData}=previous);}else{token='';expires=0;account='';canAppData=false;}};canAppData=google.accounts.oauth2.hasGrantedAllScopes(r,appScope);token=r.access_token;expires=Date.now()+Math.max(0,Number(r.expires_in||3600)-15)*1000;account='';thumbRetryAt=anonymousRetryAt=0;
  try{const info=await request('about',{fields:'user(permissionId,emailAddress,displayName,photoLink)'});if(run!==authEpoch)return;if(!validId(info.user?.permissionId))throw Error('Google-Konto konnte nicht identifiziert werden.');const verified=info.user.permissionId;const expected=reconnect?.driveAccount||rememberedOwner;if(expected&&verified!==expected){restorePrevious();chooseAccountNext=true;controls();say('Bitte wähle das bisher verwendete Google-Konto. Deine gespeicherten Bilder bleiben erhalten.');return;}account=verified;profile={owner:verified,name:typeof info.user.displayName==='string'?info.user.displayName.trim():'',photo:profileURL(info.user.photoLink)};chooseAccountNext=false;rememberedOwner=verified;rememberedEmail=typeof info.user.emailAddress==='string'?info.user.emailAddress:'';try{localStorage.setItem(ownerKey,verified);if(rememberedEmail)localStorage.setItem(loginHintKey,rememberedEmail);else localStorage.removeItem(loginHintKey);}catch{}controls();window.BildraumSync?.schedule(0);window.BildraumExplorer?.connected();window.BildraumCollab?.connected();if(reconnect){const rec=reconnect;if(rec.driveAccount!==account){say('Dieser Ordner gehört zu einem anderen Google-Konto. Bitte das richtige Konto auswählen.');return;}reconnect=null;d.close();if(ctx?.record.id===rec.id){void refresh();}else if(atHome)void openFolder(rec);}else if(explorerAuth){d.close();}}catch(e){if(run!==authEpoch)return;restorePrevious();controls();say(e.message);}finally{if(run===authEpoch){authBusy=false;connect.disabled=false;if(ctx&&online(ctx)){observe();scheduleFill(ctx);scheduleCloud(ctx);}}}
 }});
 const chooseAccount=chooseAccountNext||!rememberedOwner&&!recentFolders.some(r=>r.driveId);
 const loginHint=!chooseAccount&&rememberedOwner&&(!reconnect||reconnect.driveAccount===rememberedOwner)?rememberedEmail:'';
 c.requestAccessToken({prompt:chooseAccount?'select_account':'',...(loginHint?{login_hint:loginHint}:{})});
 }catch(e){fail(e);}
};
disconnect.onclick=()=>{profile=null;filmGrant=null;collabGrant=null;++authEpoch;++browseEpoch;authBusy=false;const old=token;rememberedEmail='';try{localStorage.removeItem(loginHintKey);}catch{}canAppData=false;token='';expires=0;account='';reconnect=null;connect.disabled=false;controls();stopObserving();if(ctx){ctx.abort.abort();ctx.abort=new AbortController();ctx.media.clear();for(const p of allPhotos){if(!p.stageRemotePreview)continue;delete p.stageRemotePreview;delete p.stageRemoteUntil;const im=tileMap.get(p.key)?.querySelector('img:not(.grid-full)');if(im)paintPreview(im,p);updateAlbumPreview(p,false);}folderStatus('Google Drive getrennt · gespeicherte Vorschauen bleiben verfügbar.');}catalogMemo.clear();catalogRoots.clear();window.BildraumExplorer?.disconnected();window.BildraumCollab?.disconnected();if(old&&window.google?.accounts?.oauth2)try{google.accounts.oauth2.revoke(old,()=>{});}catch{}say('Verbindung getrennt. Lokal gespeicherte Bilder, Sterne und Tags bleiben erhalten.');};
$('driveClose').onclick=()=>d.close();d.addEventListener('close',()=>{++browseEpoch;reconnect=null;explorerAuth=false;if(atHome&&!loading&&connected()&&!heroURL){artworkSignature='';queueHomeArtwork();}});
$('chooseDrive').onclick=()=>connectExplorer();$('driveSettings').onclick=()=>openDialog(ctx?.record||null);
$('driveUp').onclick=()=>{if(trail.length>1)void browse(trail.slice(0,-1));};
$('driveUseFolder').onclick=async()=>{if(!connected()||!trail.length||albumHidden('drive:'+account+':'+trail.at(-1).id))return;if(!atHome){say('Bitte erst zur Startseite zurückkehren, um einen anderen Ordner zu öffnen.');return;}const f=trail.at(-1);try{const real=f.id==='root'?await request('files/root',{fields:'id,name'}):f;if(!validId(real.id))throw Error('Ungültiger Ordner');const id='drive:'+account+':'+real.id;await recentReady;const existing=recentFolders.find(r=>r.id===id);const rec={id,name:f.name,driveId:real.id,driveAccount:account,handle:null,prefs:existing?.prefs||null,count:existing?.count??null};recentFolders=[rec,...recentFolders.filter(r=>r.id!==id)];void persistRecents();d.close();setSettings(false);void openFolder(rec);}catch(e){say(e.message);}};
function belongs(c){return c&&ctx===c&&c.epoch===selectionEpoch&&currentFolderId===c.record.id&&sourceMode==='drive';}
function online(c){return belongs(c)&&connected()&&account===c.record.driveAccount&&navigator.onLine;}
function rawThumbCurrent(p){return !BildraumRaw.isRaw(p.name)||p.rawPreviewVersion===BildraumRaw.PREVIEW_VERSION;}
function invalidateRawThumb(p){
 if(rawThumbCurrent(p))return p;
 if(p.url&&p.url!==placeholder)URL.revokeObjectURL(p.url);
 if(p.fullUrl||p.screenUrl)dropFullURL(p);
 p.thumb=null;delete p.proxyThumb;p.url=placeholder;p.previewFailed=false;return p;
}
function asPhoto(m,old,owner){
 const key=JSON.stringify(['drive:'+owner+':'+m.id,0,0]), modified=Date.parse(m.modifiedTime)||0, version=String(m.version||m.modifiedTime||'')+':'+String(m.size||'');
 const w=Number(m.imageMediaMetadata?.width),h=Number(m.imageMediaMetadata?.height),rot=Number(m.imageMediaMetadata?.rotation)||0;
 const takenAt=normalizeCapture(m.imageMediaMetadata?.time);
 const ratio=w>0&&h>0?(Math.abs(rot)%2?h/w:w/h):old?.ratio||1;
 const driveMetadata=BildraumPhotoMetadata.driveData(m.imageMediaMetadata);
 if(old?.driveVersion===version){old.thumbnailLink=m.thumbnailLink||'';old.name=m.name;old.modified=modified;old.takenAt=takenAt||old.takenAt;old.driveSize=String(m.size||'');old.sha256=String(m.sha256Checksum||'').toLowerCase();old.previewFailed=false;old.stageNeedsOriginal=false;delete old.stageRemotePreview;delete old.stageRemoteUntil;delete old.stageNativeFailed;delete old.stageDeferred;if(!old.thumb&&!old.proxyThumb)old.url=placeholder;old.retryCount=0;old.driveMetadata=driveMetadata;return invalidateRawThumb(old);}
 return {key,name:m.name,modified,ratio,takenAt,driveMetadata,driveId:m.id,driveVersion:version,driveSize:String(m.size||''),sha256:String(m.sha256Checksum||'').toLowerCase(),thumbnailLink:m.thumbnailLink||'',thumb:null,url:placeholder,fullUrl:null,readable:true};
}
function restore(items,owner){return items.filter(p=>validId(p.driveId)&&p.key===JSON.stringify(['drive:'+owner+':'+p.driveId,0,0])&&typeof p.name==='string').map((p,order)=>({...p,order,ratio:Number.isFinite(p.ratio)&&p.ratio>0?p.ratio:1,thumb:p.thumb instanceof Blob&&p.thumb.size?p.thumb:null,url:p.thumb instanceof Blob&&p.thumb.size?URL.createObjectURL(p.thumb):placeholder,fullUrl:null,readable:true}));}
function persist(c){if(!belongs(c)||c.revision!==cacheRevision||!c.ready)return;clearTimeout(c.saveTimer);c.saveTimer=0;const items=allPhotos.map(({key,name,modified,ratio,driveId,driveVersion,driveSize,sha256,takenAt,thumb,rawCompanion,rawPreviewVersion,driveMetadata})=>({key,name,modified,ratio,driveId,driveVersion,driveSize,sha256,takenAt,rawCompanion,rawPreviewVersion,driveMetadata,thumb:thumb instanceof Blob?thumb:null}));const id=c.record.id,rev=c.revision;cacheQueue=cacheQueue.catch(()=>{}).then(async()=>{await cacheReady;if(rev!==cacheRevision||!recentFolders.some(r=>r.id===id))return;try{await cacheRequest('readwrite',s=>s.put({items,bytes:items.reduce((n,p)=>n+(p.thumb?.size||0)+256+p.key.length*2,0)},id));cacheError=false;}catch{cacheError=true;}});}
function later(c){if(!belongs(c)||c.saveTimer)return;c.saveTimer=setTimeout(()=>persist(c),3000);}
function publish(c,items,partial=false){if(!belongs(c))return;const old=allPhotos.slice(),nextSet=new Set(items),previous=photos[index],y=window.scrollY;if(active&&(!items.includes(previous)||settling||pointers.size))return false;
 items.forEach((p,i)=>{p.order=i;});allPhotos=BildraumRaw.linkPairs(items);for(const p of allPhotos)if(p.rawPair&&!p.thumb)proxyRawThumb(p);loading=false;atHome=false;c.ready=true;applyFilter(false);refreshOpenTimeTimeline();if(!active)window.scrollTo(0,y);for(const p of old)if(!nextSet.has(p))releasePhotos([p]);if(!partial)updateFolderCount(c.record.id,items.length);updateRefresh();progress(c);if(!partial){persist(c);void window.BildraumCollab?.albumOpened(c.record,items);}return true;}
async function openFolder(rec){if(loading||!atHome)return;const attempt=selectionEpoch;loading=true;pendingFolderId=rec.id;beginProgress('Google Drive wird vorbereitet …');try{const privateItems=await window.BildraumPrivate?.restore(rec.id);const items=privateItems?.length?privateItems:await readCache(rec.id);if(attempt!==selectionEpoch)return;if(!await activateFolder(rec,null,'drive',attempt))return;const c=ctx={record:rec,epoch:selectionEpoch,revision:cacheRevision,abort:new AbortController(),saveTimer:0,ready:false,media:new Map(),busy:false,cloudTimer:0,fillTimer:0,fillRunning:false,dirty:0,savedDirty:-1,cloudLoaded:false,cloudSaving:false,cloudFiles:[],cacheBuilding:false};const cached=restore(items,rec.driveAccount);if(cached.length){publish(c,cached,true);tryOpenHero();folderStatus(online(c)?'Google Drive · Ordner wird geprüft …':'Google Drive · gespeicherte Vorschauen. Über Aktualisieren verbinden.');await paint();}
 else{loading=false;atHome=false;applyFilter(false);}
 if(!belongs(c))return;if(online(c)){void refreshDriveFolderName(c);if(cacheOn.checked&&!cached.length)await loadCloud(c,true);await sync(c);}else{folderStatus('Google Drive · Über Aktualisieren verbinden.');if(!cached.length&&navigator.onLine)openDialog(rec);else if(!navigator.onLine)folderStatus(cached.length?'Offline · gespeicherte Bilder bleiben verfügbar.':'Offline · dieser Ordner wurde noch nicht gespeichert.');}
 }catch(e){if(attempt===selectionEpoch){loading=false;atHome=true;syncScreen();$('message').textContent='Drive-Ordner konnte nicht geöffnet werden.';}else if(ctx?.record.id===rec.id){loading=false;atHome=false;syncScreen();folderStatus(e.message);}}}
async function refreshDriveFolderName(c){const previous=c.record.name;try{const f=await request('files/'+c.record.driveId,{fields:'id,name,mimeType,trashed',supportsAllDrives:'true'},c.abort.signal);if(!online(c)||f.id!==c.record.driveId||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed||typeof f.name!=='string'||!f.name.trim())return;const rec=recentFolders.find(r=>r.id===c.record.id);if(!rec||rec.name!==previous||rec.name===f.name)return;c.record.name=rec.name=f.name;void persistRecents();renderRecents();if(!atHome&&currentFolderId===rec.id)renderAlbumLanding()}catch{}}
async function sync(c){if(!online(c)||c.busy||c.cloudSaving||c.cacheBuilding)return;c.synced=false;c.busy=true;syncing=true;updateRefresh();folderStatus('Google Drive · Metadaten werden geladen …');try{const rows=await albumRows(c.record.driveId,c.abort.signal);if(!online(c))return;const before=new Map(allPhotos.map(p=>[p.key,p])),unique=new Map();for(const {primary:m,raw} of BildraumRaw.expandPairs(rows.filter(m=>validId(m.id)&&typeof m.name==='string'&&(BildraumExplorerCore.isPhoto(m))))){const key=JSON.stringify(['drive:'+c.record.driveAccount+':'+m.id,0,0]);unique.set(key,BildraumRaw.attach(asPhoto(m,before.get(key),c.record.driveAccount),raw));}const items=[...unique.values()];while(online(c)&&active)await new Promise(r=>setTimeout(r,200));if(!online(c))return;if(!publish(c,items))return;c.synced=true;finishHero();c.offlineComplete=false;c.offlineBlocked=false;c.offlineCursor=0;void window.BildraumMedia?.reconcile(c.record.id,items);folderStatus(items.length?'':'Keine Bilder in diesem Drive-Ordner.');startGridObserver();if(cacheOn.checked){await loadCloud(c);scheduleCloud(c);}}catch(e){if(belongs(c)&&e.name!=='AbortError')folderStatus(e.message+' · Cache bleibt erhalten.');}finally{c.busy=false;if(belongs(c)){syncing=false;loading=false;syncScreen();updateRefresh();cacheControls();scheduleFill(c);scheduleCloud(c);}}}
function refresh(userInitiated=false){const c=ctx;if(c&&userInitiated===true)catalogMemo.delete(account+':'+c.record.driveId);if(!belongs(c))return;if(!online(c)){if(!navigator.onLine){folderStatus('Offline · gespeicherte Bilder bleiben verfügbar.');return;}openDialog(c.record);if(userInitiated===true&&window.google?.accounts?.oauth2&&!authBusy)connect.click();return;}c.revision=cacheRevision;void sync(c);}
function leave(){clearTimeout(offlineUITimer);offlineUITimer=0;++offlineUIRun;const c=ctx;if(c){persist(c);c.abort.abort();clearTimeout(c.saveTimer);clearTimeout(c.cloudTimer);clearTimeout(c.fillTimer);}ctx=null;stopObserving();$('driveCacheProgress').hidden=true;$('offlineFolderSettings').hidden=true;cacheControls();cacheSay('Öffne einen Drive-Ordner, um den Cache zu verwalten.');}
function stopObserving(){obs?.disconnect();obs=null;queue.clear();fallbackQueue.clear();wanted.clear();}
function observe(){stopObserving();const c=ctx;scheduleFill(c);if(!online(c)||active||atHome||document.hidden)return;
 const previews=BildraumTimeline.isOpen()?BildraumTimeline.previews():albumCardImages;
 const byTile=albumLanding
  ?new Map([...previews].flatMap(([photo,images])=>images.map(image=>[image,photo])))
  :new Map([...gridOriginals].map(([tile,{p}])=>[tile,p]));
 if(albumLanding&&!BildraumTimeline.isOpen()&&albumHero)byTile.set($('albumHeroPreview'),albumHero);
 if(typeof IntersectionObserver!=='function'){for(const p of [...new Set(byTile.values())].slice(0,8))enqueue(p);pump();return;}
 const visibleByPhoto=new Map();
 const observer=new IntersectionObserver(entries=>{
  if(obs!==observer||!online(c)||active)return;
  for(const entry of entries){
   const photo=byTile.get(entry.target);
   if(!photo)continue;
   if(!visibleByPhoto.has(photo))visibleByPhoto.set(photo,new Set());
   const visible=visibleByPhoto.get(photo);
   if(entry.isIntersecting)visible.add(entry.target);
   else visible.delete(entry.target);
   if(visible.size)enqueue(photo);
   else {wanted.delete(photo);queue.delete(photo);fallbackQueue.delete(photo);}
  }
  // Actual viewport rows precede the overscan buffer. On weak Wi-Fi, do not
  // request thumbnails several screens away before the visible photos.
  const rank=items=>{const ranked=[...items].map(p=>{const rects=[...(visibleByPhoto.get(p)||[])].map(el=>el.getBoundingClientRect());const priority=rects.length?Math.min(...rects.map(r=>Math.max(0,-r.bottom,r.top-innerHeight))):0;return {p,priority}});ranked.sort((a,b)=>a.priority-b.priority);return new Set(ranked.map(x=>x.p))};
  queue=rank(queue);fallbackQueue=rank(fallbackQueue);
  pump();
 },{rootMargin:'0px'});
 obs=observer;
 for(const [tile,photo] of byTile)if(tile&&pendingPhoto(photo))observer.observe(tile);
}
function slowConnection(){const n=navigator.connection;return !!n&&(n.saveData||['slow-2g','2g','3g'].includes(n.effectiveType)||n.downlink>0&&n.downlink<1);}
function hasPreview(p){return !!(p?.thumb||p?.proxyThumb||p?.stageRemotePreview&&Date.now()<p.stageRemoteUntil&&online(ctx));}
function previewSource(p){return p?.thumb||p?.proxyThumb?p.url:p?.stageRemotePreview&&hasPreview(p)?p.stageRemotePreview:p?.url;}
function paintPreview(img,p){
 const src=previewSource(p);img.referrerPolicy='no-referrer';
 if(src&&img.getAttribute('src')!==src){
  if(src===p?.stageRemotePreview)img.addEventListener('error',()=>{
   if(img.getAttribute('src')!==src||p.stageRemotePreview!==src)return;
   delete p.stageRemotePreview;delete p.stageRemoteUntil;p.stageNativeFailed=true;p.stageNeedsOriginal=true;
   img.src=p.url;const c=ctx;if(online(c)&&allPhotos.includes(p)){updateAlbumPreview(p,false);observe();progress(c);}
  },{once:true});
  img.src=src;
 }else if(!src)img.removeAttribute('src');
}
function pendingPhoto(p){return p&&!p.rawPair&&!hasPreview(p)&&!p.stageDeferred&&!p.previewFailed&&allPhotos.includes(p);}
function deferLarge(p){
 p.stageDeferred=true;delete p.stageRemotePreview;delete p.stageRemoteUntil;
 p.url='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#191b1e"/><g fill="#b9b9be" font-family="sans-serif" text-anchor="middle" font-size="13"><text x="160" y="115">Vorschau fehlt</text><text x="160" y="136">Foto öffnen</text></g></svg>');
 const im=tileMap.get(p.key)?.querySelector('img:not(.grid-full)');if(im)paintPreview(im,p);updateAlbumPreview(p,false);
}
function affordableOriginal(p){const size=Number(p.driveSize);return Number.isFinite(size)&&size>0&&size<=4*1048576;}
function enqueue(p){if(!pendingPhoto(p))return;wanted.add(p);if(p.previewJob)return;(p.stageNeedsOriginal?fallbackQueue:queue).add(p);}
function prioritizePreviews(photos){
 if(!online(ctx))return;
 for(const p of photos)enqueue(p);
 queue=new Set([...photos.filter(p=>queue.has(p)),...queue]);
 fallbackQueue=new Set([...photos.filter(p=>fallbackQueue.has(p)),...fallbackQueue]);
 pump();
}
function canUpgradeGrid(){return false;}
function pump(){const c=ctx;if(!online(c)||active||document.hidden)return;
 // A stalled original must never occupy a small-thumbnail slot.
 while(jobs<(slowConnection()?2:4)&&queue.size){const p=queue.values().next().value;queue.delete(p);if(!pendingPhoto(p)||p.previewJob)continue;jobs++;void preview(c,p,'small').finally(()=>{jobs--;if(online(c)&&wanted.has(p)&&pendingPhoto(p)&&p.stageNeedsOriginal)fallbackQueue.add(p);progress(c);pump();stageDrainGridUpgrades();scheduleFill(c);});}
 while(fallbackJobs<1&&!c.heroScreenJob&&fallbackQueue.size){const p=[...fallbackQueue].sort((a,b)=>Number(a.driveSize||Infinity)-Number(b.driveSize||Infinity))[0];fallbackQueue.delete(p);if(!pendingPhoto(p)||p.previewJob)continue;if(c.heroScreenPhoto===p||p.screenJob||p.feedScreenJob||p.screenUrl||p.thumbJob)continue;if(!affordableOriginal(p)){deferLarge(p);continue;}fallbackJobs++;void preview(c,p,'original').finally(()=>{fallbackJobs--;progress(c);pump();stageDrainGridUpgrades();scheduleFill(c);});}
 progress(c);
}
function media(c,p){
 if(!online(c))return Promise.reject(Error('Google Drive nicht verbunden'));
 let task=c.media.get(p.driveId);if(task)return task;
 const ctrl=new AbortController(),parent=c.abort.signal,abort=()=>ctrl.abort();let timedOut=false,idle=0;
 if(parent.aborted)return Promise.reject(new DOMException('Abgebrochen','AbortError'));
 parent.addEventListener('abort',abort,{once:true});
 const timeout=()=>{timedOut=true;ctrl.abort()};
 const resetIdle=()=>{clearTimeout(idle);idle=setTimeout(timeout,slowConnection()?30000:15000)};
 const timer=setTimeout(timeout,slowConnection()?180000:120000);resetIdle();note(c,'Original-Anfragen');
 task=request('files/'+encodeURIComponent(p.driveId),{alt:'media'},ctrl.signal,true,{onBytes:n=>{resetIdle();note(c,'Original-Bytes',n)}}).then(blob=>{note(c,'Originale empfangen');return blob}).catch(e=>{if(timedOut){note(c,'Original-Timeout');throw Error('Bilddownload ohne Fortschritt.');}if(!parent.aborted){const status=/^Google Drive: HTTP (\d+)$/.exec(e.message)?.[1];note(c,status?'Original HTTP '+status+(e.driveReason?' · '+e.driveReason:''):'Original Netzwerkfehler');}throw e}).finally(()=>{
  clearTimeout(timer);clearTimeout(idle);parent.removeEventListener('abort',abort);if(c.media.get(p.driveId)===task)c.media.delete(p.driveId)
 });
 c.media.set(p.driveId,task);return task
}
async function rawPreview(c,p,signal=c?.abort.signal){
 if(!online(c)||!allPhotos.includes(p)||!validId(p.driveId))return null;
 const size=Number(p.driveSize);if(!size||signal?.aborted)return null;
 const ctrl=new AbortController(),abort=()=>ctrl.abort();signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,slowConnection()?30000:15000);
 try{
  const header=await request('files/'+p.driveId,{alt:'media'},ctrl.signal,true,{headers:{Range:'bytes=0-'+(BildraumRaw.HEADER-1)},maxBytes:BildraumRaw.HEADER});
  const r=header&&BildraumRaw.previewRange(await header.arrayBuffer(),size);if(!r)return null;
  if(r.start+r.length<=header.size)return BildraumRaw.checkedJpeg(header.slice(r.start,r.start+r.length));
  const blob=await request('files/'+p.driveId,{alt:'media'},ctrl.signal,true,{headers:{Range:'bytes='+r.start+'-'+(r.start+r.length-1)},maxBytes:r.length,requirePartial:true});
  if(!belongs(c)||!allPhotos.includes(p)||ctrl.signal.aborted||blob?.size!==r.length)return null;
  return BildraumRaw.checkedJpeg(blob);
 }catch{if(ctrl.signal.aborted&&!signal?.aborted)note(c,'RAW-Vorschau Timeout');return null}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
async function displayMedia(c,p,edge=1440){
 if(!BildraumRaw.isRaw(p.name)){
  const heic=window.BildraumHeic?.isHeic(p.name);
  if(heic&&p.heicJob?.edge===edge)return p.heicJob.promise;
  const task=(async()=>{
   if(heic&&edge===1440){const cached=p.heicScreen||await cachePreview(c,p);if(cached)return cached;}
   const blob=await media(c,p);if(belongs(c)&&allPhotos.includes(p))void BildraumPhotoMetadata.remember(p,blob);
   if(!heic&&!window.BildraumHeic?.isHeic(p.name,blob))return blob;
   if(!online(c)||!allPhotos.includes(p))throw new DOMException('Abgebrochen','AbortError');
   note(c,'HEIC-Dateien erkannt');
   try{
    const result=await window.BildraumHeic.convert(blob,edge,c.abort.signal);
    if(!online(c)||!allPhotos.includes(p))throw new DOMException('Abgebrochen','AbortError');
    note(c,'HEIC erfolgreich decodiert');
    if(edge===1440&&c.revision===cacheRevision){p.heicScreen=result.blob;void Promise.resolve(window.BildraumMedia?.put(c.record.id,p,result.blob)).catch(()=>false).finally(()=>{if(p.heicScreen===result.blob)delete p.heicScreen});}
    return result.blob;
   }catch(e){if(e.name==='AbortError')throw e;note(c,'HEIC-Decodierung fehlgeschlagen');const error=Error(e.message||'HEIC kann nicht angezeigt werden');error.name='ImageDecodeError';throw error;}
  })();
  if(!heic)return task;
  p.heicJob={edge,promise:task};try{return await task}finally{if(p.heicJob?.promise===task)delete p.heicJob;}
 }
 if(p.rawDisplayJob)return p.rawDisplayJob;
 const job=(async()=>{
  let jpeg=null;
  if(p.file instanceof Blob)jpeg=await BildraumRaw.preview(p.file);
  if(!jpeg)jpeg=await rawPreview(c,p);
  if(!jpeg){
   if(!online(c)||!allPhotos.includes(p))throw Error('RAW-Vorschau nicht verfügbar');
   const full=await media(c,p);await BildraumPhotoMetadata.remember(p,full);jpeg=await BildraumRaw.preview(full);
  }
  if(!jpeg)throw Error('Keine lesbare RAW-Vorschau');
  await BildraumPhotoMetadata.remember(p,jpeg);return jpeg;
 })();
 p.rawDisplayJob=job;
 try{return await job}finally{if(p.rawDisplayJob===job)delete p.rawDisplayJob}
}
async function rawOriginal(p){
 const c=ctx;if(!online(c)||!allPhotos.includes(p))throw Error('Google Drive bitte erneut verbinden.');
 if(BildraumRaw.isRaw(p.name))return media(c,p);
 const raw=p.rawCompanion;if(!raw||!validId(raw.driveId))throw Error('RAW-Datei fehlt');
 const m=await request('files/'+raw.driveId,{fields:'id,name,parents,trashed,size,version,modifiedTime'},c.abort.signal);
 if(!online(c)||!allPhotos.includes(p)||m.trashed||!m.parents?.includes(c.record.driveId)||m.name!==raw.name||String(m.version||m.modifiedTime||'')+':'+String(m.size||'')!==raw.driveVersion)throw Error('RAW-Datei wurde geändert. Ordner aktualisieren.');
 return media(c,{driveId:raw.driveId});
}
function thumbnailURL(p){
 try{const u=new URL(p.thumbnailLink);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/^lh[3-6]\.googleusercontent\.com$/.test(u.hostname)?u.href:'';}catch{return '';}
}
async function remoteThumb(c,p,maxBytes=2*1024*1024){
 if(BildraumRaw.isRaw(p.name)){note(c,'RAW ohne Drive-Vorschau');return null;}
 if(!p.thumbnailLink){note(c,'Keine Vorschau-URL');return null;}
 const url=thumbnailURL(p);if(!url){note(c,'Vorschau-Host nicht unterstützt');return null;}
 const parent=c.abort?.signal;if(parent?.aborted)return null;
 // First use a simple CORS request, avoiding the Authorization preflight.
 // If needed, try the old authenticated route, never forwarding tokens on redirects.
 for(const auth of [false,true]){
  if(Date.now()<(auth?thumbRetryAt:anonymousRetryAt))continue;
  const ctrl=new AbortController(),abort=()=>ctrl.abort();parent?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,slowConnection()?6000:3500);
  try{
   const r=await fetch(url,{headers:auth?{Authorization:'Bearer '+token}:{},credentials:'omit',cache:'default',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal});
   if(!r.ok){note(c,'Vorschau HTTP '+r.status);continue;}
   const reader=r.body?.getReader();if(!reader)continue;
   const chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){note(c,'Vorschau zu groß');return null;}chunks.push(value)}}
   finally{void reader.cancel().catch(()=>{})}
   const b=new Blob(chunks,{type:r.headers.get('content-type')||''});if(b.type.startsWith('image/')&&b.size){note(c,auth?'Drive-Vorschau mit Anmeldung':'Drive-Vorschau ohne Anmeldung');return b;}note(c,'Vorschau ungültig');return null;
  }catch(e){if(!parent?.aborted){note(c,e.name==='AbortError'?'Vorschau-Timeout':'Vorschau CORS/Netzwerk');if(auth)thumbRetryAt=Date.now()+60000;else anonymousRetryAt=Date.now()+60000;}}
  finally{clearTimeout(timer);parent?.removeEventListener('abort',abort)}
  if(parent?.aborted)return null;
 }
 return null;
}
async function nativePreview(c,p){
 if(hasPreview(p))return true;
 const url=thumbnailURL(p),parent=c.abort.signal;
 if(!url||parent.aborted||p.stageNativeFailed||BildraumRaw.isRaw(p.name))return false;
 if(p.stageNativeJob)return p.stageNativeJob;
 const task=(async()=>{
  // Display-only image: no CORS requirement, no pixel reads, no token in URL.
  const ok=await new Promise(resolve=>{
   const image=new Image();image.referrerPolicy='no-referrer';image.decoding='async';
   let timer;const done=ok=>{clearTimeout(timer);parent.removeEventListener('abort',abort);image.onload=image.onerror=null;if(!ok)image.removeAttribute('src');resolve(ok);};
   const abort=()=>done(false);timer=setTimeout(abort,slowConnection()?6000:4000);
   parent.addEventListener('abort',abort,{once:true});
   image.onload=()=>done(image.naturalWidth>0&&image.naturalHeight>0&&Math.max(image.naturalWidth,image.naturalHeight)<=2048);
   image.onerror=abort;image.src=url;
  });
  if(!ok||!online(c)||!allPhotos.includes(p)||thumbnailURL(p)!==url){if(!parent.aborted&&online(c))p.stageNativeFailed=true;note(c,'Direkte Vorschau nicht verfügbar');return false;}
  if(p.thumb)return true;
  p.stageRemotePreview=url;p.stageRemoteUntil=Date.now()+45*60000;delete p.stageDeferred;p.stageNeedsOriginal=false;p.url=placeholder;
  const im=tileMap.get(p.key)?.querySelector('img:not(.grid-full)');if(im)paintPreview(im,p);updateAlbumPreview(p,false);note(c,'Direkte Vorschau sichtbar');progress(c);return true;
 })();
 p.stageNativeJob=task;try{return await task;}finally{delete p.stageNativeJob;}
}
async function smallPreview(c,p){
 if(p.thumb)return p.thumb;
 if(p.stageSmallJob)return p.stageSmallJob;
 const task=remoteThumb(c,p).finally(()=>{if(p.stageSmallJob===task)delete p.stageSmallJob});
 p.stageSmallJob=task;return task
}
async function detailPreview(p){
 const c=ctx;if(!online(c)||p.thumb||!allPhotos.includes(p))return;
 try{const b=await smallPreview(c,p);if(b&&online(c)&&allPhotos.includes(p))await makeThumb(c,p,b);if(!p.thumb)await nativePreview(c,p)}catch{}
}
function rememberScreen(c,p,blob){
 const mc=window.BildraumMedia;if(!mc||p.stageMediumJob||!online(c)||c.revision!==cacheRevision)return;
 if((c.stageRemembered||0)>=18&&!mc.pinned(c.record.id))return;
 c.stageRemembered=(c.stageRemembered||0)+1;
 const task=(async()=>{const prior=await mc.get(c.record.id,p);if(prior)return prior;if(!belongs(c)||c.revision!==cacheRevision)return null;
  const medium=await mc.resize(blob);if(medium&&belongs(c)&&c.revision===cacheRevision)void mc.put(c.record.id,p,medium);return medium
 })().catch(()=>null);
 p.stageMediumJob=task;void task.finally(()=>{if(p.stageMediumJob===task)delete p.stageMediumJob})
}
async function makeThumb(c,p,blob){if(p.thumb||p.thumbJob)return p.thumbJob;const job=(async()=>{const tmp={file:blob,name:/^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type)?'preview.'+blob.type.split('/')[1]:p.name,ratio:p.ratio,thumb:null};if(!await thumbnail(tmp)||!belongs(c)||!allPhotos.includes(p)||c.revision!==cacheRevision)return;if(!tmp.thumb&&BildraumRaw.isRaw(p.name)&&blob.type==='image/jpeg')tmp.thumb=blob;if(!tmp.thumb)return;if(p.url!==placeholder)URL.revokeObjectURL(p.url);p.thumb=tmp.thumb;delete p.proxyThumb;delete p.stageRemotePreview;delete p.stageRemoteUntil;delete p.stageDeferred;p.stageNeedsOriginal=false;if(BildraumRaw.isRaw(p.name))p.rawPreviewVersion=BildraumRaw.PREVIEW_VERSION;p.url=URL.createObjectURL(tmp.thumb);const tile=tileMap.get(p.key);const im=tile?.querySelector('img:not(.grid-full)');if(im)im.src=p.url;window.BildraumStacks?.refreshLayer(p);updateAlbumPreview(p);for(const raw of allPhotos)if(raw.rawPair===p)proxyRawThumb(raw);later(c);c.dirty++;progress(c);scheduleCloud(c);})();p.thumbJob=job;try{await job;}finally{delete p.thumbJob;}}
function proxyRawThumb(p){
 if(!p.rawPair?.thumb||p.thumb)return;
 if(p.proxyThumb===p.rawPair.thumb&&p.url&&p.url!==placeholder)return;
 if(p.url&&p.url!==placeholder)URL.revokeObjectURL(p.url);
 p.proxyThumb=p.rawPair.thumb;p.url=URL.createObjectURL(p.proxyThumb);p.ratio=p.rawPair.ratio;
 const im=tileMap.get(p.key)?.querySelector('img:not(.grid-full)');if(im)im.src=p.url;updateAlbumPreview(p);
}
function backgroundPreview(p,c){return !p.rawPair&&(!BildraumRaw.isRaw(p.name)||!!c.manualFill);}
function markRawFailure(p){
 const format=BildraumRaw.isRaw(p.name)?'RAW':window.BildraumHeic?.isHeic(p.name)?'HEIC':'';if(!format||p.thumb)return;
 p.url='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#191b1e"/><g fill="#b9b9be" font-family="sans-serif" text-anchor="middle" font-size="13"><text x="160" y="115">'+format+'</text><text x="160" y="136">Vorschau nicht verfügbar</text></g></svg>');
 const im=tileMap.get(p.key)?.querySelector('img:not(.grid-full)');if(im)im.src=p.url;updateAlbumPreview(p);
}
function cachePreview(c,p){let timer;return Promise.race([Promise.resolve(window.BildraumMedia?.get(c.record.id,p)).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>{note(c,'Bildschirmcache Timeout');resolve(null)},2000)})]).finally(()=>clearTimeout(timer));}
async function preview(c,p,phase='both'){
 if(p.previewJob)return p.previewJob;
 const job=(async()=>{
  try{
   let remote=null;
   if(phase!=='original'&&!p.stageNeedsOriginal){
    const cached=await cachePreview(c,p);
    if(!online(c)||!allPhotos.includes(p))return;
    if(cached)note(c,'Bildschirmcache getroffen');
    remote=cached||await smallPreview(c,p);
    if(!online(c)||!allPhotos.includes(p))return;
    if(remote){await makeThumb(c,p,remote);if(p.thumb){note(c,'Kleine Vorschauen fertig');return;}note(c,'Kleine Vorschau nicht decodierbar');remote=null;}
    if(phase==='small'&&await nativePreview(c,p))return;
    if(!remote){p.stageNeedsOriginal=true;if(phase==='small')return;}
   }
   if(phase==='small'&&!remote)return;
   const blob=remote||await displayMedia(c,p);
   if(!online(c)||!allPhotos.includes(p))return;
   await makeThumb(c,p,blob);
   if(!p.thumb&&online(c)&&c.revision===cacheRevision){note(c,'Vorschau-Decodierung fehlgeschlagen');const error=Error('Vorschau konnte nicht dekodiert werden');error.name='ImageDecodeError';throw error;}
   // Avoid two full-size bitmap decodes at once on a phone. Keep the medium
   // copy only when the foreground thumbnail work is already nearly done.
   if(!remote&&!window.BildraumHeic?.isHeic(p.name)&&!queue.size&&jobs===0&&fallbackQueue.size===0&&fallbackJobs<=1)rememberScreen(c,p,blob);
   if(p.thumb){p.stageNeedsOriginal=false;note(c,remote?'Kleine Vorschauen fertig':'Vorschauen aus Original fertig');}
  }catch(e){
   if(belongs(c)&&e.name!=='AbortError'){p.previewFailed=true;markRawFailure(p);note(c,'Vorschau fehlgeschlagen');
    if(online(c)&&e.name!=='ImageDecodeError'&&!/^Google Drive: HTTP (400|403|404)$/.test(e.message)){p.retryCount=(p.retryCount||0)+1;if(p.retryCount<=3)setTimeout(()=>{if(online(c)&&allPhotos.includes(p)){p.previewFailed=false;observe();scheduleFill(c)}},2000*2**p.retryCount)}
    if(!connected())folderStatus('Google Drive · Zugriff abgelaufen. Über Aktualisieren erneut verbinden.');
   }
  }
 })();p.previewJob=job;
 try{await job}finally{delete p.previewJob}
}
async function original(p){const c=ctx;if(!belongs(c)||!allPhotos.includes(p))return '';const stored=await window.BildraumPrivate?.get(c.record.id,p);if(stored&&belongs(c)&&allPhotos.includes(p)){p.file=stored;p.privateCopy=true;return displayURL(p);}if(!online(c)||!allPhotos.includes(p))return '';if(p.fullUrl)return p.fullUrl;if(p.originalJob)return p.originalJob;const job=(async()=>{try{const blob=await displayMedia(c,p,4096);if(!online(c)||!allPhotos.includes(p))return '';if(!p.fullUrl){p.fullUrl=URL.createObjectURL(blob);fullURLPhotos.add(p);}if(!p.thumb)void makeThumb(c,p,blob).catch(()=>{});return p.fullUrl;}catch(e){if(belongs(c)&&e.name!=='AbortError')folderStatus(e.message);return '';}})();p.originalJob=job;try{return await job;}finally{delete p.originalJob;}}

const cacheMarker="bildraum-preview-v1", cacheName=".Bildraum-Cache", chunkSize=40;
const marked=(kind)=>"appProperties has { key='bildraumCache' and value='"+cacheMarker+"' } and appProperties has { key='kind' and value='"+kind+"' }";
async function legacyFolder(c){
 if(!online(c))throw Error('Drive nicht verbunden');
 const rows=await pages("'"+c.record.driveId+"' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder' and "+marked('folder'),"id,name",c.abort.signal);
 if(rows.length>1)throw Error('Mehrere Bildraum-Caches gefunden. Bitte in Drive prüfen.');
 if(rows.length===1)return rows[0].id;
 return null;
}
async function folderHash(c){const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c.record.id));return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');}
const privateMarker='bildraum-private-preview-v1';
async function cloudList(c,folder='appDataFolder'){
 const query=folder==='appDataFolder'?"appProperties has { key='bildraumCache' and value='"+privateMarker+"' } and appProperties has { key='folderKey' and value='"+await folderHash(c)+"' }":"'"+folder+"' in parents and trashed = false and "+marked('chunk');
 return (await pages(query,"id,name,size,appProperties",c.abort.signal,folder==='appDataFolder'?'appDataFolder':'drive')).filter(f=>validId(f.id)&&/^preview-[0-9]+\.json$/.test(f.name)&&Number(f.size)<=24*1024*1024).sort((a,b)=>a.name.localeCompare(b.name));
}
function thumbData(b){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(b);});}
function unpack(row,owner){
 if(!row||!validId(row.driveId)||typeof row.name!=='string'||row.name.length>1024||typeof row.driveVersion!=='string'||row.driveVersion.length>200||!Number.isFinite(row.ratio)||row.ratio<=0||row.ratio>1000)return null;
 let thumb=null;
 if(typeof row.data==='string'&&row.data.length<=600000){const m=row.data.match(/^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/);if(m)try{thumb=new Blob([Uint8Array.from(atob(m[2]),x=>x.charCodeAt(0))],{type:m[1]});}catch{}}
 if(BildraumRaw.isRaw(row.name)&&row.rawPreviewVersion!==BildraumRaw.PREVIEW_VERSION)thumb=null;
 return {key:JSON.stringify(['drive:'+owner+':'+row.driveId,0,0]),driveId:row.driveId,name:row.name,rawPreviewVersion:row.rawPreviewVersion,rawCompanion:row.rawCompanion&&validId(row.rawCompanion.driveId)&&typeof row.rawCompanion.name==='string'&&BildraumRaw.isRaw(row.rawCompanion.name)?{name:row.rawCompanion.name,driveId:row.rawCompanion.driveId,driveVersion:String(row.rawCompanion.driveVersion||''),size:Number(row.rawCompanion.size)||0,lastModified:0}:null,driveVersion:row.driveVersion,driveSize:String(row.driveSize||''),sha256:/^[a-f0-9]{64}$/.test(row.sha256)?row.sha256:'',modified:Number(row.modified)||0,ratio:row.ratio,takenAt:normalizeCapture(row.takenAt),thumb};
}
async function loadCloud(c,initial=false){
 if(!online(c)||!cacheOn.checked||c.cloudLoaded||c.cloudLoading)return;
 c.cloudLoading=true;
 try{const privateFiles=canAppData?await cloudList(c):[];let legacy=[];try{if(!privateFiles.length){const old=await legacyFolder(c);if(old)legacy=await cloudList(c,old);}}catch(e){console.warn('Legacy preview cache:',e);}c.cloudFiles=privateFiles;let count=0;let staged=new Map();const existingByKey=new Map(allPhotos.map(p=>[p.key,p]));
 for(const f of [...privateFiles,...legacy]){if(!online(c)||!cacheOn.checked)return;const data=await request('files/'+f.id,{alt:'media'},c.abort.signal);if(data?.format!==cacheMarker||data.folder!==c.record.driveId||!Array.isArray(data.items)||data.items.length>chunkSize)continue;
 for(const row of data.items){const p=unpack(row,c.record.driveAccount);if(!p)continue;if(initial){const prior=staged.get(p.key);if(!prior||!prior.thumb&&p.thumb)staged.set(p.key,p);}else{const old=existingByKey.get(p.key);if(old&&old.driveVersion===p.driveVersion&&!old.thumb&&p.thumb){old.thumb=p.thumb;old.rawPreviewVersion=p.rawPreviewVersion;if(old.url!==placeholder)URL.revokeObjectURL(old.url);old.url=URL.createObjectURL(p.thumb);const im=tileMap.get(old.key)?.querySelector('img:not(.grid-full)');if(im)im.src=old.url;updateAlbumPreview(old);count++;}}}
 if(initial&&staged.size&&!active&&online(c)){const existing=new Map(allPhotos.map(p=>[p.key,p]));const added=restore([...staged.values()].filter(p=>!existing.has(p.key)),c.record.driveAccount);publish(c,[...allPhotos,...added]);count=staged.size;await paint();}
 }
 c.cloudLoaded=true;if(legacy.length)c.dirty++;progress(c);later(c);cacheSay('Drive-Cache: '+count+' Einträge geladen · '+(c.cloudFiles.reduce((n,f)=>n+Number(f.size||0),0)/1048576).toFixed(1)+' MB.');
 }catch(e){if(online(c))cacheSay('Drive-Cache konnte nicht geladen werden: '+e.message);}finally{c.cloudLoading=false;cacheControls();}
}
async function uploadChunk(c,folder,name,items,signature,old){
 if(!online(c)||!canAppData||!cacheOn.checked)throw Error('Cache-Speicherung beendet');
 const boundary='bildraum_'+crypto.randomUUID().replaceAll('-',''), meta={name,mimeType:'application/json',appProperties:{bildraumCache:privateMarker,folderKey:await folderHash(c),kind:'chunk',signature}};
 if(!old)meta.parents=[folder];
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',JSON.stringify(meta),'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n',JSON.stringify({format:cacheMarker,folder:c.record.driveId,items}),'\r\n--'+boundary+'--\r\n']);
 return request('https://www.googleapis.com/upload/drive/v3/files'+(old?'/'+old.id:''),{uploadType:'multipart',fields:'id,name,size,appProperties'},c.abort.signal,false,{method:old?'PATCH':'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
}
async function trashCacheFile(c,f){if(!online(c)||!canAppData||!validId(f.id))throw Error('Cache-Löschung nicht möglich');if(f.appProperties?.bildraumCache!==privateMarker||f.appProperties?.folderKey!==await folderHash(c))throw Error('Fremde Datei');await request('files/'+f.id,{},c.abort.signal,false,{method:'DELETE'});}
async function saveCloud(c,force=false){
 if(!online(c)||!cacheOn.checked||!canAppData||c.cloudSaving||c.cloudLoading||c.busy||!c.synced||!c.ready||(!force&&!cacheAuto.checked))return;
 c.cloudSaving=true;const savingDirty=c.dirty;cacheControls();
 try{const snapshot=allPhotos.slice().sort((a,b)=>a.driveId.localeCompare(b.driveId));if(!snapshot.some(p=>p.thumb))return;
 const folder='appDataFolder',old=await cloudList(c,folder),used=new Set(),byKey=new Map(snapshot.map(p=>[p.key,p])),byName=new Map(old.map(f=>[f.name,f]));
 // Merge valid previews from other devices before replacing a package.
 for(const f of old){if(!online(c)||!cacheOn.checked)return;const data=await request('files/'+f.id,{alt:'media'},c.abort.signal);if(data?.format!==cacheMarker||data.folder!==c.record.driveId||!Array.isArray(data.items)||data.items.length>chunkSize)throw Error('Vorhandener Cache konnte nicht sicher gelesen werden');for(const row of data.items){const p=unpack(row,c.record.driveAccount);if(!p?.thumb)continue;const live=byKey.get(p.key);if(live&&live.driveVersion===p.driveVersion&&!live.thumb){live.thumb=p.thumb;live.rawPreviewVersion=p.rawPreviewVersion;if(live.url!==placeholder)URL.revokeObjectURL(live.url);live.url=URL.createObjectURL(p.thumb);const im=tileMap.get(live.key)?.querySelector('img:not(.grid-full)');if(im)im.src=live.url;updateAlbumPreview(live);}}}later(c);
 for(let i=0;i<snapshot.length;i+=chunkSize){if(!online(c)||!cacheOn.checked)return;const batch=snapshot.slice(i,i+chunkSize),name='preview-'+String(i/chunkSize).padStart(6,'0')+'.json';const previous=byName.get(name);if(previous)used.add(previous.id);
 const sig=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(batch.map(p=>[p.driveId,p.driveVersion,p.thumb?.size||0,p.name,p.ratio,p.takenAt||'',p.rawPreviewVersion||0,p.rawCompanion?.driveId||'']))));const signature=Array.from(new Uint8Array(sig),b=>b.toString(16).padStart(2,'0')).join('');
 if(previous?.appProperties?.signature===signature)continue;
 const items=[];for(const p of batch){const {driveId,driveVersion,driveSize,sha256,name,modified,ratio,takenAt,rawPreviewVersion,rawCompanion}=p;items.push({driveId,driveVersion,driveSize,sha256,name,modified,ratio,takenAt,rawPreviewVersion,rawCompanion,data:p.thumb&&p.thumb.size<=400000?await thumbData(p.thumb):null});}
 await uploadChunk(c,folder,name,items,signature,previous);
 }
 // Keep older packages if another device is writing; explicit cleanup is available in settings.
 c.cloudFiles=await cloudList(c,folder);c.savedDirty=savingDirty;cacheSay('Drive-Cache gespeichert · '+snapshot.filter(p=>p.thumb).length+' / '+snapshot.length+' Vorschauen · '+(c.cloudFiles.reduce((n,f)=>n+Number(f.size||0),0)/1048576).toFixed(1)+' MB.');
 }catch(e){if(online(c)){cacheSay('Vorschau-Sicherung ausstehend · lokale Bilder bleiben verfügbar.');c.cloudRetry=(c.cloudRetry||0)+1;if(c.cloudRetry<=3)setTimeout(()=>{if(online(c))scheduleCloud(c);},15000*c.cloudRetry);}}finally{c.cloudSaving=false;cacheControls();if(c.savedDirty===savingDirty){c.cloudRetry=0;if(c.dirty!==savingDirty)scheduleCloud(c);}scheduleFill(c);}
}
function scheduleCloud(c){
 if(!online(c)||!cacheOn.checked||!canAppData||(!cacheAuto.checked&&!c.manualFill)||!c.synced||c.cloudTimer||c.cloudSaving||c.savedDirty===c.dirty)return;
 c.cloudTimer=setTimeout(()=>{c.cloudTimer=0;if(!online(c)||document.hidden)return;if(slowConnection()&&!c.manualFill){scheduleCloud(c);return;}if(c.busy||c.cloudLoading||c.cloudSaving){scheduleCloud(c);return;}void saveCloud(c,!!c.manualFill);},slowConnection()?30000:12000);
}
function scheduleFill(c){
 if(!online(c)||!c.synced||c.fillTimer||c.fillRunning||document.hidden)return;
 const offline=window.BildraumMedia?.pinned(c.record.id)&&!c.offlineComplete&&!c.offlineBlocked;
 if(!offline&&!c.manualFill&&!c.localPreviewFill)return;
 if(!offline&&!allPhotos.some(p=>backgroundPreview(p,c)&&!p.thumb&&!p.previewFailed&&!p.previewJob))return;
 c.fillTimer=setTimeout(()=>{c.fillTimer=0;void fillNext(c);},250);
}
async function fillNext(c){
 if(!online(c)||!c.synced||document.hidden)return;
 if(c.busy||c.cloudLoading||active||queue.size||fallbackQueue.size||gridOriginalRunning||albumHeroRequest||c.heroScreenJob||jobs||fallbackJobs){scheduleFill(c);return;}
 const pin=window.BildraumMedia?.pinned(c.record.id)&&!c.offlineBlocked;
 if(!pin&&!c.manualFill&&!c.localPreviewFill)return;
 const p=allPhotos.find(p=>backgroundPreview(p,c)&&!p.thumb&&!p.previewFailed&&!p.previewJob);
 c.fillRunning=true;fallbackJobs++;
 try{
 if(p){await preview(c,p);if(online(c)){progress(c);scheduleCloud(c);}}
 else if(pin&&!c.offlineComplete){await fillOffline(c);}
 }finally{fallbackJobs--;c.fillRunning=false;pump();stageDrainGridUpgrades();scheduleFill(c);if(online(c)&&!allPhotos.some(p=>backgroundPreview(p,c)&&!p.thumb&&!p.previewFailed)){persist(c);c.localPreviewFill=false;progress(c);if(c.manualFill&&!c.cloudSaving){clearTimeout(c.cloudTimer);c.cloudTimer=0;await saveCloud(c,true);c.manualFill=false;}else scheduleCloud(c);}}
}
$('driveCacheBuild').onclick=()=>{const c=ctx;if(!online(c)||!canAppData||!cacheOn.checked||!c.synced||c.cacheBuilding||c.cloudSaving||c.busy)return;c.manualFill=true;for(const p of allPhotos)p.previewFailed=false;c.savedDirty=-1;cacheSay('Vorschau-Erstellung gestartet …');scheduleFill(c);scheduleCloud(c);};
$('driveCacheDelete').onclick=async()=>{const c=ctx;if(!online(c)||!canAppData||c.cacheBuilding||c.cloudSaving||c.cloudLoading||!confirm('Private Vorschau-Sicherung dieses Ordners löschen? Originalbilder, Sterne und Tags bleiben erhalten.'))return;cacheOn.checked=false;cacheOn.onchange();c.cacheBuilding=true;cacheControls();try{for(const f of await cloudList(c))await trashCacheFile(c,f);c.cloudFiles=[];c.cloudLoaded=false;c.savedDirty=-1;c.manualFill=false;cacheSay('Private Vorschau-Sicherung gelöscht. Lokaler Cache bleibt erhalten.');}catch(e){cacheSay('Löschen fehlgeschlagen: '+e.message);}finally{c.cacheBuilding=false;cacheControls();}};


async function largePreview(p,edge){
 const c=ctx;
 if(!online(c)||!allPhotos.includes(p))return null;
 try{
  const blob=await displayMedia(c,p,edge);
  if(!belongs(c)||!allPhotos.includes(p))return null;
  if(window.BildraumHeic?.isHeic(p.name))return blob;
  return await window.BildraumMedia?.resize(blob,edge);
 }catch{return null;}
}
async function screen(p){
 const c=ctx;if(!belongs(c)||!allPhotos.includes(p))return '';
 if(p.screenUrl)return p.screenUrl;if(p.screenJob)return p.screenJob;
 const task=(async()=>{try{
 const mediaCache=window.BildraumMedia;if(!mediaCache)return '';
 let blob=await mediaCache.get(c.record.id,p);
 if(!blob&&p.stageMediumJob)blob=await p.stageMediumJob;
 if(!blob&&online(c)){const src=await displayMedia(c,p);if(!belongs(c)||!allPhotos.includes(p))return '';blob=window.BildraumHeic?.isHeic(p.name)?src:await mediaCache.resize(src);if(blob&&belongs(c)&&c.revision===cacheRevision)void mediaCache.put(c.record.id,p,blob);if(!blob)blob=src;}
 if(blob&&!p.thumb)void makeThumb(c,p,blob).catch(()=>{});
 if(!blob||!belongs(c)||!allPhotos.includes(p))return '';
 if(!p.screenUrl){p.screenUrl=URL.createObjectURL(blob);fullURLPhotos.add(p);}return p.screenUrl;
 }catch{return '';}})();
 p.screenJob=task;try{return await task;}finally{delete p.screenJob;}
}
// One automatic screen-quality request for the currently displayed landing hero.
 // The thumbnail queue remains independent. Rapid shuffles coalesce; only the
 // latest selected hero may start after an existing transfer finishes.
async function heroScreen(p){
 const c=ctx;
 const valid=()=>belongs(c)&&albumLanding&&!active&&!atHome&&albumHero===p&&allPhotos.includes(p);
 if(!valid())return '';
 if(c.heroScreenJob){
  if(c.heroScreenPhoto===p)return c.heroScreenJob;
  await c.heroScreenJob.catch(()=>{});
  if(!valid())return '';
  if(c.heroScreenJob)return heroScreen(p);
 }
 c.heroScreenPhoto=p;
 const job=Promise.resolve().then(()=>valid()?resolveScreen(p):'');
 c.heroScreenJob=job;
 note(c,'Titelbild Bildschirmqualität');
 try{return await job;}finally{
  if(c.heroScreenJob===job){c.heroScreenJob=null;c.heroScreenPhoto=null;}
  if(online(c)){pump();scheduleFill(c);}
 }
}
let offlineUIRun=0,offlineUITimer=0;
$('stagePrepareThumbs').onclick=()=>{
 const c=ctx;if(!online(c))return;
 if(c.localPreviewFill){c.localPreviewFill=false;progress(c);return;}
 if(!confirm('Fehlende lokale Vorschauen vorbereiten? Falls Google keine kleine Vorschau liefert, lädt Bildraum dafür die Originaldatei. Das kann viele Daten verbrauchen.'))return;
 c.localPreviewFill=true;for(const p of allPhotos){p.previewFailed=false;p.retryCount=0;}progress(c);scheduleFill(c);
};
function updateOffline(c){
 if(!belongs(c))return;const box=$('offlineFolderSettings');box.hidden=false;const prepare=$('stagePrepareThumbs');prepare.disabled=!online(c)||!c.localPreviewFill&&!allPhotos.some(p=>backgroundPreview(p,c)&&!p.thumb);prepare.textContent=c.localPreviewFill?'Vorschau-Erstellung stoppen':'Fehlende Vorschauen vorbereiten';
 const pinned=window.BildraumMedia?.pinned(c.record.id);$('offlineFolderToggle').checked=!!pinned;$('offlineSummary').hidden=!pinned;if(!pinned||!$('offlineSummary').textContent)$('offlineSummary').textContent='Vorgemerkt';
 $('offlineFolderToggle').disabled=!online(c)&&!pinned;
 if(offlineUITimer)return;
 offlineUITimer=setTimeout(async()=>{offlineUITimer=0;if(!belongs(c))return;const eligible=allPhotos.filter(p=>!p.rawPair),run=++offlineUIRun,total=eligible.length;
 const n=await window.BildraumMedia?.count(c.record.id,eligible)||0;
 if(run!==offlineUIRun||!belongs(c))return;$('offlineSummary').textContent=total&&n===total?'Bereit':'Vorgemerkt';
 $('offlineFolderStatus').textContent=c.offlineBlocked?'Speicherlimit erreicht oder Bild nicht verfügbar · '+n+' / '+total+' Bilder':pinned?(total&&n===total?'Offline verfügbar · '+total+' Bilder':'Wird vorbereitet · '+n+' / '+total+' Bilder'):(n?'Bereits '+n+' Bilder in Bildschirmqualität gespeichert.':'Vorschaubilder bleiben automatisch auf diesem Gerät.');
 },400);
}
async function fillOffline(c){
 const mediaCache=window.BildraumMedia;if(!mediaCache||!online(c)||!mediaCache.pinned(c.record.id))return;
 while((c.offlineCursor||0)<allPhotos.length){
 const p=allPhotos[c.offlineCursor||0];c.offlineCursor=(c.offlineCursor||0)+1;if(p.rawPair)continue;
 if(await mediaCache.get(c.record.id,p)){if(!online(c))return;continue;}
 try{if(!online(c)||!mediaCache.pinned(c.record.id))return;
 const src=await displayMedia(c,p);if(!online(c)||!mediaCache.pinned(c.record.id))return;
 const blob=await mediaCache.resize(src);
 if(!online(c)||!mediaCache.pinned(c.record.id)||c.revision!==cacheRevision)return;if(!blob||!await mediaCache.put(c.record.id,p,blob)){c.offlineBlocked=true;break;}
 if(!p.thumb)await makeThumb(c,p,src);c.offlineRetries=0;
 }catch{if(belongs(c)){c.offlineCursor=Math.max(0,c.offlineCursor-1);if(online(c)){c.offlineRetries=(c.offlineRetries||0)+1;c.offlineBlocked=true;if(c.offlineRetries<=3)setTimeout(()=>{if(online(c)){c.offlineBlocked=false;scheduleFill(c);}},10000*c.offlineRetries);}}}
 break;
 }
 if((c.offlineCursor||0)>=allPhotos.length&&!c.offlineBlocked)c.offlineComplete=true;updateOffline(c);
}
$('offlineFolderToggle').onchange=()=>{
 const c=ctx,mediaCache=window.BildraumMedia;if(!belongs(c)||!mediaCache)return;
 const on=$('offlineFolderToggle').checked;
 if(on&&(!online(c)||!confirm('Alle Bilder dieses Ordners in Bildschirmqualität auf diesem Gerät speichern? Je nach Ordner werden dafür größere Datenmengen geladen.'))){$('offlineFolderToggle').checked=false;return;}
 mediaCache.pin(c.record.id,on);c.offlineComplete=false;c.offlineBlocked=false;c.offlineCursor=0;
 if(on){try{void navigator.storage?.persist?.().catch(()=>{});}catch{}scheduleFill(c);}
 updateOffline(c);
};

document.addEventListener('visibilitychange',()=>{if(document.hidden){stopObserving();if(ctx){persist(ctx);clearTimeout(ctx.fillTimer);ctx.fillTimer=0;clearTimeout(ctx.cloudTimer);ctx.cloudTimer=0;}}else{if(ctx&&online(ctx)&&!ctx.synced&&!ctx.busy)void sync(ctx);else if(!active)observe();if(ctx){scheduleFill(ctx);scheduleCloud(ctx);}}});
window.addEventListener('pagehide',()=>{if(ctx)persist(ctx);});
function resume(){const c=ctx;if(!online(c)||document.hidden)return;for(const p of allPhotos){p.previewFailed=false;p.retryCount=0;p.stageNeedsOriginal=false;}c.offlineBlocked=false;c.offlineCursor=0;c.offlineRetries=0;c.cloudRetry=0;if(!c.synced&&!c.busy)void sync(c);else{observe();scheduleFill(c);scheduleCloud(c);}}
window.addEventListener('online',resume);navigator.connection?.addEventListener?.('change',()=>{if(ctx&&online(ctx)){pump();scheduleFill(ctx);scheduleCloud(ctx);}});
window.addEventListener('focus',updateAccount);document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateAccount();});
// Only explicitly sized home photographs may fetch a larger preview. A remote
// album that has not been opened yet must have a verified dashboard cover.
const homeCoverGrants=new WeakMap();
function canHomeScreen(rec,p,edge,kind='welcome'){
 if(!Number.isFinite(edge)||edge<128||edge>4096||!connected()||!atHome||loading||document.hidden||!navigator.onLine||rec?.driveAccount!==account||!validId(rec.driveId)||!validId(p?.driveId)||typeof p.driveVersion!=='string'||(kind==='card'?albumHidden(rec.id):albumExcluded(rec.id)))return false;
 if(recentFolders.some(r=>r.id===rec.id&&r.driveAccount===account&&r.driveId===rec.driveId))return true;
 const grant=kind==='card'?homeCoverGrants.get(p):null;
 return !!grant&&grant.owner===account&&grant.folder===rec.driveId&&grant.revision===cacheRevision&&rec.id==='drive:'+account+':'+rec.driveId;
}
async function homeImageEdge(blob){
 if(!(blob instanceof Blob)||!blob.size)return 0;
 let bitmap,url;
 try{if(typeof createImageBitmap==='function'){try{bitmap=await createImageBitmap(blob);return Math.max(bitmap.width,bitmap.height)}catch{}}
  url=URL.createObjectURL(blob);const img=new Image();img.src=url;await img.decode();return Math.max(img.naturalWidth,img.naturalHeight);
 }catch{return 0}finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url)}
}
async function homeScreen(rec,p,signal,edge,minEdge=0,kind='welcome'){
 if(!canHomeScreen(rec,p,edge,kind)||signal?.aborted)return null;
 const owner=account,rev=cacheRevision,ctrl=new AbortController(),abort=()=>ctrl.abort(),timer=setTimeout(abort,120000);signal?.addEventListener('abort',abort,{once:true});
 const valid=()=>!signal?.aborted&&!ctrl.signal.aborted&&cacheRevision===rev&&account===owner&&canHomeScreen(rec,p,edge,kind);
 let best=null,bestEdge=minEdge;
 try{const m=await request('files/'+p.driveId,{fields:'id,parents,version,modifiedTime,size,mimeType,trashed,thumbnailLink'},ctrl.signal);
  if(!valid()||m.trashed||m.id!==p.driveId||!m.parents?.includes(rec.driveId)||!m.mimeType?.startsWith('image/')&&!BildraumRaw.isRaw(p.name)||String(m.version||m.modifiedTime||'')+':'+String(m.size||'')!==p.driveVersion)return null;
  // Prefer a display-sized Google thumbnail; confirm decoded pixels, not bytes.
  const link=thumbnailURL(m);
  if(link&&/=(?:s\d+|w\d+(?:-h\d+)?)(?:-[a-zA-Z0-9-]+)?$/.test(link)){
   const large=link.replace(/=(?:s\d+|w\d+(?:-h\d+)?)(?:-[a-zA-Z0-9-]+)?$/,'=s'+edge);
   const blob=await remoteThumb({abort:ctrl},{...p,thumbnailLink:large},4*1048576);
   const pixels=await homeImageEdge(blob);if(!valid())return null;
   if(pixels>bestEdge){best=blob;bestEdge=pixels}
   if(bestEdge>=edge)return best;
  }
  // One bounded original fallback, never an entire album. Leave smaller cached
  // images in place when the source is unavailable or too large.
  const size=Number(m.size),cap=128*1048576;
  if(!valid()||!Number.isSafeInteger(size)||size<=0||size>cap)return valid()?best:null;
  const original=await request('files/'+p.driveId,{alt:'media'},ctrl.signal,true,{maxBytes:size+1});
  if(!valid()||original?.size!==size)return valid()?best:null;
  const typed=new Blob([original],{type:m.mimeType});
  const blob=window.BildraumHeic?.isHeic(p.name,typed)?await window.BildraumHeic.display(typed,p.name,edge,ctrl.signal):await window.BildraumMedia?.resize(await BildraumRaw.display(typed,p.name),edge);
  const pixels=await homeImageEdge(blob);
  if(valid()&&pixels>bestEdge)best=blob;
 }catch{}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 return valid()?best:null;
}
// Snappy's visible-photo loader is independent from the intentionally cheap
// masonry grid. It first reuses offline screen previews, then a resized Drive
// thumbnail, and finally the actual image if necessary. One feed request at
// a time is scheduled by image-loader.js; leaving the tile aborts its transfer.
async function feedScreen(p,edge,signal,paint,minEdge=0){
 const c=ctx,revision=cacheRevision,valid=()=>belongs(c)&&c.revision===revision&&cacheRevision===revision&&singleColumn&&!albumLanding&&!active&&!atHome&&!document.hidden&&allPhotos.includes(p)&&!signal?.aborted;
 if(!Number.isFinite(edge)||edge<1||edge>4096||!valid())return;
 const ctrl=new AbortController(),abort=()=>ctrl.abort(),parent=c.abort.signal;
 if(parent.aborted)return;
 parent.addEventListener('abort',abort,{once:true});signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,120000),alive=()=>valid()&&!ctrl.signal.aborted,mc=window.BildraumMedia;
 let best=minEdge;p.feedScreenJob=ctrl;
 const offer=async(blob,save=false)=>{
  if(!alive()||!(blob instanceof Blob)||!blob.size)return false;
  const pixels=await homeImageEdge(blob);if(!alive()||pixels<=best)return false;
  if(!await paint(blob)||!alive())return false;
  best=pixels;if(save&&mc)void mc.put(c.record.id,p,blob);
  if(!p.thumb&&online(c))void makeThumb(c,p,blob).catch(()=>{});
  return true;
 };
 try{
  await offer(await cachePreview(c,p));
  if(!alive()||best>=edge)return;
  // A local offline original may be available even when Google is disconnected.
  const stored=p.file instanceof Blob?p.file:await window.BildraumPrivate?.get(c.record.id,p);
  if(stored&&alive()){
   const decoded=window.BildraumHeic?.isHeic(p.name,stored)?await window.BildraumHeic.display(stored,p.name,edge,ctrl.signal):await BildraumRaw.display(stored,p.name);
   if(alive()&&decoded){const resized=await mc?.resize(decoded,edge)||decoded;const pixels=await homeImageEdge(resized);if(alive()&&pixels){if(pixels<edge)p.feedNativeEdge=pixels;await offer(resized,true)}}
   if(!alive()||best>=Math.min(edge,p.feedNativeEdge||edge))return;
  }
  if(!online(c)||!alive()||!validId(p.driveId))return;
  // Drive metadata is scoped to the current album/account. Validate revisions
  // before requesting a fresh URL or downloading an original.
  const m=await request('files/'+p.driveId,{fields:'id,parents,version,modifiedTime,size,mimeType,trashed,thumbnailLink'},ctrl.signal);
  if(!alive()||!online(c)||m.id!==p.driveId||m.trashed||!m.parents?.includes(c.record.driveId)||String(m.version||m.modifiedTime||'')+':'+String(m.size||'')!==p.driveVersion)return;
  const link=thumbnailURL(m),suffix=/=(?:s\d+|w\d+(?:-h\d+)?)(?:-[a-zA-Z0-9-]+)?$/;
  if(link&&suffix.test(link)&&!BildraumRaw.isRaw(p.name)){
   const large=link.replace(suffix,'=s'+edge);
   await offer(await remoteThumb({abort:ctrl},{...p,thumbnailLink:large},8*1048576),true);
   if(!alive()||best>=edge)return;
  }
  if(!alive()||!online(c))return;
  if(BildraumRaw.isRaw(p.name)){const raw=await rawPreview(c,p,ctrl.signal);if(raw){const native=await homeImageEdge(raw);if(alive()&&native){p.feedNativeEdge=native;await offer(await mc?.resize(raw,edge)||raw,true);return}}}
  // A full original is only a fallback for a visible image; an abort cancels
  // the stream on a swipe. This budget avoids decoding arbitrarily large files.
  const size=Number(m.size),cap=128*1048576;
  if(!Number.isSafeInteger(size)||size<=0||size>cap||!alive())return;
  const raw=await request('files/'+p.driveId,{alt:'media'},ctrl.signal,true,{maxBytes:size+1});
  if(!alive()||!online(c)||raw?.size!==size)return;
  const original=new Blob([raw],{type:m.mimeType});
  const heic=window.BildraumHeic?.isHeic(p.name,original),
   decoded=heic?await window.BildraumHeic.display(original,p.name,edge,ctrl.signal):await BildraumRaw.display(original,p.name);
  if(!alive()||!decoded)return;
  const resized=await mc?.resize(decoded,edge)||decoded,pixels=await homeImageEdge(resized);
  if(!alive()||!pixels)return;
  if(pixels<edge)p.feedNativeEdge=pixels;
  await offer(resized,true);
 }catch{}finally{
  clearTimeout(timer);parent.removeEventListener('abort',abort);signal?.removeEventListener('abort',abort);
  if(p.feedScreenJob===ctrl)delete p.feedScreenJob;
  if(online(c)){pump();scheduleFill(c)}
 }
}
async function stackPreview(photo){
 const c=ctx;
 if(!online(c)||!allPhotos.includes(photo)||photo.thumb||photo.rawPair)return;
 if(photo.previewJob){await photo.previewJob;return;}
 const blob=await remoteThumb(c,photo)|| (affordableOriginal(photo)?await displayMedia(c,photo).catch(()=>null):null);
 if(blob&&online(c)&&allPhotos.includes(photo))await makeThumb(c,photo,blob);
}
// A separate, minimal write grant for encrypted film copies. The gallery's
// read-only token and private metadata connection are never replaced.
const filmScope='https://www.googleapis.com/auth/drive.file';
let filmGrant=null,filmAuthPending=false;
function filmReady(){return !!filmGrant&&Date.now()<filmGrant.expires&&(!rememberedOwner||filmGrant.owner===rememberedOwner)}
function prepareFilmAuth(){return loadGIS()}
async function authorizeFilm(){
 if(filmReady())return filmGrant.owner;
 if(filmAuthPending)throw Error('Google-Anmeldung läuft bereits.');
 if(!window.google?.accounts?.oauth2)throw Error('Google-Anmeldung wird vorbereitet. Bitte erneut tippen.');
 filmAuthPending=true;
 try{
  return await new Promise((resolve,reject)=>{
   const fail=()=>reject(Error('Google-Freigabe wurde nicht erteilt. Bitte erneut versuchen.'));
   const c=google.accounts.oauth2.initTokenClient({client_id:publicClientId||input.value.trim(),scope:filmScope,include_granted_scopes:false,error_callback:fail,callback:async r=>{
    if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,filmScope)){fail();return}
    const grant={token:r.access_token,expires:Date.now()+Math.max(0,Number(r.expires_in||3600)-15)*1000,owner:''};
    try{
     const info=await fetch(root+'about?fields=user(permissionId)',{headers:{Authorization:'Bearer '+grant.token},credentials:'omit',cache:'no-store'});
     if(!info.ok)throw Error('Google-Konto konnte nicht geprüft werden.');
     grant.owner=(await info.json()).user?.permissionId;
     if(!validId(grant.owner))throw Error('Google-Konto konnte nicht geprüft werden.');
     if(rememberedOwner&&grant.owner!==rememberedOwner)throw Error('Bitte verwende das bisherige Google-Konto.');
     filmGrant=grant;resolve(grant.owner)
    }catch(e){reject(e)}
   }});
   c.requestAccessToken({prompt:'',...(rememberedEmail?{login_hint:rememberedEmail}:{})})
  })
 }finally{filmAuthPending=false}
}
async function filmRequest(path,params={},options={}){
 if(!filmReady())throw Error('Google-Freigabe abgelaufen. Bitte erneut verbinden.');
 const grant=filmGrant,u=new URL(path,root);
 if(u.origin!=='https://www.googleapis.com'||!/^\/(?:upload\/)?drive\/v3\//.test(u.pathname))throw Error('Ungültiger Film-API-Pfad.');
 Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));
 const r=await fetch(u,{...options,headers:{Authorization:'Bearer '+grant.token,...options.headers},credentials:'omit',cache:'no-store'});
 if(filmGrant!==grant)throw Error('Google-Konto wurde gewechselt.');
 if(r.status===401){filmGrant=null;throw Error('Google-Freigabe abgelaufen. Bitte erneut verbinden.')}
 if(!r.ok){const error=Error('Google Drive: HTTP '+r.status);error.httpStatus=r.status;throw error;}
 return r.status===204?null:r.json()
}
// Collaboration uses a separate in-memory token; gallery reads stay read-only.
const manageScope='https://www.googleapis.com/auth/drive';
let collabGrant=null,collabAuthPending=false;
function collaborationReady(manage=false){return !!collabGrant&&connected()&&collabGrant.owner===account&&Date.now()<collabGrant.expires&&(!manage||collabGrant.manage)}
async function authorizeCollaboration(manage=false){
 if(collaborationReady(manage))return;
 if(!connected()||!window.google?.accounts?.oauth2)throw Error('Bitte zuerst Google Drive verbinden.');
 if(collabAuthPending)throw Error('Google-Freigabe läuft bereits.');
 const expected=account,requested=manage?manageScope:filmScope;collabAuthPending=true;
 try{await new Promise((resolve,reject)=>{
  const fail=()=>reject(Error('Google-Freigabe nicht erteilt. Es wurden keine Änderungen vorgenommen.'));
  const c=google.accounts.oauth2.initTokenClient({client_id:publicClientId||input.value.trim(),scope:requested,include_granted_scopes:false,error_callback:fail,callback:async r=>{
   if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,requested)){fail();return}
   try{
    const response=await fetch(root+'about?fields=user(permissionId)',{headers:{Authorization:'Bearer '+r.access_token},credentials:'omit',cache:'no-store'});
    if(!response.ok)throw Error('Google-Konto konnte nicht geprüft werden.');
    const who=(await response.json()).user?.permissionId;
    if(who!==expected||account!==expected||!connected())throw Error('Bitte dasselbe Google-Konto verwenden.');
    collabGrant={token:r.access_token,expires:Date.now()+Math.max(0,Number(r.expires_in||3600)-15)*1000,owner:who,manage};resolve();
   }catch(e){reject(e)}
  }});
  c.requestAccessToken({prompt:'',...(rememberedEmail?{login_hint:rememberedEmail}:{})});
 })}finally{collabAuthPending=false}
}
// Rename a real Drive folder only. The gallery and ordinary queries retain read-only access.
const renameFields='id,name,mimeType,trashed,appProperties,capabilities(canRename)';
function renameTarget(target){
 if(!connected()||!navigator.onLine||target?.owner!==account||!validId(target.id)||target.virtual||['root','shared-with-me'].includes(target.id)||albumHidden('drive:'+account+':'+target.id))throw Error('Dieser Ordner ist nicht verfügbar. Bitte Google Drive verbinden.');
 return {id:target.id,owner:account,epoch:authEpoch};
}
function renameActive(t){return connected()&&navigator.onLine&&account===t.owner&&authEpoch===t.epoch&&!albumHidden('drive:'+t.owner+':'+t.id)}
function allowedRenameFolder(f,t){return f?.id===t.id&&f.mimeType==='application/vnd.google-apps.folder'&&!f.trashed&&typeof f.name==='string'&&!f.appProperties?.bildraumCollab&&!f.name.startsWith('.Bildraum-Cache')&&!f.name.startsWith('.Bildraum-Album');}
function cleanFolderRename(name){if(typeof name!=='string')throw Error('Bitte gib einen Ordnernamen ein.');const n=name.trim();if(!n||n.length>255||/[\u0000-\u001f\u007f]/.test(n)||n.startsWith('.Bildraum-Cache')||n.startsWith('.Bildraum-Album'))throw Error('Bitte gib einen gültigen Ordnernamen ein (max. 255 Zeichen).');return n;}
async function folderRenameInfo(target){
 const t=renameTarget(target),f=await request('files/'+t.id,{fields:renameFields,supportsAllDrives:'true'});
 if(!renameActive(t)||!allowedRenameFolder(f,t))throw Error('Dieser Ordner kann nicht umbenannt werden.');
 return {id:t.id,owner:t.owner,name:f.name,canRename:f.capabilities?.canRename===true};
}
async function renameFolder(target,oldName,newName){
 const t=renameTarget(target),name=cleanFolderRename(newName);
 if(typeof oldName!=='string'||name===oldName)throw Error('Bitte gib einen neuen Namen ein.');
 // This call is invoked directly in the submit gesture, so Google's permission popup can open.
 await authorizeCollaboration(true);
 if(!renameActive(t)||!collaborationReady(true))throw Error('Google-Verbindung geändert. Bitte erneut versuchen.');
 const grant=collabGrant,u=new URL('files/'+t.id,root);u.searchParams.set('fields',renameFields);u.searchParams.set('supportsAllDrives','true');
 const active=()=>renameActive(t)&&collabGrant===grant&&collaborationReady(true);
 const headers={Authorization:'Bearer '+grant.token};
 const read=async()=>{if(!active())throw Error('Google-Verbindung geändert.');const r=await fetch(u,{headers,credentials:'omit',cache:'no-store'});if(!active())throw Error('Google-Verbindung geändert.');if(!r.ok){if(r.status===401)collabGrant=null;throw Error(r.status===403?'Du darfst diesen Ordner nicht umbenennen.':'Ordner konnte nicht geprüft werden (HTTP '+r.status+').')}const f=await r.json();if(!active()||!allowedRenameFolder(f,t))throw Error('Dieser Ordner kann nicht umbenannt werden.');return f;};
 const before=await read();if(before.capabilities?.canRename!==true)throw Error('Du darfst diesen Ordner nicht umbenennen.');
 if(before.name!==oldName)throw Error('Der Ordnername wurde zwischenzeitlich geändert. Bitte öffne den Dialog erneut.');
 if(!active())throw Error('Google-Verbindung geändert.');
 let response,ok=false;
 try{response=await fetch(u,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({name}),credentials:'omit',cache:'no-store'});if(response.status===401&&collabGrant===grant)collabGrant=null;if(!active())throw Error('Google-Verbindung geändert.');if(response.ok){const f=await response.json();ok=active()&&allowedRenameFolder(f,t)&&f.name===name;}}
 catch(e){if(!active())throw Error('Verbindung geändert. Bitte prüfe den Ordnernamen in Google Drive.');}
 if(!ok){if(response?.status===403)throw Error('Google hat die Umbenennung verweigert.');if(!active())throw Error('Google-Verbindung geändert. Bitte prüfe den Ordnernamen in Google Drive.');try{ok=(await read()).name===name}catch{}if(!ok)throw Error('Die Umbenennung konnte nicht bestätigt werden. Bitte prüfe den aktuellen Namen und versuche es erneut.');}
 if(!active())throw Error('Google-Verbindung geändert. Bitte prüfe den Ordnernamen in Google Drive.');
 // Only the source name changes. IDs, aliases, ratings, tags, caches and images are preserved.
 const id='drive:'+t.owner+':'+t.id,rec=recentFolders.find(r=>r.id===id);
 if(rec){rec.name=name;void persistRecents();}if(ctx?.record?.id===id)ctx.record.name=name;
 for(const key of catalogMemo.keys())if(key.startsWith(t.owner+':'))catalogMemo.delete(key);
 for(const key of catalogPathMemo.keys())if(key.startsWith(t.owner+':'))catalogPathMemo.delete(key);
 trail=trail.map(f=>f.id===t.id?{...f,name}:f);browseRows=browseRows.map(f=>f.id===t.id?{...f,name}:f);
 window.BildraumExplorer?.folderRenamed({id:t.id,owner:t.owner,name});
 window.BildraumHomeCollections?.folderRenamed({id:t.id,owner:t.owner,name});
 renderRecents();if(currentFolderId===id&&!atHome)renderAlbumLanding();
 return {id:t.id,owner:t.owner,name};
}
async function collaborationRequest(path,params={},options={},target={}){
 const method=options.method||'GET',source=target.source,meta=target.meta;
 if(!validId(source)||meta&&(!validId(meta)||meta===source))throw Error('Ungültiger gemeinsamer Ordner.');
 // No mutating calls to original file content, nor arbitrary uploads/ACLs.
 const marker='bildraum-collab-live-v1';
 let allowed=false,manage=false;
 if(method==='GET')allowed=path==='files/'+meta||path==='files/'+source;
 if(method==='POST'&&path==='files'){
  const v=JSON.parse(options.body);allowed=v.mimeType==='application/vnd.google-apps.folder'&&v.writersCanShare===false&&!v.parents&&v.appProperties?.bildraumCollab===marker&&v.appProperties?.source===source;
  manage=true;
 }
 if(method==='POST'&&path==='https://www.googleapis.com/upload/drive/v3/files'&&meta){
  const first=String(options.body).split('\r\n\r\n')[1]?.split('\r\n--')[0];
  const v=JSON.parse(first||'null');allowed=!!v&&v.mimeType==='application/json'&&v.parents?.length===1&&v.parents[0]===meta&&v.appProperties?.bildraumCollabEvent===marker&&v.appProperties?.source===source;
 }
 if(method==='POST'&&(path==='files/'+source+'/permissions'||meta&&path==='files/'+meta+'/permissions')){
  const v=JSON.parse(options.body);allowed=v.type==='user'&&typeof v.emailAddress==='string'&&v.role===(path==='files/'+source+'/permissions'?'reader':'writer')&&!v.transferOwnership;
  manage=true;
 }
 if(method==='DELETE'){
  const m=path.match(/^files\/([A-Za-z0-9_-]+)\/permissions\/([A-Za-z0-9_-]+)$/);allowed=!!m&&(m[1]===meta||m[1]===source);
  manage=true;
 }
 if(!allowed)throw Error('Unzulässiger Schreibpfad.');
 if(!collaborationReady(manage))throw Error('Google-Freigabe abgelaufen. Bitte erneut erlauben.');
 const grant=collabGrant,u=new URL(path,root);
 Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));
 const r=await fetch(u,{...options,headers:{Authorization:'Bearer '+grant.token,...options.headers},credentials:'omit',cache:'no-store'});
 if(collabGrant!==grant||account!==grant.owner)throw Error('Google-Konto wurde gewechselt.');
 if(r.status===401){collabGrant=null;throw Error('Google-Freigabe abgelaufen. Bitte erneut erlauben.')}
 if(!r.ok){const e=Error('Google Drive: HTTP '+r.status);e.httpStatus=r.status;try{e.driveReason=(await r.json())?.error?.errors?.[0]?.reason}catch{}throw e;}
 return r.status===204?null:r.json()
}
const filmMarker='bildraum-film-v1';
async function createFilmFile(){
 const file=await filmRequest('files',{fields:'id,appProperties'}, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Bildraum-Film-'+crypto.randomUUID()+'.bin',mimeType:'application/octet-stream',appProperties:{bildraumFilm:filmMarker}})});
 if(!validId(file?.id)||file.appProperties?.bildraumFilm!==filmMarker)throw Error('Filmdatei konnte nicht angelegt werden.');
 return {id:file.id,owner:filmGrant.owner}
}
async function checkFilmFile(file){
 if(!filmReady()||file.owner!==filmGrant.owner||!validId(file.id))throw Error('Bitte mit dem ursprünglichen Google-Konto verbinden.');
 const m=await filmRequest('files/'+file.id,{fields:'id,appProperties,trashed'});
 if(m?.appProperties?.bildraumFilm!==filmMarker||m.trashed)throw Error('Diese Filmdatei ist nicht verfügbar.');
}
async function publishFilmFile(file,blob){
 await checkFilmFile(file);
 // A media update streams the encrypted blob into the already identified file.
 await filmRequest('https://www.googleapis.com/upload/drive/v3/files/'+file.id,{uploadType:'media',fields:'id'}, {method:'PATCH',headers:{'Content-Type':'application/octet-stream'},body:blob});
 await filmRequest('files/'+file.id+'/permissions',{fields:'id'}, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'anyone',role:'reader',allowFileDiscovery:false})});
 const info=await filmRequest('files/'+file.id,{fields:'id,resourceKey'});
 return {id:file.id,resource:info.resourceKey||''}
}
async function revokeFilmFile(file){
 try{await checkFilmFile(file);await filmRequest('files/'+file.id,{}, {method:'DELETE'});}catch(e){if(e.httpStatus!==404)throw e;}
}
// Read matching Adobe sidecars; the gallery retains its read-only Drive grant.
async function xmpFiles(names){
 const c=ctx;if(!online(c))return null;
 const wanted=new Set(names.map(n=>n.normalize('NFC').toLowerCase())),out=new Map(),hits=new Map();
 const rows=await pages("'"+c.record.driveId+"' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'","id,name,size",c.abort.signal);
 for(const row of rows){const key=String(row.name||'').normalize('NFC').toLowerCase();if(!wanted.has(key)||!validId(row.id))continue;if(hits.has(key)){out.set(key,{error:'Mehrere gleichnamige XMP-Dateien'});continue;}hits.set(key,row);}
 for(const [key,row] of hits){
  if(!online(c))throw Error('Drive-Verbindung unterbrochen');
  if(out.has(key))continue;
  try{const size=Number(row.size);if(!size||size>2*1048576)throw Error('XMP-Datei zu groß oder nicht lesbar');
   const blob=await request('files/'+row.id,{alt:'media'},c.abort.signal,true,{maxBytes:2*1048576+1});if(!blob||blob.size!==size)throw Error('XMP-Datei unvollständig');
   out.set(key,{text:await blob.text()});
  }catch(e){out.set(key,{error:e.message||'XMP-Datei nicht lesbar'});}
 }
 if(!online(c))throw Error('Drive-Verbindung unterbrochen');return out;
}
async function metadataHeader(photo,signal){
 const c=ctx;if(!online(c)||!allPhotos.includes(photo)||!validId(photo.driveId))return null;
 let blob=null;
 try{blob=await request('files/'+photo.driveId,{alt:'media'},signal,true,{headers:{Range:'bytes=0-524287'},maxBytes:524288});}catch{}
 if(!blob?.size&&!signal?.aborted&&online(c))try{blob=await request('files/'+photo.driveId,{alt:'media'},signal,true,{maxBytes:524288});}catch{}
 return belongs(c)&&allPhotos.includes(photo)&&!signal?.aborted?blob:null;
}

const catalogFields='id,name,mimeType,appProperties,size,sha256Checksum,version,modifiedTime,thumbnailLink,imageMediaMetadata(width,height,rotation,time,cameraMake,cameraModel,aperture,exposureTime,isoSpeed,focalLength,exposureBias,subjectDistance,lens,whiteBalance)';
const explorerCore=window.BildraumExplorerCore;
const explorerHidden=(owner,id)=>albumHidden(explorerCore.folderKey(owner,id));
const catalogRoots=new Map();
const catalogPathMemo=new Map();
async function resolveCatalogPath(record,signal){
 if(!record?.driveId||!validId(record.driveId)||!connected()||record.driveAccount!==account||!navigator.onLine)return null;
 const owner=account,key=owner+':'+record.driveId,rootEntry={id:'root',name:'Meine Ablage'};
 const active=()=>connected()&&account===owner&&!signal?.aborted;
 const cached=catalogPathMemo.get(key);
 if(cached&&Date.now()-cached.time<300000&&cached.path.every(f=>!explorerHidden(owner,f.id)))return cached.path;
 const rootFolder=catalogRoots.get(owner)||await request('files/root',{fields:'id,name'},signal);
 if(!active()||!validId(rootFolder?.id))return null;
 explorerCore.remember(catalogRoots,owner,rootFolder,2);
 const parents=[],seen=new Set();let id=record.driveId,shared=false;
 for(let depth=0;depth<40;depth++){
  if(!active()||!validId(id)||seen.has(id)||explorerHidden(owner,id))return null;
  if(id===rootFolder.id||id==='root')break;
  seen.add(id);
  let folder;
  try{folder=await request('files/'+id,{fields:'id,name,parents,trashed',supportsAllDrives:'true'},signal)}
  catch(e){if(!active()||!parents.length||!(/HTTP 404/.test(e.message)||(/HTTP 403/.test(e.message)&&['insufficientFilePermissions','forbidden'].includes(e.driveReason))))return null;shared=true;break}
  if(!active()||folder?.trashed||folder?.id!==id||typeof folder.name!=='string')return null;
  parents.push({id,name:folder.name});
  if(!folder.parents?.length){shared=true;break}
  id=folder.parents[0];
  if(depth===39&&id!==rootFolder.id)return null;
 }
 if(!active())return null;
 const path=[rootEntry,...(shared?[{id:'shared-with-me',name:'Für mich freigegeben'}]:[]),...parents.reverse()];
 explorerCore.remember(catalogPathMemo,key,{time:Date.now(),path},24);return path;
}
const catalogFreshMs=45000,catalogStaleMs=10*60*1000;
function memoCatalog(key,rows){
 explorerCore.remember(catalogMemo,key,{time:Date.now(),rows},24);
 let total=[...catalogMemo.values()].reduce((n,x)=>n+x.rows.length,0);
 while(total>30000&&catalogMemo.size>1){const oldest=catalogMemo.keys().next().value;total-=catalogMemo.get(oldest).rows.length;catalogMemo.delete(oldest)}
}
function getMemo(key){const v=catalogMemo.get(key);if(!v)return null;if(Date.now()-v.time>catalogStaleMs){catalogMemo.delete(key);return null}explorerCore.remember(catalogMemo,key,v,24);return v}
async function albumRows(id,signal,fresh=false){
 const owner=account,key=owner+':'+id,cached=getMemo(key);
 if(!fresh&&cached&&Date.now()-cached.time<catalogFreshMs)return cached.rows;
 const rows=await pages("'"+id+"' in parents and trashed = false",catalogFields,signal);
 if(!connected()||account!==owner||signal?.aborted)throw Error('Drive-Verbindung geändert.');
 memoCatalog(key,rows);return rows;
}
function catalogValue(folder,owner,resolved,rows){
 const classified=explorerCore.classify(rows.filter(r=>!r.appProperties?.bildraumCollab),id=>explorerHidden(owner,id));
 const virtual=folder.id==='shared-with-me';
 return {id:resolved.id,name:folder.id==='root'?'Meine Ablage':virtual?'Für mich freigegeben':resolved.name,owner,folders:folder.id==='root'?[...classified.folders,{id:'shared-with-me',name:'Für mich freigegeben',virtual:true}]:classified.folders,pictures:virtual?[]:classified.pictures,length:virtual?0:classified.pictures.length,type:classified.type,virtual};
}
function peekCatalog(folder){
 if(!connected()||!folder||!validId(folder.id))return null;
 const owner=account,actual=folder.id==='root'?catalogRoots.get(owner):folder;
 if(!actual||!explorerCore.canBrowse(owner,actual.id,albumHidden))return null;
 const cached=getMemo(owner+':'+actual.id);
 return cached?{value:catalogValue(folder,owner,actual,cached.rows),fresh:Date.now()-cached.time<catalogFreshMs}:null;
}
async function inspectCatalog(folder,signal,fresh=false){
 if(!connected())throw Error('Bitte mit Google Drive verbinden.');
 const owner=account;
 if(!folder||!validId(folder.id))throw Error('Ordner ungültig.');
 const cached=peekCatalog(folder);
 if(cached&&!fresh&&(cached.fresh||!navigator.onLine))return cached.value;
 if(folder.id==='shared-with-me'){
  const rows=await pages("sharedWithMe and trashed = false and mimeType = '"+explorerCore.folderMime+"'",catalogFields,signal);
  if(!connected()||account!==owner||signal?.aborted)throw Error('Drive-Verbindung geändert.');
  memoCatalog(owner+':'+folder.id,rows);
  return catalogValue(folder,owner,folder,rows)
 }
 const f=folder.id==='root'?(catalogRoots.get(owner)||await request('files/root',{fields:'id,name'},signal)):folder;
 if(!explorerCore.canBrowse(owner,f.id,albumHidden))throw Error('Dieser Ordner ist nicht verfügbar.');
 if(!connected()||account!==owner||signal?.aborted)throw Error('Drive-Verbindung geändert.');
 if(folder.id==='root')explorerCore.remember(catalogRoots,owner,f,2);
 const rows=await albumRows(f.id,signal,fresh);
 if(!connected()||account!==owner||signal?.aborted)throw Error('Drive-Verbindung geändert.');
 return catalogValue(folder,owner,f,rows);
}
async function registerCatalog(folder){
 if(folder.virtual||folder.id==='shared-with-me'||!connected()||folder.owner!==account||!explorerCore.canBrowse(account,folder.id,albumHidden))throw Error('Ordner nicht verfügbar.');
 await recentReady;
 const id=explorerCore.folderKey(account,folder.id);
 if(Array.isArray(folder.pictures))BildraumAlbumTags.rememberNames(id,folder.pictures.map(p=>p.name));
 const existing=recentFolders.find(r=>r.id===id);
 if(existing){if(existing.name!==folder.name){existing.name=folder.name;void persistRecents();renderRecents()}return existing;}
 const rec={id,name:folder.name,driveId:folder.id,driveAccount:account,handle:null,prefs:null,count:folder.length??null};
 recentFolders=[rec,...recentFolders];void persistRecents();return rec;
}
async function openCatalog(folder){
 if(!atHome||loading)return;
 const rec=await registerCatalog(folder);
 setSettings(false);return openFolder(rec)
}
function connectExplorer(){
 if(connected()){window.BildraumExplorer?.connected();return}
 explorerAuth=true;openDialog();
}
// Warm a small, bounded thumbnail set rather than downloading a Drive archive.
// Never run in an album or on a slow/metered connection; respect cache deletion.
async function warmCatalog(rec,signal,budget=8*1024*1024){
 if(!connected()||!atHome||loading||document.hidden||slowConnection()||rec.driveAccount!==account||albumExcluded(rec.id))return 0;
 const owner=account,revision=cacheRevision,valid=()=>!signal?.aborted&&atHome&&!loading&&!document.hidden&&cacheRevision===revision&&connected()&&account===owner&&!albumExcluded(rec.id)&&window.BildraumExplorer?.isFavorite(rec);
 const before=await readCache(rec.id);
 if(!valid()||before.filter(p=>p.thumb instanceof Blob).length>=8)return 0;
 const rows=await albumRows(rec.driveId,signal);
 if(!valid())return 0;
 const photos=BildraumRaw.expandPairs(rows.filter(explorerCore.isPhoto)).map(({primary:m,raw})=>BildraumRaw.attach(asPhoto(m,null,owner),raw));
 const existing=new Map(before.map(p=>[p.key,p])),ready=[];
 let used=0,attempted=0;
 for(const p of photos){
  if(!valid()||ready.length>=8||attempted>=12||ready.length+before.filter(b=>b.thumb instanceof Blob).length>=8||used>=budget)break;
  const prior=existing.get(p.key);if(prior?.thumb&&prior.driveVersion===p.driveVersion||BildraumRaw.isRaw(p.name))continue;
  try{
   attempted++;let blob=await remoteThumb({abort:{signal}},p,Math.min(512*1024,budget-used));
   if(!blob?.size||blob.size>budget-used||!valid())continue;
   used+=blob.size;
   const tmp={file:blob,name:p.name,ratio:p.ratio,thumb:null};await thumbnail(tmp);
   if(!valid()||!tmp.thumb)continue;
   const {key,name,modified,driveId,driveVersion,driveSize,sha256,takenAt,driveMetadata,rawCompanion,rawPreviewVersion}=p;
   ready.push({key,name,modified,driveId,driveVersion,driveSize,sha256,takenAt,driveMetadata,rawCompanion,rawPreviewVersion,ratio:tmp.ratio,thumb:tmp.thumb})
  }catch(e){if(signal?.aborted)break}
 }
 if(!ready.length||!valid())return used;
 cacheQueue=cacheQueue.catch(()=>{}).then(async()=>{
  await cacheReady;if(!valid())return;
  const previous=await cacheRequest('readonly',s=>s.get(rec.id));
  const merged=new Map((previous?.items||[]).map(p=>[p.key,p]));
  for(const p of ready)if(!merged.get(p.key)?.thumb||merged.get(p.key).driveVersion!==p.driveVersion)merged.set(p.key,p);
  if(!valid())return;
  const items=[...merged.values()];
  await cacheRequest('readwrite',s=>s.put({items,bytes:items.reduce((n,p)=>n+(p.thumb?.size||0)+256,0)},rec.id));
  if(valid()&&sessionFolders.has(rec.id))sessionFolders.set(rec.id,items);
 });
 await cacheQueue.catch(()=>{});
 if(valid()){artworkSignature='';queueHomeArtwork()}
 return used;
}
// A dashboard tile or folder game may use bounded Drive thumbnails. Never fetch the originals.
async function dashboardPreviews(record,pictures,signal,{limit=4,orientation=null}={}){
 if(!connected()||!atHome||loading||document.hidden||record.driveAccount!==account||!validId(record.driveId)||albumHidden(record.id))return [];
 const owner=account,valid=()=>connected()&&account===owner&&!signal?.aborted&&atHome&&!loading&&!albumHidden(record.id);
 const items=(pictures||[]).filter(explorerCore.isPhoto).map(m=>asPhoto(m,null,owner)).filter(p=>!orientation||(orientation==='landscape'?p.ratio>1.01:p.ratio<.99)).filter(p=>p.thumbnailLink&&!BildraumRaw.isRaw(p.name));
 // Sample across the folder instead of just showing the newest four files.
 const sorted=items.slice().sort((a,b)=>(a.takenAt||a.modified)-(b.takenAt||b.modified)||a.name.localeCompare(b.name,'de',{numeric:true}));
 const n=Math.min(sorted.length,Math.max(1,Math.min(4,limit))),sample=[];
 for(let i=0;i<n;i++){const j=n===1?0:Math.round(i*(sorted.length-1)/(n-1));if(!sample.includes(sorted[j]))sample.push(sorted[j])}
 for(let i=0;i<Math.min(sorted.length,8);i++)if(!sample.includes(sorted[i]))sample.push(sorted[i]);
 const result=[],cached=await readCache(record.id).catch(()=>[]),byKey=new Map(cached.map(p=>[p.key,p]));
 for(const p of sample){if(!valid()||result.length>=limit)break;
  try{const prior=byKey.get(p.key);const thumb=prior?.driveVersion===p.driveVersion&&prior?.thumb instanceof Blob&&prior.thumb.size?prior.thumb:await remoteThumb({abort:{signal}},p,512*1024);if(thumb?.size&&valid())result.push({key:p.key,name:p.name,driveId:p.driveId,driveVersion:p.driveVersion,ratio:prior?.ratio||p.ratio,thumb,takenAt:p.takenAt})}catch{}
 }
 return result
}
async function dashboardCover(record,signal,orientation=null){
 if(!connected()||!atHome||loading||document.hidden||slowConnection()||record.driveAccount!==account||!validId(record.driveId)||albumHidden(record.id))return null;
 const rows=await request('files',{q:"'"+record.driveId+"' in parents and trashed = false and mimeType contains 'image/'",fields:'files('+catalogFields+')',pageSize:32,orderBy:'modifiedTime desc'},signal);
 const p=(await dashboardPreviews(record,rows.files||[],signal,{limit:1,orientation}))[0]||null;
 if(p&&!signal?.aborted&&record.driveAccount===account&&connected()&&atHome&&!loading&&!albumHidden(record.id))homeCoverGrants.set(p,{owner:account,folder:record.driveId,revision:cacheRevision});
 return p
}
window.BildraumDrive={folderRenameInfo,renameFolder,dashboardCover,dashboardPreviews,authorizeCollaboration,collaborationReady,collaborationRequest,heroScreen,hasPreview,previewSource,paintPreview,canUpgradeGrid,detailPreview,peekCatalog,resolveCatalogPath,explorerCanWarm:()=>navigator.onLine&&!slowConnection(),inspectCatalog,registerCatalog,openCatalog,connectExplorer,warmCatalog,explorerConnected:connected,explorerOwner:()=>connected()?account:null,xmpFiles,rawMetadataPreview:(p,signal)=>!signal?.aborted&&online(ctx)&&allPhotos.includes(p)?displayMedia(ctx,p):null,rawOriginal,rawPreview:(p,signal)=>rawPreview(ctx,p,signal),metadataHeader,filmReady,prepareFilmAuth,authorizeFilm,createFilmFile,publishFilmFile,revokeFilmFile,privateOriginal:p=>{if(!online(ctx)||!allPhotos.includes(p))throw Error('Google Drive bitte erneut verbinden.');return media(ctx,p);},stackPreview,open:openFolder,refresh,leave,observe,stopObserving,prioritizePreviews,original,screen,largePreview,feedScreen,canHomeScreen,homeScreen,updateOffline:()=>updateOffline(ctx),updateAccount,syncSession:()=>connected()?{owner:account,canAppData}:null,syncRequest:request};
})();
