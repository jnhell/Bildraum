'use strict';
// Adobe-compatible sidecars. No image bytes or existing sidecars are modified.
((root)=>{
 const NS={rdf:'http://www.w3.org/1999/02/22-rdf-syntax-ns#',xmp:'http://ns.adobe.com/xap/1.0/',dc:'http://purl.org/dc/elements/1.1/',lr:'http://ns.adobe.com/lightroom/1.0/',x:'adobe:ns:meta/'};
 const MAX=2*1024*1024;
 const blank='<x:xmpmeta xmlns:x="'+NS.x+'"><rdf:RDF xmlns:rdf="'+NS.rdf+'"><rdf:Description rdf:about="" xmlns:xmp="'+NS.xmp+'" xmlns:dc="'+NS.dc+'" xmlns:lr="'+NS.lr+'"/></rdf:RDF></x:xmpmeta>';
 const lower=s=>String(s||'').normalize('NFC').toLowerCase();
 const sidecar=name=>String(name||'').replace(/\.rw2$/i,'.xmp');
 const unique=values=>[...new Set(values.filter(s=>typeof s==='string'&&s.trim()).map(s=>s.trim()))];
 function parse(text){
  if(typeof text!=='string'||text.length>MAX||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Unsichere oder zu große XMP-Datei');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.getElementsByTagNameNS('*','parsererror').length)throw Error('Ungültiges XMP');
  const rdf=doc.getElementsByTagNameNS(NS.rdf,'RDF');
  if(rdf.length!==1)throw Error('XMP enthält keinen eindeutigen RDF-Datensatz');
  const descriptions=[...rdf[0].children].filter(e=>e.namespaceURI===NS.rdf&&e.localName==='Description');
  const subjects=descriptions.filter(e=>!e.getAttributeNS(NS.rdf,'about'));
  if(!subjects.length)throw Error('XMP enthält keine eindeutigen Bildmetadaten');
  return {doc,descriptions:subjects,primary:subjects[0]};
 }
 function property(context,prefix,name){
  const uri=NS[prefix],hits=[];
  for(const d of context.descriptions){
   if(d.hasAttributeNS(uri,name))hits.push({description:d,attribute:true});
   for(const e of d.children)if(e.namespaceURI===uri&&e.localName===name)hits.push({description:d,element:e});
  }
  if(hits.length>1)throw Error('Mehrdeutige XMP-Eigenschaft: '+name);
  return hits[0];
 }
 function arrayProperty(c,prefix,name,create=false){
  const hit=property(c,prefix,name);
  if(!hit){if(!create)return null;const el=c.doc.createElementNS(NS[prefix],prefix+':'+name),bag=c.doc.createElementNS(NS.rdf,'rdf:Bag');el.append(bag);c.primary.append(el);return bag;}
  const el=hit.element;
  if(!el||el.children.length!==1||el.firstElementChild.namespaceURI!==NS.rdf||!['Bag','Seq'].includes(el.firstElementChild.localName))throw Error('Unbekanntes XMP-Schlagwortformat');
  const bag=el.firstElementChild;
  if([...bag.children].some(e=>e.namespaceURI!==NS.rdf||e.localName!=='li'||e.children.length))throw Error('Komplexe XMP-Schlagwörter werden nicht überschrieben');
  return bag;
 }
 function arrayValues(bag){return bag?[...bag.children].map(e=>e.textContent):[];}
 function mergeArray(c,prefix,name,values){
  if(!values.length)return;
  const bag=arrayProperty(c,prefix,name,true),seen=new Set(arrayValues(bag));
  for(const value of unique(values))if(!seen.has(value)){const item=c.doc.createElementNS(NS.rdf,'rdf:li');item.textContent=value;bag.append(item);seen.add(value);}
 }
 function read(text){
  const c=parse(text),hit=property(c,'xmp','Rating');
  const raw=hit?.attribute?hit.description.getAttributeNS(NS.xmp,'Rating'):hit?.element?.textContent;
  const n=raw?.trim()!==''&&raw!=null?Number(raw):NaN;
  return {rating:Number.isInteger(n)&&n>=0&&n<=5?n:null,tags:unique(arrayValues(arrayProperty(c,'dc','subject'))),hierarchy:unique(arrayValues(arrayProperty(c,'lr','hierarchicalSubject')))};
 }
 function merge(text,data){
  const c=parse(text??blank),n=data.rating;
  if(Number.isInteger(n)&&n>=0&&n<=5){
   const hit=property(c,'xmp','Rating');
   if(hit?.element){if(hit.element.children.length)throw Error('Komplexe XMP-Bewertung');hit.element.textContent=String(n);}
   else (hit?.description||c.primary).setAttributeNS(NS.xmp,'xmp:Rating',String(n));
  }
  mergeArray(c,'dc','subject',data.tags||[]);
  mergeArray(c,'lr','hierarchicalSubject',data.hierarchy||[]);
  const xml=new XMLSerializer().serializeToString(c.doc);if(xml.length>MAX)throw Error('XMP-Datei zu groß');return xml;
 }
 function targets(photos){
  const byName=new Map(),duplicates=new Set(),jpegs=new Map();
  for(const p of photos){
   if(/\.jpe?g$/i.test(p.name)){const k=lower(p.name.replace(/\.jpe?g$/i,''));const list=jpegs.get(k)||[];list.push(p);jpegs.set(k,list);}
   if(!/\.rw2$/i.test(p.name))continue;
   const name=sidecar(p.name),key=lower(name);
   if(/[/\\\x00-\x1f]/.test(name)||name==='\.xmp'){duplicates.add(key);continue;}
   if(byName.has(key))duplicates.add(key);else byName.set(key,{name,key,raw:p,jpeg:null});
  }
  for(const [key,item] of byName){
   if(duplicates.has(key)){byName.delete(key);continue;}
   const candidates=jpegs.get(lower(item.raw.name.replace(/\.rw2$/i,'')))||[];
   if(candidates.length===1)item.jpeg=candidates[0];
  }
  return {items:[...byName.values()],duplicates:duplicates.size};
 }
 function collect(target,record,keyOf,ratingOf){
  const raw=target.raw,jpeg=target.jpeg,keys=[raw,jpeg].filter(Boolean).map(p=>keyOf(p));
  const ratingFor=p=>{if(!p)return null;const key=keyOf(p),value=ratingOf(p);return Object.hasOwn(record?.ratingStates||{},key)||value>0?value:null;};
  const rating=ratingFor(raw)??ratingFor(jpeg);
  const ids=new Set(keys.flatMap(k=>record?.images?.[k]||[])),tags=[],hierarchy=[];
  for(const tag of record?.tags||[])if(ids.has(tag.id)){
   tags.push(tag.name);
   const group=record.tagGroups?.find(g=>g.id===record.tagGroupOf?.[tag.id]);
   if(!tag.name.includes('|')&&group&&!group.name.includes('|'))hierarchy.push(group.name+'|'+tag.name);
   else if(!tag.name.includes('|'))hierarchy.push(tag.name);
  }
  return {rating,tags:unique(tags),hierarchy:unique(hierarchy)};
 }
 const crcTable=Uint32Array.from({length:256},(_,i)=>{let r=i;for(let j=0;j<8;j++)r=r&1?0xedb88320^(r>>>1):r>>>1;return r>>>0;});
 function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
 function zip(entries){
  if(entries.length>65535)throw Error('Zu viele XMP-Dateien');
  const encode=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0;
  const header=n=>{const b=new Uint8Array(n),v=new DataView(b.buffer);return {b,w:(i,x)=>v.setUint16(i,x,true),d:(i,x)=>v.setUint32(i,x,true)}};
  for(const entry of entries){
   const name=encode.encode(entry.name),data=encode.encode(entry.text),crc=crc32(data);
   if(name.length>65535||offset+data.length>0xffffffff||/[/\\\x00-\x1f]/.test(entry.name))throw Error('Ungültiger ZIP-Eintrag');
   let h=header(30);h.d(0,0x04034b50);h.w(4,20);h.w(6,0x800);h.w(12,33);h.d(14,crc);h.d(18,data.length);h.d(22,data.length);h.w(26,name.length);
   parts.push(h.b,name,data);
   h=header(46);h.d(0,0x02014b50);h.w(4,20);h.w(6,20);h.w(8,0x800);h.w(14,33);h.d(16,crc);h.d(20,data.length);h.d(24,data.length);h.w(28,name.length);h.d(42,offset);
   central.push(h.b,name);centralSize+=46+name.length;offset+=30+name.length+data.length;
  }
  if(offset+centralSize>0xffffffff)throw Error('ZIP-Datei zu groß');
  const end=header(22);end.d(0,0x06054b50);end.w(8,entries.length);end.w(10,entries.length);end.d(12,centralSize);end.d(16,offset);
  return new Blob([...parts,...central,end.b],{type:'application/zip'});
 }
 const api={NS,MAX,sidecar,lower,parse,read,merge,targets,collect,zip,crc32};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 root.BildraumXMP=api;
})(typeof window==='undefined'?globalThis:window);
