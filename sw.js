const CACHE='walk-test-v1.0.0';
const FILES=['./','index.html','app.js','walk.glb','colliders.json','manifest.webmanifest','vendor/three.module.js','vendor/three.core.js','vendor/loaders/GLTFLoader.js','vendor/utils/BufferGeometryUtils.js','vendor/utils/SkeletonUtils.js','icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
