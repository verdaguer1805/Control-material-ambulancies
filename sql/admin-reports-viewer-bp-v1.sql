-- Restore the existing reports-only role's BP export access.
-- Does not change codes, sessions, stock, devices, submissions or shared write permissions.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
do $fix$
declare
 target regprocedure := to_regprocedure('public.get_bp_checklists_report(text,text,date,date)');
 definition text;
 old_guard text := 'public.admin_can_access_zone(p_zone)';
 new_guard text := 'public.admin_can_read_reports_zone(p_zone)';
begin
 if target is null or to_regprocedure('public.admin_can_read_reports_zone(text)') is null then
  raise exception 'REPORT_PERMISSION_DEPENDENCY_MISSING';
 end if;
 definition := pg_get_functiondef(target);
 if position(old_guard in definition)>0 then
  if (length(definition)-length(replace(definition,old_guard,'')))/length(old_guard)<>1
   or position(new_guard in definition)>0 then
   raise exception 'BP_REPORT_PERMISSION_REVIEW_REQUIRED';
  end if;
  execute replace(definition,old_guard,new_guard);
 elsif position(new_guard in definition)=0 then
  raise exception 'BP_REPORT_PERMISSION_REVIEW_REQUIRED';
 end if;
end $fix$;
commit;
select position('public.admin_can_read_reports_zone(p_zone)' in
 pg_get_functiondef('public.get_bp_checklists_report(text,text,date,date)'::regprocedure))>0
 as picornell_bp_reports_ready;
