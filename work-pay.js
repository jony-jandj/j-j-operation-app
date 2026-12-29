/* J&J Job Closeout. Additive module: existing job data is not migrated on load. */
(()=>{'use strict';
const names=['Alex M','Brandon B','Jony M','Adair L','Jony L'];
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cents=v=>Math.round(Number(v||0)*100),M=c=>money(c/100),today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;},day=s=>Date.parse(s+'T00:00:00Z')/86400000,ds=n=>new Date(n*86400000).toISOString().slice(0,10),validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(day(s))&&ds(day(s))===s;

// Reference for the two-week cycle, not a minimum payment date.
const PAY_PERIOD_ANCHOR='2026-09-06';
function displayDate(s){return validDate(s)?s.slice(5,7)+'/'+s.slice(8,10)+'/'+s.slice(0,4):String(s||'—');}
function validPayPeriod(s){return validDate(s)&&(day(s)-day(PAY_PERIOD_ANCHOR))%14===0;}
function currentPayPeriod(s){return ds(day(PAY_PERIOD_ANCHOR)+Math.floor((day(s)-day(PAY_PERIOD_ANCHOR))/14)*14);}
function payPeriodLabel(s){return validPayPeriod(s)?displayDate(s)+' – '+displayDate(ds(day(s)+13)):displayDate(s);}
function paymentDatePicker(name,label,value,biweekly=false){return `<div class="jj-date-picker" data-biweekly="${biweekly}" data-month="${value.slice(0,7)}"><span>${E(label)}</span><input type="hidden" name="${name}" value="${value}"><details><summary aria-label="${E(label)} calendar">${displayDate(value)} ▾</summary><div data-date-calendar>${paymentCalendar(value.slice(0,7),value,biweekly)}</div></details>${biweekly?'<small data-period-range>'+payPeriodLabel(value)+'</small>':''}</div>`;}
function paymentCalendar(month,selected,biweekly){const first=month+'-01',offset=new Date(first+'T00:00:00Z').getUTCDay(),count=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();return `<div class="jj-date-month"><button type="button" data-date-month="-1" aria-label="Previous month">‹</button><b>${new Date(first+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</b><button type="button" data-date-month="1" aria-label="Next month">›</button></div><div class="jj-date-grid">${['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>'<small>'+d+'</small>').join('')}${'<span></span>'.repeat(offset)}${Array.from({length:count},(_,i)=>{const v=month+'-'+String(i+1).padStart(2,'0');return `<button type="button" data-date-pick="${v}" aria-label="${displayDate(v)}" aria-pressed="${v===selected}" ${biweekly&&!validPayPeriod(v)?'disabled':''}>${i+1}</button>`}).join('')}</div>`;}
document.addEventListener('click',event=>{const b=event.target.closest('[data-date-month],[data-date-pick]');if(!b)return;const wrap=b.closest('.jj-date-picker'),input=wrap.querySelector('input'),biweekly=wrap.dataset.biweekly==='true';if(b.dataset.datePick){const v=b.dataset.datePick;if(biweekly&&!validPayPeriod(v))return;input.value=v;wrap.querySelector('summary').textContent=displayDate(v)+' ▾';if(biweekly)wrap.querySelector('[data-period-range]').textContent=payPeriodLabel(v);wrap.querySelector('details').open=false;}else{const d=new Date(wrap.dataset.month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(b.dataset.dateMonth));wrap.dataset.month=d.toISOString().slice(0,7);}wrap.querySelector('[data-date-calendar]').innerHTML=paymentCalendar(wrap.dataset.month,input.value,biweekly);});
const dateStyle=document.createElement('style');dateStyle.textContent='.jj-date-picker{margin:12px 0;display:grid;gap:6px}.jj-date-picker summary{cursor:pointer;padding:10px;border:1px solid var(--line,#71889a);border-radius:8px;list-style:none}.jj-date-picker [data-date-calendar]{padding:10px;border:1px solid var(--line,#71889a);border-radius:8px;max-width:340px}.jj-date-month{display:flex;align-items:center;justify-content:space-between;gap:8px}.jj-date-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:8px;text-align:center}.jj-date-grid button,.jj-date-month button{min-width:0;padding:9px 3px;border-radius:6px;border:1px solid var(--line,#71889a);color:inherit;background:transparent}.jj-date-grid button:disabled{opacity:.25;cursor:not-allowed}.jj-date-grid button[aria-pressed=true]{background:#b59a62;color:#102b40}.jj-date-picker summary:hover{outline:1px solid #b59a62}';document.head.append(dateStyle);
function deletePaymentRecord(d,id,reason){const p=d.payments[id];if(!p||p.voided)throw Error('Payment record already changed.');if(!reason.trim())throw Error('Enter a reason.');p.voided=true;p.voidReason=reason.trim();p.voidedAt=new Date().toISOString();p.voidedBy=state.currentUser;}

let doc=null,revision=0,busy=false,mode='work',kind='Everyone',period='Bi-weekly',start=currentPayPeriod(today()),person='',job='',query='',historyStatus='Recorded',historyMethod='All',historyFrom='',historyTo='';
const key=(p,po)=>JSON.stringify([String(p.id),String(po.id)]),clone=x=>JSON.parse(JSON.stringify(x));
function projectEntries(p){return (p?.pos||[]).flatMap(po=>{const plan=doc?.stagePlans?.[key(p,po)];return plan?stageEntries(p,po,plan):[{p,po,key:key(p,po)}];});}
function entries(){return (state.projects||[]).flatMap(projectEntries);}
// Print ordering follows the grouped P.O. list, never checkbox or completion order.
function printOrder(list,keyFor=x=>x.key){
 const canonical=parentGroupBuckets(entries(),x=>x).flatMap(g=>g.items);
 const rank=new Map(canonical.map((x,i)=>[x.key,i]));
 return list.map((value,index)=>({value,index})).sort((a,b)=>(rank.get(keyFor(a.value))??Number.MAX_SAFE_INTEGER)-(rank.get(keyFor(b.value))??Number.MAX_SAFE_INTEGER)||a.index-b.index).map(x=>x.value);
}
function printEntryCard(x){
 const saved=effectiveWork(x.key);
 const w=saved?{...saved,...fundingSnapshot(x),description:description(x),costCode:x.po.costCode||saved.costCode}: {...payoutSnapshot(x),status:x.po.status};
 return compactPrintCard(w,x.key);
}
function printEntriesHTML(list){
 const ordered=printOrder(list);
 let previous='';
 return ordered.map(x=>{const group=String(x.p.id)+'|'+poGroupName(x),heading=group!==previous?'<h3 class="jj-print-group-heading">'+E(x.p.name)+' · '+E(poGroupName(x))+'</h3>':'';previous=group;return heading+printEntryCard(x)}).join('');
}
// Stage records keep the parent P.O. unchanged and use a distinct ledger key.
function parentEntry(k){for(const p of state.projects||[]){const po=(p.pos||[]).find(po=>key(p,po)===k);if(po)return {p,po,key:k};}return null;}
function ledgerHistoryFor(d,k){return !!d.work[k]||Object.values(d.workArchive||{}).some(a=>a.sourceKey===k)||Object.values(d.payments||{}).some(p=>p.lines.some(l=>l.workId===k));}
// Archived work and voided payments are retained history, not active draft locks.
function bulkActiveHistoryFor(d,k){return !!d.work?.[k]||Object.values(d.payments||{}).some(p=>!p.voided&&(p.lines||[]).some(l=>l.workId===k));}
// Read-only draft work preview: use the same split allocations as Job Closeout.
window.openSelectedWorkPreview=async function(){
 try{
  if(busy)throw Error('A save is in progress. Please try again in a moment.');
  const project=selectedProject(),ids=new Set(selectedPOs().map(po=>String(po.id)));
  if(!project||!ids.size)throw Error('Select at least one P.O. first.');
  await load();
  const selected=entries().filter(x=>String(x.p.id)===String(project.id)&&ids.has(String(x.parent?.id??x.po.id)));
  const eligible=selected.filter(x=>x.po.status==='Draft'&&!bulkActiveHistoryFor(doc,x.key));
  const rows=printOrder(eligible).map(x=>{
   const c=cfg(x),budget=payoutBudget(x);
   const assignments=alloc(x).filter(a=>c.sub?!!c.company:!!a.person).map(a=>({id:JSON.stringify([c.sub?'sub':'employee',c.sub?c.company:a.person]),name:a.person,amount:a.amount}));
   const unassigned=c.sub?(c.company?0:budget):Math.max(0,budget-assignments.reduce((n,a)=>n+a.amount,0));
   return {id:x.key,po:String(x.parent?.id??x.po.id),split:!!x.stage,title:x.stage?.title||getPOBaseTitle(x.po),description:description(x),assignments,unassigned,hasUnassigned:!assignments.length||unassigned>0};
  });
  if(!rows.length)throw Error('No unapproved work to preview. Approved lines and lines with active work or payment records are excluded.');
  window.JJDraftWorkPreview.open({job:project.name,jobNo:project.jobNo||'',rows,excluded:selected.length-rows.length});
 }catch(e){err(e)}
};

// Bulk payout changes share the revision-checked ledger save used by single P.O. edits.
window.openBulkPayout=async function(){
 try{
  const previous=document.querySelector('.jj-bulk-payout');if(previous?.open)return;previous?.remove();
  if(busy)throw Error('A save is in progress. Please try again in a moment.');
  const project=selectedProject(),ids=new Set(selectedPOs().map(po=>String(po.id)));
  if(!ids.size)throw Error('Select at least one P.O. first.');
  await load();
  const eligible=[],skipped=[];
  for(const po of project.pos.filter(po=>ids.has(String(po.id)))){
   const x={p:project,po,key:key(project,po)},reason=reservePO(po)?'Reserve-funded P.O. — edit its dollar payout individually':po.status!=='Draft'?'Undo Approval first':doc.stagePlans?.[x.key]?'Edit split lines individually':bulkActiveHistoryFor(doc,x.key)?'Active work or payment — edit individually':!Number.isFinite(Number(po.builderCost))||cents(po.builderCost)<=0?'Builder cost is missing':'';
   if(reason){skipped.push(getPOBaseTitle(po)+': '+reason);continue;}
   const c=clone(cfg(x)),builder=cents(po.builderCost);
   eligible.push({key:x.key,title:getPOBaseTitle(po),builder,config:c,signature:JSON.stringify({po,c}),before:Math.round(builder*Number(c.sub?c.subPct:c.housePct??60)/100)});
  }
  const box=document.createElement('dialog');box.className='jj-bulk-payout';
  box.innerHTML=`<form><h2>Adjust Selected Payouts</h2><p>${eligible.length} eligible P.O.${eligible.length===1?'':'s'} · ${E(project.name)}</p>${skipped.length?`<details ${!eligible.length?'open':''}><summary>${skipped.length} P.O.${skipped.length===1?'':'s'} excluded</summary><ul>${skipped.map(s=>'<li>'+E(s)+'</li>').join('')}</ul></details>`:''}<div data-edit><div class="jj-bulk-fields"><label>Adjustment<select name="kind"><option value="keep">Keep current payouts</option><option value="percent">Set % of builder cost</option><option value="dollars">Set dollar payout per P.O.</option></select></label><label data-value-field hidden><span data-value-label>Payout percentage (%)</span><input name="value" type="number" min="0" max="100" step="0.01" value="60" inputmode="decimal" disabled required></label></div><label style="margin-top:14px">Assign selected P.O.s to subcontractor<select name="company"><option value="">Keep existing assignments</option>${Object.entries(doc.companies||{}).map(([id,c])=>`<option value="${E(id)}">${E(c.name)}</option>`).join('')}</select></label><p>Choosing a subcontractor switches the selected P.O.s to Sub. Keep current payouts to change only the assignment. P.O.s remain in Draft.</p></div><div data-review hidden></div><p class="jj-bulk-error" role="alert"></p><p data-total aria-live="polite"></p><footer><button type="button" data-cancel>Cancel</button><button type="button" data-back hidden>Back</button><button type="submit" data-submit>Review changes</button></footer></form>`;
  document.body.append(box);box.addEventListener('close',()=>box.remove(),{once:true});const form=box.querySelector('form'),input=form.elements.value,kind=form.elements.kind,submit=box.querySelector('[data-submit]');let reviewed=null,saving=false;
  const proposals=()=>eligible.map(r=>({...r,company:form.elements.company.value,after:kind.value==='keep'?r.before:kind.value==='percent'?Math.round(r.builder*Number(input.value)/100):cents(input.value)}));
  function check(){const list=proposals(),valid=(kind.value==='keep'||input.value.trim()!==''&&Number.isFinite(Number(input.value))&&Number(input.value)>=0&&(kind.value!=='percent'||Number(input.value)<=100))&&list.every(r=>Number.isSafeInteger(r.after)&&r.after>=0&&r.after<=r.builder);submit.disabled=!valid||!list.length;box.querySelector('[role=alert]').textContent=valid?'':'Use a payout between zero and each selected P.O.’s builder cost.';box.querySelector('[data-total]').textContent='Selected payout total: '+M(eligible.reduce((n,r)=>n+r.before,0))+(valid?' → '+M(list.reduce((n,r)=>n+r.after,0)):'');return valid;}
  function back(){reviewed=null;box.querySelector('[data-edit]').hidden=false;box.querySelector('[data-review]').hidden=true;box.querySelector('[data-back]').hidden=true;submit.textContent='Review changes';check();}
  kind.onchange=()=>{input.disabled=kind.value==='keep';box.querySelector('[data-value-field]').hidden=input.disabled;input.max=kind.value==='percent'?'100':'999999999';box.querySelector('[data-value-label]').textContent=kind.value==='percent'?'Payout percentage (%)':'Payout per P.O. ($)';back();};input.oninput=back;form.elements.company.onchange=back;input.addEventListener('wheel',e=>e.preventDefault(),{passive:false});box.querySelector('[data-back]').onclick=back;box.querySelector('[data-cancel]').onclick=()=>{if(!saving)box.close()};box.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  form.onsubmit=async e=>{e.preventDefault();if(saving||!check())return;
   if(!reviewed){reviewed=proposals();box.querySelector('[data-edit]').hidden=true;const review=box.querySelector('[data-review]');review.hidden=false;review.innerHTML=reviewed.map(r=>`<div class="jj-bulk-review-row"><div><b>${E(r.title)}</b><small>${r.company?'Sub · '+E(doc.companies[r.company]?.name||'Unknown sub'):r.config.sub?'Sub / supplier · '+E(doc.companies[r.config.company]?.name||'Unassigned'):'In-house'} · Builder cost ${M(r.builder)}</small></div><div>${M(r.before)} → <b>${M(r.after)}</b><small>${(r.after/r.builder*100).toFixed(2)}% of builder cost</small></div></div>`).join('');box.querySelector('[data-back]').hidden=false;submit.textContent='Apply to '+reviewed.length+' P.O.s';return;}
   saving=true;submit.disabled=true;submit.textContent='Saving…';box.querySelector('[data-back]').disabled=true;box.querySelector('[data-cancel]').disabled=true;
   try{
    if(busy)throw Error('Another save is in progress. Please try again.');
    await load();
    for(const r of reviewed){if(r.company&&!doc.companies?.[r.company])throw Error('The selected subcontractor changed. Close and review again.');const x=parentEntry(r.key);if(!x||x.po.status!=='Draft'||doc.stagePlans?.[r.key]||bulkActiveHistoryFor(doc,r.key)||JSON.stringify({po:x.po,c:cfg(x)})!==r.signature)throw Error('A selected P.O. changed. Close this window and review the current payouts again.');}
    const ok=await change(d=>{for(const r of reviewed){const c=clone(r.config);if(r.company){c.sub=true;c.company=r.company;}c[c.sub?'subPct':'housePct']=kind.value==='keep'?Number(r.config.sub?r.config.subPct:r.config.housePct??60):r.after/r.builder*100;d.configs[r.key]=c;}});
    if(ok){box.close();renderAll();toast(reviewed.length+' P.O.s updated');}else{box.querySelector('[role=alert]').textContent='Payouts were not saved. Close and review again.';reviewed=null;}
   }catch(error){box.querySelector('[role=alert]').textContent=error.message;reviewed=null;}finally{saving=false;if(box.isConnected){submit.disabled=true;submit.textContent='Close and review again';box.querySelector('[data-cancel]').disabled=false;}}
  };check();box.showModal();
 }catch(error){err(error)}
};
const bulkStyle=document.createElement('style');bulkStyle.textContent='.jj-bulk-payout{width:min(700px,calc(100% - 24px));max-height:90dvh;overflow:auto;border:1px solid #8293a5;border-radius:16px;padding:22px;background:#fff;color:#14234a}.jj-bulk-payout::backdrop{background:#091c35aa}.jj-bulk-payout label{display:grid;gap:6px}.jj-bulk-payout input,.jj-bulk-payout select{width:100%;min-width:0;font-size:16px;padding:10px;border:1px solid #8293a5;border-radius:8px;background:inherit;color:inherit}.jj-bulk-fields{display:grid;grid-template-columns:1.5fr 1fr;gap:14px;margin-top:16px}.jj-bulk-payout footer{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px}.jj-bulk-payout button{min-height:44px;padding:10px 14px;border:1px solid #8293a5;border-radius:8px;background:inherit;color:inherit;font-weight:700}.jj-bulk-payout [data-submit]{background:#b59a62;color:#102437}.jj-bulk-payout button:disabled{opacity:.5}.jj-bulk-review-row{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid #8293a5}.jj-bulk-review-row small{display:block;font-size:12px}.jj-bulk-error{color:#b12c2c}.jj-bulk-payout [hidden]{display:none!important}html[data-preview-theme=night] .jj-bulk-payout{background:#183249;color:#edf3f9}html[data-preview-theme=night] .jj-bulk-error{color:#ffb4b4}@media(max-width:500px){.jj-bulk-fields{grid-template-columns:1fr}.jj-bulk-payout{padding:14px}}';document.head.append(bulkStyle);

// Exact Buildertrend CostCategory / CostCode pairs from BTCostCodes_20261024.xlsx.
const BT_COST_CODES = [["01 - PRELIMINARY WORKS","01.00 - Architectural Plans"],["01 - PRELIMINARY WORKS","01.10 - Building Permit"],["01 - PRELIMINARY WORKS","01.20 - Portable Toilet"],["01 - PRELIMINARY WORKS","01.30 - Insurance"],["01 - PRELIMINARY WORKS","01.40 - Equipment Rental"],["01 - PRELIMINARY WORKS","01.50 - Temporary Utilities"],["01 - PRELIMINARY WORKS","01.60 - Client Credit"],["02 - BUSINESS OPERATIONS","02.00 - Supervision"],["02 - BUSINESS OPERATIONS","02.10 - Overhead/Business Costs"],["02 - BUSINESS OPERATIONS","02.01 Projet Operations"],["02 - BUSINESS OPERATIONS","02.11 Shop Tools / Material "],["02 - BUSINESS OPERATIONS","02.21 Van Maintenance "],["02 - BUSINESS OPERATIONS","02.20 - Deliveries"],["02 - BUSINESS OPERATIONS","02.30 - Estimating & Accounting"],["02 - BUSINESS OPERATIONS","02.31 Credit Card Fee (3.2%)"],["02 - BUSINESS OPERATIONS","02.32 Credit Card Fee"],["02 - BUSINESS OPERATIONS","02.40 - Design/Value Engineering"],["02 - BUSINESS OPERATIONS","02.50 - Jobsite Safety/Security"],["02 - BUSINESS OPERATIONS","02.60 In House Labor "],["03 - LAND & SITE IMPROVEMENT","03.00 - Engineering"],["03 - LAND & SITE IMPROVEMENT","03.10 - Excavation"],["03 - LAND & SITE IMPROVEMENT","03.20 - Surveys"],["03 - LAND & SITE IMPROVEMENT","03.30 - Demolition Labor"],["03 - LAND & SITE IMPROVEMENT","03.31 - General Demo Materials"],["03 - LAND & SITE IMPROVEMENT","03.32- Mitigation Labor"],["03 - LAND & SITE IMPROVEMENT","03.33 - Mitigation Materials "],["03 - LAND & SITE IMPROVEMENT","03.40 - Asbestos Removal"],["03 - LAND & SITE IMPROVEMENT","03.50 - Protective Materials"],["03 - LAND & SITE IMPROVEMENT","03.60 - Dirt/Gravel"],["04 - FOUNDATION & BASEMENT","04.00 - Termite Treatment"],["04 - FOUNDATION & BASEMENT","04.10 - Footing"],["04 - FOUNDATION & BASEMENT","04.20 - Poured Wall"],["04 - FOUNDATION & BASEMENT","04.30 - Slab Grade & Gravel"],["04 - FOUNDATION & BASEMENT","04.40 - Block"],["04 - FOUNDATION & BASEMENT","04.50 - Concrete Pump"],["04 - FOUNDATION & BASEMENT","04.60 - Waterproofing"],["04 - FOUNDATION & BASEMENT","04.70 - Concrete Labor"],["04 - FOUNDATION & BASEMENT","04.71 Concrete Materials "],["04 - FOUNDATION & BASEMENT","Concrete"],["05 - FRAMING","05.00 - Framing Materials"],["05 - FRAMING","05.01 - Framing Labor"],["05 - FRAMING","05.10 - Siding Materials"],["05 - FRAMING","05.11 - Siding Labor"],["05 - FRAMING","05.20 - Exterior Trim Materials"],["05 - FRAMING","05.21 - Exterior Trim Labor"],["05 - FRAMING","05.30 - Structural Steel"],["06 - ROOFING","06.00 - Roofing"],["06 - ROOFING","06.10 - Flashing Materials"],["06 - ROOFING","06.11 - Flashing Labor"],["06 - ROOFING","06.20 - Skylights Material "],["06 - ROOFING","06.21 - Skylights Labor"],["06 - ROOFING","06.30 - Gutters & Downspouts"],["07 - PLUMBING","07.00 - Plumbing Rough Materials"],["07 - PLUMBING","07.01 - Plumbing Finished Materials "],["07 - PLUMBING","07.02 - Plumbing Labor"],["07 - PLUMBING","07.10 Septic Tank System"],["07 - PLUMBING","07.20 Underground Sewage & Water"],["08 - ELECTRICAL","08.00 - Electrical Materials"],["08 - ELECTRICAL","08.01 - Electrical Labor"],["08 - ELECTRICAL","08.02 - Electrical - Labor And Materials"],["08 - ELECTRICAL","08.10 - Lighting"],["08 - ELECTRICAL","08.20 - Solar"],["09 - HVAC","09.00 - HVAC"],["09 - HVAC","09.10 - Exhaust Vent - Materials"],["09 - HVAC","09.11 - Exhaust Venting Labor"],["09 - HVAC","09.20 - Gas Lines"],["10 - INSULATION & DRYWALL","10.00 Drywall Materials"],["10 - INSULATION & DRYWALL","10.01 - Drywall Labor"],["10 - INSULATION & DRYWALL","10.10 Insulation Materials"],["10 - INSULATION & DRYWALL","10.11 - Insulation Labor"],["10 - INSULATION & DRYWALL","10.20 - Drop Ceiling Material"],["10 - INSULATION & DRYWALL","10.21 - Drop Ceiling Labor"],["11 - GLASS & MIRRORS","11.00 - Glass"],["11 - GLASS & MIRRORS","11.10 Shower Door - Materials"],["11 - GLASS & MIRRORS","11.11 - Shower Doors Labor"],["11 - GLASS & MIRRORS","11.20 - Mirrors"],["11 - GLASS & MIRRORS","11.30 - Bathroom Hardware"],["12 - CARPENTRY & COUNTERTOPS","12.00 - Trim Carpentry Materials"],["12 - CARPENTRY & COUNTERTOPS","12.10 - Trim Carpentry Labor"],["12 - CARPENTRY & COUNTERTOPS","12.11 - Carpentry Materials "],["12 - CARPENTRY & COUNTERTOPS","12.30 - Cabinetry Materials"],["12 - CARPENTRY & COUNTERTOPS","12.31 - Cabinets Install Labor"],["12 - CARPENTRY & COUNTERTOPS","12.32 - Cabinets Hardware"],["12 - CARPENTRY & COUNTERTOPS","12.40 - Countertops Install Labor And Materials"],["12 - CARPENTRY & COUNTERTOPS","12.50 - Countertops Material"],["13 - WINDOWS & DOORS","13.00 Interior Door Materials "],["13 - WINDOWS & DOORS","13.01 - Interior Doors Labor"],["13 - WINDOWS & DOORS","13.10 - Exterior Doors Materials"],["13 - WINDOWS & DOORS","13.11 - Exterior Doors Labor"],["13 - WINDOWS & DOORS","13.20 - Windows Materials"],["13 - WINDOWS & DOORS","13.21 - Windows Installation Labor"],["13 - WINDOWS & DOORS","13.30 - Door Hardware"],["13 - WINDOWS & DOORS","13.31 - Door Hardware Labor"],["13 - WINDOWS & DOORS","13.40 - Garage Doors"],["14 - PAINT & WALLCOVERING","14.00 - Paint Materials"],["14 - PAINT & WALLCOVERING","14.01 - Paint Labor"],["14 - PAINT & WALLCOVERING","14.10 - Wallpaper Material"],["14 - PAINT & WALLCOVERING","14.11 - Wallpaper Labor"],["15 - FLOORING & TILE","15.00 - Tile Materials"],["15 - FLOORING & TILE","15.01 - Tile Labor"],["15 - FLOORING & TILE","15.10 - Flooring Materials"],["15 - FLOORING & TILE","15.11 - Flooring Labor"],["15 - FLOORING & TILE","15.20 - Staircase Materials"],["15 - FLOORING & TILE","15.21 Staircase Labor"],["15 - FLOORING & TILE","15.30 - Carpet Materials"],["15 - FLOORING & TILE","15.31 - Carpet Labor"],["15 - FLOORING & TILE","15.40 - Backsplash"],["15 - FLOORING & TILE","15.50 - Hardwood Materials"],["15 - FLOORING & TILE","15.51 - Hardwood Labor"],["16 - APPLIANCES","16.00 - Appliances"],["16 - APPLIANCES","16.01 - Appliances Labor"],["17 - MASONRY & FIREPLACE","17.00 - Brick Materials"],["17 - MASONRY & FIREPLACE","17.01 - Brick Labor"],["17 - MASONRY & FIREPLACE","17.10 - Fireplace"],["17 - MASONRY & FIREPLACE","17.20 - Masonry Materials"],["17 - MASONRY & FIREPLACE","17.21 - Masonry Labor"],["18 - EXTERIOR WORKS","18.00 - Driveway"],["18 - EXTERIOR WORKS","18.10 - Concrete Pump"],["18 - EXTERIOR WORKS","18.20 - Topsoil"],["18 - EXTERIOR WORKS","18.30 - Fence Materials"],["18 - EXTERIOR WORKS","18.31 - Fence Labor"],["18 - EXTERIOR WORKS","18.40 - Deck Materials"],["18 - EXTERIOR WORKS","18.41 - Deck Labor"],["18 - EXTERIOR WORKS","18.50 - Retaining Walls"],["19 - CLEANUP","19.00 - General Site Cleanup"],["19 - CLEANUP","19.23 Containment"],["19 - CLEANUP","19.30 - Remediation Labor"],["19 - CLEANUP","19.35 Remediation Materials"],["19 - CLEANUP","19.10 - Dumpsters"],["19 - CLEANUP","19.11 - Haul Debris - Per Truck Load"],["20 - Fees and Taxes","20.00 Tax"],["Buildertrend Default","Buildertrend Flat Rate"],["QuickBooks Import","Credit Card Fees"],["QuickBooks Import","Labor"],["QuickBooks Import","Services"]];
function btCostCodeValue(category,code){return JSON.stringify([category,code]);}
function btCostCodeOptions(po){const selected=btCostCodeValue(po?.parentGroup,po?.costCode);return '<option value="">Choose a Buildertrend cost code…</option>'+[...new Set(BT_COST_CODES.map(r=>r[0]))].map(category=>`<optgroup label="${E(category)}">${BT_COST_CODES.filter(r=>r[0]===category).map(([cat,code])=>`<option value="${E(btCostCodeValue(cat,code))}" ${selected===btCostCodeValue(cat,code)?'selected':''}>${E(code)}</option>`).join('')}</optgroup>`).join('');}
function btSelectedCostCode(value){return BT_COST_CODES.find(([category,code])=>btCostCodeValue(category,code)===value);}

// Business-profit funding is limited to the user's designated shop job.
// Job numbers are unique in the project editor. Fail closed if imported data duplicates one.
function shopProfitFunding(project){
 const jobNo=String(project?.jobNo||'').trim().toUpperCase();
 if(jobNo!=='JJ-1061'||String(project?.name||'').trim().toUpperCase()!=='888 SHOP')return false;
 const matches=(state.projects||[]).filter(p=>String(p.jobNo||'').trim().toUpperCase()===jobNo);
 return matches.length===1&&String(matches[0].id)===String(project.id);
}

// Current funding is allocated per job, oldest extra-work P.O. first. Historical
// work/payment snapshots are never rewritten when the funding rule is applied.
function extraPayout(project,po){const c=doc?.configs?.[key(project,po)]||{},plan=doc?.stagePlans?.[key(project,po)];return plan?plan.stages.reduce((n,s)=>n+s.budgetCents,0):Number(c.reserveBudgetCents??po.reserveBudgetCents??0);}
function jobFunding(project){
 const gross=projectEntries(project).filter(x=>!reservePO(x.po)).reduce((n,x)=>n+costEntry(x).touchup,0),profit=shopProfitFunding(project),records=new Map();let remaining=Math.max(0,gross);
 const ordered=(project.pos||[]).map((po,index)=>({po,index,date:Date.parse(po.createdAt)||0})).filter(x=>reservePO(x.po)).sort((a,b)=>a.date-b.date||(a.date?String(a.po.id).localeCompare(String(b.po.id)):a.index-b.index));
 for(const {po}of ordered){const total=extraPayout(project,po),touchup=profit?0:Math.min(Math.max(0,total),remaining);remaining-=touchup;records.set(String(po.id),{total,touchup,reserve:total-touchup,touchupFirst:!profit});}
 return {gross,remaining,records,ordered};
}
function reserveFunding(project,po){return jobFunding(project).records.get(String(po.id))||{total:0,touchup:0,reserve:0,touchupFirst:!shopProfitFunding(project)};}
function jobTouchupUsed(project){const funds=jobFunding(project);return funds.gross-funds.remaining;}
function fundingCapacity(project,po=null,touchupFirst=true){
 const totals=poPayoutTotals(project),funds=jobFunding(project),prior=po?funds.records.get(String(po.id)):{total:0};
 const total=(touchupFirst?totals.touchup:0)+totals.reserve+(prior?.total||0);let available=funds.gross;
 for(const row of funds.ordered){if(po&&String(row.po.id)===String(po.id))break;available-=funds.records.get(String(row.po.id)).touchup;}
 const touchup=touchupFirst?Math.min(Math.max(0,total),Math.max(0,available)):0;
 return {total,touchup,reserve:total-touchup};
}
function drawExtraFunding(amount,capacity,touchupFirst){const touchup=touchupFirst?Math.min(amount,capacity.touchup):0;return {touchup,reserve:amount-touchup};}
function entryFunding(x){
 const po=x.parent||x.po,root=reserveFunding(x.p,po);if(!x.stage)return root;
 const stages=x.plan.stages,total=stages.reduce((n,s)=>n+s.budgetCents,0);let used=0;
 for(let i=0;i<stages.length;i++){const stage=stages[i],touchup=i===stages.length-1?root.touchup-used:Math.floor(root.touchup*stage.budgetCents/total);if(stage.id===x.stage.id)return {...root,total:stage.budgetCents,touchup,reserve:stage.budgetCents-touchup};used+=touchup;}
 return root;
}
function fundingSummary(x){const f=entryFunding(x);return f.touchupFirst?'Touch-up '+M(f.touchup)+' · Reserve '+M(f.reserve):'Paid from job reserve';}
function fundingSnapshot(x){if(!reservePO(x.po))return {};const f=entryFunding(x);return f.touchupFirst?{extraFundingOrder:'touchup-first',touchupFundingCents:f.touchup,reserveFundingCents:f.reserve}:{};}
function recordedFundingLabel(w,workId){const current=workId?entry(workId):null;if(current&&reservePO(current.po))return fundingSummary(current);return w.extraFundingOrder==='touchup-first'?'Touch-up '+M(w.touchupFundingCents||0)+' · Reserve '+M(w.reserveFundingCents||0):'Paid from job reserve';}

// Extra work is a standalone P.O.; it never creates or relinks an estimate row.
let reserveOpening=false;
window.openReservePO=async function(poId){
 const opened=document.querySelector('.jj-reserve-po[open]');if(reserveOpening||opened){opened?.querySelector('input:not([disabled])')?.focus();return;}reserveOpening=true;
 try{
  if(!await flushEdits())return;
  if(busy)throw Error('Please wait for the current save to finish.');
  const project=selectedProject();if(!project)throw Error('Choose a job first.');
  await load();
  if(String(selectedProject()?.id)!==String(project.id))throw Error('The selected job changed. Open Create P.O. on the intended job.');
  const existing=poId?(project.pos||[]).find(po=>String(po.id)===String(poId)):null;
  if(poId&&!existing)throw Error('This P.O. no longer exists.');
  const x=existing?{p:project,po:existing,key:key(project,existing)}:null;
  if(x&&(!reservePO(existing)||existing.status!=='Draft'||hasStagePlan(project,existing)||ledgerHistoryFor(doc,x.key)))throw Error('Only a draft reserve P.O. without split lines or work history can have its original details changed.');
  const signature=x?JSON.stringify({po:existing,config:cfg(x)}):null;

  const before=x?payoutBudget(x):0,profitFunded=shopProfitFunding(project),touchupFirst=!profitFunded,capacity=fundingCapacity(project,existing,touchupFirst),available=capacity.total;
  const box=document.createElement('dialog');box.className='jj-bulk-payout jj-reserve-po';
  box.innerHTML=`<form><h2>${x?'Edit':'Create'} P.O.</h2><p><b>${E(project.name)}</b> · ${E(project.jobNo||'')}</p><p>${profitFunded?'Shop expense · Funded by business profit':touchupFirst?'Extra work · Uses touch-up funds first, then job reserve':'Extra work · Paid from this job’s reserve'}</p><div class="jj-bulk-fields"><label>Cost code<select name="costCode" required>${btCostCodeOptions(existing)}</select><small data-cost-category>${existing?.parentGroup?E(existing.parentGroup)+(existing.costCode?'':' · Choose the matching cost code'):'Choose from your Buildertrend cost codes.'}</small></label><label>${profitFunded?'Payout from business profit ($)':'P.O. payout ($)'}<input name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal" value="${x?(before/100).toFixed(2):''}"></label></div><label>P.O. title<input name="title" required maxlength="200" value="${E(existing?getPOBaseTitle(existing):'')}"></label><label>Description<textarea name="description" required rows="3" maxlength="10000">${E(existing?.description||'')}</textarea></label>${x?'':`<div class="jj-bulk-fields"><label>Assign to<select name="team"><option value="house">In-house</option><option value="sub">Sub / supplier</option></select></label><label data-house>Employee<select name="employee"><option value="">Unassigned — choose before approval</option>${names.map(n=>`<option>${E(n)}</option>`).join('')}</select></label><label data-sub hidden>Sub / supplier<select name="company"><option value="">Unassigned — choose before approval</option>${Object.entries(doc.companies||{}).map(([id,c])=>`<option value="${E(id)}">${E(c.name)}</option>`).join('')}</select></label></div>`}<div class="jj-reserve-preview" aria-live="polite">${touchupFirst?`<p>Touch-up available: <b>${M(capacity.touchup)}</b></p><p>Job reserve available: <b>${M(capacity.reserve)}</b></p><p>This P.O. uses: <b data-funding-draw></b></p>`:`<p>${profitFunded?'Shop reserve balance':'Job reserve available'}: <b>${M(available)}</b></p>`}<p>${touchupFirst?'Combined funds after this P.O.':'After this P.O.'}: <b data-remaining>${M(available-before)}</b></p></div>${profitFunded?'<p class="jj-shop-profit-note"><b>Business-profit funded:</b> A negative reserve is allowed for 888 SHOP (JJ-1061) only.</p>':''}<small>${touchupFirst?'Available touch-up funds are used first. Only the remainder comes from job reserve.':'Uses the current projected job reserve.'} Draft P.O.s set this money aside immediately. Approval and payment do not deduct it a second time.</small><p class="jj-bulk-error" role="alert"></p><footer><button type="button" data-cancel>Cancel</button><button type="submit" data-submit>${x?'Save changes':'Create draft P.O.'}</button></footer></form>`;
  document.body.append(box);box.addEventListener('close',()=>box.remove(),{once:true});const form=box.querySelector('form'),submit=box.querySelector('[data-submit]'),draftId=(project.jobNo||'PO')+'-R-'+crypto.randomUUID();let saving=false,createdId=null;
  const preview=()=>{const amount=cents(form.elements.amount.value),draw=drawExtraFunding(Math.max(0,amount),capacity,touchupFirst);box.querySelector('[data-remaining]').textContent=M(available-amount);const label=box.querySelector('[data-funding-draw]');if(label)label.textContent='Touch-up '+M(draw.touchup)+' · Reserve '+M(draw.reserve);box.querySelector('[role=alert]').textContent=!profitFunded&&amount>available?'This payout exceeds the available '+(touchupFirst?'touch-up and reserve funds.':'job reserve.'):'';};
  form.elements.costCode.onchange=()=>{const selected=btSelectedCostCode(form.elements.costCode.value);box.querySelector('[data-cost-category]').textContent=selected?selected[0]:'Choose from your Buildertrend cost codes.';};
  form.elements.amount.oninput=preview;form.elements.amount.addEventListener('wheel',e=>e.preventDefault(),{passive:false});
  if(!x)form.elements.team.onchange=()=>{box.querySelector('[data-house]').hidden=form.elements.team.value==='sub';box.querySelector('[data-sub]').hidden=form.elements.team.value!=='sub';};
  box.querySelector('[data-cancel]').onclick=()=>{if(!saving)box.close()};box.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  form.onsubmit=async event=>{
   event.preventDefault();if(saving||!form.reportValidity())return;saving=true;submit.disabled=true;submit.textContent='Saving draft…';
   const frozen=[...form.querySelectorAll('input,select,textarea')].filter(el=>!el.disabled);frozen.forEach(el=>el.disabled=true);
   try{
    if(busy)throw Error('Another save is in progress. Please try again.');await load();
    const current=state.projects.find(p=>String(p.id)===String(project.id));if(!current)throw Error('This job no longer exists.');
    const fresh=x?parentEntry(x.key):null;
    if(x&&(!fresh||fresh.po.status!=='Draft'||hasStagePlan(current,fresh.po)||ledgerHistoryFor(doc,x.key)||JSON.stringify({po:fresh.po,config:cfg(fresh)})!==signature))throw Error('This P.O. changed. Close and review it again.');
    const chosenCode=btSelectedCostCode(form.elements.costCode.value);if(!chosenCode)throw Error('Choose a cost code from the Buildertrend list.');
    const [category,costCode]=chosenCode;
    const amount=cents(form.elements.amount.value),title=form.elements.title.value.trim(),description=form.elements.description.value.trim(),currentCapacity=fundingCapacity(current,fresh?.po||null,touchupFirst),draw=drawExtraFunding(amount,currentCapacity,touchupFirst),fundingPatch=touchupFirst?{extraFundingOrder:'touchup-first',touchupFundingCents:draw.touchup}:{};
    if(!category||!title||!description)throw Error('Choose a cost code and enter the title and description.');
    if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Use a positive payout amount.');
    if(!shopProfitFunding(current)&&amount>currentCapacity.total)throw Error('Use a payout no greater than the available '+(touchupFirst?'touch-up and reserve funds':'job reserve')+' ('+M(currentCapacity.total)+').');
    if(fresh){const c={...cfg(fresh),reserveBudgetCents:amount,...fundingPatch};if(!await change(d=>{d.configs[fresh.key]=c;},false))return;Object.assign(fresh.po,{line:title,title,description,parentGroup:category,costCode,costCodeSource:'Buildertrend',...fundingPatch});}
    else{
     const sub=form.elements.team.value==='sub',company=form.elements.company.value,employee=form.elements.employee.value;
     if(sub&&company&&!doc.companies[company])throw Error('Choose a current sub / supplier.');
     current.pos||=[];if(current.pos.some(po=>po.id===draftId)){createdId=draftId;}else{const po={id:draftId,line:title,title,description,parentGroup:category,costCode,costCodeSource:'Buildertrend',sourceEstimateKey:'reserve:'+crypto.randomUUID(),fundingSource:'job-reserve',reserveBudgetCents:amount,...fundingPatch,builderCost:0,status:'Draft',preApprovedBy:'',approvedBy:'',subs:sub,subId:sub?company:'',subPct:100,splits:[{name:sub?'':employee,pct:100}],createdAt:new Date().toISOString(),createdBy:state.currentUser};current.pos.push(po);createdId=po.id;}openPOIds.add(createdId);
    }
    saveState(false);box.close();poHubView='splits';renderAll();if(String(selectedProject()?.id)===String(current.id)){renderPayByLine();go('paybyline');const targetKey=key(current,{id:createdId||existing?.id});const card=[...document.querySelectorAll('.jj-work-controls[data-key]')].find(el=>el.dataset.key===targetKey)?.closest('.po');card?.scrollIntoView({block:'nearest',behavior:'smooth'});}toast(x?'Reserve P.O. updated — saving to cloud…':'Reserve P.O. created — saving to cloud…');
   }catch(error){box.querySelector('[role=alert]').textContent=error.message;}finally{saving=false;if(box.isConnected){frozen.forEach(el=>el.disabled=false);submit.disabled=false;submit.textContent=x?'Save changes':'Create draft P.O.';}}
  };preview();box.showModal();
 }catch(error){err(error)}finally{reserveOpening=false;}
};
const reserveStyle=document.createElement('style');reserveStyle.textContent='.jj-reserve-po form>label{margin-top:14px}.jj-reserve-po textarea{width:100%;box-sizing:border-box;border:1px solid #8293a5;border-radius:8px;padding:10px;font:inherit;color:inherit;background:inherit;resize:vertical}.jj-reserve-preview{border:1px solid #b59a62;border-radius:10px;padding:6px 14px;margin:16px 0}.jj-reserve-po small{display:block;line-height:1.5}.jj-reserve-po h2{margin:0}';document.head.append(reserveStyle);

// Team changes preserve payout amounts unless the user explicitly chooses standard rates.
window.openBulkPOTeam=async function(){
 try{
  const previous=document.querySelector('.jj-bulk-team');if(previous?.open)return;previous?.remove();
  if(busy)throw Error('A save is in progress. Please try again in a moment.');
  const project=selectedProject(),ids=new Set(selectedPOs().map(po=>String(po.id)));
  if(!ids.size)throw Error('Select at least one P.O. first.');
  await load();const eligible=[],skipped=[];
  for(const po of project.pos.filter(po=>ids.has(String(po.id)))){
   const x={p:project,po,key:key(project,po)},reason=reservePO(po)?'Reserve-funded P.O. — edit its dollar payout individually':po.status!=='Draft'?'Undo Approval first':po.material?'Material P.O. — stays with supplier / sub':doc.stagePlans?.[x.key]?'Edit split lines individually':bulkActiveHistoryFor(doc,x.key)?'Active work or payment — edit individually':!Number.isFinite(Number(po.builderCost))||cents(po.builderCost)<=0?'Builder cost is missing':'';
   if(reason){skipped.push(getPOBaseTitle(po)+': '+reason);continue;}
   const c=clone(cfg(x)),builder=cents(po.builderCost),pct=Number(c.sub?c.subPct:c.housePct??60);
   if(!Number.isFinite(pct)||pct<0||pct>100){skipped.push(getPOBaseTitle(po)+': Check current payout first');continue;}
   eligible.push({key:x.key,title:getPOBaseTitle(po),builder,config:c,pct,signature:JSON.stringify({po,c}),before:Math.round(builder*pct/100)});
  }
  const box=document.createElement('dialog');box.className='jj-bulk-payout jj-bulk-team';
  box.innerHTML=`<form><h2>Change Selected P.O. Team</h2><p>${eligible.length} eligible P.O.${eligible.length===1?'':'s'} · ${E(project.name)}</p>${skipped.length?`<details ${!eligible.length?'open':''}><summary>${skipped.length} P.O.${skipped.length===1?'':'s'} excluded</summary><ul>${skipped.map(s=>'<li>'+E(s)+'</li>').join('')}</ul></details>`:''}<div data-edit><div class="jj-bulk-fields"><label>Change to<select name="team"><option value="house">In-house</option><option value="sub">Sub</option></select></label><label>Payout<select name="payout"><option value="keep">Keep current payout amounts</option><option value="standard">Use standard rate (60% in-house / 75% sub)</option></select></label></div><div class="jj-bulk-fields"><label data-house>Employee assignment<select name="employee"><option value="">Keep existing crew assignments</option>${names.map(n=>`<option value="${E(n)}">${E(n)} — 100%</option>`).join('')}</select></label><label data-sub hidden>Subcontractor<select name="company"><option value="">Keep existing sub assignments</option>${Object.entries(doc.companies||{}).map(([id,c])=>`<option value="${E(id)}">${E(c.name)}</option>`).join('')}</select></label></div><p>Unassigned P.O.s stay unassigned unless you choose a person or sub. All changes remain in Draft.</p></div><div data-review hidden></div><p class="jj-bulk-error" role="alert"></p><p data-total aria-live="polite"></p><footer><button type="button" data-cancel>Cancel</button><button type="button" data-back hidden>Back</button><button type="submit" data-submit>Review changes</button></footer></form>`;
  document.body.append(box);box.addEventListener('close',()=>box.remove(),{once:true});const form=box.querySelector('form'),submit=box.querySelector('[data-submit]');let reviewed=null,saving=false;
  function proposals(){const sub=form.elements.team.value==='sub';return eligible.map(r=>{const c=clone(r.config),pct=form.elements.payout.value==='standard'?(sub?75:60):r.pct;c.sub=sub;c[sub?'subPct':'housePct']=pct;if(sub&&form.elements.company.value)c.company=form.elements.company.value;if(!sub&&form.elements.employee.value)c.splits=[{name:form.elements.employee.value,pct:100}];return {...r,next:c,after:Math.round(r.builder*pct/100)};});}
  function assignee(c){return c.sub?(doc.companies?.[c.company]?.name||'Unassigned sub'):(c.splits||[]).filter(s=>s.name&&Number(s.pct)>0).map(s=>s.name+' '+Number(s.pct).toFixed(2)+'%').join(' · ')||'Unassigned crew';}
  function back(){reviewed=null;box.querySelector('[data-edit]').hidden=false;box.querySelector('[data-review]').hidden=true;box.querySelector('[data-back]').hidden=true;box.querySelector('[data-house]').hidden=form.elements.team.value==='sub';box.querySelector('[data-sub]').hidden=form.elements.team.value!=='sub';submit.textContent='Review changes';submit.disabled=!eligible.length;box.querySelector('[data-total]').textContent='Selected payout total: '+M(eligible.reduce((n,r)=>n+r.before,0))+' → '+M(proposals().reduce((n,r)=>n+r.after,0));}
  form.onchange=back;box.querySelector('[data-back]').onclick=back;box.querySelector('[data-cancel]').onclick=()=>{if(!saving)box.close()};box.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  form.onsubmit=async e=>{e.preventDefault();if(saving||!eligible.length)return;
   if(!reviewed){reviewed=proposals();box.querySelector('[data-edit]').hidden=true;const review=box.querySelector('[data-review]');review.hidden=false;review.innerHTML=reviewed.map(r=>`<div class="jj-bulk-review-row"><div><b>${E(r.title)}</b><small>${r.config.sub?'Sub':'In-house'} → ${r.next.sub?'Sub':'In-house'}</small><small>${E(assignee(r.next))}</small></div><div>${M(r.before)} → <b>${M(r.after)}</b><small>${Number(r.next.sub?r.next.subPct:r.next.housePct).toFixed(2)}% of builder cost</small></div></div>`).join('');box.querySelector('[data-back]').hidden=false;submit.textContent='Apply to '+reviewed.length+' P.O.s';return;}
   saving=true;submit.disabled=true;submit.textContent='Saving…';box.querySelector('[data-back]').disabled=true;box.querySelector('[data-cancel]').disabled=true;
   try{
    if(busy)throw Error('Another save is in progress. Please try again.');await load();
    for(const r of reviewed){const x=parentEntry(r.key);if(!x||x.po.status!=='Draft'||x.po.material||doc.stagePlans?.[r.key]||bulkActiveHistoryFor(doc,r.key)||JSON.stringify({po:x.po,c:cfg(x)})!==r.signature)throw Error('A selected P.O. changed. Close this window and review again.');if(r.next.sub&&r.next.company&&!doc.companies[r.next.company])throw Error('A selected sub changed. Close this window and review again.');}
    const ok=await change(d=>{for(const r of reviewed)d.configs[r.key]=clone(r.next);});
    if(ok){box.close();renderAll();toast(reviewed.length+' P.O. teams updated');}else box.querySelector('[role=alert]').textContent='Changes were not saved. Close and review again.';
   }catch(error){box.querySelector('[role=alert]').textContent=error.message;}finally{saving=false;if(box.isConnected){submit.disabled=true;submit.textContent='Close and review again';box.querySelector('[data-cancel]').disabled=false;}}
  };back();box.showModal();
 }catch(error){err(error)}
};

async function createSplitLine(k){
 if(!doc){await load();renderPayByLine();}if(doc.stagePlans?.[k]){collapsedSplitPOs.delete(k);renderPayByLine();return;}
 const x=parentEntry(k);if(!x)return;const c=cfg(x);
 if(await change(d=>{
  const fresh=parentEntry(k);if(!fresh||fresh.po.status!=='Draft')throw Error('Undo approval before splitting this P.O.');
  if(d.stagePlans?.[k])throw Error('This P.O. already has split lines.');if(ledgerHistoryFor(d,k))throw Error('This P.O. has work or payment history and cannot be split.');
  const budget=payoutBudget(fresh);
  if(!Number.isSafeInteger(budget)||budget<2)throw Error('The payout must be at least $0.02 to split.');
  const first=Math.ceil(budget/2),make=(title,description,amount,crew)=>({id:crypto.randomUUID(),title,description,budgetCents:amount,status:'Draft',kind:c.sub?'Sub':'In-house',company:c.company||'',crew});
  d.stagePlans||={};d.stagePlans[k]={version:1,parentKey:k,parentSnapshot:clone(fresh.po),budgetCents:budget,stages:[make(getPOBaseTitle(fresh.po),description(fresh),first,clone(c.splits?.length?c.splits:[{name:names[0],pct:100}])),make('','',budget-first,[{name:names[0],pct:100}])]};
  const created=d.stagePlans[k];let remainder=cents(fresh.po.builderCost);created.stages.forEach((s,i)=>{s.scopeBuilderCents=i===created.stages.length-1?remainder:Math.round(cents(fresh.po.builderCost)*s.budgetCents/budget);remainder-=s.scopeBuilderCents;});
 })){renderAll();toast('Split created. Name the new line and describe its work before approving.');}
}
async function undoSplitLine(k){
 if(await change(d=>{const plan=d.stagePlans?.[k];if(!plan)throw Error('Split no longer exists.');if(plan.stages.some(s=>s.status!=='Draft'))throw Error('Undo both approvals first.');
  const ids=JSON.parse(k);for(const s of plan.stages){const wk=JSON.stringify([...ids,String(s.id)]);if(ledgerHistoryFor(d,wk))throw Error('Split lines with work or payment history must be retained.');}
  delete d.stagePlans[k];
 })){renderAll();toast('Split removed. Original P.O. and crew restored.');}
}

function stageEntries(p,parent,plan){
 const parentKey=key(p,parent),stages=plan.stages||[],total=stages.reduce((sum,s)=>sum+Number(s.budgetCents||0),0);
 let remaining=cents(parent.builderCost);
 return stages.map((stage,i)=>{
  const share=Number.isSafeInteger(stage.scopeBuilderCents)?stage.scopeBuilderCents:(i===stages.length-1?remaining:Math.round(cents(parent.builderCost)*stage.budgetCents/total));remaining-=share;
  const po={...parent,line:stage.title,title:stage.title,description:stage.description||'',builderCost:share/100,status:stage.status,approvedBy:stage.approvedBy||'',splits:clone(stage.crew||[]),subs:stage.kind==='Sub',subId:stage.company||''};
  return {p,po,parent,parentKey,plan,stage,key:JSON.stringify([String(p.id),String(parent.id),String(stage.id)])};
 });
}
function stageAlloc(x){
 const s=x.stage;if(s.kind==='Sub')return [{person:doc?(doc.companies?.[s.company]?.name||'Unassigned sub'):'Loading subcontractor…',companyId:s.company,pct:100,amount:s.budgetCents}];
 const crew=(s.crew||[]).filter(p=>p.name&&Number(p.pct)>0),raw=crew.map(p=>s.budgetCents*Number(p.pct)/100),amounts=raw.map(v=>Math.floor(v+1e-8));
 let remainder=Math.round(raw.reduce((sum,v)=>sum+v,0))-amounts.reduce((sum,v)=>sum+v,0);
 for(const i of raw.map((v,i)=>i).sort((a,b)=>(raw[b]-amounts[b])-(raw[a]-amounts[a])||a-b)){if(remainder<=0)break;amounts[i]++;remainder--;}
 return crew.map((p,i)=>({person:p.name,pct:Number(p.pct),amount:amounts[i]}));
}
function stageRecord(d,x){const s=d.stagePlans?.[x.parentKey]?.stages?.find(s=>s.id===x.stage.id);if(!s)throw Error('This split changed. Refresh before continuing.');return s;}
function hasStagePlan(p,po){return !!doc?.stagePlans?.[key(p,po)];}
let editingStageKey=null;
const stageDrafts=new Map(),collapsedSplitPOs=new Set();
function rememberStageForm(form){stageDrafts.set(form.dataset.key,{title:form.elements.stageTitle.value,description:form.elements.stageDescription.value,budgetCents:cents(form.elements.stageBudget.value),kind:form.elements.stageSub.checked?'Sub':'In-house',company:form.elements.stageCompany.value,crew:readStageCrew(form)});}
function splitParentHTML(p,po){
 for(const f of document.querySelectorAll('[data-form="stage-edit"]'))if(f.dataset.key===editingStageKey)rememberStageForm(f);
 const parentKey=key(p,po),items=stageEntries(p,po,doc.stagePlans[parentKey]),expanded=!collapsedSplitPOs.has(parentKey),budget=items.reduce((sum,x)=>sum+payoutBudget(x),0),touchup=items.reduce((sum,x)=>sum+costEntry(x).touchup,0);
 const approvedCount=items.filter(x=>x.stage.status==='Approved').length,status=approvedCount===items.length&&items.length?'Approved':approvedCount?'Partly approved':'Draft',parentGroup=getPOParentGroup(po);
 const html=`<article class="card po jj-split-parent ${expanded?'expanded':''}"><div class="po-head" data-wp="stage-toggle" data-value="${E(parentKey)}" role="button" tabindex="0" aria-expanded="${expanded}"><div class="po-summary"><label onclick="event.stopPropagation()"><input type="checkbox" aria-label="Select P.O." data-po-id="${E(JSON.stringify(po.id))}" ${isPOSelected(po)?'checked':''} onchange="togglePOSelection(JSON.parse(this.dataset.poId),this.checked)"></label><div class="po-chevron">›</div><div class="po-title-area">${parentGroup?`<div class="po-parent-group-label">${E(parentGroup)}</div>`:""}<h4>${E(getPOBaseTitle(po))}</h4><small>Builder Cost ${money(po.builderCost)}</small><small class="jj-split-id">${E(po.id)} · ${items.length} split lines</small></div></div><div class="po-quick"><span><b>${M(budget)}</b> payout</span><span class="pill ${status==='Approved'?'pill-green':status==='Draft'?'pill-red':'pill-gold'}">${status}</span><span class="jj-split-open-label">${expanded?'Close':'Open'}</span></div></div>${expanded?`<div class="jj-split-body"><div class="jj-split-totals"><div><small>Builder cost</small><b>${money(po.builderCost)}</b></div><div><small>Combined payout</small><b>${M(budget)}</b></div><div><small>Touch-up · ${poPayoutPercent(touchup,cents(po.builderCost))}</small><b>${M(touchup)}</b></div><div><small>Reserve</small><b>${M(cents(po.builderCost)-budget-touchup)}</b></div></div><div class="section-head"><div><h3>P.O. Split</h3><small>Combined payout ${M(budget)} · 100% assigned to split lines</small></div></div><div class="jj-split-lines">${items.map((x,i)=>`<section class="jj-split-line ${x.stage.status==='Approved'?(x.stage.kind==='Sub'?'jj-split-approved-sub':'jj-split-approved-house'):''}" data-stage-key="${E(x.key)}"><div class="section-head"><span class="badge">${i===0?'Original line':'New split line'} · ${E(x.stage.status)}</span><b data-stage-budget-summary>${M(editingStageKey===x.key?(stageDrafts.get(x.key)?.budgetCents??x.stage.budgetCents):x.stage.budgetCents)}</b></div>${editingStageKey===x.key?stageFormHTML(x):`${x.stage.status==='Draft'?quickStageHTML(x):`<div class="jj-title-description"><div class="jj-inline-title"><small>P.O. title</small><h3>${E(x.stage.title||'Name this split line')}</h3></div><div><label>Description</label><div class="jj-description jj-description-scroll" tabindex="0">${E(description(x))}</div></div></div>${lockedNumbers(x)}`}<div class="jj-stage-crew-actions jj-split-footer">${x.stage.status==='Draft'?action('stage-approve',x.key,'Approve'):action('unapprove-edit',x.key,'Undo Approval')+(!doc.work[x.key]||incomplete(x.key)?action('complete',x.key,'Work complete'):'')}</div>`}</section>`).join('')}</div><div class="jj-split-footer">${action('stage-unsplit',parentKey,'Undo split')}</div></div>`:''}</article>`;
 return payoutHeaderHTML(html,po,budget);
}
function stageCrewHTML(crew,budget){const amounts=stageAlloc({stage:{kind:'In-house',crew:crew.map((c,i)=>({...c,name:String(i)})),budgetCents:budget}});return crew.map((c,i)=>`<div class="split-grid" data-stage-crew-row><label><span class="jj-employee-heading">Employee</span><select class="input" name="crewName${i}">${[...new Set([...names,...crew.map(c=>c.name)])].filter(Boolean).map(n=>`<option ${n===c.name?'selected':''}>${E(n)}</option>`).join('')}</select></label><label><span class="jj-employee-heading">Split %</span><input class="input" name="crewPct${i}" type="number" min="0" max="100" step="0.01" data-exact-pct="${c.pct}" value="${Number(c.pct).toFixed(2)}"></label><label><span class="jj-employee-heading">Amount ($)</span><input class="input" name="crewAmount${i}" type="number" min="0" max="${budget/100}" step="0.01" value="${((amounts.find(a=>a.person===String(i))?.amount||0)/100).toFixed(2)}"></label></div>`).join('');}
function readStageCrew(form){return [...form.querySelectorAll('[data-stage-crew-row]')].map((row,i)=>({name:form.elements['crewName'+i].value.trim(),pct:Number(form.elements['crewPct'+i].dataset.exactPct??form.elements['crewPct'+i].value)}));}
function crewTotalHTML(crew,budget){const total=stageAlloc({stage:{kind:'In-house',crew,budgetCents:budget}}).reduce((n,a)=>n+a.amount,0);return `Employee total: ${M(total)} · Unallocated: ${M(budget-total)}<br>With multiple employees, changing one share automatically balances the others to 100%.`;}
function refreshCrewTotal(form){const label=form.querySelector('[data-crew-total]');if(label)label.innerHTML=crewTotalHTML(readStageCrew(form),cents(form.elements.stageBudget.value));}
function stageFormHTML(x){const s={...(stageDrafts.get(x.key)||x.stage)};const displayedCrew=s.crew?.length?s.crew:[{name:names[0]||'',pct:100}];if(x.plan.stages.some(stage=>stage.status==='Approved'))s.budgetCents=x.stage.budgetCents;return `<form data-form="stage-edit" data-key="${E(x.key)}"><div class="jj-title-description"><label class="jj-inline-title"><span>P.O. title</span><input class="input" name="stageTitle" required value="${E(s.title)}"></label><label>Description<textarea class="input" name="stageDescription" rows="3" required>${E(s.description)}</textarea></label></div><div class="jj-split-amounts"><label>Share of payout (%)<small class="jj-payout-reference">Total payout to split <strong>${M(x.plan.budgetCents)}</strong><span>${reservePO(x.po)?'Paid from job reserve':Number((x.plan.budgetCents/cents(x.parent.builderCost)*100).toFixed(2))+'% of builder cost · '+money(x.parent.builderCost)}</span></small><input class="input" name="stagePercent" type="number" min="0.01" max="99.99" step="0.01" value="${(s.budgetCents/x.plan.budgetCents*100).toFixed(2)}" ${x.plan.stages.some(stage=>stage.status==='Approved')?'readonly':''}></label><label>Share of payout ($)<input class="input" name="stageBudget" type="number" min="0.01" step="0.01" max="${(x.plan.budgetCents-1)/100}" value="${(s.budgetCents/100).toFixed(2)}" ${x.plan.stages.some(stage=>stage.status==='Approved')?'readonly':''}></label></div><label class="jj-stage-sub"><input name="stageSub" type="checkbox" ${s.kind==='Sub'?'checked':''} ${x.parent.material?'disabled':''}> ${x.parent.material?'Material / Sub':'Sub — this line only'}</label><div data-stage-sub-fields ${s.kind==='Sub'?'':'hidden'}><label>Subcontractor<select class="input" name="stageCompany" ${s.kind==='Sub'?'required':''}><option value="">Choose sub</option>${Object.entries(doc.companies).map(([id,c])=>`<option value="${E(id)}" ${s.company===id?'selected':''}>${E(c.name)}</option>`).join('')}</select></label>${action('company-new',x.key,'+ Add supplier / sub')}</div><div data-stage-employee-fields ${s.kind==='Sub'?'hidden':''}><div data-stage-crew>${stageCrewHTML(displayedCrew,s.budgetCents)}</div><p data-crew-total>${crewTotalHTML(displayedCrew,s.budgetCents)}</p><div class="jj-stage-crew-actions">${action('stage-crew-add',x.key,'+ Add employee')}${action('stage-crew-remove',x.key,'Remove last employee')}</div></div><div class="jj-stage-crew-actions jj-split-footer"><span data-autosave-status role="status" aria-live="polite">Changes save automatically</span><button type="button" class="btn" data-wp="stage-retry" data-value="${E(x.key)}" data-save-retry hidden>Retry save</button><button class="btn btn-gold" type="submit" name="approveAfterSave" value="yes">Approve</button>${action('stage-cancel',x.key,'Close editor')}</div></form>`;}
function quickStageHTML(x){
 const template=document.createElement('template');template.innerHTML=stageFormHTML(x);const f=template.content.firstElementChild;
 f.removeAttribute('data-form');f.className='jj-quick-fields';for(const row of f.querySelectorAll('[data-stage-crew-row]')){row.removeAttribute('data-stage-crew-row');row.classList.add('jj-crew-preview');}
 for(const n of f.querySelectorAll('.jj-split-footer'))n.remove();
 for(const n of [...f.querySelectorAll('input,textarea,select')]){
  const name=n.name;n.removeAttribute('name');n.removeAttribute('required');
  if(n.disabled)continue;
  const locked=n.readOnly;n.readOnly=true;
  if(locked)continue;
  let control=n;if(n.tagName==='SELECT'){control=document.createElement('button');control.type='button';control.className='input';control.textContent=(n.selectedOptions[0]?.textContent||'Choose employee')+' ▾';n.replaceWith(control);}
  control.dataset.wp='stage-quick';control.dataset.value=x.key;control.dataset.field=name;control.classList.add('jj-quick-control');control.title='Click to edit';
 }
 return '<div class="jj-quick-fields">'+(stageDrafts.has(x.key)?'<small>Unsaved changes — save this line to apply them.</small>':'')+f.innerHTML+'</div>';
}
function stageEditor(k){
 const x=entry(k);if(!x?.stage)return;if(x.stage.status!=='Draft'||doc.work[k])return err(Error('Undo Approval before editing.'));
 for(const f of document.querySelectorAll('[data-form="stage-edit"]'))rememberStageForm(f);if(dialog.open)dialog.close();editingStageKey=k;collapsedSplitPOs.delete(x.parentKey);
 if(typeof openProjectPOHub==='function')openProjectPOHub(x.p.id,'splits');
 renderPayByLine();const form=[...document.querySelectorAll('[data-form="stage-edit"]')].find(f=>f.dataset.key===k);form?.scrollIntoView({block:'center',behavior:'smooth'});form?.elements.stageTitle.focus({preventScroll:true});
}
const stageSaveFlights=new Map();
function saveStageForm(form,approve=false,auto=false){
 const key=form.dataset.key;if(stageSaveFlights.has(key))return stageSaveFlights.get(key);
 const task=persistStageForm(form,approve,auto).finally(()=>{if(stageSaveFlights.get(key)===task)stageSaveFlights.delete(key)});
 stageSaveFlights.set(key,task);return task;
}
async function persistStageForm(form,approve=false,auto=false){
 const x=entry(form.dataset.key);if(!x?.stage)return;
 const editVersion=form.dataset.editVersion||'0';
 const title=form.elements.stageTitle.value.trim(),description=form.elements.stageDescription.value.trim(),budget=x.plan.stages.some(stage=>stage.status==='Approved')?x.stage.budgetCents:cents(form.elements.stageBudget.value);
 if(!title||!description)return stageSaveProblem(form,'Title and description are required.');
 const typeReset=form.dataset.typeReset==='true'&&!reservePO(x.po);const nextKind=form.elements.stageSub.checked?'Sub':'In-house',crew=readStageCrew(form),company=form.elements.stageCompany.value;
 if(x.parent.material&&nextKind!=='Sub')return stageSaveProblem(form,'Materials must stay assigned to a supplier / sub.');
 if(nextKind==='Sub'&&!doc.companies[company])return stageSaveProblem(form,'Choose a subcontractor.');
 if(nextKind==='In-house'&&(crew.some(c=>!c.name||!Number.isFinite(c.pct)||c.pct<0||c.pct>100)||Math.round(crew.reduce((n,c)=>n+c.pct,0)*1e8)/1e8>100||new Set(crew.map(c=>c.name)).size!==crew.length))return stageSaveProblem(form,'Choose distinct employees and percentages totaling at most 100%.');
 const committed=await change(d=>{
  const plan=d.stagePlans[x.parentKey],s=stageRecord(d,x);if(s.status!=='Draft'||d.work[x.key])throw Error('Undo Approval before editing.');
  for(const sibling of entries().filter(e=>e.parentKey===x.parentKey)){const target=plan.stages.find(s=>s.id===sibling.stage.id);if(!Number.isSafeInteger(target.scopeBuilderCents)){target.scopeBuilderCents=cents(sibling.po.builderCost);target.scopeEstimated=true;}}
  if(typeReset){if(s.status!=='Draft'||ledgerHistoryFor(d,x.key))throw Error('This line has protected history.');for(const sibling of entries().filter(e=>e.parentKey===x.parentKey)){const target=plan.stages.find(s=>s.id===sibling.stage.id);target.scopeBuilderCents??=cents(sibling.po.builderCost);}const reset=Math.round(s.scopeBuilderCents*(nextKind==='Sub'?75:60)/100);if(reset<1)throw Error('Payout must be positive.');s.budgetCents=reset;plan.budgetCents=plan.stages.reduce((n,s)=>n+s.budgetCents,0);}
  else if(budget!==s.budgetCents){if(plan.stages.length!==2||plan.stages.some(s=>s.status==='Approved'))throw Error('Undo all approvals before changing line budgets.');if(!Number.isSafeInteger(budget)||budget<=0||budget>=plan.budgetCents)throw Error('Use an amount within the original payout.');s.budgetCents=budget;plan.stages.find(other=>other.id!==s.id).budgetCents=plan.budgetCents-budget;}
  s.title=title;s.description=description;s.kind=nextKind;s.crew=crew;if(nextKind==='Sub'&&!d.companies[company])throw Error('Choose a subcontractor.');s.company=company;
  if(approve){if(!canApprovePO())throw Error('Approval permission required.');if(!validAlloc({...x,stage:s,po:{...x.po,builderCost:x.parent.builderCost*s.budgetCents/plan.budgetCents}}))throw Error('Enter a title, work description, payees and valid payout before approval.');s.status='Approved';s.approvedBy=state.currentUser;s.approvedDate=today();}
 },false,auto);if(committed){delete form.dataset.saveFailed;if(auto){if((form.dataset.editVersion||'0')!==editVersion){form.dataset.saved='false';return false;}delete form.dataset.typeReset;form.dataset.saved='true';stageDrafts.delete(x.key);const fresh=entry(x.key);if(fresh){form.elements.stageBudget.max=(fresh.plan.budgetCents-1)/100;form.elements.stagePercent.value=(fresh.stage.budgetCents/fresh.plan.budgetCents*100).toFixed(2);const reference=form.querySelector('.jj-payout-reference');if(reference)reference.innerHTML='Total payout to split <strong>'+M(fresh.plan.budgetCents)+'</strong>'; }setStageSaveStatus(form,'Saved at '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}));if(typeof refreshSavedSplit==='function')refreshSavedSplit(form,x);return true;}editingStageKey=null;stageDrafts.delete(x.key);for(const sibling of entries().filter(e=>e.parentKey===x.parentKey)){const draft=stageDrafts.get(sibling.key);if(draft)draft.budgetCents=sibling.stage.budgetCents;}renderPayByLine();return true;}form.dataset.saveFailed='true';return false;
}


document.addEventListener('input',e=>{const t=e.target;if(!['lineAmount','linePct'].includes(t.dataset.config))return;const box=t.closest('.jj-work-controls'),x=box&&entry(box.dataset.key);if(!x||x.po.status==='Approved'||t.value==='')return;const n=Number(t.value),base=cents(x.po.builderCost);if(!Number.isFinite(n)||n<0)return;const pct=t.dataset.config==='lineAmount'?(base?cents(n)/base*100:0):n;if(pct>100)return;const peer=box.querySelector('[data-config="'+(t.dataset.config==='lineAmount'?'linePct':'lineAmount')+'"]');if(peer)peer.value=(t.dataset.config==='lineAmount'?pct:Math.round(base*pct/100)/100).toFixed(2)});

function refreshSavedSplit(form,x){
 const parent=form.closest('.jj-split-parent');if(!parent)return;
 const template=document.createElement('template');template.innerHTML=splitParentHTML(x.p,x.parent);
 const replacement=template.content.firstElementChild;if(!replacement)return;
 const oldHead=parent.querySelector(':scope > .po-head'),newHead=replacement.querySelector(':scope > .po-head');if(oldHead&&newHead)oldHead.replaceWith(newHead);
 const oldTotals=parent.querySelector('.jj-split-totals'),newTotals=replacement.querySelector('.jj-split-totals');if(oldTotals&&newTotals)oldTotals.replaceWith(newTotals);
 for(const section of parent.querySelectorAll('[data-stage-key]')){
  if(section.contains(form))continue;
  const fresh=[...replacement.querySelectorAll('[data-stage-key]')].find(el=>el.dataset.stageKey===section.dataset.stageKey);
  if(fresh)section.replaceWith(fresh);
 }
}
const autosaveTimers=new Map();
function setStageSaveStatus(form,message,retry=false){
 const status=form.querySelector('[data-autosave-status]');if(status)status.textContent=message;
 const button=form.querySelector('[data-save-retry]');if(button)button.hidden=!retry;
}
async function saveStageNow(form){
 const key=form.dataset.key;
 for(;;){
  clearTimeout(autosaveTimers.get(key));autosaveTimers.delete(key);
  const pending=stageSaveFlights.get(key);
  if(pending){setStageSaveStatus(form,'Saving latest changes…');await pending;if(form.dataset.saveFailed==='true')return false;if(form.dataset.saved==='true')return true;continue;}
  await waitForLedger();
  if(!form.checkValidity()){form.reportValidity();setStageSaveStatus(form,'Complete the required fields before saving.',true);return false;}
  setStageSaveStatus(form,'Saving…');
  const saved=await saveStageForm(form,false,true);
  if(form.dataset.saveFailed==='true'){setStageSaveStatus(form,'Not saved — your edits are still here. Retry save.',true);return false;}
  if(saved&&form.dataset.saved==='true')return true;
 }
}
const stageApprovalFlights=new Map();
function approveStageForm(form){
 const key=form.dataset.key;if(stageApprovalFlights.has(key))return stageApprovalFlights.get(key);
 const task=(async()=>{
  if(!form.checkValidity()){form.reportValidity();return false;}
  clearTimeout(autosaveTimers.get(key));autosaveTimers.delete(key);rememberStageForm(form);
  const controls=[...form.querySelectorAll('input,select,textarea,button')].filter(el=>!el.disabled);
  const button=form.querySelector('[name=approveAfterSave]'),oldText=button?.textContent;
  controls.forEach(el=>el.disabled=true);form.dataset.approving='true';form.setAttribute('aria-busy','true');if(button)button.textContent='Saving & approving…';
  try{
   const pending=stageSaveFlights.get(key);if(pending){await pending;if(form.dataset.saveFailed==='true')return false;}
   await waitForLedger();
   setStageSaveStatus(form,'Saving latest changes & approving…');
   const saved=await saveStageForm(form,true,false);
   if(!saved)setStageSaveStatus(form,'Not approved — your edits are still here. Retry save.',true);
   return !!saved;
  }finally{delete form.dataset.approving;form.removeAttribute('aria-busy');controls.forEach(el=>{if(el.isConnected)el.disabled=false});if(button?.isConnected)button.textContent=oldText;}
 })().finally(()=>stageApprovalFlights.delete(key));stageApprovalFlights.set(key,task);return task;
}
function stageSaveProblem(form,message){form.dataset.saveFailed='true';setStageSaveStatus(form,message,true);return false;}
async function closeStageEditor(k){
 const form=[...document.querySelectorAll('[data-form="stage-edit"]')].find(f=>f.dataset.key===k);
 if(form&&(form.dataset.saved==='false'||autosaveTimers.has(k))&&!await saveStageNow(form))return false;
 if(busy){if(form)setStageSaveStatus(form,'Saving in progress — keep this editor open.',true);return false;}
 editingStageKey=null;stageDrafts.delete(k);renderPayByLine();return true;
}

function scheduleStageAutosave(form,edited=true){
 if(edited){const snapshot=JSON.stringify([...new FormData(form)]);if(form.dataset.editSnapshot===snapshot)return;form.dataset.editSnapshot=snapshot;}
 const key=form.dataset.key;clearTimeout(autosaveTimers.get(key));if(edited)form.dataset.editVersion=String(Number(form.dataset.editVersion||0)+1);form.dataset.saved='false';
 rememberStageForm(form);const status=form.querySelector('[data-autosave-status]');setStageSaveStatus(form,'Unsaved changes');
 autosaveTimers.set(key,setTimeout(async()=>{
   autosaveTimers.delete(key);if(!form.isConnected||form.dataset.approving==='true')return;
   if(busy){scheduleStageAutosave(form,false);return;}
   if(!form.checkValidity()||!form.elements.stageTitle.value.trim()||!form.elements.stageDescription.value.trim()){if(status)status.textContent='Complete the required fields to save';return;}
   setStageSaveStatus(form,'Saving…');
   const saved=await saveStageForm(form,false,true);
   if(!saved&&form.dataset.saveFailed==='true'){setStageSaveStatus(form,'Changes kept here — retrying automatically.',true);if(ledgerNeedsRefresh&&form.isConnected)setTimeout(()=>{if(form.isConnected&&form.dataset.saved!=='true')scheduleStageAutosave(form,false);},2000);}
 },650));
}
document.addEventListener('input',e=>{const f=e.target.closest?.('[data-form="stage-edit"]');if(f)scheduleStageAutosave(f)});
document.addEventListener('change',e=>{const f=e.target.closest?.('[data-form="stage-edit"]');if(f)scheduleStageAutosave(f)});
window.addEventListener('beforeunload',e=>{if(autosaveTimers.size||document.querySelector('[data-form="stage-edit"][data-saved="false"]')){e.preventDefault();e.returnValue='';}});

function scopeSections(items){return [...new Set(items.map(x=>String(x.p.id)))].flatMap(id=>[false,true].map(material=>({label:material?'Materials':'Labor',lines:items.filter(x=>String(x.p.id)===id&&!!x.po.material===material)})).filter(section=>section.lines.length));}
function approvedEntries(){return entries().filter(x=>x.po.status==='Approved');}
function entry(k){
 // Resolve just this P.O.; rebuilding every job's splits on each keystroke is expensive.
 let ids;try{ids=JSON.parse(k);}catch{return;}
 if(!Array.isArray(ids)||(ids.length!==2&&ids.length!==3))return;
 const p=(state.projects||[]).find(p=>String(p.id)===ids[0]),po=p?.pos?.find(po=>String(po.id)===ids[1]);
 if(!po)return;const plan=doc?.stagePlans?.[key(p,po)];
 return plan?stageEntries(p,po,plan).find(x=>x.key===k):key(p,po)===k?{p,po,key:k}:undefined;
}
const crewNameDrafts=new Map();let crewNameFlush=null,crewNameTimer=null,crewRetryDelay=1000;
function crewNameStatus(key,text,retry=false){
 for(const box of document.querySelectorAll('[data-key]')){if(box.dataset.key!==key||!box.querySelector('[data-crew]'))continue;
 let el=box.querySelector('[data-crew-name-save]');if(!el){el=document.createElement('p');el.dataset.crewNameSave='';el.setAttribute('role','status');el.setAttribute('aria-live','polite');box.append(el);}
 el.textContent=text;if(retry){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Retry save';b.onclick=()=>flushCrewNames();el.append(' ',b);}
 }
}
function invalidPOControl(input,message){
 input.dataset.poInvalid='true';input.setCustomValidity(message);input.reportValidity();ledgerSaveNotice(message+' Correct this field before approving.',true);return false;
}
function validatePOControls(){
 const invalid=document.querySelector('.jj-work-controls input:invalid,.jj-work-controls select:invalid');
 if(invalid){invalid.reportValidity();ledgerSaveNotice('Correct the highlighted P.O. field before continuing.',true);return false;}return true;
}
function queuePOConfigEdit(key,patch){
 const old=crewNameDrafts.get(key)||{names:{},version:0};old.fields={...(old.fields||{}),...(patch.fields||{})};old.crew||={};
 for(const [index,fields]of Object.entries(patch.crew||{}))old.crew[index]={...(old.crew[index]||{}),...fields};
 old.version++;crewNameDrafts.set(key,old);crewNameStatus(key,'P.O. changes waiting to save…');clearTimeout(crewNameTimer);crewNameTimer=setTimeout(()=>flushCrewNames(),350);
}
function applyPODraft(config,draft,strict=true){
 Object.assign(config,draft.fields||{});
 for(const [index,fields]of Object.entries(draft.crew||{})){if(!config.splits[+index]){if(strict)throw Error('Crew rows changed. Review the current split.');continue;}Object.assign(config.splits[+index],fields);}
 for(const [index,name]of Object.entries(draft.names||{})){if(!config.splits[+index]){if(strict)throw Error('Crew rows changed. Review the current split.');continue;}config.splits[+index].name=name;}
 return config;
}
function refreshPODraftSummary(k){
 const x=entry(k);if(!x||x.stage||String(selectedProject()?.id)!==String(x.p.id))return;
 for(const controls of document.querySelectorAll('.jj-work-controls[data-key]')){if(controls.dataset.key!==k)continue;const card=controls.closest('.po');if(!card)continue;
  const config=cfg(x),budget=payoutBudget(x),pct=Number(config.sub?config.subPct:config.housePct??60);
  const setValue=(input,value)=>{if(input&&input!==document.activeElement&&!input.dataset.poInvalid)input.value=value;};
  setValue(controls.querySelector('[data-config="lineAmount"]'),(budget/100).toFixed(2));setValue(controls.querySelector('[data-config="linePct"]'),pct.toFixed(2));
  for(const input of controls.querySelectorAll('[data-crew]')){const crew=config.splits[Number(input.dataset.crew)];if(!crew)continue;
   if(input.dataset.field==='amount'){input.max=budget/100;setValue(input,(Math.round(budget*Number(crew.pct)/100)/100).toFixed(2));}
   if(input.dataset.field==='pct')setValue(input,Number(crew.pct).toFixed(2));
  }
  const t=document.createElement('template');t.innerHTML=renderPO(x.po,x.p.pos.indexOf(x.po));const fresh=t.content.firstElementChild;
  for(const selector of [':scope > .po-head','.alloc-grid','.po-body > .section-head']){const old=card.querySelector(selector),next=fresh?.querySelector(selector);if(old&&next)old.replaceWith(next);}
 }
}
function queueCrewName(key,index,value){
 const old=crewNameDrafts.get(key)||{names:{},version:0};old.names[index]=value;old.version++;crewNameDrafts.set(key,old);
 crewNameStatus(key,'Employee changes waiting to save…');clearTimeout(crewNameTimer);crewNameTimer=setTimeout(()=>flushCrewNames(),350);
}
async function flushCrewNames(){
 clearTimeout(crewNameTimer);if(crewNameFlush)return crewNameFlush;
 crewNameFlush=(async()=>{
  while(crewNameDrafts.size){
   while(busy)await new Promise(resolve=>setTimeout(resolve,60));
   const [key,draft]=crewNameDrafts.entries().next().value,version=draft.version,pending=clone(draft);
   crewNameStatus(key,'Saving P.O. changes…');
   const saved=await change(d=>{
    const x=entry(key);if(!x||x.po.status==='Approved'||d.work[key])throw Error('Undo approval before changing employees.');
    const config=clone(d.configs[key]||{sub:!!x.po.subs,subPct:x.po.subPct??75,housePct:60,company:x.po.subId||'',splits:clone(x.po.splits||[])});
    applyPODraft(config,pending);
    if(config.sub&&config.company&&!d.companies[config.company])throw Error('Choose a current supplier / sub.');
    d.configs[key]=config;
   },false,true);
   if(!saved){crewNameStatus(key,'Your P.O. changes are kept here and will retry automatically.',true);clearTimeout(crewNameTimer);crewNameTimer=setTimeout(()=>flushCrewNames(),crewRetryDelay);crewRetryDelay=Math.min(30000,crewRetryDelay*2);return false;}crewRetryDelay=1000;
   const latest=crewNameDrafts.get(key);
   if(latest?.version===version){crewNameDrafts.delete(key);refreshPODraftSummary(key);crewNameStatus(key,'Saved at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));}
  }return true;
 })().finally(()=>{crewNameFlush=null});return crewNameFlush;
}
const crewRowFlights=new Map();
function adjustCrewRows(key,delta){
 const previous=crewRowFlights.get(key)||Promise.resolve(true);
 const task=previous.then(async succeeded=>{if(succeeded===false)return false;
  if(crewNameDrafts.size&&!await flushCrewNames())return false;
  await waitForLedger();
  const x=entry(key);if(!x||doc.work[key]||x.po.status==='Approved'){err(Error('Undo approval before editing crew.'));return false;}
  const c=clone(cfg(x)),n=c.splits.length+delta;if(n<1||n>4)return true;
  const pct=Math.floor(10000/n);c.splits=Array.from({length:n},(_,i)=>({name:c.splits[i]?.name||'',pct:(pct+(i===n-1?10000-pct*n:0))/100}));
  return change(d=>{if(d.work[key]||entry(key)?.po.status==='Approved')throw Error('This P.O. is now locked.');d.configs[key]=c;});
 }).finally(()=>{if(crewRowFlights.get(key)===task)crewRowFlights.delete(key)});
 crewRowFlights.set(key,task);return task;
}
document.addEventListener('change',e=>{
 const t=e.target;if(!t.matches('[data-crew][data-field="name"]'))return;
 const box=t.closest('[data-key]'),x=box&&entry(box.dataset.key);if(!x||x.stage)return;
 e.stopImmediatePropagation();if(x.po.status==='Approved'||doc.work[x.key])return err(Error('Undo approval before changing employees.'));
 queueCrewName(x.key,Number(t.dataset.crew),t.value);
},true);
window.addEventListener('beforeunload',e=>{if(crewNameDrafts.size){e.preventDefault();e.returnValue='';}});
function cfg(x){if(x.stage)return {sub:x.stage.kind==='Sub',subPct:reservePO(x.po)?100:x.po.builderCost?100*(x.stage.budgetCents/100)/x.po.builderCost:0,company:x.stage.company||'',splits:clone(x.stage.crew||[])};let c=doc?.configs?.[x.key]||{sub:!!x.po.subs,subPct:x.po.subPct??(x.po.material?60:75),company:x.po.subId||'',splits:clone(x.po.splits||[])};const draft=crewNameDrafts.get(x.key);if(draft){c=applyPODraft(clone(c),draft,false);}return x.po.material?{...c,sub:true}:c;}
function description(x){if(typeof x.po.description==='string')return x.po.description;const rows=(x.p.estimate||[]).filter(r=>x.po.sourceEstimateKey?estimateRowSourceKey(r)===x.po.sourceEstimateKey:(String(r.title||r.line||'')===getPOBaseTitle(x.po)&&String(r.parentGroup||'').toLowerCase()===String(x.po.parentGroup||'').toLowerCase()&&estimatePOEligible(r)));return rows.length===1?rows[0].description||'':'';}
function reservePO(po){return po?.fundingSource==='job-reserve';}
function payoutBudget(x){if(x.stage)return x.stage.budgetCents;const c=cfg(x);return reservePO(x.po)?Number(c.reserveBudgetCents??x.po.reserveBudgetCents):Math.round(cents(x.po.builderCost)*Number(c.sub?c.subPct:c.housePct??60)/100);}
function costEntry(x){const c=cfg(x),reserve=reservePO(x.po),builder=reserve?0:cents(x.po.builderCost),sub=c.sub,baseline=reserve?0:Math.round(builder*(sub?75:60)/100),approved=x.po.status==='Approved';return {estimatedBaseline:!!(x.stage&&(!Number.isSafeInteger(x.stage.scopeBuilderCents)||x.stage.scopeEstimated)),projectId:String(x.p.id),category:x.po.parentGroup||'',costCode:x.po.costCode||'',fundingSource:reserve?'job-reserve':'estimate',kind:sub?'subs':'house',builder,baseline,committed:approved?payoutBudget(x):0,pending:approved?0:payoutBudget(x),touchup:sub||reserve?0:Math.round(builder*.05)};}
function jobReserve(p){return poPayoutTotals(p).reserve;}

// P.O. overview uses current payout budgets, including drafts, not the original 60/5/35 defaults.
// Count each parent builder cost once; reserve-funded extras have no additional builder cost.
function poPayoutPercent(amount,builder){return Number.isFinite(amount)&&Number.isFinite(builder)&&builder>0?Number((amount/builder*100).toFixed(2))+'%':'—';}
function poPayoutTotals(p){
 const list=projectEntries(p);
 const builder=(p.pos||[]).filter(po=>!reservePO(po)).reduce((sum,po)=>sum+cents(po.builderCost),0);
 const payout=list.reduce((sum,x)=>sum+payoutBudget(x),0),touchup=list.reduce((sum,x)=>sum+costEntry(x).touchup,0)-jobTouchupUsed(p);
 return {builder,payout,touchup,reserve:builder-payout-touchup};
}
// Project summaries use the same budgets and remaining funding pools as the P.O. page.
for(const [name,field]of [['poBase','payout'],['poBonus','touchup'],['poReserve','reserve']]){
 const previous=window[name];if(typeof previous==='function')window[name]=function(p){return doc?poPayoutTotals(p)[field]/100:previous(p);};
}
function payoutHeaderHTML(html,po,amount){
 const label=reservePO(po)?(shopProfitFunding(selectedProject())?'from business profit':'from touch-up / reserve'):'of builder cost';
 const badge='<span data-po-payout-percent><b>'+(!doc?'—':reservePO(po)?'':poPayoutPercent(amount,cents(po.builderCost)))+'</b> '+label+'</span>';
 const payout='<span data-po-payout-budget>'+(!doc?(poLoadError?'Payout unavailable':'Loading payout…'):'<b>'+M(amount)+'</b> payout')+'</span>';
 const oldSplit=/<span><b>[^<]*<\/b> split<\/span>/;
 const hasSplit=oldSplit.test(html);
 return html.replace(/<span><b>[^<]*<\/b> (base|sub payout|reserve payout|payout)<\/span>/,()=>payout+(hasSplit?'':badge)).replace(oldSplit,()=>badge);
}
function refreshPOPayoutSummary(){
 const p=selectedProject(),stats=document.querySelector('#paybyline .stats');
 if(poHubView!=='splits'||!p||!stats)return;
 const totals=doc?poPayoutTotals(p):null;
 const values=[['P.O. payouts','payout'],['Touch-up remaining','touchup'],['Reserve after P.O.s','reserve']];
 [...stats.children].slice(0,3).forEach((node,i)=>{
  const [label,field]=values[i],amount=totals?.[field];
  node.querySelector('.label').textContent=label+(totals?' · '+poPayoutPercent(amount,totals.builder):'');
  node.querySelector('.value').textContent=totals?M(amount):poLoadError?'—':'Loading…';
  let detail=node.querySelector('[data-payout-basis]');if(!detail){detail=document.createElement('small');detail.dataset.payoutBasis='';node.append(detail);}
  detail.textContent=totals?(i===0?'All P.O. budgets, including drafts':i===1?'After touch-up funds used by extra-work P.O.s':'Builder cost − payouts − touch-up'):poLoadError?'Payout records could not load':'Waiting for current payout records';
  node.title=totals?'Percentage of '+M(totals.builder)+' total P.O. builder cost':'';
 });
 let basis=stats.nextElementSibling;
 if(!basis?.hasAttribute('data-po-summary-basis')){basis=document.createElement('p');basis.dataset.poSummaryBasis='';basis.className='help-text';stats.after(basis);}
 basis.textContent=totals?'Percentages use '+M(totals.builder)+' total P.O. builder cost for this job. Payouts include in-house, subs and reserve-funded extras. Extra-work P.O.s use touch-up funds first, oldest P.O. first, then reserve. These are payout budgets, not payments already made.':poLoadError?'Could not load payout amounts. Your saved P.O.s are unchanged.':'Loading current payout amounts…';
 if(!totals&&poLoadError){const retry=document.createElement('button');retry.type='button';retry.className='btn btn-light';retry.textContent='Retry loading payouts';retry.onclick=()=>{ensurePOPayouts(true);renderPayByLine();};basis.append(' ',retry);}
}

function alloc(x){if(x.stage)return stageAlloc(x);if(reservePO(x.po)){const c=cfg(x);return stageAlloc({stage:{kind:c.sub?'Sub':'In-house',company:c.company,crew:c.splits,budgetCents:payoutBudget(x)}});}const c=cfg(x),base=Math.round(cents(x.po.builderCost)*Number(c.housePct??60)/100);return c.sub?[{person:doc?.companies?.[c.company]?.name||'Unassigned supplier / sub',companyId:c.company,pct:Number(c.subPct),amount:Math.round(cents(x.po.builderCost)*Number(c.subPct)/100)}]:(c.splits||[]).filter(s=>s.name&&Number(s.pct)>0).map(s=>({person:s.name,pct:Number(s.pct),amount:Math.round(base*Number(s.pct)/100)}));}
// Build one index per render. Never retain payment totals between edits or reads.
function paymentTotals(){
 const sums=new Map();
 for(const p of Object.values(doc?.payments||{}))if(!p.voided)for(const line of p.lines||[]){
  const key=JSON.stringify([line.workId,line.person]);sums.set(key,(sums.get(key)||0)+line.amount);
 }
 return sums;
}
function paid(workId,name,totals=paymentTotals()){return totals.get(JSON.stringify([workId,name]))||0;}
const subSelected=new Set();
function incomplete(id){
 const w=doc?.work?.[id],life=doc?.lifecycle?.[id];if(life?.incomplete)return true;
 if(!w)return false;if(life?.completedDate||w.completedDate)return false;
 if(life?.partialComplete)return w.allocations.some(a=>billedAmount(doc,id,a)<a.amount);
 return w.workState==='In progress';
}
function ticketProgress(id,totals=paymentTotals()){
 const w=effectiveWork(id),x=entry(id),allocations=w?.allocations|| (x?alloc(x):[]);
 return allocations.reduce((t,a)=>{const billed=billedAmount(doc,id,a),already=paid(id,a.person,totals);t.payout+=a.amount;t.billed+=billed;t.paid+=already;t.remaining+=Math.max(0,a.amount-already);t.unfinished+=Math.max(0,a.amount-billed);t.due+=Math.max(0,billed-already);return t;},{payout:0,billed:0,paid:0,remaining:0,unfinished:0,due:0});
}
function effectiveWork(id,x=entry(id)){const w=doc?.work?.[id];return w?{...w,line:x?.stage?x.stage.title:w.line,builderCost:x?.stage?cents(x.po.builderCost):w.builderCost,description:x?description(x):w.description,completedDate:doc?.lifecycle?.[id]?.completedDate||w.completedDate}:null;}
function billedAmount(d,id,a){const w=d.work[id],life=d.lifecycle?.[id];if(!w||life?.incomplete)return 0;if(life?.completedDate||w.completedDate)return a.amount;return Math.min(a.amount,Math.max(0,Number(life?.partialComplete?.amounts?.[a.person]||0)));}
function hasBill(id){return !!doc?.work[id]&&doc.work[id].allocations.some(a=>billedAmount(doc,id,a)>0);}
function billWork(id,x=entry(id)){const w=effectiveWork(id,x);if(!w)return null;return {...w,partialComplete:incomplete(id),completedDate:w.completedDate||doc.lifecycle?.[id]?.partialComplete?.date,allocations:w.allocations.map(a=>({...a,agreedAmount:a.amount,amount:billedAmount(doc,id,a)})).filter(a=>a.amount>0)};}
function remainingToPay(list){return list.reduce((sum,r)=>sum+Math.max(0,r.balance),0);}
function rows(totals=paymentTotals()){
 const byKey=new Map(entries().map(x=>[x.key,x]));
 return Object.keys(doc?.work||{}).filter(id=>byKey.get(id)?.po.status==='Approved'&&hasBill(id)).flatMap(workId=>{
  const w=billWork(workId,byKey.get(workId));return w.allocations.map(a=>({...a,workId,w,balance:a.amount-paid(workId,a.person,totals)}));
 });
}
// Reporting slices are derived from saved completion/payment history. They never
// replace the agreed ticket, payment records, or cumulative payment limits.
function billPortions(d,workId,a,paymentRecords=null){
 const w=d.work?.[workId],life=d.lifecycle?.[workId],limit=billedAmount(d,workId,a);
 if(!w||limit<=0)return [];
 const completed=life?.completedDate||w.completedDate||life?.partialComplete?.date||'';
 const history=life?.history||[],reset=history.map(h=>h.action).lastIndexOf('incomplete');
 const current=history.slice(reset+1),parts=[];
 let assigned=0;
 const add=(date,amount)=>{amount=Math.min(limit-assigned,Math.max(0,amount));if(amount>0&&validDate(date)){parts.push({date,amount,paidAmount:0});assigned+=amount;}};
 for(const h of current)if(h.action==='partial-complete'&&h.person===a.person&&Number.isSafeInteger(h.amount))add(h.date,h.amount);
 // Older records can retain a cumulative partial snapshot with missing events.
 // Preserve that dated amount before assigning only the remainder to completion.
 if(reset<0||parts.length)add(life?.partialComplete?.date,Math.max(0,Number(life?.partialComplete?.amounts?.[a.person]||0)-assigned));
 const payments=(paymentRecords||Object.values(d.payments||{}).filter(p=>!p.voided).flatMap(p=>(p.lines||[]).filter(l=>l.workId===workId&&l.person===a.person).map(l=>({amount:l.amount,payday:p.payday,date:p.date,at:p.createdAt||'',id:p.id||''}))))
  .filter(p=>Number.isSafeInteger(p.amount)&&p.amount>0).sort((a,b)=>String(a.payday||a.date||'').localeCompare(String(b.payday||b.date||''))||a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
 // Recover earlier payroll portions from explicit saved pay periods if old
 // records retained only the final completion date. Do not use the check date.
 if(!parts.length&&payments.some(p=>validPayPeriod(p.payday)&&(!validDate(completed)||p.payday!==currentPayPeriod(completed)))){
  for(const p of payments)if(validPayPeriod(p.payday))add(p.payday,p.amount);
 }
 if(assigned<limit)parts.push({date:validDate(completed)?completed:'',amount:limit-assigned,paidAmount:0});
 if(!parts.length)return [];
 parts.sort((a,b)=>a.date.localeCompare(b.date));
 for(const p of payments){
  let left=p.amount;
  const matching=validPayPeriod(p.payday)?parts.filter(s=>validDate(s.date)&&currentPayPeriod(s.date)===p.payday):[];
  for(const s of [...matching,...parts.filter(s=>!matching.includes(s))]){
   const amount=Math.min(left,Math.max(0,s.amount-s.paidAmount));s.paidAmount+=amount;left-=amount;if(!left)break;
  }
  // Preserve an existing credit rather than losing it in a date-filtered view.
  if(left)parts[parts.length-1].paidAmount+=left;
 }
 return parts;
}
function reportRows(from='',to=''){
 const payments=new Map();
 for(const p of Object.values(doc?.payments||{}))if(!p.voided)for(const l of p.lines||[]){const k=JSON.stringify([l.workId,l.person]);if(!payments.has(k))payments.set(k,[]);payments.get(k).push({amount:l.amount,payday:p.payday,date:p.date,at:p.createdAt||'',id:p.id||''});}
 return rows().flatMap(r=>{
  const a=doc.work[r.workId].allocations.find(a=>a.person===r.person);
  const slices=billPortions(doc,r.workId,a,payments.get(JSON.stringify([r.workId,r.person]))||[]).filter(s=>(!from||s.date>=from)&&(!to||s.date<=to));
  if(!slices.length)return [];
  const amount=slices.reduce((n,s)=>n+s.amount,0),paidAmount=slices.reduce((n,s)=>n+s.paidAmount,0);
  return [{...r,amount,paidAmount,balance:amount-paidAmount,agreedAmount:a.amount,payrollPortion:true,w:{...r.w,completedDate:slices[slices.length-1].date,payrollPortion:true},portionDates:slices.map(s=>s.date)}];
 });
}
function billsReportRows(){return period==='All time'?reportRows():reportRows(start,end());}
function portionPercent(amount,total){return total>0?(amount/total*100).toLocaleString('en-US',{maximumFractionDigits:2})+'%':'—';}
function portionNote(amount,total){return '<small class="jj-payroll-portion">'+E(portionPercent(amount,total))+' of agreed payout</small>';}
function statementCard(r){return compactPrintCard({...r.w,allocations:[{person:r.person,pct:r.pct,amount:r.amount,agreedAmount:r.agreedAmount,paidAmount:r.paidAmount}]},r.workId);}

// An advance locks the agreed allocation, without inventing a completion date.
function payoutSnapshot(x){return {...(x.stage?{stageId:x.stage.id,parentKey:x.parentKey}:{}),fundingSource:x.po.fundingSource||'estimate',...fundingSnapshot(x),costCategory:x.po.parentGroup||'',costCode:x.po.costCode||'',jobId:String(x.p.id),job:x.p.name,po:String(x.po.id),line:getPOBaseTitle(x.po),description:description(x),builderCost:cents(x.po.builderCost),kind:cfg(x).sub?'Sub':'In-house',workState:'In progress',status:'Approved',allocations:alloc(x),recordedAt:new Date().toISOString(),recordedBy:state.currentUser};}
function payableRows(){return reportRows();}
function paymentStatus(amount,balance){return balance<=0?'Paid in full':balance<amount?'Partially paid':'Unpaid';}
function progressPaymentHTML(x,totals){
 const w=effectiveWork(x.key)||payoutSnapshot(x),total=ticketProgress(x.key,totals);
 return '<div class="jj-progress-payment"><b>'+paymentStatus(total.payout,total.remaining)+'</b><div>Agreed payout <b>'+M(total.payout)+'</b> · Sent to Bills <b>'+M(total.billed)+'</b> · Remaining to send to Bills <b>'+M(total.unfinished)+'</b></div><div>Actually paid '+M(total.paid)+' · Due in Bills '+M(total.due)+' · Total left to pay '+M(total.remaining)+'</div></div>'+
 w.allocations.map(a=>{const already=paid(x.key,a.person,totals),billed=billedAmount(doc,x.key,a);return '<div class="jj-progress-payment"><strong>'+E(a.person)+'</strong><div>Payout '+M(a.amount)+' · Paid '+M(already)+' · Remaining '+M(Math.max(0,a.amount-already))+'</div></div>';}).join('')+
 (total.unfinished>0?action('partial-complete',x.key,'Partially Complete','btn btn-gold'):'')+
 (hasBill(x.key)?action('view-bill',x.key,'View in Bills'):'');
}
function applyPartialCompletion(d,id,name,amount,date){const x=entry(id);if(!x||x.po.status!=='Approved'||!validAlloc(x)||!validDate(date))throw Error('Choose approved work, valid payees, and a completion date.');const w=d.work[id]||payoutSnapshot(x),a=w.allocations.find(a=>a.person===name);if(!a||w.completedDate||d.lifecycle?.[id]?.completedDate)throw Error('This work is already complete or its payee changed.');const used=Object.values(d.payments).filter(p=>!p.voided).flatMap(p=>p.lines).filter(l=>l.workId===id&&l.person===name).reduce((n,l)=>n+l.amount,0),priorAmount=Math.max(billedAmount(d,id,a),used);if(!Number.isSafeInteger(amount)||amount<=0||amount>=a.amount-priorAmount)throw Error('Enter a portion smaller than the unfinished balance, or use Work complete for the full remainder.');d.work[id]||=w;d.lifecycle||={};const life=d.lifecycle[id]||{history:[]},prior=life.incomplete?{amounts:{},date}:(life.partialComplete||{amounts:{},date});d.lifecycle[id]={...life,incomplete:false,partialComplete:{date:prior.date,amounts:{...prior.amounts,[name]:priorAmount+amount}},history:[...(life.history||[]),{action:'partial-complete',person:name,amount,date,at:new Date().toISOString(),by:state.currentUser}]};}
function groupCompletionPlan(d,id,percent){const x=entry(id);if(!x||x.po.status!=='Approved'||!validAlloc(x))throw Error('This P.O. needs valid approved payees.');if(!Number.isFinite(percent)||percent<=0||percent>=100)throw Error('Enter a percentage above 0 and below 100. Use Work complete for 100%.');const w=d.work[id]||payoutSnapshot(x);if(w.completedDate||d.lifecycle?.[id]?.completedDate)throw Error('This work is already complete.');const plan=w.allocations.map(a=>{const used=Object.values(d.payments).filter(p=>!p.voided).flatMap(p=>p.lines).filter(l=>l.workId===id&&l.person===a.person).reduce((n,l)=>n+l.amount,0),prior=Math.max(billedAmount(d,id,a),used),target=Math.round(a.amount*percent/100);if(target<prior)throw Error('This percentage would reduce work already billed or paid. Choose a higher percentage.');if(target>=a.amount)throw Error('This percentage rounds to the full payout for a crew member. Use Work complete.');return {...a,prior,target,additional:target-prior};});if(!plan.some(a=>a.additional>0))throw Error('This completed percentage is already in Bills. Choose a higher percentage.');return plan;}
function applyGroupCompletion(d,id,percent,date){if(!validDate(date))throw Error('Choose a valid completion date.');const plan=groupCompletionPlan(d,id,percent);for(const a of plan)if(a.additional>0)applyPartialCompletion(d,id,a.person,a.additional,date);d.lifecycle[id].partialComplete.percent=percent;}
function partialCompletionForm(id){const x=entry(id);if(!x||x.po.status!=='Approved'||!validAlloc(x))return err(Error('This P.O. needs valid approved payees.'));const w=effectiveWork(id)||payoutSnapshot(x),current=Math.max(0,...w.allocations.map(a=>100*Math.max(billedAmount(doc,id,a),paid(id,a.person))/a.amount)),suggested=Math.min(99.99,Math.max(50,Math.ceil((current+(100-current)/2)*100)/100));modal('Partially Complete',`<form data-partial-complete><h3>${E(w.job)} · ${E(w.po)} · ${E(w.line)}</h3><p>Enter the total percentage of this P.O. completed so far. The same percentage applies to each person's agreed payout, even when their shares differ. Only the increase goes to Bills. No payment is recorded.</p>${paymentDatePicker('date','Completed portion date',today())}<label>Total completed (%)<input type="number" name="completionPercent" min="0.01" max="99.99" step="0.01" value="${suggested}" required></label><div data-completion-preview aria-live="polite"></div><button class="btn btn-gold">Send portion to Bills</button></form>`);const f=dialog.querySelector('[data-partial-complete]');const preview=()=>{const field=f.elements.completionPercent;try{const plan=groupCompletionPlan(doc,id,field.value===''?NaN:Number(field.value));field.setCustomValidity('');f.querySelector('[data-completion-preview]').innerHTML='<div class="table-wrap"><table><tr><th>Employee / Sub</th><th>Agreed payout</th><th>Total in Bills</th><th>Adding now</th><th>Unfinished</th></tr>'+plan.map(a=>`<tr><td>${E(a.person)}</td><td>${M(a.amount)}</td><td>${M(a.target)}</td><td>${M(a.additional)}</td><td>${M(a.amount-a.target)}</td></tr>`).join('')+'</table></div>';}catch(e){field.setCustomValidity(e.message);f.querySelector('[data-completion-preview]').textContent=e.message;}};f.elements.completionPercent.oninput=preview;preview();f.onsubmit=async event=>{event.preventDefault();const percent=Number(f.elements.completionPercent.value),date=f.elements.date.value;if(await change(d=>applyGroupCompletion(d,id,percent,date))){dialog.close();mode='work';kind=w.kind;job=String(w.jobId);person='';period='All time';render();toast('Portion sent to Bills. Remaining work stays in Job Closeout.');}};}
function applyPaymentRecord(d,payment){
 const seen=new Set();
 for(const line of payment.lines){
  const id=JSON.stringify([line.workId,line.person]);if(seen.has(id))throw Error('Duplicate payment allocation.');seen.add(id);
  const x=entry(line.workId);if(!x||x.po.status!=='Approved'||!validAlloc(x))throw Error('This P.O. must remain approved with valid payees. Refresh and try again.');
  if(d.lifecycle?.[line.workId]?.incomplete)throw Error('This work was reopened for correction. Complete or correct its approval before recording payment.');
  const work=d.work[line.workId]||payoutSnapshot(x),allocation=work.allocations.find(a=>a.person===line.person);
  const used=Object.values(d.payments).filter(p=>!p.voided).flatMap(p=>p.lines).filter(l=>l.workId===line.workId&&l.person===line.person).reduce((sum,l)=>sum+l.amount,0);
  if(!allocation||!Number.isSafeInteger(line.amount)||line.amount<=0||line.amount>billedAmount(d,line.workId,allocation)-used)throw Error('Enter a payment within the remaining balance.');
  if(!d.work[line.workId])d.work[line.workId]=work;
 }
 if(d.payments[payment.id])throw Error('This payment has already been recorded.');
 d.payments[payment.id]=payment;
}

function err(e){alert(e?.message||String(e));}
const LEDGER_WAIT_MS=20000;
async function ledgerRPC(name,args){
 if(navigator.onLine===false)throw Error('You are offline. Reconnect and retry; your edits are still here.');
 const controller=new AbortController();let timer,call=cloudClient.rpc(name,args);
 if(typeof call.abortSignal==='function')call=call.abortSignal(controller.signal);
 try{return await Promise.race([Promise.resolve(call),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error(name==='jj_work_pay_read'?'Payment records took too long to load. Please retry.':'Connection did not confirm the save. Your edits are still here. Refresh the record before retrying.'));},LEDGER_WAIT_MS);})]);}
 finally{clearTimeout(timer);}
}
async function waitForLedger(){while(busy)await new Promise(resolve=>setTimeout(resolve,40));}
let ledgerLoadFlight=null;
let poLoadTask=null,poLoadError='';
function ensurePOPayouts(retry=false){
 if(doc||poLoadTask||!cloudClient||(typeof cloudLoadedForUser!=='undefined'&&!cloudLoadedForUser))return poLoadTask;
 if(poLoadError&&!retry)return;
 poLoadError='';
 // Opening P.O.s starts its own shared read, independently of the dashboard chart.
 poLoadTask=load().catch(error=>{poLoadError=error?.message||'Could not load payout records';return false;}).finally(()=>{
  poLoadTask=null;refreshPOPayoutSummary();
  if(!doc&&poLoadError)document.querySelectorAll('#paybyline [data-po-payout-budget]').forEach(node=>{node.textContent='Payout unavailable';});
 });
 return poLoadTask;
}
window.addEventListener('online',()=>{if(document.getElementById('paybyline')?.classList.contains('active')&&poHubView==='splits')ensurePOPayouts(true);});
function load(){if(!ledgerLoadFlight)ledgerLoadFlight=readLedger().finally(()=>{ledgerLoadFlight=null});return ledgerLoadFlight;}
function validLedger(data){
 return Number.isSafeInteger(data?.revision)&&['work','payments','configs','companies'].every(key=>{
  const value=data.document?.[key];return !!value&&typeof value==='object'&&!Array.isArray(value);
 });
}
async function readLedger(){
 const firstLoad=!doc;
 if(!cloudClient)throw Error('Sign in to cloud before using Job Closeout.');
 const r=await ledgerRPC('jj_work_pay_read');
 if(r.error)throw Error((['PGRST202','42P01','42883'].includes(r.error.code)?'Job Closeout setup is missing. ':'Could not load Job Closeout. Retry Refresh. Your local entries are kept. ')+(r.error.message||'Check your connection.'));
 const next=r.data?.document,version=r.data?.revision;
 if(!validLedger(r.data)||version<revision){
  throw Error('Could not confirm the latest Job Closeout revision.');
 }
 doc=next;revision=version;
 if(firstLoad)renderPayByLine();
 return doc;
}
let ledgerNeedsRefresh=false;
function ledgerSaveNotice(message,failed=false){
 for(const root of [document.getElementById('paybyline'),document.getElementById('jj-workpay'),document.getElementById('jj-wp-dialog')]){
  if(!root)continue;let notice=root.querySelector(':scope > .jj-ledger-save-notice');
  if(!notice){notice=document.createElement('p');notice.className='jj-ledger-save-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');root.prepend(notice)}
  notice.textContent=message;notice.dataset.failed=String(failed);
 }
}
async function change(fn,repaint=true,keepInputs=false){
 if(busy){toast('A save is still running. Please wait for Saved, then try this action again.');return false;}
 busy=true;let committed=false;
 // Keep date/payee inputs and the close button stable until the cloud responds.
 const locked=dialog.open&&!keepInputs?[...dialog.querySelectorAll('input,select,textarea,button')].filter(el=>!el.disabled):[];
 locked.forEach(el=>el.disabled=true);
 ledgerSaveNotice('Saving changes…');
 const slow=setTimeout(()=>ledgerSaveNotice('Still saving to cloud… Keep this window open. No need to click again.'),4000);
 try{
  if(!doc||ledgerNeedsRefresh){await load();ledgerNeedsRefresh=false;}
  // Keep the two input snapshots intact if a conflict requires a rebase.
  const original=doc,desired=clone(original);fn(desired);
  let r,next=desired;
  for(let attempt=0;attempt<3;attempt++){
   const expected=revision;
   try{
    r=await ledgerRPC('jj_work_pay_save',{expected_revision:expected,new_document:next});
    if(!r.error&&(!validLedger(r.data)||r.data.revision!==expected+1))throw Error('The server did not return a confirmed payment record.');
   }catch(e){ledgerNeedsRefresh=true;throw e;}
   if(!r.error)break;
   if(!/ledger changed on another device/i.test(r.error.message||'')||!window.JJAutomaticSync||attempt===2){ledgerNeedsRefresh=true;throw r.error;}
   ledgerSaveNotice('Syncing the latest changes from another device…');
   ledgerNeedsRefresh=true;
   await load();ledgerNeedsRefresh=false;
   next=JJAutomaticSync.rebaseLedger(original,desired,doc);
  }
  if(r.error){ledgerNeedsRefresh=true;throw r.error;}
  const previous=doc;
  if(r.data.revision>=revision){doc=r.data.document;revision=r.data.revision;}
  committed=true;
  let changedSplits=false;for(const x of entries()){if(x.stage)continue;const c=doc.configs[x.key];if(c&&JSON.stringify(c)!==JSON.stringify(previous?.configs?.[x.key])){if(!c.sub)x.po.splits=clone(c.splits);x.po.subs=c.sub;x.po.subPct=c.subPct;x.po.subId=c.company;changedSplits=true;}}
  if(changedSplits)saveState(false);
  if(repaint){renderPayByLine();if(document.getElementById('jj-workpay').classList.contains('active'))render();}else refreshPOPayoutSummary();
  ledgerSaveNotice('Saved at '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'}));return true;
 }catch(e){
  ledgerSaveNotice(committed?'Saved to cloud. Refresh the view to see the update.':'Save not confirmed. Your entries are still here. Try the save again; the latest cloud records will be checked first. '+(e?.message||'Check your connection.'),!committed);
  return committed;
 }finally{clearTimeout(slow);busy=false;locked.forEach(el=>{if(el.isConnected)el.disabled=false});}
}
const savingStyle=document.createElement('style');savingStyle.textContent='.jj-ledger-save-notice{padding:10px 14px;border:1px solid #a4b8cc;border-radius:9px;background:#edf3fa!important;color:#18344e!important;font-size:13px;line-height:1.5;overflow-wrap:anywhere}.jj-ledger-save-notice[data-failed=true]{background:#fff1ee!important;border-color:#dba69d;color:#8b302b!important}@media print{.jj-ledger-save-notice{display:none!important}}';document.head.append(savingStyle);
const paymentStyle=document.createElement('style');paymentStyle.textContent='.jj-progress-payment{padding:10px 0;line-height:1.6}.jj-payment-inputs{display:grid;grid-template-columns:repeat(2,minmax(100px,1fr));gap:10px}.jj-payment-inputs label{display:grid;gap:5px}.jj-payment-inputs input{width:100%;box-sizing:border-box;min-height:44px}.jj-payment-inputs small{grid-column:1/-1}.jj-wp-dialog .table-wrap{overflow-x:auto}@media(max-width:600px){.jj-payment-inputs{grid-template-columns:1fr}}';document.head.append(paymentStyle);
const paymentPrintStyle=document.createElement('style');paymentPrintStyle.textContent='.jj-payout-summary{display:grid;gap:5px;font-size:12px;line-height:1.4;break-inside:avoid}.jj-payout-summary span,.jj-payout-summary strong{display:block}.jj-payout-summary b{white-space:nowrap}.jj-payout-summary>strong{padding-top:4px;border-top:1px solid #a9b6c3}';document.head.append(paymentPrintStyle);
const style=document.createElement('style');style.textContent=`.jj-parent-section{margin:14px 0;border:1px solid var(--line,#71889a);border-radius:12px;overflow:clip}.jj-parent-section>summary{cursor:pointer;display:flex;align-items:center;gap:12px;padding:14px 16px;list-style:none;border-left:4px solid var(--gold,#b59a62);background:linear-gradient(90deg,rgba(181,154,98,.22),rgba(181,154,98,.03));color:inherit;font-weight:750}.jj-parent-section>summary::-webkit-details-marker{display:none}.jj-parent-section>summary:before{content:'›';font-size:22px;line-height:1}.jj-parent-section[open]>summary:before{transform:rotate(90deg)}.jj-parent-section>summary:hover,.jj-parent-section>summary:focus-visible{outline:1px solid var(--gold,#b59a62);outline-offset:-2px}.jj-parent-section-title{flex:1;min-width:0;overflow-wrap:anywhere}.jj-parent-section-title small{display:block;font-weight:500;margin-top:4px}.jj-parent-check{width:18px;height:18px;flex-shrink:0;accent-color:var(--gold,#b59a62)}.jj-parent-total{font-size:14px;white-space:nowrap}.jj-parent-section>summary{flex-wrap:wrap}.jj-parent-count{font-size:12px;white-space:nowrap}.jj-parent-content{padding:12px;min-width:0}.jj-parent-content>.table-wrap{overflow:auto}@media(max-width:600px){.jj-parent-content{padding:6px}.jj-parent-section>summary{padding:12px 10px}}.jj-closeout-parent-group{display:table;max-width:100%;box-sizing:border-box;padding:4px 9px;margin-bottom:8px;border:1px solid var(--gold,#b59a62);border-radius:7px;color:inherit;font-size:12px;font-weight:750;line-height:1.4;white-space:normal;overflow-wrap:anywhere}.jj-po-owner{margin-top:6px;font-size:12px;font-weight:700;line-height:1.4;color:var(--navy,#14234a);white-space:normal;overflow-wrap:anywhere}.po.expanded .jj-po-owner{display:none}.po.jj-po-approved:not(.expanded){border-color:var(--gold,#B59A62);background:var(--gold,#B59A62)}.po.jj-po-approved:not(.expanded)>.po-head{background:var(--gold,#B59A62)}.po.jj-po-approved:not(.expanded) .po-head h4,.po.jj-po-approved:not(.expanded) .po-head small,.po.jj-po-approved:not(.expanded) .po-parent-group-label,.po.jj-po-approved:not(.expanded) .po-chevron,.po.jj-po-approved:not(.expanded) .po-quick{color:var(--navy,#14234a)}.po.jj-po-approved:not(.expanded) .po-quick .pill{background:#fff8e5;color:#594417;border:1px solid #fff5da}#jj-workpay .toolbar{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}#jj-workpay label{display:grid;gap:5px}#jj-workpay table{width:100%;border-collapse:collapse}#jj-workpay td,#jj-workpay th{padding:12px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}.jj-description{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;line-height:1.5}.jj-wp-dialog{width:min(960px,95vw);max-height:90vh;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:24px;color:var(--text)}.jj-wp-dialog::backdrop{background:#10233899}.jj-wp-dialog table{width:100%;border-collapse:collapse}.jj-wp-dialog td,.jj-wp-dialog th{padding:10px;text-align:left;border-bottom:1px solid #ddd;vertical-align:top}.jj-wp-dialog .jj-description{max-width:470px}.jj-work-controls{border-top:1px solid var(--line);padding-top:14px;margin-top:14px}.jj-calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;max-width:380px;margin:10px 0}.jj-calendar button{padding:8px}.jj-calendar button:disabled{opacity:.35}@media print{body.jj-print>*{display:none!important}body.jj-print>#jj-wp-dialog{display:block!important;position:static!important;width:100%!important;max-height:none!important;overflow:visible!important;border:0!important}body.jj-print #jj-wp-dialog button{display:none!important}body.jj-print #jj-wp-dialog .table-wrap{overflow:visible!important}}`;
style.textContent+=`.jj-split-line.jj-split-approved-house{background:#EAF2FC;border-color:#BDD2EC}.jj-split-line.jj-split-approved-sub{background:#F7F0DF;border-color:#E3D1A5}.jj-split-body{padding:20px}.jj-split-line .btn{font-size:14px;padding:9px 15px;min-height:40px}.jj-split-line [data-wp="stage-approve"]{background:var(--navy);color:white}.jj-split-line [data-wp="stage-edit"]{border-color:transparent;background:transparent;text-decoration:underline}.jj-split-line .jj-stage-crew-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:14px}.jj-split-totals{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;padding-bottom:20px;border-bottom:1px solid var(--line)}.jj-split-totals b{display:block;margin-top:6px}.jj-split-line{border:1px solid var(--line);border-radius:12px;padding:20px;margin-top:16px}.jj-split-amounts{display:grid;grid-template-columns:1fr 1fr;gap:16px}.jj-split-amounts label{display:grid;gap:5px}.jj-split-line .section-head{margin-bottom:16px}.jj-split-line textarea{min-height:130px}.jj-split-line [data-crew-total]{color:var(--muted);font-size:13px;line-height:1.6}.jj-split-parent .po-head:focus-visible{outline:2px solid var(--gold)}@media(max-width:600px){.jj-split-totals{grid-template-columns:1fr 1fr}.jj-split-body,.jj-split-line{padding:12px}.jj-split-amounts{gap:10px}}[data-form="stage-edit"] [hidden]{display:none!important}[data-form="stage-edit"] .jj-stage-sub{display:flex;align-items:center;gap:8px}[data-form="stage-edit"] .jj-stage-sub input{width:auto}[data-form="stage-edit"]{display:grid;gap:12px}[data-form="stage-edit"]>label{display:grid;gap:5px}[data-form="stage-edit"] .jj-stage-crew-actions{display:flex;gap:8px;flex-wrap:wrap}#jj-wp-print{display:none}@media print{
 @page{margin:15mm 12mm}
 html:has(body.jj-print),body.jj-print{background:#fff!important;height:auto!important;min-height:0!important;overflow:visible!important;margin:0!important;padding:0!important}
 body.jj-print>#jj-wp-print{display:block!important;position:static!important;inset:auto!important;transform:none!important;box-sizing:border-box!important;width:100%!important;max-width:none!important;height:auto!important;max-height:none!important;overflow:visible!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important}
 body.jj-print>#jj-wp-dialog{display:none!important}
 #jj-wp-print table{width:100%!important;table-layout:auto;break-inside:auto!important;page-break-inside:auto!important}
 #jj-wp-print thead{display:table-header-group;break-after:avoid;page-break-after:avoid}
 #jj-wp-print tr{break-inside:avoid!important;page-break-inside:avoid!important}
 #jj-wp-print td,#jj-wp-print th{vertical-align:top;overflow-wrap:anywhere}
 #jj-wp-print h2,#jj-wp-print h3,#jj-wp-print h4,#jj-wp-print .section-head{break-after:avoid;page-break-after:avoid}
 #jj-wp-print .table-wrap{overflow:visible!important}
 #jj-wp-print .jj-description{max-height:none!important;overflow:visible!important;white-space:pre-wrap;orphans:3;widows:3}
 #jj-wp-print{font-size:11pt!important;line-height:1.4!important;color:#203044!important;background:#fff!important}
 #jj-wp-print .jj-description{width:auto!important;max-width:none!important;height:auto!important;line-height:1.4!important;margin:6px 0!important}
 #jj-wp-print .jj-print-work-item{display:flow-root!important;break-inside:avoid!important;page-break-inside:avoid!important;margin:0 0 12pt!important;padding:1pt 0 10pt!important;border-bottom:1px solid #bac4ce}
 #jj-wp-print .jj-print-work-item h3{font-size:12pt!important;margin:8pt 0 4pt!important}
 #jj-wp-print .jj-print-work-item p{margin:6pt 0!important}
 #jj-wp-print .jj-print-work-item table{border-collapse:collapse!important}
 #jj-wp-print .jj-print-work-item td,#jj-wp-print .jj-print-work-item th{padding:5pt 6pt!important}
 #jj-wp-print .jj-print-recipient>hr{display:none!important}

}`;
style.textContent+='.po.jj-po-approved:not(.expanded){background:#EAF2FC;border-color:#BDD2EC}.po.jj-po-approved:not(.expanded)>.po-head{background:#EAF2FC}.po.jj-po-approved.jj-po-sub:not(.expanded){background:#F7F0DF;border-color:#E3D1A5}.po.jj-po-approved.jj-po-sub:not(.expanded)>.po-head{background:#F7F0DF}.po.jj-po-approved:not(.expanded) .po-quick .pill{background:#F5F9FF;color:#294D77;border-color:#BDD2EC}.po.jj-po-approved.jj-po-sub:not(.expanded) .po-quick .pill{background:#FFFAEF;color:#715820;border-color:#E3D1A5}';style.textContent+='.jj-payout-reference{padding:12px 16px;background:#edf3fb;border:1px solid #bdcde1;border-radius:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}.jj-payout-reference span{color:var(--muted);font-size:13px}.po.jj-split-parent{border:2px solid #8b9fb9}.jj-split-parent>.po-head{border-bottom:1px solid #a9b8cc}.jj-split-line{border:2px solid #9bacbf;border-left-width:5px;background:#fff;box-shadow:0 2px 5px #14234a0a}.jj-split-line:nth-of-type(even){border-left-color:#b59a62}.jj-split-totals>div{border:1px solid #c9d3e0;border-radius:14px;background:#f5f8fc;padding:14px}.jj-title-description{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:20px;align-items:start;margin-bottom:16px}.jj-title-description label{display:grid;gap:6px}.jj-title-description h3{margin:8px 0}.jj-split-line .jj-title-description textarea{height:calc(6em + 20px);min-height:0;max-height:calc(6em + 20px);line-height:1.5;overflow-y:auto;overscroll-behavior:contain;resize:none}.jj-description-scroll{height:6em;max-height:6em;line-height:1.5;overflow-y:auto;overscroll-behavior:contain;padding-right:8px}.jj-split-footer,.jj-split-line .jj-stage-crew-actions.jj-split-footer{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:18px}.po-actions .jj-stage-crew-actions{display:flex;gap:8px;align-items:center;margin:0}.po-actions{align-items:center}.jj-split-line.jj-split-approved-house{border-color:#8aafd9}.jj-split-line.jj-split-approved-sub{border-color:#c9ac67}@media(max-width:600px){.jj-title-description{grid-template-columns:minmax(0,1fr);gap:12px}.jj-split-totals>div{padding:10px}}';style.textContent+='.jj-quick-fields{display:grid;gap:12px}.jj-quick-fields [hidden]{display:none!important}.jj-quick-fields .jj-stage-sub{display:flex;gap:8px;align-items:center}.jj-quick-fields .jj-stage-sub input{width:auto}.jj-quick-control{cursor:text;border-color:transparent;background:transparent!important;transition:border-color .15s,box-shadow .15s}.jj-quick-control:hover,.jj-quick-control:focus-visible{border-color:#8ca8ca!important;box-shadow:0 0 0 2px #bdcde14d}.jj-quick-fields button.jj-quick-control{cursor:pointer;text-align:left;font-size:inherit;font-weight:400}.jj-split-line .jj-crew-preview,.jj-split-line [data-stage-crew-row]{padding:12px;border:1px solid #d1dbe7;border-radius:10px;margin:8px 0;background:#edf3fb}.jj-split-line .jj-crew-preview:nth-child(even),.jj-split-line [data-stage-crew-row]:nth-child(even){background:#fff}.jj-split-line .jj-description-scroll,.jj-split-line textarea[name="stageDescription"],.jj-split-line textarea[data-field="stageDescription"]{border:1px solid #91a6bf;border-radius:9px;padding:10px;scrollbar-width:thin;scrollbar-color:#7d91ab #edf1f7;scrollbar-gutter:stable;overflow-y:auto;box-sizing:border-box;width:100%}.jj-split-line textarea::-webkit-scrollbar,.jj-description-scroll::-webkit-scrollbar{width:9px}.jj-split-line textarea::-webkit-scrollbar-thumb,.jj-description-scroll::-webkit-scrollbar-thumb{background:#7d91ab;border-radius:8px}.jj-split-line textarea::-webkit-scrollbar-track,.jj-description-scroll::-webkit-scrollbar-track{background:#edf1f7}';style.textContent+='\n.jj-split-lines{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}\n.jj-split-lines .jj-split-line{min-width:0;margin-top:0;padding:12px}\n.jj-split-body{padding:14px}.jj-split-body>.section-head{margin:10px 0}\n.jj-split-totals{gap:10px;padding-bottom:10px}.jj-split-totals>div{padding:9px 12px}.jj-split-totals b{margin-top:3px}\n.jj-split-lines .section-head{margin-bottom:8px}.jj-split-lines .jj-title-description{gap:10px;margin-bottom:0}\n.jj-split-lines .input{min-width:0;width:100%;padding:7px 9px;box-sizing:border-box;font-size:14px}\n.jj-split-lines label{font-size:13px}.jj-split-lines .jj-quick-fields,.jj-split-lines [data-form="stage-edit"]{gap:8px}\n.jj-split-lines .jj-payout-reference{padding:7px 9px;gap:4px 8px;font-size:13px}.jj-split-lines .jj-payout-reference span{font-size:11px}\n.jj-split-lines .split-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.95fr) minmax(0,1.1fr);gap:6px}\n.jj-split-lines .split-grid label{min-width:0}.jj-split-lines .jj-crew-preview,.jj-split-lines [data-stage-crew-row]{padding:8px;margin:4px 0}\n.jj-split-lines [data-crew-total]{margin:4px 0;font-size:11px;line-height:1.3}\n.jj-split-lines .jj-stage-crew-actions,.jj-split-lines .jj-stage-crew-actions.jj-split-footer{margin-top:8px;gap:6px}\n.jj-split-lines .btn{padding:7px 10px;min-height:40px;font-size:13px}\n@media(max-width:699px){.jj-split-lines{grid-template-columns:minmax(0,1fr);gap:10px}.jj-split-lines .jj-title-description{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)}.jj-split-body{padding:10px}.jj-split-lines .input{font-size:16px}.jj-split-lines .jj-payout-reference span{display:none}}\n';style.textContent+='.jj-split-lines table{min-width:0!important;width:100%;table-layout:fixed}.jj-split-lines th,.jj-split-lines td{white-space:normal;overflow-wrap:anywhere;padding:8px;font-size:12px}.jj-split-lines th:first-child,.jj-split-lines td:first-child{width:45%}';style.textContent+='.jj-split-lines input[type=number]{padding-left:4px;padding-right:4px}';style.textContent+='.jj-split-lines .jj-quick-control:not([type=checkbox]){border-color:transparent}.jj-split-lines .jj-quick-control:hover,.jj-split-lines .jj-quick-control:focus-visible,.jj-split-lines [data-form=stage-edit] .input:not([readonly]):hover,.jj-split-lines [data-form=stage-edit] .input:not([readonly]):focus{outline:2px solid #8ca8ca;outline-offset:1px}.jj-split-lines .jj-stage-sub:has(.jj-quick-control):hover{outline:2px solid #8ca8ca;border-radius:5px}.jj-split-lines .jj-title-description textarea{height:calc(4.5em + 20px);max-height:calc(4.5em + 20px)}';style.textContent+='.jj-split-lines .jj-payout-reference{display:block;background:none;border:0;border-radius:0;padding:0;margin:0;color:var(--muted);font-size:11px;line-height:1.3;font-weight:400}.jj-split-lines .jj-payout-reference strong{font-weight:400}.jj-split-lines .jj-payout-reference span{font-size:inherit;margin-left:5px}.jj-split-lines .jj-split-amounts{align-items:end}.jj-split-lines .jj-crew-preview,.jj-split-lines [data-stage-crew-row]{padding:4px 8px;margin:2px 0;border-radius:7px}.jj-split-lines .split-grid label{display:grid;gap:2px}.jj-split-lines .split-grid .input{padding-top:4px;padding-bottom:4px;min-height:36px}.jj-split-lines [data-crew-total]{margin:2px 0}@media(max-width:699px){.jj-split-lines .jj-payout-reference span{display:inline}.jj-split-lines .split-grid .input{min-height:40px}}';style.textContent+='.jj-split-lines .jj-title-description{grid-template-columns:minmax(0,1fr);gap:6px}.jj-split-lines .jj-title-description .jj-inline-title{display:flex;align-items:center;gap:10px;min-width:0}.jj-inline-title>span,.jj-inline-title>small{flex:none;white-space:nowrap}.jj-inline-title>.input,.jj-inline-title>h3{flex:1;min-width:0;margin:0}.jj-split-lines .jj-title-description textarea{height:calc(4.5em + 16px);max-height:calc(4.5em + 16px);min-height:0;line-height:1.5;padding:7px 9px}.jj-split-lines .jj-description-scroll{height:calc(4.5em + 16px);max-height:calc(4.5em + 16px);line-height:1.5;padding:7px 9px}.jj-split-lines .jj-quick-control:not([type=checkbox]),.jj-split-lines .input{border:1px solid #aab9cc;background:#fff!important;border-radius:6px}.jj-split-lines .split-grid{gap:0;padding:0;overflow:hidden}.jj-split-lines .split-grid label{gap:0;padding:0}.jj-split-lines .jj-employee-heading{display:block;background:#e5e8ed;color:#4a5565;padding:3px 8px;font-size:12px;line-height:1.25;font-weight:600}.jj-split-lines .split-grid .input{width:calc(100% - 12px);margin:4px 6px;min-height:34px;padding-top:3px;padding-bottom:3px}.jj-split-lines .jj-stage-crew-actions{margin-top:5px}.jj-split-lines .jj-quick-fields,.jj-split-lines [data-form="stage-edit"]{gap:6px}@media(max-width:699px){.jj-split-lines .split-grid .input{min-height:40px}.jj-split-lines .jj-inline-title{gap:6px}}\n';style.textContent+='.jj-unsplit-employee{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr);gap:8px;padding:8px;margin:6px 0;background:#edf3fb;border:1px solid #d1dbe7;border-radius:8px}.jj-unsplit-employee:nth-child(even){background:#fff}.jj-unsplit-employee label{display:grid;gap:4px;min-width:0;font-size:12px}.jj-unsplit-employee .input{min-width:0;width:100%;box-sizing:border-box}.jj-employee-breakdown{margin-top:20px;padding-top:8px;border-top:1px solid var(--line)}@media(max-width:600px){#paybyline .po-head{flex-wrap:wrap;gap:8px}#paybyline .po-summary{min-width:0;flex:1 1 180px}#paybyline .po-head h4{overflow-wrap:anywhere}#paybyline .po-quick{flex-wrap:wrap;justify-content:flex-start;gap:6px}#paybyline .po-body,.jj-split-body{padding:8px}.jj-split-lines .jj-split-line{padding:8px}.jj-split-lines .split-grid,.jj-unsplit-employee{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.jj-split-lines .split-grid>label:first-child,.jj-unsplit-employee>label:first-child{grid-column:1/-1}.jj-split-lines .split-grid .input{min-height:44px}.jj-split-lines .input,.jj-work-controls .input{font-size:16px;min-height:44px;max-width:100%;box-sizing:border-box}.jj-split-lines .jj-split-amounts{gap:8px;align-items:start}.jj-split-lines .jj-payout-reference span{display:block;margin-left:0}.jj-split-lines .jj-stage-crew-actions .btn,#paybyline .po-actions .btn{min-height:44px;white-space:normal}.jj-split-totals{gap:6px}.jj-split-totals>div{padding:8px}#jj-workpay{max-width:100%;overflow-x:auto}#jj-workpay .page-title{align-items:flex-start}#jj-workpay .toolbar .btn{min-height:44px}}\n';style.textContent+='@media(max-width:600px){#paybyline .stats{grid-template-columns:repeat(2,minmax(0,1fr))}#paybyline .stat{min-width:0;padding:10px}#paybyline .stat .value{font-size:20px;overflow-wrap:anywhere}#paybyline .stat .label{overflow-wrap:anywhere}#paybyline .po-summary{width:100%;max-width:100%;flex-basis:100%}#paybyline .po-title-area{flex:1;min-width:0}#paybyline .po-head h4{white-space:normal;overflow-wrap:anywhere}#paybyline .po-chevron{flex-shrink:0}}';document.head.append(style);const page=document.createElement('section');page.id='jj-workpay';page.className='page';document.querySelector('main').append(page);const dialog=document.createElement('dialog');dialog.id='jj-wp-dialog';dialog.className='jj-wp-dialog';document.body.append(dialog);dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
const action=(name,value,label,cls='btn btn-light')=>`<button type="button" class="${cls}" data-wp="${name}" data-value="${E(value)}">${E(label)}</button>`;
function modal(title,html){dialog.innerHTML=`<div class="section-head"><h2>${E(title)}</h2>${action('close','','Close')}</div>${html}`;if(!dialog.open)dialog.showModal();}
function detail(x,w,closeoutPrint=false){const linked=w?entries().find(item=>String(item.p.id)===String(w.jobId)&&String(item.po.id)===String(w.po)&&(w.stageId?item.stage?.id===w.stageId:!item.stage)):null;const c=w?{...w,builderCost:linked?.stage?cents(linked.po.builderCost):w.builderCost,description:linked?description(linked):w.description}:{job:x.p.name,po:x.po.id,line:getPOBaseTitle(x.po),description:description(x),costCode:x.po.costCode||'',builderCost:cents(x.po.builderCost),kind:cfg(x).sub?'Sub':'In-house',allocations:alloc(x),status:x.po.status};const paymentKey=x?.key||linked?.key,isReserve=reservePO(x?.po||linked?.po)||w?.fundingSource==='job-reserve';return `<section class="jj-print-work-item" data-print-work-key="${E(paymentKey||'')}"><h3>${E(c.job)}</h3><b>${E(c.line)}</b>${c.costCode?`<p>Cost code: ${E(c.costCode)}</p>`:''}<h3>Work description</h3><div class="jj-description">${E(c.description||'No description recorded.')}</div><p>${isReserve?'<span>'+E(linked?fundingSummary(linked):x?fundingSummary(x):recordedFundingLabel(w))+' · </span>':closeoutPrint?'':`<span data-builder-cost>Builder cost: <b>${M(c.builderCost)}</b> · </span>`}${c.partialComplete?'Partially Complete':E(c.status||'Approved')}${c.completedDate?' · Completed '+E(displayDate(c.completedDate)):c.workState==='In progress'?' · Work in progress':''}</p><table><thead><tr><th>${c.kind==='Sub'?'Sub company':'Crew member'}</th>${closeoutPrint&&c.kind==='Sub'?'':`<th ${c.kind==='Sub'?'data-builder-cost-percentage':''}>Percentage ${isReserve?'of reserve payout':c.kind==='Sub'?'of builder cost':'of crew base'}</th>`}<th>Payout / Payments</th></tr></thead><tbody>${c.allocations.map(a=>`<tr><td>${E(a.person)}</td>${closeoutPrint&&c.kind==='Sub'?'':`<td ${c.kind==='Sub'?'data-builder-cost-percentage':''}>${Number(a.pct).toFixed(2)}%</td>`}<td>${printPaymentSummary(a.amount,paymentKey?paid(paymentKey,a.person):0)}</td></tr>`).join('')}</tbody></table></section>`;}
// Read-only weekly summary uses the same approved bill rows and lifetime payments as Bills.
let weeklyStart='',weeklyPerson='',weeklyPeriod='Weekly';
const reportDays=()=>weeklyPeriod==='Bi-weekly'?14:7;
const reportStartFor=value=>weeklyPeriod==='Bi-weekly'?ds(day(PAY_PERIOD_ANCHOR)+Math.floor((day(value)-day(PAY_PERIOD_ANCHOR))/14)*14):weekStartFor(value);
const weekStartFor=value=>ds(day(value)-(new Date(value+'T12:00:00Z').getUTCDay()+6)%7);
function weeklyRows(){const finish=ds(day(weeklyStart)+reportDays()-1);return reportRows(weeklyStart,finish).filter(r=>r.w.kind==='In-house');}
function weeklyTotals(list){return {earned:list.reduce((n,r)=>n+r.amount,0),paid:list.reduce((n,r)=>n+r.amount-r.balance,0),balance:remainingToPay(list)};}
function weeklyMoney(t){return `<td>${M(t.earned)}</td><td>${M(t.paid)}</td><td><b>${M(t.balance)}</b></td>`;}
function weeklyReportHTML(){const list=weeklyRows(),people=[...new Set([...names,...list.map(r=>r.person)])];return `<div class="jj-weekly-report"><p class="jj-weekly-period"><b>${displayDate(weeklyStart)} – ${displayDate(ds(day(weeklyStart)+reportDays()-1))}</b> · ${E(weeklyPeriod)} · All jobs</p><p class="jj-weekly-note">Each dated portion stays in its payroll period. Paid includes payments toward that portion from any date, excluding voided payments. Balances are current as of ${displayDate(today())}.</p><div class="table-wrap"><table><thead><tr><th>Employee</th><th>Earned this period</th><th>Paid toward this work</th><th>Left to pay</th></tr></thead><tbody>${people.map(n=>`<tr><td><button type="button" data-weekly-person="${E(n)}" aria-expanded="${weeklyPerson===n}">${E(n)}</button><span class="jj-weekly-print-name">${E(n)}</span></td>${weeklyMoney(weeklyTotals(list.filter(r=>r.person===n)))}</tr>`).join('')}</tbody><tfoot><tr><th>Total</th>${weeklyMoney(weeklyTotals(list))}</tr></tfoot></table></div>${weeklyPerson?`<section class="jj-weekly-detail"><h3>${E(weeklyPerson)} · Jobs & P.O.s</h3><p class="jj-weekly-detail-period">${displayDate(weeklyStart)} – ${displayDate(ds(day(weeklyStart)+reportDays()-1))} · ${E(weeklyPeriod)} In-house Report</p><div class="table-wrap"><table><thead><tr><th>Job / P.O.</th><th>Portion date</th><th>Earned</th><th>Paid</th><th>Left to pay</th></tr></thead><tbody>${list.filter(r=>r.person===weeklyPerson).map(r=>`<tr><td><b>${E(r.w.job)}</b><br>${E(r.w.line)}${r.w.partialComplete?'<br>Partially complete':''}</td><td>${displayDate(r.w.completedDate)}</td>${`<td>${M(r.amount)}${portionNote(r.amount,r.agreedAmount)}</td><td>${M(r.paidAmount)}${portionNote(r.paidAmount,r.agreedAmount)}</td><td><b>${M(r.balance)}</b></td>`}</tr>`).join('')||'<tr><td colspan="5">No billed work for this employee in this period.</td></tr>'}</tbody><tfoot><tr><th colspan="2">Employee total</th>${weeklyMoney(weeklyTotals(list.filter(r=>r.person===weeklyPerson)))}</tr></tfoot></table></div></section>`:''}</div>`;}
function renderWeeklyReport(){modal(weeklyPeriod+' In-house Report',`<div class="jj-weekly-controls"><label>Time period<select data-weekly-period><option ${weeklyPeriod==='Weekly'?'selected':''}>Weekly</option><option ${weeklyPeriod==='Bi-weekly'?'selected':''}>Bi-weekly</option></select></label><button type="button" class="btn" data-weekly-step="-1" aria-label="Previous period">‹ Previous</button><label>Period starting<input type="date" data-weekly-date value="${weeklyStart}"></label><button type="button" class="btn" data-weekly-step="1" aria-label="Next period">Next ›</button><button type="button" class="btn" data-weekly-refresh>Refresh</button><button type="button" class="btn btn-gold" data-weekly-print>Print / Save PDF</button></div><p data-weekly-error role="status"></p>${weeklyPerson?'<p class="jj-print-pagination-note">Employee details start on a separate printed page.</p>':''}${weeklyReportHTML()}`);dialog.querySelector('[data-weekly-period]').onchange=e=>{weeklyPeriod=e.target.value==='Bi-weekly'?'Bi-weekly':'Weekly';weeklyStart=reportStartFor(weeklyStart);renderWeeklyReport()};dialog.querySelectorAll('[data-weekly-step]').forEach(b=>b.onclick=()=>{weeklyStart=ds(day(weeklyStart)+reportDays()*Number(b.dataset.weeklyStep));renderWeeklyReport()});dialog.querySelector('[data-weekly-date]').onchange=e=>{if(validDate(e.target.value)){weeklyStart=reportStartFor(e.target.value);renderWeeklyReport()}};dialog.querySelectorAll('[data-weekly-person]').forEach(b=>b.onclick=()=>{weeklyPerson=weeklyPerson===b.dataset.weeklyPerson?'':b.dataset.weeklyPerson;renderWeeklyReport()});dialog.querySelector('[data-weekly-refresh]').onclick=async()=>{try{await load();renderWeeklyReport()}catch(e){dialog.querySelector('[data-weekly-error]').textContent='Could not refresh. These numbers may be out of date. '+e.message;}};dialog.querySelector('[data-weekly-print]').onclick=()=>{prepareWorkPayPrint();workPayPrintRoot.querySelectorAll('.jj-weekly-controls,[data-weekly-error]').forEach(n=>n.remove());workPayPrintRoot.querySelector('h2').textContent='J&J Home Renovations — '+weeklyPeriod+' In-house Report';printPreparedWorkPay();};}
window.openWeeklyInhouseReport=async function(){try{await load();weeklyStart=reportStartFor(today());weeklyPerson='';renderWeeklyReport()}catch(e){err(Error('Could not load the in-house report. Check your connection and try again.'))}};
function mountWeeklyReport(){const dashboard=document.getElementById('dashboard');if(!dashboard||dashboard.querySelector('[data-weekly-open]'))return;const bar=document.createElement('div');bar.className='jj-weekly-dashboard';bar.innerHTML='<button type="button" class="btn btn-gold" data-weekly-open>In-house Report</button>';bar.querySelector('button').onclick=openWeeklyInhouseReport;dashboard.prepend(bar);}
const weeklyStyle=document.createElement('style');weeklyStyle.textContent='.jj-weekly-dashboard{display:flex;justify-content:flex-end;margin:12px 0}.jj-weekly-controls{display:flex;align-items:end;gap:10px;flex-wrap:wrap;margin:16px 0}.jj-weekly-controls label{display:grid;gap:5px}.jj-weekly-controls input,.jj-weekly-controls select{min-height:42px;padding:8px;border:1px solid var(--line);border-radius:8px;color:inherit;background:var(--panel,#fff)}.jj-weekly-report th,.jj-weekly-report td{font-size:14px}.jj-weekly-report tfoot{font-weight:750;background:var(--panel2,#edf2f7)}.jj-weekly-note{font-size:12px;line-height:1.5;color:var(--muted)}.jj-weekly-detail{margin-top:22px}.jj-weekly-print-name{display:none}.jj-weekly-report [data-weekly-person]{text-align:left;border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;padding:8px 0}.jj-weekly-report .table-wrap{overflow-x:auto}@media(max-width:600px){.jj-weekly-report th,.jj-weekly-report td{padding:8px 5px;font-size:12px}.jj-weekly-report table{min-width:300px}.jj-weekly-controls{gap:6px}.jj-weekly-controls button{padding:8px}.jj-weekly-dashboard{justify-content:stretch}.jj-weekly-dashboard button{width:100%}}@media print{.jj-weekly-print-name{display:inline}.jj-weekly-report th,.jj-weekly-report td{font-size:10pt!important}.jj-weekly-controls{display:none!important}.jj-weekly-note{color:#333!important}.jj-weekly-report tfoot{background:#eee!important}}';document.head.append(weeklyStyle);
new MutationObserver(mountWeeklyReport).observe(document.getElementById('dashboard')||document.body,{childList:true});mountWeeklyReport();

function end(){return period==='Weekly'?ds(day(start)+6):period==='Bi-weekly'?ds(day(start)+13):period==='Monthly'?ds(Date.UTC(+start.slice(0,4),+start.slice(5,7),0)/86400000):start.slice(0,4)+'-12-31';}
function matches(w){return (!job||w.jobId===job)&&(kind==='Everyone'||w.kind===kind)&&(period==='All time'||w.completedDate>=start&&w.completedDate<=end());}
function select(id,label,values,current){return `<label>${label}<select class="input" data-filter="${id}">${values.map(v=>{const [value,text]=Array.isArray(v)?v:[v,v];return `<option value="${E(value)}" ${current===value?'selected':''}>${E(text)}</option>`}).join('')}</select></label>`;}
function periodUI(){return select('period','Time period',['Weekly','Bi-weekly','Monthly','Yearly','All time'],period)+(period==='All time'?'':period==='Yearly'?select('year','Year',Array.from({length:21},(_,i)=>String(new Date().getFullYear()+1-i)),start.slice(0,4)):period==='Monthly'?`<div>${action('month',-1,'‹')} <b>${E(start.slice(0,7))}</b> ${action('month',1,'›')}</div>`:`<div>${action('calendar','',displayDate(start)+' – '+displayDate(end()))}<div id="jj-calendar"></div></div>`);}
function filters(){return `<div class="toolbar">${select('kind','Team',['Everyone','In-house',['Sub','Subs']],kind)}${select('job','Job',[['','All jobs'],...state.projects.map(p=>[String(p.id),p.name])],job)}${mode==='work'?'':periodUI()}</div>`;}

function billReturnAction(workId){
 if(!['subs','inhouse'].includes(mode)||!hasBill(workId))return '';
 const balances=rows().filter(r=>r.workId===workId&&r.balance>0);
 return '<div class="rd-bill-detail-actions" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:24px;padding-top:16px;border-top:1px solid var(--line)">'+action('incomplete',workId,'Mark Incomplete','btn btn-light')+balances.map(r=>action('pay',JSON.stringify([workId,r.person]),balances.length===1?'Ready to Pay':'Ready to Pay · '+r.person,'btn btn-gold')).join('')+'</div>';
}
async function returnBillToCloseout(workId){
 const work=doc?.work[workId];if(!work||!hasBill(workId))return false;
 if(work.allocations.some(a=>paid(workId,a.person)>0)){err(Error('This P.O. has a recorded payment. Void or correct the payment record before marking it incomplete.'));return false;}
 const saved=await change(d=>{
  if(!d.work[workId])throw Error('The work record is no longer available. Refresh and try again.');
  const hasPayment=Object.values(d.payments||{}).some(p=>!p.voided&&p.lines.some(l=>l.workId===workId&&l.amount>0));
  if(hasPayment)throw Error('This P.O. has a recorded payment. Correct the payment record first.');
  d.lifecycle=d.lifecycle||{};const prior=d.lifecycle[workId]||{history:[]};
  d.lifecycle[workId]={...prior,incomplete:true,history:[...(prior.history||[]),{action:'incomplete',at:new Date().toISOString(),by:state.currentUser}]};
 });
 if(!saved)return false;
 subSelected.delete(workId);mode='work';kind=work.kind==='Sub'?'Sub':'In-house';job=String(work.jobId);person='';
 if(dialog.open)dialog.close();go('jj-workpay');page.classList.add('active');render();toast('Returned to Job Closeout');return true;
}

function recordsTable(list,grouped=false){if(mode==='work'&&!grouped&&list.length)return groupedCloseout(list,r=>entry(r.workId),items=>recordsTable(items,true),'closeout-paid');return `<div class="table-wrap"><table><thead><tr><th>Job / P.O.</th><th>Payee</th><th>${['inhouse','bills'].includes(mode)?'Portion date':'Completed'}</th><th data-builder-cost>Builder cost</th><th>Crew share %</th><th>Payout in Bills</th><th>Paid</th><th>Balance</th><th></th></tr></thead><tbody>${list.map(r=>`<tr><td>${mode==='work'?closeoutParentGroup(entry(r.workId)):''}${action('work-detail',r.workId,r.w.line+' · '+r.w.job+' · '+r.w.po).replace('data-wp=', 'data-report-person="'+E(r.person)+'" data-wp=')}<br>${E(r.w.job)}<br>${E(r.w.line)}</td><td>${E(r.person)}</td><td>${E(displayDate(r.w.completedDate))}${r.w.partialComplete?'<br><strong>Partially Complete</strong>':''}</td><td data-builder-cost>${M(r.w.builderCost)}</td><td>${Number(r.pct).toFixed(2)}%</td><td>${M(r.amount)}${r.payrollPortion?portionNote(r.amount,r.agreedAmount):''}</td><td>${M(r.amount-r.balance)}${r.payrollPortion?portionNote(r.amount-r.balance,r.agreedAmount):''}</td><td>${M(r.balance)}<br><strong>${r.payrollPortion&&r.amount<r.agreedAmount&&r.balance<=0?'Portion paid in full':paymentStatus(r.amount,r.balance)}</strong></td><td>${r.balance>0?(mode==='work'?action('view-bill',r.workId,'View in Bills'):action('pay',JSON.stringify([r.workId,r.person]),'Ready to pay')): 'Paid'}${r.w.kind==='In-house'?action('incomplete',r.workId,'Mark incomplete'):''}${mode==='work'&&canApprovePO()?action('unapprove-edit',r.workId,'Undo Approval / Edit P.O.'):''}</td></tr>`).join('')||'<tr><td colspan="8">No completed work in this period.</td></tr>'}</tbody></table></div>`;}
let summaryReturnProjectId=null,closeoutSub='';
function poGroupName(x){if(!x)return 'No parent group';const po=x.parent||x.po;let group=String(po.parentGroup||'').trim();const title=String(po.line||po.title||'').trim();if(!group&&title.includes(' · '))group=title.split(' · ')[0].trim();if(!group){const matches=(x.p.estimate||[]).filter(r=>po.sourceEstimateKey?estimateRowSourceKey(r)===po.sourceEstimateKey:String(r.title||r.line||'').trim()===title);const groups=[...new Set(matches.map(r=>String(r.parentGroup||'').trim()).filter(Boolean))];if(groups.length===1)group=groups[0];}return group||'No parent group';}
function closeoutParentGroup(x){return '<div class="jj-closeout-parent-group">'+E(poGroupName(x))+'</div>';}
const collapsedParentGroups=new Set();
document.addEventListener('toggle',event=>{const d=event.target;if(!d.matches?.('details[data-parent-group]')||!d.isConnected)return;d.open?collapsedParentGroups.delete(d.dataset.parentGroup):collapsedParentGroups.add(d.dataset.parentGroup);refreshPOToggleLabels();},true);
function parentGroupBuckets(items,entryFor){const buckets=new Map();for(const item of items){const x=entryFor(item),name=poGroupName(x),jobId=String(x?.p?.id||''),key=JSON.stringify([jobId,name]);if(!buckets.has(key))buckets.set(key,{key,name,job:x?.p?.name||'',items:[]});buckets.get(key).items.push(item);}return [...buckets.values()].sort((a,b)=>a.job.localeCompare(b.job)||a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));}
function parentGroupSection(group,scope,content,count,multipleJobs=false,total=null,selectIds=null){const key=scope+':'+group.key;return `<details class="jj-parent-section" data-parent-group="${E(key)}" ${collapsedParentGroups.has(key)?'':'open'}><summary>${selectIds?'<input type="checkbox" class="jj-parent-check" data-parent-select="'+E(JSON.stringify(selectIds))+'" aria-label="Select all P.O.s in '+E(group.name)+' for '+E(group.job)+'">':''}<span class="jj-parent-section-title">${E(group.name)}${multipleJobs?'<small>'+E(group.job)+'</small>':''}</span>${total===null?'':'<span class="jj-parent-total">Payout total: <b>'+M(total)+'</b></span>'}<span class="jj-parent-count">${count} P.O.${count===1?'':'s'}</span></summary><div class="jj-parent-content">${content}</div></details>`;}
window.renderGroupedPOs=function(p){return parentGroupBuckets(p.pos.map((po,index)=>({po,index,p})),x=>x).map(g=>parentGroupSection(g,'pos','<div class="po-list">'+g.items.map(x=>renderPO(x.po,x.index)).join('')+'</div>',g.items.length)).join('');};
function allPOsExpanded(p){return !!p.pos.length&&p.pos.every(po=>hasStagePlan(p,po)?!collapsedSplitPOs.has(key(p,po)):openPOIds.has(po.id));}
function allParentGroupsExpanded(p){const groups=parentGroupBuckets(p.pos.map(po=>({p,po})),x=>x);return !!groups.length&&groups.every(g=>!collapsedParentGroups.has('pos:'+g.key));}
function refreshPOToggleLabels(){const p=selectedProject();if(!p)return;document.querySelectorAll('[data-po-toggle]').forEach(b=>{b.textContent=allPOsExpanded(p)?'Collapse P.O.s':'Expand P.O.s';b.disabled=!p.pos.length;});document.querySelectorAll('[data-parent-toggle]').forEach(b=>{b.textContent=allParentGroupsExpanded(p)?'Collapse Parent Groups':'Expand Parent Groups';b.disabled=!p.pos.length;});}
window.toggleAllPOCards=async function(){if(!await flushEdits())return;const p=selectedProject(),collapse=allPOsExpanded(p);for(const f of document.querySelectorAll('[data-form="stage-edit"]'))rememberStageForm(f);for(const po of p.pos){if(hasStagePlan(p,po)){collapse?collapsedSplitPOs.add(key(p,po)):collapsedSplitPOs.delete(key(p,po));}else{collapse?openPOIds.delete(po.id):openPOIds.add(po.id);}}poHubView='splits';renderPayByLine();};
window.toggleAllPOParentGroups=function(){const p=selectedProject(),collapse=allParentGroupsExpanded(p);for(const g of parentGroupBuckets(p.pos.map(po=>({p,po})),x=>x)){collapse?collapsedParentGroups.add('pos:'+g.key):collapsedParentGroups.delete('pos:'+g.key);}document.querySelectorAll('#paybyline details[data-parent-group]').forEach(d=>{d.open=!collapsedParentGroups.has(d.dataset.parentGroup);});refreshPOToggleLabels();};
function closeoutGroupTotal(items,entryFor){const seen=new Set();let total=0;for(const item of items){const x=entryFor(item);if(!x||seen.has(x.key))continue;seen.add(x.key);total+=(effectiveWork(x.key)?.allocations||alloc(x)).reduce((sum,a)=>sum+a.amount,0);}return total;}
function groupedCloseout(items,entryFor,renderItems,scope){const groups=parentGroupBuckets(items,entryFor),multipleJobs=new Set(items.map(item=>String(entryFor(item)?.p?.id))).size>1;return groups.map(g=>parentGroupSection(g,scope,renderItems(g.items),new Set(g.items.map(item=>entryFor(item)?.key)).size,multipleJobs,closeoutGroupTotal(g.items,entryFor),[...new Set(g.items.map(item=>entryFor(item)?.key).filter(Boolean))])).join('');}

function closeoutAssignment(x){const saved=effectiveWork(x.key),config=cfg(x),isSub=saved?saved.kind==='Sub':config.sub;const allocations=saved?saved.allocations:alloc(x);return {isSub,company:String((isSub?allocations[0]?.companyId:'')||config.company||''),names:[...new Set(allocations.map(a=>a.person).filter(Boolean))].join(' · ')||(isSub?'Unassigned supplier / sub':'Unassigned')};}

function workflowPath(current){const p=selectedProject(),list=projectEntries(p);const pending=list.filter(x=>x.po.status!=='Approved').length,waiting=list.filter(x=>x.po.status==='Approved'&&(!doc?.work[x.key]||incomplete(x.key))).length,completed=list.filter(x=>hasBill(x.key)).length;return `<div class="rd-workflow-path" aria-label="P.O. workflow"><button class="${current==='pos'?'active':''}" onclick="JJRedesign.navigate('pos')"><b>1. P.O.s</b><span>Agree on the payout</span><strong>${pending} need approval</strong></button><button class="${current==='work'?'active':''}" onclick="JJTestWorkPay.openForJob('work')"><b>2. Job Closeout</b><span>Confirm the work is finished</span><strong>${waiting} awaiting completion</strong></button><button class="${current==='bills'?'active':''}" onclick="JJTestWorkPay.openForJob('inhouse')"><b>3. Bills</b><span>Review completed work</span><strong>${completed} with completed work</strong></button></div><div class="rd-workflow-legend"><span>Blue · In-house approved / complete</span><span>Gold · Subs approved / complete</span></div>`;}
function summaryBackButton(){return '<div style="margin-bottom:12px;text-align:left">'+action('back-po-splits','','← Back to P.O. Splits')+'</div>';}
function render(){if(!doc){page.innerHTML=summaryBackButton()+'<h2>Job Closeout</h2><p>Connect to payment storage to continue.</p>'+action('refresh','','Connect / Refresh');return;}
 page.innerHTML=workflowPath(mode==='work'?'work':'bills')+summaryBackButton()+`<div class="page-title"><h2>${mode==='subs'?'Subs bills':mode==='inhouse'?'In-house bills':mode==='work'?'Job Closeout':mode==='bills'?'All bills':'Payment history'}</h2>${action('refresh','','Refresh')}${action('export','','Export payment backup')}</div><div class="toolbar">${action('mode','work','Job Closeout')}${action('mode','history','Payment history')}${action('mode','subs','Subs bills')}${action('mode','inhouse','In-house bills')}</div>`;
 if(mode==='history'){renderHistory();return;}
 if(mode==='subs'){
  kind='Sub';
  const byTicket=new Map();
  for(const row of rows())if(!byTicket.has(row.workId))byTicket.set(row.workId,row);
  const scopes=approvedEntries().filter(x=>cfg(x).sub&&hasBill(x.key)&&(!job||String(x.p.id)===job));page.innerHTML+='<div class="toolbar">'+select('kind','Team',['Everyone','In-house',['Sub','Subs']],kind)+select('job','Job',[['','All jobs'],...state.projects.map(p=>[String(p.id),p.name])],job)+'</div>'+action('print-subs','','Print all subs')+action('pay-subs','','Record payment for selected ('+subSelected.size+')')+'<p>Select completed P.O.s for one sub company to record one combined payment, or use Record payment on an individual line.</p>';const companies=new Set(scopes.map(x=>cfg(x).company));
  let sections='';
  for(const company of companies){sections+=`<div class="section-head"><h3>${E(doc.companies[company]?.name||'Unassigned supplier / sub')}</h3>${action('print-sub',company??'','Print this sub')}</div>`;const group=scopes.filter(x=>cfg(x).company===company);for(const section of scopeSections(group)){const lines=section.lines;sections+=`<h4>${E(lines[0].p.name)} · ${section.label}</h4><table><tr><th>Select</th><th>P.O. / Work</th><th>Builder cost</th><th>Sub %</th><th>Payout</th><th>Paid / Owed</th><th></th></tr>${lines.map(x=>{const r=byTicket.get(x.key),ready=r&&r.balance>0;return `<tr><td><input type="checkbox" data-sub-select value="${E(x.key)}" aria-label="Select ${E(x.po.id)} for payment" ${subSelected.has(x.key)?'checked':''} ${ready?'':'disabled'}></td><td>${action('po-detail',x.key,getPOBaseTitle(x.po)+' · '+x.p.name+' · '+x.po.id)} ${E(getPOBaseTitle(x.po))}${incomplete(x.key)?'<br><strong>Partially Complete</strong>':''}</td><td>${money(x.po.builderCost)}</td><td>${reservePO(x.po)?'From reserve':Number(cfg(x).subPct).toFixed(2)+'%'}</td><td>${M(billWork(x.key)?.allocations.reduce((n,a)=>n+a.amount,0)||0)}</td><td>${r?M(r.amount-r.balance)+' paid / '+M(r.balance)+' owed · '+paymentStatus(r.amount,r.balance):'Not complete'}</td><td>${ready?action('pay',JSON.stringify([x.key,r.person]),'Record payment'):r?'Paid':x.po.status==='Approved'?action('complete',x.key,'Work complete'):'Awaiting approval'}</td></tr>`;}).join('')}<tr><td colspan="4">${section.label} payout total</td><td>${M(lines.reduce((s,x)=>s+(billWork(x.key)?.allocations.reduce((n,a)=>n+a.amount,0)||0),0))}</td></tr></table>`;}}
  page.innerHTML+=sections;
  return;
 }
 if(mode==='inhouse')kind='In-house';page.innerHTML+=filters();const list=['inhouse','bills'].includes(mode)?billsReportRows().filter(r=>matches(r.w)):[];
 if(mode==='inhouse'){const people=[...new Set([...names,...list.map(r=>r.person)])];page.innerHTML+=`<table><tr><th>Employee</th><th>Earned in selected period</th><th>Balance left to pay</th></tr>${people.map(n=>`<tr><td>${E(n)}</td><td>${M(list.filter(r=>r.person===n).reduce((sum,r)=>sum+r.amount,0))}</td><td>${M(remainingToPay(list.filter(r=>r.person===n)))}</td></tr>`).join('')}</table>`;if(person&&!people.includes(person))person='';page.innerHTML+=select('person','Employee',[['','View all'],...people],person)+action('view-all-employees','','View all')+action('print-employee','',person?'Print employee breakdown':'Print all employee breakdowns')+(person?recordsTable(list.filter(r=>r.person===person)):people.map(n=>'<section class="jj-employee-breakdown"><h3>'+E(n)+' · '+M(remainingToPay(list.filter(r=>r.person===n)))+' left to pay</h3>'+recordsTable(list.filter(r=>r.person===n))+'</section>').join(''));return;}
 if(mode==='bills'){page.innerHTML+='<h3>Completed work · All teams</h3>'+recordsTable(list);return;}
 const totals=paymentTotals();
 const awaiting=entries().filter(x=>x.po.status==='Approved'&&(!doc.work[x.key]||incomplete(x.key))&&(!job||String(x.p.id)===job));
 const subOptions=new Map();for(const x of awaiting){const a=closeoutAssignment(x);if(a.isSub)subOptions.set(a.company||'__unassigned__',a.names);}
 if(closeoutSub&&!subOptions.has(closeoutSub))closeoutSub='';
 if(kind!=='In-house')page.innerHTML+='<div class="toolbar">'+select('closeoutSub','Subcontractor',[['','All subcontractors'],...[...subOptions].sort((a,b)=>a[1].localeCompare(b[1]))],closeoutSub)+'</div>';
 const pending=awaiting.filter(x=>{const a=closeoutAssignment(x);return (kind==='Everyone'||(a.isSub?'Sub':'In-house')===kind)&&(!closeoutSub||(a.isSub&&(a.company||'__unassigned__')===closeoutSub));});
 page.innerHTML+=`<h3>Approved work awaiting completion</h3><p>Mark finished work complete to move it into In-house bills or Subs bills.</p>${groupedCloseout(pending,x=>x,items=>`<div class="table-wrap"><table>${items.map(x=>{const assigned=closeoutAssignment(x);return `<tr><td>${closeoutParentGroup(x)}${action('po-detail',x.key,getPOBaseTitle(x.po)+' · '+x.p.name+' · '+x.po.id)}<br>${E(x.p.name)} · ${E(getPOBaseTitle(x.po))}<div class="jj-po-owner">${assigned.isSub?'Sub':'In-house'}: ${E(assigned.names)}</div></td><td><strong>${hasBill(x.key)?'Partially Complete':'In progress'}</strong>${progressPaymentHTML(x,totals)}${action('scope-print',x.key,'Print scope')}${action('complete',x.key,'Work complete')}${canApprovePO()?action('unapprove-edit',x.key,'Undo Approval'):''}</td></tr>`;}).join('')}</table></div>`,'closeout-pending')||'<p>No approved work awaiting completion matches these filters.</p>'}`;
 const partial=rows(totals).filter(r=>{
  if((job&&String(r.w.jobId)!==String(job))||(kind!=='Everyone'&&r.w.kind!==kind)||incomplete(r.workId))return false;
  if(closeoutSub&&(r.w.kind!=='Sub'||(r.companyId||'__unassigned__')!==closeoutSub))return false;
  const t=ticketProgress(r.workId,totals);return t.paid>0&&t.remaining>0;
 });if(partial.length)page.innerHTML+='<h3>Completed work · Partially paid</h3>'+recordsTable(partial);}

let openingView=0,checkingView=false,viewReadFailed=false;
let balanceRetryTimer=null,balanceRetryDelay=10000;
function scheduleBalanceRead(){
 clearTimeout(balanceRetryTimer);
 if(!viewReadFailed||!page.classList.contains('active'))return;
 balanceRetryTimer=setTimeout(retryFailedRead,balanceRetryDelay);
 balanceRetryDelay=Math.min(60000,balanceRetryDelay*2);
}
// Only retry a failed READ. Never replay a completion, approval or payment.
async function retryFailedRead(){
 if(!viewReadFailed||checkingView||!page.classList.contains('active'))return;
 if(document.hidden||navigator.onLine===false||busy||dialog.open||
    (typeof cloudLoadedForUser!=='undefined'&&!cloudLoadedForUser)||
    (typeof cloudAccountChanged!=='undefined'&&cloudAccountChanged)){
  scheduleBalanceRead();return;
 }
 clearTimeout(balanceRetryTimer);
 const request=openingView;
 checkingView=true;
 viewLoadNotice('Checking the latest balances…');
 try{
  await load();
  if(request!==openingView)return;
  checkingView=false;
  if(!page.classList.contains('active'))return;
  viewReadFailed=false;balanceRetryDelay=10000;
  render();viewLoadNotice('Latest payment records loaded.');
 }catch(error){
  if(request!==openingView)return;
  checkingView=false;viewReadFailed=true;
  viewLoadNotice('Balances unconfirmed. Retrying automatically. Printing and payments are paused.',true);
  scheduleBalanceRead();
 }
}
window.addEventListener('online',retryFailedRead);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void retryFailedRead();});
function viewLoadNotice(message,failed=false){
 let notice=page.querySelector('[data-ledger-load]');if(!notice){notice=document.createElement('div');notice.dataset.ledgerLoad='';notice.className='toolbar';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');page.prepend(notice)}
 notice.replaceChildren(document.createTextNode(message));
 if(failed){const retry=document.createElement('button');retry.className='btn';retry.textContent='Retry loading';retry.onclick=()=>open(mode,true);notice.append(' ',retry)}
 page.setAttribute('aria-busy',String(checkingView));
 if(checkingView||viewReadFailed)for(const control of page.querySelectorAll('button,input,select,textarea'))if(!control.closest('[data-ledger-load]')&&control.dataset.wp!=='back-po-splits')control.disabled=true;
}
// Previously loaded figures are a preview until the current read is confirmed.
page.addEventListener('click',e=>{
 if(!(checkingView||viewReadFailed)||e.target.closest('[data-ledger-load]'))return;
 const control=e.target.closest('button,input,select,a');if(!control)return;
 if(control.dataset.wp==='back-po-splits')return;
 e.preventDefault();e.stopImmediatePropagation();toast(checkingView?'Checking the latest payment records…':'Retry loading before using these figures.');
},true);
page.addEventListener('submit',e=>{if(checkingView||viewReadFailed){e.preventDefault();e.stopImmediatePropagation();}},true);
async function open(m,refresh=false){
 clearTimeout(balanceRetryTimer);balanceRetryDelay=10000;
 const request=++openingView;mode=m;if(!refresh){summaryReturnProjectId=selectedProject()?.id??null;closeoutSub='';}
 if(window.innerWidth<=1180){if(typeof closeMobileSidebar==='function')closeMobileSidebar();if(typeof closeSidebarDrawer==='function')closeSidebarDrawer();}
 go('jj-workpay');page.classList.add('active');checkingView=true;viewReadFailed=false;
 if(doc){if(!refresh)render();}else page.innerHTML=summaryBackButton()+'<h2>'+E(m==='inhouse'?'In-house bills':m==='subs'?'Subs bills':'Job Closeout')+'</h2>';
 viewLoadNotice(doc?'Showing previously loaded records · checking the latest balances…':'Loading payment records…');
 try{await load();if(request!==openingView)return;checkingView=false;render();viewLoadNotice('Latest payment records loaded.');}
 catch(e){if(request!==openingView)return;checkingView=false;viewReadFailed=true;viewLoadNotice((doc?'Previously loaded records only. ':'')+'Balances unconfirmed. Retrying automatically. Printing and payments are paused.',true);scheduleBalanceRead();}
}

function printContent(title,html){const separate=(html.match(/class="jj-print-recipient"/g)||[]).length>1;modal(title,(separate?'<p class="jj-print-pagination-note">Each employee / payee starts on a separate printed page.</p>':'')+html+`<p>${action('print','','Print copy')}</p>`);if(['work','inhouse','subs','bills'].includes(mode)&&page.classList.contains('active'))chooseCloseoutPrint();}
function employeeStatements(list){list=printOrder(list,r=>r.workId);return [...new Set(list.map(r=>r.person))].map(name=>'<section class="jj-print-recipient"><h2>'+E(name)+'</h2>'+statement(list.filter(r=>r.person===name))+'</section>').join('');}
function recipientDetails(list){
 const recipients=new Map();
 for(const x of printOrder(list)){const saved=['subs','inhouse','bills'].includes(mode)?billWork(x.key):effectiveWork(x.key);const w=saved||{jobId:String(x.p.id),job:x.p.name,po:x.po.id,line:getPOBaseTitle(x.po),description:description(x),costCode:x.po.costCode||'',builderCost:cents(x.po.builderCost),kind:cfg(x).sub?'Sub':'In-house',allocations:alloc(x),status:x.po.status,...(x.stage?{stageId:x.stage.id}:{})};
  for(const allocation of w.allocations){const id=JSON.stringify([w.kind,allocation.person]);if(!recipients.has(id))recipients.set(id,{name:allocation.person,html:[],total:0,paid:0});recipients.get(id).total+=allocation.amount;recipients.get(id).paid+=paid(x.key,allocation.person);recipients.get(id).html.push(compactPrintCard({...w,allocations:[allocation]},x.key));}
 }
 return [...recipients.values()].map(r=>'<section class="jj-print-recipient"><h2>'+E(r.name)+'</h2>'+r.html.join('')+'<h3>Totals for these P.O.s</h3>'+printPaymentSummary(r.total,r.paid)+'</section>').join('');
}
function builderPayoutPercent(amount,builderCost){const paid=Number(amount),cost=Number(builderCost);return Number.isFinite(paid)&&Number.isFinite(cost)&&cost>0?(paid/cost*100).toFixed(2)+'%':'—';}
// Payment totals include every recorded date and exclude voided records via paid().
function printPaymentSummary(amount,paidAmount,agreedAmount=0){const balance=amount-paidAmount;return `<div class="jj-payout-summary"><span>${agreedAmount?'Payout in this report':'Payout'}: <b>${M(amount)}</b>${agreedAmount?portionNote(amount,agreedAmount):''}</span><span data-already-paid>Already paid: <b>${M(paidAmount)}</b>${agreedAmount?portionNote(paidAmount,agreedAmount):''}</span><strong data-left-to-pay>${balance<0?'Credit / overpaid':'Left to pay'}: <b>${M(Math.abs(balance))}</b></strong></div>`;}
function printRowPayments(list){return printPaymentSummary(list.reduce((n,r)=>n+r.amount,0),list.reduce((n,r)=>n+(r.paidAmount??paid(r.workId,r.person)),0));}
function compactPrintCard(w,workId,hideCosts=false){
 const amount=w.allocations.reduce((sum,a)=>sum+a.amount,0),alreadyPaid=w.allocations.reduce((sum,a)=>sum+(w.payrollPortion?a.paidAmount:paid(workId,a.person)),0);
 const status=w.status==='Draft'?'Pending approval':w.completedDate?(alreadyPaid>=amount?(w.payrollPortion&&amount<w.allocations.reduce((n,a)=>n+a.agreedAmount,0)?'Portion paid in full':'Paid in full'):alreadyPaid>0?'Partially paid':'Awaiting payment'):'Approved · Awaiting completion';
 return `<article class="jj-compact-po"><div class="jj-compact-main"><div class="jj-compact-heading"><small>${E(w.job)}</small><h3>${E(w.line)}</h3><small>${w.completedDate?(w.payrollPortion?'Portion date ':'Completed ')+E(displayDate(w.completedDate)):'Work awaiting completion'}${w.partialComplete?' · Partially complete':''}</small><span class="jj-compact-status">${status}</span>${w.costCode?`<small>Cost code: ${E(w.costCode)}</small>`:''}</div><div class="jj-description">${E(w.description||'No description recorded.')}</div></div>${hideCosts?'':`<div class="jj-compact-cost" data-builder-cost>${w.fundingSource==='job-reserve'?E(recordedFundingLabel(w,workId)):`Builder cost: <b>${M(w.builderCost)}</b> · Payout: <b>${builderPayoutPercent(amount,w.builderCost)}</b> of builder cost`}</div>`}${w.allocations.map(a=>`<div class="jj-compact-payee"><div class="jj-compact-person">${E(a.person)}${hideCosts?'':`<span data-contractor-only> · ${w.kind==='Sub'?'Sub rate':'Crew share'} ${Number(a.pct).toFixed(2)}%</span>`}</div>${printPaymentSummary(a.amount,w.payrollPortion?a.paidAmount:paid(workId,a.person),w.payrollPortion?a.agreedAmount:0)}</div>`).join('')}</article>`;
}
function statement(list){return `<p>${period==='All time'?'All time':E(displayDate(start)+' – '+displayDate(end()))} · Payments toward these portions include all recorded dates. Voided payments are excluded.</p>${printOrder(list,r=>r.workId).map(statementCard).join('')}<h3>Totals for these P.O.s</h3>${printRowPayments(list)}`;}

function paymentWork(p,l){if(p.voided){const archived=Object.values(doc.workArchive||{}).filter(a=>a.sourceKey===l.workId).sort((a,b)=>b.archivedAt.localeCompare(a.archivedAt))[0];if(archived)return archived.work;}return doc.work[l.workId];}
function renderHistory(){const payments=Object.values(doc.payments),people=[...new Set(payments.map(p=>p.person))];page.innerHTML+=`<div class="toolbar">${select('person','Payee',[['','All payees'],...people],person)}${select('job','Job',[['','All jobs'],...state.projects.map(p=>[String(p.id),p.name])],job)}${select('historyStatus','Status',['All','Recorded','Voided'],historyStatus)}${select('historyMethod','Method',['All','Check','Bank transfer','Cash','Other'],historyMethod)}<label>From date<input type="date" lang="en-US" class="input" data-filter="historyFrom" value="${E(historyFrom)}" placeholder="MM/DD/YYYY"></label><label>To date<input type="date" lang="en-US" class="input" data-filter="historyTo" value="${E(historyTo)}" placeholder="MM/DD/YYYY"></label><label>Search P.O. or reference<input class="input" data-filter="query" value="${E(query)}"></label></div>`;if((historyFrom&&!validDate(historyFrom))||(historyTo&&!validDate(historyTo))||(historyFrom&&historyTo&&historyFrom>historyTo)){page.innerHTML+='<p>Enter a valid date range.</p>';return;}const filtered=payments.filter(p=>(!person||p.person===person)&&(!job||p.lines.some(l=>paymentWork(p,l)?.jobId===job))&&(historyStatus==='All'||(p.voided?'Voided':'Recorded')===historyStatus)&&(historyMethod==='All'||p.method===historyMethod)&&(!historyFrom||p.date>=historyFrom)&&(!historyTo||p.date<=historyTo)&&JSON.stringify(p).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));page.innerHTML+=`<table><tr><th>Date / Pay period</th><th>Payee</th><th>Method / Reference</th><th>Amount</th><th>Status</th><th></th></tr>${filtered.map(p=>`<tr><td>${E(displayDate(p.date))}<br>${E(payPeriodLabel(p.payday))}</td><td>${E(p.person)}</td><td>${E(p.method)}<br>${E(p.reference)}</td><td>${M(p.lines.reduce((s,l)=>s+l.amount,0))}</td><td>${p.voided?'Voided':'Recorded'}</td><td>${action('payment-detail',p.id,'View details')}${!p.voided?action('delete-payment',p.id,'Delete'):''}</td></tr>`).join('')}</table>`;}
function samePaymentRecord(a,b){return ['id','person','date','payday','method','reference','note','createdAt','recordedBy','voided'].every(k=>a[k]===b[k])&&Array.isArray(a.lines)&&a.lines.length===b.lines.length&&a.lines.every((line,i)=>['workId','person','amount'].every(k=>line[k]===b.lines[i][k]));}
function completedPayDate(d,id){return d.lifecycle?.[id]?.completedDate||d.work?.[id]?.completedDate||d.lifecycle?.[id]?.partialComplete?.date||'';}
function paymentPeriods(lines,completionDates,override=''){
 const groups=new Map();
 for(const line of lines){
  const completed=completionDates[line.workId];
  if(!override&&!validDate(completed))throw Error('A selected P.O. needs a completed date. Correct it or choose a pay period manually.');
  const payday=override||currentPayPeriod(completed);
  if(!validPayPeriod(payday))throw Error('Choose a highlighted Sunday on the bi-weekly schedule.');
  if(!groups.has(payday))groups.set(payday,[]);groups.get(payday).push(line);
 }
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([payday,lines])=>({payday,lines}));
}
function paymentFormLines(form){return [...form.querySelectorAll('[name=include]:checked')].map(box=>({workId:box.value,person:form.elements.person.value,amount:cents([...form.querySelectorAll('[data-amount]')].find(n=>n.dataset.amount===box.value).value)}));}
function updatePaymentPeriods(form){
 const override=form.elements.manualPeriod.checked,wrap=form.querySelector('[data-manual-period]');wrap.hidden=!override;
 const summary=form.querySelector('[data-auto-period-summary]');
 try{const groups=paymentPeriods(paymentFormLines(form),form._periodDates||form._completionDates,override?form.elements.payday.value:'');
  summary.innerHTML=groups.length?'<b>'+ (override?'Chosen pay period':'Pay periods from completed dates')+'</b>'+groups.map(g=>'<p>'+E(payPeriodLabel(g.payday))+' · '+g.lines.length+' P.O.(s) · <b>'+M(g.lines.reduce((sum,l)=>sum+l.amount,0))+'</b></p>').join('')+(groups.length>1?'<small>One save. Payment history will show one record per pay period with the same payment date and reference.</small>':''):'Select at least one P.O.';
 }catch(e){summary.textContent=e.message;}
}
function paymentForm(workId,name){const report=['inhouse','bills'].includes(mode)&&period!=='All time',list=(report?billsReportRows():payableRows()).filter(r=>r.person===name&&r.balance>0&&(Array.isArray(workId)?workId.includes(r.workId):r.workId===workId)),periodStart=validDate(list[0]?.w.completedDate)?currentPayPeriod(list[0].w.completedDate):currentPayPeriod(today());modal('Record payment · '+name,`<form data-form="payment"><p>Pay periods are filled in from the portion shown in Bills. Confirm the payment below. This records money already paid; it does not send money.</p><div data-auto-period-summary role="status" class="jj-ledger-save-notice"></div><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" name="manualPeriod" style="width:auto"> Change pay period for selected work</label><div data-manual-period hidden>${paymentDatePicker('payday','Use this pay period for selected work',periodStart,true)}</div>${paymentDatePicker('date','Payment date',today())}<label>Method<select class="input" name="method"><option>Check</option><option>Bank transfer</option><option>Cash</option><option>Other</option></select></label><label>Reference<input class="input" name="reference" maxlength="150"></label><label>Notes<textarea class="input" name="note" maxlength="2000"></textarea></label><div class="table-wrap"><table><tr><th>Include</th><th>Job / P.O.</th><th>Agreed / Paid / Remaining</th><th>Record now</th></tr>${list.map(r=>`<tr><td><input type="checkbox" name="include" value="${E(r.workId)}" ${(Array.isArray(workId)?workId.includes(r.workId):r.workId===workId)?'checked':''}></td><td>${E(r.w.line)}<br>${E(r.w.job)} · ${E(r.w.po)}<br><small>Completed ${E(displayDate(r.w.completedDate))}</small></td><td>${M(r.agreedAmount||r.amount)} agreed · ${M(r.amount)} in Bills<br>${M(r.amount-r.balance)} paid<br><b>${M(r.balance)} remaining</b></td><td><div class="jj-payment-inputs" data-payment-row data-total="${r.agreedAmount||r.amount}" data-balance="${r.balance}"><label>Amount ($)<input aria-label="Payment amount for ${E(r.w.po)}" type="number" step="0.01" min="0.01" max="${r.balance/100}" value="${r.balance/100}" data-amount="${E(r.workId)}"></label><label>% of agreed payout<input aria-label="Payment percentage for ${E(r.w.po)}" type="number" step="any" min="0.000001" max="100" value="${(r.balance/(r.agreedAmount||r.amount)*100).toFixed(4)}" data-payment-percent></label><small data-payment-remaining>Remaining after this payment: $0.00</small></div></td></tr>`).join('')}</table></div><input type="hidden" name="person" value="${E(name)}"><h3 id="jj-payment-total"></h3><button class="btn btn-gold">Save payment record</button></form>`);const form=dialog.querySelector('[data-form="payment"]');form._completionDates=Object.fromEntries(list.map(r=>[r.workId,completedPayDate(doc,r.workId)]));form._periodDates=Object.fromEntries(list.map(r=>[r.workId,r.w.completedDate||'']));form.addEventListener('change',()=>updatePaymentPeriods(form));form.addEventListener('click',e=>{if(e.target.closest('[data-date-pick]'))queueMicrotask(()=>updatePaymentPeriods(form));});updatePaymentTotal();}
function updatePaymentTotal(){const form=dialog.querySelector('[data-form="payment"]');if(!form)return;let total=0;for(const box of form.querySelectorAll('[name="include"]:checked')){const input=[...form.querySelectorAll('[data-amount]')].find(n=>n.dataset.amount===box.value);total+=cents(input?.value);}const label=document.getElementById('jj-payment-total');if(label)label.textContent='Total payment: '+M(total);updatePaymentPeriods(form);}
function setCrewPercent(input,pct){input.dataset.exactPct=String(pct);input.value=Number(pct).toFixed(2);}
function balanceStageCrew(form,index,pct,exact=false){
 const crew=readStageCrew(form);if(crew.length<2||!Number.isFinite(pct)||pct<0||pct>100)return;
 const scale=exact?1e10:100,full=100*scale,target=Math.round(pct*scale),remaining=full-target;
 const others=crew.map((c,i)=>i).filter(i=>i!==index),weight=others.reduce((sum,i)=>sum+Math.max(0,crew[i].pct||0),0);
 const shares=others.map(i=>remaining*(weight?Math.max(0,crew[i].pct||0)/weight:1/others.length)),units=shares.map(Math.floor);
 let rest=remaining-units.reduce((a,b)=>a+b,0);for(const j of shares.map((_,j)=>j).sort((a,b)=>(shares[b]-units[b])-(shares[a]-units[a])||a-b)){if(rest--<=0)break;units[j]++;}
 setCrewPercent(form.elements['crewPct'+index],target/scale);others.forEach((i,j)=>setCrewPercent(form.elements['crewPct'+i],units[j]/scale));
}
document.addEventListener('wheel',event=>{if(event.target instanceof HTMLInputElement&&event.target.type==='number'&&document.activeElement===event.target)event.preventDefault();},{capture:true,passive:false});
document.addEventListener('focusout',event=>{const t=event.target;if(t.matches?.('[data-form="stage-edit"] input[type="number"]')&&t.value!==''&&Number.isFinite(Number(t.value)))t.value=Number(t.value).toFixed(2);});
document.addEventListener('input',event=>{const t=event.target,form=t.closest('[data-form="stage-edit"]');if(!form)return;const x=entry(form.dataset.key);if(!x)return;
 if(t.name==='stagePercent'&&!t.readOnly){const n=Math.round(Number(t.value)*100)/100;if(t.value.split('.')[1]?.length>2)t.value=n.toFixed(2);if(n>0&&n<100)form.elements.stageBudget.value=(Math.round(x.plan.budgetCents*n/100)/100).toFixed(2);}
 if(t.name==='stageBudget'&&!t.readOnly){const n=cents(t.value);if(n>0&&n<x.plan.budgetCents)form.elements.stagePercent.value=(n/x.plan.budgetCents*100).toFixed(2);}
 const budget=cents(form.elements.stageBudget.value);if(!(budget>0))return;
 if(t.value!==''&&t.name?.startsWith('crewAmount')){const index=Number(t.name.slice(10)),n=cents(t.value);if(n>=0&&n<=budget){setCrewPercent(form.elements['crewPct'+index],n/budget*100);balanceStageCrew(form,index,n/budget*100,true);}}
 if(t.name?.startsWith('crewPct')){delete t.dataset.exactPct;if(t.value!==''){const pct=Math.round(Number(t.value)*100)/100;if(t.value.split('.')[1]?.length>2)t.value=pct.toFixed(2);balanceStageCrew(form,Number(t.name.slice(7)),pct);}}
 const allocations=stageAlloc({stage:{kind:'In-house',crew:readStageCrew(form),budgetCents:budget}});
 for(let i=0;i<form.querySelectorAll('[data-stage-crew-row]').length;i++){form.elements['crewAmount'+i].max=(budget/100).toFixed(2);if(t.name!=='crewAmount'+i)form.elements['crewAmount'+i].value=((allocations.find(a=>a.person===form.elements['crewName'+i].value)?.amount||0)/100).toFixed(2);}
 const summary=form.closest('[data-stage-key]')?.querySelector('[data-stage-budget-summary]');if(summary)summary.textContent=M(budget);
 refreshCrewTotal(form);
});
function syncPaymentInputs(input){const row=input.closest('[data-payment-row]');if(!row)return;const amount=row.querySelector('[data-amount]'),percent=row.querySelector('[data-payment-percent]'),total=Number(row.dataset.total),balance=Number(row.dataset.balance);if(input===percent){amount.value=input.value===''?'':(Math.round(total*Number(input.value)/100)/100).toFixed(2);}else{percent.value=input.value===''?'':(cents(input.value)/total*100).toFixed(4);}const n=cents(amount.value);amount.setCustomValidity(amount.value!==''&&(!Number.isSafeInteger(n)||n<=0||n>balance)?'Use an amount greater than zero and no more than the remaining balance.':'');row.querySelector('[data-payment-remaining]').textContent=amount.value===''?'Enter an amount.':n>balance?'Amount exceeds remaining balance.':(input.closest('[data-partial-complete]')?'Unfinished after this portion: ':'Remaining after this payment: ')+M(balance-n);updatePaymentTotal();}
document.addEventListener('input',e=>{if(e.target.hasAttribute('data-amount')||e.target.hasAttribute('data-payment-percent'))syncPaymentInputs(e.target);});
document.addEventListener('change',e=>{if(e.target.name==='include')updatePaymentTotal();});
function calendar(month=start.slice(0,7)){const y=+month.slice(0,4),m=+month.slice(5,7),offset=new Date(Date.UTC(y,m-1,1)).getUTCDay(),days=new Date(Date.UTC(y,m,0)).getUTCDate();document.getElementById('jj-calendar').innerHTML=`${action('calendar-month',ds(Date.UTC(y,m-2,1)/86400000).slice(0,7),'‹')} ${E(month)} ${action('calendar-month',ds(Date.UTC(y,m,1)/86400000).slice(0,7),'›')}<div class="jj-calendar">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<small>'+d+'</small>').join('')}${'<span></span>'.repeat(offset)}${Array.from({length:days},(_,i)=>{const s=month+'-'+String(i+1).padStart(2,'0');return `<button data-wp="date" data-value="${s}" ${((offset+i)%7||(period==='Bi-weekly'&&!validPayPeriod(s)))?'disabled':''}>${i+1}</button>`}).join('')}</div>`;}
function lockedNumbers(x){const w=doc?.work[x.key],c=cfg(x),list=w?.allocations||alloc(x);return `<table style="width:100%"><thead><tr><th>${(w?.kind==='Sub'||c.sub)?'Sub company':'Crew member'}</th><th>Split %</th><th>Base pay</th></tr></thead><tbody>${list.map(a=>`<tr><td>${E(a.person)}</td><td>${Number(a.pct).toFixed(2)}%</td><td>${M(a.amount)}</td></tr>`).join('')||'<tr><td colspan="3">Unassigned</td></tr>'}</tbody></table>`;}
function payoutInputs(x,c,locked){if(reservePO(x.po))return `<div class="alloc"><span>${E(fundingSummary(x))}</span><b>${M(payoutBudget(x))}</b>${locked?'':`<button type="button" class="btn" onclick='openReservePO(${JSON.stringify(x.po.id)})'>Edit P.O. details / payout</button>`}</div>`;const pct=Number(c.sub?c.subPct:c.housePct??60);return `<div class="jj-split-amounts"><label>Line payout budget ($)<input class="input" type="number" step="0.01" min="0" max="${x.po.builderCost}" value="${(Math.round(cents(x.po.builderCost)*pct/100)/100).toFixed(2)}" data-config="lineAmount" ${locked?'disabled':''}></label><label>Line payout budget (%)<input class="input" type="number" step="0.01" min="0" max="100" value="${pct.toFixed(2)}" data-config="linePct" ${locked?'disabled':''}></label></div>`}
function controls(x){const c=cfg(x),locked=x.po.status==='Approved'||!!doc?.work[x.key];return `<div class="jj-work-controls" data-key="${E(x.key)}"><label><input type="checkbox" data-config="sub" ${c.sub?'checked':''} ${locked||x.po.material?'disabled':''}> ${x.po.material?'Material P.O.':'Subs — this line only'}</label>${payoutInputs(x,c,locked)}${locked?'<div class="note">Locked · Undo Approval to edit this P.O.</div>'+lockedNumbers(x):c.sub?`<label>${x.po.material?'Assign to subcontractor':'Supplier / Sub company'}<select class="input" data-config="company"><option value="">${x.po.material?'Choose subcontractor':'Choose supplier or sub'}</option>${Object.entries(doc?.companies||{}).map(([id,s])=>`<option value="${E(id)}" ${id===c.company?'selected':''}>${E(s.name)}</option>`).join('')}</select></label>${action('company-new',x.key,'+ Add supplier / sub')}${c.company?action('company-edit',c.company,'Edit company name'):''}`:`<div class="jj-unsplit-crew">${c.splits.map((s,i)=>`<div class="jj-unsplit-employee"><label>Employee<select class="input" data-crew="${i}" data-field="name"><option value="">Select employee…</option>${[...new Set([...names,...c.splits.map(a=>a.name).filter(Boolean)])].map(n=>`<option ${s.name===n?'selected':''}>${E(n)}</option>`).join('')}</select></label><label>Split %<input class="input" type="number" min="0" max="100" step="0.01" value="${Number(s.pct).toFixed(2)}" data-crew="${i}" data-field="pct"></label><label>Amount ($)<input class="input" aria-label="Employee payout ($)" type="number" min="0" max="${(reservePO(x.po)?payoutBudget(x):Math.round(cents(x.po.builderCost)*Number(cfg(x).housePct??60)/100))/100}" step="0.01" value="${((reservePO(x.po)?(alloc(x).find(a=>a.person===s.name)?.amount||0):Math.round(Math.round(cents(x.po.builderCost)*Number(cfg(x).housePct??60)/100)*Number(s.pct)/100))/100).toFixed(2)}" data-crew="${i}" data-field="amount"></label></div>`).join('')}</div><p>${c.splits.length<4?action('crew-add',x.key,'+ Add crew member'):''} ${c.splits.length>1?action('crew-remove',x.key,'Remove last member'):''}</p>`}</div>`;}
function reserveRender(html,x){if(!reservePO(x.po))return html;const amount=x.plan?x.plan.budgetCents:payoutBudget(x);return html.replace(/<small>Builder Cost [^<]*<\/small>/g,'<small>Extra work · '+E(fundingSummary(x))+'</small>'+(x.po.costCode?'<small>Cost code: '+E(x.po.costCode)+'</small>':'')).replace(/<div class="alloc-grid">[\s\S]*?<div class="section-head"/,`<div class="alloc-grid"><div class="alloc"><span>Reserved payout</span><b>${M(amount)}</b></div><div class="alloc"><span>Job reserve remaining</span><b>${M(jobReserve(x.p))}</b></div></div><div class="section-head"`).replace(/<div class="jj-split-totals">[\s\S]*?<div class="section-head"/,`<div class="jj-split-totals"><div><small>${E(fundingSummary(x))}</small><b>${M(amount)}</b></div><div><small>Job reserve remaining</small><b>${M(jobReserve(x.p))}</b></div></div><div class="section-head"`).replace(/<b>[^<]*<\/b> (base|sub payout)/,`<b>${M(amount)}</b> reserve payout`);}
const originalRenderPO=renderPO;
renderPO=function(po,i){if(hasStagePlan(selectedProject(),po)){const p=selectedProject();return reserveRender(splitParentHTML(p,po),{p,po,plan:doc.stagePlans[key(p,po)]});}const x={p:selectedProject(),po,key:key(selectedProject(),po)};const config=cfg(x),displayPO={...po,splits:config.sub?[{name:doc?.companies[config.company]?.name||'',pct:100}]:config.splits};let html=originalRenderPO(displayPO,i);if(!config.sub){const pct=Number(config.housePct??60),amount=Math.round(cents(po.builderCost)*pct/100);html=html.replace(money(po.builderCost*.6)+'</b> base',M(amount)+'</b> base').replace(/<div class="alloc-grid">[\s\S]*?<div class="section-head"/,`<div class="alloc-grid"><div class="alloc"><span>Base Crew · ${pct.toFixed(2)}%</span><b>${M(amount)}</b></div><div class="alloc"><span>Touch-up · 5%</span><b>${M(Math.round(cents(po.builderCost)*.05))}</b></div><div class="alloc"><span>Reserve · ${(95-pct).toFixed(2)}%</span><b>${M(cents(po.builderCost)-amount-Math.round(cents(po.builderCost)*.05))}</b></div></div><div class="section-head"`);}const snapshot=doc?.work[x.key];const ownerNames=snapshot?snapshot.allocations.map(a=>a.person):config.sub?[doc?.companies?.[config.company]?.name||(config.company?'Connect Job Closeout to load company':'Unassigned')]:config.splits.filter(s=>s.name&&Number(s.pct)>0).map(s=>s.name);const ownerLabel=(snapshot?.kind==='Sub'||(!snapshot&&config.sub)?(po.material?'Supplier: ':'Sub: '):'Crew: ')+([...new Set(ownerNames)].join(' · ')||'Unassigned');html=html.replace('</h4>','</h4><div class="jj-po-owner">'+E(ownerLabel)+'</div>');if(po.status==='Approved')html=html.replace('class="card po ', 'class="card po jj-po-approved ');if((snapshot?.kind|| (config.sub?'Sub':'In-house'))==='Sub')html=html.replace('class="card po ', 'class="card po jj-po-sub ');if(config.sub){html=html.replace(/<div class="alloc-grid">[\s\S]*?<div class="section-head"/,`<div class="alloc-grid"><div class="alloc"><span>Sub · ${Number(config.subPct).toFixed(2)}% of builder cost</span><b>${M(alloc(x)[0].amount)}</b></div></div><div class="section-head"`).replace(money(po.builderCost*.6)+'</b> base',M(alloc(x)[0].amount)+'</b> sub payout');}const completed=doc?.work[x.key];if(completed){html=html.replace(/<div class="split-grid"[\s\S]*?<div class="approval-trail">/, '<div class="approval-trail">');}else if(doc||po.status==='Approved'){html=html.replace(/<div class="split-grid"[\s\S]*?<div class="approval-trail">/,'<div class="approval-trail">');}const splitReason=po.status!=='Draft'?'Undo Approval before splitting this P.O.':doc&&ledgerHistoryFor(doc,x.key)?'This P.O. has work or payment history and cannot be split.':'';const splitButton='<div class="jj-stage-crew-actions">'+(splitReason?'<button class="btn" disabled>Split line</button><small>'+E(splitReason)+'</small>':action('stage-split',x.key,'Split line'))+'</div>';return payoutHeaderHTML(reserveRender(html.replace('<div class="approval-trail">',((doc||po.status==='Approved')?controls(x):'<p>'+action('connect','','Connect Job Closeout')+'</p>')+'<div class="approval-trail">').replace('<div class="po-actions">','<div class="po-actions">'+splitButton),x),po,payoutBudget(x));};
const originalBuildNav=buildNav;buildNav=function(){originalBuildNav();topNav.insertAdjacentHTML('beforeend',`<button data-wp="open" data-value="work"><span class="nav-icon">$</span><span>Job Closeout</span></button>`);};
const originalRenderAll=renderAll;renderAll=function(){originalRenderAll();if(doc&&page.classList.contains('active')&&!dialog.open&&!checkingView&&!viewReadFailed)render();};
const originalRenderHub=renderPayByLine;renderPayByLine=function(){originalRenderHub();if(document.getElementById('paybyline')?.classList.contains('active')&&poHubView==='splits')ensurePOPayouts();refreshPOToggleLabels();refreshPOPayoutSummary();const nav=document.querySelector('#paybyline .po-hub-nav');if(nav&&poHubView==='splits'){nav.outerHTML=workflowPath('pos')+'<div class="toolbar"><button type="button" class="btn btn-light" data-po-toggle onclick="toggleAllPOCards()">Expand P.O.s</button><button type="button" class="btn btn-light" data-parent-toggle onclick="toggleAllPOParentGroups()">Collapse Parent Groups</button></div>';refreshPOToggleLabels();}};
function lockedSelected(){return selectedPOs().some(po=>hasStagePlan(selectedProject(),po)||doc?.work[key(selectedProject(),po)]);}
for(const name of ['updateSplit','confirmDeletePO']){const orig=window[name];window[name]=function(i,...args){if(!doc)return alert('Connect Job Closeout before editing P.O.s.');if(hasStagePlan(selectedProject(),selectedProject().pos[i])||doc?.work[key(selectedProject(),selectedProject().pos[i])]||(name==='updateSplit'&&selectedProject().pos[i]?.status==='Approved')){alert('This P.O. has completed work recorded. Its original split and payment history are protected.');return;}return orig(i,...args);};}
undoPOApproval=async function(i){const p=selectedProject(),po=p.pos[i];if(po)return undoWorkApproval(key(p,po));};
async function undoWorkApproval(k){if(busy)return false;if(!canApprovePO())return alert('Approval permission required.');if(!doc){try{await load();}catch(e){return err(e);}}const x=entry(k);if(!x||x.po.status!=='Approved')return false;const {p,po}=x;const stamp=new Date().toISOString(),reason='Approval undone for '+po.id;
 const ok=await change(d=>{
  if(x.stage){const stage=stageRecord(d,x);stage.status='Draft';stage.approvedBy='';delete stage.approvedDate;}
  for(const payment of Object.values(d.payments)){if(payment.voided||!payment.lines.some(l=>l.workId===k))continue;const remaining=payment.lines.filter(l=>l.workId!==k);payment.voided=true;payment.voidReason=reason;payment.voidedAt=stamp;payment.voidedBy=state.currentUser;
   if(remaining.length){const replacement=clone(payment),id=crypto.randomUUID();delete replacement.voidReason;delete replacement.voidedAt;delete replacement.voidedBy;Object.assign(replacement,{id,voided:false,lines:remaining,createdAt:stamp,replacesPaymentId:payment.id,note:(payment.note||'')+' · Remaining allocations retained after '+reason});d.payments[id]=replacement;}
  }
  if(d.work[k]){d.workArchive=d.workArchive||{};d.workArchive[crypto.randomUUID()]={sourceKey:k,work:clone(d.work[k]),lifecycle:clone(d.lifecycle?.[k]||{}),archivedAt:stamp,archivedBy:state.currentUser,reason};delete d.work[k];if(d.lifecycle)delete d.lifecycle[k];}
 });if(!ok)return;if(x.stage){subSelected.delete(k);renderAll();toast('Split-line approval removed; payment history retained.');return true;}const current=entry(k);if(!current){renderAll();return true;}current.po.status='Draft';current.po.approvedBy='';current.po.preApprovedBy='';delete current.po.approvedDate;subSelected.delete(k);saveState(false);renderAll();toast('Approval removed from Job Closeout and summaries. Payment history retained.');return true;}
let bulkUnapproveRunning=false;
window.bulkUnapprove=async function(){
 if(bulkUnapproveRunning||busy)return;
 bulkUnapproveRunning=true;
 try{
  if(!canApprovePO()){alert('Approval permission required.');return;}
  if(!await flushEdits())return;
  await waitForLedger();
  if(!doc){alert('Connect Job Closeout first.');return;}
  const p=selectedProject();if(!p)return;
  const selected=new Set(selectedPOs().map(po=>key(p,po)));
  const targets=entries().filter(x=>String(x.p.id)===String(p.id)&&selected.has(x.parentKey||x.key)&&x.po.status==='Approved');
  if(!targets.length){toast('Select approved P.O.s to unapprove.');return;}
  const keys=new Set(targets.map(x=>x.key));
  const hasRecords=targets.some(x=>doc.work[x.key])||Object.values(doc.payments||{}).some(pay=>!pay.voided&&pay.lines.some(line=>keys.has(line.workId)));
  const detail=hasRecords?' Completed work for these lines will be removed from Bills, and their recorded payments will be voided with history retained. Other payment lines will be kept.':'';
  if(!confirm('Unapprove '+targets.length+' selected approved line'+(targets.length===1?'':'s')+' and return to Draft?'+detail))return;
  let count=0;
  for(const x of targets){if(!await undoWorkApproval(x.key))break;count++;}
  renderPayByLine();
  toast(count===targets.length?count+' line'+(count===1?'':'s')+' unapproved.':count+' of '+targets.length+' lines unapproved. Stopped; check the save message before trying again.');
 }catch(e){err(e);}finally{bulkUnapproveRunning=false;}
};

const originalPOPrint=poPrintHTML;poPrintHTML=function(p,po,i,breakPage=false){
 if(!doc)return originalPOPrint(p,po,i,breakPage);
 const k=key(p,po),list=entries().filter(x=>x.key===k||x.parentKey===k);
 return '<section class="print-section">'+printEntriesHTML(list)+'</section>';
};
const originalPacketPrint=typeof printFullProjectPacket==='function'?printFullProjectPacket:null;
if(originalPacketPrint)printFullProjectPacket=function(){
 if(!doc)return alert('Connect Job Closeout before printing payout details.');
 ensurePreconData();const p=selectedProject();syncLinkedPreconItems(p);syncPreconProgress(p);
 const list=entries().filter(x=>String(x.p.id)===String(p.id));
 launchPrint(printProjectHeader(p,'Preconstruction + P.O. Split Packet')+PRECON_SECTIONS.map((_,i)=>preconSectionPrintHTML(p,i,i>0)).join('')+'<section class="print-section print-page-break">'+printEntriesHTML(list)+'</section><div class="print-footer">J&J Home Renovations · '+E(p.jobNo)+'</div>');
};
const oldBulk=applyBulkSplit;applyBulkSplit=function(n){if(selectedPOs().some(reservePO))return alert('Edit the crew on each reserve-funded P.O. individually.');if(!doc)return alert('Connect Job Closeout before editing P.O.s.');if(lockedSelected()||selectedPOs().some(po=>po.status==='Approved'))return alert('Undo approval before changing these P.O. splits.');if(doc&&selectedPOs().some(po=>doc.configs[key(selectedProject(),po)]))return alert('Edit these crew splits on their individual P.O.s.');return oldBulk(n);};
const oldDelete=confirmBulkDelete;confirmBulkDelete=function(){if(!doc)return alert('Connect Job Closeout before deleting P.O.s.');if(lockedSelected())return alert('Completed P.O.s cannot be deleted.');return oldDelete();};
function validAlloc(x){if(!doc)return false;if(reservePO(x.po)&&(!getPOBaseTitle(x.po).trim()||!description(x).trim()||!x.po.parentGroup?.trim()||!Number.isSafeInteger(payoutBudget(x))||payoutBudget(x)<=0||(!cfg(x).sub&&Math.abs((cfg(x).splits||[]).reduce((n,c)=>n+Number(c.pct),0)-100)>.000001)))return false;if(x.stage&&(!x.stage.title?.trim()||!x.stage.description?.trim()||!Number.isSafeInteger(x.stage.budgetCents)||x.stage.budgetCents<=0))return false;const c=cfg(x),a=alloc(x),total=c.sub?Number(c.subPct):Math.round((c.splits||[]).reduce((s,v)=>s+Number(v.pct||0),0)*1e8)/1e8;return Number.isFinite(total)&&total>0&&total<=100&&a.length>0&&a.every(v=>Number.isSafeInteger(v.amount)&&v.amount>0)&&(c.sub?!!doc.companies[c.company]:c.splits.every(v=>!Number(v.pct)||!!v.name))&&new Set(a.map(v=>v.person)).size===a.length;}
const oldStatus=setPOStatus,poApprovalFlights=new Map();
setPOStatus=function(i,status){
 const p=selectedProject(),po=p?.pos[i];if(!po)return Promise.resolve(false);const k=key(p,po),flightKey=k+':'+status;
 if(poApprovalFlights.has(flightKey))return poApprovalFlights.get(flightKey);
 const task=(async()=>{
  if(!await flushEdits())return false;await waitForLedger();
  if(!doc)return alert('Connect Job Closeout before approving P.O.s.');
  const x=entry(k);if(!x||x.po!==po)return false;
  if(hasStagePlan(p,po))return alert('Approve the individual split lines.');
  if(status==='Approved'&&!validAlloc(x))return alert('Choose the payee(s) and a valid percentage before approval.');
  if(status==='Approved'){
   if(!canApprovePO())return alert('You do not have approval permission.');
   po.status='Approved';po.approvedBy=state.currentUser;po.approvedDate=today();saveState(false);renderAll();return true;
  }
  return oldStatus(i,status);
 })().catch(e=>{err(e);return false}).finally(()=>poApprovalFlights.delete(flightKey));
 poApprovalFlights.set(flightKey,task);return task;
};
bulkApprove=async function(){if(!await flushEdits())return;await waitForLedger();if(!doc)return alert('Connect Job Closeout first.');if(!canApprovePO())return alert('Approval permission required.');let n=0;for(const po of selectedPOs()){const x={p:selectedProject(),po,key:key(selectedProject(),po)};if(!hasStagePlan(x.p,po)&&!doc.work[x.key]&&validAlloc(x)){po.status='Approved';po.approvedBy=state.currentUser;po.approvedDate=today();n++;}}saveState(false);renderAll();toast(n+' P.O.s approved');};
printSinglePO=function(i){const p=selectedProject(),po=p.pos[i];if(!po)return;if(!doc)return alert('Connect Job Closeout before printing payout details.');const k=key(p,po);printContent('J&J Home Renovations',printEntriesHTML(entries().filter(x=>x.key===k||x.parentKey===k)));};
printAllPOs=function(){if(!doc)return alert('Connect Job Closeout before printing payout details.');const p=selectedProject();printContent('J&J · '+p.name+' · P.O.s',printEntriesHTML(entries().filter(x=>String(x.p.id)===String(p.id))));};
document.addEventListener('input',event=>{const t=event.target,container=t.closest('.jj-work-controls');if(!container||t.type!=='number'||t.value==='')return;const x=entry(container.dataset.key);if(!x||x.stage||x.po.status==='Approved'||doc?.work[x.key])return;let peer,base,amount=false;if(t.dataset.config==='subAmount'||t.dataset.config==='subPct'){base=cents(x.po.builderCost);amount=t.dataset.config==='subAmount';peer=container.querySelector('[data-config="'+(amount?'subPct':'subAmount')+'"]');}else if(t.hasAttribute('data-crew')&&['amount','pct'].includes(t.dataset.field)){base=(reservePO(x.po)?payoutBudget(x):Math.round(cents(x.po.builderCost)*Number(cfg(x).housePct??60)/100));amount=t.dataset.field==='amount';peer=container.querySelector('[data-crew="'+t.dataset.crew+'"][data-field="'+(amount?'pct':'amount')+'"]');}if(!peer)return;const value=Number(t.value);if(!Number.isFinite(value)||value<0||value>(amount?base/100:100))return;peer.value=(amount?(base?cents(value)/base*100:0):Math.round(base*Math.round(value*100)/10000)/100).toFixed(2);});
document.addEventListener('change',async event=>{const t=event.target;if(t.name==='stageSub'){const f=t.closest('[data-form="stage-edit"]');if(f){const x=entry(f.dataset.key);if(x){f.dataset.typeReset=reservePO(x.po)?'false':'true';const amount=reservePO(x.po)?x.stage.budgetCents:Math.round(cents(x.po.builderCost)*(t.checked?75:60)/100),total=x.plan.budgetCents-x.stage.budgetCents+amount;f.elements.stageBudget.value=(amount/100).toFixed(2);f.elements.stageBudget.max=(total-1)/100;f.elements.stagePercent.value=(amount/total*100).toFixed(2);refreshCrewTotal(f);}f.querySelector('[data-stage-sub-fields]').hidden=!t.checked;f.querySelector('[data-stage-employee-fields]').hidden=t.checked;f.elements.stageCompany.required=t.checked;rememberStageForm(f);}return;}if(t.hasAttribute('data-sub-select')){t.checked?subSelected.add(t.value):subSelected.delete(t.value);render();return;}if(t.dataset.filter){const v=t.value;switch(t.dataset.filter){case 'kind':kind=v;closeoutSub='';person='';if(['inhouse','subs','bills'].includes(mode))mode=v==='Sub'?'subs':v==='In-house'?'inhouse':'bills';break;case 'job':job=v;closeoutSub='';break;case 'closeoutSub':closeoutSub=v;break;case 'person':person=v;break;case 'period':period=v;start=period==='Monthly'?start.slice(0,7)+'-01':period==='Yearly'?start.slice(0,4)+'-01-01':period==='Bi-weekly'?currentPayPeriod(start):ds(day(start)-new Date(start+'T00:00:00Z').getUTCDay());break;case 'year':start=v+'-01-01';break;case 'historyStatus':historyStatus=v;break;case 'historyMethod':historyMethod=v;break;case 'historyFrom':historyFrom=v;break;case 'historyTo':historyTo=v;break;case 'query':query=v;}render();return;}const container=t.closest('.jj-work-controls[data-key]');if(!container||(!t.dataset.config&&!t.hasAttribute('data-crew')))return;
 const x=entry(container.dataset.key);if(!x||x.stage||doc?.work[x.key])return;
 if(x.po.status==='Approved')return err(Error('Undo approval before changing this split.'));
 t.setCustomValidity('');delete t.dataset.poInvalid;const c=cfg(x),patch={fields:{},crew:{}},n=Number(t.value),base=cents(x.po.builderCost);
 if(t.dataset.config){const field=t.dataset.config;
  if(['lineAmount','linePct','subAmount','subPct'].includes(field)){
   const amount=['lineAmount','subAmount'].includes(field),pct=amount?(base?cents(t.value)/base*100:0):n;
   if(t.value===''||!Number.isFinite(n)||!Number.isFinite(pct)||pct<0||pct>100)return invalidPOControl(t,'Use a payout from 0% to 100% of builder cost.');
   patch.fields[field==='subAmount'||field==='subPct'?'subPct':c.sub?'subPct':'housePct']=pct;
  }else if(field==='sub'){
   // Changing the team does not silently change the dollar payout.
   const pct=Number(c.sub?c.subPct:c.housePct??60);patch.fields={sub:t.checked,[t.checked?'subPct':'housePct']:pct};
  }else if(field==='company')patch.fields.company=t.value;
  else return;
 }else{
  const index=Number(t.dataset.crew),field=t.dataset.field;if(!c.splits[index]||!['pct','amount'].includes(field))return;
  const budget=reservePO(x.po)?payoutBudget(x):Math.round(base*Number(c.housePct??60)/100),pct=field==='amount'?(budget?cents(t.value)/budget*100:0):n;
  if(t.value===''||!Number.isFinite(n)||!Number.isFinite(pct)||pct<0||pct>100)return invalidPOControl(t,'Enter an amount within the in-house payout, or a percentage from 0 to 100.');
  patch.crew[index]={pct};
 }
 queuePOConfigEdit(x.key,patch);
 if(t.dataset.config==='sub')renderPayByLine();
});
document.addEventListener('keydown',e=>{if(e.target.matches('[data-wp="stage-quick"]')&&e.key==='Enter'){e.preventDefault();e.target.click();return;}if(e.target.matches('[data-wp="stage-toggle"]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click();}});
document.addEventListener('click',async event=>{const b=event.target.closest('[data-wp]');if(!b)return;let a=b.dataset.wp;const v=b.dataset.value;if(crewNameDrafts.size&&!await flushCrewNames())return;if(a==='print-subs')a='print-subs-detail';else if(a==='print-sub')a='print-sub-detail';try{
 if(!['stage-crew-add','stage-crew-remove','stage-cancel','stage-retry','stage-approve'].includes(a)&&document.querySelector('[data-form="stage-edit"][data-saved="false"]')){if(!await flushEdits())return;}

 if(a==='back-po-splits'){const p=(state.projects||[]).find(p=>String(p.id)===String(summaryReturnProjectId))||selectedProject();if(p)openProjectPOHub(p.id,'splits');else go('paybyline');return;}if(a==='export'){await load();const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),revision,document:doc},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='JJ-Work-Pay-'+today()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}if(a==='close'){if(busy){toast('Saving — please keep this window open.');return;}return dialog.close();}if(a==='print'){if(['work','inhouse','subs','bills'].includes(mode)&&page.classList.contains('active'))chooseCloseoutPrint();else{prepareWorkPayPrint();printPreparedWorkPay();}return;}if(a==='open')return open(v);if(a==='mode'){mode=v;person='';closeoutSub='';kind='Everyone';render();return;}if(a==='connect'){await load();renderPayByLine();return;}if(a==='refresh'){await open(mode,true);if(!viewReadFailed&&!checkingView)renderPayByLine();return;}
 if(a==='stage-crew-add'||a==='stage-crew-remove'){let form=b.closest('[data-form="stage-edit"]');if(!form){stageEditor(v);form=[...document.querySelectorAll('[data-form="stage-edit"]')].find(f=>f.dataset.key===v);if(!form)return;}const crew=readStageCrew(form),n=crew.length+(a==='stage-crew-add'?1:-1);if(n<1||n>4)return;const part=Math.floor(10000/n),next=Array.from({length:n},(_,i)=>({name:crew[i]?.name||names.find(name=>!crew.some(c=>c.name===name))||names[0],pct:(part+(i===n-1?10000-part*n:0))/100}));form.querySelector('[data-stage-crew]').innerHTML=stageCrewHTML(next,cents(form.elements.stageBudget.value));refreshCrewTotal(form);scheduleStageAutosave(form);return;}
 if(a==='stage-toggle'){for(const f of document.querySelectorAll('[data-form="stage-edit"]'))rememberStageForm(f);collapsedSplitPOs.has(v)?collapsedSplitPOs.delete(v):collapsedSplitPOs.add(v);renderPayByLine();return;}
 if(a==='stage-split'){await createSplitLine(v);return;}if(a==='stage-unsplit'){await undoSplitLine(v);return;}
 if(a==='stage-cancel'){await closeStageEditor(v);return;}
 if(a==='stage-retry'){const form=[...document.querySelectorAll('[data-form="stage-edit"]')].find(f=>f.dataset.key===v);if(form)await saveStageNow(form);return;}
 if(a==='stage-quick'){const field=b.dataset.field,checked=b.type==='checkbox'?b.checked:null;stageEditor(v);const f=[...document.querySelectorAll('[data-form="stage-edit"]')].find(f=>f.dataset.key===v),input=f?.elements[field];if(input){if(checked!==null){input.checked=checked;input.dispatchEvent(new Event('change',{bubbles:true}));}input.focus({preventScroll:true});input.scrollIntoView({block:'nearest'});if(input.tagName==='SELECT'){try{input.showPicker?.();}catch(e){}}}return;}
 if(a==='stage-edit'){stageEditor(v);return;}
 if(a==='stage-approve'){if(stageDrafts.has(v)&&editingStageKey!==v){stageEditor(v);return;}if(editingStageKey===v){const f=[...document.querySelectorAll('[data-form=stage-edit]')].find(f=>f.dataset.key===v);if(f)await approveStageForm(f);return;}const x=entry(v);if(!x?.stage)return;if(!canApprovePO())return err(Error('Approval permission required.'));if(!validAlloc(x))return err(Error('Enter a title, work description, payees and valid payout before approval.'));await change(d=>{const s=stageRecord(d,x);if(s.status!=='Draft')throw Error('Already approved.');s.status='Approved';s.approvedBy=state.currentUser;s.approvedDate=today();});return;}
 if(a==='po-detail'){const x=entry(v);if(x)modal('P.O. details',detail(x,['subs','inhouse','bills'].includes(mode)?billWork(v):effectiveWork(v))+billReturnAction(v));return;}if(a==='work-detail'){if(doc.work[v]){const selected=['inhouse','bills'].includes(mode)?billsReportRows().filter(r=>r.workId===v&&(!b.dataset.reportPerson||r.person===b.dataset.reportPerson)):[];modal('P.O. details',selected.length?employeeStatements(selected)+billReturnAction(v):detail(null,billWork(v))+billReturnAction(v));}return;}
 if(a==='calendar'||a==='calendar-month')return calendar(v||undefined);if(a==='date'){if(!validDate(v)||new Date(v+'T00:00:00Z').getUTCDay()!==0||(period==='Bi-weekly'&&!validPayPeriod(v)))return;start=v;render();return;}if(a==='month'){start=ds(Date.UTC(+start.slice(0,4),+start.slice(5,7)-1+Number(v),1)/86400000);render();return;}
 if(a==='view-all-employees'){person='';mode='inhouse';render();return;}if(a==='print-employee'){const list=billsReportRows().filter(r=>(!person||r.person===person)&&r.w.kind==='In-house'&&matches(r.w));printContent('J&J · '+(person||'All employees')+' · Work & Payouts',employeeStatements(list));return;}
 if(['print-subs-detail','print-sub-detail','print-subs-payout','print-sub-payout'].includes(a)){
  const payoutOnly=a.endsWith('-payout'),allSubs=a==='print-subs-detail'||a==='print-subs-payout';
  const scopes=approvedEntries().filter(x=>cfg(x).sub&&hasBill(x.key)&&(!job||String(x.p.id)===job)&&(allSubs||String(cfg(x).company??'')===v));
  if(!scopes.length)return err(Error('No subcontractor lines match the selected job.'));
  const totals=(lines,prefix='')=>(payoutOnly?'':`<h3 data-builder-cost>${prefix}Builder cost total: ${M(lines.reduce((s,x)=>s+cents(x.po.builderCost),0))}</h3>`)+`<h3>${prefix}Payout totals</h3>`+printRowPayments(rows().filter(r=>lines.some(x=>x.key===r.workId)));
  let html='';
  for(const company of new Set(scopes.map(x=>cfg(x).company))){
   html+=`<section class="jj-print-recipient"><h2>${E(doc.companies[company]?.name||'Unassigned supplier / sub')}</h2>`;
   const items=scopes.filter(x=>cfg(x).company===company);
   const jobs=new Set(items.map(x=>String(x.p.id)));
   for(const jobId of new Set(printOrder(items).map(x=>String(x.p.id)))){
    const section={label:'P.O.s',lines:printOrder(items.filter(x=>String(x.p.id)===jobId))};
    const lines=section.lines;
    html+=`<h3>${E(lines[0].p.name)} · ${section.label}</h3>`+lines.map(x=>compactPrintCard(billWork(x.key)||effectiveWork(x.key)||payoutSnapshot(x),x.key,payoutOnly)).join('')+totals(lines,section.label+' · ');
   }
   if(jobs.size>1){for(const material of [false,true]){const category=items.filter(x=>!!x.po.material===material);if(category.length)html+=totals(category,'All jobs · '+(material?'Materials':'Labor')+' · ');}}
   html+='</section>';
  }
  printContent('J&J Home Renovations',html);return;
 }

 if(a==='crew-add'||a==='crew-remove'){await adjustCrewRows(v,a==='crew-add'?1:-1);return;}
 if(a==='company-new'||a==='company-edit'){const name=prompt('Supplier / Sub company name',a==='company-edit'?doc.companies[v]?.name||'':'');if(!name?.trim())return;const id=a==='company-edit'?v:crypto.randomUUID();const x=entry(v);const saved=await change(d=>{d.companies[id]={name:name.trim()};if(a==='company-new'&&x&&!x.stage&&!d.work[v])d.configs[v]={...clone(cfg(x)),company:id};});if(saved&&a==='company-new'&&x?.stage&&editingStageKey===v){const draft=stageDrafts.get(v)||clone(x.stage);draft.company=id;stageDrafts.set(v,draft);renderPayByLine();}return;}
 if(a==='unapprove-edit'){const x=entry(v);if(x&&await undoWorkApproval(v)){if(x.stage){stageEditor(v);return;}openProjectPOHub(x.p.id,'splits');openPOIds.add(x.po.id);renderPayByLine();}return;}
 if(a==='incomplete'){await returnBillToCloseout(v);return;}
 if(a==='pay-subs'){const selected=rows().filter(r=>r.w.kind==='Sub'&&r.balance>0&&subSelected.has(r.workId));if(!selected.length)return err(Error('Select completed P.O.s with an outstanding balance.'));if(new Set(selected.map(r=>r.companyId||r.person)).size!==1)return err(Error('Choose P.O.s for one sub company per payment.'));paymentForm(selected.map(r=>r.workId),selected[0].person);return;}
 if(a.startsWith('bulk-')){await bulkAction(a);return;}
 if(a==='scope-print'){const x=entry(v);if(x)modal('J&J Home Renovations',compactPrintCard(effectiveWork(x.key)||payoutSnapshot(x),x.key)+action('print','','Print scope'));return;}
 if(a==='complete'){const x=entry(v);if(!x||x.po.status!=='Approved')return;if(!validAlloc(x))return err(Error('This P.O. needs named payees and valid percentages.'));modal('Mark work complete',`<form data-form="complete" data-key="${E(v)}">${detail(x,effectiveWork(x.key))}<fieldset style="margin:18px 0;padding:14px;border:1px solid var(--line);border-radius:10px"><legend>Completed date</legend><p>Choose the date this work was finished. It will appear on summaries and printed breakdowns.</p><label>Completed date<input class="input" type="date" name="completedDate" value="${today()}" required></label></fieldset><button class="btn btn-gold">Confirm work complete</button></form>`);return;}
 if(a==='partial-complete'){partialCompletionForm(v);return;}
 if(a==='view-bill'){const w=effectiveWork(v);if(!w)return;mode=w.kind==='Sub'?'subs':'inhouse';kind=w.kind;job=String(w.jobId);person='';period='All time';render();return;}
 if(a==='pay'){const [id,n]=JSON.parse(v);paymentForm(id,n);return;}
 if(a==='payment-detail'){const p=doc.payments[v];modal('Payment record',`<p>${E(p.person)} · ${E(displayDate(p.date))} · Pay period ${E(payPeriodLabel(p.payday))} · ${E(p.method)}</p><p>Reference: ${E(p.reference||'—')}</p><p>${E(p.note)}</p>${p.lines.map(l=>`<p>${E(paymentWork(p,l)?.line)} · ${E(paymentWork(p,l)?.job)} · ${E(paymentWork(p,l)?.po)}: ${M(l.amount)}</p>`).join('')}${p.voided?'<p>Voided: '+E(p.voidReason)+'</p>':action('delete-payment',v,'Delete payment record')}`);return;}
 if(a==='delete-payment'){const p=doc.payments[v];if(!p||p.voided)return;modal('Delete payment record?',`<p>Remove ${M(p.lines.reduce((s,l)=>s+l.amount,0))} recorded for ${E(p.person)} on ${displayDate(p.date)}? This restores the unpaid balance. It does not reverse a bank payment. A voided copy remains under the Voided history filter.</p><label>Reason<input class="input" id="jj-delete-payment-reason" maxlength="500" placeholder="Why is this record being removed?"></label>${action('confirm-delete-payment',v,'Delete payment record')}`);return;}
 if(a==='confirm-delete-payment'){const reason=dialog.querySelector('#jj-delete-payment-reason')?.value||'';if(!reason.trim())return err(Error('Enter a reason for deleting this payment record.'));if(await change(d=>deletePaymentRecord(d,v,reason))){dialog.close();historyStatus='Recorded';render();}return;}
 if(a==='void'){const reason=prompt('Reason for voiding this record (does not reverse a bank payment):');if(!reason?.trim())return;if(await change(d=>{const p=d.payments[v];if(!p||p.voided)throw Error('Record already changed.');p.voided=true;p.voidReason=reason.trim();p.voidedAt=new Date().toISOString();p.voidedBy=state.currentUser;}))dialog.close();return;}
 }catch(e){err(e);}});
document.addEventListener('submit',async event=>{const form=event.target;if(!form.dataset.form)return;event.preventDefault();if(form.dataset.form==='stage-edit'){if(event.submitter?.name==='approveAfterSave')await approveStageForm(form);else await saveStageNow(form);return;}const date=form.dataset.form==='complete'?form.elements.completedDate.value:form.elements.date.value;if(!validDate(date))return err(Error('Choose a valid date (MM/DD/YYYY).'));if(form.dataset.form==='complete'){const x=entry(form.dataset.key);if(!x||x.po.status!=='Approved'||!validAlloc(x))return err(Error('P.O. approval or payees changed. Refresh before continuing.'));if(await change(d=>{if(d.work[x.key]){if(!incomplete(x.key))throw Error('Work is already complete.');d.lifecycle||={};const prior=d.lifecycle[x.key]||{history:[]};d.lifecycle[x.key]={...prior,incomplete:false,completedDate:date,history:[...(prior.history||[]),{action:'complete',completedDate:date,at:new Date().toISOString(),by:state.currentUser}]};return;}d.work[x.key]={...(x.stage?{stageId:x.stage.id,parentKey:x.parentKey}:{}),fundingSource:x.po.fundingSource||'estimate',...fundingSnapshot(x),costCategory:x.po.parentGroup||'',costCode:x.po.costCode||'',jobId:String(x.p.id),job:x.p.name,po:String(x.po.id),line:getPOBaseTitle(x.po),description:description(x),builderCost:cents(x.po.builderCost),kind:cfg(x).sub?'Sub':'In-house',completedDate:date,status:'Approved',allocations:alloc(x),recordedAt:new Date().toISOString(),recordedBy:state.currentUser};}))dialog.close();return;}
 if(form.dataset.form==='payment'){
  const name=form.elements.person.value,lines=paymentFormLines(form);
  if(!lines.length)return err(Error('Select at least one P.O.'));
  let groups;try{groups=paymentPeriods(lines,form._periodDates||form._completionDates,form.elements.manualPeriod.checked?form.elements.payday.value:'');}catch(e){return err(e);}
  const values={person:name,date,method:form.elements.method.value,reference:form.elements.reference.value.trim(),note:form.elements.note.value.trim()};
  const signature=JSON.stringify({groups,values});
  if(form._paymentAttempt?.signature!==signature)form._paymentAttempt={signature,records:groups.map(g=>({...values,...g,id:crypto.randomUUID(),createdAt:new Date().toISOString(),recordedBy:state.currentUser,voided:false}))};
  const records=form._paymentAttempt.records,automatic=!form.elements.manualPeriod.checked;
  if(await change(d=>{
   for(const record of records){
    // Retry a confirmed identical record without adding it a second time.
    if(d.payments[record.id]){if(!samePaymentRecord(d.payments[record.id],record))throw Error('Payment changed. Refresh before continuing.');continue;}
    for(const line of record.lines)if(automatic&&completedPayDate(d,line.workId)!==form._completionDates[line.workId])throw Error('A completed date changed. Reopen the payment window to update its pay period.');
    applyPaymentRecord(d,record);
   }
  })){dialog.close();render();}
 }

});
let workPayPrintRoot=null,workPayPrintWasOpen=false,showPrintBalance=true;
function chooseCloseoutPrint(){
 const previous=document.getElementById('jj-closeout-print-choice');if(previous?.open)return;previous?.remove();
 if(workPayPrintRoot)finishWorkPayPrint();
 const picker=document.createElement('dialog');picker.id='jj-closeout-print-choice';picker.className='jj-wp-dialog';
 picker.innerHTML='<h2>'+ (mode==='work'?'Print Job Closeout':'Print Bills') +'</h2><label style="display:flex;align-items:center;gap:8px;margin:14px 0"><input type="checkbox" data-show-print-balance '+(showPrintBalance?'checked':'')+'> Show already paid and left to pay</label><p>Choose who this copy is for.</p><div style="display:flex;flex-wrap:wrap;gap:12px"><button type="button" class="btn btn-gold" data-print-audience="crew">Print for Subs / In-house</button><button type="button" class="btn btn-light" data-print-audience="contractor">Print for Contractor</button></div><p><b>Subs / In-house:</b> names, work descriptions, and payout amounts. Builder costs and percentages of builder cost are hidden.</p><p><b>Contractor:</b> the full breakdown, including builder costs and percentages.</p><button type="button" class="btn btn-light" data-print-cancel>Cancel</button>';
 document.body.append(picker);
 picker.addEventListener('close',()=>picker.remove(),{once:true});
 const dismissPicker=()=>{picker.close();picker.remove();};
 picker.querySelector('[data-print-cancel]').onclick=dismissPicker;
 picker.querySelectorAll('[data-print-audience]').forEach(button=>button.onclick=()=>{
  showPrintBalance=picker.querySelector('[data-show-print-balance]').checked;
  const includeBuilder=button.dataset.printAudience==='contractor';
  if(!includeBuilder){dismissPicker();prepareWorkPayPrint(false);printPreparedWorkPay();return;}
  picker.innerHTML='<h2 id="jj-contractor-print-title">Print with builder costs?</h2><p id="jj-contractor-print-message">This contractor printout includes builder cost amounts and percentages. Are you sure you want to continue?</p><div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:12px"><button type="button" class="btn btn-light" data-print-cancel>Cancel</button><button type="button" class="btn btn-gold" data-print-confirm>Continue to Print</button></div>';
  picker.setAttribute('aria-labelledby','jj-contractor-print-title');
  picker.setAttribute('aria-describedby','jj-contractor-print-message');
  picker.querySelector('[data-print-cancel]').onclick=dismissPicker;
  picker.querySelector('[data-print-confirm]').onclick=()=>{dismissPicker();prepareWorkPayPrint(true);printPreparedWorkPay();};
  picker.querySelector('[data-print-cancel]').focus();
 });
 picker.showModal();
}
function printPreparedWorkPay(){
 if(window.JJMobilePrint?.mobile()&&workPayPrintRoot){JJMobilePrint.node(workPayPrintRoot,'jj-print');finishWorkPayPrint();return;}
 window.print();
}
function prepareWorkPayPrint(includeBuilder=false){
 if(workPayPrintRoot||!dialog.open)return;
 workPayPrintWasOpen=dialog.open;
 workPayPrintRoot=document.createElement('div');
 workPayPrintRoot.id='jj-wp-print';
 workPayPrintRoot.className='jj-wp-dialog';
 workPayPrintRoot.innerHTML=dialog.innerHTML;
 workPayPrintRoot.querySelectorAll('[data-print-work-key]').forEach(node=>{
  const x=entry(node.dataset.printWorkKey);if(!x)return;
  const w=['inhouse','subs','bills'].includes(mode)?billWork(x.key):effectiveWork(x.key);
  node.outerHTML=compactPrintCard(w||{...payoutSnapshot(x),status:x.po.status},x.key);
 });
 workPayPrintRoot.querySelectorAll('button').forEach(button=>button.remove());
 if(!showPrintBalance)workPayPrintRoot.querySelectorAll('[data-left-to-pay],[data-already-paid]').forEach(node=>node.remove());
 // Hide internal builder cost only in Job Closeout's printed copy.
 if(includeBuilder!==true&&['work','inhouse','subs','bills'].includes(mode)&&page.classList.contains('active'))workPayPrintRoot.querySelectorAll('[data-builder-cost],[data-builder-cost-percentage],[data-contractor-only]').forEach(node=>node.remove());
 document.body.append(workPayPrintRoot);
 dialog.close();
 document.body.classList.add('jj-print');
}
window.addEventListener('beforeprint',prepareWorkPayPrint);
function finishWorkPayPrint(){
 document.body.classList.remove('jj-print');
 workPayPrintRoot?.remove();workPayPrintRoot=null;
 if(workPayPrintWasOpen&&!dialog.open)dialog.showModal();
 workPayPrintWasOpen=false;
}
window.addEventListener('afterprint',finishWorkPayPrint);

const bulkChosen=new Set();
const renderWithoutBulk=render;render=function(){renderWithoutBulk();if(!['work','inhouse','subs','bills'].includes(mode)||!doc)return;const visible=new Set();for(const button of page.querySelectorAll('[data-wp="po-detail"],[data-wp="work-detail"]')){const tr=button.closest('tr');if(!tr||tr.querySelector('[data-work-check]'))continue;const id=button.dataset.value;visible.add(id);const input=tr.querySelector('[data-sub-select]')||document.createElement('input');input.removeAttribute('data-sub-select');input.type='checkbox';input.dataset.workCheck=id;input.checked=bulkChosen.has(id);input.disabled=false;input.setAttribute('aria-label','Select '+button.textContent);input.onchange=()=>{input.checked?bulkChosen.add(id):bulkChosen.delete(id);if(mode==='subs'){input.checked?subSelected.add(id):subSelected.delete(id)}for(const peer of page.querySelectorAll('[data-work-check]'))if(peer.dataset.workCheck===id)peer.checked=input.checked;updateBulkCount()};tr.cells[0].prepend(input);}for(const id of bulkChosen)if(!visible.has(id))bulkChosen.delete(id);const bar=document.createElement('div');bar.className='toolbar rd-work-bulk';bar.innerHTML='<label><input type="checkbox" data-work-all> Select all shown</label><span data-work-count></span>'+action('bulk-print','','Print all selected')+(mode==='work'?action('bulk-complete','','Work complete','btn btn-gold'):action('bulk-pay','','Record payment','btn btn-gold')+action('bulk-incomplete','','Mark incomplete'))+action('bulk-unapprove','','Undo approval / Edit P.O.');page.querySelector('.page-title')?.after(bar);bar.querySelector('[data-work-all]').checked=visible.size>0&&[...visible].every(id=>bulkChosen.has(id));bar.querySelector('[data-work-all]').onchange=e=>{bulkChosen.clear();if(e.target.checked)visible.forEach(id=>bulkChosen.add(id));if(mode==='subs'){subSelected.clear();bulkChosen.forEach(id=>subSelected.add(id))}render()};updateBulkCount();};
function updateBulkCount(){const el=page.querySelector('[data-work-count]');if(el)el.textContent=bulkChosen.size+' selected';for(const box of page.querySelectorAll('[data-parent-select]')){const ids=JSON.parse(box.dataset.parentSelect),chosen=ids.filter(id=>bulkChosen.has(id)).length;box.checked=ids.length>0&&chosen===ids.length;box.indeterminate=chosen>0&&chosen<ids.length;box.onclick=e=>e.stopPropagation();box.onchange=()=>{for(const id of ids)box.checked?bulkChosen.add(id):bulkChosen.delete(id);for(const peer of page.querySelectorAll('[data-work-check]'))peer.checked=bulkChosen.has(peer.dataset.workCheck);updateBulkCount();};}const all=page.querySelector('[data-work-all]'),ids=[...new Set([...page.querySelectorAll('[data-work-check]')].map(box=>box.dataset.workCheck))];if(all){const chosen=ids.filter(id=>bulkChosen.has(id)).length;all.checked=ids.length>0&&chosen===ids.length;all.indeterminate=chosen>0&&chosen<ids.length;}}
async function bulkAction(actionName){const ids=[...bulkChosen];if(!ids.length)return err(Error('Select at least one line.'));const list=ids.map(entry);if(list.some(x=>!x))return err(Error('One selected line changed. Refresh and select again.'));
 if(actionName==='bulk-print'){const total=mode==='work'?closeoutGroupTotal(list,x=>x):remainingToPay((['inhouse','bills'].includes(mode)?billsReportRows():rows()).filter(r=>ids.includes(r.workId)&&matches(r.w)&&(!person||r.person===person)));printContent('J&J Home Renovations','<h3 data-contractor-only '+(mode==='work'?'':'data-left-to-pay')+'>'+(mode==='work'?'Total selected P.O. payout: ':'Total selected left to pay: ')+M(total)+'</h3>'+(['inhouse','bills'].includes(mode)?employeeStatements(billsReportRows().filter(r=>ids.includes(r.workId)&&matches(r.w)&&(!person||r.person===person))):recipientDetails(list)));return;}
 if(actionName==='bulk-complete'){modal('Complete selected work',`<form data-bulk-complete><p>${ids.length} lines selected</p><label>Completed date<input type="date" name="completedDate" value="${today()}" required></label><button class="btn btn-gold">Mark complete</button></form>`);dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const date=e.target.elements.completedDate.value;if(!validDate(date))return err(Error('Choose a valid date.'));if(await change(d=>{for(const id of ids){const x=entry(id);if(!x||x.po.status!=='Approved'||!validAlloc(x))throw Error('Every selected line must be approved with valid payees.');if(d.work[id]){if(!incomplete(id))throw Error('One line is already complete.');d.lifecycle||={};d.lifecycle[id]={...d.lifecycle[id],incomplete:false,completedDate:date,history:[...(d.lifecycle[id]?.history||[]),{action:'complete',completedDate:date,at:new Date().toISOString(),by:state.currentUser}]};}else d.work[id]={...(x.stage?{stageId:x.stage.id,parentKey:x.parentKey}:{}),fundingSource:x.po.fundingSource||'estimate',...fundingSnapshot(x),costCategory:x.po.parentGroup||'',costCode:x.po.costCode||'',jobId:String(x.p.id),job:x.p.name,po:String(x.po.id),line:getPOBaseTitle(x.po),description:description(x),builderCost:cents(x.po.builderCost),kind:cfg(x).sub?'Sub':'In-house',completedDate:date,status:'Approved',allocations:alloc(x),recordedAt:new Date().toISOString(),recordedBy:state.currentUser};}})){bulkChosen.clear();dialog.close();mode='work';render();}};return;}
 if(actionName==='bulk-pay'){const selected=(['inhouse','bills'].includes(mode)?billsReportRows():rows()).filter(r=>ids.includes(r.workId)&&r.balance>0),people=[...new Set(selected.map(r=>r.person))];if(!people.length)return err(Error('No unpaid balances selected.'));if(people.length===1){paymentForm(ids,people[0]);return}modal('Choose employee / sub',people.map(person=>action('pay',JSON.stringify([ids,person]),person)).join(''));return;}
 if(ids.some(id=>doc.work[id]?.allocations.some(a=>paid(id,a.person)>0)))return err(Error('A selected line has recorded payments. Correct its payment record before reopening it.'));
 if(actionName==='bulk-incomplete'){if(await change(d=>{for(const id of ids){if(!d.work[id]||d.lifecycle?.[id]?.incomplete)throw Error('A selected line is no longer a completed bill.');if(Object.values(d.payments).some(p=>!p.voided&&p.lines.some(l=>l.workId===id&&l.amount>0)))throw Error('A selected line has a recorded payment.');d.lifecycle||={};d.lifecycle[id]={...(d.lifecycle[id]||{}),incomplete:true,history:[...(d.lifecycle[id]?.history||[]),{action:'incomplete',at:new Date().toISOString(),by:state.currentUser}]};}})){bulkChosen.clear();mode='work';render();}return;}
 if(actionName==='bulk-unapprove'){if(!confirm('Return '+ids.length+' selected lines to draft for editing?'))return;for(const id of ids){if(!await undoWorkApproval(id))break;bulkChosen.delete(id)}render();}
}
const flushEdits=async()=>{if(!validatePOControls())return false;for(const pending of [...crewRowFlights.values()])if(!await pending)return false;if(crewNameDrafts.size&&!await flushCrewNames())return false;for(const [key,timer]of autosaveTimers){clearTimeout(timer);autosaveTimers.delete(key)}await waitForLedger();for(const form of document.querySelectorAll('[data-form="stage-edit"][data-saved="false"]')){if(!await saveStageNow(form))return false}return true;};

buildNav();renderPayByLine();

window.JJTestWorkPay={retryFailedRead,hasPendingEdits:()=>!!document.querySelector('[data-po-invalid]')||busy||crewNameDrafts.size>0||crewRowFlights.size>0||autosaveTimers.size>0||!!document.querySelector('[data-form="stage-edit"][data-saved="false"]'),flushEdits,refresh:async()=>{if(busy&&doc)return doc;return load()},costEntries(){const list=entries().map(costEntry);for(const p of state.projects||[]){const used=jobTouchupUsed(p);if(used)list.push({projectId:String(p.id),category:'Touch-up funding used',costCode:'',kind:'house',fundingAdjustment:true,builder:0,baseline:used,committed:0,pending:0,touchup:-used});}return list;},openForJob:async m=>{job=String(selectedProject().id);await open(m)}};
window.dispatchEvent(new CustomEvent('jj-workpay-ready'));
const compactPrintStyle=document.createElement('style');compactPrintStyle.textContent=`
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po{background:#f0f5f9!important;color:#203044!important;border:1px solid #bccbd8!important;border-radius:8px!important;margin:14px 0!important;overflow:visible!important;break-inside:avoid!important;page-break-inside:avoid!important;font:13px/1.45 Arial,sans-serif!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po *{color:#203044!important;box-sizing:border-box}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-main{display:grid!important;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:18px;padding:14px 16px!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-main h3{font:700 15px/1.35 Arial,sans-serif!important;margin:4px 0!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-main small{display:block;font:11px/1.5 Arial,sans-serif!important;color:#526273!important;overflow-wrap:anywhere}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-main .jj-description{font:13px/1.5 Arial,sans-serif!important;background:transparent!important;max-width:none!important;max-height:none!important;overflow:visible!important;padding:0!important;margin:0!important;white-space:pre-wrap!important;overflow-wrap:anywhere}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-status{display:table;padding:3px 7px!important;border:1px solid #bccbd8!important;border-radius:4px;background:#fff!important;font-size:11px!important;margin:7px 0!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-cost{padding:7px 16px!important;border-top:1px solid #ccd6df!important;font-size:11px!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-payee{background:#fff!important;padding:10px 16px!important;border-top:1px solid #ccd6df!important;border-radius:0 0 8px 8px}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-person{font-size:11px!important;margin-bottom:6px!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po .jj-payout-summary{display:flex!important;flex-wrap:wrap;gap:12px!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po .jj-payout-summary>span,:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po .jj-payout-summary>strong{flex:1;min-width:90px;font:12px/1.5 Arial,sans-serif!important;border:0!important;padding:0!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po .jj-payout-summary b{font-size:15px!important;display:block!important}
:is(#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog,#jj-wp-print#jj-wp-print#jj-wp-print,#printRoot#printRoot#printRoot) .jj-compact-po .jj-payout-summary>strong{border-left:3px solid #b59a62!important;padding-left:10px!important;font-weight:700!important}
@media screen and (max-width:600px){#jj-wp-dialog#jj-wp-dialog#jj-wp-dialog .jj-compact-main{grid-template-columns:1fr;gap:10px}}
.jj-print-group-heading{break-after:avoid;page-break-after:avoid}
.jj-print-pagination-note{font-size:13px;line-height:1.5}
.jj-payroll-portion{display:block;margin-top:3px;font-size:11px;line-height:1.4;font-weight:600;color:inherit}
.jj-weekly-detail-period{display:none}
@media screen{
 :is(#jj-wp-dialog,#jj-wp-print,#printRoot) .jj-print-recipient ~ .jj-print-recipient{margin-top:28px;padding-top:20px;border-top:2px dashed #9aabba}
}
@media print{
 .jj-compact-main{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr)!important}
 .jj-print-pagination-note{display:none!important}
 :is(#jj-wp-print,#printRoot) :is(.jj-print-recipient,.jj-weekly-detail){display:block!important;position:static!important;float:none!important;overflow:visible!important;break-inside:auto!important;page-break-inside:auto!important}
 :is(#jj-wp-print,#printRoot) .jj-print-recipient{break-before:auto!important;page-break-before:auto!important}
 :is(#jj-wp-print,#printRoot) .jj-print-recipient ~ .jj-print-recipient,
 #jj-wp-print .jj-weekly-detail{break-before:page!important;page-break-before:always!important;margin-top:0!important;padding-top:0!important}
 #jj-wp-print .jj-weekly-detail-period{display:block!important}
}
`;document.head.append(compactPrintStyle);
})();
