'use strict';
function nextPreview(queue){
 // Snappy loads the image closest to the screen center before its neighbors.
 let feed=null,distance=Infinity,first,checked=0;
 for(const pair of queue){
  first??=pair;
  if(pair[1].feed){const r=pair[0].getBoundingClientRect(),visible=r.bottom>0&&r.top<innerHeight;
   const d=Math.abs((r.top+r.bottom)/2-innerHeight/2)+(visible?0:innerHeight*2);
   if(d<distance){distance=d;feed=pair}
  }else if(!feed&&checked++<12){const r=pair[0].getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth)return pair;}
 }
 return feed||first;
}
function fullURL(p){if(!p)return '';if(!p.fullUrl&&p.file instanceof Blob&&!window.BildraumRaw?.isRaw(p.name)&&!window.BildraumHeic?.isHeic(p.name,p.file)){p.fullUrl=URL.createObjectURL(p.file);fullURLPhotos.add(p);}return p.fullUrl||'';}
async function displayURL(p){
 const known=fullURL(p);if(known)return known;
 if(!p||!p.file||!(p.file instanceof Blob)||!BildraumRaw.isRaw(p.name)&&!window.BildraumHeic?.isHeic(p.name,p.file))return '';
 const file=p.file,epoch=selectionEpoch;
 const jpeg=BildraumRaw.isRaw(p.name)?await BildraumRaw.preview(file):await window.BildraumHeic.display(file,p.name,4096).catch(()=>null);
 if(!jpeg||epoch!==selectionEpoch||p.file!==file||!allPhotos.includes(p))return '';
 if(!p.fullUrl){p.fullUrl=URL.createObjectURL(jpeg);fullURLPhotos.add(p);}return p.fullUrl;
}
async function resolveOriginal(p){
 const known=await displayURL(p);if(known)return known;
 const epochAtRead=selectionEpoch,stored=await window.BildraumPrivate?.get(currentFolderId,p);
 if(epochAtRead!==selectionEpoch||!allPhotos.includes(p))return '';
 if(stored){p.file=stored;p.privateCopy=true;return displayURL(p);}
 if(p.driveId)return window.BildraumDrive?.original(p)||'';
 const handle=folderHandle,epoch=selectionEpoch;if(!handle||sourceMode!=='live')return '';
 if(!p.originalJob)p.originalJob=(async()=>{try{const f=await (await handle.getFileHandle(p.name)).getFile();if(epoch!==selectionEpoch||handle!==folderHandle||!allPhotos.includes(p)||fileKey(f)!==p.key)return false;p.file=f;return true;}catch{return false;}finally{delete p.originalJob;}})();
 await p.originalJob;if(epoch!==selectionEpoch||!allPhotos.includes(p))return '';return displayURL(p);
}
async function resolveScreen(p){if(!p)return '';const cached=await displayURL(p);if(cached)return cached;if(!p.driveId)return resolveOriginal(p);const epoch=selectionEpoch,stored=await window.BildraumPrivate?.get(currentFolderId,p);if(epoch!==selectionEpoch||!allPhotos.includes(p))return '';if(stored){p.file=stored;p.privateCopy=true;return displayURL(p);}return p.screenUrl||await window.BildraumDrive?.screen(p)||p.fullUrl||'';}
// Track only high-resolution previews currently loading or displayed.
const livePreviews=new Set(),stageVisibleGrid=new Set();
function pruneFull(){const keep=new Set(preloaded.keys());if(morphRetained)keep.add(morphRetained);if(albumHero&&(albumHeroSource||albumHeroRequest))keep.add(albumHero);if(active){if(photos[index])keep.add(photos[index]);if(target>=0&&photos[target])keep.add(photos[target]);}for(const e of livePreviews)keep.add(e.p);for(const p of fullURLPhotos)if(!keep.has(p))dropFullURL(p);}
function stopGridObserver(){stageVisibleGrid.clear();window.BildraumDrive?.stopObserving();gridObserver?.disconnect();gridObserver=null;gridOriginalPending.clear();for(const e of livePreviews)unloadGridOriginal(e);gridOriginals.clear();}
function previewPixels(image,photo){
 const viewport=image.getBoundingClientRect();
 const ratio=photo.ratio||1;
 const width=getComputedStyle(image).objectFit==='cover'?Math.max(viewport.width,viewport.height*ratio):Math.min(viewport.width,viewport.height*ratio);
 return Math.max(width,width/ratio)*Math.min(devicePixelRatio||1,3);
}
// Physical display pixels, preserving the original photo's aspect ratio.
function feedDisplayEdge(image,photo){
 return Math.max(480,Math.min(4096,Math.ceil(previewPixels(image,photo)/128)*128));
}
function feedTarget(entry){const edge=feedDisplayEdge(entry.im,entry.p);return entry.p.feedNativeEdge?Math.min(edge,entry.p.feedNativeEdge):edge}
function feedVisible(tile){const r=tile.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth}
function needsLargerPreview(entry){
 if(entry.feed)return feedTarget(entry)>Math.max(entry.original?.naturalWidth||0,entry.original?.naturalHeight||0,entry.im.naturalWidth||0,entry.im.naturalHeight||0);
 const pixels=previewPixels(entry.im,entry.p);
 return pixels>520&&pixels>1.15*Math.max(entry.im.naturalWidth,entry.im.naturalHeight);
}
function observeAlbumPreview(image,photo){
 const prior=gridOriginals.get(image);
 if(prior?.p===photo)return;
 if(prior){
  gridOriginalPending.delete(image);
  unloadGridOriginal(prior);
 }
 gridOriginals.set(image,{p:photo,im:image,album:true,full:false,original:null});
 gridObserver?.observe(image);
}
function removeAlbumPreviews(container){
 for(const image of container.querySelectorAll('img')){
  const entry=gridOriginals.get(image);
  if(!entry)continue;
  gridObserver?.unobserve(image);
  gridOriginalPending.delete(image);
  gridOriginals.delete(image);
  unloadGridOriginal(entry);
 }
 pruneFull();
}
function loadGridOriginal(tile,e,defer=false){
 if(e.feed){
  if(e.full&&e.original?.classList.contains('ready')&&!e.feedController&&needsLargerPreview(e)&&(feedTarget(e)>e.edge||Date.now()>=(e.retryAt||0))){unloadGridOriginal(e);e.retryAt=0;}
  if(e.full||gridOriginalPending.has(tile)||!needsLargerPreview(e)||Date.now()<(e.retryAt||0))return;
  gridOriginalPending.set(tile,e);if(!defer)pumpGridOriginals();return;
 }
 if(BildraumRaw.isRaw(e.p.name))return;
 if(e.full&&e.album&&e.edge===1440&&previewPixels(e.im,e.p)>1440&&needsLargerPreview(e))unloadGridOriginal(e);
 // The grid must paint its cheap preview first; never race it with a full Drive download.
 if(e.p.driveId&&(!e.p.thumb||(!e.feed&&!e.album&&previewPixels(e.im,e.p)<820)))return;
 if(e.p.driveId&&!window.BildraumDrive?.canUpgradeGrid())return;
 if(e.full||gridOriginalPending.has(tile)||(!e.p.driveId&&!(e.p.file instanceof Blob)&&sourceMode!=='live')||!needsLargerPreview(e))return;
 gridOriginalPending.set(tile,e);
 if(!defer)pumpGridOriginals();
}
function pumpGridOriginals(){
 while(gridOriginalRunning<(sourceMode==='drive'?1:2)&&gridOriginalPending.size&&!active&&!atHome&&!document.hidden){
  const [tile,e]=nextPreview(gridOriginalPending);
  gridOriginalPending.delete(tile);
  if(gridOriginals.get(tile)!==e||e.full||e.feed&&!feedVisible(tile))continue;
  if(!e.feed&&e.p.driveId&&!window.BildraumDrive?.canUpgradeGrid())continue;
  gridOriginalRunning++;
  void (e.feed?loadFeedOriginalNow(tile,e):loadGridOriginalNow(tile,e)).finally(()=>{gridOriginalRunning--;pumpGridOriginals();});
 }
}
async function loadFeedOriginalNow(tile,e){
 const ctrl=e.feedController=new AbortController(),edge=e.edge=feedTarget(e);
 e.full=true;livePreviews.add(e);
 const current=()=>!active&&!atHome&&!albumLanding&&singleColumn&&!ctrl.signal.aborted&&gridOriginals.get(tile)===e&&e.feedController===ctrl;
 let best=Math.max(e.im.naturalWidth||0,e.im.naturalHeight||0);
 // Keep the small image visible until a larger image is actually decoded.
 async function paintFeed(blob){
  if(!current()||!(blob instanceof Blob)||!blob.size)return false;
  const url=URL.createObjectURL(blob),im=new Image();im.className='grid-full';im.alt='';im.decoding='async';im.src=url;
  try{
   await decodeOriginal(im);
   const pixels=Math.max(im.naturalWidth,im.naturalHeight);
   if(!current()||pixels<=Math.max(best,e.im.naturalWidth||0,e.im.naturalHeight||0))return false;
   const old=e.original,oldUrl=e.localPreview;best=pixels;e.original=im;e.localPreview=url;
   im.classList.add('ready');tile.append(im);old?.remove();if(oldUrl)URL.revokeObjectURL(oldUrl);
   return true;
  }catch{return false}finally{if(e.localPreview!==url)URL.revokeObjectURL(url)}
 }
 try{
  if(e.p.driveId){
   await window.BildraumDrive?.feedScreen(e.p,edge,ctrl.signal,paintFeed,best);
  }else{
   const p=e.p,cache=window.BildraumMedia;
   if(cache)await paintFeed(await cache.get(currentFolderId,p));
   if(!current()||best>=edge)return;
   // Read a verified local/private original without fetching a blob URL.
   let blob=p.file instanceof Blob?p.file:await window.BildraumPrivate?.get(currentFolderId,p);
   if(!blob&&folderHandle&&sourceMode==='live'&&current()){
    try{const file=await (await folderHandle.getFileHandle(p.name)).getFile();if(fileKey(file)===p.key)blob=file}catch{}
   }
   if(!current()||!blob)return;
   const heic=window.BildraumHeic?.isHeic(p.name,blob);
   const decoded=heic?await window.BildraumHeic.display(blob,p.name,edge,ctrl.signal):await BildraumRaw.display(blob,p.name);
   if(!current()||!decoded)return;
   const resized=await cache?.resize(decoded,edge)||decoded;
   if(current()&&await paintFeed(resized)&&current()){
    if(best<edge)p.feedNativeEdge=best;
    void cache?.put(currentFolderId,p,resized);
   }
  }
 }catch{}finally{
  if(e.feedController===ctrl){
   e.feedController=null;e.retryAt=Date.now()+8000;
   if(ctrl.signal.aborted||!e.original?.classList.contains('ready')){
    // Avoid a retry storm when a source is disconnected or unavailable.
    unloadGridOriginal(e);e.retryAt=Date.now()+8000;
   }
  }
  pruneFull();
 }
}
async function loadGridOriginalNow(tile,e){
 e.full=true;
 livePreviews.add(e);
 const original=new Image();
 e.original=original;
 original.className='grid-full';
 original.alt='';
 original.decoding='async';
 const current=()=>!active&&gridOriginals.get(tile)===e&&e.original===original&&e.full;
 try{
  let src;
  const edge=e.edge=e.album&&previewPixels(e.im,e.p)>1440?2560:1440;
  if(e.p.driveId){
   const drive=window.BildraumDrive;
   if(edge>1440){
    const medium=await drive?.largePreview(e.p,edge);
    if(current()&&medium instanceof Blob)src=e.localPreview=URL.createObjectURL(medium);
   }
   if(!src&&current())src=await drive?.screen(e.p);
  }else if(e.feed)src=await resolveScreen(e.p);
  else {
   if(!(e.p.file instanceof Blob))await resolveOriginal(e.p);
   if(!current())return;
   const medium=window.BildraumHeic?.isHeic(e.p.name,e.p.file)?await window.BildraumHeic.display(e.p.file,e.p.name,edge):await window.BildraumMedia?.resize(await BildraumRaw.display(e.p.file,e.p.name),edge);
   if(current()&&medium instanceof Blob)src=e.localPreview=URL.createObjectURL(medium);
  }
  if(!src||!current())return;
  original.src=src;
  await decodeOriginal(original);
  if(!current())return;
  original.classList.add('ready');
  if(e.album)e.im.src=src;
  else tile.append(original);
 }catch{}finally{
  if(e.original===original&&(!current()||!original.classList.contains('ready')))unloadGridOriginal(e);
  pruneFull();
 }
}
function decodeOriginal(im){return new Promise((resolve,reject)=>{let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);im.onload=im.onerror=null;ok?resolve():reject(Error('Image unavailable'));};const timer=setTimeout(()=>finish(false),18000);if(im.decode)im.decode().then(()=>finish(true),()=>finish(false));else if(im.complete)finish(!!im.naturalWidth);else{im.onload=()=>finish(true);im.onerror=()=>finish(false);}});}
function unloadGridOriginal(e){
 e.feedController?.abort();e.feedController=null;
 livePreviews.delete(e);
 e.full=false;
 if(e.album&&e.original?.classList.contains('ready'))albumPreview(e.im,e.p,true);
 if(e.original){e.original.removeAttribute('src');e.original.remove();}
 e.original=null;
 if(e.localPreview)URL.revokeObjectURL(e.localPreview);
 e.localPreview=null;
}
function stageDrainGridUpgrades(){
 if(active||atHome||document.hidden||sourceMode!=='drive')return;
 const gridUpgrade=window.BildraumDrive?.canUpgradeGrid();if(!singleColumn&&!gridUpgrade)return;
 if(albumLanding&&gridUpgrade)renderAlbumHero();
 for(const tile of stageVisibleGrid){
  const e=gridOriginals.get(tile);if(!e||e.full||!e.feed&&!e.p.thumb)continue;
  const r=e.im.getBoundingClientRect();
  if(r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth)loadGridOriginal(tile,e,true);
 }
 pumpGridOriginals();
}
function startGridObserver(){
 stageVisibleGrid.clear();window.BildraumDrive?.observe();
 if(active||!gridOriginals.size)return;
 gridObserver?.disconnect();
 if(typeof IntersectionObserver!=='function'){
  for(const [tile,e] of [...gridOriginals].slice(0,8)){stageVisibleGrid.add(tile);loadGridOriginal(tile,e)}
  return;
 }
 const observer=new IntersectionObserver(entries=>{
  if(active||gridObserver!==observer)return;
  for(const entry of entries){
   const e=gridOriginals.get(entry.target);
   if(!e)continue;
   if(entry.isIntersecting){stageVisibleGrid.add(entry.target);loadGridOriginal(entry.target,e,true)}
   else{stageVisibleGrid.delete(entry.target);
    gridOriginalPending.delete(entry.target);e.retryAt=0;
    if(e.full)unloadGridOriginal(e);
   }
  }
  pumpGridOriginals();
  pruneFull();
 },{rootMargin:singleColumn?'0px':'160px 0px'});
 gridObserver=observer;
 for(const tile of gridOriginals.keys())observer.observe(tile);
}
function forgetDecoded(p){const im=preloaded.get(p);preloaded.delete(p);if(im)im.removeAttribute('src');}
function clearDecoded(){for(const p of preloaded.keys())forgetDecoded(p);}
function rememberDecoded(p,im){if(!p||!im)return;if(preloaded.get(p)!==im)forgetDecoded(p);preloaded.set(p,im);while(preloaded.size>2)forgetDecoded(preloaded.keys().next().value);}
function releaseFull(){clearTimeout(preloadTimer);++preloadEpoch;clearDecoded();detailPriorityUntil=0;pruneFull();}
async function yieldToDetail(){while(active&&performance.now()<detailPriorityUntil)await new Promise(r=>setTimeout(r,45));}
async function processQuietly(batch,alive){const result=[];for(const p of batch){await yieldToDetail();if(!alive())return result;try{result.push(await thumbnail(p));}catch{result.push(false);}}return result;}
let preloadEpoch=0;
function preload(){clearTimeout(preloadTimer);const run=++preloadEpoch;if(sourceMode==='drive'&&!window.BildraumDrive?.canUpgradeGrid())return;if(!active||document.hidden)return;const current=photos[index];if(!current||!large.classList.contains('is-sharp'))return;const neighbors=[photos[index+1],photos[index-1]].filter(p=>p&&!BildraumRaw.isRaw(p.name));for(const p of preloaded.keys())if(!neighbors.includes(p))forgetDecoded(p);pruneFull();preloadTimer=setTimeout(async()=>{const valid=()=>run===preloadEpoch&&active&&!document.hidden&&photos[index]===current&&!settling&&!pointers.size;for(const neighbor of neighbors){if(!valid())return;if(preloaded.has(neighbor))continue;const src=await resolveScreen(neighbor);if(!valid()||!src){pruneFull();if(!valid())return;continue;}const im=new Image();im.decoding='async';im.src=src;rememberDecoded(neighbor,im);try{await decodeOriginal(im);}catch{if(preloaded.get(neighbor)===im)forgetDecoded(neighbor);}if(!valid()){if(preloaded.get(neighbor)===im)forgetDecoded(neighbor);pruneFull();return;}pruneFull();}},180);}
function retryFeedQuality(){
 if(!singleColumn||active||atHome||albumLanding)return;
 for(const [tile,e] of gridOriginals){if(!e.feed||!feedVisible(tile))continue;e.retryAt=0;if(!e.feedController&&e.full&&needsLargerPreview(e))unloadGridOriginal(e);if(!e.full){stageVisibleGrid.add(tile);loadGridOriginal(tile,e,true)}}
 pumpGridOriginals();
}
window.addEventListener('online',retryFeedQuality);
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(preloadTimer);++preloadEpoch;clearDecoded();for(const e of livePreviews)if(e.feedController)unloadGridOriginal(e);pruneFull();}else if(active)preload();else{retryFeedQuality();pumpGridOriginals()}});

function previewFor(img){return img===large?$('basePreview'):$('nextPreview');}
function clearDisplay(img){displayJobs.delete(img);img.classList.remove('is-sharp');img.removeAttribute('src');const preview=previewFor(img);preview.hidden=true;preview.removeAttribute('src');setGlowSource(img,'');}
function smallGlow(p,img){if(p.thumb&&p.url)return p.url;try{const c=document.createElement('canvas'),scale=Math.min(1,128/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.65);}catch{return '';}}
function displayPhoto(img,p,initial=false,carriedGlow=''){
 const token={};displayJobs.set(img,token);const preview=previewFor(img);img.classList.remove('is-sharp');setGlowSource(img,'');
 if(p.driveId?window.BildraumDrive?.hasPreview(p):(p.thumb||p.proxyThumb)&&p.url){if(p.driveId)window.BildraumDrive.paintPreview(preview,p);else preview.src=p.url;preview.hidden=false;}else{preview.hidden=true;preview.removeAttribute('src');
  if(p.driveId)void window.BildraumDrive?.detailPreview(p).then(()=>{
   if(displayJobs.get(img)!==token||!active||img.classList.contains('is-sharp')||!window.BildraumDrive?.hasPreview(p))return;
   window.BildraumDrive.paintPreview(preview,p);preview.hidden=false;if(p.thumb)setGlowSource(img,p.url,initial);
  }).catch(()=>{});
 }
 img.decoding='async';img.removeAttribute('src');fitImage(img,p.ratio);
 if(carriedGlow)setGlowSource(img,carriedGlow,false);else if(!initial&&p.thumb)setGlowSource(img,p.url,false);
 if(initial){clearTimeout(preloadTimer);detailPriorityUntil=performance.now()+1800;}
 const ready=async()=>{if(displayJobs.get(img)!==token||!active)return;img.classList.add('is-sharp');if(img===large&&zoom>1.5)upgradeZoom();preview.hidden=true;preview.removeAttribute('src');if(img===large){detailPriorityUntil=0;forgetDecoded(p);preload();window.BildraumPro?.imageReady(p,img);window.BildraumHolo?.updateSource();}if(!carriedGlow){const src=smallGlow(p,img);if(initial){requestAnimationFrame(()=>requestAnimationFrame(()=>{if(displayJobs.get(img)===token&&active)setGlowSource(img,src,true);}));}else setGlowSource(img,src,false);}pruneFull();};
 const fail=()=>{if(displayJobs.get(img)!==token)return;if(img===large)detailPriorityUntil=0;if(!preview.hidden&&(p.thumb||p.proxyThumb))setGlowSource(img,p.url,initial);};
 const startOriginal=src=>{if(displayJobs.get(img)!==token||!active){pruneFull();return;}if(!src){fail();return;}img.src=src;if(img.decode)img.decode().then(ready,fail);else if(img.complete&&img.naturalWidth)ready();else{img.onload=ready;img.onerror=fail;}};const src=p.driveId?p.screenUrl||p.fullUrl:fullURL(p);if(src)startOriginal(src);else if(sourceMode==='live'||sourceMode==='drive'||(BildraumRaw.isRaw(p.name)||window.BildraumHeic?.isHeic(p.name,p.file))&&p.file instanceof Blob)void resolveScreen(p).then(startOriginal,fail);else fail();
}
function show(i){if(i<0||i>=photos.length)return;const carried=target===i?glowFor(nextImage).firstElementChild.getAttribute('src')||'':'';if(i!==index)restoreGridStackCover();index=i;renderCount();resetZoom();displayPhoto(large,photos[i],!carried,carried);large.alt=library.albums[currentFolderId]?.cardDesigns?.[photos[i].key]?.title||`Bild ${i+1} von ${photos.length}`;applyZoom();if(tagMode||!ratingPanel.hidden)updateRatingPanel();window.BildraumPro?.update();window.BildraumHolo?.photoShown(photos[i]);schedulePrefs();}
function resetFade(){++fadeToken;settling=false;target=-1;progress=0;overlay.style.transition='none';overlay.style.opacity='0';clearDisplay(nextImage);window.BildraumPro?.position();window.BildraumHolo?.sync();}
function setTarget(i){if(i===target)return;overlay.style.opacity='0';progress=0;target=i>=0&&i<photos.length?i:-1;if(target>=0)displayPhoto(nextImage,photos[target]);else clearDisplay(nextImage);window.BildraumHolo?.sync();}
