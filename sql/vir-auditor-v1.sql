-- VIR en las auditorías independientes de supervisor y auditor nombrado.
-- Aditivo: no reescribe auditorías, checklists, consumos ni permisos existentes.
-- Ejecutar después de supervisor-vehicle-audits-v1.sql, svb-variants-v1.sql y sl-checklist-v1.sql.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $migration$
declare
  signature text;
  definition text;
  changed text;
  c record;
  expanded text;
begin
  foreach signature in array array[
    'public.submit_vehicle_audit(uuid,text,text,jsonb)',
    'public.begin_mobile_auditor_audit(uuid,integer,text,text,jsonb)'
  ] loop
    begin
      definition:=pg_get_functiondef(signature::regprocedure);
    exception when undefined_function then
      raise exception 'VIR_AUDIT_FUNCTION_NOT_FOUND: %',signature;
    end;
    if position('''VIR''' in definition)=0 then
      -- El servidor pot haver estat actualitzat per les migracions SVB/SL.
      -- Fem servir substitucions literals per evitar problemes d'escapament
      -- quan el SQL es copia a l'editor de Supabase.
      changed:=replace(
        definition,
        'p_type not in (''TSNU'',''SVB'',''SVB 4x4'',''Polivalente'',''Logística'')',
        'p_type not in (''TSNU'',''SVB'',''SVB 4x4'',''Polivalente'',''Logística'',''VIR'')'
      );
      if changed=definition then
        changed:=replace(
          definition,
          'p_type not in (''TSNU'',''SVB'')',
          'p_type not in (''TSNU'',''SVB'',''VIR'')'
        );
      end if;
      if changed=definition or position('''VIR''' in changed)=0 then
        raise exception 'VIR_AUDIT_DEFINITION_REVIEW_REQUIRED: %',signature;
      end if;
      execute changed;
    end if;
  end loop;

  for c in
    select conrelid::regclass as relation,conname,pg_get_constraintdef(oid) as definition
    from pg_constraint
    where conrelid='public.supervisor_vehicle_audits'::regclass
      and contype='c'
      and pg_get_constraintdef(oid) like '%checklist_type%'
  loop
    if position('VIR' in c.definition)>0 then continue; end if;
    expanded:=replace(c.definition,'''Logística''::text','''Logística''::text, ''VIR''::text');
    if expanded=c.definition then
      expanded:=replace(c.definition,'''Polivalente''::text','''Polivalente''::text, ''VIR''::text');
    end if;
    if expanded=c.definition then
      expanded:=replace(c.definition,'''SVB''::text','''SVB''::text, ''VIR''::text');
    end if;
    if expanded=c.definition then raise exception 'VIR_AUDIT_CONSTRAINT_REVIEW_REQUIRED'; end if;
    execute format('alter table %s drop constraint %I',c.relation,c.conname);
    execute format('alter table %s add constraint %I %s',c.relation,c.conname,expanded);
  end loop;
end $migration$;

select
  position('''VIR''' in pg_get_functiondef('public.submit_vehicle_audit(uuid,text,text,jsonb)'::regprocedure))>0 as supervisor_vir_audits_ready,
  position('''VIR''' in pg_get_functiondef('public.begin_mobile_auditor_audit(uuid,integer,text,text,jsonb)'::regprocedure))>0 as auditor_vir_audits_ready,
  exists(select 1 from pg_constraint where conrelid='public.supervisor_vehicle_audits'::regclass and contype='c' and pg_get_constraintdef(oid) like '%VIR%') as vir_audit_constraint_ready;
commit;
