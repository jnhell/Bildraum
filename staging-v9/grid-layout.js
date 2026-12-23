'use strict';
let lastLayout=null;
function layoutContext(){
 return [selectionEpoch,columnCount(),grid.clientWidth,imageGap,singleColumn,dateToggle.checked,
         sort.value,dateSortSource.value,!!gridSimilarityFilter,!!gridPaletteFilter,gridTimeRange?.id||null,gridTimeRange?.start||null,gridTimeRange?.end||null];
}
function refreshUnchangedGrid(){
 if(!lastLayout||active||atHome||albumLanding||singleColumn||gridDetail||!photos.length||
    tileMap.size!==photos.length||layoutContext().some((value,i)=>value!==lastLayout[i]))return false;
 if(window.BildraumStacks?.entries(photos)?.some(entry=>entry.group))return false;
 const changes=[];
 let i=0;
 for(const [key,tile] of tileMap){
  const photo=photos[i],entry=gridOriginals.get(tile);
  if(!tile.isConnected||key!==photo.key||entry?.p!==photo||entry.feed||
     !(Math.abs(parseFloat(tile.style.aspectRatio)-photo.ratio)<0.00001)||
     entry.im.getAttribute('src')!==(photo.driveId?window.BildraumDrive?.previewSource(photo):photo.url))return false;
  if(tile.dataset.tagCount!==String(tagsOf(photo).length)||tile.dataset.baseLabel!==tileLabel(photo,i))
   changes.push([tile,photo,i]);
  i++;
 }
 for(const args of changes)updateTileTagIndicator(...args);
 syncGridSkeleton();
 return true;
}
function columnCount(){return singleColumn?1:innerWidth>=900?3:2;}
function layout(){window.BildraumStacks?.renderGrid();if(albumLanding||gridDetail)return;lastLayout=layoutContext();const n=columnCount();const groups=document.createDocumentFragment();lastColumns=n;const oldTiles=new Map(tileMap),oldOriginals=new Map(gridOriginals),previousFocus=!active&&!atHome&&singleColumn&&grid.classList.contains("focus-mode")?focusTile:null;gridObserver?.disconnect();gridObserver=null;gridOriginalPending.clear();gridOriginals.clear();grid.classList.add("focus-initializing");grid.replaceChildren();tileMap.clear();const byDate=!gridSimilarityFilter&&!gridPaletteFilter&&!gridTimeRange&&dateToggle.checked&&(sort.value==='newest'||sort.value==='oldest');let previous=null,cols=[],heights=[];const w=Math.max(1,((grid.clientWidth||innerWidth)-2*imageGap/3-(n-1)*imageGap)/n);
 const entries=window.BildraumStacks?.entries(photos)||photos.map((photo,i)=>({photo,i}));
 entries.forEach(({photo:p,i,group})=>{const sortPhoto=photos[i];const key=byDate?dayKey(sortPhoto):'all';if(previous!==key){previous=key;const group=document.createElement('section');group.className=byDate?'day-group':'day-group ungrouped';if(byDate){const h=document.createElement('h2');h.className='day-title';h.textContent=key==='unknown'?'Datum unbekannt':dateFormat.format(new Date(photoSortDate(sortPhoto)));group.append(h);}const masonry=document.createElement('div');masonry.className='masonry';group.append(masonry);groups.append(group);cols=Array.from({length:n},()=>{const el=document.createElement('div');el.className='column';masonry.append(el);return el;});heights=Array(n).fill(0);}
 const c=heights.indexOf(Math.min(...heights)),b=oldTiles.get(p.key)||document.createElement('button');b.type='button';b.classList.add('tile');tileMap.set(p.key,b);if(highlightKey===p.key&&Date.now()<highlightUntil)applyReturnHighlight(b);else b.classList.remove('return-highlight');b.style.aspectRatio=String(p.ratio);updateTileTagIndicator(b,p,i);let im=b.querySelector('img:not(.grid-full)');if(!im){im=new Image();im.alt='';im.loading='lazy';im.decoding='async';b.prepend(im);}if(p.driveId&&window.BildraumDrive)window.BildraumDrive.paintPreview(im,p);else if(im.getAttribute('src')!==p.url)im.src=p.url;b.onclick=()=>openPhotoDetail(i,b);cols[c].append(window.BildraumStacks?.tileControl(b,p,group)||b);heights[c]+=w/p.ratio+imageGap;const old=oldOriginals.get(b);if(old?.p===p&&old.feed===singleColumn)gridOriginals.set(b,old);else{b.querySelector('.grid-full')?.remove();gridOriginals.set(b,{p,im,feed:singleColumn,full:false,original:null});}});for(const [tile,entry] of oldOriginals)if(gridOriginals.get(tile)!==entry)unloadGridOriginal(entry);grid.append(groups);BildraumTimeline.renderGridTeasers();syncGridSkeleton();configureFocusGrid(previousFocus);startGridObserver();pruneFull();requestAnimationFrame(()=>{grid.classList.remove('focus-initializing');});}
function tileLabel(p,i){return `Bild ${i+1} öffnen: ${p.name||'Bild'}, ${ratingOf(p)} Sterne`;}
