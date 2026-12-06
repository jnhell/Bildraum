'use strict';
const VERSION='6.9', PREFIX='bildraum-app-', CACHE=PREFIX+VERSION;
const root=self.registration.scope, url=p=>new URL(p,root).href;
const files=['index.html','manifest.json','pwa.js','icon-192.png','icon-512.png','thumbnail-worker.js','drive.js','identity.js','cloud.js','collections.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);for(const file of files){const response=await fetch(url(file),{cache:'reload',credentials:'same-origin'});if(!response.ok)throw Error('App-Datei fehlt: '+file);if(file==='index.html'&&!(await response.clone().text()).includes('<meta name="bildraum-version" content="'+VERSION+'">'))throw Error('App-Version stimmt nicht überein');await cache.put(url(file),response);}})()));
self.addEventListener('message',e=>{if(e.data?.type==='BILDRAUM_ACTIVATE')e.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;const navigation=r.mode==='navigate'&&(u.pathname===new URL(root).pathname||u.pathname===new URL(url('index.html')).pathname);const asset=files.find(f=>u.href===url(f));if(!navigation&&!asset)return;event.respondWith((async()=>{const cache=await caches.open(CACHE);const key=url(navigation?'index.html':asset);return await cache.match(key)||fetch(key);})());});
