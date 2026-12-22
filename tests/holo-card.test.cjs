const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {eligible,tilt,crop,angleDelta,findHighlights,sparkleStrength,rimShadow,recessOffsets,detailRail,foilPattern,FOILS,flashDelay,FLASH_DURATION,FLASH_SPARK,ZOOM}=require('../holo-card.js');
test('only five-star photographs in normal detail qualify; album opt-out wins',()=>{
 for(const stars of [0,1,2,3,4,6,undefined])assert.equal(eligible(stars,true,true),false);
 assert.equal(eligible(5,true,true),true);
 assert.equal(eligible(5,undefined,true),true);
 assert.equal(eligible(5,false,true),false);
 assert.equal(eligible(5,true,false),false);
});
test('tilt wraps angles at the seam, clamps travel and maps landscape axes',()=>{
 assert.equal(angleDelta(-179,179),2);
 assert.deepEqual(tilt(0,0,{beta:0,gamma:0}),{x:0,y:0});
 assert.deepEqual(tilt(80,-80,{beta:0,gamma:0}),{x:-1,y:1});
 const landscape=tilt(24,0,{beta:0,gamma:0},90);
 assert.ok(Math.abs(landscape.x-1)<.001);assert.ok(Math.abs(landscape.y)<.001);
 assert.equal(tilt(null,0,{beta:0,gamma:0}),null);
});
test('immersive crop never exposes space outside actual photograph',()=>{
 for(const [w,h,iw,ih] of [[390,780,1500,1000],[1300,800,400,600],[400,400,100,100]]){
  for(const x of [-2,-1,0,1,2])for(const y of [-2,-1,0,1,2]){
   const f=crop(w,h,iw,ih,x,y);
   assert.ok(f.width>=w&&f.height>=h);
   assert.ok(Math.abs(f.x)<=(f.width-w)/2&&Math.abs(f.y)<=(f.height-h)/2);
  }
 }
 assert.equal(crop(0,100,100,100),null);
});
test('holo assets are pre-cached, markup is accessible, album preference is persisted',()=>{
 const html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
 for(const asset of ['holo-card.js','holo-card.css']){assert.ok(html.includes('./'+asset));assert.ok(sw.includes("'"+asset+"'"));}
 assert.match(html,/id="holoTrigger"[^>]*aria-label="Holo-Karte entdecken"[^>]*hidden/);
 assert.match(html,/holoEnabled:a\.holoEnabled!==false/);
 assert.match(html,/id="holoDialog" aria-labelledby="holoTitle"/);
});
test('sparkle is above the fixed photo viewer and below the app navigation',()=>{
 const css=fs.readFileSync('holo-card.css','utf8'),app=fs.readFileSync('bildraum.css','utf8');
 const sparkle=Number(css.match(/#holoTrigger\{[^}]*z-index:(\d+)/)[1]);
 const viewer=Number(app.match(/\.viewer\{[^}]*z-index:(\d+)/)[1]);
 const nav=Number(app.match(/header#navigation\{[^}]*z-index:(\d+)/)[1]);
 assert.ok(sparkle>viewer&&sparkle<nav);
});
test('the card itself is the clipped immersive viewport; there is no separate mode',()=>{
 const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('holo-card.css','utf8'),js=fs.readFileSync('holo-card.js','utf8');
 assert.match(html,/id="holoPhotoWindow"><div id="holoImagePlane"><img id="holoImage"/);
 assert.match(html,/id="holoHighlights" aria-hidden="true"/);
 assert.doesNotMatch(html,/holoImmersive|holoImmerse/);
 assert.doesNotMatch(js,/setImmersed/);
 assert.match(css,/\.holo-photo\{[^}]*overflow:hidden/);
 assert.match(css,/@keyframes holo-card-flash/);
 assert.ok(ZOOM>1&&ZOOM<1.4);
 const fit=crop(100,150,100,150,1,1);
 assert.ok(fit.x>0&&fit.y>0);
});
function picture(w,h,value=30){
 const pixels=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<pixels.length;i+=4){pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=255;}
 return pixels;
}
function patch(pixels,w,h,cx,cy,r,value){
 for(let y=Math.max(0,cy-r);y<=Math.min(h-1,cy+r);y++)for(let x=Math.max(0,cx-r);x<=Math.min(w-1,cx+r);x++){
  const i=(y*w+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=value;
 }
}
test('real bright peaks are located, capped and spread apart, without inventing lights',()=>{
 const w=120,h=100,p=picture(w,h);
 const spots=[[12,12],[35,12],[58,12],[81,12],[104,12],[12,35],[35,35],[58,35],[81,35],[104,35],[12,58],[35,58]];
 for(const [x,y] of spots)patch(p,w,h,x,y,1,255);
 const found=findHighlights(p,w,h);
 assert.equal(found.length,10);
 for(const point of found)assert.ok(spots.some(([x,y])=>Math.hypot(point.x*w-x,point.y*h-y)<3));
 assert.equal(findHighlights(p,w,h,5).length,5);
 assert.equal(findHighlights(p,w,h,0).length,0);
 assert.deepEqual(findHighlights(picture(w,h,255),w,h),[]);
 assert.deepEqual(findHighlights(picture(w,h,30),w,h),[]);
 const broad=picture(w,h);patch(broad,w,h,60,50,35,255);
 assert.deepEqual(findHighlights(broad,w,h),[]);
});
test('isolated bright highlights shimmer only near matching angles while moving',()=>{
 assert.equal(sparkleStrength(.33,0,0,0),0);
 assert.equal(sparkleStrength(.33,0,0,1),1);
 assert.equal(sparkleStrength(-1,0,0,1),0);
 assert.ok(sparkleStrength(.4,0,0,.7)>0);
});

test('card travel is reduced further while still reaching all the photo edges',()=>{
 const old=crop(360,480,750,1000,1,1,1.16);
 const now=crop(360,480,750,1000,1,1);
 assert.ok(Math.abs(now.x/old.x-0.625)<.001);
 assert.ok(Math.abs(now.y/old.y-0.625)<.001);
 assert.ok(Math.abs(now.width/360-1.10)<.001);
 assert.ok(Math.abs(now.x-(now.width-360)/2)<.001);
});
test('recess shadow follows both tilt axes, is centered at rest and bounded on large cards',()=>{
 assert.deepEqual(rimShadow(360,0,0),{x:0,y:0});
 assert.deepEqual(rimShadow(2000,4,-4),{x:18,y:-18});
 const left=rimShadow(360,-.5,.3),right=rimShadow(360,.5,-.3);
 assert.equal(left.x,-right.x);
 assert.equal(left.y,-right.y);
 const css=fs.readFileSync('holo-card.css','utf8');
 assert.match(css,/\.holo-photo::after\{[^}]*box-shadow:inset/);
 assert.match(css,/var\(--rim-shadow-x,0px\) var\(--rim-shadow-y,0px\)/);
});

test('each photo has a stable foil texture, with five distinct variants',()=>{
 const keys=Array.from({length:100},(_,i)=>'album/photo'+i);
 const variants=new Set(keys.map(foilPattern));
 assert.equal(variants.size,FOILS.length);assert.equal(FOILS.length,5);
 for(const key of keys)assert.equal(foilPattern(key),foilPattern(key));
 const css=fs.readFileSync('holo-card.css','utf8');
 for(const foil of FOILS.filter(x=>x!=='lines'))assert.ok(css.includes('data-foil="'+foil+'"'));
});
test('detail highlights run top to bottom in less than half a second',()=>{
 assert.equal(flashDelay(0),0);assert.ok(flashDelay(.25)<flashDelay(.75));
 assert.ok(flashDelay(1)+FLASH_SPARK<=500);
 assert.equal(flashDelay(1)+FLASH_SPARK,FLASH_DURATION);
 const html=fs.readFileSync('index.html','utf8'),loader=fs.readFileSync('image-loader.js','utf8'),css=fs.readFileSync('holo-card.css','utf8'),js=fs.readFileSync('holo-card.js','utf8');
 assert.match(html,/id="holoDetailFlash" aria-hidden="true" hidden/);
 assert.match(loader,/BildraumHolo\?\.photoShown\(photos\[i\]\)/);
 assert.match(js,/detailSeen\.has\(key\)/);
 assert.match(js,/viewer\.addEventListener\('pointerdown',clearDetailFlash/);
 assert.match(css,/holo-detail-spark 210ms/);
 assert.match(css,/\.holo-peak,#holoDetailFlash\{display:none!important/);
});

test('photo parallax and rim shadow both reverse relative to the card tilt, without increasing travel',()=>{
 const travel=crop(360,480,750,1000,1,1);
 for(const x of [-1,-.5,.5,1])for(const y of [-1,-.5,.5,1]){
  const {image,shadow}=recessOffsets(travel,360,x,y);
  assert.equal(image.x,-travel.x*x);assert.equal(image.y,-travel.y*y);
  assert.deepEqual(shadow,rimShadow(360,-x,-y));
 }
 const neutral=recessOffsets(travel,360,0,0);
 for(const val of [...Object.values(neutral.image),...Object.values(neutral.shadow)])assert.ok(val===0);
 assert.match(fs.readFileSync('holo-card.js','utf8'),/recessOffsets\(travel,rimWidth,pos.x,pos.y\)/);
});

test('Holo action uses free top/right letterbox space and only reserves a rail for overlapping photos',()=>{
 const size=44,top=8,right=8,edge=top+size+4;
 assert.equal(detailRail(390,844,1.5),0); // landscape on phone: top space
 assert.equal(detailRail(1366,1024,.75),0); // portrait on tablet: right space
 assert.equal(detailRail(390,844,390/844),edge); // phone-shaped photo: needs rail
 assert.equal(detailRail(1366,1024,1366/1024),edge);
 assert.equal(detailRail(390,844,390/844,47,8),95); // notch/safe area
 for(const [w,h] of [[320,740],[390,844],[768,1024],[1366,1024],[1920,1080]])for(const ratio of [.35,.5,.75,1,1.33,1.5,2,3]){
  const inset=detailRail(w,h,ratio),height=Math.min(h-inset,w/ratio),width=height*ratio;
  const photoTop=inset+(h-inset-height)/2,photoRight=(w+width)/2;
  assert.ok(photoTop>=top+size||photoRight<=w-right-size,`${w}x${h} ${ratio}`);
 }
 const css=fs.readFileSync('holo-card.css','utf8'),js=fs.readFileSync('holo-card.js','utf8'),html=fs.readFileSync('index.html','utf8');
 assert.match(css,/#holoTrigger\{[^}]*top:max\(8px,env\(safe-area-inset-top\)\)/);
 assert.match(css,/padding-top:var\(--holo-top-inset,0px\)/);
 assert.match(js,/target<0&&zoom<=1\.001&&!fillToggle\.checked/);
 assert.doesNotMatch(js,/\btarget=\{x:/,'card tilt must not shadow the detail swipe index');
 assert.match(js,/tiltTarget=\{x:/);
 assert.match(html,/BildraumHolo\?\.detailInset\(p,w,availableHeight,r\)/);
});

test('Holo button and its reserved space follow the floating menu; first-view photo glints do not',()=>{
 const js=fs.readFileSync('holo-card.js','utf8'),html=fs.readFileSync('index.html','utf8');
 assert.match(js,/function detailMenuOpen\(\)\{return host\?host.menu\(\):menuVisible&&!ratingPanel\.hidden;\}/);
 assert.match(js,/function detailInset[\s\S]*?if\(!normal\(\)\|\|!detailMenuOpen\(\)/);
 assert.match(js,/const allowed=!!p&&photoEligible\(\)&&detailMenuOpen\(\)/);
 assert.match(js,/new MutationObserver\(sync\)\.observe\(ratingPanel,\{attributes:true,attributeFilter:\['hidden'\]\}\)/);
 assert.match(html,/function setMenu\(visible\)[^\n]*menuVisible=visible;[^\n]*BildraumHolo\?\.sync\(\)/);
 const flash=js.slice(js.indexOf('function photoShown('),js.indexOf('function render(){'));
 assert.doesNotMatch(flash,/detailMenuOpen|menuVisible|ratingPanel/);
});

test('moment title belongs above the photo and EXIF plaque follows the stars, within the card sizing calculation',()=>{
 const html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('holo-card.js','utf8'),css=fs.readFileSync('holo-card.css','utf8');
 const card=html.slice(html.indexOf('id="holoCard"'),html.indexOf('class="holo-reveal-shine"'));
 assert.ok(card.indexOf('id="holoMoment"')<card.indexOf('id="holoPhotoWindow"'));
 assert.ok(card.indexOf('class="holo-stars"')<card.indexOf('id="holoCapture"'));
 for(const field of ['Aperture','Exposure','ISO','Focal'])assert.ok(card.includes('id="holo'+field+'"'));
 assert.match(js,/momentHeading\.hidden=!title/);
 assert.match(js,/momentHeading\.offsetHeight\+card\.querySelector\('\.holo-stars'\)\.offsetHeight\+capturePanel\.offsetHeight/);
 assert.match(css,/#holoCard\.holo-compact \.holo-capture\{grid-template-columns:repeat\(2,/);
 assert.match(js,/captureRequest\?\.abort\(\);captureRequest=null/);
});
test('card reads cached EXIF instantly and ignores stale asynchronous metadata after opening another photo',async()=>{
 const vm=require('node:vm'),js=fs.readFileSync('holo-card.js','utf8');
 const values=[],title={},p={key:'a'},q={key:'b'};let resolveA,resolveB;
 const core={cached:p=>({iso:p===q?200:100}),forPhoto:p=>new Promise(r=>p===q?resolveB=r:resolveA=r)};
 const ctx=vm.createContext({host:null,$:()=>({}),index:0,photos:[p,q],size(){},window:{BildraumPhotoMetadata:core},BildraumTimeline:{photoMomentTitle:p=>p===q?'Zweiter Moment':'Erster Moment'},momentHeading:title,paintCapture:data=>values.push(data.iso),AbortController,current:p,currentAlbum:'album',opened:true,captureRequest:null});
 vm.runInContext(js.slice(js.indexOf('function loadCardDetails('),js.indexOf('function size(){')),ctx);
 ctx.loadCardDetails();assert.equal(title.textContent,'Erster Moment');assert.deepEqual(values,[100]);
 ctx.current=q;ctx.loadCardDetails();assert.equal(title.textContent,'Zweiter Moment');resolveA({iso:999});await Promise.resolve();assert.deepEqual(values,[100,200]);
 resolveB({iso:400});await Promise.resolve();assert.deepEqual(values,[100,200,400]);
});

test('receiver uses the identical collector code and markup, real photo light and numbered camera details',()=>{
 const receiver=fs.readFileSync('film/preview.js','utf8'),film=fs.readFileSync('film/preview.html','utf8'),main=fs.readFileSync('index.html','utf8');
 assert.match(receiver,/holoCore.mount\(/);
 assert.match(receiver,/rating:p=>votes\[Number\(p\?\.key\)\]/);
 for(const id of ['holoStage','holoMeta','holoNumber','holoLens','holoCamera','holoAmbientImage'])for(const doc of [film,main])assert.ok(doc.includes('id="'+id+'"'));
 assert.match(film,/href="..\/holo-card.css"/);
 assert.match(receiver,/new File\(\[photos81\[current\]\]/);
});
