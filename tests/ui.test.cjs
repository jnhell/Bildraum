const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const read=f=>require('node:fs').readFileSync(f,'utf8');
const html=read('index.html');
function element(){
 const classes=new Set(),handlers={};
 return {isConnected:true,children:[],dataset:{},attrs:{},classList:{
  add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),
  toggle:(k,v)=>v?classes.add(k):classes.delete(k)
 },append(node){this.children.push(node)},setAttribute(k,v){this.attrs[k]=v},
 addEventListener:(event,fn)=>handlers[event]=fn,emit:(event,v)=>handlers[event]?.(v)};
}
function fixture(){
 const tasks=new Map(),window=element(),document=element(),node=element();
 document.createElement=element;document.querySelectorAll=()=>[];
 const ctx=vm.createContext({window,document,navigator:{},clearTimeout:id=>tasks.delete(id),
  setTimeout:(fn,delay)=>{tasks.set(delay,fn);return delay}});
 const g=vm.runInContext(read('ui-components.js')+'\n'+read('gestures.js')+'\nGestures',ctx);
 const pointer={pointerId:1,isPrimary:true,button:0,clientX:50,clientY:100};
 let opens=0;
 const hold=g.bindHold(node,()=>opens++,{feedback:true,capture:true});
 const fire=delay=>tasks.get(delay)?.();
 return {ctx,node,window,document,hold,fire,pointer,opens:()=>opens};
}
test('tap remains a normal click',()=>{
 const f=fixture();f.node.onpointerdown(f.pointer);f.node.onpointerup(f.pointer);
 f.fire(450);assert.equal(f.opens(),0);assert.equal(f.hold.consume({detail:1}),false);
});
test('hold opens once with feedback and suppresses only the following pointer click',()=>{
 const f=fixture();f.node.onpointerdown(f.pointer);f.fire(150);
 assert.ok(f.node.classList.contains('holding'));f.fire(450);f.fire(450);
 assert.equal(f.opens(),1);assert.ok(!f.node.classList.contains('holding'));
 assert.equal(f.hold.consume({detail:0}),false);
 assert.equal(f.hold.consume({detail:1}),true);assert.equal(f.hold.consume({detail:1}),false);
});
test('movement, hidden tab, blur, cancellation and detached tile cancel the hold',()=>{
 for(const interrupt of [f=>f.node.onpointermove({...f.pointer,clientX:61}),
  f=>{f.document.hidden=true;f.document.emit('visibilitychange')},f=>f.window.emit('blur'),
  f=>f.node.onpointercancel(f.pointer),f=>f.node.isConnected=false]){
  const f=fixture();f.node.onpointerdown(f.pointer);f.fire(150);interrupt(f);f.fire(450);
  assert.equal(f.opens(),0);assert.ok(!f.node.classList.contains('holding'));
 }
});
test('star controls share selection, keyboard labels and click value',()=>{
 const {ctx}=fixture(),group=element();let value;
 ctx.createStarButtons(group,n=>value=n);
 ctx.paintStars(group,3);
 assert.equal(group.children.length,5);
 assert.equal(group.children.map(b=>b.textContent).join(''),'★★★☆☆');
 assert.equal(group.children[2].attrs['aria-pressed'],'true');
 assert.equal(group.children[0].attrs['aria-label'],'1 Stern');
 group.children[3].onclick();assert.equal(value,4);
 ctx.paintStars(group,0);assert.ok(group.children.every(b=>b.attrs['aria-pressed']==='false'));
});
test('dialog fits reduced keyboard viewport and closes only on two outside events',()=>{
 const {ctx,node}=fixture();
 assert.equal(ctx.dialogViewport(320,80,390,0).maxHeight,296);
 node.open=true;node.close=()=>node.open=false;
 node.getBoundingClientRect=()=>({top:20,left:20,bottom:120,right:120});
 ctx.closeOnBackdrop(node);
 const outside={target:node,clientX:15,clientY:50};
 node.emit('pointerdown',{...outside,clientX:50});node.emit('click',outside);assert.ok(node.open);
 node.emit('pointerdown',outside);node.emit('click',outside);assert.ok(!node.open);
});
test('all classic scripts parse in the same scope in document order',()=>{
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 const chunks=scripts.map(([,attrs,body])=>attrs?read(attrs.match(/src="\.\/([^"]+)"/)[1]):body);
 new vm.Script(chunks.join('\n;\n'));
});
test('worker installs both stylesheets, scripts and all five local fonts',async()=>{
 const events={},cached=new Set(),root='https://example.test/Bildraum/';
 const self={registration:{scope:root},addEventListener:(name,fn)=>events[name]=fn};
 vm.runInNewContext(read('sw.js'),{self,URL,caches:{open:async()=>({put:async url=>cached.add(url)})},
  fetch:async()=>({ok:true,clone:()=>({text:async()=>html})})});
 let installing;events.install({waitUntil:p=>installing=p});await installing;
 assert.match(html,/style-src 'self'/);
 for(const [,path] of html.matchAll(/(?:src|href)="\.\/([^"]+\.(?:css|js))"/g))assert.ok(cached.has(root+path),path);
 const fonts=[...read('bildraum.css').matchAll(/url\("\.\/([^"]+\.woff2)"\)/g)];
 assert.equal(fonts.length,5);
 for(const [,path] of fonts)assert.ok(cached.has(root+path),path);
});
test('shuffle controls use one icon source; undo controls share the same glyph',()=>{
 const ui=read('ui-components.js');
 for(const id of ['shuffleHero','albumHeroShuffle','albumShuffle'])assert.match(html,new RegExp('id="'+id+'"[^>]*data-ui-icon="shuffle"'));
 for(const id of ['swipeUndo','focusInlineUndo','swipeDoneUndo','focusDoneUndo','albumTagGameUndo','detailReviewUndo','tagReviewUndo'])assert.match(html,new RegExp('id="'+id+'"[^>]*data-ui-icon="undo"'));
 assert.match(ui,/function applyUIIcon\(button,name\)/);
});
test('pre-styled action buttons receive their SVG even when the icon class is already present',()=>{
 const {ctx,document}=fixture();
 const aperture=element(),focus=element();
 aperture.dataset.uiIcon='aperture';focus.dataset.uiIcon='focus';
 for(const button of [aperture,focus])button.classList.add('ui-action-icon');
 document.querySelectorAll=selector=>selector==='[data-ui-icon]'?[aperture,focus]:[];
 ctx.initUIActionIcons();
 assert.match(aperture.innerHTML,/<svg[^>]*>.*<circle/);
 assert.match(focus.innerHTML,/<svg[^>]*>.*<path/);
 const first=aperture.innerHTML;ctx.initUIActionIcons();assert.equal(aperture.innerHTML,first);
});
test('Pro and Einordnen share the same opaque workspace, photo surface, radius and padding',()=>{
 const css=read('bildraum.css');
 assert.match(css,/body:is\(\.tag-mode,\.pro-mode\)::before\{[^}]*position:fixed;inset:0;z-index:99;background:var\(--tag-work-surface\)/);
 assert.match(css,/body:is\(\.tag-mode,\.pro-mode\) #viewer\.active\{[^}]*--tag-photo-padding:12px;[^}]*border-radius:var\(--radius-button\);background:var\(--work-photo-surface\);overflow:hidden/);
 assert.match(css,/body:is\(\.tag-mode,\.pro-mode\) \.image-layer\{background:var\(--work-photo-surface\)/);
 assert.match(html,/const padding=tagMode\|\|window\.BildraumPro\?\.isOpen\(\)\?/);
});
test('aperture is a symmetric six-blade contour inside its circular outline',()=>{
 const {ctx}=fixture(),button=element();ctx.applyUIIcon(button,'aperture');
 assert.match(button.innerHTML,/<circle cx="12" cy="12" r="10"\/>/);
 assert.match(button.innerHTML,/d="m14\.31 8 5\.74 9\.94M9\.69 8h11\.48M7\.38 12l5\.74-9\.94M9\.69 16 3\.95 6\.06M14\.31 16H2\.83M16\.62 12l-5\.74 9\.94"/);
});
