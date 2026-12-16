const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const read=path=>require('node:fs').readFileSync(path,'utf8');
const html=read('index.html'),sync=read('sync.js');
const slice=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
function fixture(data=new Map(),mode='local'){
 const events=[],timers=[];
 const ctx=vm.createContext({
  storageKey:'stars',tagStorageKey:'tags',storageType:mode,ratings:{},folderTags:{},
  currentFolderId:'album',metadataKey:p=>p.key,library:{albums:{},groups:[]},recentFolders:[],
  tagRecord:()=>ctx.folderTags.album??={ratingStates:{}},
  tagWriteFailed:false,navigator:{locks:{request:(_,fn)=>fn()}},
  localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(ctx.full===k)throw Error('quota');data.set(k,v)},removeItem:k=>data.delete(k)},
  setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout(){},
  storageStatus:msg=>events.push(msg),showTagStorageWarning(){},writeLocalSaved:()=>events.push('saved'),
  showSaved:()=>events.push('saved'),window:{BildraumSync:{schedule:()=>events.push('sync'),render(){}}},
  lastSavedKeys:{ratings:'time'},db:{transaction(){
   const writes=new Map();
   let aborted=false;
   const tx={abort(){aborted=true},objectStore(){return {
    get(k){const r={result:data.get(k)};queueMicrotask(()=>{if(!aborted)r.onsuccess()});return r},
    put(v,k){writes.set(k,v)}
   }}};
   setImmediate(()=>{
    if(aborted||ctx.full)return tx.onabort();
    for(const [k,v] of writes)data.set(k,v);
    tx.oncomplete();
   });
   return tx;
  }}
 });
 const api=vm.runInContext(read('metadata.js')+'\nMetadata',ctx);
 for(const [key,field] of [['stars','ratings'],['tags','folderTags']]){
  const raw=mode==='local'?data.get(key):JSON.stringify(data.get(key));
  ctx[field]=api.remember(key,raw)||{};
 }
 return {ctx,api,data,events,timers};
}
for(const mode of ['local','idb']){
 test(mode+' · stars, zero and reload',async()=>{
  const {api,data}=fixture(new Map(),mode);
  api.rate({key:'a'},4);
  assert.equal(await api.write('both',true),true);
  const next=fixture(data,mode);
  assert.equal(next.ctx.ratings.a,4);
  next.api.rate({key:'a'},0);
  await next.api.write('both');
  const final=fixture(data,mode);
  assert.equal(final.ctx.ratings.a,undefined);
  assert.equal(final.ctx.folderTags.album.ratingStates.a,0);
 });
 test(mode+' · failed commit blocks sync and retries',async()=>{
  const {api,data,ctx,events,timers}=fixture(new Map(),mode);
  api.rate({key:'a'},5);ctx.full='tags';
  assert.equal(await api.write('both',true),false);
  assert.equal(data.size,0);
  await assert.rejects(api.ready());
  assert.ok(!events.includes('saved')&&!events.includes('sync'));
  ctx.full=false;timers.pop()();await api.ready();
  assert.equal(fixture(data,mode).ctx.ratings.a,5);
 });
 test(mode+' · stale window cannot delete a new rating',async()=>{
  const a=fixture(new Map(),mode),b=fixture(a.data,mode);
  a.api.rate({key:'a'},3);await a.api.write('both');
  await assert.rejects(b.api.ready());
  assert.equal(await b.api.write('both'),false);
  assert.equal(fixture(a.data,mode).ctx.ratings.a,3);
 });
 test(mode+' · rapid edits keep the latest value',async()=>{
  const {api,data}=fixture(new Map(),mode);
  for(let i=1;i<=5;i++){api.rate({key:'a'},i);api.write('both')}
  await api.ready();
  assert.equal(fixture(data,mode).ctx.ratings.a,5);
 });
}
test('corrupt local data stays untouched',async()=>{
 const {api,ctx,data}=fixture();
 data.set('stars','{bad');
 vm.runInContext(slice(html,'function cleanRatings','function storageStatus')+slice(html,'async function initStorage','const storageReady'),ctx);
 await ctx.initStorage();
 assert.ok(api.blocked());assert.equal(await api.write('both'),false);
 assert.equal(data.get('stars'),'{bad');
});
test('recovery format excludes handles and image bytes',()=>{
 const {api,ctx}=fixture();
 ctx.recentFolders=[{id:'one',handle:{},thumb:'pixels'}];
 const out=api.payload();
 assert.equal(out.format,'bildraum-backup');
 assert.equal(out.version,1);
 assert.ok(!('handle' in out.folders[0])&&!('thumb' in out.folders[0]));
});
test('guard runs before any cloud read or upload',async()=>{
 const {ctx,api}=fixture();
 api.invalid();
 Object.assign(ctx,{storageReady:true,tagsReady:true,recentReady:true,upgradePoint:true});
 vm.runInContext(slice(sync,'async function run(owner)','async function sync()'),ctx);
 await assert.rejects(ctx.run('a'),/nicht lesbar/);
});
test('PWA version, offline dependencies and syntax',()=>{
 const sw=read('sw.js'),version=sw.match(/VERSION='([^']+)'/)[1];
 assert.ok(html.includes('name="bildraum-version" content="'+version+'"'));
 for(const [,path] of html.matchAll(/<script src="\.\/([^"]+)"/g))assert.ok(sw.includes("'"+path+"'"),path);
 for(const [,s] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(s);
 new vm.Script(sync);new vm.Script(sw);
});

test('1,500 photos keep ratings, tag assignments and groups after reload',async()=>{
 const {api,ctx,data}=fixture();
 const images={},tagGroups=[{id:'g',name:'Motiv'}];
 ctx.folderTags.album={images,tagGroups,ratingStates:{},tags:[{id:'a',name:'Baum'}]};
 for(let i=0;i<1500;i++){
  const key=JSON.stringify(['album',i,100]);
  api.rate({key},i%6);images[key]=['a'];
 }
 assert.equal(await api.write('both'),true);
 const next=fixture(data);
 assert.equal(Object.keys(next.ctx.ratings).length,1250);
 assert.deepEqual(structuredClone(next.ctx.folderTags.album),ctx.folderTags.album);
});
test('recovery slots rotate separately from upgrade and import',async()=>{
 const {api,ctx}=fixture(),points=new Map();
 let time=100;
 const db={transaction(){
  const tx={objectStore(){return {
   get(k){const req={result:points.get(k)};queueMicrotask(()=>req.onsuccess());return req},
   put(v,k){points.set(k,structuredClone(v))}
  }}};
  setImmediate(()=>tx.oncomplete?.());return tx;
 }};
 Object.assign(ctx,{storageReady:true,tagsReady:true,recentReady:true,dbReady:Promise.resolve(db),
  Date:{now:()=>++time},console});
 vm.runInContext(slice(sync,'const slots=','function displayPoints')+'\nfunction displayPoints(){}\n'+slice(sync,'async function backup(reason)','const upgradePoint='),ctx);
 for(const [i,reason] of ['upgrade-7.10','import','sync','sync','sync','sync','upgrade-7.10'].entries()){
  api.rate({key:'a'},i%5+1);
  assert.equal(await ctx.backup(reason),true);
 }
 assert.equal(points.size,10);
 assert.equal(points.get('local:recovery:upgrade-7.10').ratings.a,1);
 assert.equal(points.get('local:recovery:import').ratings.a,2);
 assert.equal(points.get('local:recovery:sync-0').ratings.a,1);
});
test('full local storage still reads existing data',async()=>{
 const {ctx,data}=fixture();
 data.set('stars',JSON.stringify({'["a",1,2]':4}));
 ctx.localStorage.setItem=()=>{throw Error('quota')};
 vm.runInContext(slice(html,'function cleanRatings','function storageStatus')+slice(html,'async function initStorage','const storageReady'),ctx);
 await ctx.initStorage();
 assert.equal(ctx.ratings['["a",1,2]'],4);
 assert.equal(ctx.storageType,'local');
});
