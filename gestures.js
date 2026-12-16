'use strict';
const Gestures=(()=>{
 const delay=450,feedbackDelay=150,tolerance=10;
 const moved=(start,x,y)=>Math.hypot(x-start.x,y-start.y)>tolerance;
 let current=null;
 function stop(){current?.cancel();}
 window.addEventListener('blur',stop);
 window.addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 document.addEventListener('pointerdown',stop,true);
 function bindHold(node,open,{enabled=()=>true,feedback=false,capture=false}={}){
  let press=null,hold,feedbackTimer,suppress=false;
  function cancel(){
   if(current===press)current=null;
   press=null;
   clearTimeout(hold);
   clearTimeout(feedbackTimer);
   if(feedback)node.classList.remove('holding');
  }
  node.onpointerdown=e=>{
   cancel();
   if(!e.isPrimary||e.button!==0||!enabled())return;
   suppress=false;
   press=current={id:e.pointerId,x:e.clientX,y:e.clientY,cancel};
   if(capture&&node.hasPointerCapture?.(press.id)===false){
    try{node.setPointerCapture(press.id);}catch{}
   }
   if(feedback)feedbackTimer=setTimeout(()=>node.classList.add('holding'),feedbackDelay);
   hold=setTimeout(()=>{
    const valid=press&&node.isConnected&&enabled()&&!document.hidden;
    cancel();
    if(!valid)return;
    suppress=true;
    if(feedback)navigator.vibrate?.(12);
    open();
   },delay);
  };
  node.onpointermove=e=>{
   if(press&&e.pointerId===press.id&&moved(press,e.clientX,e.clientY)){
    suppress=true;
    cancel();
   }
  };
  node.onpointerup=node.onpointercancel=node.onlostpointercapture=e=>{
   if(press?.id===e.pointerId)cancel();
  };
  node.onpointerleave=capture?null:node.onpointercancel;
  return {cancel,pending:()=>!!press,consume(e){
   if(!suppress||!e.detail)return false;
   suppress=false;
   return true;
  }};
 }
 return Object.freeze({delay,moved,bindHold});
})();
