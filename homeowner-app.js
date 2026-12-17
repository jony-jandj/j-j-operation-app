/* Homeowner choice intent queue. Confirmed records stay separate from pending taps. */
(()=>{'use strict';
 const pending=a=>['queued','saving','checking','failed'].includes(a.phase);
 const selectable=s=>['Pending','Recommended','Selected'].includes(s||'Pending');
 const group=i=>String(i.optionGroupId||i.id);
 const toggle=s=>s==='Selected'?'Pending':'Selected';
 window.JJHomeownerChoices={create(o){
  const attempts=new Map();let running=false,storageOK=true;
  try{
   const stored=JSON.parse(sessionStorage.getItem(o.key));
   for(const a of Array.isArray(stored)?stored:stored?[stored]:[]){
    if(typeof a.id!=='string'||!selectable(a.expected)||!selectable(a.target||toggle(a.expected)))continue;
    const sent=a.sent&&selectable(a.sent.expected)&&a.sent.target===toggle(a.sent.expected)?a.sent:{expected:a.expected,target:toggle(a.expected)};
    attempts.set(a.id,{id:a.id,expected:a.expected,target:a.target||toggle(a.expected),sent,phase:'queued',needsCheck:true});
   }
  }catch{}
  const entries=()=>[...attempts.values()];
  const find=id=>o.items().find(i=>String(i.id)===String(id));
  const hasPending=()=>entries().some(pending);
  const groupPending=k=>entries().some(a=>pending(a)&&find(a.id)&&group(find(a.id))===String(k));
  function persist(){try{const data=entries().filter(pending).map(({id,expected,target,sent})=>({id,expected,target,sent}));data.length?sessionStorage.setItem(o.key,JSON.stringify(data)):sessionStorage.removeItem(o.key);storageOK=true;}catch{storageOK=false;}}
  function notify(){persist();o.change?.();}
  function projected(){return o.items().map(i=>{const a=attempts.get(String(i.id));return a&&pending(a)?{...i,status:a.target,homeownerSelected:a.target==='Selected'}:i;});}
  function blocked(id){
   const item=find(id);if(!item)return false;
   return entries().some(a=>a.id!==String(id)&&a.phase==='failed'&&find(a.id)&&group(find(a.id))===group(item));
  }
  function eligible(a){
   if(a.phase!=='queued'||blocked(a.id))return false;
   const item=find(a.id);if(!item||a.target!=='Selected')return true;
   // Save a queued undo before choosing its replacement in a single-choice group.
   return o.rules()[group(item)]?.allowMultiple===true||!o.items().some(i=>String(i.id)!==a.id&&group(i)===group(item)&&i.status==='Selected'&&attempts.get(String(i.id))?.target==='Pending'&&pending(attempts.get(String(i.id))));
  }
  function choose(id){
   id=String(id);if(!o.ready()||blocked(id))return false;
   let a=attempts.get(id);if(a?.phase==='failed'){retry(id);return true;}
   const list=projected(),item=list.find(i=>String(i.id)===id);if(!item||!selectable(item.status))return false;
   if(item.status!=='Selected'&&o.rules()[group(item)]?.allowMultiple!==true&&list.some(i=>String(i.id)!==id&&group(i)===group(item)&&['Selected','Ordered','Received'].includes(i.status)))return false;
   if(!a||!pending(a)){a={id,expected:find(id).status||'Pending',target:toggle(item.status),phase:'queued'};attempts.set(id,a);}
   else a.target=toggle(item.status);
   notify();void kick();return true;
  }
  function accept(a,sent){
   const item=find(a.id);if(!item)throw Error('This selection is no longer available.');
   item.status=sent.target;item.homeownerSelected=sent.target==='Selected';o.confirm?.(item);
   a.expected=sent.target;a.sent=null;a.needsCheck=false;
   a.phase=a.target===sent.target?'saved':'queued';a.message='';notify();
  }
  function changed(a,message){a.phase='changed';a.message=message||'This selection changed. Review the current options.';a.sent=null;a.needsCheck=false;notify();}
  async function check(a,sent){
   a.phase='checking';notify();await o.verify();
   const item=find(a.id),status=item?.status||'Pending';
   if(item&&status===sent.target){accept(a,sent);return 'saved';}
   if(!item||status!==sent.expected){changed(a);return 'changed';}
   return 'unchanged';
  }
  function transient(e){return e instanceof TypeError||[408,425,429,500,502,503,504].includes(e.status)||['57014','55P03','40001','40P01','PGRST000','PGRST001','PGRST003'].includes(e.code)||/timed?\s*out|timeout|failed to fetch|fetch failed|network|load failed|connection (?:reset|lost|closed)/i.test(e.message||'');}
  async function save(a){
   try{
    if(a.needsCheck&&a.sent){if(await check(a,a.sent)!=='unchanged')return;a.sent=null;a.needsCheck=false;}
    const item=find(a.id),status=item?.status||'Pending';
    if(!item||!selectable(status)){changed(a);return;}
    if(status===a.target){a.phase='saved';a.sent=null;notify();return;}
    if(status!==a.expected){changed(a);return;}
    const sent={expected:status,target:toggle(status)};a.sent=sent;
    for(let n=0;n<2;n++){
     a.phase='saving';notify();
     try{await o.send(a.id,sent.expected);accept(a,sent);return;}
     catch(error){
      a.needsCheck=true;
      if(await check(a,sent)!=='unchanged')return;
      if(!transient(error)){a.phase='rejected';a.message=error.message||'This choice could not be saved. Please review it.';a.sent=null;a.needsCheck=false;notify();return;}
      if(n===1)throw error;
      // Nothing committed. A later tap can cancel this unsent change.
      if(a.target===sent.expected){a.phase='saved';a.sent=null;a.needsCheck=false;notify();return;}
     }
    }
   }catch(error){a.phase='failed';a.needsCheck=true;a.message='Not saved yet. Your choice is kept here. Retry save.';notify();}
  }
  async function kick(){
   if(running||!o.ready()||!o.canRun()||!entries().some(eligible))return;
   running=true;o.activity?.(true);
   try{let a;while(o.ready()&&o.canRun()&&(a=entries().find(eligible)))await save(a);}
   finally{running=false;o.activity?.(false);o.change?.();}
  }
  function retry(id){for(const a of entries())if(a.phase==='failed'&&(id===undefined||a.id===String(id))){a.phase='queued';a.needsCheck=true;}notify();void kick();}
  function summary(){const list=entries(),left=list.filter(pending),failed=left.filter(a=>a.phase==='failed');return {pending:left.length,failed:failed.length,running,storageOK,changed:list.filter(a=>['changed','rejected'].includes(a.phase)).length};}
  return {choose,retry,kick,entries,projected,hasPending,groupPending,blocked,summary,get running(){return running;}};
 }};
})();

const token=new URLSearchParams(location.hash.slice(1)).get('key')||'';
const client=window.supabase?.createClient('https://mrkvspqwqsmlnhrfllpx.supabase.co','sb_publishable_n5w6Q2b1nvsnOEcYZL2fsQ_u0gGltVk',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const $=id=>document.getElementById(id),msg=$('message'),editor=$('editor'),form=$('selectionForm');let editorOpenVersion=0;let lookupGeneration=0,lookupBusy=false;let readTask=null,readEpoch=0;let portalRules={};let portalRulesReady=false;let portalLoaded=false,portalLoadFailed=false,portalFresh=false;let choiceAttempt=null;let busy=false,reading=false,items=[],selectionGroups=[],editingId=null,editingOriginal=null,optionParentId=null,photo='',photoLoading=false,photoVersion=0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=u=>/^https?:\/\//i.test(u||'')?u:'';
const safeImage=u=>safe(u)||(/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(u||'')?u:'');
const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
// Keep confirmed records separate from immediate, pending homeowner choices.
const choiceQueue=JJHomeownerChoices.create({
 key:'jj-pending-homeowner-choice:'+token.slice(-24),items:()=>items,rules:()=>portalRules,
 ready:()=>portalRulesReady&&portalFresh,canRun:()=>!busy,
 send:async(id,expected)=>{const r=await JJPortalRead.request(client,'jj_selection_choose',{p_token:token,p_item:id,p_expected:expected},20000);if(r.error)throw Object.assign(Error(r.error.message),{code:r.error.code,status:r.status});},
 verify:async()=>{const {data}=await JJPortalRead.read(client,token,{force:true});if(!Array.isArray(data?.items))throw Error('Could not check saved choices.');items=data.items;selectionGroups=data.selectionGroups||[];},
 confirm:item=>{const key=optionGroupKey(item);if(portalRules[key])portalRules[key]={...portalRules[key],completed:false};},
 activity:active=>{if(active){readEpoch++;readTask=null;reading=false;}JJPortalRead.setWriting(active);},
 change:()=>{choiceAttempt=choiceQueue.entries().at(-1)||null;if(window.JJChoicePaint)JJChoicePaint();else render();paintChoiceSummary();}
});
function paintChoiceSummary(){
 const s=choiceQueue.summary();
 if(s.failed)msg.textContent=s.failed+' choice(s) not saved yet. Your choices are kept here; tap Retry save. You can keep choosing other items.';
 else if(s.pending)msg.textContent='Saving '+s.pending+' choice(s) in the background. You can keep choosing.'+(s.storageOK?'':' Keep this page open until saved.');
 else if(s.changed)msg.textContent='Some choices changed or could not be saved. Review the messages on those items.';
 else if(choiceQueue.entries().length)msg.textContent='All choices saved.';
}
function chooseItem(id,retry=false){return retry?choiceQueue.retry(id):choiceQueue.choose(id);}
window.addEventListener('beforeunload',e=>{if(choiceQueue.hasPending()){e.preventDefault();e.returnValue='';}});
window.addEventListener('online',()=>choiceQueue.retry());
function optionGroupKey(i){return i.optionGroupId||i.id}
function optionUnavailable(i){const key=optionGroupKey(i);return portalRules[key]?.allowMultiple!==true&&!['Selected','Ordered','Received'].includes(i.status)&&items.some(other=>other.id!==i.id&&optionGroupKey(other)===key&&['Selected','Ordered','Received'].includes(other.status))}
function renderItem(i){const selected=i.status==='Selected',unavailable=optionUnavailable(i),price=i.unitPrice!==null&&i.unitPrice!==undefined&&i.unitPrice!==''&&Number.isFinite(Number(i.unitPrice)),subtotal=Number(i.unitPrice)*Number(i.quantity||1),total=subtotal*(i.addTax?1.0825:1);return `<article class="${selected?'chosen':''}">${(JJProduct.image(i.image)||/^data:image\//.test(i.image||''))&&safeImage(i.image)?`<img loading="lazy" decoding="async" class="photo" onerror="this.remove()" referrerpolicy="no-referrer" src="${esc(safeImage(i.image))}" alt="${esc(i.title)}">`:''}<div class="card-body"><small>${esc(i.room)} · ${esc(i.category)}</small><h2>${esc(i.title)}${i.optionLabel?` <small class="option-label">${esc(i.optionLabel)}</small>`:''}</h2><p class="detail">${esc(i.description)}</p><small>${esc(i.vendor)} ${esc(i.model)}</small><p>Quantity: ${esc(i.quantity||1)}</p><div class="price">${price?money(total):'Price not set'}<small>${price?'Tax included':'J&J will add pricing'}</small></div><p><b>Purchased by:</b> ${esc(i.purchasedBy||'Not assigned')}</p><p class="${selected?'badge':''}">Status: ${unavailable?'Unavailable — another option is selected':esc(i.status||'Pending')}</p>${safe(i.url)?`<p><a href="${esc(safe(i.url))}" target="_blank" rel="noopener noreferrer">View product ↗</a></p>`:''}<div class="actions">${selected?`<button data-select="${esc(i.id)}" aria-pressed="true">Selected</button>`:unavailable?`<button disabled aria-disabled="true">Unavailable</button>`:`<button data-select="${esc(i.id)}" aria-pressed="false">Mark Selected</button>`}<button class="secondary" data-option="${esc(i.id)}">＋ Another option</button></div></div></article>`}

function render(){
 if(!portalLoaded){$('items').innerHTML='<p role="status">'+(portalLoadFailed?'Could not load your choices. Tap Refresh selections to try again.':'Loading your choices…')+'</p>';return;}
 const groups=new Map();items.forEach(i=>{const key=i.optionGroupId||i.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);});
 $('items').innerHTML=[...groups].map(([key,group])=>group.length>1?`<details class="option-group"><summary>${esc(group[0].optionGroupTitle||group[0].title||'Selection options')} <span>${group.length} options · tap to compare</span></summary><div class="option-group-items">${group.map(renderItem).join('')}</div></details>`:renderItem(group[0])).join('')||'<p>No selections yet. Use + Add Selection to add your first product.</p>';
}
async function refresh(silent=false,afterWrite=false){
 if((busy||choiceQueue.running)&&!afterWrite)return false;
 if(readTask)return readTask;
 if(!client){msg.textContent='Unable to connect. Check your connection and refresh.';return false;}
 if(!/^[a-f0-9]{64}$/.test(token)){msg.textContent='Open the private QR code or link provided by J&J.';return false;}
 const epoch=readEpoch,hadData=portalLoaded,hadRules=portalRulesReady;
 const beforeRules=JSON.stringify(portalRules);
 reading=true;portalLoadFailed=false;if(!hadData)render();
 readTask=(async()=>{
 const rulesResult=JJPortalRead.request(client,'jj_selection_rules',{p_token:token},8000,!afterWrite).catch(error=>({error}));
 const publish=data=>{portalLoaded=true;portalLoadFailed=false;items=data.items||[];selectionGroups=data.selectionGroups||[];

  $('job').textContent=data.jobName+' · Selections';$('refresh').hidden=false;$('newSelection').hidden=false;};
 try{
 // A restored copy can be checked by version; choosing still waits for fresh server validation.
 const result=await JJPortalRead.read(client,token,{force:afterWrite||!hadData||(!silent&&portalFresh),background:!afterWrite});
 const data=result.data;
 if(!Array.isArray(data?.items))throw Error('Incomplete selections response');
 if(epoch!==readEpoch)return false;
 // Show first-load products promptly; later refreshes publish one consistent update.
 if(!hadData){publish(data);msg.textContent='Your selections are loaded. Checking choice settings…';render();}
 const rules=await rulesResult;
 if(epoch!==readEpoch)return false;
 publish(data);portalFresh=true;
 if(rules.error){
  console.warn('Selection settings unavailable',rules.error.code||rules.error.message);
  if(!portalRulesReady)msg.textContent='Your selections are loaded. Choosing is temporarily unavailable. Tap Refresh selections to try again.';
  else if(!silent)msg.textContent=afterWrite?'Your choice is saved. Choice settings could not refresh; showing the last confirmed settings.':'Showing your selections with the last confirmed choice settings.';
 }else{
  portalRules=rules.data||{};portalRulesReady=true;
  if(!silent||!hadData||!hadRules)msg.textContent=afterWrite?'Saved. Your selections are up to date.':'Your selections are up to date.';
 }
 // Avoid replacing the buttons under the homeowner's finger on unchanged polling.
 if(!silent||!hadData||!result.unchanged||beforeRules!==JSON.stringify(portalRules)||hadRules!==portalRulesReady)render();
 else window.JJGroupNotes?.poll(document.querySelector('[data-customer-items]'));
 void choiceQueue.kick();paintChoiceSummary();
 return true;
 }catch(e){if(epoch!==readEpoch)return false;portalLoadFailed=true;if(/link unavailable|invalid.*link|link.*expired|revoked/i.test(e.message||'')){portalFresh=false;portalLoaded=false;window.JJGroupNotes?.forget();items=[];selectionGroups=[];void window.JJHomeownerCache?.forget(token);}$('refresh').hidden=false;if(!silent||!hadData)msg.textContent=portalLoaded&&!portalFresh?'Showing previously loaded selections. Connect and tap Refresh selections to check the latest choices.':'Could not load the latest selections. Tap Refresh selections to try again.';return false;}
 finally{if(epoch===readEpoch){reading=false;readTask=null;if(!portalLoaded)render();}}
 })();return readTask;
}
// Add-only background uploads never hold the global choice lock.
let addQueueTask=null,addSyncTimer;
function getAddQueue(){
 if(!addQueueTask){
  const panel=JJBackgroundAdds.panel($('message').parentElement,{onSaved(){
   clearTimeout(addSyncTimer);addSyncTimer=setTimeout(()=>{if(!busy)refresh(true);},300);
  }});
  // Keep upload progress directly above the product list, including on phones.
  $('items').before(document.querySelector('.jj-upload-progress'));
  addQueueTask=JJBackgroundAdds.create({scope:'homeowner:'+token,canSend:()=>!busy&&!choiceQueue.running&&portalFresh,
   onChange:panel.onChange,
   enrich:async payload=>{
    if(!payload.url)return {};
    let timer;try{
     const details=await Promise.race([Promise.resolve(window.JJProduct?.lookup(payload.url)).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1500);})]);
     const extra={};for(const [key,max] of [['title',200],['vendor',200],['model',200],['description',4000]])if(details?.[key])extra[key]=String(details[key]).slice(0,max);
     if(!payload.category&&details?.category)extra.category=String(details.category).slice(0,100);
     if(!payload.image&&safe(details?.image))extra.image=safe(details.image);
     return extra;
    }finally{clearTimeout(timer);}
   },
   send:async(payload,id)=>{
    const result=await JJPortalRead.request(client,'jj_portal_add_once',{p_token:token,p_request_id:id,p_item:payload},20000);
    if(result.error)throw Object.assign(new Error(result.error.code==='PGRST202'?'Adding needs an app update. Your entry is kept here; contact J&J.':result.error.message),{code:result.error.code,status:result.status});
    if(result.data?.saved!==true)throw Error('The server did not confirm this upload. Tap Retry upload.');
   }
  }).then(queue=>{panel.setQueue(queue);return queue;}).catch(error=>{panel.remove();addQueueTask=null;throw error;});
 }
 return addQueueTask;
}
function showPhoto(){photo=safeImage(photo);$('preview').src=photo;$('preview').hidden=!photo;}
function addAnotherOption(id){const base=items.find(i=>String(i.id)===String(id));if(!base)return;optionParentId=id;openEditor(null);}
async function openEditor(id=null){
 if(id&&!portalFresh){msg.textContent='Wait for the latest selections before editing.';return;}
 const opening=++editorOpenVersion;
 if(id===null){const parentId=optionParentId;optionParentId=null;window.JJSimpleAdd.open({background:!!window.JJBackgroundAdds,title:parentId===null?'Add Selection':'Add Option',onSave:async (data,context)=>{if(parentId!==null){const parent=items.find(i=>String(i.id)===String(parentId));if(!parent)throw Error('This selection changed. Close and try again.');data.optionGroupId=parent.optionGroupId||parent.id;data.optionGroupTitle=parent.optionGroupTitle||parent.title;data.optionLabel='Another option';data.room=parent.room||'';data.category=parent.category||data.category;}if(window.JJBackgroundAdds)return (await getAddQueue()).enqueue(data,context.requestId);return write('add',data,context.requestId);}});return;}

 try{await JJPortalRead.ensurePhoto(id);if(opening!==editorOpenVersion)return;}catch(e){if(opening===editorOpenVersion)msg.textContent=e.message;return;}
 const item=id===null?{}:items.find(i=>String(i.id)===String(id));if(!item)return;lookupGeneration++;lookupBusy=false;$('lookupMessage').textContent='Update the link to fill product details. Pricing stays with J&J.';editingId=id;editingOriginal=JSON.parse(JSON.stringify(item));form.reset();photoVersion++;photoLoading=false;
 for(const name of ['title','room','category','vendor','model','quantity','url','description'])form.elements[name].value=item[name]??(name==='quantity'?1:'');
 const status=item.status||'Pending';form.elements.status.innerHTML=['Pending','Selected',...(!['Pending','Selected'].includes(status)?[status]:[])].map(s=>`<option>${esc(s)}</option>`).join('');form.elements.status.value=status;form.elements.status.disabled=true;form.elements.status.title='Use Choose this or Undo on the product card to change your choice.';
 photo=item.image||'';$('photoUrl').value=safe(photo);showPhoto();$('editorMessage').textContent='';$('editorTitle').textContent=id===null?'Add Selection':'Edit Selection';$('saveSelection').textContent=id===null?'Add Selection':'Save changes';editor.showModal();form.elements.title.focus();
}
function closeEditor(){if(!busy){editorOpenVersion++;photoVersion++;optionParentId=null;editor.close();$('newSelection').focus();}}
async function write(action,item,requestId=null){
 if(action==='edit'&&!portalFresh){msg.textContent='Wait for the latest selections before editing.';return false;}if(action==='select')return chooseItem(item.id);if(choiceQueue.hasPending()){ $('editorMessage').textContent='Your choices are still saving. Please wait before editing product details.';return false;}if(busy)return false;if(action==='select'&&!portalRulesReady){msg.textContent='Tap Refresh selections before choosing.';return false;}busy=true;readEpoch++;readTask=null;reading=false;
 const disabled=[...document.querySelectorAll('button')].map(b=>[b,b.disabled]);
 disabled.forEach(([b])=>b.disabled=true);msg.textContent='Saving your change…';$('editorMessage').textContent='Saving…';
 try{
 const {error}=action==='add'
  ?await JJPortalRead.request(client,'jj_portal_add_once',{p_token:token,p_request_id:requestId||crypto.randomUUID(),p_item:item})
  :action==='select'?await JJPortalRead.request(client,'jj_selection_choose',{p_token:token,p_item:item.id,p_expected:item.expectedStatus}):await JJPortalRead.request(client,'jj_portal_write',{p_token:token,p_action:action,p_item:item});
 if(error){if(error.code==='PGRST202')throw Error('Adding is being updated. Please contact J&J and keep this window open.');throw error;}
 const confirmed=await refresh(false,true);
 if(!confirmed)msg.textContent='Change sent. Refresh to confirm the saved result before making another choice.';
 return confirmed;
 }catch(e){msg.textContent=e.message||'Could not save. Please try again.';$('editorMessage').textContent=msg.textContent;return false;}
 finally{busy=false;disabled.forEach(([b,wasDisabled])=>{if(b.isConnected)b.disabled=wasDisabled});render();}
}
$('retryChoice')?.addEventListener('click',()=>choiceQueue.retry());
$('items').addEventListener('click',e=>{const edit=e.target.closest('[data-edit]'),opt=e.target.closest('[data-option]'),b=e.target.closest('[data-select]');if(edit)openEditor(edit.dataset.edit);if(opt)addAnotherOption(opt.dataset.option);const retry=e.target.closest('[data-choice-retry]');if(retry){chooseItem(retry.dataset.choiceRetry,true);return;}if(b&&!b.disabled&&!busy){const i=items.find(i=>String(i.id)===b.dataset.select);if(i&&['Pending','Recommended','Selected'].includes(i.status||'Pending'))write('select',{id:b.dataset.select,expectedStatus:i.status||'Pending'});}});
form.addEventListener('submit',async e=>{e.preventDefault();if(lookupBusy){$('editorMessage').textContent='Please wait for product details to finish loading.';return;}if(photoLoading){$('editorMessage').textContent='Please wait for the photo to finish loading.';return;}const data=Object.fromEntries(new FormData(form));delete data.purchasedBy;data.status=editingOriginal?.status||'Pending';data.image=photo;if(editingId!==null){data.id=editingId;data.expected=editingOriginal;}else if(optionParentId!==null){const parent=items.find(i=>String(i.id)===String(optionParentId));data.optionGroupId=parent?.optionGroupId||parent?.id;data.optionGroupTitle=parent?.optionGroupTitle||parent?.title;data.optionLabel='Another option';}if(await write(editingId===null?'add':'edit',data)) {optionParentId=null;closeEditor();}});
$('photoFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;const version=++photoVersion;photoLoading=true;$('editorMessage').textContent='Loading photo…';
 try{if(file.size>25000000)throw Error('Choose a photo smaller than 25 MB.');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)});const img=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('This photo format could not be opened. Try JPG or PNG.'));im.src=data});const scale=Math.min(1,1200/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const resized=canvas.toDataURL('image/jpeg',.78);if(resized.length>850000)throw Error('Photo is too detailed. Choose a smaller image.');if(version!==photoVersion)return;photo=resized;$('photoUrl').value='';showPhoto();$('editorMessage').textContent='Photo ready.';
 }catch(e){if(version===photoVersion)$('editorMessage').textContent=e.message||'Could not read photo.';}finally{if(version===photoVersion)photoLoading=false;}
};
$('photoUrl').onchange=()=>{photoVersion++;photoLoading=false;photo=safe($('photoUrl').value.trim());showPhoto();};$('removePhoto').onclick=()=>{photoVersion++;photoLoading=false;photo='';$('photoFile').value='';$('photoUrl').value='';showPhoto();};
let view=localStorage.getItem('jj-homeowner-view')==='list'?'list':'cards';
function setView(value){view=value;$('items').classList.toggle('list',value==='list');$('cardView').setAttribute('aria-pressed',value==='cards');$('listView').setAttribute('aria-pressed',value==='list');localStorage.setItem('jj-homeowner-view',value);}
$('cardView').onclick=()=>setView('cards');$('listView').onclick=()=>setView('list');setView(view);
async function fillLink(){
 const url=safe(form.elements.url.value.trim());if(!url){$('lookupMessage').textContent='Enter an http or https product link.';return;}
 const generation=++lookupGeneration;lookupBusy=true;const keys=['title','vendor','model','category','description'];const before=Object.fromEntries(keys.map(k=>[k,form.elements[k].value]));const oldPhoto=photo;
 $('lookupMessage').textContent='Reading product details…';
 const metadata=await JJProduct.lookup(url);if(generation!==lookupGeneration)return;lookupBusy=false;
 if(!editor.open||form.elements.url.value.trim()!==url)return;
 const values={...JJProduct.guess(url)};for(const [key,value] of Object.entries(metadata||{})){if(value!==''&&value!==null&&value!==undefined)values[key]=value;}
 for(const key of keys){if(values[key]&&form.elements[key].value===before[key])form.elements[key].value=values[key];}
 if(metadata?.image&&photo===oldPhoto&&!photoLoading){photo=metadata.image;showPhoto();$('photoUrl').value=photo;}
 $('lookupMessage').textContent=metadata?'Product details filled. Review before saving. Pricing remains unchanged and is managed by J&J.':'Retailer could not be read. Review the details inferred from the link; add missing information manually.';
}
$('fillLink').onclick=fillLink;form.elements.url.addEventListener('change',fillLink);
$('newSelection').onclick=()=>{openEditor();};$('closeEditor').onclick=closeEditor;$('cancelEditor').onclick=closeEditor;editor.addEventListener('cancel',e=>{if(busy)e.preventDefault();});$('refresh').onclick=()=>refresh();setInterval(()=>{if(!document.hidden&&!editor.open&&!document.querySelector('.jj-simple-add[open]')&&!busy)refresh(true)},8000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!editor.open&&!document.querySelector('.jj-simple-add[open]')&&!busy)refresh(true)});startHomeowner();


if(window.JJBackgroundAdds&&client&&/^[a-f0-9]{64}$/.test(token))getAddQueue().catch(e=>{msg.textContent=e.message;});

async function startHomeowner(){
 let started=false;const go=()=>{if(!started){started=true;void refresh();}};
 const timer=setTimeout(go,120);
 try{
  const cached=/^[a-f0-9]{64}$/.test(token)?await JJPortalRead.restore?.(client,token):null;
  if(cached&&!portalLoaded&&!portalFresh){items=cached.data.items||[];selectionGroups=cached.data.selectionGroups||[];portalLoaded=true;$('job').textContent=(cached.data.jobName||'Your job')+' · Selections';$('refresh').hidden=false;$('newSelection').hidden=false;msg.textContent='Showing previously loaded selections while checking for updates…';render();}
 }catch{}finally{clearTimeout(timer);go();}
}

