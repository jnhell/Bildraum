'use strict';
const Motion=Object.freeze({sheet:200,board:240,returnPhoto:280,photo:380});
function chip(t,selected,action,exclude=false){const b=document.createElement('button');b.type='button';b.className='tag-chip'+(exclude?' exclude':'');b.textContent=(selected&&exclude?'− ':'')+t.name;b.setAttribute('aria-pressed',String(selected));b.onclick=action;return b;}
function appendTagGroups(list,groups,selected=new Set(),add=null){
 for(const group of groups){
  const block=document.createElement('div');
  block.className='tag-work-group';
  if(group.name){const heading=document.createElement('div');heading.className='tag-work-heading';heading.textContent=group.name;block.append(heading);}
  const chips=document.createElement('div');
  chips.className='tag-chips';
  for(const tag of group.tags){
   const button=chip(tag,selected.has(tag.id),()=>toggleImageTag(tag.id));
   button.dataset.tag=tag.id;
   chips.append(button);
  }
  if(add)chips.append(tagGroupAdd(group,button=>add(group,button)));
  block.append(chips);
  list.append(block);
 }
}
function paintStars(group,rating){
 for(const button of group.children){
  const n=Number(button.dataset.rating),filled=n<=rating;
  button.classList.toggle('selected',filled);
  button.classList.toggle('is-filled',filled);
  button.textContent=filled?'★':'☆';
  button.setAttribute('aria-pressed',String(n===rating));
 }
}
function createStarButtons(group,onRate){
 for(let n=1;n<=5;n++){
  const button=document.createElement('button');
  button.type='button';
  button.dataset.rating=n;
  button.setAttribute('aria-label',n===1?'1 Stern':n+' Sterne');
  button.onclick=()=>onRate(n);
  group.append(button);
 }
}
function tagGroupAdd(group,action){
 const plus=document.createElement('button');
 plus.type='button';
 plus.className='tag-chip tag-group-add';
 plus.innerHTML=controlIcon('<path d="M12 5v14M5 12h14"/>');
 plus.setAttribute('aria-label',group.id?'Tag in '+group.name+' anlegen':'Tag ohne Kategorie anlegen');
 plus.onclick=()=>action(plus);
 return plus;
}
function glowFor(img){return img===large?$('baseGlow'):$('nextGlow');}
function setGlowSource(img,src,animate=false){const glow=glowFor(img),copy=glow.firstElementChild;if(!src){copy.removeAttribute('src');glow.hidden=true;glow.classList.remove('glow-enter');return;}const changed=copy.getAttribute('src')!==src;if(changed){copy.src=src;glow.classList.remove('glow-enter');}const reveal=()=>{if(copy.getAttribute('src')!==src||!active)return;glow.hidden=fillToggle.checked&&!tagMode;if(animate&&!glow.hidden){glow.classList.remove('glow-enter');void glow.offsetWidth;glow.classList.add('glow-enter');}};if(copy.complete&&copy.naturalWidth)reveal();else if(copy.decode)copy.decode().then(reveal,()=>{});else copy.onload=reveal;}
function fitGlow(img,width,height){const glow=glowFor(img),w=viewer.clientWidth,h=viewer.clientHeight;glow.style.width=`${Math.min(w+200,width+200)}px`;glow.style.height=`${Math.min(h+200,height+200)}px`;glow.hidden=fillToggle.checked&&!tagMode||!glow.firstElementChild.hasAttribute('src')||!glow.firstElementChild.complete||!glow.firstElementChild.naturalWidth;}
function canMorph(){return !matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof Element.prototype.animate==='function';}
function cancelMorph(){++morphEpoch;for(const a of morphAnimations)a.cancel();morphAnimations=[];for(const n of morphNodes){if(n.dataset.ownedUrl)URL.revokeObjectURL(n.dataset.ownedUrl);n.remove();}morphNodes=[];morphHiddenTile?.classList.remove('morph-destination');morphHiddenTile=null;const held=morphRetained;morphRetained=null;viewer.classList.remove('morphing');if(held)pruneFull();}
function morphImage(rect,src,blob=null){const im=new Image();im.className='image-morph';im.alt='';im.setAttribute('aria-hidden','true');Object.assign(im.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});if(blob instanceof Blob){im.dataset.ownedUrl=URL.createObjectURL(blob);im.src=im.dataset.ownedUrl;}else im.src=src;document.body.append(im);morphNodes.push(im);return im;}
function animateMorph(im,from,to){const a=im.animate([{transform:'translate(0px,0px) scale(1,1)'},{transform:`translate(${to.left-from.left}px,${to.top-from.top}px) scale(${to.width/from.width},${to.height/from.height})`}],{duration:Motion.photo,easing:'cubic-bezier(.22,.75,.22,1)',fill:'forwards'});morphAnimations.push(a);return a;}
function animateIntoDetail(rect,src,blob=null){const dest=large.getBoundingClientRect();if(!dest.width||!dest.height)return;const run=++morphEpoch;const im=morphImage(rect,src,blob);viewer.classList.add('morphing');const fade=viewer.animate([{opacity:0},{opacity:1}],{duration:Motion.photo,easing:'ease-out'});morphAnimations.push(fade);const a=animateMorph(im,rect,dest);a.finished.then(()=>{if(run===morphEpoch)cancelMorph();},()=>{});}
function animateIntoGrid(rect,src,blob,tile){if(active||atHome||!tile?.isConnected){cancelMorph();return;}const dest=tile.getBoundingClientRect();if(!dest.width||!dest.height){cancelMorph();return;}const run=++morphEpoch;const shade=document.createElement('div');shade.className='morph-backdrop';document.body.append(shade);morphNodes.push(shade);const im=morphImage(rect,src,blob);const fade=shade.animate([{opacity:1},{opacity:0}],{duration:Motion.photo,easing:'ease-out',fill:'forwards'});morphAnimations.push(fade);const a=animateMorph(im,rect,dest);a.finished.then(()=>{if(run===morphEpoch)cancelMorph();},()=>{});}

function controlIcon(paths){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+paths+'</svg>';}

function tagRemoveButton(label,action){
 const button=document.createElement('button');
 button.type='button';
 button.className='delete-tag icon-control';
 button.title=label;
 button.setAttribute('aria-label',label);
 button.innerHTML=controlIcon(removeTagIcon);
 button.onclick=action;
 return button;
}

function dialogViewport(height,offsetTop,width,offsetLeft){const margin=12;return {top:offsetTop+height/2,left:offsetLeft+width/2,maxHeight:Math.max(1,height-margin*2),maxWidth:Math.max(1,width-margin*2)};}
function fitOpenDialogs(){const v=window.visualViewport;const f=dialogViewport(v?.height||innerHeight,v?.offsetTop||0,v?.width||innerWidth,v?.offsetLeft||0);for(const d of document.querySelectorAll('dialog[open]')){d.style.setProperty('--dialog-top',f.top+'px');d.style.setProperty('--dialog-left',f.left+'px');d.style.setProperty('--dialog-max-height',f.maxHeight+'px');d.style.setProperty('--dialog-max-width',f.maxWidth+'px');}}
let dialogFrame=0;
function queueDialogFit(){if(dialogFrame)return;dialogFrame=requestAnimationFrame(()=>{dialogFrame=0;fitOpenDialogs();});}

function closeOnBackdrop(modal){
 let outsidePress=false;
 function outside(event){
  const r=modal.getBoundingClientRect();
  return event.target===modal&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom);
 }
 modal.addEventListener('pointerdown',e=>{outsidePress=outside(e);});
 modal.addEventListener('pointercancel',()=>{outsidePress=false;});
 modal.addEventListener('click',e=>{
  if(outsidePress&&outside(e)&&modal.open)modal.close();
  outsidePress=false;
 });
 modal.addEventListener('close',()=>{outsidePress=false;});
}

// A small, optional confirmation on deliberate control changes only.
(() => {
 let last=0;
 window.BildraumFeedback=Object.freeze({
  confirm(){
   const now=Date.now();
   if(now-last<150)return;
   last=now;
   try{navigator.vibrate?.(8);}catch{}
  }
 });
})();

// Shared action icons: one shape and one size per semantic action.
const UI_ACTION_ICONS=Object.freeze({
 aperture:'<circle cx="12" cy="12" r="10"/><path d="m14.31 8 5.74 9.94M9.69 8h11.48M7.38 12l5.74-9.94M9.69 16 3.95 6.06M14.31 16H2.83M16.62 12l-5.74 9.94"/>',
 focus:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="4"/>',
 shuffle:'<path d="M3 6h3c4.5 0 7.5 12 12 12h3m-4-4 4 4-4 4M3 18h3c1.7 0 3.2-1.7 4.5-4m3-4c1.3-2.3 2.8-4 4.5-4h3m-4-4 4 4-4 4"/>',
 undo:'<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2"/>'
});
function applyUIIcon(button,name){
 button.classList.add('ui-action-icon');button.dataset.uiIcon=name;
 button.innerHTML=controlIcon(UI_ACTION_ICONS[name]);
}
function uiIconButton(name,label,classes,action){
 const button=document.createElement('button');button.type='button';button.className=classes;
 button.title=label;button.setAttribute('aria-label',label);applyUIIcon(button,name);button.onclick=action;return button;
}
function initUIActionIcons(){for(const button of document.querySelectorAll('[data-ui-icon]')){const name=button.dataset.uiIcon;if(Object.hasOwn(UI_ACTION_ICONS,name))applyUIIcon(button,name);}}
initUIActionIcons();document.addEventListener('DOMContentLoaded',initUIActionIcons,{once:true});
