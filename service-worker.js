importScripts('./request-work-push-sw.js?v=20261026-descriptive');
const CACHE_NAME = 'jj-live-20261229-sync-v1';
const APP_SHELL = [
 './selection-notes.js',
 './homeowner-cache.js',
 './selection-photo-recovery.js','./selection-clarity.css',
 './homeowner-add-queue.js','./selection-editor-guard.js','./homeowner-photo-viewer.js',
 './vendor/supabase-js.umd.js','./vendor/xlsx.full.min.js',
 './staff-job-sync.js','./save-conflicts.js','./portal-performance.js','./save-before-refresh.js','./operations-backup.js',
 './selection-photo-safety.js','./lz-string.min.js','./local-backup.js',
 './selection-copy.js',
 './selection-group-rules.js',
 './homeowner-app.js','./homeowner-ready.js',
 './whole-number-controls.js','./staff-favorites.js',
 './mobile-print.js',
 './customer-simple-add.js',
 './selection-group-order.js',
 './po-work-preview.js',
 './selection-print.js',
 './request-work-push.js','./request-work-push-sw.js',
 './request-work.js','./request-work.css',
  './selection-budgets.js',
 './selections-navigation.js',
  "./qrcode.min.js","./work-pay.js","./release-environment.js","./customer-view.js","./parity-features.js","./estimate-full-parser.js","./redesign.css","./ical.js","./design-alignment.css","./homeowner-view-v829.js","./selections-runtime.js","./night-complete.css","./parity-features.css","./redesign.js","./customer-overlay.js","./selections-metadata.js","./calendar-engine.js",
  './','./index.html','./homeowner.html',
  './jj-original-logo.png','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'
];
const SHELL_PATHS=new Set(APP_SHELL.map(path=>new URL(path,self.registration.scope).pathname));
self.addEventListener('install', event => {
  // Revalidate the unversioned offline copies when installing a new release.
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>Promise.allSettled(APP_SHELL.map(path=>
    cache.add(new Request(new URL(path,self.registration.scope),{cache:'no-cache'}))
  ))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key.startsWith('jj-live-')&&key!==CACHE_NAME).map(key=>caches.delete(key))
  )).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!SHELL_PATHS.has(url.pathname))return;
  // Cache only public app files. Keep private link parameters out of storage.
  const base=url.origin+url.pathname;
  const version=/\.(js|css)$/.test(url.pathname)&&url.searchParams.get('v');
  const key=version?base+'?v='+encodeURIComponent(version):base;
  const readCache=async()=>{
    const cache=await caches.open(CACHE_NAME);
    const exact=await cache.match(key);
    return exact||(version?await cache.match(base):undefined);
  };
  const cached=async()=>{
    let timer;
    try{
      return await Promise.race([readCache(),new Promise(resolve=>{timer=setTimeout(resolve,2000);})]);
    }catch{return undefined;}
    finally{clearTimeout(timer);}
  };
  const network=fetch(event.request).catch(()=>null);
  // Clone before returning the stream. A slow disk or full cache must never
  // hold up rendering, a sign-in script or a save handler.
  event.waitUntil(network.then(response=>{
    if(response?.status!==200||response.redirected||url.href!==key)return;
    const copy=response.clone();
    return caches.open(CACHE_NAME).then(cache=>cache.put(key,copy));
  }).catch(()=>{}));
  event.respondWith((async()=>{
    let timer;
    try{
      const first=await Promise.race([network,new Promise(resolve=>{timer=setTimeout(resolve,4000);})]);
      const fallback=response=>!response||response.status>=500||[404,408,429].includes(response.status);
      if(!fallback(first))return first;
      const saved=cached();
      // After the timeout either source can still win. A failed cache read
      // must not discard a healthy network response that arrives late.
      if(first===undefined){
        const result=await Promise.race([network,saved]);
        if(!fallback(result))return result;
      }
      return await saved||await network||Response.error();
    }finally{clearTimeout(timer);}
  })());
});

