/* One comment per selection group. Only the homeowner writes the shared
   comment. Contractor text stays in the staff job and its existing sync. */
(() => {
  'use strict';
  const guest = /homeowner\.html$/i.test(location.pathname);
  const section = document.getElementById('selections');
  const roots = () => [section,document.querySelector('[data-customer-items]')].filter(Boolean);
  const sessions = new Map(), focus = new WeakMap(), panels = new WeakMap();
  function context(root) {
    if (guest) {
      if (!portalFresh || !client || !token || new URLSearchParams(location.hash.slice(1)).get('key')!==token) return;
      return {key:'home', args:{p_token:token}, list:items};
    }
    if (window.JJGuestMode || !cloudLoadedForUser || !cloudClient || cloudAccountChanged) return;
    const staff=root===section;
    const project=staff?selectedProject():state.projects.find(p=>String(p.id)===String(window.homeownerActiveProject?.id));
    if (project?.id==null) return;
    return {key:JSON.stringify([cloudLoadedForUser,project.id,project.jobNo]), staff, project:staff?project:null,
      args:{p_job:String(project.id)},list:project.selections||[]};
  }
  function session(key) {
    if (!sessions.has(key)) sessions.set(key,{key, drafts:new Map(), shared:new Map(), time:0, reads:0});
    return sessions.get(key);
  }
  function pending() {return [...sessions.values()].some(s=>s.drafts.size);}
  function forget() {
    sessions.clear();
    for(const root of roots())root.querySelectorAll('[data-group-notes]').forEach(e=>e.remove());
  }
  async function request(args) {
    const name='jj_selection_group_notes';
    const {data,error}=guest
      ? await JJPortalRead.request(client,name,args,18000)
      : await cloudStateRequest(cloudClient.rpc(name,args),'Load customer group notes',18000);
    if(error)throw error;
    if(!data || typeof data!=='object' || Array.isArray(data))throw Error('Missing notes');
    for(const v of Object.values(data)){
      if(typeof v?.note!=='string'||!Number.isInteger(v.revision))throw Error('Incomplete note');
    }
    return data;
  }
  function lost(error) {
    if(!guest||!/link unavailable|invalid.*link|link.*expired|revoked/i.test(error?.message||''))return false;
    forget();
    void refresh();
    return true;
  }
  // A note notification supersedes cached comments, including a read already
  // underway. The next mount fetches fresh data and retains contractor drafts.
  function invalidate() {
    if(guest||!section)return;
    const ctx=context(section);
    const s=ctx&&sessions.get(ctx.key);
    if(!s)return;
    ++s.reads;
    s.loading=s.time=0;
    s.ready=s.failed=false;
  }
  async function readAll(s,ctx,force=false) {
    if(s.loading || (!force&&Date.now()-s.time<30000))return;
    const seq=++s.reads;
    s.loading=seq;
    try {
      const data=await request(ctx.args);
      if(seq!==s.reads || sessions.get(s.key)!==s)return;
      s.shared=new Map(Object.entries(data));
      s.ready=true;
      s.failed=false;
    } catch(error) {
      if(seq!==s.reads || sessions.get(s.key)!==s || lost(error))return;
      s.failed=true;
    } finally {
      if(s.loading===seq){
        s.loading=0;
        s.time=Date.now();
        if(sessions.get(s.key)===s)repaint(s);
      }
    }
  }
  const safeKey=id=>Object.hasOwn(Object.prototype,id)||['__jjAutoSync','currentUser','selectedProjectId'].includes(id)||id.startsWith('group:')
    ? 'group:'+id : id;
  const itemGroup=i=>String(i.optionGroupId||'ungrouped');
  function internal(project,id) {
    const notes=project.selectionGroupNotes||{}, key=safeKey(id);
    if(Object.hasOwn(notes,key))return notes[key];
    // Show pre-existing item notes together until the team edits or clears the
    // group. Retain the original item fields in backups without modifying jobs.
    return (project.selections||[]).filter(i=>itemGroup(i)===id&&i.notes?.trim?.())
      .map(i=>(i.title||'Selection')+' — '+i.notes.trim()).join('\n');
  }
  function exists(project,id) {
    return (project.selectionGroups||[]).some(g=>String(g?.id)===id) ||
      (project.selections||[]).some(i=>itemGroup(i)===id);
  }
  function size(field) {
    if(!field||CSS.supports('field-sizing','content'))return;
    field.style.height='auto';
    field.style.height=field.scrollHeight+2+'px';
  }
  const blank={note:'',revision:0};
  function repaint(s) {
    for(const root of roots()){
      const ctx=context(root);
      if(ctx?.key!==s.key)continue;
      root.querySelectorAll('[data-group-notes]').forEach(el=>panels.get(el)?.paint(ctx));
    }
  }
  function build(root,ctx,id,s,name) {
    const staff=ctx.staff, preview=!staff&&!guest;
    const el=document.createElement('div');
    el.dataset.groupNotes=id;
    el.className='jj-gn'+(staff?' jj-gn-staff':'');
    const comment='<svg aria-hidden="true" viewBox="0 0 20 20"><path d="M5 3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9l-5 3v-3a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3Z"/><path d="M6 7h8m-8 4h5"/></svg>';
    const lock='<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="4" y="8" width="12" height="10" rx="2"/><path d="M6 8V6a4 4 0 0 1 8 0v2M10 12v2"/></svg>';
    const title=staff?'Customer note':preview?'Homeowner note':'Your note';
    const caption=id==='ungrouped'&&!staff?title+' · Ungrouped selections':title;
    el.innerHTML='<div class="jj-gn-col"><div class="jj-gn-label">'+comment+caption+
      (guest?'<span>Shared with J&amp;J</span><span data-note-saved role="status"></span>':'')+'</div>'+
      (guest?'<textarea data-home-note maxlength="2000" rows="1" disabled placeholder="Leave a note for J&amp;J…"></textarea>':
        '<div data-home-text></div>')+
      '<button type="button" data-note-reload hidden>Retry loading notes</button></div>'+
      (staff?'<div class="jj-gn-col"><div class="jj-gn-label">'+lock+'Contractor note <span>Private</span></div>'+
        '<textarea data-internal-note rows="1" placeholder="Add a private team note…"></textarea></div>':'')+
      (preview?'':'<div data-note-actions hidden><div role="status" data-note-status></div>'+
        '<button type="button" data-note-cancel>Cancel</button><button type="button" data-note-save>Save note</button></div>');
    const find=q=>el.querySelector(q);
    const field=find('textarea'), output=find('[data-home-text]'), retry=find('[data-note-reload]');
    const save=find('[data-note-save]'), cancel=find('[data-note-cancel]'), status=find('[data-note-status]');
    let base='', revision=0;
    function current(){
      const next=context(root);
      return next?.key===s.key&&sessions.get(s.key)===s ? next : null;
    }
    function actions(d) {
      if(!save)return;
      find('[data-note-actions]').hidden=!d;
      status.textContent=d?.message||'';
      save.textContent=d?.writing?'Saving…':d?.conflict?'Save my version':d?.message?'Retry save':'Save note';
      save.disabled=cancel.disabled=!!d?.writing;
    }
    function paint(next) {
      if(next.key!==s.key)return;
      const record=s.shared.get(id)||blank, d=s.drafts.get(id);
      retry.hidden=!s.failed;
      if(output){
        const text=s.ready?(record.note||(staff?'No customer note yet':'No note yet')):s.failed?'Couldn’t load this note.':'Loading…';
        if(output.textContent!==text)output.textContent=text;
        output.classList.toggle('jj-gn-empty',!record.note);
      }
      if(!field)return;
      if(staff)base=internal(next.project,id);
      else {
        base=record.note;
        revision=record.revision;
        field.placeholder=s.ready?'Leave a note for J&J…':s.failed?'Couldn’t load your note':'Loading your note…';
      }
      field.disabled=!!d?.writing||guest&&!s.ready;
      if(field.value!==(d?.value??base))field.value=d?.value??base;
      size(field);
      actions(d);
    }
    retry.onclick=()=>{const next=current();if(next)void readAll(s,next,true);};
    const panel={session:s,paint};
    panels.set(el,panel);
    if(!field)return el;
    field.setAttribute('aria-label',(staff?'Private contractor note':title)+' for '+name);
    field.oninput=()=>{
      const d=s.drafts.get(id)||{base,revision};
      if(d.writing)return;
      if(guest)find('[data-note-saved]').textContent='';
      d.value=field.value;
      if(!d.conflict)d.message='';
      if(d.value===base&&!d.conflict)s.drafts.delete(id);
      else s.drafts.set(id,d);
      actions(s.drafts.get(id));
      size(field);
    };
    cancel.onclick=()=>{
      if(s.drafts.get(id)?.writing)return;
      s.drafts.delete(id);
      repaint(s);
    };
    save.onclick=async()=>{
      const d=s.drafts.get(id), next=current();
      if(!d||d.writing)return;
      if(!next || (staff&&!exists(next.project,id))) {
        status.textContent='This group or your access changed. Copy your note before refreshing.';
        return;
      }
      const conflict=record=>{
        d.base=record.note;
        d.revision=record.revision;
        d.conflict=true;
        d.message='Another edit was saved. Review it before replacing it.\n'+(record.note||'(Note cleared)');
      };
      d.writing=true;
      d.message='';
      d.conflict=false;
      paint(next);
      try {
        if(staff) {
          const project=next.project;
          const text=internal(project,id);
          if(d.base!==text&&d.value!==text){conflict({note:text});return;}
          project.selectionGroupNotes={...project.selectionGroupNotes,[safeKey(id)]:d.value.trim()};
          saveState(false);
        } else {
          const args={...next.args,p_group:id}, note=d.value.trim();
          let record;
          try {
            record=(await request({...args,p_note:note,p_expected:d.revision}))[id];
            if(record?.note!==note)throw Error('Unconfirmed note');
          } catch(error) {
            if(!/Note changed/i.test(error?.message||''))throw error;
            record=(await request(args))[id];
            if(!record)throw Error('Missing note');
            if(record.note!==note)conflict(record);
          }
          if(!current())return;
          ++s.reads;
          s.shared.set(id,record);
          if(d.conflict)return;
          for(const panel of root.querySelectorAll('[data-group-notes]')){
            if(panel.dataset.groupNotes===id)panel.querySelector('[data-note-saved]').textContent='✓ Saved';
          }
        }
        s.drafts.delete(id);
      } catch(error) {
        if(!lost(error))d.message='Couldn’t save. Your draft is still here.';
      } finally {
        d.writing=false;
        if(sessions.get(s.key)===s)repaint(s);
      }
    };
    return el;
  }
  function beforeRender(root) {
    const field=document.activeElement, el=field?.closest('[data-group-notes]');
    focus.delete(root);
    if(!el||field.tagName!=='TEXTAREA'||!root.contains(el))return;
    focus.set(root,{s:panels.get(el)?.session,id:el.dataset.groupNotes,start:field.selectionStart,
      end:field.selectionEnd,scroll:field.scrollTop});
  }
  function poll(root) {
    if(!root?.isConnected||document.hidden)return;
    const ctx=context(root);
    if(!ctx)return;
    if(!root.querySelector('[data-group-notes]'))mount(root);
    else void readAll(session(ctx.key),ctx);
  }
  function mount(root) {
    if(!root?.isConnected)return;
    const ctx=context(root), cursor=focus.get(root);
    focus.delete(root);
    if(!ctx){root.querySelectorAll('[data-group-notes]').forEach(e=>e.remove());return;}
    const s=session(ctx.key), staff=ctx.staff;
    const seen=new Set();
    // Standalone cards keep their independent choice logic. Their single
    // group note uses the same "ungrouped" bucket as the contractor list.
    const groups=staff?null:new Set(ctx.list.map(i=>String(i.optionGroupId||'')));
    root.querySelectorAll(staff?'.named-selection-group[data-selection-group-id]':'.jj830-group[data-group]').forEach(group=>{
      const head=group.querySelector(staff?'.selection-room-heading':'.jj830-group-head');
      const id=staff?group.dataset.selectionGroupId:groups.has(group.dataset.group)?group.dataset.group:'ungrouped';
      let el=group.querySelector('[data-group-notes]');
      if(!head||!id||seen.has(id)){el?.remove();return;}
      seen.add(id);
      if(!el||el.dataset.groupNotes!==id||panels.get(el)?.session!==s) {
        el?.remove();
        const name=id==='ungrouped'?'Ungrouped selections':head.querySelector('b,.jj830-group-toggle')?.textContent||'this group';
        el=build(root,ctx,id,s,name);
        head.after(el);
      }
      panels.get(el).paint(ctx);
      if(cursor?.s===s&&cursor.id===id){
        const field=el.querySelector('textarea');
        if(field && !field.disabled && document.activeElement!==field){
          // The sidebar moves the group container after the main render.
          // Restore focus once the final layout is attached.
          queueMicrotask(()=>{
            if(!field.isConnected || field.disabled || document.activeElement!==document.body)return;
            field.focus({preventScroll:true});
            field.setSelectionRange(cursor.start,cursor.end);
            field.scrollTop=cursor.scroll;
          });
        }
      }
    });
    if(seen.size && !document.hidden && (!staff||section.matches('.active')))void readAll(s,ctx);
  }
  const style=document.createElement('style');
  style.textContent=`@layer jjGroupNotes {
    .jj-gn{--gn-ink:#162c45;--gn-detail:#45576e;--gn-rule:#b7c7d5;--gn-field:#fff;--gn-panel:#f4f7fa;--gn-warn:#932d1a;
      display:grid!important;grid-template-columns:minmax(0,1fr);gap:6px 14px;padding:8px 14px 10px;min-width:0;box-sizing:border-box;
      color:var(--gn-ink)!important;background:var(--gn-panel)!important;border-bottom:1px solid var(--gn-rule)!important}
    html[data-preview-theme=night] #selections .jj-gn,.jj-customer-view[data-customer-theme=night] .jj-gn{
      --gn-ink:#f6f9fd;--gn-detail:#bfd0e0;--gn-rule:#688199;--gn-field:#12273b;--gn-panel:#1b344c;--gn-warn:#ffc1ad}
    .jj-gn-staff{grid-template-columns:repeat(2,minmax(0,1fr))}
    .jj-gn .jj-gn-col{min-width:0}
    .jj-gn .jj-gn-label{display:flex!important;align-items:center;flex-wrap:wrap;gap:3px 6px;
      color:var(--gn-ink)!important;font:700 13px/17px system-ui!important;margin:0 0 5px!important}
    .jj-gn .jj-gn-label svg{width:15px;height:15px;stroke:currentColor;stroke-width:1.6;fill:none;stroke-linecap:round;stroke-linejoin:round}
    .jj-gn .jj-gn-label span{font:500 12px/17px system-ui!important;color:var(--gn-detail)!important}
    .jj-gn .jj-gn-label [data-note-saved]{color:var(--gn-ink)!important;font-weight:700!important;margin-left:auto}
    .jj-gn :is(textarea,[data-home-text]){display:block!important;box-sizing:border-box!important;
      width:100%!important;min-width:0!important;max-width:100%!important;min-height:36px!important;max-height:145px!important;
      font:400 14px/20px system-ui!important;letter-spacing:normal!important;text-align:left!important;text-transform:none!important;
      color:var(--gn-ink)!important;background:var(--gn-field)!important;white-space:pre-wrap;overflow-wrap:anywhere;
      margin:0!important;padding:7px 10px!important;border:1px solid var(--gn-rule)!important;border-radius:8px!important;
      overflow:auto;field-sizing:content}
    .jj-gn textarea{resize:vertical}
    .jj-gn [data-home-text].jj-gn-empty,.jj-gn textarea::placeholder{color:var(--gn-detail)!important;opacity:1}
    .jj-gn textarea:focus{outline:2px solid #ba974b!important;outline-offset:1px}
    .jj-gn [data-note-actions]{display:flex!important;gap:7px;align-items:center;justify-content:flex-end;flex-wrap:wrap;grid-column:1/-1}
    .jj-gn [data-note-status]{flex:1 1 200px;color:var(--gn-warn)!important;white-space:pre-wrap;overflow-wrap:anywhere;
      font:600 14px/1.4 system-ui!important;max-height:150px;overflow:auto}
    .jj-gn button{display:inline-flex!important;align-items:center;justify-content:center;min-width:0!important;width:auto!important;
      padding:6px 12px!important;min-height:34px!important;border-radius:8px!important;margin:0!important;
      background:var(--gn-field)!important;color:var(--gn-ink)!important;font:650 14px/1.3 system-ui!important;
      border:1px solid var(--gn-rule)!important;cursor:pointer}
    .jj-gn button[data-note-save]{background:#dabb75!important;border-color:#bb964b!important;color:#102336!important}
    .jj-gn button[data-note-reload]{margin-top:5px!important}
    .jj-gn button:disabled{opacity:.65;cursor:wait}
    .jj-gn [hidden],.jj-gn [data-note-status]:empty{display:none!important}
    @media(max-width:780px),(pointer:coarse){
      .jj-gn{padding:9px 10px 11px}
      .jj-gn :is(textarea,[data-home-text]){font-size:16px!important;min-height:42px!important;line-height:22px!important;padding:9px 10px!important}
      .jj-gn button{min-height:42px!important}
    }
    @media(max-width:660px){.jj-gn-staff{grid-template-columns:minmax(0,1fr);row-gap:9px}}
    @media print{.jj-gn{display:none!important}}
  }`;
  document.head.append(style);
  window.JJGroupNotes={beforeRender,mount,forget,pending,poll,invalidate};
  const check=()=>roots().forEach(mount);
  if(section)new MutationObserver(()=>mount(section)).observe(section,{attributes:true,attributeFilter:['class']});
  window.addEventListener('beforeunload',e=>{if(pending()){e.preventDefault();e.returnValue='';}});
  window.addEventListener('focus',check);
  // While a contractor leaves Selections open, pick up new customer notes
  // without re-rendering the product list or touching private drafts.
  if(section)setInterval(()=>{
    if(document.hidden || !section.matches('.active') || !section.querySelector('[data-group-notes]'))return;
    const ctx=context(section);
    if(ctx)void readAll(session(ctx.key),ctx);
  },60000);
  if(guest)window.addEventListener('hashchange',()=>{if(!context(null))forget();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  check();
})();

