/* Sync runs automatically. App updates wait for an idle, confirmed checkpoint. */
(()=>{'use strict';
 let syncing=null,reloadFlight=null,reloading=false,updateTimer=null;
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const editorOpen=()=>!!document.querySelector('dialog[open] form,.selection-modal-backdrop.open')||!!window.JJRequestWorkSaveGuard?.();
 function pending(){try{return !!(cloudSaveInFlight||cloudSaveQueued||window.JJTestWorkPay?.hasPendingEdits?.()||editorOpen()||cloudBaseState&&!cloudValuesEqual(sharedCloudState(state),cloudBaseState));}catch{return false;}}
 async function syncNow(){
  const button=document.getElementById('jj-save-refresh');
  const field=document.activeElement;if(['INPUT','TEXTAREA','SELECT'].includes(field?.tagName))field.blur();
  if(button){button.disabled=true;button.textContent='Syncing…';}
  try{
   if(window.JJTestWorkPay?.flushEdits&&!await JJTestWorkPay.flushEdits())return false;
   if(typeof cloudClient==='undefined'||!cloudClient||!cloudLoadedForUser){toast('Your device copy is kept. Reconnect or sign in to sync across devices.');return false;}
   saveState(false);clearTimeout(cloudSaveTimer);cloudRetryCount=0;
   const operation=(async()=>{while(cloudSaveInFlight)await wait(50);await pushCloudState();})();
   await Promise.race([operation,wait(12000)]);
   return !cloudSaveQueued&&!cloudSaveInFlight;
  }finally{if(button?.isConnected){button.disabled=false;button.textContent='Sync now';}}
 }
 function sync(){if(!syncing)syncing=syncNow().finally(()=>{syncing=null});return syncing;}
 async function updateWhenIdle(){
  clearTimeout(updateTimer);
  if(editorOpen()||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||pending()){
   if(!editorOpen()&&cloudSaveQueued&&!cloudSaveInFlight&&cloudLoadedForUser)queueCloudSave();
   updateTimer=setTimeout(()=>void reload(true),2000);return false;
  }
  if(!cloudLoadedForUser||!cloudBaseState)return false;
  if(window.JJLocalBackup&&!await JJLocalBackup.pending){updateTimer=setTimeout(()=>void reload(true),5000);return false;}
  await window.JJSaveRecovery?.flush?.();reloading=true;location.reload();return true;
 }
 function reload(automatic=false){if(!automatic)return sync();if(!reloadFlight)reloadFlight=updateWhenIdle().finally(()=>{reloadFlight=null});return reloadFlight;}
 function mount(){const actions=document.querySelector('.operations-header .header-actions');if(!actions||document.getElementById('jj-save-refresh'))return;const b=document.createElement('button');b.id='jj-save-refresh';b.type='button';b.className='btn btn-light';b.textContent='Sync now';b.title='Changes save automatically; check for the latest changes';b.onclick=()=>void sync();actions.append(b);}
 window.JJSaveRefresh={reload,sync,pending};
 window.addEventListener('beforeunload',e=>{if(reloading)return;const field=document.activeElement;if(['INPUT','TEXTAREA','SELECT'].includes(field?.tagName))field.blur();if(!pending())return;try{persistStateLocally()}catch{}e.preventDefault();e.returnValue='';});
 window.addEventListener('load',mount);mount();if(window.jjAppUpdateReady)void reload(true);
})();
