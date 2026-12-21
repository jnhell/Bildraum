'use strict';
(()=>{
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 const angleDelta=(angle,origin)=>((angle-origin+540)%360)-180;
 function tilt(beta,gamma,origin,screenAngle=0){
  if(![beta,gamma,origin?.beta,origin?.gamma].every(Number.isFinite))return null;
  const x=angleDelta(gamma,origin.gamma),y=angleDelta(beta,origin.beta),r=screenAngle*Math.PI/180;
  return {x:clamp((x*Math.cos(r)+y*Math.sin(r))/24,-1,1),y:clamp((y*Math.cos(r)-x*Math.sin(r))/24,-1,1)};
 }
 function crop(w,h,iw,ih,x=0,y=0,zoom=1.18){
  if(![w,h,iw,ih].every(n=>Number.isFinite(n)&&n>0))return null;
  const scale=Math.max(w/iw,h/ih)*zoom,width=iw*scale,height=ih*scale;
  return {width,height,x:(width-w)*.5*clamp(x,-1,1),y:(height-h)*.5*clamp(y,-1,1)};
 }
 const eligible=(stars,enabled,normal)=>stars===5&&enabled!==false&&normal===true;
 if(typeof module!=='undefined'&&module.exports){module.exports={tilt,crop,eligible,angleDelta};return;}
 const trigger=$('holoTrigger'),dialog=$('holoDialog'),stage=$('holoStage'),card=$('holoCard'),image=$('holoImage'),immersion=$('holoImmersive'),immersiveImage=$('holoImmersiveImage'),toggle=$('holoImmerse'),permission=$('holoPermission'),hint=$('holoHint'),setting=$('holoEnabled');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),seen=new Set();
 let current=null,currentAlbum=null,src='',immersed=false,opened=false,baseline=null,frame=0,target={x:0,y:0},pos={x:0,y:0},pointer=null,manualUntil=0,permissionGranted=false,sensorSeen=false;
 function enabled(){return !!currentFolderId&&library.albums[currentFolderId]?.holoEnabled!==false;}
 function normal(){return !!(active&&!atHome&&!tagMode&&!detailReview&&!slidePlaying&&!window.BildraumPro?.isOpen()&&$('filterPanel').hidden);}
 function photoEligible(){return eligible(ratingOf(photos[index]),enabled(),normal());}
 function visualSource(){
  if(large.classList.contains('is-sharp')&&large.naturalWidth&&large.getAttribute('src'))return large.getAttribute('src');
  const preview=$('basePreview');
  return !preview.hidden&&preview.getAttribute('src')?preview.getAttribute('src'):'';
 }
 function sync(){
  const album=atHome?null:currentFolderId;
  $('holoSettings').hidden=!album;
  setting.checked=!!album&&enabled();
  const p=photos[index],allowed=!!p&&photoEligible()&&!settling;
  trigger.hidden=!allowed;
  if(allowed){
   const key=JSON.stringify([album,p.key]);
   if(!seen.has(key)){if(seen.size>512)seen.clear();seen.add(key);trigger.classList.remove('holo-glint');void trigger.offsetWidth;trigger.classList.add('holo-glint');}
  }
  if(opened&&(!p||p.key!==current?.key||album!==currentAlbum||!enabled()))close();
 }
 setting.addEventListener('change',()=>{
  if(!currentFolderId)return;
  library.albums[currentFolderId]={...library.albums[currentFolderId],holoEnabled:setting.checked};
  void saveLibrary(true);sync();
 });
 function updateSource(){
  if(!opened||current?.key!==photos[index]?.key||currentAlbum!==currentFolderId)return;
  const next=visualSource();
  if(!next||next===src)return;
  src=next;image.src=next;immersiveImage.src=next;
 }
 function positionCrop(){
  if(!immersed)return;
  const fit=crop(immersion.clientWidth,immersion.clientHeight,immersiveImage.naturalWidth,immersiveImage.naturalHeight,pos.x,pos.y);
  if(!fit)return;
  immersiveImage.style.width=fit.width+'px';immersiveImage.style.height=fit.height+'px';
  immersiveImage.style.transform='translate3d(calc(-50% + '+fit.x+'px),calc(-50% + '+fit.y+'px),0)';
 }
 function render(){
  frame=0;
  if(!opened)return;
  const f=reduce.matches?1:.18;
  pos.x+=(target.x-pos.x)*f;pos.y+=(target.y-pos.y)*f;
  stage.style.setProperty('--tilt-x',(-pos.y*13).toFixed(2)+'deg');
  stage.style.setProperty('--tilt-y',(pos.x*15).toFixed(2)+'deg');
  stage.style.setProperty('--foil-angle',(135+pos.x*58-pos.y*32).toFixed(1)+'deg');
  stage.style.setProperty('--shine-x',(50+pos.x*46).toFixed(1)+'%');
  stage.style.setProperty('--shine-y',(50+pos.y*46).toFixed(1)+'%');
  positionCrop();
  if(Math.abs(target.x-pos.x)+Math.abs(target.y-pos.y)>.003)frame=requestAnimationFrame(render);
 }
 function move(x,y){target={x:clamp(x,-1,1),y:clamp(y,-1,1)};if(!frame)frame=requestAnimationFrame(render);}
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
 stage.addEventListener('pointerleave',()=>{if(pointer===null&&!immersed)move(0,0);});
 stage.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
  e.preventDefault();manualUntil=performance.now()+1800;
  if(e.key==='Home')recenter();else move(target.x+(e.key==='ArrowRight'?.2:e.key==='ArrowLeft'?-.2:0),target.y+(e.key==='ArrowDown'?.2:e.key==='ArrowUp'?-.2:0));
 });
 function size(){
  if(!opened)return;
  const ratio=image.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:Number(current?.ratio)||1;
  const width=Math.max(1,Math.min(stage.clientWidth-48,720,Math.max(1,stage.clientHeight-85)*ratio+22));
  card.style.width=width+'px';
  image.style.aspectRatio=String(ratio);
  positionCrop();
 }
 function setImmersed(value){
  immersed=value;dialog.classList.toggle('is-immersed',value);toggle.textContent=value?'Zur Karte':'Eintauchen';toggle.setAttribute('aria-pressed',String(value));immersion.setAttribute('aria-hidden',String(!value));card.setAttribute('aria-hidden',String(value));size();
 }
 function open(replay=false){
  if(opened||!photoEligible()||settling||!photos[index])return;
  const next=visualSource();if(!next){navNotice('Das Foto wird noch geladen.');return;}
  stopSlideshow();resetFade();clearGestures();clearTimeout(tapTimer);lastTap=0;
  current=photos[index];currentAlbum=currentFolderId;src='';opened=true;
  baseline=null;sensorSeen=false;pointer=null;manualUntil=0;target={x:0,y:0};pos={x:0,y:0};
  hint.textContent='Ziehe das Bild oder bewege die Maus.';
  permission.hidden=reduce.matches||permissionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function';
  setImmersed(false);dialog.showModal();updateSource();size();move(0,0);
  window.addEventListener('deviceorientation',orient,{passive:true});window.addEventListener('resize',resize);
  screen.orientation?.addEventListener?.('change',recenter);
  if(!replay)BildraumHistory.enter('photo-holo',hide,()=>open(true));
  $('holoClose').focus({preventScroll:true});
 }
 function resize(){size();recenter();}
 function hide(){
  if(!opened)return;
  opened=false;window.removeEventListener('deviceorientation',orient);window.removeEventListener('resize',resize);screen.orientation?.removeEventListener?.('change',recenter);
  cancelAnimationFrame(frame);frame=0;pointer=null;baseline=null;current=null;currentAlbum=null;src='';
  dialog.close();image.removeAttribute('src');immersiveImage.removeAttribute('src');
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
 toggle.addEventListener('click',()=>setImmersed(!immersed));
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 image.addEventListener('load',size);immersiveImage.addEventListener('load',positionCrop);
 document.addEventListener('visibilitychange',()=>{if(opened)recenter();});
 reduce.addEventListener?.('change',()=>{if(opened){recenter();permission.hidden=reduce.matches||permissionGranted||typeof window.DeviceOrientationEvent?.requestPermission!=='function';}});
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
 window.BildraumHolo={sync,updateSource,hide,isOpen:()=>opened};
 sync();
})();
