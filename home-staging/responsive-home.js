'use strict';
// Shared, viewport-oriented hero selection. Keep the alternative formats
// available for small albums and offline browsing.
(function(root){
 function orientation(ratio){return ratio>=1.15?'landscape':ratio<=.9?'portrait':'square'}
 function matchScore(ratio,target){
  if(!Number.isFinite(ratio)||ratio<=0)return Infinity;
  return Math.abs(Math.log(ratio/Math.max(.25,target)));
 }
 function pool(items,target,ratioOf=p=>p.ratio){
  const valid=items.filter(p=>Number.isFinite(ratioOf(p))&&ratioOf(p)>0);
  const preferred=valid.filter(p=>orientation(ratioOf(p))===orientation(target));
  const source=preferred.length?preferred:valid;
  // Prefer a fitting ratio, but preserve some variety for the random draw.
  const best=source.reduce((n,p)=>Math.min(n,matchScore(ratioOf(p),target)),Infinity);
  return source.filter(p=>matchScore(ratioOf(p),target)<=best+.5);
 }
 function targetFor(width,height){return width>0&&height>0?width/height:1}
 const api={orientation,matchScore,pool,targetFor};
 if(typeof module==='object'&&module.exports){module.exports=api;return}root.BildraumResponsiveHome=api;
})(typeof window==='undefined'?globalThis:window);
