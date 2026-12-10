'use strict';
// Times are kept in the camera's wall time so the recorded day and hour stay stable.
function normalizeCapture(value){
 if(typeof value!=='string')return '';
 const parts=value.trim().match(/^(\d{4})[:-](\d{2})[:-](\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:[.Z+\- ].*)?$/);
 if(!parts)return '';
 const [,year,month,day,hour,minute,seconds='00']=parts;
 const stamp=year+'-'+month+'-'+day+'T'+hour+':'+minute+':'+seconds;
 const utc=new Date(stamp+'Z');
 return Number.isFinite(+utc)&&utc.toISOString().slice(0,19)===stamp?stamp:'';
}
function captureFromExif(view,start,end){
 try{
  if(start+8>end)return '';
  const byteOrder=view.getUint16(start),little=byteOrder===0x4949;
  if((!little&&byteOrder!==0x4d4d)||view.getUint16(start+2,little)!==42)return '';
  const u16=offset=>view.getUint16(offset,little),u32=offset=>view.getUint32(offset,little);
  const fields=(offset,tags)=>{
   const result=new Map();
   if(offset<start||offset+2>end)return result;
   const length=u16(offset);
   for(let p=offset+2,i=0;i<length&&p+12<=end;i++,p+=12){
    const tag=u16(p);
    if(tags.includes(tag))result.set(tag,p);
   }
   return result;
  };
  const main=fields(start+u32(start+4),[0x8769]);
  const pointer=main.get(0x8769);
  if(pointer===undefined)return '';
  const exif=fields(start+u32(pointer+8),[0x9003]);
  const entry=exif.get(0x9003);
  if(entry===undefined||u16(entry+2)!==2)return '';
  const count=u32(entry+4),offset=start+u32(entry+8);
  if(count<16||count>64||offset<start||offset+count>end)return '';
  return normalizeCapture(new TextDecoder().decode(new Uint8Array(view.buffer,offset,count)).replace(/\0.*$/,''));
 }catch{}
 return '';
}
async function captureFromChunks(blob,initial,webp){
 const first=webp?12:8,overhead=webp?8:12;
 const ascii=(view,start)=>String.fromCharCode(view.getUint8(start),view.getUint8(start+1),view.getUint8(start+2),view.getUint8(start+3));
 for(let position=first,chunks=0;position+overhead<=blob.size&&chunks<512;chunks++){
  const inBuffer=position+8<=initial.byteLength;
  const header=inBuffer?initial:new DataView(await blob.slice(position,position+8).arrayBuffer());
  const offset=inBuffer?position:0;
  if(header.byteLength<offset+8)break;
  const size=header.getUint32(offset+(webp?4:0),webp),name=ascii(header,offset+(webp?0:4)),start=position+8;
  if(position+size+overhead>blob.size)break;
  if(name===(webp?'EXIF':'eXIf')){
   if(size<8||size>512*1024)return '';
   const data=new DataView(await blob.slice(start,start+size).arrayBuffer());
   const signature=data.byteLength>=6?String.fromCharCode(...new Uint8Array(data.buffer,0,6)):'';
   return captureFromExif(data,signature==='Exif\0\0'?6:0,data.byteLength);
  }
  position+=size+overhead+(webp?size%2:0);
 }
 return '';
}
async function readCapture(blob){
 try{
  const v=new DataView(await blob.slice(0,512*1024).arrayBuffer()),length=v.byteLength;
  if(length<12)return '';
  const text=(offset,count)=>String.fromCharCode(...new Uint8Array(v.buffer,offset,count));
  if(v.getUint16(0)===0xffd8){
   for(let p=2;p+4<=length;){
    if(v.getUint8(p++)!==0xff)break;
    while(p<length&&v.getUint8(p)===0xff)p++;
    if(p+3>length)break;
    const marker=v.getUint8(p++),size=v.getUint16(p);
    if(marker===0xda||size<2||p+size>length)break;
    if(marker===0xe1&&size>=8&&text(p+2,6)==='Exif\0\0'){
     const date=captureFromExif(v,p+8,p+size);
     if(date)return date;
    }
    p+=size;
   }
  }else if(text(0,4)==='RIFF'&&text(8,4)==='WEBP'){
   return await captureFromChunks(blob,v,true);
  }else if(v.getUint32(0)===0x89504e47){
   return await captureFromChunks(blob,v,false);
  }else return captureFromExif(v,0,length);
 }catch{}
 return '';
}
