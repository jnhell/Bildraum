const test=require('node:test');const assert=require('node:assert/strict');const X=require('../xmp-metadata.js');
test('matches RW2 and JPEG by basename and refuses ambiguous or unsafe sidecars',()=>{
 const raw={name:'P100.RW2'},jpeg={name:'p100.JPG'};const r=X.targets([raw,jpeg,{name:'q.rw2'},{name:'Q.RW2'},{name:'../bad.rw2'},{name:'lonely.jpg'}]);
 assert.deepEqual(r.items,[{name:'P100.xmp',key:'p100.xmp',raw,jpeg}]);assert.equal(r.duplicates,2);
});
test('paired RAW/JPEG use explicit RAW rating including zero, otherwise JPEG rating, and union tags',()=>{
 const raw={name:'p.rw2',key:'r'},jpeg={name:'p.jpg',key:'j'},target=X.targets([raw,jpeg]).items[0];
 const record={ratingStates:{j:4},images:{r:['a'],j:['b','a']},tags:[{id:'a',name:'Berlin'},{id:'b',name:'Familie'}],tagGroups:[{id:'g',name:'Ort'}],tagGroupOf:{a:'g'}};
 const get=()=>X.collect(target,record,p=>p.key,p=>record.ratingStates[p.key]||0);
 assert.deepEqual(get(),{rating:4,tags:['Berlin','Familie'],hierarchy:['Ort|Berlin','Familie']});record.ratingStates.r=0;assert.equal(get().rating,0);delete record.ratingStates.r;delete record.ratingStates.j;assert.equal(get().rating,null);
});
test('rejects unsafe XML declarations before parsing',()=>assert.throws(()=>X.read('<!DOCTYPE x [<!ENTITY a SYSTEM "file:///secret">]><x/>'),/Unsichere/));
test('ZIP has UTF-8 filenames, correct CRC, payload and directory',async()=>{
 const name='Grüße.xmp',payload='<x>Ü</x>',b=new Uint8Array(await X.zip([{name,text:payload}]).arrayBuffer()),v=new DataView(b.buffer),str=new TextDecoder(),len=v.getUint16(26,true),size=v.getUint32(18,true);
 assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint16(6,true),0x800);assert.equal(str.decode(b.slice(30,30+len)),name);assert.equal(str.decode(b.slice(30+len,30+len+size)),payload);assert.equal(v.getUint32(14,true),X.crc32(new TextEncoder().encode(payload)));assert.equal(X.crc32(new TextEncoder().encode('123456789')),0xcbf43926);assert.equal(v.getUint32(30+len+size,true),0x02014b50);assert.equal(v.getUint32(b.length-22,true),0x06054b50);assert.throws(()=>X.zip([{name:'../bad.xmp',text:'x'}]));
});
