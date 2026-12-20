'use strict';
/* A dedicated gesture surface: ordinary album scrolling never assigns tags. */
(() => {
 const directions=['left','right','down'];
 const roundSize=10;
 function validSelection(ids,tags){
  const valid=new Set(tags.map(t=>t.id));
  return (ids.length===2||ids.length===3)&&new Set(ids).size===ids.length&&ids.every(id=>valid.has(id));
 }
 function eligible(items,ids,tagsFor,keyFor){
  const seen=new Set();
  return items.filter(photo=>{
   const key=keyFor(photo);
   if(seen.has(key)||tagsFor(photo).some(id=>ids.includes(id)))return false;
   seen.add(key);return true;
  });
 }
 function direction(dx,dy,third,threshold=64){
  const x=Math.abs(dx),y=Math.abs(dy);
  if(x>=threshold&&x>=y*1.25)return dx<0?'left':'right';
  if(third&&dy>=threshold&&y>=x*1.25)return 'down';
  return null;
 }
 function draw(items,random=Math.random){
  const result=items.slice();
  for(let i=0;i<Math.min(roundSize,result.length);i++){
   const j=i+Math.floor(random()*(result.length-i));
   [result[i],result[j]]=[result[j],result[i]];
  }
  return result.slice(0,roundSize);
 }
 if(typeof module==='object'&&module.exports){module.exports={validSelection,eligible,direction,draw};return;}

 const section=$('albumSwipeSection'),config=$('swipeConfig'),play=$('swipePlay'),done=$('swipeDone');
 const selects=directions.map(dir=>$('swipeTag'+dir));
 const board=$('swipeBoard'),card=$('swipeCard'),image=$('swipePhoto'),hint=$('swipeHint');
 const toggle=$('swipeToggle'),start=$('swipeStart'),settings=$('swipeSettings');
 const choices=directions.map(dir=>$('swipeChoice'+dir));
 let folder=null,epoch=null,ids=[],queue=[],assigned=0,goal=0,phase='config',playing=false,drag=null,animation=null,catalog='',paintedKey=null;
 const visible=()=>albumLanding&&!atHome&&!loading&&!active&&!BildraumTimeline.isOpen()&&!section.hidden&&$('filterPanel').hidden&&!document.hidden;
 const current=()=>folder===currentFolderId&&epoch===selectionEpoch&&visible();
 const tags=()=>sortedTags(tagRecord());
 const photoKey=p=>metadataKey(p);
 const candidates=()=>eligible(allPhotos,ids,tagsOf,photoKey);
 const selected=()=>selects.map(s=>s.value).filter(Boolean);
 const selectionReady=()=>!!selects[0].value&&!!selects[1].value&&validSelection(selected(),tags());
 const remainingPhoto=()=>queue.length?allPhotos.find(p=>photoKey(p)===queue[0]):null;
 const label=id=>tags().find(t=>t.id===id)?.name||'';
 const format=n=>n.toLocaleString('de-DE');
 const source=p=>p&&(!p.driveId||p.thumb)?p.url||null:null;
 const photoReady=()=>!!source(remainingPhoto())&&image.getAttribute('src')===source(remainingPhoto())&&image.complete&&image.naturalWidth>0;
 let requestedKey=null,history=[];
 const undoButtons=[$('swipeUndo'),$('swipeDoneUndo')];

 function clearDrag(){
  const pointer=drag?.pointer;drag=null;
  if(pointer!==undefined&&card.hasPointerCapture(pointer))card.releasePointerCapture(pointer);
  card.style.transform='';hint.hidden=true;board.removeAttribute('data-direction');board.classList.remove('swipe-ready');
 }
 function cancelAnimation(){if(animation){const old=animation;animation=null;old.onfinish=null;old.cancel();}}
 function pause(){
  playing=false;clearDrag();cancelAnimation();
  if(phase==='play'){if(!queue.length&&assigned)phase='done';paint();}
 }
 function reset(){
  phase='config';playing=false;clearDrag();cancelAnimation();
  folder=null;epoch=null;ids=[];queue=[];history=[];assigned=goal=0;catalog='';paintedKey=null;requestedKey=null;
  image.removeAttribute('src');done.hidden=true;
 }
 function updateOptions(values){
  const list=tags();
  selects.forEach((s,i)=>{
   const first=new Option(i===2?'Kein dritter Tag':'Tag auswählen','');
   s.replaceChildren(first);
   for(const t of list){
    const group=tagRecord()?.tagGroups?.find(g=>g.id===tagRecord()?.tagGroupOf?.[t.id]);
    s.add(new Option(group?t.name+' · '+group.name:t.name,t.id));
   }
   s.value=values[i]||'';
  });
  catalog=JSON.stringify(list.map(t=>[t.id,t.name,tagRecord()?.tagGroupOf?.[t.id]]));
 }
 function configStatus(){
  const chosen=selects.map(s=>s.value);
  for(const [i,s] of selects.entries())for(const item of s.options)item.disabled=!!item.value&&chosen.some((value,j)=>j!==i&&value===item.value);
  const ready=selectionReady();
  const count=ready?eligible(allPhotos,selected(),tagsOf,photoKey).length:0;
  $('swipeConfigStatus').textContent=!ready?'Wähle mindestens zwei unterschiedliche Tags.':count?format(count)+' Fotos ohne diese Tags.':'Alle Fotos haben bereits einen dieser Tags.';
  start.disabled=!ready||!count;
 }
 function configure(){
  phase='config';pause();
  const values=ids.length?ids:library.albums[currentFolderId]?.swipeTags||[];
  updateOptions(values);paint();configStatus();
 }
 function finish(){
  phase='done';playing=false;clearDrag();cancelAnimation();paint();
  // Refresh the other landing widgets through their normal rendering path.
  albumCardsSignature='';renderAlbumCards();
  if(assigned)celebrateAlbumRound(done);
 }
 function normalizeQueue(){
  const valid=new Set(candidates().map(photoKey));
  queue=queue.filter(key=>valid.has(key));
  // If a concurrent tag edit consumes a queued photo, replace it if possible.
  const seen=new Set(queue);
  for(const p of draw(candidates().filter(p=>!seen.has(photoKey(p))))){
   if(queue.length>=goal-assigned)break;
   queue.push(photoKey(p));
  }
  goal=assigned+queue.length;
 }
 function paint(){
  undoButtons.forEach(b=>b.disabled=!history.length||!!animation);
  config.hidden=phase!=='config';play.hidden=phase!=='play';done.hidden=phase!=='done';
  settings.hidden=phase==='config';settings.disabled=playing;
  if(phase==='config')return;
  if(phase==='done'){
   $('swipeDoneTitle').textContent=assigned?'Runde geschafft!':'Alles eingeordnet!';
   $('swipeDoneCopy').textContent=assigned===1?'Du hast ein weiteres Foto eingeordnet.':'Du hast '+format(assigned)+' weitere Fotos eingeordnet.';
   const total=allPhotos.length,tagged=allPhotos.filter(p=>tagsOf(p).some(id=>ids.includes(id))).length,remaining=total-tagged;
   $('swipeDoneCount').textContent=format(tagged)+' von '+format(total)+' Fotos mit deinen ausgewählten Tags eingeordnet';
   $('swipeDoneProgress').max=Math.max(1,total);$('swipeDoneProgress').value=tagged;
   $('swipeDoneRemaining').textContent=remaining? 'Noch '+format(remaining)+(remaining===1?' Foto wartet':' Fotos warten')+' auf einen dieser Tags.':'Alles eingeordnet!';
   const groupIds=new Set(ids.map(id=>tagRecord()?.tagGroupOf?.[id]).filter(Boolean));
   const categories=$('swipeDoneCategories');categories.replaceChildren();
   for(const group of tagRecord()?.tagGroups||[]){
    if(!groupIds.has(group.id))continue;
    const {tagged,total,remaining}=categoryProgress({group:group.id});
    const p=document.createElement('p');
    p.textContent='„'+group.name+'“: '+format(tagged)+' von '+format(total)+' Fotos eingeordnet · '+format(remaining)+' offen';
    categories.append(p);
   }
   const today=todayTagActivity();
   $('swipeDoneToday').textContent='Heute hast du '+format(today)+(today===1?' Tag vergeben.':' Tags vergeben.');
   $('swipeAgain').disabled=!candidates().length;
   return;
  }
  const p=remainingPhoto(),key=p&&photoKey(p);
  const src=source(p);
  if(key!==paintedKey||image.getAttribute('src')!==src){
   paintedKey=key;
   if(src)image.src=src;else image.removeAttribute('src');
  }
  if(p?.driveId&&!p.thumb&&requestedKey!==key){
   requestedKey=key;
   window.BildraumDrive?.prioritizePreviews(queue.map(k=>allPhotos.find(item=>photoKey(item)===k)).filter(Boolean));
  }
  $('swipeLoading').hidden=photoReady();
  $('swipeLoading').textContent=p?.previewFailed?'Foto nicht verfügbar. Pausiere die Runde und prüfe deine Verbindung.':'Foto wird geladen …';
  $('swipePosition').textContent=Math.min(assigned+1,goal)+' / '+goal;
  $('swipeRoundProgress').max=Math.max(1,goal);$('swipeRoundProgress').value=assigned;
  board.classList.toggle('is-playing',playing);
  toggle.textContent=playing?'Pausieren':'Weiterspielen';
  toggle.setAttribute('aria-pressed',String(playing));
  card.tabIndex=playing?0:-1;
  for(const [i,b] of choices.entries()){
   b.hidden=!ids[i];b.disabled=!playing||!!animation||!photoReady();
   b.querySelector('span').textContent=label(ids[i]);
   b.setAttribute('aria-label',label(ids[i])+' zuordnen');
  }
  $('swipePaused').hidden=playing;
 }
 function begin(){
  if(!current()||!validSelection(ids,tags()))return;
  const pool=candidates();
  if(!pool.length){history=[];phase='done';assigned=goal=0;paint();return;}
  queue=draw(pool).map(photoKey);history=[];assigned=0;goal=queue.length;
  phase='play';playing=true;paint();
 }
 function assign(dir){
  if(!playing||!current()||phase!=='play'||animation||!validSelection(ids,tags())){pause();return;}
  const id=ids[directions.indexOf(dir)],photo=remainingPhoto();
  if(!id||!photoReady()){clearDrag();return;}
  if(tagsOf(photo).some(tag=>ids.includes(tag))){clearDrag();normalizeQueue();if(!queue.length)finish();else paint();return;}
  if(!savePhotoTag(photo,id,true)){pause();navNotice('Der Tag konnte nicht gespeichert werden.');return;}
  history.push({key:photoKey(photo),id,day:tagActivityDay()});
  assigned++;queue.shift();
  const width=board.clientWidth,height=board.clientHeight;
  const transform=dir==='down'?'translateY('+height+'px) rotate(5deg)':'translateX('+width*(dir==='left'?-1:1)+'px) rotate('+(dir==='left'?-14:14)+'deg)';
  const initial=card.style.transform||'translate(0,0)';clearDrag();
  const next=()=>{
   animation=null;
   if(!queue.length||assigned>=goal)finish();else paint();
  };
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!card.animate){next();return;}
  animation=card.animate([{transform:initial,opacity:1},{transform,opacity:0}],{duration:180,easing:'ease-in',fill:'none'});
  animation.onfinish=next;
  choices.forEach(b=>b.disabled=true);undoButtons.forEach(b=>b.disabled=true);
 }
 function undo(){
  if(!current()||!history.length||animation||phase==='config')return;
  const last=history.at(-1),photo=allPhotos.find(p=>photoKey(p)===last.key);
  if(!photo||!undoGameTag(photo,last.id,true,last.day)){navNotice('Diese Zuordnung wurde bereits geändert.');return;}
  history.pop();clearDrag();queue=queue.filter(k=>k!==last.key);queue.unshift(last.key);assigned=Math.max(0,assigned-1);
  phase='play';playing=false;requestedKey=null;paint();
  albumCardsSignature='';renderAlbumCards();
 }
 undoButtons.forEach(b=>b.onclick=undo);
 function render(){
  const availableTags=tags();
  section.hidden=!albumSectionEnabled('albumSwipeSection')||!allPhotos.length||availableTags.length<2;
  if(folder!==currentFolderId||epoch!==selectionEpoch){
   reset();folder=currentFolderId;epoch=selectionEpoch;configure();
  }
  if(section.hidden||!visible()){pause();return;}
  const signature=JSON.stringify(availableTags.map(t=>[t.id,t.name,tagRecord()?.tagGroupOf?.[t.id]]));
  if(phase!=='config'&&!validSelection(ids,availableTags)){ids=[];configure();}
  if(phase==='config'){
   if(signature!==catalog)updateOptions(selects.map(s=>s.value));
   configStatus();
  }else if(!drag&&!animation)paint();
 }
 for(const s of selects)s.onchange=configStatus;
 start.onclick=()=>{
  if(!selectionReady()||!current())return;
  ids=selected();
  library.albums[currentFolderId]={...library.albums[currentFolderId],swipeTags:ids.slice()};
  void saveLibrary();begin();
 };
 settings.onclick=()=>{if(!playing)configure();};
 toggle.onclick=()=>{
  if(playing){pause();return;}
  if(!current())return;
  normalizeQueue();if(!queue.length){finish();return;}
  requestedKey=null;playing=true;paint();
 };
 $('swipeAgain').onclick=begin;
 choices.forEach((b,i)=>b.onclick=()=>assign(directions[i]));
 function threshold(){return Math.max(54,Math.min(96,board.clientWidth*.22));}
 card.onpointerdown=e=>{
  if(!playing||!current()||animation||!e.isPrimary||e.button!==0||!photoReady())return;
  drag={pointer:e.pointerId,x:e.clientX,y:e.clientY};card.setPointerCapture(e.pointerId);
 };
 card.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  if(!playing||!current()){pause();return;}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  card.style.transform='translate('+dx+'px,'+dy+'px) rotate('+Math.max(-15,Math.min(15,dx*.045))+'deg)';
  const target=direction(dx,dy,ids.length===3,18);
  hint.hidden=!target;
  if(target){hint.textContent=label(ids[directions.indexOf(target)]);board.dataset.direction=target;}
  else board.removeAttribute('data-direction');
  board.classList.toggle('swipe-ready',!!direction(dx,dy,ids.length===3,threshold()));
 };
 card.onpointerup=e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const target=direction(e.clientX-drag.x,e.clientY-drag.y,ids.length===3,threshold());
  if(target&&playing&&current())assign(target);
  else clearDrag();
  board.classList.remove('swipe-ready');
 };
 card.onpointercancel=card.onlostpointercapture=()=>{clearDrag();board.classList.remove('swipe-ready');};
 card.onkeydown=e=>{
  const dir={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down'}[e.key];
  if(!dir||!playing||!ids[directions.indexOf(dir)])return;
  e.preventDefault();e.stopPropagation();assign(dir);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
 window.addEventListener('blur',pause);
 if(typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{
  if(playing&&!entries[0]?.isIntersecting)pause();
 },{threshold:0}).observe(board);
 image.onload=()=>{if(phase==='play'&&!animation&&!drag)paint();};
 image.onerror=()=>{if(phase==='play'&&!animation&&!drag){paint();$('swipeLoading').textContent='Foto nicht verfügbar. Pausiere die Runde und prüfe deine Verbindung.';}};
 window.BildraumSwipeGame={render,pause,reset,refresh(photo){if(phase==='play'&&!animation&&!drag&&photo===remainingPhoto())paint();}};
})();
