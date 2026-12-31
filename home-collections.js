'use strict';
(()=>{
 const AREAS=[
  ['recent','Zuletzt angesehen'],['favorites','Favoriten'],['tags','Ausgewählte Tags'],['shared','Geteilte Ordner'],['activity','Neue Aktivitäten'],
  ['top','Fünf-Sterne-Galerie'],['holo','Holo-Sammelkarten'],['game','Ordner taggen'],['forgotten','Lange nicht geöffnet'],['new','Neue Unterordner'],['frequent','Häufig besucht']
 ];
 const DAY=86400000,MAX=16,IDS=AREAS.map(a=>a[0]);
 const fold=s=>String(s??'').normalize('NFC').trim().toLocaleLowerCase('de');
 const order=values=>{
  const saved=Array.isArray(values)?[...new Set(values.filter(id=>IDS.includes(id)))]:[];
  if(saved.length&&!saved.includes('favorites'))saved.splice(saved.indexOf('recent')+1,0,'favorites');
  if(saved.length&&!saved.includes('holo'))saved.splice(saved.indexOf('top')+1,0,'holo');
  if(saved.length&&!saved.includes('game'))saved.splice(saved.indexOf('holo')+1,0,'game');
  return [...new Set([...saved,...IDS])]
 };
 const prefs=raw=>({order:order(raw?.order),hidden:Array.isArray(raw?.hidden)?[...new Set(raw.hidden.filter(id=>IDS.includes(id)))]:[],tags:Array.isArray(raw?.tags)?[...new Set(raw.tags.filter(x=>typeof x==='string'&&x.trim()).map(fold))].slice(0,24):[],parent:raw?.parent&&/^[\w-]{1,200}$/.test(raw.parent.id)&&/^[\w-]{1,200}$/.test(raw.parent.owner)&&typeof raw.parent.name==='string'?{id:raw.parent.id,owner:raw.parent.owner,name:raw.parent.name.slice(0,200)}:null});
 function orientation(ratio){return ratio>1.01?'landscape':ratio<.99?'portrait':'square'}
 function railFormat(index,available){
  const wanted=index%2===0?'landscape':'portrait',other=wanted==='landscape'?'portrait':'landscape';
  return available.includes(wanted)?wanted:available.includes(other)?other:available.includes('square')?'square':wanted;
 }
 function recordVisit(visits,id,now){const old=visits[id];visits[id]={last:now,count:Math.max(0,Number(old?.count)||0)+1};return visits[id]}
 function collections(records,visits,settings,now=Date.now()){
  const byTime=(a,b)=>(visits[b.id]?.last||0)-(visits[a.id]?.last||0);
  const known=records.filter(r=>visits[r.id]?.last>0),prior=records.filter(r=>!visits[r.id]?.last&&r.prefs?.last);
  return {favorites:records.filter(r=>r.favorite).sort(byTime).slice(0,MAX),recent:[...known.slice().sort(byTime),...prior].slice(0,MAX),frequent:known.filter(r=>visits[r.id].count>=2).sort((a,b)=>visits[b.id].count-visits[a.id].count||byTime(a,b)).slice(0,MAX),forgotten:known.filter(r=>now-visits[r.id].last>=30*DAY).sort((a,b)=>visits[a.id].last-visits[b.id].last).slice(0,MAX),tags:settings.tags.map(tag=>({tag,items:records.filter(r=>r.tags?.some(t=>fold(t)===tag)).sort(byTime).slice(0,MAX)})).filter(x=>x.items.length)}
 }
 function fairRated(items,limit=MAX){
  const albums=new Map();
  for(const p of items){const bucket=albums.get(p.folderId)||[];if(bucket.length<limit)bucket.push(p);albums.set(p.folderId,bucket)}
  const out=[];for(let i=0;i<limit&&out.length<limit;i++){let any=false;for(const bucket of albums.values()){if(!bucket[i])continue;any=true;out.push(bucket[i]);if(out.length>=limit)break}if(!any)break}
  return out
 }
 function ratingFor(p,record,ratings){const key=record?.identity?.aliases?.[p.key]||p.key;return record?.identity&&Object.hasOwn(record.ratingStates||{},key)?record.ratingStates[key]:ratings[key]||0}
 function remoteActivity(rows,visits){return rows.filter(r=>r.latest>(visits[r.id]?.last||0))}
 if(typeof module==='object'&&module.exports){module.exports={AREAS,DAY,prefs,recordVisit,collections,ratingFor,remoteActivity,orientation,railFormat,fairRated};return}
 if(window.BildraumCollabStage)return;
 const el=id=>document.getElementById(id),host=el('brHomeCollections'),key='bildraum.home.collections.v1',visitKey='bildraum.home.visits.v1';
 function read(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}}
 let scanFinished=false,lastRevision=null,config=prefs(read(key)),visits=Object.assign(Object.create(null),read(visitKey)||{}),activeVisit=null,ready=false,renderFrame=0,paintVersion=0,renderSignature='',scanSignature='',scanSerial=0,scanTimer=0,remoteSerial=0,remoteAt=0,remoteBusy=false,remoteAccount=null,remoteData={folders:[],activity:[],children:[]},remoteError='',remoteCoverAbort=null;
 const covers=new Map(),best=[],attempts=new Set(),urls=new Map();
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
 const account=()=>window.BildraumDrive?.syncSession()?.owner||null;
 const visible=()=>ready&&atHome&&!loading&&window.BildraumExplorer?.view?.()==='home'&&!BildraumAlbumTags.active();
 const eligible=r=>r&&!albumHidden(r.id)&&(!r.driveId||!account()||r.driveAccount===account());
 const known=()=>recentFolders.filter(eligible).map(r=>({...r,label:albumName(r),favorite:stageFavorite(r),tags:BildraumAlbumTags.tags(r.id)}));
 const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{navNotice('Startseiten-Einstellung konnte nicht gespeichert werden.');return false}};
 function saveConfig(){save(key,config);renderSignature='';scanSignature='';queue()}
 function screenChanged(){
  if(!atHome&&!loading&&currentFolderId&&allPhotos.length){
   // One visit per successful album entry, not per filter, image or view switch.
   if(activeVisit!==currentFolderId){activeVisit=currentFolderId;recordVisit(visits,currentFolderId,Date.now());save(visitKey,visits);scanSignature='';remoteData.activity=remoteActivity(remoteData.activity,visits)}
  }else if(atHome)activeVisit=null;
  queue()
 }
 function invalidateRemote(){remoteAt=0;remoteSerial++;remoteBusy=false;remoteAccount=null;remoteData={folders:[],activity:[],children:[]};remoteError='';remoteCoverAbort?.abort();attempts.clear();scanSignature='';renderSignature='';queue()}
 function releaseUrls(){for(const url of urls.values())URL.revokeObjectURL(url);urls.clear()}
 function clearPreviews(){scanFinished=false;window.BildraumWelcome?.clear();scanSerial++;scanSignature='';covers.clear();best.length=0;attempts.clear();remoteCoverAbort?.abort();releaseUrls();renderSignature='';host.replaceChildren()}
 function queue(){if(!ready||renderFrame)return;renderFrame=requestAnimationFrame(()=>{renderFrame=0;update()})}
 function update(){
  const show=visible();host.hidden=!show;window.BildraumWelcome?.show(show&&!document.body.classList.contains('br-home-search-open'));
  if(!show){scanSignature='';if(!atHome||loading){if(host.children.length||covers.size||best.length)clearPreviews()}return}
  if(lastRevision!==cacheRevision){lastRevision=cacheRevision;clearPreviews()}
  if(remoteAccount!==account()){window.BildraumWelcome?.clear();scanSignature='';remoteAccount=account();remoteAt=0;remoteError='';remoteData={folders:[],activity:[],children:[]};remoteSerial++;remoteBusy=false;attempts.clear();remoteCoverAbort?.abort()}
  paint();scheduleScan();
  if(account()&&navigator.onLine&&Date.now()-remoteAt>60000&&!remoteBusy)void refreshRemote()
 }
 const find=r=>recentFolders.find(x=>x.id===r.id)||r;
 function choose(r,p=null,view='detail'){
  if(loading||!atHome||albumHidden(r.id))return;
  const rec=find(r);
  if(p&&recentFolders.some(x=>x.id===rec.id)){pendingHero={folderId:rec.id,key:p.key,view};void openRecent(rec);return}
  if(r.meta&&!r.owned){void window.BildraumCollab?.openHomeShared(r);return}
  if(rec.driveId&&!recentFolders.some(x=>x.id===rec.id)){
   void window.BildraumExplorer?.openFavorite({...rec,count:null});return
  }
  if(rec.driveId)void window.BildraumExplorer?.openFavorite(rec);else void openRecent(rec)
 }
 function dateLabel(time){return time?new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',...(new Date(time).getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})}).format(time):''}
 function recordFrom(r){const existing=recentFolders.find(x=>x.id===r.id);return {...r,driveId:r.source||r.driveId,driveAccount:r.owner||r.driveAccount,label:existing?albumName(existing):r.label||r.name,count:existing?.count??r.count??null}}
 const coverData=(r,format)=>{const c=covers.get(r.id);return format?c?.[format]:c?.any};
 function addCover(r,p){if(!p?.thumb?.size)return false;const format=orientation(Number(p.ratio)||1),c=covers.get(r.id)||{};if(c[format]?.key===p.key&&c[format]?.thumb===p.thumb)return false;covers.set(r.id,{...c,[format]:p,any:c.any||p});return true}
 const photoData=p=>({key:p.key,name:p.name,ratio:p.ratio,thumb:p.thumb,folderId:p.folderId});
 function card(r,meta='',photo=null,kind='recent',size='large',format='landscape'){
  const data=photo||coverData(r,format),button=document.createElement('button');button.type='button';button.className='album-card br-home-card'+(photo?' br-home-photo':'');button.dataset.folderId=r.id;button.dataset.kind=kind;button.dataset.size=size;button.dataset.format=format;if(['recent','shared','new'].includes(kind))button.dataset.ambient='true';button.style.setProperty('--br-card-ratio',format==='portrait'?'.67':format==='square'?'1':'1.5');
  const art=document.createElement('span');art.className='album-card-art br-home-card-art';
  if(data?.thumb instanceof Blob&&data.thumb.size){
   const image=document.createElement('img'),urlKey=data.thumb;let url=urls.get(urlKey);
   if(!url){url=URL.createObjectURL(data.thumb);urls.set(urlKey,url)}
   image.src=url;image.alt='';image.loading='lazy';image.decoding='async';image.draggable=false;
   button.style.setProperty('--br-card-ratio',String(Math.max(.15,Math.min(7,Number(data.ratio)||1))));
   image.onerror=()=>{image.remove();art.innerHTML=icon;art.classList.add('br-home-placeholder')};
   if(button.dataset.ambient){const glow=document.createElement('img');glow.className='br-home-card-glow';glow.alt='';glow.setAttribute('aria-hidden','true');glow.src=url;glow.loading='lazy';glow.decoding='async';glow.draggable=false;art.append(glow)}
   art.append(image);image.onload=()=>{if(image.naturalWidth&&image.naturalHeight){const ratio=image.naturalWidth/image.naturalHeight;if(kind!=='holo'&&orientation(ratio)!==format){image.remove();art.innerHTML=icon;art.classList.add('br-home-placeholder');return}button.style.setProperty('--br-card-ratio',String(ratio))}}
  }else{art.classList.add('br-home-placeholder');art.innerHTML=icon}
  const copy=document.createElement('span');copy.className='album-card-copy';
  if(kind==='favorites'||kind==='shared'||kind==='activity'||kind==='new'||kind==='frequent'){
   const mark=document.createElement('span');mark.className='br-card-mark';mark.setAttribute('aria-hidden','true');
   mark.innerHTML=({favorites:'<svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>',shared:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2m1-14a3 3 0 0 1 0 6m2 2c2 1 3 2 3 4v2"/></svg>',activity:'<span></span>',new:icon,frequent:'<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>'})[kind];
   art.append(mark)
  }
  const title=document.createElement('strong');title.textContent=photo?photo.name:r.label||r.name;copy.append(title);
  if(meta){const small=document.createElement('small');small.textContent=meta;copy.append(small)}
  if(photo){const stars=document.createElement('span');stars.className='br-home-stars';stars.textContent='★★★★★';stars.setAttribute('aria-label','5 Sterne');copy.prepend(stars)}
  if(kind==='holo'&&photo){
   const design=window.BildraumCardDesign.clean(library.albums[r.id]?.cardDesigns?.[photo.key]);
   button.dataset.foil=design.pattern==='auto'?'prism':design.pattern;button.dataset.tone=design.color==='gold'?'gold':design.color==='silver'?'silver':'custom';
   if(design.color.startsWith('#'))button.style.setProperty('--br-holo-tint',design.color);
   title.textContent=(design.emoji?design.emoji+' ':'')+window.BildraumCardDesign.title(design,photo);
   const name=document.createElement('span');name.className='br-holo-title';name.textContent=title.textContent;title.remove();button.append(name,art,copy);
  }else button.append(art,copy);
  button.onclick=()=>choose(r,photo,kind==='holo'?'holo':'detail');return button
 }
 function paint(){
  if(!visible())return;
  const records=known(),byId=new Map(records.map(r=>[r.id,r])),groups=collections(records,visits,config);
  const sets={recent:[{title:'Zuletzt angesehen',items:groups.recent.map(r=>[r,dateLabel(visits[r.id]?.last)||'Bereits angesehen'])}],
   favorites:[{title:'Favoriten',items:groups.favorites.map(r=>[r,countLabel(r)])}],
   tags:groups.tags.map(g=>({title:records.flatMap(r=>r.tags).find(t=>fold(t)===g.tag)||g.tag,items:g.items.map(r=>[r,countLabel(r)])})),
   shared:[{title:'Geteilte Ordner',items:remoteData.folders.filter(eligible).slice(0,MAX).map(recordFrom).map(r=>[r,r.owned?'Von dir geteilt':'Mit dir geteilt'])}],
   activity:[{title:'Neue Aktivitäten',items:remoteActivity(remoteData.activity,visits).filter(eligible).slice(0,MAX).map(recordFrom).map(r=>[r,'Neue gemeinsame Änderungen · '+dateLabel(r.latest)])}],
   top:['landscape','portrait','square'].map(format=>({format,title:'Fünf-Sterne-Galerie',items:best.filter(p=>byId.has(p.folderId)&&orientation(p.ratio)===format).map(p=>[byId.get(p.folderId),byId.get(p.folderId).label,p])})).filter(g=>g.items.length).map((g,index,all)=>({...g,title:all.length>1?g.title+' · '+({landscape:'Querformat',portrait:'Hochformat',square:'Quadrat'})[g.format]:g.title})),
   holo:[{title:'Holo-Sammelkarten',items:best.filter(p=>byId.has(p.folderId)&&library.albums[p.folderId]?.holoEnabled!==false).map(p=>[byId.get(p.folderId),byId.get(p.folderId).label,p])}],
   game:[{title:'Ordner taggen',items:[],game:true}],
   forgotten:[{title:'Lange nicht geöffnet',items:groups.forgotten.map(r=>[r,'Zuletzt '+dateLabel(visits[r.id].last)])}],
   new:[{title:'Neue Unterordner',items:remoteData.children.filter(eligible).slice(0,MAX).map(recordFrom).map(r=>[r,dateLabel(r.created)])}],
   frequent:[{title:'Häufig besucht',items:groups.frequent.map(r=>[r,visits[r.id].count+' Besuche'])}]
  };
  const display=config.order.filter(id=>!config.hidden.includes(id)).flatMap(id=>(sets[id]||[]).filter(g=>g.items.length||g.game).map(g=>({...g,kind:id,id:id==='tags'?'tag:'+fold(g.title):id==='top'?'top:'+g.format:id})));
  let rhythm=0;
  for(const g of display){
   if(g.game)continue;
   if(g.kind==='holo'){g.format='holo';g.size='small';const selected=fairRated(g.items.map((row)=>row[2]));g.items=selected.map(p=>g.items.find(row=>row[2]===p));continue}
   const available=g.items.flatMap(([r,,p])=>p?[orientation(p.ratio)]:['landscape','portrait','square'].filter(f=>coverData(r,f)));
   g.format=g.format||railFormat(rhythm,available);g.size=rhythm++%2===0?'large':'small';
   if(g.kind==='top')g.items=g.items.slice(0,MAX);
  }
  const signature=JSON.stringify([display.map(s=>[s.id,s.title,s.format,s.size,s.items.map(([r,m,p])=>[r.id,r.label||r.name,m,p?.key||coverData(r,s.format)?.key,!!(p||coverData(r,s.format))])]),remoteError,remoteBusy,config.hidden.length,config.tags.length,config.parent?.id,config.parent?.name,paintVersion]);
  if(signature===renderSignature)return;renderSignature=signature;
  // Preserve each rail's horizontal position when previews or remote items arrive.
  const positions=new Map([...host.querySelectorAll('.br-home-rail')].map(e=>[e.dataset.section,e.scrollLeft]));
  const oldUrls=new Map(urls);const used=new Set();for(const section of display)for(const [r,,p] of section.items){const thumb=(p||coverData(r,section.format))?.thumb;if(thumb)used.add(thumb)}const fragment=document.createDocumentFragment();
  for(const [sectionIndex,g] of display.entries()){
   const section=document.createElement('section');section.className='album-section br-home-section';section.dataset.kind=g.kind;section.dataset.format=g.format||'';section.dataset.size=g.size||'';const head=document.createElement('div');head.className='album-section-head';
   const heading=document.createElement('h2');heading.textContent=g.title;head.append(heading);
   if(g.kind==='favorites'){const all=document.createElement('button');all.type='button';all.className='album-section-link';all.textContent='Alle Favoriten';all.onclick=()=>window.BildraumExplorer?.chooseFavorites();head.append(all)}
   section.append(head);
   if(g.game){
    const game=document.createElement('button');game.type='button';game.className='br-home-game-card';
    const mark=document.createElement('span');mark.className='br-game-icon';mark.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5h6l2 2h10v13H3zM12 10l5 5-4 4-5-5v-4z"/><circle cx="10.5" cy="12.5" r=".6"/></svg>';
    const copy=document.createElement('span');const title=document.createElement('strong');title.textContent=config.parent?'Erinnerungen ordnen':'Überordner auswählen';const sub=document.createElement('small');sub.textContent=config.parent?config.parent.name+' · Globale Tags setzen':'Wähle einen Google-Drive-Ordner für das Spiel.';copy.append(title,sub);game.append(mark,copy);
    game.onclick=()=>{if(config.parent&&account()===config.parent.owner)window.BildraumFolderTagGame?.start(config.parent);else{setSettings(true);openSettingsPage(el('homeCollectionSettings'))}};section.append(game);fragment.append(section);continue
   }
   const rail=document.createElement('div');rail.className='album-rail br-home-rail';rail.dataset.section=g.id;rail.tabIndex=0;rail.setAttribute('aria-label',g.title);
   for(const [r,m,p] of g.items)rail.append(card(r,m,p,g.kind,g.size,g.format));section.append(rail);fragment.append(section)
  }
  if(!display.length){const empty=document.createElement('div');empty.className='br-home-empty';const p=document.createElement('p');p.textContent=config.hidden.length===IDS.length?'Alle Startseiten-Sections sind ausgeblendet.':remoteBusy?'Sammlungen werden geladen …':'Sobald du Alben öffnest, finden deine Erinnerungen hier ihren Platz.';empty.append(p);
   if(config.hidden.length!==IDS.length){const b=document.createElement('button');b.type='button';b.className='album-section-link';b.textContent='Zu deinen Favoriten';b.onclick=()=>window.BildraumExplorer?.chooseFavorites();empty.append(b);const d=document.createElement('button');d.type='button';d.className='album-section-link';d.textContent='Google Drive öffnen';d.onclick=()=>window.BildraumExplorer?.chooseDrive();empty.append(d)}
   else {const b=document.createElement('button');b.type='button';b.className='album-section-link';b.textContent='Startseite anpassen';b.onclick=()=>{setSettings(true);openSettingsPage(el('homeCollectionSettings'))};empty.append(b)}
   fragment.append(empty)
  }
  if(remoteError&&(!config.hidden.includes('shared')||!config.hidden.includes('activity')||config.parent&&!config.hidden.includes('new'))){const p=document.createElement('p');p.className='br-home-status subtle';p.textContent='Drive-Sammlungen konnten nicht vollständig aktualisiert werden.';const b=document.createElement('button');b.type='button';b.className='album-section-link';b.textContent='Erneut versuchen';b.onclick=()=>{remoteAt=0;remoteError='';queue()};p.append(' ',b);fragment.append(p)}
  host.replaceChildren(fragment);
  for(const rail of host.querySelectorAll('.br-home-rail'))rail.scrollLeft=positions.get(rail.dataset.section)||0;
  for(const [blob,url] of oldUrls)if(!used.has(blob)){URL.revokeObjectURL(url);urls.delete(blob)}
  if(scanFinished)window.BildraumWelcome?.offerRemote(records.filter(r=>!albumExcluded(r.id)&&coverData(r,'landscape')).map(r=>{const p=coverData(r,'landscape');return {record:r,photo:p,key:JSON.stringify([r.id,p.key])}}),choose);
  const needed=new Map();for(const section of display)for(const [r,,p] of section.items)if(!p&&!coverData(r,section.format)&&r.driveId)needed.set(r.id+'/'+section.format,{r,format:section.format});
  void warmVisible(needed)
 }
 function countLabel(r){return Number.isSafeInteger(r.count)?r.count.toLocaleString('de-DE')+' '+(r.count===1?'Bild':'Bilder'):''}
 function scheduleScan(){
  const records=known(),signature=JSON.stringify([records.map(r=>[r.id,r.count,r.favorite]),cacheRevision,Object.keys(ratings).length,visits,config.tags,config.hidden,Math.floor(Date.now()/60000)]);
  if(signature===scanSignature)return;scanSignature=signature;
  clearTimeout(scanTimer);const serial=++scanSerial;scanTimer=setTimeout(()=>void scan(records,serial),180)
 }
 async function scan(records,serial){
  const alive=()=>visible()&&serial===scanSerial,scored=[],welcome=[];let seen=0,processed=0;scanFinished=false;
  const selected=collections(records,visits,config);
  const needed=new Set([...selected.favorites,...selected.recent,...selected.frequent,...selected.forgotten,...selected.tags.flatMap(t=>t.items),...remoteData.folders,...remoteData.children].map(r=>r.id));
  const ratingsEnabled=(!config.hidden.includes('top')||!config.hidden.includes('holo'))&&(Object.keys(ratings).length>0||Object.values(folderTags).some(r=>Object.values(r.ratingStates||{}).includes(5)));
  const candidates=records;
  candidates.sort((a,b)=>Number(needed.has(b.id))-Number(needed.has(a.id))||(visits[b.id]?.last||0)-(visits[a.id]?.last||0));
  for(const r of candidates){
   if(!alive())return;
   try{
    const items=await readCache(r.id);if(!alive())return;
    const thumbs=items.filter(p=>p.thumb instanceof Blob&&p.thumb.size);
    for(const format of ['landscape','portrait','square']){
     const matches=thumbs.filter(p=>orientation(p.ratio)===format);
     const pick=matches.find(p=>p.key===lastCoverKeys.get(r.id))||matches[0];
     if(pick&&addCover(r,photoData(pick)))paintVersion++;
    }
    if(!albumExcluded(r.id))for(const p of thumbs){
     if(orientation(p.ratio)!=='landscape')continue;
     // Uniform bounded reservoir over available landscape photographs.
     const candidate={key:JSON.stringify([r.id,p.key]),record:r,photo:p};seen++;
     if(welcome.length<48)welcome.push(candidate);else{const j=Math.floor(Math.random()*seen);if(j<48)welcome[j]=candidate}
    }
    if(ratingsEnabled){
     const record=folderTags[metadataFolder(r.id)];
     const ratingsByFormat={landscape:0,portrait:0,square:0};for(const p of thumbs){const f=orientation(p.ratio);if(ratingsByFormat[f]>=MAX||ratingFor(p,record,ratings)!==5)continue;ratingsByFormat[f]++;scored.push({...photoData(p),folderId:r.id})}
    }
   }catch{}
   if(alive()){paint();if(++processed===8&&welcome.length)window.BildraumWelcome?.offer(welcome,choose)}
   await new Promise(resolve=>setTimeout(resolve,0))
  }
  if(!alive())return;
  scanFinished=true;best.splice(0,best.length,...['landscape','portrait','square'].flatMap(format=>fairRated(scored.filter(p=>orientation(p.ratio)===format))));if(welcome.length)window.BildraumWelcome?.offer(welcome,choose);paintVersion++;paint()
 }
 async function warmVisible(needed){
  if(!account()||!navigator.onLine||!window.BildraumDrive?.explorerCanWarm?.()||remoteCoverAbort&&!remoteCoverAbort.signal.aborted)return;
  // Bounded queue, no download of original images.
  const pending=[...needed.entries()].filter(([id,{r}])=>r.driveAccount===account()&&!attempts.has(id)).slice(0,8-attempts.size);if(!pending.length)return;
  const ctrl=remoteCoverAbort=new AbortController();
  try{for(const [id,{r,format}] of pending){if(!visible()||ctrl.signal.aborted||account()!==r.driveAccount)break;attempts.add(id);try{const p=await window.BildraumDrive.dashboardCover(r,ctrl.signal,format==='square'?null:format);if(p&&visible()&&!ctrl.signal.aborted&&!albumHidden(r.id)&&addCover(r,p)){paintVersion++;paint()}}catch{}}}
  finally{if(remoteCoverAbort===ctrl)remoteCoverAbort=null}
 }
 async function refreshRemote(){
  const owner=account(),serial=++remoteSerial;remoteAt=Date.now();remoteBusy=true;remoteError='';paint();
  const valid=()=>serial===remoteSerial&&account()===owner;
  const tasks=[];
  if(!config.hidden.includes('shared')||!config.hidden.includes('activity'))tasks.push((async()=>{const data=await window.BildraumCollab.homeShared(visits);if(valid()){remoteData.folders=data.folders;remoteData.activity=data.activity;if(data.activityError)remoteError=data.activityError}})());
  const parent=config.parent;
  if(parent&&parent.owner===owner&&!albumHidden('drive:'+owner+':'+parent.id)&&!config.hidden.includes('new'))tasks.push((async()=>{
   const q="'"+parent.id+"' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder' and createdTime >= '"+new Date(Date.now()-30*DAY).toISOString()+"'";
   const data=await window.BildraumDrive.syncRequest('files',{q,fields:'files(id,name,createdTime,appProperties),nextPageToken',pageSize:100,orderBy:'createdTime desc'});
   if(valid()&&config.parent?.id===parent.id)remoteData.children=(data.files||[]).filter(f=>/^[\w-]{1,200}$/.test(f.id)&&typeof f.name==='string'&&!f.name.startsWith('.Bildraum-Cache')&&!f.name.startsWith('.Bildraum-')&&!f.appProperties?.bildraumCollab).map(f=>({id:'drive:'+owner+':'+f.id,source:f.id,name:f.name,owner,driveId:f.id,driveAccount:owner,created:Date.parse(f.createdTime)}))
  })());else remoteData.children=[];
  const results=await Promise.allSettled(tasks);if(!valid())return;remoteBusy=false;if(results.some(r=>r.status==='rejected'))remoteError='Drive aktualisieren';scanSignature='';paintVersion++;queue()
 }
 function move(id,to){const from=config.order.indexOf(id);if(from<0||to<0||to>=config.order.length||to===from)return;config.order.splice(from,1);config.order.splice(to,0,id);saveConfig();renderSettings();el('homeOrderStatus').textContent=AREAS.find(a=>a[0]===id)[1]+' an Position '+(to+1);el('homeSectionOrder').querySelector('[data-area="'+id+'"] button')?.focus({preventScroll:true})}
 function renderSettings(){
  const list=el('homeSectionOrder');list.replaceChildren(...config.order.map((id,index)=>{
   const label=AREAS.find(a=>a[0]===id)[1],row=document.createElement('li'),grip=document.createElement('button'),name=document.createElement('span'),toggle=document.createElement('input');row.dataset.area=id;
   grip.type='button';grip.className='album-order-grip';grip.textContent='⠿';grip.setAttribute('aria-label',label+' verschieben');grip.title='Ziehen oder Pfeiltasten verwenden';name.textContent=label;
   grip.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(id,index+(e.key==='ArrowUp'?-1:1))}};
   let drag=null;
   function cleanup(){if(!drag)return;cancelAnimationFrame(drag.frame);drag.ghost.remove();for(const item of list.children){item.style.transform='';item.classList.remove('order-placeholder')}drag=null}
   function position(){
    if(!drag)return;const scroller=el('settingsScroll'),r=scroller.getBoundingClientRect();if(drag.y<r.top+44)scroller.scrollTop-=8;if(drag.y>r.bottom-44)scroller.scrollTop+=8;
    drag.ghost.style.transform='translateY('+(drag.y-drag.startY)+'px)';
    const target=Math.max(0,Math.min(config.order.length-1,Math.round((drag.y-drag.offset-list.getBoundingClientRect().top)/drag.step)));drag.target=target;
    [...list.children].forEach((item,i)=>{const shift=i===index?(target-index)*drag.step:index<target&&i>index&&i<=target?-drag.step:index>target&&i<index&&i>=target?drag.step:0;item.style.transform='translateY('+shift+'px)'});
    drag.frame=requestAnimationFrame(position)
   }
   grip.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;const rect=row.getBoundingClientRect(),ghost=row.cloneNode(true);ghost.classList.add('order-ghost');ghost.inert=true;ghost.setAttribute('aria-hidden','true');Object.assign(ghost.style,{top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',height:rect.height+'px'});document.body.append(ghost);row.classList.add('order-placeholder');drag={id:e.pointerId,ghost,y:e.clientY,startY:e.clientY,offset:e.clientY-rect.top,step:row.offsetHeight+(parseFloat(getComputedStyle(list).rowGap)||4),target:index,frame:0};grip.setPointerCapture(e.pointerId);position()};
   grip.onpointermove=e=>{if(drag?.id===e.pointerId)drag.y=e.clientY};
   grip.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const target=drag.target;cleanup();move(id,target)};
   grip.onpointercancel=grip.onlostpointercapture=cleanup;toggle.type='checkbox';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',label+' anzeigen');toggle.checked=!config.hidden.includes(id);
   toggle.onchange=()=>{config.hidden=toggle.checked?config.hidden.filter(x=>x!==id):[...config.hidden,id];saveConfig();invalidateRemote()};
   row.append(grip,name,toggle);return row
  }));
  const tags=BildraumAlbumTags.clean([...(library.albumTagCatalog||[]),...known().flatMap(r=>r.tags)],500).sort((a,b)=>a.localeCompare(b,'de'));
  const box=el('homeSelectedTags');box.replaceChildren();
  if(!tags.length){const p=document.createElement('p');p.className='subtle';p.textContent='Lege auf einer Albumseite zuerst Ordner-Tags an.';box.append(p)}
  for(const tag of tags){const b=document.createElement('button'),key=fold(tag);b.type='button';b.className='album-tag-chip';b.textContent=tag;b.setAttribute('aria-pressed',String(config.tags.includes(key)));b.onclick=()=>{if(config.tags.includes(key))config.tags=config.tags.filter(x=>x!==key);else if(config.tags.length<24)config.tags.push(key);else return;b.setAttribute('aria-pressed',String(config.tags.includes(key)));saveConfig()};box.append(b)}
  el('homeParentStatus').textContent=config.parent?config.parent.name:'Noch kein Überordner ausgewählt.';
  el('homeRemoveParent').hidden=!config.parent
 }
 function watchParent(parent){const normalized=prefs({parent}).parent;if(!normalized||normalized.owner!==account())return;config.parent=normalized;saveConfig();invalidateRemote();renderSettings();navNotice('Neue Unterordner von „'+parent.name+'“ werden auf der Startseite angezeigt.')}
 function goToHomeView(view){setSettings(false);let tries=0,requested=false;const go=()=>{if(el('filterPanel').hidden){if(atHome){window.BildraumExplorer?.[view]?.();return}if(!requested){requested=true;goHome()}}if(++tries<60)setTimeout(go,60)};go()}
 el('homeManageFavorites').onclick=()=>goToHomeView('chooseFavorites');
 el('homeRemoveParent').onclick=()=>{config.parent=null;saveConfig();invalidateRemote();renderSettings()};
 el('homeChooseParent').onclick=()=>{
  const body=libraryModal('Überordner auswählen'),owner=account();
  const p=document.createElement('p');p.className='subtle';p.textContent=owner?'Wähle einen bekannten Drive-Ordner oder navigiere in Drive zu einem beliebigen Überordner.':'Verbinde Google Drive, um einen Überordner auszuwählen.';body.append(p);
  libButton(body,'In Google Drive auswählen',()=>{el('libraryDialog').close();goToHomeView('chooseDrive');navNotice('Öffne den Überordner und tippe neben Aktualisieren auf das Ordner-Plus.')});
  if(owner)for(const r of known().filter(r=>r.driveAccount===owner)){libButton(body,r.label,()=>{watchParent({id:r.driveId,owner,name:r.label});el('libraryDialog').close()})}
 };
 // Initial read occurs only after the library and rating store are loaded.
 Promise.all([recentReady,storageReady,tagsReady,cacheReady]).then(()=>{ready=true;queue()});
 window.addEventListener('focus',()=>{if(visible()){remoteAt=0;scanSignature='';queue()}});
 window.addEventListener('online',()=>{remoteAt=0;queue()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){remoteAt=0;queue()}else remoteCoverAbort?.abort()});
 setInterval(()=>{if(visible()&&!document.hidden)queue()},30000);
 window.BildraumHomeCollections={queue,screenChanged,renderSettings,watchParent,invalidateRemote};
})();
