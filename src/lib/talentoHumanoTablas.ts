/* ---------------------------------------------------------------------
   LAS TABLAS Y CASILLAS DE TALENTO HUMANO, DESCRITAS UNA SOLA VEZ

   Incluye las 32 casillas reales del Excel de Personal organizadas en
   vistas cortas por tema para llenar sin cansar la vista, más listas de
   opciones frecuentes y todas las columnas visibles en las demás hojas.
   --------------------------------------------------------------------- */

export type TipoCampo =
  | "texto"
  | "textarea"
  | "numero"
  | "dinero"
  | "fecha"
  | "siNo"
  | "area"
  | "mes"
  | "cursoFecha";

export type GrupoEmpleado =
  | "fijo"
  | "cargo"
  | "salario"
  | "seguridad"
  | "personal"
  | "emergencia";

export type VistaEmpleadosId =
  | "cargo"
  | "salario"
  | "seguridad"
  | "personal"
  | "emergencia"
  | "todo";

export const VISTAS_EMPLEADOS: {
  id: VistaEmpleadosId;
  etiqueta: string;
  descripcion: string;
}[] = [
  { id: "cargo", etiqueta: "Cargo y Sede", descripcion: "Área, cargo, sede, contrato, ingreso y estado" },
  { id: "salario", etiqueta: "Salario y Banco", descripcion: "Salario base, auxilio, total automático y banco" },
  { id: "seguridad", etiqueta: "Seguridad Social", descripcion: "EPS, pensión, cesantías y plan complementario" },
  { id: "personal", etiqueta: "Datos Personales", descripcion: "Nacimiento, edad, hijos, contacto y estudios" },
  { id: "emergencia", etiqueta: "Emergencia y Transporte", descripcion: "Contacto de emergencia y movilidad" },
  { id: "todo", etiqueta: "Ver todas (32)", descripcion: "Sábana completa con todas las casillas del Excel" },
];

export const MESES_NOMBRES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export const OPCIONES_TH = {
  sedes: ["Sede 1", "Sede 2", "Sede administrativa", "Ambas sedes"],
  contratos: ["PLANTA", "FIJO", "OPS", "APRENDIZ", "PASANTE"],
  sexos: ["F", "M"],
  estadosCiviles: [
    "Soltero(a)",
    "Casado(a)",
    "Unión Libre",
    "Divorciado(a)",
    "Separado(a)",
    "Viudo(a)",
  ],
  estudios: ["Bachiller", "Tecnico", "Tecnologo", "Profesional", "Post-grado"],
  bancos: ["Davivienda", "Bancolombia", "Banco de Bogota", "BBVA", "No Registra"],
  pensiones: ["Protección", "Porvenir", "Colpensiones", "Colfondos", "NA", "No Registra"],
  cesantias: [
    "Protección",
    "Porvenir",
    "Colfondos",
    "FNA",
    "Fondo Nacional Del Ahorro",
    "Colpensiones",
    "NA",
    "No Registra",
  ],
  eps: [
    "EPS Sura",
    "Sura",
    "Salud Total",
    "Sanitas",
    "Mutual Ser",
    "Nueva EPS",
    "Coosalud",
    "Eps Familiar De Colombia",
    "Sanidad Naval",
    "Sanidad ejercito",
    "NA",
    "No Registra",
  ],
  transportes: [
    "Carro propio",
    "Motocicleta propia",
    "Transporte público (bus, buseta, Transcaribe, etc.)",
    "Taxi / Moto de aplicaciones (Uber, Didi, InDriver, etc.)",
    "Taxi",
    "Bicicleta",
    "Caminando",
  ],
  tiemposLlegada: [
    "Menos de 15 minutos",
    "Entre 15 y 30 minutos",
    "Entre 30 y 45 minutos",
    "Entre 45 y 60 minutos",
    "Más de 1 hora",
  ],
  parentescos: [
    "ESPOSO(A)",
    "PAREJA",
    "MADRE",
    "PADRE",
    "HIJO(A)",
    "HERMANO(A)",
    "TIO(A)",
    "SOBRINO(A)",
    "FAMILIAR",
    "AMIGO(A)",
  ],
  motivosRetiro: [
    "Renuncia Voluntaria",
    "Sin Justa Causa",
    "Terminacion De Contrato",
    "Terminacion Por Periodo De Prueba",
    "Justa Causa",
    "Mutuo Acuerdo",
  ],
  tiposIncapacidad: [
    "ENFERMEDAD GENERAL",
    "LICENCIA DE MATERNIDAD",
    "LICENCIA DE PATERNIDAD",
    "ACCIDENTE DE TRABAJO",
    "ACCIDENTE DE TRANSITO",
  ],
  estadosIncapacidad: ["RADICADA", "PAGADO", "LIQUIDADA", "PENDIENTE", "ANULADA"],
  tiposAccidente: ["Leve", "Moderado", "Grave"],
  estadosCapacitacion: ["Programada", "Ejecutada", "Reprogramada", "Cancelada"],
};

export type Campo = {
  col: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio?: boolean;
  enLista?: boolean;
  ayuda?: string;
  grupo?: GrupoEmpleado;
  opciones?: string[];
  botonesRapidos?: string[];
  anchoMin?: string;
};

export type TablaTH = {
  slug: string;
  tabla: string;
  titulo: string;
  singular: string;
  descripcion: string;
  orden: { col: string; asc: boolean };
  usaAutocompletarEmpleado?: boolean;
  campos: Campo[];
};

export const TABLAS_TH: TablaTH[] = [
  {
    slug: "empleados",
    tabla: "th_empleados",
    titulo: "Personal",
    singular: "colaborador",
    descripcion: "Toda la planta con las 32 casillas del Excel, divididas por bloques cómodos para llenar rápido.",
    orden: { col: "nombre_completo", asc: true },
    campos: [
      {
        col: "nombre_completo",
        etiqueta: "Nombre completo",
        tipo: "texto",
        obligatorio: true,
        enLista: true,
        grupo: "fijo",
        anchoMin: "210px",
      },
      {
        col: "num_documento",
        etiqueta: "Documento",
        tipo: "texto",
        obligatorio: true,
        enLista: true,
        grupo: "fijo",
        anchoMin: "125px",
        ayuda: "Cédula única: conecta automáticamente retiros, ausentismos, incapacidades y cursos.",
      },
      // Bloque 1: Cargo y Sede
      {
        col: "area_id",
        etiqueta: "Proceso / Área",
        tipo: "area",
        enLista: true,
        grupo: "cargo",
        anchoMin: "190px",
      },
      {
        col: "cargo",
        etiqueta: "Cargo",
        tipo: "texto",
        enLista: true,
        grupo: "cargo",
        anchoMin: "190px",
      },
      {
        col: "sede",
        etiqueta: "Sede",
        tipo: "texto",
        enLista: true,
        grupo: "cargo",
        opciones: OPCIONES_TH.sedes,
        botonesRapidos: OPCIONES_TH.sedes,
        anchoMin: "145px",
      },
      {
        col: "tipo_contrato",
        etiqueta: "Tipo de contrato",
        tipo: "texto",
        enLista: true,
        grupo: "cargo",
        opciones: OPCIONES_TH.contratos,
        botonesRapidos: OPCIONES_TH.contratos,
        anchoMin: "130px",
      },
      {
        col: "fecha_ingreso",
        etiqueta: "Fecha de ingreso",
        tipo: "fecha",
        enLista: true,
        grupo: "cargo",
        anchoMin: "138px",
      },
      {
        col: "activo",
        etiqueta: "Activo",
        tipo: "siNo",
        enLista: true,
        grupo: "cargo",
        anchoMin: "86px",
        ayuda: "Se apaga automáticamente cuando registras un retiro.",
      },
      // Bloque 2: Salario y Banco
      {
        col: "salario",
        etiqueta: "Salario",
        tipo: "dinero",
        enLista: true,
        grupo: "salario",
        anchoMin: "138px",
      },
      {
        col: "auxilio_vivienda",
        etiqueta: "Auxilio vivienda",
        tipo: "dinero",
        enLista: true,
        grupo: "salario",
        anchoMin: "138px",
        ayuda: "El Total Salario se suma solo (Salario + Auxilio).",
      },
      {
        col: "banco_cuenta",
        etiqueta: "Banco",
        tipo: "texto",
        enLista: true,
        grupo: "salario",
        opciones: OPCIONES_TH.bancos,
        anchoMin: "145px",
      },
      // Bloque 3: Seguridad Social
      {
        col: "eps",
        etiqueta: "EPS",
        tipo: "texto",
        enLista: true,
        grupo: "seguridad",
        opciones: OPCIONES_TH.eps,
        anchoMin: "160px",
      },
      {
        col: "fondo_pension",
        etiqueta: "Fondo pensión",
        tipo: "texto",
        enLista: true,
        grupo: "seguridad",
        opciones: OPCIONES_TH.pensiones,
        anchoMin: "145px",
      },
      {
        col: "fondo_cesantias",
        etiqueta: "Fondo cesantías",
        tipo: "texto",
        enLista: true,
        grupo: "seguridad",
        opciones: OPCIONES_TH.cesantias,
        anchoMin: "150px",
      },
      {
        col: "plan_complementario",
        etiqueta: "Plan compl.",
        tipo: "siNo",
        enLista: true,
        grupo: "seguridad",
        anchoMin: "95px",
      },
      {
        col: "valor_plan",
        etiqueta: "Valor del plan",
        tipo: "dinero",
        enLista: true,
        grupo: "seguridad",
        anchoMin: "150px",
        ayuda: "Si aplica plan complementario, escribe el valor en pesos o el nombre del plan.",
      },
      // Bloque 4: Datos Personales
      {
        col: "fecha_nacimiento",
        etiqueta: "Fecha nacimiento",
        tipo: "fecha",
        enLista: true,
        grupo: "personal",
        anchoMin: "140px",
      },
      {
        col: "sexo",
        etiqueta: "Sexo",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        opciones: OPCIONES_TH.sexos,
        botonesRapidos: OPCIONES_TH.sexos,
        anchoMin: "82px",
      },
      {
        col: "estado_civil",
        etiqueta: "Estado civil",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        opciones: OPCIONES_TH.estadosCiviles,
        anchoMin: "135px",
      },
      {
        col: "tiene_hijos",
        etiqueta: "Hijos",
        tipo: "siNo",
        enLista: true,
        grupo: "personal",
        anchoMin: "84px",
      },
      {
        col: "num_hijos",
        etiqueta: "N° hijos",
        tipo: "numero",
        enLista: true,
        grupo: "personal",
        anchoMin: "80px",
      },
      {
        col: "telefono",
        etiqueta: "Teléfono",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        anchoMin: "130px",
      },
      {
        col: "email",
        etiqueta: "Correo",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        anchoMin: "200px",
      },
      {
        col: "grado_estudio",
        etiqueta: "Grado estudio",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        opciones: OPCIONES_TH.estudios,
        botonesRapidos: OPCIONES_TH.estudios,
        anchoMin: "130px",
      },
      {
        col: "profesion",
        etiqueta: "Profesión",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        anchoMin: "190px",
      },
      {
        col: "direccion",
        etiqueta: "Dirección",
        tipo: "texto",
        enLista: true,
        grupo: "personal",
        anchoMin: "220px",
      },
      // Bloque 5: Emergencia y Transporte
      {
        col: "contacto_emergencia",
        etiqueta: "Nombre contacto emergencia",
        tipo: "texto",
        enLista: true,
        grupo: "emergencia",
        anchoMin: "190px",
      },
      {
        col: "telefono_emergencia",
        etiqueta: "Tel. emergencia",
        tipo: "texto",
        enLista: true,
        grupo: "emergencia",
        anchoMin: "135px",
      },
      {
        col: "parentesco_emergencia",
        etiqueta: "Parentesco",
        tipo: "texto",
        enLista: true,
        grupo: "emergencia",
        opciones: OPCIONES_TH.parentescos,
        anchoMin: "125px",
      },
      {
        col: "medio_transporte",
        etiqueta: "Medio de transporte",
        tipo: "texto",
        enLista: true,
        grupo: "emergencia",
        opciones: OPCIONES_TH.transportes,
        anchoMin: "210px",
      },
      {
        col: "tiempo_llegada",
        etiqueta: "Tiempo en llegar",
        tipo: "texto",
        enLista: true,
        grupo: "emergencia",
        opciones: OPCIONES_TH.tiemposLlegada,
        anchoMin: "165px",
      },
    ],
  },
  {
    slug: "retiros",
    tabla: "th_retiros",
    titulo: "Retiros",
    singular: "retiro",
    descripcion: "Quién se retiró, cuándo y por qué. Al guardarlo, marca automáticamente inactivo al empleado en Personal.",
    orden: { col: "fecha_retiro", asc: false },
    usaAutocompletarEmpleado: true,
    campos: [
      { col: "num_documento", etiqueta: "Cédula", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "125px" },
      { col: "nombre_completo", etiqueta: "Nombre completo", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "220px" },
      { col: "cargo", etiqueta: "Cargo", tipo: "texto", enLista: true, anchoMin: "180px" },
      { col: "fecha_retiro", etiqueta: "Fecha de retiro", tipo: "fecha", obligatorio: true, enLista: true, anchoMin: "140px" },
      {
        col: "motivo",
        etiqueta: "Motivo de retiro",
        tipo: "texto",
        enLista: true,
        opciones: OPCIONES_TH.motivosRetiro,
        botonesRapidos: ["Renuncia Voluntaria", "Sin Justa Causa", "Terminacion De Contrato"],
        anchoMin: "190px",
      },
    ],
  },
  {
    slug: "ausentismos",
    tabla: "th_ausentismos",
    titulo: "Ausentismos",
    singular: "ausentismo",
    descripcion: "Incapacidades y ausencias: al elegir empleado y fechas calcula los días automáticamente.",
    orden: { col: "fecha_inicio", asc: false },
    usaAutocompletarEmpleado: true,
    campos: [
      { col: "area", etiqueta: "Área", tipo: "texto", enLista: true, anchoMin: "170px" },
      { col: "nombre_completo", etiqueta: "Nombre completo", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "210px" },
      { col: "num_documento", etiqueta: "Documento", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "125px" },
      { col: "fecha_inicio", etiqueta: "Fecha inicio", tipo: "fecha", obligatorio: true, enLista: true, anchoMin: "135px" },
      { col: "fecha_fin", etiqueta: "Fecha fin", tipo: "fecha", enLista: true, anchoMin: "135px" },
      {
        col: "numero_dias",
        etiqueta: "N° días",
        tipo: "numero",
        enLista: true,
        anchoMin: "85px",
        ayuda: "Se calcula solo con las fechas; puedes ajustarlo si la EPS cuenta distinto.",
      },
      { col: "motivo", etiqueta: "Motivo / Diagnóstico", tipo: "texto", enLista: true, anchoMin: "190px" },
      { col: "eps", etiqueta: "EPS", tipo: "texto", enLista: true, opciones: OPCIONES_TH.eps, anchoMin: "145px" },
    ],
  },
  {
    slug: "incapacidades",
    tabla: "th_incapacidades",
    titulo: "Incapacidades (cobro)",
    singular: "incapacidad",
    descripcion: "Seguimiento y recobro a EPS/ARL con las 12 casillas completas del Excel.",
    orden: { col: "fecha_inicio", asc: false },
    usaAutocompletarEmpleado: true,
    campos: [
      { col: "nombre_completo", etiqueta: "Nombre", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "205px" },
      { col: "num_documento", etiqueta: "CC", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "120px" },
      { col: "fondo_salud", etiqueta: "Fondo de salud", tipo: "texto", enLista: true, opciones: OPCIONES_TH.eps, anchoMin: "145px" },
      {
        col: "tipo_incapacidad",
        etiqueta: "Tipo de incapacidad",
        tipo: "texto",
        enLista: true,
        opciones: OPCIONES_TH.tiposIncapacidad,
        botonesRapidos: ["ENFERMEDAD GENERAL", "LICENCIA DE MATERNIDAD"],
        anchoMin: "180px",
      },
      { col: "numero_dias", etiqueta: "Días", tipo: "numero", enLista: true, anchoMin: "76px" },
      { col: "fecha_inicio", etiqueta: "Fecha inicio", tipo: "fecha", enLista: true, anchoMin: "135px" },
      { col: "fecha_fin", etiqueta: "Fecha fin", tipo: "fecha", enLista: true, anchoMin: "135px" },
      { col: "radicado", etiqueta: "Radicado", tipo: "texto", enLista: true, anchoMin: "140px" },
      { col: "valor", etiqueta: "Valor", tipo: "dinero", enLista: true, anchoMin: "135px" },
      {
        col: "estado",
        etiqueta: "Estado",
        tipo: "texto",
        enLista: true,
        opciones: OPCIONES_TH.estadosIncapacidad,
        botonesRapidos: ["RADICADA", "PAGADO", "LIQUIDADA", "PENDIENTE"],
        anchoMin: "125px",
      },
      { col: "fecha_pago", etiqueta: "Fecha de pago", tipo: "fecha", enLista: true, anchoMin: "135px" },
      { col: "comentario", etiqueta: "Comentario", tipo: "texto", enLista: true, anchoMin: "180px" },
    ],
  },
  {
    slug: "accidentes",
    tabla: "th_accidentes",
    titulo: "Accidentes",
    singular: "mes de accidentalidad",
    descripcion: "Control mensual de accidentalidad. Usa el botón rápido si el mes cerró con cero accidentes.",
    orden: { col: "anio", asc: false },
    campos: [
      { col: "anio", etiqueta: "Año", tipo: "numero", obligatorio: true, enLista: true, anchoMin: "90px" },
      { col: "mes", etiqueta: "Mes", tipo: "mes", obligatorio: true, enLista: true, anchoMin: "130px" },
      { col: "hubo_accidente", etiqueta: "¿Hubo accidente?", tipo: "siNo", enLista: true, anchoMin: "120px" },
      { col: "num_accidentes", etiqueta: "N° accidentes", tipo: "numero", enLista: true, anchoMin: "100px" },
      {
        col: "tipo_accidente",
        etiqueta: "Tipo de accidente",
        tipo: "texto",
        enLista: true,
        opciones: OPCIONES_TH.tiposAccidente,
        anchoMin: "135px",
      },
      { col: "area", etiqueta: "Área / Sede", tipo: "texto", enLista: true, anchoMin: "150px" },
      { col: "dias_incapacidad", etiqueta: "Días incapacidad", tipo: "numero", enLista: true, anchoMin: "110px" },
      { col: "observaciones", etiqueta: "Observaciones", tipo: "texto", enLista: true, anchoMin: "200px" },
    ],
  },
  {
    slug: "cursos",
    tabla: "th_cursos",
    titulo: "Cursos y póliza",
    singular: "registro de cursos",
    descripcion: "Fechas de vencimiento de BLS, Violencia Sexual y Póliza (con opción No aplica / No vence).",
    orden: { col: "nombre_completo", asc: true },
    usaAutocompletarEmpleado: true,
    campos: [
      {
        col: "tipo_contrato",
        etiqueta: "Contrato",
        tipo: "texto",
        enLista: true,
        opciones: OPCIONES_TH.contratos,
        botonesRapidos: ["PLANTA", "OPS", "FIJO"],
        anchoMin: "110px",
      },
      { col: "cargo", etiqueta: "Cargo", tipo: "texto", enLista: true, anchoMin: "180px" },
      { col: "nombre_completo", etiqueta: "Nombre completo", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "210px" },
      { col: "num_documento", etiqueta: "Cédula", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "125px" },
      { col: "vence_bls", etiqueta: "Curso de BLS", tipo: "cursoFecha", enLista: true, anchoMin: "185px" },
      { col: "vence_violencia", etiqueta: "Violencia sexual", tipo: "cursoFecha", enLista: true, anchoMin: "185px" },
      { col: "vence_poliza", etiqueta: "Póliza", tipo: "cursoFecha", enLista: true, anchoMin: "185px" },
    ],
  },
  {
    slug: "capacitaciones",
    tabla: "th_capacitaciones",
    titulo: "Capacitaciones",
    singular: "capacitación",
    descripcion: "Plan anual de capacitaciones y registro rápido de ejecución.",
    orden: { col: "fecha_programada", asc: false },
    campos: [
      { col: "nombre", etiqueta: "Nombre de la capacitación", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "230px" },
      { col: "publico_objetivo", etiqueta: "Público objeto", tipo: "texto", enLista: true, anchoMin: "200px" },
      { col: "responsable", etiqueta: "Responsable", tipo: "texto", enLista: true, anchoMin: "145px" },
      { col: "facilitador", etiqueta: "Facilitador", tipo: "texto", enLista: true, anchoMin: "165px" },
      {
        col: "mes_programado",
        etiqueta: "Mes programado",
        tipo: "texto",
        enLista: true,
        opciones: MESES_NOMBRES,
        anchoMin: "135px",
      },
      { col: "fecha_programada", etiqueta: "Fecha programada", tipo: "fecha", enLista: true, anchoMin: "140px" },
      { col: "fecha_ejecutada", etiqueta: "Fecha ejecutada", tipo: "fecha", enLista: true, anchoMin: "140px" },
      {
        col: "estado",
        etiqueta: "Estado",
        tipo: "texto",
        enLista: true,
        opciones: OPCIONES_TH.estadosCapacitacion,
        botonesRapidos: OPCIONES_TH.estadosCapacitacion,
        anchoMin: "130px",
      },
      { col: "se_realizo", etiqueta: "¿Se realizó?", tipo: "siNo", enLista: true, anchoMin: "95px" },
      { col: "numero_asistentes", etiqueta: "N° asistentes", tipo: "numero", enLista: true, anchoMin: "95px" },
    ],
  },
  {
    slug: "areas",
    tabla: "th_areas",
    titulo: "Áreas",
    singular: "área",
    descripcion: "Catálogo de procesos/áreas de la clínica usado en Personal.",
    orden: { col: "nombre", asc: true },
    campos: [
      { col: "nombre", etiqueta: "Nombre del proceso / área", tipo: "texto", obligatorio: true, enLista: true, anchoMin: "280px" },
      { col: "activa", etiqueta: "Activa", tipo: "siNo", enLista: true, anchoMin: "100px" },
    ],
  },
];

export function tablaPorSlug(slug: string): TablaTH | undefined {
  return TABLAS_TH.find((t) => t.slug === slug);
}
