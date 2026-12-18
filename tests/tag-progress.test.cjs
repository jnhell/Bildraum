const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
const between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
test('manual tag mode returns to the view that opened it',()=>{
 const calls=[],button={focus:()=>calls.push('focus')},ctx=vm.createContext({
  active:true,settling:false,currentFolderId:'album',tagMode:false,tagModeReturn:null,detailReview:null,
  window:{BildraumStacks:{closeStrip(){}}},ratingPanel:{hidden:true},
  $:()=>button,setTagWork(on){ctx.tagMode=on;calls.push(on?'open':'close');if(!on)ctx.tagModeReturn=null;},
  setMenu:()=>calls.push('menu'),updateRatingPanel:()=>calls.push('rating'),returnFromDetail:origin=>calls.push(origin),finishDetailReview:()=>calls.push('round')
 });
 vm.runInContext(between('function startTagMode(','$(\'tagModeAction\').onclick='),ctx);
 for(const origin of ['grid','feed','landing']){
  ctx.tagMode=false;calls.length=0;ctx.startTagMode(origin);ctx.finishTagMode();
  assert.equal(calls.at(-1),origin);
 }
 ctx.tagMode=false;calls.length=0;ctx.startTagMode('detail');ctx.finishTagMode();
 assert.deepEqual(calls,['open','focus','close','menu','rating','focus']);
 assert.equal(ctx.ratingPanel.hidden,false);
 ctx.detailReview={task:{group:'category'}};ctx.finishTagMode();assert.equal(calls.at(-1),'round');
 assert.ok(!html.includes('id="tagSub"'));assert.ok(html.includes('kind===\'tag\'){if(currentFolderId)startTagMode(\'detail\')'));
});
test('category progress counts photos, not multiple tags and not other categories',()=>{
 const items=[{tags:['a','b']},{tags:['c']},{tags:[]},{tags:['b','c']}];
 const ctx=vm.createContext({allPhotos:items,tagRecord:()=>({tagGroupOf:{a:'x',b:'x',c:'y'}}),tagsOf:p=>p.tags});
 vm.runInContext(between('function albumTaskDone(','function renderCategoryProgress('),ctx);
 assert.deepEqual({...ctx.categoryProgress({group:'x'})},{total:4,tagged:2,remaining:2});
 assert.deepEqual({...ctx.categoryProgress({group:'y'})},{total:4,tagged:2,remaining:2});
});
test('today counts only newly assigned photo tags, preserves reloads and resets at local midnight',()=>{
 const storage=new Map(),fixture=()=>{
  const ctx=vm.createContext({localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},metadataKey:p=>p.key});
  vm.runInContext(between('const tagActivityKey=','function savePhotoTag('),ctx);
  return ctx;
 };
 let c=fixture(),record={images:{}},p={key:'p'};
 c.writePhotoTags(record,p,['a','b']);c.writePhotoTags(record,p,['a','b']);c.writePhotoTags(record,p,['a']);c.writePhotoTags(record,p,['a','c']);
 assert.equal(c.todayTagActivity(),3);
 c=fixture();assert.equal(c.todayTagActivity(),3);
 const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
 assert.equal(c.todayTagActivity(tomorrow),0);
 c.recordTagActivity(2,tomorrow);assert.equal(c.todayTagActivity(tomorrow),2);
});
test('private storage is part of local storage settings and both sizes have their own output',()=>{
 const cache=between('id="cacheHeading"','</details>');
 for(const id of ['privateAlbumSettings','folderCacheSize','cacheSize','privateAlbumSave'])assert.ok(cache.includes('id="'+id+'"'),id);
});
