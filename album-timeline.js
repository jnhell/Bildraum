'use strict';

const BildraumTimeline=(()=>{
 const dayFormat=new Intl.DateTimeFormat('de-DE',{dateStyle:'long',timeZone:'UTC'});
 const shortDate=new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',timeZone:'UTC'});
 const numberFormat=new Intl.NumberFormat('de-DE');
 const noteLength=4000,markupLength=24000;
 const noteTags=new Map(Object.entries({
  b:'strong',strong:'strong',i:'em',em:'em',div:'div',p:'p',br:'br',ul:'ul',ol:'ol',li:'li'
 }));
 const ignoredTags=new Set(['script','style','template','iframe','object','svg','math']);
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
 function events(photos,collections,notes){
  const dated=photos.filter(photo=>photo.takenAt).sort((a,b)=>a.takenAt.localeCompare(b.takenAt)||a.key.localeCompare(b.key));
  const saved=collections.map(range=>({...range,photos:dated.filter(photo=>photoInTimeRange(photo,range)),custom:true,notes:[]}));
  const claimed=new Set(saved.flatMap(range=>range.photos));
  const uncovered=[];
  let run=[];
  for(const photo of dated){
   if(!claimed.has(photo)){
    run.push(photo);
   }else if(run.length){
    uncovered.push(run);
    run=[];
   }
  }
  if(run.length)uncovered.push(run);
  const proposed=uncovered.flatMap(captureBursts).map(({start,end,pictures})=>({
   id:'timeline:'+start,start,end,photos:pictures,notes:[]
  }));
  const result=[...saved,...proposed];
  const byId=new Map(result.map(event=>[event.id,event])),byPhoto=new Map();
  for(const event of result)for(const photo of event.photos)if(!byPhoto.has(photo.key))byPhoto.set(photo.key,event);
  for(const note of notes){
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
 function eventCard(event){
  const item=makeElement('li','timeline-event');
  item.dataset.event=event.id;
  const time=makeElement('time','timeline-clock',clockLabel(event));
  time.dateTime=event.start;
  const title=event.notes.find(note=>note.title)?.title||event.title;
  item.append(time);
  if(title)item.append(makeElement('h3','timeline-event-title',title));
  if(event.photos.length){
   const photoLabel=event.photos.length===1?'1 Foto ansehen':numberFormat.format(event.photos.length)+' Fotos ansehen';
   const open=button('', 'timeline-photos',()=>openGrid(event));
   const strip=makeElement('span','timeline-prints');
   strip.setAttribute('aria-hidden','true');
   const cover=event.photos[0],last=event.photos.at(-1);
   for(const photo of cover===last?[cover]:[cover,last]){
    const image=new Image();
    image.alt='';
    image.loading='lazy';
    image.decoding='async';
    albumPreview(image,photo);
    if(!previews.has(photo))previews.set(photo,[]);
    previews.get(photo).push(image);
    strip.append(image);
   }
   open.append(strip,makeElement('span','timeline-photo-label',photoLabel+' ›'));
   item.append(open);
  }else item.append(makeElement('p','subtle','Keine Fotos in diesem Zeitraum.'));
  for(const note of event.notes){
   const block=makeElement('div','timeline-note');
   if(note.title&&note.title!==title)block.append(makeElement('strong','',note.title));
   if(note.html)block.append(noteBody(note.html));
   const change=button('Notiz bearbeiten','timeline-text-action',()=>editNote(event,note,change));
   block.append(change);
   item.append(block);
  }
  const actions=makeElement('div','timeline-event-actions');
  if(!event.notes.length){
   const add=button('Notiz schreiben','timeline-text-action',()=>editNote(event,null,add));
   actions.append(add);
  }
  if(event.custom)actions.append(button('Zeitraum bearbeiten','timeline-text-action',()=>editTimeCollection(event)));
  if(actions.children.length)item.append(actions);
  return item;
 }
 function isOpen(){return !!visit?.open&&visit.folder===currentFolderId&&albumLanding&&!atHome&&!loading;}
 function canReturn(){return !!visit?.grid&&visit.folder===currentFolderId&&!atHome&&!albumLanding&&!active&&!loading;}
 function render(){
  if(!isOpen())return;
  const settings=library.albums[currentFolderId],collections=normalizeTimeCollections(settings?.timeCollections),notes=settings?.timeNotes||[];
  const token=JSON.stringify([collections,notes,allPhotos.map(photo=>photo.takenAt)]);
  if(token===signature&&previousPhotos.length===allPhotos.length&&previousPhotos.every((photo,i)=>photo===allPhotos[i]))return;
  signature=token;
  previousPhotos=allPhotos.slice();
  previews.clear();
  const content=document.createDocumentFragment();
  let day='',list;
  for(const event of events(allPhotos,collections,notes)){
   const nextDay=event.start.slice(0,10);
   if(nextDay!==day){
    day=nextDay;
    const time=makeElement('time','',dayFormat.format(new Date(day+'T00:00:00Z')));
    time.dateTime=day;
    const heading=makeElement('h2','timeline-day');
    heading.append(time);
    list=makeElement('ol','timeline-events');
    content.append(heading,list);
   }
   list.append(eventCard(event));
  }
  const empty=$('timelineEmpty');
  empty.hidden=!!content.childElementCount;
  if(!empty.hidden){
   const onlyCached=allPhotos.some(photo=>!photo.driveId&&photo.takenAt===undefined&&!(photo.file instanceof Blob));
   if(localCaptureCandidates().length)empty.textContent='Aufnahmezeiten werden gelesen …';
   else if(onlyCached)empty.textContent='Öffne die Originale über „Aktualisieren“, damit Bildraum ihre Aufnahmezeiten lesen kann.';
   else empty.textContent='In diesem Album sind keine Aufnahmezeiten verfügbar.';
  }
  $('timelineDays').replaceChildren(content);
  window.BildraumDrive?.observe();
 }
 function open(){
  if(!albumLanding||atHome||active||loading)return;
  visit={folder:currentFolderId,open:true,grid:false,albumY:window.scrollY,gridEvent:null,timelineY:0};
  stopGridObserver();
  syncScreen();
  window.scrollTo(0,0);
  $('timelineTitle').focus({preventScroll:true});
 }
 function close(){
  if(!isOpen())return;
  const albumY=visit.albumY;
  reset();
  syncScreen();
  window.scrollTo(0,albumY);
  $('albumTimelineOpen').focus({preventScroll:true});
 }
 function openGrid(event){
  if(!isOpen())return;
  visit.open=false;
  visit.grid=true;
  visit.timelineY=window.scrollY;
  visit.gridEvent=event.id;
  const range={id:event.id,title:event.notes.find(note=>note.title)?.title||event.title||clockLabel(event),start:event.start,end:event.end};
  openTimeCollection(range);
  albumScroll=visit.albumY;
  $('gridTimelineBack').focus({preventScroll:true});
 }
 function fromGrid(){
  if(!canReturn())return;
  const {timelineY,gridEvent}=visit;
  resetGridDiscovery();
  if(collectionFilters)restoreAlbumFilters();
  clearGrid();
  albumLanding=true;
  visit.open=true;
  visit.grid=false;
  syncScreen();
  renderCount();
  window.scrollTo(0,timelineY);
  const event=[...$('timelineDays').querySelectorAll('[data-event]')].find(item=>item.dataset.event===gridEvent);
  (event?.querySelector('.timeline-photos')||$('timelineTitle')).focus({preventScroll:true});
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
  $('timelineDays').replaceChildren();
  if($('timelineNoteDialog').open)$('timelineNoteDialog').close();
 }
 function paintFormatting(){
  for(const control of $('timelineFormat').querySelectorAll('[data-command]')){
   control.setAttribute('aria-pressed',String(document.queryCommandState(control.dataset.command)));
  }
 }
 function editNote(event,note,trigger){
  const dialog=$('timelineNoteDialog'),editor=$('timelineNoteBody');
  edit={event,note,trigger,folder:currentFolderId};
  $('timelineNoteHeading').textContent=note?'Notiz bearbeiten':'Notiz schreiben';
  $('timelineNoteTitle').value=note?.title||'';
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
  const draft=edit,{event,note,folder}=draft;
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
  const previous=library.albums[folder]?.timeNotes||[],id=note?.id||crypto.randomUUID();
  const record={id,event:event.id,anchor:event.photos[0]?.key||note?.anchor||'',start:event.start,end:event.end,title,html:body.textContent.trim()?body.innerHTML:''};
  const next=previous.filter(item=>item.id!==id);
  if(record.title||record.html)next.push(record);
  library.albums[folder]={...library.albums[folder],timeNotes:next};
  submit.disabled=true;
  const saved=await saveLibrary();
  submit.disabled=false;
  if(!saved){
   if(library.albums[folder]?.timeNotes===next)library.albums[folder].timeNotes=previous;
   if(edit===draft){
    error.textContent='Die Notiz konnte nicht gespeichert werden. Versuche es erneut.';
    error.hidden=false;
   }
   return;
  }
  if(edit!==draft)return;
  const y=window.scrollY;
  $('timelineNoteDialog').close();
  render();
  window.scrollTo(0,y);
  const item=[...$('timelineDays').querySelectorAll('[data-event]')].find(item=>item.dataset.event===event.id);
  (item?.querySelector('.timeline-text-action')||$('timelineTitle')).focus({preventScroll:true});
 }
 function init(){
  const editor=$('timelineNoteBody');
  $('albumTimelineOpen').onclick=open;
  $('timelineBack').onclick=close;
  $('gridTimelineBack').onclick=fromGrid;
  $('timelineNoteForm').onsubmit=saveNote;
  $('timelineNoteCancel').onclick=()=>$('timelineNoteDialog').close();
  $('timelineNoteDialog').addEventListener('close',()=>{
   const trigger=edit?.trigger;
   edit=null;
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
 return {init,isOpen,canReturn,render,reset,cleanNotes,refresh,previews:()=>previews};
})();
