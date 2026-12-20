'use strict';
(()=>{
 const core=window.BildraumFocusCore,section=$('albumFocusSection'),dialog=$('focusDialog'),img=$('focusPhoto'),marker=$('focusMarker'),area=$('focusArea'),status=$('focusStatus');
 const save=$('focusSave'),remove=$('focusRemove'),reset=$('focusCenter'),skip=$('focusSkip'),editor=$('focusEditor'),done=$('focusDone');
 let run=null,point=null,ready=false,serial=0,busy=false;
 const pointFor=(photo,folder=currentFolderId)=>{
  const record=folderTags[metadataFolder(folder)];const key=typeof photo==='string'?photo:photo?.key;
  return record?.focusPoints?.[record?.identity?.aliases?.[key]||key]||record?.focusPoints?.[key]||null;
 };
 function apply(el,photo,folder=currentFolderId){
  if(!el)return;
  if(photo&&folder){el.dataset.focusPhoto=typeof photo==='string'?photo:photo.key;el.dataset.focusFolder=folder;}
  else{delete el.dataset.focusPhoto;delete el.dataset.focusFolder;}
  core.set(el,photo&&folder?pointFor(photo,folder):null);
 }
 function refresh(){
  for(const el of document.querySelectorAll('[data-focus-photo]'))core.set(el,pointFor(el.dataset.focusPhoto,el.dataset.focusFolder));
  render();
 }
 function remaining(){return core.unmarked(allPhotos,p=>metadataKey(p),pointForSafe)}
 function pointForSafe(p){return pointFor(p)}
 function totals(){
  const unique=new Map(allPhotos.map(p=>[metadataKey(p),p])),today=new Date().toDateString();
  let marked=0,now=0;
  for(const p of unique.values()){const value=pointFor(p);if(!core.valid(value))continue;marked++;if(new Date(value.at).toDateString()===today)now++}
  return {total:unique.size,marked,today:now}
 }
 function render(){
  const visible=albumLanding&&!atHome&&!loading&&!!currentFolderId&&albumSectionEnabled(section.id);
  if(!visible){section.hidden=true;return}
  const t=totals();section.hidden=t.total===0||t.marked===t.total;
  $('focusWidgetCount').textContent=t.marked.toLocaleString('de-DE')+' von '+t.total.toLocaleString('de-DE')+' Fotos mit Bildfokus';
  $('focusWidgetProgress').max=Math.max(1,t.total);$('focusWidgetProgress').value=t.marked;
  $('focusStart').disabled=Metadata.blocked()||!remaining().length;
 }
 const current=()=>run&&run.folder===currentFolderId&&run.epoch===selectionEpoch&&dialog.open;
 function hide(){serial++;run=null;busy=false;img.removeAttribute('src');if(dialog.open)dialog.close();render()}
 function close(){
  if(busy)return;
  if(BildraumHistory.close('image-focus',hide))return;hide();
 }
 function open(items,game){
  if(!items.length||!currentFolderId||Metadata.blocked())return;
  run={folder:currentFolderId,epoch:selectionEpoch,items,index:0,marked:0,game};
  if(!dialog.open){dialog.showModal();BildraumHistory.enter('image-focus',hide)}
  paint();
 }
 function paintPoint(){
  marker.hidden=!ready||!point;
  if(point){marker.style.left=point.x*100+'%';marker.style.top=point.y*100+'%'}
  save.disabled=busy||!ready||!point;reset.disabled=!ready||busy;remove.disabled=busy;skip.disabled=busy;
  area.setAttribute('aria-label',point?'Bildfokus: '+Math.round(point.x*100)+' Prozent horizontal, '+Math.round(point.y*100)+' Prozent vertikal. Mit Pfeiltasten verschieben.':'Bildfokus durch Tippen oder Pfeiltasten setzen');
 }
 async function paint(){
  if(!current())return;const p=run.items[run.index],token=++serial;
  editor.hidden=false;done.hidden=true;
  $('focusDialogTitle').textContent=run.game?'Bildfokus · '+(run.index+1)+' / '+run.items.length:'Bildfokus';
  $('focusRoundProgress').hidden=!run.game;$('focusRoundProgress').max=run.items.length;$('focusRoundProgress').value=run.index;
  remove.hidden=run.game||!core.valid(pointFor(p));skip.hidden=!run.game;
  ready=false;point=pointFor(p)?{x:pointFor(p).x,y:pointFor(p).y}:null;
  status.textContent='Foto wird geladen …';img.hidden=true;img.removeAttribute('src');paintPoint();
  try{
   let src=p.url;
   if(!src||p.driveId&&!p.thumb)src=await resolveScreen(p);
   if(!current()||token!==serial)return;if(!src)throw Error('Das Foto konnte nicht geladen werden.');
   img.src=src;await img.decode();
   if(!current()||token!==serial)return;
   img.hidden=false;ready=true;status.textContent='Tippe auf das Hauptmotiv.';paintPoint();
  }catch{if(current()&&token===serial){status.textContent='Foto konnte nicht geladen werden.';paintPoint()}}
 }
 async function commit(value){
  if(!current()||busy||Metadata.blocked())return;
  const p=run.items[run.index],key=metadataKey(p),record=tagRecord(true),token=serial;
  record.focusPoints ||= Object.create(null);
  if(value){record.focusPoints[key]={x:value.x,y:value.y,at:Date.now()};if(key!==p.key)delete record.focusPoints[p.key]}
  else{delete record.focusPoints[key];if(key!==p.key)delete record.focusPoints[p.key]}
  busy=true;paintPoint();saveTags(false);
  const ok=await tagQueue;
  if(!current()||token!==serial)return;
  busy=false;refresh();
  if(!ok){status.textContent='Noch nicht gespeichert. Bitte erneut versuchen.';paintPoint();return}
  if(!run.game){close();navNotice(value?'Bildfokus gespeichert':'Bildfokus entfernt');return}
  if(value)run.marked++;next();
 }
 function next(){
  if(!current()||busy)return;
  if(++run.index<run.items.length){paint();return}
  editor.hidden=true;done.hidden=false;const t=totals();
  $('focusDoneTitle').textContent=run.marked?'Ein neuer Blick auf deine Bilder.':'Runde beendet';
  $('focusDoneCopy').textContent=run.marked+' '+(run.marked===1?'Bild hat':'Bilder haben')+' jetzt einen Bildfokus.';
  $('focusDoneCount').textContent=t.marked+' von '+t.total+' Fotos mit Bildfokus';
  $('focusDoneProgress').max=Math.max(1,t.total);$('focusDoneProgress').value=t.marked;
  $('focusDoneToday').textContent='Heute haben '+t.today+' deiner Fotos einen Fokuspunkt erhalten oder angepasst.';
  $('focusAgain').hidden=!remaining().length;
  if(run.marked)celebrateAlbumRound(done);
 }
 area.onclick=e=>{if(ready&&!busy){point=core.fromRect(e.clientX,e.clientY,img.getBoundingClientRect());paintPoint()}};
 area.ondblclick=e=>{if(ready&&!busy){e.preventDefault();point={x:.5,y:.5};paintPoint()}};
 area.onkeydown=e=>{
  if(!ready||busy||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  point=point||{x:.5,y:.5};const step=e.shiftKey?.05:.01;
  point={x:Math.min(1,Math.max(0,point.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0))),y:Math.min(1,Math.max(0,point.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)))};
  paintPoint();
 };
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 reset.onclick=()=>{point={x:.5,y:.5};paintPoint()};
 save.onclick=()=>{if(ready&&point)void commit(point)};
 remove.onclick=()=>void commit(null);skip.onclick=next;
 $('focusClose').onclick=close;$('focusDoneClose').onclick=close;
 $('focusStart').onclick=()=>open(core.round(remaining()),true);
 $('focusAgain').onclick=()=>open(core.round(remaining()),true);
 window.BildraumFocus={apply,pointFor,refresh,render,edit:photo=>open([photo],false)};
 void tagsReady.then(()=>{if(atHome)paintHomeArtwork();else refresh()});
 render();
})();
