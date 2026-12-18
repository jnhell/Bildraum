const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
test('each cache scope has a label with help and a value with its own delete control',()=>{
 const cache=html.slice(html.indexOf('id="cacheHeading"'),html.indexOf('id="cacheStatus"'));
 for(const [label,output,action] of [['Gesamter Cache','cacheSize','clearAllCache'],['Cache dieses Ordners','folderCacheSize','clearFolderCache']]){
  const block=cache.slice(cache.indexOf('<span>'+label+'</span>'));
  const next=block.slice(0,block.indexOf('</div></div>',block.indexOf('cache-value-row')));
  assert.match(next,/class="setting-info icon-control"/);
  assert.match(next,new RegExp('class="cache-row cache-value-row"><output id="'+output+'"[^]*?id="'+action+'"'));
 }
 assert.match(cache,/class="cache-block" id="folderCacheRow" hidden/);
});
test('both cache controls require confirmation and retain their deletion scope',async()=>{
 const buttons={},calls=[],prompts=[];
 let approved=false;
 const ctx=vm.createContext({currentFolderId:'album-a',$:id=>buttons[id]??=( {} ),confirm:message=>{prompts.push(message);return approved;},clearCache:async(...args)=>{calls.push(args);return true;},navNotice:()=>{}});
 for(const line of html.split('\n').filter(l=>/^\$\('clear(?:Folder|All)Cache'\)\.onclick=/.test(l)))vm.runInContext(line,ctx);
 await buttons.clearAllCache.onclick();await buttons.clearFolderCache.onclick();
 assert.equal(prompts.length,2);assert.deepEqual(calls,[]);
 approved=true;
 await buttons.clearAllCache.onclick();await buttons.clearFolderCache.onclick();
 assert.deepEqual(calls,[[],['album-a']]);
 ctx.currentFolderId=null;await buttons.clearFolderCache.onclick();
 assert.equal(calls.length,2);
});
test('landing section rows keep the drag handle and keyboard ordering without arrow buttons',()=>{
 const code=html.slice(html.indexOf('function renderLandingSettings(){'),html.indexOf('let captureScanTimer='));
 assert.match(code,/row\.append\(grip,name,toggle\);/);
 assert.match(code,/grip\.onpointerdown=/);
 assert.match(code,/grip\.onkeydown=/);
 assert.match(code,/ArrowUp','ArrowDown/);
 assert.doesNotMatch(code,/row\.append\(button\)/);
});
