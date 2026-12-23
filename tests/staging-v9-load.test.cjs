const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const d=fs.readFileSync('staging-v9/drive.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function scheduler({slow=false}={}){
 const ctx=vm.createContext({document:{hidden:false},active:false,tileMap:new Map(),updateAlbumPreview:()=>{},allPhotos:[],slowConnection:()=>slow,online:c=>!!c&&c.alive,progress:()=>{},stageDrainGridUpgrades:()=>{},scheduleFill:()=>{},calls:[],releases:new Map(),ctx:{alive:true},queue:new Set(),fallbackQueue:new Set(),wanted:new Set(),jobs:0,fallbackJobs:0});
 vm.runInContext(`async function preview(c,p,phase){calls.push([p.id,phase]);if(phase==='small'){if(p.fast)p.thumb={};else p.stageNeedsOriginal=true;return;}p.previewJob=true;await new Promise(resolve=>releases.set(p.id,resolve));p.thumb={};delete p.previewJob;}`+d.slice(d.indexOf('function hasPreview('),d.indexOf('function media(c,p)')),ctx);
 return ctx;
}
test('Stalled original requests do not block later small thumbnails',async()=>{
 const c=scheduler();c.allPhotos=[{id:'a',driveSize:100},{id:'b',driveSize:200},{id:'c',driveSize:300},{id:'fast',fast:true}];
 c.prioritizePreviews(c.allPhotos.slice(0,3));await flush();
 assert.equal(c.fallbackJobs,1);assert.equal(c.fallbackQueue.size,2);
 c.prioritizePreviews([c.allPhotos[3]]);await flush();assert.ok(c.allPhotos[3].thumb);assert.equal(c.fallbackJobs,1);
 c.releases.get('a')();await flush();assert.ok(c.releases.has('b'));c.releases.get('b')();await flush();assert.ok(c.releases.has('c'));c.releases.get('c')();await flush();assert.equal(c.fallbackJobs,0);assert.equal(c.canUpgradeGrid(),false);
});
test('On weak connections a blocked original does not prevent lightweight previews, and a scrolled-away item is not started',async()=>{
 const c=scheduler({slow:true});c.allPhotos=[{id:'a',driveSize:100},{id:'b',driveSize:100},{id:'fast',fast:true}];c.prioritizePreviews(c.allPhotos.slice(0,2));await flush();assert.equal(c.fallbackJobs,1);assert.equal(c.fallbackQueue.size,1);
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

test('Large originals and unknown file sizes are deferred rather than blocking the grid',async()=>{
 const c=scheduler();c.allPhotos=[{id:'large',driveSize:16*1048576},{id:'unknown'},{id:'small',driveSize:512000},{id:'fast',fast:true}];
 c.prioritizePreviews(c.allPhotos);await flush();
 assert.deepEqual(Array.from(c.calls.filter(x=>x[1]==='original'),x=>x[0]),['small']);
 assert.ok(c.allPhotos[3].thumb);
 c.releases.get('small')();await flush();
 assert.ok(c.allPhotos[0].stageDeferred);assert.ok(c.allPhotos[1].stageDeferred);assert.equal(c.fallbackJobs,0);
});
test('Direct Google display is restricted to Google thumbnail hosts; no auth token in the URL or pixel cache',async()=>{
 const notes=[],seen=[],c={abort:new AbortController()};
 class ImageMock{set src(url){seen.push(url);this.naturalWidth=220;this.naturalHeight=160;queueMicrotask(()=>this.onload?.());}removeAttribute(){}}
 const p={name:'test.png',thumbnailLink:'https://lh3.googleusercontent.com/test',url:'placeholder'};
 const env=vm.createContext({URL,Blob,AbortController,Image:ImageMock,setTimeout,clearTimeout,Date,allPhotos:[p],ctx:c,online:()=>true,BildraumRaw:{isRaw:()=>false},slowConnection:()=>false,note:(_,s)=>notes.push(s),tileMap:new Map(),updateAlbumPreview:()=>{},progress:()=>{},placeholder:'placeholder'});
 vm.runInContext(d.slice(d.indexOf('function hasPreview('),d.indexOf('function pendingPhoto('))+d.slice(d.indexOf('function thumbnailURL('),d.indexOf('async function smallPreview(')),env);
 assert.equal(env.thumbnailURL({thumbnailLink:'https://lh3.googleusercontent.com.evil.example/a'}),'');
 assert.equal(env.thumbnailURL({thumbnailLink:'https://evil@lh3.googleusercontent.com/a'}),'');
 assert.equal(await env.nativePreview(c,p),true);
 assert.equal(env.previewSource(p),p.thumbnailLink);assert.equal(p.thumb,undefined);assert.equal(p.url,'placeholder');
 assert.deepEqual(seen,[p.thumbnailLink]);assert.ok(notes.includes('Direkte Vorschau sichtbar'));
 p.thumb={};p.url='blob:local';assert.equal(env.previewSource(p),'blob:local');
});
test('Readable Google thumbnail first uses simple CORS GET without bearer, only uses auth against validated host',async()=>{
 const calls=[],c={abort:new AbortController()},p={name:'test.png',thumbnailLink:'https://lh4.googleusercontent.com/thumb'};
 const body=new Blob(['img'],{type:'image/png'});
 const env=vm.createContext({URL,Blob,Response,AbortController,setTimeout,clearTimeout,Date,token:'secret',thumbRetryAt:0,anonymousRetryAt:0,BildraumRaw:{isRaw:()=>false},slowConnection:()=>false,note:()=>{},fetch:async(url,options)=>{calls.push([url,options]);return new Response(body);}});
 vm.runInContext(d.slice(d.indexOf('function thumbnailURL('),d.indexOf('async function nativePreview(')),env);
 assert.equal((await env.remoteThumb(c,p)).size,3);
 assert.equal(calls.length,1);assert.equal(calls[0][1].headers.Authorization,undefined);assert.equal(calls[0][1].credentials,'omit');assert.equal(calls[0][1].redirect,'error');
 assert.equal(await env.remoteThumb(c,{...p,thumbnailLink:'https://example.com/fake'}),null);assert.equal(calls.length,1);
});

test('hero screen downloads are serialized, skip stale shuffle selections, and do not enable full grid upgrades',async()=>{
 const a={id:'a'},b={id:'b'},latest={id:'latest'},calls=[],release=new Map();
 const ctx={};const env=vm.createContext({ctx,albumLanding:true,active:false,atHome:false,albumHero:a,allPhotos:[a,b,latest],belongs:c=>c===ctx,online:()=>true,pump:()=>{},scheduleFill:()=>{},note:()=>{},resolveScreen:p=>{calls.push(p.id);return new Promise(r=>release.set(p.id,r))}});
 vm.runInContext(d.slice(d.indexOf('async function heroScreen('),d.indexOf('let offlineUIRun')),env);
 const first=env.heroScreen(a);await flush();
 env.albumHero=b;const second=env.heroScreen(b);
 env.albumHero=latest;const third=env.heroScreen(latest);
 await flush();assert.deepEqual(calls,['a']);
 release.get('a')('blob:a');assert.equal(await first,'blob:a');assert.equal(await second,'');
 await flush();assert.deepEqual(calls,['a','latest']);release.get('latest')('blob:latest');assert.equal(await third,'blob:latest');assert.equal(ctx.heroScreenJob,null);
 assert.match(d,/function canUpgradeGrid\(\)\{return false;/);
});
test('foreground hero screen request keeps small thumbnails moving and defers other original downloads',async()=>{
 const c=scheduler();c.ctx.heroScreenJob=Promise.resolve('blob:hero');c.allPhotos=[{id:'large',driveSize:100},{id:'small',fast:true}];
 c.prioritizePreviews(c.allPhotos);await flush();
 assert.ok(c.allPhotos[1].thumb);assert.equal(c.fallbackJobs,0);assert.equal(c.fallbackQueue.size,1);
 c.ctx.heroScreenJob=null;c.pump();await flush();assert.equal(c.fallbackJobs,1);c.releases.get('large')();await flush();assert.equal(c.fallbackJobs,0);
});
