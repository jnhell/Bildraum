const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('explorer.css','utf8'),js=fs.readFileSync('explorer.js','utf8');
test('mobile Fotodock is horizontal and opaque while expanded favorites and Drive use their existing list layout',()=>{
 assert.match(html,/id="homeDockToggle"[^>]*aria-controls="recentList"[^>]*aria-expanded="false"/);
 assert.match(css,/body\.home #homeLower\{background:#16171b;backdrop-filter:none/);
 assert.match(css,/#empty:not\(\.stage-drive-view\):not\(\.dock-expanded\) #recentList\{[^}]*display:flex;[^}]*overflow-x:auto/);
 assert.match(css,/#empty\.dock-expanded #homeDockToggle\{order:-1/);
 assert.match(html,/if\(compact\)\{setHomeDockExpanded\(true\);g\.open=true\}/);
 assert.match(html,/if\(hiddenExpanded&&!loading\)/);
});
test('Fotodock toggle preserves hidden access and returns to a compact layout',()=>{
 const dock={scrollTop:99,classList:{toggle:(k,v)=>dock[k]=v}};
 const toggle={hidden:true,attributes:{},setAttribute(k,v){this.attributes[k]=v},querySelector(){return this.label||(this.label={})}};
 const fakeList={children:[{}],querySelectorAll:()=>[]};
 const elements={empty:dock,homeDockToggle:toggle,recentList:fakeList};
 const ctx=vm.createContext({hiddenExpanded:false,homeDockExpanded:false,loading:false,homeDockMedia:{matches:true},$:id=>elements[id],window:{BildraumExplorer:{isDriveView:()=>false}}});
 vm.runInContext(html.slice(html.indexOf('function isCompactHomeDock()'),html.indexOf("$('homeDockToggle').onclick=")),ctx);
 ctx.setHomeDockExpanded(true);assert.equal(dock['dock-expanded'],true);assert.equal(dock.scrollTop,0);assert.equal(toggle.attributes['aria-expanded'],'true');assert.equal(toggle.label.textContent,'Zurück zum Fotodock');
 ctx.setHomeDockExpanded(false);assert.equal(dock['dock-expanded'],false);assert.equal(ctx.isCompactHomeDock(),true);
 ctx.hiddenExpanded=true;ctx.syncHomeDock();assert.equal(dock['dock-expanded'],true);assert.equal(toggle.hidden,true);assert.equal(ctx.isCompactHomeDock(),false);
});
test('favorite with both images and subfolders can explicitly browse its Drive catalog, independent of photo count',()=>{
 const rootEntry={id:'root',name:'Meine Ablage'},record={id:'drive:account:branch',driveId:'branch',driveAccount:'account',name:'Reisen',count:18};let next,notice;
 const ctx=vm.createContext({loading:false,atHome:true,albumHidden:()=>false,drive:{explorerConnected:()=>true,explorerOwner:()=>'account'},rootEntry,push:r=>next=r,navNotice:s=>notice=s});
 vm.runInContext(js.slice(js.indexOf(' function openFavoriteFolder('),js.indexOf(' function resetRoot(')),ctx);
 ctx.openFavoriteFolder(record);assert.equal(next.tab,'drive');assert.equal(next.path[1].id,'branch');assert.equal(next.path[1].name,'Reisen');
 next=null;ctx.albumHidden=()=>true;ctx.openFavoriteFolder(record);assert.equal(next,null);
 ctx.albumHidden=()=>false;ctx.drive.explorerConnected=()=>false;ctx.openFavoriteFolder(record);assert.equal(next,null);assert.match(notice,/Google-Konto/);
 assert.match(html,/browse\.onclick=\(\)=>void window\.BildraumExplorer\?\.openFavoriteFolder\(r\)/);
});
