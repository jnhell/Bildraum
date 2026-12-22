const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {decode,read,histogram,orientedPoint}=require('../photo-metadata.js');
function sample(le=true,orientation=1,manual=false){
 const b=new ArrayBuffer(512),v=new DataView(b);const u16=(p,x)=>v.setUint16(p,x,le),u32=(p,x)=>v.setUint32(p,x,le);
 v.setUint16(0,le?0x4949:0x4d4d);u16(2,42);u32(4,8);
 function field(p,tag,type,count,value){u16(p,tag);u16(p+2,type);u32(p+4,count);if(type===3&&count===1)u16(p+8,value);else u32(p+8,value);}
 const ascii=(p,s)=>new Uint8Array(b,p,s.length).set(Buffer.from(s,'ascii'));
 const rat=(p,a,d)=>{u32(p,a);u32(p+4,d)};
 u16(8,3);field(10,0x0112,3,1,orientation);field(22,0x010f,2,10,60);field(34,0x8769,4,1,100);ascii(60,'Panasonic\0');
 u16(100,6);field(102,0x829d,5,1,200);field(114,0x829a,5,1,208);field(126,0x8827,3,1,400);
 field(138,0x920a,5,1,216);field(150,0xa403,3,1,0);field(162,0x927c,7,160,300);
 rat(200,28,10);rat(208,1,500);rat(216,35,1);
 ascii(300,'Panasonic\0\0\0');u16(312,5);field(314,0x0007,3,1,manual?2:6);field(326,0x0003,3,1,13);field(338,0x0044,3,1,5500);
 field(350,0x004d,5,2,400);field(362,0x000f,1,2,0);v.setUint8(370,16);v.setUint8(371,0);
 rat(400,64,256);rat(408,192,256);
 return b;
}
test('reads standard exposure details and Panasonic MakerNote focus, temperature and AF mode in both byte orders',()=>{
 for(const le of [true,false]){
  const m=decode(sample(le));assert.equal(m.make,'Panasonic');assert.equal(m.aperture,2.8);assert.equal(m.exposure,.002);assert.equal(m.iso,400);assert.equal(m.focal,35);
  assert.deepEqual(m.cameraPoint,{x:.25,y:.75});assert.equal(m.focusMode,'AF-S');assert.equal(m.temperature,5500);assert.equal(m.afArea,'Einzelfeld');
 }
 assert.deepEqual(decode(sample(true,6)).cameraPoint,{x:.25,y:.25});
 assert.equal(decode(sample(true,1,true)).cameraPoint,undefined);
});
test('reads JPEG APP1 EXIF, missing and truncated inputs fail safely',async()=>{
 const raw=new Uint8Array(sample()),bytes=new Uint8Array(raw.length+12);
 bytes.set([255,216,255,225,2,8,69,120,105,102,0,0]);bytes.set(raw,12);
 const data=await read(new Blob([bytes]));assert.equal(data.iso,400);
 assert.deepEqual(decode(new ArrayBuffer(0)),{});
 assert.deepEqual(decode(bytes.slice(0,20).buffer),{});
 assert.equal(decode(sample().slice(0,304)).cameraPoint,undefined);
 assert.equal(orientedPoint({x:2,y:.5}),null);
});
test('RGB/luminance histogram ignores transparent pixels and uses bounded bins',()=>{
 const h=histogram(new Uint8ClampedArray([255,0,0,255,0,0,0,255,255,255,255,0]));
 assert.equal(h.rgb[0][63],1);assert.equal(h.rgb[0][0],1);assert.equal(h.rgb[1][0],2);assert.equal(h.luma.reduce((a,b)=>a+b),2);
});
test('Pro mode uses optional data, local histogram, existing navigation and a bounded Drive header',()=>{
 const html=fs.readFileSync('index.html','utf8'),drive=fs.readFileSync('drive.js','utf8'),pro=fs.readFileSync('pro-mode.js','utf8'),focus=fs.readFileSync('album-focus.js','utf8'),sw=fs.readFileSync('sw.js','utf8');
 assert.match(html,/id="proModeToggle"[^>]*data-ui-icon="aperture"/);assert.match(html,/id="photoProPanel"[^>]*hidden/);
 assert.match(pro,/BildraumHistory\.enter\('photo-pro'/);assert.match(pro,/core\.histogram\(ctx\.getImageData/);
 assert.match(drive,/Range:'bytes=0-524287'},maxBytes:524288/);
 assert.match(focus,/metadata\.validPoint\(data\.cameraPoint\)/);
 assert.match(sw,/'photo-metadata.js','album-focus.js','pro-mode.js'/);
});
test('RW2 header is decoded directly and provider fallbacks preserve only actual capture values',()=>{
 const M=require('../photo-metadata.js'),buf=sample();new DataView(buf).setUint16(2,0x55,true);
 const data=M.decode(buf);assert.equal(data.aperture,2.8);assert.equal(data.exposure,.002);assert.equal(data.iso,400);
 assert.deepEqual(M.driveData({aperture:4,exposureTime:.01,isoSpeed:200,focalLength:25,exposureBias:0,location:{latitude:1},whiteBalance:'auto'}),{aperture:4,exposure:.01,iso:200,focal:25,bias:0,whiteBalance:'Automatisch'});
 assert.deepEqual(M.driveData({aperture:0,isoSpeed:null,exposureTime:NaN}),{});
});
test('original metadata overrides Drive fallback, and failed/empty headers do not poison later retries',async()=>{
 const vm=require('node:vm');let header=null,calls=0;
 const root={BildraumRaw:require('../raw-photo.js'),BildraumDrive:{metadataHeader:async()=>{calls++;return header},rawMetadataPreview:async()=>null}};
 vm.runInNewContext(fs.readFileSync('photo-metadata.js','utf8'),{window:root,Blob,DataView,Uint8Array,ArrayBuffer,WeakMap,Map});
 const api=root.BildraumPhotoMetadata,p={name:'a.jpg',driveId:'x',driveMetadata:{aperture:4,iso:100}};
 assert.equal(api.cached(p).iso,100);
 assert.equal((await api.forPhoto(p,{remote:true})).aperture,4);
 header=new Blob([sample()]);const result=await api.forPhoto(p,{remote:true});
 assert.equal(result.aperture,2.8);assert.equal(result.iso,400);assert.equal(result.exposure,.002);assert.equal(calls,2);
 const raw={name:'a.RW2',driveId:'r'};const b=sample();new DataView(b).setUint16(2,0x55,true);header=new Blob([b]);
 assert.equal((await api.forPhoto(raw,{remote:true})).iso,400);
});

test('collectible capture values use the same German EXIF formatting as Pro mode without fabricating missing fields',()=>{
 const {formatExposureValues:fmt}=require('../photo-metadata.js');
 assert.deepEqual(fmt({aperture:2.8,exposure:1/500,iso:400,focal:35}),{aperture:'ƒ/2,8',exposure:'1/500 s',iso:'400',focal:'35 mm'});
 assert.deepEqual(fmt({aperture:0,exposure:2.5,iso:NaN,focal:-2}),{aperture:'—',exposure:'2,5 s',iso:'—',focal:'—'});
 assert.deepEqual(fmt(null),{aperture:'—',exposure:'—',iso:'—',focal:'—'});
 const pro=fs.readFileSync('pro-mode.js','utf8'),holo=fs.readFileSync('holo-card.js','utf8');
 assert.match(pro,/core\.formatExposureValues\(meta\)/);assert.match(holo,/BildraumPhotoMetadata\?\.formatExposureValues\(data\)/);
});
