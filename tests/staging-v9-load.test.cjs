const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const d=fs.readFileSync('staging-v9/drive.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function scheduler({slow=false}={}){
 const ctx=vm.createContext({document:{hidden:false},active:false,allPhotos:[],slowConnection:()=>slow,online:c=>!!c&&c.alive,progress:()=>{},stageDrainGridUpgrades:()=>{},scheduleFill:()=>{},calls:[],releases:new Map(),ctx:{alive:true},queue:new Set(),fallbackQueue:new Set(),wanted:new Set(),jobs:0,fallbackJobs:0});
 vm.runInContext(`async function preview(c,p,phase){calls.push([p.id,phase]);if(phase==='small'){if(p.fast)p.thumb={};else p.stageNeedsOriginal=true;return;}p.previewJob=true;await new Promise(resolve=>releases.set(p.id,resolve));p.thumb={};delete p.previewJob;}`+d.slice(d.indexOf('function pendingPhoto('),d.indexOf('function media(c,p)')),ctx);
 return ctx;
}
test('Stalled original requests do not block later small thumbnails',async()=>{
 const c=scheduler();c.allPhotos=[{id:'a'},{id:'b'},{id:'c'},{id:'fast',fast:true}];
 c.prioritizePreviews(c.allPhotos.slice(0,3));await flush();
 assert.equal(c.fallbackJobs,2);assert.equal(c.fallbackQueue.size,1);
 c.prioritizePreviews([c.allPhotos[3]]);await flush();assert.ok(c.allPhotos[3].thumb);assert.equal(c.fallbackJobs,2);
 c.releases.get('a')();await flush();assert.ok(c.releases.has('c'));c.releases.get('b')();c.releases.get('c')();await flush();assert.equal(c.fallbackJobs,0);assert.equal(c.canUpgradeGrid(),true);
});
test('On weak connections a blocked original does not prevent lightweight previews, and a scrolled-away item is not started',async()=>{
 const c=scheduler({slow:true});c.allPhotos=[{id:'a'},{id:'b'},{id:'fast',fast:true}];c.prioritizePreviews(c.allPhotos.slice(0,2));await flush();assert.equal(c.fallbackJobs,1);assert.equal(c.fallbackQueue.size,1);
 c.wanted.delete(c.allPhotos[1]);c.fallbackQueue.delete(c.allPhotos[1]);c.prioritizePreviews([c.allPhotos[2]]);await flush();assert.ok(c.allPhotos[2].thumb);
 c.releases.get('a')();await flush();assert.equal(c.fallbackJobs,0);assert.equal(c.releases.has('b'),false);assert.equal(c.canUpgradeGrid(),false);
});
test('Original transfer releases its slot on inactivity, but progress resets the idle timer',async()=>{
 let id=0;const timers=new Map(),notes=[],c={media:new Map(),abort:new AbortController()};
 const env=vm.createContext({AbortController,DOMException,online:()=>true,slowConnection:()=>false,note:(_,key,n)=>notes.push([key,n]),setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:key=>timers.delete(key),request:(_path,_params,signal,_blob,{onBytes})=>new Promise((resolve,reject)=>{env.onBytes=onBytes;signal.addEventListener('abort',()=>reject(new DOMException('Stopped','AbortError')),{once:true})})});
 vm.runInContext(d.slice(d.indexOf('function media(c,p)'),d.indexOf('async function rawPreview')),env);
 const job=env.media(c,{driveId:'example'}),initial=[...timers].find(([,t])=>t.ms===15000)[0];env.onBytes(100);assert.equal(timers.has(initial),false);
 const idle=[...timers.values()].find(t=>t.ms===15000);idle.fn();await assert.rejects(job,/ohne Fortschritt/);assert.equal(c.media.size,0);assert.deepEqual(notes,[['Original-Anfragen',undefined],['Original-Bytes',100],['Original-Timeout',undefined]]);
});
test('Drive diagnostics do not serialize filenames, URLs, photo IDs or access tokens',()=>{
 const c={stats:{'Vorschau CORS/Netzwerk':1,'Original-Bytes':1048576},record:{id:'private-folder'}};
 const env=vm.createContext({belongs:()=>true,allPhotos:[{name:'private-name.jpg',driveId:'private-id',thumbnailLink:'https://private-url'}],token:'private-token',connected:()=>true,slowConnection:()=>false,queue:new Set(),fallbackQueue:new Set(),jobs:0,fallbackJobs:1});
 vm.runInContext(d.slice(d.indexOf('function diagnostic('),d.indexOf('function progress(')),env);
 const report=env.diagnostic(c);assert.match(report,/Vorschau CORS\/Netzwerk: 1/);assert.match(report,/Originaldaten: 1.0 MB/);assert.doesNotMatch(report,/private-/);
});
