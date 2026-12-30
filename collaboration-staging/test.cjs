const assert=require('node:assert/strict');
const fs=require('node:fs');
const {normalOp,merge,invitePlan,validId}=require('./collaboration.js');
const src='folder_a',marker='bildraum-collab-staging-v1';
const ev=(id,createdTime,key,value,source=src)=>({id,createdTime,data:{format:marker,source,key,value}});
let state=merge([
 ev('4','2026-01-02','photo.img-1.rating',5),
 ev('3','2026-01-01','photo.img-1.rating',2),
 ev('1','2026-01-01','photo.img-2.tags',['A','B','A']),
 ev('2','2026-01-01','album.name','Titel'),
 ev('5','2026-01-03','photo.img-1.rating',4,'unrelated'),
 ev('6','2026-01-04','photo.img-1.rating',12),
 ev('7','2026-01-03','moment.foo',{name:'Trip',from:'2026-01-01',to:'2026-01-02'}),
 ev('8','2026-01-04','moment.foo',null),
 ev('9','2026-01-05','__proto__.foo','invalid')
],src);
assert.equal(state['photo.img-1.rating'],5);assert.deepEqual(state['photo.img-2.tags'],['A','B']);assert.equal(state['album.name'],'Titel');assert.equal(state['moment.foo'],null);assert.equal(Object.getPrototypeOf(state),null);
assert.equal(normalOp('photo.img.rating',0),0);assert.equal(normalOp('photo.img.rating',6),undefined);assert.equal(normalOp('photo.img.personalRating',5),undefined);
assert.equal(normalOp('moment.foo',{name:'No',from:'2026-01-02',to:'2026-01-01'}),undefined);
assert.equal(validId('x/permissions'),false);
const reader={id:'a',type:'user',role:'reader',emailAddress:'Test@Gmail.com'};
assert.equal(invitePlan([reader],'test@gmail.com').reader,reader);
assert.throws(()=>invitePlan([{...reader,role:'writer'}],'test@gmail.com'),/Schreibrechte/);
assert.throws(()=>invitePlan([{type:'group',role:'writer'}],'test@gmail.com'),/Gruppen/);
assert.equal(invitePlan([],'x@gmail.com').reader,null);assert.throws(()=>invitePlan([],'not-an-email'));
const stage=fs.readFileSync(require('path').join(__dirname,'../staging-collaboration.html'),'utf8');
const drive=fs.readFileSync(require('path').join(__dirname,'drive.js'),'utf8');
const bootstrap=fs.readFileSync(require('path').join(__dirname,'bootstrap.js'),'utf8');
assert(!stage.includes('rel="manifest"'));assert(!stage.includes('data-src="./pwa.js"'));
assert(stage.includes('data-src="./collaboration-staging/drive.js"'));assert(stage.includes('data-src="./collaboration-staging/private-album.js"'));
assert(drive.includes("if(options.method&&options.method!=='GET')throw"));
assert(!drive.includes('oauth2.revoke('));assert(!drive.includes("scope:scope+' '+appScope"));
assert(bootstrap.includes('bildraum-collab-stage-v1-'));assert(bootstrap.includes('__bildraum_collab_stage_v1__:'));
console.log('Collaboration event merge, input validation, ACL guard and isolated staging checks passed.');
