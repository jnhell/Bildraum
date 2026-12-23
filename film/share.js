'use strict';
/* Encrypted transport for a single film; no original folder or metadata is shared. */
(function(root){
 const limit=40*1024*1024, marker='bildraum-film-v1', enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
 const idOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
 const apiOk=s=>typeof s==='string'&&/^AIza[A-Za-z0-9_-]{30,50}$/.test(s);
 const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 function bytes(s,n){
  if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s)||s.length>100)throw Error('Ungültiger Filmlink.');
  const result=Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  if(result.length!==n)throw Error('Ungültiger Filmlink.');return result
 }
 function validText(value,max,required=false){
  if(typeof value!=='string'||value.length>max||required&&!value.trim())throw Error('Ungültige Filmdaten.');
  return value
 }
 // The film contains only photographic settings; never GPS, dates, filenames or serials.
 function captureDetails(data){
  if(!data||typeof data!=='object')return null;
  const result={};
  for(const key of ['aperture','exposure','iso','focal'])if(Number.isFinite(data[key])&&data[key]>0)result[key]=data[key];
  for(const key of ['make','model','lens'])if(typeof data[key]==='string'&&data[key].trim())result[key]=data[key].trim().slice(0,128);
  return Object.keys(result).length?result:null;
 }
 function clean(data,count){
  if(!data||!Number.isInteger(count)||count<1||count>36)throw Error('Ungültige Filmdaten.');
  if(!Array.isArray(data.events)||data.events.length>100)throw Error('Ungültige Momente.');
  let focus;
  if(data.focus!==undefined){
   if(!Array.isArray(data.focus)||data.focus.length!==count||data.focus.some(p=>p!==null&&(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)))throw Error('Ungültiger Bildfokus.');
   focus=data.focus.map(p=>p?{x:p.x,y:p.y}:null);
  }
  let capture;
  if(data.capture!==undefined){
   if(!Array.isArray(data.capture)||data.capture.length!==count)throw Error('Ungültige Aufnahmedaten.');
   capture=data.capture.map(captureDetails);
  }
  const featured=Array.isArray(data.featured)?[...new Set(data.featured.filter(i=>Number.isInteger(i)&&i>=0&&i<count))].slice(0,2):[];
  return {...(featured.length?{featured}:{}),...(capture?.some(Boolean)?{capture}:{}),...(focus?{focus}:{}),recipient:validText(data.recipient,26,true),title:validText(data.title,70,true),message:validText(data.message,600),
   cover:Number.isInteger(data.cover)&&data.cover>=0&&data.cover<count?data.cover:0,cta:data.cta===true,
   events:data.events.map(e=>{
    if(!Array.isArray(e.frames)||!e.frames.length||e.frames.length>count||!e.frames.every(i=>Number.isInteger(i)&&i>=0&&i<count))throw Error('Ungültige Momente.');
    return {title:validText(e.title,70,true),description:validText(e.description,1000),frames:[...new Set(e.frames)]}
   })}
 }
 async function seal(data,images){
  data=clean(data,images.length);
  const sizes=images.map(b=>b.size);
  if(images.some(b=>!(b instanceof Blob)||b.type!=='image/jpeg'||!b.size)||sizes.reduce((n,x)=>n+x,0)>limit)throw Error('Filmdatei ist zu groß oder ungültig.');
  const manifest=enc.encode(JSON.stringify({data,sizes}));
  const prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,manifest.length);
  const plain=await new Blob([prefix,manifest,...images]).arrayBuffer();
  if(plain.byteLength>limit)throw Error('Filmdatei ist zu groß.');
  const raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(marker)},key,plain);
  return {blob:new Blob([iv,ciphertext],{type:'application/octet-stream'}),key:b64(raw)}
 }
 async function unseal(blob,secret){
  if(!(blob instanceof Blob)||blob.size<32||blob.size>limit+28)throw Error('Ungültige Filmdatei.');
  const buffer=await blob.arrayBuffer(),iv=new Uint8Array(buffer,0,12);
  const key=await crypto.subtle.importKey('raw',bytes(secret,32),'AES-GCM',false,['decrypt']);
  let plain;
  try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(marker)},key,buffer.slice(12))}catch{throw Error('Der Filmlink kann nicht entschlüsselt werden.')}
  const size=new DataView(plain).getUint32(0);
  if(size<2||size>200000||size+4>plain.byteLength)throw Error('Ungültige Filmdatei.');
  const manifest=JSON.parse(dec.decode(new Uint8Array(plain,4,size)));
  if(!Array.isArray(manifest.sizes)||manifest.sizes.some(n=>!Number.isSafeInteger(n)||n<=0)||manifest.sizes.reduce((a,b)=>a+b,4+size)!==plain.byteLength)throw Error('Ungültige Filmdatei.');
  const data=clean(manifest.data,manifest.sizes.length),images=[];let offset=4+size;
  for(const n of manifest.sizes){images.push(new Blob([plain.slice(offset,offset+n)],{type:'image/jpeg'}));offset+=n}
  return {data,images}
 }
 function parse(hash){
  const p=new URLSearchParams(hash.replace(/^#/,''));
  const id=p.get('film'),secret=p.get('key'),api=p.get('api'),resource=p.get('rk')||'';
  if(!idOk(id)||!apiOk(api)||resource&&!idOk(resource))throw Error('Dieser Filmlink ist unvollständig.');
  bytes(secret,32);return {id,secret,api,resource,...(p.get('v')==='2'?{version:2}:{})}
 }
 function link(base,details){
  const url=new URL(base);url.search='';url.hash=new URLSearchParams({film:details.id,key:details.secret,api:details.api,...(details.resource?{rk:details.resource}:{}),...(details.version===2?{v:'2'}:{})}).toString();
  parse(url.hash);return url.href
 }
 async function responseFor(details,signal,offset=0){
  const {id,api,resource}=details;
  if(!idOk(id)||!apiOk(api)||resource&&!idOk(resource))throw Error('Ungültiger Filmlink.');
  const url=new URL('https://www.googleapis.com/drive/v3/files/'+id);url.searchParams.set('alt','media');url.searchParams.set('key',api);
  const response=await fetch(url,{headers:{...(resource?{'X-Goog-Drive-Resource-Keys':id+'/'+resource}:{}),...(offset?{Range:'bytes='+offset+'-'}:{})},credentials:'omit',cache:'no-store',referrerPolicy:'strict-origin',signal});
  if(!response.ok)throw Error(response.status===404||response.status===403?'Der Film ist nicht verfügbar. Die Freigabe wurde möglicherweise beendet oder die Drive-Einrichtung ist noch nicht vollständig.':'Der Film konnte nicht geladen werden (HTTP '+response.status+').');
  return response
 }
 async function download(details,signal,progress=()=>{}){
  const response=await responseFor(details,signal);
  const length=Number(response.headers.get('Content-Length'));
  if(length>limit+28)throw Error('Filmdatei ist zu groß.');
  if(!response.body){const blob=await response.blob();if(blob.size>limit+28)throw Error('Filmdatei ist zu groß.');return blob}
  const reader=response.body.getReader(),parts=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit+28)throw Error('Filmdatei ist zu groß.');parts.push(value);progress(total,length)}}finally{await reader.cancel().catch(()=>{})}
  return new Blob(parts,{type:'application/octet-stream'})
 }
 // V2 keeps the share in ONE Drive file. Each record has its own nonce and
 // authenticated position, so a recipient can view the preview before the rest arrives.
 const v2limit=limit+4*1024*1024;
 const aad=i=>enc.encode('bildraum-film-v2:'+i);
 const prefix=n=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b};
 const jpeg=b=>b instanceof Blob&&b.type==='image/jpeg'&&b.size>0;
 async function sealProgressive(data,images,previews){
  data=clean(data,images.length);
  if(!Array.isArray(previews)||previews.length!==images.length||[...images,...previews].some(b=>!jpeg(b))||images.reduce((n,b)=>n+b.size,0)>limit)throw Error('Ungültige Filmdatei.');
  const raw=crypto.getRandomValues(new Uint8Array(32)),key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
  const order=[...new Set([0,data.cover,...(data.featured||[]),...images.map((_,i)=>i)])];
  const manifest=enc.encode(JSON.stringify({data,sizes:previews.map(b=>b.size),originals:images.map(b=>b.size),order}));
  const first=new Blob([prefix(manifest.length),manifest,...previews]);
  if(first.size>4*1024*1024)throw Error('Filmvorschau ist zu groß.');
  const parts=[];
  for(const [i,record] of [first,...order.map(n=>images[n])].entries()){
   const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(i)},key,await record.arrayBuffer());
   parts.push(prefix(iv.length+cipher.byteLength),iv,cipher);
  }
  const blob=new Blob(parts,{type:'application/octet-stream'});
  if(blob.size>v2limit)throw Error('Filmdatei ist zu groß.');
  return {blob,key:b64(raw)}
 }
 async function decodeProgressive(reader,secret,callbacks={},length=0,checkpoint={}){
  const key=await crypto.subtle.importKey('raw',bytes(secret,32),'AES-GCM',false,['decrypt']);
  let pending=new Uint8Array(0),total=checkpoint.offset||0;
  async function take(n){
   const out=new Uint8Array(n);let pos=0;
   while(pos<n){
    if(!pending.length){
     const {done,value}=await reader.read();
     if(done)throw Error('Filmübertragung unterbrochen.');
     pending=value;total+=value.byteLength;
     if(total>v2limit)throw Error('Filmdatei ist zu groß.');
     callbacks.progress?.(total,length);
    }
    const size=Math.min(n-pos,pending.length);out.set(pending.subarray(0,size),pos);pos+=size;pending=pending.subarray(size)
   }
   return out
  }
  async function record(i,max){
   const n=new DataView((await take(4)).buffer).getUint32(0);
   if(n<29||n>max+28)throw Error('Ungültige Filmdatei.');
   const bytes=await take(n);
   try{return await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:aad(i)},key,bytes.subarray(12))}
   catch{throw Error('Der Filmlink kann nicht entschlüsselt werden.')}
  }
  try{
   let m=checkpoint.manifest,data=checkpoint.data,images=checkpoint.images||[],next=checkpoint.next||0;
   if(!m){
   const first=await record(0,4*1024*1024),size=new DataView(first).getUint32(0);
   if(size<2||size>200000||size+4>first.byteLength)throw Error('Ungültige Filmdatei.');
   m=JSON.parse(dec.decode(new Uint8Array(first,4,size)));
   const valid=a=>Array.isArray(a)&&a.length>0&&a.length<=36&&a.every(n=>Number.isSafeInteger(n)&&n>0);
   if(!valid(m.sizes)||!valid(m.originals)||m.originals.length!==m.sizes.length||m.originals.reduce((a,b)=>a+b,0)>limit||
    m.sizes.reduce((a,b)=>a+b,4+size)!==first.byteLength||!Array.isArray(m.order)||m.order.length!==m.sizes.length||
    new Set(m.order).size!==m.order.length||m.order.some(i=>!Number.isInteger(i)||i<0||i>=m.sizes.length))throw Error('Ungültige Filmdatei.');
   data=clean(m.data,m.sizes.length);const previews=[];let offset=4+size;
   for(const n of m.sizes){previews.push(new Blob([first.slice(offset,offset+n)],{type:'image/jpeg'}));offset+=n}
   await callbacks.preview?.(data,previews);
   Object.assign(checkpoint,{manifest:m,data,images,next:0,offset:total-pending.length});
   }
   for(let j=next;j<m.order.length;j++){
    const i=m.order[j];
    const raw=await record(j+1,m.originals[i]);
    if(raw.byteLength!==m.originals[i])throw Error('Ungültige Filmdatei.');
    const blob=new Blob([raw],{type:'image/jpeg'});images[i]=blob;
    await callbacks.photo?.(i,blob);
    Object.assign(checkpoint,{next:j+1,offset:total-pending.length});
   }
   const end=await reader.read();if(pending.length||!end.done)throw Error('Ungültige Filmdatei.');
   return {data,images}
  }finally{await reader.cancel().catch(()=>{})}
 }
 async function unsealProgressive(blob,secret,callbacks){return decodeProgressive(blob.stream().getReader(),secret,callbacks,blob.size)}
 async function streamProgressive(details,signal,callbacks={},checkpoint={}){
  let offset=checkpoint.manifest&&checkpoint.next<checkpoint.manifest.order.length?checkpoint.offset:0;
  let response;
  try{response=await responseFor(details,signal,offset)}
  catch(e){if(!offset||signal?.aborted)throw e;offset=0;response=await responseFor(details,signal)}
  if(offset&&response.status!==206){offset=0}
  if(!offset){for(const k of Object.keys(checkpoint))delete checkpoint[k]}
  const length=Number(response.headers.get('Content-Length'));
  if(length+offset>v2limit)throw Error('Filmdatei ist zu groß.');
  if(!response.body){const blob=await response.blob();return decodeProgressive(blob.stream().getReader(),details.secret,callbacks,length?length+offset:0,checkpoint)}
  return decodeProgressive(response.body.getReader(),details.secret,callbacks,length?length+offset:0,checkpoint)
 }
 const api={captureDetails,seal,unseal,parse,link,download,sealProgressive,unsealProgressive,streamProgressive,apiOk,marker,limit};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BildraumFilmShare=api;
})(globalThis);
