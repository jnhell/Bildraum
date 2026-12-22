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
  return {...(capture?.some(Boolean)?{capture}:{}),...(focus?{focus}:{}),recipient:validText(data.recipient,26,true),title:validText(data.title,70,true),message:validText(data.message,600),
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
  bytes(secret,32);return {id,secret,api,resource}
 }
 function link(base,details){
  const url=new URL(base);url.search='';url.hash=new URLSearchParams({film:details.id,key:details.secret,api:details.api,...(details.resource?{rk:details.resource}:{})}).toString();
  parse(url.hash);return url.href
 }
 async function download(details,signal){
  const {id,api,resource}=details;
  if(!idOk(id)||!apiOk(api)||resource&&!idOk(resource))throw Error('Ungültiger Filmlink.');
  const url=new URL('https://www.googleapis.com/drive/v3/files/'+id);url.searchParams.set('alt','media');url.searchParams.set('key',api);
  const response=await fetch(url,{headers:resource?{'X-Goog-Drive-Resource-Keys':id+'/'+resource}:{},credentials:'omit',cache:'no-store',referrerPolicy:'strict-origin',signal});
  if(!response.ok)throw Error(response.status===404||response.status===403?'Der Film ist nicht verfügbar. Die Freigabe wurde möglicherweise beendet oder die Drive-Einrichtung ist noch nicht vollständig.':'Der Film konnte nicht geladen werden (HTTP '+response.status+').');
  const length=Number(response.headers.get('Content-Length'));
  if(length>limit+28)throw Error('Filmdatei ist zu groß.');
  if(!response.body){const blob=await response.blob();if(blob.size>limit+28)throw Error('Filmdatei ist zu groß.');return blob}
  const reader=response.body.getReader(),parts=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit+28)throw Error('Filmdatei ist zu groß.');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
  return new Blob(parts,{type:'application/octet-stream'})
 }
 const api={captureDetails,seal,unseal,parse,link,download,apiOk,marker,limit};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BildraumFilmShare=api;
})(globalThis);
