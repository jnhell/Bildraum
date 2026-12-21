const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
test('moment-grid suggestions omit current and empty moments and prefer following moments',()=>{
 const s=fs.readFileSync('album-timeline.js','utf8'),ctx=vm.createContext({teaserLimit:3});
 vm.runInContext(s.slice(s.indexOf('function gridRecommendations('),s.indexOf('function gridMomentRange(')),ctx);
 const moments=['a','b','c','d','e'].map(id=>({id,photos:id==='c'?[]:[{}]}));
 assert.deepEqual(Array.from(ctx.gridRecommendations(moments,'b'),e=>e.id),['d','e','a']);
 assert.deepEqual(Array.from(ctx.gridRecommendations(moments,'e'),e=>e.id),['d','b','a']);assert.equal(ctx.gridRecommendations(moments,'missing').length,0);
 const layout=fs.readFileSync('grid-layout.js','utf8');assert.match(layout,/grid\.append\(groups\);BildraumTimeline\.renderGridTeasers\(\)/);
});
