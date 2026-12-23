const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const C=require('../staging-v9/explorer-core.js');
const {scopedStorage,scopeDatabase,prefix,dbPrefix}=require('../staging-v9/bootstrap.js');
const owner='account_1',fid='folder_xyz';
test('Drive explorer separates nested folders, images, RAW, and unrelated documents',()=>{
 const rows=[
  {id:'folderA',name:'2026',mimeType:C.folderMime},{id:'folderB',name:'Privat',mimeType:C.folderMime},
  {id:'a',name:'Ein Bild.JPG',mimeType:'image/jpeg'},{id:'b',name:'original.RW2',mimeType:'application/octet-stream'},
  {id:'c',name:'a.heic',mimeType:'application/heic'},{id:'d',name:'Notizen.pdf',mimeType:'application/pdf'},
  {id:'e',name:'a.xmp',mimeType:'application/octet-stream'},{id:'f',name:'movie.mp4',mimeType:'video/mp4'},
  {id:'g',name:'fake.jpg',mimeType:'application/pdf'},{id:'h',name:'Spreadsheet',mimeType:'application/vnd.google-apps.spreadsheet'}
 ];
 const result=C.classify(rows,id=>id==='folderB');
 assert.deepEqual(result.folders.map(r=>r.id),['folderA']);
 assert.deepEqual(result.pictures.map(r=>r.id),['a','b','c']);
 assert.equal(result.type,'branch');
 assert.equal(C.classify(rows.slice(2)).type,'album');
 assert.equal(C.classify(rows.slice(5)).type,'empty');
 assert.equal(C.canBrowse(owner,'folderB',id=>id===C.folderKey(owner,'folderB')),false);
});
test('existing Drive albums are favorites by stable ID only once; unfavoriting does not alter records',()=>{
 const rec={id:C.folderKey(owner,fid),driveId:fid,name:'Folder',prefs:{gap:18}};
 const local={id:'local',name:'Local'};
 const pins=C.initialFavorites([rec,local],null);
 assert.equal(C.isFavorite(rec,pins),true);
 assert.equal(C.isFavorite(local,pins),true);
 pins.delete(rec.id);
 assert.equal(C.isFavorite(rec,C.initialFavorites([rec,local],[...pins])),false);
 assert.equal(rec.prefs.gap,18);
 assert.equal(C.folderKey(owner,fid),'drive:account_1:folder_xyz');
});
test('isolated storage cannot clear, overwrite or enumerate live keys',()=>{
 const map=new Map([['bildraum.ratings.v1','live'],['bildraum.library.v1','hidden']]);
 const native={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const s=scopedStorage(native,prefix);
 assert.equal(s.getItem('bildraum.ratings.v1'),null);
 s.setItem('bildraum.ratings.v1','test');s.setItem('favorite','1');
 assert.equal(map.get('bildraum.ratings.v1'),'live');assert.equal(s.length,2);
 assert.equal(s.key(0),'bildraum.ratings.v1');
 s.clear();assert.deepEqual([...map],[['bildraum.ratings.v1','live'],['bildraum.library.v1','hidden']]);
 const calls=[],factory={open:(...a)=>calls.push(['open',...a]),deleteDatabase:(...a)=>calls.push(['delete',...a]),cmp:(a,b)=>a-b};
 const isolated=scopeDatabase(factory);
 isolated.api.open('bildraum-folders',1);isolated.api.deleteDatabase('bildraum-local');
 assert.deepEqual(calls,[['open',dbPrefix+'bildraum-folders',1],['delete',dbPrefix+'bildraum-local']]);
});
test('staging loads no app or service-worker scripts before the isolation bootstrap; Drive is read-only',()=>{
 const html=fs.readFileSync('staging-v9.html','utf8'),drive=fs.readFileSync('staging-v9/drive.js','utf8'),prod=fs.readFileSync('index.html','utf8'),film=fs.readFileSync('staging-v9/film.js','utf8');
 const scripts=[...html.matchAll(/<script([^>]*)>/g)].map(m=>m[1]);
 assert.equal(scripts.filter(s=>!s.includes('type="text/plain"')).length,1);
 assert.ok(scripts.at(-1).includes('staging-v9/bootstrap.js'));
 assert.doesNotMatch(html,/rel="manifest"|data-src="\.\/pwa.js"/);
 assert.match(prod,/content="8\.11\.4"/);assert.doesNotMatch(prod,/staging-v9\/bootstrap.js/);
 assert.match(drive,/options\.method&&options\.method\.toUpperCase\(\)!=='GET'/);
 assert.match(drive,/scope:wantsAppData\?scope\+' '\+appScope:scope,include_granted_scopes:false/);
 assert.doesNotMatch(drive,/oauth2\.revoke\(/);
 assert.match(film,/film\/staging-v9-preview.html/);
 assert.match(fs.readFileSync('staging-v9/private-album.js','utf8'),/rootName='bildraum-stage9-private-albums-v1'/);
});
test('beta routes and per-layout scroll keys distinguish Drive folders and favorites',()=>{
 const root={id:'root',name:'Meine Ablage'},a={id:'a',name:'2026'},b={id:'b',name:'2026'};
 assert.equal(C.routeKey('favorites',[root]),'home');
 assert.equal(C.routeKey('drive',[root,a]),'drive-explorer:root/a');
 assert.notEqual(C.routeKey('drive',[root,a]),C.routeKey('drive',[root,b]));
 assert.notEqual(C.scrollKey('drive',[root,a],true),C.scrollKey('drive',[root,a],false));
 const map=new Map();for(let i=0;i<60;i++)C.remember(map,i,i,24);
 assert.equal(map.size,24);assert.equal(map.has(0),false);
 C.remember(map,36,100,24);C.remember(map,60,60,24);assert.equal(map.get(36),100);
 assert.equal(C.classify([{id:'cache',name:'.Bildraum-Cache',mimeType:C.folderMime}]).folders.length,0);
});
test('beta uses the same account/album identity, bounded listing memory and safe separate stage settings',()=>{
 const html=fs.readFileSync('staging-v9.html','utf8'),drive=fs.readFileSync('staging-v9/drive.js','utf8'),script=fs.readFileSync('staging-v9/explorer.js','utf8');
 assert.match(html,/9\.0 RC4 · Staging/);
 assert.match(html,/id="homeFavoritesTab"/);assert.match(html,/id="homeDriveTab"/);
 assert.match(html,/BildraumExplorer\?\.returnScreen\(\)/);
 assert.match(drive,/folderKey\(account,folder\.id\)/);
 assert.match(drive,/used>=budget/);
 assert.match(drive,/attempted>=12/);
 assert.match(drive,/while\(total>30000&&catalogMemo\.size>1\)/);
 assert.match(script,/drive\.peekCatalog\(target\)/);
 assert.match(script,/navigator\.onLine/);
 assert.match(script,/drive\.explorerCanWarm\(\)/);
 assert.match(script,/warmed\.size>=18/);
 assert.match(drive,/publish\(c,cached,true\)/);
 assert.match(drive,/if\(!partial\)updateFolderCount/);
});
