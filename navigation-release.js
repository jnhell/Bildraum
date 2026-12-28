'use strict';
/* 9.1.1 — the navigation chrome uses the existing screen and view commands.
   No album data, filters, or history are duplicated here. */
const BildraumNavigation=(()=>{
 const el=id=>document.getElementById(id),bar=el('navigation'),context=el('brContext');
 const utilities=el('brContextUtilities'),heroSlot=el('brHeroSlot'),hero=document.querySelector('.album-hero-nav');
 const heroAnchor=document.createComment('Album hero navigation');
 hero.before(heroAnchor);
 const utilityIds=['navCenter','filterBtn'];
 const homeDock=el('homeLibraryHeader');
 let homeAnchor=0;
 const tabs=el('brAlbumViews'),detailActions=el('brDetailActions'),more=el('brDetailMore'),viewMenu=el('brViewMenu');
 let mode='legacy';
 function screen(){
  if(loading||document.body.classList.contains('picking'))return 'legacy';
  if(atHome)return 'home';
  if(BildraumTimeline.isOpen())return 'timeline';
  if(active)return tagMode||detailReview||gameDetail?'legacy':'detail';
  return albumLanding?'landing':singleColumn?'feed':'grid';
 }
 function closeTools(){
  document.body.classList.remove('br-detail-tools-open');
  more.setAttribute('aria-expanded','false');
 }
 function moveUtilities(toContext){
  for(const id of utilityIds){
   const node=el(id),parent=toContext?utilities:bar;
   if(node.parentNode!==parent){
    if(toContext)parent.append(node);
    else parent.insertBefore(node,el('gridBackTop'));
   }
  }
 }
 function sync(){
  const next=screen(),album=['landing','grid','feed'].includes(next),detail=next==='detail',landing=next==='landing',home=next==='home',timeline=next==='timeline',showContext=album||detail;
  if(next!==mode){closeTools();mode=next;if(home)homeAnchor=homeScroller().scrollTop;}
  document.body.classList.toggle('br-home',home);
  document.body.classList.toggle('br-timeline',timeline);
  bar.hidden=timeline;
  homeDock.hidden=!home;
  document.body.classList.toggle('br-album',album);
  document.body.classList.toggle('br-gallery',album&&!landing);
  document.body.classList.toggle('br-landing',landing);
  document.body.classList.toggle('br-photo',detail);
  context.dataset.screen=next;
  moveUtilities(showContext);
  if(landing&&hero.parentNode!==heroSlot)heroSlot.append(hero);
  else if(!landing&&hero.parentNode===heroSlot)heroAnchor.after(hero);
  heroSlot.hidden=!landing;
  el('brContextBack').hidden=landing;
  el('brContextName').hidden=landing||detail;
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
   if(target===current)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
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
  bar.inert=timeline||obstructed;
  if(!menuVisible){closeTools();if(context.contains(document.activeElement))document.activeElement.blur();}
 }
 function focusCurrent(){
  const button=(mode==='home'&&homeDock.querySelector('[aria-current="page"]'))||(!tabs.hidden&&tabs.querySelector('[aria-current="page"]'))||el('viewSwitch');
  if(button&&!button.disabled&&!button.hidden)button.focus({preventScroll:true});
 }
 function galleryTop(){return document.body.classList.contains('br-gallery')?context.getBoundingClientRect().height||0:0;}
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
