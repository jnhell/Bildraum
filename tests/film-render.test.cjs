const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('film/preview.js','utf8');
test('film retains low resolution canvases and Blob URLs rather than a full canvas per photo',()=>{
 assert.match(source,/420\/Math.max\(w,h\)/);
 assert.match(source,/photoSources.push\(\{key:String\(i\),ratio:w\/h,url,thumb:tile.toDataURL/);
 assert.doesNotMatch(source,/tile.width=w;tile.height=h/);
 assert.match(source,/webglcontextlost.*renderer\(true\)/);
 assert.match(source,/for\(const paper of \[\.\.\.fronts,back,closedBack,\.\.\.flaps\]\)draw.forget\(paper\)/);
});
test('detail maintains a visible thumbnail and upgrades three nearby frames independently',()=>{
 function image(){
  const classes=new Set();
  return {classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},removeAttribute(){delete this.src}};
 }
 function item(){
  const preview=image(),original=image(),light=image();
  return {hidden:false,style:{},firstElementChild:{style:{setProperty(){}}},ambientFrame:{hidden:true,style:{},firstElementChild:{style:{setProperty(){}}}},ambientImage:light,querySelectorAll:()=>[preview,original],querySelector:selector=>({'.detail-preview':preview,'.detail-original':original}[selector])};
 }
 const frames=[item(),item(),item()],panel={style:{}},status={};
 const photoSources=Array.from({length:6},(_,i)=>({width:800,height:600,url:'full-'+i,thumb:'thumb-'+i}));
 const timers=new Map();let seq=0;
 const ctx=vm.createContext({holo:null,syncCollector(){},frames,photoSources,panel,status,cursor:2,current:2,last81:5,Math,clamp:n=>Math.min(1,Math.max(0,n)), $:s=>s==='#detail'?panel:status,
 setTimeout:fn=>{timers.set(++seq,fn);return seq},clearTimeout:id=>timers.delete(id)});
 const start=source.indexOf('function detailStatus()'),end=source.indexOf('function stackLayout');
 vm.runInContext(source.slice(start,end),ctx);
 ctx.renderDetail(1);
 const middle=frames.find(f=>f.frame===2);
 assert.equal(middle.querySelector('.detail-preview').src,'thumb-2');
 assert.equal(middle.querySelector('.detail-original').src,'full-2');
 assert.equal(middle.ambientFrame.hidden,false);assert.equal(middle.ambientFrame.style.opacity,'1');
 assert.ok(frames.filter(f=>f.frame!==2).every(f=>f.ambientFrame.hidden));
 ctx.cursor=2.3;ctx.renderDetail(1);
 assert.ok(Math.abs(Number(middle.ambientFrame.style.opacity)-.7)<1e-8);
 assert.ok(Math.abs(Number(frames.find(f=>f.frame===3).ambientFrame.style.opacity)-.3)<1e-8);
 ctx.cursor=2;ctx.renderDetail(1);
 assert.equal(middle.querySelector('.detail-original').classList.contains('loaded'),false);
 middle.querySelector('.detail-original').onerror();
 assert.equal(status.hidden,false);assert.equal(middle.querySelector('.detail-preview').src,'thumb-2');
 middle.querySelector('.detail-original').onload();
 assert.equal(status.hidden,true);assert.equal(middle.querySelector('.detail-original').classList.contains('loaded'),true);
 ctx.cursor=ctx.current=5;ctx.renderDetail(1);
 assert.ok(frames.every(f=>f.frame===undefined||f.frame>=4));
 ctx.renderDetail(0);assert.ok(frames.every(f=>f.frame===undefined&&f.ambientFrame.hidden));
});
test('feed upgrades only the current photo and neighbors, preserving compressed previews elsewhere',()=>{
 const photoSources=Array.from({length:10},(_,i)=>({url:'full-'+i,thumb:'thumb-'+i}));
 const feed={children:photoSources.map(p=>({firstElementChild:{src:p.thumb,getAttribute(){return this.src}}}))};
 const ctx=vm.createContext({feed,photoSources,current:4,overview:{open:true},mode:'Feed'});
 vm.runInContext(source.slice(source.indexOf('function updateFeedImages()'),source.indexOf('function filterGrid')),ctx);
 ctx.updateFeedImages();
 assert.deepEqual(feed.children.map((t,i)=>t.firstElementChild.src===photoSources[i].url),[false,false,false,true,true,true,false,false,false,false]);
 ctx.mode='Detail';ctx.updateFeedImages();assert.ok(feed.children.every((t,i)=>t.firstElementChild.src===photoSources[i].thumb));
});

test('negative mode stays selected across frame changes; film grid defaults to 24px',()=>{
 const html=fs.readFileSync('film/preview.html','utf8'),css=fs.readFileSync('film/recipient.css','utf8');
 assert.match(html,/value="24" id="photoGap"/);
 for(const [a,b] of [['function navigation(','function buildTiles('],['function turnPrint(','function pack(']]){
  assert.doesNotMatch(source.slice(source.indexOf(a),source.indexOf(b)),/setNegative\(false\)/);
 }
 assert.match(source,/if\(negativeMode\)\{setNegative\(false\);return\}/);
 assert.match(css,/film-ambient-frame\{z-index:0/);
 assert.match(css,/film-photo-frame\{z-index:1/);
 assert.match(css,/filter:invert\(1\) sepia\(\.34\)/);
 assert.doesNotMatch(css,/invert\(1\) hue-rotate/);
});
