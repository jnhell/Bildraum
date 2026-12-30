'use strict';
(() => {
const marker='bildraum-metadata-v1', groupMarker='bildraum-metadata-groups-v2', checkpointMarker='bildraum-metadata-checkpoint-v2';
const timelineMarker='bildraum-metadata-timeline-v1', limit=12*1024*1024, wait=1800;
const timelineFields={
 timeNote:{field:'timeNotes',clean:value=>BildraumTimeline.cleanNotes(value)},
 timeRange:{field:'timeCollections',clean:normalizeTimeCollections},
 timeDeletion:{field:'deletedTimeEvents',clean:value=>BildraumTimeline.cleanDeletedEvents(value)}
};
let timer=0,running=false,again=false,retries=0,retryTimer=0,message='Tags, Bewertungen und Ereignisse werden lokal gespeichert.', lastOwner='', lastError='';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const map=()=>Object.create(null);
const key=(...parts)=>JSON.stringify(parts);
const device=(()=>{try{let d=localStorage.getItem('bildraum.sync.device.v1');if(!d){d=crypto.randomUUID();localStorage.setItem('bildraum.sync.device.v1',d);}return d;}catch{return crypto.randomUUID();}})();
const dbReady=new Promise((resolve,reject)=>{const r=indexedDB.open('bildraum-sync-v1',1),timer=setTimeout(()=>reject(Error('Lokaler Synchronisationsspeicher antwortet nicht.')),15000);r.onupgradeneeded=()=>r.result.createObjectStore('accounts');r.onsuccess=()=>{clearTimeout(timer);resolve(r.result);};r.onerror=r.onblocked=()=>{clearTimeout(timer);reject(Error('Lokaler Synchronisationsspeicher nicht verfügbar'));};});dbReady.catch(()=>{});
async function store(owner,value){const db=await dbReady;return new Promise((resolve,reject)=>{const tx=db.transaction('accounts',value===undefined?'readonly':'readwrite'),s=tx.objectStore('accounts'),r=value===undefined?s.get(owner):s.put(value,owner);tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Synchronisationsspeicher nicht verfügbar'));});}
function status(){if(Metadata.problem())return Metadata.problem();if(Metadata.busy())return 'Wird lokal gespeichert …';const session=window.BildraumDrive?.syncSession();if(!navigator.onLine)return 'Offline · Änderungen bleiben lokal gespeichert.';if(!session)return lastOwner?'Lokal gespeichert · bei Verbindung wird synchronisiert.':'Tags, Bewertungen und Ereignisse werden lokal gespeichert.';if(!session.canAppData)return 'Automatische Sicherung erlauben · bisher lokal gespeichert.';return message;}
function render(){const el=$('syncNavStatus'),text=status(),session=window.BildraumDrive?.syncSession();$('accountStorageNote').textContent=text;const manual=$('syncNow');if(manual){manual.disabled=running||!session?.canAppData||!navigator.onLine;manual.textContent=running?'Wird synchronisiert …':'Jetzt synchronisieren';}const detail=$('syncDetail');if(detail){detail.textContent=lastError;detail.hidden=!lastError;}if(el){const known=!!session||recentFolders.some(r=>r.driveId);el.hidden=!known;el.textContent=Metadata.problem()?'Speichern prüfen':Metadata.busy()?'Speichere …':!navigator.onLine?'Offline · lokal gespeichert':running?'Synchronisiere …':text.startsWith('Alles synchronisiert')?'Synchronisiert':!session?'Lokal · Drive getrennt':!session.canAppData?'Lokal gespeichert':text.includes('ausstehend')?'Abgleich ausstehend':'Lokal gespeichert';el.title=text;}}
function say(s){message=s;render();}
function snapshot(owner){
 const out=map(),prefix='drive:'+owner+':',ids=new Set(recentFolders.filter(r=>r.driveAccount===owner&&r.id===prefix+r.driveId).map(r=>r.id));
 for(const source of [folderTags,library.albums])for(const id of Object.keys(source))if(id.startsWith(prefix))ids.add(id);
 for(const id of ids){
  const rec=recentFolders.find(r=>r.id===id),r=folderTags[metadataFolder(id)];
  if(rec){out[key('folder',id)]={name:rec.name,driveId:rec.driveId};if(rec.prefs){const {sort,randomSeed,filter,threshold,orientation,dates,single,gap}=rec.prefs;out[key('prefs',id)]={sort,randomSeed,filter,threshold,orientation,dates,single,gap};}}
  const album=library.albums[id];
  for(const [kind,{field,clean}] of Object.entries(timelineFields)){
   for(const event of clean(album?.[field]))out[key(kind,id,event.id)]=event;
  }
  if(!r)continue;
  for(const t of r.tags)out[key('tag',id,t.id)]=t.name;
  for(const [order,g] of (r.tagGroups||[]).entries())out[key('group',id,g.id)]={name:g.name,order};
  for(const [t,g] of Object.entries(r.tagGroupOf||{}))out[key('groupOf',id,t)]=g;
  for(const [k,ts] of Object.entries(r.images))for(const t of ts)out[key('assign',id,k,t)]=true;
  for(const [k,n] of Object.entries(r.ratingStates))out[key('rating',id,k)]=n;
  if(r.identity){for(const [k,v] of Object.entries(r.identity.aliases||{}))out[key('alias',id,k)]=v;for(const [k,v] of Object.entries(r.identity.hashes||{}))out[key('hash',id,k)]=v;}
 }
 for(const [k,n] of Object.entries(ratings)){try{if(JSON.parse(k)[0].startsWith(prefix))out[key('direct',k)]=n;}catch{}}
 return out;
}
function validEntry(k,v,owner){
 let p;try{p=JSON.parse(k);}catch{return false;}if(!Array.isArray(p)||typeof p[0]!=='string'||p.some(x=>typeof x!=='string'||x.length>4096))return false;
 const prefix='drive:'+owner+':',kind=p[0],id=p[1],n=p.length;
 if(kind==='direct'){if(n!==2||!validRatingKey(id)||!JSON.parse(id)[0].startsWith(prefix))return false;return v===null||Number.isInteger(v)&&v>=1&&v<=5;}
 if(typeof id!=='string'||!id.startsWith(prefix)||!/^[A-Za-z0-9_-]{1,200}$/.test(id.slice(prefix.length)))return false;
 const timeline=own(timelineFields,kind)?timelineFields[kind]:null;
 if(timeline)return n===3&&(v===null||timeline.clean([v])[0]?.id===p[2]);
 if(kind==='folder')return n===2&&(v===null||v&&typeof v.name==='string'&&v.name.length<=1024&&v.driveId===id.slice(prefix.length));
 if(kind==='prefs')return n===2&&(v===null||v&&typeof v==='object'&&!Array.isArray(v));
 if(kind==='tag')return n===3&&(v===null||typeof v==='string'&&!!normalTag(v));
 if(kind==='group')return n===3&&(v===null||v&&typeof v.name==='string'&&!!normalTag(v.name)&&Number.isSafeInteger(v.order)&&v.order>=0);
 if(kind==='groupOf')return n===3&&(v===null||typeof v==='string'&&v.length>0&&v.length<=4096);
 if(kind==='assign')return n===4&&validRatingKey(p[2])&&(v===null||v===true);
 if(kind==='rating')return n===3&&validRatingKey(p[2])&&(v===null||Number.isInteger(v)&&v>=0&&v<=5);
 if(kind==='alias')return n===3&&validRatingKey(p[2])&&(v===null||validRatingKey(v)&&v.startsWith('["bildraum:'));
 if(kind==='hash')return n===3&&/^[a-f0-9]{64}$/.test(p[2])&&(v===null||validRatingKey(v)&&v.startsWith('["bildraum:'));
 return false;
}
function newer(a,b){return !b||a.t>b.t||a.t===b.t&&a.id>b.id;}
function merge(target,entries,owner){for(const [k,e] of Object.entries(entries||{})){if(!e||!Number.isSafeInteger(e.t)||e.t<0||typeof e.id!=='string'||e.id.length>200||!validEntry(k,e.v,owner))throw Error('Ungültige Synchronisationsdaten');if(newer(e,target[k]))target[k]=e;}return target;}
// The shared Drive registers are authoritative for shared albums. Keep existing
// personal registers and checkpoints as a recovery copy, but do not replay or
// emit deltas/tombstones for those albums (including legacy direct star keys).
function personalRegisterFilter(inventory,...sources){
 const folders=inventory?.folders||new Set(),photos=new Set(inventory?.photos||[]);
 for(const source of sources)for(const [k,value] of Object.entries(source||{})){
  let parts;try{parts=JSON.parse(k)}catch{continue}
  const [kind,folder,photo]=parts;
  if(folders.has(folder)&&['rating','assign','alias'].includes(kind)&&typeof photo==='string'){
   photos.add(photo);if(kind==='alias'){const v=typeof value==='string'?value:value?.v;if(typeof v==='string')photos.add(v)}
  }
 }
 return source=>Object.fromEntries(Object.entries(source||{}).filter(([k])=>{
  const [kind,id]=JSON.parse(k);
  return kind==='direct'?!photos.has(id):!folders.has(id);
 }));
}
function changes(before,after,stamp,id){const out=map();for(const k of new Set([...Object.keys(before||{}),...Object.keys(after)])){if(!own(after,k)){if(own(before||{},k))out[k]={v:null,t:stamp,id};}else if(!own(before||{},k)||!equal(before[k],after[k]))out[k]={v:after[k],t:stamp,id};}return out;}
// Persist duplicate-tag reconciliation in the existing v1 register format.
// The newest assignment or removal wins, including removals on the canonical ID.
function normalizeDuplicates(owner,registers,stamp,eventId){
 const byName=new Map(),remaps=new Map(),out=map(),prefix='drive:'+owner+':';
 for(const [k,e] of Object.entries(registers)){const [kind,folder,id]=JSON.parse(k);if(kind!=='tag'||!folder.startsWith(prefix)||e.v===null)continue;const norm=key(folder,normalTag(e.v).toLocaleLowerCase('de'));if(!byName.has(norm))byName.set(norm,[]);byName.get(norm).push(id);}
 for(const [k,ids] of byName){if(ids.length<2)continue;const [folder]=JSON.parse(k);ids.sort((a,b)=>a<b?-1:a>b?1:0);const canonical=ids[0];for(const id of ids){remaps.set(key(folder,id),canonical);if(id!==canonical)out[key('tag',folder,id)]={v:null,t:stamp,id:eventId};}}
 if(!remaps.size)return out;
 const best=new Map(),bestGroup=new Map();
 for(const [k,e] of Object.entries(registers)){const [kind,folder,tag]=JSON.parse(k);if(kind!=='groupOf')continue;const canonical=remaps.get(key(folder,tag));if(!canonical)continue;const target=key('groupOf',folder,canonical);if(newer(e,bestGroup.get(target)))bestGroup.set(target,e);if(tag!==canonical&&e.v!==null)out[k]={v:null,t:stamp,id:eventId};}
 for(const [k,e] of bestGroup){if((registers[k]?.v??null)!==e.v)out[k]={v:e.v,t:stamp,id:eventId};}
 for(const [k,e] of Object.entries(registers)){const [kind,folder,photo,tag]=JSON.parse(k);if(kind!=='assign')continue;const canonical=remaps.get(key(folder,tag));if(!canonical)continue;const target=key('assign',folder,photo,canonical);if(newer(e,best.get(target)))best.set(target,e);if(tag!==canonical&&e.v!==null)out[k]={v:null,t:stamp,id:eventId};}
 for(const [k,e] of best){const current=registers[k];if((current?.v??null)!==e.v)out[k]={v:e.v,t:stamp,id:eventId};}
 return out;
}
function applyTimeline(folder,rows){
 const album=library.albums[folder]||{};
 const updates={};
 for(const [kind,{field,clean}] of Object.entries(timelineFields)){
  const changes=rows.filter(row=>row[0]===kind);
  if(!changes.length)continue;
  const previous=album[field]||[];
  const items=new Map(previous.map(item=>[item.id,item]));
  for(const [,id,,value] of changes){
   if(value===null)items.delete(id);
   else items.set(id,value);
  }
  const next=clean([...items.values()].sort((a,b)=>a.id.localeCompare(b.id)));
  if(!equal(previous,next))updates[field]=next;
 }
 if(!Object.keys(updates).length)return false;
 library.albums[folder]={...album,...updates};
 return true;
}
function apply(owner,registers){
 const byFolder=new Map(),direct=map();
 let timelineChanged=false;
 for(const [k,e] of Object.entries(registers)){const [kind,id,a,b]=JSON.parse(k),v=e.v;if(kind==='direct'){direct[id]=v;continue;}if(!byFolder.has(id))byFolder.set(id,[]);byFolder.get(id).push([kind,a,b,v]);}
 for(const [k,v] of Object.entries(direct)){if(v===null)delete ratings[k];else ratings[k]=v;}
 for(const [id,rows] of byFolder){
  if(applyTimeline(id,rows)){
   timelineChanged=true;
   if(id===currentFolderId)albumCardsSignature='';
  }
  const old=folderTags[metadataFolder(id)],r=cleanTagRecord(old),tagMap=new Map(r.tags.map(t=>[t.id,t.name])),groupMap=new Map(r.tagGroups.map((g,order)=>[g.id,{name:g.name,order}])),groupOf={...r.tagGroupOf},assign=map();
  for(const [k,ts] of Object.entries(r.images))assign[k]=new Set(ts);
  let rec=recentFolders.find(x=>x.id===id),folderChange=rows.find(x=>x[0]==='folder');
  if(folderChange){const v=folderChange[3];if(v===null){if(id!==currentFolderId)recentFolders=recentFolders.filter(x=>x.id!==id);}else if(!rec){rec={id,name:v.name,driveId:v.driveId,driveAccount:owner,handle:null,prefs:null,count:null};recentFolders.push(rec);globalThis.BildraumExplorer?.adoptCloudFavorites([rec]);}else rec.name=v.name;}
  for(const [kind,a,b,v] of rows){
   if(kind==='prefs'&&rec&&v){const p={};if(['newest','oldest','nameAsc','nameDesc','random'].includes(v.sort))p.sort=v.sort;if(Number.isInteger(v.randomSeed))p.randomSeed=v.randomSeed;if(['all','eq','min','max'].includes(v.filter))p.filter=v.filter;if(/^[0-5]$/.test(String(v.threshold)))p.threshold=String(v.threshold);if(['all','portrait','landscape'].includes(v.orientation))p.orientation=v.orientation;if(typeof v.dates==='boolean')p.dates=v.dates;if(typeof v.single==='boolean')p.single=v.single;if(Number.isFinite(v.gap))p.gap=Math.max(0,Math.min(48,v.gap));rec.prefs={...rec.prefs,...p};}
   if(kind==='tag'){if(v===null)tagMap.delete(a);else tagMap.set(a,v);}
   if(kind==='group'){if(v===null)groupMap.delete(a);else groupMap.set(a,v);}
   if(kind==='groupOf'){if(v===null)delete groupOf[a];else groupOf[a]=v;}
   if(kind==='assign'){if(!assign[a])assign[a]=new Set();if(v===null)assign[a].delete(b);else assign[a].add(b);}
   if(kind==='rating'){const ownReg=registers[key('rating',id,a)],directReg=registers[key('direct',a)];const value=directReg&&newer(directReg,ownReg)?directReg.v:v;if(value===null){delete r.ratingStates[a];delete ratings[a];}else{r.ratingStates[a]=value;if(value)ratings[a]=value;else delete ratings[a];}}
   if(kind==='alias'||kind==='hash'){r.identity ||= {aliases:map(),hashes:map()};const target=kind==='alias'?r.identity.aliases:r.identity.hashes;if(v===null)delete target[a];else target[a]=v;}
  }
  // Coalesce independently created tags of the same name without losing their assignments.
  const names=new Map(),remap=new Map();r.tags=[];
  for(const [id,name] of [...tagMap].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)){const norm=normalTag(name).toLocaleLowerCase('de');if(names.has(norm))remap.set(id,names.get(norm));else{names.set(norm,id);r.tags.push({id,name:normalTag(name)});}}
  const valid=new Set(r.tags.map(t=>t.id));
  const groupNames=new Map(),groupRemap=new Map();r.tagGroups=[];for(const [gid,g] of [...groupMap].sort((a,b)=>a[1].order-b[1].order||(a[0]<b[0]?-1:1))){const name=normalTag(g.name),norm=name.toLocaleLowerCase('de');if(groupNames.has(norm)){groupRemap.set(gid,groupNames.get(norm));continue;}groupNames.set(norm,gid);r.tagGroups.push({id:gid,name});}r.tagGroupOf=map();for(const [tid,gid] of Object.entries(groupOf)){const dest=remap.get(tid)||tid;if(valid.has(dest)&&groupMap.has(gid)&&(!r.tagGroupOf[dest]||dest===tid))r.tagGroupOf[dest]=groupRemap.get(gid)||gid;}
  // Keep the device's tag grouping when an equivalent ID is retired by reconciliation.
  for(const t of old?.tags||[]){if(valid.has(t.id))continue;const dest=remap.get(t.id)||names.get(normalTag(t.name).toLocaleLowerCase('de')),group=groupRemap.get(groupOf[t.id])||groupOf[t.id];if(dest&&group&&groupMap.has(group)&&!r.tagGroupOf[dest])r.tagGroupOf[dest]=group;}
  r.images=map();for(const [k,ts] of Object.entries(assign)){const a=[...new Set([...ts].map(t=>remap.get(t)||t).filter(t=>valid.has(t)))];if(a.length)r.images[k]=a;}
  r.include=r.include.map(t=>remap.get(t)||t).filter(t=>valid.has(t));r.exclude=r.exclude.map(t=>remap.get(t)||t).filter(t=>valid.has(t));r.updatedAt=Math.max(r.updatedAt,Date.now());
  if(rows.some(x=>['tag','assign','rating','alias','hash','group','groupOf'].includes(x[0])))folderTags[metadataFolder(id)]=cleanTagRecord(r);
 }
 const saved=timelineChanged?saveLibrary():Promise.resolve(true);
 saveQueue=tagQueue=Metadata.write('both');renderGridTags();globalThis.BildraumFocus?.refresh();void persistRecents();renderRecents();if(!atHome&&!loading&&!active)applyFilter(false);if(active)updateRatingPanel();if(!$('filterPanel').hidden)renderTagSettings();
 return saved;
}
function session(owner){const s=window.BildraumDrive?.syncSession();if(!s||s.owner!==owner||!s.canAppData||!navigator.onLine)throw Error('Verbindung erneuern');return s;}
async function req(owner,path,params={},options={}){session(owner);const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);try{const r=await window.BildraumDrive.syncRequest(path,params,controller.signal,false,options);session(owner);return r;}catch(e){if(controller.signal.aborted)throw Error('Zeitlimit beim Drive-Abgleich erreicht.');throw e;}finally{clearTimeout(timer);}}
async function list(owner){let pageToken='',files=[];const q=[marker,groupMarker,checkpointMarker,timelineMarker].map(m=>"appProperties has { key='bildraumSync' and value='"+m+"' }").join(' or ');do{const r=await req(owner,'files',{spaces:'appDataFolder',q,fields:'nextPageToken,files(id,size,createdTime,appProperties)',pageSize:1000,...(pageToken?{pageToken}:{})});files.push(...(r.files||[]));pageToken=r.nextPageToken||'';}while(pageToken);return files;}
async function upload(owner,entries,eventId,format=marker,covered=[]){
 const payload=JSON.stringify({format,owner,entries,...(format===checkpointMarker?{covered}:{})});if(new Blob([payload]).size>limit)throw Error('Änderungspaket zu groß');
 const boundary='bildraum_'+crypto.randomUUID().replaceAll('-',''),meta={name:'bildraum-sync-'+eventId+'.json',parents:['appDataFolder'],mimeType:'application/json',appProperties:{bildraumSync:format,event:eventId}};
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',JSON.stringify(meta),'\r\n--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',payload,'\r\n--'+boundary+'--\r\n']);
 const result=await req(owner,'https://www.googleapis.com/upload/drive/v3/files',{uploadType:'multipart',fields:'id'},{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});return result?.id;
}
const isFileId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(id);
function entryFormat(k){
 const [kind]=JSON.parse(k);
 if(own(timelineFields,kind))return timelineMarker;
 if(kind==='group'||kind==='groupOf')return groupMarker;
 return marker;
}
async function sendChanges(owner,entries,eventId,registers,seen,timelineSeen){
 for(const [format,suffix] of [[marker,''],[groupMarker,'-g'],[timelineMarker,'-t']]){
  const part=Object.fromEntries(Object.entries(entries).filter(([k])=>entryFormat(k)===format));
  if(!Object.keys(part).length)continue;
  const id=await upload(owner,part,eventId+suffix,format);
  merge(registers,part,owner);
  if(isFileId(id))(format===timelineMarker?timelineSeen:seen).add(id);
 }
}
async function readPacket(owner,f,format){if(!isFileId(f.id)||Number(f.size)>limit)throw Error('Synchronisationsdatei nicht lesbar');const p=await req(owner,'files/'+f.id,{alt:'media'});if(p?.format!==format||p.owner!==owner||!p.entries||Array.isArray(p.entries))throw Error('Ungültige Synchronisationsdaten');return p;}
async function readCloud(owner,registers,seen,timelineSeen,files,priorCheckpoint){
 const checkpoints=files.filter(f=>f.appProperties?.bildraumSync===checkpointMarker).sort((a,b)=>(b.createdTime||'').localeCompare(a.createdTime||'')||b.id.localeCompare(a.id));let covered=new Set();
 const latest=checkpoints[0];let checkpointId='';if(latest&&priorCheckpoint?.id===latest.id&&Array.isArray(priorCheckpoint.covered)&&priorCheckpoint.covered.every(id=>seen.has(id))){covered=new Set(priorCheckpoint.covered);checkpointId=latest.id;}else if(latest){try{say('Aktueller Metadatenstand wird geladen …');const p=await readPacket(owner,latest,checkpointMarker);if(!Array.isArray(p.covered)||!p.covered.every(isFileId))throw Error('Ungültiger Datenstand');const validated=merge(map(),p.entries,owner);merge(registers,validated,owner);covered=new Set(p.covered);for(const id of covered)seen.add(id);checkpointId=latest.id;}catch(e){console.warn('Bildraum checkpoint fallback:',e);}}
 const pending=files.filter(file=>{
  const format=file.appProperties?.bildraumSync;
  return format===timelineMarker?!timelineSeen.has(file.id):[marker,groupMarker].includes(format)&&!seen.has(file.id);
 });
 let done=0;
 for(let i=0;i<pending.length;i+=4){
  say('Metadaten laden · '+done+' / '+pending.length+' Änderungspakete');
  const batch=pending.slice(i,i+4);
  const packets=await Promise.all(batch.map(file=>readPacket(owner,file,file.appProperties.bildraumSync)));
  for(const [index,packet] of packets.entries()){
   if(Object.keys(packet.entries).some(k=>(entryFormat(k)===timelineMarker)!==(packet.format===timelineMarker)))throw Error('Ungültiges Änderungspaket');
   merge(registers,packet.entries,owner);
   (packet.format===timelineMarker?timelineSeen:seen).add(batch[index].id);
   done++;
  }
 }
 return {covered,hasCheckpoint:!!checkpointId,checkpointId};
}
// Local recovery points use the existing export schema. No image bytes or handles.
const slots=['upgrade-7.10','import','sync-0','sync-1','sync-2'];
const pointKey=slot=>'local:recovery:'+slot;
async function listPoints(){
 const db=await dbReady;
 const tx=db.transaction('accounts','readonly'),table=tx.objectStore('accounts');
 return Promise.all(slots.map(slot=>new Promise((resolve,reject)=>{
  const req=table.get(pointKey(slot)+':date');
  req.onsuccess=()=>resolve({slot,time:req.result||0});
  req.onerror=()=>reject(req.error);
 })));
}
function displayPoints(points){
 const list=$('recoveryList');
 list.replaceChildren();
 for(const {slot,time} of points.filter(p=>p.time).sort((a,b)=>b.time-a.time)){
  const button=document.createElement('button');
  button.type='button';
  button.className='small-action';
  const label=slot==='import'?'Vor Import':slot.startsWith('sync')?'Vor Abgleich':'Erste lokale Sicherung';
  button.textContent=label+' · '+new Date(time).toLocaleString('de-DE');
  button.onclick=async()=>{
   try{downloadMetadata(await store(pointKey(slot)));}
   catch{button.textContent='Sicherung konnte nicht gelesen werden';}
  };
  list.append(button);
 }
 $('recoveryPoints').hidden=!list.childElementCount;
}
async function backup(reason){
 try{
  await Promise.all([storageReady,tagsReady,recentReady]);
  const points=await listPoints();
  displayPoints(points);
  await Metadata.ready();
  if(reason==='upgrade-7.10'&&points[0].time)return true;
  const data=Metadata.payload();
  if(!data.folders.length&&!Object.keys(data.ratings).length&&!Object.keys(data.folderTags).length&&!Object.keys(data.library.albums).length&&!data.library.groups.length)return true;
  const slot=reason==='sync'?points.slice(2).sort((a,b)=>a.time-b.time)[0].slot:reason;
  const db=await dbReady;
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('accounts','readwrite'),table=tx.objectStore('accounts');
   tx.oncomplete=resolve;
   tx.onabort=()=>reject(tx.error);
   table.put(data,pointKey(slot));
   table.put(data.savedAt,pointKey(slot)+':date');
  });
  displayPoints(await listPoints());
  return true;
 }catch(error){console.warn('Bildraum recovery:',error);return false;}
}
const upgradePoint=backup('upgrade-7.10');
async function run(owner){
 await Promise.all([storageReady,tagsReady,recentReady,upgradePoint]);await Metadata.ready();
 if(!await upgradePoint&&!await backup('upgrade-7.10'))throw Error('Wiederherstellungspunkt konnte nicht gespeichert werden.');
 session(owner);
 const state=await store(owner)||{base:null,registers:map(),seen:[],clock:0};
 const registers=map();merge(registers,state.registers,owner);
 const inventory=await window.BildraumCollab?.personalSyncProtection?.(owner);
 const rawInitial=snapshot(owner),seen=new Set(state.seen||[]),timelineSeen=new Set(state.timelineSeen||[]);
 say('Synchronisationsdateien werden gesucht …');
 const files=await list(owner);
 const cloud=await readCloud(owner,registers,seen,timelineSeen,files,state.checkpoint);
 session(owner);
 await Metadata.ready();
 const rawNow=snapshot(owner),personal=personalRegisterFilter(inventory,rawInitial,rawNow,state.base,registers),personalSnapshot=()=>personal(snapshot(owner));
 const initial=personal(rawInitial),now=personal(rawNow),priorBase=state.base===null?null:personal(state.base),id=device+'-'+crypto.randomUUID(),maxTime=Object.values(registers).reduce((n,e)=>Math.max(n,e.t),state.clock||0),stamp=Math.max(Date.now(),maxTime+1);
 // First import is additive: never infer deletions from a device with no prior baseline.
 const seed=priorBase===null?changes(map(),initial,0,id):changes(priorBase,initial,stamp,id);
 const edits=changes(initial,now,stamp,id);Object.assign(seed,edits);
 if(priorBase&&Object.keys(seed).some(k=>seed[k].v===null)&&!Object.keys(now).length){
  throw Error('Lokale Metadaten fehlen. Automatische Löschung in Drive gestoppt.');
 }
 // A missing local record is not an edit. Let apply() restore it from the
 // saved registers. Explicit removals keep the record and set ratings to 0.
 const protectedRatings=new Set();
 for(const k of Object.keys(priorBase||{})){
  const [kind,folder,photo]=JSON.parse(k);
  if(kind==='rating'&&now[k]===undefined&&now[key('folder',folder)]){
   protectedRatings.add(photo);
   if(seed[k]?.v===null)delete seed[k];
  }
  if(seed[k]?.v===null&&['tag','group','groupOf','assign','alias','hash'].includes(kind)
    &&now[key('folder',folder)]&&!folderTags[metadataFolder(folder)])delete seed[k];
 }
 for(const [k,value] of Object.entries(now)){
  if(!value)continue;
  const [kind,,photo]=JSON.parse(k);
  if(kind==='rating')protectedRatings.add(photo);
 }
 for(const photo of protectedRatings){
  const k=key('direct',photo);
  if(seed[k]?.v===null)delete seed[k];
 }
 if(Object.keys(seed).length){say('Lokale Änderungen werden gesichert …');await sendChanges(owner,seed,id,registers,seen,timelineSeen);}
 session(owner);const cleanupId=device+'-'+crypto.randomUUID(),cleanup=normalizeDuplicates(owner,personal(registers),stamp+1,cleanupId);if(Object.keys(cleanup).length)await sendChanges(owner,cleanup,cleanupId,registers,seen,timelineSeen);
 session(owner);
 // Capture any edits made while the network request was running; retry instead of overwriting.
 if(!equal(now,personalSnapshot())){again=true;return;}
 const prior=snapshot(owner);
 // Preserve the first pre-sync state, rather than overwriting the recovery copy each cycle.
 if(state.base===null&&Object.keys(prior).length&&!await store(owner+':recovery'))await store(owner+':recovery',{at:Date.now(),data:prior});
 session(owner);if(!equal(now,personalSnapshot())){again=true;return;}
 say('Metadaten werden übernommen …');const privateRegisters=personal(registers),remoteChanged=Object.entries(privateRegisters).some(([k,e])=>e.v===null?own(now,k):!equal(now[k],e.v));
 if(remoteChanged){
  if(!await backup('sync'))throw Error('Wiederherstellungspunkt konnte nicht gespeichert werden.');
  await Metadata.ready();
  session(owner);
  if(!equal(now,personalSnapshot())){again=true;return;}
 }
 const librarySaved=remoteChanged?apply(owner,privateRegisters):Promise.resolve(true);
 const base=personalSnapshot();
 await Promise.all([saveQueue,tagQueue,recentQueue]);
 await Metadata.ready();
 if(recentStorage==='none')throw Error('Ordner konnten nicht gespeichert werden');
 if(storageType==='none'||tagWriteFailed||!await librarySaved)throw Error('Lokaler Speicher nicht verfügbar');
 await store(owner,{base,registers,seen:[...seen],timelineSeen:[...timelineSeen],clock:stamp+1,checkpoint:{id:cloud.checkpointId,covered:[...cloud.covered]}});
 const uncovered=[...seen].filter(x=>!cloud.covered.has(x)).length;
 if(seen.size&&(!cloud.hasCheckpoint||uncovered>=20)){
  say('Aktueller Metadatenstand wird gesichert …');
  // Older clients read these checkpoints and continue syncing their supported metadata.
  const legacy=Object.fromEntries(Object.entries(registers).filter(([k])=>entryFormat(k)!==timelineMarker));
  try{await upload(owner,legacy,device+'-'+crypto.randomUUID(),checkpointMarker,[...seen]);}
  catch(e){console.warn('Bildraum checkpoint not saved:',e);}
 }
 await Metadata.ready();
 if(!equal(base,personalSnapshot())){again=true;return;}
 retries=0;lastError='';clearTimeout(retryTimer);say('Alles synchronisiert · '+new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));
}
async function sync(){
 if(window.BildraumCollab?.shareBusy?.()){schedule(1500);return;}
 if(running){again=true;return;}const s=window.BildraumDrive?.syncSession();if(!s||!s.canAppData||!navigator.onLine){say(status());return;}
 lastOwner=s.owner;running=true;say('Wird synchronisiert …');
 try{if(navigator.locks?.request)await navigator.locks.request('bildraum-sync-'+s.owner,{ifAvailable:true},lock=>{if(!lock)throw Error('Abgleich läuft in einem anderen Fenster.');return run(s.owner);});else await run(s.owner);}
 catch(e){lastError=String(e?.message||'Unbekannter Fehler').slice(0,180);say(Metadata.problem()||'Synchronisation ausstehend.');console.warn('Bildraum sync:',e);if(!Metadata.blocked()&&navigator.onLine&&window.BildraumDrive?.syncSession()?.canAppData&&!document.hidden){clearTimeout(retryTimer);retries++;retryTimer=setTimeout(()=>schedule(0),Math.min(60000,3000*2**Math.min(retries,5)));}}
 finally{running=false;render();if(again){again=false;schedule();}}
}
function schedule(delay=wait){if(delay===wait&&!running&&window.BildraumDrive?.syncSession()?.canAppData)say('Synchronisation ausstehend.');if(timer&&delay!==0)return;clearTimeout(timer);timer=setTimeout(()=>{timer=0;void sync();},delay);}
window.BildraumSync={backup,schedule,status,render,busy:()=>running};
$('syncNow').onclick=()=>{lastError='';schedule(0);};
void recentReady.then(render);
window.addEventListener('online',()=>{retries=0;render();schedule(0);});window.addEventListener('offline',render);window.addEventListener('focus',()=>schedule(300));document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(300);});
setInterval(()=>{if(!document.hidden&&window.BildraumDrive?.syncSession()?.canAppData)schedule(0);},60000);
})();