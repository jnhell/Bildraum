'use strict';
(()=>{
 const roll=document.createElement('aside'),studio=document.createElement('dialog'),screen=document.createElement('dialog');
 roll.id='roll';roll.hidden=true;studio.id='studio';screen.id='screen81';
 document.body.append(roll,studio,screen);
 const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
 const filmIcon=icon('M4 5h11v15H4zM6 5V3h7v2M4 8h11M4 17h11M15 9h6v11h-6M18 11h1m-1 3h1m-1 3h1');
 const cross=icon('M6 6l12 12M6 18 18 6');
 roll.innerHTML='<button id="filmActive" aria-label="Film wechseln"></button><div id="rollStrip"></div><div class="filmRow"><button aria-label="Auswahl schließen">'+cross+'</button><strong id="rollCount" aria-live="polite"></strong><button class="primary">Gestalten</button></div><p id="rollHint" role="status"></p>';
 screen.innerHTML='<div class="filmRow"><span>Lokale Vorschau</span><button>Zurück zum Entwurf</button></div>';
 const strip=$('rollStrip'),hint=$('rollHint'),next=roll.querySelector('.primary');
 let draft=null,picking=false,dragKey=null,muted=false;
 const selected=()=>draft.picks;
 const make=(tag,container,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;container.append(n);return n};
 function button(parent,title,fn){const b=make('button',parent,title);b.type='button';b.onclick=fn;return b}
 function thumb(parent,p){const img=make('img',parent);img.alt='';img.src=p.url;img.draggable=false;return img}
 function sheet(title){
  delete studio.dataset.design;studio.replaceChildren();studio.setAttribute('aria-label',title);
  const row=make('div',studio);row.className='filmRow';make('h2',row,title);
  const b=button(row,'',()=>studio.close());b.innerHTML=cross;b.setAttribute('aria-label','Schließen');
  if(!studio.open)studio.showModal();studio.scrollTop=0
 }
 function pause(){
  picking=false;document.body.classList.remove('picking');roll.hidden=true;paintTiles();layout();setMenu(true)
 }
 // Store photo keys only. Reattach the current album's loaded photos when opening a draft.
 const prefix='staging8:films:v1:';
 const cache=new Map();
 function book(id=currentFolderId){
  if(!cache.has(id)){
   let value={enabled:true,films:[]};
   try{
    const raw=JSON.parse(localStorage.getItem(prefix+id));
    if(raw&&Array.isArray(raw.films))value=raw
   }catch{}
   cache.set(id,value)
  }
  return cache.get(id)
 }
 function write(id){
  try{localStorage.setItem(prefix+id,JSON.stringify(book(id)));return true}
  catch{navNotice('Speicher nicht verfügbar. Änderungen gelten nur in diesem Tab.');return false}
 }
 function save(){
  if(!draft)return;
  const item=book(draft.folder).films.find(f=>f.id===draft.id);
  if(!item)return;
  Object.assign(item,{title:draft.title,name:draft.name,message:draft.message,cover:draft.cover,
   keys:draft.picks.map(p=>p.key),events:draft.events.map(e=>({...e,keys:[...e.keys]}))});
  write(draft.folder)
 }
 function enabled(){return !!currentFolderId&&book().enabled!==false}
 function sync(){
  const show=enabled();
  for(const b of document.querySelectorAll('.filmStart'))b.hidden=!show;
  $('filmSetting').hidden=atHome||!currentFolderId;
  $('filmEnabled').checked=show;
  if(picking&&!show)pause()
 }
 $('filmEnabled').onchange=()=>{
  if(!currentFolderId)return;
  book().enabled=$('filmEnabled').checked;
  write(currentFolderId);sync()
 };
 function resume(item){
  if(!enabled())return;
  const photosById=new Map(allPhotos.map(p=>[p.key,p]));
  if(item.keys.some(k=>!photosById.has(k))){
   sheet('Fotos fehlen');
   make('p',studio,'Öffne das vollständige Album oder warte, bis alle Fotos geladen sind. Dein Film bleibt erhalten.');
   button(studio,'Zurück',()=>manager());return
  }
  draft={...item,folder:currentFolderId,epoch:selectionEpoch,picks:item.keys.map(k=>photosById.get(k)),
   events:item.events.map(e=>({...e,keys:new Set(e.keys)}))};
  studio.close();picking=true;document.body.classList.add('picking');roll.hidden=false;
  gridFilterPanel='';setGridTagPopup(false);updateGridTools();layout();paint()
 }
 function filmName(item){if(item.title==='Für '+item.name)return item.title;return [item.title,item.name?'für '+item.name:''].filter(Boolean).join(' · ')||'Ohne Titel'}
 function create(photo){
  sheet('Neuer 36er-Film');
  const item={id:crypto.randomUUID(),title:'',name:'',message:'',cover:null,keys:[],events:[]};
  const name=field(studio,'Für wen ist der Film?',item,'name',26);
  field(studio,'Filmtitel (optional)',item,'title',70);
  const row=make('div',studio);row.className='filmRow';
  button(row,'Zurück',()=>manager(photo));
  button(row,photo?'Anlegen & hinzufügen':'Film anlegen',()=>{
   if(!enabled())return;
   if(!item.name.trim()){name.focus();name.placeholder='Bitte einen Namen eingeben';return}
   item.name=item.name.trim();
   item.title=item.title.trim()||'Für '+item.name;
   book().films.push(item);write(currentFolderId);
   if(photo)addTo(item,photo);else resume(item)
  }).className='primary'
 }
 function addTo(item,photo){
  if(!enabled()||item.keys.includes(photo.key)||item.keys.length>=36)return;
  if(picking&&draft.id===item.id)togglePhoto(photo);
  else{item.keys.push(photo.key);write(currentFolderId)}
  studio.close();navNotice('Hinzugefügt · '+filmName(item)+' · '+item.keys.length+' / 36')
 }
 function manageItem(item){
  sheet('Film bearbeiten');
  const edit={name:item.name,title:item.title};
  const name=field(studio,'Empfänger',edit,'name',26);
  const title=field(studio,'Filmtitel',edit,'title',70);
  const row=make('div',studio);row.className='filmRow';
  button(row,'Film löschen',()=>{
   sheet('Film löschen?');
   make('p',studio,filmName(item)+' wird gelöscht. Alle Fotos bleiben im Album.');
   button(studio,'Abbrechen',()=>manager());
   button(studio,'Entwurf löschen',()=>{
    book().films=book().films.filter(f=>f.id!==item.id);write(currentFolderId);
    if(draft?.id===item.id){if(picking)pause();draft=null}
    manager()
   })
  });
  button(row,'Speichern',()=>{
   if(!name.value.trim()||!title.value.trim()){(!name.value.trim()?name:title).focus();return}
   Object.assign(item,edit);write(currentFolderId);
   if(draft?.id===item.id){Object.assign(draft,edit);if(picking)paint()}
   manager()
  }).className='primary'
 }
 function manager(photo=null){
  if(!enabled())return;
  sheet(photo?'Zum 36er-Film hinzufügen':'Meine 36er-Filme');
  if(photo)thumb(studio,photo).className='addThumb';
  make('p',studio,photo?'Wähle einen Film aus diesem Album.':'Entwürfe für dieses Album werden in diesem Browser gespeichert.');
  for(const item of book().films){
   const row=make('div',studio);row.className='draftRow';
   const duplicate=photo&&item.keys.includes(photo.key),full=photo&&item.keys.length>=36;
   const b=button(row,'',()=>photo?addTo(item,photo):resume(item));
   b.disabled=!!(duplicate||full);
   make('strong',b,item.title);
   make('span',b,[item.name,item.keys.length+' / 36',duplicate?'Schon enthalten':full?'Voll':picking&&draft.id===item.id?'Aktiv':''].filter(Boolean).join(' · '));
   if(!photo){
    const edit=button(row,'',()=>manageItem(item));
    edit.setAttribute('aria-label',filmName(item)+' bearbeiten');
    edit.innerHTML=icon('M4 20l5-1 12-12-4-4L5 15zM14 6l4 4')
   }
  }
  button(studio,'+ Neuer Film',()=>create(photo)).className='primary'
 }
 window.BildraumFilms={enabled,sync,add:photo=>manager(photo),icon:filmIcon};
 function enter(){
  if(!enabled())return;
  let skip=false;try{skip=localStorage.getItem('staging8:filmIntro')==='off'}catch{}
  if(book().films.length||skip){manager();return}
  sheet('Dein persönlicher Film');
  make('p',studio,'Lege für jede Person einen eigenen Film an. Wähle 1 bis 36 Fotos und gestalte die Fototüte. Die Vorschau bleibt lokal.');
  const label=make('label',studio),check=make('input',label);check.type='checkbox';label.append(' Nicht mehr anzeigen');
  button(studio,'Film zusammenstellen',()=>{if(check.checked)try{localStorage.setItem('staging8:filmIntro','off')}catch{}create()}).className='primary'
 }
 for(const bar of [$('gridFilterRail'),$('gridToolsRow')]){
  const toggle=button(bar,'',()=>{});toggle.innerHTML=icon('M3 6h18M6 12h12m-9 6h6');toggle.className='filmKey grid-filter-icon';
  toggle.setAttribute('aria-label',toggle.title='Filter');
  const launch=button(bar,'',enter);launch.className='filmKey filmStart';launch.innerHTML=filmIcon;
  launch.setAttribute('aria-label',launch.title='36er-Film');
  const choices=make('div',bar);
  choices.id=bar.id+'Choices';choices.className='gridFilterChoices';
  choices.setAttribute('role','group');choices.setAttribute('aria-label','Bildfilter');
  toggle.setAttribute('aria-controls',choices.id);
  choices.append(...bar.querySelectorAll('[data-grid-filter]:not([data-grid-filter="sort"])'));
  bar.prepend(toggle,launch);
  let timer,held=false;
  function expand(on){
   for(const row of [$('gridFilterRail'),$('gridToolsRow')]){
    row.classList.toggle('expanded',on);row.querySelector('.filmKey').setAttribute('aria-expanded',String(on))
   }
   if(!on||gridFilterPanel==='sort'){gridFilterPanel='';setGridTagPopup(false);updateGridTools()}
  }
  toggle.onpointerdown=()=>{held=false;timer=setTimeout(()=>{held=true;expand(true)},430)};
  toggle.onpointerup=toggle.onpointercancel=toggle.onpointerleave=()=>clearTimeout(timer);
  toggle.oncontextmenu=e=>e.preventDefault();
  toggle.onclick=()=>{if(!held)expand(!bar.classList.contains('expanded'));held=false};
  toggle.setAttribute('aria-expanded','false')
 }
 function paintTiles(){
  const order=new Map(picking?selected().map((p,i)=>[p.key,i+1]):[]);
  for(const [key,tile] of tileMap){
   if(order.has(key))tile.dataset.frame=order.get(key);else delete tile.dataset.frame;
   if(picking)tile.setAttribute('aria-pressed',String(order.has(key)));else tile.removeAttribute('aria-pressed')
  }
 }
 new MutationObserver(()=>{if(picking)paintTiles()}).observe(grid,{childList:true});
 function move(from,to){
  if(from<0||to<0||to>=selected().length)return;
  const [p]=selected().splice(from,1);selected().splice(to,0,p);paint();strip.children[to]?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function togglePhoto(p){
  const i=selected().findIndex(q=>q.key===p.key);
  if(i>=0){
   selected().splice(i,1);
   if(draft.cover===p.key)draft.cover=null;
   for(const e of draft.events)e.keys.delete(p.key)
  }else if(selected().length<36)selected().push(p);
  else{hint.textContent='Der Film ist voll. Entferne zuerst ein Bild.';return}
  paint();if(i<0)strip.scrollLeft=strip.scrollWidth
 }
 function reorder(i){
  const p=selected()[i];sheet('Bild '+(i+1)+' verschieben');thumb(studio,p).className='chosen';
  const row=make('div',studio);row.className='filmRow';
  for(const [label,d] of [['← Vor',-1],['Zurück →',1]])button(row,label,()=>{move(i,i+d);reorder(i+d)}).disabled=i+d<0||i+d>=selected().length;
  button(row,'Entfernen',()=>{togglePhoto(p);studio.close()});
  button(studio,'Fertig',()=>studio.close()).className='primary'
 }
 function paint(){
  save();$('filmActive').textContent=filmName(draft);paintTiles();const scroll=strip.scrollLeft;strip.replaceChildren();
  $('rollCount').textContent=selected().length+' / 36';next.disabled=!selected().length;
  hint.textContent=selected().length?'Bild antippen oder ziehen, um die Reihenfolge zu ändern.':'Tippe im Grid auf deine Fotos.';
  selected().forEach((p,i)=>{
   const b=button(strip,'',()=>{if(!muted)reorder(i)});thumb(b,p);make('span',b,i+1);b.setAttribute('aria-label','Bild '+(i+1)+' bearbeiten');b.draggable=true;
   b.ondragstart=e=>{dragKey=i;e.dataTransfer.setData('text/plain',String(i))};b.ondragover=e=>e.preventDefault();
   b.ondrop=e=>{e.preventDefault();if(dragKey!==null)move(dragKey,i);dragKey=null};b.ondragend=()=>dragKey=null
  });strip.scrollLeft=scroll
 }
 grid.addEventListener('click',e=>{
  if(!picking)return;
  const p=gridOriginals.get(e.target.closest('.tile'))?.p;
  if(!p)return;
  e.preventDefault();e.stopImmediatePropagation();togglePhoto(p)
 },true);
 sync();
 $('filmActive').onclick=()=>manager();
 roll.querySelector('.filmRow button').onclick=()=>{save();pause()};
 new MutationObserver(()=>{if(picking&&(atHome||active||albumLanding||draft.folder!==currentFolderId||draft.epoch!==selectionEpoch)){picking=false;roll.hidden=true;document.body.classList.remove('picking');paintTiles()}}).observe(document.body,{attributes:true,attributeFilter:['class']});
 // A short swipe scrolls the strip. A hold lifts one frame for reordering.
 let touch=null;
 strip.addEventListener('touchstart',e=>{
  const b=e.target.closest('button');
  if(!b||e.touches.length!==1)return;
  const {clientX:x,clientY:y}=e.touches[0];
  const i=Array.from(strip.children).indexOf(b);
  touch={i,x,y,b,target:i,timer:setTimeout(()=>{
   muted=true;b.classList.add('lifting')
  },320)}
 },{passive:true});
 function finishTouch(commit){
  if(!touch)return;
  clearTimeout(touch.timer);
  const {b,i,target}=touch;touch=null;
  b.classList.remove('lifting');b.style.transform='';
  if(muted&&commit&&i!==target)move(i,target);
  setTimeout(()=>muted=false,200)
 }
 strip.addEventListener('touchmove',e=>{
  if(!touch)return;
  const {clientX:x,clientY:y}=e.touches[0];
  if(!muted){if(Math.hypot(x-touch.x,y-touch.y)>8)finishTouch(false);return}
  e.preventDefault();
  const r=strip.getBoundingClientRect();
  if(x>r.right-35)strip.scrollLeft+=14;
  if(x<r.left+35)strip.scrollLeft-=14;
  touch.target=Math.max(0,Math.min(strip.children.length-1,Math.floor((x-r.left+strip.scrollLeft)/62)));
  touch.b.style.transform='translateX('+(x-touch.x)+'px)'
 },{passive:false});
 strip.addEventListener('touchend',()=>finishTouch(true));
 strip.addEventListener('touchcancel',()=>finishTouch(false));
 strip.oncontextmenu=e=>e.preventDefault();
 function section(title,open=false){
  const block=make('details',studio);block.open=open;make('summary',block,title);return block
 }
 function field(parent,label,target,key,max,multi=false){
  const line=make('label',parent,label),input=make(multi?'textarea':'input',line);
  input.maxLength=max;input.value=target[key];input.oninput=()=>{target[key]=input.value;if(picking&&studio.dataset.design===draft.id)save()};return input
 }
 function choices(parent,chosen,change){
  const shelf=make('div',parent);shelf.className='choices';
  function refresh(){selected().forEach((p,i)=>shelf.children[i].setAttribute('aria-pressed',String(chosen(p.key))))}
  selected().forEach((p,i)=>{
   const b=button(shelf,'',()=>{change(p.key);refresh();save()});b.setAttribute('aria-label','Bild '+(i+1));thumb(b,p)
  });refresh()
 }
 function design(){
  if(!selected().length)return;
  sheet('Film gestalten');studio.dataset.design=draft.id;
  const personal=section('Fototüte & Nachricht',true);
  const name=field(personal,'Name auf der Fototüte',draft,'name',26);
  const title=field(personal,'Filmtitel',draft,'title',70);
  field(personal,'Persönliche Nachricht (optional)',draft,'message',600,true);
  const cover=section('Titelbild');
  draft.cover??=selected()[0].key;
  choices(cover,k=>draft.cover===k,k=>draft.cover=k);
  const group=section('Momente');
  const offered=BildraumTimeline.filmMoments(selected());
  make('p',group,offered.length?'Passende Ereignisse aus deinem Album. Änderungen gelten nur für diesen Film.':'Fasse Fotos zu einem Moment zusammen.');
  const suggestions=make('div',group),cards=make('div',group);
  function card(event){
   const box=make('fieldset',cards);
   field(box,'Titel',event,'title',70);field(box,'Beschreibung',event,'description',1000,true);
   choices(box,k=>event.keys.has(k),k=>event.keys.has(k)?event.keys.delete(k):event.keys.add(k));
   button(box,'Moment entfernen',()=>{draft.events.splice(draft.events.indexOf(event),1);box.remove();suggest();save()})
  }
  function suggest(){
   suggestions.replaceChildren();
   for(const e of offered)if(!draft.events.some(x=>x.id===e.id)){
    button(suggestions,'+ '+e.title+' · '+e.keys.length,()=>{
     const event={...e,keys:new Set(e.keys)};draft.events.push(event);card(event);save();suggest()
    })
   }
  }
  suggest();draft.events.forEach(card);
  button(group,'+ Neuer Moment',()=>{const event={title:'',description:'',keys:new Set()};draft.events.push(event);card(event);save();cards.lastChild.querySelector('input').focus()});
  const status=make('p',studio,'Nur lokale Vorschau. Teilen ist in dieser Testversion noch nicht verfügbar.');status.setAttribute('role','status');
  const row=make('div',studio);row.className='filmRow';
  button(row,'Zur Auswahl',()=>studio.close());
  const preview=button(row,'Vorschau',async()=>{
   status.className='error';
   if(!name.value.trim()||!title.value.trim()){personal.open=true;status.textContent='Bitte Name und Filmtitel eintragen.';(!name.value.trim()?name:title).focus();return}
   if(draft.events.some(e=>!e.title.trim()||!e.keys.size)){group.open=true;status.textContent='Jeder Moment braucht einen Titel und mindestens ein Bild.';return}
   preview.disabled=true;status.className='';
   try{await showPreview(status)}catch(e){status.className='error';status.textContent=e.message}
   finally{preview.disabled=false}
  });preview.className='primary'
 }
 next.onclick=design;
 let token=0;
 studio.onclose=()=>{token++;if(picking&&draft){save();$('filmActive').textContent=filmName(draft)}};
 async function showPreview(status){
  const request=++token,pics=[...selected()],images=[];
  const data={recipient:draft.name.trim(),title:draft.title.trim(),message:draft.message.trim(),cover:pics.findIndex(p=>p.key===draft.cover),events:draft.events.map(e=>({title:e.title,description:e.description,frames:pics.flatMap((p,i)=>e.keys.has(p.key)?[i]:[])}))};
  const cancelled=()=>request!==token||!studio.open||draft.epoch!==selectionEpoch;
  for(const [i,p] of pics.entries()){
   if(cancelled())return;
   status.textContent='Vorschau wird vorbereitet · '+(i+1)+' / '+pics.length;
   const image=new Image();
   try{
    image.src=await resolveScreen(p)||p.url;await image.decode()
   }catch{
    try{image.src=p.url;await image.decode()}catch{throw Error('Bild '+(i+1)+' konnte nicht geladen werden. Öffne das Album erneut.')}
   }
   if(cancelled())return;
   const c=document.createElement('canvas'),scale=Math.min(1,1080/Math.max(image.naturalWidth,image.naturalHeight));
   c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale));
   c.getContext('2d').drawImage(image,0,0,c.width,c.height);
   const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));
   image.removeAttribute('src');c.width=0;
   if(!blob)throw Error('Vorschau konnte nicht erstellt werden.');
   images.push(blob)
  }
  if(cancelled())return;
  status.textContent='Lokale Vorschau · '+pics.length+(pics.length===1?' Bild':' Bilder');
  const frame=make('iframe',screen);frame.title='Empfängervorschau';
  frame.src='./preview81.html?v=814';
  frame.onload=()=>frame.contentWindow?.postMessage({kind:'film81',data,images},location.origin);
  screen.showModal()
 }
 screen.querySelector('button').onclick=()=>screen.close();
 screen.onclose=()=>screen.querySelector('iframe')?.remove();
 for(const dialog of [studio,screen])dialog.addEventListener('keydown',e=>e.stopPropagation());
 if(new URLSearchParams(location.search).has('demo')){
  const sample=new Image();sample.src='../film-labor/indexprint.jpg';
  sample.decode().then(async()=>{
   const transfer=new DataTransfer(),canvas=document.createElement('canvas');
   const starts=[160,315,446,581,702,824],ends=[280,414,553,669,790,913];
   const columns=[127,347,562,773,983,1194,1409];
   for(let i=0;i<36;i++){
    const row=Math.floor(i/6),col=i%6,x=columns[col]+6,y=starts[row]-col*2+5;
    canvas.width=columns[col+1]-x-6;canvas.height=ends[row]-starts[row]-12;
    canvas.getContext('2d').drawImage(sample,x,y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.94));
    transfer.items.add(new File([blob],'Sommer-'+String(i+1).padStart(2,'0')+'.jpg',{type:'image/jpeg',lastModified:Date.UTC(1998,7,10+Math.floor(i/12),12,i)}))
   }
   if(!atHome||loading)return;
   $('files').files=transfer.files;$('files').dispatchEvent(new Event('change'))
  }).catch(()=>{$('message').textContent='Beispielalbum konnte nicht geladen werden.'})
 }
})();
