'use strict';
(function(root){
 const folderMime='application/vnd.google-apps.folder';
 const imageExt=/\.(?:jpe?g|jfif|png|webp|gif|bmp|tiff?|heic|heif|avif|ico|svg|jxl|dng|arw|srf|sr2|cr2|cr3|crw|nef|nrw|orf|rw2|raf|pef|srw|raw|rwl|3fr|iiq|x3f|erf|kdc|dcr|mos|mef|mrw|rwz)$/i;
 const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
 function isPhoto(m){
  if(!m||!validId(m.id)||typeof m.name!=='string')return false;
  const mime=(m.mimeType||'').toLowerCase();
  if(mime.startsWith('image/'))return true;
  if(mime.startsWith('video/')||mime.startsWith('audio/')||mime.startsWith('text/')||mime.startsWith('application/vnd.google-apps.')||/pdf|zip|gzip|xml|json/.test(mime))return false;
  return (!mime||mime==='application/octet-stream'||mime==='binary/octet-stream'||mime.startsWith('application/x-')||/^application\/(?:heic|heif|tiff|dng|raw|jpeg|png|jxl)$/.test(mime))&&imageExt.test(m.name);
 }
 const folderKey=(owner,id)=>validId(owner)&&validId(id)?'drive:'+owner+':'+id:'';
 const classify=(rows,hidden=()=>false)=>{
  const folders=[],pictures=[];
  for(const r of rows||[]){
   if(!validId(r?.id)||typeof r.name!=='string')continue;
   if(r.mimeType===folderMime){if(!hidden(r.id)&&!r.name.startsWith('.Bildraum-Cache'))folders.push(r)}
   else if(isPhoto(r))pictures.push(r)
  }
  folders.sort((a,b)=>a.name.localeCompare(b.name,'de',{numeric:true,sensitivity:'base'}));
  return {folders,pictures,type:folders.length?'branch':pictures.length?'album':'empty'};
 };
 function initialFavorites(records,v){if(Array.isArray(v))return new Set(v.filter(x=>typeof x==='string'));return new Set(records.filter(r=>r.driveId).map(r=>r.id))}
 function isFavorite(r,pins){return !r.driveId||pins.has(r.id)}
 function canBrowse(owner,id,hidden){const key=folderKey(owner,id);return !!key&&!hidden(key)}
 // The view identity is independent of album identity and of localized names.
 function routeKey(tab,path){return tab==='drive'?'drive-explorer:'+path.map(x=>x.id).join('/'): 'home'}
 function scrollKey(tab,path,wide){return (wide?'rail:':'phone:')+routeKey(tab,path)}
 function remember(map,key,value,limit=60){map.delete(key);map.set(key,value);while(map.size>limit)map.delete(map.keys().next().value)}
 const api={routeKey,scrollKey,remember,validId,folderMime,isPhoto,folderKey,classify,initialFavorites,isFavorite,canBrowse};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BildraumExplorerCore=api;
})(globalThis);
