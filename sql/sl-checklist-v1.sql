-- SL: infraestructura aditiva. Ejecutar completo antes de publicar.
-- No modifica existencias, permisos, asignaciones ni checklists iniciados.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create table if not exists public.sl_checklist_submissions (
 id uuid primary key,
 lot text not null,zone text not null,unit text not null,
 vehicle_label text not null check(vehicle_label ~ '^[0-9]{4}$'),
 guard_code text not null,guard_started_at timestamptz not null,
 template_version text not null,items jsonb not null,
 submitted_by uuid not null references auth.users(id),
 submitted_at timestamptz not null default clock_timestamp(),
 unique(lot,unit,guard_code,vehicle_label)
);
create index if not exists sl_checklist_scope_date on public.sl_checklist_submissions(lot,zone,guard_started_at);
alter table public.sl_checklist_submissions enable row level security;
revoke all on public.sl_checklist_submissions from public,anon,authenticated;

-- Catálogo versionado: conserva la versión anterior en futuras ampliaciones.
create or replace function app_private.sl_checklist_catalog_v1()
returns jsonb language sql immutable set search_path='' as $catalog$
 select '[{"id":"sl-cabina:sl-cabina-chalecos","label":"Chalecos reglamentarios de señalización de tráfico · 2 unidades","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-cascos","label":"Cascos de la talla de la dotación · 2 unidades","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-linterna","label":"Linterna con protección de luz y cono de señalización · 1 unidad","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-guantes-espacio","label":"Espacio para cajas de guantes de las tallas S, M y L · 1 unidad","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-luz-mapas","label":"Luz de lectura de mapas","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-antipinchazos","label":"Kit antipinchazos","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-cadenas","label":"Cadenas de nieve","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-alfombrillas","label":"Alfombrillas de goma","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-senalizacion","label":"Triángulos / luz V16","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-cabina:sl-cabina-tomas","label":"Tomas de corriente de 12 V tipo USB-C","section":"CABINA DELANTERA · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-extintor","label":"Extintor · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-co","label":"Detector de monóxido de carbono · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-oxigeno-5","label":"Botellas de oxígeno de 5 L con sus soportes · 2 unidades","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-oxigeno-10","label":"Botellas de oxígeno de 10 L con sus soportes · 2 unidades","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-mampara","label":"Mampara de privacidad · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-balizamiento","label":"Cinta de balizamiento con su soporte · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-anclaje","label":"Cintas de anclaje al suelo técnico y bolsa de almacenamiento · 4 unidades","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-monitor","label":"Monitor-desfibrilador multiparamétrico USVB, con cables, parches adulto/pediátrico y soporte de carga · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-soporte-respirador","label":"Soporte de carga para respirador · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-usb","label":"Conectores USB-C · 4 unidades","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-tomas-12","label":"Tomas de 12 V · 3 unidades","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-tomas-220","label":"Tomas de 220 V · 3 unidades","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-posterior:sl-posterior-mochila","label":"Mochila SVB · 1 unidad","section":"CABINA POSTERIOR · Equipamiento y accesorios"},{"id":"sl-constantes:sl-constantes-glucemia","label":"Medidor de glucemia capilar con tiras reactivas · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-lancetas","label":"Lancetas de glucemia de un solo uso · 10 unidades","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-termometro-digital","label":"Termómetro digital · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-termometro-infrarrojos","label":"Termómetro de infrarrojos · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-linterna-pupilar","label":"Linterna pupilar de diagnóstico · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-oximetro","label":"Oxímetro portátil · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-tensiometro","label":"Tensiómetro automático portátil · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-esfigmomanometro","label":"Esfigmomanómetro manual con manguitos neonatal a obeso (10 a 55 cm) · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-fonendoscopio","label":"Fonendoscopio · 1 unidad","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-quirurgicas","label":"Mascarillas quirúrgicas · 3 unidades","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-constantes:sl-constantes-ffp2","label":"Mascarillas FFP2 · 2 unidades","section":"MOCHILA SVB · Bolsa de constantes vitales"},{"id":"sl-mascarillas:sl-mascarillas-venturi-adulto","label":"Mascarilla tipo Venturi de adulto · 1 unidad","section":"MOCHILA SVB · Bolsa de mascarillas de oxígeno"},{"id":"sl-mascarillas:sl-mascarillas-venturi-pediatrica","label":"Mascarilla tipo Venturi pediátrica · 1 unidad","section":"MOCHILA SVB · Bolsa de mascarillas de oxígeno"},{"id":"sl-mascarillas:sl-mascarillas-concentracion-adulto","label":"Mascarilla de alta concentración de adulto · 1 unidad","section":"MOCHILA SVB · Bolsa de mascarillas de oxígeno"},{"id":"sl-mascarillas:sl-mascarillas-concentracion-pediatrica","label":"Mascarilla de alta concentración pediátrica · 1 unidad","section":"MOCHILA SVB · Bolsa de mascarillas de oxígeno"},{"id":"sl-mascarillas:sl-mascarillas-alargadera","label":"Alargadera tubular de oxígeno · 1 unidad","section":"MOCHILA SVB · Bolsa de mascarillas de oxígeno"},{"id":"sl-resucitacion-adulto:sl-resucitacion-adulto-balon","label":"Balón resucitador de adulto reutilizable (volumen recomendado máximo: 1300 ml) · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación de adulto"},{"id":"sl-resucitacion-adulto:sl-resucitacion-adulto-mascarillas","label":"Kit de mascarillas faciales transparentes de silicona reutilizables, números 2, 3/4, 5 y 6 · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación de adulto"},{"id":"sl-resucitacion-adulto:sl-resucitacion-adulto-canulas","label":"Kit de cánulas orofaríngeas: 80 mm (n.º 2), 90 mm (n.º 3), 100 mm (n.º 4) y 110 mm (n.º 5) · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación de adulto"},{"id":"sl-resucitacion-adulto:sl-resucitacion-adulto-reservorio","label":"Bolsa reservorio de oxígeno (volumen recomendado máximo: 1700 ml) · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación de adulto"},{"id":"sl-resucitacion-adulto:sl-resucitacion-adulto-valvula","label":"Válvula unidireccional con posibilidad de conectar válvula PEEP · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación de adulto"},{"id":"sl-resucitacion-adulto:sl-resucitacion-adulto-alargadera","label":"Alargadera de oxígeno · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación de adulto"},{"id":"sl-resucitacion-neonatal:sl-resucitacion-neonatal-balon","label":"Balón resucitador pediátrico (volumen recomendado máximo: 300 ml) · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación neonatal"},{"id":"sl-resucitacion-neonatal:sl-resucitacion-neonatal-mascarillas","label":"Kit de mascarillas faciales transparentes de silicona reutilizables, números 0 y A0 · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación neonatal"},{"id":"sl-resucitacion-neonatal:sl-resucitacion-neonatal-canulas","label":"Kit de cánulas orofaríngeas: 50 mm (n.º 00), 60 mm (n.º 0), 70 mm (n.º 1) y 80 mm (n.º 2) · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación neonatal"},{"id":"sl-resucitacion-neonatal:sl-resucitacion-neonatal-reservorio","label":"Bolsa reservorio de oxígeno (volumen recomendado máximo: 1500 ml) · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación neonatal"},{"id":"sl-resucitacion-neonatal:sl-resucitacion-neonatal-valvula","label":"Válvula unidireccional con posibilidad de conectar válvula PEEP · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación neonatal"},{"id":"sl-resucitacion-neonatal:sl-resucitacion-neonatal-alargadera","label":"Alargadera de oxígeno · 1 unidad","section":"MOCHILA SVB · Bolsa de resucitación neonatal"},{"id":"sl-trauma:sl-trauma-mantas","label":"Mantas térmicas · 2 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-galla","label":"Talla estéril · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-gasas-grandes","label":"Gasas estériles grandes · 6 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-gasas-pequenas","label":"Gasas estériles pequeñas · 20 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-vendas","label":"Vendas elásticas · 2 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-gel","label":"Bolsa de gel instantáneo · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-capelina","label":"Malla tipo capelina para heridas en la cabeza · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-empapador","label":"Empapador absorbente · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-esparadrapo","label":"Esparadrapo hipoalergénico de plástico de 2,5 cm · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-sutura-12","label":"Sutura cutánea de papel de 100 × 12 mm · 2 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-sutura-6","label":"Sutura cutánea de papel de 100 × 6 mm · 2 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-suero-100","label":"Suero fisiológico de irrigación de 100 ml · 2 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-suero-10","label":"Suero fisiológico de 10 ml · 5 unidades","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-clorhexidina","label":"Clorhexidina acuosa al 2% · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-hombro","label":"Inmovilizador de hombro · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-pinzas","label":"Pinzas estériles de un solo uso, no de plástico · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-tijeras-esteriles","label":"Tijeras estériles de un solo uso, no de plástico · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-trauma:sl-trauma-tijeras-ropa","label":"Tijeras para cortar ropa · 1 unidad","section":"MOCHILA SVB · Bolsa de trauma"},{"id":"sl-otros-mochila:sl-otros-mochila-agujas","label":"Contenedor de agujas pequeño · 1 unidad","section":"MOCHILA SVB · Otros materiales"},{"id":"sl-otros-mochila:sl-otros-mochila-jabon","label":"Jabón antiséptico para manos de 100 ml · 1 unidad","section":"MOCHILA SVB · Otros materiales"},{"id":"sl-otros-mochila:sl-otros-mochila-vomito","label":"Bolsa de vómito · 1 unidad","section":"MOCHILA SVB · Otros materiales"},{"id":"sl-otros-mochila:sl-otros-mochila-basura","label":"Bolsa de basura · 1 unidad","section":"MOCHILA SVB · Otros materiales"},{"id":"sl-otros-mochila:sl-otros-mochila-residuos","label":"Bolsa de residuos tipo II · 1 unidad","section":"MOCHILA SVB · Otros materiales"},{"id":"sl-comunicaciones:sl-comunicaciones-movil","label":"Teléfono móvil corporativo · 1 unidad","section":"COMUNICACIONES · Equipamiento de comunicación"},{"id":"sl-comunicaciones:sl-comunicaciones-tableta","label":"Tableta electrónica corporativa · 1 unidad","section":"COMUNICACIONES · Equipamiento de comunicación"},{"id":"sl-comunicaciones:sl-comunicaciones-pc","label":"PC embarcado · 1 unidad","section":"COMUNICACIONES · Equipamiento de comunicación"},{"id":"sl-comunicaciones:sl-comunicaciones-tetra-movil","label":"Terminal de radiocomunicación TETRA móvil del vehículo · 1 unidad","section":"COMUNICACIONES · Equipamiento de comunicación"},{"id":"sl-comunicaciones:sl-comunicaciones-tetra-portatil","label":"Terminal de radiocomunicación TETRA portátil · 1 unidad","section":"COMUNICACIONES · Equipamiento de comunicación"},{"id":"sl-logistico:sl-logistico-plataforma","label":"Plataforma elevadora posterior retráctil, plegable o equivalente (capacidad mínima: 250 kg) · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-contenedor","label":"Contenedor o jaula rodante para transporte y despliegue de material sanitario o logístico · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-incubadora","label":"Incubadora · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-ima","label":"Kit IMA · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-ganchos","label":"Sujeciones tipo gancho con extremos protegidos para bolsas IMA desplegables · 2 unidades","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-foco","label":"Foco de iluminación portátil con batería integrada · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-conos","label":"Conos de señalización · 4 unidades","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-nevera","label":"Nevera eléctrica portátil · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-baterias","label":"Estación de carga con baterías externas (power banks) · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-pizarra","label":"Pizarra magnética plegable · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-carpa","label":"Carpa plegable de 4 × 6 m con contrapesos de 20 kg cada uno · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-camillas","label":"Camillas plegables · 4 unidades","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"},{"id":"sl-logistico:sl-logistico-tripode","label":"Trípode plegable metálico inoxidable para señal reflectante cuadrada de 60 × 60 cm · 1 unidad","section":"SOPORTE LOGÍSTICO Y SANITARIO · Equipamiento de soporte"}]'::jsonb;
$catalog$;
revoke all on function app_private.sl_checklist_catalog_v1() from public,anon,authenticated;

create or replace function public.submit_sl_checklist(
 p_id uuid,p_guard_code text,p_vehicle_label text,p_guard_started_at timestamptz,
 p_template_version text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.device_authorizations%rowtype;r public.sl_checklist_submissions%rowtype;
 z text;local_start timestamp;guard_end timestamptz;received timestamptz:=clock_timestamp();catalog jsonb;
begin
 select a.* into d from public.device_authorizations a
 join public.app_security_config c on c.singleton=true
 where a.user_id=auth.uid() and a.active and a.authorization_version=c.authorization_version
 for share of a;
 if not found then raise exception 'DEVICE_NOT_AUTHORIZED';end if;
 if exists(select 1 from public.auditor_devices where user_id=auth.uid() and active)
 then raise exception 'MOBILE_PROFILE_CONFLICT';end if;
 if d.unit !~* '^SL[0-9]+$' then raise exception 'SL_UNIT_REQUIRED';end if;
 if exists(select 1 from public.device_authorizations a where a.lot=d.lot and a.unit=d.unit and a.active and a.user_id<>d.user_id)
 then raise exception 'MULTIPLE_ACTIVE_DEVICES';end if;
 select w.zone into z from public.unit_warehouse_assignments a join public.warehouses w on w.id=a.warehouse_id
 where a.unit=d.unit and w.lot=d.lot;
 if z is null then raise exception 'UNIT_WAREHOUSE_NOT_CONFIGURED';end if;
 if p_id is null or p_guard_started_at is null or coalesce(p_vehicle_label,'') !~ '^[0-9]{4}$'
 or coalesce(p_guard_code,'') !~ '^[0-9]{6}$' or p_template_version is distinct from 'sl-material-v1'
 or p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'INVALID_SL_CHECKLIST';end if;
 if jsonb_array_length(p_items)<>92 then raise exception 'INCOMPLETE_SL_CHECKLIST';end if;
 if exists(select 1 from jsonb_array_elements(p_items)x where jsonb_typeof(x)<>'object'
  or coalesce(x->>'status','') not in ('ok','issue') or jsonb_typeof(x->'note') is distinct from 'string'
  or length(x->>'note')>50 or (x->>'status'='ok' and x->>'note'<>''))
 then raise exception 'INCOMPLETE_SL_CHECKLIST';end if;
 select jsonb_agg(x-'status'-'note' order by ord) into catalog from jsonb_array_elements(p_items) with ordinality a(x,ord);
 if catalog is distinct from app_private.sl_checklist_catalog_v1() then raise exception 'INVALID_SL_CATALOG';end if;
 local_start:=p_guard_started_at at time zone 'Europe/Madrid';
 if to_char(local_start,'DDMMYY')<>p_guard_code or extract(hour from local_start) not in (7,8,9)
 or extract(minute from local_start)<>0 or extract(second from local_start)<>0
 then raise exception 'INVALID_SL_GUARD';end if;
 perform pg_advisory_xact_lock(hashtextextended(d.lot||':'||d.unit||':'||p_guard_code||':'||p_vehicle_label,0));
 select * into r from public.sl_checklist_submissions where id=p_id;
 if found then
  if r.submitted_by is distinct from auth.uid() or r.lot<>d.lot or r.zone<>z or r.unit<>d.unit
  or r.vehicle_label<>p_vehicle_label or r.guard_code<>p_guard_code or r.guard_started_at<>p_guard_started_at
  or r.template_version<>p_template_version or r.items<>p_items then raise exception 'SL_SUBMISSION_CONFLICT';end if;
  return to_jsonb(r); -- Respuesta perdida: devuelve el mismo recibo sin duplicarlo, incluso tras el plazo.
 end if;
 if exists(select 1 from public.sl_checklist_submissions where lot=d.lot and unit=d.unit and guard_code=p_guard_code and vehicle_label=p_vehicle_label)
 then raise exception 'SL_CHECKLIST_ALREADY_SUBMITTED';end if;
 guard_end:=(case when extract(hour from local_start)=9 then date_trunc('day',local_start)+interval '21 hours'
 else local_start+interval '1 day' end) at time zone 'Europe/Madrid';
 if received>=guard_end-interval '1 hour' then raise exception 'CHECKLIST_GUARD_EXPIRED';end if;
 if received<p_guard_started_at-interval '1 hour' then raise exception 'CHECKLIST_GUARD_TOO_EARLY';end if;
 insert into public.sl_checklist_submissions(id,lot,zone,unit,vehicle_label,guard_code,guard_started_at,template_version,items,submitted_by,submitted_at)
 values(p_id,d.lot,z,d.unit,p_vehicle_label,p_guard_code,p_guard_started_at,p_template_version,p_items,auth.uid(),received)
 returning * into r;
 return to_jsonb(r);
end $$;
revoke all on function public.submit_sl_checklist(uuid,text,text,timestamptz,text,jsonb) from public,anon;
grant execute on function public.submit_sl_checklist(uuid,text,text,timestamptz,text,jsonb) to authenticated;

-- Reutiliza EXACTAMENTE las comprobaciones de permisos del informe BP instalado.
-- Solo cambia el nombre de la función y la tabla leída; no modifica BP.
do $migration$
declare d text;changed text;signature text;c record;expanded text;
begin
 d:=pg_get_functiondef('public.get_bp_checklists_report(text,text,date,date)'::regprocedure);
 if position('public.admin_can_read_reports_zone(p_zone)' in d)=0
 or position('public.bp_checklist_submissions' in d)=0
 then raise exception 'SL_REPORT_PERMISSION_REVIEW_REQUIRED';end if;
 changed:=replace(replace(d,'public.get_bp_checklists_report(','public.get_sl_checklists_report('),'public.bp_checklist_submissions','public.sl_checklist_submissions');
 if changed=d then raise exception 'SL_REPORT_DEFINITION_REVIEW_REQUIRED';end if;
 execute changed;
 foreach signature in array array['public.submit_vehicle_audit(uuid,text,text,jsonb)','public.begin_mobile_auditor_audit(uuid,integer,text,text,jsonb)'] loop
  d:=pg_get_functiondef(signature::regprocedure);
  if position('''Logística''' in d)=0 then
   changed:=replace(d,'''TSNU'',''SVB'',''SVB 4x4'',''Polivalente''','''TSNU'',''SVB'',''SVB 4x4'',''Polivalente'',''Logística''');
   if changed=d then raise exception 'SL_AUDIT_DEFINITION_REVIEW_REQUIRED: %',signature;end if;
   execute changed;
  end if;
 end loop;
 for c in select conrelid::regclass as relation,conname,pg_get_constraintdef(oid) as definition from pg_constraint
 where conrelid in ('public.supervisor_vehicle_audits'::regclass,'public.auditor_audit_drafts'::regclass)
 and contype='c' and pg_get_constraintdef(oid) like '%checklist_type%' loop
  if position('Logística' in c.definition)>0 then continue;end if;
  expanded:=replace(c.definition,'''Polivalente''::text','''Polivalente''::text, ''Logística''::text');
  if expanded=c.definition then raise exception 'SL_AUDIT_CONSTRAINT_REVIEW_REQUIRED';end if;
  execute format('alter table %s drop constraint %I',c.relation,c.conname);
  execute format('alter table %s add constraint %I %s',c.relation,c.conname,expanded);
 end loop;
end $migration$;
revoke all on function public.get_sl_checklists_report(text,text,date,date) from public,anon;
grant execute on function public.get_sl_checklists_report(text,text,date,date) to authenticated;
select to_regprocedure('public.submit_sl_checklist(uuid,text,text,timestamptz,text,jsonb)') is not null as sl_units_ready,
 to_regprocedure('public.get_sl_checklists_report(text,text,date,date)') is not null as sl_reports_ready,
 position('''Logística''' in pg_get_functiondef('public.begin_mobile_auditor_audit(uuid,integer,text,text,jsonb)'::regprocedure))>0 as sl_auditors_ready,
 jsonb_array_length(app_private.sl_checklist_catalog_v1())=92 as sl_catalog_ready;
commit;
