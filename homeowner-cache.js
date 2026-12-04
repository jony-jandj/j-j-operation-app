/* Device-only startup/photo cache. Never stores private link tokens or queues writes. */
(()=>{'use strict';
 const lifetime=86400000,maxPhotoBytes=20000000,scopes=new Map();
 const dbReady=new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error('Cache unavailable'));return;}const r=indexedDB.open('jj-homeowner-read-cache',1);r.onupgradeneeded=()=>{r.result.createObjectStore('metadata',{keyPath:'scope'});r.result.createObjectStore('photos',{keyPath:'key'});r.result.createObjectStore('photoInfo',{keyPath:'key'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});dbReady.catch(()=>{});
 const scope=token=>{if(!scopes.has(token))scopes.set(token,crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)).then(hash=>Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')));return scopes.get(token);};
 // Cache reads are optional: a suspended/busy device database must not hold up cloud photos.
 function read(store,key){return new Promise((resolve,reject)=>{
  let tx,settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);};
  const timer=setTimeout(()=>{finish(Error('Cache busy'));try{tx?.abort();}catch{}},150);
  dbReady.then(db=>{if(settled)return;try{
   tx=db.transaction(store);const r=tx.objectStore(store).get(key);
   r.onsuccess=()=>finish(null,r.result);r.onerror=()=>finish(r.error||Error('Cache unavailable'));
   tx.onabort=tx.onerror=()=>finish(tx.error||Error('Cache unavailable'));
  }catch(error){finish(error);}},finish);
 });}
 async function put(store,value){const db=await dbReady;return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value);tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});}
 let trimming=false;
 async function trim(){if(trimming)return;trimming=true;try{const db=await dbReady;await new Promise((resolve,reject)=>{const tx=db.transaction(['metadata','photos','photoInfo'],'readwrite'),photos=tx.objectStore('photos'),info=tx.objectStore('photoInfo'),metadata=tx.objectStore('metadata');
  const r=info.getAll();r.onsuccess=()=>{let bytes=0;for(const x of r.result.sort((a,b)=>b.time-a.time)){bytes+=x.bytes||0;if(Date.now()-x.time>lifetime||bytes>maxPhotoBytes){photos.delete(x.key);info.delete(x.key);}}};
  const m=metadata.getAll();m.onsuccess=()=>m.result.sort((a,b)=>b.time-a.time).forEach((x,i)=>{if(i>=10||Date.now()-x.time>lifetime)metadata.delete(x.scope);});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
 });}catch{}finally{trimming=false;}}
 window.JJHomeownerCache={
  async metadata(token){try{const record=await read('metadata',await scope(token));return record&&Date.now()-record.time<lifetime?record:null;}catch{return null;}},
  async saveMetadata(token,record){try{
   const deferred=new Set(record.deferred||[]),data=structuredClone({...record.data,items:(record.data.items||[]).map(item=>{
    if(/^data:image\//i.test(item.image||'')){if(record.photoVersions?.[String(item.id)])deferred.add(String(item.id));return {...item,image:''};}return item;
   })});
   const entry={scope:await scope(token),time:Date.now(),version:record.version,data,deferred:[...deferred],photoVersions:record.photoVersions||{}};
   if(JSON.stringify(entry).length>2000000)return;await put('metadata',entry);void trim();
  }catch{}},
  async photo(token,id,version){if(!version)return null;try{const r=await read('photos',JSON.stringify([await scope(token),String(id),version]));return r&&Date.now()-r.time<lifetime?r.image:null;}catch{return null;}},
  async savePhoto(token,id,version,image){if(!version||typeof image!=='string'||image.length>1000000)return;try{const idScope=await scope(token),entry={key:JSON.stringify([idScope,String(id),version]),scope:idScope,time:Date.now(),bytes:image.length*2},db=await dbReady;
   await new Promise((resolve,reject)=>{const tx=db.transaction(['photos','photoInfo'],'readwrite');tx.objectStore('photos').put({...entry,image});tx.objectStore('photoInfo').put(entry);tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});void trim();
  }catch{}},
  async forget(token){try{const db=await dbReady,id=await scope(token);await new Promise((resolve,reject)=>{const tx=db.transaction(['metadata','photos','photoInfo'],'readwrite');tx.objectStore('metadata').delete(id);const photos=tx.objectStore('photos'),info=tx.objectStore('photoInfo'),r=info.getAll();r.onsuccess=()=>r.result.filter(x=>x.scope===id).forEach(x=>{photos.delete(x.key);info.delete(x.key);});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}catch{}}
 };
 void trim();
})();
