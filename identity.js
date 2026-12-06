'use strict';
(() => {
const dlg=$('identityDialog'),source=$('identitySource'),report=$('identityReport'),apply=$('identityApply'),backup=$('identityBackup'),scan=$('identityScan'),pick=$('identityPick');
const own=(o,k)=>Object.hasOwn(o||{},k);
const hashOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const keyParts=k=>{try{const a=JSON.parse(k);return Array.isArray(a)&&a.length===3&&typeof a[0]==='string'&&Number.isSafeInteger(a[1])&&a[1]>=0&&Number.isFinite(a[2])?a:null;}catch{return null;}};
const groupKey=(name,size)=>JSON.stringify([name,String(size)]);
const newKey=()=>JSON.stringify(['bildraum:'+crypto.randomUUID(),0,0]);
let selected=[],plan=null,run=0,timer=0,hashing=false,checked=new Set(),confirmedBackup=false,committing=false;
function status(s){report.textContent=s;}
function reset(){++run;plan=null;confirmedBackup=false;apply.hidden=backup.hidden=true;scan.disabled=pick.disabled=source.disabled=false;}
function cancel(){if(committing)return;reset();clearTimeout(timer);selected=[];checked.clear();if(dlg.open)dlg.close();}
function invalidate(){reset();status('Abgleich noch nicht vorbereitet.');}
async function digest(file){if(!file||file.size>64*1024*1024||!crypto.subtle)return '';try{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');}catch{return '';}}
function uniqueIndex(items,key){const m=new Map();for(const p of items){const k=key(p);if(!k)continue;const list=m.get(k)||[];list.push(p);m.set(k,list);}return m;}
function matchCandidates(local,remote){
 const byHash=uniqueIndex(remote,p=>hashOK(p.sha256)?p.sha256:''),byName=uniqueIndex(remote,p=>p.driveSize!==''&&p.driveSize!=null?groupKey(p.name,p.driveSize):'');
 const localHash=uniqueIndex(local,p=>hashOK(p.sha256)?p.sha256:''),localName=uniqueIndex(local,p=>groupKey(p.name,p.size));
 const matches=[],unresolved=[],used=new Set();
 for(const p of local){const exact=hashOK(p.sha256)?byHash.get(p.sha256)||[]:[];if(exact.length===1&&localHash.get(p.sha256)?.length===1&&!used.has(exact[0].key)){matches.push({local:p,remote:exact[0],verified:true});used.add(exact[0].key);}else unresolved.push(p);}
 const rest=[];for(const p of unresolved){const key=groupKey(p.name,p.size),c=byName.get(key)||[];if(c.length===1&&localName.get(key)?.length===1&&!used.has(c[0].key)&&!(hashOK(p.sha256)&&hashOK(c[0].sha256)&&p.sha256!==c[0].sha256)){matches.push({local:p,remote:c[0],verified:false});used.add(c[0].key);}else rest.push(p);}
 return {matches,rest};
}
function buildRecord(src,dst,matches,allRatings,keygen=newKey){
 const out=cleanTagRecord(src);out.identity||={aliases:Object.create(null),hashes:Object.create(null),fingerprints:Object.create(null)};out.identity.fingerprints||=Object.create(null);const tagMap=new Map();
 for(const t of dst.tags){let existing=out.tags.find(x=>x.name.toLocaleLowerCase('de')===t.name.toLocaleLowerCase('de'));if(!existing){existing={id:keygen(),name:t.name};out.tags.push(existing);}tagMap.set(t.id,existing.id);}
 for(const [k,ids] of Object.entries(dst.images)){const mapped=ids.map(t=>tagMap.get(t)).filter(Boolean);out.images[k]=[...new Set([...(out.images[k]||[]),...mapped])];}
 for(const [k,n] of Object.entries(dst.ratingStates))out.ratingStates[k]=n;
 const conflicts=[];for(const m of matches){const a=m.local.key,b=m.remote.key,k=out.identity.aliases[a]||out.identity.aliases[b]||keygen();out.identity.aliases[a]=k;out.identity.aliases[b]=k;
  const ids=[...(out.images[k]||[]),...(out.images[a]||[]),...(out.images[b]||[])];if(ids.length)out.images[k]=[...new Set(ids)];
  const av=own(src.ratingStates,a)?src.ratingStates[a]:allRatings[a],bv=own(dst.ratingStates,b)?dst.ratingStates[b]:allRatings[b];
  if(av!==undefined&&bv!==undefined&&av!==bv)conflicts.push({name:m.local.name,local:av,drive:bv});
  const val=bv!==undefined?bv:av;if(val!==undefined)out.ratingStates[k]=val;
  if(m.verified&&hashOK(m.local.sha256)){out.identity.hashes[m.local.sha256]=k;out.identity.fingerprints[a]=m.local.sha256;out.identity.fingerprints[b]=m.local.sha256;}
 }
 out.include=[];out.exclude=[];out.noTags=false;out.updatedAt=Math.max(Date.now(),src.updatedAt+1,dst.updatedAt+1);return {out,conflicts};
}
function available(){return recentFolders.filter(r=>!r.driveId&&r.id!==currentFolderId&&!folderTags[r.id]?.linkedTo&&!folderTags[r.id]?.identity&&(folderTags[r.id]||r.count>0));}
$('identityOpen').onclick=async()=>{await tagsReady;await recentReady;const target=recentFolders.find(r=>r.id===currentFolderId&&r.driveId);if(!target||atHome){navNotice('Öffne zuerst den Drive-Ordner, den du verknüpfen möchtest.');return;}if(folderTags[target.id]?.linkedTo||folderTags[target.id]?.identity){navNotice('Dieser Ordner ist bereits verknüpft.');return;}reset();selected=[];source.replaceChildren();for(const r of available()){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;source.append(o);} $('identityTarget').textContent='Ziel: '+target.name+' · Google Drive';status(source.options.length?'Wähle den bisherigen Ordner.':'Keine unverknüpften lokalen Ordner mit Tags gefunden.');scan.disabled=!source.options.length;dlg.showModal();};
$('identityClose').onclick=cancel;dlg.addEventListener('cancel',e=>{e.preventDefault();cancel();});source.onchange=()=>{selected=[];invalidate();};pick.onclick=()=>{$('identityFiles').value='';$('identityFiles').click();};
$('identityFiles').onchange=()=>{selected=[...$('identityFiles').files].filter(f=>!f.webkitRelativePath||f.webkitRelativePath.split('/').length===2);invalidate();status(selected.length+' lokale Dateien ausgewählt.');};
scan.onclick=async()=>{reset();const sid=source.value,tid=currentFolderId,s=folderTags[sid]||cleanTagRecord(null),t=folderTags[tid]||cleanTagRecord(null),epoch=selectionEpoch,job=++run;if(!s||!tid||!allPhotos.length||syncing||processing||loading||!allPhotos.every(p=>p.driveId&&p.driveSize!==undefined)){status('Bitte zuerst Drive aktualisieren und den Ordner vollständig abgleichen.');return;}
 scan.disabled=pick.disabled=source.disabled=true;const alive=()=>job===run&&epoch===selectionEpoch&&dlg.open;try{const cache=await readCache(sid);if(!alive())return;
 const keys=new Set([...Object.keys(s.images),...Object.keys(s.ratingStates),...cache.map(p=>p.key),...selected.filter(isImage).map(fileKey)]);const loc=[];const exactFiles=new Map([...cache.filter(p=>p.file instanceof Blob).map(p=>[p.key,p.file]),...selected.map(f=>[fileKey(f),f])]);let n=0;
 for(const key of keys){const a=keyParts(key);if(!a||key.startsWith('[\"drive:')||key.startsWith('[\"bildraum:'))continue;const p={key,name:a[0],size:a[1],sha256:''};const f=exactFiles.get(key);if(f){status('Prüfe lokale Originale … '+(++n));p.sha256=await digest(f);if(!alive())return;}loc.push(p);}
 const result=matchCandidates(loc,allPhotos);const relevant=m=>!!(s.images[m.local.key]?.length||own(s.ratingStates,m.local.key)||ratings[m.local.key]);const verified=result.matches.filter(m=>m.verified),suggested=result.matches.filter(m=>!m.verified),unmatched=result.rest.filter(p=>s.images[p.key]?.length||own(s.ratingStates,p.key)||ratings[p.key]);plan={sid,tid,epoch,srcStamp:s.updatedAt,dstStamp:t.updatedAt,verified,suggested,unmatched,versions:new Map(allPhotos.map(p=>[p.key,p.driveVersion]))};status(verified.length+' per SHA-256 verifiziert\n'+suggested.length+' Vorschläge nach Name und Größe (nicht verifiziert)\n'+unmatched.length+' bewertete/getaggte Bilder ohne eindeutigen Treffer\n\n'+suggested.map(m=>m.local.name).join('\n'));backup.hidden=false;apply.hidden=false;apply.disabled=true;
 }catch(e){if(alive())status('Abgleich fehlgeschlagen: '+e.message);}finally{if(alive())scan.disabled=pick.disabled=source.disabled=false;}};
backup.onclick=()=>{if(!plan)return;$('exportRatings').click();confirmedBackup=true;apply.disabled=false;status(report.textContent+'\n\nBitte prüfe, ob die JSON-Sicherung gespeichert wurde.');};
apply.onclick=()=>{const p=plan;if(committing||!p||!confirmedBackup||p.epoch!==selectionEpoch||currentFolderId!==p.tid||syncing||processing)return;const s=folderTags[p.sid]||cleanTagRecord(null),t=folderTags[p.tid]||cleanTagRecord(null);if(!s||s.updatedAt!==p.srcStamp||t.updatedAt!==p.dstStamp||s.identity||t.linkedTo){status('Daten wurden geändert. Bitte Abgleich neu starten.');return;}if(!confirm('Ist die JSON-Sicherung gespeichert? Die Ordner werden dauerhaft verknüpft. Bestehende Tags werden vereinigt. Bei unterschiedlichen Sternen bleibt die Drive-Bewertung maßgeblich.'))return;let matches=p.verified.slice();if(p.suggested.length&&confirm(p.suggested.length+' nicht per Prüfsumme verifizierte, eindeutige Name-/Größen-Treffer übernehmen? Nur bestätigen, wenn dies wirklich derselbe synchronisierte Ordner ist.'))matches.push(...p.suggested);
 if(!matches.length){status('Keine Zuordnung übernommen.');return;}if(allPhotos.length!==p.versions.size||allPhotos.some(x=>p.versions.get(x.key)!==x.driveVersion)){status('Drive-Ordner wurde geändert. Bitte neu abgleichen.');return;}
 const result=buildRecord(s,t,matches,ratings);const nextTarget=cleanTagRecord(t);nextTarget.linkedTo=p.sid;nextTarget.updatedAt=result.out.updatedAt;
 const next={...folderTags,[p.sid]:result.out,[p.tid]:nextTarget};const done=async()=>{if(storageType==='local'){localStorage.setItem(tagStorageKey,JSON.stringify(next));}else if(storageType==='idb'){await tagQueue;await idbRequest('readwrite',st=>st.put(next,tagStorageKey));}else throw Error('Kein dauerhafter Speicher');folderTags[p.sid]=result.out;folderTags[p.tid]=nextTarget;applyFilter(false);renderTagSettings();reset();status(matches.length+' Bilder verknüpft. '+result.conflicts.length+' Bewertungskonflikte (Drive-Wert übernommen). Alte Schlüssel bleiben erhalten.');};committing=true;apply.disabled=scan.disabled=pick.disabled=source.disabled=$('identityClose').disabled=true;void done().catch(e=>{status('Verknüpfung nicht gespeichert: '+e.message);apply.disabled=scan.disabled=pick.disabled=source.disabled=false;}).finally(()=>{committing=false;$('identityClose').disabled=false;});};
// Hashes are scoped to a logical folder; do not merge identical copies within one source.
function reconcileKnown(record,items,allRatings,keygen=newKey){
 const i=record.identity;i.fingerprints||=Object.create(null);let changed=false;
 const byHash=uniqueIndex(items,p=>hashOK(p.hash)?p.hash:'');
 for(const [h,group] of byHash){
  if(group.length!==1)continue;
  const p=group[0],existing=i.aliases[p.key],known=i.hashes[h];
  if(existing){if(!known&&p.key.startsWith('["drive:')&&Object.values(i.hashes).includes(existing)){i.hashes[h]=existing;changed=true;}continue;}
  const k=known||keygen();
  if(items.some(q=>q.key!==p.key&&i.aliases[q.key]===k))continue;
  i.aliases[p.key]=k;i.hashes[h]=k;changed=true;
  const oldTags=record.images[p.key]||[],prior=record.images[k]||[];
  if(oldTags.length)record.images[k]=[...new Set([...prior,...oldTags])];
  if(!own(record.ratingStates,k)){const val=own(record.ratingStates,p.key)?record.ratingStates[p.key]:allRatings[p.key];if(val!==undefined)record.ratingStates[k]=val;}
 }
 return changed;
}
async function reconcile(){if(hashing||committing||dlg.open||atHome||active||loading||syncing||processing||document.hidden||!currentFolderId)return;const r=tagRecord();if(!r?.identity)return;const epoch=selectionEpoch;hashing=true;let pending=false;try{
 const i=r.identity;i.fingerprints||=Object.create(null);let changed=false,work=0;const items=[];
 // Local source keys encode size and modification time. A changed file is rehashed.
 for(const p of allPhotos){
  if(epoch!==selectionEpoch||document.hidden||active||dlg.open){pending=true;break;}
  let h=hashOK(p.sha256)?p.sha256:i.fingerprints[p.key];
  if(!hashOK(h)&&p.file instanceof Blob&&!checked.has(p.key)){if(work>=8){pending=true;continue;}work++;h=await digest(p.file);if(epoch!==selectionEpoch||tagRecord()!==r)return;if(!hashOK(h))checked.add(p.key);}
  if(hashOK(h)){if(i.fingerprints[p.key]!==h){i.fingerprints[p.key]=h;changed=true;}items.push({key:p.key,hash:h});}else if(p.file instanceof Blob&&!checked.has(p.key))pending=true;
 }
 // Only assign after the currently readable batch is fully fingerprinted, avoiding duplicate ambiguity.
 if(!pending&&epoch===selectionEpoch&&tagRecord()===r&&reconcileKnown(r,items,ratings))changed=true;
 if(changed&&epoch===selectionEpoch&&tagRecord()===r){saveTags(false);if(!active&&!pending)applyFilter(false);}
 }finally{hashing=false;if(pending&&!active&&!atHome&&!document.hidden)timer=setTimeout(()=>void reconcile().catch(()=>{}),1200);}}
function schedule(){clearTimeout(timer);if(!atHome&&!active&&!loading&&!processing&&!syncing&&tagRecord()?.identity)timer=setTimeout(()=>void reconcile().catch(()=>{}),750);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
setInterval(()=>{if(!hashing&&!atHome&&!active&&!document.hidden&&tagRecord()?.identity)schedule();},10000);
window.BildraumIdentity={schedule,cancel};
})();
