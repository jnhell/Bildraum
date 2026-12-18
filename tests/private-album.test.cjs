const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const code=fs.readFileSync('private-album.js','utf8');
function fixture(){
 let fault=false;
 function missing(){return Object.assign(Error('Missing'),{name:'NotFoundError'});}
 class Dir{
  kind='directory'; map=new Map();
  async getDirectoryHandle(name,{create=false}={}){
   if(!this.map.has(name)){if(!create)throw missing();this.map.set(name,new Dir());}
   const value=this.map.get(name);if(value.kind!=='directory')throw Error('wrong kind');return value;
  }
  async getFileHandle(name,{create=false}={}){
   if(!this.map.has(name)){if(!create)throw missing();this.map.set(name,{kind:'file',blob:new Blob()});}
   const file=this.map.get(name);
   return {getFile:async()=>file.blob,createWritable:async()=>{let candidate;return {
    write:async blob=>{if(fault&&name.endsWith('.image'))throw Object.assign(Error('quota'),{name:'QuotaExceededError'});candidate=blob;},
    close:async()=>{file.blob=candidate;},abort:async()=>{}
   };}};
  }
  async removeEntry(name){if(!this.map.delete(name))throw missing();}
  async *entries(){yield* this.map.entries();}
  async *values(){yield* this.map.values();}
 }
 const disk=new Dir(),els=new Map(),notices=[];
 const photo=(name,body)=>({name,key:JSON.stringify([name,body.length,42]),modified:42,ratio:1,file:new File([body],name,{type:'image/jpeg',lastModified:42}),thumb:new Blob(['tiny'],{type:'image/jpeg'})});
 const ctx=vm.createContext({window:{},navigator:{storage:{getDirectory:async()=>disk,persist:async()=>true}},crypto,TextEncoder,Blob,File,
  currentFolderId:'a',atHome:false,allPhotos:[photo('a.jpg','original')],selectionEpoch:1,cacheRevision:0,loading:false,processing:false,syncing:false,
  $:id=>{if(!els.has(id))els.set(id,{});return els.get(id);},navNotice:t=>notices.push(t),setTimeout,updateCacheStatus:()=>{},dropFullURL:()=>{},confirm:()=>true,goHome:()=>{},
 });
 vm.runInContext(code,ctx);
 const api=ctx.window.BildraumPrivate;
 async function save(){
  els.get('privateAlbumSave').onclick();
  for(let n=0;n<100;n++){await new Promise(r=>setTimeout(r,5));if(!els.get('privateAlbumSave').disabled)return;}
  throw Error('save did not finish');
 }
 return {ctx,api,save,photo,notices,fail:()=>fault=true};
}
test('private originals survive reopening and are partitioned by album',async()=>{
 const f=fixture();await f.save();const restored=await f.api.restore('a');
 assert.equal(restored.length,1);assert.equal(restored[0].file.name,'a.jpg');assert.equal(await restored[0].file.text(),'original');assert.equal(await restored[0].thumb.text(),'tiny');
 assert.equal((await f.api.restore('other')).length,0);
 assert.equal(await (await f.api.get('a',f.ctx.allPhotos[0])).text(),'original');
 assert.equal(await f.api.size(),12);
});
test('failed replacement preserves previous snapshot and removes uncommitted copy',async()=>{
 const f=fixture();await f.save();f.ctx.allPhotos=[f.photo('b.jpg','new data')];f.fail();await f.save();
 const restored=await f.api.restore('a');assert.equal(restored[0].name,'a.jpg');assert.equal(await restored[0].file.text(),'original');
 assert.ok(f.notices.some(t=>t.includes('Nicht genügend')));
});
test('removing one private album does not remove another',async()=>{
 const f=fixture();await f.save();f.ctx.currentFolderId='b';await f.save();
 assert.equal(await f.api.size('a'),12);assert.equal(await f.api.size('b'),12);assert.equal(await f.api.size(),24);
 assert.equal(await f.api.clear('a'),true);assert.equal((await f.api.restore('a')).length,0);assert.equal((await f.api.restore('b')).length,1);
});
