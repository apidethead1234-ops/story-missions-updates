const CACHE='story-missions-general-1.7.0';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('story-missions-general-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
const u=new URL(e.request.url);if(!u.pathname.startsWith(new URL(self.registration.scope).pathname))return;
e.respondWith(caches.open(CACHE).then(async c=>{if(e.request.mode==='navigate'){return (await c.match('./index.html'))||fetch(e.request)}return (await c.match(e.request))||fetch(e.request)}))});
