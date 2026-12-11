'use strict';
(() => {
 const prefix = 'bildraum-stacks-v1:';
 const maxGap = 5 * 60 * 1000;
 const descriptors = new WeakMap();
 const captureTimes = new WeakMap();
 const dialog = $('photoStacksDialog');
 const heading = $('photoStacksTitle');
 const body = $('photoStacksBody');
 const back = $('photoStacksBack');
 const layerImages = new WeakMap();
 const shade = $('photoStacksShade');
 const gridChrome = [$('gridTagSlot'), $('gridTools'), $('navigation')];
 const motion = '(prefers-reduced-motion: reduce)';
 let state = null, suppressReleaseClick = false, stackingPointer = false;

 document.addEventListener('pointerdown', event => {
  suppressReleaseClick=false;
  stackingPointer=!!event.target.closest?.('.stack-tile-group > .tile');
 }, true);
 document.addEventListener('contextmenu', event => {
  if (stackingPointer || event.target.closest?.('.stack-tile-group > .tile')) event.preventDefault();
 }, true);
 document.addEventListener('touchend', event => {
  if (stackingPointer && suppressReleaseClick && event.cancelable) event.preventDefault();
 }, {capture:true, passive:false});
 document.addEventListener('click', event => {
  if (suppressReleaseClick && event.detail) {
   suppressReleaseClick=false;
   event.preventDefault();
   event.stopImmediatePropagation();
   return;
  }
  if (overviewOpen() && gridChrome.some(element => element.contains(event.target))) closeOverview(false);
 }, true);

 function overviewOpen() {
  return dialog.open && !!state?.id;
 }

 function positionOverview() {
  if (!overviewOpen()) return;
  const [slot,tools] = gridChrome;
  const top = Math.max(0,
   slot.getBoundingClientRect().bottom,
   tools.classList.contains('tools-visible') ? tools.offsetHeight : 0);
  const maxTop = Math.max(0, innerHeight - gridChrome[2].offsetHeight - 130);
  dialog.style.setProperty('--stack-top', Math.min(top,maxTop)+'px');
 }

 const chromeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(positionOverview) : null;
 window.addEventListener('resize',positionOverview);

 function closeOverview(restoreFocus=true) {
  const origin=state?.origin;
  dialog.close();
  shade.hidden=true;
  document.body.classList.remove('stack-sheet-open');
  grid.inert=active || !$('filterPanel').hidden;
  for (const element of gridChrome) chromeObserver?.unobserve(element);
  for (const animation of shade.getAnimations?.() || []) animation.cancel();
  if (restoreFocus && origin?.isConnected) origin.focus({preventScroll:true});
 }

 shade.onclick=() => closeOverview();
 document.addEventListener('keydown', event => {
  if (event.key!=='Escape' || event.defaultPrevented || !overviewOpen()) return;
  event.preventDefault();
  event.stopPropagation();
  if (back.hidden) closeOverview();
  else back.click();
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

 function paintAtPosition() {
  const y = window.scrollY;
  layout();
  window.scrollTo({top:y, behavior:'instant'});
 }

 function change(edit) {
  if (!state || state.folder !== currentFolderId || state.epoch !== selectionEpoch) return false;
  try {
   const previous = read();
   localStorage.setItem(prefix + state.folder, JSON.stringify(edit(previous)));
  } catch {
   navNotice('Die Änderung am Stapel konnte nicht gespeichert werden.');
   return false;
  }
  paintAtPosition();
  return true;
 }

 function entries(visible) {
  const stacks = currentFolderId && !singleColumn ? read() : [];
  if (!stacks.length) return visible.map((photo, i) => ({photo, i}));
  const byKey = new Map(allPhotos.map(photo => [photo.key, photo]));
  const membership = new Map();
  for (const stack of stacks) {
   const members = stack.keys.map(key => byKey.get(key)).filter(Boolean);
   if (members.length < 2) continue;
   const cover = members.find(photo => photo.key === stack.cover) || members[0];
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
  let timer = 0;
  let press = null;
  let suppressClick = false;
  function cancel() {
   clearTimeout(timer);
   press = null;
  }
  tile.onpointerdown = event => {
   if (!event.isPrimary || event.button !== 0) return;
   cancel();
   suppressClick = false;
   press = {id:event.pointerId, x:event.clientX, y:event.clientY};
   timer = setTimeout(() => {
    if (!tile.isConnected || grid.inert || !press) return;
    suppressClick = true;
    suppressReleaseClick = true;
    cancel();
    open();
   }, 480);
  };
  tile.onpointermove = event => {
   if (event.pointerId === press?.id && Math.hypot(event.clientX-press.x, event.clientY-press.y) > 10) cancel();
  };
  tile.onpointerup = tile.onpointercancel = tile.onpointerleave = cancel;
  tile.oncontextmenu = event => {
   event.preventDefault();
   const alreadyOpened = suppressClick && dialog.open;
   if (press) suppressReleaseClick=true;
   cancel();
   suppressClick = true;
   if (!alreadyOpened && !dialog.open) open();
  };
  tile.onkeydown = event => {
   if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    open();
   }
  };
  const tap = tile.onclick;
  tile.onclick = event => {
   if (suppressClick && event.detail) {
    suppressClick = false;
    return;
   }
   tap?.(event);
  };
 }

 function tileControl(tile, photo, group) {
  tile.setAttribute('aria-description', 'Lange drücken oder Umschalt+F10 für weitere Aktionen.');
  tile.setAttribute('aria-keyshortcuts', 'Shift+F10');
  if (!group) {
   bindHold(tile, () => openMenu(photo, tile));
   return tile;
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'stack-tile-wrap stack-tile-group';
  const layers = group.members.filter(member => member !== photo).slice(0, 2);
  const seed = [...group.stack.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  for (const [i, member] of layers.entries()) {
   const layer = image(member);
   layer.className = 'stack-layer';
   layer.loading = 'lazy';
   layer.draggable = false;
   layer.hidden = !(member.thumb instanceof Blob);
   layerImages.set(member,layer);
   const side = i ? 1 : -1;
   const angle = side * (2 + (seed+i) % 4 * .45);
   layer.dataset.angle = angle;
   layer.style.transform = `translate(${side * 3}px,${3 + i}px) rotate(${angle}deg)`;
   wrapper.append(layer);
  }
  wrapper.append(tile);
  tile.dataset.baseLabel = `Titelbild eines Stapels mit ${group.members.length} Bildern öffnen`;
  tile.setAttribute('aria-label', tile.dataset.baseLabel);
  tile.setAttribute('aria-description', 'Lange drücken oder Umschalt+F10 für die Stapelübersicht.');
  tile.onclick = () => openMember(group.stack.id, group.members, group.members.indexOf(photo), tile);
  bindHold(tile, () => openStack(group.stack.id, tile, {
   cover:tile.getBoundingClientRect(),
   layers:new Map(layers.map(member => {
    const layer=layerImages.get(member);
    return [member.key,{rect:layer.hidden ? null : layer.getBoundingClientRect(), angle:layer.dataset.angle}];
   }))
  }));
  return wrapper;
 }

 function show(title, canGoBack = false) {
  if (state) state.preview = null;
  dialog.classList.toggle('stack-overview', !!state?.id);
  dialog.setAttribute('closedby','closerequest');
  heading.textContent = title;
  back.hidden = !canGoBack;
  body.replaceChildren();
  dialog.scrollTop = 0;
  if (state?.id) {
   if (!dialog.open) {
    setMenu(true);
    shade.hidden=false;
    document.body.classList.add('stack-sheet-open');
    grid.inert=true;
    dialog.show();
    for (const element of gridChrome) chromeObserver?.observe(element);
   }
   positionOverview();
  } else {
   if (!dialog.open) dialog.showModal();
   fitOpenDialogs();
  }
  $('photoStacksClose').focus({preventScroll:true});
  return body;
 }

 function start(origin) {
  state = {folder:currentFolderId, epoch:selectionEpoch, origin};
 }

 function filterFromPhoto(kind, configure) {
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
  if (photo.file instanceof File) return photo.file;
  const url = await resolveOriginal(photo);
  if (!url && !(photo.thumb instanceof Blob)) throw Error('Bilddatei fehlt');
  const blob = url ? await (await fetch(url)).blob() : photo.thumb;
  const name = url ? photo.name : photo.name.replace(/\.[^.]+$/, '') + '-Vorschau.' + (blob.type.split('/')[1] || 'jpg');
  return new File([blob],name,{type:blob.type});
 }

 async function asPng(photo) {
  const blob = await fileFor(photo);
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  try {
   const canvas = document.createElement('canvas');
   canvas.width = bitmap.width;
   canvas.height = bitmap.height;
   canvas.getContext('2d').drawImage(bitmap,0,0);
   return await new Promise((resolve,reject) => canvas.toBlob(png => png ? resolve(png) : reject(Error('PNG')), 'image/png'));
  } finally {bitmap.close();}
 }

 function fileActions(photo,panel) {
  const row = document.createElement('div');
  row.className = 'stack-menu-file-actions';
  const status = note('', 'status');
  const failed = () => {status.textContent = 'Diese Bildaktion ist gerade nicht verfügbar.';};
  const copy = button('Kopieren', async () => {
   try {
    await navigator.clipboard.write([new ClipboardItem({'image/png':asPng(photo)})]);
    status.textContent = 'Bild kopiert.';
   } catch {failed();}
  }, 'stack-action');
  copy.disabled = !navigator.clipboard?.write || typeof ClipboardItem !== 'function';
  const download = button('Herunterladen', async () => {
   try {
    const file = await fileFor(photo);
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href=url;
    link.download=file.name;
    panel.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
   } catch {failed();}
  }, 'stack-action');
  let shareFile = photo.file instanceof File ? photo.file : null;
  const share = button('Teilen', async () => {
   try {
    if (shareFile) {
     if (!navigator.canShare({files:[shareFile]})) return failed();
     await navigator.share({files:[shareFile]});
     return;
    }
    share.disabled = true;
    shareFile = await fileFor(photo);
    status.textContent = 'Bild bereit. Tippe erneut auf Teilen.';
   } catch (error) {
    if (error.name !== 'AbortError') failed();
   } finally {share.disabled = false;}
  }, 'stack-action');
  share.disabled = !navigator.share || !navigator.canShare;
  row.append(copy,download,share);
  panel.append(row,status);
 }

 function openMenu(photo, origin) {
  start(origin);
  const run = state;
  const current = () => state === run && dialog.open && heading.textContent === 'Bildaktionen';
  const panel = show('Bildaktionen');
  const label=document.createElement('h3');
  label.className='stack-menu-heading';
  label.textContent='Bilder im Ordner entdecken';
  const actions=document.createElement('div');
  actions.className='stack-menu-actions';
  const add=(text,action)=> {
   const control=button(text,action,'stack-action');
   actions.append(control);
   return control;
  };
  add('Ähnliche Aufnahmen finden', () => void search(photo));
  const color=add('Fotos mit ähnlichen Farben', () => {
   const {tone,values}=run.color;
   filterFromPhoto('spectrum', () => {
    const scan=spectrumFolder();
    scan.records.set(spectrumPhotoKey(photo),values);
    scan.selection=[tone,null];
    gridPaletteFilter={colorScores:new Map(),manualColorSort:false};
   });
  });
  color.disabled=true;
  const time=add('Fotos rund um diese Aufnahmezeit', () => {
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
  add(tags.length ? 'Fotos mit denselben Tags' : 'Fotos ohne Tags', () => filterFromPhoto('tags', () => {
   const filters=collectionFilters?.tags||tagRecord(true);
   filters.include=tags.slice();
   filters.exclude=[];
   filters.noTags=!tags.length;
   filters.mode='all';
   persistTagFilters();
   renderTagSettings();
  }));
  add(stars ? `Fotos mit ${stars} ${stars===1?'Stern':'Sternen'}` : 'Fotos ohne Bewertung', () => filterFromPhoto('rating', () => {
   filterMode.value='eq';
   threshold.value=String(stars);
  }));
  add(formatNames[photoFormat(photo)], () => filterFromPhoto('format', () => {orientation.value=photoFormat(photo);}));
  panel.append(label,actions);
  const fileLabel=document.createElement('h3');
  fileLabel.className='stack-menu-heading';
  fileLabel.textContent='Bilddatei';
  panel.append(fileLabel);
  fileActions(photo,panel);
  void photoTone(photo).then(value => {
   if (!current()) return;
   run.color=value;
   color.disabled=!value;
   if (!value) color.textContent='Ähnliche Farben · Vorschau fehlt';
  }).catch(() => {});
  void captureStamp(photo).then(value => {
   if (!current()) return;
   run.stamp=value;
   time.disabled=!value;
   if (!value) time.textContent='Aufnahmezeit unbekannt';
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
  const panel = show('Ähnliche Aufnahmen');
  const progress = note('Vorschauen werden verglichen …', 'status');
  panel.append(progress);
  const occupied = new Set(read().flatMap(stack => stack.keys));
  const candidates = allPhotos.filter(photo => photo.key !== reference.key && !occupied.has(photo.key));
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
  run.search = {reference, ranked:ranked.slice(0, 40), selected:new Set([reference.key]), unavailable};
  renderResults();
 }

 function photoCard(photo, open) {
  const tile = document.createElement('div');
  tile.className = 'stack-card';
  const display = button('', open, 'stack-card-image');
  display.setAttribute('aria-label', photo.name + ' öffnen');
  const thumbnail=image(photo);
  thumbnail.loading='lazy';
  if (state?.id) thumbnail.style.aspectRatio=String(photo.ratio);
  display.append(thumbnail);
  tile.append(display);
  return tile;
 }

 function renderResults() {
  const {reference, ranked, selected, unavailable} = state.search;
  back.onclick = () => openMenu(reference, state.origin);
  const panel = show('Ähnliche Aufnahmen', true);
  const context = document.createElement('div');
  context.className = 'stack-reference';
  context.append(image(reference), note('Ausgangsbild · Bildaufbau und Aufnahmezeit'));
  panel.append(context);
  if (!ranked.length) panel.append(note('Keine ähnlichen Aufnahmen gefunden.'));
  if (unavailable) panel.append(note(`${unavailable} ohne verfügbare Vorschau`));
  if (!ranked.length) return;
  const results = document.createElement('div');
  results.className = 'stack-results';
  const submit = button('', createStack, 'stack-action stack-primary');
  function updateSelection() {
   submit.textContent = `${selected.size} Bilder stapeln`;
   submit.disabled = selected.size < 2;
  }
  const visible = new Set(photos.map(photo => photo.key));
  const list = [reference, ...ranked.map(result => result.photo)];
  for (const [i, photo] of list.entries()) {
   const card = photoCard(photo, () => preview(list, i, renderResults));
   const select = document.createElement('input');
   select.type = 'checkbox';
   select.className = 'stack-select';
   select.checked = selected.has(photo.key);
   select.disabled = i === 0;
   select.setAttribute('aria-label', photo.name + ' zum Stapel hinzufügen');
   select.onchange = () => {
    if (select.checked) selected.add(photo.key);
    else selected.delete(photo.key);
    updateSelection();
   };
   const labels = [];
   if (i === 0) labels.push('Ausgangsbild');
   if (!visible.has(photo.key)) labels.push('Außerhalb des Filters');
   if (i > 0 && !Number.isFinite(ranked[i-1].gap)) labels.push('Aufnahmezeit unbekannt');
   card.append(select);
   if (labels.length) card.append(note(labels.join(' · ')));
   results.append(card);
  }
  updateSelection();
  panel.append(results, submit);
 }

 function createStack() {
  const {reference, selected} = state.search;
  if (selected.size < 2) return;
  const ok = change(stacks => {
   const used = new Set(stacks.flatMap(stack => stack.keys));
   const available = new Set(allPhotos.map(photo => photo.key));
   const keys = [...selected].filter(key => available.has(key) && !used.has(key));
   if (keys.length < 2 || !keys.includes(reference.key)) throw Error('Auswahl nicht mehr verfügbar');
   return [...stacks, {id:crypto.randomUUID(), cover:reference.key, keys}];
  });
  if (ok) dialog.close();
 }

 function openMember(id, members, position, origin) {
  const folder=currentFolderId, epoch=selectionEpoch;
  if (overviewOpen()) closeOverview(false);
  openStackDetail(members,position,() => {
   if (folder===currentFolderId && epoch===selectionEpoch) openStack(id,origin);
  });
 }

 function openStack(id, origin, source = null) {
  start(origin);
  state.id = id;
  renderStack(source);
 }

 function renderStack(source = null) {
  const {id} = state;
  const stack = read().find(group => group.id === id);
  if (!stack) {
   if (overviewOpen()) closeOverview();
   return;
  }
  const byKey = new Map(allPhotos.map(photo => [photo.key, photo]));
  const members = stack.keys.map(key => byKey.get(key)).filter(Boolean);
  const cover = members.find(photo => photo.key === stack.cover) || members[0];
  const panel = show(`Stapel · ${members.length} Bilder`);
  const visible = new Set(photos.map(photo => photo.key));
  const matching = members.filter(photo => visible.has(photo.key)).length;
  if (matching < members.length) panel.append(note(`${matching} von ${members.length} passen zum Filter`));
  const cards = document.createElement('div');
  cards.className = 'stack-results';
  for (const [i, photo] of members.entries()) {
   const card = photoCard(photo, () => openMember(id,members,i,state.origin));
   const footer = document.createElement('div');
   footer.className = 'stack-card-footer';
   if (photo === cover) footer.append(note('Titelbild'));
   const more = button('', () => memberOptions(stack, photo), 'stack-member-more');
   more.innerHTML = libIcon.more;
   more.setAttribute('aria-label', 'Stapeloptionen für ' + photo.name);
   footer.append(more);
   card.append(footer);
   card.dataset.photoKey=photo.key;
   cards.append(card);
  }
  panel.append(cards, button('Stapel auflösen', () => {
   if (change(stacks => stacks.filter(group => group.id !== id))) closeOverview();
  }, 'stack-action'));
  if (source) expandStack(cards,source);
 }

 function expandStack(cards, source) {
  if (matchMedia(motion).matches || !shade.animate || !source.cover.width) return;
  const {left,top,right,bottom}=source.cover;
  shade.animate([
   {clipPath:`inset(${Math.max(0,top)}px ${Math.max(0,innerWidth-right)}px ${Math.max(0,innerHeight-bottom)}px ${Math.max(0,left)}px round 8px)`,opacity:.45},
   {clipPath:'inset(0 round 0px)',opacity:1}
  ],{duration:320,easing:'cubic-bezier(.2,.72,.24,1)'});
  const visibleArea=dialog.getBoundingClientRect();
  let order=0;
  for (const card of cards.children) {
   const image=card.querySelector('.stack-card-image');
   const target=image.getBoundingClientRect();
   if (!target.width || !target.height || target.top>=visibleArea.bottom || target.bottom<=visibleArea.top) continue;
   const layer=source.layers.get(card.dataset.photoKey);
   const from=layer?.rect || source.cover;
   const angle=layer?.rect ? Number(layer.angle) : 0;
   image.animate([
    {transform:`translate(${from.left-target.left}px,${from.top-target.top}px) rotate(${angle}deg) scale(${from.width/target.width},${from.height/target.height})`,transformOrigin:'top left'},
    {transform:'none',transformOrigin:'top left'}
   ],{duration:410,delay:Math.min(order++*24,96),easing:'cubic-bezier(.2,.78,.26,1)',fill:'backwards'});
  }
 }

 function memberOptions(stack, photo) {
  back.onclick = () => renderStack();
  const panel = show('Bild im Stapel', true);
  if (photo.key !== stack.cover) {
   panel.append(button('Als Titelbild verwenden', () => {
    if (change(stacks => stacks.map(group => group.id === stack.id ? {...group, cover:photo.key} : group))) renderStack();
   }, 'stack-action'));
  }
  panel.append(button('Aus Stapel lösen', () => {
   const ok = change(stacks => stacks.flatMap(group => {
    if (group.id !== stack.id) return [group];
    const keys = group.keys.filter(key => key !== photo.key);
    if (keys.length < 2) return [];
    return [{...group, keys, cover:keys.includes(group.cover) ? group.cover : keys[0]}];
   }));
   if (ok) renderStack();
  }, 'stack-action'));
 }

 function preview(list, i, returnTo) {
  const photo = list[i];
  back.onclick = returnTo;
  const panel = show(`Bild ${i+1} von ${list.length}`, true);
  state.preview = photo;
  pruneFull();
  const img = image(photo);
  img.className = 'stack-preview';
  img.alt = photo.name;
  panel.append(img);
  const navigation = document.createElement('div');
  navigation.className = 'stack-preview-nav';
  const previous = button('Vorheriges', () => preview(list, i-1, returnTo), 'stack-action');
  const next = button('Nächstes', () => preview(list, i+1, returnTo), 'stack-action');
  previous.disabled = i === 0;
  next.disabled = i === list.length - 1;
  navigation.append(previous, next);
  panel.append(navigation);
  void resolveScreen(photo).then(url => {
   if (url && img.isConnected && dialog.open) img.src = url;
   else pruneFull();
  }).catch(() => {});
 }

 $('photoStacksClose').onclick = () => {if (overviewOpen()) closeOverview(); else dialog.close();};
 dialog.addEventListener('cancel', event => {
  if (!overviewOpen() && back.hidden) return;
  event.preventDefault();
  if (back.hidden) closeOverview();
  else back.click();
 });
 dialog.addEventListener('close', () => {
  if (dialog.open) return;
  const origin = state?.origin;
  state = null;
  body.replaceChildren();
  if (origin?.isConnected && !active && !document.body.classList.contains('stack-sheet-open') && !dialog.classList.contains('stack-overview')) origin.focus({preventScroll:true});
  pruneFull();
 });
 window.addEventListener('storage', event => {
  if (event.key === prefix + currentFolderId && !active && !atHome) {
   paintAtPosition();
   if (state?.id && dialog.open) renderStack();
  }
 });
 window.BildraumStacks = {entries, tileControl, overviewOpen, refreshLayer:photo => {
  const img=layerImages.get(photo);
  if (!img?.isConnected) return;
  img.src=photo.url;
  img.hidden=false;
 }, previewPhoto:() => dialog.open ? state?.preview : null, close:() => {if (overviewOpen()) closeOverview(false); else if (dialog.open) dialog.close();}};
})();
