const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
test('moment-grid suggestions omit current and empty moments and never wrap to earlier moments',()=>{
 const s=fs.readFileSync('album-timeline.js','utf8'),ctx=vm.createContext({teaserLimit:3});
 vm.runInContext(s.slice(s.indexOf('function gridRecommendations('),s.indexOf('function gridMomentRange(')),ctx);
 const moments=['a','b','c','d','e'].map(id=>({id,photos:id==='c'?[]:[{}]}));
 assert.deepEqual(Array.from(ctx.gridRecommendations(moments,'b'),e=>e.id),['d','e']);
 assert.deepEqual(Array.from(ctx.gridRecommendations(moments,'e'),e=>e.id),[]);assert.equal(ctx.gridRecommendations(moments,'missing').length,0);
 const timed=[{id:'early',start:'2026-01-01T10:00:00',end:'2026-01-01T11:00:00',photos:[{}]},{id:'same-day',start:'2026-01-01T18:00:00',end:'2026-01-01T19:00:00',photos:[{}]},{id:'tomorrow',start:'2026-01-02T09:00:00',end:'2026-01-02T10:00:00',photos:[{}]}];
 assert.deepEqual(Array.from(ctx.gridRecommendations(timed,'early',{start:'2026-01-01T00:00:00',end:'2026-01-01T23:59:59'}),e=>e.id),['tomorrow']);
 const layout=fs.readFileSync('grid-layout.js','utf8');assert.match(layout,/grid\.append\(groups\);BildraumTimeline\.renderGridTeasers\(\)/);
});
test('time-filter aliases resolve to an exact or overlapping timeline moment',()=>{
 const s=fs.readFileSync('album-timeline.js','utf8'),ctx=vm.createContext({});
 vm.runInContext(s.slice(s.indexOf('function momentForRange('),s.indexOf('function renderGridTeasers(')),ctx);
 const a={id:'timeline:a',start:'2026-01-01T10:00:00',end:'2026-01-01T10:10:00',photos:[{takenAt:'2026-01-01T10:00:00'}]},b={id:'timeline:b',start:'2026-01-01T11:00:00',end:'2026-01-01T11:10:00',photos:[{takenAt:'2026-01-01T11:01:00'},{takenAt:'2026-01-01T11:10:00'}]};
 assert.equal(ctx.momentForRange([a,b],{...a,id:'time:2026-01-01T10:00'}),a);
 assert.equal(ctx.momentForRange([a,b],{id:'day:2026-01-01',start:'2026-01-01T00:00:00',end:'2026-01-01T23:59:59'}),b);
 assert.equal(ctx.momentForRange([a,b],{id:'other',start:'2026-01-02T00:00:00',end:'2026-01-02T23:59:59'}),null);
 assert.match(s,/openTimelineFromGrid\(current\?\.id\|\|''\)/);
});

test('Holo moment title respects actual timeline membership, named notes, deleted ranges and current range preference',()=>{
 const p={key:'a',takenAt:'2026-01-02T10:00:00'},q={key:'b',takenAt:'2026-01-02T18:00:00'},undated={key:'c'};
 const settings={timeCollections:[],timeNotes:[],deletedTimeEvents:[]};
 const ctx=vm.createContext({currentFolderId:'album',library:{albums:{album:settings}},allPhotos:[p,q,undated],gridTimeRange:null,normalizeTimeCollections:r=>r||[],photoInTimeRange:(photo,r)=>photo.takenAt>=r.start&&photo.takenAt<=r.end,compareCapturePhotos:(a,b)=>a.takenAt.localeCompare(b.takenAt),captureBursts:photos=>photos.map(p=>({start:p.takenAt,end:p.takenAt,pictures:[p]}))});
 const api=vm.runInContext(fs.readFileSync('album-timeline.js','utf8')+'\nBildraumTimeline',ctx);
 assert.equal(api.photoMomentTitle(p),'Am Vormittag');assert.equal(api.photoMomentTitle(undated),'');
 settings.timeCollections=[{id:'one',title:'Im Park',start:p.takenAt,end:p.takenAt},{id:'two',title:'Sommerurlaub',start:p.takenAt,end:p.takenAt}];
 assert.equal(api.photoMomentTitle(p),'Im Park');ctx.gridTimeRange={id:'two'};assert.equal(api.photoMomentTitle(p),'Sommerurlaub');
 settings.timeNotes=[{id:'n',event:'two',title:'Sonnenstrahlen'}];assert.equal(api.photoMomentTitle(p),'Sonnenstrahlen');
 settings.deletedTimeEvents=[{id:'one',start:p.takenAt,end:p.takenAt,hidePhotos:true,noteIds:[]},{id:'two',start:p.takenAt,end:p.takenAt,hidePhotos:true,noteIds:['n']}];
 assert.equal(api.photoMomentTitle(p),'');assert.equal(api.photoMomentTitle(q),'Am Abend');
});

test('landing moment teaser opens a filtered photo grid directly with a single history entry',()=>{
 const s=fs.readFileSync('album-timeline.js','utf8'),events=[],range={id:'morning',title:'Vormittag'};
 const ctx=vm.createContext({albumLanding:true,atHome:false,active:false,loading:false,isOpen:()=>false,gridMomentRange:e=>e,
  BildraumHistory:{enter:(...args)=>events.push(['history',...args])},
  openAlbumOverview(){},openAlbumGrid:(...args)=>events.push(['grid',...args]),applyFilter:reset=>events.push(['filter',reset]),
  $:()=>({focus:()=>events.push(['focus'])}),gridTimeRange:null,gridTimeSort:false,gridFilterPanel:null});
 vm.runInContext(s.slice(s.indexOf('function openLandingMoment('),s.indexOf('function gridMomentRange(')),ctx);
 ctx.openLandingMoment(range);
 assert.equal(events[0][1],'album-grid');
 assert.deepEqual(events[1],['grid',null,'morning',false,false,false]);
 assert.equal(ctx.gridTimeRange,range);assert.equal(ctx.gridTimeSort,true);assert.equal(ctx.gridFilterPanel,'time');
 assert.match(s,/teaserCard\(item,\(\)=>openLandingMoment\(item.event\)/);
 assert.match(s,/more=button\('','timeline-teaser timeline-teaser-more',\(\)=>open\(/);
});
