(function () {
  'use strict';
  const blocked = (code, message) => {
    const error = new Error(message);
    error.code = code;
    throw error;
  };
  function index(rows, code) {
    if (!Array.isArray(rows)) blocked(code, 'Incomplete list. Save paused.');
    const byId = new Map();
    for (const item of rows) {
      const id = String(item?.id ?? '');
      if (!id.trim() || byId.has(id)) blocked(code, 'Missing or duplicate ID. Save paused.');
      byId.set(id, item);
    }
    return byId;
  }
  function checkJobSave(latest, candidate, version) {
    const before = index(latest?.projects, 'JJ001');
    const after = index(candidate?.projects, 'JJ001');
    if (!after.size) blocked('JJ001','The job list is empty. Save paused.');
    for (const id of before.keys()) {
      if (after.has(id)) continue;
      const path = JSON.stringify(['projects',{id}]);
      const marker = candidate.__jjAutoSync?.fields?.[path];
      if (!version || marker?.confirmedVersion !== version || !marker.device || marker.hash !== '17429mr:9' ||
          !(marker.at > (latest.__jjAutoSync?.fields?.[path]?.at || 0))) {
        blocked('JJ001','A job is missing or changed after deletion was requested. Save paused.');
      }
    }
    for (const [jobId, job] of after) {
      for (const key of ['pos', 'selections', 'selectionGroups']) {
        const existing = index(before.get(jobId)?.[key] ?? [], 'JJ002');
        const proposed = index(job[key] ?? [], 'JJ002');
        for (const id of existing.keys()) {
          if (proposed.has(id)) continue;
          const path = JSON.stringify(['projects', {id: jobId}, key, {id}]);
          const previous = latest.__jjAutoSync?.fields?.[path];
          const stamp = candidate.__jjAutoSync?.fields?.[path];
          // Current save-conflicts.js fingerprint(undefined). Evidence of change,
          // not authorization. Never use this as the only check for job deletion.
          if (!stamp?.device || stamp.hash !== '17429mr:9' ||
              !(Number(stamp.at) > Number(previous?.at ?? 0))) {
            blocked('JJ002', 'A P.O., selection or group is unexpectedly missing. Save paused.');
          }
        }
      }
    }
    return true;
  }
  window.JJCheckJobSave = checkJobSave;
})();

/* Automatic field-level synchronization. No save-approval workflow. */
(()=>{'use strict';
 const META='__jjAutoSync',copy=v=>Array.isArray(v)?v.map(copy):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)])):v,equal=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]))||isObject(a)&&isObject(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k])),isObject=v=>v&&typeof v==='object'&&!Array.isArray(v),keyed=v=>Array.isArray(v)&&v.every(x=>isObject(x)&&x.id!=null);
 const stable=v=>Array.isArray(v)?v.map(stable):isObject(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
 const fingerprint=v=>{const s=v===undefined?'undefined':JSON.stringify(stable(v));let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36)+':'+s.length;};
 let device;try{device=localStorage.getItem('jj-sync-device-v1');if(!device){device=crypto.randomUUID();localStorage.setItem('jj-sync-device-v1',device);}}catch{device='session-'+Math.random().toString(36).slice(2);}
 let observed=null,sequence=0,lastTime=0,repaintTimer=null,repaintPending=null;
 const key=path=>JSON.stringify(path),data=v=>{if(!isObject(v))return v;const out={...v};delete out[META];delete out.currentUser;delete out.selectedProjectId;return out;};
 function valueAt(root,path){for(const k of path){root=typeof k==='object'?root?.find?.(v=>k.id!=null?String(v.id)===String(k.id):rowKey(v)===k.match):root?.[k];}return root;}
 const atomicArrays=new Set(['splits','crew','allocations','lines','history']);
 function indexedArray(base,local,remote,path){
  if(![base,local,remote].every(Array.isArray)||base.length!==local.length||base.length!==remote.length||atomicArrays.has(path.at(-1)))return false;
  if(path.at(-1)!=='precon'&&![...base,...local,...remote].every(isObject))return false;
  const identity=x=>x?.id??x?.title??x?.line??x?.text??x?.name;
  const ids=base.map(identity);if(ids.every(v=>v!=null)&&new Set(ids).size===ids.length){for(const side of [local,remote]){const next=side.map(identity);if(next.some((v,i)=>v!==ids[i])&&[...next].sort().join('\u0000')===[...ids].sort().join('\u0000'))return false;}}
  return true;
 }
 function rowKey(row){const title=row?.title??row?.line??row?.text??row?.name;return title==null?null:JSON.stringify([String(row.parentGroup||row.parent_group||''),String(title),String(row.type||row.costType||'')]);}
 function alignable(b,l,r,path){return !atomicArrays.has(path.at(-1))&&[b,l,r].every(a=>Array.isArray(a)&&a.every(isObject)&&a.every(x=>rowKey(x)!==null)&&new Set(a.map(rowKey)).size===a.length);}
 function changed(before,after,path=[],out=[]){
  if(equal(before,after))return out;
  if(keyed(after)&&(before===undefined||keyed(before))){const a=new Map((before||[]).map(v=>[String(v.id),v])),b=new Map(after.map(v=>[String(v.id),v]));for(const id of new Set([...a.keys(),...b.keys()]))changed(a.get(id),b.get(id),[...path,{id}],out);}
  else if(indexedArray(before,after,before,path)){for(let i=0;i<after.length;i++)changed(before[i],after[i],[...path,i],out);}
  else if(alignable(before,after,before,path)){const a=new Map(before.map(v=>[rowKey(v),v])),b=new Map(after.map(v=>[rowKey(v),v]));for(const match of new Set([...a.keys(),...b.keys()]))changed(a.get(match),b.get(match),[...path,{match}],out);}
  else if(isObject(before)&&isObject(after)){for(const k of new Set([...Object.keys(before),...Object.keys(after)]))if(k!==META&&k!=='currentUser'&&k!=='selectedProjectId')changed(before[k],after[k],[...path,k],out);}
  else out.push({path,value:after});return out;
 }
 const compare=(a,b)=>(a?.at||0)-(b?.at||0)||(a?.seq||0)-(b?.seq||0)||String(a?.device||'').localeCompare(String(b?.device||''));
 function fields(v){return isObject(v?.[META]?.fields)?v[META].fields:{};}
 function bounded(map){return Object.fromEntries(Object.entries(map).filter(([,v])=>v&&Number.isFinite(v.at)&&v.at>0).sort((a,b)=>compare(b[1],a[1])).slice(0,4096));}
 function stamp(clocks,k,value){
  const prior=clocks[k];
  lastTime=Math.max(Date.now(),lastTime+1,(prior?.at||0)+1);
  clocks[k]={at:lastTime,seq:++sequence,device,hash:fingerprint(value)};
 }
 // An earlier save may take its snapshot while the user is still typing.
 // Timestamp just this field now. Do not walk all the jobs or their photos.
 let noteClocks=null;
 function captureSelectionNote(current,project){
  const id=String(project.id),k=key(['projects',{id},'selectionJobNotes']);
  const existing=fields(current);
  if(existing!==noteClocks){
   noteClocks={...existing};
   current[META]={version:1,fields:noteClocks};
  }
  const added=!Object.hasOwn(noteClocks,k);
  stamp(noteClocks,k,project.selectionJobNotes);
  if(added&&Object.keys(noteClocks).length>4096)current[META].fields=noteClocks=bounded(noteClocks);
  // Leave unrelated edits for capture(), without dating this note again at flush.
  const previous=observed?.projects?.find(p=>String(p.id)===id);
  if(previous)previous.selectionJobNotes=project.selectionJobNotes;
 }
 function capture(current,baseline){
  if(!isObject(current))return;
  const before=observed||data(baseline)||data(current),list=changed(before,data(current)),clocks={...fields(current)};
  for(const c of list)stamp(clocks,key(c.path),c.value);
  if(list.length)current[META]={version:1,fields:bounded(clocks)};
  observed=copy(data(current));
 }
 function clock(root,path,fallback=0){
  const clocks=fields(root);
  for(let n=path.length;n>=0;n--){const p=path.slice(0,n),stamp=clocks[key(p)];if(stamp&&stamp.hash===fingerprint(valueAt(root,p)))return stamp;}
  return {at:fallback,seq:0,device:''};
 }
 const memory=[],seen=new Set();let dbPromise=null,archiveTask=Promise.resolve();
 function recoveryDB(){if(dbPromise)return dbPromise;dbPromise=new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('Recovery storage unavailable')),1500);try{const r=indexedDB.open('jj-auto-sync-recovery-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('copies',{keyPath:'id'});r.onsuccess=()=>{clearTimeout(timer);resolve(r.result)};r.onerror=r.onblocked=()=>{clearTimeout(timer);reject(r.error||Error('Recovery storage unavailable'))}}catch(e){clearTimeout(timer);reject(e)}});dbPromise.catch(()=>{});return dbPromise;}
 function retain(conflicts,reason){
  if(!conflicts.length)return;
  const signature=fingerprint(conflicts);if(seen.has(signature))return;seen.add(signature);if(seen.size>100)seen.delete(seen.values().next().value);
  const record={id:Date.now()+'-'+Math.random().toString(36).slice(2),at:Date.now(),type:'jj-auto-sync-recovery',reason,conflicts:copy(conflicts)};memory.unshift(record);memory.length=Math.min(memory.length,10);
  archiveTask=archiveTask.catch(()=>{}).then(async()=>{const db=await recoveryDB();await new Promise((resolve,reject)=>{const tx=db.transaction('copies','readwrite'),s=tx.objectStore('copies');s.put(record);const r=s.getAllKeys();r.onsuccess=()=>r.result.sort().slice(0,Math.max(0,r.result.length-10)).forEach(k=>s.delete(k));tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});}).catch(()=>{});
 }
 function merge(base,local,incoming,options={}){
  const conflicts=[],clocks={...fields(incoming)},b=data(base),l=data(local),r=data(incoming);
  if(options.recovering&&!isObject(base)){if(!equal(l,r))retain([{path:[],base:undefined,local:l,remote:r,kept:'remote'}],'Recovered older device without a baseline');return copy(incoming);}
  function walk(b,l,r,path){
   if(equal(l,b))return copy(r);if(equal(r,b))return copy(l);if(equal(l,r))return copy(r);
   const localClock=clock(local,path,0),remoteClock=clock(incoming,path,options.remoteAt||0);
   // A removed record stays removed. Offline edits cannot silently resurrect it.
   if(b!==undefined&&(l===undefined||r===undefined)){
    conflicts.push({path,base:b,local:l,remote:r,kept:'removed'});const winner=l===undefined?localClock:remoteClock;if(winner.at)clocks[key(path)]={...winner,hash:fingerprint(undefined)};return undefined;
   }
   if(keyed(l)&&keyed(r)&&(b===undefined||keyed(b))){const maps=[b||[],l,r].map(a=>new Map(a.map(v=>[String(v.id),v]))),ids=[...new Set([...maps[2].keys(),...maps[1].keys()])];return ids.map(id=>walk(...maps.map(m=>m.get(id)),[...path,{id}])).filter(v=>v!==undefined);}
   if(indexedArray(b,l,r,path))return l.map((_,i)=>walk(b[i],l[i],r[i],[...path,i]));
   if(alignable(b,l,r,path)){const maps=[b,l,r].map(a=>new Map(a.map(v=>[rowKey(v),v]))),ids=[...new Set([...maps[2].keys(),...maps[1].keys()])];return ids.map(match=>walk(...maps.map(m=>m.get(match)),[...path,{match}])).filter(v=>v!==undefined);}
   if([b,l,r].every(a=>Array.isArray(a)&&a.every(v=>typeof v==='string'))){return [...new Set([...r,...l])].filter(v=>!b.includes(v)||l.includes(v)&&r.includes(v));}
   if(isObject(l)&&isObject(r)){const out={};for(const k of new Set([...Object.keys(b||{}),...Object.keys(l),...Object.keys(r)])){if(k===META||k==='currentUser'||k==='selectedProjectId')continue;const v=walk(b?.[k],l[k],r[k],[...path,k]);if(v!==undefined)out[k]=v;}return out;}
   const useLocal=compare(localClock,remoteClock)>0,stamp=useLocal?localClock:remoteClock,value=useLocal?l:r;conflicts.push({path,base:b,local:l,remote:r,kept:useLocal?'local':'remote'});if(stamp.at)clocks[key(path)]={...stamp,hash:fingerprint(value)};return copy(value);
  }
  const out=walk(b,l,r,[]);
  // Carry clocks for nonconflicting local edits too; each clock must match its value.
  for(const [k,v]of Object.entries(fields(local))){let path;try{path=JSON.parse(k)}catch{continue}if(v?.hash===fingerprint(valueAt(out,path))&&(!clocks[k]||compare(v,clocks[k])>0))clocks[k]=v;}
  if(isObject(out)&&Object.keys(clocks).length)out[META]={version:1,fields:bounded(clocks)};
  // A stale device snapshot is never authority to remove a live record. Preserve
  // the unsent copy separately and keep the server version in an unsafe recovery.
  if(options.recovering && Array.isArray(r?.projects) && r.projects.length){
   try{JJCheckJobSave(incoming,out);}
   catch(error){
    if(!['JJ001','JJ002'].includes(error.code))throw error;
    retain([{path:[],local:l,kept:'remote'}],'Device copy would remove saved records');
    setTimeout(()=>{if(typeof toast==='function')toast('Incomplete local data held in Recovery copies. Kept the live jobs.');},50);
    return copy(incoming);
   }
  }
  if(conflicts.length)retain(conflicts,options.recovering?'Automatic startup recovery':'Automatic cross-device merge');return out;
 }
 function rebaseLedger(base,desired,latest){
  function walk(b,l,r,path=[]){if(equal(l,b))return copy(r);if(equal(r,b)||equal(l,r))return copy(l);
   if(path.length===2&&['work','payments','workArchive'].includes(path[0]))throw Error('This work or payment changed while saving. The latest record has been loaded; your entries are kept.');
   if(isObject(l)&&isObject(r)){const out={};for(const k of new Set([...Object.keys(b||{}),...Object.keys(l),...Object.keys(r)])){const v=walk(b?.[k],l[k],r[k],[...path,k]);if(v!==undefined)out[k]=v;}return out;}
   if(['configs','companies'].includes(path[0])&&l!==undefined&&r!==undefined)return copy(l);
   throw Error('This work or payment changed while saving. The latest record has been loaded; your entries are kept.');
  }return walk(base,desired,latest);
 }
 function repaint(fn){repaintPending=fn;clearTimeout(repaintTimer);const tryPaint=()=>{if(!repaintPending)return;if(typeof cloudEditorActive==='function'&&cloudEditorActive()){repaintTimer=setTimeout(tryPaint,500);return;}const run=repaintPending;repaintPending=null;run();};tryPaint();}
 window.JJAutomaticSync={capture,captureSelectionNote,observe(value){observed=copy(data(value));},merge,rebaseLedger,repaint,flushRecovery:()=>archiveTask,async recoveryCopies(){try{const db=await recoveryDB();const stored=await new Promise((resolve,reject)=>{const r=db.transaction('copies').objectStore('copies').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return stored.sort((a,b)=>b.at-a.at)}catch{return copy(memory);}}};
 // Compatibility for earlier modules; saving never requires conflict approval.
 let paused='';
 window.JJSaveConflicts={check:()=>true,hasPending:()=>!!paused,find:()=>[],
  pause(message){paused=message||'An unexpected removal was blocked.';},
  review(){
   if(!paused)return;
   if(confirm(paused+'\n\nYour edits have not synced. Export a copy of this device before reviewing the missing records?'))void window.JJOperationsBackup?.export();
  }};
 document.getElementById('jj-review-save-conflicts')?.remove();document.getElementById('jj-save-conflict-dialog')?.remove();
})();
