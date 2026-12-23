const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const C=require('../staging-v9/explorer-core');
const root={id:'root',name:'Meine Ablage'},a={id:'a',name:'2026'},b={id:'b',name:'Winter'},leaf={id:'leaf',name:'Schnee'};
function harness(){
 const ids=new Map(),events=new Map(),states=[{}];let pos=0,opened=null,connected=true;
 const on=(key,fn)=>{if(!events.has(key))events.set(key,[]);events.get(key).push(fn)};
 class El{
  constructor(){this.children=[];this.hidden=false;this.scrollTop=0;this.attributes=new Map();this.classList={toggle(){},add(){}};this.style={};}
  append(...x){this.children.push(...x)} replaceChildren(){this.children=[]}
  setAttribute(k,v){this.attributes.set(k,v)} getAttribute(k){return this.attributes.get(k)}
  toggleAttribute(k,v){if(v)this.attributes.set(k,'');else this.attributes.delete(k)}
  insertAdjacentHTML(){} addEventListener(){} getAnimations(){return []} animate(){}
  querySelector(){return new El()}
 }
 const $=id=>{if(!ids.has(id))ids.set(id,new El());return ids.get(id)};
 const ctx={console,$,BildraumExplorerCore:C,crypto:{randomUUID:()=> 'session'},navigator:{onLine:true},matchMedia:()=>({matches:false}),document:{hidden:false,createElement:()=>new El(),addEventListener(){}},addEventListener:on,
  history:{get state(){return states[pos]},replaceState:s=>states[pos]=s,pushState:s=>{states.splice(++pos,states.length,s)},go:n=>{pos+=n;queueMicrotask(()=>events.get('popstate').forEach(fn=>fn({state:states[pos]})))}},
  localStorage:{getItem:()=>null,setItem(){}},AbortController,recentReady:Promise.resolve(),recentFolders:[],atHome:true,loading:false,artworkSignature:'',hiddenExpanded:false,
  albumHidden:()=>false,albumExcluded:()=>false,renderRecents(){},navNotice(){},setTimeout:()=>1,clearTimeout(){},requestAnimationFrame:fn=>{queueMicrotask(fn);return 1},cancelAnimationFrame(){},
  openRecent(r){opened=r},BildraumDrive:{explorerConnected:()=>connected,explorerOwner:()=> 'account',explorerCanWarm:()=>false,connectExplorer(){connected=true},peekCatalog:()=>null,
   inspectCatalog:async(f)=>({...f,owner:'account',folders:f.id==='root'?[a]:f.id==='a'?[b]:f.id==='b'?[leaf]:[],length:f.id==='leaf'?2:0,type:f.id==='leaf'?'album':'branch'}),
   openCatalog:async f=>{opened=f;ctx.BildraumExplorer.beforeAlbum();ctx.loading=true;vm.runInContext("BildraumHistory.enter('album',()=>{loading=false;atHome=true;BildraumExplorer.onHome()})",ctx);ctx.atHome=false;ctx.loading=false}
  }
 };
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(fs.readFileSync('screen-history.js','utf8'),ctx);
 vm.runInContext(fs.readFileSync('staging-v9/explorer.js','utf8'),ctx);
 return {ctx,$,opened:()=>opened,back:()=>ctx.history.go(-1),forward:()=>ctx.history.go(1)};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('beta explorer restores exact parent and scroll after photo album and native Back; Favorites is a separate history view',async()=>{
 const h=harness();await tick();
 assert.equal(h.$('driveExplorer').hidden,true);
 h.$('empty').scrollTop=123;
 h.$('homeDriveTab').onclick();await tick();
 assert.equal(h.$('driveExplorer').hidden,false);assert.equal(h.$('explorerTitle').textContent,'Meine Ablage');
 h.$('empty').scrollTop=27;
 h.$('explorerFolders').children[0].children[0].onclick();await tick();
 assert.equal(h.$('explorerTitle').textContent,'2026');
 h.$('empty').scrollTop=45;
 h.$('explorerFolders').children[0].children[0].onclick();await tick();
 assert.equal(h.$('explorerTitle').textContent,'Winter');
 h.$('empty').scrollTop=90;
 h.$('explorerFolders').children[0].children[0].onclick();await tick();
 assert.equal(h.opened().id,'leaf');assert.equal(h.ctx.BildraumExplorer.returnScreen(),'drive-explorer:root/a/b');
 h.back();await tick();assert.equal(h.$('explorerTitle').textContent,'Winter');assert.equal(h.$('empty').scrollTop,90);
 h.back();await tick();assert.equal(h.$('explorerTitle').textContent,'2026');assert.equal(h.$('empty').scrollTop,45);
 h.back();await tick();assert.equal(h.$('explorerTitle').textContent,'Meine Ablage');assert.equal(h.$('empty').scrollTop,27);
 h.back();await tick();assert.equal(h.$('driveExplorer').hidden,true);assert.equal(h.$('empty').scrollTop,123);
 h.forward();await tick();assert.equal(h.$('explorerTitle').textContent,'Meine Ablage');assert.equal(h.$('driveExplorer').hidden,false);
});

test('home library has one primary add action on Favorites, and preserves navigation state and history',async()=>{
 const h=harness();await tick();
 assert.equal(h.$('homeLibraryHeader').hidden,false);
 assert.equal(h.$('entryActions').hidden,false);
 assert.equal(h.$('homeFavoritesTab').getAttribute('aria-current'),'page');
 h.$('homeDriveTab').onclick();await tick();
 assert.equal(h.$('homeLibraryHeader').hidden,false);
 assert.equal(h.$('entryActions').hidden,true);
 assert.equal(h.$('homeDriveTab').getAttribute('aria-current'),'page');
 assert.equal(h.$('homeFavoritesTab').getAttribute('aria-current'),undefined);
 h.$('homeFavoritesTab').onclick();await tick();
 assert.equal(h.$('entryActions').hidden,false);
 assert.equal(h.$('homeFavoritesTab').getAttribute('aria-current'),'page');
 h.ctx.loading=true;h.ctx.BildraumExplorer.syncVisibility();assert.equal(h.$('homeLibraryHeader').hidden,true);
});
test('add action opens a native modal; folder organization is not confused with importing a device folder',()=>{
 const html=fs.readFileSync('staging-v9.html','utf8'),css=fs.readFileSync('staging-v9/explorer.css','utf8');
 const header=html.slice(html.indexOf('id="homeLibraryHeader"'),html.indexOf('id="firstUseHint"'));
 const menu=html.slice(html.indexOf('<dialog id="albumSource"'),html.indexOf('<dialog id="libraryDialog"'));
 assert.equal((header.match(/id="createAlbum"/g)||[]).length,1);
 assert.doesNotMatch(header,/id="createLibraryFolder"/);
 assert.match(header,/aria-haspopup="dialog"/);
 assert.match(menu,/id="chooseFiles"[\s\S]*?Fotos importieren/);
 assert.match(menu,/id="chooseFolder"[\s\S]*?Geräteordner importieren/);
 assert.match(menu,/id="createLibraryFolder"[\s\S]*?Ordner erstellen/);
 assert.match(menu,/Favoriten in Bildraum organisieren/);
 assert.match(html,/for\(const id of \['chooseFiles','chooseFolder','chooseDrive','createLibraryFolder'\]\)\$\(id\).addEventListener\('click',\(\)=>\$\('albumSource'\).close/);
 assert.match(css,/#empty #albumSource\.add-library-sheet\[open\]/);
 assert.match(css,/min-height:48px/);
});

test('sticky header opacity increases with proximity; pinned background is absolutely opaque',()=>{
 const js=fs.readFileSync('staging-v9/explorer.js','utf8'),css=fs.readFileSync('staging-v9/explorer.css','utf8'),env=vm.createContext({});
 vm.runInContext(js.slice(js.indexOf('function headerOpacity('),js.indexOf('let headerFrame=')),env);
 assert.equal(env.headerOpacity(20,0),0);
 assert.equal(env.headerOpacity(120,50),0);
 assert.ok(env.headerOpacity(20,100)>env.headerOpacity(60,60));
 assert.equal(env.headerOpacity(0,200),1);
 assert.equal(env.headerOpacity(1,1),1);
 assert.match(css,/#empty #homeLibraryHeader\.is-pinned\{\s*background-color:#16171b;/);
});
test('album breadcrumbs return to the real Drive parent or root without leaving the app',async()=>{
 const h=harness();await tick();
 vm.runInContext("function goHome(){if(BildraumHistory.backTo(BildraumExplorer.returnScreen(),goHome))return;atHome=true;loading=false;BildraumExplorer.onHome()}",h.ctx);
 assert.deepEqual(Array.from(h.ctx.BildraumExplorer.albumCrumbs(),c=>c.label),['Favoriten']);
 h.$('homeDriveTab').onclick();await tick();
 h.$('explorerFolders').children[0].children[0].onclick();await tick();
 h.$('explorerFolders').children[0].children[0].onclick();await tick();
 h.$('explorerFolders').children[0].children[0].onclick();await tick();
 assert.equal(h.opened().id,'leaf');
 assert.deepEqual(Array.from(h.ctx.BildraumExplorer.albumCrumbs(),c=>c.label),['Google Drive','2026','Winter']);
 h.ctx.BildraumExplorer.openAlbumCrumb(0);await tick();await tick();
 assert.equal(h.ctx.atHome,true);assert.equal(h.$('explorerTitle').textContent,'Meine Ablage');
 assert.equal(h.ctx.BildraumExplorer.returnScreen(),'drive-explorer:root');
 h.back();await tick();assert.equal(h.$('driveExplorer').hidden,true);
});
