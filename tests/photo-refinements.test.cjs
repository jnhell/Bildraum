const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Design=require('../card-design.js');
const Focus=require('../image-focus.js');
const read=f=>fs.readFileSync(f,'utf8');
test('the mobile hero frames its focus point in the visible upper half only',()=>{
 assert.match(read('explorer.css'),/#homeArtwork\{bottom:auto;height:50vh;height:50svh\}body.home #homeHero\{height:100%;object-position:center center\}/);
 const position=Focus.position({x:.5,y:.65},2000,3000,400,420);
 const h=600;
 assert.ok(Math.abs((.65*h-position.y*(h-420))-210)<1e-8);
 assert.match(read('index.html'),/BildraumFocus\?\.apply\(\$\('homeHero'\),heroChoice\?\.key,heroChoice\?\.folderId\)/);
});
test('card designs normalize unsafe values, keep a title per image and provide distinct picture colors',()=>{
 assert.deepEqual(Design.clean({title:'  Morgen  ',pattern:'waves',color:'#AABBCC',emoji:'🦊'}),{title:'Morgen',pattern:'waves',color:'#aabbcc',emoji:'🦊'});
 assert.deepEqual(Design.clean({color:'url(bad)',emoji:'hello',pattern:'bad'}),{title:'',pattern:'auto',color:'silver',emoji:''});
 assert.equal(Design.emoji('👩‍🚀'),'👩‍🚀');
 const pref=Design.cleanMap(JSON.parse('{"one":{"title":"Morgen","color":"gold"},"two":{"title":"Abend"}}'));
 assert.equal(Design.title(pref.one,{name:'IMG.jpg'},'Moment'),'Morgen'); assert.equal(Design.title(pref.two,{}),'Abend');
 assert.equal(Design.title({}, {name:'IMG.jpg'}),'IMG');
 const pixels=new Uint8ClampedArray([...Array(32).fill([220,70,30,255]).flat(),...Array(20).fill([10,130,200,255]).flat(),0,0,0,0]);
 assert.deepEqual(Design.palette(pixels),['#dc461e','#0a82c8']);
 const html=read('index.html'),js=read('holo-card.js');
 assert.match(html,/cardDesigns:BildraumCardDesign.cleanMap/);assert.match(js,/if\(canEdit\)paintDesign\(savedDesign\(\)\)/);assert.match(js,/library.albums\[album\]=\{\.\.\.old,cardDesigns:map\}/);assert.match(js,/await saveLibrary\(\)/);
 assert.match(read('holo-card.css'),/#holoEditForm input,#holoEditForm select\{display:block/);
 assert.match(html,/id="holoEdit"/);assert.match(html,/id="holoEditPattern"/);assert.match(html,/id="holoEditEmoji"/);
});
function fixture(){
 const script=read('drive.js'),calls=[],records={root:{id:'actualRoot',name:'root'},leaf:{id:'leaf',name:'Sommer',parents:['b']},b:{id:'b',name:'Italien',parents:['a']},a:{id:'a',name:'2026',parents:['actualRoot']}};
 const ctx=vm.createContext({catalogRoots:new Map(),connected:()=>true,account:'account',navigator:{onLine:true},validId:s=>typeof s==='string',explorerHidden:()=>false,explorerCore:{remember:(m,k,v)=>m.set(k,v)},request:async p=>{const id=p.split('/')[1];calls.push(id);if(!records[id])throw Error('Google Drive: HTTP 404');return records[id]}});
 vm.runInContext(script.slice(script.indexOf('const catalogPathMemo='),script.indexOf('const catalogFreshMs=')),ctx);
 return {ctx,calls,records,record:{id:'drive:account:leaf',driveId:'leaf',driveAccount:'account'}};
}
test('Drive resolves real ancestors even when launched from favorites, with bounded cached reads',async()=>{
 const f=fixture(),path=await f.ctx.resolveCatalogPath(f.record);
 assert.deepEqual(Array.from(path,x=>x.id),['root','a','b','leaf']);assert.deepEqual(Array.from(path,x=>x.name),['Meine Ablage','2026','Italien','Sommer']);
 assert.deepEqual(f.calls,['root','leaf','b','a']);await f.ctx.resolveCatalogPath(f.record);assert.equal(f.calls.length,4);
 assert.equal(await f.ctx.resolveCatalogPath({...f.record,driveAccount:'different'}),null);
});
test('Drive does not invent hidden or inaccessible parents',async()=>{
 const f=fixture();f.ctx.explorerHidden=(owner,id)=>id==='a';assert.equal(await f.ctx.resolveCatalogPath(f.record),null);
 const other=fixture();delete other.records.a;
 const path=await other.ctx.resolveCatalogPath(other.record);assert.deepEqual(Array.from(path,x=>x.id),['root','shared-with-me','b','leaf']);
});
test('album uses a transparent action menu and all breadcrumb entries are clickable',()=>{
 const html=read('index.html'),js=read('explorer.js'),css=read('explorer.css');
 assert.match(html,/class="album-title-row"[^\n]*id="albumActionsMenu"/);assert.match(css,/#albumActionsMenu\{[^}]*background:transparent/);
 assert.match(html,/id="albumActionsDialog"/);assert.match(html,/id="albumPathDialog"/);assert.match(html,/b.onclick=openAlbumPathMenu/);
 assert.match(js,/albumNavPath=albumPathState\?\.path\|\|fallback/);assert.match(js,/path:albumNavPath.slice\(0,index\+1\)/);
});
