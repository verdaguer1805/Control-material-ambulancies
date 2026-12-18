-- VIR: catálogo vigente con estructura anidada del compartimento 7.
-- Retira solo la tarjeta de Trueta de Cabina de conducción y conserva
-- identificadores, envíos, stock y respuestas históricas. Es idempotente.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create or replace function app_private.vir_checklist_catalog_v1()
returns jsonb language sql immutable set search_path='' as $catalog$
  select '[
    {"id":"vir-posterior-1-material","label":"Maleta IMA","section":"Parte posterior"},
    {"id":"vir-posterior-2-material","label":"Maleta pediatría","section":"Parte posterior"},
    {"id":"vir-posterior-3-material","label":"Maleta respiratoria","section":"Parte posterior"},
    {"id":"vir-posterior-4-material","label":"Maleta trauma","section":"Parte posterior"},
    {"id":"vir-posterior-5-material","label":"LUCAS","section":"Parte posterior"},
    {"id":"vir-posterior-6-material","label":"Maleta de intervención","section":"Parte posterior"},
    {"id":"vir-posterior-7-schiller","label":"Schiller","section":"Parte posterior"},
    {"id":"vir-posterior-7-respirador","label":"Respirador","section":"Parte posterior"},
    {"id":"vir-posterior-7-aspirador","label":"Aspirador de secreciones","section":"Parte posterior"},
    {"id":"vir-posterior-7-dea","label":"Parches DEA conectados","section":"Parte posterior","group":"Bolsillo central","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-des","label":"Parches DES adulto + pediátrico","section":"Parte posterior","group":"Bolsillo central","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-ecg","label":"Parche ECG","section":"Parte posterior","group":"Bolsillo central","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-gillette","label":"Gillette","section":"Parte posterior","group":"Bolsillo central","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-ecg12","label":"ECG 12 derivaciones","section":"Parte posterior","group":"Bolsillo lateral derecho","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-pulsi","label":"Pulsi","section":"Parte posterior","group":"Bolsillo lateral derecho","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-capno","label":"Sensor capnógrafo","section":"Parte posterior","group":"Bolsillo lateral derecho","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-trueta","label":"Tarjeta acceso Trueta","section":"Parte posterior","group":"Bolsillo lateral derecho","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-manguito-pedi","label":"Manguito pediátrico","section":"Parte posterior","group":"Bolsillo lateral izquierdo","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-manguito-m","label":"Manguito normal talla M","section":"Parte posterior","group":"Bolsillo lateral izquierdo","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-7-manguito-obeso","label":"Manguito obesos","section":"Parte posterior","group":"Bolsillo lateral izquierdo","parent":"vir-posterior-7-schiller"},
    {"id":"vir-posterior-8-impresora","label":"Impresora portátil","section":"Parte posterior"},
    {"id":"vir-posterior-8-analitica","label":"Analítica seca","section":"Parte posterior"},
    {"id":"vir-posterior-8-cargadores","label":"Cargadores","section":"Parte posterior"},
    {"id":"vir-posterior-8-bomba","label":"Bomba de perfusión + soporte","section":"Parte posterior"},
    {"id":"vir-posterior-8-nebulizador","label":"Nebulizador de malla","section":"Parte posterior"},
    {"id":"vir-sillon-1-martillo","label":"Martillo cortacinturones","section":"Detrás del sillón asistencial"},
    {"id":"vir-sillon-1-pata","label":"Pata de cabra","section":"Detrás del sillón asistencial"},
    {"id":"vir-sillon-1-cizalla","label":"Cizalla","section":"Detrás del sillón asistencial"},
    {"id":"vir-asistencial-1-nevera","label":"Nevera","section":"Parte asistencial"},
    {"id":"vir-cabina-1-tarjeta-gasoil","label":"Tarjeta gasoil","section":"Cabina de conducción"},
    {"id":"vir-cabina-2-parte-accidentes","label":"Parte de accidentes","section":"Cabina de conducción"},
    {"id":"vir-cabina-3-hoja-reclamaciones","label":"Hoja de reclamaciones","section":"Cabina de conducción"},
    {"id":"vir-cabina-5-seguro-coche","label":"Seguro del coche","section":"Cabina de conducción"},
    {"id":"vir-cabina-6-certificacion-sanitaria","label":"Certificación sanitaria","section":"Cabina de conducción"},
    {"id":"vir-cabina-7-hoja-limpieza","label":"Hoja de limpieza","section":"Cabina de conducción"},
    {"id":"vir-cabina-8-lote-cono","label":"Linterna + cono","section":"Cabina de conducción"},
    {"id":"vir-cabina-9-baterias-sepura","label":"Baterías Sepura · 2 unidades","section":"Cabina de conducción"},
    {"id":"vir-cabina-10-cargadores","label":"Cargadores · 2 unidades","section":"Cabina de conducción"},
    {"id":"vir-cabina-11-tablet-cargador","label":"Tablet + cargador","section":"Cabina de conducción"},
    {"id":"vir-cabina-12-telefono-unidad","label":"Teléfono de la unidad","section":"Cabina de conducción"}
  ]'::jsonb;
$catalog$;
revoke all on function app_private.vir_checklist_catalog_v1() from public,anon,authenticated;

select
  jsonb_array_length(app_private.vir_checklist_catalog_v1())=40 as vir_catalog_count_ready,
  (select count(*)=11 from jsonb_array_elements(app_private.vir_checklist_catalog_v1()) item where item->>'parent'='vir-posterior-7-schiller') as vir_nested_schiller_ready,
  not exists(select 1 from jsonb_array_elements(app_private.vir_checklist_catalog_v1()) item where item->>'parent' is not null and item->>'parent'<>'vir-posterior-7-schiller') as vir_nested_parent_scope_ready,
  not exists(select 1 from jsonb_array_elements(app_private.vir_checklist_catalog_v1()) item where item->>'id'='vir-cabina-4-tarjeta-trueta') as vir_cabina_trueta_removed;
commit;
