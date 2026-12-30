'use strict';
// Staging shares the Pages origin with production. Fail closed before app code.
(()=>{
 const prefix='__bildraum_collab_stage_v1__:',dbPrefix='bildraum-collab-stage-v1-';
 const scoped=(native)=>Object.freeze({
  getItem:k=>native.getItem(prefix+String(k)),setItem:(k,v)=>native.setItem(prefix+String(k),String(v)),removeItem:k=>native.removeItem(prefix+String(k)),
  key:i=>keys(native)[i]??null,get length(){return keys(native).length},clear:()=>keys(native).forEach(k=>native.removeItem(prefix+k))
 });
 function keys(native){return Array.from({length:native.length},(_,i)=>native.key(i)).filter(k=>k?.startsWith(prefix)).map(k=>k.slice(prefix.length))}
 const local=scoped(window.localStorage),tab=scoped(window.sessionStorage),native=window.indexedDB;
 const idb=Object.freeze({open:(name,...args)=>native.open(dbPrefix+String(name),...args),deleteDatabase:name=>native.deleteDatabase(dbPrefix+String(name)),cmp:native.cmp.bind(native)});
 Object.defineProperties(window,{localStorage:{value:local,configurable:true},sessionStorage:{value:tab,configurable:true},indexedDB:{value:idb,configurable:true}});
 if(window.localStorage!==local||window.sessionStorage!==tab||window.indexedDB!==idb)throw Error('Staging-Speicher konnte nicht isoliert werden.');
 window.BildraumCollabStage=true;
 async function boot(){
  const status=document.getElementById('stageBootstrapStatus');
  try{
   let error;const catchError=e=>{if(e.error)error=e.error};
   window.addEventListener('error',catchError);
   for(const node of document.querySelectorAll('script[data-stage-script]')){
    const script=document.createElement('script');
    if(node.dataset.src)await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(Error('Datei fehlt: '+node.dataset.src));script.src=node.dataset.src;document.head.append(script)});
    else{script.textContent=node.textContent;document.head.append(script)}
    if(error)throw error;
   }
   window.removeEventListener('error',catchError);
   // Original app registers its initializers during parsing; scripts are deliberately delayed here.
   document.dispatchEvent(new Event('DOMContentLoaded'));
   status.remove();
  }catch(e){status.textContent='Staging konnte nicht gestartet werden: '+e.message;console.error(e)}
 }
 document.addEventListener('DOMContentLoaded',boot,{once:true});
})();
