'use strict';
// Bounded, read-only EXIF decoder. Unknown and malformed fields are simply absent.
(function(root){
 const LIMIT=512*1024, sizes={1:1,2:1,3:2,4:4,5:8,7:1,9:4,10:8};
 const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
 function orientedPoint(p,o=1){
  if(!validPoint(p))return null;
  const {x,y}=p;
  return [{x,y},{x,y},{x:1-x,y},{x:1-x,y:1-y},{x,y:1-y},{x:y,y:x},{x:1-y,y:x},{x:1-y,y:1-x},{x:y,y:1-x}][o]||{x,y};
 }
 function decode(input){
  try{
   const v=input instanceof DataView?input:new DataView(input),n=v.byteLength;
   const ascii=(p,c)=>String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+p,c));
   function tiff(start,end){
    if(start+8>end)return {};
    const order=v.getUint16(start),le=order===0x4949;
    const magic=v.getUint16(start+2,le),raw=magic===0x55&&start===0;
    if((!le&&order!==0x4d4d)||magic!==42&&!raw)return {};
    const u16=p=>v.getUint16(p,le),u32=p=>v.getUint32(p,le);
    function entries(pos){
     const result=new Map();if(pos<start||pos+2>end)return result;
     const count=Math.min(u16(pos),512);
     for(let i=0,p=pos+2;i<count&&p+12<=end;i++,p+=12){
      const tag=u16(p),type=u16(p+2),num=u32(p+4),size=sizes[type]*num;
      if(!size||size>LIMIT)continue;
      const at=size<=4?p+8:start+u32(p+8);
      if(at<start||at+size>end)continue;
      result.set(tag,{type,num,at,size});
     }
     return result;
    }
    function value(e){
     if(!e)return undefined;
     const {at,type,num}=e;
     if(type===2)return ascii(at,Math.min(num,128)).split('\0')[0].trim();
     if(num>32)return undefined;
     const out=[];for(let i=0;i<num;i++){
      const p=at+i*sizes[type];let val;
      if(type===1||type===7)val=v.getUint8(p);
      else if(type===3)val=u16(p);else if(type===4)val=u32(p);else if(type===9)val=v.getInt32(p,le);
      else if(type===5||type===10){const read=type===5?u32:q=>v.getInt32(q,le),d=read(p+4);val=d?read(p)/d:undefined}
      out.push(val);
     }
     return num===1?out[0]:out;
    }
    const main=entries(start+u32(start+4)),get=(m,k)=>value(m.get(k));
    const exOffset=get(main,0x8769),ex=exOffset?entries(start+exOffset):new Map(),orientation=get(main,0x0112)||1;
    const out={orientation,make:get(main,0x010f),model:get(main,0x0110),aperture:get(ex,0x829d),exposure:get(ex,0x829a),iso:get(ex,0x8827)||get(ex,0x8833)||(raw?(get(main,0x37)||get(main,0x17)):undefined),focal:get(ex,0x920a),bias:get(ex,0x9204),distance:get(ex,0x9206),date:get(ex,0x9003),width:get(ex,0xa002)||get(main,0x0100),height:get(ex,0xa003)||get(main,0x0101),lens:get(ex,0xa434),whiteBalance:get(ex,0xa403)===0?'Automatisch':get(ex,0xa403)===1?'Manuell':undefined};
    const maker=ex.get(0x927c);
    if(maker&&maker.size>=14&&ascii(maker.at,12)==='Panasonic\0\0\0'){
     const mn=entries(maker.at+12),mode=get(mn,0x0007),af=get(mn,0x000f),wb=get(mn,0x0003),temp=get(mn,0x0044);
     const xy=get(mn,0x004d);
     if(mode!==2&&Array.isArray(xy)&&xy.length===2&&validPoint({x:xy[0],y:xy[1]}))out.cameraPoint=orientedPoint({x:xy[0],y:xy[1]},orientation);
     out.focusMode=({1:'AF',2:'Manuell',4:'AF (Fokustaste)',5:'AF kontinuierlich',6:'AF-S',7:'AF-C',8:'AF-F'})[mode];
     if(Array.isArray(af))out.afArea=({'0,1':'9-Feld','0,16':'3-Feld','1,0':'Spot','1,1':'5-Feld','16,0':'Einzelfeld','16,16':'Einzelfeld (schnell)','0,23':'23-Feld','0,49':'49-Feld','32,16':'Zone','128,0':'Punktfokus','32,0':'Tracking','64,0':'Gesichtserkennung'})[af.join(',')];
     out.whiteBalance=({1:'Automatisch',2:'Tageslicht',3:'Bewölkt',4:'Halogen',5:'Manuell',8:'Blitz',10:'Schwarzweiß',11:'Manuell',12:'Schattig',13:'Farbtemperatur',14:'Manuell',15:'Manuell',19:'Automatisch (kühl)'})[wb]||out.whiteBalance;
     if(Number.isFinite(temp)&&temp>=1500&&temp<=20000)out.temperature=temp;
    }
    if(!out.cameraPoint){
     const loc=get(ex,0x9214)||get(ex,0xa214);
     if(Array.isArray(loc)&&out.width>0&&out.height>0){
      const p={x:loc[0]/out.width,y:loc[1]/out.height};
      if(validPoint(p))out.subjectPoint=orientedPoint(p,orientation);
     }
    }
    for(const k of ['aperture','exposure','iso','focal','width','height','distance'])if(!Number.isFinite(out[k])||out[k]<=0)delete out[k];
    if(!Number.isFinite(out.bias))delete out.bias;
    for(const k of ['make','model','date','lens'])if(typeof out[k]!=='string')delete out[k];
    return Object.fromEntries(Object.entries(out).filter(([,v])=>v!==undefined&&v!==''));
   }
   if(n<8)return {};
   if(v.getUint16(0)===0xffd8){
    for(let p=2;p+4<=n;){
     if(v.getUint8(p++)!==255)break;while(p<n&&v.getUint8(p)===255)p++;
     if(p+3>n)break;const m=v.getUint8(p++),len=v.getUint16(p);
     if(m===0xda||m===0xd9||len<2||p+len>n)break;
     if(m===0xe1&&len>=8&&ascii(p+2,6)==='Exif\0\0')return tiff(p+8,p+len);
     p+=len;
    }
   }else if(ascii(0,4)==='RIFF'&&n>=12&&ascii(8,4)==='WEBP'){
    for(let p=12;p+8<=n;){const len=v.getUint32(p+4,true);if(p+8+len>n)break;if(ascii(p,4)==='EXIF'){const a=p+8;return tiff(a+(len>=6&&ascii(a,6)==='Exif\0\0'?6:0),a+len)}p+=8+len+len%2}
   }else if(v.getUint32(0)===0x89504e47){
    for(let p=8;p+12<=n;){const len=v.getUint32(p);if(p+12+len>n)break;if(ascii(p+4,4)==='eXIf')return tiff(p+8,p+8+len);p+=12+len}
   }else return tiff(0,n);
  }catch{}
  return {};
 }
 async function read(blob){try{return decode(await blob.slice(0,LIMIT).arrayBuffer())}catch{return {}}}
 function histogram(data){
  const rgb=Array.from({length:3},()=>Array(64).fill(0)),luma=Array(64).fill(0);
  for(let i=0;i+3<data.length;i+=4){if(data[i+3]<128)continue;for(let c=0;c<3;c++)rgb[c][data[i+c]>>2]++;luma[Math.min(63,Math.floor((.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/4))]++}
  return {rgb,luma};
 }
 function driveData(m={}){
  m=m||{};const out={};
  for(const [key,field] of Object.entries({aperture:'aperture',exposure:'exposureTime',iso:'isoSpeed',focal:'focalLength',width:'width',height:'height',distance:'subjectDistance',bias:'exposureBias'})){
   const v=m[field];if(typeof v==='number'&&Number.isFinite(v)&&(key==='bias'||v>0))out[key]=v;
  }
  for(const [key,field] of Object.entries({make:'cameraMake',model:'cameraModel',date:'time',lens:'lens'}))if(typeof m[field]==='string'&&m[field].trim())out[key]=m[field].slice(0,128);
  if(typeof m.whiteBalance==='string'&&m.whiteBalance.trim())out.whiteBalance=/^auto(matic)?$/i.test(m.whiteBalance)?'Automatisch':/^manual$/i.test(m.whiteBalance)?'Manuell':m.whiteBalance.slice(0,64);
  return out;
 }
 const hasExposure=d=>['aperture','exposure','iso','focal'].every(k=>Number.isFinite(d?.[k])&&d[k]>0);
 // Shared photography labels for the Pro panel and collectible cards.
 function formatExposureValues(data={}){
  const valid=n=>Number.isFinite(n)&&n>0,fmt=n=>n.toLocaleString('de-DE',{maximumFractionDigits:2});
  const {aperture,exposure,iso,focal}=data||{};
  return {aperture:valid(aperture)?'ƒ/'+fmt(aperture):'—',exposure:valid(exposure)?(exposure<1?'1/'+fmt(1/exposure):fmt(exposure))+' s':'—',iso:valid(iso)?fmt(iso):'—',focal:valid(focal)?fmt(focal)+' mm':'—'};
 }
 if(typeof module==='object'&&module.exports){module.exports={decode,read,histogram,orientedPoint,validPoint,driveData,hasExposure,formatExposureValues,LIMIT};return}
 const cache=new WeakMap(),pending=new WeakMap();
 function cached(photo){if(!photo)return null;const record=cache.get(photo);const data={...photo.driveMetadata,...record?.data};return Object.keys(data).length?data:null;}
 async function remember(photo,blob){
  if(!photo||!(blob instanceof Blob))return {};
  const data=await read(blob),previous=cache.get(photo);
  const merged={...previous?.data,...data};
  // Empty previews do not prevent an explicit original-header read later.
  cache.set(photo,{data:merged,complete:hasExposure(merged)});
  return cached(photo)||{};
 }
 async function forPhoto(photo,{remote=false,signal}={}){
  if(!photo)return {};
  const old=cache.get(photo);if(old&&(!remote||old.complete))return cached(photo)||{};
  if(pending.has(photo)){await pending.get(photo).catch(()=>{});if(!remote||cache.get(photo)?.complete||signal?.aborted)return cached(photo)||{};}
  const job=(async()=>{
   let blob=photo.file instanceof Blob?photo.file:null;
   const raw=root.BildraumRaw?.isRaw(photo.name);
   if(!blob&&remote){try{blob=await root.BildraumPrivate?.get(currentFolderId,photo)}catch{}}
   if(!blob&&remote&&!photo.driveId){try{await resolveOriginal(photo);blob=photo.file}catch{}}
   let data={...cache.get(photo)?.data};
   if(blob instanceof Blob){
    data={...data,...await read(blob)};
    if(raw){const jpeg=await root.BildraumRaw.preview(blob);if(jpeg)data={...data,...await read(jpeg)};}
   }else if(remote&&photo.driveId&&!signal?.aborted){
    // Always read the original header for RW2, not just the rendered JPEG.
    try{const head=await root.BildraumDrive?.metadataHeader(photo,signal);if(head)data={...data,...await read(head)};}catch{}
    if(raw&&!signal?.aborted&&!hasExposure(data)){
     try{const jpg=await root.BildraumDrive?.rawMetadataPreview(photo,signal);if(jpg)data={...data,...await read(jpg)};}catch{}
    }
   }
   if(signal?.aborted)return cached(photo)||{};
   data={...cache.get(photo)?.data,...data};
   cache.set(photo,{data,complete:hasExposure(data)});
   return cached(photo)||{};
  })();
  pending.set(photo,job);try{return await job}finally{if(pending.get(photo)===job)pending.delete(photo)}
 }
 root.BildraumPhotoMetadata={decode,read,histogram,orientedPoint,validPoint,driveData,hasExposure,formatExposureValues,forPhoto,cached,remember};
})(typeof window==='undefined'?globalThis:window);
