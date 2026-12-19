const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const read=f=>require('node:fs').readFileSync(f,'utf8');
function app(){
 const ctx=vm.createContext({
  window:{},document:{addEventListener(){}},selectionEpoch:4,innerWidth:390,innerHeight:800,
  singleColumn:false,active:false,atHome:false,albumLanding:false,gridDetail:null,
  grid:{clientWidth:390},imageGap:3,dateToggle:{checked:false},sort:{value:'name'},
  dateSortSource:{value:'capture'},gridSimilarityFilter:null,gridPaletteFilter:null,gridTimeRange:null,
  tileMap:new Map(),gridOriginals:new Map(),photos:[],tagsOf:p=>p.tags,ratingOf:p=>p.rating,
  updates:[],syncGridSkeleton(){},updateTileTagIndicator:(tile,p,i)=>ctx.updates.push(i)
 });
 for(const path of ['detail-navigation.js','image-loader.js','grid-layout.js'])vm.runInContext(read(path),ctx);
 return ctx;
}
test('return to same tile preserves partial offset, other views fall back to centering',()=>{
 const c=app();
 c.rememberPosition({isConnected:true,getBoundingClientRect:()=>({top:-30,bottom:120})},'A','grid');
 const anchor=vm.runInContext('returnAnchor',c);
 assert.equal(c.returnOffset(anchor,'A'),-30);
 assert.equal(c.returnOffset(anchor,'B'),null);
 c.singleColumn=true;assert.equal(c.returnOffset(anchor,'A'),null);
 c.singleColumn=false;c.innerWidth=800;assert.equal(c.returnOffset(anchor,'A'),null);
 c.innerWidth=390;c.selectionEpoch++;assert.equal(c.returnOffset(anchor,'A'),null);
});
test('visible preview before offscreen preview, FIFO fallback',()=>{
 const c=app(),tile=top=>({getBoundingClientRect:()=>({top,bottom:top+50,left:0,right:60})});
 const q=new Map([[tile(-60),1],[tile(840),2],[tile(60),3]]);
 assert.equal(c.nextPreview(q)[1],3);
 q.delete([...q.keys()][2]);assert.equal(c.nextPreview(q)[1],1);
});
function album(){
 const c=app();
 for(let i=0;i<1500;i++){
  const p={key:String(i),url:'url'+i,ratio:1,tags:[],rating:0};
  const tile={isConnected:true,style:{aspectRatio:'1'},dataset:{tagCount:'0',baseLabel:c.tileLabel(p,i)}};
  c.photos.push(p);c.tileMap.set(p.key,tile);c.gridOriginals.set(tile,{p,im:{getAttribute:()=>p.url}});
 }
 vm.runInContext('lastLayout=layoutContext()',c);return c;
}
test('only two changed labels among 1,500 tiles are updated',()=>{
 const c=album();c.photos[15].rating=5;c.photos[1300].tags.push('test');
 assert.equal(c.refreshUnchangedGrid(),true);assert.deepEqual(c.updates,[15,1300]);
});
test('fallback for filter, order, geometry, stacks and ratio changes',()=>{
 for(const change of [c=>c.photos.pop(),c=>c.photos.reverse(),c=>c.grid.clientWidth++,c=>c.window.BildraumStacks={entries:()=>[{group:{}}]},c=>c.photos[100].ratio=2]){
  const c=album();c.photos[0].rating=4;change(c);
  assert.equal(c.refreshUnchangedGrid(),false);assert.equal(c.updates.length,0);
 }
});
test('shared scripts compile together',()=>{
 const inline=read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
 new vm.Script(['detail-navigation.js','grid-layout.js','image-loader.js','metadata.js'].map(read).join('\n')+'\n'+inline);
});

test('preview cleanup preserves active images without scanning the full grid',()=>{
 const c=app(),used={},unused={},dropped=[];
 Object.assign(c,{preloaded:new Map(),morphRetained:null,albumHero:null,fullURLPhotos:new Set([used,unused]),
  dropFullURL:p=>dropped.push(p),used});
 c.gridOriginals.values=()=>{throw Error('full scan')};
 const entry=vm.runInContext('const entry={p:used,full:true};livePreviews.add(entry);entry',c);
 c.pruneFull();assert.equal(dropped.length,1);assert.equal(dropped[0],unused);
 c.unloadGridOriginal(entry);c.pruneFull();assert.equal(dropped[1],used);
});

function historyApp(){
 const states=[];let cursor=0,pop;
 const history={
  replaceState(state){states[cursor]=this.state=state},
  pushState(state){states.splice(++cursor,states.length,state);this.state=state},
  go(delta){cursor+=delta;this.state=states[cursor];pop({state:this.state})}
 };
 const ctx=vm.createContext({history,window:{addEventListener:(_,fn)=>pop=fn}});
 const api=vm.runInContext(read('screen-history.js')+'\nBildraumHistory',ctx);
 return {api,history};
}
test('back from detail returns to tag game, then album without skipping a level',()=>{
 const {api,history}=historyApp(),steps=[];
 api.enter('album',()=>steps.push('home'));
 api.enter('tag-game',()=>steps.push('album'));
 api.enter('detail',()=>steps.push('game'));
 history.go(-1);assert.deepEqual(steps,['game']);assert.ok(api.includes('tag-game'));
 history.go(-1);assert.deepEqual(steps,['game','album']);assert.ok(api.includes('album'));
 assert.equal(api.close('tag-game'),false);
});
test('in-app close consumes a single history entry and does not replay the back handler',()=>{
 const {api,history}=historyApp(),steps=[];
 api.enter('album',()=>steps.push('home'));
 api.enter('tag-game',()=>steps.push('replay'));
 api.enter('detail',()=>steps.push('replay'));
 api.close('detail',()=>steps.push('game'));
 api.close('tag-game',()=>steps.push('album'));
 history.go(-1);assert.deepEqual(steps,['game','album','home']);
});

test('system back leaves settings subpages one at a time and restores the original screen',()=>{
 for(const origin of ['album','album-grid','gallery-mode','detail']){
  const {api,history}=historyApp();const visited=[];
  api.enter(origin,()=>visited.push('home'));
  api.enter('settings',()=>visited.push(origin),()=>visited.push('settings'));
  api.enter('settings-page',()=>visited.push('settings'),()=>visited.push('advanced'));
  api.enter('settings-page',()=>visited.push('advanced'),()=>visited.push('storage'));
  history.go(-1);history.go(-1);history.go(-1);
  assert.deepEqual(visited,['advanced','settings',origin]);
  assert.ok(api.includes(origin));assert.ok(!api.includes('settings'));
  history.go(1);history.go(1);
  assert.deepEqual(visited,['advanced','settings',origin,'settings','advanced']);
 }
});
test('Done closes the entire settings tree without consuming the gallery history entry',()=>{
 const {api,history}=historyApp(),visited=[];
 api.enter('album',()=>visited.push('home'));
 api.enter('album-grid',()=>visited.push('album'));
 api.enter('settings',()=>visited.push('unexpected root'));
 api.enter('settings-page',()=>visited.push('unexpected page'));
 api.enter('settings-page',()=>visited.push('unexpected child'));
 assert.equal(api.closeTree('settings',()=>visited.push('grid')),true);
 assert.deepEqual(visited,['grid']);assert.ok(api.includes('album-grid'));
 assert.ok(!api.includes('settings'));
 history.go(-1);assert.deepEqual(visited,['grid','album']);
});
