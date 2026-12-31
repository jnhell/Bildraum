'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const welcome=require('./home-welcome.js'),home=require('./home-collections.js'),game=require('./home-folder-tag-game.js');
assert.equal(welcome.GREETINGS.length,5);for(const entries of welcome.GREETINGS)assert.equal(new Set(entries).size,10);
assert.deepEqual([0,5,11,15,18,23].map(welcome.period),[0,1,2,3,4,0]);assert(welcome.landscape({ratio:1.5}));assert(!welcome.landscape({ratio:.66}));assert(!welcome.landscape({ratio:1}));
assert.equal(welcome.pick([{key:'a'},{key:'b'}],'a',()=>0).key,'b');
assert.equal(home.railFormat(0,['landscape','portrait']),'landscape');assert.equal(home.railFormat(1,['landscape','portrait']),'portrait');assert.equal(home.railFormat(1,['landscape']),'landscape');assert.equal(home.railFormat(0,['square']),'square');
assert.deepEqual(home.prefs({order:['recent','favorites','top','holo','game','frequent']}).order.slice(0,4),['recent','favorites','top','frequent']);
assert.deepEqual(game.children({folders:[{id:'a',name:'A'},{id:'seen',name:'Seen'},{id:'private',name:'Private'},{id:'cache',name:'.Bildraum-Cache'}]},['Parent'],'owner',new Set(['seen']),id=>id.endsWith(':private')),[{id:'a',name:'A',path:['Parent','A']}]);
assert.equal(game.dates([{imageMediaMetadata:{time:'2024:07:04 12:00:00'}},{imageMediaMetadata:{time:'2025:04:01 15:00:00'}},{}]).known,2);
assert.equal(game.dates([{}]),null);
const html=fs.readFileSync(__dirname+'/index.html','utf8'),sw=fs.readFileSync(__dirname+'/sw.js','utf8');
assert(html.includes('id="brWelcomeGreeting"'));assert(html.includes('id="brWelcomeShuffle"'));assert(!html.includes('id="brFolderTagGame"'));assert(html.indexOf('id="homeSearchToggle"')<html.indexOf('id="brContext"'));assert(sw.includes("'home-welcome.js'"));assert(!sw.includes("'home-folder-tag-game.js'"));
class Elem{
 constructor(id){this.id=id;this.children=[];this.hidden=false;this.open=false;this.dataset={};this.textContent='';this.value=''}
 append(...x){this.children.push(...x)} replaceChildren(...x){this.children=x} setAttribute(k,v){this[k]=v} addEventListener(){} focus(){} showModal(){this.open=true} close(){this.open=false}
}
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Elem(id));return nodes.get(id)};
const parent={id:'parent',name:'Reisen',owner:'owner'},rows={
 parent:{id:'parent',name:'Reisen',folders:[{id:'year',name:'2024'},{id:'hidden',name:'Hidden'}],pictures:[]},
 year:{id:'year',name:'2024',folders:[{id:'a',name:'001'},{id:'b',name:'002'}],pictures:[]},
 a:{id:'a',name:'001',folders:[],pictures:[{name:'a.jpg',imageMediaMetadata:{time:'2024:03:01 12:00:00'}}]},
 b:{id:'b',name:'002',folders:[],pictures:[{name:'b.jpg'}]}
},saved=[],visited=[];
const api={clean:(x,limit=40)=>[...new Set(x.filter(Boolean))].slice(0,limit),allTags:()=>['Urlaube','Ausflüge'],tags:()=>[],saveForAlbum:async(id,tags)=>{saved.push([id,[...tags]]);return true}};
const drive={explorerConnected:()=>true,explorerOwner:()=>'owner',resolveCatalogPath:async()=>[{name:'Meine Ablage'},{name:'Reisen'}],inspectCatalog:async(f)=>{visited.push(f.id);return {...rows[f.id],owner:'owner'}},dashboardPreviews:async()=>[],registerCatalog:async f=>({id:'drive:owner:'+f.id})};
const context={document:{getElementById:get,createElement:t=>new Elem(t)},window:{BildraumDrive:drive,BildraumAlbumTags:api,BildraumHomeCollections:{queue(){}}},navigator:{onLine:true},AbortController,URL,Intl,setTimeout,albumHidden:id=>id.endsWith(':hidden'),fitOpenDialogs(){},navNotice(){},console};vm.createContext(context);
vm.runInContext(fs.readFileSync(__dirname+'/home-folder-tag-game.js','utf8'),context);
async function run(){
 await context.window.BildraumFolderTagGame.start(parent);
 for(let i=0;i<20&&get('brTagGameName').textContent!=='001';i++)await new Promise(r=>setTimeout(r,5));
 assert.equal(get('brTagGamePath').textContent,'Meine Ablage / Reisen / 2024 / 001');
 get('brTagGameTags').children.find(e=>e.textContent==='Urlaube').onclick();await get('brTagGameSave').onclick();
 for(let i=0;i<20&&get('brTagGameName').textContent!=='002';i++)await new Promise(r=>setTimeout(r,5));
 assert.deepEqual(saved,[['drive:owner:a',['Urlaube']]]);assert.equal(get('brTagGameName').textContent,'002');
 get('brTagGameSkip').onclick();for(let i=0;i<20&&!get('brTagGameStatus').textContent.includes('Geschafft');i++)await new Promise(r=>setTimeout(r,5));
 assert(get('brTagGameStatus').textContent.includes('1 bearbeitet · 1 übersprungen'));assert(!visited.includes('hidden'));
 console.log('PASS: 50 greetings, time buckets, time greetings, section rhythm, retired home game kept as dormant code, nested folder traversal, full path, save and skip without touching hidden folders.');
}
run().catch(e=>{console.error(e);process.exitCode=1});

// 9.3.1: more than one album must contribute to a capped gallery.
const crowded=[...Array.from({length:40},(_,i)=>({folderId:'first',key:'a'+i})),{folderId:'second',key:'b'},{folderId:'third',key:'c'}];
assert.deepEqual(home.fairRated(crowded,4).map(p=>p.key),['a0','b','c','a1']);
assert.equal(home.fairRated(crowded).length,16);
assert(html.indexOf('id="brWelcomeMeta"')>html.indexOf('id="brWelcomeImage"'));
const driveCode=fs.readFileSync(__dirname+'/drive.js','utf8');
const profileCode=driveCode.slice(driveCode.indexOf('function profileURL('),driveCode.indexOf('const say='));
const navImage={hidden:true,src:'',getAttribute(){return this.src||null},removeAttribute(){this.src=''}};
const largeImage={...navImage},profileName={textContent:''},profileNodes={brNavProfile:navImage,brSettingsProfileImage:largeImage,brSettingsProfileName:profileName};
let live=true;const profileContext={URL,$:id=>profileNodes[id],connected:()=>live,account:'account',profile:{owner:'account',name:'Test User',photo:'https://lh3.googleusercontent.com/a/test'},profileTimer:0,expires:Date.now()+10000,Date,clearTimeout(){},setTimeout(){return 1},updateAccount(){}};
vm.createContext(profileContext);vm.runInContext(profileCode,profileContext);
assert.equal(vm.runInContext("profileURL('https://lh3.googleusercontent.com/a/test')",profileContext),'https://lh3.googleusercontent.com/a/test');
assert.equal(vm.runInContext("profileURL('https://example.com/avatar')",profileContext),'');
assert.equal(vm.runInContext("profileURL('https://lh3.googleusercontent.com.example.com/a/test')",profileContext),'');
vm.runInContext('renderProfile()',profileContext);assert.equal(profileName.textContent,'Test User');assert.equal(navImage.hidden,true);navImage.onload();largeImage.onload();assert.equal(navImage.hidden,false);assert.equal(largeImage.hidden,false);
navImage.onerror();assert.equal(navImage.hidden,true);live=false;vm.runInContext('renderProfile()',profileContext);assert.equal(largeImage.hidden,true);assert.equal(largeImage.src,'');assert.equal(profileName.textContent,'Google-Konto');
assert(driveCode.includes("fields:'user(permissionId,emailAddress,displayName,photoLink)'"));
assert(html.indexOf('id="brSettingsProfile"')<html.indexOf('id="accountSettings"'));assert(html.indexOf('id="accountSettings"')<html.indexOf('id="brSettingsDivider"'));assert(html.includes('id="brGlobalSettings" open'));assert(html.includes('id="brAlbumSettings"'));
const cats=[{open:false},{open:false}];const categoryNodes={brNoAlbumSettings:{},gallerySettingsLabel:{}};let settingOrder;
const categoryContext={settingsCategories:cats,categoryState:[],atHome:true,currentFolderId:null,$:id=>categoryNodes[id],settingsScroll:{insertBefore(a,b){settingOrder=[cats.indexOf(a),cats.indexOf(b)]}},albumName:r=>r.name,currentAlbumRecord:()=>({name:'Testalbum'})};
vm.createContext(categoryContext);
const resetCode=html.slice(html.indexOf('function resetSettingsCategories()'),html.indexOf('// Animate an inert, ID-free copy'));
vm.runInContext(resetCode+';resetSettingsCategories()',categoryContext);
assert.deepEqual([...categoryContext.categoryState],[true,false]);assert.deepEqual(settingOrder,[0,1]);assert.equal(categoryNodes.brNoAlbumSettings.hidden,false);
categoryContext.atHome=false;categoryContext.currentFolderId='album';vm.runInContext('resetSettingsCategories()',categoryContext);
assert.deepEqual([...categoryContext.categoryState],[false,true]);assert.deepEqual(settingOrder,[1,0]);assert.equal(categoryNodes.brNoAlbumSettings.hidden,true);assert.equal(categoryNodes.gallerySettingsLabel.textContent,'Testalbum');
console.log('PASS: album-balanced 5-star sampling, profile URL allowlist, image fallback/logout, contextual settings defaults, control order and unchanged OAuth scopes.');

assert(welcome.eligiblePhoto({ratio:1}));assert(welcome.eligiblePhoto({ratio:.66}));assert(welcome.eligiblePhoto({ratio:1.5}));assert(!welcome.eligiblePhoto({ratio:0}));assert(!welcome.eligiblePhoto({ratio:Infinity}));
assert.deepEqual(home.arrangeSections(['top','recent','favorites','tags','new','top','forgotten'].map(kind=>({kind}))).map(s=>s.kind),['recent','favorites','tags','top','new','top','forgotten']);
assert.deepEqual(home.arrangeSections(['top','recent','favorites'].map(kind=>({kind}))).map(s=>s.kind),['recent','favorites','top']);
assert.equal(home.AREAS.some(x=>['game','holo'].includes(x[0])),false);assert(!html.includes('src="./home-folder-tag-game.js"'));assert(html.includes('src="./holo-card.js"'));assert(html.includes('id="brWelcomeAlbum"></button>'));console.log('PASS: square welcome selection, album-first sections with interleaved photo rails, no home game or Holo shortcut; original Holo detail retained.');

// 9.3.3: display-sized, progressive welcome artwork and bounded Drive upgrades.
assert.equal(welcome.displayEdge(400,400,1,2),896);
assert.equal(welcome.displayEdge(400,400,1.5,2),1280);
assert.equal(welcome.displayEdge(400,400,2/3,2),1280);
assert.equal(welcome.displayEdge(2000,1000,1.5,3),3200);
assert(html.includes('id="brWelcomeShuffle" aria-label="Zufälliges neues Bild" title="Neues Zufallsbild" data-ui-icon="shuffle"'));
assert(html.includes('Ansehen <svg viewBox="0 0 24 24"'));
const homeCSS=fs.readFileSync(__dirname+'/home-collections.css','utf8');
assert(homeCSS.includes('#16171bee 92%,#16171b 100%'));
assert(homeCSS.includes('.br-home-card[data-ambient]>img.br-home-card-glow'));
const loader=driveCode.slice(driveCode.indexOf('function canHomeScreen('),driveCode.indexOf('async function stackPreview('));
const photo={driveId:'photo',driveVersion:'1:10',name:'test.jpg'},record={id:'drive:owner:album',driveId:'album',driveAccount:'owner'};
let downloads=0,mode='thumbnail',receivedEdge=0;
const dctx={Blob,Number,Math,URL,AbortController,document:{hidden:false},navigator:{onLine:true},atHome:true,loading:false,account:'owner',cacheRevision:0,recentFolders:[record],connected:()=>true,validId:s=>typeof s==='string'&&/^[\w-]+$/.test(s),albumExcluded:()=>false,slowConnection:()=>false,thumbnailURL:m=>m.thumbnailLink,
 BildraumRaw:{isRaw:()=>false,display:async b=>b},
 window:{BildraumMedia:{resize:async(_,edge)=>new Blob([String(edge)])}},
 createImageBitmap:async b=>({width:Number(await b.text()),height:400,close(){}}),
 remoteThumb:async(_,p)=>{receivedEdge=Number(p.thumbnailLink.split('=s')[1]);return new Blob([mode==='thumbnail'?'1800':'240'])},
 request:async(path,params)=>{if(params.alt){downloads++;return new Blob(['0123456789'])}return {id:'photo',parents:['album'],version:'1',size:'10',mimeType:'image/jpeg',thumbnailLink:'https://lh3.googleusercontent.com/a=s220'}},
 record,photo,console};
vm.createContext(dctx);vm.runInContext(loader,dctx);
(async()=>{
 assert.equal(vm.runInContext('canHomeScreen(record,photo)',dctx),false);
 assert.equal(vm.runInContext('canHomeScreen(record,photo,1800)',dctx),true);
 assert.equal(await (await vm.runInContext('homeScreen(record,photo,null,1800,220)',dctx)).text(),'1800');
 assert.equal(receivedEdge,1800);assert.equal(downloads,0);
 mode='original';assert.equal(await (await vm.runInContext('homeScreen(record,photo,null,1800,220)',dctx)).text(),'1800');assert.equal(downloads,1);
 dctx.account='other';assert.equal(await vm.runInContext('homeScreen(record,photo,null,1800,220)',dctx),null);
 assert.equal(downloads,1);
 console.log('PASS: display pixel sizing, accessible stage icons, gray fade, card-wide Ambilight, Drive metadata-verified thumbnail and bounded original fallback, account rejection.');
})().catch(e=>{console.error(e);process.exitCode=1});

// 9.3.4: Snappy is display-sized independently of the masonry quality gate.
const imageLoader=fs.readFileSync(__dirname+'/image-loader.js','utf8');
const feedSizeCode=imageLoader.slice(imageLoader.indexOf('function previewPixels'),imageLoader.indexOf('function observeAlbumPreview'));
const sizeContext={getComputedStyle:()=>({objectFit:'contain'}),devicePixelRatio:3,Math};
vm.createContext(sizeContext);vm.runInContext(feedSizeCode,sizeContext);
assert.equal(vm.runInContext('feedDisplayEdge({getBoundingClientRect:()=>({width:400,height:600})},{ratio:2/3})',sizeContext),1920);
assert.equal(vm.runInContext('feedDisplayEdge({getBoundingClientRect:()=>({width:400,height:266.6667})},{ratio:1.5})',sizeContext),1280);
assert.equal(vm.runInContext('feedDisplayEdge({getBoundingClientRect:()=>({width:2000,height:3000})},{ratio:2/3})',sizeContext),4096);
assert(imageLoader.includes("void (e.feed?loadFeedOriginalNow(tile,e):loadGridOriginalNow(tile,e))"));
assert(imageLoader.includes("rootMargin:singleColumn?'0px':'160px 0px'"));
assert(imageLoader.includes("e.feedController?.abort()"));
assert(driveCode.includes('function canUpgradeGrid(){return false;}'));
const feedCode=driveCode.slice(driveCode.indexOf('async function feedScreen('),driveCode.indexOf('async function stackPreview('));
const dimensions=driveCode.slice(driveCode.indexOf('async function homeImageEdge('),driveCode.indexOf('async function homeScreen('));
const feedPhoto={name:'test.jpg',driveId:'photo',driveVersion:'1:10',thumb:new Blob(['220'])};
const feedRecord={id:'drive:owner:album',driveId:'album',driveAccount:'owner'};
let feedNetwork=true,feedCached=1440,feedRemote=1800,feedDownloads=0,feedMeta=0,savedEdges=[],painted=[],abortAtThumbnail=false,sessionAbort=new AbortController();
const feedCtx={Blob,Number,Math,URL,AbortController,document:{hidden:false},singleColumn:true,albumLanding:false,active:false,atHome:false,cacheRevision:0,ctx:{record:feedRecord,revision:0,abort:new AbortController()},allPhotos:[feedPhoto],belongs:()=>true,online:()=>feedNetwork,validId:()=>true,
 window:{BildraumMedia:{resize:async(_,edge)=>new Blob([String(edge)]),put:async(_,p,b)=>savedEdges.push(Number(await b.text()))},BildraumPrivate:{get:async()=>null}},
 BildraumRaw:{isRaw:()=>false,display:async b=>b},
 cachePreview:async()=>feedCached?new Blob([String(feedCached)]):null,
 createImageBitmap:async b=>({width:Number(await b.text()),height:Math.round(Number(await b.text())*0.67),close(){}}),
 thumbnailURL:m=>m.thumbnailLink,
 remoteThumb:async()=>{if(abortAtThumbnail)sessionAbort.abort();return new Blob([String(feedRemote)])},
 request:async(path,params)=>{if(params.alt){feedDownloads++;return new Blob(['0123456789'])}feedMeta++;return {id:'photo',parents:['album'],version:'1',size:'10',mimeType:'image/jpeg',thumbnailLink:'https://lh3.googleusercontent.com/a=s220'}},
 paint:async b=>{painted.push(Number(await b.text()));return true},makeThumb:async()=>{},pump(){},scheduleFill(){},setTimeout,clearTimeout,photo:feedPhoto,console};
vm.createContext(feedCtx);vm.runInContext(dimensions+feedCode,feedCtx);
(async()=>{
 await vm.runInContext('feedScreen(photo,1800,null,paint,220)',feedCtx);
 assert.deepEqual(painted,[1440,1800]);assert.equal(feedDownloads,0);assert.equal(feedMeta,1);
 painted=[];feedRemote=240;await vm.runInContext('feedScreen(photo,2400,null,paint,220)',feedCtx);
 assert.deepEqual(painted,[1440,2400]);assert.equal(feedDownloads,1);
 painted=[];feedNetwork=false;await vm.runInContext('feedScreen(photo,2400,null,paint,220)',feedCtx);
 assert.deepEqual(painted,[1440]);assert.equal(feedDownloads,1);
 painted=[];feedNetwork=true;feedCached=2400;await vm.runInContext('feedScreen(photo,2400,null,paint,220)',feedCtx);
 assert.deepEqual(painted,[2400]);assert.equal(feedMeta,2);
 painted=[];feedCached=220;abortAtThumbnail=true;feedCtx.signal=sessionAbort.signal;await vm.runInContext('feedScreen(photo,2400,signal,paint,220)',feedCtx);
 assert.deepEqual(painted,[]);assert.equal(feedDownloads,1);
 feedCtx.singleColumn=false;await vm.runInContext('feedScreen(photo,2400,null,paint,220)',feedCtx);
 assert.equal(feedMeta,3);
 console.log('PASS: independent Snappy display pixels, cached image first, sharper Drive thumbnail, original fallback, offline cache, sufficient cache avoiding network, aborted swipe, masonry unchanged.');
})().catch(e=>{console.error(e);process.exitCode=1});
