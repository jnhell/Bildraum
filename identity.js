'use strict';
(() => {
const hashOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
async function digest(file){if(!file||file.size>64*1024*1024||!crypto.subtle)return '';try{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');}catch{return '';}}
let reconcileTimer=0,reconciling=false;const examined=new Map();
async function reconcile(){if(reconciling||atHome||active||loading||processing||syncing||document.hidden)return;const r=tagRecord();if(!r?.identity||!Object.keys(r.identity.hashes).length)return;const epoch=selectionEpoch;reconciling=true;let changed=false;try{for(const p of allPhotos){if(epoch!==selectionEpoch||tagRecord()!==r||active||document.hidden)break;if(r.identity.aliases[p.key])continue;let h=p.sha256;const ck=JSON.stringify([currentFolderId,p.key,p.driveVersion||'']);if(!hashOK(h)&&p.file instanceof Blob&&!examined.has(ck)){h=await digest(p.file);if(hashOK(h))examined.set(ck,h);}else if(!hashOK(h))h=examined.get(ck);if(epoch!==selectionEpoch||tagRecord()!==r)break;const k=hashOK(h)?r.identity.hashes[h]:null;if(k&&!allPhotos.some(q=>q!==p&&r.identity.aliases[q.key]===k)){r.identity.aliases[p.key]=k;changed=true;}}if(changed&&epoch===selectionEpoch&&tagRecord()===r){saveTags(false);applyFilter(false);}}finally{reconciling=false;}}
function schedule(){clearTimeout(reconcileTimer);if(!atHome&&!active&&!loading&&!processing&&!syncing)setTimeoutReconcile();}
function setTimeoutReconcile(){reconcileTimer=setTimeout(()=>void reconcile().catch(()=>{}),750);}
window.BildraumIdentity={cancel:()=>clearTimeout(reconcileTimer),schedule};
})();
