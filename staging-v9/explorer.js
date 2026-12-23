'use strict';
(()=>{
 const C=window.BildraumExplorerCore,drive=window.BildraumDrive;
 const host=$('driveExplorer'),rootButton=$('explorerRoot'),heading=$('explorerTitle'),crumb=$('explorerCrumbs'),list=$('explorerFolders'),photosBox=$('explorerPhotos'),status=$('explorerStatus'),folderFav=$('explorerFavorite'),refresh=$('explorerRefresh');
 const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>';
 const folder='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
 const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
 const backIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
 const rootEntry={id:'root',name:'Meine Ablage'};
 const favKey='bildraum.explorer.favorites.v1';
 let pins=null,path=[rootEntry],current=null,controller=null,request=0,waiting=false,warmTimer=0,warmAbort=null,warmed=new Set(),warmBudget=12*1024*1024,ready=false;
 function button(cls,text,onClick,icon=''){
  const b=document.createElement('button');b.type='button';b.className=cls;
  if(icon)b.innerHTML=icon;
  if(text){const label=document.createElement('span');label.textContent=text;b.append(label)}
  b.onclick=onClick;return b
 }
 function isFavorite(r){return pins===null||C.isFavorite(r,pins)}
 function savePins(){try{localStorage.setItem(favKey,JSON.stringify([...pins]));return true}catch{navNotice('Favorit konnte nicht gespeichert werden.');return false}}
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
  warmed.delete(r.id);
  artworkSignature='';renderRecents();render();
  if(!prior)queueWarm();
 }
 async function toggleFolder(f){
  try{const id=C.folderKey(f.owner,f.id),existing=recentFolders.find(r=>r.id===id);
   if(existing){await toggleRecord(existing);return}
   const r=await drive.registerCatalog(f);await toggleRecord(r)
  }catch(e){setStatus(e.message)}
 }
 function setStatus(s){status.textContent=s;status.hidden=!s}
 function disconnected(){
  ++request;controller?.abort();warmAbort?.abort();current=null;path=[rootEntry];waiting=false;warmed.clear();render();
 }
 function connected(){
  if(!ready)return;
  // Always reuse the verified account, and discard a stale list when it changes.
  if(current&&current.owner===drive.explorerOwner()){render();queueWarm();return}
  current=null;path=[rootEntry];void show(path,{fresh:true});queueWarm()
 }
 function render(){
  if(!ready)return;
  host.hidden=loading;
  const online=drive.explorerConnected();
  const isRoot=path.length===1;
  $('explorerBack').hidden=isRoot;
  rootButton.hidden=isRoot&&online;
  rootButton.textContent=online?'Meine Ablage':'Google Drive verbinden';
  rootButton.setAttribute('aria-label',online?'Zur obersten Drive-Ebene':'Google Drive verbinden');
  refresh.hidden=!online;
  heading.textContent=isRoot?'Google Drive':current?.name||path.at(-1)?.name||'Ordner';
  crumb.replaceChildren();
  if(!isRoot){
   path.forEach((f,i)=>{
    if(i>0){const sep=document.createElement('span');sep.textContent='/';sep.setAttribute('aria-hidden','true');crumb.append(sep)}
    if(i===path.length-1){const name=document.createElement('span');name.textContent=f.name;name.setAttribute('aria-current','location');crumb.append(name)}
    else{crumb.append(button('explorer-crumb',f.name,()=>jump(i)))}
   });
  }
  crumb.hidden=isRoot;
  list.replaceChildren(); photosBox.replaceChildren();
  folderFav.hidden=isRoot||!current||current.virtual||!online||waiting;
  if(!folderFav.hidden){
   const f=current,id=C.folderKey(f.owner,f.id),selected=pins?.has(id)===true;
   folderFav.classList.toggle('is-favorite',selected);
   folderFav.setAttribute('aria-pressed',String(selected));
   folderFav.setAttribute('aria-label',selected?'Aus Favoriten entfernen':'Als Favorit speichern');
   folderFav.title=selected?'Aus Favoriten entfernen':'Als Favorit speichern';
  }
  if(!online){setStatus(navigator.onLine?'Verbinde Google Drive, um alle Ordner zu öffnen.':'Offline · Favoriten mit gespeicherten Vorschauen bleiben verfügbar.');return}
  if(waiting){setStatus('Ordner wird geladen …');return}
  if(!current)return;
  for(const f of current.folders){
   // Re-check privacy at rendering and opening, even for cached catalog data.
   if(albumHidden(C.folderKey(current.owner,f.id)))continue;
   const owner=current.owner,row=document.createElement('div');row.className='explorer-row';
   const open=button('explorer-open',f.name,()=>enter(f),folder);
   open.insertAdjacentHTML('beforeend',arrow);
   const pin=button('explorer-pin','',()=>toggleFolder({...f,owner,length:null}),star);
   const selected=pins?.has(C.folderKey(owner,f.id))===true;
   pin.classList.toggle('is-favorite',selected);
   pin.setAttribute('aria-pressed',String(selected));pin.setAttribute('aria-label',(selected?'Favorit entfernen: ':'Favorisieren: ')+f.name);
   row.append(open);if(!f.virtual)row.append(pin);list.append(row)
  }
  if(current.length){
   const box=document.createElement('div');box.className='explorer-photo-entry';
   const copy=document.createElement('div'),label=document.createElement('strong'),meta=document.createElement('small');label.textContent='Fotos in diesem Ordner';meta.textContent=current.length.toLocaleString('de-DE')+' Bilddatei'+(current.length===1?'':'en');copy.append(label,meta);
   box.append(copy,button('explorer-view-photos','Fotos ansehen',()=>openCurrent(),'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/></svg>'));
   photosBox.append(box)
  }
  setStatus(list.children.length||current.length?'':'Keine Fotos oder weiteren Ordner in diesem Ordner.');
 }
 function abortWarm(){clearTimeout(warmTimer);warmAbort?.abort();warmAbort=null}
 async function show(next,{fresh=false,direct=false}={}){
  if(!ready||!atHome||loading)return;
  abortWarm();controller?.abort();controller=new AbortController();const signal=controller.signal,n=++request;
  path=next;current=null;waiting=true;render();
  if(!drive.explorerConnected()){waiting=false;render();return}
  try{
   const f=await drive.inspectCatalog(path.at(-1),signal,fresh);
   if(n!==request||signal.aborted||!atHome||loading)return;
   current=f;waiting=false;
   // Replace the root alias with the actual name for the heading only.
   if(path.length>1)path=[...path.slice(0,-1),{id:f.id,name:f.name}];
   render();
   if(direct&&f.type==='album'){await openCurrent();return}
   queueWarm();
  }catch(e){if(n!==request||signal.aborted)return;waiting=false;render();setStatus(e.message||'Ordner konnte nicht geöffnet werden.')}
 }
 async function openTarget(f,next){
  if(waiting||loading||!drive.explorerConnected())return;
  const owner=drive.explorerOwner();
  if(albumHidden(C.folderKey(owner,f.id)))return;
  const old=path.slice(),previous=current;abortWarm();controller?.abort();
  controller=new AbortController();const signal=controller.signal,n=++request;
  waiting=true;render();
  try{
   const target=await drive.inspectCatalog(f,signal);
   if(signal.aborted||n!==request||!atHome||loading)return;
   waiting=false;
   // Photo-only folders open directly; browser Back returns to the parent
   // (or Favorites) instead of an unnecessary intermediate folder screen.
   if(target.type==='album'){
    current=previous;render();await drive.openCatalog(target);return
   }
   const resolved=[...next.slice(0,-1),{id:target.id,name:target.name}];
   BildraumHistory.enter('drive-explorer:'+target.id,()=>void show(old),()=>void show(resolved));
   path=resolved;current=target;render();queueWarm();
  }catch(e){if(signal.aborted||n!==request)return;waiting=false;current=previous;render();setStatus(e.message)}
 }
 function enter(f){
  if(!current||albumHidden(C.folderKey(current.owner,f.id)))return;
  void openTarget(f,[...path,{id:f.id,name:f.name}])
 }
 function jump(index){
  if(index<0||index>=path.length-1)return;
  const next=path.slice(0,index+1),target=index===0?'home':'drive-explorer:'+path[index].id;
  if(BildraumHistory.backTo(target,()=>void show(next)))return;
  const old=path.slice();
  BildraumHistory.enter(target,()=>void show(old),()=>void show(next));
  void show(next)
 }
 async function openCurrent(){
  if(waiting||!current||!current.length||albumHidden(C.folderKey(current.owner,current.id)))return;
  abortWarm();try{await drive.openCatalog(current)}catch(e){setStatus(e.message)}
 }
 async function openFavorite(r){
  if(!r.driveId||albumHidden(r.id)||!drive.explorerConnected()||r.driveAccount!==drive.explorerOwner())return openRecent(r);
  void openTarget({id:r.driveId,name:r.name},[rootEntry,{id:r.driveId,name:r.name}])
 }
 function navigateRoot(){
  if(!drive.explorerConnected()){drive.connectExplorer();return}
  if(BildraumHistory.backTo('home',()=>void show([rootEntry])))return;
  void show([rootEntry])
 }
 function resetRoot(){
  ++request;controller?.abort();abortWarm();path=[rootEntry];current=null;waiting=false;render()
 }
 function onHome(){
  if(!ready)return;
  render();
  if(drive.explorerConnected()&&!current&&!waiting)void show(path);
  else queueWarm();
 }
 function queueWarm(){
  clearTimeout(warmTimer);
  if(!ready||!atHome||loading||document.hidden||!drive.explorerConnected()||warmBudget<=0||warmAbort)return;
  warmTimer=setTimeout(async()=>{
   if(!atHome||loading||document.hidden||!drive.explorerConnected())return;
   const owner=drive.explorerOwner(),eligible=recentFolders.filter(r=>r.driveId&&r.driveAccount===owner&&isFavorite(r)&&!albumExcluded(r.id)&&!warmed.has(r.id)).slice(0,6);
   if(!eligible.length)return;
   const ctrl=new AbortController();warmAbort=ctrl;
   try{for(const r of eligible){
    if(ctrl.signal.aborted||warmBudget<=0||!atHome||loading||document.hidden)break;
    warmed.add(r.id);try{const bytes=await drive.warmCatalog(r,ctrl.signal,Math.min(warmBudget,4*1024*1024));warmBudget-=bytes||0;if(ctrl.signal.aborted)warmed.delete(r.id)}catch(e){if(ctrl.signal.aborted)warmed.delete(r.id)}
   }}finally{if(warmAbort===ctrl)warmAbort=null}
  },1600);
 }
 function albumOpening(){abortWarm();controller?.abort();if(waiting){waiting=false;++request}}
 rootButton.onclick=navigateRoot;
 $('explorerBack').innerHTML=backIcon;$('explorerBack').onclick=()=>jump(path.length-2);
 folderFav.innerHTML=star;folderFav.onclick=()=>current&&toggleFolder(current);
 refresh.onclick=()=>void show(path,{fresh:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)abortWarm();else if(atHome)onHome()});
 window.addEventListener('online',()=>{if(atHome)onHome()});window.addEventListener('offline',()=>{abortWarm();render()});
 window.BildraumExplorer={isFavorite,toggleRecord,connected,disconnected,onHome,albumOpening,openFavorite,resetRoot,render};
 void recentReady.then(()=>{initPins();ready=true;artworkSignature='';renderRecents();render();if(drive.explorerConnected())connected()});
})();
