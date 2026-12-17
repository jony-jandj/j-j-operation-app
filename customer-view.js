/* Customer-only rendering. Adapters retain the existing save paths. */
(() => {
'use strict';
window.JJCustomerView={mount(host,adapter){
 host.classList.add('jj-customer-view');
 let customerTheme=localStorage.getItem('jj-customer-theme')||(document.documentElement.dataset.previewTheme==='night'?'night':'day');
 function applyTheme(){host.dataset.customerTheme=customerTheme;localStorage.setItem('jj-customer-theme',customerTheme);}
 applyTheme();
  const homeownerPage=/homeowner\.html$/i.test(location.pathname);
  let mode=homeownerPage?'all':localStorage.getItem('jj-ho-group-mode')==='all'?'all':'groups';
  let viewMode=localStorage.getItem('jj-ho-view-mode')==='list'?'list':'card';
  let activeCategory='All selections';
  let selectedOnly=false;
  // Homeowner visits always start expanded; the guided view remains available during the visit.
  let guided=!homeownerPage&&new URLSearchParams(location.hash.slice(1)).get('view')==='missing';
  let guidedKey=null;
  const groupKey=i=>String(i.optionGroupId||i.id);
  const rule=k=>adapter.getRules?.()?.[k]||{};
  const multi=k=>rule(k).allowMultiple===true;
  const decided=g=>multi(groupKey(g[0]))?rule(groupKey(g[0])).completed===true:g.some(i=>['Selected','Ordered','Received'].includes(i.status));
  function guideGroups(){
    const buckets=new Map();getItems().forEach(i=>{const k=groupKey(i);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i)});
    const order=new Map((adapter.getGroups?.()||[]).map((g,n)=>[String(g.id),n]));
    return [...buckets.entries()].sort((a,b)=>(order.get(a[0])??Infinity)-(order.get(b[0])??Infinity));
  }
  function setGuided(value){guided=value;guidedKey=null;selectedOnly=false;activeCategory='All selections';
    if(/homeowner\.html$/i.test(location.pathname)){const u=new URL(location.href),h=new URLSearchParams(u.hash.slice(1));value?h.set('view','missing'):h.delete('view');u.hash=h.toString();history.replaceState(null,'',u);}
  }
  function guidePanel(){
    host.querySelector('#jjMissingGuide')?.remove();if(!guided)return;
    const root=host.querySelector('[data-customer-items]');if(!root)return;
    if(adapter.isLoaded&&!adapter.isLoaded()){const p=document.createElement('section');p.id='jjMissingGuide';p.setAttribute('role','status');p.textContent=adapter.loadFailed?.()?'Could not load your choices. Tap Refresh selections to try again.':'Loading your choices…';root.before(p);return;}
    const groups=guideGroups(),missing=groups.filter(([,g])=>!decided(g)&&(multi(groupKey(g[0]))||g.some(i=>['Pending','Recommended'].includes(i.status||'Pending'))));
    if(!groups.some(([k])=>k===guidedKey))guidedKey=missing[0]?.[0]||null;
    const current=groups.find(([k])=>k===guidedKey),done=current&&decided(current[1]),saving=!!adapter.isSaving?.(),groupSaving=!!(current&&adapter.groupPending?.(guidedKey)),choiceReady=adapter.canChoose?.()!==false;
    const p=document.createElement('section');p.id='jjMissingGuide';p.setAttribute('aria-label','Choose your selections');
    p.innerHTML=`<h2>Still need your choice</h2><p role="status" aria-live="polite">${groupSaving||(!current&&adapter.backgroundSaving?.())?'Choices are saving in the background. You can go to the next group.':saving?'Saving your choice…':adapter.getChoice?.()?.phase==='failed'?'Retry your unconfirmed choice to continue.':!choiceReady?'Your products are available to view. Refresh selections before choosing.':done?'Your choice is saved ✓':missing.length?`${missing.length} ${missing.length===1?'choice':'choices'} left`:'You’re all done! All available choices are complete.'}</p><div class="jj830-actions"><button type="button" data-guide-all ${saving?'disabled':''}>View all selections</button>${current&&multi(guidedKey)&&!done?`<button type="button" data-guide-done ${saving||groupSaving||!choiceReady?'disabled':''}>Done with this group</button>`:''}${current?`<button type="button" data-guide-next ${saving?'disabled':''}>${done?(missing.length?'Next choice':'Finish'):'Skip for now'}</button>`:''}</div>`;
    p.style.cssText='padding:18px;margin:16px 0;border:1px solid #b59a62;border-radius:12px;background:var(--ho-panel);color:var(--ho-text)';
    root.before(p);p.onclick=async e=>{if(adapter.isSaving?.())return;if(e.target.closest('[data-guide-done]')){if(adapter.canChoose?.()===false)return;if(adapter.onGroupDone)await adapter.onGroupDone(guidedKey,update);return;}if(e.target.closest('[data-guide-all]'))setGuided(false);else if(e.target.closest('[data-guide-next]')){const at=missing.findIndex(([k])=>k===guidedKey);guidedKey=missing.length?missing[(at+1)%missing.length][0]:null;}else return;update();host.querySelector('#jjMissingGuide')?.scrollIntoView({block:'start',behavior:'smooth'});};
  }
  const openGroups=new Set();
  let favorites={},favoritesReady=false,favoriteBusy=false,favoriteReading=false,favoriteGeneration=0;
  const favoriteAccess=adapter.favoriteAccess;
  function favoriteMessage(text){const node=host.querySelector('[data-customer-message],#message');if(node)node.textContent=text;adapter.afterMessage?.();}
  function statusColors(status){
  if(status==='Favorite')return ['#ede4ff','#54268a','#a984d8'];
  if(['Selected','Chosen','Ordered','Received'].includes(status))return ['#d9f2e3','#185c38','#72b58b'];
  if(['Pending','Recommended'].includes(status))return ['#f6e7b5','#694d0b','#c4a24f'];
  return ['#e8edf2','#435365','#a9b6c3'];
 }
 function paintStatusColor(node,status){const c=statusColors(status);['background','color','border-color'].forEach((key,n)=>node.style.setProperty(key,c[n],'important'));}
 function displayStatus(i,all){
    const status=i.status||'Pending';
    if(status==='Selected')return 'Chosen';
    if(!['Pending','Recommended'].includes(status))return status;
    if(unavailable(i,all))return 'Unavailable';
    return favorites[String(i.id)]===true?'Favorite':status;
  }
  function paintFavoriteStatuses(){
    const all=getItems();const byId=new Map(all.map(i=>[String(i.id),i]));
    host.querySelectorAll('[data-selection-status]').forEach(b=>{
      const item=byId.get(b.dataset.selectionStatus);
      if(item){const status=displayStatus(item,all);b.textContent=status;paintStatusColor(b,status);}
    });
  }
  function paintFavorites(){paintFavoriteStatuses();host.querySelectorAll('[data-favorite]').forEach(b=>{const yes=favorites[b.dataset.favorite]===true;const i=getItems().find(i=>String(i.id)===b.dataset.favorite);b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label',(yes?'Remove favorite: ':'Favorite: ')+(i?.title||'Selection'));b.title=yes?'Remove favorite':'Save as a favorite';b.style.setProperty('background',yes?'#e1bf6c':'#fffaf0','important');b.style.setProperty('color','#14234a','important');b.querySelector('span').textContent=yes?'★':'☆';b.disabled=!favoritesReady||favoriteBusy||!!adapter.isSaving?.()||adapter.canFavorite?.()===false;});}
 async function favoriteRequest(db,args,background=false){
  if(window.JJPortalRead?.request)return window.JJPortalRead.request(db,'jj_portal_favorites',args,12000,background);
  const controller=new AbortController();let timer,query=db.rpc('jj_portal_favorites',args);
  if(query.abortSignal)query=query.abortSignal(controller.signal);
  try{return await Promise.race([Promise.resolve(query),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Favorites took too long to respond. Please try again.'));},12000);})]);}
  finally{clearTimeout(timer);}
 }
  async function loadFavorites(){
    if(!favoriteAccess||favoriteBusy||favoriteReading||adapter.isSaving?.()||adapter.backgroundSaving?.()||!host.isConnected)return;
    favoriteReading=true;const generation=favoriteGeneration;
    try{const {data,error}=await favoriteRequest(favoriteAccess.client,favoriteAccess.args,true);if(error)throw error;if(generation!==favoriteGeneration)return;favorites=data||{};favoritesReady=true;paintFavorites();}
    catch(e){if(generation!==favoriteGeneration||e.name==='AbortError')return;favoriteMessage(favoritesReady?'Favorites could not refresh. Showing the last saved favorites.':'Favorites could not load. Refresh to try again.');paintFavorites();}
    finally{favoriteReading=false;}
  }
  async function toggleFavorite(id){
    if(!favoriteAccess||!favoritesReady||favoriteBusy||adapter.canFavorite?.()===false)return;
    const previous=favorites[id]===true;favoriteGeneration++;favoriteBusy=true;paintFavorites();favoriteMessage('Saving favorite…');
    try{const {data,error}=await favoriteRequest(favoriteAccess.client,{...favoriteAccess.args,p_item:id,p_favorite:!previous,p_expected:previous});if(error)throw error;favorites=data||{};favoriteMessage(previous?'Favorite removed.':'Favorite saved.');}
    catch(e){favoriteMessage(e.message||'Could not save favorite. Please try again.');}
    finally{favoriteBusy=false;paintFavorites();host.querySelectorAll('[data-favorite]').forEach(b=>{if(b.dataset.favorite===id)b.focus({preventScroll:true})});}
  }
  const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safe=u=>/^https?:\/\//i.test(String(u||''))?String(u):'';
  const img=u=>safe(u)||(/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(String(u||''))?String(u):'');
  const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v||0));
  const getItems=adapter.getItems;

  function cat(i){const c=String(i?.category||'').trim();if(!c)return'Other';if(/tile|flooring/i.test(c))return'Tile';if(/plumb|faucet|shower|toilet|drain|tub/i.test(c))return'Plumbing';if(/vanit/i.test(c))return'Vanities';if(/light|electric/i.test(c))return'Lighting';if(/door/i.test(c))return'Doors / Hardware';if(/hardware/i.test(c))return'Hardware';if(/cabinet|storage/i.test(c))return'Cabinetry';return c}
  function unavailable(i,all){const key=String(i.optionGroupId||i.id);return !multi(key)&&!['Selected','Ordered','Received'].includes(i.status)&&all.some(o=>String(o.id)!==String(i.id)&&String(o.optionGroupId||o.id)===key&&['Selected','Ordered','Received'].includes(o.status))}

  function styles(){if(document.getElementById('jjCustomer830Style'))return;const s=document.createElement('style');s.id='jjCustomer830Style';s.textContent=`.jj-customer-view .jj-ho-budget{display:flex;flex-wrap:wrap;gap:12px 24px;padding:12px 16px;background:#f8f5ed;border-top:1px solid #e6dfcf;font-size:12px;overflow-wrap:anywhere}.jj-ho-budget span{display:flex;flex-direction:column;gap:4px;min-width:0}.jj-ho-budget small{margin:0;color:#687587;font-size:11px}.jj-ho-budget strong{font-size:15px;color:#14234a}.jj-customer-view{background:#f4f6f9!important;color:#14234a!important;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif!important}.jj-customer-view>header{height:58px!important;display:flex!important;align-items:center!important;padding:0 28px!important;background:#14234a!important;color:#fff!important;font-size:13px!important;font-weight:850!important}.jj-customer-view{max-width:1280px!important;padding:28px 28px 56px!important}.jj-customer-view #job{margin:0!important;font-size:30px!important;font-weight:950!important;letter-spacing:-.5px!important}.jj-customer-view #job+p{margin:7px 0 0!important;color:#667386!important;font-size:13px!important;max-width:760px!important}.jj-customer-view #message{margin:16px 0!important;padding:10px 13px!important;border:1px solid #e0d7c3!important;border-radius:9px!important;background:#fff8e9!important;color:#65532e!important;font-size:12px!important}.jj-customer-view .toolbar{justify-content:flex-end!important;margin:0 0 14px!important}.jj-customer-view .toolbar button{min-height:38px!important;padding:8px 12px!important;font-size:11px!important;font-weight:850!important}.jj-customer-view #newSelection{background:#b59a62!important;color:#14234a!important}.jj-customer-view .actions[aria-label="Selections view"],.jj-customer-view #jjHOGroupToolbarV82,.jj-customer-view #jjCustomerControls827,.jj-customer-view #jjCustomerControls829{display:none!important}.jj-customer-view #jjCustomer830{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:18px 0 16px}.jj-customer-view .jj830-left,.jj-customer-view .jj830-right,.jj-customer-view .jj830-cats{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.jj-customer-view .jj830-seg{display:flex;gap:4px;padding:4px;border:1px solid #dce2e9;border-radius:10px;background:#fff}.jj-customer-view #jjCustomer830 button{min-height:36px!important;padding:8px 11px!important;border:1px solid transparent!important;border-radius:8px!important;background:transparent!important;color:#526174!important;font-size:11px!important;font-weight:900!important}.jj-customer-view #jjCustomer830 button[aria-pressed="true"]{background:#14234a!important;color:#fff!important}.jj-customer-view .jj830-cat{border:1px solid #dce2e9!important;border-radius:999px!important;background:#fff!important;padding:8px 13px!important}.jj-customer-view .jj830-cat[aria-pressed="true"]{background:#14234a!important;border-color:#14234a!important;color:#fff!important}.jj-customer-view .jj830-view{width:38px!important;min-width:38px!important;padding:6px!important;font-size:17px!important}.jj-customer-view [data-customer-items]{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(min(100%,285px),1fr))!important;gap:16px!important;align-items:start!important}.jj-customer-view [data-customer-items].jj830-list{grid-template-columns:1fr!important}.jj-customer-view .jj830-group{grid-column:1/-1;border:1px solid #d9e0e8;border-radius:13px;background:#fff;overflow:hidden;box-shadow:0 3px 10px rgba(20,35,74,.05)}.jj-customer-view .jj830-group-head{display:flex;align-items:center;gap:10px;min-height:58px;padding:12px 14px;border-left:5px solid #b59a62;background:linear-gradient(90deg,#f8f3e9 0,#fff 45%)}.jj-customer-view .jj830-group-toggle{flex:1!important;text-align:left!important;background:transparent!important;color:#14234a!important;border:0!important;padding:0!important;min-height:34px!important;font-size:13px!important;font-weight:950!important;text-transform:uppercase}.jj-customer-view .jj830-count{color:#6b7788;font-size:10px;font-weight:800}.jj-customer-view .jj830-add{min-height:34px!important;padding:7px 10px!important;border:1px solid #d8dee7!important;border-radius:8px!important;background:#fff!important;color:#14234a!important;font-size:10px!important;font-weight:900!important}.jj-customer-view .jj830-group-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,285px),1fr));gap:16px;padding:14px;background:#f8fafc}.jj-customer-view .jj830-group.collapsed .jj830-group-items{display:none}.jj-customer-view .jj830-list .jj830-group-items{grid-template-columns:1fr}.jj-customer-view .jj830-card{min-width:0;overflow:hidden;border:1px solid #d9e0e8;border-radius:12px;background:#fff;box-shadow:0 2px 8px rgba(20,35,74,.045)}.jj-customer-view .jj830-card.chosen{border:2px solid #4c8a68}.jj-customer-view .jj830-photo{position:relative;height:210px;background:#f0f2f5}.jj-customer-view .jj830-photo img{width:100%;height:100%;object-fit:contain;display:block}.jj-customer-view .jj830-placeholder{height:100%;display:grid;place-items:center;color:#8792a1;font-size:11px}.jj-customer-view .jj830-status{position:absolute;left:10px;top:10px;z-index:2;padding:6px 8px;border:1px solid #e7d8b4;border-radius:999px;background:#fff9e9;color:#71591e;font-size:9px;font-weight:950}.jj-customer-view .chosen .jj830-status{border-color:#b9d9c6;background:#edf7f1;color:#2b6d48}.jj-customer-view .jj830-body{padding:16px}.jj-customer-view .jj830-catline{margin-bottom:7px;color:#6b7788;font-size:9px;font-weight:950;letter-spacing:.7px;text-transform:uppercase}.jj-customer-view .jj830-card h2{margin:0 0 6px!important;font-size:16px!important;line-height:1.3!important;font-weight:900!important}.jj-customer-view .jj830-vendor{margin-bottom:10px;color:#687587;font-size:10px}.jj-customer-view .jj830-detail{margin:0 0 12px;color:#4f5b6c;font-size:12px;line-height:1.45;white-space:pre-wrap}.jj-customer-view .jj830-price-row{display:flex;justify-content:space-between;gap:12px;align-items:end;padding-top:12px;border-top:1px solid #eef1f4}.jj-customer-view .jj830-price{font-size:19px;font-weight:950}.jj-customer-view .jj830-price small{display:block;margin:2px 0 0!important;color:#7b8796;font-size:9px;font-weight:650}.jj-customer-view .jj830-buyer{text-align:right;color:#6b7788;font-size:9px}.jj-customer-view .jj830-buyer b{display:block;color:#14234a;font-size:11px}.jj-customer-view .jj830-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.jj-customer-view .jj830-actions button,.jj-customer-view .jj830-actions a{min-height:34px!important;padding:7px 10px!important;border:1px solid #d8dee7!important;border-radius:8px!important;background:#fff!important;color:#14234a!important;font-size:10px!important;font-weight:900!important;text-decoration:none!important;display:inline-flex;align-items:center}.jj-customer-view .jj830-actions button[data-select]{background:#14234a!important;color:#fff!important;border-color:#14234a!important}.jj-customer-view .jj830-actions button[disabled]{background:#f1f3f6!important;color:#8b95a3!important}.jj-customer-view .jj830-option{margin-left:4px;color:#b59a62;font-size:9px;font-weight:900}.jj-customer-view .jj830-list .jj830-card{display:grid;grid-template-columns:180px minmax(0,1fr)}.jj-customer-view .jj830-list .jj830-photo{height:100%;min-height:165px}
  @media(max-width:720px){.jj-customer-view{padding:20px 14px 40px!important}.jj-customer-view>header{padding:0 16px!important}.jj-customer-view #job{font-size:25px!important}.jj-customer-view .jj830-cats{width:100%;overflow-x:auto;flex-wrap:nowrap}.jj-customer-view .jj830-cats button{white-space:nowrap}.jj-customer-view .jj830-left,.jj-customer-view .jj830-right{width:100%}.jj-customer-view .jj830-right{justify-content:space-between}.jj-customer-view [data-customer-items]{grid-template-columns:1fr!important}.jj-customer-view .jj830-group-items{grid-template-columns:1fr}.jj-customer-view .jj830-list .jj830-card{grid-template-columns:92px minmax(0,1fr)}.jj-customer-view .jj830-photo{height:190px}.jj-customer-view .jj830-count{display:none}}
  
.jj-customer-view{min-width:0}body.jj-customer-view{margin-left:auto;margin-right:auto}.jj-customer-view .jj830-body{min-width:0;overflow-wrap:anywhere}.jj-customer-view button{cursor:pointer}.jj-customer-view .jj830-group-toggle{overflow-wrap:anywhere}

html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]){background:var(--ho-bg)!important;color:var(--ho-text)!important}
.jj-customer-view[data-customer-theme=day]{--ho-bg:#f4f6f9;--ho-panel:#fff;--ho-soft:#eef2f6;--ho-text:#14234a;--ho-muted:#566579;--ho-border:#ccd5e0;--ho-budget:#f7f2e7;--ho-active:#14234a;--ho-active-text:#fff}
.jj-customer-view[data-customer-theme=night]{--ho-bg:#102437;--ho-panel:#183249;--ho-soft:#223e56;--ho-text:#edf3f9;--ho-muted:#bfd0df;--ho-border:#496177;--ho-budget:#263f50;--ho-active:#b59a62;--ho-active-text:#102437}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) :is(.jj830-group,.jj830-card,.jj830-group-items,[data-customer-items]>p){background:var(--ho-panel)!important;color:var(--ho-text)!important;border-color:var(--ho-border)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) :is(.jj830-seg,.jj830-photo,.jj830-placeholder,.jj830-detail){background:var(--ho-soft)!important;color:var(--ho-text)!important;border-color:var(--ho-border)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) :is(h2,h3,h4,#job,.jj830-price,.jj830-buyer b,.jj830-group-toggle){color:var(--ho-text)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) :is(p,.jj830-vendor,.jj830-catline,.jj830-count,.jj830-buyer,.jj830-price small){color:var(--ho-muted)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj830-group-head{background:var(--ho-soft)!important;border-color:#b59a62!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj830-group-toggle{background:transparent!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) :is(button,.jj830-actions a){background:var(--ho-panel)!important;color:var(--ho-text)!important;border:1px solid var(--ho-border)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) button[aria-pressed=true]{background:var(--ho-active)!important;color:var(--ho-active-text)!important;border-color:#b59a62!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj830-add{background:#b59a62!important;color:#102437!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj-ho-budget{background:var(--ho-budget)!important;border-color:var(--ho-border)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj-ho-budget strong{color:var(--ho-text)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj-ho-budget small{color:var(--ho-muted)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) .jj830-status{background:#efe2bc!important;color:#534017!important;border-color:#b59a62!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) #message{background:var(--ho-soft)!important;color:var(--ho-text)!important;border-color:var(--ho-border)!important}
html :is(#jjTheme#jjScope#jjPriority#jjOverride,.jj-customer-view[data-customer-theme]) button.jj830-group-toggle{background:transparent!important;border:0!important}

.jj-customer-view #jjCustomer830 #jj830AddLink{min-height:44px!important;font-size:14px!important;background:#b59a62!important;color:#102437!important}
.jj-customer-view #jjCustomerGuide{padding:20px;border:1px solid #b59a62;border-radius:20px 20px 20px 5px;margin:20px 0 16px;max-width:760px}
.jj-customer-view #jjCustomerGuide strong{display:block;font-size:19px!important;line-height:1.4;font-weight:750}
.jj-customer-view #jjCustomerGuide p{font-size:16px!important;line-height:1.6!important;margin:8px 0!important}
.jj-customer-view #jjCustomer830{display:flex;flex-wrap:wrap;align-items:start;gap:12px}
.jj-customer-view .jj830-filters{display:flex;gap:8px;flex:1;min-width:0}
.jj-customer-view .jj830-filters button{flex:1}
.jj-customer-view #jjCustomer830 button,.jj-customer-view .toolbar button{font-size:15px!important;min-height:48px!important;padding:12px 16px!important;font-weight:650!important}
.jj-customer-view #jjCustomer830 #jj830AddLink{flex-basis:100%;max-width:760px;font-size:16px!important;min-height:50px!important}
.jj-customer-view .toolbar{justify-content:flex-start!important;flex-wrap:wrap!important;gap:10px!important}
.jj-customer-view .toolbar #newSelection{min-height:50px!important;font-size:16px!important;flex:1;max-width:760px}
.jj-customer-view .jj830-display{margin-left:auto;max-width:100%;color:var(--ho-text)}
.jj-customer-view .jj830-display summary{padding:12px;min-height:48px;cursor:pointer;font-size:14px}
.jj-customer-view .jj830-settings{display:flex;flex-wrap:wrap;gap:8px;padding:8px 0}
.jj-customer-view .jj830-group-toggle{font-size:17px!important;min-height:48px!important;text-transform:none;font-weight:700!important}
.jj-customer-view .jj830-add{font-size:14px!important;min-height:48px!important;font-weight:650!important}
.jj-customer-view .jj830-actions button,.jj-customer-view .jj830-actions a{font-size:15px!important;min-height:48px!important;padding:12px!important;font-weight:650!important;justify-content:center}
.jj-customer-view .jj830-actions button[data-select],.jj-customer-view .jj830-actions button[disabled]{flex-basis:100%}
.jj-customer-view .jj830-card h2{font-size:19px!important;font-weight:750!important}
.jj-customer-view .jj830-vendor,.jj-customer-view .jj830-detail{font-size:14px!important;line-height:1.5!important}
.jj-customer-view .jj830-price{font-size:22px}.jj-customer-view .jj830-buyer,.jj-customer-view .jj830-price small,.jj-customer-view .jj830-catline,.jj-customer-view .jj830-status{font-size:12px!important}
.jj-customer-view .jj830-buyer b{font-size:14px!important}
@media(max-width:720px){.jj-customer-view #jjCustomer830{display:block}.jj-customer-view #jj830AddLink{width:100%;margin-bottom:14px}.jj-customer-view .jj830-display{margin-top:8px}.jj-customer-view .jj830-group-head{flex-wrap:wrap}.jj-customer-view .jj830-group-toggle{flex-basis:60%!important}.jj-customer-view .jj830-actions>*{flex:1}.jj-customer-view .jj830-list .jj830-card{display:block}.jj-customer-view .jj830-list .jj830-photo{height:190px;min-height:0}.jj-customer-view .toolbar #newSelection{flex-basis:100%}.jj-customer-view .jj830-settings button{flex:1 1 40%}}
`;document.head.appendChild(s)}

  function card(i,all){const selected=i.status==='Selected',blocked=unavailable(i,all),locked=!['Pending','Recommended','Selected'].includes(i.status||'Pending'),priced=i.unitPrice!==null&&i.unitPrice!==undefined&&i.unitPrice!==''&&Number.isFinite(Number(i.unitPrice)),total=Number(i.unitPrice||0)*Number(i.quantity||1)*(i.addTax?1.0825:1),image=img(i.image);return `<article class="jj830-card ${selected?'chosen':''}"><div class="jj830-photo" data-item-id="${E(i.id)}">${favoriteAccess?`<button type="button" class="jj830-favorite" style="background:${favorites[String(i.id)]===true?'#e1bf6c':'#fffaf0'}!important;color:#14234a!important;border-color:#b59a62!important" data-favorite="${E(i.id)}" aria-label="${favorites[String(i.id)]===true?'Remove favorite: ':'Favorite: '}${E(i.title||'Selection')}" aria-pressed="${favorites[String(i.id)]===true}" title="${favorites[String(i.id)]===true?'Remove favorite':'Save as a favorite'}" ${!favoritesReady||favoriteBusy?'disabled':''}><span aria-hidden="true">${favorites[String(i.id)]===true?'★':'☆'}</span></button>`:''}<span class="jj830-status" data-selection-status="${E(i.id)}">${E(displayStatus(i,all))}</span>${image?`<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${E(image)}" alt="${E(i.title||'Product photo')}">`:`<div class="jj830-placeholder">No product photo</div>`}</div><div class="jj830-body"><div class="jj830-catline">${E(cat(i))}</div><h2>${E(i.title||'Selection')}${i.optionLabel?`<span class="jj830-option">${E(i.optionLabel)}</span>`:''}</h2><div class="jj830-vendor">${E(i.vendor||'')}${i.model?` · Model/SKU ${E(i.model)}`:''}</div>${i.description?`<p class="jj830-detail">${E(i.description)}</p>`:''}<div class="jj830-price-row"><div class="jj830-price">${priced?money(total):'Price not set'}<small>${priced?`${E(i.quantity||1)} item${Number(i.quantity||1)===1?'':'s'}${i.addTax?' · tax included':''}`:'J&J will add pricing'}</small></div><div class="jj830-buyer">Purchased by<b>${E(i.purchasedBy||'Not assigned')}</b></div></div><div class="jj830-actions">${selected?`<button data-select="${E(i.id)}" aria-pressed="true">✓ Chosen · tap to undo</button>`:blocked?`<button disabled>Another option is chosen</button>`:locked?`<button disabled>${E(i.status)}</button>`:`<button data-select="${E(i.id)}" aria-pressed="false">Choose this</button>`}<button type="button" data-option="${E(i.id)}">+ Add Option</button>${safe(i.url)?`<a href="${E(safe(i.url))}" target="_blank" rel="noopener noreferrer">View product ↗</a>`:''}</div></div></article>`}
  function filtered(){if(guided)return getItems().filter(i=>groupKey(i)===guidedKey);return getItems().filter(i=>(activeCategory==='All selections'||cat(i)===activeCategory)&&(!selectedOnly||['Selected','Ordered','Received'].includes(i.status)))}
  function group(group,all){const first=group[0],id=String(first.optionGroupId||first.id),collapsed=!guided&&!selectedOnly&&mode!=='all'&&!openGroups.has(id);return `<section class="jj830-group ${!first.optionGroupId?'jj830-standalone':''} ${collapsed?'collapsed':''}" data-group="${E(id)}"><div class="jj830-group-head"><button type="button" class="jj830-group-toggle" data-toggle-group="${E(id)}" aria-expanded="${!collapsed}">${E(first.optionGroupTitle||first.title||'Selection Group')}</button><span class="jj830-count">${group.length} option${group.length===1?'':'s'}</span><button type="button" class="jj830-add" data-option="${E(first.id)}">+ Add Option</button></div>${window.JJGroupBudgets&&adapter.getGroups?window.JJGroupBudgets.homeownerHtml(adapter.getGroups().find(g=>String(g.id)===id),all.filter(i=>String(i.optionGroupId||i.id)===id)):""}<div class="jj830-group-items">${multi(id)?'<p style="grid-column:1/-1;margin:0;font-size:14px">Choose one or more items in this group.</p>':''}${group.map(i=>card(i,all)).join('')}</div></section>`}

  const groupSignatures=new Map();
  function render830(){guidePanel();const root=host.querySelector('[data-customer-items]');if(!root)return;if(adapter.isLoaded&&!adapter.isLoaded()){root.innerHTML=guided?'':'<p role="status">Loading your choices…</p>';return;}const data=filtered();root.classList.toggle('jj830-list',viewMode==='list');root.classList.remove('list');if(!data.length&&guided){root.innerHTML='';return}if(!data.length){root.innerHTML='<p style="grid-column:1/-1;padding:22px;background:#fff;border:1px solid #dce2e9;border-radius:12px">No selections in this view.</p>';return}const buckets=new Map();data.forEach(i=>{const k=String(i.optionGroupId||i.id);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i)});const order=new Map((adapter.getGroups?.()||[]).map((g,n)=>[String(g.id),n]));const ordered=[...buckets.values()].sort((a,b)=>(order.get(String(a[0].optionGroupId||a[0].id))??Infinity)-(order.get(String(b[0].optionGroupId||b[0].id))??Infinity));
const nodes=ordered.map(g=>{const id=groupKey(g[0]),signature=JSON.stringify({items:g.map(({image,...i})=>({...i,imageVersion:window.JJPortalRead?.imageVersion?.(i.id)??image})),rule:rule(id),budget:adapter.getGroups?.().find(b=>String(b.id)===id),mode,guided,selectedOnly,open:openGroups.has(id),theme:customerTheme});let node=[...root.children].find(n=>n.dataset.group===id);if(!node||groupSignatures.get(id)!==signature){const t=document.createElement('div');t.innerHTML=group(g,getItems());const next=t.firstElementChild;if(node){const photos=new Map([...node.querySelectorAll('.jj830-photo img')].map(im=>[im.parentElement.dataset.itemId,im]));next.querySelectorAll('.jj830-photo').forEach(box=>{const im=photos.get(box.dataset.itemId),newImage=box.querySelector('img');if(im&&newImage&&im.getAttribute('src')===newImage.getAttribute('src'))newImage.replaceWith(im);});}node=next;groupSignatures.set(id,signature);}return node;});
window.JJGroupNotes?.beforeRender(root);if(nodes.length!==root.children.length||nodes.some((n,i)=>root.children[i]!==n))root.replaceChildren(...nodes);window.JJGroupNotes?.mount(root);paintFavoriteStatuses();wireImages();host.querySelectorAll('[data-select]').forEach(button=>{button.disabled=!!adapter.isSaving?.()||adapter.canChoose?.(button.dataset.select)===false;const selected=button.getAttribute('aria-pressed')==='true';const night=customerTheme==='night';button.style.setProperty('background',selected?'#285d43':night?'#d5b66f':'#14234a','important');button.style.setProperty('color',!selected&&night?'#14234a':'#ffffff','important');button.style.setProperty('border-color',selected?'#75b890':night?'#d5b66f':'#14234a','important');});if(customerTheme==='night')host.querySelectorAll('[data-option],.jj830-actions a').forEach(button=>{button.style.setProperty('background','#f5eddd','important');button.style.setProperty('color','#14234a','important');button.style.setProperty('border-color','#d6c6a5','important');});paintChoice()}
  function wireImages(){if(window.JJPortalRead){window.JJPortalRead.hydrateImages(host);return;}host.querySelectorAll('.jj830-photo img').forEach(im=>{im.referrerPolicy='no-referrer';im.onerror=()=>{if(!im.dataset.photoRetried&&/^https?:/i.test(im.src)){im.dataset.photoRetried='1';const src=im.src;im.removeAttribute('src');im.src=src;return;}const p=im.parentElement;if(p){im.remove();if(!p.querySelector('.jj830-placeholder')){const d=document.createElement('div');d.className='jj830-placeholder';d.textContent='No product photo';p.appendChild(d)}}}})}


  // Visible instructions only; keeps both adapters' existing save paths.
  function quickGuide(){
    host.querySelector('#jjCustomerGuide')?.remove();
    const missingHelp=host.querySelector('#hoNavigationHelp');
    const allDescription=host.querySelector('#hoAllDescription');
    if(missingHelp)missingHelp.hidden=!guided;
    if(allDescription)allDescription.hidden=guided;
    if(guided)return;
    const anchor=host.querySelector('.toolbar')||host.querySelector('#jjCustomer830');
    if(!anchor)return;
    const guide=document.createElement('section');guide.id='jjCustomerGuide';
    guide.setAttribute('aria-label','Quick instructions');
    guide.innerHTML='<strong>Let’s make it yours.</strong><p><b>Add:</b> Paste a link or choose a photo, then tap Add.</p><p><b>☆ Favorite:</b> Tap the star to mark a Favorite until you choose an option. Tap again to undo.</p><p><b>Choose:</b> Tap Choose this when you’re ready.</p><p><b>Undo:</b> Tap your chosen product again.</p>';
    const night=customerTheme==='night';
    guide.style.setProperty('background',night?'#354132':'#faf4e7','important');
    guide.style.setProperty('color',night?'#f1f5fa':'#14234a','important');
    guide.querySelectorAll('*').forEach(el=>{el.style.setProperty('color',night?'#f1f5fa':'#14234a','important');el.style.setProperty('opacity','1','important')});
    anchor.before(guide);
    const add=host.querySelector('#newSelection')||host.querySelector('#jj830AddLink');
    if(add){add.style.setProperty('background','#b59a62','important');add.style.setProperty('color','#102437','important');}

  }

  function controls(){const root=host.querySelector('[data-customer-items]');if(!root)return;const displayOpen=!!host.querySelector('.jj830-display')?.open;host.querySelector('#jjCustomer830')?.remove();const all=getItems(),pref=['Tile','Plumbing','Vanities','Lighting','Hardware','Doors / Hardware','Cabinetry'],present=[...new Set(all.map(cat).filter(Boolean))],cats=['All selections',...pref.filter(c=>present.includes(c)),...present.filter(c=>!pref.includes(c))];if(!cats.includes(activeCategory))activeCategory='All selections';const c=document.createElement('div');c.id='jjCustomer830';c.innerHTML=`${adapter.onAddLink?'<button type="button" id="jj830AddLink">+ Add a link or photo</button>':''}<div class="jj830-filters" role="group" aria-label="View selections"><button type="button" id="jj830All" aria-pressed="${!selectedOnly&&!guided}">All selections</button><button type="button" id="jj830Selected" aria-pressed="${selectedOnly}">My choices</button></div><button type="button" id="jj830Missing" aria-pressed="${guided}">Still need your choice (${adapter.isLoaded&&!adapter.isLoaded()?'…':guideGroups().filter(([,g])=>!decided(g)&&(multi(groupKey(g[0]))||g.some(i=>['Pending','Recommended'].includes(i.status||'Pending')))).length})</button><details class="jj830-display"><summary>View options</summary><div class="jj830-settings"><button type="button" id="jj830GroupMode" aria-pressed="${mode==='all'}">${mode==='all'?'Collapse groups':'Expand all groups'}</button><button type="button" id="jj830Theme" aria-label="Switch to ${customerTheme==='night'?'day':'night'} mode">${customerTheme==='night'?'☀ Day mode':'☾ Night mode'}</button><button type="button" id="jj830Card" aria-pressed="${viewMode==='card'}">Card view</button><button type="button" id="jj830List" aria-pressed="${viewMode==='list'}">List view</button></div></details>`;
    // Keep these rows independent of the staff app's global flex/theme styles.
    const fixed=(element,values)=>Object.entries(values).forEach(([key,value])=>element.style.setProperty(key,value,'important'));
    fixed(c,{display:'grid','grid-template-columns':'minmax(0,1fr)',gap:'12px',width:'100%','max-width':'100%','min-width':'0'});
    const filters=c.querySelector('.jj830-filters'),display=c.querySelector('.jj830-display'),summary=display.querySelector('summary');
    fixed(filters,{display:'grid','grid-template-columns':'repeat(2,minmax(0,1fr))',gap:'10px',width:'100%','max-width':'760px','min-width':'0'});
    filters.querySelectorAll('button').forEach(button=>fixed(button,{'min-width':'0',width:'100%','white-space':'normal','box-sizing':'border-box'}));
    fixed(display,{display:'block',position:'static',width:'100%','max-width':'760px',margin:'0','min-width':'0'});
    fixed(summary,{display:'list-item',position:'static',color:customerTheme==='night'?'#f1f5fa':'#14234a',background:customerTheme==='night'?'#223e56':'#ffffff',border:'1px solid '+(customerTheme==='night'?'#637c92':'#ccd5e0'),'border-radius':'10px',padding:'12px 16px','min-height':'48px','box-sizing':'border-box','font-size':'15px','line-height':'24px','list-style-position':'inside',cursor:'pointer',opacity:'1'});
    display.open=displayOpen;
    const add=c.querySelector('#jj830AddLink');if(add)fixed(add,{width:'100%','max-width':'760px','min-width':'0','box-sizing':'border-box'});
    root.before(c);c.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='jj830AddLink'){adapter.onAddLink(update);return;}if(b.id==='jj830Theme'){customerTheme=customerTheme==='night'?'day':'night';applyTheme()}else if(b.id==='jj830Missing'){setGuided(true)}else if(b.id==='jj830All'){setGuided(false)}else if(b.id==='jj830Selected'){setGuided(false);selectedOnly=true}else if(b.id==='jj830GroupMode'){mode=mode==='all'?'groups':'all';if(mode==='groups')openGroups.clear();localStorage.setItem('jj-ho-group-mode',mode)}else if(b.id==='jj830Card'){viewMode='card';localStorage.setItem('jj-ho-view-mode','card')}else if(b.id==='jj830List'){viewMode='list';localStorage.setItem('jj-ho-view-mode','list')}else if(b.dataset.cat)activeCategory=b.dataset.cat;const focusId=b.id;controls();quickGuide();render830();host.querySelector('#'+focusId)?.focus()}}


 function paintChoice(){
 const attempts=adapter.getChoices?.()||(adapter.getChoice?.()?[adapter.getChoice()]:[]);
 const recovery=host.querySelector('#retryChoice');
 if(recovery){recovery.hidden=!attempts.some(a=>a.phase==='failed');recovery.disabled=!!adapter.isSaving?.()||adapter.canChoose?.()===false;recovery.textContent='Retry unsaved choices';}
 host.querySelectorAll('[data-select]').forEach(b=>{b.disabled=!!adapter.isSaving?.()||adapter.canChoose?.(b.dataset.select)===false;b.removeAttribute('aria-busy');const selected=b.getAttribute('aria-pressed')==='true';b.textContent=selected?'✓ Chosen · tap to undo':'Choose this';});
 host.querySelectorAll('[data-choice-note]').forEach(n=>n.remove());
 const cards=new Map([...host.querySelectorAll('.jj830-card')].map(n=>[n.querySelector('[data-selection-status]')?.dataset.selectionStatus,n]));
 for(const attempt of attempts){
  const card=cards.get(attempt.id);if(!card)continue;
  const note=document.createElement('p');note.dataset.choiceNote='';note.setAttribute('role','status');note.style.cssText='margin:10px 0 0;font-size:14px;font-weight:700;line-height:1.5';
  const saving=['queued','saving','checking'].includes(attempt.phase);
  note.textContent=saving?(attempt.phase==='checking'?'Checking saved choice…':'Saving in background…'):attempt.phase==='saved'?(attempt.target==='Selected'?'✓ Choice saved':'✓ Choice removed'):(attempt.message||'Please retry.');
  const b=card.querySelector('[data-select]');if(b&&saving)b.setAttribute('aria-busy','true');
  if(attempt.phase==='failed'){if(b)b.disabled=true;const retry=document.createElement('button');retry.type='button';retry.dataset.choiceRetry=attempt.id;retry.textContent='Retry save';note.append(document.createElement('br'),retry);}
  card.querySelector('.jj830-body').append(note);
 }
 }
 function update(){controls();quickGuide();render830();paintFavoriteStatuses()}
 host.addEventListener('click',event=>{
  const star=event.target.closest('[data-favorite]');if(star){event.stopPropagation();if(!star.disabled&&!adapter.isSaving?.())toggleFavorite(star.dataset.favorite);return;}
  const toggle=event.target.closest('[data-toggle-group]');
  if(toggle){if(mode==='all'){mode='groups';host.querySelectorAll('[data-toggle-group]').forEach(button=>openGroups.add(button.dataset.toggleGroup));controls();}const id=toggle.dataset.toggleGroup;openGroups.has(id)?openGroups.delete(id):openGroups.add(id);render830();return;}
  if(adapter.onSelect){const button=event.target.closest('[data-select]');if(button&&!button.disabled&&!adapter.isSaving?.()&&adapter.canChoose?.()!==false)adapter.onSelect(button.dataset.select,update);}
  if(adapter.onAdd){const button=event.target.closest('[data-option]');if(button)adapter.onAdd(button.dataset.option,update);}
 });
 styles();
 const touchStyle=document.createElement('style');touchStyle.textContent='.jj-customer-view .jj830-actions button,.jj-customer-view [data-choice-retry]{min-height:44px!important;touch-action:manipulation}.jj-customer-view [data-choice-note]{color:var(--ho-text,#14234a)}.jj-customer-view .jj830-placeholder button{min-height:44px;font-size:14px}';host.append(touchStyle);
 const starStyle=document.createElement('style');starStyle.textContent='.jj-customer-view .jj830-favorite{position:absolute!important;right:10px!important;top:10px!important;z-index:3!important;display:grid!important;place-items:center!important;width:48px!important;height:48px!important;min-height:48px!important;padding:0!important;border:2px solid #b59a62!important;border-radius:50%!important;background:#fffaf0!important;color:#725410!important;font-size:32px!important;line-height:1!important;cursor:pointer}.jj-customer-view .jj830-favorite[aria-pressed="true"]{background:#e1bf6c!important;color:#14234a!important}.jj-customer-view .jj830-favorite:focus-visible{outline:3px solid #16858c!important;outline-offset:3px}.jj-customer-view .jj830-favorite:disabled{cursor:wait;opacity:.65}.jj-customer-view .jj830-status{max-width:calc(100% - 80px)}';host.appendChild(starStyle);
 update();loadFavorites();const favoriteTimer=setInterval(()=>{if(!host.isConnected){clearInterval(favoriteTimer);return;}if(!document.hidden)loadFavorites()},8000);return {update,paintChoice,updateChoices(){render830();const counter=host.querySelector("#jj830Missing");if(counter)counter.textContent="Still need your choice ("+guideGroups().filter(([,g])=>!decided(g)&&(multi(groupKey(g[0]))||g.some(i=>["Pending","Recommended"].includes(i.status||"Pending")))).length+")";}};
}};
if(/homeowner\.html$/i.test(location.pathname)){
 const root=document.getElementById('items');root.dataset.customerItems='';
 const queue=typeof choiceQueue!=='undefined'?choiceQueue:null;
 const view=window.JJCustomerView.mount(document.body,{getItems:()=>queue?queue.projected():items,getGroups:()=>selectionGroups,getRules:()=>portalRules,canChoose:id=>portalRulesReady&&portalFresh&&(queue?(!id||!queue.blocked(id)):choiceAttempt?.phase!=='failed'),getChoices:()=>queue?queue.entries():(choiceAttempt?[choiceAttempt]:[]),getChoice:()=>choiceAttempt,groupPending:k=>queue?.groupPending(k),backgroundSaving:()=>queue?.running,afterMessage:()=>{if(queue?.hasPending())paintChoiceSummary();},canFavorite:()=>portalFresh,onGroupDone:async(k,update)=>{if(busy||!portalRulesReady||!portalFresh)return;if(queue?.hasPending()){msg.textContent='Choices are still saving. You can keep choosing; finish this group after they save.';return;}busy=true;readEpoch++;readTask=null;reading=false;JJPortalRead.setWriting(true);update();try{const r=await JJPortalRead.request(client,'jj_selection_rules',{p_token:token,p_group:k,p_done:true},20000);if(r.error)throw r.error;portalRules=r.data||{};}catch(e){msg.textContent=e.message||'Could not confirm this group. Refresh selections and try again.';}finally{busy=false;JJPortalRead.setWriting(false);update();void queue?.kick();}},isLoaded:()=>portalLoaded,loadFailed:()=>portalLoadFailed,isSaving:()=>busy,favoriteAccess:{client,args:{p_token:token}}});
 window.render=view.update;window.JJChoicePaint=view.updateChoices;
}
})();


