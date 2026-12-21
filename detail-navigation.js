'use strict';
let returnAnchor=null;
function rememberPosition(tile,key,origin){
 returnAnchor=null;
 if(origin!=='grid'||!tile?.isConnected)return;
 const rect=tile.getBoundingClientRect();
 if(rect.bottom>0&&rect.top<innerHeight)
  returnAnchor={key,top:rect.top,width:innerWidth,height:innerHeight,epoch:selectionEpoch};
}
function returnOffset(anchor,key){
 return anchor&&anchor.key===key&&anchor.epoch===selectionEpoch&&
  anchor.width===innerWidth&&anchor.height===innerHeight&&!singleColumn?anchor.top:null;
}
let gameDetail=null;
function openGameDetail(batch,photo,source,resume){
 gameDetail={photos,index,resume};
 photos=batch.slice();
 $('albumLanding').inert=true;
 openPhotoDetail(photos.indexOf(photo),null,'landing');
 setTagWork(true);
 $('tagModeDone').focus({preventScroll:true});
 if(source)requestAnimationFrame(()=>{
  if(!gameDetail||photos[index]!==photo)return;
  cancelMorph();
  animateIntoDetail(source.rect,source.src,source.blob);
 });
}
function openPhotoDetail(i,tile=null,origin=singleColumn?'feed':'grid',landingSource=null){
 if(!photos[i])return;
 if(!active){
  const key=photos[i].key;
  rememberPosition(tile,key,origin);
  const forward=origin==='landing'?undefined:()=>openPhotoDetail(photos.findIndex(photo=>photo.key===key),null,origin);
  BildraumHistory.enter('detail',()=>returnFromDetail(detailOrigin,true),forward);
  if(origin==='grid')i=prepareGridDetail(i);
 }
 detailOrigin=origin;window.BildraumDrive?.stopObserving();cancelMorph();const startRect=landingSource?.rect||tile?.getBoundingClientRect(),source=landingSource?.src||tile?.querySelector('img')?.src;const animate=canMorph()&&startRect&&source&&startRect.bottom>0&&startRect.top<innerHeight;setSettings(false);resetFade();hideRating();clearTimeout(tapTimer);lastTap=0;active=true;gridObserver?.disconnect();gridOriginalPending.clear();for(const e of livePreviews)unloadGridOriginal(e);document.body.classList.add('viewing');window.BildraumStacks?.renderGrid();viewer.classList.add('active');grid.inert=true;$('gridTags').inert=true;setMenu(false);show(i);if(origin==='landing')setMenu(true);if(sourceMode==='cached')navNotice('Gespeicherte Vorschau · Originale über Aktualisieren freigeben.');if(animate)animateIntoDetail(startRect,source,landingSource?.blob);else if(origin==='landing')animateLandingSurface(viewer);if(!fullscreenAttempted){fullscreenAttempted=true;enableFullscreen();}}
function closePhotoDetail(allowMorph=true){if(!active)return;window.BildraumHolo?.hide();window.BildraumPro?.hide();
 const anchor=returnAnchor;
 returnAnchor=null;
 const reuse=!!anchor&&!gridDetail&&!gameDetail&&!detailReview&&!singleColumn&&detailOrigin==='grid';
 detailReview=null;const memberKey=photos[index]?.key;const returnKey=gridDetail&&gridDetail.member===memberKey ? gridDetail.anchor : memberKey;if(gridDetail){gridDetail=null;ratingDirty=true;if(returnKey!==memberKey)allowMorph=false;}if(tagMode){setTagWork(false);allowMorph=false;}cancelMorph();const visual=large.classList.contains('is-sharp')?large:$('basePreview');const rect=visual.getBoundingClientRect();const src=visual.getAttribute('src');const animate=allowMorph&&canMorph()&&src&&rect.width>0&&rect.height>0;const imageBlob=null;if(animate)morphRetained=photos[index]||null;stopSlideshow();setSettings(false);active=false;clearTimeout(tapTimer);lastTap=0;hideRating();viewer.classList.remove('active');document.body.classList.remove('viewing');clearDisplay(large);resetFade();clearGestures();resetZoom();releaseFull();if(gameDetail){({photos,index}=gameDetail);gameDetail=null;$('albumLanding').inert=false;}grid.inert=false;$('gridTags').inert=false;setMenu(true);scrollAnchor=window.scrollY;renderCount();BildraumHistory.close('detail');if(ratingDirty){ratingDirty=false;applyFilter(false,reuse);}else if(lastColumns!==columnCount())layout();scheduleSpectrum();scheduleCaptureScan();if(captureRefreshNeeded){captureRefreshNeeded=false;if(dateSortSource.value==='capture'||gridTimeRange)applyFilter(false);else renderTimeFilter();}startGridObserver();window.BildraumStacks?.renderGrid();if(returnKey&&tileMap.has(returnKey))centerTile(returnKey,!animate,animate?tile=>animateIntoGrid(rect,src,imageBlob,tile):null,anchor);else if(animate)cancelMorph();}
function applyReturnHighlight(tile){tile.style.setProperty('--highlight-delay',`${-Math.max(0,3000-(highlightUntil-Date.now()))}ms`);tile.classList.add('return-highlight');}
function centerTile(key,highlight=true,after=null,anchor=null){const epoch=selectionEpoch;requestAnimationFrame(()=>{if(active||atHome||albumLanding||epoch!==selectionEpoch)return;const tile=tileMap.get(key);if(!tile)return;const offset=returnOffset(anchor,key);
 const y=window.scrollY+tile.getBoundingClientRect().top-(offset??(innerHeight-tile.offsetHeight)/2);window.scrollTo({top:Math.max(0,y),behavior:'instant'});scrollAnchor=window.scrollY;setMenu(true);updateFocus(true);if(after)after(tile);if(highlight){if(highlightKey)tileMap.get(highlightKey)?.classList.remove('return-highlight');highlightKey=key;highlightUntil=Date.now()+3000;void tile.offsetWidth;applyReturnHighlight(tile);setTimeout(()=>{if(highlightKey===key&&Date.now()>=highlightUntil){tileMap.get(key)?.classList.remove('return-highlight');highlightKey=null;}},3050);}});}
function returnFromDetail(destination=detailOrigin,fromHistory=false){
 if(!active)return;
 if(window.BildraumPro?.isOpen()&&!fromHistory){window.BildraumPro.close();return;}
 if(gameDetail){
  if(!fromHistory&&BildraumHistory.close('detail',()=>returnFromDetail('landing',true)))return;
  const item=photos[index], source=captureViewPhoto(large,item);
  const session=gameDetail;
  closePhotoDetail(false);
  session.resume(item,source);
  return;
 }
 if(destination==='landing'&&!albumHasLanding(currentFolderId))destination='grid';
 const toAlbum=destination==='landing';
 if(!fromHistory){
  const finish=()=>returnFromDetail(destination,true);
  if(toAlbum&&detailOrigin!=='landing'&&BildraumHistory.backTo('album',finish))return;
  if(BildraumHistory.close('detail',finish))return;
 }
 const photo=photos[index];
 const visual=large.classList.contains('is-sharp')?large:$('basePreview');
 const landingSource=toAlbum?captureViewPhoto(visual,photo):null;
 if(!toAlbum&&detailOrigin==='landing'&&collectionFilters?.keys){
  collectionFilters.keys=null;
  ratingDirty=true;
 }
 if(!toAlbum&&(destination==='feed')!==singleColumn){
  singleColumn=destination==='feed';
  ratingDirty=true;
 }
 closePhotoDetail(!toAlbum);
 if(toAlbum)openAlbumOverview(landingSource,true);
 else if(detailOrigin==='landing')BildraumHistory.enter('album-grid',()=>openAlbumOverview());
}
