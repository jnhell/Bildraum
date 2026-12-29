'use strict';
/* 9.1.5 — the navigation chrome uses the existing screen and view commands.
   No album data, filters, or history are duplicated here. */
const BildraumNavigation=(()=>{
 const el=id=>document.getElementById(id),bar=el('navigation'),context=el('brContext');
 const utilities=el('brContextUtilities'),heroSlot=el('brHeroSlot'),hero=document.querySelector('.album-hero-nav');
 const heroAnchor=document.createComment('Album hero navigation');
 hero.before(heroAnchor);
 const utilityIds=['navCenter','filterBtn'];
 const homeDock=el('homeLibraryHeader'),homeVersion=el('homeVersion');
 const doneSlot=el('brWorkDoneSlot'),tagDone=el('tagModeDone'),proDone=el('proClose');
 const tagDoneParent=tagDone.parentNode,proDoneParent=proDone.parentNode;
 let homeAnchor=0;
 const tabs=el('brAlbumViews'),detailActions=el('brDetailActions'),more=el('brDetailMore'),viewMenu=el('brViewMenu');
 let mode='legacy';
 function screen(){
  if(loading||document.body.classList.contains('picking'))return 'legacy';
  if(atHome)return 'home';
  if(BildraumTimeline.isOpen())return 'timeline';
  if(active){
   if(detailReview||gameDetail)return 'legacy';
   if(tagMode)return 'edit';
   if(document.body.classList.contains('pro-mode'))return 'pro';
   return 'detail';
  }
  return albumLanding?'landing':singleColumn?'feed':'grid';
 }
 function closeTools(){
  document.body.classList.remove('br-detail-tools-open');
  more.setAttribute('aria-expanded','false');
 }
 function moveUtilities(toContext,home,gallery){
  const backTop=el('gridBackTop');
  if(!gallery&&backTop.parentNode!==bar)bar.append(backTop);
  for(const id of utilityIds){
   const node=el(id),parent=toContext?utilities:bar;
   if(node.parentNode!==parent){
    if(toContext)parent.append(node);
    else parent.insertBefore(node,backTop);
   }
  }
  if(gallery&&backTop.parentNode!==utilities)utilities.insertBefore(backTop,el('filterBtn'));
  const versionParent=home?context:bar;
  if(homeVersion.parentNode!==versionParent){
   if(home)context.insertBefore(homeVersion,utilities);
   else bar.insertBefore(homeVersion,el('folderBtn'));
  }
 }
 function moveDone(next){
  const tagParent=next==='edit'?doneSlot:tagDoneParent,proParent=next==='pro'?doneSlot:proDoneParent;
  if(tagDone.parentNode!==tagParent)tagParent.append(tagDone);
  if(proDone.parentNode!==proParent)proParent.append(proDone);
  doneSlot.hidden=next!=='edit'&&next!=='pro';
 }
 function sync(){
  const next=screen(),album=['landing','grid','feed'].includes(next),detail=next==='detail',landing=next==='landing',home=next==='home',timeline=next==='timeline',work=next==='edit'||next==='pro',showContext=album||detail||home||work;
  if(next!==mode){closeTools();mode=next;if(home)homeAnchor=homeScroller().scrollTop;}
  document.body.classList.toggle('br-home',home);
  document.body.classList.toggle('br-timeline',timeline);
  document.body.classList.toggle('br-work',work);
  bar.hidden=timeline||work;
  homeDock.hidden=!home;
  document.body.classList.toggle('br-album',album);
  document.body.classList.toggle('br-gallery',album&&!landing);
  document.body.classList.toggle('br-landing',landing);
  document.body.classList.toggle('br-photo',detail);
  context.dataset.screen=next;
  moveUtilities(showContext,home,album&&!landing);
  moveDone(next);
  if(landing&&hero.parentNode!==heroSlot)heroSlot.append(hero);
  else if(!landing&&hero.parentNode===heroSlot)heroAnchor.after(hero);
  heroSlot.hidden=!landing;
  el('brContextBack').hidden=landing||home||work;
  el('brContextName').hidden=landing||detail||home||work;
  if(album&&!landing){
   const record=currentAlbumRecord();
   const name=record?(record.driveId&&!stageFavorite(record)?record.name:albumName(record)):'Album';
   if(el('brContextName').textContent!==name)el('brContextName').textContent=name;
   el('brContextName').title=name;
  }
  tabs.hidden=!album;
  detailActions.hidden=!detail;
  viewMenu.hidden=!detail;
  const current=landing?'landing':singleColumn?'feed':'grid';
  for(const button of tabs.querySelectorAll('[data-album-view]')){
   const target=button.dataset.albumView;
   button.hidden=target==='landing'&&!albumHasLanding(currentFolderId);
   button.disabled=target!=='landing'&&!allPhotos.length;
   if(target===current){if(button.getAttribute('aria-current')!=='page')button.setAttribute('aria-current','page');}else if(button.hasAttribute('aria-current'))button.removeAttribute('aria-current');
  }
  if(detail){
   // Explicit Grid shortcut, independent from Back (which returns to origin).
   el('viewSwitch').querySelector('svg').innerHTML=gridIcon;
   el('viewSwitch').title='Grid öffnen';el('viewSwitch').setAttribute('aria-label','Grid öffnen');
   el('brEdit').disabled=!photos[index];el('brShare').disabled=!photos[index];el('brInfo').disabled=!photos[index];
  }
  context.hidden=!showContext;
  const obstructed=!menuVisible||!el('filterPanel').hidden;
  context.classList.toggle('nav-hidden',!menuVisible);
  context.classList.toggle('br-scrolled',window.scrollY>24);
  context.inert=!showContext||obstructed;
  bar.inert=timeline||work||obstructed;
  if(!menuVisible){closeTools();if(context.contains(document.activeElement))document.activeElement.blur();}
  queueIndicators();
 }
 function focusCurrent(){
  const button=(mode==='edit'&&tagDone)||(mode==='pro'&&proDone)||(mode==='home'&&homeDock.querySelector('[aria-current="page"]'))||(!tabs.hidden&&tabs.querySelector('[aria-current="page"]'))||el('viewSwitch');
  if(button&&!button.disabled&&!button.hidden)button.focus({preventScroll:true});
 }
 function galleryTop(){return 0;}
 function back(){
  if(active){returnFromDetail();return;}
  if(BildraumTimeline.isOpen()){BildraumTimeline.close();return;}
  if(BildraumHistory.back())return;
  if(albumHasLanding(currentFolderId)&&!albumLanding)openAlbumOverview();else goHome();
 }
 for(const button of tabs.querySelectorAll('[data-album-view]'))button.addEventListener('click',()=>{
  if(button.disabled||button.hidden||tabs.hidden)return;
  setMenu(true);switchAlbumView(button.dataset.albumView);
 });
 el('brContextBack').addEventListener('click',back);
 viewMenu.addEventListener('click',()=>{if(el('detailDestinations').hidden)openDetailDestinations();else closeDetailDestinations(true);});
 el('brEdit').addEventListener('click',()=>startTagMode('detail'));
 el('brInfo').addEventListener('click',()=>window.BildraumPro?.start());
 el('brShare').addEventListener('click',()=>window.BildraumStacks?.openCurrentFiles(el('brShare')));
 more.addEventListener('click',()=>{
  if(!active||tagMode)return;
  const open=!document.body.classList.contains('br-detail-tools-open');
  document.body.classList.toggle('br-detail-tools-open',open);
  more.setAttribute('aria-expanded',String(open));
  if(open){ratingPanel.hidden=false;updateRatingPanel();}
 });
 // Animate one real highlight per dock instead of swapping button backgrounds.
 const docks=[tabs,homeDock,detailActions].map(panel=>{
  const indicator=document.createElement('span');
  indicator.className='br-nav-indicator';indicator.setAttribute('aria-hidden','true');indicator.hidden=true;
  panel.append(indicator);
  return {panel,indicator,last:null,animation:null};
 });
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 let indicatorFrame=0;
 function positionIndicators(){
  indicatorFrame=0;
  for(const item of docks){
   const {panel,indicator}=item;
   const selected=panel.querySelector('[aria-current="page"],button[aria-expanded="true"]');
   const p=panel.getBoundingClientRect(),b=selected?.getBoundingClientRect();
   if(panel.hidden||!p.width||!b?.width||selected.hidden){
    item.animation?.cancel();item.animation=null;item.last=null;if(!indicator.hidden)indicator.hidden=true;
    panel.classList.remove('br-indicator-ready');continue;
   }
   const x=b.left-p.left-panel.clientLeft,y=b.top-p.top-panel.clientTop,w=b.width,h=b.height;
   const prev=item.last;
   if(prev&&prev.selected===selected&&prev.x===x&&prev.y===y&&prev.w===w&&prev.h===h&&prev.left===p.left)continue;
   const v=prev&&!indicator.hidden?indicator.getBoundingClientRect():null;
   const fromX=v?v.left-p.left-panel.clientLeft+(prev.left-p.left):x;
   const fromY=v?v.top-p.top-panel.clientTop:y;
   item.animation?.cancel();item.animation=null;
   const translate=(left,top)=>'translate3d('+left+'px,'+top+'px,0)';
   if(indicator.hidden)indicator.hidden=false;
   indicator.style.transform=translate(x,y);indicator.style.width=w+'px';indicator.style.height=h+'px';
   panel.classList.add('br-indicator-ready');
   if(prev&&prev.selected!==selected&&v?.width&&!reducedMotion.matches&&typeof indicator.animate==='function'){
    item.animation=indicator.animate([
     {transform:translate(fromX,fromY),width:v.width+'px',height:v.height+'px'},
     {transform:translate(x,y),width:w+'px',height:h+'px'}
    ],{duration:280,easing:'cubic-bezier(.22,.75,.22,1)'});
   }
   item.last={selected,x,y,w,h,left:p.left};
  }
 }
 function queueIndicators(){if(!indicatorFrame)indicatorFrame=requestAnimationFrame(positionIndicators);}
 if(typeof MutationObserver==='function'){
  const observer=new MutationObserver(queueIndicators);
  for(const {panel} of docks)observer.observe(panel,{subtree:true,attributes:true,attributeFilter:['aria-current','aria-expanded','hidden']});
 }
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(queueIndicators);
  for(const {panel} of docks)observer.observe(panel);
 }
 window.addEventListener('resize',queueIndicators,{passive:true});
 function homeScroller(){return matchMedia('(min-width:768px)').matches?el('homeLower'):el('homeSheetContent');}
 function onHomeScroll(event){
  if(mode!=='home'||event.currentTarget!==homeScroller()||!el('filterPanel').hidden)return;
  const target=event.currentTarget,y=Math.max(0,target.scrollTop),max=Math.max(0,target.scrollHeight-target.clientHeight);
  if(y<=8||y>=max-8){homeAnchor=y;setMenu(true);return;}
  homeAnchor=menuVisible?Math.min(homeAnchor,y):Math.max(homeAnchor,y);
  if((menuVisible?y-homeAnchor:homeAnchor-y)>=menuScrollDistance){homeAnchor=y;setMenu(!menuVisible);}
 }
 for(const id of ['homeLower','homeSheetContent'])el(id).addEventListener('scroll',onHomeScroll,{passive:true});
 for(const id of ['homeFavoritesTab','homeDriveTab'])el(id).addEventListener('click',()=>{homeAnchor=homeScroller().scrollTop;setMenu(true);});
 window.addEventListener('scroll',()=>{
  if(!context.hidden&&mode==='landing')context.classList.toggle('br-scrolled',window.scrollY>24);
 },{passive:true});
 return {sync,focusCurrent,galleryTop,isDetail:()=>mode==='detail'};
})();
