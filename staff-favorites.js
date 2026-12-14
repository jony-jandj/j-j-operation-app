/* Shared favorite preferences; never writes the job snapshot or purchase status. */
(() => {
 'use strict';
 const cache=new Map();
 let reading=false,writing=false;const generations=new Map();
 const current=()=>{try{return selectedProject()}catch{return null}};
 const client=()=>{try{return cloudClient}catch{return null}};
 const syncUser=()=>typeof cloudLoadedForUser==='undefined'||(typeof cloudAccountChanged!=='undefined'&&cloudAccountChanged)?null:cloudLoadedForUser;
 const selectionsActive=()=>!!document.querySelector('#selections.active');
 function entry(id){id=String(id);if(!cache.has(id))cache.set(id,{values:{},ready:false,error:''});return cache.get(id)}
 function statusColors(status){
  if(status==='Favorite')return ['#ede4ff','#54268a','#a984d8'];
  if(['Selected','Chosen','Ordered','Received'].includes(status))return ['#d9f2e3','#185c38','#72b58b'];
  if(['Pending','Recommended'].includes(status))return ['#f6e7b5','#694d0b','#c4a24f'];
  return ['#e8edf2','#435365','#a9b6c3'];
 }
 function paintStatusColor(node,status){const c=statusColors(status);['background','color','border-color'].forEach((key,n)=>node.style.setProperty(key,c[n],'important'));}
 function label(item,all,values){
  const status=item.status||'Pending';
  if(!['Pending','Recommended'].includes(status))return status;
  const group=String(item.optionGroupId||item.id);
  const multiple=window.JJGroupRules?.ready?.(current()?.id)&&window.JJGroupRules?.multiple?.(group);
  if(!multiple&&all.some(other=>String(other.id)!==String(item.id)&&String(other.optionGroupId||other.id)===group&&['Selected','Ordered','Received'].includes(other.status)))return 'Unavailable';
  return values[String(item.id)]===true?'Favorite':status;
 }
 function paint(){
  const project=current();if(!project)return;
  const data=entry(project.id),all=project.selections||[];
  document.querySelectorAll('#selections .selection-card').forEach(card=>{
   const id=card.dataset.staffSelection||card.querySelector('[data-jj-bulk-id]')?.dataset.jjBulkId;
   const item=all.find(i=>String(i.id)===String(id));if(!item)return;
   const actions=card.querySelector('.selection-card-actions');if(!actions)return;
   actions.querySelectorAll('a,button').forEach(action=>{
    if(action.hasAttribute('data-staff-favorite'))return;
    const text=action.textContent.trim();
    if(!/^View product/i.test(text)&&text!=='Edit')return;
    action.style.cssText='display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;min-height:32px!important;padding:6px 11px!important;border:1px solid #c9d2de!important;border-radius:8px!important;background:#f4f6f9!important;color:#14234a!important;font-size:12px!important;font-weight:650!important;line-height:1.2!important;text-decoration:none!important;box-shadow:none!important;white-space:nowrap!important;cursor:pointer';
   });
   const photo=card.querySelector('.selection-photo');if(!photo)return;
   photo.style.position='relative';
   let button=card.querySelector('[data-staff-favorite]');
   if(!button){button=document.createElement('button');button.type='button';button.dataset.staffFavorite=String(id);photo.appendChild(button)}
   const yes=data.values[String(id)]===true;
   const text=yes?'★':'☆';if(button.textContent!==text)button.textContent=text;
   button.setAttribute('aria-pressed',String(yes));button.setAttribute('aria-label',(yes?'Remove favorite: ':'Favorite: ')+(item.title||'Selection'));
   button.disabled=!data.ready||writing||!syncUser();
   button.title=data.error||(data.ready?'Shared with homeowner':'Loading shared favorites…');
   button.style.cssText='position:absolute!important;right:10px!important;bottom:10px!important;top:auto!important;z-index:3!important;display:grid!important;place-items:center!important;width:40px!important;height:40px!important;min-height:40px!important;padding:0!important;border:1px solid #b59a62!important;border-radius:50%!important;box-shadow:0 2px 7px #10243724!important;background:'+(yes?'#e1bf6c':'#fffaf0')+'!important;color:#14234a!important;font-size:28px!important;font-weight:650!important;line-height:1!important;cursor:pointer';
   const badge=card.querySelector('.selection-photo-status');
   if(badge){const text=label(item,all,data.values);if(badge.textContent!==text)badge.textContent=text;paintStatusColor(badge,text);}
  });
  let message=document.getElementById('jjStaffFavoriteMessage');
  if(!message){const section=document.getElementById('selections');if(!section)return;message=document.createElement('p');message.id='jjStaffFavoriteMessage';message.setAttribute('role','status');section.appendChild(message)}
  const text=data.error||(writing?'Saving favorite…':'');if(message.textContent!==text)message.textContent=text;
 }
 async function favoriteRequest(db,args){
  const controller=new AbortController();let timer,query=db.rpc('jj_portal_favorites',args);
  if(query.abortSignal)query=query.abortSignal(controller.signal);
  try{return await Promise.race([Promise.resolve(query),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Favorites took too long to respond. Please try again.'));},12000);})]);}
  finally{clearTimeout(timer);}
 }
 async function refresh(force=false){
  const user=syncUser();
  if(!user||reading||writing||document.hidden||!selectionsActive())return;
  const project=current(),db=client();if(!project||!db)return;
  const id=String(project.id),data=entry(id),generation=generations.get(id)||0;
  if(!force&&data.retryAfter>Date.now())return;
  reading=true;
  try{
   const result=await favoriteRequest(db,{p_job:id});
   if(result.error)throw result.error;
   if(user!==syncUser()||generation!==(generations.get(id)||0))return;
   data.values=result.data||{};data.ready=true;data.error='';data.retryAfter=0;
  }catch(error){
   if(user!==syncUser()||generation!==(generations.get(id)||0))return;
   // A job without a portal link cannot have shared favorites. Retry on re-entry or after a minute.
   if(error?.message==='Open the current homeowner link to use favorites.')data.retryAfter=Date.now()+60000;
   data.error=data.ready?'Shared favorites could not refresh. Showing the last saved favorites.':'Shared favorites could not load. Make sure this job has a homeowner link, then refresh.';
  }finally{
   reading=false;paint();
   if(user!==syncUser()||String(current()?.id)!==id)setTimeout(refresh,0);
  }
 }
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-staff-favorite]');if(!button||button.disabled)return;
  const project=current(),db=client(),user=syncUser();if(!project||!db||!user||writing)return;
  const id=String(project.id),itemId=button.dataset.staffFavorite,data=entry(id);
  if(!data.ready||!(project.selections||[]).some(i=>String(i.id)===itemId))return;
  const previous=data.values[itemId]===true;generations.set(id,(generations.get(id)||0)+1);writing=true;data.error='';paint();
  try{const result=await favoriteRequest(db,{p_job:id,p_item:itemId,p_favorite:!previous,p_expected:previous});if(user!==syncUser())return;if(result.error)throw result.error;data.values=result.data||{};data.ready=true;data.retryAfter=0;}
  catch(error){if(user===syncUser())data.error=error.message||'Favorite did not save. Try again.';}
  finally{writing=false;paint();if(user!==syncUser()||String(current()?.id)!==id)setTimeout(refresh,0)}
 });
 // Observe only replacement/addition of cards, not our own badge/button updates.
 const observer=new MutationObserver(records=>{
  if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('.selection-card,#selections')||n.querySelector?.('.selection-card'))))){paint();refresh()}
 });
 observer.observe(document.body,{childList:true,subtree:true});
 // Navigation can reuse existing cards, so their insertion alone is not an entry signal.
 const section=document.getElementById('selections');
 if(section)new MutationObserver(()=>refresh(true)).observe(section,{attributes:true,attributeFilter:['class']});
 window.addEventListener('focus',()=>refresh(true));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 paint();refresh();setInterval(refresh,8000);
})();

