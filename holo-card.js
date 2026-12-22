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
  const limit=clamp(Math.floor(max)||0,0,10);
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
   const v=light[y*w+x];if(v<.81)continue;
   if(light[y*w+x-1]>v||light[y*w+x+1]>v||light[(y-1)*w+x]>v||light[(y+1)*w+x]>v)continue;
   const near=average(x,y,1),surround=average(x,y,radius),contrast=v-surround;
   if(contrast<.13||near-surround<.035)continue;
   const flanks=[[x-radius,y],[x+radius,y],[x,y-radius],[x,y+radius]];
   if(flanks.filter(([a,b])=>v-average(clamp(a,0,w-1),clamp(b,0,h-1),0)>.09).length<3)continue;
   candidates.push({x:(x+.5)/w,y:(y+.5)/h,score:contrast*.72+v*.28});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const selected=[],gap=Math.max(4,Math.min(w,h)*.105);
  for(const p of candidates){
   if(selected.some(q=>Math.hypot((q.x-p.x)*w,(q.y-p.y)*h)<gap))continue;
   selected.push(p);if(selected.length>=limit)break;
  }
  return selected;
 }
 function sparkleStrength(x,y,phase,motion){
  const angle=x*Math.cos(phase)+y*Math.sin(phase);
  const alignment=Math.max(0,1-Math.abs(angle-.33)/.28);
  return alignment*clamp(motion,0,1);
 }
 // Reuse the natural letterbox above or alongside the photo; reserve a rail only on collision.
 function detailRail(w,h,ratio,top=8,right=8,size=44){
  if(!(w>0&&h>0&&ratio>0))return 0;
  const height=Math.min(h,w/ratio),width=height*ratio;
  const clearance=top+size+4;
  return (h-height)/2>=clearance||(w-width)/2>=right+size+4?0:Math.min(clearance,Math.max(0,h-1));
 }
 const eligible=(stars,enabled,normal)=>stars===5&&enabled!==false&&normal===true;
 if(typeof module!=='undefined'&&module.exports){module.exports={tilt,crop,eligible,angleDelta,findHighlights,sparkleStrength,rimShadow,recessOffsets,detailRail,foilPattern,FOILS,flashDelay,FLASH_DURATION,FLASH_SPARK,ZOOM};return;}
 const trigger=$('holoTrigger'),dialog=$('holoDialog'),stage=$('holoStage'),card=$('holoCard'),image=$('holoImage'),photoWindow=$('holoPhotoWindow'),plane=$('holoImagePlane'),glints=$('holoHighlights'),permission=$('holoPermission'),hint=$('holoHint'),setting=$('holoEnabled');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),seen=new Set(),detailSeen=new Set();
 const detailFlash=$('holoDetailFlash');let detailPending=null,detailFrame=0,detailTimer=0;
 const momentHeading=$('holoMoment'),capturePanel=$('holoCapture');let captureRequest=null;
 let current=null,currentAlbum=null,src='',opened=false,baseline=null,frame=0,tiltTarget={x:0,y:0},pos={x:0,y:0},pointer=null,manualUntil=0,permissionGranted=false,sensorSeen=false,travel=null,peaks=[],motion=0,highlightJob=0,rimWidth=0;
 function enabled(){return !!currentFolderId&&library.albums[currentFolderId]?.holoEnabled!==false;}
 function normal(){return !!(active&&!atHome&&!tagMode&&!detailReview&&!slidePlaying&&!window.BildraumPro?.isOpen()&&$('filterPanel').hidden);}
 function photoEligible(){return eligible(ratingOf(photos[index]),enabled(),normal());}
 function detailMenuOpen(){return menuVisible&&!ratingPanel.hidden;}
 function detailInset(p,w,h,ratio){
  if(!normal()||!detailMenuOpen()||zoom>1.001||fillToggle.checked||!p||!enabled()||ratingOf(p)!==5)return 0;
  const style=getComputedStyle(trigger);
  return detailRail(w,h,ratio,parseFloat(style.top)||8,parseFloat(style.right)||8,parseFloat(style.width)||44);
 }
 function visualSource(){
  if(large.classList.contains('is-sharp')&&large.naturalWidth&&large.getAttribute('src'))return large.getAttribute('src');
  const preview=$('basePreview');
  return !preview.hidden&&preview.getAttribute('src')?preview.getAttribute('src'):'';
 }
 function sync(){
  const album=atHome?null:currentFolderId;
  $('holoSettings').hidden=!album;
  setting.checked=!!album&&enabled();
  const p=photos[index];
  // Refitting on preference/rating changes also keeps the button out of the picture.
  if(active&&p){const inset=detailInset(p,viewer.clientWidth,viewer.clientHeight,p.ratio||1);if((parseFloat($('base').style.getPropertyValue('--holo-top-inset'))||0)!==inset)fitImage(large,p.ratio);}
  const allowed=!!p&&photoEligible()&&detailMenuOpen()&&!settling&&target<0&&zoom<=1.001&&!fillToggle.checked;
  trigger.hidden=!allowed;
  if(allowed){
   const key=JSON.stringify([album,p.key]);
   if(!seen.has(key)){if(seen.size>512)seen.clear();seen.add(key);trigger.classList.remove('holo-glint');void trigger.offsetWidth;trigger.classList.add('holo-glint');}
  }
  if(opened&&(!p||p.key!==current?.key||album!==currentAlbum||!enabled()))close();
  if(!normal()||opened||!p||!enabled()||ratingOf(p)!==5||detailPending&&detailPending.key!==detailKey(p))clearDetailFlash();
  else queueDetailFlash();
 }
 setting.addEventListener('change',()=>{
  if(!currentFolderId)return;
  library.albums[currentFolderId]={...library.albums[currentFolderId],holoEnabled:setting.checked};
  void saveLibrary(true);sync();
 });
 function updateSource(){
  queueDetailFlash();
  if(!opened||current?.key!==photos[index]?.key||currentAlbum!==currentFolderId)return;
  const next=visualSource();
  if(!next||next===src)return;
  src=next;++highlightJob;peaks=[];glints.replaceChildren();image.src=next;
 }
 function positionCrop(){
  if(!travel)return;
  const {image:offset,shadow:rim}=recessOffsets(travel,rimWidth,pos.x,pos.y);
  plane.style.transform='translate3d(calc(-50% + '+offset.x.toFixed(2)+'px),calc(-50% + '+offset.y.toFixed(2)+'px),0)';
  photoWindow.style.setProperty('--rim-shadow-x',rim.x.toFixed(2)+'px');
  photoWindow.style.setProperty('--rim-shadow-y',rim.y.toFixed(2)+'px');
 }
 function readHighlights(img){
  if(!img.naturalWidth||!img.naturalHeight)return [];
  try{
   const scale=Math.min(1,192/Math.max(img.naturalWidth,img.naturalHeight));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)return [];
   context.drawImage(img,0,0,canvas.width,canvas.height);
   return findHighlights(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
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
   peaks=readHighlights(image).map((point,i)=>({el:peakElement(point,i),phase:i*2.399963}));
   glints.replaceChildren(...peaks.map(p=>p.el));
  },180);
 }
 // The detail-view wave only uses the current visible photograph. It runs once per
 // photo per session, never while swiping, editing, morphing or a slideshow is active.
 function detailKey(p){return JSON.stringify([currentFolderId,p?.key]);}
 function clearDetailFlash(){
  detailPending=null;cancelAnimationFrame(detailFrame);detailFrame=0;clearTimeout(detailTimer);detailTimer=0;
  if(!detailFlash.hidden){detailFlash.hidden=true;detailFlash.replaceChildren();}
 }
 function queueDetailFlash(){
  if(detailPending&&!detailFrame)detailFrame=requestAnimationFrame(runDetailFlash);
 }
 function photoShown(p){
  clearDetailFlash();
  if(!p||reduce.matches||!normal()||ratingOf(p)!==5||!enabled())return;
  const key=detailKey(p);if(detailSeen.has(key))return;
  detailPending={key,lastSource:null};queueDetailFlash();
 }
 function runDetailFlash(){
  detailFrame=0;const p=photos[index],pending=detailPending;
  if(!pending)return;
  if(!p||pending.key!==detailKey(p)||!photoEligible()||opened||reduce.matches){clearDetailFlash();return;}
  if(settling||viewer.classList.contains('morphing')||pointers.size)return;
  const preview=$('basePreview'),sharp=large.classList.contains('is-sharp');
  const img=sharp?large:!preview.hidden?preview:null;
  if(!img?.complete||!img.naturalWidth||!img.naturalHeight)return;
  const source=img.currentSrc||img.src;
  if(!source||source===pending.lastSource)return;pending.lastSource=source;
  const points=readHighlights(img);
  if(!points.length){if(sharp)detailPending=null;return;}
  const rect=img.getBoundingClientRect(),baseRect=$('base').getBoundingClientRect();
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
  if(!opened||document.hidden||reduce.matches||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
  if(!baseline){baseline={beta:e.beta,gamma:e.gamma};}
  if(!sensorSeen){sensorSeen=true;hint.textContent='Neige dein Gerät oder ziehe das Bild.';permission.hidden=true;}
  if(pointer!==null||performance.now()<manualUntil)return;
  const value=tilt(e.beta,e.gamma,baseline,screen.orientation?.angle??window.orientation??0);
  if(value)move(value.x,value.y);
 }
 function recenter(){baseline=null;move(0,0);}
 function pointerMove(e){
  if(pointer!==null&&e.pointerId!==pointer)return;
  if(pointer===null&&e.pointerType!=='mouse')return;
  const rect=stage.getBoundingClientRect();if(!rect.width||!rect.height)return;
  manualUntil=performance.now()+1400;
  move((e.clientX-rect.left-rect.width/2)/(rect.width*.42),(e.clientY-rect.top-rect.height/2)/(rect.height*.42));
 }
 stage.addEventListener('pointerdown',e=>{if(e.button!==0||pointer!==null)return;pointer=e.pointerId;try{stage.setPointerCapture(pointer);}catch{}pointerMove(e);});
 stage.addEventListener('pointermove',pointerMove);
 function release(e){if(pointer!==e.pointerId)return;pointer=null;manualUntil=performance.now()+1000;}
 stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);stage.addEventListener('lostpointercapture',release);
 stage.addEventListener('pointerleave',()=>{if(pointer===null)move(0,0);});
 stage.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
  e.preventDefault();manualUntil=performance.now()+1800;
  if(e.key==='Home')recenter();else move(tiltTarget.x+(e.key==='ArrowRight'?.2:e.key==='ArrowLeft'?-.2:0),tiltTarget.y+(e.key==='ArrowDown'?.2:e.key==='ArrowUp'?-.2:0));
 });
 function paintCapture(data){
  const values=window.BildraumPhotoMetadata?.formatExposureValues(data)||{};
  for(const [id,key] of [['holoAperture','aperture'],['holoExposure','exposure'],['holoISO','iso'],['holoFocal','focal']]){
   const value=values[key]||'—',el=$(id);el.textContent=value;el.title=value;
  }
 }
 function loadCardDetails(){
  captureRequest?.abort();
  const p=current,album=currentAlbum,core=window.BildraumPhotoMetadata;
  const title=BildraumTimeline.photoMomentTitle(p);
  momentHeading.textContent=title;momentHeading.title=title;momentHeading.hidden=!title;
  paintCapture(core?.cached(p));
  if(!core)return;
  const request=captureRequest=new AbortController();
  void core.forPhoto(p,{remote:true,signal:request.signal}).then(data=>{
   if(opened&&current===p&&currentAlbum===album&&captureRequest===request&&!request.signal.aborted)paintCapture(data);
  }).catch(()=>{});
 }
 function size(){
  if(!opened)return;
  const ratio=image.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:Number(current?.ratio)||1;
  const style=getComputedStyle(card);
  const horizontal=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+2;
  const paddingVertical=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+2;
  let width=Math.max(1,Math.min(stage.clientWidth-48,720));
  // Re-measure wrapped titles and compact two-column specs after narrowing the card.
  for(let pass=0;pass<4;pass++){
   card.style.width=width+'px';card.classList.toggle('holo-compact',width-horizontal<248);
   const chrome=paddingVertical+momentHeading.offsetHeight+card.querySelector('.holo-stars').offsetHeight+capturePanel.offsetHeight;
   const next=Math.max(1,Math.min(width,Math.max(1,stage.clientHeight-chrome-36)*ratio+horizontal));
   if(width-next<.5||pass===3)break;
   width=next;
  }
  photoWindow.style.aspectRatio=String(ratio);
  rimWidth=photoWindow.clientWidth;
  const fit=crop(rimWidth,photoWindow.clientHeight,image.naturalWidth||ratio,image.naturalHeight||1,1,1);
  if(fit){travel=fit;plane.style.width=fit.width+'px';plane.style.height=fit.height+'px';}
  positionCrop();
 }
 function open(replay=false){
  if(opened||!photoEligible()||settling||!photos[index])return;
  const next=visualSource();if(!next){navNotice('Das Foto wird noch geladen.');return;}
  stopSlideshow();resetFade();clearGestures();clearTimeout(tapTimer);lastTap=0;
  clearDetailFlash();current=photos[index];currentAlbum=currentFolderId;src='';opened=true;
  card.dataset.foil=foilPattern(detailKey(current));
  loadCardDetails();
  baseline=null;sensorSeen=false;pointer=null;manualUntil=0;tiltTarget={x:0,y:0};pos={x:0,y:0};motion=0;travel=null;peaks=[];
  hint.textContent='Neige die Karte oder ziehe das Bild.';
  permission.hidden=reduce.matches||permissionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function';
  dialog.showModal();updateSource();size();move(0,0);
  window.addEventListener('deviceorientation',orient,{passive:true});window.addEventListener('resize',resize);
  screen.orientation?.addEventListener?.('change',recenter);
  if(!replay)BildraumHistory.enter('photo-holo',hide,()=>open(true));
  $('holoClose').focus({preventScroll:true});
 }
 function resize(){size();recenter();}
 function hide(){
  if(!opened)return;
  opened=false;captureRequest?.abort();captureRequest=null;window.removeEventListener('deviceorientation',orient);window.removeEventListener('resize',resize);screen.orientation?.removeEventListener?.('change',recenter);
  cancelAnimationFrame(frame);frame=0;pointer=null;baseline=null;current=null;currentAlbum=null;src='';
  dialog.close();++highlightJob;image.removeAttribute('src');glints.replaceChildren();peaks=[];travel=null;motion=0;
  if(!trigger.hidden)trigger.focus({preventScroll:true});
 }
 function close(){if(opened&&!BildraumHistory.close('photo-holo',hide))hide();}
 permission.addEventListener('click',async()=>{
  try{
   const result=await window.DeviceOrientationEvent.requestPermission();
   permissionGranted=result==='granted';
   if(opened){permission.hidden=true;hint.textContent=permissionGranted?'Neige dein Gerät oder ziehe das Bild.':'Du kannst das Bild auch durch Ziehen bewegen.';recenter();}
  }catch{if(opened){permission.hidden=true;hint.textContent='Du kannst das Bild auch durch Ziehen bewegen.';}}
 });
 trigger.addEventListener('click',()=>open());$('holoClose').addEventListener('click',close);
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 image.addEventListener('load',()=>{size();scanHighlights();});
 document.addEventListener('visibilitychange',()=>{if(opened)recenter();});
 reduce.addEventListener?.('change',()=>{if(opened){recenter();permission.hidden=reduce.matches||permissionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function';}});
 $('basePreview').addEventListener('load',queueDetailFlash);
 new MutationObserver(queueDetailFlash).observe(viewer,{attributes:true,attributeFilter:['class']});
 viewer.addEventListener('pointerdown',clearDetailFlash,{passive:true});
 viewer.addEventListener('wheel',clearDetailFlash,{passive:true});
 window.addEventListener('resize',()=>{if(detailPending){detailPending.lastSource=null;queueDetailFlash();}else clearDetailFlash();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearDetailFlash();});
 reduce.addEventListener?.('change',()=>{if(reduce.matches)clearDetailFlash();});
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
 new MutationObserver(sync).observe(ratingPanel,{attributes:true,attributeFilter:['hidden']});
 window.BildraumHolo={sync,detailInset,updateSource,photoShown,hide,isOpen:()=>opened};
 sync();
})();
