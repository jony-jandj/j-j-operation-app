/* Sync runs automatically. App updates wait for an idle, confirmed checkpoint. */
(()=>{'use strict';
 let syncing=null,reloadFlight=null,reloading=false,updateTimer=null;
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const editorOpen=()=>!!document.querySelector('dialog[open] form,.selection-modal-backdrop.open')||!!window.JJRequestWorkSaveGuard?.()||!!window.JJGroupNotes?.pending?.();
 function pending(){try{return !!(cloudSaveInFlight||cloudSaveQueued||window.JJTestWorkPay?.hasPendingEdits?.()||editorOpen()||cloudBaseState&&!matchesSharedState(state,cloudBaseState));}catch{return true;}}
 async function syncNow(){
  const button=document.getElementById('jj-save-refresh');
  const field=document.activeElement;if(['INPUT','TEXTAREA','SELECT'].includes(field?.tagName))field.blur();
  if(button){button.disabled=true;button.textContent='Syncing…';}
  try{
   if(window.JJSaveConflicts?.hasPending()){window.JJSaveConflicts.review();return false;}
   if(window.JJTestWorkPay?.flushEdits&&!await JJTestWorkPay.flushEdits())return false;
   if(typeof cloudClient==='undefined'||!cloudClient||cloudAccountChanged){toast('Sign in with your usual account to sync.');return false;}
   if(!cloudLoadedForUser){
    await window.JJSaveRecovery?.reconnect?.();
    if(!cloudLoadedForUser){toast('Could not reconnect yet. Keep this page open.');return false;}
   }
   if(cloudEditorActive()||window.JJGroupNotes?.pending?.()){toast('Finish or close the open editor before syncing.');return false;}
   // Join the current bounded request. A second click must not start a parallel
   // operation or report completion while the first save is still waiting.
   if(cloudSaveInFlight){
    while(cloudSaveInFlight)await wait(75);
    if(!cloudSaveQueued)return true;
    if(cloudRetryCount>0)return false;
   }
   if(!cloudSaveQueued && cloudBaseState && matchesSharedState(state,cloudBaseState)){
    if(cloudPollInFlight){while(cloudPollInFlight)await wait(75);return !cloudSaveQueued && !cloudSaveInFlight && document.getElementById('cloudStatus')?.textContent==='Live';}
    setCloudStatus('Checking for updates…','saving');
    return await pollCloudState();
   }
   saveState(false);
   clearTimeout(cloudSaveTimer);
   cloudRetryCount=0;
   await pushCloudState();
   return !cloudSaveQueued&&!cloudSaveInFlight;
  }finally{if(button?.isConnected){button.disabled=false;button.textContent='Sync now';}}
 }
 function sync(){
  if(!syncing)syncing=syncNow().then(async ok=>{
   if(ok)await window.JJTestWorkPay?.retryFailedRead?.();
   return ok;
  }).catch(error=>{console.warn('Manual sync failed',error);toast('Sync could not finish. Keep this page open and try again.');return false;}).finally(()=>{syncing=null});
  return syncing;
 }
 // Checked rows are local working selections, not unsaved cloud data.
 // Defer automatic reload only. Manual sync and editing should remain available.
 function activeBatch(){
  return (typeof selectedPOIds!=='undefined' && selectedPOIds.size>0) ||
    (typeof selectedEstimateRows!=='undefined' && selectedEstimateRows.size>0) ||
    (typeof selectedEstimatePORows!=='undefined' && selectedEstimatePORows.size>0) ||
    !!document.querySelector('dialog[open],.po-row-select:checked,[data-po-id]:checked,[data-work-check]:checked,[data-sub-select]:checked,[data-jj-bulk-id]:checked,.estimate-select:checked,.estimate-po-check:checked');
 }
 async function updateWhenIdle(){
  clearTimeout(updateTimer);
  if(activeBatch()||editorOpen()||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||pending()){
   updateTimer=setTimeout(()=>void reload(true),2000);return false;
  }
  if(!cloudLoadedForUser||!cloudBaseState)return false;
  if(window.JJLocalBackup&&!await JJLocalBackup.pending){updateTimer=setTimeout(()=>void reload(true),5000);return false;}
  try{await window.JJSaveRecovery?.flush?.();}
  catch(error){console.warn('App update deferred until the recovery backup is available',error);return false;}
  // Another edit may have started while the device backup was writing.
  if(!cloudLoadedForUser||activeBatch()||pending()||cloudEditorActive()||window.JJSaveRecovery?.hasPending?.()){
   updateTimer=setTimeout(()=>void reload(true),2000);return false;
  }
  reloading=true;location.reload();return true;
 }
 function reload(automatic=false){if(!automatic)return sync();if(!reloadFlight)reloadFlight=updateWhenIdle().finally(()=>{reloadFlight=null});return reloadFlight;}
 function mount(){const actions=document.querySelector('.operations-header .header-actions');if(!actions||document.getElementById('jj-save-refresh'))return;const b=document.createElement('button');b.id='jj-save-refresh';b.type='button';b.className='btn btn-light';b.textContent='Sync now';b.title='Changes save automatically; check for the latest changes';b.onclick=()=>void sync();actions.append(b);}
 window.JJSaveRefresh={reload,sync,pending};
 window.addEventListener('beforeunload',e=>{if(reloading)return;const field=document.activeElement;if(['INPUT','TEXTAREA','SELECT'].includes(field?.tagName))field.blur();if(!pending())return;try{persistStateLocally()}catch{}e.preventDefault();e.returnValue='';});
 window.addEventListener('load',mount);mount();if(window.jjAppUpdateReady)void reload(true);
})();
