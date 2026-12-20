const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {pool,orientation,targetFor}=require('./responsive-home.js');
test('portrait phone and landscape tablet prefer their own aspect ratios',()=>{
 const photos=[{id:'p',ratio:.65},{id:'l',ratio:1.55},{id:'wide',ratio:3.5},{id:'s',ratio:1}];
 assert.deepEqual(pool(photos,.55).map(p=>p.id),['p']);
 assert.deepEqual(pool(photos,1.5).map(p=>p.id),['l']);
 assert.deepEqual(pool(photos,1).map(p=>p.id),['s']);
 assert.equal(orientation(targetFor(1180,820)),'landscape');
});
test('small and offline albums can fall back to another format',()=>{
 const photos=[{id:'p',ratio:.8},{id:'q',ratio:.6}];
 assert.ok(pool(photos,1.7).length>0);
 assert.deepEqual(pool([{ratio:0}],1.7),[]);
 assert.deepEqual(pool([],1.7),[]);
});
test('staging shares the original album markup and does not register a production PWA worker',()=>{
 const original=fs.readFileSync('index.html','utf8'),stage=fs.readFileSync('staging-home-834.html','utf8'),css=fs.readFileSync('home-staging/responsive-home.css','utf8');
 const block=s=>s.slice(s.indexOf('function renderRecents(){'),s.indexOf("$('createAlbum').onclick="));
 assert.equal(block(stage),block(original));
 assert.match(css,/@media \(min-width:700px\)/);
 assert.match(css,/:has\(\.library-group-toggle\[aria-expanded="true"\]\)\{grid-column:1\/-1\}/);
 assert.doesNotMatch(stage,/<script src="\.\/pwa\.js"/);
 assert.doesNotMatch(stage,/<link rel="manifest"/);
 for(const [,script] of stage.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(script.trim())assert.doesNotThrow(()=>new vm.Script(script));
});
