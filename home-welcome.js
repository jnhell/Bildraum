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
 const pick=(items,previous,random=Math.random)=>{const rest=items.filter(x=>x.key!==previous);const options=rest.length?rest:items;return options[Math.floor(random()*options.length)]||null};
 if(typeof module==='object'&&module.exports){module.exports={GREETINGS,period,landscape,portrait,eligiblePhoto,pick};return}
 const el=id=>document.getElementById(id),root=el('brWelcome'),frame=el('brWelcomePhoto'),meta=el('brWelcomeMeta'),img=el('brWelcomeImage'),headline=el('brWelcomeGreeting'),shuffle=el('brWelcomeShuffle'),open=el('brWelcomeOpen'),name=el('brWelcomeAlbum');
 if(!root)return;
 let greetingPeriod=-1,current=null,pool=[],source='',job=0,controller=null,showing=false,currentRecord=null,openPhoto=null;
 function greeting(){const n=period(new Date().getHours());if(n===greetingPeriod&&headline.textContent)return;greetingPeriod=n;headline.textContent=GREETINGS[n][Math.floor(Math.random()*GREETINGS[n].length)]}
 function revoke(){if(source){URL.revokeObjectURL(source);source=''}img.removeAttribute('src');window.BildraumFocus?.apply(img,null);frame.hidden=true;meta.hidden=true}
 function clear(){job++;controller?.abort();controller=null;current=null;currentRecord=null;pool=[];revoke();shuffle.disabled=false}
 function show(value){
  if(showing&&!value){greetingPeriod=-1;job++;controller?.abort();controller=null;shuffle.disabled=false}
  showing=value;root.hidden=!value;if(value){greeting();if(!current&&pool.length&&!shuffle.disabled)void select()}
 }
 async function checkedImage(blob,valid){
  if(!(blob instanceof Blob)||!blob.size)return null;
  const url=URL.createObjectURL(blob),probe=new Image();probe.src=url;
  try{await probe.decode();if(valid()&&probe.naturalWidth>0&&probe.naturalHeight>0)return {url,ratio:probe.naturalWidth/probe.naturalHeight}}catch{}
  URL.revokeObjectURL(url);return null;
 }
 function display(result,candidate){
  const old=source;source=result.url;current=candidate;currentRecord=candidate.record;img.src=source;img.alt=candidate.photo.name||'Deine Erinnerung';
  frame.style.setProperty('--br-welcome-ratio',String(result.ratio));name.textContent=candidate.record.label||candidate.record.name;name.setAttribute('aria-label','Album öffnen: '+name.textContent);frame.hidden=false;meta.hidden=false;window.BildraumFocus?.apply(img,candidate.photo.key,candidate.record.id);
  if(old)URL.revokeObjectURL(old);open.disabled=false;
 }
 async function select(random=false){
  if(!showing||!pool.length)return;
  if(random&&current&&!pool.some(x=>x.key!==current.key&&!albumExcluded(x.record.id))){navNotice('Kein weiteres Bild verfügbar.');return}
  controller?.abort();const ctrl=controller=new AbortController(),serial=++job,valid=()=>showing&&serial===job&&!ctrl.signal.aborted;
  shuffle.disabled=true;
  const options=pool.filter(x=>!albumExcluded(x.record.id)),remaining=options.slice();let candidate=null;
  try{
   while(remaining.length&&valid()){
    const item=pick(remaining,random?current?.key:null);if(!item)break;remaining.splice(remaining.indexOf(item),1);
    const result=await checkedImage(item.photo.thumb,valid);if(!result)continue;
    if(!valid()){URL.revokeObjectURL(result.url);return}
    candidate=item;display(result,item);break
   }
   if(!candidate){if(random&&valid())navNotice('Kein weiteres Bild verfügbar.');return}
   // Reuse the established screen-quality cache/Drive loader, without delaying the preview.
   const p=candidate.photo,r=candidate.record;
   let blob=p.file instanceof Blob?p.file:await window.BildraumMedia?.get?.(r.id,p);
   if(!(blob instanceof Blob)&&r.handle?.getFileHandle){try{if(!r.handle.queryPermission||await r.handle.queryPermission({mode:'read'})==='granted'){const f=await (await r.handle.getFileHandle(p.name)).getFile();if(fileKey(f)===p.key)blob=f}}catch{}}
   if(!(blob instanceof Blob)&&valid()&&r.driveId&&window.BildraumDrive?.canHomeScreen?.(r,p)){try{blob=await window.BildraumDrive.homeScreen(r,p,ctrl.signal)}catch{}}
   if(valid()&&blob instanceof Blob&&blob.size>p.thumb.size){
    if(blob.size>2*1024*1024){const resized=await window.BildraumMedia?.resize?.(blob,1440);if(resized instanceof Blob)blob=resized}
    const checked=await checkedImage(blob,valid);if(checked){if(valid())display(checked,candidate);else URL.revokeObjectURL(checked.url)}
   }
  }catch{}finally{if(serial===job)shuffle.disabled=false}
 }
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
