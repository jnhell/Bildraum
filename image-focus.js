'use strict';
// Relative coordinates in the visually oriented, unmodified original image.
(function(root){
 const clamp=v=>Math.max(0,Math.min(1,v));
 function valid(v){return v!=null&&typeof v==='object'&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&v.x>=0&&v.x<=1&&v.y>=0&&v.y<=1}
 function position(point,iw,ih,w,h){
  if(!valid(point)||![iw,ih,w,h].every(n=>Number.isFinite(n)&&n>0))return null;
  const scale=Math.max(w/iw,h/ih),rw=iw*scale,rh=ih*scale;
  const axis=(v,rendered,box)=>rendered-box<.01?.5:clamp((v*rendered-box/2)/(rendered-box));
  return {x:axis(point.x,rw,w),y:axis(point.y,rh,h)};
 }
 function fromRect(x,y,rect){
  if(!rect||rect.width<=0||rect.height<=0)return null;
  return {x:clamp((x-rect.left)/rect.width),y:clamp((y-rect.top)/rect.height)};
 }
 function unmarked(photos,keyFor,pointFor){
  const seen=new Set();return photos.filter(p=>{const key=keyFor(p);if(seen.has(key))return false;seen.add(key);return !valid(pointFor(p))});
 }
 function round(photos,random=Math.random){
  const out=photos.slice();
  for(let i=0;i<Math.min(10,out.length);i++){const j=i+Math.floor(random()*(out.length-i));[out[i],out[j]]=[out[j],out[i]]}
  return out.slice(0,10);
 }
 if(typeof module==='object'&&module.exports){module.exports={valid,position,fromRect,unmarked,round};return;}
 const points=new WeakMap(),tracked=new Set();
 let scheduled=false;
 function paint(el){
  const point=points.get(el);if(!point)return;
  const style=getComputedStyle(el);
  if(style.objectFit!=='cover'){el.style.removeProperty('object-position');return}
  const p=position(point,el.naturalWidth||el.width,el.naturalHeight||el.height,el.clientWidth,el.clientHeight);
  if(p)el.style.objectPosition=(p.x*100).toFixed(3)+'% '+(p.y*100).toFixed(3)+'%';
 }
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const {target} of entries)paint(target)}):null;
 function sweep(){
  scheduled=false;for(const el of tracked){if(!el.isConnected){observer?.unobserve(el);tracked.delete(el)}}
 }
 function set(el,point){
  if(!el)return;
  const old=points.get(el);
  if(!valid(point)){if(old){points.delete(el);observer?.unobserve(el);tracked.delete(el);el.style.removeProperty('object-position')}return}
  if(!old){el.addEventListener('load',()=>paint(el));}
  if(!old||old.x!==point.x||old.y!==point.y){points.set(el,{x:point.x,y:point.y});paint(el);}
  if(!tracked.has(el)){tracked.add(el);observer?.observe(el);}
  if(!scheduled){scheduled=true;requestAnimationFrame(sweep)}
 }
 root.BildraumFocusCore={valid,position,fromRect,unmarked,round,set};
})(typeof window==='undefined'?globalThis:window);
