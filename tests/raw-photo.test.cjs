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
 assert.match(html,/accept="image\/\*,\.rw2"/);assert.match(html,/BildraumRaw\.pairEntries\(valid\)/);assert.match(html,/BildraumRaw\.pairEntries\(\[\.\.\.jpegFiles,\.\.\.rawPending\]\)/);
 assert.match(loader,/const jpeg=await BildraumRaw\.preview\(file\)/);
 assert.match(drive,/requirePartial:true/);assert.match(drive,/async function rawOriginal\(p\)/);
 assert.match(stack,/RAW-Original herunterladen/);assert.match(priv,/await write\(dir,i\+'\.raw',raw\)/);assert.match(sw,/'raw-photo.js'/);
});
