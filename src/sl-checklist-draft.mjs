// Versioned source catalogue shared by units, auditors, reference and SQL generation.
// SL is its own checklist, not an alias of SVB or TSNU.
// Source: TSNU.GO.0001, 12/08/26, V02, pages 2-3, visually reviewed.
// No stock mappings, profile changes, photos or invented minimum quantities.
export const SL_CHECKLIST_DRAFT = {
  type: 'Logística',
  label: 'SL · Soporte logístico sanitario',
  version: 'sl-material-draft-v1',
  status: 'catalog-v1',
  source: {document: 'Guia Operativa - Equipament de les unitats SLS.pdf', code: 'TSNU.GO.0001', date: '2026-08-12', revision: 'V02', pages: [2, 3]},
  responseLabels: ['Correcto', 'Incidencia'],
  excluded: ['Objetivo y descripción', 'Distribución territorial y horarios', 'Especificaciones de carrocería y puertas', 'Mensajes del panel de señalización', 'Equipamiento adicional no especificado'],
  questions: [],
};

const section = (id, area, title, sourcePage, rows, extra = {}) => ({
  id: `sl-${id}`, area, title, sourcePage, ...extra,
  items: rows.map(([key, label, quantity, extraItem = {}]) => ({
    id: `sl-${id}-${key}`, label, quantity, sourcePage,
    // null means the source gives no count. Display only Correcto / Incidencia.
    ...extraItem,
  })),
});

export const SL_DRAFT_SECTIONS = [
  section('cabina', 'CABINA DELANTERA', 'Equipamiento y accesorios', 2, [
    ['chalecos', 'Chalecos reglamentarios de señalización de tráfico', 2],
    ['cascos', 'Cascos de la talla de la dotación', 2],
    ['linterna', 'Linterna con protección de luz y cono de señalización', 1],
    ['guantes-espacio', 'Espacio para cajas de guantes de las tallas S, M y L', 1],
    ['luz-mapas', 'Luz de lectura de mapas', null],
    ['antipinchazos', 'Kit antipinchazos', null],
    ['cadenas', 'Cadenas de nieve', null],
    ['alfombrillas', 'Alfombrillas de goma', null],
    ['senalizacion', 'Triángulos / luz V16', null],
    ['tomas', 'Tomas de corriente de 12 V tipo USB-C', null],
  ]),
  section('posterior', 'CABINA POSTERIOR', 'Equipamiento y accesorios', 2, [
    ['extintor', 'Extintor', 1],
    ['co', 'Detector de monóxido de carbono', 1],
    ['oxigeno-5', 'Botellas de oxígeno de 5 L con sus soportes', 2],
    ['oxigeno-10', 'Botellas de oxígeno de 10 L con sus soportes', 2],
    ['mampara', 'Mampara de privacidad', 1],
    ['balizamiento', 'Cinta de balizamiento con su soporte', 1],
    ['anclaje', 'Cintas de anclaje al suelo técnico y bolsa de almacenamiento', 4],
    ['monitor', 'Monitor-desfibrilador multiparamétrico USVB, con cables, parches adulto/pediátrico y soporte de carga', 1],
    ['soporte-respirador', 'Soporte de carga para respirador', 1],
    ['usb', 'Conectores USB-C', 4],
    ['tomas-12', 'Tomas de 12 V', 3],
    ['tomas-220', 'Tomas de 220 V', 3],
    ['mochila', 'Mochila SVB', 1],
  ]),
  section('constantes', 'MOCHILA SVB', 'Bolsa de constantes vitales', 2, [
    ['glucemia', 'Medidor de glucemia capilar con tiras reactivas', 1],
    ['lancetas', 'Lancetas de glucemia de un solo uso', 10],
    ['termometro-digital', 'Termómetro digital', 1],
    ['termometro-infrarrojos', 'Termómetro de infrarrojos', 1],
    ['linterna-pupilar', 'Linterna pupilar de diagnóstico', 1],
    ['oximetro', 'Oxímetro portátil', 1],
    ['tensiometro', 'Tensiómetro automático portátil', 1],
    ['esfigmomanometro', 'Esfigmomanómetro manual con manguitos neonatal a obeso (10 a 55 cm)', 1],
    ['fonendoscopio', 'Fonendoscopio', 1],
    ['quirurgicas', 'Mascarillas quirúrgicas', 3],
    ['ffp2', 'Mascarillas FFP2', 2],
  ], {containerQuantity: 1}),
  section('mascarillas', 'MOCHILA SVB', 'Bolsa de mascarillas de oxígeno', 2, [
    ['venturi-adulto', 'Mascarilla tipo Venturi de adulto', 1],
    ['venturi-pediatrica', 'Mascarilla tipo Venturi pediátrica', 1],
    ['concentracion-adulto', 'Mascarilla de alta concentración de adulto', 1],
    ['concentracion-pediatrica', 'Mascarilla de alta concentración pediátrica', 1],
    ['alargadera', 'Alargadera tubular de oxígeno', 1],
  ], {containerQuantity: 1}),
  section('resucitacion-adulto', 'MOCHILA SVB', 'Bolsa de resucitación de adulto', 2, [
    ['balon', 'Balón resucitador de adulto reutilizable (volumen recomendado máximo: 1300 ml)', 1],
    ['mascarillas', 'Kit de mascarillas faciales transparentes de silicona reutilizables, números 2, 3/4, 5 y 6', 1],
    ['canulas', 'Kit de cánulas orofaríngeas: 80 mm (n.º 2), 90 mm (n.º 3), 100 mm (n.º 4) y 110 mm (n.º 5)', 1],
    ['reservorio', 'Bolsa reservorio de oxígeno (volumen recomendado máximo: 1700 ml)', 1],
    ['valvula', 'Válvula unidireccional con posibilidad de conectar válvula PEEP', 1],
    ['alargadera', 'Alargadera de oxígeno', 1],
  ], {containerQuantity: 1}),
  section('resucitacion-neonatal', 'MOCHILA SVB', 'Bolsa de resucitación neonatal', 2, [
    ['balon', 'Balón resucitador pediátrico (volumen recomendado máximo: 300 ml)', 1],
    ['mascarillas', 'Kit de mascarillas faciales transparentes de silicona reutilizables, números 0 y A0', 1],
    ['canulas', 'Kit de cánulas orofaríngeas: 50 mm (n.º 00), 60 mm (n.º 0), 70 mm (n.º 1) y 80 mm (n.º 2)', 1],
    ['reservorio', 'Bolsa reservorio de oxígeno (volumen recomendado máximo: 1500 ml)', 1],
    ['valvula', 'Válvula unidireccional con posibilidad de conectar válvula PEEP', 1],
    ['alargadera', 'Alargadera de oxígeno', 1],
  ], {containerQuantity: 1}),
  section('trauma', 'MOCHILA SVB', 'Bolsa de trauma', 2, [
    ['mantas', 'Mantas térmicas', 2],
    // Keep the stable key; user clarified the source typo on 2026-12-07.
    ['galla', 'Talla estéril', 1, {sourceClarification: 'Confirmado por el usuario: «galla estèril» equivale a talla estéril.'}],
    ['gasas-grandes', 'Gasas estériles grandes', 6],
    ['gasas-pequenas', 'Gasas estériles pequeñas', 20],
    ['vendas', 'Vendas elásticas', 2],
    ['gel', 'Bolsa de gel instantáneo', 1],
    ['capelina', 'Malla tipo capelina para heridas en la cabeza', 1],
    ['empapador', 'Empapador absorbente', 1],
    ['esparadrapo', 'Esparadrapo hipoalergénico de plástico de 2,5 cm', 1],
    ['sutura-12', 'Sutura cutánea de papel de 100 × 12 mm', 2],
    ['sutura-6', 'Sutura cutánea de papel de 100 × 6 mm', 2],
    ['suero-100', 'Suero fisiológico de irrigación de 100 ml', 2],
    ['suero-10', 'Suero fisiológico de 10 ml', 5],
    ['clorhexidina', 'Clorhexidina acuosa al 2%', 1],
    ['hombro', 'Inmovilizador de hombro', 1],
    ['pinzas', 'Pinzas estériles de un solo uso, no de plástico', 1],
    ['tijeras-esteriles', 'Tijeras estériles de un solo uso, no de plástico', 1],
    ['tijeras-ropa', 'Tijeras para cortar ropa', 1],
  ], {containerQuantity: 1}),
  section('otros-mochila', 'MOCHILA SVB', 'Otros materiales', 2, [
    ['agujas', 'Contenedor de agujas pequeño', 1],
    ['jabon', 'Jabón antiséptico para manos de 100 ml', 1],
    ['vomito', 'Bolsa de vómito', 1],
    ['basura', 'Bolsa de basura', 1],
    ['residuos', 'Bolsa de residuos tipo II', 1],
  ]),
  section('comunicaciones', 'COMUNICACIONES', 'Equipamiento de comunicación', 3, [
    ['movil', 'Teléfono móvil corporativo', 1],
    ['tableta', 'Tableta electrónica corporativa', 1],
    ['pc', 'PC embarcado', 1],
    ['tetra-movil', 'Terminal de radiocomunicación TETRA móvil del vehículo', 1],
    ['tetra-portatil', 'Terminal de radiocomunicación TETRA portátil', 1],
  ]),
  section('logistico', 'SOPORTE LOGÍSTICO Y SANITARIO', 'Equipamiento de soporte', 3, [
    ['plataforma', 'Plataforma elevadora posterior retráctil, plegable o equivalente (capacidad mínima: 250 kg)', 1],
    ['contenedor', 'Contenedor o jaula rodante para transporte y despliegue de material sanitario o logístico', 1],
    ['incubadora', 'Incubadora', 1, {sourceClarification: 'Confirmado por el usuario el 07/12/2026: dotación permanente a bordo.'}],
    ['ima', 'Kit IMA', 1, {sourceClarification: 'Confirmado por el usuario el 07/12/2026: dotación permanente a bordo.'}],
    ['ganchos', 'Sujeciones tipo gancho con extremos protegidos para bolsas IMA desplegables', 2],
    ['foco', 'Foco de iluminación portátil con batería integrada', 1],
    ['conos', 'Conos de señalización', 4],
    ['nevera', 'Nevera eléctrica portátil', 1],
    ['baterias', 'Estación de carga con baterías externas (power banks)', 1],
    ['pizarra', 'Pizarra magnética plegable', 1],
    ['carpa', 'Carpa plegable de 4 × 6 m con contrapesos de 20 kg cada uno', 1],
    ['camillas', 'Camillas plegables', 4],
    ['tripode', 'Trípode plegable metálico inoxidable para señal reflectante cuadrada de 60 × 60 cm', 1],
  ]),
];

export const slDraftItemLabel = item => item.quantity === null ? item.label
  : `${item.label} · ${item.quantity} ${item.quantity === 1 ? 'unidad' : 'unidades'}`;
