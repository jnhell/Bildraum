'use strict';
(()=>{
 const C=window.BildraumExplorerCore,drive=window.BildraumDrive;
 const host=$('driveExplorer'),rootButton=$('explorerRoot'),heading=$('explorerTitle'),crumb=$('explorerCrumbs'),list=$('explorerFolders'),photosBox=$('explorerPhotos'),status=$('explorerStatus'),folderFav=$('explorerFavorite'),refresh=$('explorerRefresh'),retry=$('explorerRetry');
 const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>';
 const folder='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
 const image='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/></svg>';
 const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
 const renameIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l5-1 12-12-4-4L5 15z"/></svg>';
 const backIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
 const rootEntry={id:'root',name:'Meine Ablage'},favKey='bildraum.explorer.favorites.v1',wide=matchMedia('(min-width:768px)');
 let pins=null,tab='home',path=[rootEntry],current=null,controller=null,request=0,waiting=false,error='',failedTarget=null,ready=false;
 let warmTimer=0,warmAbort=null,warmed=new Set(),warmBudget=12*1024*1024,albumReturn=null,albumCrumbTarget=null,restoreFrame=0;
 let albumPathState=null,albumPathController=null,albumNavPath=null;
 const scrolls=new Map(),routeParents=new Map(),renamed=new Map();
 const renameDialog=$('driveRenameDialog'),renameInput=$('driveRenameInput'),renameSave=$('driveRenameSave'),renameStatus=$('driveRenameStatus'),renameClose=$('driveRenameClose'),renameCancel=$('driveRenameCancel');
 let renameState=null;
 const renameKey=(owner,id)=>C.folderKey(owner,id);
 function namedPath(items){const owner=drive.explorerOwner();return items.map(f=>{const name=renamed.get(renameKey(owner,f.id));return name?{...f,name}:f})}
 function refreshRenameSubmit(){renameSave.disabled=!renameState?.info?.canRename||renameState.busy||!renameInput.value.trim()||renameInput.value.trim()===renameState.info.name;}
 function dismissRename(){if(!renameState?.busy&&renameDialog.open)renameDialog.close()}
 renameClose.onclick=renameCancel.onclick=dismissRename;renameDialog.addEventListener('cancel',e=>{if(renameState?.busy)e.preventDefault()});renameDialog.addEventListener('close',()=>{if(!renameDialog.open)renameState=null});
 renameInput.oninput=refreshRenameSubmit;
 async function openRename(target){
  if(renameState?.busy||renameDialog.open)return;
  if(!drive.explorerConnected()||target?.owner!==drive.explorerOwner()||!navigator.onLine){navNotice('Verbinde zuerst das Google-Konto dieses Ordners.');return}
  const state=renameState={target,info:null,busy:false};renameInput.value=target.name||'';renameInput.disabled=true;renameSave.disabled=true;renameClose.disabled=renameCancel.disabled=false;renameStatus.textContent='Berechtigung wird geprüft …';$('driveRenamePath').textContent='Google Drive';renameDialog.showModal();fitOpenDialogs();
  try{const info=await drive.folderRenameInfo(target);if(renameState!==state||!renameDialog.open)return;state.info=info;renameInput.value=info.name;renameStatus.textContent=info.canRename?'':'Du hast keine Berechtigung, diesen Ordner umzubenennen.';renameInput.disabled=!info.canRename;refreshRenameSubmit();if(info.canRename){renameInput.focus({preventScroll:true});renameInput.select()}
   void drive.resolveCatalogPath({driveId:info.id,driveAccount:info.owner}).then(p=>{if(renameState===state&&renameDialog.open&&p)$('driveRenamePath').textContent='Google Drive · '+p.map(f=>f.name).join(' / ')}).catch(()=>{});
  }catch(e){if(renameState===state)renameStatus.textContent=e.message||'Ordner konnte nicht geprüft werden.';}
 }
 $('driveRenameForm').onsubmit=async e=>{e.preventDefault();const state=renameState;if(!state?.info?.canRename||state.busy||renameSave.disabled)return;const value=renameInput.value.trim();state.busy=true;renameInput.disabled=renameClose.disabled=renameCancel.disabled=true;refreshRenameSubmit();renameStatus.textContent='Ordner wird in Google Drive umbenannt …';
  try{await drive.renameFolder(state.target,state.info.name,value);if(renameState===state){state.busy=false;renameDialog.close();navNotice('Ordner in Google Drive umbenannt.')}}
  catch(err){if(renameState!==state)return;renameStatus.textContent=err.message||'Umbenennung fehlgeschlagen.';state.busy=false;renameClose.disabled=renameCancel.disabled=false;renameInput.disabled=false;refreshRenameSubmit();}
 };
 function folderRenamed(f){
  if(f.owner!==drive.explorerOwner())return;renamed.set(renameKey(f.owner,f.id),f.name);if(renamed.size>200)renamed.delete(renamed.keys().next().value);
  path=namedPath(path);if(albumReturn)albumReturn={...albumReturn,path:namedPath(albumReturn.path)};if(albumCrumbTarget)albumCrumbTarget={...albumCrumbTarget,path:namedPath(albumCrumbTarget.path)};for(const [k,v] of routeParents)routeParents.set(k,{...v,path:namedPath(v.path)});
  if(current?.owner===f.owner){if(current.id===f.id)current={...current,name:f.name};current={...current,folders:current.folders.map(x=>x.id===f.id?{...x,name:f.name}:x).sort((a,b)=>Number(!!a.virtual)-Number(!!b.virtual)||a.name.localeCompare(b.name,'de',{numeric:true,sensitivity:'base'}))};}
  clearAlbumPath();if(atHome&&tab==='drive'&&!loading){render();void show(snapshot(),{fresh:true})}else if(!atHome&&currentFolderId)renderAlbumBreadcrumb();
 }

 function button(cls,text,onClick,icon=''){
  const b=document.createElement('button');b.type='button';b.className=cls;
  if(icon)b.innerHTML=icon;
  if(text){const label=document.createElement('span');label.textContent=text;b.append(label)}
  b.onclick=onClick;return b
 }
 function snapshot(){return {tab,path:path.slice()}}
 function screen(s=snapshot()){return s.tab==='favorites'?'home-favorites':C.routeKey(s.tab,s.path)}
 function scroller(){return $('homeSheetContent')}
 function saveScroll(s=snapshot()){if(atHome)C.remember(scrolls,(wide.matches?'rail:':'phone:')+screen(s),scroller().scrollTop)}
 function restoreScroll(s=snapshot(),fallback=0){
  cancelAnimationFrame(restoreFrame);
  const el=scroller(),key=(wide.matches?'rail:':'phone:')+screen(s);
  restoreFrame=requestAnimationFrame(()=>{if(atHome&&!loading&&screen(s)===screen()){el.scrollTop=scrolls.get(key)??fallback}})
 }
 function syncVisibility(){
  const showDrive=tab==='drive';
  $('empty').classList.toggle('stage-home-collections-view',tab==='home');
  $('empty').classList.toggle('stage-drive-view',showDrive&&!loading);
  $('homeLibraryHeader').hidden=loading;
  $('homeLibraryNav').hidden=loading;
  $('entryActions').hidden=loading;
  const searching=BildraumAlbumTags.active();
  $('homeListTitle').textContent=searching?'Suchergebnisse':'Favoriten';
  $('recentSection').hidden=loading||(!searching&&tab!=='favorites');
  const collections=$('brHomeCollections');collections.hidden=loading||searching||tab!=='home';
  window.BildraumHomeCollections?.queue();
  $('firstUseHint').hidden=loading||tab!=='favorites'||searching||recentFolders.some(r=>!albumHidden(r.id)&&isFavorite(r));
  host.hidden=loading||!showDrive||searching;
  $('albumSearch').hidden=loading;
  for(const [id,value] of [['homeDiscoverTab','home'],['homeFavoritesTab','favorites'],['homeDriveTab','drive']]){const b=$(id);if(tab===value)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  const watch=document.getElementById('homeWatchFolder');if(watch)watch.hidden=!showDrive||!drive.explorerConnected()||!current||current.virtual;

 }
 function isFavorite(r){return pins===null||C.isFavorite(r,pins)}
 function savePins(){try{localStorage.setItem(favKey,JSON.stringify([...pins]));return true}catch{navNotice('Favorit konnte nicht gespeichert werden.');return false}}
 function adoptCloudFavorites(records){
  if(!pins)return;
  const previous=new Set(pins);
  for(const r of records)if(r?.driveId&&!albumHidden(r.id))pins.add(r.id);
  if(!savePins())pins=previous;
  artworkSignature='';
 }
 function initPins(){
  let existing=null;try{existing=JSON.parse(localStorage.getItem(favKey))}catch{}
  pins=C.initialFavorites(recentFolders,existing);
  if(!Array.isArray(existing))savePins();
 }
 async function toggleRecord(r){
  if(!r?.driveId||albumHidden(r.id))return;
  if(!pins)pins=new Set();
  const prior=pins.has(r.id);if(prior)pins.delete(r.id);else pins.add(r.id);
  if(!savePins()){if(prior)pins.add(r.id);else pins.delete(r.id);return}
  warmed.delete(r.id);artworkSignature='';renderRecents();render();
  navNotice(prior?'Aus Favoriten entfernt':'Zu Favoriten hinzugefügt');
  if(!prior)queueWarm();
 }
 async function toggleFolder(f){
  try{const id=C.folderKey(f.owner,f.id),existing=recentFolders.find(r=>r.id===id);
   if(existing){await toggleRecord(existing);return}
   const r=await drive.registerCatalog(f);await toggleRecord(r)
  }catch(e){error=e.message;render()}
 }
 function setStatus(s){status.textContent=s;status.hidden=!s}
 function abortWarm(){clearTimeout(warmTimer);warmAbort?.abort();warmAbort=null}
 function abortRequest(){++request;controller?.abort();controller=null;waiting=false;failedTarget=null}
 function disconnected(){renamed.clear();clearAlbumPath();abortRequest();abortWarm();current=null;error='';warmed.clear();render()}
 function connected(){if(!ready)return;error='';if(tab==='drive')void show(snapshot(),{fresh:true});else{render();queueWarm()}}
 function animate(direction){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  host.getAnimations?.().forEach(a=>a.cancel());
  host.animate?.([{opacity:0,transform:'translateX('+direction*14+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:210,easing:'cubic-bezier(.2,.7,.2,1)'})
 }
 function render(){
  if(!ready)return;syncVisibility();
  if(tab!=='drive'||loading)return;
  const online=drive.explorerConnected(),isRoot=path.length===1;
  $('explorerBack').hidden=isRoot;
  heading.textContent=isRoot?'Meine Ablage':path.at(-1)?.name||'Ordner';
  rootButton.hidden=online;rootButton.textContent='Google Drive verbinden';
  refresh.hidden=!online;refresh.disabled=waiting;refresh.classList.toggle('is-loading',waiting);
  crumb.replaceChildren();
  if(!isRoot){path.forEach((f,i)=>{
    if(i>0){const sep=document.createElement('span');sep.textContent='/';sep.setAttribute('aria-hidden','true');crumb.append(sep)}
    if(i===path.length-1){const name=document.createElement('span');name.textContent=f.name;name.setAttribute('aria-current','location');crumb.append(name)}
    else crumb.append(button('explorer-crumb',f.name,()=>jump(i)));
  })}
  crumb.hidden=isRoot;list.replaceChildren();photosBox.replaceChildren();
  host.setAttribute('aria-busy',String(waiting));retry.hidden=!error||!online;
  folderFav.hidden=isRoot||!current||current.virtual||!online;folderFav.disabled=waiting;folderRename.hidden=isRoot||!current||current.virtual||!online;folderRename.disabled=waiting||!navigator.onLine;
  if(!folderFav.hidden){
   const f=current,selected=pins?.has(C.folderKey(f.owner,f.id))===true;
   folderFav.classList.toggle('is-favorite',selected);folderFav.setAttribute('aria-pressed',String(selected));
   folderFav.setAttribute('aria-label',selected?'Aus Favoriten entfernen':'Als Favorit speichern');folderFav.title=folderFav.getAttribute('aria-label');
  }
  if(!online){setStatus(navigator.onLine?'Verbinde Google Drive, um alle Ordner zu öffnen.':'Du bist offline. Gespeicherte Alben findest du in deinen Favoriten.');return}
  if(!current){
   if(waiting){setStatus('Ordner wird geladen …');for(let i=0;i<5;i++){const skeleton=document.createElement('div');skeleton.className='explorer-skeleton';skeleton.setAttribute('aria-hidden','true');skeleton.innerHTML='<i></i><b></b>';list.append(skeleton)}}
   else setStatus(error||'');
   return
  }
  if(current.length){
   const box=document.createElement('button');box.type='button';box.className='explorer-photo-entry';
   box.innerHTML=image+'<span><strong>Fotos in diesem Ordner</strong><small></small></span>'+arrow;
   box.querySelector('small').textContent=current.length.toLocaleString('de-DE')+' Bilddatei'+(current.length===1?'':'en');
   box.onclick=()=>openCurrent();photosBox.append(box);
  }
  for(const f of current.folders){
   if(albumHidden(C.folderKey(current.owner,f.id)))continue;
   const owner=current.owner,row=document.createElement('div');row.className='explorer-row';
   const open=button('explorer-open',f.name,()=>enter(f),folder);
   if(f.virtual)row.classList.add('explorer-shared');
   open.insertAdjacentHTML('beforeend',arrow);
   const pin=button('explorer-pin','',()=>toggleFolder({...f,owner,length:null}),star);
   const selected=pins?.has(C.folderKey(owner,f.id))===true;
   pin.classList.toggle('is-favorite',selected);pin.setAttribute('aria-pressed',String(selected));pin.setAttribute('aria-label',(selected?'Favorit entfernen: ':'Favorisieren: ')+f.name);
   row.append(open);if(!f.virtual){const rename=button('explorer-pin explorer-rename','',()=>openRename({...f,owner}),renameIcon);rename.title='In Google Drive umbenennen';rename.setAttribute('aria-label','In Google Drive umbenennen: '+f.name);rename.disabled=waiting||!navigator.onLine;row.append(pin,rename)}list.append(row);
  }
  setStatus(error||(waiting?'Ordner wird aktualisiert …':list.children.length||current.length?'':'Keine Fotos oder weiteren Ordner in diesem Ordner.'));
 }
 async function show(next,{fresh=false}={}){
  if(!ready||!atHome||loading)return;
  const old=screen(),direction=next.path.length>=path.length?1:-1;
  if(old!==screen(next))saveScroll();
  abortRequest();abortWarm();tab=next.tab;path=namedPath(next.path);error='';
  if(tab!=='drive'){current=null;renderRecents();render();if(old!==screen()&&!matchMedia('(prefers-reduced-motion: reduce)').matches){$('recentSection').getAnimations?.().forEach(a=>a.cancel());$('recentSection').animate?.([{opacity:0,transform:'translateX(-8px)'},{opacity:1,transform:'translateX(0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)'});}restoreScroll(next);queueWarm();return}
  const target=path.at(-1),cached=drive.peekCatalog(target);
  current=cached?.value||null;
  if(!drive.explorerConnected()){render();restoreScroll(next);return}
  if(cached&&!fresh&&cached.fresh){render();if(old!==screen())animate(direction);restoreScroll(next);queueWarm();return}
  if(!navigator.onLine){error='Offline · zuletzt geladener Stand';render();restoreScroll(next);return}
  controller=new AbortController();const signal=controller.signal,n=++request;
  waiting=true;render();if(old!==screen())animate(direction);if(current)restoreScroll(next);
  try{
   const f=await drive.inspectCatalog(target,signal,true);
   if(n!==request||signal.aborted||!atHome||loading)return;
   if(current)saveScroll(next);current=f;waiting=false;render();restoreScroll(next);queueWarm()
  }catch(e){if(n!==request||signal.aborted)return;waiting=false;error=e.message||'Ordner konnte nicht geöffnet werden.';render();restoreScroll(next)}
 }
 function push(next){
  const old=snapshot();saveScroll(old);C.remember(routeParents,screen(next),old);
  BildraumHistory.enter(screen(next),()=>void show(old),()=>void show(next));
  void show(next)
 }
 function chooseDrive(){BildraumAlbumTags.clear();if(tab==='drive'||loading||!atHome)return;push({tab:'drive',path:[rootEntry]})}
 function chooseHome(){
  BildraumAlbumTags.clear();if(tab==='home'||loading||!atHome)return;
  saveScroll();const next={tab:'home',path:[rootEntry]};
  if(BildraumHistory.backTo('home',()=>void show(next)))return;
  void show(next)
 }
 function chooseFavorites(){
  BildraumAlbumTags.clear();if(tab==='favorites'||loading||!atHome)return;
  const next={tab:'favorites',path:[rootEntry]};
  if(BildraumHistory.backTo(screen(next),()=>void show(next)))return;
  push(next)
 }
 async function openTarget(f,next){
  if(loading||!drive.explorerConnected()||waiting&&!current)return;
  const owner=drive.explorerOwner();
  if(albumHidden(C.folderKey(owner,f.id)))return;
  const old=snapshot();saveScroll(old);abortRequest();abortWarm();
  controller=new AbortController();const signal=controller.signal,n=++request;
  waiting=true;error='';render();
  try{
   const target=await drive.inspectCatalog(f,signal);
   if(signal.aborted||n!==request||!atHome||loading)return;
   waiting=false;render();
   if(target.type==='album'){await drive.openCatalog(target);return}
   const resolved={tab:'drive',path:namedPath([...next.slice(0,-1),{id:target.id,name:target.name}])};
   // A favorite branch is one history step from Favorites, not an implicit parent.
   C.remember(routeParents,screen(resolved),old);BildraumHistory.enter(screen(resolved),()=>void show(old),()=>void show(resolved));
   tab='drive';path=resolved.path;current=target;render();animate(1);restoreScroll(resolved);queueWarm();
  }catch(e){if(signal.aborted||n!==request)return;waiting=false;error=e.message||'Ordner konnte nicht geöffnet werden.';failedTarget={f,next};render();if(tab!=='drive')navNotice(error)}
 }
 function enter(f){if(!current||albumHidden(C.folderKey(current.owner,f.id)))return;void openTarget(f,[...path,{id:f.id,name:f.name}])}
 function jump(index){
  if(index<0||index>=path.length-1)return;
  saveScroll();
  const next={tab:'drive',path:path.slice(0,index+1)};
  if(BildraumHistory.backTo(screen(next),()=>void show(next)))return;
  push(next)
 }
 async function openCurrent(){if(!current||!current.length||albumHidden(C.folderKey(current.owner,current.id)))return;saveScroll();abortWarm();abortRequest();try{await drive.openCatalog(current)}catch(e){error=e.message;render()}}
 async function openFavorite(r){
  if(waiting||loading)return;
  if(!r.driveId||albumHidden(r.id)||!drive.explorerConnected()||r.driveAccount!==drive.explorerOwner()||!navigator.onLine)return openRecent(r);
  // Known photo albums open from local previews immediately; a folder-only favorite
  // is still browsable via the Drive explorer.
  if(r.count>0)return openRecent(r);
  void openTarget({id:r.driveId,name:r.name},[rootEntry,{id:r.driveId,name:r.name}])
 }
 // Open a pinned Drive folder as a browsable catalog, even when it also contains photos.
 function openFavoriteFolder(r){
  if(loading||!atHome||!r?.driveId||albumHidden(r.id))return;
  if(!drive.explorerConnected()||r.driveAccount!==drive.explorerOwner()){navNotice('Verbinde das Google-Konto dieses Ordners, um seine Unterordner zu öffnen.');return}
  push({tab:'drive',path:[rootEntry,{id:r.driveId,name:r.name}]});
 }
 function resetRoot(){
  window.BildraumHomeSheet?.reset();
  abortRequest();abortWarm();tab='home';path=[rootEntry];current=null;error='';albumReturn=null;albumCrumbTarget=null;clearAlbumPath();
  render();restoreScroll()
 }
 function beforeAlbum(){if(!albumReturn){saveScroll();albumReturn=snapshot()}abortWarm();abortRequest()}
 function clearAlbumPath(){albumPathController?.abort();albumPathController=null;albumPathState=null;albumNavPath=null}
 function ensureAlbumPath(record){
  if(albumPathState?.id===record.id)return;
  clearAlbumPath();const state=albumPathState={id:record.id,path:null,pending:false};
  if(!drive.explorerConnected()||drive.explorerOwner()!==record.driveAccount||!navigator.onLine)return;
  const ctrl=albumPathController=new AbortController();state.pending=true;
  void drive.resolveCatalogPath(record,ctrl.signal).then(result=>{
   if(albumPathState===state&&!ctrl.signal.aborted)state.path=result;
  }).catch(()=>{}).finally(()=>{
   if(albumPathState!==state||ctrl.signal.aborted)return;
   state.pending=false;if(!atHome&&currentFolderId===record.id)renderAlbumBreadcrumb();
  });
 }
 function albumCrumbs(record){
  if(!record?.driveId||albumHidden(record.id)){albumNavPath=null;return [{label:'Favoriten',key:'favorites',index:-1}]}
  ensureAlbumPath(record);
  const origin=albumReturn||snapshot();
  const fallback=origin.tab==='drive'&&origin.path.some(f=>f.id===record.driveId)?origin.path.slice(0,origin.path.findIndex(f=>f.id===record.driveId)+1):[rootEntry,{id:record.driveId,name:record.name}];
  albumNavPath=albumPathState?.path||fallback;
  return albumNavPath.map((f,i)=>({label:i===0?'Google Drive':f.name,key:f.id,index:i}));
 }
 function albumPathPending(){return !!albumPathState?.pending}
 function albumPathIncomplete(){return !!albumPathState&&!albumPathState.path}
 function openAlbumCrumb(index){
  if(atHome||loading)return;
  if(Number.isInteger(index)&&index>=0&&albumNavPath&&index<albumNavPath.length){
   albumCrumbTarget={tab:'drive',path:albumNavPath.slice(0,index+1)};
  }else if(index===-1)albumCrumbTarget={tab:'favorites',path:[rootEntry]};
  else return;
  goHome();
 }
 function onHome(){
  if(!ready)return;
  const next=albumReturn||snapshot(),destination=albumCrumbTarget;albumReturn=null;albumCrumbTarget=null;clearAlbumPath();
  if(destination&&screen(destination)!==screen(next)){
   // First return through the album history step, then jump to a real ancestor.
   if(BildraumHistory.backTo(screen(destination),()=>void show(destination)))return;
   // A favorite branch may have been entered directly, with no ancestor step.
   tab=next.tab;path=next.path.slice();push(destination);return;
  }
  void show(next)
 }
 function queueWarm(){
  clearTimeout(warmTimer);
  if(!ready||!atHome||loading||waiting||document.hidden||!drive.explorerConnected()||!navigator.onLine||warmBudget<=0||warmed.size>=18||warmAbort||!drive.explorerCanWarm()||window.BildraumSync?.busy())return;
  warmTimer=setTimeout(async()=>{
   if(!atHome||loading||waiting||document.hidden||!drive.explorerConnected()||!drive.explorerCanWarm()||window.BildraumSync?.busy())return;
   const owner=drive.explorerOwner(),eligible=recentFolders.filter(r=>r.driveId&&r.driveAccount===owner&&isFavorite(r)&&!albumExcluded(r.id)&&!warmed.has(r.id)).slice(0,Math.min(6,18-warmed.size));
   if(!eligible.length)return;
   const ctrl=new AbortController();warmAbort=ctrl;
   try{for(const r of eligible){
    if(ctrl.signal.aborted||warmBudget<=0||!atHome||loading||waiting||document.hidden)break;
    warmed.add(r.id);try{const bytes=await drive.warmCatalog(r,ctrl.signal,Math.min(warmBudget,4*1024*1024));warmBudget-=bytes||0;if(ctrl.signal.aborted)warmed.delete(r.id)}catch(e){if(ctrl.signal.aborted)warmed.delete(r.id)}
   }}finally{if(warmAbort===ctrl){warmAbort=null;queueWarm()}}
  },1800);
 }
 function albumOpening(){abortWarm();abortRequest()}
 rootButton.onclick=()=>drive.connectExplorer();
 const searchToggle=$('homeSearchToggle');
 function closeSearch(){document.body.classList.remove('br-home-search-open');searchToggle.setAttribute('aria-expanded','false');BildraumAlbumTags.clear();window.BildraumHomeCollections?.queue()}
 function toggleSearch(){const open=!document.body.classList.contains('br-home-search-open');if(!open){closeSearch();return}document.body.classList.add('br-home-search-open');searchToggle.setAttribute('aria-expanded','true');window.BildraumHomeCollections?.queue();scroller().scrollTop=0;$('albumSearchInput').focus({preventScroll:true})}
 searchToggle.onclick=toggleSearch;
 $('homeDiscoverTab').onclick=()=>{closeSearch();chooseHome()};$('homeFavoritesTab').onclick=()=>{closeSearch();chooseFavorites()};$('homeDriveTab').onclick=()=>{closeSearch();chooseDrive()};
 $('explorerBack').innerHTML=backIcon;$('explorerBack').onclick=()=>{saveScroll();const parent=routeParents.get(screen());if(parent&&BildraumHistory.close(screen(),()=>void show(parent)))return;jump(path.length-2)};
 folderFav.innerHTML=star;folderFav.onclick=()=>current&&toggleFolder(current);
 const folderRename=button('explorer-icon','',()=>current&&openRename(current),renameIcon);folderRename.hidden=true;folderRename.title='Ordner in Google Drive umbenennen';folderRename.setAttribute('aria-label',folderRename.title);folderFav.after(folderRename);
 refresh.onclick=()=>{saveScroll();void show(snapshot(),{fresh:true})};
 retry.onclick=()=>{if(failedTarget){const {f,next}=failedTarget;void openTarget(f,next)}else{saveScroll();void show(snapshot(),{fresh:true})}};
 $('homeVersion').addEventListener('click',()=>{if(hiddenExpanded&&tab!=='favorites'){const wasHidden=hiddenExpanded;chooseFavorites();if(wasHidden)renderRecents()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)abortWarm();else if(atHome)queueWarm()});
 window.addEventListener('online',()=>{if(atHome&&!loading){if(tab==='drive')void show(snapshot(),{fresh:true});else queueWarm()}});
 navigator.connection?.addEventListener?.('change',()=>{if(!drive.explorerCanWarm())abortWarm();else queueWarm()});
 window.addEventListener('offline',()=>{abortWarm();abortRequest();error='Offline · zuletzt geladener Stand';render()});
 const watch=document.createElement('button');watch.type='button';watch.id='homeWatchFolder';watch.className='explorer-icon';watch.hidden=true;watch.title='Neue Unterordner auf Startseite zeigen';watch.setAttribute('aria-label',watch.title);watch.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5h6l2 2h10v13H3zM12 10v7m-3-3.5h6"/></svg>';refresh.after(watch);watch.onclick=()=>{if(current&&!current.virtual)window.BildraumHomeCollections?.watchParent({id:current.id,name:current.name,owner:current.owner});};
 window.BildraumExplorer={openRename,folderRenamed,view:()=>tab,chooseHome,chooseDrive,chooseFavorites,adoptCloudFavorites,isFavorite,toggleRecord,connected,disconnected,onHome,albumOpening,beforeAlbum,openFavorite,openFavoriteFolder,resetRoot,render,syncVisibility,albumCrumbs,albumPathPending,albumPathIncomplete,openAlbumCrumb,isDriveView:()=>tab==='drive',returnScreen:()=>albumReturn?screen(albumReturn):screen()};
 void recentReady.then(()=>{initPins();ready=true;artworkSignature='';renderRecents();render();if(drive.explorerConnected())connected()});
})();
