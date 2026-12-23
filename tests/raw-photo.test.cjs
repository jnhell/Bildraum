const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const R=require('../raw-photo.js');
const jpeg=Uint8Array.from([255,216,255,224,0,4,0,0,255,217]);
function rw2(le=true,length=jpeg.length,offset=64){
 const b=new ArrayBuffer(128),v=new DataView(b);v.setUint16(0,le?0x4949:0x4d4d);v.setUint16(2,0x55,le);v.setUint32(4,20,le);v.setUint16(20,1,le);v.setUint16(22,0x2e,le);v.setUint16(24,7,le);v.setUint32(26,length,le);v.setUint32(30,offset,le);
 if(offset+ jpeg.length<=b.byteLength)new Uint8Array(b).set(jpeg,offset);return b;
}
test('RW2 reads the embedded JPEG by validated byte range without modifying the source',async()=>{
 for(const le of [true,false]){
  const buf=rw2(le),raw=new Blob([buf]);assert.deepEqual(R.previewRange(buf,buf.byteLength),{start:64,length:jpeg.length});
  const preview=await R.preview(raw);assert.equal(preview.type,'image/jpeg');assert.deepEqual(new Uint8Array(await preview.arrayBuffer()),jpeg);
  assert.deepEqual(new Uint8Array(await raw.arrayBuffer()),new Uint8Array(buf));
 }
});
test('RW2 rejects unsupported, malformed, oversized and truncated pointers',async()=>{
 for(const b of [new ArrayBuffer(128),rw2(true,1000),rw2(true,R.MAX_PREVIEW+1),rw2(true,10,0),rw2(true,10,400)]){
  assert.equal(await R.preview(new Blob([b])),null);
 }
 const b=rw2();new Uint8Array(b)[64]=0;assert.equal(await R.preview(new Blob([b])),null);
});
test('RAW + JPEG uses the JPEG identity; separate folders and ambiguous stems stay separate',()=>{
 const raw=new File(['r'],'P100.RW2'),jpg=new File(['j'],'P100.jpg'),other=new File(['r'],'P101.RW2');
 const pairs=R.pairEntries([raw,jpg,other]);assert.deepEqual(pairs,[{primary:jpg,raw},{primary:other,raw:null}]);
 const p=R.attach({name:jpg.name,key:'jpeg-key'},raw);assert.equal(p.key,'jpeg-key');assert.equal(p.rawFile,raw);assert.equal(p.rawCompanion.name,raw.name);
 assert.equal(R.pairEntries([{name:'P.RW2',webkitRelativePath:'A/P.RW2'},{name:'P.jpg',webkitRelativePath:'B/P.jpg'}]).length,2);
 assert.equal(R.pairEntries([{name:'P.RW2'},{name:'P.jpg'},{name:'P.jpeg'}]).length,3);
});
test('RAW support is wired into import, caching, original download, display and metadata',()=>{
 const html=fs.readFileSync('index.html','utf8'),drive=fs.readFileSync('drive.js','utf8'),loader=fs.readFileSync('image-loader.js','utf8'),stack=fs.readFileSync('stacks.js','utf8'),priv=fs.readFileSync('private-album.js','utf8'),sw=fs.readFileSync('sw.js','utf8');
 assert.match(html,/accept="image\/\*,\.rw2"/);assert.match(html,/BildraumRaw\.expandPairs\(valid\)/);assert.match(html,/BildraumRaw\.pairEntries\(\[\.\.\.jpegFiles,\.\.\.rawPending\]\)/);
 assert.match(loader,/await BildraumRaw\.preview\(file\)/);
 assert.match(drive,/requirePartial:true/);assert.match(drive,/async function rawOriginal\(p\)/);
 assert.match(stack,/RAW-Original herunterladen/);assert.match(priv,/await write\(dir,i\+'\.raw',raw\)/);assert.match(sw,/'raw-photo.js'/);
});
test('Drive RAW reads the embedded JPEG instead of Google thumbnail, and falls back to original if Range fails',async()=>{
 const vm=require('node:vm'),source=fs.readFileSync('drive.js','utf8');
 const offset=R.HEADER+20,bytes=new Uint8Array(offset+jpeg.length),header=rw2(true,jpeg.length,offset);
 bytes.set(new Uint8Array(header));bytes.set(jpeg,offset);
 const p={name:'P1.RW2',driveId:'raw-id',driveSize:String(bytes.length),thumbnailLink:'https://lh3.googleusercontent.com/bad'},c={abort:new AbortController()};
 const ranges=[];let full=0,partialFails=false;
 const context=vm.createContext({Blob,AbortController,setTimeout,clearTimeout,slowConnection:()=>false,note:()=>{},window:{},BildraumRaw:R,BildraumPhotoMetadata:{remember:async()=>{}},online:()=>true,belongs:()=>true,validId:()=>true,allPhotos:[p],thumbCorsFailed:false,
   request:async(path,params,signal,asBlob,options)=>{const [start,end]=options.headers.Range.match(/\d+/g).map(Number);ranges.push([start,end]);if(partialFails&&start>0)throw Error('Range rejected');return new Blob([bytes.slice(start,end+1)]);},
   media:async()=>{full++;return new Blob([bytes]);},fetch:()=>{throw Error('Google RAW thumbnail must never be fetched');}});
 vm.runInContext(source.slice(source.indexOf('async function rawPreview('),source.indexOf('async function rawOriginal('))+'\n'+source.slice(source.indexOf('async function remoteThumb('),source.indexOf('async function makeThumb(')),context);
 assert.equal(await context.remoteThumb(c,p),null);
 const first=await context.displayMedia(c,p);assert.equal(first.type,'image/jpeg');assert.deepEqual(new Uint8Array(await first.arrayBuffer()),jpeg);
 assert.deepEqual(ranges,[[0,R.HEADER-1],[offset,offset+jpeg.length-1]]);assert.equal(full,0);
 partialFails=true;assert.equal((await context.displayMedia(c,p)).size,jpeg.length);assert.equal(full,1);
});
test('RAW cache migration invalidates only unverified RAW thumbnails',()=>{
 const vm=require('node:vm'),src=fs.readFileSync('drive.js','utf8'),revoked=[];
 const ctx=vm.createContext({BildraumRaw:R,placeholder:'placeholder',URL:{revokeObjectURL:x=>revoked.push(x)},dropFullURL:p=>{p.fullUrl=null;p.screenUrl=null;}});
 vm.runInContext(src.slice(src.indexOf('function rawThumbCurrent('),src.indexOf('function asPhoto(')),ctx);
 const old={name:'P.RW2',thumb:new Blob(['black']),url:'blob:old',fullUrl:'blob:full',screenUrl:'blob:screen'};
 assert.equal(ctx.invalidateRawThumb(old).thumb,null);assert.equal(old.url,'placeholder');assert.equal(old.fullUrl,null);
 const valid={name:'P.RW2',rawPreviewVersion:R.PREVIEW_VERSION,thumb:new Blob(['image']),url:'blob:valid'};
 const jpg={name:'P.jpg',thumb:new Blob(['image']),url:'blob:jpeg'};
 assert.ok(ctx.invalidateRawThumb(valid).thumb);assert.ok(ctx.invalidateRawThumb(jpg).thumb);assert.deepEqual(revoked,['blob:old']);
 assert.match(src,/row\.rawPreviewVersion!==BildraumRaw\.PREVIEW_VERSION\)thumb=null/);
});

test('RAW/JPEG become real auto stack members while keeping original identities and respecting existing manual stacks',()=>{
 const raw=new File(['r'],'P100.RW2',{lastModified:1}),jpg=new File(['j'],'P100.jpg',{lastModified:2});
 const rows=R.expandPairs([raw,jpg]);assert.equal(rows.length,2);
 const key=f=>JSON.stringify([f.name,f.size,f.lastModified]);
 const photos=rows.map(({primary,raw})=>R.attach({name:primary.name,key:key(primary)},raw));
 const auto=R.autoStacks(photos);assert.equal(auto.length,1);assert.equal(auto[0].cover,key(jpg));assert.deepEqual(auto[0].keys,[key(jpg),key(raw)]);
 assert.equal(R.autoStacks(photos,[{keys:[key(jpg),'other']}]).length,0);
});
test('marks paired RAW for lazy display without changing file identity or standalone RAW',()=>{
 const raw={name:'P1.RW2',driveId:'raw',key:'r'},jpg={name:'P1.JPG',driveId:'jpg',key:'j',rawCompanion:{name:'P1.RW2',driveId:'raw'}},single={name:'P2.RW2',driveId:'solo',key:'s'};
 R.linkPairs([raw,jpg,single]);assert.equal(raw.rawPair,jpg);assert.equal(single.rawPair,undefined);assert.equal(raw.key,'r');R.linkPairs([raw,single]);assert.equal(raw.rawPair,undefined);
});
test('automatic drive fill excludes RAW; explicit cache preparation can fill a standalone RAW',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),source=fs.readFileSync('drive.js','utf8'),ctx=vm.createContext({BildraumRaw:R});
 vm.runInContext(source.slice(source.indexOf('function backgroundPreview('),source.indexOf('function markRawFailure(')),ctx);
 assert.equal(ctx.backgroundPreview({name:'a.RW2'},{}),false);assert.equal(ctx.backgroundPreview({name:'a.RW2'},{manualFill:true}),true);assert.equal(ctx.backgroundPreview({name:'a.RW2',rawPair:{}},{manualFill:true}),false);assert.equal(ctx.backgroundPreview({name:'a.JPG'},{}),true);
});
