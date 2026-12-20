'use strict';
(()=>{
 const core=window.BildraumPhotoMetadata,panel=$('photoProPanel'),marker=$('proFocusMarker'),camera=$('proCameraMarker'),hist=$('proHistogram'),toggle=$('proFocusToggle');
 let open=false,session=0,controller=null,photo=null,meta={},bins=null,focusVisible=false,rgb=true,computed=null,computing=false,visual=null,metadataLoading=false;
 const valid=(run,p)=>open&&run===session&&active&&photos[index]===p;
 const fmt=n=>Number(n).toLocaleString('de-DE',{maximumFractionDigits:2});
 const val=(id,text)=>{$(id).textContent=text||'—'};
 const exposure=n=>!Number.isFinite(n)||n<=0?'—':n<1?'1/'+fmt(1/n)+' s':fmt(n)+' s';
 function isOpen(){return open}
 function size(){
  if(!open)return;
  document.body.style.setProperty('--pro-panel-height',panel.getBoundingClientRect().height+'px');
  applyZoom();
 }
 function drawHistogram(){
  const ctx=hist.getContext('2d');if(!ctx)return;
  const w=hist.width,h=hist.height;ctx.clearRect(0,0,w,h);
  ctx.strokeStyle='#ffffff16';ctx.lineWidth=1;
  for(let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(w*i/5,0);ctx.lineTo(w*i/5,h);ctx.stroke()}
  if(!bins)return;
  const series=rgb?bins.rgb:[bins.luma],colors=rgb?['#de7169','#67bc87','#7097e7']:['#d9d9dd'];
  const max=Math.max(1,...series.flat());series.forEach((s,i)=>{
   ctx.beginPath();ctx.moveTo(0,h);s.forEach((n,j)=>ctx.lineTo(j*w/(s.length-1),h-2-n/max*(h-5)));ctx.lineTo(w,h);ctx.closePath();
   ctx.globalAlpha=.28;ctx.fillStyle=colors[i];ctx.fill();ctx.globalAlpha=.95;ctx.strokeStyle=colors[i];ctx.lineWidth=1.5;ctx.stroke();ctx.globalAlpha=1
  });
 }
 function focusData(){
  const manual=window.BildraumFocus?.pointFor(photo);
  return {manual:core.validPoint(manual)?manual:null,cam:core.validPoint(meta.cameraPoint)?meta.cameraPoint:null,suggestion:core.validPoint(computed)?computed:null}
 }
 function position(){
  if(!open){marker.hidden=camera.hidden=true;return;}
  const {manual,cam,suggestion}=focusData();
  const b=viewer.getBoundingClientRect(),r=large.getBoundingClientRect();
  const put=(el,p)=>{
   el.hidden=!open||!focusVisible||!p||!visual||progress>0||!r.width||!r.height;
   if(!el.hidden){el.style.left=r.left-b.left+p.x*r.width+'px';el.style.top=r.top-b.top+p.y*r.height+'px'}
  };
  put(marker,manual||(!cam?suggestion:null));marker.classList.toggle('is-suggestion',!manual);
  put(camera,cam);
 }
 function paint(){
  val('proAperture',meta.aperture?'ƒ/'+fmt(meta.aperture):'');
  val('proExposure',exposure(meta.exposure));val('proISO',meta.iso?fmt(meta.iso):'');val('proFocal',meta.focal?fmt(meta.focal)+' mm':'');
  const missing=!['aperture','exposure','iso','focal'].some(k=>Number.isFinite(meta[k])&&meta[k]>0),state=$('proMetadataState');state.hidden=!missing;state.textContent=metadataLoading?'Aufnahmedaten werden gelesen …':'Keine Aufnahmedaten verfügbar';
  const wb=[meta.whiteBalance,meta.temperature?fmt(meta.temperature)+' K':null].filter(Boolean).join(' · ');
  val('proWB',wb);
  const {manual,cam,suggestion}=focusData();
  toggle.disabled=!manual&&!cam&&!suggestion;
  toggle.setAttribute('aria-pressed',String(focusVisible));
  val('proFocusSource',[cam?'Kamera':null,manual?'Bildraum':null,!cam&&!manual&&suggestion?'Vorschlag':null].filter(Boolean).join(' · ')||'Kein Fokuspunkt');
  const fm=[meta.focusMode,meta.afArea].filter(Boolean).join(' · ');val('proFocusMode',fm);$('proFocusMode').parentElement.hidden=!fm;
  val('proDistance',meta.distance&&meta.distance<100000?fmt(meta.distance)+' m':'');
  val('proBias',Number.isFinite(meta.bias)?(meta.bias>0?'+':'')+fmt(meta.bias)+' EV':'');
  val('proDate',meta.date?.replace(/^(\d{4}):(\d{2}):(\d{2})/,'$3.$2.$1')||photo?.takenAt?.replace('T',' '));
  val('proDimensions',meta.width&&meta.height?meta.width+' × '+meta.height+' px':'');
  const bytes=photo?.file?.size||Number(photo?.driveSize);val('proSize',bytes>0?fmt(bytes/1048576)+' MB':'');val('proFormat',photo?.rawCompanion?'JPEG + RAW (RW2)':BildraumRaw.isRaw(photo?.name)?'RAW (RW2) · JPEG-Vorschau':photo?.name?.split('.').pop()?.toUpperCase());
  val('proCamera',[meta.make,meta.model].filter(Boolean).join(' '));val('proLens',meta.lens);
  for(const id of ['proDistance','proBias','proDate','proDimensions','proSize','proCamera','proLens'])$(id).parentElement.hidden=$(id).textContent==='—';
  position();
 }
 function imageReady(p,img){
  if(!open||photo!==p||!active||photos[index]!==p||!img?.naturalWidth)return;
  visual=img;meta={...meta,...core.cached(p)};
  try{
   const c=document.createElement('canvas'),s=Math.min(1,256/Math.max(img.naturalWidth,img.naturalHeight));
   c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,c.width,c.height);bins=core.histogram(ctx.getImageData(0,0,c.width,c.height).data);drawHistogram();
   $('proHistogramState').hidden=true;
  }catch{if(!bins)$('proHistogramState').textContent='Histogramm nicht verfügbar.'}
  const run=session;
  if(!computed&&!computing&&!focusData().manual&&!focusData().cam){
   computing=true;void window.BildraumFocusSaliency?.suggest(img).then(pnt=>{if(valid(run,p)){computed=pnt;computing=false;paint()}}).catch(()=>{if(valid(run,p))computing=false});
  }
  paint()
 }
 function update(){
  if(!open||!active)return;
  const p=photos[index];if(!p)return;
  const run=++session;controller?.abort();controller=new AbortController();photo=p;meta=core.cached(p)||{};metadataLoading=true;bins=null;computed=null;computing=false;visual=null;
  $('proPosition').textContent=(index+1)+' / '+photos.length;
  $('proHistogramState').hidden=false;$('proHistogramState').textContent='Histogramm wird geladen …';drawHistogram();paint();
  const preview=$('basePreview');
  if(large.classList.contains('is-sharp')&&large.complete&&large.naturalWidth)imageReady(p,large);
  else if(!preview.hidden&&preview.complete&&preview.naturalWidth)imageReady(p,preview);
  const signal=controller.signal;
  void core.forPhoto(p,{remote:true,signal}).then(data=>{
   if(!valid(run,p))return;metadataLoading=false;meta=data;paint();
   if(meta.cameraPoint)window.BildraumFocus?.refresh();
  }).catch(()=>{if(valid(run,p)){metadataLoading=false;paint()}});
 }
 function hide(){
  if(!open)return;open=false;++session;controller?.abort();controller=null;photo=null;meta={};visual=null;focusVisible=false;
  panel.hidden=true;marker.hidden=camera.hidden=true;document.body.classList.remove('pro-mode');document.body.style.removeProperty('--pro-panel-height');
  if(active){resetZoom();applyZoom();setMenu(true);ratingPanel.hidden=false;}
 }
 function close(){
  if(!open)return;
  if(BildraumHistory.close('photo-pro',hide))return;hide()
 }
 function start(replay=false){
  if(!active||tagMode||detailReview||settling||open)return;
  stopSlideshow();hideRating();resetFade();resetZoom();open=true;panel.hidden=false;document.body.classList.add('pro-mode');
  if(!replay)BildraumHistory.enter('photo-pro',hide,()=>start(true));
  size();update();$('proClose').focus({preventScroll:true});
 }
 $('proModeToggle').onclick=()=>start();$('proClose').onclick=close;
 toggle.onclick=()=>{focusVisible=!focusVisible;paint()};
 $('proHistogramToggle').onclick=()=>{rgb=!rgb;$('proHistogramToggle').textContent=rgb?'RGB':'Helligkeit';$('proHistogramToggle').setAttribute('aria-label',rgb?'Helligkeitshistogramm anzeigen':'RGB-Histogramm anzeigen');drawHistogram()};
 $('basePreview').addEventListener('load',()=>{if(open&&photo===photos[index]&&!$('basePreview').hidden&&!large.classList.contains('is-sharp'))imageReady(photo,$('basePreview'))});
 if(typeof ResizeObserver==='function')new ResizeObserver(size).observe(panel);
 window.addEventListener('resize',size);
 window.BildraumPro={isOpen,start,hide,close,update,imageReady,position};
})();
