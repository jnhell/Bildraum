const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const read=f=>require('node:fs').readFileSync(f,'utf8');
const sync=read('sync.js'),html=read('index.html');
const folder='drive:a:F',photo=JSON.stringify([folder+':pic',123,456]);
const noop=()=>{},clean=v=>v||[];
function device(cloud){
 let state;
 const ctx=vm.createContext({
  crypto,clearTimeout,localStorage:{getItem:()=>crypto.randomUUID()},
  BildraumTimeline:{cleanNotes:clean,cleanDeletedEvents:clean},normalizeTimeCollections:clean,
  recentFolders:[],folderTags:{},ratings:{},library:{albums:{}},currentFolderId:'',
  Metadata:{ready:noop,write:()=>true},storageReady:true,tagsReady:true,recentReady:true,
  upgradePoint:true,backup:()=>true,session:noop,say:noop,list:noop,
  store:(id,data)=>id==='a'?(data?state=structuredClone(data):structuredClone(state)):null,
  readCloud:(owner,registers)=>{
   ctx.merge(registers,cloud,owner);
   return {covered:new Set(),hasCheckpoint:true};
  },
  sendChanges:(owner,entries,id,registers)=>{
   ctx.merge(cloud,entries,owner);ctx.merge(registers,entries,owner);
  },
  saveQueue:true,tagQueue:true,recentQueue:true,recentStorage:'idb',storageType:'idb',tagWriteFailed:false,
  renderGridTags:noop,persistRecents:noop,renderRecents:noop,atHome:true,active:false,$:()=>({hidden:true})
 });
 vm.runInContext(html.split('\n').filter(l=>/^(const normalTag=|function (cleanTagRecord|validRatingKey|metadataFolder)\()/.test(l)).join('\n')+'\n'+
 sync.slice(sync.indexOf('const marker='),sync.indexOf('const dbReady='))+
 sync.slice(sync.indexOf('function snapshot('),sync.indexOf('function session('))+
 sync.slice(sync.indexOf('async function run('),sync.indexOf('async function sync(')),ctx);
 return ctx;
}
function seed(a){
 a.recentFolders.push({id:folder,driveId:'F',driveAccount:'a',name:'Reise'});
 a.folderTags[folder]=a.cleanTagRecord({tags:[{id:'t',name:'See'}],tagGroups:[{id:'g',name:'Ort'}],
  tagGroupOf:{t:'g'},images:{[photo]:['t']},ratingStates:{[photo]:4}});
 a.ratings[photo]=4;
}
test('two devices import tags and groups, recover missing records, propagate deliberate removals',async()=>{
 const cloud={},a=device(cloud),b=device(cloud);
 seed(a);await a.run('a');await b.run('a');
 const before=JSON.stringify(cloud);
 delete b.folderTags[folder];delete b.ratings[photo];
 await b.run('a');
 assert.equal(JSON.stringify(cloud),before);
 const r=b.folderTags[folder];
 assert.equal(r.tagGroups[0].name,'Ort');assert.equal(r.tagGroupOf.t,'g');
 assert.equal(r.images[photo][0],'t');assert.equal(b.ratings[photo],4);
 delete r.images[photo];r.ratingStates[photo]=0;delete b.ratings[photo];
 await b.run('a');await a.run('a');
 assert.equal(a.folderTags[folder].images[photo],undefined);
 assert.equal(a.folderTags[folder].ratingStates[photo],0);assert.equal(a.ratings[photo],undefined);
});
test('failed upgrade backup blocks uploads',async()=>{
 const cloud={},a=device(cloud);seed(a);a.upgradePoint=false;a.backup=()=>false;
 await assert.rejects(a.run('a'),/Wiederherstellung/);assert.deepEqual(cloud,{});
});
test('legacy stacks remain readable in their original folder',()=>{
 const s=read('stacks.js'),stack={id:'s',keys:[photo,'second']};
 const ctx=vm.createContext({localStorage:{getItem:k=>k==='bildraum-stacks-v1:'+folder?JSON.stringify([stack]):null}});
 vm.runInContext(s.match(/const prefix = .*;/)[0]+s.slice(s.indexOf('function read('),s.indexOf('function paintAtPosition')),ctx);
 assert.deepEqual(structuredClone(ctx.read(folder)),[stack]);assert.equal(ctx.read('other').length,0);
});
