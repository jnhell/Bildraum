'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const welcome=require('./home-welcome.js'),home=require('./home-collections.js'),game=require('./home-folder-tag-game.js');
assert.equal(welcome.GREETINGS.length,5);for(const entries of welcome.GREETINGS)assert.equal(new Set(entries).size,10);
assert.deepEqual([0,5,11,15,18,23].map(welcome.period),[0,1,2,3,4,0]);assert(welcome.landscape({ratio:1.5}));assert(!welcome.landscape({ratio:.66}));assert(!welcome.landscape({ratio:1}));
assert.equal(welcome.pick([{key:'a'},{key:'b'}],'a',()=>0).key,'b');
assert.equal(home.railFormat(0,['landscape','portrait']),'landscape');assert.equal(home.railFormat(1,['landscape','portrait']),'portrait');assert.equal(home.railFormat(1,['landscape']),'landscape');assert.equal(home.railFormat(0,['square']),'square');
assert.deepEqual(home.prefs({order:['recent','favorites','top','frequent']}).order.slice(0,6),['recent','favorites','top','holo','game','frequent']);
assert.deepEqual(game.children({folders:[{id:'a',name:'A'},{id:'seen',name:'Seen'},{id:'private',name:'Private'},{id:'cache',name:'.Bildraum-Cache'}]},['Parent'],'owner',new Set(['seen']),id=>id.endsWith(':private')),[{id:'a',name:'A',path:['Parent','A']}]);
assert.equal(game.dates([{imageMediaMetadata:{time:'2024:07:04 12:00:00'}},{imageMediaMetadata:{time:'2025:04:01 15:00:00'}},{}]).known,2);
assert.equal(game.dates([{}]),null);
const html=fs.readFileSync(__dirname+'/index.html','utf8'),sw=fs.readFileSync(__dirname+'/sw.js','utf8');
assert(html.includes('id="brWelcomeGreeting"'));assert(html.includes('id="brWelcomeShuffle"'));assert(html.includes('id="brFolderTagGame"'));assert(html.indexOf('id="homeSearchToggle"')<html.indexOf('id="brContext"'));assert(sw.includes("'home-welcome.js'"));assert(sw.includes("'home-folder-tag-game.js'"));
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
 console.log('PASS: 50 greetings, time buckets, landscape-only welcome, section rhythm, new settings migration, gallery/Holo/game surfaces, nested folder traversal, full path, save and skip without touching hidden folders.');
}
run().catch(e=>{console.error(e);process.exitCode=1});
