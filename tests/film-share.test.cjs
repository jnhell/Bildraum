const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const share=require('../film/share.js');
const api='AIza'+'x'.repeat(35);
const data={recipient:'Jan',title:'Sommer',message:'Erinnerungen',cover:1,events:[{title:'See',description:'Ein Tag',frames:[0,1]}],cta:true};
const images=[new Blob([new Uint8Array([255,216,1,255,217])],{type:'image/jpeg'}),new Blob(['another'],{type:'image/jpeg'})];
test('film payload is authenticated and only selected images and texts are restored',async()=>{
 const {blob,key}=await share.seal(data,images);
 assert.notEqual(await blob.text(),JSON.stringify(data));
 const result=await share.unseal(blob,key);
 assert.deepEqual(result.data,data);assert.equal(result.images.length,2);
 for(let i=0;i<images.length;i++)assert.deepEqual(await result.images[i].arrayBuffer(),await images[i].arrayBuffer());
 const changed=new Uint8Array(await blob.arrayBuffer());changed[20]^=1;
 await assert.rejects(share.unseal(new Blob([changed]),key),/entschlüsselt/);
 const second=await share.seal(data,images);await assert.rejects(share.unseal(blob,second.key),/entschlüsselt/);
 assert.notEqual(key,second.key);
});
test('CTA defaults off, covers and film limits are validated',async()=>{
 const sealed=await share.seal({...data,cta:undefined,cover:-1,events:[]},images);
 const result=await share.unseal(sealed.blob,sealed.key);
 assert.equal(result.data.cta,false);assert.equal(result.data.cover,0);
 await assert.rejects(share.seal({...data,events:[{title:'x',description:'',frames:[3]}]},images));
 await assert.rejects(share.seal(data,Array(37).fill(images[0])));
});
test('link uses fragment only and never includes an OAuth token or original album id',async()=>{
 const {key}=await share.seal(data,images);
 const link=share.link('https://jnhell.github.io/Bildraum/film/preview.html?old=1',{id:'drive_file',secret:key,api,resource:'resource_key'});
 const url=new URL(link);assert.equal(url.search,'');
 assert.deepEqual(share.parse(url.hash),{id:'drive_file',secret:key,api,resource:'resource_key'});
 assert.throws(()=>share.parse('#film=abc&key=wrong&api='+api));
 assert.throws(()=>share.parse(url.hash.replace('drive_file','%2Fetc')));
});
test('recipient download is anonymous and includes resource key if present',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async(url,opts)=>{
   assert.equal(url.origin,'https://www.googleapis.com');assert.equal(url.searchParams.get('alt'),'media');
   assert.equal(opts.credentials,'omit');assert.equal(opts.headers.Authorization,undefined);assert.equal(opts.headers['X-Goog-Drive-Resource-Keys'],'drive_file/resource_key');
   return new Response(new Uint8Array([1,2,3]));
  };
  const b=await share.download({id:'drive_file',api,resource:'resource_key'});assert.equal(b.size,3);
  globalThis.fetch=async()=>new Response('',{status:404});
  await assert.rejects(share.download({id:'drive_file',api}),/nicht verfügbar/);
 }finally{globalThis.fetch=original}
});
test('sender only changes created film files; receiver has separate settings and CTA',()=>{
 const drive=fs.readFileSync('drive.js','utf8'),sender=fs.readFileSync('film/film.js','utf8'),receiver=fs.readFileSync('film/preview.js','utf8'),html=fs.readFileSync('film/preview.html','utf8');
 assert.match(drive,/filmScope='https:\/\/www.googleapis.com\/auth\/drive.file'/);
 assert.match(drive,/appProperties:\{bildraumFilm:filmMarker\}/);
 assert.match(drive,/allowFileDiscovery:false/);
 assert.match(drive,/await checkFilmFile\(file\);/);
 assert.match(sender,/cta.checked=draft.cta===true/);
 assert.match(sender,/unseal\(await BildraumFilmShare.download/);
 assert.match(receiver,/gloss=true,tiltEnabled=holoCore.choice\(\)===true/);
 assert.match(receiver,/\.invite'\).hidden=film.cta!==true/);
 for(const id of ['motion','gloss','reflect'])assert.ok(!html.includes('id="'+id+'"'));
 assert.match(html,/id="reflection" type="checkbox" checked/);
 assert.match(html,/id="tiltEnabled" type="checkbox" checked/);
});

test('capture data is opt-in to the encrypted film format and sensitive fields are never exported',async()=>{
 const source={iso:200,aperture:2.8,exposure:1/250,focal:35,make:'Lumix',model:'G9',lens:'35 mm',gps:'private',serial:'secret',date:'2020',filename:'private.jpg'};
 const expected={iso:200,aperture:2.8,exposure:1/250,focal:35,make:'Lumix',model:'G9',lens:'35 mm'};
 const sealed=await share.seal({...data,capture:[source,null]},images);
 const result=await share.unseal(sealed.blob,sealed.key);
 assert.deepEqual(result.data.capture,[expected,null]);
 await assert.rejects(share.seal({...data,capture:[source]},images));
});
