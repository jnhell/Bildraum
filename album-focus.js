'use strict';
(()=>{
 const core=window.BildraumFocusCore,section=$('albumFocusSection'),dialog=$('focusDialog');
 const focusPoint=(photo,folder=currentFolderId)=>{
  const record=folderTags[metadataFolder(folder)],key=typeof photo==='string'?photo:photo?.key;
  return record?.focusPoints?.[record?.identity?.aliases?.[key]||key]||record?.focusPoints?.[key]||null;
 };
 function apply(el,photo,folder=currentFolderId){
  if(!el)return;
  if(photo&&folder){el.dataset.focusPhoto=typeof photo==='string'?photo:photo.key;el.dataset.focusFolder=folder;}
  else{delete el.dataset.focusPhoto;delete el.dataset.focusFolder;}
  core.set(el,photo&&folder?focusPoint(photo,folder):null);
 }
 const remaining=()=>core.unmarked(allPhotos,p=>metadataKey(p),p=>focusPoint(p));
 function totals(){
  const unique=new Map(allPhotos.map(p=>[metadataKey(p),p])),today=new Date().toDateString();
  let marked=0,now=0;
  for(const p of unique.values()){const value=focusPoint(p);if(!core.valid(value))continue;marked++;if(new Date(value.at).toDateString()===today)now++}
  return {total:unique.size,marked,today:now}
 }
 function refresh(){for(const el of document.querySelectorAll('[data-focus-photo]'))core.set(el,focusPoint(el.dataset.focusPhoto,el.dataset.focusFolder));render()}
 async function storePoint(photo,value){
  if(!photo||!currentFolderId||Metadata.blocked()||value&&!core.valid(value))return false;
  const key=metadataKey(photo),record=tagRecord(true);record.focusPoints ||= Object.create(null);
  if(value)record.focusPoints[key]={x:value.x,y:value.y,at:Date.now()};else delete record.focusPoints[key];
  if(key!==photo.key)delete record.focusPoints[photo.key];
  saveTags(false);const ok=await tagQueue;refresh();return ok
 }
 // Both surfaces edit the exact same normalized full image coordinates.
 function surface({area,img,marker,status,save},onChange){
  let point=null,ready=false,serial=0;
  function paint(){
   marker.hidden=!ready||!point;if(point){marker.style.left=point.x*100+'%';marker.style.top=point.y*100+'%'}
   area.setAttribute('aria-label',point?'Bildfokus: '+Math.round(point.x*100)+' Prozent horizontal, '+Math.round(point.y*100)+' Prozent vertikal. Mit Pfeiltasten verschieben.':'Bildfokus durch Tippen oder Pfeiltasten setzen');
   save.disabled=!ready||!point;onChange?.();
  }
  function set(value){point=value;paint()}
  area.onclick=e=>{if(ready&&!save.dataset.busy){set(core.fromRect(e.clientX,e.clientY,img.getBoundingClientRect()))}};
  area.ondblclick=e=>{if(ready&&!save.dataset.busy){e.preventDefault();set({x:.5,y:.5})}};
  area.onkeydown=e=>{
   if(!ready||save.dataset.busy||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
   e.preventDefault();e.stopPropagation();const p=point||{x:.5,y:.5},step=e.shiftKey?.05:.01;
   set({x:Math.min(1,Math.max(0,p.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0))),y:Math.min(1,Math.max(0,p.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)))})
  };
  async function load(photo,valid){
   const token=++serial;ready=false;point=null;img.hidden=true;img.removeAttribute('src');status.textContent='Foto wird geladen …';paint();
   try{
    let src=photo.url;if(!src||photo.driveId&&!photo.thumb)src=await resolveScreen(photo);
    if(token!==serial||!valid())return;if(!src)throw Error();
    img.src=src;await img.decode();
    if(token!==serial||!valid())return;
    img.hidden=false;ready=true;const old=focusPoint(photo);point=core.valid(old)?{x:old.x,y:old.y}:null;status.textContent='Tippe auf das Hauptmotiv.';paint()
   }catch{if(token===serial&&valid()){status.textContent='Foto konnte nicht geladen werden.';paint()}}
  }
  function clear(){serial++;ready=false;point=null;img.hidden=true;img.removeAttribute('src');paint()}
  return {load,clear,set,point:()=>point,ready:()=>ready,paint}
 }
 const inlineSave=$('focusInlineSave'),inlineStatus=$('focusInlineStatus');
 let game=null;
 const visible=()=>albumLanding&&!atHome&&!loading&&!active&&!!currentFolderId&&albumSectionEnabled(section.id);
 const gameCurrent=g=>g===game&&g.folder===currentFolderId&&g.epoch===selectionEpoch;
 const inline=surface({area:$('focusInlineArea'),img:$('focusInlinePhoto'),marker:$('focusInlineMarker'),status:inlineStatus,save:inlineSave},()=>{if(inlineSave.dataset.busy)inlineSave.disabled=true});
 function draw(){
  const items=core.round(remaining());if(!items.length)return;
  game={folder:currentFolderId,epoch:selectionEpoch,items,index:0,marked:0,done:false,busy:false};paintGame()
 }
 function paintGame(){
  const g=game;if(!g||!gameCurrent(g))return;
  $('focusInlinePlay').hidden=g.done;$('focusInlineDone').hidden=!g.done;
  if(g.done)return;
  const photo=g.items[g.index];
  $('focusInlinePosition').textContent=(g.index+1)+' / '+g.items.length;
  $('focusInlineProgress').max=g.items.length;$('focusInlineProgress').value=g.index;
  $('focusInlineSkip').disabled=false;
  void inline.load(photo,()=>gameCurrent(g)&&g.items[g.index]===photo)
 }
 function render(){
  if(!visible()){
   section.hidden=true;
   if(game?.done||game&&!gameCurrent(game)){game=null;inline.clear()}
   return
  }
  const t=totals();
  if(game&&!gameCurrent(game)){game=null;inline.clear()}
  section.hidden=t.total===0||t.marked===t.total&&!game?.done&&!game?.busy;
  $('focusWidgetCount').textContent=t.marked.toLocaleString('de-DE')+' von '+t.total.toLocaleString('de-DE')+' Fotos mit Bildfokus';
  $('focusWidgetProgress').max=Math.max(1,t.total);$('focusWidgetProgress').value=t.marked;
  if(!section.hidden&&!game&&t.marked<t.total)draw();
  else if(!section.hidden&&game&&!game.done&&!game.busy&&core.valid(focusPoint(game.items[game.index])))next();
 }
 function next(){
  const g=game;if(!g||!gameCurrent(g)||g.busy||g.done)return;
  do{g.index++}while(g.index<g.items.length&&core.valid(focusPoint(g.items[g.index])));
  if(g.index<g.items.length){paintGame();return}
  g.done=true;paintGame();const t=totals();
  $('focusInlineDoneTitle').textContent=g.marked?'Ein neuer Blick auf deine Bilder.':'Runde beendet';
  $('focusInlineDoneCopy').textContent=g.marked+' '+(g.marked===1?'Bild hat':'Bilder haben')+' jetzt einen Bildfokus.';
  $('focusInlineDoneCount').textContent=t.marked+' von '+t.total+' Fotos mit Bildfokus';
  $('focusInlineDoneProgress').max=Math.max(1,t.total);$('focusInlineDoneProgress').value=t.marked;
  $('focusInlineDoneToday').textContent='Heute haben '+t.today+' deiner Fotos einen Fokuspunkt erhalten oder angepasst.';
  $('focusInlineAgain').hidden=!remaining().length;
  if(g.marked)celebrateAlbumRound($('focusInlineDone'));
  render()
 }
 inlineSave.onclick=async()=>{
  const g=game,p=inline.point();if(!g||!visible()||!gameCurrent(g)||g.busy||!inline.ready()||!p)return;
  g.busy=true;inlineSave.dataset.busy='1';inlineSave.disabled=true;$('focusInlineSkip').disabled=true;
  const ok=await storePoint(g.items[g.index],p);delete inlineSave.dataset.busy;
  if(!gameCurrent(g)){inline.paint();return;}g.busy=false;
  if(!ok){inlineStatus.textContent='Noch nicht gespeichert. Bitte erneut versuchen.';inline.paint();$('focusInlineSkip').disabled=false;return}
  g.marked++;next()
 };
 $('focusInlineSkip').onclick=next;$('focusInlineAgain').onclick=draw;
 // Standalone long-press action stays available.
 const modalSave=$('focusSave'),modalStatus=$('focusStatus');let edit=null,editBusy=false;
 const modal=surface({area:$('focusArea'),img:$('focusPhoto'),marker:$('focusMarker'),status:modalStatus,save:modalSave},()=>{if(editBusy)modalSave.disabled=true});
 function hide(){edit=null;modal.clear();if(dialog.open)dialog.close();render()}
 function close(){if(editBusy)return;if(BildraumHistory.close('image-focus',hide))return;hide()}
 function open(photo){
  if(!photo||!currentFolderId||Metadata.blocked())return;
  edit={photo,folder:currentFolderId,epoch:selectionEpoch};const e=edit;
  if(!dialog.open){dialog.showModal();BildraumHistory.enter('image-focus',hide)}
  $('focusRemove').hidden=!focusPoint(photo);void modal.load(photo,()=>edit===e&&e.epoch===selectionEpoch&&dialog.open)
 }
 async function commitModal(value){
  const e=edit;if(!e||editBusy||e.epoch!==selectionEpoch)return;
  editBusy=true;modalSave.dataset.busy='1';modalSave.disabled=true;$('focusRemove').disabled=true;
  const ok=await storePoint(e.photo,value);
  editBusy=false;delete modalSave.dataset.busy;$('focusRemove').disabled=false;
  if(edit!==e)return;
  if(ok){close();navNotice(value?'Bildfokus gespeichert':'Bildfokus entfernt')}else{modalStatus.textContent='Noch nicht gespeichert. Bitte erneut versuchen.';modal.paint()}
 }
 modalSave.onclick=()=>{if(modal.ready()&&modal.point())void commitModal(modal.point())};
 $('focusRemove').onclick=()=>void commitModal(null);$('focusCenter').onclick=()=>{if(modal.ready()&&!editBusy)modal.set({x:.5,y:.5})};
 $('focusClose').onclick=close;dialog.addEventListener('keydown',e=>e.stopPropagation());dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 // Einordnen: explicit focus tool, tap only on full photo, confirmation saves.
 let work=null;
 const toggle=$('workFocusToggle'),workTools=$('workFocusTools'),workMarker=$('workFocusMarker'),workSave=$('workFocusSave'),workRemove=$('workFocusRemove'),workStatus=$('workFocusStatus');
 function positionWork(){
  if(!work||!tagMode||!active||!work.point||photos[index]!==work.photo){workMarker.hidden=true;return}
  const r=large.getBoundingClientRect(),v=viewer.getBoundingClientRect();
  if(!r.width||!r.height){workMarker.hidden=true;return}
  workMarker.style.left=(r.left-v.left+work.point.x*r.width)+'px';workMarker.style.top=(r.top-v.top+work.point.y*r.height)+'px';workMarker.hidden=false
 }
 function updateWork(){
  const p=photos[index];toggle.disabled=!p||Metadata.blocked();toggle.classList.toggle('has-focus',!!focusPoint(p));
  if(work&&work.photo!==p)stopWork();
  toggle.setAttribute('aria-pressed',String(!!work));workTools.hidden=!work;
  if(work){workSave.disabled=!work.point||work.busy;workRemove.hidden=!focusPoint(p);workRemove.disabled=work.busy;positionWork()}
 }
 function stopWork(){work=null;workTools.hidden=true;workMarker.hidden=true;toggle.setAttribute('aria-pressed','false')}
 toggle.onclick=()=>{
  if(work){stopWork();queueTagWorkFit();return}
  const p=photos[index];if(!p||!tagMode||settling)return;
  const point=focusPoint(p);work={photo:p,point:core.valid(point)?{x:point.x,y:point.y}:null,busy:false,epoch:selectionEpoch};
  resetZoom();applyZoom();workStatus.textContent='Tippe auf das Hauptmotiv.';updateWork();queueTagWorkFit()
 };
 function tapWork(x,y){
  if(!work||work.busy||work.photo!==photos[index]||settling)return;
  const r=large.getBoundingClientRect();if(x<r.left||x>r.right||y<r.top||y>r.bottom)return;
  work.point=core.fromRect(x,y,r);updateWork()
 }
 async function commitWork(value){
  const w=work;if(!w||w.busy||w.epoch!==selectionEpoch||photos[index]!==w.photo)return;
  w.busy=true;updateWork();const ok=await storePoint(w.photo,value);if(work!==w)return;
  w.busy=false;if(ok){stopWork();queueTagWorkFit();navNotice(value?'Bildfokus gespeichert':'Bildfokus entfernt')}else{workStatus.textContent='Noch nicht gespeichert.';updateWork()}
 }
 workSave.onclick=()=>{if(work?.point)void commitWork(work.point)};workRemove.onclick=()=>void commitWork(null);
 window.BildraumFocus={apply,pointFor:focusPoint,refresh,render,edit:open,updateWork,stopWork,tapWork,positionWork};
 void tagsReady.then(()=>{if(atHome)paintHomeArtwork();else refresh()});render();
})();
