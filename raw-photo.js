'use strict';
// Panasonic RW2 embeds a camera-rendered JPEG in IFD0 tag 0x002e.
// Keep the original file untouched; only slice the bounded preview payload.
((root)=>{
 const HEADER=128*1024,MAX_PREVIEW=16*1024*1024,PREVIEW_VERSION=2;
 const isRaw=name=>/\.rw2$/i.test(String(name||''));
 const isJpeg=name=>/\.jpe?g$/i.test(String(name||''));
 function previewRange(buffer,total){
  try{
   const v=new DataView(buffer);if(v.byteLength<12)return null;
   const mark=v.getUint16(0),le=mark===0x4949;if(!le&&mark!==0x4d4d)return null;
   if(v.getUint16(2,le)!==0x55)return null;
   const off=v.getUint32(4,le);if(off<8||off+2>v.byteLength)return null;
   const n=v.getUint16(off,le);if(n>4096||off+2+n*12>v.byteLength)return null;
   for(const tag of [0x2e,0x127])for(let i=0;i<n;i++){
    const p=off+2+i*12;if(v.getUint16(p,le)!==tag)continue;
    const type=v.getUint16(p+2,le),length=v.getUint32(p+4,le),start=v.getUint32(p+8,le);
    if(![1,7].includes(type)||length<4||length>MAX_PREVIEW||start<8||start+length>total)continue;
    return {start,length};
   }
  }catch{}
  return null;
 }
 async function checkedJpeg(blob){
  if(!(blob instanceof Blob)||blob.size<4||blob.size>MAX_PREVIEW)return null;
  const bytes=new Uint8Array(await blob.slice(0,3).arrayBuffer());
  return bytes[0]===255&&bytes[1]===216&&bytes[2]===255?blob.slice(0,blob.size,'image/jpeg'):null;
 }
 // A fallback for variant/truncated pointers: find JPEG streams with a real frame
 // header and scan data. Ignore EXIF-embedded tiny thumbnails where a larger frame exists.
 function scanJpeg(buffer){
  const b=new Uint8Array(buffer);let best=null;
  for(let start=0;start+4<b.length;start++){
   if(b[start]!==255||b[start+1]!==216||b[start+2]!==255)continue;
   let p=start+2,area=0,scan=false;
   while(p+1<b.length){
    if(b[p++]!==255)break;while(p<b.length&&b[p]===255)p++;
    if(p>=b.length)break;const m=b[p++];
    if(m===217){if(scan&&area&&(!best||area>best.area))best={start,length:p-start,area};break;}
    if(m===216||m===0)break;if(m===1||m>=208&&m<=215)continue;
    if(p+2>b.length)break;const len=(b[p]<<8)|b[p+1];if(len<2||p+len>b.length)break;
    if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&len>=8){const h=(b[p+3]<<8)|b[p+4],w=(b[p+5]<<8)|b[p+6];area=w*h;}
    p+=len;
    if(m===218){scan=true;while(p+1<b.length){if(b[p]===255&&b[p+1]!==0&&!(b[p+1]>=208&&b[p+1]<=215))break;p+=b[p]===255?2:1;}}
   }
  }
  return best;
 }
 function isRw2Header(buffer){try{const v=new DataView(buffer);return (v.getUint16(0)===0x4949&&v.getUint16(2,true)===0x55)||(v.getUint16(0)===0x4d4d&&v.getUint16(2)===0x55)}catch{return false}}
 async function preview(blob){
  if(!(blob instanceof Blob))return null;
  try{
   const header=await blob.slice(0,HEADER).arrayBuffer();if(!isRw2Header(header))return null;
   const r=previewRange(header,blob.size),direct=r?await checkedJpeg(blob.slice(r.start,r.start+r.length)):null;if(direct)return direct;
   const head=await blob.slice(0,MAX_PREVIEW).arrayBuffer(),found=scanJpeg(head);
   return found?checkedJpeg(blob.slice(found.start,found.start+found.length)):null;
  }catch{return null}
 }
 // Pair only an unambiguous RAW/JPEG stem in the same directory. JPEG keeps its existing identity.
 function pairEntries(entries){
  const groups=new Map(),skip=new Set(),pairs=new Map();
  for(const entry of entries){
   if(!isRaw(entry.name)&&!isJpeg(entry.name))continue;
   const key=(entry.webkitRelativePath||entry.name).replace(/\.[^.]+$/,'').toLowerCase();
   if(!groups.has(key))groups.set(key,{raw:[],jpeg:[]});
   groups.get(key)[isRaw(entry.name)?'raw':'jpeg'].push(entry);
  }
  for(const {raw,jpeg} of groups.values())if(raw.length===1&&jpeg.length===1){pairs.set(jpeg[0],raw[0]);skip.add(raw[0]);}
  return entries.filter(e=>!skip.has(e)).map(primary=>({primary,raw:pairs.get(primary)||null}));
 }
 // The RAW is a real second stack member, not a second preview of the JPEG.
 function expandPairs(entries){return pairEntries(entries).flatMap(({primary,raw})=>raw?[{primary,raw},{primary:raw,raw:null}]:[{primary,raw:null}])}
 function matchingRaw(photo,photos){
  const pair=photo?.rawCompanion;if(!pair||!isJpeg(photo.name))return null;
  return photos.find(p=>isRaw(p.name)&&p.name===pair.name&&(pair.driveId?p.driveId===pair.driveId:p.key===JSON.stringify([pair.name,pair.size,pair.lastModified])))||null;
 }
 function linkPairs(photos){
  const byKey=new Map(photos.map(p=>[p.driveId||p.key,p]));
  for(const p of photos)delete p.rawPair;
  for(const p of photos){const raw=p.rawCompanion;if(!raw||!isJpeg(p.name))continue;const match=byKey.get(raw.driveId||JSON.stringify([raw.name,raw.size,raw.lastModified]));if(match&&isRaw(match.name)&&match.name===raw.name)match.rawPair=p;}
  return photos;
 }
 function autoStacks(photos,manual=[]){
  const occupied=new Set(manual.flatMap(s=>s.keys)),out=[];
  for(const p of photos){
   if(occupied.has(p.key))continue;
   const raw=matchingRaw(p,photos);if(!raw||occupied.has(raw.key))continue;
   out.push({id:'raw-pair:'+p.key,cover:p.key,keys:[p.key,raw.key],automatic:true});occupied.add(p.key);occupied.add(raw.key);
  }
  return out;
 }
 function companion(file){return file?{name:file.name,size:Number(file.size)||0,lastModified:Number(file.lastModified)||0,...(file.id?{driveId:file.id,driveVersion:String(file.version||file.modifiedTime||'')+':'+String(file.size||'')}:{})}:null}
 function attach(photo,raw){photo.rawCompanion=companion(raw);photo.rawFile=raw instanceof Blob?raw:null;return photo}
 function hasRaw(p){return isRaw(p?.name)||!!p?.rawCompanion}
 async function display(blob,name){return isRaw(name)?preview(blob):blob}
 if(typeof module==='object'&&module.exports)module.exports={HEADER,MAX_PREVIEW,PREVIEW_VERSION,isRaw,isJpeg,previewRange,checkedJpeg,scanJpeg,preview,pairEntries,expandPairs,matchingRaw,linkPairs,autoStacks,companion,attach,hasRaw,display};
 else {
  async function original(p){
   if(!p||!hasRaw(p)||!allPhotos.includes(p))throw Error('RAW-Datei fehlt');
   const epoch=selectionEpoch,primary=isRaw(p.name),name=primary?p.name:p.rawCompanion.name;
   const sibling=!primary&&matchingRaw(p,allPhotos);if(sibling)return original(sibling);
   let blob=primary?p.file:p.rawFile;
   if(!blob){try{blob=primary?await root.BildraumPrivate?.get(currentFolderId,p):await root.BildraumPrivate?.getRaw(currentFolderId,p)}catch{}}
   if(!blob&&p.driveId)blob=await root.BildraumDrive.rawOriginal(p);
   if(!blob&&folderHandle&&sourceMode==='live'){
    const f=await (await folderHandle.getFileHandle(name)).getFile();
    if(primary?fileKey(f)!==p.key:f.size!==p.rawCompanion.size||f.lastModified!==p.rawCompanion.lastModified)throw Error('Datei geändert. Ordner aktualisieren.');
    blob=f;
   }
   if(epoch!==selectionEpoch||!allPhotos.includes(p)||!(blob instanceof Blob)||!blob.size)throw Error('RAW-Original nicht verfügbar. Ordner online öffnen oder erneut freigeben.');
   return new File([blob],name,{type:'application/octet-stream'});
  }
  root.BildraumRaw={HEADER,MAX_PREVIEW,PREVIEW_VERSION,isRaw,isJpeg,previewRange,checkedJpeg,scanJpeg,preview,pairEntries,expandPairs,matchingRaw,linkPairs,autoStacks,companion,attach,hasRaw,display,original};
 }
})(typeof window==='undefined'?globalThis:window);
