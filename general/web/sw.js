const VERSION='1.7.1',CACHE='story-missions-general-'+VERSION;
const FILES=['./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 // Fetch the actual version rather than a stale CDN/browser response. Never activate a partial package.
 try{
  const index=await fetch(new Request('./index.html',{cache:'no-store'}));
  if(!index.ok||!(await index.clone().text()).includes('Web v'+VERSION))throw Error('incomplete or stale index');
  await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
  await c.put('./index.html',index.clone());await c.put('./',index);
 }catch(err){await caches.delete(CACHE);throw err}
})()));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('story-missions-general-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
const u=new URL(e.request.url);if(!u.pathname.startsWith(new URL(self.registration.scope).pathname))return;
e.respondWith(caches.open(CACHE).then(async c=>{if(e.request.mode==='navigate')return (await c.match('./index.html'))||fetch(e.request);return (await c.match(e.request))||fetch(e.request)}))});
