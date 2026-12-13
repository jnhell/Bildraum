'use strict';

const BildraumTimeline=(()=>{
 const dayFormat=new Intl.DateTimeFormat('de-DE',{dateStyle:'long',timeZone:'UTC'});
 const weekdayFormat=new Intl.DateTimeFormat('de-DE',{weekday:'long',timeZone:'UTC'});
 const shortDate=new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',timeZone:'UTC'});
 const numberFormat=new Intl.NumberFormat('de-DE');
 const noteLength=4000,markupLength=24000,previewLimit=5;
 const noteTags=new Map(Object.entries({
  b:'strong',strong:'strong',i:'em',em:'em',div:'div',p:'p',br:'br',ul:'ul',ol:'ol',li:'li'
 }));
 const ignoredTags=new Set(['script','style','template','iframe','object','svg','math']);
 const icons={
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  note:'<path d="M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7m-9 2 1-4 7-7 3 3-7 7-4 1Z"/>'
 };
 let visit=null,edit=null,previousPhotos=[],signature='',previews=new Map();

 function noteBody(html){
  const source=document.createElement('template'),result=document.createElement('div');
  if(typeof html!=='string'||html.length>markupLength)return result;
  source.innerHTML=html;
  function append(nodes,parent,depth){
   for(const node of nodes){
    if(node.nodeType===Node.TEXT_NODE){parent.append(node.textContent);continue;}
    if(node.nodeType!==Node.ELEMENT_NODE||ignoredTags.has(node.localName))continue;
    const tag=noteTags.get(node.localName);
    const child=tag&&depth<16?document.createElement(tag):parent;
    if(child!==parent)parent.append(child);
    append(node.childNodes,child,depth+1);
   }
  }
  append(source.content.childNodes,result,0);
  return result;
 }
 function cleanNotes(raw){
  if(!Array.isArray(raw))return [];
  const ids=new Set(),notes=[];
  for(const entry of raw){
   const start=normalizeCapture(entry?.start),end=normalizeCapture(entry?.end);
   if(!start||!end||end<start||typeof entry.id!=='string'||!entry.id||entry.id.length>100||ids.has(entry.id))continue;
   const body=noteBody(entry.html);
   const html=body.textContent.trim()&&body.textContent.length<=noteLength?body.innerHTML:'';
   const title=typeof entry.title==='string'?entry.title.trim().slice(0,100):'';
   if(!title&&!html)continue;
   const event=typeof entry.event==='string'?entry.event.slice(0,150):'';
   const anchor=typeof entry.anchor==='string'?entry.anchor.slice(0,4096):'';
   ids.add(entry.id);
   notes.push({id:entry.id,event,anchor,start,end,title,html});
  }
  return notes;
 }
 function cleanDeletedEvents(raw){
  if(!Array.isArray(raw))return [];
  const events=new Map();
  for(const entry of raw){
   const start=normalizeCapture(entry?.start),end=normalizeCapture(entry?.end);
   if(!start||!end||start>end||typeof entry.id!=='string'||!entry.id||entry.id.length>150)continue;
   const noteIds=Array.isArray(entry.noteIds)?entry.noteIds.filter(id=>typeof id==='string'&&id.length<=100):[];
   events.set(entry.id,{id:entry.id,start,end,hidePhotos:entry.hidePhotos===true,noteIds:[...new Set(noteIds)]});
  }
  return [...events.values()];
 }
 function events(photos,collections,notes,deleted){
  const removedIds=new Set(deleted.map(event=>event.id));
  const removedNotes=new Set(deleted.flatMap(event=>event.noteIds));
  const dated=photos.filter(photo=>photo.takenAt).sort((a,b)=>a.takenAt.localeCompare(b.takenAt)||a.key.localeCompare(b.key));
  const saved=collections.filter(range=>!removedIds.has(range.id)).map(range=>({...range,photos:dated.filter(photo=>photoInTimeRange(photo,range)),custom:true,notes:[]}));
  const claimed=new Set(saved.flatMap(range=>range.photos));
  const uncovered=[];
  let run=[];
  for(const photo of dated){
   if(!claimed.has(photo)&&!deleted.some(range=>range.hidePhotos&&photoInTimeRange(photo,range))){
    run.push(photo);
   }else if(run.length){
    uncovered.push(run);
    run=[];
   }
  }
  if(run.length)uncovered.push(run);
  const savedIds=new Set(saved.map(event=>event.id));
  const proposed=uncovered.flatMap(captureBursts).map(({start,end,pictures})=>{
   const base='timeline:'+start;
   let id=base;
   for(let suffix=2;savedIds.has(id);suffix++)id=base+':'+suffix;
   return {id,start,end,photos:pictures,notes:[]};
  });
  const result=[...saved,...proposed];
  const byId=new Map(result.map(event=>[event.id,event])),byPhoto=new Map();
  for(const event of result)for(const photo of event.photos)if(!byPhoto.has(photo.key))byPhoto.set(photo.key,event);
  for(const note of notes){
   if(removedIds.has(note.event)||removedNotes.has(note.id))continue;
   let event=byId.get(note.event)||byPhoto.get(note.anchor);
   if(!event){
    const id=note.event||note.id;
    event={id,start:note.start,end:note.end,photos:[],notes:[]};
    result.push(event);
    byId.set(id,event);
   }
   event.notes.push(note);
  }
  return result.filter(event=>event.photos.length||event.notes.length||event.custom).sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
 }
 function makeElement(tag,cls,content){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(content)el.textContent=content;
  return el;
 }
 function clockLabel(event){
  const start=event.start.slice(11,16),end=event.end.slice(11,16);
  if(event.start.slice(0,10)!==event.end.slice(0,10)){
   const date=stamp=>shortDate.format(new Date(stamp+'Z'));
   return date(event.start)+' '+start+' – '+date(event.end)+' '+end;
  }
  return start+(start===end?'':'–'+end)+' Uhr';
 }
 function button(text,cls,action){
  const el=makeElement('button',cls,text);
  el.type='button';
  el.onclick=action;
  return el;
 }
 function icon(name){
  const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
  node.setAttribute('viewBox','0 0 24 24');
  node.setAttribute('aria-hidden','true');
  node.innerHTML=icons[name];
  return node;
 }
 function iconAction(name,label,action){
  const control=button('','timeline-icon',action);
  control.setAttribute('aria-label',label);
  control.title=label;
  control.append(icon(name));
  return control;
 }
 function eventCover(photos){
  const score=photo=>Math.abs(Math.log((photo.ratio||1)/1.55));
  return photos.reduce((best,photo)=>!best||score(photo)<score(best)?photo:best,null);
 }
 function preview(photo,registry){
  const image=new Image();
  image.alt='';
  image.loading='lazy';
  image.decoding='async';
  image.style.setProperty('--capture-ratio',String(photo.ratio||1));
  albumPreview(image,photo);
  if(!registry.has(photo))registry.set(photo,[]);
  registry.get(photo).push(image);
  return image;
 }
 function dayHeading(day){
  const date=new Date(day+'T00:00:00Z');
  const label=makeElement('h2','timeline-day-heading');
  label.append(makeElement('span','timeline-day-title',weekdayFormat.format(date)));
  const time=makeElement('time','timeline-day-date',dayFormat.format(date));
  time.dateTime=day;
  label.append(time);
  return label;
 }
 function primaryNote(event){
  return event.notes.find(note=>note.title)||event.notes[0];
 }
 function eventTitle(event){
  return primaryNote(event)?.title||event.title;
 }
 function fallbackEventTitle({start,end}){
  if(start.slice(0,10)!==end.slice(0,10))return 'Mehrere Tage';
  const part=stamp=>{
   const hour=Number(stamp.slice(11,13));
   if(hour<6)return 'In der Nacht';
   if(hour<12)return 'Am Vormittag';
   if(hour<17)return 'Am Nachmittag';
   return 'Am Abend';
  };
  return part(start)===part(end)?part(start):'Im Tagesverlauf';
 }
 function featuredEvents(items){
  const limit=3;
  const recent=items.filter(event=>event.photos.length).reverse();
  const byInterest=[...recent.filter(event=>event.photos.length>1),...recent.filter(event=>event.photos.length===1)];
  const withNote=recent.find(event=>event.notes.length);
  const picked=new Set(withNote?[withNote]:[]);
  const days=new Set(withNote?[withNote.start.slice(0,10)]:[]);
  for(const event of byInterest){
   if(picked.size===limit)break;
   const day=event.start.slice(0,10);
   if(days.has(day))continue;
   picked.add(event);
   days.add(day);
  }
  for(const event of byInterest){
   if(picked.size===limit)break;
   picked.add(event);
  }
  return items.filter(event=>picked.has(event));
 }
 function teaserCard(event){
  const teaser=button('','timeline-teaser',()=>open(event.id));
  teaser.dataset.timelineTeaser=event.id;
  teaser.setAttribute('aria-controls','albumTimeline');
  const art=makeElement('span','timeline-teaser-art');
  art.append(preview(eventCover(event.photos),albumCardImages));
  const copy=makeElement('span','timeline-teaser-copy');
  const title=eventTitle(event);
  if(title)copy.append(makeElement('strong','timeline-teaser-title',title));
  const when=event.start.slice(0,10)===event.end.slice(0,10)
   ? shortDate.format(new Date(event.start+'Z'))+' · '+clockLabel(event)
   : clockLabel(event);
  const time=makeElement('time','timeline-teaser-time',when);
  time.dateTime=event.start;
  copy.append(time);
  teaser.append(art,copy);
  return teaser;
 }
 function moreTeaser(remaining){
  const more=button('','timeline-teaser timeline-teaser-more',()=>open(remaining[0]?.id||'','more'));
  more.dataset.timelineTeaser='more';
  more.setAttribute('aria-controls','albumTimeline');
  const count=remaining.length;
  const title=count===0?'Entdecke deine Momente im Zeitstrahl'
   :count===1?'Ein weiterer Moment wartet auf dich'
   :numberFormat.format(count)+' weitere Momente warten auf dich';
  const action=makeElement('span','timeline-teaser-link','Zum Zeitstrahl');
  action.append(icon('arrow'));
  more.append(makeElement('strong','timeline-teaser-more-title',title),action);
  return more;
 }
 function renderLanding(){
  const gallery=$('albumTimelineTeasers');
  const settings=library.albums[currentFolderId],ranges=normalizeTimeCollections(settings?.timeCollections);
  const moments=events(allPhotos,ranges,settings?.timeNotes||[],settings?.deletedTimeEvents||[]);
  const featured=featuredEvents(moments);
  const cards=featured.map(teaserCard);
  if(cards.length)cards.push(moreTeaser(moments.filter(event=>!featured.includes(event))));
  const x=gallery.scrollLeft,focused=document.activeElement?.dataset.timelineTeaser;
  gallery.replaceChildren(...cards);
  gallery.hidden=!cards.length;
  gallery.scrollLeft=x;
  if(focused)(cards.find(card=>card.dataset.timelineTeaser===focused)||$('albumTimelineOpen')).focus({preventScroll:true});
 }
 function eventPreviews(photos){
  const cover=eventCover(photos);
  const others=photos.filter(photo=>photo!==cover);
  const count=Math.min(others.length,previewLimit-1);
  const spaced=Array.from({length:count},(_,i)=>others[count===1?0:Math.round(i*(others.length-1)/(count-1))]);
  return [cover,...spaced];
 }
 function eventPhotos(event,photos){
  const gallery=makeElement('div','timeline-photos');
  const track=makeElement('div','timeline-photo-track');
  track.setAttribute('role','group');
  track.setAttribute('aria-label','Fotovorschau');
  const glow=new Image();
  glow.className='timeline-photo-glow';
  glow.alt='';
  glow.loading='lazy';
  const last=photos.length-1;
  let current=Math.min(visit?.slides.get(event.id)||0,last);
  function paintGlow(){
   const source=photos[current].url;
   if(source&&glow.getAttribute('src')!==source)glow.src=source;
   else if(!source)glow.removeAttribute('src');
  }
  for(const [index,photo] of photos.entries()){
   const image=preview(photo,previews);
   observeAlbumPreview(image,photo);
   image.addEventListener('load',()=>{if(index===current)paintGlow();});
   track.append(image);
  }
  paintGlow();
  gallery.append(glow,track);

  let pointerStart=null,swiped=false;
  track.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY};swiped=false;});
  track.addEventListener('pointermove',e=>{
   if(pointerStart&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>8)swiped=true;
  });
  track.addEventListener('pointercancel',()=>{pointerStart=null;swiped=true;});
  track.addEventListener('pointerup',()=>{pointerStart=null;});
  track.onclick=()=>{if(!swiped)openGrid(event);};

  const controls=makeElement('div','timeline-photo-controls');
  if(photos.length>1){
   track.tabIndex=0;
   const dots=makeElement('div','timeline-photo-dots');
   dots.setAttribute('role','group');
   dots.setAttribute('aria-label','Vorschaubild wählen');
   function go(index,smooth=true){
    const target=Math.max(0,Math.min(last,index));
    const behavior=smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant';
    track.scrollTo({left:track.clientWidth*target,behavior});
   }
   for(let i=0;i<photos.length;i++){
    const dot=button('','timeline-photo-dot',()=>go(i));
    dot.setAttribute('aria-label','Vorschaubild '+(i+1)+' von '+photos.length);
    dot.setAttribute('aria-current',String(i===current));
    dots.append(dot);
   }
   track.addEventListener('scroll',()=>{
    if(!isOpen()||!track.clientWidth)return;
    const index=Math.max(0,Math.min(last,Math.round(track.scrollLeft/track.clientWidth)));
    if(index===current)return;
    dots.children[current].setAttribute('aria-current','false');
    current=index;
    dots.children[current].setAttribute('aria-current','true');
    visit?.slides.set(event.id,current);
    paintGlow();
   },{passive:true});
   track.addEventListener('keydown',e=>{
    const target={ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:last}[e.key];
    if(target===undefined)return;
    e.preventDefault();
    go(target);
   });
   if(current)requestAnimationFrame(()=>{if(track.isConnected)go(current,false);});
   controls.append(dots);
  }
  const count=event.photos.length,photoCount=numberFormat.format(count);
  const open=button(photoCount,'timeline-photo-count',()=>openGrid(event));
  open.setAttribute('aria-label',photoCount+(count===1?' Foto ansehen':' Fotos ansehen'));
  controls.append(open);
  gallery.append(controls);
  return gallery;
 }
 function eventCard(event){
  const item=makeElement('li','timeline-event');
  item.dataset.event=event.id;
  item.dataset.eventStart=event.start;
  item.tabIndex=-1;
  const title=eventTitle(event)||fallbackEventTitle(event);
  const mainNote=primaryNote(event),count=event.photos.length;
  const head=makeElement('div','timeline-event-head');
  const change=iconAction('note','Ereignis bearbeiten',()=>editNote(event,mainNote||null,change,true));
  head.append(makeElement('h3','timeline-event-title',title),change);
  const body=makeElement('div','timeline-event-body');
  body.append(head);
  if(count){
   const photos=eventPreviews(event.photos);
   body.style.setProperty('--capture-ratio',String(photos[0].ratio||1.5));
   body.append(eventPhotos(event,photos));
  }else body.append(makeElement('p','subtle','Keine Fotos in diesem Zeitraum.'));
  for(const note of event.notes){
   const block=makeElement('div','timeline-note');
   if(note.title&&note.title!==title)block.append(makeElement('strong','',note.title));
   if(note.html)block.append(noteBody(note.html));
   if(note!==mainNote){
    const change=iconAction('note','Weitere Beschreibung bearbeiten',()=>editNote(event,note,change));
    block.append(change);
   }
   if(block.children.length)body.append(block);
  }
  item.append(body);
  return item;
 }
 function isOpen(){return !!visit?.open&&visit.folder===currentFolderId&&albumLanding&&!atHome&&!loading;}
 function canReturn(){return !!visit?.grid&&visit.folder===currentFolderId&&!atHome&&!albumLanding&&!active&&!loading;}
 function render(){
  if(!isOpen())return;
  const settings=library.albums[currentFolderId],collections=normalizeTimeCollections(settings?.timeCollections),notes=settings?.timeNotes||[];
  const deleted=settings?.deletedTimeEvents||[];
  const token=JSON.stringify([collections,notes,deleted,allPhotos.map(photo=>photo.takenAt)]);
  if(token===signature&&previousPhotos.length===allPhotos.length&&previousPhotos.every((photo,i)=>photo===allPhotos[i])){
   for(const [photo,images] of previews)for(const image of images)observeAlbumPreview(image,photo);
   if(!gridObserver)startGridObserver();
   return;
  }
  signature=token;
  previousPhotos=allPhotos.slice();
  previews.clear();
  removeAlbumPreviews($('timelineDays'));
  const content=document.createDocumentFragment();
  let day='',list;
  for(const event of events(allPhotos,collections,notes,deleted)){
   const nextDay=event.start.slice(0,10);
   if(nextDay!==day){
    day=nextDay;
    const section=makeElement('section','timeline-day');
    section.dataset.day=day;
    const header=dayHeading(day);
    list=makeElement('ol','timeline-events');
    section.append(header,list);
    content.append(section);
   }
   list.append(eventCard(event));
  }
  const empty=$('timelineEmpty');
  empty.hidden=!!content.childElementCount;
  if(!empty.hidden){
   const onlyCached=allPhotos.some(photo=>!photo.driveId&&photo.takenAt===undefined&&!(photo.file instanceof Blob));
   if(localCaptureCandidates().length)empty.textContent='Aufnahmezeiten werden gelesen …';
   else if(onlyCached)empty.textContent='Öffne die Originale über „Aktualisieren“, damit Bildraum ihre Aufnahmezeiten lesen kann.';
   else if(deleted.length)empty.textContent='Der Zeitstrahl enthält gerade keine Ereignisse.';
   else empty.textContent='In diesem Album sind keine Aufnahmezeiten verfügbar.';
  }
  $('timelineDays').replaceChildren(content);
  startGridObserver();
 }
 async function changeDeletedEvents(folder,update){
  if(!recentFolders.some(record=>record.id===folder))return false;
  const album=library.albums[folder]||{};
  const previous=album.deletedTimeEvents||[];
  const next=update(previous);
  library.albums[folder]={...album,deletedTimeEvents:next};
  if(!await saveLibrary(true)){
   if(library.albums[folder]?.deletedTimeEvents===next)library.albums[folder].deletedTimeEvents=previous;
   return false;
  }
  if(folder===currentFolderId){
   albumCardsSignature='';
   if(isOpen())render();
   else if(albumLanding)renderAlbumCards();
  }
  return true;
 }
 async function deleteEvent(folder,event){
  const id=event.id;
  const entry={id,start:event.start,end:event.end,hidePhotos:!!event.photos.length,noteIds:event.notes.map(note=>note.id)};
  return changeDeletedEvents(folder,previous=>[...previous.filter(item=>item.id!==id),entry]);
 }
 function restoreEvent(folder,id){
  return changeDeletedEvents(folder,previous=>previous.filter(item=>item.id!==id));
 }
 function timelineEvent(id){
  return [...$('timelineDays').querySelectorAll('[data-event]')].find(item=>item.dataset.event===id);
 }
 function open(eventId='',teaserKey=eventId){
  if(!albumLanding||atHome||active||loading||isOpen())return;
  BildraumHistory.enter('timeline',close,()=>open(eventId,teaserKey));
  visit={folder:currentFolderId,open:true,grid:false,albumY:window.scrollY,gridEvent:null,timelineY:0,teaserEvent:teaserKey,slides:new Map()};
  stopGridObserver();
  syncScreen();
  const event=eventId&&timelineEvent(eventId);
  if(event){
   event.scrollIntoView({block:'start'});
   event.focus({preventScroll:true});
  }else{
   window.scrollTo(0,0);
   $('timelineTitle').focus({preventScroll:true});
  }
 }
 function close(){
  if(!isOpen())return;
  if(BildraumHistory.close('timeline',close))return;
  const {albumY,teaserEvent}=visit;
  if($('timeCollectionDialog').open)$('timeCollectionDialog').close();
  reset();
  syncScreen();
  if(!albumCardsSignature)renderAlbumCards();
  window.scrollTo(0,albumY);
  const target=[...$('albumTimelineTeasers').children].find(item=>item.dataset.timelineTeaser===teaserEvent);
  (target||$('albumTimelineOpen')).focus({preventScroll:true});
 }
 function leaveForGrid(event,feed=false){
  if(!isOpen())return;
  BildraumHistory.enter('event-grid',fromGrid,()=>leaveForGrid(event,feed));
  const track=event&&timelineEvent(event.id)?.querySelector('.timeline-photo-track');
  if(track?.clientWidth)visit.slides.set(event.id,Math.round(track.scrollLeft/track.clientWidth));
  visit.open=false;
  visit.grid=true;
  visit.timelineY=window.scrollY;
  visit.gridEvent=event?.id||null;
  if(event){
   const range={id:event.id,title:eventTitle(event)||clockLabel(event),start:event.start,end:event.end};
   openTimeCollection(range);
  }else openAlbumGrid(null,'timeline',feed,false);
  albumScroll=visit.albumY;
  $('gridTimelineBack').focus({preventScroll:true});
 }
 function openGrid(event){leaveForGrid(event);}
 function openGallery(feed){leaveForGrid(null,feed);}
 function fromGrid(){
  if(!canReturn())return;
  if(BildraumHistory.backTo('timeline',fromGrid))return;
  const {timelineY,gridEvent}=visit;
  const slide=visit.slides.get(gridEvent)||0;
  resetGridDiscovery();
  if(collectionFilters)restoreAlbumFilters();
  clearGrid();
  albumLanding=true;
  visit.open=true;
  visit.grid=false;
  syncScreen();
  renderCount();
  window.scrollTo(0,timelineY);
  const event=timelineEvent(gridEvent),track=event?.querySelector('.timeline-photo-track');
  if(track&&slide)track.scrollTo({left:track.clientWidth*slide,behavior:'instant'});
  (event?.querySelector('.timeline-photo-count')||$('timelineTitle')).focus({preventScroll:true});
 }
 function clearGrid(){
  stopGridObserver();
  grid.replaceChildren();
  tileMap.clear();
  focusTiles=[];
  focusTile=null;
  applyFocusShades(new Map());
 }
 function reset(){
  visit=null;
  edit=null;
  signature='';
  previews.clear();
  previousPhotos=[];
  removeAlbumPreviews($('timelineDays'));
  $('timelineDays').replaceChildren();
  if($('timelineNoteDialog').open)$('timelineNoteDialog').close();
 }
 function paintFormatting(){
  for(const control of $('timelineFormat').querySelectorAll('[data-command]')){
   control.setAttribute('aria-pressed',String(document.queryCommandState(control.dataset.command)));
  }
 }
 function editNote(event,note,trigger,primary=false){
  const dialog=$('timelineNoteDialog'),editor=$('timelineNoteBody');
  edit={event,note,trigger,primary,folder:currentFolderId};
  $('timelineNoteHeading').textContent=primary?'Ereignis bearbeiten':'Beschreibung bearbeiten';
  $('timelineNoteTitle').value=primary?eventTitle(event)||'':note?.title||'';
  const period=$('timelineEventPeriod');
  period.hidden=!primary;
  period.open=false;
  $('timeCollectionDelete').hidden=!primary;
  setTimeCollectionFields(event,$('timelinePeriodFields'));
  editor.replaceChildren(...noteBody(note?.html).childNodes);
  $('timelineNoteError').hidden=true;
  dialog.showModal();
  fitOpenDialogs();
  editor.focus();
  paintFormatting();
 }
 async function saveNote(e){
  e.preventDefault();
  if(!edit||edit.folder!==currentFolderId)return;
  const draft=edit,{event,note,folder,primary}=draft;
  const form=$('timelineNoteForm'),submit=form.querySelector('button[type=submit]');
  const editor=$('timelineNoteBody'),error=$('timelineNoteError');
  if(submit.disabled)return;
  const body=noteBody(editor.innerHTML);
  if(editor.textContent.length>noteLength||editor.innerHTML.length>markupLength||body.innerHTML.length>markupLength){
   error.textContent='Kürze die Notiz auf höchstens '+numberFormat.format(noteLength)+' Zeichen.';
   error.hidden=false;
   return;
  }
  const title=$('timelineNoteTitle').value.trim();
  const start=primary?normalizeCapture($('timeCollectionStart').value):event.start;
  const end=primary?normalizeCapture($('timeCollectionEnd').value):event.end;
  if(!start||!end||start>end){
   error.textContent='Gib einen gültigen Zeitraum ein. Der Beginn muss vor dem Ende liegen.';
   error.hidden=false;
   $('timelineEventPeriod').open=true;
   return;
  }
  const previous=library.albums[folder]||{};
  const rangeChanged=start!==event.start||end!==event.end;
  const id=note?.id||crypto.randomUUID();
  const record={id,event:event.id,anchor:event.photos[0]?.key||note?.anchor||'',start,end,title,html:body.textContent.trim()?body.innerHTML:''};
  const notes=previous.timeNotes||[];
  let nextNotes=notes.filter(item=>item.id!==id);
  if(rangeChanged){
   const linked=new Set(event.notes.map(item=>item.id));
   nextNotes=nextNotes.map(item=>linked.has(item.id)?{...item,event:event.id,start,end}:item);
  }
  if(record.title||record.html)nextNotes.push(record);
  const changes={timeNotes:nextNotes};
  if(rangeChanged||(primary&&event.custom&&title!==(eventTitle(event)||''))){
   const ranges=normalizeTimeCollections(previous.timeCollections);
   const [range]=normalizeTimeCollections([{id:event.id,title:title||fallbackEventTitle({start,end}),start,end}]);
   if(!range){
    error.textContent='Der Zeitraum konnte nicht gespeichert werden.';
    error.hidden=false;
    return;
   }
   changes.timeCollections=[...ranges.filter(item=>item.id!==event.id),range];
  }
  library.albums[folder]={...previous,...changes};
  const remove=$('timeCollectionDelete');
  submit.disabled=remove.disabled=true;
  const saved=await saveLibrary(true);
  submit.disabled=remove.disabled=false;
  if(!saved){
   const album=library.albums[folder];
   for(const [field,value] of Object.entries(changes)){
    if(album?.[field]===value)album[field]=previous[field];
   }
   if(edit===draft){
    error.textContent='Das Ereignis konnte nicht gespeichert werden. Versuche es erneut.';
    error.hidden=false;
   }
   return;
  }
  if(folder===currentFolderId)albumCardsSignature='';
  if(edit!==draft)return;
  const y=window.scrollY;
  $('timelineNoteDialog').close();
  render();
  window.scrollTo(0,y);
  const item=timelineEvent(event.id);
  (item?.querySelector('.timeline-icon')||$('timelineTitle')).focus({preventScroll:true});
 }
 async function removeEditedEvent(){
  const draft=edit,control=$('timeCollectionDelete');
  if(!draft?.primary||draft.folder!==currentFolderId||!isOpen()||control.disabled)return;
  const submit=$('timelineNoteForm').querySelector('[type=submit]');
  submit.disabled=control.disabled=true;
  const {folder,event}=draft;
  const removed=await deleteEvent(folder,event);
  submit.disabled=control.disabled=false;
  if(!removed){
   if(edit===draft){
    const error=$('timelineNoteError');
    error.textContent='Das Ereignis konnte nicht gelöscht werden. Versuche es erneut.';
    error.hidden=false;
   }
   return;
  }
  if(edit===draft){
   $('timelineNoteDialog').close();
   const items=[...$('timelineDays').querySelectorAll('[data-event]')];
   const next=items.find(item=>item.dataset.eventStart>=event.start)||items.at(-1);
   (next||$('timelineTitle')).focus({preventScroll:true});
  }
  navNotice('Ereignis gelöscht.',async()=>{
   const restored=await restoreEvent(folder,event.id);
   navNotice(restored?'Ereignis wiederhergestellt.':'Das Ereignis konnte nicht wiederhergestellt werden.');
  });
 }
 function init(){
  const editor=$('timelineNoteBody');
  $('albumTimelineOpen').onclick=()=>open();
  $('timelineBack').onclick=close;
  $('gridTimelineBack').onclick=fromGrid;
  $('timelineNoteForm').onsubmit=saveNote;
  $('timeCollectionDelete').onclick=removeEditedEvent;
  $('timelineNoteCancel').onclick=()=>$('timelineNoteDialog').close();
  $('timelineNoteDialog').addEventListener('close',()=>{
   const trigger=edit?.trigger;
   edit=null;
   const fields=$('timeCollectionFields');
   if(fields.parentNode===$('timelinePeriodFields'))$('timeCollectionFieldsSlot').append(fields);
   if(trigger?.isConnected)trigger.focus({preventScroll:true});
  });
  const toolbar=$('timelineFormat');
  let selection=null;
  document.addEventListener('selectionchange',()=>{
   if(!$('timelineNoteDialog').open)return;
   const current=window.getSelection();
   if(current.rangeCount&&editor.contains(current.anchorNode)&&editor.contains(current.focusNode)){
    selection=current.getRangeAt(0).cloneRange();
    paintFormatting();
   }
  });
  $('timelineNoteDialog').addEventListener('close',()=>{selection=null;});
  toolbar.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
  toolbar.addEventListener('click',e=>{
   const control=e.target.closest('[data-command]');
   if(!control)return;
   editor.focus();
   if(selection&&editor.contains(selection.commonAncestorContainer)){
    const current=window.getSelection();
    current.removeAllRanges();
    current.addRange(selection);
   }
   document.execCommand(control.dataset.command,false);
   paintFormatting();
  });
  editor.addEventListener('paste',e=>{
   e.preventDefault();
   const clipboard=e.clipboardData?.getData('text/plain');
   if(clipboard)document.execCommand('insertText',false,clipboard.slice(0,noteLength));
  });
  editor.addEventListener('drop',e=>e.preventDefault());
 }
 function refresh(photo){
  for(const image of previews.get(photo)||[])albumPreview(image,photo);
 }
 return {init,isOpen,canReturn,openGallery,render,renderLanding,reset,cleanNotes,cleanDeletedEvents,refresh,previews:()=>previews};
})();
