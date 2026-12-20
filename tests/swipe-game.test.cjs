const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validSelection,eligible,direction,draw}=require('../album-swipe-game.js');
test('two distinct tags are mandatory, a third is optional',()=>{
 const tags=['a','b','c'].map(id=>({id}));
 for(const ids of [['a','b'],['a','b','c']])assert.equal(validSelection(ids,tags),true);
 for(const ids of [['a'],['a','a'],['a','x'],['a','b','a'],['a','b','c','d']])assert.equal(validSelection(ids,tags),false);
});
test('photos with any chosen tag are excluded; unrelated tags are preserved as candidates',()=>{
 const items=[{key:1,tags:['a']},{key:2,tags:['z']},{key:3,tags:['c']},{key:4,tags:[]},{key:4,tags:[]}];
 assert.deepEqual(eligible(items,['a','b','c'],p=>p.tags,p=>p.key).map(p=>p.key),[2,4]);
 assert.deepEqual(eligible(items,['a','b'],p=>p.tags,p=>p.key).map(p=>p.key),[2,3,4]);
});
test('swipes must be long enough and unambiguous; up and unconfigured down do nothing',()=>{
 for(const [x,y,third,result] of [[-90,12,false,'left'],[100,20,false,'right'],[10,100,true,'down'],[10,100,false,null],[0,-100,true,null],[70,70,true,null],[20,5,true,null]])assert.equal(direction(x,y,third),result);
});
test('a round draws at most ten distinct images and supports a shorter final round',()=>{
 const pool=Array.from({length:25},(_,i)=>i);
 const sample=draw(pool,()=>.5);
 assert.equal(sample.length,10);assert.equal(new Set(sample).size,10);assert.equal(pool.length,25);
 assert.equal(draw([1,2,3]).length,3);assert.deepEqual(draw([]),[]);
});
const vm=require('node:vm'),fs=require('node:fs');
test('widget assigns only on deliberate start and valid release, pauses safely, and shows the round stats',()=>{
 function node(){
  const children=[],attrs={},classes=new Set(),span={};
  return {children,style:{},dataset:{},hidden:false,disabled:false,value:'',textContent:'',clientWidth:350,clientHeight:280,complete:true,naturalWidth:300,
   classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),remove:k=>classes.delete(k)},
   setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k]??null,removeAttribute(k){delete attrs[k];},
   set src(v){attrs.src=v;},get src(){return attrs.src;},querySelector:()=>span,
   replaceChildren(...items){children.splice(0,children.length,...items);},add(t){children.push(t);},get options(){return children;},append(t){children.push(t);},
   setPointerCapture(){},hasPointerCapture:()=>false,releasePointerCapture(){},
  };
 }
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 $('filterPanel').hidden=true;
 const tags=['a','b','c','z'].map(id=>({id,name:id.toUpperCase()}));
 const photos=Array.from({length:13},(_,i)=>({key:String(i),url:'blob:'+i,tags:i===0?['a']:i===1?['z']:[]}));
 const record={tags,tagGroups:[{id:'g',name:'Motiv'}],tagGroupOf:{a:'g',b:'g',c:'g'}};
 const assignments=[],window={addEventListener(){}},document={hidden:false,addEventListener(){},createElement:()=>node()};
 const ctx={window,document,$,Option:function(text,value){this.text=text;this.value=value;},albumLanding:true,atHome:false,loading:false,active:false,
  currentFolderId:'album',selectionEpoch:1,allPhotos:photos,tagRecord:()=>record,sortedTags:r=>r.tags,metadataKey:p=>p.key,tagsOf:p=>p.tags,
  library:{albums:{album:{}}},saveLibrary(){},albumSectionEnabled:()=>true,BildraumTimeline:{isOpen:()=>false},
  matchMedia:()=>({matches:true}),savePhotoTag(photo,id,ensure){assert.equal(ensure,true);photo.tags.push(id);assignments.push([photo,id]);return true;},
  renderAlbumCards(){window.BildraumSwipeGame.render();},celebrateAlbumRound(){},todayTagActivity:()=>assignments.length,
  tagActivityDay:()=>"today",undoGameTag(photo,id){photo.tags=photo.tags.filter(t=>t!==id);assignments.pop();return true;},categoryProgress:()=>({tagged:11,total:13,remaining:2}),navNotice(){},albumCardsSignature:''};
 vm.runInNewContext(fs.readFileSync('album-swipe-game.js','utf8'),ctx);
 window.BildraumSwipeGame.render();
 const drag=(x,y)=>{const card=$('swipeCard');const e={pointerId:1,isPrimary:true,button:0,clientX:0,clientY:0};card.onpointerdown(e);card.onpointermove({...e,clientX:x,clientY:y});card.onpointerup({...e,clientX:x,clientY:y});};
 drag(110,0);assert.equal(assignments.length,0);
 $('swipeTagleft').value='a';$('swipeTagright').value='b';$('swipeTagdown').value='c';$('swipeTagdown').onchange();
 $('swipeStart').onclick();assert.equal($('swipePosition').textContent,'1 / 10');
 drag(24,0);drag(90,90);drag(0,-110);assert.equal(assignments.length,0);
 drag(-110,0);assert.equal(assignments[0][1],'a');
 $('swipeToggle').onclick();drag(110,0);assert.equal(assignments.length,1);
 $('swipeToggle').onclick();drag(0,110);assert.equal(assignments[1][1],'c');
 for(let i=0;i<8;i++)$('swipeChoiceright').onclick();
 assert.equal(assignments.length,10);assert.equal($('swipeDone').hidden,false);
 assert.match($('swipeDoneCount').textContent,/11 von 13/);
 assert.match($('swipeDoneToday').textContent,/10 Tags/);
 assert.ok(photos[1].tags.includes('z'));assert.deepEqual(photos[0].tags,['a']);
 const last=assignments.at(-1),lastPhoto=last[0];
 $('swipeDoneUndo').onclick();assert.equal(assignments.length,9);assert.equal($('swipePlay').hidden,false);assert.equal($('swipePosition').textContent,'10 / 10');assert.ok(!lastPhoto.tags.includes(last[1]));
 $('swipeToggle').onclick();$('swipeChoiceleft').onclick();assert.equal(assignments.length,10);assert.equal(assignments.at(-1)[0],lastPhoto);assert.equal(assignments.at(-1)[1],'a');
 $('swipeAgain').onclick();assert.equal($('swipePosition').textContent,'1 / 2');
 ctx.currentFolderId='other';drag(110,0);assert.equal(assignments.length,10);
});
