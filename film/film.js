'use strict';
(()=>{
 const roll=document.createElement('aside'),studio=document.createElement('dialog'),screen=document.createElement('dialog'),lab=document.createElement('dialog');
 roll.id='roll';roll.hidden=true;studio.id='studio';screen.id='screen81';
 lab.id='filmLab';lab.setAttribute('aria-label','Fotolabor');document.body.append(roll,studio,screen,lab);
 const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
 const filmIcon=icon('M4 5h11v15H4zM6 5V3h7v2M4 8h11M4 17h11M15 9h6v11h-6M18 11h1m-1 3h1m-1 3h1');
 const cross=icon('M6 6l12 12M6 18 18 6');
 roll.innerHTML='<button id="filmActive" aria-label="Film wechseln"></button><div id="rollStrip"></div><div class="filmRow"><button aria-label="Auswahl schließen">'+cross+'</button><strong id="rollCount" aria-live="polite"></strong><button class="primary">Gestalten</button></div><p id="rollHint" role="status"></p>';
 screen.innerHTML='<div class="filmRow"><span>Lokale Vorschau</span><button>Zurück zum Entwurf</button></div>';
 const strip=$('rollStrip'),hint=$('rollHint'),next=roll.querySelector('.primary');
 let draft=null,picking=false,dragKey=null,muted=false,sending=false;
 const selected=()=>draft.picks;
 const make=(tag,container,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;container.append(n);return n};
 function button(parent,title,fn){const b=make('button',parent,title);b.type='button';b.onclick=fn;return b}
 function thumb(parent,p){const img=make('img',parent);img.alt='';img.src=p.url;img.draggable=false;window.BildraumFocus?.apply(img,p);return img}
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
 const prefix='bildraum:films:v1:';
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
  let saved=true;
  try{localStorage.setItem(prefix+id,JSON.stringify(book(id)))}
  catch{saved=false;navNotice('Speicher nicht verfügbar. Änderungen gelten nur in diesem Tab.')}
  if(id===currentFolderId){renderLanding();if(lab.open)renderLab()}
  return saved
 }
 function save(){
  if(!draft)return;
  const item=book(draft.folder).films.find(f=>f.id===draft.id);
  if(!item)return;
  Object.assign(item,{title:draft.title,name:draft.name,message:draft.message,cover:draft.cover,
   cta:draft.cta===true,updatedAt:Date.now(),keys:draft.picks.map(p=>p.key),events:draft.events.map(e=>({...e,keys:[...e.keys]}))});
  write(draft.folder)
 }
 function enabled(){return !!currentFolderId&&book().enabled!==false}
 function sync(){
  const show=enabled();
  for(const bar of [$('gridFilterRail'),$('gridToolsRow')]){
   const toggle=bar.querySelector('.filmKey'),launch=bar.querySelector('.filmStart'),choices=bar.querySelector('.gridFilterChoices');
   if(!toggle||!launch||!choices)continue;
   toggle.hidden=launch.hidden=!show;
   if(bar.classList.contains('film-disabled')===!show)continue;
   bar.classList.toggle('film-disabled',!show);
   if(show){
    choices.append(...bar.querySelectorAll('[data-grid-filter]:not([data-grid-filter="sort"])'));
    choices.hidden=false;
   }else{
    const sort=bar.querySelector('[data-grid-filter="sort"]');
    for(const b of [...choices.children])bar.insertBefore(b,sort);
    choices.hidden=true;
    bar.classList.remove('expanded');toggle.setAttribute('aria-expanded','false');
   }
  }
  $('filmSetting').hidden=atHome||!currentFolderId;
  $('filmEnabled').checked=show;
  $('filmCtaDefault').checked=!!currentFolderId&&book().cta===true;
  if(picking&&!show)pause();renderLanding()
 }
 $('filmEnabled').onchange=()=>{
  if(!currentFolderId)return;
  book().enabled=$('filmEnabled').checked;
  write(currentFolderId);sync()
 };
 $('filmCtaDefault').onchange=()=>{if(currentFolderId){book().cta=$('filmCtaDefault').checked;write(currentFolderId)}};
 function resume(item){
  if(!enabled())return;
  if(lab.open){closeLab(()=>resume(item));return;}
  const photosById=new Map(allPhotos.map(p=>[p.key,p]));
  if(item.keys.some(k=>!photosById.has(k))){
   sheet('Fotos fehlen');
   make('p',studio,'Öffne das vollständige Album oder warte, bis alle Fotos geladen sind. Dein Film bleibt erhalten.');
   button(studio,'Zurück',()=>manager());return
  }
  if(albumLanding)openAlbumGrid(null,'all-photos',false,false);
  draft={...item,cta:item.cta??(book().cta===true),folder:currentFolderId,epoch:selectionEpoch,picks:item.keys.map(k=>photosById.get(k)),
   events:item.events.map(e=>({...e,keys:new Set(e.keys)}))};
  studio.close();picking=true;document.body.classList.add('picking');roll.hidden=false;
  gridFilterPanel='';setGridTagPopup(false);updateGridTools();layout();paint()
 }
 function filmName(item){if(item.title==='Für '+item.name)return item.title;return [item.title,item.name?'für '+item.name:''].filter(Boolean).join(' · ')||'Ohne Titel'}
 function create(photo){
  sheet('Neuer 36er-Film');
  const item={id:crypto.randomUUID(),title:'',name:'',message:'',cover:null,cta:book().cta===true,keys:[],events:[],updatedAt:Date.now()};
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
  if(item.share)button(studio,'Freigabe verwalten',()=>shareResult(item,currentFolderId,()=>manageItem(item)));
  button(studio,'Film duplizieren',()=>{const copy=duplicateFilm(item,crypto.randomUUID());book().films.push(copy);write(currentFolderId);manager()});
  button(studio,item.archived?'Aus Archiv holen':'Film archivieren',()=>{
   item.archived=!item.archived;write(currentFolderId);manager()
  });
  if(item.keys.length){button(studio,'Empfängervorschau',()=>previewItem(item));button(studio,'Kontaktbogen herunterladen',()=>contactItem(item));}
  const removeDraft=button(row,'Film löschen',()=>{
   sheet('Film löschen?');
   make('p',studio,filmName(item)+' wird gelöscht. Alle Fotos bleiben im Album.');
   button(studio,'Abbrechen',()=>manager());
   button(studio,'Entwurf löschen',()=>{
    book().films=book().films.filter(f=>f.id!==item.id);write(currentFolderId);
    if(draft?.id===item.id){if(picking)pause();draft=null}
    manager()
   })
  });
  removeDraft.disabled=!!item.share;
  if(item.share)make('p',studio,'Die veröffentlichte Kopie bleibt unverändert. Beende die Freigabe, bevor du den Entwurf löschst.');
  button(row,'Speichern',()=>{
   if(!name.value.trim()||!title.value.trim()){(!name.value.trim()?name:title).focus();return}
   Object.assign(item,edit,{updatedAt:Date.now()});write(currentFolderId);
   if(draft?.id===item.id){Object.assign(draft,edit);if(picking)paint()}
   manager()
  }).className='primary'
 }
 // The album widget and full-screen lab use the same local film records.
 function duplicateFilm(item,id){
  const copy={...item,id,title:(item.title||'Film').slice(0,62)+' (Kopie)',keys:[...item.keys],events:item.events.map(e=>({...e,keys:[...e.keys]})),updatedAt:Date.now(),archived:false};
  delete copy.share;return copy
 }
 function filmGroups(items){
  const ordered=items.slice().reverse().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
  return {drafts:ordered.filter(f=>!f.archived&&!f.share),shared:ordered.filter(f=>!f.archived&&f.share),archive:ordered.filter(f=>f.archived)}
 }
 function coverFor(item){return allPhotos.find(p=>p.key===(item.cover||item.keys[0]))||allPhotos.find(p=>item.keys.includes(p.key))}
 function envelope(parent,item){
  const card=make('div',parent);card.className='film-envelope';
  const band=make('span',card,'BILDRAUM');band.className='film-envelope-band';
  band.style.background=['#a9332c','#375d60','#496382','#8a6336'][[...item.id].reduce((n,c)=>n+c.charCodeAt(0),0)%4];
  make('small',card,'FOTOENTWICKLUNG');
  const name=make('strong',card,item.name||'Deine Momente');name.className='film-envelope-name';
  const image=coverFor(item);
  if(image?.url){const art=thumb(card,image);art.loading='lazy'}else{const art=make('span',card);art.className='film-envelope-placeholder';art.innerHTML=filmIcon}
  make('small',card,item.keys.length+' Aufnahmen');
  return card
 }
 function statusFor(item){return item.share?.url?'Freigabe aktiv':item.share?'Freigabe prüfen':'Entwurf'}
 function progress(parent,item){
  const count=make('span',parent,item.keys.length+' von 36 Momenten');count.className='film-lab-meta';
  const bar=make('progress',parent);bar.max=36;bar.value=item.keys.length;bar.setAttribute('aria-label','Ausgewählte Fotos')
 }
 function labAction(parent,label,fn,graphic){
  const b=button(parent,'',fn);b.innerHTML=icon(graphic);b.setAttribute('aria-label',label);b.title=label;return b
 }
 function renderLab(){
  if(!lab.open)return;
  const position=lab.scrollTop;
  lab.replaceChildren();
  const head=make('header',lab);head.className='film-lab-heading';
  labAction(head,'Zurück',()=>closeLab(),'m15 6-6 6 6 6');make('h1',head,'Fotolabor');
  labAction(head,'Neuer Film',()=>create(),'M12 5v14M5 12h14');
  const content=make('div',lab);content.className='film-lab-content';
  const {drafts,shared,archive}=filmGroups(book().films);
  function group(title,items){
   if(!items.length)return;
   make('h2',content,title);
   for(const item of items){
    const row=make('article',content);row.className='film-lab-row';
    const main=button(row,'',()=>item.archived?manageItem(item):item.share?shareResult(item,currentFolderId,()=>manager()):resume(item));main.className='film-lab-main';
    envelope(main,item);const copy=make('span',main);copy.className='film-lab-copy';
    make('strong',copy,item.title||filmName(item));
    if(item.share){make('span',copy,item.keys.length+' Aufnahmen');make('span',copy,statusFor(item)).className='film-lab-status'}
    else progress(copy,item);
    if(item.archived)make('span',copy,'Archiviert').className='film-lab-meta';
    labAction(row,'Optionen für '+filmName(item),()=>manageItem(item),'M5 12h.01M12 12h.01M19 12h.01');
   }
  }
  group('In Arbeit',drafts);group('Freigegebene Filme',shared);group('Archiv',archive);
  if(!drafts.length&&!shared.length&&!archive.length){make('h2',content,'Erinnerungen zum Verschicken');make('p',content,'Wähle bis zu 36 besondere Momente und überrasche jemanden mit einem persönlichen Film.')}
  button(content,'+ Neuer Film',()=>create()).className='film-lab-create';
  lab.scrollTop=position
 }
 function hideLab(){if(lab.open)lab.close()}
 function closeLab(after){
  const finish=()=>{hideLab();after?.()};
  if(BildraumHistory.close('film-lab',finish))return;
  finish()
 }
 function openLab(replay=false){
  if(!enabled()||loading)return;
  if(studio.open)studio.close();
  const wasOpen=lab.open;
  if(!wasOpen){
   if(!replay)BildraumHistory.enter('film-lab',()=>{if(studio.open)studio.close();hideLab()},()=>openLab(true));
   lab.showModal();
  }
  renderLab();if(!wasOpen)lab.querySelector('button')?.focus({preventScroll:true})
 }
 lab.addEventListener('cancel',e=>{e.preventDefault();closeLab()});
 let landingSignature='';
 function renderLanding(){
  const section=$('albumFilmSection'),widget=$('albumFilmWidget');
  if(!section||!widget)return;
  const visible=enabled()&&albumLanding&&!atHome&&!loading&&albumSectionEnabled('albumFilmSection');
  section.hidden=!visible;
  if(!visible){landingSignature='';widget.replaceChildren();return;}
  const {drafts,shared,archive}=filmGroups(book().films);
  const items=drafts.length?drafts:shared;
  const signature=JSON.stringify([currentFolderId,drafts.map(f=>[f.id,f.title,f.name,f.keys.length,coverFor(f)?.url]),shared.map(f=>[f.id,f.title,f.name,f.keys.length,f.share?.url,coverFor(f)?.url]),archive.length]);
  if(signature===landingSignature)return;
  landingSignature=signature;widget.replaceChildren();
  if(!items.length){
   const teaser=button(widget,'',()=>create());teaser.className='film-widget-card';
   envelope(teaser,{id:'empty',name:'Für dich',keys:[]});
   const copy=make('span',teaser);copy.className='film-widget-copy';make('strong',copy,'Erinnerungen zum Verschicken');
   make('span',copy,'Bis zu 36 besondere Momente. Ein persönlicher Film.');
   make('span',copy,'Film erstellen →').className='film-widget-link';return
  }
  const rail=make('div',widget);rail.className='film-widget-rail';
  for(const item of items.slice(0,6)){
   const card=button(rail,'',()=>item.share?shareResult(item,currentFolderId,()=>openLab()):resume(item));card.className='film-widget-card';
   envelope(card,item);
   const copy=make('span',card);copy.className='film-widget-copy';
   make('strong',copy,item.title||filmName(item));
   if(item.share){make('span',copy,item.keys.length+' Aufnahmen');make('span',copy,statusFor(item)).className='film-widget-link'}
   else{progress(copy,item);make('span',copy,'Weitergestalten →').className='film-widget-link'}
  }
  const foot=make('div',widget);foot.className='film-widget-footer';
  button(foot,'+ Neuer Film',()=>create());
  button(foot,'Alle Filme · '+(drafts.length+shared.length+archive.length)+' →',()=>openLab())
 }
 $('albumFilmAll').onclick=()=>openLab();
 function manager(photo=null){
  if(!enabled())return;
  if(!photo){openLab();return;}
  sheet('Zum 36er-Film hinzufügen');
  if(photo)thumb(studio,photo).className='addThumb';
  make('p',studio,photo?'Wähle einen Film aus diesem Album.':'Entwürfe für dieses Album werden in diesem Browser gespeichert.');
  for(const item of book().films.filter(f=>!f.archived)){
   const row=make('div',studio);row.className='draftRow';
   const duplicate=photo&&item.keys.includes(photo.key),full=photo&&item.keys.length>=36;
   const b=button(row,'',()=>photo?addTo(item,photo):resume(item));
   b.disabled=!!(duplicate||full);
   make('strong',b,item.title);
   make('span',b,[item.name,item.keys.length+' / 36',item.share?.url?'Freigabe aktiv':item.share?'Freigabe prüfen':'',duplicate?'Schon enthalten':full?'Voll':picking&&draft.id===item.id?'Aktiv':''].filter(Boolean).join(' · '));
   if(!photo){
    const edit=button(row,'',()=>manageItem(item));
    edit.setAttribute('aria-label',filmName(item)+' bearbeiten');
    edit.innerHTML=icon('M4 20l5-1 12-12-4-4L5 15zM14 6l4 4')
   }
  }
  button(studio,'+ Neuer Film',()=>create(photo)).className='primary'
 }
 window.BildraumFilms={enabled,sync,renderLanding,openLab,add:photo=>manager(photo),icon:filmIcon};
 function enter(){
  if(!enabled())return;
  let skip=false;try{skip=localStorage.getItem('bildraum:filmIntro')==='off'}catch{}
  if(book().films.length||skip){manager();return}
  sheet('Dein persönlicher Film');
  make('p',studio,'Lege für jede Person einen eigenen Film an. Wähle 1 bis 36 Fotos und gestalte die Fototüte. Die Vorschau bleibt lokal.');
  const label=make('label',studio),check=make('input',label);check.type='checkbox';label.append(' Nicht mehr anzeigen');
  button(studio,'Film zusammenstellen',()=>{if(check.checked)try{localStorage.setItem('bildraum:filmIntro','off')}catch{}create()}).className='primary'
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
  const status=make('p',studio,'Deine Vorschau bleibt lokal. Beim Versenden wird nur eine verschlüsselte Kopie der ausgewählten Bilder erstellt.');status.setAttribute('role','status');
  const row=make('div',studio);row.className='filmRow';
  button(row,'Zur Auswahl',()=>studio.close());
  function validate(){
   status.className='error';
   if(!name.value.trim()||!title.value.trim()){personal.open=true;status.textContent='Bitte Name und Filmtitel eintragen.';(!name.value.trim()?name:title).focus();return false}
   if(draft.events.some(e=>!e.title.trim()||!e.keys.size)){group.open=true;status.textContent='Jeder Moment braucht einen Titel und mindestens ein Bild.';return false}
   status.className='';save();return true
  }
  const preview=button(row,'Vorschau',async()=>{
   if(!validate())return;
   preview.disabled=send.disabled=true;
   try{await showPreview(status)}catch(e){status.className='error';status.textContent=e.message}
   finally{preview.disabled=send.disabled=false}
  });
  const item=book(draft.folder).films.find(f=>f.id===draft.id);
  const send=button(row,item?.share?'Freigabe verwalten':'Film versenden',()=>{
   if(!validate())return;
   if(item.share)shareResult(item,draft.folder,design);else confirmSend(item)
  });send.className='primary'

 }
 next.onclick=design;
 let token=0;
 studio.onclose=()=>{token++;if(contactURL){URL.revokeObjectURL(contactURL);contactURL=''}if(picking&&draft){save();$('filmActive').textContent=filmName(draft)}};
 function filmData(pics,cta,source=draft){
  const focus=pics.map(p=>{const f=window.BildraumFocus?.pointFor(p);return f?{x:f.x,y:f.y}:null});
  return {...(focus.some(Boolean)?{focus}:{}),recipient:source.name.trim(),title:source.title.trim(),message:source.message.trim(),cover:Math.max(0,pics.findIndex(p=>p.key===source.cover)),cta:cta===true,events:source.events.map(e=>({title:e.title,description:e.description,frames:pics.flatMap((p,i)=>(e.keys instanceof Set?e.keys.has(p.key):e.keys.includes(p.key))?[i]:[])})).filter(e=>e.title.trim()&&e.frames.length)}
 }
 async function collectPhotos(pics,status,cancelled,forShare=false){
  const images=[];
  for(const [i,p] of pics.entries()){
   if(cancelled())return;
   status.textContent=(forShare?'Film wird vorbereitet · ':'Vorschau wird vorbereitet · ')+(i+1)+' / '+pics.length;
   const image=new Image();
   try{
    const src=await resolveScreen(p);if(!src&&p.driveId&&!p.thumb)throw Error('Keine Vorschau');image.src=src||p.url;await image.decode()
   }catch{
    try{if(p.driveId&&!p.thumb)throw Error('Keine Vorschau');image.src=p.url;await image.decode()}catch{throw Error('Bild '+(i+1)+' konnte nicht geladen werden. Öffne das Album erneut.')}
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
  return cancelled()?null:images
 }
 async function showPreview(status,pics=[...selected()],data=filmData(pics,draft.cta)){
  const request=++token,epoch=selectionEpoch;
  const cancelled=()=>request!==token||!studio.open||epoch!==selectionEpoch;
  const images=await collectPhotos(pics,status,cancelled);
  if(!images||cancelled())return;
  if(cancelled())return;
  status.textContent='Lokale Vorschau · '+pics.length+(pics.length===1?' Bild':' Bilder');
  const frame=make('iframe',screen);frame.title='Empfängervorschau';
  frame.src='./film/preview.html';
  frame.onload=()=>frame.contentWindow?.postMessage({kind:'film81',data,images},location.origin);
  screen.showModal()
 }
 function itemPhotos(item){
  const lookup=new Map(allPhotos.map(p=>[p.key,p]));
  const pics=item.keys.map(k=>lookup.get(k));
  return pics.length&&pics.every(Boolean)?pics:null
 }
 async function previewItem(item){
  if(item.share?.url){shareResult(item,currentFolderId,()=>manageItem(item));return}
  sheet('Empfängervorschau');const status=make('p',studio,'Vorschau wird vorbereitet …');status.setAttribute('role','status');
  button(studio,'Zurück',()=>manageItem(item));
  const pics=itemPhotos(item);
  if(!pics){status.textContent='Einige Fotos fehlen. Öffne das vollständige Album.';return}
  try{await showPreview(status,pics,filmData(pics,item.cta,item))}catch(e){status.textContent=e.message}
 }
 let contactURL='';
 async function contactItem(item){
  sheet('Kontaktbogen');const status=make('p',studio,'Kontaktbogen wird vorbereitet …');status.setAttribute('role','status');
  button(studio,'Zurück',()=>manageItem(item));
  const pics=itemPhotos(item),request=++token,epoch=selectionEpoch;
  if(!pics){status.textContent='Einige Fotos fehlen. Öffne das vollständige Album.';return}
  const cancelled=()=>request!==token||epoch!==selectionEpoch||!studio.open;
  try{
   const images=await collectPhotos(pics,status,cancelled);if(!images||cancelled())return;
   const cols=Math.ceil(Math.sqrt(images.length)),rows=Math.ceil(images.length/cols),canvas=document.createElement('canvas');
   canvas.width=1800;canvas.height=1200;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#faf9f7';ctx.fillRect(0,0,1800,1200);ctx.fillStyle='#252525';ctx.font='36px sans-serif';ctx.fillText('BILDRAUM · '+item.title,32,55,1720);
   const w=1736/cols,h=1080/rows;
   for(const [i,blob] of images.entries()){
    if(cancelled())return;
    const url=URL.createObjectURL(blob),image=new Image();
    try{image.src=url;await image.decode();const scale=Math.min((w-16)/image.naturalWidth,(h-32)/image.naturalHeight);const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale,x=32+i%cols*w,y=88+Math.floor(i/cols)*h;ctx.drawImage(image,x+(w-iw)/2,y+(h-32-ih)/2,iw,ih);ctx.font='20px sans-serif';ctx.fillText(String(i+1).padStart(2,'0'),x+10,y+h-8)}finally{URL.revokeObjectURL(url)}
   }
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));canvas.width=0;
   if(!blob||cancelled())return;
   if(contactURL)URL.revokeObjectURL(contactURL);contactURL=URL.createObjectURL(blob);
   status.textContent='Dein Kontaktbogen ist bereit.';
   const link=make('a',studio,'Kontaktbogen speichern');link.href=contactURL;link.download='Bildraum-Kontaktbogen.jpg';
  }catch(e){status.textContent=e.message||'Kontaktbogen konnte nicht erstellt werden.'}
 }
 const apiKeyStorage='bildraum.film.publicApiKey.v1';
 function readApiKey(){try{return localStorage.getItem(apiKeyStorage)||''}catch{return ''}}
 function shareResult(item,folder,back){
  sheet(item.share?.url?'Dein Film ist bereit':'Freigabe prüfen');
  const shared=item.share;
  if(!shared){back();return}
  make('p',studio,shared.url?'Kopiere den Link und sende ihn an '+item.name+'. Jede Person mit dem vollständigen Link kann den Film ansehen.':'Eine Filmdatei wurde angelegt, aber der Versand nicht bestätigt. Beende die Freigabe, bevor du es erneut versuchst.');
  if(shared.url){
   const label=make('label',studio,'Filmlink'),input=make('input',label);input.readOnly=true;input.value=shared.url;
   const row=make('div',studio);row.className='filmRow';
   button(row,'Link kopieren',async()=>{try{await navigator.clipboard.writeText(input.value);notice.textContent='Link kopiert.'}catch{input.focus();input.select();notice.textContent='Link auswählen und kopieren.'}}).className='primary';
   const open=make('a',row,'Empfängervorschau');open.href=shared.url;open.target='_blank';open.rel='noopener noreferrer';
  }
  const notice=make('p',studio,'');notice.setAttribute('role','status');
  button(studio,'Zurück',back);
  const revoke=button(studio,'Freigabe beenden',async()=>{
   if(!confirm('Freigabe dieses Films beenden? Der Link wird ungültig. Originalfotos und Entwurf bleiben erhalten.'))return;
   revoke.disabled=true;
   try{
    await window.BildraumDrive.authorizeFilm();
    await window.BildraumDrive.revokeFilmFile(shared);
    delete item.share;write(folder);back()
   }catch(e){notice.textContent=e.message;notice.className='error';revoke.disabled=false}
  });
  void window.BildraumDrive.prepareFilmAuth().catch(e=>{notice.textContent=e.message});
 }
 function confirmSend(item){
  if(!item||!draft)return;
  save();sheet('Film versenden');
  const folder=draft.folder,pics=[...selected()],epoch=draft.epoch;
  make('p',studio,draft.name+' · '+pics.length+' '+(pics.length===1?'Foto':'Fotos'));
  const check=make('label',studio);check.className='filmCheck';
  const cta=make('input',check);cta.type='checkbox';cta.checked=draft.cta===true;
  make('span',check,'Bildraum-Einladung (CTA) am Ende mitschicken');
  make('p',studio,'Nur diese Fotos und die Texte des Films werden verschlüsselt in deinem Google Drive abgelegt. Jede Person mit dem vollständigen Link kann den Film öffnen. Du kannst die Freigabe später beenden.');
  const setup=make('details',studio);setup.open=!readApiKey();make('summary',setup,'Einmalige Google-Drive-Einrichtung');
  make('p',setup,'Für den Empfang ohne Google-Anmeldung brauchst du einen öffentlichen, auf Bildraum und die Drive API eingeschränkten Browser-API-Schlüssel. Kein OAuth-Client-Secret.');
  const instructions=make('a',setup,'API-Schlüssel in Google Cloud verwalten');instructions.href='https://console.cloud.google.com/apis/credentials';instructions.target='_blank';instructions.rel='noopener noreferrer';
  const keyLabel=make('label',setup,'Google-Drive-Browser-API-Schlüssel'),keyInput=make('input',keyLabel);keyInput.value=readApiKey();keyInput.autocomplete='off';keyInput.spellcheck=false;keyInput.placeholder='AIza…';
  make('p',setup,'Website-Einschränkung: https://jnhell.github.io/* · API-Einschränkung: Google Drive API. Der öffentliche Schlüssel wird als Teil des Filmlinks mitgegeben.');
  const status=make('p',studio,'');status.setAttribute('role','status');
  const row=make('div',studio);row.className='filmRow';
  const back=button(row,'Zurück',design);
  const publish=button(row,'Filmlink erstellen',async()=>{
   if(sending||epoch!==selectionEpoch||currentFolderId!==folder)return;
   const api=keyInput.value.trim();
   if(!BildraumFilmShare.apiOk(api)){setup.open=true;status.textContent='Bitte gib einen gültigen Browser-API-Schlüssel ein.';keyInput.focus();return}
   draft.cta=cta.checked;save();
   const data=filmData(pics,cta.checked),drive=window.BildraumDrive;
   let file=null;
   sending=true;status.className='';status.textContent='Google Drive wird verbunden …';
   const controls=[...studio.querySelectorAll('button,input,textarea')];controls.forEach(b=>b.disabled=true);
   try{
    await drive.authorizeFilm();
    if(epoch!==selectionEpoch||currentFolderId!==folder||!studio.open)throw Error('Filmversand abgebrochen.');
    const images=await collectPhotos(pics,status,()=>!studio.open||epoch!==selectionEpoch,true);
    if(!images)throw Error('Filmversand abgebrochen.');
    status.textContent='Film wird verschlüsselt …';
    const sealed=await BildraumFilmShare.seal(data,images);
    file=await drive.createFilmFile();item.share={...file};if(!write(folder))throw Error('Freigabe kann nicht sicher auf diesem Gerät gespeichert werden.');
    status.textContent='Verschlüsselte Filmdatei wird hochgeladen …';
    const uploaded=await drive.publishFilmFile(file,sealed.blob);
    const details={...uploaded,secret:sealed.key,api};
    status.textContent='Empfänger-Link wird geprüft …';
    await BildraumFilmShare.unseal(await BildraumFilmShare.download(details,AbortSignal.timeout(60000)),sealed.key);
    item.share={...file,url:BildraumFilmShare.link(new URL('./film/preview.html',location.href),details)};item.updatedAt=Date.now();
    if(!write(folder))throw Error('Freigabe kann nicht sicher gespeichert werden.');
    try{localStorage.setItem(apiKeyStorage,api)}catch{}
    shareResult(item,folder,design)
   }catch(e){
    let cleanup='';
    if(file){try{await drive.revokeFilmFile(file);delete item.share;write(folder)}catch{item.share={...file};write(folder);cleanup=' Die angelegte Datei konnte nicht entfernt werden. Beende die Freigabe unter „Freigabe verwalten“. '}}
    status.className='error';status.textContent=e.message+cleanup;
    if(item.share){sheet('Freigabe prüfen');make('p',studio,status.textContent);button(studio,'Freigabe verwalten',()=>shareResult(item,folder,design))}
   }finally{sending=false;controls.forEach(b=>b.disabled=false)}
  });publish.className='primary';
  void window.BildraumDrive.prepareFilmAuth().catch(e=>{status.textContent=e.message})
 }
 studio.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
 screen.querySelector('button').onclick=()=>screen.close();
 screen.onclose=()=>screen.querySelector('iframe')?.remove();
 for(const dialog of [studio,screen,lab])dialog.addEventListener('keydown',e=>e.stopPropagation());
})();
