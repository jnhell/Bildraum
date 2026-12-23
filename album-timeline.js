'use strict';

const BildraumTimeline=(()=>{
 const dayFormat=new Intl.DateTimeFormat('de-DE',{dateStyle:'long',timeZone:'UTC'});
 const weekdayFormat=new Intl.DateTimeFormat('de-DE',{weekday:'long',timeZone:'UTC'});
 const shortDate=new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',timeZone:'UTC'});
 const numberFormat=new Intl.NumberFormat('de-DE');
 const noteLength=4000,markupLength=24000,previewLimit=5;
 const teaserHistoryKey='bildraum.timelineTeasers.v1',teaserLimit=3;
 const noteTags=new Map(Object.entries({
  b:'strong',strong:'strong',i:'em',em:'em',div:'div',p:'p',br:'br',ul:'ul',ol:'ol',li:'li'
 }));
 const ignoredTags=new Set(['script','style','template','iframe','object','svg','math']);
 const icons={
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevronUp:'<path d="m6 15 6-6 6 6"/>',
  note:'<path d="M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7m-9 2 1-4 7-7 3 3-7 7-4 1Z"/>'
 };
 let visit=null,edit=null,previousPhotos=[],signature='',previews=new Map(),gridTeaserPreviews=new Map(),descriptionId=0;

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
  const dated=photos.filter(photo=>photo.takenAt).sort(compareCapturePhotos);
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
 function photoRatio(photo){
  return Number.isFinite(photo.ratio)&&photo.ratio>0?photo.ratio:1;
 }
 function eventCover(photos,target=1.55){
  const score=photo=>Math.abs(Math.log(photoRatio(photo)/target));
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
 function teaserHistory(){
  try{return new Map(JSON.parse(localStorage.getItem(teaserHistoryKey)||'[]'));}catch{return new Map();}
 }
 function rememberTeasers(ids){
  const history=teaserHistory();
  const previous=history.get(currentFolderId);
  history.delete(currentFolderId);
  history.set(currentFolderId,[...new Set([...ids,...(Array.isArray(previous)?previous:[])])].slice(0,96));
  try{localStorage.setItem(teaserHistoryKey,JSON.stringify([...history].slice(-24)));}catch{}
 }
 function averageTeaserRatio(photos){
  return photos.reduce((sum,photo)=>sum+photoRatio(photo),0)/photos.length;
 }
 function featuredTeasers(events){
  const state=albumVisit.timelineTeasers??={history:teaserHistory().get(currentFolderId),deck:null};
  const groups={portrait:new Map(),landscape:new Map(),square:new Map()};
  for(const event of events){
   for(const photo of event.photos){
    const ratio=photoRatio(photo);
    const group=groups[ratio<1?'portrait':ratio>1?'landscape':'square'];
    if(!group.has(event.id))group.set(event.id,{event,photos:[]});
    group.get(event.id).photos.push(photo);
   }
  }
  const orientations=groups.portrait.size||groups.landscape.size?['portrait','landscape']:['square'];
  const count=Math.min(teaserLimit,Math.max(...orientations.map(orientation=>groups[orientation].size)));
  if(!count)return [];
  let deck=state.deck;
  if(!deck||!orientations.includes(deck.orientation)||deck.ids.length!==count||deck.ids.some(id=>!groups[deck.orientation].has(id))){
   const history=Array.isArray(state.history)?state.history:[];
   const ages=new Map(history.map((id,index)=>[id,index]));
   const age=id=>ages.get(id)??history.length;
   const rank=id=>randomRank(id,albumVisit.seed);
   const options=orientations.filter(orientation=>groups[orientation].size>=count).map(orientation=>{
    const ids=[...groups[orientation].keys()].map(id=>({id,age:age(id),rank:rank(id)}))
     .sort((a,b)=>b.age-a.age||a.rank-b.rank).slice(0,count).map(entry=>entry.id);
    return {orientation,ids,unseen:ids.filter(id=>!ages.has(id)).length,age:ids.reduce((sum,id)=>sum+age(id),0)};
   });
   state.deck=deck=options.sort((a,b)=>b.unseen-a.unseen||b.age-a.age||rank(a.orientation)-rank(b.orientation))[0];
   rememberTeasers(deck.ids);
  }
  const entries=deck.ids.map(id=>groups[deck.orientation].get(id));
  const target={portrait:.7,landscape:1.55,square:1}[deck.orientation];
  const average=averageTeaserRatio(entries.map(({photos})=>eventCover(photos,target)));
  return entries.map(({event,photos})=>({event,photo:eventCover(photos,average)}));
 }
 function plainNote(body){
  const copy=body.cloneNode(true);
  for(const block of copy.querySelectorAll('p,div,li,ol,ul,br'))block.after(' ');
  return copy.textContent.trim().replace(/\s+/g,' ');
 }
 function glowImage(){
  const image=new Image();
  image.className='timeline-photo-glow';
  image.alt='';
  image.loading='lazy';
  image.decoding='async';
  return image;
 }
 function setGlow(image,photo,weight){
  const source=photo.url;
  if(weight>0&&source&&image.getAttribute('src')!==source)image.src=source;
  image.style.setProperty('--glow-weight',String(weight));
 }
 function teaserCard({event,photo},action=()=>open(event.id),registry=albumCardImages,controls='albumTimeline'){
  const teaser=button('','timeline-teaser',action);
  teaser.dataset.timelineTeaser=event.id;
  teaser.setAttribute('aria-controls',controls);
  const title=eventTitle(event)||fallbackEventTitle(event);
  const note=primaryNote(event),description=note?.html?note:event.notes.find(item=>item.html);
  const copy=makeElement('span','timeline-teaser-copy');
  copy.append(makeElement('strong','timeline-teaser-title',title));
  if(description)copy.append(makeElement('span','timeline-note-excerpt',plainNote(noteBody(description.html))));
  const art=makeElement('span','timeline-teaser-art');
  const cover=preview(photo,registry),glow=glowImage();
  const paint=()=>setGlow(glow,photo,1);
  cover.addEventListener('load',paint);
  paint();
  art.append(glow,cover);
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
  const featured=featuredTeasers(moments);
  const cards=featured.map(item=>teaserCard(item,()=>openLandingMoment(item.event),albumCardImages,'grid'));
  if(cards.length){
   gallery.style.setProperty('--timeline-teaser-ratio',String(averageTeaserRatio(featured.map(({photo})=>photo))));
   const shown=new Set(featured.map(({event})=>event));
   cards.push(moreTeaser(moments.filter(event=>!shown.has(event))));
  }
  const x=gallery.scrollLeft,focused=document.activeElement?.dataset.timelineTeaser;
  gallery.replaceChildren(...cards);
  gallery.hidden=!cards.length;
  gallery.scrollLeft=x;
  if(focused)(cards.find(card=>card.dataset.timelineTeaser===focused)||$('albumTimelineOpen')).focus({preventScroll:true});
 }
 // The moment grid is a distinct destination from the chronological timeline.
 function gridRecommendations(moments,id,range=null){
  const current=moments.findIndex(event=>event.id===id);
  const exact=current>=0&&(!range||(moments[current].start===range.start&&moments[current].end===range.end));
  // Events already arrive in chronological order. Never wrap to an older event.
  // For a broader date filter, continue only after the end of the selected period.
  const next=exact?moments.slice(current+1):range?moments.filter(event=>event.start>range.end):[];
  return next.filter(event=>event.id!==id&&event.photos.length).slice(0,teaserLimit);
 }
 // Direct path from the album teaser. Browser Back returns to the album, not the timeline.
 function openLandingMoment(event){
  if(!albumLanding||atHome||active||loading||isOpen())return;
  const range=gridMomentRange(event);
  BildraumHistory.enter('album-grid',()=>openAlbumOverview(),()=>openLandingMoment(event));
  openAlbumGrid(null,event.id,false,false,false);
  gridTimeRange=range;gridTimeSort=true;gridFilterPanel='time';
  applyFilter(true);
  $('gridTimeSelect').focus({preventScroll:true});
 }
 function gridMomentRange(event){return {id:event.id,title:eventTitle(event)||clockLabel(event),start:event.start,end:event.end};}
 function momentForRange(moments,range){
  if(!range)return null;
  const exact=moments.find(event=>event.id===range.id)||moments.find(event=>event.start===range.start&&event.end===range.end);
  if(exact)return exact;
  // The time dropdown also contains generated ranges (time:...) and whole days.
  // Resolve those to the timeline event with the most photos inside the interval.
  let best=null,score=0;
  for(const event of moments){const count=event.photos.filter(photo=>photo.takenAt>=range.start&&photo.takenAt<=range.end).length;if(count>score){best=event;score=count;}}
  return best;
 }
 function renderGridTeasers(){
  gridTeaserPreviews.clear();
  if(atHome||albumLanding||singleColumn||!gridTimeRange||!photos.length)return;
  const settings=library.albums[currentFolderId];
  const moments=events(allPhotos,normalizeTimeCollections(settings?.timeCollections),settings?.timeNotes||[],settings?.deletedTimeEvents||[]);
  const current=momentForRange(moments,gridTimeRange);
  const others=gridRecommendations(moments,current?.id,gridTimeRange);
  const section=makeElement('section','moment-grid-teasers');
  section.setAttribute('aria-labelledby','momentGridTeaserTitle');
  const heading=makeElement('div','moment-grid-teaser-heading');
  const title=makeElement('h2','album-section-title',others.length?'Nächste Momente':'Momente');title.id='momentGridTeaserTitle';
  const overview=button('Zum Zeitstrahl','album-section-link moment-grid-overview',()=>openTimelineFromGrid(current?.id||''));
  overview.append(icon('arrow'));heading.append(title,overview);section.append(heading);
  if(others.length){
   const rail=makeElement('div','album-rail');
   const featured=others.map(event=>({event,photo:eventCover(event.photos)}));
   rail.style.setProperty('--timeline-teaser-ratio',String(averageTeaserRatio(featured.map(item=>item.photo))));
   for(const item of featured)rail.append(teaserCard(item,()=>switchGridMoment(item.event),gridTeaserPreviews,'grid'));
   section.append(rail);
  }
  grid.append(section);
  for(const [photo,images] of gridTeaserPreviews)for(const image of images)observeAlbumPreview(image,photo);
 }
 function switchGridMoment(event){
  if(atHome||albumLanding||active||!gridTimeRange||event.id===gridTimeRange.id)return;
  const oldRange=gridTimeRange,oldY=window.scrollY,folder=currentFolderId,epoch=selectionEpoch;
  const next=gridMomentRange(event);
  const show=(range,y=0)=>{
   if(folder!==currentFolderId||epoch!==selectionEpoch||atHome||albumLanding||active)return;
   if(visit?.grid&&visit.folder===folder)visit.gridEvent=range.id;
   gridTimeRange=range;gridTimeSort=true;gridFilterPanel='time';singleColumn=false;
   applyFilter(true);window.scrollTo(0,y);
   $('gridTimeSelect').focus({preventScroll:true});
  };
  BildraumHistory.enter('moment-grid',()=>show(oldRange,oldY),()=>show(next));
  show(next);
 }
 function openTimelineFromGrid(eventId){
  if(atHome||albumLanding||active||loading||!gridTimeRange)return;
  if(canReturn()){fromGrid(eventId);return;}
  const saved={range:gridTimeRange,timeSort:gridTimeSort,panel:gridFilterPanel,palette:gridPaletteFilter,similarity:gridSimilarityFilter,collection:collectionFilters,rating:filterMode.value,threshold:threshold.value,orientation:orientation.value,singleColumn,y:window.scrollY,albumScroll,albumReturnFocus};
  BildraumHistory.enter('timeline',close,()=>openTimelineFromGrid(eventId));
  visit={folder:currentFolderId,open:true,grid:false,albumY:albumScroll,gridEvent:null,timelineY:0,teaserEvent:eventId,slides:new Map(),expanded:new Set(),gridReturn:saved};
  stopGridObserver();albumLanding=true;syncScreen();renderCount();
  focusTimelineEvent(eventId);
 }
 function focusTimelineEvent(id){
  const event=id&&timelineEvent(id);
  if(event){event.scrollIntoView({block:'start'});event.focus({preventScroll:true});}
  else{window.scrollTo(0,0);$('timelineTitle').focus({preventScroll:true});}
 }
 function returnToFilteredGrid(saved){
  reset();resetGridDiscovery();clearGrid();albumLanding=false;
  collectionFilters=saved.collection;filterMode.value=saved.rating;threshold.value=saved.threshold;orientation.value=saved.orientation;singleColumn=saved.singleColumn;
  gridTimeRange=saved.range;gridTimeSort=saved.timeSort;gridFilterPanel=saved.panel;gridPaletteFilter=saved.palette;gridSimilarityFilter=saved.similarity;albumScroll=saved.albumScroll;albumReturnFocus=saved.albumReturnFocus;
  applyFilter(false);window.scrollTo(0,saved.y);
  grid.querySelector('.moment-grid-overview')?.focus({preventScroll:true});
 }
 function eventPreviews(photos){
  const cover=eventCover(photos);
  const others=photos.filter(photo=>photo!==cover);
  const count=Math.min(others.length,previewLimit-1);
  const spaced=Array.from({length:count},(_,i)=>others[count===1?0:Math.round(i*(others.length-1)/(count-1))]);
  return [cover,...spaced];
 }
 function carouselDot(action){
  const control=button('','timeline-photo-dot',event=>{
   if(event.pointerType!=='touch')action();
  });
  control.addEventListener('pointerup',event=>{
   if(event.pointerType!=='touch'||!event.isPrimary)return;
   const box=control.getBoundingClientRect();
   if(event.clientX>=box.left&&event.clientX<=box.right&&event.clientY>=box.top&&event.clientY<=box.bottom)action();
  });
  return control;
 }
 function eventPhotos(event,photos){
  const gallery=makeElement('div','timeline-photos');
  const track=makeElement('div','timeline-photo-track');
  const strip=makeElement('div','timeline-photo-strip');
  track.setAttribute('role','group');
  track.setAttribute('aria-label','Fotovorschau');
  track.append(strip);
  const glows=photos.map(glowImage);
  const last=photos.length-1;
  let current=Math.min(visit?.slides.get(event.id)||0,last),position=current;
  function paintGlow(){
   for(const [index,glow] of glows.entries()){
    setGlow(glow,photos[index],Math.max(0,1-Math.abs(position-index)));
   }
  }
  function paint(index,settle=false){
   position=clamp(index,0,last);
   gallery.classList.toggle('is-settling',settle);
   strip.style.transform='translate3d('+(-100*position)+'%,0,0)';
   paintGlow();
  }
  for(const photo of photos){
   const image=preview(photo,previews);
   observeAlbumPreview(image,photo);
   image.addEventListener('load',paintGlow);
   strip.append(image);
  }
  gallery.append(...glows,track);

  const controls=makeElement('div','timeline-photo-controls');
  const dots=makeElement('div','timeline-photo-dots');
  function select(index){
   clearTimeout(wheelEnd);
   wheelDistance=0;
   const target=clamp(index,0,last);
   if(target===current&&position===target)return;
   dots.children[current]?.setAttribute('aria-current','false');
   current=target;
   dots.children[current]?.setAttribute('aria-current','true');
   visit?.slides.set(event.id,current);
   paint(current,true);
  }
  let drag=null,suppressTap=false,wheelDistance=0,wheelEnd=0;
  track.onclick=()=>{if(!suppressTap)openGrid(event);};
  if(last){
   track.tabIndex=0;
   dots.setAttribute('role','group');
   dots.setAttribute('aria-label','Vorschaubild wählen');
   for(let index=0;index<photos.length;index++){
    const dot=carouselDot(()=>select(index));
    dot.setAttribute('aria-label','Vorschaubild '+(index+1)+' von '+photos.length);
    dot.setAttribute('aria-current',String(index===current));
    dots.append(dot);
   }
   controls.append(dots);
   track.addEventListener('keydown',e=>{
    const target={ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:last}[e.key];
    if(target===undefined)return;
    e.preventDefault();
    select(target);
   });
   track.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    suppressTap=false;
    clearTimeout(wheelEnd);
    wheelDistance=0;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),horizontal:false};
   });
   track.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.horizontal){
     if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
     suppressTap=true;
     if(Math.abs(dx)<=Math.abs(dy)){drag=null;return;}
     drag.horizontal=true;
     drag.position=(track.getBoundingClientRect().left-strip.getBoundingClientRect().left)/Math.max(1,track.clientWidth);
     track.setPointerCapture(e.pointerId);
    }
    const distance=dx/Math.max(1,track.clientWidth);
    paint(drag.position-clamp(distance,-1,1));
   });
   track.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    const {x,at,horizontal}=drag;
    drag=null;
    if(!horizontal)return;
    const dx=e.clientX-x,speed=Math.abs(dx)/Math.max(1,performance.now()-at);
    const swipe=Math.abs(dx)>=Math.min(96,track.clientWidth*.22)||(Math.abs(dx)>=25&&speed>.35);
    select(current+(swipe?-Math.sign(dx):0));
   });
   function cancelDrag(e){
    if(drag?.id!==e.pointerId)return;
    drag=null;
    suppressTap=true;
    paint(current,true);
   }
   track.addEventListener('pointercancel',cancelDrag);
   track.addEventListener('lostpointercapture',e=>{if(e.target===track)cancelDrag(e);});
   track.addEventListener('wheel',e=>{
    const delta=e.deltaX||(e.shiftKey?e.deltaY:0);
    if(!delta||(!e.shiftKey&&Math.abs(delta)<=Math.abs(e.deltaY)))return;
    e.preventDefault();
    const width=Math.max(1,track.clientWidth),unit=e.deltaMode===1?16:e.deltaMode===2?width:1;
    wheelDistance+=delta*unit;
    paint(current+clamp(wheelDistance/width,-1,1));
    clearTimeout(wheelEnd);
    wheelEnd=setTimeout(()=>{
     const step=Math.abs(wheelDistance)>Math.min(70,width*.18)?Math.sign(wheelDistance):0;
     wheelDistance=0;
     if(track.isConnected)select(current+step);
    },100);
   },{passive:false});
  }
  paint(current);
  const count=event.photos.length,photoCount=numberFormat.format(count);
  const open=button(photoCount,'timeline-photo-count',()=>openGrid(event));
  open.setAttribute('aria-label',photoCount+(count===1?' Foto ansehen':' Fotos ansehen'));
  controls.append(open);
  gallery.append(controls);
  return gallery;
 }
 function eventDescription(event,title){
  const mainNote=primaryNote(event),blocks=[],parts=[];
  for(const note of event.notes){
   const block=makeElement('div','timeline-note');
   if(note.title&&(note.title!==title||note!==mainNote)){
    block.append(makeElement('strong','',note.title));
    parts.push(note.title);
   }
   if(note.html){
    const body=noteBody(note.html);
    parts.push(plainNote(body));
    block.append(body);
   }
   if(note!==mainNote){
    const change=iconAction('note','Weitere Beschreibung bearbeiten',()=>editNote(event,note,change));
    block.append(change);
   }
   if(block.children.length)blocks.push(block);
  }
  const description=parts.filter(Boolean).join(' ');
  if(!description)return null;
  const section=makeElement('div','timeline-description');
  const excerpt=button('','timeline-note-toggle',()=>toggle(true,true));
  excerpt.append(makeElement('span','timeline-note-excerpt',description));
  const expanded=makeElement('div','timeline-note-expanded');
  expanded.id='timeline-description-'+(++descriptionId);
  expanded.tabIndex=-1;
  excerpt.setAttribute('aria-controls',expanded.id);
  const collapse=button('','timeline-note-collapse',()=>toggle(false,true));
  collapse.append(icon('chevronUp'),document.createTextNode('Weniger lesen'));
  expanded.append(...blocks,collapse);
  section.append(excerpt,expanded);
  function toggle(open,focus){
   excerpt.hidden=open;
   expanded.hidden=!open;
   excerpt.setAttribute('aria-expanded',String(open));
   if(open)visit?.expanded.add(event.id);
   else visit?.expanded.delete(event.id);
   if(focus){
    (open?expanded:excerpt).focus({preventScroll:true});
    if(!open)excerpt.scrollIntoView({block:'nearest'});
   }
  }
  toggle(visit?.expanded.has(event.id)||false,false);
  return section;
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
  const description=eventDescription(event,title);
  if(description)body.append(description);
  if(count){
   const photos=eventPreviews(event.photos);
   body.style.setProperty('--capture-ratio',String(photos[0].ratio||1.5));
   body.append(eventPhotos(event,photos));
  }else body.append(makeElement('p','subtle','Keine Fotos in diesem Zeitraum.'));
  item.append(body);
  return item;
 }
 function isOpen(){return !!visit?.open&&visit.folder===currentFolderId&&albumLanding&&!atHome&&!loading;}
 function canReturn(){return !!visit?.grid&&visit.folder===currentFolderId&&!atHome&&!albumLanding&&!active&&!loading;}
 function render(){
  if(!isOpen())return;
  $('timelineBack').lastChild.textContent=visit.gridReturn?'Zurück zum Grid':'Zur Albumübersicht';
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
  visit={folder:currentFolderId,open:true,grid:false,albumY:window.scrollY,gridEvent:null,timelineY:0,teaserEvent:teaserKey,slides:new Map(),expanded:new Set()};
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
  if(visit.gridReturn){returnToFilteredGrid(visit.gridReturn);return;}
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
  visit.open=false;
  visit.grid=true;
  visit.timelineY=window.scrollY;
  visit.gridEvent=event?.id||null;
  visit.timelineOrigin=visit.gridEvent;
  if(event){
   const range=gridMomentRange(event);
   openTimeCollection(range);
  }else openAlbumGrid(null,'timeline',feed,false);
  albumScroll=visit.albumY;
  $('gridTimelineBack').focus({preventScroll:true});
 }
 function openGrid(event){leaveForGrid(event);}
 function openGallery(feed){leaveForGrid(null,feed);}
 function fromGrid(anchor=''){
  if(!canReturn())return;
  if(typeof anchor!=='string')anchor='';
  if(BildraumHistory.backTo('timeline',()=>fromGrid(anchor)))return;
  const {timelineY,timelineOrigin}=visit;
  resetGridDiscovery();
  if(collectionFilters)restoreAlbumFilters();
  clearGrid();
  albumLanding=true;
  visit.open=true;
  visit.grid=false;
  syncScreen();
  renderCount();
  if(anchor){focusTimelineEvent(anchor);return;}
  window.scrollTo(0,timelineY);
  const event=timelineEvent(timelineOrigin);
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
  gridTeaserPreviews.clear();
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
  $('timelineEventPeriod').addEventListener('toggle',refreshOpenTimeTimeline);
  $('timelineNoteDialog').addEventListener('close',()=>{
   const trigger=edit?.trigger;
   edit=null;
   const fields=$('timeCollectionFields');
   if(fields.parentNode===$('timelinePeriodFields'))$('timeCollectionFieldsSlot').append(fields);
   clearClosedTimeRangePreviews();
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
  for(const image of gridTeaserPreviews.get(photo)||[])albumPreview(image,photo);
 }
 // Read the same moment membership and displayed title as the timeline, including deleted events.
 function photoMomentTitle(photo){
  if(!photo?.takenAt||!currentFolderId)return '';
  const settings=library.albums[currentFolderId];
  const matches=events(allPhotos,normalizeTimeCollections(settings?.timeCollections),settings?.timeNotes||[],settings?.deletedTimeEvents||[]).filter(event=>event.photos.some(p=>p.key===photo.key));
  const event=matches.find(e=>e.id===gridTimeRange?.id)||matches.find(e=>eventTitle(e))||matches[0];
  return event?(eventTitle(event)||fallbackEventTitle(event)):'';
 }
 function filmMoments(picks){
  const settings=library.albums[currentFolderId],allowed=new Set(picks.map(p=>p.key));
  return events(allPhotos,normalizeTimeCollections(settings?.timeCollections),settings?.timeNotes||[],settings?.deletedTimeEvents||[]).flatMap(event=>{
   const keys=event.photos.map(p=>p.key).filter(key=>allowed.has(key));
   if(!keys.length)return [];
   const note=primaryNote(event),body=note?.html||event.notes.find(n=>n.html)?.html;
   return [{id:event.id,title:eventTitle(event)||fallbackEventTitle(event),description:plainNote(noteBody(body)).slice(0,1000),keys}]
  })
 }
 return {photoMomentTitle,filmMoments,init,isOpen,canReturn,openGallery,render,renderLanding,renderGridTeasers,reset,cleanNotes,cleanDeletedEvents,refresh,previews:()=>previews};
})();
