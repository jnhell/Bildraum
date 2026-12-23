'use strict';
// Isolated single-thread decoder. HEIC bytes never leave this worker/device.
const maxPixels=50_000_000,maxBytes=48*1024*1024;
let codecPromise;
function codec(){
 if(!codecPromise)codecPromise=(async()=>{
  const base=new URL('./staging-v9/vendor/libheif/',self.location.href);
  importScripts(new URL('libheif.js',base).href);
  const response=await fetch(new URL('libheif.wasm',base),{credentials:'same-origin'});
  if(!response.ok)throw Error('HEIC-Decoder konnte nicht geladen werden');
  return await libheif({wasmBinary:await response.arrayBuffer()});
 })().catch(e=>{codecPromise=null;throw e});
 return codecPromise;
}
function dimensions(w,h,edge){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>maxPixels)throw Error('HEIC-Bild ist zu groß');
 const ratio=w/h,scale=Math.min(1,edge/Math.max(w,h));
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale)),ratio};
}
async function jpeg(bitmap,edge){
 const {width,height,ratio}=dimensions(bitmap.width,bitmap.height,edge),canvas=new OffscreenCanvas(width,height);
 try{const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('HEIC-Canvas fehlt');ctx.drawImage(bitmap,0,0,width,height);const blob=await canvas.convertToBlob({type:'image/jpeg',quality:edge<=480?.82:.87});if(!blob?.size||blob.type!=='image/jpeg')throw Error('HEIC-Vorschau konnte nicht gespeichert werden');return {blob,ratio};}
 finally{canvas.width=canvas.height=1;}
}
async function convert(file,edge){
 if(!(file instanceof Blob)||!file.size||file.size>maxBytes)throw Error('HEIC-Datei zu groß oder leer');
 // Safari may already understand HEIC. Avoid loading WASM in that case.
 let native;try{native=await createImageBitmap(file)}catch{}
 if(native){try{return await jpeg(native,edge)}finally{native.close()}}
 const lib=await codec(),decoder=new lib.HeifDecoder();let images=[],bitmap;
 try{
  images=decoder.decode(new Uint8Array(await file.arrayBuffer()));
  const image=images.find(im=>im.is_primary())||images[0];if(!image)throw Error('HEIC-Datei nicht lesbar');
  const w=image.get_width(),h=image.get_height(),size=dimensions(w,h,edge);
  const pixels=new Uint8ClampedArray(w*h*4);
  const result=await new Promise((resolve,reject)=>image.display({data:pixels,width:w,height:h},v=>v?resolve(v):reject(Error('HEIC-Pixel nicht lesbar'))));
  // Resize while creating the bitmap, rather than allocating a second full-size canvas.
  bitmap=await createImageBitmap(new ImageData(result.data,w,h),{resizeWidth:size.width,resizeHeight:size.height,resizeQuality:'high'});
  return await jpeg(bitmap,edge);
 }finally{
  bitmap?.close();for(const image of images)try{image.free()}catch{}
  if(decoder.decoder){try{lib.heif_context_free(decoder.decoder)}catch{}decoder.decoder=null;}
 }
}
self.onmessage=async({data})=>{const {id,file,edge}=data;try{const result=await convert(file,Math.max(480,Math.min(4096,Number(edge)||1440)));self.postMessage({id,...result});}catch(e){self.postMessage({id,error:typeof e?.message==='string'?e.message.slice(0,120):'HEIC-Verarbeitung fehlgeschlagen'});}};
