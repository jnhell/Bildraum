const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sender=fs.readFileSync('film/film.js','utf8'),html=fs.readFileSync('index.html','utf8');
const read=(source,start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const film=vm.runInNewContext(read(sender,' function duplicateFilm',' function coverFor')+';({duplicateFilm,filmGroups})');
test('Fotolabor sorts drafts and shares independently, and separates archive',()=>{
 const items=[{id:'d',updatedAt:2},{id:'s',share:{url:'link'},updatedAt:3},{id:'a',archived:true,share:{url:'old'}},{id:'n',updatedAt:4}];
 const groups=film.filmGroups(items);
 assert.deepEqual(Array.from(groups.drafts,f=>f.id),['n','d']);
 assert.deepEqual(Array.from(groups.shared,f=>f.id),['s']);
 assert.deepEqual(Array.from(groups.archive,f=>f.id),['a']);
 assert.equal(items[0].id,'d');
});
test('Duplicate is independent and never inherits access to a shared film',()=>{
 const original={id:'a',title:'Summer',name:'Alex',share:{url:'private'},archived:true,keys:['1'],events:[{title:'Day',keys:['1']}]};
 const copy=film.duplicateFilm(original,'b');
 assert.equal(copy.id,'b');assert.equal(copy.share,undefined);assert.equal(copy.archived,false);
 copy.keys.push('2');copy.events[0].keys.push('2');assert.equal(original.keys.length,1);assert.equal(original.events[0].keys.length,1);
});
const spectrum=vm.runInNewContext(read(html,'const spectrumCacheVersion','let spectrumScan')+read(html,'function hueDistance','const spectrumSortMemo')+read(html,'function colorCollectionTone','function paintSpectrumTeasers')+';({buildColorCollections,spectrumToneScore})',{randomRank:key=>key.charCodeAt(0)});
function entry(key,bucket,hues){
 const values=Array(84).fill(0);values[bucket]=650;for(const [hue,amount] of hues)values[12+hue/5]=amount;
 return {key,photo:{key,url:'photo:'+key},values};
}
test('Color cards use distinct hues, prefer unused covers and count exact filter matches',()=>{
 const entries=[entry('a',0,[[0,700]]),entry('b',0,[[0,600]]),entry('c',6,[[220,700],[0,100]])];
 const cards=spectrum.buildColorCollections(entries,new Set(['a']),new Set(),0);
 assert.equal(cards.length,2);
 const red=cards.find(c=>c.tone===1000);
 assert.equal(red.key,'b');assert.equal(red.count,3);
 for(const card of cards)assert.equal(card.count,entries.filter(e=>spectrum.spectrumToneScore(e.values,card.tone)>=55).length);
});
test('Film landing widget follows per-album feature and section preferences',()=>{
 assert.match(sender,/enabled\(\)&&albumLanding&&!atHome&&!loading&&albumSectionEnabled\('albumFilmSection'\)/);
 assert.match(sender,/const items=\[\.\.\.drafts,\.\.\.shared\]/);
 assert.match(html,/\['albumFilmSection','Deine Filme'\]/);
 assert.match(sender,/BildraumHistory.enter\('film-lab'/);
 assert.match(sender,/BildraumHistory.close\('film-lab'/);
});
test('Color cards put available neutrals first and use measured, non-fixed hue peaks',()=>{
 const entries=[entry('n',9,[]),entry('g',10,[]),entry('w',11,[]),entry('r',0,[[10,700]]),entry('y',3,[[65,700]]),entry('b',6,[[235,700]])];
 const cards=spectrum.buildColorCollections(entries,new Set(),new Set(),42);
 assert.deepEqual(Array.from(cards.slice(0,3),c=>c.tone),[9,10,11]);
 const hues=Array.from(cards.slice(3),c=>c.tone);
 assert.ok(hues.includes(1010));assert.ok(hues.includes(1070));assert.ok(hues.includes(1240));
});
test('film landing teaser omits redundant actions and progress, but the full lab retains them',()=>{
 const teaser=read(sender,' function renderLanding(){',' $(\'albumFilmAll\').onclick');
 assert.doesNotMatch(teaser,/film-widget-footer|Alle Filme|progress\(copy,item\)/);
 assert.match(teaser,/Film erstellen/);assert.match(teaser,/Film öffnen/);assert.match(teaser,/item.name\)make\('span',copy,item.name\).className='film-widget-recipient'/);
 const lab=read(sender,' function renderLab(){',' function hideLab(');
 assert.match(lab,/Neuer Film/);assert.match(lab,/progress\(copy,item\)/);
 assert.match(html,/id="albumFilmAll"/);
});

const setup=vm.runInNewContext(read(sender,' function hasSetup(',' function attach(')+';hasSetup');
test('New films enter setup, configured and legacy films open directly',()=>{
 assert.equal(setup({setupComplete:false,cover:'first'}),false);
 assert.equal(setup({setupComplete:true}),true);
 assert.equal(setup({cover:'first'}),true);
 assert.equal(setup({keys:[],events:[]}),false);
});
const reorder=vm.runInNewContext(read(sender,' function reorderFrames(',' function orderPage(')+';reorderFrames');
test('Dedicated ordering moves frames without dropping or duplicating photos',()=>{
 const frames=['a','b','c','d'];
 assert.equal(reorder(frames,0,3),true);
 assert.deepEqual(frames,['b','c','d','a']);
 assert.equal(reorder(frames,3,1),true);
 assert.deepEqual(frames,['b','a','c','d']);
 assert.equal(reorder(frames,4,0),false);
 assert.equal(reorder(frames,0,-1),false);
});
test('Grid only selects; step flow and separate ordering are destinations from overview',()=>{
 const grid=read(sender,' function paintTiles(){',' function field(');
 assert.match(grid,/dataset.filmSelected/);
 assert.doesNotMatch(grid,/ondragstart|ondrop|reorderFrames|moveFrame/);
 assert.match(sender,/!draft.setupComplete\)goSetup/);
 assert.match(sender,/draft.picks=list;save\(\)/);
 assert.match(sender,/Film fertigstellen/);
 assert.match(sender,/draft.setupComplete=true/);
 const menu=read(sender,' function manageItem(',' // The album widget');
 assert.doesNotMatch(menu,/field\(/);
});

const captureCode=fs.readFileSync('capture.js','utf8');
const orderHelpers=vm.runInNewContext(captureCode+read(sender,' function insertionIndex(',' async function ensureFilmCapture(')+';({insertionIndex,captureOrder})');
test('Drop means insertion before or after a target, without replacing other frames',()=>{
 assert.equal(orderHelpers.insertionIndex(0,2,false,4),1);
 assert.equal(orderHelpers.insertionIndex(0,2,true,4),2);
 assert.equal(orderHelpers.insertionIndex(3,1,false,4),1);
 assert.equal(orderHelpers.insertionIndex(3,1,true,4),2);
 assert.equal(orderHelpers.insertionIndex(1,2,false,4),1);
 assert.equal(orderHelpers.insertionIndex(2,1,true,4),2);
 for(let from=0;from<6;from++)for(let to=0;to<6;to++)for(const after of [false,true]){
  const index=orderHelpers.insertionIndex(from,to,after,6);
  assert.ok(index>=0&&index<6);
 }
});
test('Capture ordering is oldest first, stable for ties and undated originals',()=>{
 const photos=[{key:'missing1'}, {key:'new',takenAt:'2026-04-02T10:00:00'}, {key:'old',takenAt:'2026:03:01 11:00:00'}, {key:'same',takenAt:'2026-03-01T11:00:00'}, {key:'missing2',takenAt:'bad',modified:1}];
 assert.deepEqual(Array.from(orderHelpers.captureOrder(photos),p=>p.key),['old','same','new','missing1','missing2']);
 assert.equal(photos[0].key,'missing1');
});
test('Actual browser-history popstate returns from a film subpage to overview, then lab',()=>{
 const historyCode=fs.readFileSync('screen-history.js','utf8');let position=0,listener=null,view='lab';
 const stack=[{}];
 const history={state:stack[0],pushState(state){stack.splice(++position,stack.length,state);this.state=state},replaceState(state){stack[position]=state;this.state=state},go(n){position+=n;this.state=stack[position];listener({state:this.state})}};
 const context={history,window:{addEventListener(type,fn){if(type==='popstate')listener=fn}},overview:()=>view='overview',hideStudio:()=>view='lab'};
 const api=vm.runInNewContext(historyCode+read(sender,' function filmSubpage(',' function backFilmPage(')+';({history:BildraumHistory,filmSubpage,returnToOverview})',context);
 api.history.enter('film-lab',()=>view='album',()=>view='lab');
 api.history.enter('film-overview',context.hideStudio,context.overview);context.overview();
 api.filmSubpage(()=>view='order');assert.equal(view,'order');
 history.go(-1);assert.equal(view,'overview');assert.equal(api.history.includes('film-overview'),true);
 history.go(1);assert.equal(view,'order');
 api.returnToOverview();assert.equal(view,'overview');
 api.filmSubpage(()=>view='title');history.go(-1);assert.equal(view,'overview');
 history.go(-1);assert.equal(view,'lab');assert.equal(api.history.includes('film-overview'),false);
});
test('Film landing page uses photo piles, not envelopes, and overview has a CTA switch',()=>{
 const teaser=read(sender,' function renderLanding(){',' $(\'albumFilmAll\').onclick');
 assert.match(teaser,/photoPile\(teaser,null\)/);
 assert.match(teaser,/photoPile\(card,item\)/);
 assert.doesNotMatch(teaser,/envelope\(/);
 const order=read(sender,' function orderPage(){',' function editStep(');
 assert.doesNotMatch(order,/setAttribute\('role','switch'\)/);
 const overview=read(sender,' function overview(){',' function reorderFrames(');
 assert.match(overview,/setAttribute\('role','switch'\)/);
 assert.doesNotMatch(overview,/envelope\(|film-order-mini|Titelbild/);
 assert.match(teaser,/items.slice\(0,3\)/);
 assert.match(teaser,/Alle .*Filme ansehen/);
 assert.match(order,/card.animate/);
 assert.match(order,/grid.setPointerCapture/);
});

test('all Fotolabor groups reuse the same pile component as landing and film overview',()=>{
 const lab=read(sender,' function renderLab(){',' function hideLab(');
 assert.match(lab,/photoPile\(main,item\)/);
 assert.doesNotMatch(lab,/envelope\(/);
 assert.match(lab,/group\('In Arbeit',drafts\);group\('Freigegebene Filme',shared\);group\('Archiv',archive\)/);
 assert.match(sender,/photoPile\(hero,item\)/);
 assert.doesNotMatch(sender,/function envelope\(/);
});
