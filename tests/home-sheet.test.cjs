const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../home-sheet.js');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('explorer.css','utf8'),explorer=fs.readFileSync('explorer.js','utf8'),script=fs.readFileSync('home-sheet.js','utf8');
test('mobile sheet fits available screen height on narrow and short devices and has two detents',()=>{
 for(const h of [90,200,300,480,720,1024]){const b=core.limits(h);assert.ok(b.rest>=0&&b.rest<=b.max&&b.max<=h)}
 assert.deepEqual(core.limits(720),{rest:382,max:720});assert.equal(core.settle('rest',60,442,core.limits(720)),'expanded');assert.equal(core.settle('expanded',-60,660,core.limits(720)),'rest');assert.equal(core.settle('rest',4,386,core.limits(720)),'rest');
});
test('phone navigation is a vertically scrollable opaque sheet, tablet preserves existing rail',()=>{
 assert.match(html,/id="homeSheetHandle"[^>]*aria-controls="homeSheetContent"/);
 assert.match(html,/id="homeSheetContent"><div id="pwaHomeUpdate"/);
 assert.match(css,/body\.home #homeLower\{background:#16171b;backdrop-filter:none/);
 assert.match(css,/#homeSheetContent\{display:block;[^}]*overflow-y:auto;overflow-x:hidden/);
 assert.match(css,/#empty #recentList\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.doesNotMatch(html+css,/homeDockToggle|dock-expanded|dock-card-width/);
 assert.match(explorer,/wide\.matches\?\$\('homeLower'\):\$\('homeSheetContent'\)/);
 assert.match(explorer,/BildraumHomeSheet\?\.setView\(tab\)/);
 assert.match(html,/toggle\.onclick=\(\)=>\{g\.open=!g\.open;setLibraryGroupOpen/);
 assert.match(html,/if\(hiddenExpanded&&!loading\)/);
});
function fixture(){
 const events=new Map(),attrs=new Map(),styles=new Map(),classes=new Set();let capture=null,mediaHandler=null;
 const empty={clientHeight:844},identity={offsetHeight:48};
 const handle={addEventListener:(k,fn)=>events.set(k,fn),setAttribute:(k,v)=>attrs.set(k,v),setPointerCapture:id=>capture=id,hasPointerCapture:id=>capture===id,releasePointerCapture:()=>capture=null};
 const sheet={style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},getBoundingClientRect:()=>({height:parseFloat(styles.get('--home-sheet-height'))||390})};
 const phone={matches:true,addEventListener:(k,fn)=>mediaHandler=fn};
 const doc={getElementById:id=>({empty,homeLower:sheet,homeIdentity:identity,homeSheetHandle:handle})[id]};
 const win={document:doc,matchMedia:()=>phone,getComputedStyle:()=>({paddingTop:'4px',paddingBottom:'56px'}),requestAnimationFrame:fn=>{fn();return 1},cancelAnimationFrame(){},addEventListener(){}};
 vm.runInContext(script,vm.createContext({window:win}));
 return {win,attrs,styles,classes,phone,mediaHandler,fire:(type,y=0,id=1)=>events.get(type)?.({pointerId:id,button:0,clientY:y,preventDefault(){}}),height:()=>parseInt(styles.get('--home-sheet-height'))};
}
test('tap, drag, scroll container, and Drive tab preserve the intended sheet state',()=>{
 const f=fixture(),api=f.win.BildraumHomeSheet,rest=f.height();assert.equal(rest,390);assert.equal(f.attrs.get('aria-expanded'),'false');
 f.fire('click');assert.equal(f.height(),736);assert.equal(f.attrs.get('aria-expanded'),'true');
 f.fire('click');assert.equal(f.height(),rest);
 f.fire('pointerdown',600);f.fire('pointermove',500);assert.equal(f.height(),490);assert.ok(f.classes.has('sheet-dragging'));f.fire('pointerup',500);assert.equal(f.height(),736);f.fire('click');assert.equal(f.height(),736);assert.ok(!f.classes.has('sheet-dragging'));
 f.fire('pointerdown',100);f.fire('pointermove',210);f.fire('pointerup',210);assert.equal(f.height(),rest);f.fire('click');assert.equal(f.height(),rest);
 api.setView('drive');assert.equal(f.height(),736);api.setView('favorites');assert.equal(f.height(),rest);
 api.expand();api.setView('drive');api.setView('favorites');assert.equal(f.height(),736);api.reset();assert.equal(f.height(),rest);
 f.phone.matches=false;f.mediaHandler();assert.equal(f.styles.has('--home-sheet-height'),false);
});
test('cancelled gesture reverts to prior detent and does not accidentally toggle',()=>{
 const f=fixture(),rest=f.height();f.fire('pointerdown',600);f.fire('pointermove',300);assert.ok(f.height()>rest);f.fire('pointercancel',300);assert.equal(f.height(),rest);f.fire('click');assert.equal(f.height(),rest);
});
test('favorite with both images and subfolders can directly browse Drive folder structure',()=>{
 const rootEntry={id:'root',name:'Meine Ablage'},record={id:'drive:account:branch',driveId:'branch',driveAccount:'account',name:'Reisen',count:18};let next,notice;
 const ctx=vm.createContext({loading:false,atHome:true,albumHidden:()=>false,drive:{explorerConnected:()=>true,explorerOwner:()=>'account'},rootEntry,push:r=>next=r,navNotice:s=>notice=s});
 vm.runInContext(explorer.slice(explorer.indexOf(' function openFavoriteFolder('),explorer.indexOf(' function resetRoot(')),ctx);
 ctx.openFavoriteFolder(record);assert.equal(next.tab,'drive');assert.equal(next.path[1].id,'branch');assert.equal(next.path[1].name,'Reisen');
 next=null;ctx.albumHidden=()=>true;ctx.openFavoriteFolder(record);assert.equal(next,null);ctx.albumHidden=()=>false;ctx.drive.explorerConnected=()=>false;ctx.openFavoriteFolder(record);assert.equal(next,null);assert.match(notice,/Google-Konto/);
});
