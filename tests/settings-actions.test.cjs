const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('bildraum.css','utf8'),stacks=fs.readFileSync('stacks.js','utf8');
test('settings navigate to independent pages and restore the parent and scroll position',()=>{
 const make=(name,parent=null)=>{
  const attrs=new Set();
  const summary={textContent:name,addEventListener(){},focus(){}};
  return {open:false,hidden:false,scrollTop:0,parentElement:{closest:()=>parent},
   classList:{toggle:(key,on)=>on?attrs.add(key):attrs.delete(key),contains:key=>attrs.has(key)},
   querySelector:()=>summary};
 };
 const landing=make('Landingpage'),advanced=make('Erweitert'),storage=make('Lokaler Speicher',advanced),backup=make('Datensicherung',advanced);
 const scroll=make('root');scroll.querySelectorAll=()=>[landing,advanced,storage,backup];
 const title={},back={};
 const ctx=vm.createContext({$:id=>({settingsScroll:scroll,settingsPageTitle:title,settingsBack:back}[id]),closeSettingsInfo(){},BildraumHistory:{close:()=>false,enter(){}}});
 vm.runInContext(html.slice(html.indexOf('const settingsScroll='),html.indexOf('function setSettings(open,')),ctx);
 const run=cmd=>vm.runInContext(cmd,ctx);
 run('settingsPage()');
 assert.equal(title.textContent,'Einstellungen');assert.equal(back.hidden,true);
 assert.equal(advanced.classList.contains('settings-route-hidden'),false);
 assert.equal(storage.classList.contains('settings-route-hidden'),true);
 scroll.scrollTop=42;run('settingsPage(settingsGroups[1])');
 assert.equal(title.textContent,'Erweitert');assert.equal(landing.classList.contains('settings-route-hidden'),true);
 assert.equal(storage.classList.contains('settings-route-hidden'),false);
 scroll.scrollTop=24;run('settingsPage(settingsGroups[2])');
 assert.equal(title.textContent,'Lokaler Speicher');assert.equal(backup.classList.contains('settings-route-hidden'),true);
 assert.equal(storage.open,true);assert.equal(advanced.open,true);
 run('settingsBack()');assert.equal(title.textContent,'Erweitert');assert.equal(scroll.scrollTop,24);
 run('settingsBack()');assert.equal(title.textContent,'Einstellungen');assert.equal(scroll.scrollTop,42);
});
test('settings use solid surfaces, remove gap preview, reserve right column for switches',()=>{
 assert.doesNotMatch(html,/class="gap-preview"/);
 assert.match(css,/#filterPanel\{background:#121314;backdrop-filter:none/);
 assert.match(css,/label\.view-setting>input\{grid-column:3/);
 assert.match(css,/label\.view-setting\)>\.setting-info\{grid-column:2/);
});
test('file preparation accepts original blobs and labels offline previews',async()=>{
 const code=stacks.slice(stacks.indexOf(' async function fileFor('),stacks.indexOf(' async function asPng('));
 const ctx=vm.createContext({Blob,File,window:{},BildraumRaw:require('../raw-photo.js'),resolveScreen:async()=>'',resolveOriginal:async()=>'',fetch:async()=>({ok:true,blob:async()=>new Blob(['screen'],{type:'image/jpeg'})})});
 const fileFor=vm.runInContext(code+'\nfileFor',ctx);
 const original=await fileFor({name:'original.png',file:new Blob(['original'],{type:'image/png'})});
 assert.equal(original.name,'original.png');assert.equal(await original.text(),'original');
 const preview=await fileFor({name:'original.png',screenUrl:'blob:screen'});
 assert.equal(preview.name,'original-Vorschau.jpg');assert.equal(await preview.text(),'screen');
 await assert.rejects(fileFor({name:'missing.jpg'}),/Bilddatei fehlt/);
 const rawPreview=await fileFor({name:'P1.RW2',file:new Blob(['raw original']),url:'blob:screen'});assert.equal(rawPreview.name,'P1-Vorschau.jpg');assert.equal(await rawPreview.text(),'screen');
});
test('all views share the file menu and native share uses a prepared file',()=>{
 assert.match(stacks,/Gestures\.bindHold\(detailSurface,openDetailMenu/);
 assert.match(stacks,/bindHold\(tile, \(\) => openMenu\(photo,tile\)\)/);
 assert.match(stacks,/await navigator\.share\(\{files:\[file\]\}\)/);
 assert.match(stacks,/file=await fileFor\(photo\)/);
});
test('settings routes are connected to browser history rather than a separate back stack',()=>{
 assert.match(html,/BildraumHistory\.enter\('settings-page',restoreSettingsParent/);
 assert.match(html,/BildraumHistory\.close\('settings-page',restoreSettingsParent\)/);
 assert.match(html,/BildraumHistory\.closeTree\('settings',\(\)=>setSettings\(false,true\)\)/);
 assert.match(html,/BildraumHistory\.enter\('settings',\(\)=>setSettings\(false,true\)/);
});
test('refresh is accessible only in settings and landing hero has explicit home and random controls',()=>{
 const navigation=html.match(/<header id="navigation"[\s\S]*?<\/header>/)[0];
 const settings=html.match(/<section id="filterPanel"[\s\S]*?<\/section>/)[0];
 assert.doesNotMatch(navigation,/id="refresh"/);
 assert.match(settings,/id="refresh"/);
 assert.match(html,/id="albumHome"/);assert.match(html,/id="albumHeroShuffle"/);
 assert.match(html,/albumVisit\.heroPrevious=new Set\(albumHero/);
 assert.match(html,/albumVisit\.heroSeed=makeRandomSeed\(\)/);
 assert.match(html,/albumHome'\)\.onclick=\(\)=>\{window\.BildraumExplorer\?\.resetRoot\(\);goHome\(\)\}/);
});
test('Bildfokus is an independent App settings route, not a control in the advanced route wrapper',()=>{
 const settings=html.slice(html.indexOf('id="settingsScroll"'),html.indexOf('id="advancedSettings"'));
 const app=settings.slice(settings.indexOf('<p class="settings-section-label">App</p>'));
 // The route must be a sibling of the other App settings, never unscoped content.
 assert.match(app, /<\/details><details class="settings-group" id="focusSettings"><summary>[\s\S]*?<span>Bildfokus<\/span>[\s\S]*?<div class="settings-content"><label[^>]*for="focusMode"[^>]*>[\s\S]*?<select id="focusMode">[\s\S]*?<\/select>[\s\S]*?<\/div><\/details><details class="settings-group"><summary id="slideHeading">/);
 assert.equal((html.match(/id="focusMode"/g)||[]).length,1);
 assert.doesNotMatch(html,/<div class="settings-content advanced-content">\s*<div class="tag-filter-mode">/);
});
test('settings panel and inner pages move in the correct direction and reduce motion on request',async()=>{
 const motions=[];
 let reduced=false;
 function visual(){
  const attrs=new Set();
  return {hidden:false,inert:false,scrollTop:0,classList:{add:key=>attrs.add(key),remove:key=>attrs.delete(key),contains:key=>attrs.has(key)},
   animate(frames,options){let resolve;const motion={frames,options,finished:new Promise(r=>resolve=r),cancel(){this.cancelled=true},finish(){resolve()}};motions.push(motion);return motion;},
   removeAttribute(){},setAttribute(){},querySelectorAll:()=>[],remove(){this.removed=true}};
 }
 const panel=visual(),scroll=visual(),snapshot=visual();
 scroll.cloneNode=()=>snapshot;scroll.parentElement={append(){}};
 const ctx=vm.createContext({$:id=>({settingsScroll:scroll,filterPanel:panel}[id]),document:{documentElement:{}},
  getComputedStyle:()=>({getPropertyValue:()=>'',transform:'none'}),matchMedia:()=>({matches:reduced})});
 const start=html.indexOf('const settingsScroll='),end=html.indexOf('function settingsPage(');
 vm.runInContext(html.slice(start,end),ctx);
 const run=cmd=>vm.runInContext(cmd,ctx);
 run('prepareSettingsRouteMotion(false)()');
 assert.equal(motions[0].frames[1].transform,'translateX(-100%)');
 assert.equal(motions[1].frames[0].transform,'translateX(100%)');
 assert.equal(snapshot.inert,true);
 run('prepareSettingsRouteMotion(true)()');
 assert.equal(motions[2].frames[1].transform,'translateX(100%)');
 assert.equal(motions[3].frames[0].transform,'translateX(-100%)');
 motions[3].finish();await Promise.resolve();assert.equal(snapshot.removed,true);
 panel.hidden=true;run('setSettingsPanelVisibility(true)');
 assert.equal(panel.hidden,false);assert.equal(panel.inert,false);
 assert.equal(motions[4].frames[0].transform,'translateX(100%)');
 motions[4].finish();await Promise.resolve();
 run('setSettingsPanelVisibility(false)');
 assert.equal(panel.hidden,true);assert.equal(panel.inert,true);
 assert.equal(panel.classList.contains('settings-closing'),true);
 assert.equal(motions[5].frames[1].transform,'translateX(100%)');
 motions[5].finish();await Promise.resolve();assert.equal(panel.classList.contains('settings-closing'),false);
 reduced=true;run('setSettingsPanelVisibility(true)');run('prepareSettingsRouteMotion(false)');assert.equal(motions.length,6);
});
test('settings panel covers phone, stays narrow and right-aligned on tablet/desktop',()=>{
 assert.match(html,/<div id="settingsBackdrop" aria-hidden="true"><\/div><section id="filterPanel" role="dialog"/);
 assert.match(html,/<div class="settings-page-frame"><div class="settings-scroll" id="settingsScroll">/);
 assert.match(css,/#filterPanel\{\s*inset:0 0 0 auto;margin:0;width:100%/);
 assert.match(css,/@media\(min-width:768px\)\{\s*#filterPanel\{width:min\(var\(--side-panel-width\),100%\)/);
 assert.match(css,/#filterPanel\[hidden\]\.settings-closing\{display:flex!important;pointer-events:none\}/);
});

test('credit fills the remaining settings space, advanced group stays rounded and file actions stay closed',()=>{
 assert.match(css,/settings-scroll>.settings-credit\{flex:0 0 auto;margin: auto/);
 assert.match(css,/settings-group:has\(\+\.settings-credit\).*border-radius:0 0 14px 14px/);
 assert.match(stacks,/files.section.open=false/);
 assert.doesNotMatch(stacks,/files.section.open=true|Bildfokus ändern|Bildfokus setzen/);
 assert.match(css,/stack-menu-options\{gap:12px\}/);
 const reset=html.match(/className='grid-filter-icon grid-filter-reset'[\s\S]*?<path d="([^"]+)"/)[1];
 assert.ok(html.includes('id="spectrumBack"'));
 assert.equal(html.match(/id="spectrumBack"[^>]*><svg[^>]*><path d="([^"]+)"/)[1],reset);
});

test('grid long press opens photo actions for single photos and stack covers without opening detail',()=>{
 const gestures=fs.readFileSync('gestures.js','utf8');
 const read=(start,end)=>stacks.slice(stacks.indexOf(start),stacks.indexOf(end,stacks.indexOf(start)));
 function element(){
  return {isConnected:true,children:[],dataset:{},style:{},setAttribute(){},append(node){this.children.push(node)}};
 }
 const photo={key:'cover',name:'cover.jpg',url:'blob:cover'},member={key:'other',thumb:new Blob(['preview']),url:'blob:other'};
 const group={stack:{id:'s'},members:[photo,member]};
 for(const stack of [null,group]){
  let opens=0,taps=0;const tasks=new Map(),dialog={open:false};
  const context=vm.createContext({window:{addEventListener(){}},document:{hidden:false,addEventListener(){},createElement:element},
   setTimeout:(fn,delay)=>{tasks.set(delay,fn);return delay},clearTimeout:id=>tasks.delete(id),
   grid:{inert:false},active:false,selecting:false,dialog,gridTilePointer:true,suppressReleaseClick:false,
   configureSelection:()=>false,image:()=>element(),layerImages:new WeakMap(),Blob,
   openMenu:(p,t)=>{assert.equal(p,photo);assert.ok(t.isConnected);opens++;dialog.open=true;}});
  vm.runInContext(gestures+read(' function bindHold(',' // Detail uses')+read(' function tileControl(',' function showDialog('),context);
  const tile=element();tile.onclick=()=>taps++;
  context.tileControl(tile,photo,stack);
  const pointer={pointerId:1,isPrimary:true,button:0,clientX:50,clientY:100},click={detail:1};
  tile.onpointerdown(pointer);tile.onpointerup(pointer);tile.onclick(click);
  assert.equal(taps,1);assert.equal(opens,0);
  tile.onpointerdown(pointer);tasks.get(450)();tile.onpointerup(pointer);tile.onclick(click);
  assert.equal(taps,1);assert.equal(opens,1);
  // A modal opened on hold cannot be bypassed by an additional synthetic click.
  tile.onclick({detail:0});assert.equal(taps,1);
  dialog.open=false;tile.onpointerdown(pointer);tile.oncontextmenu({pointerType:'touch',preventDefault(){}});
  tile.onpointerup(pointer);tile.onclick(click);assert.equal(opens,2);assert.equal(taps,1);
  dialog.open=false;tile.onkeydown({key:'F10',shiftKey:true,preventDefault(){}});
  assert.equal(opens,3);assert.equal(taps,1);
  dialog.open=false;tile.onpointerdown(pointer);tile.onpointerup(pointer);tile.onclick(click);
  assert.equal(taps,2);
 }
});

test('Bildaktionen use opaque surfaces and a non-glassy heading matching other overlays',()=>{
 assert.match(css,/#photoStacksDialog\{[^}]*background:var\(--chrome-panel,#121314\)[^}]*backdrop-filter:none/);
 assert.match(css,/#photoStacksDialog \.stack-menu-group,#photoStacksDialog \.stack-menu-standalone\{background:var\(--chrome-surface,#202123\)/);
 assert.match(css,/\.stack-dialog-heading\{[^}]*background:var\(--chrome-panel,#121314\)[^}]*backdrop-filter:none/);
 assert.doesNotMatch(css,/#photoStacksDialog(?: \.stack-dialog-heading)?\{background:rgba/);
});
