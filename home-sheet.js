'use strict';
// One scrollable, height-adjustable library on phones; the desktop rail is unchanged.
(function(root){
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 function limits(available){
  const max=Math.max(0,Math.floor(available));
  const rest=Math.min(max,Math.max(216,Math.round(max*.53)));
  return {rest,max};
 }
 function settle(start,delta,height,bounds){
  if(bounds.max<=bounds.rest)return start;
  if(delta>=42)return 'expanded';
  if(delta<=-42)return 'rest';
  return height>=(bounds.rest+bounds.max)/2?'expanded':'rest';
 }
 const api={limits,settle,clamp};
 if(typeof module==='object'&&module.exports){module.exports=api;return}
 const doc=root.document,empty=doc.getElementById('empty'),sheet=doc.getElementById('homeLower'),handle=doc.getElementById('homeSheetHandle'),identity=doc.getElementById('homeIdentity');
 if(!empty||!sheet||!handle||!identity)return;
 const phone=root.matchMedia('(max-width:767px)');
 let mode='rest',favoriteMode='rest',view='favorites',drag=null,suppressClick=false,raf=0;
 function bounds(){
  const style=root.getComputedStyle(empty);
  return limits(empty.clientHeight-(parseFloat(style.paddingTop)||0)-(parseFloat(style.paddingBottom)||0)-identity.offsetHeight);
 }
 function paint(){
  if(!phone.matches){sheet.style.removeProperty('--home-sheet-height');return}
  if(drag)return;
  const b=bounds();if(!b.max)return;
  sheet.style.setProperty('--home-sheet-height',(mode==='expanded'?b.max:b.rest)+'px');
 }
 function queue(){root.cancelAnimationFrame(raf);raf=root.requestAnimationFrame(paint)}
 function setMode(next){
  mode=next==='expanded'?'expanded':'rest';
  if(view==='favorites')favoriteMode=mode;
  handle.setAttribute('aria-expanded',String(mode==='expanded'));
  handle.setAttribute('aria-label',mode==='expanded'?'Ordnerfach verkleinern':'Ordnerfach vergrößern');
  paint();
 }
 function setView(next){
  if(next===view)return;
  view=next;
  // Drive browsing starts expanded; returning to Favorites restores its photo-first state.
  setMode(next==='drive'?'expanded':favoriteMode);
 }
 function reset(){view='favorites';favoriteMode='rest';setMode('rest')}
 function finish(e,cancel=false){
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag;drag=null;
  sheet.classList.remove('sheet-dragging');
  if(handle.hasPointerCapture?.(d.id))handle.releasePointerCapture(d.id);
  suppressClick=d.moved;
  setMode(cancel||!d.moved?d.mode:settle(d.mode,d.delta,d.height,d.bounds));
 }
 handle.addEventListener('pointerdown',e=>{
  if(!phone.matches||drag||e.button!==0)return;
  const b=bounds();if(!b.max)return;
  suppressClick=false;
  drag={id:e.pointerId,mode,y:e.clientY,start:clamp(sheet.getBoundingClientRect().height,b.rest,b.max),bounds:b,delta:0,height:sheet.getBoundingClientRect().height,moved:false};
  sheet.classList.add('sheet-dragging');handle.setPointerCapture?.(e.pointerId);
 });
 handle.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  drag.delta=drag.y-e.clientY;
  if(Math.abs(drag.delta)<6&&!drag.moved)return;
  drag.moved=true;drag.height=clamp(drag.start+drag.delta,drag.bounds.rest,drag.bounds.max);
  sheet.style.setProperty('--home-sheet-height',Math.round(drag.height)+'px');
 });
 handle.addEventListener('pointerup',e=>finish(e));
 handle.addEventListener('pointercancel',e=>finish(e,true));
 handle.addEventListener('lostpointercapture',e=>finish(e,true));
 handle.addEventListener('click',()=>{
  if(suppressClick){suppressClick=false;return}
  if(phone.matches)setMode(mode==='expanded'?'rest':'expanded');
 });
 handle.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' ')suppressClick=false;
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();suppressClick=false;setMode(e.key==='ArrowUp'?'expanded':'rest')}
 });
 phone.addEventListener?.('change',()=>{if(drag)finish({pointerId:drag.id},true);queue()});
 root.addEventListener('resize',queue);
 if(root.ResizeObserver){const ro=new root.ResizeObserver(queue);ro.observe(empty);ro.observe(identity)}
 root.BildraumHomeSheet={setView,reset,expand:()=>setMode('expanded'),collapse:()=>setMode('rest')};
 setMode('rest');queue();
})(typeof window==='undefined'?globalThis:window);
