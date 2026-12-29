'use strict';
// Folder tags are library metadata, not image tag groups. The name index is
// local-only and contains strings, never thumbnails or original image bytes.
window.BildraumAlbumTags=(()=>{
 const el=id=>document.getElementById(id);
 const fold=s=>String(s??'').normalize('NFC').trim().toLocaleLowerCase('de');
 const label=s=>typeof s==='string'?s.normalize('NFC').trim().replace(/\s+/g,' ').slice(0,60):'';
 function clean(values,limit=40){
  const found=new Map();
  for(const raw of Array.isArray(values)?values:[]){const name=label(raw),key=fold(name);if(name&&!found.has(key))found.set(key,name);if(found.size>=limit)break;}
  return [...found.values()];
 }
 const sortNames=a=>a.slice().sort((x,y)=>x.localeCompare(y,'de',{sensitivity:'base'}));
 const tags=id=>clean(library.albums[id]?.albumTags);
 const known=()=>recentFolders.filter(r=>!albumHidden(r.id));
 const publicTags=()=>sortNames(clean(known().flatMap(r=>tags(r.id)),500));
 const allTags=()=>sortNames(clean([...(library.albumTagCatalog||[]),...publicTags()],500));
 const selected=new Set(),names=new Map(),pending=new Map();
 let chipsOpen=false,filterSignature='',queryTimer=0,refreshFrame=0,draft=[],recordId=null,saving=false;
 const query=()=>fold(el('albumSearchInput')?.value);
 const active=()=>!!query()||selected.size>0;
 function chip(text,pressed,onClick){
  const b=document.createElement('button');b.type='button';b.className='album-tag-chip';b.textContent=text;b.setAttribute('aria-pressed',String(pressed));b.onclick=onClick;return b;
 }
 function text(content,cls){const t=document.createElement('p');t.textContent=content;if(cls)t.className=cls;return t;}
 function refreshSearch(){
  const available=publicTags(),allowed=new Set(available.map(fold));
  for(const name of selected)if(!allowed.has(name))selected.delete(name);
  el('albumSearch').hidden=loading;
  el('albumSearchClear').hidden=!active();
  const toggle=el('albumSearchTagsToggle');toggle.setAttribute('aria-expanded',String(chipsOpen));toggle.querySelector('span').textContent=selected.size?'Tags ('+selected.size+')':'Tags';
  el('albumSearchTags').hidden=!chipsOpen;
  const signature=JSON.stringify([available,[...selected]]);
  if(signature!==filterSignature){
   filterSignature=signature;
   const box=el('albumSearchTags'),focused=document.activeElement?.textContent,focusHere=box.contains(document.activeElement);
   box.replaceChildren();
   if(!available.length)box.append(text('Ordner-Tags kannst du auf der Albumseite anlegen.','subtle'));
   for(const name of available){const key=fold(name),b=chip(name,selected.has(key),()=>{if(selected.has(key))selected.delete(key);else selected.add(key);refresh();});box.append(b);if(focusHere&&focused===name)b.focus({preventScroll:true});}
  }
 }
 function cleanNames(values){
  return [...new Set((Array.isArray(values)?values:[]).filter(s=>typeof s==='string'&&s.trim()).map(s=>s.slice(0,1024)))].sort();
 }
 function rememberNames(id,values){
  if(!id)return;
  const next=cleanNames(values),old=names.get(id);
  if(old&&old.length===next.length&&old.every((n,i)=>n===next[i]))return;
  names.set(id,next);
  // One independent record per album; no large library JSON writes during scans.
  if(recentStorage==='idb')void recentRequest('readwrite',s=>s.put(next,'album-search-names:'+id)).catch(()=>{});
 }
 function forgetNames(id){
  names.delete(id);
  if(recentStorage==='idb')void recentRequest('readwrite',s=>s.delete('album-search-names:'+id)).catch(()=>{});
 }
 function indexNames(r){
  if(names.has(r.id)||pending.has(r.id))return;
  const job=(async()=>{
   let stored;
   if(recentStorage==='idb')try{stored=await recentRequest('readonly',s=>s.get('album-search-names:'+r.id));}catch{}
   if(!Array.isArray(stored))try{stored=(await readCache(r.id)).map(p=>p.name);}catch{stored=[];}
   if(!names.has(r.id))names.set(r.id,cleanNames(stored));
  })().finally(()=>{pending.delete(r.id);if(active()&&atHome&&!loading&&!refreshFrame)refreshFrame=requestAnimationFrame(()=>{refreshFrame=0;if(active()&&atHome&&!loading)refresh();});});
  pending.set(r.id,job);
 }
 function matchText(needle,values){
  const words=fold(needle).split(/\s+/).filter(Boolean);
  return words.length===0||values.some(v=>{const n=fold(v);return words.every(w=>n.includes(w));});
 }
 function renderResults(list){
  const searching=active()&&atHome&&!loading,status=el('albumSearchStatus');
  status.hidden=!searching;
  if(!searching)return false;
  const q=query(),items=known().filter(r=>{const assigned=new Set(tags(r.id).map(fold));return [...selected].every(t=>assigned.has(t));});
  let waiting=false,matched=0;
  // Limit concurrent reads: older albums may have large local thumbnail caches.
  for(const r of items){
   const folderMatch=matchText(q,[r.name,albumName(r)]);
   if(!folderMatch&&!names.has(r.id)){waiting=true;if(pending.size<2)indexNames(r);}
   if(!folderMatch&&!matchText(q,names.get(r.id)||[]))continue;
   renderAlbum(r,list);matched++;
   if(!folderMatch){const name=(names.get(r.id)||[]).find(n=>matchText(q,[n]));if(name){const line=document.createElement('span');line.className='recent-album-tags';line.textContent='Bild: '+name;list.lastElementChild.querySelector('.recent-text').append(line);}}
  }
  el('recentSection').hidden=false;el('driveExplorer').hidden=true;el('firstUseHint').hidden=true;
  status.textContent=matched+' '+(matched===1?'Album':'Alben')+(waiting?' · Bildnamen werden durchsucht …':q?' · bekannte Alben und Bildnamen':'');
  if(!matched&&!waiting)list.append(text('Keine passenden Alben.','subtle'));
  return true;
 }
 function refresh(){
  if(!atHome||loading)return;
  renderRecents();window.BildraumExplorer?.syncVisibility();
 }
 function clear(){
  const changed=active()||chipsOpen;clearTimeout(queryTimer);
  el('albumSearchInput').value='';selected.clear();chipsOpen=false;
  if(changed)refresh();
 }
 function renderLanding(r){
  const host=el('albumFolderTags'),list=el('albumFolderTagChips');
  host.hidden=!r;if(!r)return;
  list.replaceChildren();
  for(const name of tags(r.id)){const t=document.createElement('span');t.className='album-tag-chip';t.textContent=name;list.append(t);}
  el('albumFolderTagsEdit').querySelector('span').textContent=tags(r.id).length?'Tags bearbeiten':'Ordner-Tags';
 }
 function renderChoices(){
  const choices=el('albumTagChoices');choices.replaceChildren();
  const selectedKeys=new Set(draft.map(fold)),available=sortNames(clean([...draft,...allTags()],540));
  if(!available.length)choices.append(text('Lege deinen ersten Ordner-Tag an.','subtle'));
  for(const name of available){
   const key=fold(name),b=chip(name,selectedKeys.has(key),()=>{
    if(saving)return;
    if(draft.some(t=>fold(t)===key))draft=draft.filter(t=>fold(t)!==key);
    else if(draft.length<40)draft.push(name);else{el('albumTagMessage').textContent='Maximal 40 Tags pro Album.';return;}
    renderChoices();[...choices.children].find(n=>n.textContent===name)?.focus({preventScroll:true});
   });choices.append(b);
  }
  el('albumTagMessage').textContent=draft.length?draft.length+' ausgewählt':'Keine Tags ausgewählt';
 }
 function open(r){
  if(!r||saving)return;
  recordId=r.id;draft=tags(r.id);el('albumTagDialogAlbum').textContent=albumName(r);el('albumTagName').value='';renderChoices();
  if(!el('albumTagDialog').open)el('albumTagDialog').showModal();fitOpenDialogs();
 }
 async function save(){
  if(saving||!recordId||!recentFolders.some(r=>r.id===recordId))return;
  const id=recordId,old=library.albums[id],oldCatalog=library.albumTagCatalog;
  const next={...old,albumTags:clean(draft)};
  saving=true;el('albumTagSave').disabled=true;el('albumTagName').disabled=true;
  library.albums[id]=next;library.albumTagCatalog=clean([...allTags(),...draft],500);
  try{
   if(!await saveLibrary()){
    if(library.albums[id]===next){if(old)library.albums[id]=old;else delete library.albums[id];library.albumTagCatalog=oldCatalog;}
    el('albumTagMessage').textContent='Tags konnten nicht gespeichert werden.';return;
   }
   if(el('albumTagDialog').open)el('albumTagDialog').close();
   if(!atHome&&currentFolderId===id)renderLanding(currentAlbumRecord());
   if(atHome)refresh();
  }finally{saving=false;el('albumTagSave').disabled=false;el('albumTagName').disabled=false;}
 }
 function init(){
  const input=el('albumSearchInput');
  input.addEventListener('input',()=>{clearTimeout(queryTimer);queryTimer=setTimeout(refresh,120);});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(queryTimer);refresh();input.blur();}});
  el('albumSearchClear').onclick=()=>{clear();input.focus({preventScroll:true});};
  el('albumSearchTagsToggle').onclick=()=>{chipsOpen=!chipsOpen;refreshSearch();};
  el('albumFolderTagsEdit').onclick=()=>open(currentAlbumRecord());
  el('albumTagDialogClose').onclick=()=>{if(!saving)el('albumTagDialog').close();};
  closeOnBackdrop(el('albumTagDialog'));
  el('albumTagCreate').onsubmit=e=>{
   e.preventDefault();if(saving)return;
   const field=el('albumTagName'),name=label(field.value);if(!name)return;
   const key=fold(name),canonical=allTags().find(t=>fold(t)===key)||name;
   if(draft.some(t=>fold(t)===key)){field.value='';return;}
   if(draft.length>=40){el('albumTagMessage').textContent='Maximal 40 Tags pro Album.';return;}
   draft.push(canonical);field.value='';renderChoices();field.focus({preventScroll:true});
  };
  el('albumTagSave').onclick=()=>void save();
 }
 document.addEventListener('DOMContentLoaded',init,{once:true});
 return {clean,tags,active,refreshSearch,renderResults,renderLanding,open,clear,rememberNames,forgetNames,matchText};
})();
