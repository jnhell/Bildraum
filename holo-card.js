'use strict';
(()=>{
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const ZOOM=1.10;
 const FLASH_DURATION=460,FLASH_SPARK=210;
 const FOILS=['lines','diamond','rings','prism','waves'];
 function foilPattern(key){let hash=2166136261;for(const c of String(key)){hash=Math.imul(hash^c.charCodeAt(0),16777619);}return FOILS[(hash>>>0)%FOILS.length];}
 const flashDelay=y=>Math.round(clamp(y,0,1)*(FLASH_DURATION-FLASH_SPARK));
 const angleDelta=(angle,origin)=>((angle-origin+540)%360)-180;
 function tilt(beta,gamma,origin,screenAngle=0){
  if(![beta,gamma,origin?.beta,origin?.gamma].every(Number.isFinite))return null;
  const x=angleDelta(gamma,origin.gamma),y=angleDelta(beta,origin.beta),r=screenAngle*Math.PI/180;
  return {x:clamp((x*Math.cos(r)+y*Math.sin(r))/24,-1,1),y:clamp((y*Math.cos(r)-x*Math.sin(r))/24,-1,1)};
 }
 function crop(w,h,iw,ih,x=0,y=0,zoom=ZOOM){
  if(![w,h,iw,ih].every(n=>Number.isFinite(n)&&n>0))return null;
  const scale=Math.max(w/iw,h/ih)*zoom,width=iw*scale,height=ih*scale;
  return {width,height,x:(width-w)*.5*clamp(x,-1,1),y:(height-h)*.5*clamp(y,-1,1)};
 }
 // Calculate the directional shadow cast by the raised rim.
 function rimShadow(w,x=0,y=0){
  const depth=clamp(w*.038,8,18);
  return {x:depth*clamp(x,-1,1),y:depth*clamp(y,-1,1)};
 }
 // The recessed image and rim shadow move against the card tilt, independently of the foil.
 function recessOffsets(travel,w,x,y){
  const u=clamp(-x,-1,1),v=clamp(-y,-1,1);
  return {image:{x:travel.x*u,y:travel.y*v},shadow:rimShadow(w,u,v)};
 }
 // Pick only bright local peaks, not broad bright areas. Downsampled pixels stay on-device.
 function findHighlights(rgba,w,h,max=10){
  // The opening detail flash remains restrained; the interactive card can find up to 36 peaks.
  const limit=clamp(Math.floor(max)||0,0,36);
  const expanded=limit>10;
  if(!limit||w<9||h<9||rgba.length<w*h*4)return [];
  const light=new Float32Array(w*h),sum=new Float64Array((w+1)*(h+1)),stride=w+1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,j=i*4;
   light[i]=(rgba[j]*.2126+rgba[j+1]*.7152+rgba[j+2]*.0722)*rgba[j+3]/65025;
   sum[(y+1)*stride+x+1]=light[i]+sum[y*stride+x+1]+sum[(y+1)*stride+x]-sum[y*stride+x];
  }
  function average(x,y,r){
   const l=Math.max(0,x-r),t=Math.max(0,y-r),rgt=Math.min(w,x+r+1),b=Math.min(h,y+r+1);
   return (sum[b*stride+rgt]-sum[t*stride+rgt]-sum[b*stride+l]+sum[t*stride+l])/((rgt-l)*(b-t));
  }
  const candidates=[],radius=Math.max(3,Math.round(Math.min(w,h)*.035));
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const v=light[y*w+x];if(v<(expanded ? .73 : .81))continue;
   if(light[y*w+x-1]>v||light[y*w+x+1]>v||light[(y-1)*w+x]>v||light[(y+1)*w+x]>v)continue;
   const near=average(x,y,1),surround=average(x,y,radius),contrast=v-surround;
   if(contrast<(expanded ? .09 : .13)||near-surround<(expanded ? .025 : .035))continue;
   const flanks=[[x-radius,y],[x+radius,y],[x,y-radius],[x,y+radius]];
   if(flanks.filter(([a,b])=>v-average(clamp(a,0,w-1),clamp(b,0,h-1),0)>.09).length<3)continue;
   candidates.push({x:(x+.5)/w,y:(y+.5)/h,score:contrast*.72+v*.28});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const selected=[],gap=Math.max(4,Math.min(w,h)*(expanded ? .064 : .105));
  for(const p of candidates){
   if(selected.some(q=>Math.hypot((q.x-p.x)*w,(q.y-p.y)*h)<gap))continue;
   selected.push(p);if(selected.length>=limit)break;
  }
  return selected;
 }
 function sparkleStrength(x,y,phase,motion){
  const angle=x*Math.cos(phase)+y*Math.sin(phase);
  const alignment=Math.max(0,1-Math.abs(angle-.33)/.38);
  return alignment*clamp(motion,0,1);
 }
 // Number cards from the entire collection, independent of filters or current traversal.
 function collectorNumber(collection,photo,rating){
  if(!photo)return '';
  const cards=collection.filter(p=>rating(p)===5);
  const position=cards.findIndex(p=>p===photo||p.key===photo.key);
  return position<0?'':(position+1)+' / '+cards.length;
 }
 // A deliberate flick must be fast, long, predominantly horizontal and reasonably straight.
 // Slow or short drags, and broad diagonal movements, belong to the tilt interaction.
 function swipeDirection(dx,dy,elapsed,width,path=Math.hypot(dx,dy),maxY=Math.abs(dy)){
  if(![dx,dy,elapsed,width,path,maxY].every(Number.isFinite)||elapsed<=0||width<=0)return 0;
  const distance=Math.abs(dx),threshold=clamp(width*.24,80,160);
  if(distance<threshold||elapsed>520||distance/elapsed<.34||distance<Math.max(Math.abs(dy),maxY)*1.65||distance<path*.78)return 0;
  return dx<0?1:-1;
 }
 const eligible=(stars,enabled,normal)=>stars===5&&enabled!==false&&normal===true;
 if(typeof module!=='undefined'&&module.exports){module.exports={tilt,crop,eligible,angleDelta,findHighlights,sparkleStrength,rimShadow,recessOffsets,collectorNumber,swipeDirection,foilPattern,FOILS,flashDelay,FLASH_DURATION,FLASH_SPARK,ZOOM};return;}
 const tiltKey='bildraum.holo.tilt.v1',ambientKey='bildraum.holo.ambient.v1';
 let localAmbient=true;
 function ambientChoice(){try{const saved=localStorage.getItem(ambientKey);return saved===null?localAmbient:saved==='true'}catch{return localAmbient}}
 function setAmbientChoice(on){localAmbient=!!on;try{localStorage.setItem(ambientKey,String(localAmbient))}catch{}}

 function motionChoice(){try{const v=localStorage.getItem(tiltKey);return v===null?null:v==='true'}catch{return null}}
 let motionGranted=false,localChoice=null;
 function choice(){return motionChoice()??localChoice}
 function setChoice(value){localChoice=value;try{localStorage.setItem(tiltKey,String(value))}catch{}}
 async function allowMotion(){try{motionGranted=motionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function'||await window.DeviceOrientationEvent.requestPermission()==='granted'}catch{motionGranted=false}setChoice(motionGranted);return motionGranted}
 function mount(host=null){
 const $=id=>document.getElementById(id);
 const trigger=$('holoTrigger'),dialog=$('holoDialog'),stage=$('holoStage'),card=$('holoCard'),image=$('holoImage'),photoWindow=$('holoPhotoWindow'),plane=$('holoImagePlane'),glints=$('holoHighlights'),permission=$('holoPermission'),hint=$('holoHint'),setting=$('holoEnabled');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),seen=new Set(),detailSeen=new Set();
 const detailFlash=$('holoDetailFlash');let detailPending=null,detailFrame=0,detailTimer=0;
 const momentHeading=$('holoMoment'),capturePanel=$('holoCapture'),ambientOption=$('holoAmbientEnabled');let captureRequest=null;
 if(ambientOption){ambientOption.checked=ambientChoice();ambientOption.onchange=()=>{setAmbientChoice(ambientOption.checked);$('holoAmbient').hidden=!ambientChoice()};}
 let current=null,currentAlbum=null,src='',opened=false,baseline=null,frame=0,tiltTarget={x:0,y:0},pos={x:0,y:0},pointer=null,swipeStart=null,leaving=false,cardMotion=null,manualUntil=0,permissionGranted=false,sensorSeen=false,travel=null,peaks=[],motion=0,highlightJob=0,rimWidth=0;
 const activePhoto=()=>host?host.photo():photos[index],activeAlbum=()=>host?host.album():currentFolderId,rate=p=>host?host.rating(p):ratingOf(p);
 const Design=window.BildraumCardDesign,cardHeading=$('holoCardHeading'),emblem=$('holoEmblem'),editDialog=$('holoEditDialog'),editForm=$('holoEditForm');
 const canEdit=!host&&!!Design&&!!editDialog&&!!editForm;let draft=null,editAlbum=null,editKey=null,saving=false,colorChoices=[],editorLayoutWidth=0,cropCenter={x:0,y:0};
 function savedDesign(){return Design.clean(library.albums[currentAlbum]?.cardDesigns?.[current?.key])}
 function paintDesign(value){
  if(!canEdit||!current)return;
  const d=Design.clean(value),title=Design.title(d,current,BildraumTimeline.photoMomentTitle(current));
  momentHeading.textContent=title;momentHeading.title=title;momentHeading.hidden=false;image.alt=title;
  emblem.textContent=d.emoji;emblem.hidden=!d.emoji;
  card.dataset.foil=d.pattern==='auto'?foilPattern(detailKey(current)):d.pattern;
  card.dataset.tone=d.color==='gold'?'gold':d.color==='silver'?'silver':'color';
  if(d.color.startsWith('#'))card.style.setProperty('--holo-tint',d.color);else card.style.removeProperty('--holo-tint');
 }
 function pictureColors(){
  if(!image.complete||!image.naturalWidth||!image.naturalHeight)return [];
  try{
   const scale=Math.min(1,64/Math.max(image.naturalWidth,image.naturalHeight)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale));
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,c.width,c.height);return Design.palette(ctx.getImageData(0,0,c.width,c.height).data,8);
  }catch{return []}
 }
 function markColors(){for(const b of $('holoColors').children)b.setAttribute('aria-pressed',String(b.dataset.color===draft.color))}
 function colorButtons(){
  if(!draft)return;
  const target=$('holoColors');target.replaceChildren();
  const options=[['silver','Silber','linear-gradient(135deg,#747b89,#f5f6fb,#b4b8c2)'],['gold','Gold','linear-gradient(135deg,#805d25,#f7e5a0,#b38732)']];
  const colors=[...colorChoices];if(draft.color.startsWith('#')&&!colors.includes(draft.color))colors.push(draft.color);
  colors.forEach((v,i)=>options.push([v,'Bildfarbe '+(i+1),v]));
  for(const [value,label,swatch] of options){
   const b=document.createElement('button');b.type='button';b.dataset.color=value;b.title=label;b.setAttribute('aria-label',label);
   const dot=document.createElement('span');dot.className='holo-color-swatch';dot.style.setProperty('--swatch',swatch);
   const text=document.createElement('span');text.textContent=value==='silver'||value==='gold'?label:String(colors.indexOf(value)+1);
   b.append(dot,text);b.onclick=()=>{draft.color=value;markColors();paintDesign(draft);size()};target.append(b);
  }markColors();
 }
 function fitEditPreview(){
  if(!canEdit||!editDialog.open||!opened)return;
  dialog.classList.add('holo-editing');
  dialog.style.setProperty('--holo-edit-height',Math.ceil(editDialog.getBoundingClientRect().height)+'px');
  size();
 }
 function openEditor(){
  if(!canEdit||!opened||!current||editDialog.open)return;
  editorLayoutWidth=Math.max(320,card.offsetWidth);draft=savedDesign();editAlbum=currentAlbum;editKey=current.key;colorChoices=pictureColors();
  $('holoEditName').value=draft.title;$('holoEditName').placeholder=Design.title({},current,BildraumTimeline.photoMomentTitle(current));
  $('holoEditEmoji').value=draft.emoji;$('holoEditPattern').value=draft.pattern;$('holoEditStatus').textContent='';
  colorButtons();editDialog.showModal();fitEditPreview();recenter();$('holoEditClose').focus({preventScroll:true});
 }
 function previewEdit(){
  if(!draft)return;
  draft={...draft,title:$('holoEditName').value,emoji:$('holoEditEmoji').value,pattern:$('holoEditPattern').value};
  $('holoEditStatus').textContent='';paintDesign(draft);size();
 }
 if(canEdit){
  $('holoEdit').onclick=openEditor;$('holoEditClose').onclick=()=>{if(!saving)editDialog.close()};
  $('holoEditName').oninput=previewEdit;$('holoEditEmoji').oninput=previewEdit;$('holoEditPattern').onchange=previewEdit;
  editDialog.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  editDialog.addEventListener('close',()=>{
   draft=null;editAlbum=null;editKey=null;editorLayoutWidth=0;dialog.classList.remove('holo-editing');dialog.style.removeProperty('--holo-edit-height');
   if(opened&&current){paintDesign(savedDesign());size();$('holoEdit').focus({preventScroll:true})}
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(fitEditPreview).observe(editDialog);
  editForm.onsubmit=async e=>{
   e.preventDefault();if(saving||!draft||editAlbum!==currentAlbum||editKey!==current?.key)return;
   previewEdit();const value=Design.clean(draft);
   if($('holoEditEmoji').value.trim()&&!value.emoji){$('holoEditStatus').textContent='Bitte ein Emoji eingeben oder das Feld leer lassen.';return}
   const album=editAlbum,key=editKey,old=library.albums[album],map=Design.cleanMap(old?.cardDesigns);map[key]=value;
   library.albums[album]={...old,cardDesigns:map};
   saving=true;const submit=editForm.querySelector('[type=submit]');submit.disabled=true;
   let success=false;try{success=await saveLibrary()}catch{}
   saving=false;submit.disabled=false;
   if(!success){if(library.albums[album]?.cardDesigns===map){if(old)library.albums[album]=old;else delete library.albums[album]}$('holoEditStatus').textContent='Die Gestaltung konnte nicht gespeichert werden. Bitte erneut versuchen.';return}
   if(currentAlbum===album&&current?.key===key)large.alt=value.title||`Bild ${index+1} von ${photos.length}`;
   if(editDialog.open)editDialog.close();
  };
 }

 function enabled(){if(host)return host.enabled();return !!currentFolderId&&library.albums[currentFolderId]?.holoEnabled!==false;}
 function normal(){if(host)return host.normal();return !!(active&&!atHome&&!tagMode&&!detailReview&&!slidePlaying&&!window.BildraumPro?.isOpen()&&$('filterPanel').hidden);}
 function photoEligible(){return eligible(rate(activePhoto()),enabled(),normal());}
 function detailMenuOpen(){return host?host.menu():menuVisible&&!ratingPanel.hidden;}
 function visualSource(){
  if(host)return host.source();
  if(large.classList.contains('is-sharp')&&large.naturalWidth&&large.getAttribute('src'))return large.getAttribute('src');
  const preview=$('basePreview');
  return !preview.hidden&&preview.getAttribute('src')?preview.getAttribute('src'):'';
 }
 function sync(){
  if(ambientOption)ambientOption.checked=ambientChoice();
  if(host){
   const p=activePhoto(),allowed=!!p&&photoEligible()&&host.ready();
   trigger.classList.toggle('holo-icon-only',!detailMenuOpen());
   trigger.hidden=!allowed;
   if(opened&&(!p||p!==current||!enabled()||!normal()))hide();
   if(!p||!photoEligible()||opened)clearDetailFlash();else queueDetailFlash();
   return;
  }
  const album=atHome?null:currentFolderId;
  $('holoSettings').hidden=!album;
  setting.checked=!!album&&enabled();
  const tiltOption=$('holoTiltEnabled');if(tiltOption)tiltOption.checked=choice()!==false;
  const p=photos[index];
  // The icon overlays the photo if necessary; the image never refits on rating or menu changes.
  trigger.classList.toggle('holo-icon-only',!detailMenuOpen());
  const allowed=!!p&&photoEligible()&&!settling&&target<0;
  trigger.hidden=!allowed;
  if(allowed){
   const key=JSON.stringify([album,p.key]);
   if(!seen.has(key)){if(seen.size>512)seen.clear();seen.add(key);trigger.classList.remove('holo-glint');void trigger.offsetWidth;trigger.classList.add('holo-glint');}
  }
  if(opened&&(!p||p.key!==current?.key||album!==currentAlbum||!enabled()))close();
  if(!normal()||opened||!p||!enabled()||ratingOf(p)!==5||detailPending&&detailPending.key!==detailKey(p))clearDetailFlash();
  else queueDetailFlash();
 }
 setting?.addEventListener('change',()=>{
  if(!currentFolderId)return;
  library.albums[currentFolderId]={...library.albums[currentFolderId],holoEnabled:setting.checked};
  void saveLibrary(true);sync();
 });
 function updateSource(){
  queueDetailFlash();
  if(!opened||current?.key!==activePhoto()?.key||currentAlbum!==activeAlbum())return;
  const next=visualSource();
  if(!next||next===src)return;
  src=next;++highlightJob;peaks=[];glints.replaceChildren();image.src=next;$('holoAmbientImage').src=next;
 }
 function positionCrop(){
  if(!travel)return;
  const {image:offset,shadow:rim}=recessOffsets(travel,rimWidth,pos.x,pos.y);
  const x=clamp(offset.x+cropCenter.x,-travel.x,travel.x),y=clamp(offset.y+cropCenter.y,-travel.y,travel.y);
  plane.style.transform='translate3d(calc(-50% + '+x.toFixed(2)+'px),calc(-50% + '+y.toFixed(2)+'px),0)';
  photoWindow.style.setProperty('--rim-shadow-x',rim.x.toFixed(2)+'px');
  photoWindow.style.setProperty('--rim-shadow-y',rim.y.toFixed(2)+'px');
 }
 function readHighlights(img,max=10){
  if(!img.naturalWidth||!img.naturalHeight)return [];
  try{
   const scale=Math.min(1,192/Math.max(img.naturalWidth,img.naturalHeight));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)return [];
   context.drawImage(img,0,0,canvas.width,canvas.height);
   return findHighlights(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,max);
  }catch{return [];} // Cross-origin pixels: no fabricated highlights.
 }
 function peakElement(point,i){
  const el=document.createElement('span');el.className='holo-peak';
  el.style.left=point.x*100+'%';el.style.top=point.y*100+'%';
  el.style.setProperty('--peak-size',String(12+(i%3)*3)+'px');
  return el;
 }
 function scanHighlights(){
  if(!opened||!image.naturalWidth||!image.naturalHeight)return;
  const job=++highlightJob;
  setTimeout(()=>{
   if(!opened||job!==highlightJob)return;
   peaks=readHighlights(image,36).map((point,i)=>({el:peakElement(point,i),phase:i*2.399963}));
   glints.replaceChildren(...peaks.map(p=>p.el));
  },180);
 }
 // The detail-view wave only uses the current visible photograph. It runs once per
 // photo per session, never while swiping, editing, morphing or a slideshow is active.
 function detailKey(p){return JSON.stringify([activeAlbum(),p?.key]);}
 function clearDetailFlash(){
  detailPending=null;cancelAnimationFrame(detailFrame);detailFrame=0;clearTimeout(detailTimer);detailTimer=0;
  if(!detailFlash.hidden){detailFlash.hidden=true;detailFlash.replaceChildren();}
 }
 function queueDetailFlash(){
  if(detailPending&&!detailFrame)detailFrame=requestAnimationFrame(runDetailFlash);
 }
 function photoShown(p){
  clearDetailFlash();
  if(!p||reduce.matches||!normal()||rate(p)!==5||!enabled())return;
  const key=detailKey(p);if(detailSeen.has(key))return;
  detailPending={key,lastSource:null};queueDetailFlash();
 }
 function runDetailFlash(){
  detailFrame=0;const p=activePhoto(),pending=detailPending;
  if(!pending)return;
  if(!p||pending.key!==detailKey(p)||!photoEligible()||opened||reduce.matches){clearDetailFlash();return;}
  if(host?!host.ready():settling||viewer.classList.contains('morphing')||pointers.size)return;
  const preview=host?null:$('basePreview'),sharp=host?true:large.classList.contains('is-sharp');
  const img=host?host.detailImage():sharp?large:!preview.hidden?preview:null;
  const base=host?host.detailBase():$('base');
  if(!base)return;
  if(detailFlash.parentNode!==base)base.append(detailFlash);
  if(!img?.complete||!img.naturalWidth||!img.naturalHeight)return;
  const source=img.currentSrc||img.src;
  if(!source||source===pending.lastSource)return;pending.lastSource=source;
  const points=readHighlights(img);
  if(!points.length){if(sharp)detailPending=null;return;}
  const rect=img.getBoundingClientRect(),baseRect=base.getBoundingClientRect();
  const scale=Math.min(rect.width/img.naturalWidth,rect.height/img.naturalHeight);
  const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
  if(!(w>0&&h>0)){pending.lastSource=null;return;}
  const left=rect.left+(rect.width-w)/2,top=rect.top+(rect.height-h)/2;
  const visibleTop=Math.max(top,baseRect.top),visibleBottom=Math.min(top+h,baseRect.bottom);
  const visibleLeft=Math.max(left,baseRect.left),visibleRight=Math.min(left+w,baseRect.right);
  if(visibleBottom<=visibleTop||visibleRight<=visibleLeft){pending.lastSource=null;return;}
  const visible=points.filter(point=>{const x=left+point.x*w,y=top+point.y*h;return x>=visibleLeft&&x<=visibleRight&&y>=visibleTop&&y<=visibleBottom;});
  if(!visible.length){if(sharp)detailPending=null;return;}
  detailPending=null;detailSeen.add(pending.key);if(detailSeen.size>1024)detailSeen.delete(detailSeen.values().next().value);
  detailFlash.style.left=(left-baseRect.left)+'px';detailFlash.style.top=(top-baseRect.top)+'px';
  detailFlash.style.width=w+'px';detailFlash.style.height=h+'px';
  detailFlash.replaceChildren(...visible.map((point,i)=>{
   const el=peakElement(point,i);el.style.setProperty('--peak-size',String(18+(i%3)*4)+'px');
   el.style.animationDelay=flashDelay((top+point.y*h-visibleTop)/(visibleBottom-visibleTop))+'ms';
   return el;
  }));
  detailFlash.hidden=false;
  detailTimer=setTimeout(()=>{detailFlash.hidden=true;detailFlash.replaceChildren();detailTimer=0;},FLASH_DURATION+20);
 }
 function render(){
  frame=0;
  if(!opened)return;
  const f=reduce.matches?1:.18;
  const dx=(tiltTarget.x-pos.x)*f,dy=(tiltTarget.y-pos.y)*f;
  pos.x+=dx;pos.y+=dy;
  motion=reduce.matches?0:Math.max(motion*.89,Math.min(1,Math.hypot(dx,dy)*32));
  stage.style.setProperty('--tilt-x',(-pos.y*13).toFixed(2)+'deg');
  stage.style.setProperty('--tilt-y',(pos.x*15).toFixed(2)+'deg');
  stage.style.setProperty('--foil-angle',(135+pos.x*58-pos.y*32).toFixed(1)+'deg');
  stage.style.setProperty('--shine-x',(50+pos.x*46).toFixed(1)+'%');
  stage.style.setProperty('--shine-y',(50+pos.y*46).toFixed(1)+'%');
  positionCrop();
  for(const p of peaks){const strength=sparkleStrength(pos.x,pos.y,p.phase,motion);p.el.style.opacity=strength.toFixed(3);p.el.style.setProperty('--peak-scale',(.65+strength*.65).toFixed(3));}
  if(Math.abs(tiltTarget.x-pos.x)+Math.abs(tiltTarget.y-pos.y)>.003||motion>.008)frame=requestAnimationFrame(render);
 }
 function move(x,y){tiltTarget={x:clamp(x,-1,1),y:clamp(y,-1,1)};if(!frame)frame=requestAnimationFrame(render);}
 function orient(e){
  if(!opened||editDialog?.open||choice()!==true||document.hidden||reduce.matches||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
  if(!baseline){baseline={beta:e.beta,gamma:e.gamma};}
  if(!sensorSeen){sensorSeen=true;hint.textContent='Neigen oder ziehen · Schnell wischen zum Blättern';permission.hidden=true;}
  if(pointer!==null||performance.now()<manualUntil)return;
  const value=tilt(e.beta,e.gamma,baseline,screen.orientation?.angle??window.orientation??0);
  if(value)move(value.x,value.y);
 }
 function recenter(){baseline=null;move(0,0);}
 function trackSwipe(e){
  if(!swipeStart)return;
  swipeStart.path+=Math.hypot(e.clientX-swipeStart.lastX,e.clientY-swipeStart.lastY);
  swipeStart.lastX=e.clientX;swipeStart.lastY=e.clientY;
  swipeStart.maxY=Math.max(swipeStart.maxY,Math.abs(e.clientY-swipeStart.y));
 }
 function pointerMove(e){
  if(pointer!==null&&e.pointerId!==pointer)return;
  if(pointer===null&&e.pointerType!=='mouse')return;
  if(pointer===e.pointerId)trackSwipe(e);
  const rect=stage.getBoundingClientRect();if(!rect.width||!rect.height)return;
  manualUntil=performance.now()+1400;
  move((e.clientX-rect.left-rect.width/2)/(rect.width*.42),(e.clientY-rect.top-rect.height/2)/(rect.height*.42));
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==0||leaving)return;
  if(pointer!==null){if(swipeStart)swipeStart.cancelled=true;return;}
  pointer=e.pointerId;swipeStart={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,path:0,maxY:0,time:performance.now(),width:stage.clientWidth,cancelled:false};
  try{stage.setPointerCapture(pointer);}catch{}pointerMove(e);
 });
 stage.addEventListener('pointermove',pointerMove);
 function release(e,cancelled=false){
  if(pointer!==e.pointerId)return;
  if(!cancelled)trackSwipe(e);
  const press=swipeStart;pointer=null;swipeStart=null;manualUntil=performance.now()+1000;
  if(!cancelled&&press&&!press.cancelled){
   const direction=swipeDirection(e.clientX-press.x,e.clientY-press.y,performance.now()-press.time,press.width,press.path,press.maxY);
   if(direction)swipeTo(direction);
  }
 }
 stage.addEventListener('pointerup',e=>release(e));stage.addEventListener('pointercancel',e=>release(e,true));stage.addEventListener('lostpointercapture',e=>release(e,true));
 stage.addEventListener('pointerleave',()=>{if(pointer===null)move(0,0);});
 stage.addEventListener('keydown',e=>{
  if(['PageUp','PageDown'].includes(e.key)){e.preventDefault();swipeTo(e.key==='PageUp'?-1:1);return;}
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
  e.preventDefault();manualUntil=performance.now()+1800;
  if(e.key==='Home')recenter();else move(tiltTarget.x+(e.key==='ArrowRight'?.2:e.key==='ArrowLeft'?-.2:0),tiltTarget.y+(e.key==='ArrowDown'?.2:e.key==='ArrowUp'?-.2:0));
 });
 function paintCapture(data){
  const make=typeof data?.make==='string'?data.make.trim():'',model=typeof data?.model==='string'?data.model.trim():'';
  const cameraLabel=model&&model.toLowerCase().startsWith(make.toLowerCase())?model:[make,model].filter(Boolean).join(' ');
  $('holoCamera').textContent=cameraLabel;$('holoCamera').hidden=!cameraLabel;
  $('holoLens').textContent=data?.lens||'';$('holoLens').hidden=!data?.lens;
  const values=window.BildraumPhotoMetadata?.formatExposureValues(data)||{};
  let count=0;
  for(const [id,key] of [['holoAperture','aperture'],['holoExposure','exposure'],['holoISO','iso'],['holoFocal','focal']]){
   const value=values[key]||'',el=$(id),available=!!value&&value!=='—';el.textContent=available?value:'';el.title=available?value:'';el.parentElement.hidden=!available;if(available)count++;
  }
  capturePanel.hidden=count===0;capturePanel.style.setProperty('--capture-columns',String(Math.max(1,count)));capturePanel.style.setProperty('--capture-compact-columns',String(Math.max(1,Math.min(2,count))));
 }
 function loadCardDetails(){
  captureRequest?.abort();
  const p=current,album=currentAlbum,core=window.BildraumPhotoMetadata;
  const title=host?host.moment(p):BildraumTimeline.photoMomentTitle(p);
  momentHeading.textContent=title;momentHeading.title=title;momentHeading.hidden=!title;
  if(canEdit)paintDesign(savedDesign());
  $('holoNumber').textContent=collectorNumber(host?host.collection():allPhotos,p,rate);
  paintCapture(host?host.metadata(p):core?.cached(p));
  if(host||!core)return;
  const request=captureRequest=new AbortController();
  void core.forPhoto(p,{remote:true,signal:request.signal}).then(data=>{
   if(opened&&current===p&&currentAlbum===album&&captureRequest===request&&!request.signal.aborted){paintCapture(data);size();}
  }).catch(()=>{});
 }
 function size(){
  if(!opened)return;
  const sourceRatio=image.complete&&image.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:Number(current?.ratio)||1;
  const ratio=canEdit?Design.cardRatio(sourceRatio):sourceRatio;
  const style=getComputedStyle(card),horizontal=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+2;
  const paddingVertical=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+2;
  const editing=canEdit&&editDialog.open,entrance=card.parentElement;
  const availableWidth=Math.max(1,stage.clientWidth-(editing?24:48)),availableHeight=Math.max(1,stage.clientHeight-(editing?20:36));
  let width=Math.max(canEdit?320:1,Math.min(availableWidth,720));
  if(editing)width=editorLayoutWidth||width;
  else{
   // Normal view may use the available width; never squeeze the text into a narrow strip.
   for(let pass=0;pass<4;pass++){
    card.style.width=width+'px';card.classList.toggle('holo-compact',width-horizontal<248);
    const chrome=paddingVertical+(cardHeading||momentHeading).offsetHeight+card.querySelector('.holo-stars').offsetHeight+capturePanel.offsetHeight+$('holoMeta').offsetHeight;
    const next=Math.max(canEdit?320:1,Math.min(width,Math.max(1,stage.clientHeight-chrome-36)*ratio+horizontal));
    if(width-next<.5||pass===3)break;
    width=next;
   }
  }
  card.style.width=width+'px';card.classList.toggle('holo-compact',width-horizontal<248);
  photoWindow.style.aspectRatio=String(ratio);
  if(canEdit){
   // The laid-out card (including title, stars, metadata and frame) remains unchanged.
   // The outer box tracks the scaled dimensions, so it is centered without overflow.
   const fit=Design.previewScale(card.offsetWidth,card.offsetHeight,availableWidth,availableHeight);
   entrance.classList.add('holo-fit');
   entrance.style.width=fit.width+'px';entrance.style.height=fit.height+'px';
   entrance.style.setProperty('--holo-scale',String(fit.scale));
  }
  rimWidth=photoWindow.clientWidth;
  const fit=crop(rimWidth,photoWindow.clientHeight,image.naturalWidth||sourceRatio,image.naturalHeight||1,1,1);
  if(fit){
   travel=fit;plane.style.width=fit.width+'px';plane.style.height=fit.height+'px';
   cropCenter={x:0,y:0};
   // If an extreme aspect ratio must be cropped, keep the manually marked subject centered.
   if(canEdit&&Math.abs(ratio-sourceRatio)>.001){
    const point=window.BildraumFocus?.pointFor(current,currentAlbum);
    if(point&&Number.isFinite(point.x)&&Number.isFinite(point.y))cropCenter={x:clamp((.5-point.x)*fit.width,-fit.x,fit.x),y:clamp((.5-point.y)*fit.height,-fit.y,fit.y)};
   }
  }
  positionCrop();
 }
 function adjacent(delta){return host?host.adjacent(delta):photos[index+delta];}
 function navigateDetail(delta){
  if(host)host.navigate(delta);
  else show(index+delta);
 }
 function swipeTo(delta){
  if(!opened||leaving||!delta||editDialog?.open)return;
  const next=adjacent(delta);if(!next)return;
  // Continue in the actual detail order, not a separate list of five-star images.
  // Normal photos never masquerade as collectible cards.
  if(!eligible(rate(next),enabled(),normal())){
   leaving=true;close(()=>navigateDetail(delta));return;
  }
  // Update the identity before the underlying detail emits its synchronous sync().
  current=next;src='';++highlightJob;glints.replaceChildren();peaks=[];travel=null;
  card.dataset.foil=foilPattern(detailKey(next));loadCardDetails();
  image.removeAttribute('src');$('holoAmbientImage').removeAttribute('src');
  recenter();navigateDetail(delta);
  if(!opened)return;
  updateSource();
  // Local thumbnails remain usable before the high-resolution detail has decoded.
  if(!src&&next.url){src=next.url;image.src=src;$('holoAmbientImage').src=src;}
  size();
  cardMotion?.cancel();
  if(!reduce.matches)cardMotion=card.parentElement.animate([
   {transform:'translateX('+delta*32+'px) rotateY('+delta*-7+'deg)',opacity:.45},
   {transform:'translateX(0) rotateY(0)',opacity:1}
  ],{duration:240,easing:'cubic-bezier(.16,.76,.25,1)'});
 }
 function open(replay=false){
  if(opened||!photoEligible()||(host?!host.ready():settling)||!activePhoto())return;
  const next=visualSource();if(!next){if(!host)navNotice('Das Foto wird noch geladen.');return;}
  if(!host){stopSlideshow();resetFade();clearGestures();clearTimeout(tapTimer);lastTap=0;}
  clearDetailFlash();current=activePhoto();currentAlbum=activeAlbum();src='';opened=true;
  card.dataset.foil=foilPattern(detailKey(current));
  loadCardDetails();
  baseline=null;sensorSeen=false;pointer=null;swipeStart=null;leaving=false;manualUntil=0;tiltTarget={x:0,y:0};pos={x:0,y:0};motion=0;travel=null;peaks=[];
  const opt=choice();
  hint.textContent=opt===null?'Neigung in den Einstellungen ausschaltbar · Schnell wischen zum Blättern':opt?'Neigen oder ziehen · Schnell wischen zum Blättern':'Ziehen zum Neigen · Schnell wischen zum Blättern';
  permission.hidden=reduce.matches||opt===false||opt===true&&(motionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function');
  $('holoAmbient').hidden=!ambientChoice();
  dialog.showModal();updateSource();size();move(0,0);
  window.addEventListener('deviceorientation',orient,{passive:true});window.addEventListener('resize',resize);
  screen.orientation?.addEventListener?.('change',recenter);
  if(!host&&!replay)BildraumHistory.enter('photo-holo',hide,()=>open(true));
  $('holoClose').focus({preventScroll:true});
 }
 function resize(){size();recenter();}
 function hide(){
  if(!opened)return;
  opened=false;editorLayoutWidth=0;if(editDialog?.open)editDialog.close();dialog.classList.remove('holo-editing');dialog.style.removeProperty('--holo-edit-height');captureRequest?.abort();captureRequest=null;window.removeEventListener('deviceorientation',orient);window.removeEventListener('resize',resize);screen.orientation?.removeEventListener?.('change',recenter);
  cancelAnimationFrame(frame);frame=0;cardMotion?.cancel();cardMotion=null;pointer=null;swipeStart=null;leaving=false;baseline=null;current=null;currentAlbum=null;src='';
  dialog.close();++highlightJob;image.removeAttribute('src');$('holoAmbientImage').removeAttribute('src');glints.replaceChildren();peaks=[];travel=null;motion=0;
  if(!trigger.hidden)trigger.focus({preventScroll:true});
 }
 function close(after){const finish=()=>{hide();if(typeof after==='function')after()};if(opened&&(host||!BildraumHistory.close('photo-holo',finish)))finish();}
 permission.addEventListener('click',async()=>{
  permissionGranted=await allowMotion();
  if(opened){permission.hidden=true;hint.textContent=permissionGranted?'Neigen oder ziehen · Schnell wischen zum Blättern':'Ziehen zum Neigen · Schnell wischen zum Blättern';recenter();}
 });
 trigger.addEventListener('click',()=>open());$('holoClose').addEventListener('click',close);
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 image.addEventListener('load',()=>{size();scanHighlights();if(canEdit&&editDialog.open){colorChoices=pictureColors();colorButtons();fitEditPreview()}});
 document.addEventListener('visibilitychange',()=>{if(opened)recenter();});
 reduce.addEventListener?.('change',()=>{if(opened){recenter();permission.hidden=reduce.matches||choice()===false||choice()===true&&(motionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function');}});
 if(!host){
 $('basePreview').addEventListener('load',queueDetailFlash);
 new MutationObserver(queueDetailFlash).observe(viewer,{attributes:true,attributeFilter:['class']});
 viewer.addEventListener('pointerdown',clearDetailFlash,{passive:true});
 viewer.addEventListener('wheel',clearDetailFlash,{passive:true});
 window.addEventListener('resize',()=>{if(detailPending){detailPending.lastSource=null;queueDetailFlash();}else clearDetailFlash();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearDetailFlash();});
 reduce.addEventListener?.('change',()=>{if(reduce.matches)clearDetailFlash();});
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
 new MutationObserver(sync).observe(ratingPanel,{attributes:true,attributeFilter:['hidden']});
 const tiltSetting=$('holoTiltEnabled');if(tiltSetting){tiltSetting.checked=choice()!==false;tiltSetting.onchange=async()=>{if(tiltSetting.checked)tiltSetting.checked=await allowMotion();else setChoice(false)};}
 }
 const api={sync,updateSource,photoShown,open,hide,isOpen:()=>opened};
 sync();return api;
 }
 window.BildraumHoloCore={mount,choice,setChoice,allowMotion,motionAuthorized:()=>motionGranted};
 if(document.getElementById('holoEnabled'))window.BildraumHolo=mount();
})();
