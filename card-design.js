'use strict';
(function(root){
 const patterns=['lines','diamond','rings','prism','waves','facets','shards','kaleido','aurora','mosaic','starburst'];
 const hex=/^#[0-9a-f]{6}$/i;
 const color=v=>v==='gold'||v==='silver'?v:typeof v==='string'&&hex.test(v)?v.toLowerCase():'silver';
 function emoji(v){if(typeof v!=='string')return '';const s=v.trim().slice(0,32);if(!s)return '';const g=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s)][0]?.segment:Array.from(s)[0];return g&&/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(g)?g:''}
 function clean(v){return {title:typeof v?.title==='string'?v.title.trim().slice(0,100):'',pattern:patterns.includes(v?.pattern)?v.pattern:'auto',color:color(v?.color),emoji:emoji(v?.emoji)}}
 function cleanMap(raw){const out=Object.create(null);if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;for(const [k,v] of Object.entries(raw)){if(typeof k!=='string'||!k||k.length>4096||!v||typeof v!=='object')continue;out[k]=clean(v)}return out}
 function title(v,photo,fallback=''){return clean(v).title||fallback||String(photo?.name||'').replace(/\.[^.]{1,8}$/,'')||'Foto'}
 // The first slots keep the photograph's dominant tones. Additional slots favor
 // distinct, sufficiently represented hues and brighter variants of those same hues.
 function hsv(rgb){
  const [r,g,b]=rgb.map(v=>v/255),v=Math.max(r,g,b),lo=Math.min(r,g,b),c=v-lo;
  let h=0;if(c){h=v===r?((g-b)/c)%6:v===g?(b-r)/c+2:(r-g)/c+4;h=(h*60+360)%360;}
  return {h,s:v?c/v:0,v,c};
 }
 function fromHSV(h,s,v){
  const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;
  const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return rgb.map(n=>Math.round((n+m)*255));
 }
 function palette(rgba,max=8){
  max=Math.max(0,Math.min(12,Math.floor(max)||0));if(!max)return [];
  const bins=new Map();let total=0;
  for(let i=0;i+3<rgba.length;i+=4){
   if(rgba[i+3]<128)continue;const r=rgba[i],g=rgba[i+1],b=rgba[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
   if(hi<24||lo>237)continue;
   const k=[r>>5,g>>5,b>>5].join(','),a=bins.get(k)||[0,0,0,0];a[0]+=r;a[1]+=g;a[2]+=b;a[3]++;bins.set(k,a);total++;
  }
  const items=[...bins.values()].map(a=>{const rgb=a.slice(0,3).map(n=>Math.round(n/a[3]));return {rgb,count:a[3],...hsv(rgb)}}).sort((a,b)=>b.count-a.count);
  const chosen=[],distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),add=(rgb,gap=55)=>{if(chosen.length>=max||chosen.some(x=>distance(x,rgb)<gap))return false;chosen.push(rgb);return true};
  // Keep the most common tones without filling the whole palette with greys.
  for(const x of items){add(x.rgb);if(chosen.length>=Math.min(2,max))break}
  const minCount=Math.max(2,Math.ceil(total*.002)),accents=items.filter(x=>x.count>=minCount&&x.c>=.10&&x.s>=.20);
  const rank=x=>Math.sqrt(x.count)*(0.35+x.s)**1.4*(.25+x.c)*(0.5+x.v);
  accents.sort((a,b)=>rank(b)-rank(a));
  const hueDistance=(a,b)=>Math.abs((a-b+540)%360-180),hues=[];
  // A hue-preserving vivid alternative, only when a real sampled color supports it.
  for(const x of accents){
   if(chosen.length>=max||hues.some(h=>hueDistance(h,x.h)<25))continue;
   hues.push(x.h);
   const vibrant=fromHSV(x.h,Math.max(x.s,.71),Math.max(x.v,.80));
   add(vibrant,48);
  }
  // Also retain real, unaltered colors when they add useful variation.
  for(const x of accents)add(x.rgb);
  for(const x of items)add(x.rgb);
  return chosen.map(rgb=>'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''));
 }
 // Fit a fully laid-out card, without changing its internal text or photo geometry.
 function previewScale(width,height,availableWidth,availableHeight){
  if(![width,height,availableWidth,availableHeight].every(Number.isFinite)||width<=0||height<=0)return {scale:0,width:0,height:0};
  const scale=Math.max(0,Math.min(1,availableWidth/width,availableHeight/height));
  return {scale,width:width*scale,height:height*scale};
 }
 function cardRatio(ratio){return Number.isFinite(ratio)&&ratio>0?Math.max(.62,Math.min(2.2,ratio)):1}
 const api={patterns,clean,cleanMap,title,palette,emoji,previewScale,cardRatio};if(typeof module==='object'&&module.exports)module.exports=api;else root.BildraumCardDesign=api;
})(typeof window==='undefined'?globalThis:window);
