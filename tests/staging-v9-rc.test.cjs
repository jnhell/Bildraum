const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');
const sync=read('staging-v9/sync.js'),html=read('staging-v9.html');
const folder='drive:a:F',photo=JSON.stringify(['drive:a:pic',0,0]),key=(...a)=>JSON.stringify(a);
const pkg=(entries,owner='a')=>({format:'bildraum-metadata-v1',owner,entries});
const e=v=>({v,t:100,id:'remote'});
function harness({confirm=true,backup=true,packet=pkg({[key('folder',folder)]:e({name:'Fotos',driveId:'F'}),[key('rating',folder,photo)]:e(5),[key('direct',photo)]:e(5),[key('tag',folder,'tag')]:e('Schnee'),[key('assign',folder,photo,'tag')]:e(true)}),local=false}={}){
 const calls=[],state=new Map(),noop=()=>{},clean=v=>v||[];
 const ctx=vm.createContext({
  console,crypto,clearTimeout,localStorage:{getItem:()=>crypto.randomUUID()},BildraumTimeline:{cleanNotes:clean,cleanDeletedEvents:clean},normalizeTimeCollections:clean,
  recentFolders:[],folderTags:{},ratings:{},library:{albums:{}},currentFolderId:'',atHome:true,loading:false,active:false,
  Metadata:{ready:async()=>{},blocked:()=>false,write:()=>true},storageReady:true,tagsReady:true,recentReady:true,upgradePoint:true,
  backup:async reason=>{calls.push(['backup',reason]);return backup},session:()=>({owner:'a'}),say:noop,
  req:async(owner,path,params)=>{calls.push(['GET',path,params]);return path==='files'?{files:[{id:'p',size:1200,appProperties:{bildraumSync:packet.format}}]}:packet},
  store:async(id,data)=>{if(data!==undefined)state.set(id,structuredClone(data));return state.get(id)},
  saveQueue:true,tagQueue:true,recentQueue:true,recentStorage:'idb',storageType:'idb',tagWriteFailed:false,
  renderGridTags:noop,persistRecents:noop,renderRecents:noop,saveLibrary:()=>true,$:()=>({hidden:true}),
  confirm:msg=>{calls.push(['confirm',msg]);return confirm},
  window:{BildraumExplorer:{adoptCloudFavorites:r=>calls.push(['pin',...r.map(r=>r.id)])}}
 });
 const script=html.split('\n').filter(l=>/^(const normalTag=|function (cleanTagRecord|validRatingKey|metadataFolder)\()/.test(l)).join('\n')+'\n'+
 sync.slice(sync.indexOf('const marker='),sync.indexOf('const dbReady='))+
 sync.slice(sync.indexOf('function snapshot('),sync.indexOf('function session('))+
 sync.slice(sync.indexOf('async function list('),sync.indexOf('// Local recovery points'))+
 sync.slice(sync.indexOf('function pullRegisters('),sync.indexOf('async function pull()'));
 vm.runInContext(script,ctx);
 if(local){ctx.recentFolders.push({id:folder,driveId:'F',driveAccount:'a',name:'Fotos'});ctx.ratings[photo]=2;ctx.folderTags[folder]=ctx.cleanTagRecord({ratingStates:{[photo]:2}})}
 return {ctx,calls,state};
}
test('RC cloud pull reads validated packets, asks first, backs up, and applies to same stable album/photo key',async()=>{
 const h=harness();await h.ctx.runPull('a');
 assert.equal(h.ctx.recentFolders[0].id,folder);
 assert.equal(h.ctx.ratings[photo],5);
 assert.equal(h.ctx.folderTags[folder].images[photo][0],'tag');
 assert.equal(h.ctx.folderTags[folder].ratingStates[photo],5);
 assert.ok(h.calls.find(x=>x[0]==='GET'&&x[1]==='files'&&x[2].spaces==='appDataFolder'));
 assert.ok(h.calls.findIndex(x=>x[0]==='confirm')<h.calls.findIndex(x=>x[0]==='backup'));
 assert.deepEqual(h.calls.find(x=>x[0]==='pin'),['pin',folder]);
 assert.equal(h.state.has('rc-cloud:a'),true);
 // Reload only the list; identical remote data must not pop a repeated confirmation.
 const before=h.calls.length;await h.ctx.runPull('a');
 assert.ok(h.calls.slice(before).every(x=>x[0]==='GET'));
});
test('RC cancellation, missing backup and cross-account packets never change existing ratings',async()=>{
 const cancelled=harness({confirm:false,local:true});await cancelled.ctx.runPull('a');
 assert.equal(cancelled.ctx.ratings[photo],2);assert.equal(cancelled.state.size,0);
 const failed=harness({backup:false,local:true});
 await assert.rejects(failed.ctx.runPull('a'),/Wiederherstellungspunkt/);assert.equal(failed.ctx.ratings[photo],2);
 const foreign=harness({packet:pkg({[key('direct',photo)]:e(5)},'other'),local:true});
 await assert.rejects(foreign.ctx.runPull('a'),/Ungültige Synchronisationsdaten/);assert.equal(foreign.ctx.ratings[photo],2);
});
test('RC never interprets a legacy folder deletion as removal of a local film album',async()=>{
 const h=harness({local:true,packet:pkg({[key('folder',folder)]:e(null),[key('direct',photo)]:e(5)})});
 await h.ctx.runPull('a');assert.equal(h.ctx.recentFolders[0].id,folder);assert.equal(h.ctx.ratings[photo],5);
});
test('RC cannot upload sync packets, scope is explicit, and existing film storage has not changed',()=>{
 const drive=read('staging-v9/drive.js'),bootstrap=read('staging-v9/bootstrap.js'),film=read('staging-v9/film.js');
 assert.doesNotMatch(sync,/method:\s*['"]POST['"]|async function upload\(|async function sendChanges\(/);
 assert.match(sync,/function schedule\(\)\{render\(\)\}/);
 assert.match(drive,/scope:wantsAppData\?scope\+' '\+appScope:scope/);
 assert.match(drive,/options\.method&&options\.method\.toUpperCase\(\)!=='GET'/);
 assert.match(drive,/function cacheControls\(\)\{ \$\('driveCacheBuild'\)\.disabled=true;\$\('driveCacheDelete'\)\.disabled=true/);
 assert.match(bootstrap,/__bildraum9alpha__:/);assert.match(bootstrap,/stage.seed.v1/);
 assert.match(film,/bildraum:films:v1:/);
});
test('RC grid never races a pending Drive thumbnail or a slow connection with automatic high resolution',()=>{
 const js=read('staging-v9/image-loader.js'),d=read('staging-v9/drive.js');
 const scheduled=[];let good=true;
 const ctx=vm.createContext({BildraumRaw:{isRaw:()=>false},previewPixels:()=>1000,needsLargerPreview:()=>true,
  gridOriginalPending:new Map(),window:{BildraumDrive:{canUpgradeGrid:()=>good}},pumpGridOriginals:()=>scheduled.push('start'),sourceMode:'drive'});
 vm.runInContext(js.slice(js.indexOf('function loadGridOriginal('),js.indexOf('function pumpGridOriginals(')),ctx);
 const tile={},entry={p:{driveId:'p'},feed:true};
 ctx.loadGridOriginal(tile,entry);assert.equal(ctx.gridOriginalPending.size,0);
 entry.p.thumb={};good=false;ctx.loadGridOriginal(tile,entry);assert.equal(ctx.gridOriginalPending.size,0);
 good=true;ctx.loadGridOriginal(tile,entry);assert.equal(ctx.gridOriginalPending.size,1);assert.deepEqual(scheduled,['start']);
 assert.match(d,/async function preview\(c,p\)[\s\S]*?BildraumMedia\?\.get\(c.record.id,p\)[\s\S]*?smallPreview\(c,p\)/);
 assert.match(d,/c.stageFilled\|\|0\)>=16/);
 assert.match(d,/function canUpgradeGrid\(\)\{return !!\(online\(ctx\)&&!slowConnection\(\)&&!queue.size&&jobs===0/);
});
