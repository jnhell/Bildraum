'use strict';
(()=>{
 const roll=document.createElement('aside'),studio=document.createElement('dialog'),screen=document.createElement('dialog'),lab=document.createElement('dialog');
 roll.id='roll';roll.hidden=true;studio.id='studio';screen.id='screen81';
 lab.id='filmLab';lab.setAttribute('aria-label','Fotolabor');document.body.append(roll,studio,screen,lab);
 const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
 const filmIcon=icon('M4 5h11v15H4zM6 5V3h7v2M4 8h11M4 17h11M15 9h6v11h-6M18 11h1m-1 3h1m-1 3h1');
 const cross=icon('M6 6l12 12M6 18 18 6');
 roll.innerHTML='<div class="film-pick-head"><span id="filmActive"></span><strong id="rollCount" aria-live="polite"></strong></div><div class="filmRow"><button aria-label="Auswahl abbrechen">'+cross+'</button><button class="primary">Auswahl bestätigen</button></div><p id="rollHint" role="status"></p>';
 screen.innerHTML='<div class="filmRow"><span>Lokale Vorschau</span><button>Zurück zum Entwurf</button></div>';
 const hint=$('rollHint'),next=roll.querySelector('.primary');
 let draft=null,picking=false,sending=false,studioBack=null,cancelFilmDrag=null;
 const selected=()=>draft.picks;
 const make=(tag,container,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;container.append(n);return n};
 function button(parent,title,fn){const b=make('button',parent,title);b.type='button';b.onclick=fn;return b}
 function thumb(parent,p){const img=make('img',parent);img.alt='';img.src=p.url;img.draggable=false;window.BildraumFocus?.apply(img,p);return img}
 function sheet(title){
  cancelFilmDrag?.();cancelFilmDrag=null;studioBack=null;token++;
  delete studio.dataset.design;studio.className='';studio.replaceChildren();studio.setAttribute('aria-label',title);
  const row=make('div',studio);row.className='filmRow';make('h2',row,title);
  const b=button(row,'',()=>closeFilm());b.innerHTML=cross;b.setAttribute('aria-label','Schließen');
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
   cta:draft.cta===true,setupComplete:draft.setupComplete===true,setupStep:draft.setupStep||0,updatedAt:Date.now(),keys:draft.picks.map(p=>p.key),events:draft.events.map(e=>({...e,keys:[...e.keys]}))});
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
    const reset=bar.querySelector('.grid-filter-reset');
    for(const b of [...choices.children])bar.insertBefore(b,reset);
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
 function hasSetup(item){
  return item.setupComplete??!!(item.share||item.cover||item.message||item.events?.length)
 }
 function attach(item){
  const photosById=new Map(allPhotos.map(p=>[p.key,p]));
  if(item.keys.some(k=>!photosById.has(k))){
   sheet('Fotos fehlen');
   make('p',studio,'Öffne das vollständige Album oder warte, bis alle Fotos geladen sind. Dein Film bleibt erhalten.');
   button(studio,'Zurück',()=>openLab());return false
  }
  draft={...item,setupComplete:hasSetup(item),cta:item.cta??(book().cta===true),folder:currentFolderId,epoch:selectionEpoch,
   picks:item.keys.map(k=>photosById.get(k)),events:(item.events||[]).map(e=>({...e,keys:new Set(e.keys)}))};
  return true
 }
 function resume(item){
  if(!enabled())return;
  if(BildraumHistory.includes('film-overview')){closeFilm(()=>resume(item));return}
  if(studio.open)studio.close();
  if(lab.open){closeLab(()=>resume(item));return}
  if(albumLanding)openAlbumGrid(null,'all-photos',false,false);
  if(!attach(item))return;
  picking=true;document.body.classList.add('picking');roll.hidden=false;
  gridFilterPanel='';setGridTagPopup(false);updateGridTools();layout();paint()
 }
 function filmName(item){if(item.title==='Für '+item.name)return item.title;return [item.title,item.name?'für '+item.name:''].filter(Boolean).join(' · ')||'Neuer Film'}
 function create(photo){
  if(!enabled())return;
  const item={id:crypto.randomUUID(),title:'',name:'',message:'',cover:null,cta:book().cta===true,keys:photo?[photo.key]:[],events:[],setupComplete:false,setupStep:0,updatedAt:Date.now()};
  book().films.push(item);write(currentFolderId);resume(item)
 }
 function addTo(item,photo){
  if(!enabled()||item.keys.includes(photo.key)||item.keys.length>=36)return;
  if(picking&&draft.id===item.id){togglePhoto(photo);return}
  else{item.keys.push(photo.key);write(currentFolderId)}
  studio.close();navNotice('Hinzugefügt · '+filmName(item)+' · '+item.keys.length+' / 36')
 }
 const filmIcons={
  edit:'M4 20l5-1 12-12-4-4L5 15zM14 6l4 4', photos:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 8h.01',
  order:'M4 6h12M4 12h12M4 18h12M19 4v16m-3-3 3 3 3-3',
  envelope:'M3 5h18v14H3zM3 5l9 8 9-8', cover:'M3 4h18v16H3zM3 16l6-6 4 4 3-3 5 5',
  moments:'M4 5h3M4 12h3M4 19h3M10 5h10M10 12h7M10 19h10',
  eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  copy:'M8 8h12v12H8zM4 16V4h12',archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', share:'M8 12l8-5M8 12l8 5M6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'
 };
 function action(parent,label,graphic,fn,detail='',arrow=false){
  const b=button(parent,'',fn);b.className='film-action';
  const symbol=make('span',b);symbol.className='film-action-icon';symbol.innerHTML=icon(graphic);
  const copy=make('span',b);copy.className='film-action-copy';make('strong',copy,label);
  if(detail)make('small',copy,detail);
  if(arrow){const chevron=make('span',b);chevron.className='film-action-chevron';chevron.innerHTML=icon('m9 6 6 6-6 6')}
  return b
 }
 function manageItem(item){
  sheet(item.title||'Filmoptionen');studio.className='film-options';
  const main=make('div',studio);main.className='film-action-group';
  action(main,'Film öffnen',filmIcons.edit,()=>openFilm(item),'Fotos und Gestaltung',true).classList.add('film-action-emphasis');
  if(item.share)action(main,'Freigabe verwalten',filmIcons.share,()=>shareResult(item,currentFolderId,()=>manageItem(item)));
  if(item.keys.length){action(main,'Empfängervorschau',filmIcons.eye,()=>previewItem(item));action(main,'Kontaktbogen speichern',filmIcons.download,()=>contactItem(item));}
  const group=make('div',studio);group.className='film-action-group';
  action(group,'Film duplizieren',filmIcons.copy,()=>{const copy=duplicateFilm(item,crypto.randomUUID());book().films.push(copy);write(currentFolderId);studio.close()});
  action(group,item.archived?'Aus Archiv holen':'Film archivieren',filmIcons.archive,()=>{
   item.archived=!item.archived;write(currentFolderId);studio.close()
  });
  const destructive=make('div',studio);destructive.className='film-action-group';
  const removeDraft=action(destructive,'Film löschen',filmIcons.trash,()=>{
   sheet('Film löschen?');
   make('p',studio,filmName(item)+' wird gelöscht. Alle Fotos bleiben im Album.');
   const row=make('div',studio);row.className='filmRow';
   button(row,'Abbrechen',()=>manageItem(item));
   button(row,'Film löschen',()=>{
    book().films=book().films.filter(f=>f.id!==item.id);write(currentFolderId);
    if(draft?.id===item.id){if(picking)pause();draft=null}
    studio.close()
   }).className='film-danger'
  });
  removeDraft.classList.add('film-danger');removeDraft.disabled=!!item.share;
  if(item.share)make('p',studio,'Zum Löschen zuerst die Freigabe beenden.').className='film-menu-note';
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
 function stackPhotos(item){
  const lookup=new Map(allPhotos.map(p=>[p.key,p]));
  const photos=item?[coverFor(item),...item.keys.map(k=>lookup.get(k))]:allPhotos;
  const seen=new Set(),result=[];
  for(const p of photos){
   if(!p?.url||seen.has(p.key))continue;
   seen.add(p.key);result.push(p);if(result.length===3)break
  }
  return result
 }
 function photoPile(parent,item){
  const pile=make('span',parent);pile.className='film-photo-pile';pile.setAttribute('aria-hidden','true');
  const photos=stackPhotos(item);
  // Fill missing layers with the backs of prints, never duplicate the same photograph.
  for(let layer=2;layer>=0;layer--){
   const frame=make('span',pile);frame.className='film-pile-print film-pile-layer-'+layer;
   if(photos[layer]){const img=thumb(frame,photos[layer]);img.loading='lazy'}
   else if(layer===0){frame.innerHTML=filmIcon}
  }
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
    const main=button(row,'',()=>openFilm(item));main.className='film-lab-main';
    photoPile(main,item);const copy=make('span',main);copy.className='film-lab-copy';
    if(item.name)make('span',copy,item.name).className='film-widget-recipient';
   make('strong',copy,item.title||'Neuer Film');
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
  const items=[...drafts,...shared];
  const signature=JSON.stringify([currentFolderId,drafts.map(f=>[f.id,f.title,f.name,f.keys.length,stackPhotos(f).map(p=>p.url)]),shared.map(f=>[f.id,f.title,f.name,f.keys.length,f.share?.url,stackPhotos(f).map(p=>p.url)]),archive.length,items.length?null:stackPhotos(null).map(p=>p.url)]);
  if(signature===landingSignature)return;
  landingSignature=signature;widget.replaceChildren();
  if(!items.length){
   const teaser=button(widget,'',()=>create());teaser.className='film-widget-card';
   photoPile(teaser,null);
   const copy=make('span',teaser);copy.className='film-widget-copy';make('strong',copy,'Erinnerungen zum Verschicken');
   make('span',copy,'Film erstellen →').className='film-widget-link';return
  }
  const rail=make('div',widget);rail.className='film-widget-rail';
  for(const item of items.slice(0,3)){
   const card=button(rail,'',()=>openFilm(item));card.className='film-widget-card';
   photoPile(card,item);
   const copy=make('span',card);copy.className='film-widget-copy';
   if(item.name)make('span',copy,item.name).className='film-widget-recipient';
   make('strong',copy,item.title||'Neuer Film');
   if(item.share)make('span',copy,statusFor(item)).className='film-widget-link';
   else make('span',copy,'Film öffnen →').className='film-widget-link';
  }
  if(items.length>1)rail.classList.add('film-widget-multi');
  if(items.length>3){const more=button(rail,'',()=>openLab());more.className='film-widget-card film-widget-more';make('strong',more,'Alle '+items.length+' Filme ansehen');make('span',more,'→');}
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
   const b=button(row,'',()=>photo?addTo(item,photo):openFilm(item));
   b.disabled=!!(duplicate||full);
   make('strong',b,item.title||'Neuer Film');
   make('span',b,[item.name,item.keys.length+' / 36',item.share?.url?'Freigabe aktiv':item.share?'Freigabe prüfen':'',duplicate?'Schon enthalten':full?'Voll':picking&&draft.id===item.id?'Aktiv':''].filter(Boolean).join(' · '));
   if(!photo){
    const edit=button(row,'',()=>manageItem(item));
    edit.setAttribute('aria-label',filmName(item)+' bearbeiten');
    edit.innerHTML=icon('M4 20l5-1 12-12-4-4L5 15zM14 6l4 4')
   }
  }
  button(studio,'+ Neuer Film',()=>create(photo)).className='primary'
 }
 window.BildraumFilms={enabled,sync,renderLanding,openLab,add:photo=>picking?togglePhoto(photo):manager(photo),icon:filmIcon};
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
  const reset=bar.querySelector('.grid-filter-reset'),sort=bar.querySelector('[data-grid-filter="sort"]');
  if(reset&&sort)bar.insertBefore(reset,sort);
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
  const keys=new Set(picking?selected().map(p=>p.key):[]);
  for(const [key,tile] of tileMap){
   delete tile.dataset.frame;
   if(keys.has(key))tile.dataset.filmSelected='';else delete tile.dataset.filmSelected;
   if(picking)tile.setAttribute('aria-pressed',String(keys.has(key)));else tile.removeAttribute('aria-pressed')
  }
 }
 new MutationObserver(()=>{if(picking)paintTiles()}).observe(grid,{childList:true});
 function togglePhoto(p){
  const i=selected().findIndex(q=>q.key===p.key);
  if(i>=0){
   selected().splice(i,1);
  }else if(selected().length<36)selected().push(p);
  else{hint.textContent='Der Film ist voll. Entferne zuerst ein Bild.';return}
  paint()
 }
 function paint(){
  $('filmActive').textContent=draft.title||'Neuer Film';paintTiles();
  $('rollCount').textContent=selected().length+' / 36';next.disabled=!selected().length;
  hint.textContent='Tippe auf die Fotos, die in deinen Film sollen.'
 }
 grid.addEventListener('click',e=>{
  if(!picking)return;
  const p=gridOriginals.get(e.target.closest('.tile'))?.p;
  if(!p)return;
  e.preventDefault();e.stopImmediatePropagation();togglePhoto(p)
 },true);
 sync();
 roll.querySelector('.filmRow button').onclick=()=>{const item=draftItem();pause();if(item&&hasSetup(item))openFilm(item);else openLab()};
 new MutationObserver(()=>{if(picking&&(atHome||active||albumLanding||draft.folder!==currentFolderId||draft.epoch!==selectionEpoch)){picking=false;roll.hidden=true;document.body.classList.remove('picking');paintTiles()}}).observe(document.body,{attributes:true,attributeFilter:['class']});
 function field(parent,label,target,key,max,multi=false){
  const line=make('label',parent,label),input=make(multi?'textarea':'input',line);
  input.maxLength=max;input.value=target[key]||'';input.oninput=()=>{target[key]=input.value};return input
 }
 function choices(parent,chosen,change){
  const shelf=make('div',parent);shelf.className='choices';
  function refresh(){selected().forEach((p,i)=>shelf.children[i].setAttribute('aria-pressed',String(chosen(p.key))))}
  selected().forEach((p,i)=>{
   const b=button(shelf,'',()=>{change(p.key);refresh()});b.setAttribute('aria-label','Bild '+(i+1));thumb(b,p)
  });refresh();return shelf
 }
 function draftItem(){return draft&&book(draft.folder).films.find(f=>f.id===draft.id)}
 function hideStudio(){
  cancelFilmDrag?.();cancelFilmDrag=null;studioBack=null;token++;
  if(screen.open)screen.close();
  if(studio.open)studio.close()
 }
 function closeFilm(after){
  if(sending)return;
  const finish=()=>{hideStudio();after?.()};
  if(BildraumHistory.closeTree('film-overview',finish))return;
  finish()
 }
 function filmSubpage(render,back=overview){
  BildraumHistory.enter('film-page',back,render);render()
 }
 function returnToOverview(){
  if(BildraumHistory.backTo('film-overview',overview))return;
  overview()
 }
 function backFilmPage(back=overview){
  if(BildraumHistory.close('film-page',back))return;
  back()
 }
 function replaySetup(step){draft.setupStep=step;save();editStep(step,true)}
 function goSetup(step){
  // Resume at the saved step, but preserve an actual back stack for earlier steps.
  for(let i=0;i<step;i++){
   const previous=i;
   BildraumHistory.enter('film-page',previous===0?overview:()=>replaySetup(previous-1))
  }
  BildraumHistory.enter('film-page',step?()=>replaySetup(step-1):overview);editStep(step,true)
 }
 function page(title,back,step=null){
  sheet(title);studioBack=back;studio.className='film-page';studio.replaceChildren();
  const head=make('header',studio);head.className='film-page-head';
  const b=button(head,'',back);b.innerHTML=icon('m15 6-6 6 6 6');b.setAttribute('aria-label','Zurück');
  make('strong',head,step===null?'Dein Film':'Film gestalten');
  const close=button(head,'',()=>closeFilm());close.innerHTML=cross;close.setAttribute('aria-label','Schließen');
  const content=make('main',studio);content.className='film-page-content';
  if(step!==null){
   const progress=make('div',content);progress.className='film-step';
   make('span',progress,'Schritt '+(step+1)+' von 2');
   const track=make('div',progress);track.className='film-step-track';
   for(let i=0;i<2;i++){const part=make('i',track);part.classList.toggle('done',i<=step)}
  }
  const heading=make('h1',content,title);heading.tabIndex=-1;heading.focus({preventScroll:true});
  const footer=make('footer',studio);footer.className='film-page-footer';
  return {content,footer}
 }
 function openFilm(item){
  if(!enabled()||!attach(item))return;
  const folder=draft.folder,id=draft.id;
  BildraumHistory.enter('film-overview',hideStudio,()=>{
   const stored=book(folder).films.find(f=>f.id===id);
   if(currentFolderId===folder&&stored&&attach(stored))overview()
  });
  overview();
  if(selected().length&&!draft.setupComplete)goSetup(Math.min(1,draft.setupStep||0))
 }
 function overview(){
  const item=draftItem();if(!item)return;
  token++;
  const {content,footer}=page(item.title||'Neuer Film',()=>closeFilm());
  const hero=make('div',content);hero.className='film-overview-hero';
  photoPile(hero,item);
  const meta=make('div',hero);meta.className='film-overview-meta';
  make('strong',meta,item.name?'Für '+item.name:'Deine Fototüte');
  make('span',meta,item.keys.length+' / 36 Fotos');
  if(item.share)make('span',meta,statusFor(item));
  const photos=make('section',content);photos.className='film-overview-section';make('h2',photos,'Fotos');
  const photoActions=make('div',photos);photoActions.className='film-action-group';
  action(photoActions,'Bilder auswählen',filmIcons.photos,()=>resume(item),item.keys.length+' ausgewählt',true);
  const order=action(photoActions,'Reihenfolge festlegen',filmIcons.order,()=>filmSubpage(orderPage),'Kontaktbogen sortieren',true);
  order.disabled=!selected().length;
  const design=make('section',content);design.className='film-overview-section';make('h2',design,'Gestaltung');
  const edits=make('div',design);edits.className='film-action-group';
  const personal=action(edits,'Fototüte & persönliche Nachricht',filmIcons.envelope,()=>filmSubpage(()=>editStep(0,false)),item.name?'Empfänger und Filmtitel':'Noch nicht gestaltet',true);
  const moments=action(edits,'Momente zusammenstellen',filmIcons.moments,()=>filmSubpage(()=>editStep(1,false)),item.events.length?item.events.length+' '+(item.events.length===1?'Moment':'Momente'):'Keine Momente',true);
  for(const b of [personal,moments])b.disabled=!draft.setupComplete||!selected().length;
  const delivery=make('section',content);delivery.className='film-overview-section';make('h2',delivery,'Versand');
  const ctaLabel=make('label',delivery);ctaLabel.className='film-order-cta film-overview-cta';
  const ctaCopy=make('span',ctaLabel);make('strong',ctaCopy,'Bildraum-Einladung mitschicken');make('small',ctaCopy,'Am Ende des Films anzeigen');
  const toggle=make('input',ctaLabel);toggle.type='checkbox';toggle.setAttribute('role','switch');toggle.checked=draft.cta===true;toggle.onchange=()=>{draft.cta=toggle.checked;save()};
  if(item.share)make('p',content,'Änderungen betreffen deinen lokalen Entwurf, nicht den bereits freigegebenen Film.').className='film-menu-note';
  const status=make('p',content,'');status.className='film-inline-status';status.setAttribute('role','status');
  if(!draft.setupComplete){
   button(footer,selected().length?'Film gestalten':'Bilder auswählen',()=>selected().length?goSetup(Math.min(1,draft.setupStep||0)):resume(item)).className='primary';return
  }
  const preview=button(footer,'Vorschau',async()=>{
   preview.disabled=send.disabled=true;
   try{await showPreview(status)}catch(e){status.textContent=e.message;status.className='error'}
   finally{preview.disabled=send.disabled=false}
  });
  const send=button(footer,item.share?'Freigabe':'Film versenden',()=>filmSubpage(()=>item.share?shareResult(item,draft.folder,returnToOverview):confirmSend(item)));send.className='primary';
  if(!selected().length)preview.disabled=send.disabled=true
 }
 function reorderFrames(list,from,to){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=list.length||to>=list.length||from===to)return false;
  list.splice(to,0,list.splice(from,1)[0]);return true
 }
 function insertionIndex(from,target,after,length){
  const boundary=target+(after?1:0);
  return Math.max(0,Math.min(length-1,boundary-(boundary>from?1:0)))
 }
 function captureOrder(list){
  return list.map((photo,index)=>({photo,index,stamp:normalizeCapture(photo.takenAt)})).sort((a,b)=>{
   if(!a.stamp||!b.stamp)return a.stamp?-1:b.stamp?1:a.index-b.index;
   return a.stamp.localeCompare(b.stamp)||a.index-b.index
  }).map(e=>e.photo)
 }
 async function ensureFilmCapture(photo){
  if(photo.takenAt!==undefined||photo.driveId)return;
  const source=photo.rawPair||photo;
  if(!(source.file instanceof Blob))return;
  try{photo.takenAt=photo.rawPair?.takenAt||await readCapture(await BildraumRaw.display(source.file,source.name))}
  catch{/* A missing timestamp must never be replaced with a guessed capture date. */}
 }
 function orderPage(){
  const list=[...selected()];let activeIndex=0,drag=null,sorting=false,suppressClick=false,saveButton=null;
  const {content,footer}=page('Reihenfolge festlegen',returnToOverview);
  const sortRow=make('div',content);sortRow.className='film-order-sort-row';
  const sort=button(sortRow,'',async()=>{
   if(sorting||drag)return;
   sorting=true;refresh();sort.setAttribute('aria-busy','true');sortText.textContent='Aufnahmezeiten prüfen …';
   try{
    for(let i=0;i<list.length;i+=6){await Promise.all(list.slice(i,i+6).map(ensureFilmCapture));if(!grid.isConnected)return}
    if(!grid.isConnected)return;
    const active=list[activeIndex];const ordered=captureOrder(list);
    list.splice(0,list.length,...ordered);activeIndex=Math.max(0,list.indexOf(active));
    const missing=list.filter(p=>!normalizeCapture(p.takenAt)).length;
    syncCards(true);status.textContent=missing?missing+' '+(missing===1?'Foto ohne Aufnahmezeit':'Fotos ohne Aufnahmezeit')+' am Ende.':'Nach Aufnahmezeit sortiert · älteste zuerst.';
   }finally{sorting=false;refresh();sort.removeAttribute('aria-busy');sortText.textContent='Nach Aufnahmezeit sortieren'}
  });
  sort.className='film-order-sort';sort.innerHTML=icon('M4 5h11M4 10h8M4 15h5M4 20h2M19 4v16m-3-3 3 3 3-3');
  const sortText=make('span',sort,'Nach Aufnahmezeit sortieren');
  const status=make('p',sortRow,'');status.className='film-order-status';status.setAttribute('role','status');
  const controls=make('div',content);controls.className='film-order-controls';
  const prev=button(controls,'',()=>moveFrame(activeIndex,activeIndex-1));prev.innerHTML=icon('m15 6-6 6 6 6');prev.setAttribute('aria-label','Foto nach vorne verschieben');
  const position=make('span',controls);position.setAttribute('aria-live','polite');
  const next=button(controls,'',()=>moveFrame(activeIndex,activeIndex+1));next.innerHTML=icon('m9 6 6 6-6 6');next.setAttribute('aria-label','Foto nach hinten verschieben');
  const help=make('p',content,'Ziehe am kleinen Griff. Die Fotos rücken direkt an ihren neuen Platz.');help.className='film-order-help';
  const grid=make('div',content);grid.className='film-order-grid';
  const cards=new Map(),animations=new Map();
  function refresh(){
   position.textContent='Foto '+(activeIndex+1)+' von '+list.length;
   prev.disabled=!!drag||sorting||activeIndex===0;next.disabled=!!drag||sorting||activeIndex===list.length-1;
   sort.disabled=!!drag||sorting||list.length<2;if(saveButton)saveButton.disabled=!!drag||sorting;
   list.forEach((p,i)=>{
    const card=cards.get(p.key);card.dataset.orderIndex=i;card.setAttribute('aria-label','Foto '+(i+1)+' auswählen');
    card.setAttribute('aria-pressed',String(i===activeIndex));
    card.querySelector('.film-order-number').textContent=String(i+1).padStart(2,'0')
   })
  }
  function syncCards(animate=false){
   const oldRects=new Map();
   if(animate)for(const card of cards.values())oldRects.set(card,card.getBoundingClientRect());
   for(const animation of animations.values())animation.cancel();animations.clear();
   list.forEach(p=>grid.append(cards.get(p.key)));refresh();
   if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   for(const card of cards.values()){
    const last=card.getBoundingClientRect(),first=oldRects.get(card);
    if(!first||card===drag?.card)continue;
    const x=first.left-last.left,y=first.top-last.top;
    if(Math.abs(x)+Math.abs(y)<1)continue;
    const animation=card.animate([{transform:'translate('+x+'px,'+y+'px)'},{transform:'translate(0,0)'}],{duration:210,easing:'cubic-bezier(.2,.8,.2,1)'});
    animations.set(card,animation);
    animation.onfinish=()=>{if(animations.get(card)===animation)animations.delete(card)}
   }
  }
  function moveFrame(from,to){
   if(drag||sorting||!reorderFrames(list,from,to))return;activeIndex=to;syncCards(true);grid.children[to]?.scrollIntoView({block:'nearest'})
  }
  function targetAt(x,y){
   const r=grid.getBoundingClientRect();
   if(x<r.left-24||x>r.right+24||y<r.top-24||y>r.bottom+24)return null;
   let closest=null,distance=Infinity;
   list.forEach((p,i)=>{
    const card=cards.get(p.key),left=r.left+card.offsetLeft,top=r.top+card.offsetTop,w=card.offsetWidth,h=card.offsetHeight;
    const dx=Math.max(left-x,0,x-left-w),dy=Math.max(top-y,0,y-top-h),d=dx*dx+dy*dy;
    if(d<distance){distance=d;closest={i,after:x>=left+w/2}}
   });
   return closest
  }
  function updateDrag(){
   if(!drag)return;
   const hit=targetAt(drag.x,drag.y),from=list.indexOf(drag.photo);
   if(!hit||hit.i===from)return;
   const to=insertionIndex(from,hit.i,hit.after,list.length);
   if(reorderFrames(list,from,to)){activeIndex=to;syncCards(true)}
  }
  function placeGhost(){
   if(drag)drag.ghost.style.transform='translate3d('+(drag.x-drag.dx)+'px,'+(drag.y-drag.dy)+'px,0) scale(1.035)'
  }
  function scrollDrag(){
   if(!drag)return;
   const top=studio.querySelector('.film-page-head').getBoundingClientRect().bottom+50;
   const bottom=footer.getBoundingClientRect().top-50;
   const delta=drag.y<top?-Math.min(18,(top-drag.y)*.25):drag.y>bottom?Math.min(18,(drag.y-bottom)*.25):0;
   if(delta){const previous=studio.scrollTop;studio.scrollTop+=delta;if(previous!==studio.scrollTop)updateDrag()}
   drag.raf=requestAnimationFrame(scrollDrag)
  }
  function finishDrag(commit=true){
   if(!drag)return;
   const old=drag;drag=null;cancelAnimationFrame(old.raf);old.ghost.remove();old.card.classList.remove('dragging');
   if(grid.hasPointerCapture(old.id))grid.releasePointerCapture(old.id);
   if(!commit){list.splice(0,list.length,...old.initial);activeIndex=list.indexOf(old.photo);syncCards(true)}
   else{activeIndex=list.indexOf(old.photo);refresh()}
   suppressClick=true;setTimeout(()=>suppressClick=false,250)
  }
  for(const p of list){
   const card=make('button',grid);card.type='button';card.className='film-order-card';
   thumb(card,p);make('span',card,'').className='film-order-number';
   const handle=make('span',card);handle.className='film-order-handle';handle.innerHTML=icon('M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01');
   handle.title='Foto ziehen';cards.set(p.key,card);
   card.onclick=()=>{if(suppressClick||drag)return;activeIndex=list.indexOf(p);refresh()};
   handle.onpointerdown=e=>{
    if(e.button!==0||drag||sorting)return;e.preventDefault();e.stopPropagation();
    const r=card.getBoundingClientRect(),ghost=card.cloneNode(true);ghost.className='film-order-ghost';
    ghost.setAttribute('aria-hidden','true');ghost.inert=true;ghost.style.width=r.width+'px';ghost.style.height=r.height+'px';studio.append(ghost);
    drag={id:e.pointerId,photo:p,card,ghost,x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,initial:[...list],raf:0};
    activeIndex=list.indexOf(p);card.classList.add('dragging');grid.setPointerCapture(e.pointerId);refresh();placeGhost();scrollDrag()
   }
  }
  grid.onpointermove=e=>{if(drag?.id!==e.pointerId)return;drag.x=e.clientX;drag.y=e.clientY;placeGhost();updateDrag()};
  grid.onpointerup=e=>{if(drag?.id===e.pointerId)finishDrag(true)};
  grid.onpointercancel=grid.onlostpointercapture=e=>{if(drag?.id===e.pointerId)finishDrag(false)};
  cancelFilmDrag=()=>finishDrag(false);
  syncCards();
  button(footer,'Abbrechen',returnToOverview);
  saveButton=button(footer,'Speichern',()=>{if(drag||sorting)return;draft.picks=list;save();returnToOverview()});saveButton.className='primary'
 }
 function editStep(step,first){
  if(first&&draft.setupComplete)return overview();
  const item=draftItem();if(!item||!selected().length)return overview();
  const titles=['Fototüte & Nachricht','Momente auswählen'];
  const edit={name:draft.name,title:draft.title,message:draft.message,cover:draft.cover||selected()[0].key,
   events:draft.events.map(e=>({...e,keys:new Set(e.keys)}))};
  const back=()=>{if(first&&step>0){commit(false);draft.setupStep=step-1;save();backFilmPage(()=>editStep(step-1,true))}else returnToOverview()};
  const {content,footer}=page(titles[step],back,first?step:null);
  let name,title;
  if(step===0){
   make('p',content,'Gestalte die Fototüte für die Person, der du diesen Film schenken möchtest.');
   const personal=make('div',content);personal.className='film-form';
   name=field(personal,'Empfänger',edit,'name',26);name.placeholder='Für wen ist der Film?';
   title=field(personal,'Filmtitel (optional)',edit,'title',70);title.placeholder='Ein Titel für deine Erinnerungen';
   field(personal,'Persönliche Nachricht (optional)',edit,'message',600,true).placeholder='Was möchtest du mitgeben?'
  }else{
   const offered=BildraumTimeline.filmMoments(selected());
   make('p',content,'Fasse Fotos aus deinem Film zu gemeinsamen Erinnerungen zusammen. Dieser Schritt ist optional.');
   const suggestions=make('div',content);suggestions.className='film-moment-suggestions';
   const cards=make('div',content);cards.className='film-moment-cards';
   const boxes=new Map();
   function remove(event){edit.events.splice(edit.events.indexOf(event),1);boxes.get(event)?.remove();boxes.delete(event);suggest()}
   function card(event){
    const box=make('fieldset',cards);box.className='film-moment-card';boxes.set(event,box);
    field(box,'Titel',event,'title',70);field(box,'Beschreibung (optional)',event,'description',1000,true);
    const count=make('small',box,event.keys.size+' Fotos ausgewählt');count.className='film-moment-count';
    choices(box,k=>event.keys.has(k),k=>{if(event.keys.has(k))event.keys.delete(k);else event.keys.add(k);count.textContent=event.keys.size+' Fotos ausgewählt'});
    button(box,'Moment entfernen',()=>remove(event)).className='film-subtle-action'
   }
   function suggest(){
    suggestions.replaceChildren();
    if(offered.length)make('h2',suggestions,'Aus deiner Zeitleiste');
    for(const e of offered){
     const existing=edit.events.find(x=>x.id===e.id);
     const row=action(suggestions,e.title,filmIcons.moments,()=>{if(existing)remove(existing);else{const event={...e,keys:new Set(e.keys)};edit.events.push(event);card(event);suggest()}},(existing?'Aktiv · ':'')+e.keys.length+' Fotos',false);
     row.classList.add('film-moment-toggle');row.setAttribute('aria-pressed',String(!!existing));make('span',row,existing?'✓':'+').className='film-moment-mark';
    }
   }
   suggest();edit.events.forEach(card);
   button(content,'+ Eigener Moment',()=>{const event={title:'',description:'',keys:new Set()};edit.events.push(event);card(event);cards.lastChild.querySelector('input').focus()}).className='film-add-moment'
  }
  const status=make('p',content,'');status.className='error';status.setAttribute('role','status');
  function commit(validate=true){
   if(step===0){
    if(validate&&!edit.name.trim()){status.textContent='Bitte den Namen des Empfängers eintragen.';name.focus();return false}
    Object.assign(draft,{name:edit.name.trim(),title:edit.title.trim()||(edit.name.trim()?'Für '+edit.name.trim():''),message:edit.message})
   }else{
    if(validate&&edit.events.some(e=>!e.title.trim()||!e.keys.size)){status.textContent='Jeder Moment braucht einen Titel und mindestens ein Foto.';return false}
    draft.events=edit.events
   }
   save();return true
  }
  if(first&&step>0)button(footer,'Zurück',back);
  else if(!first)button(footer,'Abbrechen',returnToOverview);
  button(footer,first?(step===1?'Film fertigstellen':'Weiter'):'Speichern',()=>{
   if(!commit())return;
   if(first&&step<1){draft.setupStep=step+1;save();BildraumHistory.enter('film-page',()=>replaySetup(step));editStep(step+1,true)}
   else{if(first){draft.setupComplete=true;draft.setupStep=0;save()}returnToOverview()}
  }).className='primary'
 }
 next.onclick=()=>{
  const keys=new Set(selected().map(p=>p.key));
  if(!keys.has(draft.cover))draft.cover=draft.setupComplete?selected()[0]?.key||null:null;
  draft.events=draft.events.map(e=>({...e,keys:new Set([...e.keys].filter(k=>keys.has(k)))})).filter(e=>e.keys.size);
  save();const item=draftItem();pause();if(item)openFilm(item)
 };
 let token=0;
 studio.onclose=()=>{if(!studio.open){cancelFilmDrag?.();cancelFilmDrag=null;token++}if(contactURL){URL.revokeObjectURL(contactURL);contactURL=''}};
 function filmData(pics,cta,source=draft){
  const focus=pics.map(p=>{const f=window.BildraumFocus?.pointFor(p);return f?{x:f.x,y:f.y}:null});
  const featured=pics.flatMap((p,i)=>ratingOf(p)===5?[i]:[]).slice(0,2);
  return {...(featured.length?{featured}:{}),...(focus.some(Boolean)?{focus}:{}),recipient:source.name.trim(),title:source.title.trim(),message:source.message.trim(),cover:Math.max(0,pics.findIndex(p=>p.key===source.cover)),cta:cta===true,events:source.events.map(e=>({title:e.title,description:e.description,frames:pics.flatMap((p,i)=>(e.keys instanceof Set?e.keys.has(p.key):e.keys.includes(p.key))?[i]:[])})).filter(e=>e.title.trim()&&e.frames.length)}
 }
 async function collectPhotos(pics,status,cancelled,forShare=false,capture=[],previews=[],portraits=[]){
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
   if(forShare){
    if(c.height>c.width)portraits.push(i);
    const thumb=document.createElement('canvas'),s=Math.min(1,320/Math.max(c.width,c.height));
    thumb.width=Math.max(1,Math.round(c.width*s));thumb.height=Math.max(1,Math.round(c.height*s));
    thumb.getContext('2d').drawImage(c,0,0,thumb.width,thumb.height);
    const small=await new Promise(r=>thumb.toBlob(r,'image/jpeg',.58));thumb.width=thumb.height=0;
    if(!small)throw Error('Filmvorschau konnte nicht erstellt werden.');previews.push(small);
   }
   image.removeAttribute('src');c.width=c.height=0;
   if(!blob)throw Error('Vorschau konnte nicht erstellt werden.');
   images.push(blob);
   const meta=await window.BildraumPhotoMetadata?.forPhoto(p,{remote:true,signal:AbortSignal.timeout(6000)}).catch(()=>null);
   capture.push(BildraumFilmShare.captureDetails(meta));
  }
  return cancelled()?null:images
 }
 async function showPreview(status,pics=[...selected()],data=filmData(pics,draft.cta)){
  const request=++token,epoch=selectionEpoch;
  const cancelled=()=>request!==token||!studio.open||epoch!==selectionEpoch;
  const capture=[];const images=await collectPhotos(pics,status,cancelled,false,capture);
  if(!images||cancelled())return;
  if(cancelled())return;
  if(capture.some(Boolean))data.capture=capture;
  status.textContent='Lokale Vorschau · '+pics.length+(pics.length===1?' Bild':' Bilder');
  const frame=make('iframe',screen);frame.title='Empfängervorschau';
  frame.src='./film/staging-v9-preview.html';
  const whenReady=event=>{if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.kind!=='bildraum-stage-preview-ready')return;window.removeEventListener('message',whenReady);frame.contentWindow?.postMessage({kind:'film81',data,images},location.origin)};
  window.addEventListener('message',whenReady);screen.addEventListener('close',()=>window.removeEventListener('message',whenReady),{once:true});
  BildraumHistory.enter('film-preview',()=>screen.close());screen.showModal()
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
   const capture=[];const images=await collectPhotos(pics,status,cancelled,false,capture);if(!images||cancelled())return;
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
  const folder=draft.folder,pics=[...selected()],epoch=draft.epoch,request=token;
  make('p',studio,draft.name+' · '+pics.length+' '+(pics.length===1?'Foto':'Fotos'));
  const check=make('label',studio);check.className='filmCheck';
  const cta=make('input',check);cta.type='checkbox';cta.checked=draft.cta===true;
  make('span',check,'Bildraum-Einladung (CTA) am Ende mitschicken');
  make('p',studio,'Nur diese Fotos, fotografische Aufnahmedaten (ohne Standort) und die Texte des Films werden verschlüsselt in deinem Google Drive abgelegt. Jede Person mit dem vollständigen Link kann den Film öffnen. Du kannst die Freigabe später beenden.');
  const setup=make('details',studio);setup.open=!readApiKey();make('summary',setup,'Einmalige Google-Drive-Einrichtung');
  make('p',setup,'Für den Empfang ohne Google-Anmeldung brauchst du einen öffentlichen, auf Bildraum und die Drive API eingeschränkten Browser-API-Schlüssel. Kein OAuth-Client-Secret.');
  const instructions=make('a',setup,'API-Schlüssel in Google Cloud verwalten');instructions.href='https://console.cloud.google.com/apis/credentials';instructions.target='_blank';instructions.rel='noopener noreferrer';
  const keyLabel=make('label',setup,'Google-Drive-Browser-API-Schlüssel'),keyInput=make('input',keyLabel);keyInput.value=readApiKey();keyInput.autocomplete='off';keyInput.spellcheck=false;keyInput.placeholder='AIza…';
  make('p',setup,'Website-Einschränkung: https://jnhell.github.io/* · API-Einschränkung: Google Drive API. Der öffentliche Schlüssel wird als Teil des Filmlinks mitgegeben.');
  const status=make('p',studio,'');status.setAttribute('role','status');
  const row=make('div',studio);row.className='filmRow';
  const back=button(row,'Zurück',returnToOverview);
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
    if(request!==token||epoch!==selectionEpoch||currentFolderId!==folder||!studio.open)throw Error('Filmversand abgebrochen.');
    const capture=[],previews=[],portraits=[];const images=await collectPhotos(pics,status,()=>request!==token||!studio.open||epoch!==selectionEpoch,true,capture,previews,portraits);
    const covers=portraits.length?portraits:pics.map((_,i)=>i);data.cover=covers[Math.floor(Math.random()*covers.length)];
    if(capture.some(Boolean))data.capture=capture;
    if(!images)throw Error('Filmversand abgebrochen.');
    status.textContent='Film wird verschlüsselt …';
    const sealed=await BildraumFilmShare.sealProgressive(data,images,previews);
    file=await drive.createFilmFile();item.share={...file};if(!write(folder))throw Error('Freigabe kann nicht sicher auf diesem Gerät gespeichert werden.');
    status.textContent='Verschlüsselte Filmdatei wird hochgeladen …';
    const uploaded=await drive.publishFilmFile(file,sealed.blob);
    const details={...uploaded,secret:sealed.key,api,version:2};
    status.textContent='Empfänger-Link wird geprüft …';
    await BildraumFilmShare.streamProgressive(details,AbortSignal.timeout(180000));
    item.share={...file,url:BildraumFilmShare.link(new URL('./film/preview.html',location.href),details)};item.updatedAt=Date.now();
    if(!write(folder))throw Error('Freigabe kann nicht sicher gespeichert werden.');
    try{localStorage.setItem(apiKeyStorage,api)}catch{}
    if(request===token&&studio.open)shareResult(item,folder,returnToOverview)
   }catch(e){
    let cleanup='';
    if(file){try{await drive.revokeFilmFile(file);delete item.share;write(folder)}catch{item.share={...file};write(folder);cleanup=' Die angelegte Datei konnte nicht entfernt werden. Beende die Freigabe unter „Freigabe verwalten“. '}}
    status.className='error';status.textContent=e.message+cleanup;
    if(item.share&&request===token&&studio.open){sheet('Freigabe prüfen');make('p',studio,status.textContent);button(studio,'Freigabe verwalten',()=>shareResult(item,folder,returnToOverview))}
   }finally{sending=false;controls.forEach(b=>b.disabled=false)}
  });publish.className='primary';
  void window.BildraumDrive.prepareFilmAuth().catch(e=>{status.textContent=e.message})
 }
 studio.addEventListener('cancel',e=>{
  if(sending||BildraumHistory.includes('film-overview')){e.preventDefault();if(!sending)(studioBack||returnToOverview)()}
 });
 function closePreview(){if(BildraumHistory.close('film-preview',()=>screen.close()))return;screen.close()}
 screen.querySelector('button').onclick=closePreview;
 screen.addEventListener('cancel',e=>{e.preventDefault();closePreview()});
 screen.onclose=()=>screen.querySelector('iframe')?.remove();
 for(const dialog of [studio,screen,lab])dialog.addEventListener('keydown',e=>e.stopPropagation());
})();
