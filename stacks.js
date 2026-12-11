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
 const stackIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 17l9 5 9-5"/></svg>';
 let state = null;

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
   const group = {stack, cover, count:members.length, visibleCount:0};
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

 function tileControl(tile, photo, group) {
  if (singleColumn || !currentFolderId) return tile;
  const wrapper = document.createElement('div');
  wrapper.className = 'stack-tile-wrap';
  wrapper.append(tile);
  if (group) {
   const count = document.createElement('span');
   count.className = 'stack-tile-count';
   count.innerHTML = stackIcon;
   count.append(String(group.count));
   count.setAttribute('aria-hidden', 'true');
   tile.append(count);
   tile.dataset.baseLabel = `Stapel mit ${group.count} Bildern öffnen, ${group.visibleCount} im Filter`;
   tile.setAttribute('aria-label', tile.dataset.baseLabel);
   wrapper.classList.add('stack-tile-group');
   tile.onclick = () => openStack(group.stack.id);
  } else {
   const more = button('', () => openMenu(photo, more), 'stack-tile-more');
   more.innerHTML = libIcon.more;
   more.setAttribute('aria-label', 'Bildoptionen für ' + photo.name);
   more.setAttribute('aria-haspopup', 'dialog');
   wrapper.append(more);
  }
  return wrapper;
 }

 function show(title, canGoBack = false) {
  if (state) state.preview = null;
  heading.textContent = title;
  back.hidden = !canGoBack;
  body.replaceChildren();
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  else $('photoStacksClose').focus({preventScroll:true});
  fitOpenDialogs();
  return body;
 }

 function start(origin) {
  state = {folder:currentFolderId, epoch:selectionEpoch, origin};
 }

 function openMenu(photo, origin) {
  start(origin);
  const panel = show('Bildoptionen');
  panel.append(button('Ähnliche Aufnahmen finden', () => void search(photo), 'stack-action'));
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

 async function captureTime(photo) {
  if (photo.takenAt !== undefined || !(photo.file instanceof Blob)) return Date.parse(photo.takenAt || '');
  if (!captureTimes.has(photo)) captureTimes.set(photo, readCapture(photo.file).catch(() => null));
  return Date.parse(await captureTimes.get(photo) || '');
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
  display.append(image(photo));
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

 function openStack(id) {
  start(document.activeElement);
  state.id = id;
  renderStack();
 }

 function renderStack() {
  const {id} = state;
  const stack = read().find(group => group.id === id);
  if (!stack) {
   dialog.close();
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
   const card = photoCard(photo, () => preview(members, i, renderStack));
   const footer = document.createElement('div');
   footer.className = 'stack-card-footer';
   if (photo === cover) footer.append(note('Titelbild'));
   const more = button('', () => memberOptions(stack, photo), 'stack-member-more');
   more.innerHTML = libIcon.more;
   more.setAttribute('aria-label', 'Stapeloptionen für ' + photo.name);
   footer.append(more);
   card.append(footer);
   cards.append(card);
  }
  panel.append(cards, button('Stapel auflösen', () => {
   if (change(stacks => stacks.filter(group => group.id !== id))) dialog.close();
  }, 'stack-action'));
 }

 function memberOptions(stack, photo) {
  back.onclick = renderStack;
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

 $('photoStacksClose').onclick = () => dialog.close();
 dialog.addEventListener('cancel', event => {
  if (back.hidden) return;
  event.preventDefault();
  back.click();
 });
 dialog.addEventListener('close', () => {
  if (dialog.open) return;
  const origin = state?.origin;
  state = null;
  body.replaceChildren();
  if (origin?.isConnected) origin.focus({preventScroll:true});
  pruneFull();
 });
 window.addEventListener('storage', event => {
  if (event.key === prefix + currentFolderId && !active && !atHome) {
   paintAtPosition();
   if (state?.id && dialog.open) renderStack();
  }
 });
 window.BildraumStacks = {entries, tileControl, previewPhoto:() => dialog.open ? state?.preview : null, close:() => {if (dialog.open) dialog.close();}};
})();
