const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {eligible,tilt,crop,angleDelta}=require('../holo-card.js');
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
test('reveal animation does not override immersive opacity',()=>{
 const css=fs.readFileSync('holo-card.css','utf8');
 const reveal=css.match(/@keyframes holo-reveal\{[^\n]+/)[0];
 assert.ok(!reveal.includes('opacity:'));
 assert.match(css,/#holoDialog\.is-immersed \.holo-entrance\{opacity:0/);
});
