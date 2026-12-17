/* Item notes. Only the current homeowner link can write the shared text.
   The existing staff item.notes stays in the staff save/backup path. */
(() => {
  'use strict';
  const guest = /homeowner\.html$/i.test(location.pathname);
  const section = document.getElementById('selections');
  const scope = root => {
    if (guest) {
      if (!portalFresh || !client || !token || new URLSearchParams(location.hash.slice(1)).get('key') !== token) return;
      return {key: 'home', list: items, args: {p_token: token}};
    }
    if (window.JJGuestMode || !cloudLoadedForUser || !cloudClient || cloudAccountChanged) return;
    const preview = root !== section;
    const project = preview ? state.projects.find(p=>String(p.id)===String(window.homeownerActiveProject?.id)) : selectedProject();
    if (project?.id == null) return;
    return {
      key: JSON.stringify([cloudLoadedForUser,project.id,project.jobNo]),
      list: project.selections || [], args: {p_job: String(project.id)}
    };
  };
  const product = (context,id) => context?.list.find(i=>String(i.id)===id);
  async function request(args,background=false) {
    const name='jj_selection_notes';
    const {data,error}=guest
      ? await JJPortalRead.request(client,name,args,18000,background)
      : await cloudStateRequest(cloudClient.rpc(name,args),'Read homeowner notes',18000);
    if (error) throw error;
    if (!data || typeof data!=='object' || Array.isArray(data)) throw Error('Missing note response');
    for (const record of Object.values(data)) {
      if (typeof record?.note!=='string' || !Number.isInteger(record.revision)) throw Error('Incomplete note');
    }
    return data;
  }

  // One read for the whole job, irrespective of the number of cards. No notes
  // in the homeowner product cache, DOM attributes, analytics or local storage.
  let cache, pending, generation=0, closeActive;
  function forget() {
    ++generation;
    cache=pending=null;
    closeActive?.();
    repaint();
  }
  const roots=()=>[section,document.querySelector('[data-customer-items]')].filter(Boolean);
  function paint(root,ctx) {
    const staff=!guest && root===section;
    const internal=new Set(staff ? ctx?.list.filter(i=>i.notes?.trim?.()).map(i=>String(i.id)) : []);
    root.querySelectorAll('[data-item-notes]').forEach(button=>{
      const id=button.dataset.itemNotes;
      const shared=!!(ctx && cache?.key===ctx.key && cache.values[id]?.note);
      const privateNote=internal.has(id);
      const label=shared ? (privateNote?'Homeowner and internal notes':'Homeowner note') : privateNote?'Internal note':'Notes';
      button.disabled=!ctx;
      button.title=ctx ? label : 'Waiting for current selections';
      button.setAttribute('aria-label',label+' for '+button.closest('article').querySelector('h2,h3').textContent);
      button.toggleAttribute('data-written',shared || privateNote);
    });
  }
  function repaint() { for (const r of roots()) paint(r,scope(r)); }
  async function refresh(root) {
    if (!root.isConnected || document.hidden || (root===section && !root.matches('.active'))) return;
    const ctx=scope(root);
    if (!ctx || !ctx.list.length || !root.querySelector('[data-item-notes]')) return;
    if (pending===ctx.key || (cache?.key===ctx.key && Date.now()-cache.time<30000)) return;
    const version=++generation;
    pending=ctx.key;
    try {
      const values=await request(ctx.args,true);
      if (generation!==version || !root.isConnected || scope(root)?.key!==ctx.key) return;
      cache={key:ctx.key,time:Date.now(),values};
      repaint();
    } catch {
      // Badges are optional. Opening a note always checks it directly.
      if (generation===version) { cache=null; repaint(); }
    } finally { if (version===generation) pending=null; }
  }
  function mount(root) {
    if (!root?.isConnected || window.JJGuestMode) return;
    const staff=root===section;
    root.querySelectorAll(staff?'.selection-card-meta':'.jj830-catline').forEach(line=>{
      if (line.querySelector('[data-item-notes]')) return;
      const card=line.closest('article');
      const id=staff?card?.dataset.staffSelection:card?.querySelector('[data-item-id]')?.dataset.itemId;
      if (!id) return;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.itemNotes=id;
      button.setAttribute('aria-haspopup','dialog');
      button.innerHTML='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M5 3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9l-5 3v-3a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3Z"/><path d="M6 7h8m-8 4h5"/></svg>Notes';
      button.onclick=e=>{ e.stopPropagation(); openNote(root,id,card); };
      line.classList.add('jj-note-row');
      line.append(button);
    });
    paint(root,scope(root));
    void refresh(root);
  }
  function openNote(root,id,card) {
    if (document.getElementById('jjItemNotes')) return;
    const ctx=scope(root), staff=!guest && root===section, preview=!staff && !guest;
    if (!ctx) return;
    const current=()=>{
      if (!ctx || !root.isConnected) return;
      const now=scope(root);
      if (now?.key===ctx.key) return product(now,id);
    };
    const dialog=document.createElement('dialog');
    dialog.id='jjItemNotes';
    dialog.setAttribute('aria-labelledby','jjNoteTitle');
    const theme=root.closest('[data-customer-theme]')?.dataset.customerTheme || document.documentElement.dataset.previewTheme;
    dialog.classList.toggle('night',theme==='night');
    dialog.innerHTML=`<form>
      <strong id="jjNoteTitle"></strong>
      <div class="jj-note-product"></div>
      ${guest?'<label for="jjNoteInput">Shared with your contractor</label><textarea id="jjNoteInput" data-home-note maxlength="2000" rows="4" placeholder="Add color, finish or installation details…" disabled></textarea>':'<div class="jj-note-label">Homeowner note</div><div data-home-text></div>'}
      <div data-note-read role="status"></div><button type="button" data-note-reload hidden>Retry loading</button>
      ${staff?'<label for="jjNoteInput"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="2"/><path d="M5 7V4a3 3 0 0 1 6 0v3"/></svg>Internal note · Contractors only</label><textarea id="jjNoteInput" data-internal-note rows="4" placeholder="Add a private team note…"></textarea>':''}
      <div data-note-alert role="alert"></div>
      <div class="jj-note-actions"><button type="button" data-note-cancel>${preview?'Close':'Cancel'}</button>
      ${preview?'':'<button type="submit" data-note-save disabled>Save note</button>'}</div></form>`;
    const el=s=>dialog.querySelector(s), input=el('textarea'), save=el('[data-note-save]'), cancel=el('[data-note-cancel]');
    const output=el('[data-home-text]'), message=el('[data-note-read]'), alert=el('[data-note-alert]'), retry=el('[data-note-reload]');
    el('strong').textContent=guest?'Your note':'Selection notes';
    el('.jj-note-product').textContent=card.querySelector('h2,h3').textContent;
    let original='', revision, writing=false, conflict=false;
    if (staff) {
      original=String(current()?.notes || '');
      input.value=original;
      input.disabled=save.disabled=!current();
    }
    const dirty=()=>input && input.value!==original;
    function unload(e) { if (dirty() || writing) { e.preventDefault(); e.returnValue=''; } }
    function close() {
      closeActive=null;
      window.removeEventListener('beforeunload',unload);
      dialog.close();
      dialog.remove();
    }
    closeActive=close;
    cancel.onclick=()=>{ if (!writing && (!dirty() || confirm('Discard your unsaved note?'))) close(); };
    dialog.oncancel=e=>{e.preventDefault();cancel.click();};
    window.addEventListener('beforeunload',unload);
    document.body.append(dialog);
    dialog.showModal();

    function remember(record) {
      if (cache?.key===ctx.key) {
        cache.values[id]=record;
        repaint();
      } else if (record.note) {
        card.querySelector('[data-item-notes]')?.setAttribute('data-written','');
      }
    }
    async function load() {
      retry.hidden=true;
      message.textContent='Loading homeowner note…';
      try {
        if (!current()) throw Error('Unavailable');
        const record=(await request({...ctx.args,p_item:id}))[id];
        if (!dialog.open) return;
        if (!record || !current()) throw Error('Unavailable');
        remember(record);
        message.textContent='';
        if (guest) {
          revision=record.revision;
          original=record.note;
          if (!conflict) input.value=original;
          else {
            message.textContent='Someone else updated this note. Review their version below before replacing it.\n\n'+(original || '(Note cleared)');
            save.textContent='Save my version';
          }
          input.disabled=save.disabled=false;
          if (!conflict) input.focus();
        } else output.textContent=record.note || 'No note yet.';
      } catch {
        if (!dialog.open) return;
        message.textContent=current()?'Couldn’t load the homeowner note. Check your connection and try again.':'This selection is unavailable. Refresh the selections and check your access.';
        retry.hidden=false;
      }
    }
    retry.onclick=load;
    el('form').onsubmit=async event=>{
      event.preventDefault();
      if (!save || save.disabled || writing) return;
      const item=current();
      if (!item) { alert.textContent='This selection or sign-in changed. Copy your text before closing.'; return; }
      if (!dirty()) {close();return;}
      if (staff) {
        if (String(item.notes || '')!==original) {
          alert.textContent='The internal note changed. Copy your text and reopen to review the latest version.';
          return;
        }
        item.notes=input.value;
        saveState(false);
        close();
        repaint();
        return;
      }
      if (revision==null) return;
      writing=true;
      cancel.disabled=save.disabled=input.disabled=true;
      save.textContent='Saving…';
      alert.textContent='';
      const note=input.value.trim();
      try {
        const result=await request({...ctx.args,p_item:id,p_expected:revision,p_note:note});
        if (!dialog.open) return;
        if (result[id]?.note!==note || !current()) throw Error('Unconfirmed note');
        // A list read started before the save must not replace the new badge.
        ++generation;
        pending=null;
        if (cache?.key!==ctx.key) cache={key:ctx.key,values:Object.create(null),time:0};
        remember(result[id]);
        close();
        void refresh(root);
      } catch(error) {
        if (!dialog.open) return;
        cancel.disabled=input.disabled=false;
        writing=false;
        if (error.message==='Note changed') {
          conflict=true;
          save.textContent='Review changes';
          await load();
        } else {
          alert.textContent='Couldn’t confirm the save. Your text is still here. Check your connection and retry.';
          save.disabled=false;
          save.textContent='Retry save';
        }
      }
    };
    if (staff && current()) input.focus();
    void load();
  }

  const css=document.createElement('style');
  css.textContent=`
  .jj-note-row{display:flex!important;gap:6px;align-items:center;justify-content:space-between;overflow-wrap:anywhere}
  html body .jj-note-row button[data-item-notes]{display:inline-flex!important;align-items:center;gap:5px;flex:none;width:auto!important;min-height:26px!important;padding:4px 8px!important;font:650 12px/1.25 system-ui!important;letter-spacing:0!important;text-transform:none!important;border:1px solid #b4c1cd!important;border-radius:14px!important;box-shadow:none!important;color:#30425b!important;background:#f4f7fa!important;cursor:pointer;touch-action:manipulation}
  html body .jj-note-row button[data-written]::after{content:"";width:7px;height:7px;border-radius:50%;background:#99630b}
  html body .jj-note-row button[data-item-notes]:hover{box-shadow:0 0 0 1px #bc994f!important}
  #jjItemNotes{--panel:#fff;--ink:#142846;--detail:#455871;--field:#f5f7fa;--rule:#beccda;--bad:#942418;box-sizing:border-box;width:min(440px,94vw);max-width:94vw;max-height:90dvh;overflow:auto;padding:20px!important;border-radius:16px!important;margin:auto;box-shadow:0 14px 48px #0003;overflow-wrap:anywhere}
  #jjItemNotes.night{--panel:#172f47;--ink:#f4f8fc;--detail:#c5d8e9;--field:#10243a;--rule:#65829e;--bad:#ffb8aa}
  #jjItemNotes::backdrop{background:#071626aa}
  #jjItemNotes form{margin:0;display:flex;flex-direction:column;gap:10px}
  #jjItemNotes strong{font:750 21px/1.2 system-ui}
  #jjItemNotes .jj-note-product{font:500 14px/1.4 system-ui;color:var(--detail)!important;max-height:4.2em;overflow:auto}
  #jjItemNotes :is(label,.jj-note-label){display:flex;gap:5px;align-items:center;font:700 14px/1.4 system-ui!important;margin:5px 0 -3px;text-transform:none!important;letter-spacing:0!important}
  #jjItemNotes [data-home-text],#jjItemNotes [data-note-read],#jjItemNotes [data-note-alert]{font:400 15px/1.45 system-ui;white-space:pre-wrap;max-height:25vh;overflow:auto}
  #jjItemNotes [data-home-text]{padding:10px 12px;background:var(--field)!important;border-radius:9px}
  #jjItemNotes [data-note-alert]{color:var(--bad)!important}
  #jjItemNotes textarea{display:block;box-sizing:border-box;resize:vertical;min-height:100px!important;max-height:40vh;width:100%!important;border-radius:9px!important;padding:10px 12px!important;font:400 16px/1.45 system-ui!important;margin:0}
  #jjItemNotes textarea::placeholder{color:var(--detail)!important;opacity:1}
  #jjItemNotes .jj-note-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:4px}
  #jjItemNotes button{width:auto!important;font:700 14px/1.25 system-ui!important;min-height:42px!important;border-radius:10px!important;padding:9px 15px!important;cursor:pointer}
  #jjItemNotes button:disabled{opacity:.65;cursor:wait}
  #jjItemNotes [hidden],#jjItemNotes :is([data-home-text],[data-note-alert],[data-note-read]):empty{display:none!important}
  @media(max-width:720px),(pointer:coarse){html body .jj-note-row button[data-item-notes]{min-height:38px!important;font-size:14px!important}#jjItemNotes button{min-height:44px!important}}
  @media print{#jjItemNotes,.jj-note-row [data-item-notes]{display:none!important}}
  `;
  document.head.append(css);
  // Use explicit control colors to survive the app's broad theme overrides.
  const dialogStyle=document.createElement('style');
  dialogStyle.textContent=`@layer jjItemNotes {
    #jjItemNotes,#jjItemNotes :is(textarea,button){background:var(--panel)!important;color:var(--ink)!important;border:1px solid var(--rule)!important}
    #jjItemNotes textarea{background:var(--field)!important}
    #jjItemNotes :is(label,strong,[data-home-text],.jj-note-label,[data-note-read]){color:var(--ink)!important}
    #jjItemNotes button[data-note-save]{background:#d7ba77!important;border-color:#c5a45e!important;color:#10253d!important}
    html[data-preview-theme=night] #selections button[data-item-notes],.jj-customer-view[data-customer-theme] .jj-note-row button[data-item-notes]{border-color:var(--ho-border,#7291a9)!important;background:var(--ho-panel,#233f58)!important;color:var(--ho-text,#e6effa)!important}
    html[data-preview-theme=night] #selections button[data-written]::after,[data-customer-theme=night] button[data-written]::after{background:#ffda83!important}
  }`;
  document.head.append(dialogStyle);
  window.JJItemNotes={mount,forget};
  if (guest) window.addEventListener('hashchange',forget);
  if (section) new MutationObserver(()=>mount(section)).observe(section,{attributes:true,attributeFilter:['class']});
  const check=()=>roots().forEach(mount);
  check();
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) check();});
})();
