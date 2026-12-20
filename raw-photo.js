'use strict';
// Panasonic RW2 embeds a camera-rendered JPEG in IFD0 tag 0x002e.
// Keep the original file untouched; only slice the bounded preview payload.
((root)=>{
 const HEADER=128*1024,MAX_PREVIEW=16*1024*1024;
 const isRaw=name=>/\.rw2$/i.test(String(name||''));
 const isJpeg=name=>/\.jpe?g$/i.test(String(name||''));
 function previewRange(buffer,total){
  try{
   const v=new DataView(buffer);if(v.byteLength<12)return null;
   const mark=v.getUint16(0),le=mark===0x4949;if(!le&&mark!==0x4d4d)return null;
   if(v.getUint16(2,le)!==0x55)return null;
   const off=v.getUint32(4,le);if(off<8||off+2>v.byteLength)return null;
   const n=v.getUint16(off,le);if(n>4096||off+2+n*12>v.byteLength)return null;
   for(let i=0;i<n;i++){
    const p=off+2+i*12;if(v.getUint16(p,le)!==0x2e)continue;
    const type=v.getUint16(p+2,le),length=v.getUint32(p+4,le),start=v.getUint32(p+8,le);
    if(![1,7].includes(type)||length<4||length>MAX_PREVIEW||start<8||start+length>total)return null;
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
 async function preview(blob){
  if(!(blob instanceof Blob))return null;
  try{const r=previewRange(await blob.slice(0,HEADER).arrayBuffer(),blob.size);return r?checkedJpeg(blob.slice(r.start,r.start+r.length)):null}catch{return null}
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
 function companion(file){return file?{name:file.name,size:Number(file.size)||0,lastModified:Number(file.lastModified)||0,...(file.id?{driveId:file.id,driveVersion:String(file.version||file.modifiedTime||'')+':'+String(file.size||'')}:{})}:null}
 function attach(photo,raw){photo.rawCompanion=companion(raw);photo.rawFile=raw instanceof Blob?raw:null;return photo}
 function hasRaw(p){return isRaw(p?.name)||!!p?.rawCompanion}
 async function display(blob,name){return isRaw(name)?preview(blob):blob}
 if(typeof module==='object'&&module.exports)module.exports={HEADER,MAX_PREVIEW,isRaw,isJpeg,previewRange,checkedJpeg,preview,pairEntries,companion,attach,hasRaw,display};
 else {
  async function original(p){
   if(!p||!hasRaw(p)||!allPhotos.includes(p))throw Error('RAW-Datei fehlt');
   const epoch=selectionEpoch,primary=isRaw(p.name),name=primary?p.name:p.rawCompanion.name;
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
  root.BildraumRaw={HEADER,MAX_PREVIEW,isRaw,isJpeg,previewRange,checkedJpeg,preview,pairEntries,companion,attach,hasRaw,display,original};
 }
})(typeof window==='undefined'?globalThis:window);
