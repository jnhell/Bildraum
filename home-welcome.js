'use strict';
(()=>{
 const GREETINGS=[
  ['Gute Nacht! Noch ein Blick auf schöne Erinnerungen?','Hallo, Nachteule!','Ein paar Erinnerungen vor dem Schlafengehen?','Schöne Momente kennen keine Uhrzeit.','Noch wach? Deine Bilder sind es auch.','Eine kleine Auszeit in der Nacht.','Träum dich in deine Erinnerungen.','Willkommen in deinem nächtlichen Bildraum.','Ein stiller Moment für deine Fotos.','Nimm dir einen Augenblick für dich.'],
  ['Guten Morgen!','Ein neuer Tag, viele schöne Erinnerungen.','Schön, dass du da bist!','Starte den Tag mit einem schönen Moment.','Guten Morgen, willkommen in deinem Bildraum.','Zeit für einen kleinen Bilderkaffee.','Ein frischer Blick auf alte Erinnerungen.','Hallo neuer Tag!','Was möchtest du heute wiederentdecken?','Ein guter Morgen beginnt mit schönen Bildern.'],
  ['Mahlzeit! Zeit für Erinnerungen.','Hallo zur Mittagszeit!','Eine kleine Bilderpause gefällig?','Schön, dass du dir Zeit nimmst.','Willkommen zur Mittagspause.','Ein Moment zum Durchatmen und Entdecken.','Gönn dir einen Blick zurück.','Welche Erinnerung versüßt dir den Tag?','Zeit für ein bisschen Bilderglück.','Mach es dir mit deinen Erinnerungen schön.'],
  ['Schönen Nachmittag!','Hallo! Schön, dass du reinschaust.','Ein bisschen Zeit für schöne Momente?','Entdecke deine Erinnerungen neu.','Ein Nachmittag voller Erinnerungen.','Willkommen zurück in deinem Bildraum.','Lass den Alltag kurz hinter dir.','Ein schöner Augenblick zum Staunen.','Welche Fotos bringen dich heute zum Lächeln?','Deine Erinnerungen warten auf dich.'],
  ['Schönen Abend!','Mach es dir mit deinen Erinnerungen gemütlich.','Willkommen zurück – schön, dass du da bist.','Lass den Tag mit schönen Bildern ausklingen.','Guten Abend! Zeit für einen Blick zurück.','Ein Abend voller schöner Momente.','Lehn dich zurück und entdecke deine Fotos.','Der Tag wird ruhiger. Deine Erinnerungen bleiben.','Ein kleiner Ausflug in die Vergangenheit?','Schön, dass du dir heute noch Zeit für deine Bilder nimmst.']
 ];
 const period=h=>h<5||h>=23?0:h<11?1:h<15?2:h<18?3:4;
 const landscape=p=>Number(p?.ratio)>1.01;
 const portrait=p=>Number(p?.ratio)<.99;
 const eligiblePhoto=p=>Number.isFinite(Number(p?.ratio))&&Number(p.ratio)>0;
 // Object-fit:cover requires both axes in physical display pixels.
 const displayEdge=(width,height,ratio,dpr=1)=>{
  const w=Math.max(1,width||1),h=Math.max(1,height||1),r=Math.max(.05,Math.min(20,Number(ratio)||1));
  return Math.min(4096,Math.max(720,Math.ceil(Math.max(w,h*r,h,w/r)*Math.max(1,dpr||1)/128)*128));
 };
 // Teaser photographs normally use contain, so size them to the *image*,
 // not the surrounding passepartout or Ambilight card.
 const cardDisplayEdge=(width,height,ratio,dpr=1,cover=false)=>{
  const w=Math.max(0,Number(width)||0),h=Math.max(0,Number(height)||0),r=Number(ratio)>0?Number(ratio):1;
  if(!w||!h)return 0;
  const imageWidth=cover?Math.max(w,h*r):Math.min(w,h*r);
  return Math.min(4096,Math.max(128,Math.ceil(Math.max(imageWidth,imageWidth/r)*Math.max(1,dpr||1)/128)*128));
 };
 const pick=(items,previous,random=Math.random)=>{const rest=items.filter(x=>x.key!==previous);const options=rest.length?rest:items;return options[Math.floor(random()*options.length)]||null};
 if(typeof module==='object'&&module.exports){module.exports={GREETINGS,period,landscape,portrait,eligiblePhoto,pick,displayEdge,cardDisplayEdge};return}
 const el=id=>document.getElementById(id),root=el('brWelcome'),frame=el('brWelcomePhoto'),meta=el('brWelcomeMeta'),img=el('brWelcomeImage'),headline=el('brWelcomeGreeting'),shuffle=el('brWelcomeShuffle'),open=el('brWelcomeOpen'),name=el('brWelcomeAlbum');
 if(!root)return;
 let greetingPeriod=-1,current=null,pool=[],source='',job=0,controller=null,showing=false,currentRecord=null,openPhoto=null,displayedEdge=0,displayedRatio=1,requestedEdge=0,resizeTimer=0;
 function greeting(){const n=period(new Date().getHours());if(n===greetingPeriod&&headline.textContent)return;greetingPeriod=n;headline.textContent=GREETINGS[n][Math.floor(Math.random()*GREETINGS[n].length)]}
 function revoke(){displayedEdge=0;requestedEdge=0;if(source){URL.revokeObjectURL(source);source=''}img.removeAttribute('src');window.BildraumFocus?.apply(img,null);frame.hidden=true;meta.hidden=true}
 function clear(){job++;controller?.abort();controller=null;current=null;currentRecord=null;pool=[];revoke();shuffle.disabled=false}
 function show(value){
  const changed=showing!==value;
  if(showing&&!value){greetingPeriod=-1;job++;controller?.abort();controller=null;requestedEdge=0;shuffle.disabled=false}
  showing=value;root.hidden=!value;if(value){greeting();if(!current&&pool.length&&!shuffle.disabled)void select();else if(changed&&current)refreshQuality()}
 }
 async function checkedImage(blob,valid){
  if(!(blob instanceof Blob)||!blob.size)return null;
  const url=URL.createObjectURL(blob),probe=new Image();probe.src=url;
  try{await probe.decode();if(valid()&&probe.naturalWidth>0&&probe.naturalHeight>0)return {url,ratio:probe.naturalWidth/probe.naturalHeight,edge:Math.max(probe.naturalWidth,probe.naturalHeight)}}catch{}
  URL.revokeObjectURL(url);return null;
 }
 // Shared, progressive quality loader for the welcome stage and all home cards.
 // Compare decoded dimensions, never file sizes. Cache writes are serialized so
 // a smaller card cannot overwrite a larger preview of the same photograph.
 // Keep sub-screen-sized teaser images in the home memory cache only; the
 // shared screen cache is also used by detail view and must stay sharp.
 const saves=new Map();
 function saveQuality(r,p,blob,edge){
  const cache=window.BildraumMedia,revision=cacheRevision;if(!cache||edge<1440)return;
  const key=JSON.stringify([r.id,p.key,p.driveVersion||'']);
  const task=(saves.get(key)||Promise.resolve()).catch(()=>{}).then(async()=>{
   if(revision!==cacheRevision)return;const existing=await checkedImage(await cache.get(r.id,p),()=>revision===cacheRevision);
   if(existing){URL.revokeObjectURL(existing.url);if(existing.edge>=edge)return}
   if(revision===cacheRevision)await cache.put(r.id,p,blob);
  }).catch(()=>{});
  saves.set(key,task);void task.finally(()=>{if(saves.get(key)===task)saves.delete(key)});
 }
 async function upgradeHomePhoto(r,p,edge,signal,valid,paint,minEdge=0,kind='welcome'){
  const alive=()=>valid()&&!signal?.aborted&&!(kind==='card'?albumHidden(r.id):albumExcluded(r.id));
  let best=minEdge;
  const offer=async(blob,save=false)=>{
   if(!alive())return;
   const result=await checkedImage(blob,alive);if(!result)return;
   URL.revokeObjectURL(result.url);
   if(!alive()||result.edge<=best)return;
   if(paint(blob,result.edge,result.ratio)===false)return;
   best=result.edge;if(save&&alive())saveQuality(r,p,blob,best);
  };
  if(!alive()||best>=edge)return best;
  try{
   await offer(await window.BildraumMedia?.get?.(r.id,p));
   if(!alive()||best>=edge)return best;
   let blob=p.file instanceof Blob?p.file:await window.BildraumPrivate?.get?.(r.id,p);
   if(!blob&&r.handle?.getFileHandle){try{if(!r.handle.queryPermission||await r.handle.queryPermission({mode:'read'})==='granted'){const f=await (await r.handle.getFileHandle(p.name)).getFile();if(fileKey(f)===p.key)blob=f}}catch{}}
   if(blob&&alive()){
    if(window.BildraumHeic?.isHeic(p.name,blob))blob=await window.BildraumHeic.display(blob,p.name,edge,signal);
    else if(window.BildraumRaw?.isRaw(p.name))blob=await window.BildraumRaw.display(blob,p.name);
    if(alive()&&blob)await offer(await window.BildraumMedia?.resize?.(blob,edge)||blob,true);
    // A readable original smaller than the screen cannot be made sharper.
    if(best>=edge||!r.driveId)return best;
   }
   if(alive()&&r.driveId&&window.BildraumDrive?.canHomeScreen?.(r,p,edge,kind)){
    await offer(await window.BildraumDrive.homeScreen(r,p,signal,edge,best,kind),true);
   }
  }catch{}
  return best;
 }
 window.BildraumHomeQuality={cardDisplayEdge,upgrade:upgradeHomePhoto};
 function display(result,candidate){
  const old=source;source=result.url;displayedEdge=result.edge;displayedRatio=result.ratio;current=candidate;currentRecord=candidate.record;img.src=source;img.alt=candidate.photo.name||'Deine Erinnerung';
  frame.style.setProperty('--br-welcome-ratio',String(result.ratio));name.textContent=candidate.record.label||candidate.record.name;name.setAttribute('aria-label','Album öffnen: '+name.textContent);frame.hidden=false;meta.hidden=false;window.BildraumFocus?.apply(img,candidate.photo.key,candidate.record.id);
  if(old)URL.revokeObjectURL(old);open.disabled=false;
 }
 async function select(random=false){
  if(!showing||!pool.length)return;
  if(random&&current&&!pool.some(x=>x.key!==current.key&&!albumExcluded(x.record.id))){navNotice('Kein weiteres Bild verfügbar.');return}
  controller?.abort();const ctrl=controller=new AbortController(),serial=++job,valid=()=>showing&&serial===job&&!ctrl.signal.aborted;
  shuffle.disabled=true;
  const options=pool.filter(x=>!albumExcluded(x.record.id)),remaining=options.slice();let candidate=null,bestEdge=0,ratio=1;
  try{
   while(remaining.length&&valid()){
    const item=pick(remaining,random?current?.key:null);if(!item)break;remaining.splice(remaining.indexOf(item),1);
    const result=await checkedImage(item.photo.thumb,valid);if(!result)continue;
    if(!valid()){URL.revokeObjectURL(result.url);return}
    candidate=item;bestEdge=result.edge;ratio=result.ratio;display(result,item);shuffle.disabled=false;break
   }
   if(!candidate){if(random&&valid())navNotice('Kein weiteres Bild verfügbar.');return}
   const rect=frame.getBoundingClientRect(),edge=displayEdge(rect.width,rect.height,ratio,window.devicePixelRatio);
   requestedEdge=edge;
   await upgradeHomePhoto(candidate.record,candidate.photo,edge,ctrl.signal,valid,(blob,pixels,r)=>{if(!valid())return false;display({url:URL.createObjectURL(blob),ratio:r,edge:pixels},candidate);return true},bestEdge);
  }catch{}finally{if(serial===job){shuffle.disabled=false;controller=null;requestedEdge=0;}}
 }
 function refreshQuality(){
  if(!showing||!current||document.hidden||shuffle.disabled||albumExcluded(current.record.id))return;
  const rect=frame.getBoundingClientRect(),edge=displayEdge(rect.width,rect.height,displayedRatio,window.devicePixelRatio);
  if(displayedEdge>=edge||controller&&requestedEdge>=edge)return;
  controller?.abort();const ctrl=controller=new AbortController(),serial=++job,candidate=current;requestedEdge=edge;
  const valid=()=>showing&&serial===job&&!ctrl.signal.aborted&&current===candidate&&!document.hidden;
  void upgradeHomePhoto(candidate.record,candidate.photo,edge,ctrl.signal,valid,(blob,pixels,r)=>{if(!valid())return false;display({url:URL.createObjectURL(blob),ratio:r,edge:pixels},candidate);return true},displayedEdge).finally(()=>{if(serial===job){controller=null;requestedEdge=0}});
 }
 window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(refreshQuality,150)});
 window.addEventListener('online',refreshQuality);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){controller?.abort();controller=null;requestedEdge=0;job++;shuffle.disabled=false}else if(current)refreshQuality();else if(showing&&pool.length)void select()});
 function offer(items,choose){
  pool=items.filter(x=>eligiblePhoto(x.photo));openPhoto=choose;
  if(current&&(!recentFolders.some(r=>r.id===currentRecord.id)||albumExcluded(currentRecord.id))){job++;controller?.abort();current=null;currentRecord=null;revoke()}
  if(showing&&!current&&pool.length&&!shuffle.disabled)void select();
 }
 function offerRemote(items,choose){if(pool.length)return;offer(items,choose)}
 shuffle.onclick=()=>void select(true);
 open.onclick=()=>{if(current&&!albumExcluded(current.record.id))openPhoto?.(current.record,current.photo)};
 name.onclick=()=>{if(current&&!albumExcluded(current.record.id))openPhoto?.(current.record,null)};
 window.BildraumWelcome={show,clear,offer,offerRemote,refresh:greeting};
})();
