'use strict';
(() => {
const dlg=$('identityDialog'),source=$('identitySource'),report=$('identityReport'),apply=$('identityApply'),backup=$('identityBackup'),scan=$('identityScan'),pick=$('identityPick');
const own=(o,k)=>Object.hasOwn(o||{},k), hashOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const keyParts=k=>{try{const a=JSON.parse(k);return Array.isArray(a)&&a.length===3&&typeof a[0]==='string'&&Number.isSafeInteger(a[1])&&a[1]>=0&&Number.isFinite(a[2])?a:null;}catch{return null;}};
const groupKey=(name,size)=>JSON.stringify([name,String(size)]);
const newKey=()=>JSON.stringify(['bildraum:'+crypto.randomUUID(),0,0]);
let selected=[],plan=null,run=0,confirmedBackup=false,committing=false;
function status(s){report.textContent=s;}
function reset(){++run;plan=null;confirmedBackup=false;apply.hidden=backup.hidden=true;scan.disabled=pick.disabled=source.disabled=false;}
function cancel(){if(committing)return;reset();selected=[];if(dlg.open)dlg.close();}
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
 const out=cleanTagRecord(src);out.identity={aliases:Object.create(null),hashes:Object.create(null)};const tagMap=new Map();
 for(const t of dst.tags){let existing=out.tags.find(x=>x.name.toLocaleLowerCase('de')===t.name.toLocaleLowerCase('de'));if(!existing){existing={id:keygen(),name:t.name};out.tags.push(existing);}tagMap.set(t.id,existing.id);}
 for(const [k,ids] of Object.entries(dst.images)){const mapped=ids.map(t=>tagMap.get(t)).filter(Boolean);out.images[k]=[...new Set([...(out.images[k]||[]),...mapped])];}
 for(const [k,n] of Object.entries(dst.ratingStates))out.ratingStates[k]=n;
 const conflicts=[];for(const m of matches){const a=m.local.key,b=m.remote.key,k=keygen();out.identity.aliases[a]=k;out.identity.aliases[b]=k;
  const ids=[...(out.images[a]||[]),...(out.images[b]||[])];if(ids.length)out.images[k]=[...new Set(ids)];
  const av=own(src.ratingStates,a)?src.ratingStates[a]:allRatings[a],bv=own(dst.ratingStates,b)?dst.ratingStates[b]:allRatings[b];
  if(av!==undefined&&bv!==undefined&&av!==bv)conflicts.push({name:m.local.name,local:av,drive:bv});
  const val=m.ratingChoice==='local'?av:bv!==undefined?bv:av;if(val!==undefined)out.ratingStates[k]=val;
  if(m.verified&&hashOK(m.local.sha256))out.identity.hashes[m.local.sha256]=k;
 }
 out.include=[];out.exclude=[];out.noTags=false;out.updatedAt=Math.max(Date.now(),src.updatedAt+1,dst.updatedAt+1);return {out,conflicts};
}
function available(){return recentFolders.filter(r=>!r.driveId&&r.id!==currentFolderId&&!folderTags[r.id]?.linkedTo&&!folderTags[r.id]?.identity&&folderTags[r.id]);}
$('identityOpen').onclick=async()=>{await tagsReady;await recentReady;const target=recentFolders.find(r=>r.id===currentFolderId&&r.driveId);if(!target||atHome){navNotice('Öffne zuerst den Drive-Ordner, den du verknüpfen möchtest.');return;}if(folderTags[target.id]?.linkedTo||folderTags[target.id]?.identity){navNotice('Dieser Ordner ist bereits verknüpft.');return;}reset();selected=[];source.replaceChildren();for(const r of available()){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;source.append(o);} $('identityTarget').textContent='Ziel: '+target.name+' · Google Drive';status(source.options.length?'Wähle den bisherigen Ordner.':'Keine unverknüpften lokalen Ordner mit Tags gefunden.');scan.disabled=!source.options.length;dlg.showModal();};
$('identityClose').onclick=cancel;dlg.addEventListener('cancel',e=>{e.preventDefault();cancel();});source.onchange=()=>{selected=[];reset();status('Abgleich noch nicht vorbereitet.');};pick.onclick=()=>{$('identityFiles').value='';$('identityFiles').click();};
$('identityFiles').onchange=()=>{selected=[...$('identityFiles').files].filter(f=>!f.webkitRelativePath||f.webkitRelativePath.split('/').length===2);reset();status(selected.length+' lokale Dateien ausgewählt.');};
scan.onclick=async()=>{reset();const sid=source.value,tid=currentFolderId,s=folderTags[sid],t=folderTags[tid]||cleanTagRecord(null),epoch=selectionEpoch,job=++run;if(!s||!tid||!allPhotos.length||syncing||processing||loading||!allPhotos.every(p=>p.driveId&&p.driveSize!==undefined)){status('Bitte zuerst Drive aktualisieren und den Ordner vollständig abgleichen.');return;}
 scan.disabled=pick.disabled=source.disabled=true;const alive=()=>job===run&&epoch===selectionEpoch&&dlg.open;try{const cache=await readCache(sid);if(!alive())return;
 const keys=new Set([...Object.keys(s.images),...Object.keys(s.ratingStates),...cache.map(p=>p.key),...selected.map(fileKey).filter(k=>own(ratings,k))]);const loc=[];const exactFiles=new Map([...cache.filter(p=>p.file instanceof Blob).map(p=>[p.key,p.file]),...selected.map(f=>[fileKey(f),f])]);let n=0;
 for(const key of keys){const a=keyParts(key);if(!a||key.startsWith('["drive:')||key.startsWith('["bildraum:'))continue;const p={key,name:a[0],size:a[1],sha256:''};const f=exactFiles.get(key);if(f&&(s.images[key]?.length||own(s.ratingStates,key)||ratings[key])){status('Prüfe lokale Originale … '+(++n));p.sha256=await digest(f);if(!alive())return;}loc.push(p);}
 const result=matchCandidates(loc,allPhotos);const relevant=m=>!!(s.images[m.local.key]?.length||own(s.ratingStates,m.local.key)||ratings[m.local.key]);const verified=result.matches.filter(m=>m.verified&&relevant(m)),suggested=result.matches.filter(m=>!m.verified&&relevant(m)),unmatched=result.rest.filter(p=>s.images[p.key]?.length||own(s.ratingStates,p.key)||ratings[p.key]);plan={sid,tid,epoch,srcStamp:s.updatedAt,dstStamp:t.updatedAt,verified,suggested,unmatched,versions:new Map(allPhotos.map(p=>[p.key,p.driveVersion]))};status(verified.length+' per SHA-256 verifiziert\n'+suggested.length+' Vorschläge nach Name und Größe (nicht verifiziert)\n'+unmatched.length+' bewertete/getaggte Bilder ohne eindeutigen Treffer\n\n'+unmatched.slice(0,20).map(p=>p.name).join('\n'));backup.hidden=false;apply.hidden=false;apply.disabled=true;
 }catch(e){if(alive())status('Abgleich fehlgeschlagen: '+e.message);}finally{if(alive())scan.disabled=pick.disabled=source.disabled=false;}};
backup.onclick=()=>{if(!plan)return;$('exportRatings').click();confirmedBackup=true;apply.disabled=false;status(report.textContent+'\n\nBitte prüfe, ob die JSON-Sicherung gespeichert wurde.');};
apply.onclick=async()=>{const p=plan;if(committing||!p||!confirmedBackup||p.epoch!==selectionEpoch||currentFolderId!==p.tid||syncing||processing)return;const s=folderTags[p.sid],t=folderTags[p.tid]||cleanTagRecord(null);if(!s||s.updatedAt!==p.srcStamp||t.updatedAt!==p.dstStamp||s.identity||t.linkedTo||t.identity){status('Daten wurden geändert. Bitte Abgleich neu starten.');return;}if(!confirm('Ist die JSON-Sicherung gespeichert? Die Ordner werden verknüpft. Bestehende Tags werden vereinigt.'))return;let matches=p.verified.slice();for(const m of p.suggested){if(confirm('Nicht per Prüfsumme verifiziert:\n'+m.local.name+' → '+m.remote.name+'\nGleiche Dateigröße. Ist dies dasselbe Bild?'))matches.push(m);}
 if(!matches.length){status('Keine Zuordnung übernommen.');return;}if(allPhotos.length!==p.versions.size||allPhotos.some(x=>p.versions.get(x.key)!==x.driveVersion)){status('Drive-Ordner wurde geändert. Bitte neu abgleichen.');return;}
 for(const m of matches){const a=own(s.ratingStates,m.local.key)?s.ratingStates[m.local.key]:ratings[m.local.key],b=own(t.ratingStates,m.remote.key)?t.ratingStates[m.remote.key]:ratings[m.remote.key];if(a!==undefined&&b!==undefined&&a!==b)m.ratingChoice=confirm(m.local.name+': Lokal '+a+' Sterne, Drive '+b+' Sterne.\nOK = Lokal behalten, Abbrechen = Drive behalten')?'local':'drive';}
 const result=buildRecord(s,t,matches,ratings);const nextTarget=cleanTagRecord(t);nextTarget.linkedTo=p.sid;nextTarget.updatedAt=result.out.updatedAt;
 const next={...folderTags,[p.sid]:result.out,[p.tid]:nextTarget};committing=true;apply.disabled=scan.disabled=pick.disabled=source.disabled=true;
 try{if(storageType==='local'){localStorage.setItem(tagStorageKey,JSON.stringify(next));}else if(storageType==='idb'){await tagQueue;await idbRequest('readwrite',st=>st.put(next,tagStorageKey));}else throw Error('Kein dauerhafter Speicher');folderTags[p.sid]=result.out;folderTags[p.tid]=nextTarget;applyFilter(false);renderTagSettings();reset();status(matches.length+' Bilder verknüpft. '+result.conflicts.length+' Bewertungskonflikte entschieden. Alte Schlüssel bleiben erhalten. Bitte neue JSON-Sicherung erstellen.');}catch(e){status('Verknüpfung nicht gespeichert: '+e.message);apply.disabled=scan.disabled=pick.disabled=source.disabled=false;}finally{committing=false;}
};
let reconcileTimer=0,reconciling=false;const examined=new Map();
async function reconcile(){if(reconciling||committing||dlg.open||atHome||active||loading||processing||syncing||document.hidden)return;const r=tagRecord();if(!r?.identity||!Object.keys(r.identity.hashes).length)return;const epoch=selectionEpoch;reconciling=true;let changed=false;try{for(const p of allPhotos){if(epoch!==selectionEpoch||tagRecord()!==r||active||document.hidden||dlg.open)break;if(r.identity.aliases[p.key])continue;let h=p.sha256;const ck=JSON.stringify([currentFolderId,p.key,p.driveVersion||'']);if(!hashOK(h)&&p.file instanceof Blob&&!examined.has(ck)){h=await digest(p.file);if(hashOK(h))examined.set(ck,h);}else if(!hashOK(h))h=examined.get(ck);if(epoch!==selectionEpoch||tagRecord()!==r)break;const k=hashOK(h)?r.identity.hashes[h]:null;if(k&&!allPhotos.some(q=>q!==p&&r.identity.aliases[q.key]===k)){r.identity.aliases[p.key]=k;changed=true;}}if(changed&&epoch===selectionEpoch&&tagRecord()===r){saveTags(false);applyFilter(false);}}finally{reconciling=false;}}
function schedule(){clearTimeout(reconcileTimer);if(!atHome&&!active&&!loading&&!processing&&!syncing)setTimeoutReconcile();}
function setTimeoutReconcile(){reconcileTimer=setTimeout(()=>void reconcile().catch(()=>{}),750);}
window.BildraumIdentity={cancel,schedule};
})();
