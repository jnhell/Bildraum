'use strict';
(() => {
 const prefix = 'bildraum-stacks-v1:';
 const maxGap = 5 * 60 * 1000;
 const descriptors = new WeakMap();
 const captureTimes = new WeakMap();
 const dialog = $('photoStacksDialog');
 const heading = $('photoStacksTitle');
 const body = $('photoStacksBody');
 const layerImages = new WeakMap();
 const strip = $('stackDetailStrip');
 const thumbs = $('stackDetailThumbs');
 const stripToggle = $('stackDetailToggle');
 const stripCount = $('stackDetailCount');
 const stackMore = $('stackDetailMore');
 const selectionBar = $('stackSelectionBar');
 const primary = $('stackSelectionPrimary');
 const clear = $('stackSelectionClear');
 let state = null, suppressReleaseClick = false, gridTilePointer = false;
 let selecting = false, selectionReference = null, selected = new Set(), eligible = new Set();
 let stripPhotos = [], openStripId = null;

 document.addEventListener('pointerdown', event => {
  suppressReleaseClick=false;
  gridTilePointer=!!event.target.closest?.('#grid .tile,#viewer');
 }, true);
 document.addEventListener('contextmenu', event => {
  if (gridTilePointer || event.target.closest?.('#grid .tile,#viewer')) event.preventDefault();
 }, true);
 document.addEventListener('selectstart', event => {
  if (gridTilePointer || event.target.closest?.('#grid .tile,#viewer,#photoStacksDialog')) event.preventDefault();
 }, true);
 document.addEventListener('touchend', event => {
  if (gridTilePointer && suppressReleaseClick && event.cancelable) event.preventDefault();
 }, {capture:true, passive:false});
 document.addEventListener('click', event => {
  if (!suppressReleaseClick || !event.detail) return;
  suppressReleaseClick=false;
  event.preventDefault();
  event.stopImmediatePropagation();
 }, true);
 document.addEventListener('keydown', event => {
  if (event.key!=='Escape' || selectionBar.hidden || dialog.open || active || !selecting) return;
  event.preventDefault();
  event.stopPropagation();
  cancelGridSelection();
 }, true);

 function read(folder = currentFolderId) {
  try {
   const saved = JSON.parse(localStorage.getItem(prefix + folder));
   return Array.isArray(saved) ? saved.filter(stack =>
    typeof stack?.id === 'string' && Array.isArray(stack.keys) &&
    stack.keys.length >= 2 && stack.keys.every(key => typeof key === 'string')
   ) : [];
  } catch {
   return [];
  }
 }

 function effectiveStacks(){const manual=read();return [...manual,...BildraumRaw.autoStacks(allPhotos,manual)];}

 function paintAtPosition() {
  const y = window.scrollY;
  layout();
  window.scrollTo({top:y, behavior:'instant'});
 }

 function change(edit, context = state) {
  if (!context || context.folder !== currentFolderId || context.epoch !== selectionEpoch) return false;
  try {
   const previous = read();
   localStorage.setItem(prefix + context.folder, JSON.stringify(edit(previous)));
  } catch {
   navNotice('Die Änderung am Stapel konnte nicht gespeichert werden.');
   return false;
  }
  if (!active && !selecting) paintAtPosition();
  return true;
 }

 function entries(visible) {
  if(document.body.classList.contains('picking'))return visible.map((photo,i)=>({photo,i}));
  const stacks = currentFolderId && !singleColumn ? effectiveStacks() : [];
  if (!stacks.length) return visible.map((photo, i) => ({photo, i}));
  const byKey = new Map(allPhotos.map(photo => [photo.key, photo]));
  const membership = new Map();
  const entryPhotoKey = gridPaletteFilter?.entryPhotoKey;
  const entryPhoto = entryPhotoKey && visible.find(photo => photo.key === entryPhotoKey);
  for (const stack of stacks) {
   const members = stack.keys.map(key => byKey.get(key)).filter(Boolean);
   if (members.length < 2) continue;
   const cover = members.includes(entryPhoto) ? entryPhoto : members.find(photo => photo.key === stack.cover) || members[0];
   const group = {stack, cover, members, visibleCount:0};
   for (const photo of members) membership.set(photo.key, group);
  }
  for (const photo of visible) {
   const group = membership.get(photo.key);
   if (group) group.visibleCount++;
  }
  const seen = new Set();
  return visible.flatMap((photo, i) => {
   const group = membership.get(photo.key);
   if (!group) return [{photo, i}];
   if (seen.has(group)) return [];
   seen.add(group);
   return [{photo:group.cover, i, group}];
  });
 }

 function button(label, action, className = '') {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = className;
  control.textContent = label;
  control.onclick = action;
  return control;
 }

 function bindHold(tile, open) {
  let suppressClick=false;
  const hold=Gestures.bindHold(tile,()=>{
   suppressClick=true;
   suppressReleaseClick=true;
   open();
  },{enabled:()=>!selecting&&!active&&!grid.inert&&!dialog.open});
  const down=tile.onpointerdown;
  tile.onpointerdown=event=>{suppressClick=false;down(event);};
  tile.oncontextmenu = event => {
   event.preventDefault();
   const alreadyOpened = suppressClick && dialog.open;
   if (hold.pending() || event.pointerType==='touch' || gridTilePointer) suppressReleaseClick=true;
   hold.cancel();
   suppressClick = true;
   if (!selecting && !alreadyOpened && !dialog.open && !active) open();
  };
  tile.onkeydown = event => {
   if (selecting) return;
   if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    open();
   }
  };
  const tap = tile.onclick;
  tile.onclick = event => {
   if (hold.consume(event)||(suppressClick && event.detail)) {
    suppressClick = false;
    return;
   }
   if (!dialog.open) tap?.(event);
  };
 }

 // Detail uses the same long-press recognizer as tiles, without replacing swipe/pinch listeners.
 const detailSurface=$('viewer');
 const detailEnabled=()=>active&&!tagMode&&!window.BildraumPro?.isOpen()&&!gameDetail&&!settling&&!dialog.open&&$('filterPanel').hidden&&!!photos[index];
 let pressedPhoto=null;
 function openDetailMenu(){
  if(!detailEnabled()||pressedPhoto!==photos[index])return;
  suppressReleaseClick=true;
  clearTimeout(tapTimer);lastTap=0;
  stopSlideshow();resetFade();clearGestures();
  openMenu(pressedPhoto,detailSurface);
 }
 const detailHold=Gestures.bindHold(detailSurface,openDetailMenu,{enabled:detailEnabled});
 const detailDown=detailSurface.onpointerdown;
 detailSurface.onpointerdown=event=>{
  if(event.target.closest('button,input,select,textarea,#ratingPanel,#stackDetailStrip,#detailReviewControls,#detailReviewEnd')){detailHold.cancel();return;}
  pressedPhoto=photos[index];
  detailDown(event);
 };
 detailSurface.addEventListener('contextmenu',event=>{
  if(event.target.closest('button,input,#ratingPanel,#stackDetailStrip'))return;
  event.preventDefault();
  detailHold.cancel();
  pressedPhoto=photos[index];
  openDetailMenu();
 });
 detailSurface.addEventListener('wheel',()=>detailHold.cancel(),{passive:true});
 document.addEventListener('keydown',event=>{
  if(!detailEnabled()||!(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'))return;
  event.preventDefault();
  pressedPhoto=photos[index];
  openDetailMenu();
 },true);

 function markSelected(tile, key) {
  const marked=selected.has(key);
  tile.classList.toggle('stack-selected',marked);
  tile.setAttribute('aria-pressed',String(marked));
 }

 function configureSelection(tile, photo, group) {
  tile.classList.remove('stack-selected','stack-unavailable');
  tile.removeAttribute('aria-pressed');
  tile.removeAttribute('aria-disabled');
  if (!selecting) return false;
  tile.removeAttribute('aria-description');
  tile.removeAttribute('aria-keyshortcuts');
  tile.onpointerdown=tile.onpointermove=tile.onpointerup=tile.onpointercancel=tile.onpointerleave=tile.onlostpointercapture=tile.onkeydown=null;
  tile.oncontextmenu=event => event.preventDefault();
  if (group || !eligible.has(photo.key)) {
   tile.classList.add('stack-unavailable');
   tile.setAttribute('aria-disabled','true');
   tile.onclick=null;
  } else {
   tile.setAttribute('aria-label',photo.name);
   markSelected(tile,photo.key);
   tile.onclick=() => {
    if (selected.has(photo.key)) selected.delete(photo.key);
    else selected.add(photo.key);
    markSelected(tile,photo.key);
    updateSelectionButtons();
   };
  }
  return true;
 }

 function tileControl(tile, photo, group) {
  const selectionMode=configureSelection(tile,photo,group);
  if (!selectionMode) {
   tile.setAttribute('aria-keyshortcuts','Shift+F10');
   tile.setAttribute('aria-description','Lange drücken oder Umschalt+F10 für Bildaktionen.');
   // Both individual photos and stack covers stay in the grid on a long press.
   bindHold(tile, () => openMenu(photo,tile));
  }
  if (!group) return tile;

  const wrapper = document.createElement('div');
  wrapper.className = 'stack-tile-wrap stack-tile-group';
  const layers = group.members.filter(member => member !== photo).slice(0, 2);
  const seed = [...group.stack.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  for (const [i, member] of layers.entries()) {
   const layer = image(member);
   layer.className = 'stack-layer';
   layer.loading = 'lazy';
   layer.draggable = false;
   layer.hidden = !(member.thumb instanceof Blob)&&!group.stack.automatic;
   if(group.stack.automatic&&!member.thumb)layer.src=photo.url;
   layerImages.set(member,layer);
   const side = i ? 1 : -1;
   const angle = side * (2 + (seed+i) % 4 * .45);
   layer.style.transform = `translate(${side * 3}px,${3 + i}px) rotate(${angle}deg)`;
   wrapper.append(layer);
  }
  wrapper.append(tile);
  tile.dataset.baseLabel = `Titelbild eines Stapels mit ${group.members.length} Bildern öffnen`;
  tile.setAttribute('aria-label', tile.dataset.baseLabel);
  return wrapper;
 }

 function showDialog(title) {
  heading.textContent = title;
  body.replaceChildren();
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  fitOpenDialogs();
  $('photoStacksClose').focus({preventScroll:true});
  return body;
 }

 function start(origin) {
  state = {folder:currentFolderId, epoch:selectionEpoch, origin};
 }

 function enterActionGrid(){
  if(active)closePhotoDetail(false);
  if(albumLanding)openAlbumGrid(null,'all-photos',false,false);
  if(singleColumn){singleColumn=false;applyFilter(false);}
 }

 function filterFromPhoto(kind, configure) {
  enterActionGrid();
  resetGridFilterValues();
  gridFilterPanel = '';
  setGridTagPopup(false);
  configure();
  dialog.close();
  chooseGridFilter(kind, false);
  applyFilter(true);
  schedulePrefs();
 }

 const photoFormat = photo => photo.ratio === 1 ? 'square' : photo.ratio < 1 ? 'portrait' : 'landscape';
 const formatNames = {square:'Quadratische Bilder anzeigen', portrait:'Hochformate anzeigen', landscape:'Querformate anzeigen'};

 async function photoTone(photo) {
  if (photo.driveId && !photo.thumb) await window.BildraumDrive?.stackPreview(photo).catch(() => {});
  const source = spectrumSource(photo);
  const values = spectrumIndex(photo) || (source && await measureSpectrum(source));
  if (!values) return null;
  let strongest = 9;
  for (let tone=10; tone<=11; tone++) {
   if (spectrumToneScore(values,tone) > spectrumToneScore(values,strongest)) strongest=tone;
  }
  for (let hue=0; hue<360; hue+=5) {
   const tone=spectrumHueOffset+hue;
   if (spectrumToneScore(values,tone) > spectrumToneScore(values,strongest)) strongest=tone;
  }
  return {tone:strongest, values};
 }

 async function fileFor(photo) {
  const name=photo.name||'Bild.jpg',folder=currentFolderId,epoch=selectionEpoch;
  const valid=()=>epoch===selectionEpoch&&folder===currentFolderId&&allPhotos.includes(photo);
  const asFile=blob=>new File([blob],name,{type:blob.type||'application/octet-stream'});
  let blob=null,reason='';
  // Never obtain an export through a display URL. It may be a resized
  // JPEG/HEIC/RAW preview, even if it is the image currently on screen.
  try{
   if(photo.file instanceof Blob&&photo.file.size)blob=photo.file;
   if(!blob)try{blob=await window.BildraumPrivate?.get(folder,photo);}catch(e){reason=e.message||'';}
   if(!blob?.size&&photo.driveId)blob=await window.BildraumDrive.privateOriginal(photo);
   if(!blob?.size&&!photo.driveId&&folderHandle&&sourceMode==='live'){
    const f=await (await folderHandle.getFileHandle(name)).getFile();
    if(fileKey(f)!==photo.key)throw Error('Datei geändert · Ordner aktualisieren.');
    blob=f;
   }
   if(!valid())throw Error('Album gewechselt.');
   if(blob instanceof Blob&&blob.size)return {file:asFile(blob),original:true};
  }catch(e){reason=e.message||'';}
  if(!valid())throw Error('Album gewechselt.');
  // Make a fallback explicit, never rename it to the original filename.
  blob=null;
  for(const url of [photo.fullUrl,photo.screenUrl,photo.url]){
   if(!url)continue;
   try{const response=await fetch(url);if(response.ok){const candidate=await response.blob();if(candidate.size&&candidate.type.startsWith('image/')&&candidate.type!=='image/svg+xml'){blob=candidate;break;}}}catch{}
  }
  if(!blob?.size&&photo.thumb instanceof Blob&&photo.thumb.type.startsWith('image/')&&photo.thumb.type!=='image/svg+xml')blob=photo.thumb;
  if(!valid()||!blob?.size)throw Error(reason||'Bilddatei fehlt.');
  const ext=blob.type.split('/')[1]?.replace('jpeg','jpg')||'jpg';
  return {file:new File([blob],name.replace(/\.[^.]+$/,'')+'-Vorschau.'+ext,{type:blob.type}),original:false,reason};
 }

 async function asPng(blob) {
  if (blob.type === 'image/png') return blob;
  if(BildraumRaw.isRaw(blob.name)){blob=await BildraumRaw.preview(blob);if(!blob)throw Error('RAW-Vorschau fehlt');}
  let bitmap;
  if(window.BildraumHeic?.isHeic(blob.name,blob)){try{bitmap=await createImageBitmap(blob);}catch{blob=await window.BildraumHeic.display(blob,blob.name,4096);}}
  bitmap ||= await createImageBitmap(blob);
  try {
   const canvas = document.createElement('canvas');
   canvas.width = bitmap.width;
   canvas.height = bitmap.height;
   canvas.getContext('2d').drawImage(bitmap,0,0);
   return await new Promise((resolve,reject) => canvas.toBlob(png => png ? resolve(png) : reject(Error('PNG')), 'image/png'));
  } finally {bitmap.close();}
 }

 function actionGroup(label, icon) {
  const section=document.createElement('details');
  section.className='settings-group stack-menu-group';
  const heading=document.createElement('summary');
  const text=document.createElement('span');
  text.textContent=label;
  heading.innerHTML=controlIcon(icon);
  heading.append(text);
  heading.insertAdjacentHTML('beforeend','<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
  const actions=document.createElement('div');
  actions.className='settings-content stack-menu-actions';
  section.append(heading,actions);
  return {section,actions};
 }

 function fileActions(photo,panel) {
  const status=note('','status');
  let file=null,loadingFile=false,original=false;
  const canCopy=!!navigator.clipboard?.write&&typeof ClipboardItem==='function';
  const canShare=!!navigator.share&&!!navigator.canShare;
  const shareSupported=()=>{try{return !!file&&canShare&&navigator.canShare({files:[file]});}catch{return false;}};
  const fail=action=>{status.textContent=action+' ist in diesem Browser gerade nicht möglich.';};
  const retry=button('Original erneut laden',()=>{file=null;void prepare();},'stack-action');retry.hidden=true;
  const copy=button('Kopieren',async()=>{
   if(!file)return;
   try{
    await navigator.clipboard.write([new ClipboardItem({'image/png':asPng(file)})]);
    status.textContent=original&&!BildraumRaw.isRaw(photo.name)?'Bild kopiert.':'Vorschau kopiert.';
   }catch{fail('Kopieren');}
  },'stack-action');
  const download=button('Herunterladen',()=>{
   if(!file)return;
   const url=URL.createObjectURL(file);
   const link=document.createElement('a');
   link.href=url;link.download=file.name;
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
  },'stack-action');
  const share=button('Teilen',async()=>{
   if(!file)return;
   try{await navigator.share({files:[file]});}
   catch(error){if(error.name!=='AbortError')fail('Teilen');}
  },'stack-action');
  function setActionLabel(b,label){const span=b.querySelector('span');if(span)span.textContent=label;else{for(const n of [...b.childNodes])if(n.nodeType===3)n.remove();b.append(document.createTextNode(label));}}
  function ready(){
   copy.disabled=!file||!canCopy;
   download.disabled=!file;
   share.disabled=!shareSupported();
   retry.disabled=loadingFile;
  }
  ready();
  const prepare=async()=>{
   if(file||loadingFile)return;
   loadingFile=true;retry.hidden=true;status.textContent='Originaldatei wird geladen …';ready();
   try{
    const result=await fileFor(photo);file=result.file;original=result.original;
    const raw=BildraumRaw.isRaw(photo.name);
    setActionLabel(copy,original&&!raw?'Kopieren':'Vorschau kopieren');
    setActionLabel(download,original?'Original herunterladen':'Vorschau herunterladen');
    setActionLabel(share,original?'Original teilen':'Vorschau teilen');
    status.textContent=original?'Originaldatei · '+(file.size/1048576).toLocaleString('de-DE',{maximumFractionDigits:2})+' MB':'Original konnte nicht geladen werden. Nur die Vorschau ist verfügbar.'+(result.reason?' '+result.reason:' Öffne den Ordner online oder gib die lokalen Dateien erneut frei.');
    if(original&&raw)status.textContent+=' Kopieren verwendet die eingebettete RAW-Vorschau.';
    else if(original&&window.BildraumHeic?.isHeic(photo.name))status.textContent+=' Kopieren erstellt ein PNG aus HEIC (je nach Browser ggf. verkleinert).';
    retry.hidden=original;
    if(!canCopy||!shareSupported())status.textContent+=' Nicht alle Dateiaktionen werden vom Browser unterstützt.';
   }catch(e){retry.hidden=false;status.textContent='Original nicht verfügbar. '+(e.message||'')+' Ordner online öffnen oder erneut freigeben.';}
   finally{loadingFile=false;ready();}
  };
  // Resolve before any share/download click, so browser user activation is retained.
  // panel is assembled before insertion; the caller attaches the toggle listener.
  panel.prepareFile=prepare;
  copy.insertAdjacentHTML('afterbegin',controlIcon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'));
  download.insertAdjacentHTML('afterbegin',controlIcon('<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>'));
  share.insertAdjacentHTML('afterbegin',controlIcon('<circle cx="6" cy="12" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="m8 11 8-4m-8 6 8 4"/>'));
  panel.append(copy,download,share);
  if(BildraumRaw.hasRaw(photo)&&!BildraumRaw.isRaw(photo.name)&&library.albums[currentFolderId]?.rawDownload!==false){
   const rawDownload=button('RAW-Original herunterladen',async()=>{
    rawDownload.disabled=true;status.textContent='RAW-Original wird geladen …';
    try{const item=await BildraumRaw.original(photo);const url=URL.createObjectURL(item),link=document.createElement('a');link.href=url;link.download=item.name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status.textContent='RAW-Original bereit.';}
    catch(e){status.textContent=e.message||'RAW-Original nicht verfügbar.';}finally{rawDownload.disabled=false;}
   },'stack-action');
   rawDownload.insertAdjacentHTML('afterbegin',controlIcon('<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>'));
   panel.append(rawDownload);
  }
  panel.append(retry,status);
 }

 function openMenu(photo, origin, showFiles=false) {
  if (gridTilePointer) window.getSelection()?.removeAllRanges();
  start(origin);
  const run = state;
  const current = () => state === run && dialog.open && heading.textContent === 'Bildaktionen';
  if(document.body.classList.contains('picking')&&window.BildraumFilms?.enabled()){
   state=null;window.BildraumFilms.add(photo);return
  }
  const panel = showDialog('Bildaktionen');
  const {section:accordion,actions}=actionGroup('Ähnliche Bilder und Filter',
   '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="#22252b"/><circle cx="15" cy="12" r="2" fill="#22252b"/><circle cx="10" cy="17" r="2" fill="#22252b"/>');
  const add=(kind,text,action)=> {
   const control=button(text,action,'stack-action');
   const icon=kind==='similar'
    ? '<rect x="7" y="7" width="14" height="14" rx="2"/><path d="M17 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2m1 1 4-4 3 3 2-2 4 4"/><circle cx="16" cy="11" r="1"/>'
    : gridFilterDefinitions.find(([value])=>value===kind)[3];
   control.insertAdjacentHTML('afterbegin',controlIcon(icon));
   actions.append(control);
   return control;
  };
  add('similar','Ähnliche Bilder anzeigen', () => void search(photo));
  const color=add('spectrum','Fotos mit ähnlichen Farben', () => {
   const {tone,values}=run.color;
   filterFromPhoto('spectrum', () => {
    const scan=spectrumFolder();
    scan.records.set(spectrumPhotoKey(photo),values);
    scan.selection=[tone,null];
    gridPaletteFilter={colorScores:new Map(),manualColorSort:false};
   });
  });
  color.disabled=true;
  const time=add('time','Fotos rund um diese Aufnahmezeit', () => {
   filterFromPhoto('time', () => {
    photo.takenAt=run.stamp;
    const instant=Date.parse(run.stamp+'Z');
    const start=new Date(instant-maxGap).toISOString().slice(0,19);
    const end=new Date(instant+maxGap).toISOString().slice(0,19);
    gridTimeRange={id:'photo-time:'+run.stamp,title:run.stamp.slice(11,16)+' Uhr · ± 5 Min.',start,end};
    gridTimeSort=true;
   });
  });
  time.disabled=true;
  const tags=tagsOf(photo);
  const stars=ratingOf(photo);
  add('tags',tags.length ? 'Fotos mit denselben Tags' : 'Fotos ohne Tags', () => filterFromPhoto('tags', () => {
   const filters=collectionFilters?.tags||tagRecord(true);
   filters.include=tags.slice();
   filters.exclude=[];
   filters.noTags=!tags.length;
   filters.mode='all';
   persistTagFilters();
   renderTagSettings();
  }));
  add('rating',stars ? `Fotos mit ${stars} ${stars===1?'Stern':'Sternen'}` : 'Fotos ohne Bewertung', () => filterFromPhoto('rating', () => {
   filterMode.value='eq';
   threshold.value=String(stars);
  }));
  add('format',formatNames[photoFormat(photo)], () => filterFromPhoto('format', () => {orientation.value=photoFormat(photo);}));
  panel.append(accordion);
  const stackAction=button('Weitere Bilder für einen Stapel auswählen',()=>{
   dialog.close();
   enterActionGrid();
   beginGridSelection(photo.key);
  },'stack-action stack-menu-standalone');
  stackAction.prepend($('stackDetailToggle').querySelector('svg').cloneNode(true));
  const options=document.createElement('div');
  options.className='stack-menu-actions stack-menu-options';
  if(window.BildraumFilms?.enabled()){
   const addFilm=button('Zum 36er-Film hinzufügen',()=>{
    dialog.close();window.BildraumFilms.add(photo)
   },'stack-action stack-menu-standalone');
   addFilm.insertAdjacentHTML('afterbegin',window.BildraumFilms.icon);
   options.append(addFilm)
  }
  options.append(stackAction);
  const occupied=new Set(effectiveStacks().flatMap(stack=>stack.keys));
  stackAction.disabled=occupied.has(photo.key)||photos.filter(item=>!occupied.has(item.key)).length<2;
  panel.append(options);
  const files=actionGroup('Bilddatei','<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zm0 0v6h6"/><path d="m7 17 3-4 3 3 2-2 2 3"/>');
  fileActions(photo,files.actions);
  panel.append(files.section);
  files.section.addEventListener('toggle',()=>{if(files.section.open)void files.actions.prepareFile();});
  files.section.open=showFiles;
  void photoTone(photo).then(value => {
   if (!current()) return;
   run.color=value;
   color.disabled=!value;
   if (!value) color.lastChild.textContent='Ähnliche Farben · Vorschau fehlt';
  }).catch(() => {});
  void captureStamp(photo).then(value => {
   if (!current()) return;
   run.stamp=value;
   time.disabled=!value;
   if (!value) time.lastChild.textContent='Aufnahmezeit unbekannt';
  });
 }

 function note(label, role) {
  const paragraph = document.createElement('p');
  if (role) paragraph.setAttribute('role', role);
  paragraph.className = 'stack-note';
  paragraph.textContent = label;
  return paragraph;
 }

 function image(photo) {
  const img = new Image();
  img.src = photo.url;
  img.alt = '';
  img.decoding = 'async';
  return img;
 }

 async function captureStamp(photo) {
  if (photo.takenAt !== undefined || !(photo.file instanceof Blob)) return photo.takenAt || '';
  if (!captureTimes.has(photo)) captureTimes.set(photo, readCapture(photo.file).catch(() => ''));
  return captureTimes.get(photo);
 }

 async function captureTime(photo) {
  return Date.parse(await captureStamp(photo) || '');
 }

 async function describe(photo) {
  const source = photo.thumb || photo.file;
  if (!(source instanceof Blob)) return null;
  const previous = descriptors.get(photo);
  if (previous?.source === source) return previous.job;
  const job = (async () => {
   try {
    const img = image(photo);
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    const context = canvas.getContext('2d', {willReadFrequently:true});
    context.drawImage(img, 0, 0, 12, 12);
    return context.getImageData(0, 0, 12, 12).data;
   } catch {
    return null;
   }
  })();
  descriptors.set(photo, {source, job});
  return job;
 }

 function visualDistance(reference, candidate, aspectDifference) {
  let total = 0;
  for (let i = 0; i < reference.length; i += 4) {
   total += Math.abs(reference[i] - candidate[i]);
   total += Math.abs(reference[i+1] - candidate[i+1]);
   total += Math.abs(reference[i+2] - candidate[i+2]);
  }
  return total / (12 * 12 * 3 * 255) + Math.min(aspectDifference, 1) * 0.14;
 }

 async function search(reference) {
  const run = state;
  const valid = () => state === run && run.epoch === selectionEpoch && dialog.open;
  const panel = showDialog('Ähnliche Aufnahmen');
  const progress = note('Vorschauen werden verglichen …', 'status');
  panel.append(progress);
  const candidates = allPhotos.filter(photo => photo.key !== reference.key);
  if (reference.driveId && !reference.thumb) await window.BildraumDrive?.stackPreview(reference).catch(() => {});
  const [signature, baseline] = await Promise.all([describe(reference), captureTime(reference)]);
  if (!valid()) return;
  if (!signature) {
   progress.textContent = 'Für dieses Bild ist noch keine Vorschau verfügbar.';
   return;
  }
  const ranked = [];
  let unavailable = 0;
  for (let start = 0; start < candidates.length && valid(); start += 8) {
   const batch = candidates.slice(start, start + 8);
   await Promise.all(batch.map(async photo => {
    const time = await captureTime(photo);
    const gap = Math.abs(time - baseline);
    if (!valid() || (Number.isFinite(gap) && gap > maxGap)) return;
    if (photo.driveId && !photo.thumb && Number.isFinite(gap)) await window.BildraumDrive?.stackPreview(photo).catch(() => {});
    if (!valid()) return;
    const pixels = await describe(photo);
    if (!pixels) {
     unavailable++;
     return;
    }
    const distance = visualDistance(signature, pixels, Math.abs(Math.log(photo.ratio / reference.ratio)));
    if (distance > (Number.isFinite(gap) ? 0.23 : 0.14)) return;
    const score = distance + (Number.isFinite(gap) ? gap / maxGap * 0.09 : 0.09);
    ranked.push({photo, score, gap});
   }));
   if (valid()) progress.textContent = `${Math.min(start + batch.length, candidates.length)} von ${candidates.length} Bildern geprüft …`;
   await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (!valid()) return;
  ranked.sort((a,b) => a.score - b.score || a.photo.key.localeCompare(b.photo.key));
  if (!ranked.length) {
   progress.textContent = unavailable ?
    `Keine ähnlichen Bilder gefunden. ${unavailable} ohne verfügbare Vorschau.` :
    'Keine ähnlichen Bilder gefunden.';
   return;
  }
  enterActionGrid();
  resetGridFilterValues();
  gridFilterPanel='';
  setGridTagPopup(false);
  const keys=[reference.key,...ranked.map(({photo}) => photo.key)];
  gridSimilarityFilter={reference:reference.key,ranks:new Map(keys.map((key,i) => [key,i]))};
  if (singleColumn) singleColumn=false;
  dialog.close();
  applyFilter(true);
  if (unavailable) navNotice(`${unavailable} ohne verfügbare Vorschau.`);
 }

 function resetSelection() {
  selecting=false;
  selectionReference=null;
  selected.clear();
 }

 function updateSelectionButtons() {
  primary.hidden=eligible.size<2 && !selecting;
  $('stackSimilarityLabel').hidden=!primary.hidden;
  primary.textContent=selecting && selected.size>=2 ? `${selected.size} Bilder stapeln` :
   selecting ? 'Mindestens 2 Bilder auswählen' : 'Stapelbilder auswählen';
  primary.disabled=selecting && selected.size<2;
  clear.setAttribute('aria-label',selecting ? 'Auswahl abbrechen' : 'Ähnliche Bilder schließen');
 }

 function renderGrid(forceHidden=false) {
  selectionBar.hidden=forceHidden || !(gridSimilarityFilter||selecting) || active || atHome || albumLanding ||
   loading || !$('filterPanel').hidden;
  if (selectionBar.hidden) return;
  const occupied=new Set(read().flatMap(stack => stack.keys));
  eligible=new Set(photos.filter(photo => !occupied.has(photo.key)).map(photo => photo.key));
  for (const key of selected) if (!eligible.has(key)) selected.delete(key);
  if (eligible.size<2) {
   resetSelection();
   if (!gridSimilarityFilter) {selectionBar.hidden=true;return;}
  }
  updateSelectionButtons();
 }

 function beginGridSelection(reference=null) {
  selecting=true;
  selectionReference=reference || gridSimilarityFilter?.reference || null;
  if (reference)selected.add(reference);
  paintAtPosition();
  for (const [key,tile] of tileMap) {
   if (!eligible.has(key)) continue;
   const rect=tile.getBoundingClientRect();
   if (rect.bottom>0 && rect.top<innerHeight) {
    tile.focus({preventScroll:true});
    break;
   }
  }
 }

 function cancelGridSelection(){
  const origin=selectionReference;
  resetSelection();
  paintAtPosition();
  const focus=tileMap.get(origin) || (!primary.hidden&&!selectionBar.hidden ? primary : null);
  focus?.focus({preventScroll:true});
 }

 primary.onclick=() => {
  if (selectionBar.hidden) return;
  if (!selecting) {beginGridSelection();return;}
  const context={folder:currentFolderId,epoch:selectionEpoch};
  const reference=selectionReference;
  const keys=photos.filter(photo => selected.has(photo.key) && eligible.has(photo.key)).map(photo => photo.key);
  if (keys.length<2) return;
  const ok=change(stacks => {
   const used=new Set(stacks.flatMap(stack => stack.keys));
   if (keys.some(key => used.has(key))) throw Error('Auswahl nicht mehr verfügbar');
   const cover=keys.includes(reference) ? reference : keys[0];
   return [...stacks,{id:crypto.randomUUID(),cover,keys}];
  },context);
  if (ok) {
   resetSelection();
   paintAtPosition();
  }
 };
 clear.onclick=() => {
  if (selecting) {
   cancelGridSelection();
  } else {
   gridSimilarityFilter=null;
   applyFilter(false);
  }
 };

 function renderDetail() {
  const group=active ? currentGridStack() : null;
  const members=group?.members;
  const available=!!(menuVisible && !ratingPanel.hidden && !tagMode && $('filterPanel').hidden && members?.length>1);
  if (!available || openStripId!==group?.stack.id) openStripId=null;
  const visible=available && !!openStripId;
  stripToggle.hidden=!available;
  if (available) {
   stripCount.textContent=String(members.length);
   stripToggle.setAttribute('aria-label',`Stapel mit ${members.length} Bildern`);
  }
  stripToggle.setAttribute('aria-expanded',String(visible));
  strip.hidden=!visible;
  if (!members) {
   if (stripPhotos.length) thumbs.replaceChildren();
   stripPhotos=[];
  }
  if (!visible) return;
  if (stripPhotos!==members) {
   stripPhotos=members;
   thumbs.replaceChildren(...members.map(photo => {
    const thumb=button('', () => showGridStackMember(photo));
    thumb.setAttribute('aria-label',photo.name+' anzeigen');
    if(group.stack.automatic){thumb.classList.add('stack-format-thumb');thumb.dataset.format=BildraumRaw.isRaw(photo.name)?'RAW':'JPEG';}
    const preview=image(photo);
    if(group.stack.automatic&&!photo.thumb)preview.src=group.cover.url;
    preview.loading='lazy';
    preview.draggable=false;
    thumb.append(preview);
    return thumb;
   }));
  }
  const current=thumbs.children[members.findIndex(photo=>photo.key===photos[index]?.key)];
  for (const thumb of thumbs.children) {
   if (thumb===current) thumb.setAttribute('aria-current','true');
   else thumb.removeAttribute('aria-current');
  }
  if (current) thumbs.scrollLeft=current.offsetLeft - (thumbs.clientWidth-current.offsetWidth)/2;
 }

 function closeStrip(focus=false) {
  if (!openStripId) return false;
  openStripId=null;
  renderDetail();
  if (focus && !stripToggle.hidden) stripToggle.focus({preventScroll:true});
  return true;
 }

 stripToggle.onclick=() => {
  if (stripToggle.hidden || closeStrip()) return;
  const group=currentGridStack();
  if (!group) return;
  closeRatingSub();
  openStripId=group.stack.id;
  renderDetail();
 };

 stackMore.innerHTML=libIcon.more;
 stackMore.onclick=() => {
  const stack=effectiveStacks().find(({id}) => id===currentGridStack()?.stack.id);
  const photo=photos[index];
  if (!stack || !photo) return;
  if(stack.automatic){openMenu(photo,stackMore);return;}
  start(stackMore);
  const panel=showDialog('Stapeloptionen');
  const label=note(photo.name);
  panel.append(label);
  if (photo.key!==stack.cover) panel.append(button('Als Titelbild verwenden', () => {
   if (change(stacks => stacks.map(group => group.id===stack.id ? {...group,cover:photo.key} : group))) dialog.close();
  },'stack-action'));
  panel.append(button('Aus Stapel lösen', () => {
   const ok=change(stacks => stacks.flatMap(group => {
    if (group.id!==stack.id) return [group];
    const keys=group.keys.filter(key => key!==photo.key);
    if (keys.length<2) return [];
    return [{...group,keys,cover:keys.includes(group.cover) ? group.cover : keys[0]}];
   }));
   if (ok) {
    dialog.close();
    returnFromDetail();
   }
  },'stack-action'));
  panel.append(button('Stapel auflösen', () => {
   if (change(stacks => stacks.filter(group => group.id!==stack.id))) {
    dialog.close();
    returnFromDetail();
   }
  },'stack-action'));
 };

 $('photoStacksClose').onclick=() => dialog.close();
 dialog.addEventListener('close', () => {
  if (dialog.open) return;
  const origin = state?.origin;
  state = null;
  body.replaceChildren();
  if (origin?.isConnected && !selecting && (!active || strip.contains(origin)||origin===$('brShare'))) origin.focus({preventScroll:true});
  pruneFull();
 });
 window.addEventListener('storage', event => {
  if (event.key === prefix + currentFolderId && !active && !atHome) {
   paintAtPosition();

  }
 });
 window.BildraumStacks = {openCurrentFiles:origin=>{if(!detailEnabled())return;stopSlideshow();resetFade();clearGestures();openMenu(photos[index],origin);},entries, tileControl, renderGrid, renderDetail, closeStrip, resetSelection, refreshLayer:photo => {
  const thumb=thumbs.children[stripPhotos.indexOf(photo)]?.querySelector('img');
  if (thumb) thumb.src=photo.url;
  const img=layerImages.get(photo);
  if (!img?.isConnected) return;
  img.src=photo.url;
  img.hidden=false;
 }, close:() => {if (dialog.open) dialog.close();}};
})();
