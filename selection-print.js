/* Read-only selection printing. No project or payment records are modified. */
(()=>{
'use strict';
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const chosen=i=>['Selected','Ordered','Received'].includes(i.status);
const price=i=>i.unitPrice!==null&&i.unitPrice!==undefined&&i.unitPrice!==''&&Number.isFinite(Number(i.unitPrice));
const qty=i=>Math.max(1,Number(i.quantity)||1);
const cents=i=>Math.round(Number(i.unitPrice)*qty(i)*(i.addTax?1.0825:1)*100);
function url(value){try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
function photo(value){return /^data:image\/(png|jpeg|webp|gif);base64,/i.test(value||'')?value:url(value)}
function qr(link){if(!link||typeof QRCode==='undefined')return '';try{const el=document.createElement('div');new QRCode(el,{text:link,width:150,height:150,correctLevel:QRCode.CorrectLevel.M});return el.querySelector('canvas')?.toDataURL()||el.querySelector('img')?.src||''}catch{return ''}}
function build(p,mode='selected',audience='contractor',favorites={},checkedIds=[],options={}){
 const homeowner=audience==='homeowner',field=audience==='field';
 const showPrices=!field&&options.showPrices!==false;
 const showComparison=showPrices&&options.showComparison!==false;
 const checked=mode==='checked',checkedSet=new Set(checkedIds.map(String));
 const all=p.selections||[],groupKey=i=>i.optionGroupId?'group:'+i.optionGroupId:'item:'+all.indexOf(i);
 const decided=new Set(all.filter(chosen).map(groupKey));
 const statusOf=i=>{const status=i.status||'Pending';return ['Pending','Recommended','Favorite'].includes(status)&&!decided.has(groupKey(i))&&favorites[String(i.id)]===true?'Favorite':status};
 const pending=all.filter(i=>!chosen(i)&&(!homeowner||['Pending','Recommended','Favorite'].includes(i.status||'Pending'))&&!decided.has(groupKey(i)));
 const selected=all.filter(chosen),mixed=mode==='customer';
 const displayGroup=i=>String(i.optionGroupId||'ungrouped');
 const groupOrder=[...new Set([...(p.selectionGroups||[]).map(g=>String(g.id)),...all.map(displayGroup)])];
 const grouped=list=>list.slice().sort((a,b)=>groupOrder.indexOf(displayGroup(a))-groupOrder.indexOf(displayGroup(b)));
 const items=checked?grouped(all.filter(i=>checkedSet.has(String(i.id)))):mixed?[...grouped(selected),...grouped(pending)]:grouped(mode==='all'?all:selected);
 let total=0,missing=0;
 const cards=items.map((i,index)=>{
  const group=(p.selectionGroups||[]).find(g=>String(g.id)===String(i.optionGroupId));
  const budget=group||(!i.optionGroupId?p.selectionUngroupedBudget:null);
  const members=all.filter(x=>String(x.optionGroupId||'')===String(i.optionGroupId||''));
  const summary=window.JJGroupBudgets.summary(budget,members);
  const link=url(i.url),image=photo(i.image),code=qr(link),priced=price(i);
  if(checked||chosen(i)){if(priced)total+=cents(i);else missing++}
  const displayStatus=statusOf(i),favorite=displayStatus==='Favorite';
  const statusTone=favorite?'favorite':chosen(i)?'selected':['Pending','Recommended'].includes(displayStatus)?'pending':'other';
  const optionComparison=!chosen(i),comparisonTotal=optionComparison?(priced?cents(i):0):summary.total,comparisonMissing=optionComparison?!priced:summary.unpriced;
  const budgetState=summary.budget===null||comparisonMissing?'unknown':comparisonTotal>summary.budget?'over':comparisonTotal<summary.budget?'under':'at';
  const budgetLabel=budgetState==='unknown'?'Allowance comparison':(favorite?'Favorite':optionComparison?'Option':'Group')+(budgetState==='at'?' on allowance':budgetState==='over'?' over allowance':' under allowance');
  const label=group?.name||i.optionGroupTitle||'Ungrouped selections';
  const lead=i.leadTimeValue?`${i.leadTimeValue} ${i.leadTimeUnit||'days'}`:'Confirm with vendor';
  const section=mixed&&(index===0||index===selected.length)?`<h2 class="section-heading">${chosen(i)?'Selected items':'Awaiting selection'}</h2>`:'';
  const startsGroup=index===0||displayGroup(items[index-1])!==displayGroup(i)||(mixed&&index===selected.length);
  const endsGroup=index===items.length-1||displayGroup(items[index+1])!==displayGroup(i)||(mixed&&index+1===selected.length);
  const tint=(mixed?chosen(i):members.some(chosen))?'#edf4fb':'#f7f1df';
  return `${section}${startsGroup?`<section class="selection-print-group" style="--group-tint:${tint}"><h3>${E(label)}</h3>`:''}<article><div class="band status-${statusTone}"><span class="status-label">${favorite?'★ ':''}${E(displayStatus)}</span>${chosen(i)?'':'<span class="review-label">Not selected</span>'}</div><div class="product"><div class="photo">${image?`<img src="${E(image)}" alt="Product photo">`:'No product photo'}</div><div><h2>${link?`<a href="${E(link)}" target="_blank" rel="noopener">${E(i.title||'Untitled selection')}</a>`:E(i.title||'Untitled selection')}</h2><p>${E(i.vendor||'Vendor not entered')} · Model / SKU ${E(i.model||'not entered')}${i.upc?` · UPC ${E(i.upc)}`:''}</p>${i.category?`<p>${E(i.category)}</p>`:''}</div><div class="qr">${code?`<a href="${E(link)}"><img src="${E(code)}" alt="Scan to open product"></a><span>Scan product</span>`:''}${link?`<a class="view-product" href="${E(link)}" target="_blank" rel="noopener">View product ↗</a>`:''}</div></div><div class="numbers" style="--number-columns:${showPrices?(showComparison?5:4):1}"><div><small>Quantity</small><strong>${E(qty(i))}</strong></div>${showPrices?`<div><small>Unit price</small><strong>${priced?money(Math.round(Number(i.unitPrice)*100)):'Not priced'}</strong></div><div><small>Item total${i.addTax?' · incl. tax':''}</small><strong>${priced?money(cents(i)):'Not priced'}</strong></div><div><small>Group allowance</small><strong>${summary.budget===null?'Not set':money(summary.budget)}</strong></div>${showComparison?`<div class="budget-status budget-${budgetState}"><small>${budgetLabel}</small><strong>${summary.budget===null?'Not set':comparisonMissing?'Pricing incomplete':money(Math.abs(summary.budget-comparisonTotal))}</strong></div>`:''}`:''}</div><div class="info">${showPrices?`<p>${budget?.budgetMode==='unit'?`<b>Allowance:</b> ${money(budget.budgetUnitCents)} / ${E(budget.budgetUnit)} × ${E(budget.budgetQuantity)} ${E(budget.budgetUnit)} · `:''}${optionComparison?(favorite?'Favorite shown for comparison — not selected':'Option shown for review — not selected'):`<b>${checked?'Full group':'Group'} selected total:</b> ${money(summary.total)}`}${summary.unpriced?` · ${summary.unpriced} item(s) need pricing`:''}</p>`:''}${!homeowner?`<p><b>Purchaser:</b> ${E(i.purchasedBy||'Not assigned')} · <b>Lead time:</b> ${E(lead)}</p>`:''}${i.description?`<p class="description"><b>Description:</b> ${E(i.description)}</p>`:''}${audience==='contractor'&&showPrices&&i.notes?`<p class="description"><b>Internal notes:</b> ${E(i.notes)}</p>`:''}</div>${!homeowner?`<div class="checks">□ Reviewed &nbsp;&nbsp; □ Ordered &nbsp;&nbsp; □ Received</div><div class="write"><span>Order # / date: __________________</span><span>Expected delivery: __________________</span><span>Client initials: __________</span></div>`:''}</article>${endsGroup?'</section>':''}`;
 }).join('');
 return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(p.name)} — Selections</title><style>
*{box-sizing:border-box}body{font:12px/1.4 Arial,sans-serif;color:#203044;background:#fff;margin:0;padding:20px}header{display:flex;justify-content:space-between;gap:12px;margin-bottom:16px}h1{font-size:19px;margin:0 0 4px}header p{margin:0;font-size:12px}article{border:1px solid #9da9b5;border-radius:6px;overflow:hidden;margin-bottom:14px;break-inside:avoid;page-break-inside:avoid}.selection-print-group{background:var(--group-tint);border:1px solid #b7c2cc;border-radius:8px;padding:10px;margin:0 0 16px;print-color-adjust:exact;-webkit-print-color-adjust:exact}.selection-print-group>h3{font-size:15px;margin:0;padding:2px 2px 10px;break-after:avoid;page-break-after:avoid}.selection-print-group article{background:#fff;margin-bottom:10px}.selection-print-group article:last-child{margin-bottom:0}.selection-print-group .band{background:var(--group-tint);justify-content:flex-end}.section-heading{font-size:16px;margin:18px 0 8px;break-after:avoid;page-break-after:avoid}.band{display:flex;justify-content:space-between;gap:12px;background:#f1f3f5;border-bottom:1px solid #d4dbe1;padding:7px 12px}.product{display:grid;grid-template-columns:65px minmax(0,1fr) 110px;gap:12px;padding:12px}.photo{height:75px;border:1px solid #e0e4e8;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;color:#596674}.photo img{width:100%;height:100%;object-fit:contain}h2{font-size:14px;margin:0 0 4px;overflow-wrap:anywhere}a{color:#203044;text-decoration:underline;text-underline-offset:2px}.product p{margin:3px 0;overflow-wrap:anywhere}.qr{text-align:center;font-size:10px;padding:3px}.qr img{width:76px;height:76px;max-width:100%;image-rendering:pixelated;display:block;margin:auto}.numbers{display:grid;grid-template-columns:repeat(var(--number-columns,5),minmax(0,1fr));gap:10px;border-top:1px solid #d4dbe1;border-bottom:1px solid #d4dbe1;padding:9px 12px;background:#fafbfc}.numbers small{display:block;color:#54616d;font-size:10px;margin-bottom:2px}.numbers strong{font-size:12px;overflow-wrap:anywhere}.budget-status{border-radius:5px;padding:5px 7px;print-color-adjust:exact;-webkit-print-color-adjust:exact}.numbers .budget-status small{color:inherit}.budget-under{background:#e5f3e9;color:#21613a}.budget-at{background:#e7f0fc;color:#245888}.budget-over{background:#fce9e7;color:#a12f29}.budget-unknown{background:#edf0f3;color:#54616d}.info{padding:8px 12px}.info p{margin:0 0 5px;overflow-wrap:anywhere}.info p:last-child{margin:0}.description{white-space:pre-wrap}.checks{border-top:1px solid #d4dbe1;padding:7px 12px}.write{display:flex;flex-wrap:wrap;gap:12px 32px;padding:4px 12px 14px;font-size:11px}.write>span{white-space:nowrap}.total{display:flex;justify-content:space-between;border-top:2px solid #203044;padding-top:10px;font-weight:bold;font-size:14px}footer{margin-top:6px;font-size:10px;color:#54616d}.empty{padding:24px;border:1px solid #d4dbe1}@page{size:letter;margin:0.45in}@media print{body{padding:0}header{break-inside:avoid}a{color:#203044;text-decoration:underline}}@media screen and (max-width:480px){body{padding:12px}.product{grid-template-columns:48px minmax(0,1fr)}.qr{grid-column:2;width:110px}.numbers{grid-template-columns:repeat(2,minmax(0,1fr))}header{flex-direction:column}}
.selection-print-group .band{justify-content:space-between;align-items:center;print-color-adjust:exact;-webkit-print-color-adjust:exact}.status-label{font-size:15px;font-weight:800}.review-label{font-size:11px;font-weight:600}.selection-print-group .status-favorite{background:#ede4ff;color:#54268a;border-bottom:2px solid #a984d8}.selection-print-group .status-selected{background:#d9f2e3;color:#185c38;border-bottom:2px solid #72b58b}.selection-print-group .status-pending{background:#f6e7b5;color:#694d0b;border-bottom:2px solid #c4a24f}.selection-print-group .status-other{background:#e8edf2;color:#435365}.numbers .budget-status strong{font-size:15px}.numbers .budget-status small{font-size:11px;font-weight:bold}.qr .view-product{display:inline-block;margin-top:7px;padding:8px 9px;border:1px solid #ad8b3b;border-radius:6px;background:#f6e7b5;color:#203044;font-size:11px;font-weight:700;line-height:1.2;text-decoration:none;white-space:nowrap;print-color-adjust:exact;-webkit-print-color-adjust:exact}</style></head><body><header><div><h1>J&J Home Renovations</h1><p>${E(p.name)}${p.jobNo?` · ${E(p.jobNo)}`:''}</p></div><div>${field?'In-house / Subs · Field selections<br>':''}${checked?`Checked items only · ${items.length} item${items.length===1?'':'s'}<br>${field?'Field copy':homeowner?'Homeowner':'Contractor'}`:homeowner?'Homeowner selections':mode==='all'?'Selections review':mixed?'Selected + pending · Order sheet':'Selected items · Order sheet'}<br>${new Date().toLocaleDateString('en-US')}</div></header>${cards||'<div class="empty">No selections in this print view.</div>'}${homeowner||!showPrices?'':`<div class="total"><span>${checked?'Checked items total':'Selected items total'}</span><span>${money(total)}</span></div>`}<footer>${!showPrices?'Field reference · Confirm selection status, dimensions and availability before installation. Printing an option does not approve it.':!showComparison?'Prices include applied item tax; delivery not included. Allowance comparisons are hidden. Confirm vendor pricing and availability before ordering.':`${missing?`${missing} ${checked?'checked':'selected'} item(s) not priced. `:''}Includes applied item tax; delivery not included. ${checked?(homeowner?'Only checked items are shown, including pending options.':'Only checked items are included in this total, including pending options.')+' Checking an item for printing does not approve it. Full group totals include any other chosen products for allowance context.':homeowner?'Favorites and other unselected options are compared individually with the group allowance.':'Favorites and other unselected options are compared individually with the group allowance; they are not included in the selected total.'} Group allowances repeat for reference and are not added together. Confirm vendor pricing and availability before ordering.`}</footer></body></html>`;
}
function open(options){
 const project=selectedProject();if(!project)return;
 const scope=Array.isArray(options?.checkedIds)?options:window.JJSelectionBulk?.snapshot?.();
 const requested=new Set(String(scope?.projectId)===String(project.id)?(scope.checkedIds||[]).map(String):[]);
 const checkedIds=(project.selections||[]).filter(i=>requested.has(String(i.id))).map(i=>String(i.id));
 if(Array.isArray(options?.checkedIds)&&!checkedIds.length){window.toast?.('Check at least one item in this job to print.');return;}
 document.getElementById('jj-selection-print')?.remove();
 const dialog=document.createElement('dialog');dialog.id='jj-selection-print';
 dialog.style.cssText='width:min(900px,96vw);max-height:94dvh;padding:16px;border:1px solid #aab5c0;border-radius:12px;background:#fff;color:#203044';
 dialog.innerHTML='<style>#jj-selection-print .jj-print-toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:12px}#jj-selection-print .jj-print-toolbar label{display:grid;gap:5px;min-width:0}#jj-selection-print .jj-print-toolbar select{max-width:100%;min-height:44px}#jj-selection-print .jj-print-toolbar button{min-height:44px}#jj-selection-print .jj-print-options{flex-basis:100%;display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center}#jj-selection-print .jj-print-options label{display:flex;align-items:center;gap:7px;font-size:14px}#jj-selection-print .jj-print-options input{width:18px;height:18px;margin:0;accent-color:#ad8b3b}#jj-selection-print .jj-print-options span{font-size:13px}#jj-selection-print .jj-print-toolbar [role=status]{flex-basis:100%}@media(max-width:600px){#jj-selection-print{padding:10px!important;max-width:96vw}#jj-selection-print .jj-print-toolbar label{flex:1 1 130px}#jj-selection-print .jj-print-toolbar button{flex:1 1 120px}}</style><div class="jj-print-toolbar"><label>Print for <select aria-label="Print for"><option value="">Choose a version…</option><option value="homeowner">Homeowner (H.O.)</option><option value="contractor">Contractor</option><option value="field">In-house / Subs (no prices)</option></select></label><label>Print view <select aria-label="Print view"><option value="checked">Checked items only</option><option value="customer">Selected + pending groups</option><option value="selected">Products marked Selected</option><option value="all">Review all options</option></select></label><button type="button" class="btn btn-gold" data-print>Print / Save PDF</button><button type="button" class="btn" data-retry hidden>Retry favorites</button><button type="button" class="btn" data-close>Close</button><div class="jj-print-options"><label><input type="checkbox" data-prices checked> Show prices</label><label><input type="checkbox" data-comparison checked> Show over / under allowance</label><span data-field-note hidden>Field copy hides prices, allowances, totals and internal notes.</span></div><span role="status"></span></div><p data-print-scope style="margin:0 0 12px;font-size:14px;font-weight:600"></p><iframe title="Selection print preview" style="width:100%;height:65dvh;border:1px solid #d4dbe1;background:white"></iframe>';
 document.body.append(dialog);dialog.showModal();
 const frame=dialog.querySelector('iframe'),select=dialog.querySelector('[aria-label="Print view"]'),audience=dialog.querySelector('[aria-label="Print for"]'),button=dialog.querySelector('[data-print]'),status=dialog.querySelector('[role=status]');
 const prices=dialog.querySelector('[data-prices]'),comparison=dialog.querySelector('[data-comparison]'),fieldNote=dialog.querySelector('[data-field-note]');
 let pricePreference=true,comparisonPreference=true;
 function updateOptions(){const field=audience.value==='field';prices.disabled=field||!audience.value;prices.checked=!field&&pricePreference;comparison.disabled=!audience.value||!prices.checked;comparison.checked=prices.checked&&comparisonPreference;fieldNote.hidden=!field;}
 const checkedOption=select.querySelector('[value="checked"]'),scopeNote=dialog.querySelector('[data-print-scope]');
 checkedOption.disabled=!checkedIds.length;checkedOption.textContent='Checked items only ('+checkedIds.length+')';
 select.value=checkedIds.length?'checked':'customer';
 const updateScope=()=>{scopeNote.textContent=select.value==='checked'?'Printing only '+checkedIds.length+' checked item'+(checkedIds.length===1?'':'s')+' · '+project.name:'Print view: '+select.options[select.selectedIndex].textContent+' · '+project.name;};
 let generation=0,previewReady=false,previewTimer,requestId=0,requestController;
 let favorites={},favoritesState='idle';
 const retry=dialog.querySelector('[data-retry]');
 function updateStatus(){
  retry.hidden=favoritesState!=='error';
  if(!audience.value){status.textContent='Choose Homeowner, Contractor, or In-house / Subs to preview your printout.';return}
  const ready=previewReady?'Ready to print.':'Preparing print preview…';
  status.textContent=ready+(favoritesState==='loading'?' Checking favorite labels; you can print without waiting.':favoritesState==='error'?' Favorite labels could not load. You can still print, or retry favorites.':'');
 }
 function updateFavoriteNote(){
  const doc=frame.contentDocument;
  if(doc?.body?.dataset.jjPrintGeneration!==String(generation))return;
  let note=doc.querySelector('[data-favorite-note]');
  if(favoritesState==='ready'){note?.remove();return}
  if(!note){note=doc.createElement('span');note.dataset.favoriteNote='';note.style.cssText='display:block;margin-top:6px';doc.querySelector('footer')?.append(note)}
  note.textContent='Favorite labels have not been verified. Selection statuses are shown as saved.';
 }
 function render(){
  const token=++generation;clearTimeout(previewTimer);previewReady=false;button.disabled=true;frame.hidden=true;updateOptions();updateScope();updateStatus();
  if(!audience.value)return;
  try{
   frame.srcdoc=build(project,select.value,audience.value,favorites,checkedIds,{showPrices:prices.checked,showComparison:comparison.checked}).replace('<body>','<body data-jj-print-generation="'+token+'">');frame.hidden=false;
  }catch(error){status.textContent='The print preview could not be prepared. Try another print view or reopen it.';return}
  // An iframe load event waits for every image, so a stalled photo must not hold printing open indefinitely.
  const started=Date.now();
  function prepare(){
   if(token!==generation||!dialog.isConnected)return;
   const doc=frame.contentDocument,elapsed=Date.now()-started;
   if(doc?.body?.dataset.jjPrintGeneration===String(token)&&doc.readyState!=='loading'){
    updateFavoriteNote();
    if([...doc.images].every(img=>img.complete)||elapsed>=8000){
     if([...doc.images].some(img=>!img.complete))frame.contentWindow.stop();
     [...doc.images].filter(img=>!img.complete||!img.naturalWidth).forEach(img=>{const text=doc.createElement('span');text.textContent=img.alt==='Product photo'?'Photo unavailable':'Use product link';img.replaceWith(text)});
     previewReady=true;button.disabled=false;updateStatus();return;
    }
   }
   if(elapsed>=10000){status.textContent='The preview could not open. Close it and try again.';return}
   previewTimer=setTimeout(prepare,50);
  }
  previewTimer=setTimeout(prepare,0);
 }
 async function loadFavorites(){
  const token=++requestId;requestController?.abort();const controller=new AbortController();requestController=controller;let timer;
  favoritesState='loading';updateStatus();updateFavoriteNote();
  try{
   const db=typeof cloudClient!=='undefined'?cloudClient:null;
   if(!db)throw new Error('Favorites are unavailable offline.');
   let query=db.rpc('jj_portal_favorites',{p_job:String(project.id)});
   if(typeof query.abortSignal==='function')query=query.abortSignal(controller.signal);
   const result=await Promise.race([Promise.resolve(query),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Favorites took too long to load.'));},6000)})]);
   // A job without a homeowner link has no shared favorite records; other failures remain visibly unverified.
   const noLink=result?.error?.message==='Open the current homeowner link to use favorites.';
   if(result?.error&&!noLink)throw result.error;
   const values=noLink?{}:result?.data??{};
   if(!result||typeof values!=='object'||Array.isArray(values))throw new Error('Unexpected favorites response.');
   if(token!==requestId||!dialog.isConnected)return;
   const changed=JSON.stringify(favorites)!==JSON.stringify(values);favorites=values;favoritesState='ready';
   if(changed)render();else{updateFavoriteNote();updateStatus()}
  }catch(error){if(token!==requestId||!dialog.isConnected)return;favoritesState='error';updateFavoriteNote();updateStatus()}
  finally{clearTimeout(timer);if(token===requestId)requestController=null}
 }
 retry.onclick=loadFavorites;
 // Keep the chosen scope when changing audience. The default includes pending groups even without favorites or selected products.
 audience.onchange=()=>{render();if(audience.value&&favoritesState==='idle')loadFavorites()};select.onchange=render;prices.onchange=()=>{pricePreference=prices.checked;render()};comparison.onchange=()=>{comparisonPreference=comparison.checked;render()};
 button.onclick=()=>{if(!previewReady||button.disabled)return;if(window.JJMobilePrint?.mobile()){JJMobilePrint.open(frame.contentDocument.documentElement.outerHTML);return}frame.contentWindow.focus();frame.contentWindow.print()};
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>{++generation;++requestId;clearTimeout(previewTimer);requestController?.abort();dialog.remove()};render();
}
window.JJSelectionPrint={build,open};window.exportSelectionsPdf=open;
})();

