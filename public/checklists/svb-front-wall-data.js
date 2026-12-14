import {SVB_KIT_SEALS, preserveConfirmedKitSeals} from './svb-kit-seals.js';
export const SVB_FRONT_WALL_SECTIONS = [
  { id: 1, title: "Compartimento 1", items: ["Balón resucitador neonatal con reservorio · 1 unidad", "Mascarilla facial nº 0 · 1 unidad", "Mascarilla facial nº 0A · 1 unidad", "Filtro · 1 unidad", "Alargadera de oxígeno de 2 m · 1 unidad"] },
  { id: 2, title: "Compartimento 2", groups: [
    { title: "Material general", items: ["Soporte de bombas · 1 unidad"] },
    { title: "Kit de quemados", items: ["Compresa estéril Burnshield 10 × 10 cm · 1 unidad", "Compresa estéril Burnshield 20 × 20 cm · 1 unidad", "Bolsa de frío Pack Sport 14 × 19 cm · 1 unidad", "Compresa estéril Burnshield 20 × 45 cm · 1 unidad", "Hidrogel Burnshield 50 ml · 1 unidad", "Venda estéril para quemados 60 × 40 cm · 1 unidad", "Venda elástica cohesiva Vendari 10 cm × 4 m · 1 unidad", "Bolsa azul para kit de quemados · 1 unidad", "Guantes de nitrilo estériles sin polvo · talla L · 1 par"] },
    { title: "Bolsa de resucitación de adulto", items: ["Balón resucitador de adulto con reservorio · 1 unidad", "Mascarilla facial de adulto nº 2 · 1 unidad", "Mascarilla facial de adulto nº 3/4 · 1 unidad", "Mascarilla facial de adulto nº 5 · 1 unidad", "Mascarilla facial de adulto nº 6 · 1 unidad", "Filtro · 1 unidad", "Alargadera de oxígeno de 2 m · 1 unidad"] },
    { title: "Bolsa de reposición del monitor", items: ["Parche de desfibrilación de adulto · 2 unidades", "Parche de desfibrilación pediátrico · 1 unidad", "Electrodos de monitorización adulto/pediátrico · 2 bolsas", "Rasuradora de un solo uso · 1 unidad", "Sensor adulto SpCO · 1 unidad", "Sensor pediátrico SpCO · 1 unidad"] },
    { title: "Bolsa de mascarillas", items: ["Mascarillas quirúrgicas · 10 unidades", "Mascarillas de protección FFP2 · 4 unidades", "Mascarillas de protección FFP3 · 4 unidades"] }
  ] },
  { id: 3, title: "Compartimento 3", items: ["Partes SEM · 1 bloc", "Cargador de 220 V para aspirador · 1 unidad"] },
  { id: 4, title: "Compartimento 4", items: ["Cánula Guedel nº 00 · 2 unidades", "Cánula Guedel nº 0 · 2 unidades", "Cánula Guedel nº 1 · 2 unidades", "Cánula Guedel nº 1,5 · 3 unidades", "Cánula Guedel nº 2 · 3 unidades", "Cánula Guedel nº 3 · 3 unidades", "Cánula Guedel nº 4 · 3 unidades", "Cánula Guedel nº 5 · 3 unidades", "Filtro respiratorio · 2 unidades"] },
  { id: 5, title: "Compartimento 5", items: ["Mascarilla de oxígeno de adulto · 6 unidades", "Mascarilla de oxígeno de adulto con reservorio · 6 unidades"] },
  { id: 6, title: "Compartimento 6", items: ["Mascarilla de oxígeno pediátrica · 2 unidades", "Mascarilla de oxígeno pediátrica con reservorio · 2 unidades", "Alargadera de oxígeno · 5 unidades", "Gafas nasales pediátricas · 1 unidad", "Mascarilla nebulizadora pediátrica · 1 unidad"] },
  { id: 7, title: "Compartimento 7", items: ["Bolsa para vómito · 10 unidades", "Kit de vías · 2 unidades", "Gafas nasales · 4 unidades", "Mascarilla nebulizadora adulta · 1 unidad", "Suero fisiológico 500 ml · 2 unidades"] },
  { id: 8, title: "Compartimento 8", items: ["Suero fisiológico 500 ml · 2 unidades"] },
  { id: 9, title: "Compartimento 9", items: ["Productos de limpieza", "Bomba de vacío manual · 1 unidad"] },
  { id: 10, title: "Maleta de primera intervención", groups: [
    { title: "Ubicación exterior superior", items: ["Contenedor de agujas · 1 unidad", "Gel hidroalcohólico de 100 ml · 1 unidad", "Bolsa para vómito · 1 unidad", "Bolsa de escombros negra · 1 unidad", "Bolsa de residuos GII · 1 unidad", "Manta térmica · 2 unidades"] },
    { title: "Equipo interior", items: ["Termómetro digital · 1 unidad", "Termómetro infrarrojo · 1 unidad", "Esfigmomanómetro manual · 1 unidad", "Manguitos de esfigmomanómetro manual neonatal, pediátrico, adulto y obeso · 1 de cada", "Fonendoscopio de adulto · 1 unidad", "Pulsioxímetro · 1 unidad", "Linterna pupilar · 1 unidad", "Glucómetro · 1 unidad", "Tiras reactivas de glucómetro · 1 bote", "Lanceta de un solo uso · 10 unidades", "Mascarillas quirúrgicas · 3 unidades", "Mascarillas FFP2 · 2 unidades"] },
    { title: "Bolsa de resucitación de adulto", items: ["Balón resucitador de adulto con reservorio · 1 unidad", "Mascarilla facial de adulto nº 2 · 1 unidad", "Mascarilla facial de adulto nº 3/4 · 1 unidad", "Mascarilla facial de adulto nº 5 · 1 unidad", "Mascarilla facial de adulto nº 6 · 1 unidad", "Filtro · 1 unidad", "Alargadera de oxígeno de 2 m · 1 unidad", "Cánula Guedel nº 2 · 1 unidad", "Cánula Guedel nº 3 · 1 unidad", "Cánula Guedel nº 4 · 1 unidad", "Cánula Guedel nº 5 · 1 unidad"] },
    { title: "Bolsa de mascarillas de oxígeno", items: ["Mascarilla de oxígeno de adulto · 1 unidad", "Mascarilla de alta concentración de adulto · 1 unidad", "Mascarilla de oxígeno pediátrica · 1 unidad", "Mascarilla de alta concentración pediátrica · 1 unidad", "Alargadera de oxígeno de 2 m · 1 unidad"] },
    { title: "Bolsa de resucitación neonatal", items: ["Balón resucitador neonatal con reservorio · 1 unidad", "Mascarilla facial nº 0 con orificio · 1 unidad", "Mascarilla facial nº 0 · 1 unidad", "Válvula PEEP · 1 unidad", "Filtro · 1 unidad", "Alargadera de oxígeno de 2 m · 1 unidad", "Cánula Guedel nº 00 · 1 unidad", "Cánula Guedel nº 0 · 1 unidad", "Cánula Guedel nº 1 · 1 unidad", "Cánula Guedel nº 2 · 1 unidad"] },
    { title: "Separador: material para cortar ropa", items: ["Tijeras para cortar ropa · 1 unidad", "Torniquete · 1 unidad"] },
    { title: "Separador: gasas y bolsillos", items: ["Gasas estériles grandes · 10 unidades", "Gasas estériles pequeñas · 20 unidades", "Bolsa de gel instantáneo · 1 unidad", "Sutura cutánea 100 × 6 mm · 2 unidades", "Talla estéril · 1 unidad", "Pinza estéril de un solo uso · 1 unidad", "Tijera estéril de un solo uso · 1 unidad"] },
    { title: "Bolsa de trauma 1", items: ["Esparadrapo hipoalergénico plástico de 2,5 cm · 1 unidad", "Venda elástica · 2 unidades", "Inmovilizador de hombro · 1 unidad", "Venda cohesiva 10 × 10 cm · 1 unidad"] },
    { title: "Bolsa de trauma 2", items: ["Suero fisiológico de irrigación de 100 ml · 4 unidades", "Suero fisiológico de 5 ml · 5 unidades", "Clorhexidina acuosa al 2 % · 1 unidad"] }
  ] },
  { id: 11, title: "Bolsa detrás del Schiller", items: ["Collarines multitalla de adulto · 3 unidades", "Collarines multitalla pediátricos · 2 unidades", "Faja pélvica · 1 unidad"] },
  { id: 12, title: "Material de inmovilización y oxígeno", items: ["Tabla espinal", "Camilla de cuchara", "Botella de oxígeno · 2 unidades"] },
  { id: 13, title: "Schiller", items: ["Prueba diaria de usuario realizada","Electrodos de monitorización · 1 bolsa","Parche de desfibrilación de adulto Schiller · 2 unidades","Parche de desfibrilación pediátrico Schiller · 1 unidad","Rasuradora de un solo uso · 1 unidad","Cable ECG de 4 derivaciones · 1 unidad","Cable ECG de 12 derivaciones · 1 unidad","Cable de pulsioximetría · 1 unidad","Manguito de tensión arterial adulto · 1 unidad","Manguito de tensión arterial pediátrico · 1 unidad","Manguito de tensión arterial para adulto obeso · 1 unidad","Manguito de tensión arterial neonatal · 1 unidad"] }
];

SVB_FRONT_WALL_SECTIONS.find(section=>section.id===2).groups.find(group=>group.title==='Kit de quemados').items.push(SVB_KIT_SEALS.quemados);

export function frontSectionItems(section) { return section.groups ? section.groups.flatMap((group) => group.items) : section.items; }
export const SVB_FRONT_WALL_V1 = SVB_FRONT_WALL_SECTIONS.map(section=>{
  if(section.id===5)return {...section,items:["Mascarilla de oxígeno de adulto · 4 unidades","Mascarilla de oxígeno de adulto con reservorio · 4 unidades"]};
  return section.id===7?{...section,items:['Bolsa para vómito · 10 unidades','Kit de vías · 1 unidad','Gafas nasales · 4 unidades','Mascarilla nebulizadora adulta · 1 unidad']}:section;
});
// Pin by guard and vehicle before the first answer. Never rewrite saved marks/notes.
export function pinSvbFrontVersion(storage,context,vehicle) {
  const scope=`${context.unit}:${context.guardCode}:${vehicle}`;
  const key=`cma_svb_front_version_v1:${context.lot}:${scope}`;
  const saved=storage.getItem(key);
  if(saved!==null){if(!['1','2'].includes(saved))throw new Error('Versión frontal no válida. Las respuestas se conservan.');return Number(saved);}
  const started=['left','front','right','cabin','door'].some(zone=>storage.getItem(`cma_svb_${zone}_${zone==='right'?'zone':'wall'}_mobile_test_v1:${scope}`)!==null)
    ||storage.getItem(`cma_svb_submitted_v1:${scope}`)!==null;
  const version=started?1:2;storage.setItem(key,String(version));return version;
}
export function unitSvbFrontSections(storage,context,vehicle){return pinSvbFrontVersion(storage,context,vehicle)===1?SVB_FRONT_WALL_V1:SVB_FRONT_WALL_SECTIONS;}
export function frontRequiredSections(sections, answers, confirmed) {
  const legacy=Object.hasOwn(answers?.[7]||{},'Kit de vías · 1 unidad')&&!Object.hasOwn(answers?.[7]||{},'Kit de vías · 2 unidades');
  const legacyMasks=Object.hasOwn(answers?.[5]||{},'Mascarilla de oxígeno de adulto · 4 unidades')&&!Object.hasOwn(answers?.[5]||{},'Mascarilla de oxígeno de adulto · 6 unidades');
  return sections.map(section=>legacy&&section.id===7?SVB_FRONT_WALL_V1.find(s=>s.id===7):legacyMasks&&section.id===5?SVB_FRONT_WALL_V1.find(s=>s.id===5):section).map(section=>preserveConfirmedKitSeals(section,answers,confirmed)).filter(section => !section.pendingDefinition && !(confirmed && section.id === 3 && !Object.hasOwn(answers?.[3] || {}, 'Partes SEM · 1 bloc')));
}
export function frontSectionStatus(section, answers) {
  if (section.pendingDefinition) return "undefined";
  const values = frontSectionItems(section).map((item) => answers?.[section.id]?.[item]);
  if (!values.length || !values.every((value) => value === "ok" || value === "issue")) return "pending";
  return values.includes("issue") ? "issue" : "ok";
}
