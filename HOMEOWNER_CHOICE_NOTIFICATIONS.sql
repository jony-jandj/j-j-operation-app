-- Restore notifications for the conditional homeowner choose/undo save path.
-- Reuses the existing portal read and notification trigger; no customer data rewrite.
begin;
set local lock_timeout='2s';
do $patch$
declare definition text; original text; anchor text;
begin
 select pg_get_functiondef('public.jj_selection_choose(text,text,text)'::regprocedure) into definition;
 original=definition;
 if strpos(definition,'jj-choice-notifications-v1')>0 then return; end if;
 if strpos(definition,'jj.homeowner_notice_context')>0 then
  raise exception 'Choice notification logic already differs; review before applying';
 end if;
 foreach anchor in array array[
  'all_items jsonb;',
  'all_items=public.jj_portal_items(job)->''items'';',
  'insert into public.jj_homeowner_events(job_id,item_id,payload)',
  'update public.jj_selection_rules_store set completed=false where job_id=job and group_id=g;'
 ] loop
  if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then
   raise exception 'Unexpected choice save version: %',anchor;
  end if;
 end loop;
 if not exists(select 1 from pg_trigger where tgrelid='public.jj_homeowner_events'::regclass
    and tgfoid='public.jj_homeowner_notice()'::regprocedure and tgenabled<>'D')
    or strpos(pg_get_functiondef('public.jj_homeowner_notice()'::regprocedure),'jj.homeowner_notice_context')=0 then
  raise exception 'Expected context-based homeowner notification trigger is unavailable';
 end if;
 definition=replace(definition,'all_items jsonb;','all_items jsonb; notice_portal jsonb;');
 definition=replace(definition,'all_items=public.jj_portal_items(job)->''items'';',
  'notice_portal=public.jj_portal_items(job); all_items=notice_portal->''items'';');
 definition=replace(definition,'insert into public.jj_homeowner_events(job_id,item_id,payload)',$replacement$
 -- jj-choice-notifications-v1: use the already-validated before-state for this exact item.
 perform set_config('jj.homeowner_notice_context',jsonb_build_object(
  'jobId',job,'itemId',p_item,'jobName',notice_portal->>'jobName',
  'selectionGroups',coalesce(notice_portal->'selectionGroups','[]'::jsonb),
  'prior',jsonb_build_object('status',item->>'status','optionGroupId',item->>'optionGroupId','optionGroupTitle',item->>'optionGroupTitle')
 )::text,true);
 insert into public.jj_homeowner_events(job_id,item_id,payload)$replacement$);
 definition=replace(definition,'update public.jj_selection_rules_store set completed=false where job_id=job and group_id=g;',
  'perform set_config(''jj.homeowner_notice_context'','''',true); update public.jj_selection_rules_store set completed=false where job_id=job and group_id=g;');
 execute definition;
end $patch$;
commit;
