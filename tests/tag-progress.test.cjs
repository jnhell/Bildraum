const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
const between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
test('manual tag mode returns to the view that opened it',()=>{
 const calls=[],button={focus:()=>calls.push('focus')},ctx=vm.createContext({
  active:true,settling:false,currentFolderId:'album',photos:[{}],index:0,tagMode:false,tagModeReturn:null,detailReview:null,
  window:{BildraumStacks:{closeStrip(){}}},ratingPanel:{hidden:true},
  $:()=>button,setTagWork(on){ctx.tagMode=on;calls.push(on?'open':'close');if(!on)ctx.tagModeReturn=null;},
  setMenu:()=>calls.push('menu'),updateRatingPanel:()=>calls.push('rating'),returnFromDetail:origin=>calls.push(origin),finishDetailReview:()=>calls.push('round')
 });
 vm.runInContext(between('function startTagMode(','$(\'tagModeDone\').onclick='),ctx);
 for(const origin of ['grid','feed','landing']){
  ctx.tagMode=false;calls.length=0;ctx.startTagMode(origin);ctx.finishTagMode();
  assert.equal(calls.at(-1),origin);
 }
 ctx.tagMode=false;calls.length=0;ctx.startTagMode('detail');ctx.finishTagMode();
 assert.deepEqual(calls,['open','focus','close','menu','rating','focus']);
 assert.equal(ctx.ratingPanel.hidden,false);
 ctx.detailReview={task:{group:'category'}};ctx.finishTagMode();assert.equal(calls.at(-1),'round');
 assert.ok(!html.includes('id="tagSub"'));assert.ok(!html.includes('id="starToggle"'));assert.match(html,/\$\('tagToggle'\)\.onclick=\(\)=>\{[\s\S]*?startTagMode\('detail'\)/);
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
test('complete categories disappear and reappear for new untagged photos without altering manual preferences',()=>{
 const record={tagGroupOf:{a:'x',b:'y'}},items=[{key:'one',tags:['a']},{key:'two',tags:['a','b']}];
 const ctx=vm.createContext({allPhotos:items,tagRecord:()=>record,tagsOf:p=>p.tags});
 vm.runInContext(between('function albumTaskDone(','function renderCategoryProgress('),ctx);
 assert.equal(ctx.albumReviewTaskVisible({group:'x'}),false);
 assert.equal(ctx.albumReviewTaskVisible({group:'y'}),true);
 assert.equal(ctx.albumReviewTaskVisible({id:'review'}),true);
 const batch={awaitingCategoryFinish:true,photos:[items[1]]};
 assert.equal(ctx.albumReviewTaskVisible({group:'x'},batch),true);
 batch.awaitingCategoryFinish=false;
 assert.equal(ctx.albumReviewTaskVisible({group:'x'},batch),false);
 items.push({key:'new',tags:[]});
 assert.equal(ctx.albumReviewTaskVisible({group:'x'}),true);
 items[2].tags=['b'];
 assert.equal(ctx.albumReviewTaskVisible({group:'x'}),true);
 items[2].tags.push('a');
 assert.equal(ctx.albumReviewTaskVisible({group:'x'}),false);
 assert.match(html,/albumSectionEnabled\(task.group\?'albumTagReviewSection':'albumReviewSection'\)&&albumReviewTaskVisible/);
});
test('a single new photo remains usable in each incomplete category even when another widget reserves it',()=>{
 const photo={key:'new',tags:[]},record={tagGroupOf:{}},visit={batches:new Map()};
 const ctx=vm.createContext({allPhotos:[photo],albumVisit:visit,tagRecord:()=>record,tagsOf:p=>p.tags,ratingOf:()=>0,
  albumCoverKey:p=>p.key,albumHero:null,albumPhotoOrder:()=>0,albumRoundSize:5});
 vm.runInContext(between('function albumTaskDone(','function celebrateAlbumRound('),ctx);
 const tasks=[{id:'review'},{id:'tag-round:x',group:'x'},{id:'tag-round:y',group:'y'}];
 for(let i=0;i<2;i++){
  ctx.prepareAlbumBatches(tasks);
  for(const task of tasks)assert.equal(visit.batches.get(task.id).photos[0],photo);
 }
});
test('tag group collapse state is independent per folder and survives reload',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const fixture=()=>{const ctx=vm.createContext({localStorage:storage});vm.runInContext(between('const collapsedTagGroups=','function renderTagGroupSettings('),ctx);return ctx;};
 let ctx=fixture();
 ctx.setTagGroupCollapsed('folder-a','group-a',true);ctx.setTagGroupCollapsed('folder-a','',true);
 assert.equal(ctx.tagGroupCollapseState('folder-b').size,0);
 ctx=fixture();assert.equal(ctx.tagGroupCollapseState('folder-a').has('group-a'),true);
 assert.equal(ctx.tagGroupCollapseState('folder-a').has(''),true);
 ctx.setTagGroupCollapsed('folder-a','group-a',false);
 assert.equal(fixture().tagGroupCollapseState('folder-a').has('group-a'),false);
 assert.ok(!html.includes('tagModeAction'));
 assert.match(html,/toggle\.setAttribute\('aria-expanded',String\(!closed\)\)/);
 assert.match(html,/content\.hidden=closed/);
});
test('undoing a game tag removes just that assignment and corrects today’s progress',()=>{
 const storage=new Map(),photo={key:'p'},record={tags:['a','b','c'].map(id=>({id})),images:{p:['a']}};
 const ctx=vm.createContext({localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},metadataKey:p=>p.key,
  Metadata:{blocked:()=>false},tagRecord:()=>record,tagsOf:p=>record.images[p.key]||[],saveTags(){},ratingDirty:false});
 vm.runInContext(between('const tagActivityKey=','function savePhotoTag('),ctx);
 ctx.writePhotoTags(record,photo,['a','b']);ctx.writePhotoTags(record,photo,['a','b','c']);
 assert.equal(ctx.todayTagActivity(),2);
 assert.equal(ctx.undoGameTag(photo,'b',true,ctx.tagActivityDay()),true);
 assert.deepEqual(Array.from(record.images.p),['a','c']);assert.equal(ctx.todayTagActivity(),1);
 assert.equal(ctx.undoGameTag(photo,'b',true,ctx.tagActivityDay()),false);
 assert.equal(ctx.todayTagActivity(),1);
});
