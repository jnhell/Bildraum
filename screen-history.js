'use strict';

const BildraumHistory=(()=>{
 const visit=globalThis.crypto?.randomUUID?.()||String(Math.random());
 const steps=[{screen:'home'}];
 let position=0,pending=null,replaying=false;

 function state(index){return {...history.state,bildraum:visit,position:index};}
 try{
  history.scrollRestoration='manual';
  history.replaceState(state(0),'');
 }catch{}

 function enter(screen,back,forward){
  if(replaying||pending)return;
  try{
   history.pushState(state(position+1),'');
  }catch{return;}
  steps.splice(++position,steps.length,{screen,back,forward});
 }
 function move(target,action){
  if(pending)return true;
  if(target<0||target>=position||replaying||history.state?.bildraum!==visit)return false;
  try{
   pending={target,action};
   history.go(target-position);
   return true;
  }catch{
   pending=null;
   return false;
  }
 }
 function close(screen,action){
  return steps[position].screen===screen&&move(position-1,action);
 }
 function backTo(screen,action){
  const target=steps.slice(0,position).findLastIndex(step=>step.screen===screen);
  return move(target,action);
 }
 // Close a whole temporary navigation tree (e.g. settings and its subpages).
 function closeTree(screen,action){
  const root=steps.slice(0,position+1).findLastIndex(step=>step.screen===screen);
  return root>0&&move(root-1,action);
 }
 // Follow the existing app history without creating a new navigation step.
 function back(){
  if(pending)return true;
  if(position<=0||replaying||history.state?.bildraum!==visit)return false;
  try{pending={target:position-1,replay:true};history.back();return true;}catch{pending=null;return false;}
 }
 function includes(screen){
  return steps.slice(0,position+1).some(step=>step.screen===screen);
 }
 window.addEventListener('popstate',event=>{
  const target=event.state?.position;
  const request=pending;
  pending=null;
  if(event.state?.bildraum!==visit||!Number.isInteger(target)||!steps[target]||target===position)return;
  const origin=position;
  // In-app navigation can jump straight to its destination without opening each intermediate screen.
  if(request?.target===target&&!request.replay){
   position=target;
   request.action?.();
   return;
  }
  if(target>position&&steps.slice(position+1,target+1).some(step=>!step.forward)){
   history.go(position-target);
   return;
  }
  position=target;
  replaying=true;
  try{
   if(target<origin){
    for(let i=origin;i>target;i--)steps[i].back?.();
   }else{
    for(let i=origin+1;i<=target;i++)steps[i].forward();
   }
  }finally{replaying=false;}
 });
 return {enter,close,backTo,closeTree,includes,back};
})();
