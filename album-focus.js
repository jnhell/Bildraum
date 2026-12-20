'use strict';
(()=>{
 const core=window.BildraumFocusCore,section=$('albumFocusSection'),dialog=$('focusDialog');
 const focusPoint=(photo,folder=currentFolderId)=>{
  const record=folderTags[metadataFolder(folder)],key=typeof photo==='string'?photo:photo?.key;
  return record?.focusPoints?.[record?.identity?.aliases?.[key]||key]||record?.focusPoints?.[key]||null;
 };
 const modeKey='bildraum.focus.mode.v1',modes=['off','suggest','auto'],suggestions=new Map(),watched=new WeakSet();
 const mode=()=>{try{const m=localStorage.getItem(modeKey);return modes.includes(m)?m:'suggest'}catch{return 'suggest'}};
 const cacheKey=(photo,folder)=>JSON.stringify([folder,typeof photo==='string'?photo:photo?.key]);
 async function suggest(img,photo,folder=currentFolderId,remote=false){
  if(mode()==='off'||!img?.naturalWidth)return null;
  const source=img.currentSrc||img.src,metadata=window.BildraumPhotoMetadata;
  const item=typeof photo==='string'?(folder===currentFolderId?allPhotos.find(p=>p.key===photo):null):photo;
  if(item&&metadata){
   const remembered=metadata.cached(item);const data=metadata.validPoint(remembered?.cameraPoint)?remembered:await metadata.forPhoto(item,{remote});
   if(metadata.validPoint(data.cameraPoint))return data.cameraPoint;
  }
  if(mode()==='off'||(img.currentSrc||img.src)!==source||!img.naturalWidth)return null;
  const key=cacheKey(photo,folder);if(suggestions.has(key))return suggestions.get(key);
  const result=Promise.resolve(window.BildraumFocusSaliency?.suggest(img)).catch(()=>null);
  suggestions.set(key,result);if(suggestions.size>512)suggestions.delete(suggestions.keys().next().value);
  result.then(p=>{if(!p&&suggestions.get(key)===result)suggestions.delete(key)});
  return result
 }
 function paintPreview(el){
  const {focusPhoto:photo,focusFolder:folder}=el.dataset;if(!photo||!folder)return;
  const manual=focusPoint(photo,folder);core.set(el,manual);
  if(manual||mode()!=='auto'||!el.complete||!el.naturalWidth||getComputedStyle(el).objectFit!=='cover')return;
  const src=el.currentSrc||el.src;
  void suggest(el,photo,folder).then(p=>{
   if(p&&mode()==='auto'&&el.dataset.focusPhoto===photo&&el.dataset.focusFolder===folder&&(el.currentSrc||el.src)===src&&!focusPoint(photo,folder))core.set(el,p)
  })
 }
 function apply(el,photo,folder=currentFolderId){
  if(!el)return;
  if(photo&&folder){el.dataset.focusPhoto=typeof photo==='string'?photo:photo.key;el.dataset.focusFolder=folder;}
  else{delete el.dataset.focusPhoto;delete el.dataset.focusFolder;core.set(el,null);return}
  if(!watched.has(el)){watched.add(el);el.addEventListener('load',()=>paintPreview(el))}
  core.set(el,focusPoint(photo,folder));if(mode()==='auto')requestAnimationFrame(()=>paintPreview(el))
 }
 const remaining=()=>core.unmarked(allPhotos,p=>metadataKey(p),p=>focusPoint(p));
 function totals(){
  const unique=new Map(allPhotos.map(p=>[metadataKey(p),p])),today=new Date().toDateString();
  let marked=0,now=0;
  for(const p of unique.values()){const value=focusPoint(p);if(!core.valid(value))continue;marked++;if(new Date(value.at).toDateString()===today)now++}
  return {total:unique.size,marked,today:now}
 }
 function refresh(){for(const el of document.querySelectorAll('[data-focus-photo]'))paintPreview(el);render()}
 async function storePoint(photo,value){
  if(!photo||!currentFolderId||Metadata.blocked()||value&&!core.valid(value))return false;
  const key=metadataKey(photo),record=tagRecord(true);record.focusPoints ||= Object.create(null);
  if(value)record.focusPoints[key]={x:value.x,y:value.y,at:Date.now()};else delete record.focusPoints[key];
  if(key!==photo.key)delete record.focusPoints[photo.key];
  saveTags(false);const ok=await tagQueue;refresh();return ok
 }
 // Both surfaces edit the exact same normalized full image coordinates.
 function surface({area,img,marker,status,save,quiet=false},onChange){
  let point=null,ready=false,serial=0;
  function message(text){status.textContent=text;status.hidden=!text}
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
   const token=++serial;ready=false;point=null;img.hidden=true;img.removeAttribute('src');message('Foto wird geladen …');paint();
   try{
    const source=quiet&&photo.rawPair?photo.rawPair:photo;let src=source.url;if(!src||source.driveId&&!source.thumb)src=await resolveScreen(source);
    if(token!==serial||!valid())return;if(!src)throw Error();
    img.src=src;await img.decode();
    if(token!==serial||!valid())return;
    img.hidden=false;ready=true;const old=focusPoint(photo);point=core.valid(old)?{x:old.x,y:old.y}:null;message(quiet&&point||quiet&&mode()!=='off'?'':'Tippe auf das Hauptmotiv.');paint();
    if(!point&&mode()!=='off'){const suggested=await suggest(img,photo,currentFolderId,true);if(token===serial&&valid()&&!point&&suggested){set(suggested);message(quiet?'':'Fokusvorschlag · bei Bedarf korrigieren.')}}
   }catch{if(token===serial&&valid()){message('Foto konnte nicht geladen werden.');paint()}}
  }
  function clear(){serial++;ready=false;point=null;img.hidden=true;img.removeAttribute('src');paint()}
  return {load,clear,set,point:()=>point,ready:()=>ready,paint}
 }
 const inlineSave=$('focusInlineSave'),inlineStatus=$('focusInlineStatus'),undoButtons=[$('focusInlineUndo'),$('focusDoneUndo')];
 let game=null;
 const visible=()=>albumLanding&&!atHome&&!loading&&!active&&!!currentFolderId&&albumSectionEnabled(section.id);
 const gameCurrent=g=>g===game&&g.folder===currentFolderId&&g.epoch===selectionEpoch;
 const inline=surface({area:$('focusInlineArea'),img:$('focusInlinePhoto'),marker:$('focusInlineMarker'),status:inlineStatus,save:inlineSave,quiet:true},()=>{if(inlineSave.dataset.busy)inlineSave.disabled=true});
 function draw(){
  const items=core.round(remaining());if(!items.length)return;
  game={folder:currentFolderId,epoch:selectionEpoch,items,index:0,marked:0,done:false,busy:false,reviewing:false,history:[]};paintGame()
 }
 function paintGame(){
  const g=game;if(!g||!gameCurrent(g))return;
  undoButtons.forEach(b=>b.disabled=g.busy||!g.history.length);
  $('focusInlinePlay').hidden=g.done;$('focusInlineDone').hidden=!g.done;
  if(g.done)return;
  const photo=g.items[g.index];
  $('focusInlinePosition').textContent=(g.index+1)+' / '+g.items.length;
  $('focusInlineBack').disabled=g.busy||g.index===0;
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
  section.hidden=t.total===0||t.marked===t.total&&!game?.done&&!game?.busy&&!game?.reviewing;
  if(!section.hidden&&!game&&t.marked<t.total)draw();
  else if(!section.hidden&&game&&!game.done&&!game.busy&&!game.reviewing&&core.valid(focusPoint(game.items[game.index])))next();
 }
 function next(){
  const g=game;if(!g||!gameCurrent(g)||g.busy||g.done)return;
  g.reviewing=false;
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
  const photo=g.items[g.index],old=focusPoint(photo),step=g.index;
  g.busy=true;undoButtons.forEach(b=>b.disabled=true);inlineSave.dataset.busy='1';inlineSave.disabled=true;$('focusInlineBack').disabled=true;
  const ok=await storePoint(photo,p);delete inlineSave.dataset.busy;
  if(!gameCurrent(g)){inline.paint();return;}g.busy=false;
  if(!ok){inlineStatus.textContent='Noch nicht gespeichert. Bitte erneut versuchen.';inlineStatus.hidden=false;inline.paint();$('focusInlineBack').disabled=g.index===0;undoButtons.forEach(b=>b.disabled=!g.history.length);return}
  const marked=!core.valid(old);g.history.push({step,photo,old,marked});if(marked)g.marked++;next()
 };
 $('focusInlineBack').onclick=()=>{const g=game;if(!g||!visible()||!gameCurrent(g)||g.busy||g.done||g.index===0)return;g.index--;g.reviewing=true;paintGame()};
 async function undo(){
  const g=game;if(!g||!visible()||!gameCurrent(g)||g.busy||!g.history.length)return;
  const last=g.history.at(-1);g.busy=true;undoButtons.forEach(b=>b.disabled=true);inlineSave.disabled=true;$('focusInlineBack').disabled=true;
  const ok=await storePoint(last.photo,last.old);
  if(!gameCurrent(g))return;
  g.busy=false;
  if(!ok){inlineStatus.textContent='Rückgängig nicht gespeichert.';inlineStatus.hidden=false;inline.paint();undoButtons.forEach(b=>b.disabled=false);$('focusInlineBack').disabled=g.index===0;return}
  g.history.pop();if(last.marked)g.marked=Math.max(0,g.marked-1);g.index=last.step;g.done=false;g.reviewing=core.valid(last.old);paintGame();render();
 }
 undoButtons.forEach(b=>b.onclick=undo);
 $('focusInlineAgain').onclick=draw;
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
 // Einordnen: focus is always editable, independently of the automatic suggestion setting.
 let work=null,drag=null;
 const workTools=$('workFocusTools'),workMarker=$('workFocusMarker'),workSave=$('workFocusSave'),workRemove=$('workFocusRemove'),workStatus=$('workFocusStatus'),modeSelect=$('focusMode');
 modeSelect.value=mode();
 modeSelect.onchange=()=>{try{localStorage.setItem(modeKey,modeSelect.value)}catch{}refresh();stopWork();if(tagMode)updateWork()};
 function positionWork(){
  if(!work||!tagMode||!active||!work.point||photos[index]!==work.photo){workMarker.hidden=true;return}
  const r=large.getBoundingClientRect(),v=viewer.getBoundingClientRect();
  if(!r.width||!r.height){workMarker.hidden=true;return}
  workMarker.style.left=(r.left-v.left+work.point.x*r.width)+'px';workMarker.style.top=(r.top-v.top+work.point.y*r.height)+'px';workMarker.hidden=false;
  workMarker.classList.toggle('is-suggestion',!work.manual)
 }
 function requestWorkSuggestion(w){
  if(w.requested||w.manual||w.changed||mode()==='off')return;
  const src=w.photo.url;if(!src||w.photo.driveId&&!w.photo.thumb)return;
  w.requested=true;const img=new Image();img.src=src;
  void img.decode().then(()=>suggest(img,w.photo,w.folder,true)).then(p=>{
   if(work===w&&p&&!w.changed&&!w.manual&&!w.busy&&mode()!=='off'){w.point=p;w.suggested=true;updateWork()}
  }).catch(()=>{});
 }
 function updateWork(){
  const p=photos[index];if(!tagMode||!active||!p||Metadata.blocked()){stopWork();return}
  if(!work||work.photo!==p||work.epoch!==selectionEpoch){
   const old=focusPoint(p);work={photo:p,folder:currentFolderId,epoch:selectionEpoch,point:core.valid(old)?{x:old.x,y:old.y}:{x:.5,y:.5},manual:core.valid(old),busy:false,changed:false};drag=null
  }
  const w=work;workTools.hidden=false;workSave.hidden=w.manual;workSave.disabled=w.busy;workRemove.hidden=!w.manual;workRemove.disabled=w.busy;
  workStatus.textContent=w.busy?'Wird gespeichert …':w.error?'Nicht gespeichert · erneut versuchen':w.manual?'Bildfokus · antippen oder ziehen':w.suggested?'Fokusvorschlag · antippen oder ziehen':'Bildfokus · antippen oder ziehen';
  positionWork();requestWorkSuggestion(w)
 }
 function stopWork(){work=null;drag=null;workTools.hidden=true;workMarker.hidden=true}
 function tapWork(x,y){
  if(!work||work.busy||work.photo!==photos[index]||settling)return;
  const r=large.getBoundingClientRect();if(x<r.left||x>r.right||y<r.top||y>r.bottom)return;
  const p=core.fromRect(x,y,r);if(p){work.point=p;work.changed=true;void commitWork(p)}
 }
 async function commitWork(value){
  const w=work;if(!w||w.busy||w.epoch!==selectionEpoch||photos[index]!==w.photo)return;
  w.changed=true;w.busy=true;w.error=false;updateWork();const ok=await storePoint(w.photo,value);if(work!==w)return;
  w.busy=false;w.error=!ok;
  if(ok){w.manual=!!value;if(!value){w.point={x:.5,y:.5};w.changed=false;w.requested=false;w.suggested=false}}
  updateWork()
 }
 workMarker.addEventListener('pointerdown',e=>{
  if(!work||work.busy||settling)return;e.preventDefault();e.stopPropagation();
  drag={id:e.pointerId,w:work,old:work.point};workMarker.setPointerCapture(e.pointerId)
 });
 workMarker.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||drag.w!==work)return;e.preventDefault();e.stopPropagation();
  const p=core.fromRect(e.clientX,e.clientY,large.getBoundingClientRect());if(p){work.point=p;work.changed=true;positionWork()}
 });
 function endDrag(e,cancel){
  if(!drag||drag.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();
  const d=drag;drag=null;if(d.w!==work)return;
  if(cancel){work.point=d.old;positionWork()}else void commitWork(work.point)
 }
 workMarker.addEventListener('pointerup',e=>endDrag(e,false));workMarker.addEventListener('pointercancel',e=>endDrag(e,true));
 workSave.onclick=()=>{if(work?.point)void commitWork(work.point)};workRemove.onclick=()=>void commitWork(null);
 window.BildraumFocus={apply,pointFor:focusPoint,refresh,render,edit:open,updateWork,stopWork,tapWork,positionWork};
 void tagsReady.then(()=>{if(atHome)paintHomeArtwork();else refresh()});render();
})();
