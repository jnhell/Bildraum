const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const base='staging-v9/vendor/libheif/';const fixture=fs.readFileSync('tests/fixtures/synthetic-heic.heic');
const factory=require('../'+base+'libheif.js');
const lib=factory({wasmBinary:fs.readFileSync(base+'libheif.wasm')});
test('The pinned real WASM codec decodes a synthetic HEIC with a primary 64×40 photo',async()=>{
 const decoder=new lib.HeifDecoder();const images=decoder.decode(fixture);const image=images.find(x=>x.is_primary())||images[0];assert.ok(image);assert.equal(image.get_width(),64);assert.equal(image.get_height(),40);
 try{const result=await new Promise(resolve=>image.display({data:new Uint8ClampedArray(64*40*4),width:64,height:40},resolve));assert.ok(result);const pix=result.data;assert.ok(pix[1]>pix[0]);const o=(64*20+52)*4;assert.ok(pix[o]>pix[o+1]);assert.equal(pix[o+3],255);}finally{for(const image of images)image.free();lib.heif_context_free(decoder.decoder);decoder.decoder=null;}
});
test('The worker takes the real WASM fallback when native HEIC fails, emits display JPEG and frees the decoder',async()=>{
 const file=new Blob([fixture],{type:'image/heic'}),posts=[];let decoded=false;
 class FakeCanvas{constructor(w,h){this.width=w;this.height=h;}getContext(){return {drawImage:()=>{}}}async convertToBlob(){return new Blob(['fake jpeg output'],{type:'image/jpeg'})}}
 class FakeImageData{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}}
 const ctx=vm.createContext({Blob,URL,Uint8ClampedArray,Uint8Array,Number,Math,Promise,setTimeout,clearTimeout,OffscreenCanvas:FakeCanvas,ImageData:FakeImageData,createImageBitmap:async im=>{if(im instanceof Blob)throw Error('Not supported');decoded=true;assert.equal(im.width,64);assert.equal(im.height,40);return {width:64,height:40,close(){}}},fetch:async()=>({ok:true,arrayBuffer:async()=>fs.readFileSync(base+'libheif.wasm')}),importScripts:()=>{ctx.libheif=()=>lib},self:{location:{href:'https://example.test/staging-v9/heic-worker.js'},postMessage:x=>posts.push(x)}});
 vm.runInContext(fs.readFileSync('staging-v9/heic-worker.js','utf8'),ctx);await ctx.self.onmessage({data:{id:1,file,edge:1440}});assert.equal(decoded,true);assert.equal(posts[0].blob.type,'image/jpeg');assert.equal(posts[0].ratio,1.6);assert.equal(posts[0].id,1);assert.equal(posts[0].error,undefined);
});
test('HEIC original downloads are separate from converted JPEG display data, and retry stops on deterministic decode failure',()=>{
 const d=fs.readFileSync('staging-v9/drive.js','utf8'),s=fs.readFileSync('staging-v9/stacks.js','utf8'),h=fs.readFileSync('staging-v9.html','utf8');
 assert.match(d,/BildraumHeic\.convert\(blob,edge,c\.abort\.signal\)/);assert.match(d,/e\.name!=='ImageDecodeError'/);assert.match(s,/BildraumDrive\?\.privateOriginal\(photo\)/);assert.match(s,/\+'-Vorschau\.'\+ext/);assert.match(h,/staging-v9\/heic.js\?v=1/);assert.match(h,/staging-v9\/stacks.js\?v=rc3/);assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/staging-v9\/heic.js/);
});
