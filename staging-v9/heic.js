'use strict';
(function(root){
 const isHeic=(name,blob)=>/\.(?:heic|heif)$/i.test(String(name||''))||/^image\/hei[cf](?:-sequence)?$/i.test(blob?.type||'');
 let worker=null,current=null,sequence=0,idle=0,timer=0;const queue=[];
 const drop=()=>{clearTimeout(idle);worker?.terminate();worker=null;};
 function finish(error,result){
  clearTimeout(timer);const job=current;current=null;if(job){job.signal?.removeEventListener('abort',job.abort);error?job.reject(error):job.resolve(result);}pump();
 }
 function pump(){
  if(current)return;clearTimeout(idle);
  if(!queue.length){if(worker)idle=setTimeout(drop,30000);return;}
  const job=queue.shift();current=job;
  if(job.signal?.aborted){finish(new DOMException('Abgebrochen','AbortError'));return;}
  try{
   if(!worker){const w=worker=new Worker('./staging-v9/heic-worker.js?v=1');w.onmessage=({data})=>{if(worker!==w||current?.id!==data.id)return;if(data.error){finish(Error(data.error));return;}if(!(data.blob instanceof Blob)||!data.blob.size||data.blob.type!=='image/jpeg'||!(data.ratio>0)){finish(Error('HEIC-Vorschau ungültig'));return;}finish(null,{blob:data.blob,ratio:data.ratio});};w.onerror=()=>{if(worker===w){drop();finish(Error('HEIC-Decoder nicht verfügbar'));}};w.onmessageerror=()=>{if(worker===w){drop();finish(Error('HEIC-Decoderantwort ungültig'));}};}
   timer=setTimeout(()=>{drop();finish(Error('HEIC-Verarbeitung hat zu lange gedauert'));},45000);
   worker.postMessage({id:job.id,file:job.blob,edge:job.edge});
  }catch{drop();finish(Error('HEIC-Decoder nicht verfügbar'));}
 }
 function convert(blob,edge=1440,signal){return new Promise((resolve,reject)=>{
  if(!(blob instanceof Blob)||!blob.size){reject(Error('HEIC-Datei fehlt'));return;}
  if(signal?.aborted){reject(new DOMException('Abgebrochen','AbortError'));return;}
  const job={id:++sequence,blob,edge,resolve,reject,signal};job.abort=()=>{if(current===job){drop();finish(new DOMException('Abgebrochen','AbortError'));}else{const i=queue.indexOf(job);if(i>=0){queue.splice(i,1);reject(new DOMException('Abgebrochen','AbortError'));}}};
  signal?.addEventListener('abort',job.abort,{once:true});queue.push(job);pump();
 });}
 async function display(blob,name,edge=1440,signal){return isHeic(name,blob)?(await convert(blob,edge,signal)).blob:blob;}
 root.BildraumHeic={isHeic,convert,display};
})(window);
