'use strict';
(() => {
 const section=$('albumTagGameSection'), teaser=$('albumTagGameTeaser');
 const dialog=$('albumTagGameDialog'), title=$('albumTagGameTitle');
 const form=$('albumTagGameForm'), grid=$('albumTagGamePhotos'), input=$('albumTagGameInput');
 const choices=$('albumTagGameChoices'), editor=$('albumTagGameEditor'), add=$('albumTagGameAdd');
 const apply=$('albumTagGameApply'), skip=$('albumTagGameSkip');
 const status=$('albumTagGameStatus'), progress=$('albumTagGameProgress'), done=$('albumTagGameDone');
 const profiles=new WeakMap(),undo=$('albumTagGameUndo');
 let preview=null, previewJob=null, round=null, editingGroup=null;

 const current=run=>!!(run && run.folder===currentFolderId && run.epoch===selectionEpoch && albumLanding && !atHome && !loading);
 const context=()=>({folder:currentFolderId,epoch:selectionEpoch});
 const canUse=photo=>!!(photo.url && spectrumSource(photo));
 function pool(){
  const unique=new Map();
  for(const photo of allPhotos){
   if(!canUse(photo))continue;
   const key=albumCoverKey(photo);
   if(!unique.has(key))unique.set(key,photo);
  }
  return [...unique.values()];
 }

 async function measure(photo){
  const source=spectrumSource(photo);
  const old=profiles.get(photo);
  if(old?.source===source)return old.value;
  const value=(async()=>{
   try{
    const img=new Image();
    img.src=photo.url;
    await img.decode();
    const canvas=document.createElement('canvas');
    const size=40;
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0,size,size);
    const pixels=ctx.getImageData(0,0,size,size).data;
    const tone=new Float32Array(size*size),histogram=new Uint16Array(32);
    for(let i=0;i<tone.length;i++){
     const p=i*4;
     const alpha=pixels[p+3]/255;
     tone[i]=alpha*(pixels[p]*.2126+pixels[p+1]*.7152+pixels[p+2]*.0722)/255+(1-alpha)*.5;
     histogram[Math.min(31,Math.floor(tone[i]*32))]++;
    }
    function percentile(part){
     let count=0;
     for(let i=0;i<histogram.length;i++){
      count+=histogram[i];
      if(count>=tone.length*part)return i/31;
     }
     return 1;
    }
    let edges=0,energy=0,flat=0;
    for(let y=0;y<size;y+=5){
     for(let x=0;x<size;x+=5){
      let blockEnergy=0,blockEdges=0;
      for(let dy=0;dy<4;dy++){
       for(let dx=0;dx<4;dx++){
        const i=(y+dy)*size+x+dx;
        const change=(Math.abs(tone[i]-tone[i+1])+Math.abs(tone[i]-tone[i+size]))/2;
        blockEnergy+=change;
        if(change>.075)blockEdges++;
       }
      }
      edges+=blockEdges;
      energy+=blockEnergy;
      if(blockEnergy/16<.025)flat++;
     }
    }
    return {
     contrast:percentile(.9)-percentile(.1),
     detail:edges/1024,
     texture:energy/1024,
     quiet:flat/64
    };
   }catch{return null;}
  })();
  profiles.set(photo,{source,value});
  return value;
 }

 function shuffle(items){
  for(let i=items.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
 }

 function distance(a,b){
  if(!a||!b)return 1;
  return Math.abs(a.contrast-b.contrast)*.38+
   Math.abs(a.quiet-b.quiet)*.34+
   Math.abs(a.detail-b.detail)*.20+
   Math.abs(a.texture-b.texture)*.08;
 }

 function orientationGroups(items, photoOf){
  return [
   items.filter(item=>photoOf(item).ratio<1),
   items.filter(item=>photoOf(item).ratio>1)
  ].filter(group=>group.length>=4);
 }

 function validBoard(photos){
  return photos.length===4 && orientationGroups(photos,photo=>photo).length>0 &&
   photos.every(photo=>allPhotos.includes(photo)&&canUse(photo));
 }

 async function pick(run,usage=new Map()){
  const candidates=shuffle(pool()).map(photo=>{
   const uses=usage.get(albumCoverKey(photo))||0;
   return {photo,uses,tags:tagsOf(photo).length};
  }).sort((a,b)=>a.uses-b.uses||a.tags-b.tags);
  const score=group=>group.slice(0,4).reduce((sum,item)=>sum+item.uses,0);
  const groups=shuffle(orientationGroups(candidates,item=>item.photo))
   .sort((a,b)=>score(a)-score(b));
  if(!groups.length)return [];
  const sampled=groups[0].slice(0,40);
  for(let i=0;i<sampled.length;i+=4){
   if(!current(run))return [];
   await Promise.all(sampled.slice(i,i+4).map(async item=>{item.profile=await measure(item.photo);}));
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  const anchor=sampled.shift();
  sampled.sort((a,b)=>a.uses-b.uses||
   (distance(anchor.profile,a.profile)+Math.min(a.tags,5)*.02)-
   (distance(anchor.profile,b.profile)+Math.min(b.tags,5)*.02));
  return shuffle([anchor,...sampled.slice(0,3)]).map(({photo})=>photo);
 }

 function imageFor(photo){
  const image=new Image();
  albumPreview(image,photo);
  image.alt='';
  image.decoding='async';
  observeAlbumPreview(image,photo);
  return image;
 }

 function renderTagTeaser(){
  if(!albumLanding || atHome || loading || !currentFolderId || !albumSectionEnabled(section.id) || allPhotos.length<4){
   section.hidden=true;
   return;
  }
  if(current(preview)&&validBoard(preview.photos)){
   section.hidden=false;
   [...$('albumTagGamePreview').children].forEach((image,index)=>{
    const photo=preview.photos[index];
    albumPreview(image,photo);
    observeAlbumPreview(image,photo);
   });
   return;
  }
  if(current(previewJob))return;
  const run=context();
  previewJob=run;
  void pick(run).then(photos=>{
   if(!current(run)||previewJob!==run||!albumSectionEnabled(section.id))return;
   section.hidden=photos.length!==4;
   if(section.hidden)return;
   preview={...run,photos};
   const target=$('albumTagGamePreview');
   removeAlbumPreviews(target);
   target.replaceChildren(...photos.map(imageFor));
   if(!gridObserver)startGridObserver();
  }).finally(()=>{if(previewJob===run)previewJob=null;});
 }

 function markUse(photos){
  for(const photo of photos){
   const key=albumCoverKey(photo);
   round.usage.set(key,(round.usage.get(key)||0)+1);
  }
 }

 const tagKey=name=>name.toLocaleLowerCase('de');
 function selectedPhotos(){
  return round.photos.filter(photo=>round.selected.has(photo.key)&&allPhotos.includes(photo));
 }
 function tagCoverage(photos,record=tagRecord()){
  const counts=new Map();
  for(const photo of photos){
   for(const id of new Set(tagsOf(photo)))counts.set(id,(counts.get(id)||0)+1);
  }
  const idsByName=new Map((record?.tags||[]).map(tag=>[tagKey(tag.name),tag.id]));
  const liveIds=new Set(idsByName.values());
  return tag=>counts.get(liveIds.has(tag.id)?tag.id:idsByName.get(tagKey(tag.name)))||0;
 }
 function pendingTags(photos,coverage){
  return [...round.tags.values()].filter(tag=>coverage(tag)<photos.length);
 }
 function updateApply(){
  const photos=selectedPhotos(), total=photos.length, coverage=tagCoverage(photos);
  const pending=pendingTags(photos,coverage);
  for(const button of choices.querySelectorAll('[data-tag-key]')){
   const count=coverage({id:button.dataset.tagId,name:button.dataset.tagName});
   const all=total>0&&count===total;
   const marker=button.querySelector('.tag-game-assignment');
   button.dataset.coverage=all?'all':count?'some':'none';
   button.disabled=all;
   button.setAttribute('aria-pressed',String(!all&&round.tags.has(button.dataset.tagKey)));
   if(count)button.setAttribute('aria-description',`Bereits auf ${count} von ${total} ausgewählten Fotos vergeben`);
   else button.removeAttribute('aria-description');
   marker.hidden=!count;
   marker.textContent=all?'✓':count?`${count}/${total}`:'';
  }
  apply.disabled=total<2||!pending.length||!editor.hidden;
  apply.textContent=pending.length>1 ? `${pending.length} Tags anwenden` : 'Tag anwenden';
 }

 function showEditor(group,items){
  editingGroup=group;
  $('albumTagGameEditorLabel').textContent=group.id ? `Neuer Tag in „${group.name}“` : 'Neuer Tag ohne Kategorie';
  input.value='';
  add.disabled=true;
  items.after(editor);
  editor.hidden=false;
  updateApply();
  input.focus();
 }

 function hideEditor(){
  editingGroup=null;
  editor.hidden=true;
  input.value='';
  form.insertBefore(editor,form.querySelector('.tag-game-actions'));
 }

 function renderTags(){
  const groups=(tagRecord()?.tagGroups||[]).map(group=>({...group,tags:[]}));
  groups.push({id:'',name:groups.length?'Ohne Kategorie':'Tags',tags:[]});
  const byGroup=new Map(groups.map(group=>[group.id,group]));
  const record=tagRecord();
  const existing=sortedTags(record).map(tag=>({...tag,groupId:record.tagGroupOf?.[tag.id]||''}));
  const known=new Set(existing.map(tag=>tagKey(tag.name)));
  const tags=[...existing,...[...round.drafts.values()].filter(tag=>!known.has(tagKey(tag.name)))];
  for(const tag of tags)(byGroup.get(tag.groupId)||byGroup.get('')).tags.push(tag);
  hideEditor();
  choices.replaceChildren(...groups.map(group=>{
   const category=document.createElement('section'),heading=document.createElement('h3'),items=document.createElement('div');
   category.className='tag-game-category';
   heading.textContent=group.name;
   items.className='tag-chips';
   for(const tag of group.tags){
    const key=tagKey(tag.name);
    const button=chip(tag,false,()=>{
     if(round.tags.has(key))round.tags.delete(key);
     else round.tags.set(key,tag);
     status.textContent='';
     updateApply();
    });
    button.dataset.tagKey=key;
    button.dataset.tagId=tag.id||'';
    button.dataset.tagName=tag.name;
    const marker=document.createElement('span');
    marker.className='tag-game-assignment';
    marker.setAttribute('aria-hidden','true');
    marker.hidden=true;
    button.append(marker);
    items.append(button);
   }
   items.append(tagGroupAdd(group,()=>showEditor(group,items)));
   category.append(heading,items);
   return category;
  }));
  updateApply();
 }

 function addDraftTag(){
  const name=normalTag(input.value);
  if(!name||!editingGroup)return;
  const key=tagKey(name);
  const record=tagRecord();
  const existing=record&&findTag(record,name);
  const draft=round.drafts.get(key);
  const tag=existing ? {...existing,groupId:record.tagGroupOf?.[existing.id]||''}
   : draft || {name,groupId:editingGroup.id};
  if(!existing&&!draft)round.drafts.set(key,tag);
  round.tags.set(key,tag);
  renderTags();
  const chip=[...choices.querySelectorAll('[data-tag-key]')].find(button=>button.dataset.tagKey===key);
  (chip?.disabled ? chip.parentElement.querySelector('.tag-group-add') : chip)?.focus({preventScroll:true});
  status.textContent='';
 }

 let suspending=false;
 function editPhoto(button,photo){
  if(!dialog.open||!current(round)||!round.photos.includes(photo)||!grid.contains(button))return;
  const run=round, y=dialog.scrollTop, pageY=window.scrollY;
  const source=captureViewPhoto(button.firstElementChild,photo);
  const draft=editingGroup&&{group:editingGroup,value:input.value};
  suspending=true;
  dialog.close();
  openGameDetail(run.photos,photo,source,(item,from)=>{
   if(round!==run||!current(run)||dialog.open)return;
   window.scrollTo(0,pageY);
   renderTags();
   dialog.showModal();
   fitOpenDialogs();
   const target=grid.children[run.photos.indexOf(item)]||button;
   target.focus({preventScroll:true});
   if(draft){
    const groups=tagRecord()?.tagGroups||[];
    const n=draft.group.id?groups.findIndex(g=>g.id===draft.group.id):groups.length;
    const items=choices.children[n]?.querySelector('.tag-chips');
    if(items){
     showEditor(draft.group,items);
     input.value=draft.value;
     input.oninput();
    }
   }
   dialog.scrollTop=y;
   if(from&&canMorph()){
    const to=target.getBoundingClientRect();
    if(!rectOnScreen(to))return;
    const im=target.firstElementChild.cloneNode();
    im.alt='';
    Object.assign(im.style,{position:'fixed',pointerEvents:'none',objectFit:'cover',borderRadius:'8px',zIndex:10});
    dialog.append(im);
    const frame=r=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    im.animate([frame(from.rect),frame(to)],{duration:Motion.returnPhoto,easing:'ease-out'}).finished.then(()=>im.remove(),()=>im.remove());
   }
  });
 }
 function bindEdit(button,photo){
  const hold=Gestures.bindHold(button,()=>editPhoto(button,photo),{
   enabled:()=>dialog.open&&grid.contains(button),feedback:true,capture:true
  });
  button.setAttribute('aria-keyshortcuts','T');
  button.setAttribute('aria-description','Gedrückt halten oder T drücken, um dieses Foto zu taggen');
  button.oncontextmenu=e=>e.preventDefault();
  button.onkeydown=e=>{
   if(e.key.toLowerCase()==='t'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat){
    e.preventDefault();
    hold.cancel();
    editPhoto(button,photo);
   }
  };
  button.addEventListener('click',e=>{
   if(hold.consume(e)){e.preventDefault();e.stopImmediatePropagation();}
  },true);
 }
 function renderBoard(){
  undo.disabled=!round.history.length;
  title.textContent='Vier Fotos, dein Blick. Was passt zusammen?';
  progress.textContent=`Aufgabe ${round.completed+1} von ${albumRoundSize}`;
  done.hidden=true;
  form.hidden=false;
  status.textContent='';
  const ratio=Math.exp(round.photos.reduce((sum,{ratio})=>
   sum+Math.log(Number.isFinite(ratio)&&ratio>0?ratio:1),0)/round.photos.length);
  grid.style.setProperty('--board-ratio',String(ratio));
  skip.hidden=orientationGroups(pool(),photo=>photo).reduce((count,group)=>count+group.length,0)<=4;
  removeAlbumPreviews(grid);
  grid.replaceChildren(...round.photos.map(photo=>{
   const button=document.createElement('button');
   button.type='button';
   button.className='tag-game-photo';
   button.setAttribute('aria-label',photo.name||'Foto');
   button.setAttribute('aria-pressed',String(round.selected.has(photo.key)));
   button.append(imageFor(photo));
   bindEdit(button,photo);
   button.onclick=()=>{
    if(round.selected.has(photo.key))round.selected.delete(photo.key);
    else round.selected.add(photo.key);
    button.setAttribute('aria-pressed',String(round.selected.has(photo.key)));
    status.textContent='';
    updateApply();
   };
   return button;
  }));
  if(!gridObserver)startGridObserver();
  renderTags();
 }

 function renderReward(){
  undo.disabled=!round.history.length;
  title.textContent='Tag-Runde';
  progress.textContent='';
  form.hidden=true;
  status.textContent='';
  done.hidden=false;
  const count=round.tagged.size;
  $('albumTagGameReward').textContent=count===1?'1 Foto hat einen neuen Tag.':`${count.toLocaleString('de-DE')} Fotos haben einen neuen Tag.`;
  if(!round.celebrated){
   round.celebrated=true;
   celebrateAlbumRound(done);
  }
 }

 async function nextBoard(run){
  undo.disabled=true;
  const request={};
  run.request=request;
  const previousHeight=grid.firstElementChild?.getBoundingClientRect().height;
  run.photos=[];
  run.selected=new Set();
  run.tags=new Map();
  run.drafts=new Map();
  hideEditor();
  form.hidden=true;
  done.hidden=true;
  status.textContent='Wir suchen vier Fotos …';
  const photos=await pick(run,run.usage);
  if(!current(run)||round!==run||run.request!==request)return;
  run.photos=photos;undo.disabled=!run.history.length;
  if(photos.length!==4){
   status.textContent='Für eine Aufgabe braucht es vier verfügbare Fotos im Hoch- oder vier im Querformat.';
   return;
  }
  markUse(photos);
  if(dialog.open){
   renderBoard();
   if(previousHeight && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    const height=grid.firstElementChild.getBoundingClientRect().height;
    for(const tile of grid.children)tile.animate(
     [{height:previousHeight+'px'},{height:height+'px'}],{duration:Motion.board,easing:'ease-out'});
   }
   dialog.scrollTop=0;
   title.focus({preventScroll:true});
  }
 }

 function newRound(){
  round={...context(),photos:[],selected:new Set(),tags:new Map(),drafts:new Map(),usage:new Map(),tagged:new Set(),completed:0,celebrated:false,history:[]};
  if(current(preview)&&validBoard(preview.photos)){
   round.photos=preview.photos;
   markUse(round.photos);
   renderBoard();
  }else void nextBoard(round);
 }

 teaser.onclick=()=>{
  if(!albumLanding||active||dialog.open)return;
  dialog.showModal();
  BildraumHistory.enter('tag-game',()=>{if(dialog.open)dialog.close();});
  fitOpenDialogs();
  if(!current(round))newRound();
  else if(round.completed>=albumRoundSize)renderReward();
  else if(validBoard(round.photos))renderBoard();
  else void nextBoard(round);
  dialog.scrollTop=0;
  title.focus({preventScroll:true});
 };
 $('albumTagGameClose').onclick=()=>dialog.close();
 $('albumTagGameAgain').onclick=()=>{
  preview=null;
  newRound();
 };
 $('albumTagGameDoneClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{
  if(suspending){suspending=false;return;}
  if(dialog.open)return;
  BildraumHistory.close('tag-game');
  removeAlbumPreviews(grid);
  if(round?.completed===albumRoundSize){
   round=null;
   preview=null;
   previewJob=null;
  }
  if(albumLanding&&albumVisit&&!atHome&&!loading){
   albumCardsSignature='';
   renderAlbumCards();
   if(!section.hidden)teaser.focus({preventScroll:true});
  }
 });
 input.oninput=()=>{add.disabled=!normalTag(input.value);};
 input.onkeydown=event=>{
  if(event.key!=='Enter')return;
  event.preventDefault();
  addDraftTag();
 };
 add.onclick=addDraftTag;
 $('albumTagGameCancelTag').onclick=()=>{
  const trigger=editor.previousElementSibling?.querySelector('.tag-group-add');
  hideEditor();
  updateApply();
  trigger?.focus({preventScroll:true});
 };
 function snapshot(){return {photos:round.photos.slice(),selected:new Set(round.selected),tags:new Map(round.tags),drafts:new Map(round.drafts),tagged:new Set(round.tagged),completed:round.completed,changes:[],day:tagActivityDay()};}
 skip.onclick=()=>{if(current(round)&&round.photos.length){round.history.push(snapshot());void nextBoard(round)}};
 undo.onclick=()=>{
  if(!current(round)||!round.history.length||Metadata.blocked())return;
  const last=round.history.at(-1);
  for(const {photo,ids} of last.changes){
   if(!allPhotos.includes(photo))continue;
   for(const id of ids)undoGameTag(photo,id,true,last.day);
  }
  round.history.pop();round.request=null;round.photos=last.photos;round.selected=last.selected;round.tags=last.tags;round.drafts=last.drafts;round.tagged=last.tagged;round.completed=last.completed;round.celebrated=false;
  hideEditor();renderBoard();dialog.scrollTop=0;
 };
 form.onsubmit=event=>{
  event.preventDefault();
  if(!current(round)||form.hidden||!editor.hidden||!round.tags.size)return;
  const photos=selectedPhotos();
  if(photos.length<2)return;
  const record=tagRecord(true);
  if(!record)return;
  const pending=pendingTags(photos,tagCoverage(photos,record));
  if(!pending.length){updateApply();return;}
  const ids=new Set();
  for(const selected of pending){
   const existing=record.tags.find(tag=>tag.id===selected.id)||findTag(record,selected.name);
   const tag=existing||ensureAlbumTag(record,selected.name);
   if(!existing&&record.tagGroups.some(group=>group.id===selected.groupId))record.tagGroupOf[tag.id]=selected.groupId;
   ids.add(tag.id);
  }
  const last=snapshot();let changed=0;
  for(const photo of photos){
   const assigned=tagsOf(photo);
   const combined=[...new Set([...assigned,...ids])];
   if(combined.length===assigned.length)continue;
   last.changes.push({photo,ids:combined.filter(id=>!assigned.includes(id))});
   writePhotoTags(record,photo,combined);
   round.tagged.add(photo.key);
   changed++;
  }
  if(!changed){updateApply();return;}
  ratingDirty=true;
  saveTags();
  round.history.push(last);round.completed++;
  if(round.completed===albumRoundSize){
   renderReward();
   dialog.scrollTop=0;
   title.focus({preventScroll:true});
  }else void nextBoard(round);
 };
 window.BildraumAlbumGames={renderTagTeaser,reset(){
  round=null;
  preview=null;
  previewJob=null;
  if(dialog.open)dialog.close();
 }};
 renderTagTeaser();
})();
