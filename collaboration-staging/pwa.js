'use strict';
// The production service worker remains untouched.
(()=>{const n=document.getElementById('pwaStorage');if(n)n.textContent='Staging: getrennte Testdaten, keine Installation oder Live-Updates.';for(const id of ['pwaCheck','pwaUpdate','pwaInstall','pwaPersist']){const el=document.getElementById(id);if(el)el.disabled=true}})();
