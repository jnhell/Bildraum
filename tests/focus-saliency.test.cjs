const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyzePixels}=require('../focus-saliency.js');
function image(w,h,paint){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(paint(x,y),4*(y*w+x));return data}
test('uniform and transparent images fall back to center',()=>{
 assert.deepEqual(analyzePixels(image(64,48,()=>[120,120,120,255]),64,48),{x:.5,y:.5});
 assert.deepEqual(analyzePixels(image(64,48,()=>[120,120,120,0]),64,48),{x:.5,y:.5});
});
test('off-center contrasting subject receives an off-center focus',()=>{
 const p=analyzePixels(image(64,48,(x,y)=>x>43&&x<56&&y>9&&y<24?[240,40,40,255]:[90,90,90,255]),64,48);
 assert.ok(p.x>.65&&p.x<.94&&p.y>.12&&p.y<.51,JSON.stringify(p));
});
