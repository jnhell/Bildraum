const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const focus=require('../image-focus.js');
const share=require('../film/share.js');
test('crop places the relative subject in the center when possible, clamping at the original edges',()=>{
 assert.deepEqual(focus.position({x:.75,y:.3},2000,1000,500,500),{x:1,y:.5});
 assert.deepEqual(focus.position({x:.25,y:.9},2000,1000,500,500),{x:0,y:.5});
 assert.deepEqual(focus.position({x:.625,y:.5},2000,1000,500,500),{x:.75,y:.5});
 assert.deepEqual(focus.position({x:.5,y:.625},1000,2000,500,500),{x:.5,y:.75});
 assert.equal(focus.position({x:2,y:0},2000,1000,500,500),null);
 assert.equal(focus.position({x:.5,y:.5},0,1000,500,500),null);
});
test('click position is relative to the visible full image, including a nonzero offset',()=>{
 assert.deepEqual(focus.fromRect(150,250,{left:50,top:100,width:200,height:200}),{x:.5,y:.75});
 assert.deepEqual(focus.fromRect(0,600,{left:50,top:100,width:200,height:200}),{x:0,y:1});
});
test('focus game excludes already marked and duplicate photos, and limits each round to ten',()=>{
 const photos=Array.from({length:15},(_,id)=>({id}));photos.push(photos[2]);
 const set=focus.unmarked(photos,p=>p.id,p=>p.id===0?{x:.3,y:.1}:null);
 assert.equal(set.length,14);assert.ok(!set.some(p=>p.id===0));assert.equal(focus.round(set,()=>0).length,10);
 assert.equal(focus.round(photos.slice(0,2)).length,2);
});
test('optional film focus metadata is encrypted, restricted to selected frames, and validated',async()=>{
 const data={recipient:'Jan',title:'Test',message:'',cover:0,events:[],cta:false,focus:[{x:.75,y:.2},null]};
 const images=[new Blob(['a'],{type:'image/jpeg'}),new Blob(['b'],{type:'image/jpeg'})];
 const {blob,key}=await share.seal(data,images);
 assert.deepEqual((await share.unseal(blob,key)).data.focus,data.focus);
 await assert.rejects(share.seal({...data,focus:[{x:1.2,y:.2},null]},images),/Bildfokus/);
 await assert.rejects(share.seal({...data,focus:[null]},images),/Bildfokus/);
});
test('focus points are preserved in metadata, preview-only hooks, and the per-album section',()=>{
 const html=fs.readFileSync('index.html','utf8'),actions=fs.readFileSync('stacks.js','utf8'),game=fs.readFileSync('album-focus.js','utf8');
 assert.match(html,/focusPoints:Object.create\(null\)/);
 assert.match(html,/function albumPreview[\s\S]{0,150}BildraumFocus\?\.apply/);
 assert.match(html,/\['albumFocusSection','Bildfokus'\]/);
 assert.match(actions,/window.BildraumFocus.edit\(photo\)/);
 assert.match(game,/section.hidden=t.total===0\|\|t.marked===t.total/);
 assert.match(game,/BildraumHistory.close\('image-focus',hide\)/);
});

test('album focus game is inline, inset, and commits only through confirmation',()=>{
 const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('bildraum.css','utf8'),game=fs.readFileSync('album-focus.js','utf8');
 const block=html.slice(html.indexOf('<section id="albumFocusSection"'),html.indexOf('<section id="albumFilmSection"'));
 assert.match(block,/id="focusInlinePhoto"/);assert.match(block,/id="focusInlineSave"/);assert.doesNotMatch(block,/<dialog/);
 assert.match(css,/#albumFocusSection \.focus-widget\{[^}]*margin-inline:var\(--album-inset\)/);
 assert.match(game,/inlineSave.onclick=async/);assert.match(game,/if\(!section.hidden&&!game&&t.marked<t.total\)draw\(\)/);
 assert.doesNotMatch(html,/id="workFocusToggle"/);assert.match(game,/workMarker.addEventListener\('pointermove'/);assert.match(html,/BildraumFocus\?\.tapWork\(e.clientX,e.clientY\)/);assert.match(game,/workSave.onclick=\(\)=>/);
 assert.match(html,/aria-label="Bild einordnen"/);
});
