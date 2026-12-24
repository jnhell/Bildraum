'use strict';
(function(root){
 const patterns=['lines','diamond','rings','prism','waves'];
 const hex=/^#[0-9a-f]{6}$/i;
 const color=v=>v==='gold'||v==='silver'?v:typeof v==='string'&&hex.test(v)?v.toLowerCase():'silver';
 function emoji(v){if(typeof v!=='string')return '';const s=v.trim().slice(0,32);if(!s)return '';const g=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s)][0]?.segment:Array.from(s)[0];return g&&/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(g)?g:''}
 function clean(v){return {title:typeof v?.title==='string'?v.title.trim().slice(0,100):'',pattern:patterns.includes(v?.pattern)?v.pattern:'auto',color:color(v?.color),emoji:emoji(v?.emoji)}}
 function cleanMap(raw){const out=Object.create(null);if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;for(const [k,v] of Object.entries(raw)){if(typeof k!=='string'||!k||k.length>4096||!v||typeof v!=='object')continue;out[k]=clean(v)}return out}
 function title(v,photo,fallback=''){return clean(v).title||fallback||String(photo?.name||'').replace(/\.[^.]{1,8}$/,'')||'Foto'}
 function palette(rgba,max=4){
  const bins=new Map();for(let i=0;i+3<rgba.length;i+=4){if(rgba[i+3]<128)continue;const r=rgba[i],g=rgba[i+1],b=rgba[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);if(hi<24||lo>237)continue;const k=[r>>5,g>>5,b>>5].join(',');const a=bins.get(k)||[0,0,0,0];a[0]+=r;a[1]+=g;a[2]+=b;a[3]++;bins.set(k,a)}
  const items=[...bins.values()].map(a=>{const rgb=a.slice(0,3).map(n=>Math.round(n/a[3]));return {rgb,score:a[3]*(1+(Math.max(...rgb)-Math.min(...rgb))/510)}}).sort((a,b)=>b.score-a.score);
  const chosen=[];for(const x of items){if(chosen.some(y=>Math.hypot(...x.rgb.map((v,i)=>v-y.rgb[i]))<66))continue;chosen.push(x);if(chosen.length>=max)break}return chosen.map(({rgb})=>'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''));
 }
 const api={patterns,clean,cleanMap,title,palette,emoji};if(typeof module==='object'&&module.exports)module.exports=api;else root.BildraumCardDesign=api;
})(typeof window==='undefined'?globalThis:window);
