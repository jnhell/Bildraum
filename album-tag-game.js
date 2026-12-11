'use strict';
(() => {
 const section=$('albumTagGameSection'), teaser=$('albumTagGameTeaser');
 const dialog=$('albumTagGameDialog'), title=$('albumTagGameTitle');
 const form=$('albumTagGameForm'), grid=$('albumTagGamePhotos'), input=$('albumTagGameInput');
 const choices=$('albumTagGameChoices'), apply=$('albumTagGameApply'), skip=$('albumTagGameSkip');
 const status=$('albumTagGameStatus'), progress=$('albumTagGameProgress'), done=$('albumTagGameDone');
 const profiles=new WeakMap();
 let preview=null, previewJob=null, round=null;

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

 async function pick(run,usage=new Map()){
  const candidates=shuffle(pool()).map(photo=>{
   const uses=usage.get(albumCoverKey(photo))||0;
   return {photo,uses,tags:tagsOf(photo).length};
  }).sort((a,b)=>a.uses-b.uses||a.tags-b.tags);
  if(candidates.length<4)return [];
  const sampled=candidates.slice(0,40);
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
  image.src=photo.url;
  image.alt='';
  image.decoding='async';
  return image;
 }

 function renderTagTeaser(){
  if(!albumLanding || atHome || loading || !currentFolderId || !albumSectionEnabled(section.id) || allPhotos.length<4){
   section.hidden=true;
   return;
  }
  if(current(preview)&&preview.photos.every(photo=>allPhotos.includes(photo)&&canUse(photo))){
   section.hidden=false;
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
   $('albumTagGamePreview').replaceChildren(...photos.map(imageFor));
  }).finally(()=>{if(previewJob===run)previewJob=null;});
 }

 function markUse(photos){
  for(const photo of photos){
   const key=albumCoverKey(photo);
   round.usage.set(key,(round.usage.get(key)||0)+1);
  }
 }

 function updateChoices(){
  const query=normalTag(input.value).toLocaleLowerCase('de');
  const selectedPhotos=round.photos.filter(photo=>round.selected.has(photo.key));
  const usage=new Map();
  for(const photo of selectedPhotos){
   for(const id of tagsOf(photo))usage.set(id,(usage.get(id)||0)+1);
  }
  const suggestions=sortedTags(tagRecord())
   .filter(tag=>!query||tag.name.toLocaleLowerCase('de').includes(query))
   .sort((a,b)=>(usage.get(b.id)||0)-(usage.get(a.id)||0)).slice(0,8);
  choices.replaceChildren(...suggestions.map(tag=>chip(tag,tag.name.toLocaleLowerCase('de')===query,()=>{
   input.value=tag.name;
   round.name=tag.name;
   updateChoices();
   const picked=[...choices.children].find(button=>button.getAttribute('aria-pressed')==='true');
   picked?.focus({preventScroll:true});
  })));
  apply.disabled=round.selected.size<2||!query;
 }

 function renderBoard(){
  title.textContent='Vier Fotos, dein Blick. Was passt zusammen?';
  progress.textContent=`Aufgabe ${round.completed+1} von ${albumRoundSize}`;
  done.hidden=true;
  form.hidden=false;
  status.textContent='';
  input.value=round.name;
  skip.hidden=pool().length<=4;
  grid.replaceChildren(...round.photos.map(photo=>{
   const button=document.createElement('button');
   button.type='button';
   button.className='tag-game-photo';
   button.setAttribute('aria-label',photo.name||'Foto');
   button.setAttribute('aria-pressed',String(round.selected.has(photo.key)));
   button.append(imageFor(photo));
   button.onclick=()=>{
    if(round.selected.has(photo.key))round.selected.delete(photo.key);
    else round.selected.add(photo.key);
    button.setAttribute('aria-pressed',String(round.selected.has(photo.key)));
    status.textContent='';
    updateChoices();
   };
   return button;
  }));
  updateChoices();
 }

 function renderReward(){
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
  const request={};
  run.request=request;
  run.photos=[];
  run.selected=new Set();
  run.name='';
  form.hidden=true;
  done.hidden=true;
  status.textContent='Wir suchen vier Fotos …';
  const photos=await pick(run,run.usage);
  if(!current(run)||round!==run||run.request!==request)return;
  run.photos=photos;
  if(photos.length!==4){
   status.textContent='Für eine Aufgabe werden vier verfügbare Fotos benötigt.';
   return;
  }
  markUse(photos);
  if(dialog.open){
   renderBoard();
   dialog.scrollTop=0;
   title.focus({preventScroll:true});
  }
 }

 function newRound(){
  round={...context(),photos:[],selected:new Set(),name:'',usage:new Map(),tagged:new Set(),completed:0,celebrated:false};
  if(current(preview)&&preview.photos.every(photo=>allPhotos.includes(photo))){
   round.photos=preview.photos;
   markUse(round.photos);
   renderBoard();
  }else void nextBoard(round);
 }

 teaser.onclick=()=>{
  if(!albumLanding||dialog.open)return;
  dialog.showModal();
  fitOpenDialogs();
  if(!current(round))newRound();
  else if(round.completed>=albumRoundSize)renderReward();
  else if(round.photos.length===4&&round.photos.every(photo=>allPhotos.includes(photo)))renderBoard();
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
 input.oninput=()=>{
  round.name=input.value;
  status.textContent='';
  updateChoices();
 };
 input.addEventListener('change',()=>{round.name=input.value;});
 skip.onclick=()=>void nextBoard(round);
 form.onsubmit=event=>{
  event.preventDefault();
  if(!current(round)||form.hidden)return;
  const photos=round.photos.filter(photo=>round.selected.has(photo.key)&&allPhotos.includes(photo));
  if(photos.length<2)return;
  const name=normalTag(input.value);
  const record=tagRecord(true);
  if(!name||!record)return;
  const tag=ensureAlbumTag(record,name);
  const changed=photos.filter(photo=>!tagsOf(photo).includes(tag.id));
  if(!changed.length){
   status.textContent='Die ausgewählten Fotos haben diesen Tag bereits.';
   return;
  }
  for(const photo of changed){
   writePhotoTags(record,photo,[...tagsOf(photo),tag.id]);
   round.tagged.add(photo.key);
  }
  ratingDirty=true;
  saveTags();
  round.completed++;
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
