-- Additive support for optional TSNU notes. Run before publishing the client.
-- Does not rewrite checklists, change device permissions or move stock.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
alter table public.tsnu_shift_sessions add column if not exists checklist_notes jsonb;

create or replace function public.submit_tsnu_checklist_with_notes(p_shift_id uuid,p_answers jsonb,p_notes jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_shift public.tsnu_shift_sessions%rowtype;v_result jsonb;
begin
 select * into v_shift from public.tsnu_shift_sessions where id=p_shift_id for update;
 if not found or auth.uid() is null or v_shift.user_id is distinct from auth.uid() then raise exception 'INVALID_OPEN_SHIFT'; end if;
 if p_notes is null or jsonb_typeof(p_notes)<>'object' or p_answers is null or jsonb_typeof(p_answers)<>'object'
 then raise exception 'INVALID_CHECKLIST_NOTES'; end if;
 if exists(select 1 from jsonb_each(p_notes) n where jsonb_typeof(n.value)<>'string'
   or length(n.value#>>'{}')>50 or (p_answers->>n.key) is distinct from 'issue')
 then raise exception 'INVALID_CHECKLIST_NOTES'; end if;
 -- A retry must match exactly. Never append notes to an already accepted old submission.
 if v_shift.checklist_answers is not null and coalesce(v_shift.checklist_notes,'{}'::jsonb)<>p_notes
 then raise exception 'CHECKLIST_ALREADY_SUBMITTED'; end if;
 -- Keep every validation of the installed submit implementation (including B1103 and recovery).
 v_result:=public.submit_tsnu_checklist(p_shift_id,p_answers);
 if v_result->>'checklist_submitted_at' is null then raise exception 'CHECKLIST_CONFIRMATION_MISSING'; end if;
 if v_shift.checklist_answers is null then
  update public.tsnu_shift_sessions set checklist_notes=p_notes where id=p_shift_id;
 end if;
 return v_result || jsonb_build_object('checklist_notes',p_notes);
end $$;
revoke all on function public.submit_tsnu_checklist_with_notes(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.submit_tsnu_checklist_with_notes(uuid,jsonb,jsonb) to authenticated;

-- Preserve the installed report permission checks and existing report fields.
do $$
declare d text;patched text;
begin
 d:=pg_get_functiondef('public.get_tsnu_report_data(text,text,date,date)'::regprocedure);
 if position('''checklist_notes''' in d)=0 then
  patched:=replace(d,'''checklist_answers'',s.checklist_answers','''checklist_answers'',s.checklist_answers,''checklist_notes'',s.checklist_notes');
  if patched=d then raise exception 'TSNU_REPORT_DEFINITION_REVIEW_REQUIRED'; end if;
  execute patched;
 end if;
end $$;
select true as checklist_notes_tsnu_ready,
 position('''checklist_notes''' in pg_get_functiondef('public.get_tsnu_report_data(text,text,date,date)'::regprocedure))>0 as checklist_notes_reports_ready;
commit;
