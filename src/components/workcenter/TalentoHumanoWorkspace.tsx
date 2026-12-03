"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderTree,
  Loader2,
  PanelRightOpen,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import {
  MESES_NOMBRES,
  TABLAS_TH,
  VISTAS_EMPLEADOS,
  type Campo,
  type TablaTH,
  type VistaEmpleadosId,
} from "@/lib/talentoHumanoTablas";
import { limpiarDineroTH } from "@/lib/talentoHumanoExcel";
import { PanelRevisionTH, useDatosRevisionTH } from "@/components/workcenter/PanelRevisionTH";
import { ModalImportarTH } from "@/components/workcenter/ModalImportarTH";
import {
  type EmpleadoResumenTH,
  VistaClimaTH,
  VistaCumpleanosTH,
  VistaDesempenoTH,
} from "@/components/workcenter/PanelVistasEspecialesTH";

type Fila = Record<string, unknown>;
type Area = { id: number; nombre: string };
type PestanaActiva =
  | "empleados"
  | "cumpleanos"
  | "retiros"
  | "ausentismos"
  | "incapacidades"
  | "accidentes"
  | "cursos"
  | "capacitaciones"
  | "clima"
  | "desempeno"
  | "areas";

type DescriptorColumnaFiltro = {
  col: string;
  etiqueta: string;
  tipo: Campo["tipo"];
};

type ValorColumnaResuelto = {
  clave: string;
  etiqueta: string;
  isoFecha?: string;
  ordenNum?: number;
};

type FiltroColumnaEstado = {
  texto?: string;
  claves?: string[];
  periodosFecha?: string[];
  desde?: string;
  hasta?: string;
};

const ORDEN_PESTANAS: { id: PestanaActiva; etiqueta: string }[] = [
  { id: "empleados", etiqueta: "Personal" },
  { id: "cumpleanos", etiqueta: "Cumpleaños" },
  { id: "retiros", etiqueta: "Retiros" },
  { id: "ausentismos", etiqueta: "Ausentismos" },
  { id: "incapacidades", etiqueta: "Incapacidades" },
  { id: "accidentes", etiqueta: "Accidentes" },
  { id: "cursos", etiqueta: "Cursos y póliza" },
  { id: "capacitaciones", etiqueta: "Capacitaciones" },
  { id: "clima", etiqueta: "Clima" },
  { id: "desempeno", etiqueta: "Desempeño" },
  { id: "areas", etiqueta: "Áreas" },
];

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

function IconoEmbudo({ activo, className = "h-3 w-3" }: { activo?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={activo ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={activo ? 2 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
  );
}

function sinAcentos(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function coincidePalabras(bolsaSinAcentos: string, consultaCruda: string): boolean {
  const q = sinAcentos(consultaCruda);
  if (!q) return true;
  const palabras = q.split(/\s+/).filter(Boolean);
  return palabras.every((p) => bolsaSinAcentos.includes(p));
}

function fmtDinero(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return "$ " + Math.round(n).toLocaleString("es-CO");
}

function formatearEntradaPesos(raw: string): string {
  const texto = raw.trim();
  if (!texto) return "";
  if (/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(texto) && !/\d/.test(texto)) return raw;
  const digitos = texto.replace(/\D/g, "");
  if (!digitos) return "";
  return "$ " + Number(digitos).toLocaleString("es-CO");
}

function fmtFechaHumana(isoRaw: unknown): string {
  if (!isoRaw) return "—";
  const iso = String(isoRaw).slice(0, 10);
  const [y, m, d] = iso.split("-");
  const mIdx = Number(m) - 1;
  if (!y || !d || mIdx < 0 || mIdx > 11) return iso;
  return `${d} ${MESES_CORTOS[mIdx]} ${y}`;
}

function tokensFechaBusqueda(isoRaw: unknown): string {
  if (!isoRaw) return "";
  const iso = String(isoRaw).slice(0, 10);
  const [y, m, d] = iso.split("-");
  const mIdx = Number(m) - 1;
  if (!y || !d || mIdx < 0 || mIdx > 11) return iso;
  const mesLargo = sinAcentos(MESES_NOMBRES[mIdx]);
  const mesCorto = MESES_CORTOS[mIdx];
  return `${iso} ${d}/${m}/${y} ${Number(d)}/${Number(m)}/${y} ${d}-${m}-${y} ${mesLargo} ${mesCorto} ${y} ${m}/${y}`;
}

function inicialesDe(nombre: unknown): string {
  const partes = String(nombre ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (partes.length === 0) return "TH";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length > 2 ? 2 : 1][0]).toUpperCase();
}

const PALETA_AVATAR = [
  "bg-[#EBF3FE] text-[#1D4ED8]",
  "bg-[#ECFDF5] text-[#047857]",
  "bg-[#F5F3FF] text-[#6D28D9]",
  "bg-[#FFF7ED] text-[#C2410C]",
  "bg-[#FDF2F8] text-[#BE185D]",
  "bg-[#F0F9FF] text-[#0369A1]",
];

function colorAvatar(semilla: unknown): string {
  const s = String(semilla ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETA_AVATAR[h % PALETA_AVATAR.length];
}

function edadDesdeIso(iso: unknown): number | null {
  if (!iso) return null;
  const d = new Date(String(iso).slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const anos = Math.floor((Date.now() - d.getTime()) / (365.25 * 86_400_000));
  return anos >= 0 && anos < 120 ? anos : null;
}

function diasHastaHoy(v: unknown): number | null {
  if (!v) return null;
  const d = new Date(String(v).slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const hoy = new Date();
  hoy.setHours(12, 0, 0, 0);
  return Math.round((d.getTime() - hoy.getTime()) / 86_400_000);
}

function calcularDiasEntre(ini: unknown, fin: unknown): number | null {
  if (!ini || !fin) return null;
  const d1 = new Date(String(ini).slice(0, 10) + "T12:00:00");
  const d2 = new Date(String(fin).slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return null;
  const diff = Math.round((d2.getTime() - d1.getTime()) / 86_400_000) + 1;
  return diff >= 1 ? diff : null;
}

function metaColDeCurso(col: string): "bls_modo" | "violencia_modo" | "poliza_modo" {
  if (col === "vence_bls") return "bls_modo";
  if (col === "vence_violencia") return "violencia_modo";
  return "poliza_modo";
}

function esFiltroColumnaActivo(f?: FiltroColumnaEstado): boolean {
  if (!f) return false;
  return Boolean(
    Boolean(f.texto && f.texto.trim()) ||
      Boolean(f.claves && f.claves.length > 0) ||
      Boolean(f.periodosFecha && f.periodosFecha.length > 0) ||
      Boolean(f.desde) ||
      Boolean(f.hasta),
  );
}

function resolverValorColumna(
  fila: Fila,
  desc: DescriptorColumnaFiltro,
  nombreArea: (id: unknown) => string,
): ValorColumnaResuelto {
  if (desc.col === "__total_salario__") {
    const total = (Number(fila.salario) || 0) + (Number(fila.auxilio_vivienda) || 0);
    if (total > 0) return { clave: String(total), etiqueta: fmtDinero(total), ordenNum: total };
    return { clave: "__VACIO__", etiqueta: "(Sin valor)" };
  }

  if (desc.tipo === "area") {
    const nom = nombreArea(fila[desc.col]);
    if (nom) return { clave: sinAcentos(nom), etiqueta: nom };
    return { clave: "__VACIO__", etiqueta: "(Sin área)" };
  }

  if (desc.tipo === "siNo") {
    if (fila[desc.col] === true) return { clave: "si", etiqueta: "Sí", ordenNum: 1 };
    if (fila[desc.col] === false) return { clave: "no", etiqueta: "No", ordenNum: 2 };
    return { clave: "__VACIO__", etiqueta: "(Vacíos)", ordenNum: 3 };
  }

  if (desc.tipo === "mes") {
    const mNum = Number(fila[desc.col]);
    const mNom = MESES_NOMBRES[mNum - 1];
    if (mNom) return { clave: String(mNum), etiqueta: mNom, ordenNum: mNum };
    return { clave: "__VACIO__", etiqueta: "(Sin mes)", ordenNum: 99 };
  }

  if (desc.tipo === "cursoFecha") {
    const metaCol = metaColDeCurso(desc.col);
    const modo = String(fila[metaCol] ?? "");
    if (modo === "NO_APLICA") return { clave: "__NO_APLICA__", etiqueta: "No aplica" };
    if (modo === "NO_VENCE") return { clave: "__NO_VENCE__", etiqueta: "No vence" };
    const rawF = fila[desc.col] ? String(fila[desc.col]).slice(0, 10) : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawF)) {
      return { clave: rawF, etiqueta: fmtFechaHumana(rawF), isoFecha: rawF };
    }
    return { clave: "__VACIO__", etiqueta: "(Sin fecha)" };
  }

  if (desc.tipo === "fecha") {
    const rawF = fila[desc.col] ? String(fila[desc.col]).slice(0, 10) : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawF)) {
      return { clave: rawF, etiqueta: fmtFechaHumana(rawF), isoFecha: rawF };
    }
    return { clave: "__VACIO__", etiqueta: "(Vacíos)" };
  }

  if (desc.tipo === "dinero") {
    if (desc.col === "valor_plan") {
      const vNum = Number(fila.valor_plan);
      if (fila.valor_plan != null && fila.valor_plan !== "" && vNum > 0) {
        return { clave: String(vNum), etiqueta: fmtDinero(vNum), ordenNum: vNum };
      }
      const nota = String(fila.nota_plan ?? "").trim();
      if (nota) return { clave: sinAcentos(nota), etiqueta: nota };
      if (fila.valor_plan === 0) return { clave: "0", etiqueta: "$ 0", ordenNum: 0 };
      return { clave: "__VACIO__", etiqueta: "(Vacíos)" };
    }
    if (fila[desc.col] != null && fila[desc.col] !== "") {
      const n = Number(fila[desc.col]);
      if (Number.isFinite(n)) return { clave: String(n), etiqueta: fmtDinero(n), ordenNum: n };
    }
    return { clave: "__VACIO__", etiqueta: "(Vacíos)" };
  }

  if (desc.tipo === "numero") {
    if (fila[desc.col] != null && fila[desc.col] !== "") {
      const n = Number(fila[desc.col]);
      if (Number.isFinite(n)) return { clave: String(n), etiqueta: String(n), ordenNum: n };
    }
    return { clave: "__VACIO__", etiqueta: "(Vacíos)" };
  }

  const txt = String(fila[desc.col] ?? "").trim();
  if (txt) return { clave: sinAcentos(txt), etiqueta: txt };
  return { clave: "__VACIO__", etiqueta: "(Vacíos)" };
}

function etiquetaPeriodoClave(pClave: string): string {
  if (pClave === "__VACIO__") return "Vacíos";
  if (pClave === "__NO_APLICA__") return "No aplica";
  if (pClave === "__NO_VENCE__") return "No vence";
  const [y, m] = pClave.split("-");
  const mIdx = Number(m) - 1;
  if (y && mIdx >= 0 && mIdx <= 11) {
    return `${MESES_NOMBRES[mIdx]} ${y}`;
  }
  return pClave;
}

function filaCumpleFiltroColumna(
  fila: Fila,
  desc: DescriptorColumnaFiltro,
  filtro: FiltroColumnaEstado,
  nombreArea: (id: unknown) => string,
): boolean {
  if (!esFiltroColumnaActivo(filtro)) return true;
  const res = resolverValorColumna(fila, desc, nombreArea);

  if (filtro.desde && (!res.isoFecha || res.isoFecha < filtro.desde)) return false;
  if (filtro.hasta && (!res.isoFecha || res.isoFecha > filtro.hasta)) return false;

  if (filtro.periodosFecha && filtro.periodosFecha.length > 0) {
    const pClave = res.isoFecha ? res.isoFecha.slice(0, 7) : res.clave;
    if (!filtro.periodosFecha.includes(pClave)) return false;
  }

  if (filtro.claves && filtro.claves.length > 0) {
    if (!filtro.claves.includes(res.clave)) return false;
  }

  if (filtro.texto && filtro.texto.trim()) {
    const pClave = res.isoFecha ? res.isoFecha.slice(0, 7) : "";
    const mesAnio = pClave ? sinAcentos(etiquetaPeriodoClave(pClave)) : "";
    const soloDigitos = String(fila[desc.col] ?? "").replace(/\D/g, "");
    const bolsa = `${sinAcentos(res.etiqueta)} ${soloDigitos} ${
      res.isoFecha ? tokensFechaBusqueda(res.isoFecha) : ""
    } ${mesAnio}`;
    if (!coincidePalabras(bolsa, filtro.texto)) return false;
  }

  return true;
}

function resumirFiltroColumna(
  desc: DescriptorColumnaFiltro,
  f: FiltroColumnaEstado,
  filas: Fila[],
  nombreArea: (id: unknown) => string,
): string {
  const partes: string[] = [];
  if (f.desde && f.hasta) partes.push(`${fmtFechaHumana(f.desde)} – ${fmtFechaHumana(f.hasta)}`);
  else if (f.desde) partes.push(`Desde ${fmtFechaHumana(f.desde)}`);
  else if (f.hasta) partes.push(`Hasta ${fmtFechaHumana(f.hasta)}`);

  if (f.periodosFecha && f.periodosFecha.length > 0) {
    const noms = f.periodosFecha.slice(0, 2).map(etiquetaPeriodoClave);
    const extra = f.periodosFecha.length > 2 ? ` (+${f.periodosFecha.length - 2})` : "";
    partes.push(`${noms.join(", ")}${extra}`);
  }

  if (f.claves && f.claves.length > 0) {
    const mapaEtiquetas = new Map<string, string>();
    for (const fila of filas) {
      const r = resolverValorColumna(fila, desc, nombreArea);
      if (!mapaEtiquetas.has(r.clave)) mapaEtiquetas.set(r.clave, r.etiqueta);
    }
    const noms = f.claves
      .slice(0, 2)
      .map((k) => mapaEtiquetas.get(k) ?? (k === "__VACIO__" ? "Vacíos" : k));
    const extra = f.claves.length > 2 ? ` (+${f.claves.length - 2})` : "";
    partes.push(`${noms.join(", ")}${extra}`);
  }

  if (f.texto && f.texto.trim()) {
    partes.push(`«${f.texto.trim()}»`);
  }

  return partes.join(" · ") || "Activo";
}

function fechasClaveDeFila(slug: string, f: Fila): string[] {
  switch (slug) {
    case "empleados":
      return f.fecha_ingreso ? [String(f.fecha_ingreso).slice(0, 10)] : [];
    case "retiros":
      return f.fecha_retiro ? [String(f.fecha_retiro).slice(0, 10)] : [];
    case "ausentismos":
      return f.fecha_inicio ? [String(f.fecha_inicio).slice(0, 10)] : [];
    case "incapacidades":
      return f.fecha_inicio ? [String(f.fecha_inicio).slice(0, 10)] : [];
    case "accidentes": {
      const a = Number(f.anio);
      const m = Number(f.mes);
      if (Number.isFinite(a) && m >= 1 && m <= 12) {
        return [`${a}-${String(m).padStart(2, "0")}-01`];
      }
      return [];
    }
    case "cursos":
      return [f.vence_bls, f.vence_violencia, f.vence_poliza]
        .filter(Boolean)
        .map((x) => String(x).slice(0, 10));
    case "capacitaciones": {
      if (f.fecha_programada) return [String(f.fecha_programada).slice(0, 10)];
      if (f.fecha_ejecutada) return [String(f.fecha_ejecutada).slice(0, 10)];
      if (f.mes_programado) {
        const idx = MESES_NOMBRES.findIndex(
          (mn) => sinAcentos(mn) === sinAcentos(f.mes_programado),
        );
        if (idx >= 0) return [`2026-${String(idx + 1).padStart(2, "0")}-01`];
      }
      return [];
    }
    default:
      return [];
  }
}

function estadoVigenciaFilaCurso(
  f: Fila,
): "vencido" | "por_vencer" | "sin_fecha" | "al_dia" {
  const pares: [string, string][] = [
    ["vence_bls", "bls_modo"],
    ["vence_violencia", "violencia_modo"],
    ["vence_poliza", "poliza_modo"],
  ];
  let hayPorVencer = false;
  let haySinFecha = false;
  for (const [col, mCol] of pares) {
    const modo = String(f[mCol] ?? "");
    if (modo === "NO_APLICA" || modo === "NO_VENCE") continue;
    const v = f[col];
    if (!v) {
      haySinFecha = true;
      continue;
    }
    const d = diasHastaHoy(v);
    if (d !== null && d < 0) return "vencido";
    if (d !== null && d <= 60) hayPorVencer = true;
  }
  if (hayPorVencer) return "por_vencer";
  if (haySinFecha) return "sin_fecha";
  return "al_dia";
}

function estiloPastillaValor(col: string, valorRaw: unknown): string | null {
  const v = sinAcentos(valorRaw);
  if (!v) return null;
  if (col === "tipo_contrato") {
    if (v.includes("planta") || v.includes("indef")) return "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]";
    if (v.includes("ops")) return "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]";
    if (v.includes("fijo")) return "bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]";
    if (v.includes("aprendiz") || v.includes("sena")) return "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]";
    if (v.includes("pasante")) return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
  }
  if (col === "sede") {
    if (v.includes("1")) return "bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]";
    if (v.includes("2")) return "bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]";
    if (v.includes("admin")) return "bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]";
    if (v.includes("ambas")) return "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]";
  }
  if (col === "motivo") {
    if (v.includes("sin justa")) return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
    if (v.includes("voluntaria")) return "bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]";
    if (v.includes("terminacion") || v.includes("prueba")) return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
  }
  if (col === "estado") {
    if (v.includes("pagad") || v.includes("ejecut")) return "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]";
    if (v.includes("radicad")) return "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]";
    if (v.includes("liquidad")) return "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]";
    if (v.includes("programad") || v.includes("pendient")) return "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]";
    if (v.includes("anulad") || v.includes("cancel")) return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
  }
  return null;
}

export function TalentoHumanoWorkspace({ esAdmin }: { esAdmin: boolean }) {
  const [pestana, setPestana] = useState<PestanaActiva>("empleados");
  const [vistaEmp, setVistaEmp] = useState<VistaEmpleadosId>("cargo");
  const [agruparPorArea, setAgruparPorArea] = useState(false);
  const [areasColapsadas, setAreasColapsadas] = useState<Set<string>>(new Set());

  const [busqueda, setBusqueda] = useState("");
  const [filtroAnio, setFiltroAnio] = useState("");
  const [filtroMes, setFiltroMes] = useState("");
  const [mostrarRango, setMostrarRango] = useState(false);
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");

  const [filtroEstadoEmp, setFiltroEstadoEmp] = useState<"activos" | "inactivos" | "todos">("activos");
  const [filtroCat1, setFiltroCat1] = useState("");
  const [filtroCat2, setFiltroCat2] = useState("");
  const [filtroCat3, setFiltroCat3] = useState("");

  const [filtrosColumna, setFiltrosColumna] = useState<Record<string, FiltroColumnaEstado>>({});
  const [colFiltroAbierta, setColFiltroAbierta] = useState<string | null>(null);
  const botonesHeaderRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const [ordenCol, setOrdenCol] = useState<string>("");
  const [ordenAsc, setOrdenAsc] = useState<boolean>(true);

  const esTablaBD = !["cumpleanos", "clima", "desempeno"].includes(pestana);
  const slugTabla = esTablaBD ? pestana : "empleados";
  const tabla = useMemo(
    () => (TABLAS_TH.find((t) => t.slug === slugTabla) ?? TABLAS_TH[0]) as TablaTH,
    [slugTabla],
  );

  const [filas, setFilas] = useState<Fila[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [catalogoEmp, setCatalogoEmp] = useState<EmpleadoResumenTH[]>([]);
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState<string | null>(null);

  const [fichaFila, setFichaFila] = useState<Fila | null>(null);
  const [esNuevaFicha, setEsNuevaFicha] = useState(false);
  const [guardandoFicha, setGuardandoFicha] = useState(false);

  const [celdaActiva, setCeldaActiva] = useState<string | null>(null);
  const [celdaGuardando, setCeldaGuardando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [revisionAbierta, setRevisionAbierta] = useState(false);
  const [modalImportar, setModalImportar] = useState(false);

  const {
    datos: datosRev,
    fallo: falloRev,
    cargando: cargandoRev,
    traer: reintentarRev,
  } = useDatosRevisionTH(revision);

  const buscarAlLlegar = useRef<string | null>(null);

  const mostrarAviso = useCallback((msg: string) => {
    setAviso(msg);
    window.setTimeout(() => {
      setAviso((actual) => (actual === msg ? null : actual));
    }, 2800);
  }, []);

  const limpiarTodosLosFiltros = useCallback(() => {
    setBusqueda("");
    setFiltroAnio("");
    setFiltroMes("");
    setFechaDesde("");
    setFechaHasta("");
    setFiltroCat1("");
    setFiltroCat2("");
    setFiltroCat3("");
    setFiltrosColumna({});
    setColFiltroAbierta(null);
    if (slugTabla === "empleados") setFiltroEstadoEmp("activos");
  }, [slugTabla]);

  const traer = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      setFallo(null);
      try {
        const r = await fetch(`/api/talento-humano/datos?tabla=${slugTabla}`, {
          cache: "no-store",
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
        setFilas(j.filas ?? []);
        setAreas(j.areas ?? []);
        if (Array.isArray(j.empleadosCatalogo)) {
          setCatalogoEmp(j.empleadosCatalogo);
        }
      } catch (e) {
        setFallo(e instanceof Error ? e.message : "No se pudieron traer los datos.");
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [slugTabla],
  );

  useEffect(() => {
    void traer(false);
  }, [traer]);

  useEffect(() => {
    setBusqueda(buscarAlLlegar.current ?? "");
    buscarAlLlegar.current = null;
    setFiltroAnio("");
    setFiltroMes("");
    setFechaDesde("");
    setFechaHasta("");
    setFiltroCat1("");
    setFiltroCat2("");
    setFiltroCat3("");
    setFiltrosColumna({});
    setColFiltroAbierta(null);
    setOrdenCol("");
    setCeldaActiva(null);
    setFichaFila(null);
  }, [pestana]);

  function irA(destino: string, buscar?: string, vista?: string) {
    if (destino === "empleados") {
      setFiltroEstadoEmp("activos");
      if (vista && VISTAS_EMPLEADOS.some((v) => v.id === vista)) {
        setVistaEmp(vista as VistaEmpleadosId);
      }
    }
    const tabDestino = (ORDEN_PESTANAS.some((p) => p.id === destino)
      ? destino
      : "empleados") as PestanaActiva;
    if (tabDestino === pestana) {
      setBusqueda(buscar ?? "");
      return;
    }
    buscarAlLlegar.current = buscar ?? null;
    setPestana(tabDestino);
  }

  const nombreArea = useCallback(
    (id: unknown) => areas.find((a) => a.id === Number(id))?.nombre ?? "",
    [areas],
  );

  const resumenPlanta = useMemo(() => {
    const activos = catalogoEmp.filter((e) => e.activo !== false);
    const inactivos = catalogoEmp.length - activos.length;
    let nomina = 0;
    let planta = 0;
    let fijo = 0;
    let ops = 0;
    let aprendizPasante = 0;
    const mesActual = new Date().getMonth() + 1;
    let cumpleMes = 0;

    for (const e of activos) {
      nomina += (Number(e.salario) || 0) + (Number(e.auxilio_vivienda) || 0);
      const tc = String(e.tipo_contrato ?? "").toUpperCase();
      if (tc.includes("OPS")) ops++;
      else if (tc.includes("FIJO")) fijo++;
      else if (tc.includes("APRENDIZ") || tc.includes("PASANTE") || tc.includes("SENA")) aprendizPasante++;
      else planta++;

      if (e.fecha_nacimiento && Number(String(e.fecha_nacimiento).slice(5, 7)) === mesActual) {
        cumpleMes++;
      }
    }
    return {
      activos: activos.length,
      inactivos,
      nomina,
      planta,
      fijo,
      ops,
      aprendizPasante,
      cumpleMes,
    };
  }, [catalogoEmp]);

  const aniosDisponibles = useMemo(() => {
    const setA = new Set<string>();
    for (const f of filas) {
      for (const iso of fechasClaveDeFila(slugTabla, f)) {
        const y = iso.slice(0, 4);
        if (/^\d{4}$/.test(y)) setA.add(y);
      }
    }
    return Array.from(setA).sort((a, b) => Number(b) - Number(a));
  }, [filas, slugTabla]);

  const opcionesFiltroDinamicas = useMemo(() => {
    const unicos = (col: string) => {
      const m = new Map<string, string>();
      for (const f of filas) {
        const raw = String(f[col] ?? "").trim();
        if (!raw) continue;
        const k = sinAcentos(raw);
        if (!m.has(k)) m.set(k, raw);
      }
      return Array.from(m.values()).sort((a, b) => a.localeCompare(b, "es"));
    };

    if (slugTabla === "retiros") return { cat1: unicos("motivo"), cat2: [], cat3: [] };
    if (slugTabla === "ausentismos") return { cat1: unicos("area"), cat2: unicos("eps"), cat3: [] };
    if (slugTabla === "incapacidades") {
      return { cat1: unicos("estado"), cat2: unicos("fondo_salud"), cat3: unicos("tipo_incapacidad") };
    }
    if (slugTabla === "cursos") return { cat1: [], cat2: unicos("tipo_contrato"), cat3: [] };
    if (slugTabla === "capacitaciones") {
      return { cat1: unicos("estado"), cat2: unicos("responsable"), cat3: [] };
    }
    return { cat1: [], cat2: unicos("sede"), cat3: unicos("tipo_contrato") };
  }, [filas, slugTabla]);

  const tieneFechasPestana = slugTabla !== "areas";

  const columnasVisibles = useMemo(() => {
    if (slugTabla !== "empleados") {
      return tabla.campos.filter((c) => c.enLista !== false);
    }
    if (vistaEmp === "todo") return tabla.campos;
    return tabla.campos.filter((c) => c.grupo === "fijo" || c.grupo === vistaEmp);
  }, [slugTabla, tabla.campos, vistaEmp]);

  const mostrarColTotalSalario =
    slugTabla === "empleados" && (vistaEmp === "salario" || vistaEmp === "todo");

  const mapaDescriptoresColumna = useMemo(() => {
    const m = new Map<string, DescriptorColumnaFiltro>();
    for (const c of tabla.campos) {
      m.set(c.col, { col: c.col, etiqueta: c.etiqueta, tipo: c.tipo });
    }
    m.set("__total_salario__", {
      col: "__total_salario__",
      etiqueta: "Total salario",
      tipo: "dinero",
    });
    return m;
  }, [tabla.campos]);

  const filtrarFilaPorBarra = useCallback(
    (f: Fila, ignorarEstadoEmp = false) => {
      const q = busqueda.trim();
      const qDigitos = q.replace(/\D/g, "");

      if (slugTabla === "empleados") {
        if (!ignorarEstadoEmp) {
          if (filtroEstadoEmp === "activos" && f.activo === false) return false;
          if (filtroEstadoEmp === "inactivos" && f.activo !== false) return false;
        }
        if (filtroCat1 && String(f.area_id ?? "") !== filtroCat1) return false;
        if (filtroCat2 && sinAcentos(f.sede) !== sinAcentos(filtroCat2)) return false;
        if (filtroCat3 && sinAcentos(f.tipo_contrato) !== sinAcentos(filtroCat3)) return false;
      } else if (slugTabla === "retiros") {
        if (filtroCat1 && sinAcentos(f.motivo) !== sinAcentos(filtroCat1)) return false;
      } else if (slugTabla === "ausentismos") {
        if (filtroCat1 && sinAcentos(f.area) !== sinAcentos(filtroCat1)) return false;
        if (filtroCat2 && sinAcentos(f.eps) !== sinAcentos(filtroCat2)) return false;
      } else if (slugTabla === "incapacidades") {
        if (filtroCat1 && sinAcentos(f.estado) !== sinAcentos(filtroCat1)) return false;
        if (filtroCat2 && sinAcentos(f.fondo_salud) !== sinAcentos(filtroCat2)) return false;
        if (filtroCat3 && sinAcentos(f.tipo_incapacidad) !== sinAcentos(filtroCat3)) return false;
      } else if (slugTabla === "accidentes") {
        if (filtroCat1 === "con" && f.hubo_accidente !== true && !(Number(f.num_accidentes) > 0)) return false;
        if (filtroCat1 === "sin" && (f.hubo_accidente === true || Number(f.num_accidentes) > 0)) return false;
      } else if (slugTabla === "cursos") {
        if (filtroCat1 && estadoVigenciaFilaCurso(f) !== filtroCat1) return false;
        if (filtroCat2 && sinAcentos(f.tipo_contrato) !== sinAcentos(filtroCat2)) return false;
      } else if (slugTabla === "capacitaciones") {
        if (filtroCat1 && sinAcentos(f.estado) !== sinAcentos(filtroCat1)) return false;
        if (filtroCat2 && sinAcentos(f.responsable) !== sinAcentos(filtroCat2)) return false;
      }

      if (filtroAnio || filtroMes || fechaDesde || fechaHasta) {
        const fechas = fechasClaveDeFila(slugTabla, f);
        if (fechas.length === 0) return false;
        const cumpleFecha = fechas.some((iso) => {
          if (filtroAnio && iso.slice(0, 4) !== filtroAnio) return false;
          if (filtroMes && String(Number(iso.slice(5, 7))) !== filtroMes) return false;
          if (fechaDesde && iso < fechaDesde) return false;
          if (fechaHasta && iso > fechaHasta) return false;
          return true;
        });
        if (!cumpleFecha) return false;
      }

      if (!q) return true;
      if (qDigitos.length >= 4 && String(f.num_documento ?? "").replace(/\D/g, "").includes(qDigitos)) {
        return true;
      }

      const areaTxt = slugTabla === "empleados" ? sinAcentos(nombreArea(f.area_id)) : "";
      const mesAccTxt =
        slugTabla === "accidentes" && f.mes
          ? `${sinAcentos(MESES_NOMBRES[Number(f.mes) - 1] ?? "")} ${f.anio ?? ""}`
          : "";
      const fechasTokens = fechasClaveDeFila(slugTabla, f).map(tokensFechaBusqueda).join(" ");
      const valoresTxt = Object.values(f)
        .filter((v) => v != null)
        .map((v) => sinAcentos(v))
        .join(" ");

      return coincidePalabras(`${valoresTxt} ${areaTxt} ${mesAccTxt} ${fechasTokens}`, q);
    },
    [
      busqueda,
      slugTabla,
      filtroEstadoEmp,
      filtroCat1,
      filtroCat2,
      filtroCat3,
      filtroAnio,
      filtroMes,
      fechaDesde,
      fechaHasta,
      nombreArea,
    ],
  );

  const entradasFiltrosColActivos = useMemo(
    () =>
      Object.entries(filtrosColumna).filter(
        ([col, est]) => esFiltroColumnaActivo(est) && mapaDescriptoresColumna.has(col),
      ),
    [filtrosColumna, mapaDescriptoresColumna],
  );

  const filtroColActivoSobreescribeEstado =
    slugTabla === "empleados" && esFiltroColumnaActivo(filtrosColumna.activo);

  const filasFiltradasBarra = useMemo(
    () => filas.filter((f) => filtrarFilaPorBarra(f, filtroColActivoSobreescribeEstado)),
    [filas, filtrarFilaPorBarra, filtroColActivoSobreescribeEstado],
  );

  const visibles = useMemo(() => {
    const filtradas =
      entradasFiltrosColActivos.length === 0
        ? filasFiltradasBarra
        : filasFiltradasBarra.filter((f) =>
            entradasFiltrosColActivos.every(([col, est]) => {
              const desc = mapaDescriptoresColumna.get(col);
              return desc ? filaCumpleFiltroColumna(f, desc, est, nombreArea) : true;
            }),
          );

    if (!ordenCol) return filtradas;

    const dir = ordenAsc ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      if (ordenCol === "__total_salario__") {
        const sa = (Number(a.salario) || 0) + (Number(a.auxilio_vivienda) || 0);
        const sb = (Number(b.salario) || 0) + (Number(b.auxilio_vivienda) || 0);
        return (sa - sb) * dir;
      }
      if (ordenCol === "area_id") {
        return nombreArea(a.area_id).localeCompare(nombreArea(b.area_id), "es") * dir;
      }
      const va = a[ordenCol];
      const vb = b[ordenCol];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const na = Number(va);
      const nb = Number(vb);
      if (
        typeof va === "number" ||
        typeof vb === "number" ||
        (/^-?\d+(\.\d+)?$/.test(String(va)) && /^-?\d+(\.\d+)?$/.test(String(vb)))
      ) {
        if (Number.isFinite(na) && Number.isFinite(nb)) return (na - nb) * dir;
      }
      return String(va).localeCompare(String(vb), "es") * dir;
    });
  }, [
    filasFiltradasBarra,
    entradasFiltrosColActivos,
    mapaDescriptoresColumna,
    ordenCol,
    ordenAsc,
    nombreArea,
  ]);

  // Filas base en cascada para el menú abierto (excluyendo el filtro propio de esa columna)
  const filasBaseMenuColumna = useMemo(() => {
    if (!colFiltroAbierta) return [];
    const baseBarra =
      slugTabla === "empleados" && colFiltroAbierta === "activo"
        ? filas.filter((f) => filtrarFilaPorBarra(f, true))
        : filasFiltradasBarra;

    const otrosFiltros = entradasFiltrosColActivos.filter(([c]) => c !== colFiltroAbierta);
    if (otrosFiltros.length === 0) return baseBarra;
    return baseBarra.filter((f) =>
      otrosFiltros.every(([col, est]) => {
        const desc = mapaDescriptoresColumna.get(col);
        return desc ? filaCumpleFiltroColumna(f, desc, est, nombreArea) : true;
      }),
    );
  }, [
    colFiltroAbierta,
    slugTabla,
    filas,
    filtrarFilaPorBarra,
    filasFiltradasBarra,
    entradasFiltrosColActivos,
    mapaDescriptoresColumna,
    nombreArea,
  ]);

  const hayFiltroActivo = Boolean(
    busqueda ||
      filtroAnio ||
      filtroMes ||
      fechaDesde ||
      fechaHasta ||
      filtroCat1 ||
      filtroCat2 ||
      filtroCat3 ||
      entradasFiltrosColActivos.length > 0 ||
      (slugTabla === "empleados" && filtroEstadoEmp !== "activos"),
  );

  const resumenFiltroVivo = useMemo(() => {
    if (slugTabla === "empleados") {
      const suma = visibles.reduce(
        (acc, f) => acc + (Number(f.salario) || 0) + (Number(f.auxilio_vivienda) || 0),
        0,
      );
      return `${visibles.length} personas · Nómina del corte: ${fmtDinero(suma) || "$ 0"}`;
    }
    if (slugTabla === "retiros") {
      const vol = visibles.filter((r) => sinAcentos(r.motivo).includes("voluntaria")).length;
      const sjc = visibles.filter((r) => sinAcentos(r.motivo).includes("sin justa")).length;
      return `${visibles.length} retiros${vol ? ` · ${vol} voluntarias` : ""}${sjc ? ` · ${sjc} sin justa causa` : ""}`;
    }
    if (slugTabla === "ausentismos") {
      const dias = visibles.reduce((acc, a) => acc + (Number(a.numero_dias) || 0), 0);
      return `${visibles.length} casos · ${dias} días acumulados`;
    }
    if (slugTabla === "incapacidades") {
      let pag = 0;
      let pend = 0;
      for (const i of visibles) {
        const v = Number(i.valor) || 0;
        if (sinAcentos(i.estado).includes("pagad")) pag += v;
        else pend += v;
      }
      return `${visibles.length} incapacidades · Pagado: ${fmtDinero(pag) || "$ 0"} · Por cobrar: ${fmtDinero(pend) || "$ 0"}`;
    }
    if (slugTabla === "accidentes") {
      const acc = visibles.reduce((s, a) => s + (Number(a.num_accidentes) || 0), 0);
      const dias = visibles.reduce((s, a) => s + (Number(a.dias_incapacidad) || 0), 0);
      return `${visibles.length} meses · ${acc} accidentes · ${dias} días incapacidad`;
    }
    if (slugTabla === "capacitaciones") {
      const asis = visibles.reduce((s, c) => s + (Number(c.numero_asistentes) || 0), 0);
      return `${visibles.length} capacitaciones · ${asis} asistentes`;
    }
    return `${visibles.length} registros`;
  }, [slugTabla, visibles]);

  const actualizarFiltroColumna = useCallback(
    (col: string, siguiente: FiltroColumnaEstado | null) => {
      setFiltrosColumna((prev) => {
        const copia = { ...prev };
        if (!siguiente || !esFiltroColumnaActivo(siguiente)) {
          delete copia[col];
        } else {
          copia[col] = siguiente;
        }
        return copia;
      });
    },
    [],
  );

  const guardarCambiosCelda = useCallback(
    async (idFila: number, cambios: Record<string, unknown>) => {
      const marca = `${idFila}-${Object.keys(cambios)[0] ?? "celda"}`;
      setCeldaGuardando(marca);
      setErrorAccion(null);

      setFilas((prev) =>
        prev.map((f) => (Number(f.id) === idFila ? { ...f, ...cambios } : f)),
      );

      try {
        const r = await fetch("/api/talento-humano/datos", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: idFila, tabla: slugTabla, ...cambios }),
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
        if (j.fila) {
          setFilas((prev) =>
            prev.map((f) => (Number(f.id) === idFila ? (j.fila as Fila) : f)),
          );
          setFichaFila((actual) =>
            actual && Number(actual.id) === idFila ? (j.fila as Fila) : actual,
          );
          if (slugTabla === "empleados") {
            setCatalogoEmp((prev) =>
              prev.map((e) =>
                e.id === idFila ? { ...e, ...(j.fila as Partial<EmpleadoResumenTH>) } : e,
              ),
            );
          }
        }
        mostrarAviso("Guardado");
        setRevision((v) => v + 1);
      } catch (e) {
        setErrorAccion(e instanceof Error ? e.message : "No se pudo guardar el cambio.");
        await traer(true);
      } finally {
        setCeldaGuardando(null);
      }
    },
    [slugTabla, mostrarAviso, traer],
  );

  async function guardarDesdeFicha(datos: Fila) {
    setGuardandoFicha(true);
    setErrorAccion(null);
    try {
      const esEdicion = !esNuevaFicha && datos.id != null;
      const r = await fetch("/api/talento-humano/datos", {
        method: esEdicion ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...datos, tabla: slugTabla }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (esNuevaFicha) {
        setFichaFila(null);
      } else if (j.fila) {
        setFichaFila(j.fila as Fila);
      }
      mostrarAviso(esEdicion ? "Cambios guardados" : `Se agregó el ${tabla.singular}`);
      setRevision((v) => v + 1);
      await traer(true);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setGuardandoFicha(false);
    }
  }

  async function registrarMesSinAccidentes() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = hoy.getMonth() + 1;
    setErrorAccion(null);
    try {
      const r = await fetch("/api/talento-humano/datos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tabla: "accidentes",
          anio,
          mes,
          hubo_accidente: false,
          num_accidentes: 0,
          dias_incapacidad: 0,
          observaciones: "Sin accidentes en el mes",
        }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      mostrarAviso(`${MESES_NOMBRES[mes - 1]} ${anio} registrado sin accidentes`);
      setRevision((v) => v + 1);
      await traer(true);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo registrar el mes.");
    }
  }

  async function borrarFila(id: unknown) {
    if (!confirm("¿Eliminar este registro de forma permanente?")) return;
    setErrorAccion(null);
    try {
      const r = await fetch(`/api/talento-humano/datos?tabla=${slugTabla}&id=${id}`, {
        method: "DELETE",
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (fichaFila && String(fichaFila.id) === String(id)) setFichaFila(null);
      mostrarAviso("Registro eliminado");
      setRevision((v) => v + 1);
      await traer(true);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo eliminar.");
    }
  }

  function diasDescuadrados(f: Fila): boolean {
    if (slugTabla !== "ausentismos") return false;
    const calc = calcularDiasEntre(f.fecha_inicio, f.fecha_fin);
    const d = Number(f.numero_dias);
    if (calc === null || !Number.isFinite(d) || !f.numero_dias) return false;
    return calc !== d;
  }

  const idxFichaEnVisibles = useMemo(() => {
    if (!fichaFila || esNuevaFicha || fichaFila.id == null) return -1;
    return visibles.findIndex((x) => Number(x.id) === Number(fichaFila.id));
  }, [fichaFila, esNuevaFicha, visibles]);

  const gruposPersonal = useMemo(() => {
    if (slugTabla !== "empleados" || !agruparPorArea) return null;
    const mapa = new Map<string, Fila[]>();
    for (const f of visibles) {
      const nom = nombreArea(f.area_id) || "Sin área asignada";
      if (!mapa.has(nom)) mapa.set(nom, []);
      mapa.get(nom)!.push(f);
    }
    return Array.from(mapa.entries());
  }, [slugTabla, agruparPorArea, visibles, nombreArea]);

  const selectFiltroCls =
    "rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-[12.5px] text-[#47597A] outline-none transition hover:border-[#94A3B8] focus:border-[#1D58D8]";

  const totalPendientesRev = datosRev?.total ?? 0;
  const descriptorAbierto = colFiltroAbierta ? mapaDescriptoresColumna.get(colFiltroAbierta) ?? null : null;

  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC] px-5 pb-20 pt-5 sm:px-6">
      <div className="mx-auto max-w-[1600px] space-y-4">
        {/* 1. ENCABEZADO CON ACCIONES DIFERENCIADAS */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2EBF8] pb-3.5">
          <div className="min-w-0">
            <p className="eb-label text-[11px] font-bold uppercase tracking-[0.09em] text-[#64748B]">
              WorkCenter · Talento Humano
            </p>
            <h2 className="mt-1 text-[22px] font-bold leading-tight text-[#0E245E]">
              Personal, novedades y seguimiento
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#64748B]">
              <strong>{resumenPlanta.activos}</strong> colaboradores activos ({resumenPlanta.planta} planta ·{" "}
              {resumenPlanta.fijo} fijo · {resumenPlanta.ops} OPS) · Nómina mensual:{" "}
              <strong className="text-[#047857]">{fmtDinero(resumenPlanta.nomina) || "$ 0"}</strong> ·{" "}
              <button
                type="button"
                onClick={() => setPestana("cumpleanos")}
                className="font-semibold text-[#1D58D8] hover:underline"
              >
                {resumenPlanta.cumpleMes} cumpleaños en {MESES_NOMBRES[new Date().getMonth()].toLowerCase()}
              </button>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {aviso && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-[12px] font-semibold text-[#15803D]">
                <Check className="h-3.5 w-3.5" /> {aviso}
              </span>
            )}

            {(totalPendientesRev > 0 || falloRev) && (
              <button
                type="button"
                onClick={() => setRevisionAbierta((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold transition ${
                  revisionAbierta
                    ? "border-[#B45309] bg-[#D97706] text-white shadow-sm"
                    : "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Por revisar</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${
                    revisionAbierta ? "bg-white/25 text-white" : "bg-[#FDE68A] text-[#92400E]"
                  }`}
                >
                  {falloRev ? "!" : totalPendientesRev}
                </span>
              </button>
            )}

            {/* Cápsula diferenciada verde hoja de cálculo para acciones Excel */}
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#86EFAC] bg-[#F0FDF4] shadow-[0_1px_2px_rgba(21,128,61,0.06)]">
              <button
                type="button"
                onClick={() => setModalImportar(true)}
                title="Subir archivo o pegar desde Excel"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-semibold text-[#15803D] transition hover:bg-[#DCFCE7]"
              >
                <Upload className="h-3.5 w-3.5 text-[#16A34A]" /> Subir
              </button>
              <span className="h-4 w-px bg-[#86EFAC]" aria-hidden="true" />
              <a
                href="/api/talento-humano/archivo?descargar=1"
                title="Descargar libro Excel completo"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-semibold text-[#15803D] transition hover:bg-[#DCFCE7]"
              >
                <Download className="h-3.5 w-3.5 text-[#16A34A]" /> Exportar Excel
              </a>
            </div>

            {/* Botón protagonista destacado para ir al tablero de gráficas en vivo */}
            <Link
              href="/talento-humano"
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#0E245E] via-[#17388A] to-[#2563EB] px-4 py-1.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(29,88,216,0.28)] ring-1 ring-[#1E40AF]/30 transition hover:-translate-y-[1px] hover:shadow-[0_6px_16px_rgba(29,88,216,0.36)]"
            >
              <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_0_3px_rgba(52,211,153,0.25)]" />
              <BarChart3 className="h-4 w-4 text-white" />
              <span>Ver gráficas en vivo</span>
            </Link>

            {esTablaBD && (
              <button
                type="button"
                onClick={() => {
                  setFichaFila(
                    slugTabla === "empleados"
                      ? {
                          activo: true,
                          tiene_hijos: false,
                          num_hijos: 0,
                          plan_complementario: false,
                          valor_plan: 0,
                        }
                      : slugTabla === "accidentes"
                      ? {
                          anio: new Date().getFullYear(),
                          mes: new Date().getMonth() + 1,
                          hubo_accidente: false,
                          num_accidentes: 0,
                          dias_incapacidad: 0,
                        }
                      : slugTabla === "areas"
                      ? { activa: true }
                      : {},
                  );
                  setEsNuevaFicha(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-1.5 text-[12.5px] font-bold text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
              >
                <Plus className="h-3.5 w-3.5" /> Nuevo {tabla.singular}
              </button>
            )}
          </div>
        </div>

        {revisionAbierta && (
          <PanelRevisionTH
            datos={datosRev}
            fallo={falloRev}
            cargando={cargandoRev}
            onReintentar={reintentarRev}
            onCerrar={() => setRevisionAbierta(false)}
            onIr={irA}
          />
        )}

        {/* 2. PESTAÑAS LIMPIAS Y PROPORCIONADAS ESTILO CARTERA */}
        <div className="flex flex-wrap items-center gap-1.5">
          {ORDEN_PESTANAS.map((p) => {
            const activa = pestana === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPestana(p.id)}
                className={`rounded-lg px-3.5 py-2 text-[12.5px] font-semibold leading-snug transition ${
                  activa
                    ? "bg-[#0E245E] text-white shadow-sm"
                    : "border border-[#DCE8FA] bg-white text-[#47597A] hover:border-[#94A3B8] hover:text-[#0E245E]"
                }`}
              >
                {p.etiqueta}
              </button>
            );
          })}
        </div>

        {errorAccion && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#B91C1C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{errorAccion}</span>
            <button type="button" onClick={() => setErrorAccion(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* PESTAÑAS ESPECIALES */}
        {pestana === "cumpleanos" && (
          <VistaCumpleanosTH
            empleados={catalogoEmp}
            areas={areas}
            onIrAPersonal={(doc) => irA("empleados", doc, "personal")}
          />
        )}

        {pestana === "clima" && (
          <VistaClimaTH
            onGuardado={(msg) => {
              mostrarAviso(msg);
              setRevision((v) => v + 1);
            }}
          />
        )}

        {pestana === "desempeno" && (
          <VistaDesempenoTH
            onGuardado={(msg) => {
              mostrarAviso(msg);
              setRevision((v) => v + 1);
            }}
          />
        )}

        {/* 3. BARRA DE FILTROS ESTILO CARTERA */}
        {esTablaBD && (
          <div className="rounded-[14px] border border-[#E2EBF8] bg-white px-4 py-3 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
            <div className="flex flex-wrap items-center gap-2">
              {tieneFechasPestana && (
                <>
                  <select
                    value={filtroAnio}
                    onChange={(e) => setFiltroAnio(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los años</option>
                    {aniosDisponibles.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filtroMes}
                    onChange={(e) => setFiltroMes(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los meses</option>
                    {MESES_NOMBRES.map((m, idx) => (
                      <option key={m} value={String(idx + 1)}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setMostrarRango((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium transition ${
                      mostrarRango || fechaDesde || fechaHasta
                        ? "border-[#93C5FD] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                        : "border-[#DCE8FA] bg-white text-[#47597A] hover:border-[#94A3B8]"
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Desde – Hasta
                  </button>
                </>
              )}

              {slugTabla === "empleados" && (
                <>
                  <select
                    value={filtroEstadoEmp}
                    onChange={(e) =>
                      setFiltroEstadoEmp(e.target.value as "activos" | "inactivos" | "todos")
                    }
                    className={selectFiltroCls}
                  >
                    <option value="activos">Solo activos ({resumenPlanta.activos})</option>
                    <option value="inactivos">Retirados ({resumenPlanta.inactivos})</option>
                    <option value="todos">Todos</option>
                  </select>
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todas las áreas</option>
                    {areas.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCat2}
                    onChange={(e) => setFiltroCat2(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todas las sedes</option>
                    {opcionesFiltroDinamicas.cat2.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCat3}
                    onChange={(e) => setFiltroCat3(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los contratos</option>
                    {opcionesFiltroDinamicas.cat3.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {slugTabla === "retiros" && (
                <select
                  value={filtroCat1}
                  onChange={(e) => setFiltroCat1(e.target.value)}
                  className={selectFiltroCls}
                >
                  <option value="">Todos los motivos</option>
                  {opcionesFiltroDinamicas.cat1.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}

              {slugTabla === "ausentismos" && (
                <>
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todas las áreas</option>
                    {opcionesFiltroDinamicas.cat1.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCat2}
                    onChange={(e) => setFiltroCat2(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todas las EPS</option>
                    {opcionesFiltroDinamicas.cat2.map((ep) => (
                      <option key={ep} value={ep}>
                        {ep}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {slugTabla === "incapacidades" && (
                <>
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los estados</option>
                    {opcionesFiltroDinamicas.cat1.map((es) => (
                      <option key={es} value={es}>
                        {es}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCat2}
                    onChange={(e) => setFiltroCat2(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todas las EPS</option>
                    {opcionesFiltroDinamicas.cat2.map((ep) => (
                      <option key={ep} value={ep}>
                        {ep}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCat3}
                    onChange={(e) => setFiltroCat3(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los tipos</option>
                    {opcionesFiltroDinamicas.cat3.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {slugTabla === "accidentes" && (
                <>
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los meses</option>
                    <option value="con">Con accidente</option>
                    <option value="sin">Sin accidentes</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void registrarMesSinAccidentes()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-[12px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Mes actual sin accidentes
                  </button>
                </>
              )}

              {slugTabla === "cursos" && (
                <>
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Toda la vigencia</option>
                    <option value="vencido">Vencidos</option>
                    <option value="por_vencer">Por vencer (≤ 60 días)</option>
                    <option value="sin_fecha">Sin fecha</option>
                    <option value="al_dia">Al día</option>
                  </select>
                  <select
                    value={filtroCat2}
                    onChange={(e) => setFiltroCat2(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los contratos</option>
                    {opcionesFiltroDinamicas.cat2.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {slugTabla === "capacitaciones" && (
                <>
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los estados</option>
                    {opcionesFiltroDinamicas.cat1.map((es) => (
                      <option key={es} value={es}>
                        {es}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCat2}
                    onChange={(e) => setFiltroCat2(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los responsables</option>
                    {opcionesFiltroDinamicas.cat2.map((re) => (
                      <option key={re} value={re}>
                        {re}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <div className="relative ml-auto min-w-[240px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar nombre, cédula, motivo o fecha…"
                  className="w-full rounded-lg border border-[#DCE8FA] py-1.5 pl-8 pr-7 text-[12.5px] text-[#0E245E] outline-none focus:border-[#1D58D8]"
                />
                {busqueda && (
                  <button
                    type="button"
                    onClick={() => setBusqueda("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#47597A]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {hayFiltroActivo && (
                <button
                  type="button"
                  onClick={limpiarTodosLosFiltros}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8FA] px-2.5 py-1.5 text-[12px] font-semibold text-[#47597A] hover:border-[#94A3B8]"
                >
                  <X className="h-3 w-3" /> Quitar filtros
                </button>
              )}
            </div>

            {mostrarRango && tieneFechasPestana && (
              <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-[#EEF3FB] pt-2.5 text-[12px]">
                <span className="font-semibold text-[#47597A]">Rango de fechas:</span>
                <label className="flex items-center gap-1.5 text-[#47597A]">
                  Desde
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => setFechaDesde(e.target.value)}
                    className="rounded-lg border border-[#DCE8FA] px-2 py-1 text-[12px] text-[#0E245E]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[#47597A]">
                  Hasta
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => setFechaHasta(e.target.value)}
                    className="rounded-lg border border-[#DCE8FA] px-2 py-1 text-[12px] text-[#0E245E]"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* 4. TARJETA PRINCIPAL DE DATOS */}
        {esTablaBD && (
          <div className="rounded-[14px] border border-[#E2EBF8] bg-white p-4 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              {slugTabla === "empleados" ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {VISTAS_EMPLEADOS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVistaEmp(v.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition ${
                        vistaEmp === v.id
                          ? "bg-[#EEF4FD] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                          : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0E245E]"
                      }`}
                    >
                      {v.etiqueta}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setAgruparPorArea((v) => !v)}
                    className={`ml-1 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold transition ${
                      agruparPorArea
                        ? "border-[#0E245E] bg-[#0E245E] text-white"
                        : "border-[#DCE8FA] bg-white text-[#47597A] hover:border-[#94A3B8]"
                    }`}
                  >
                    <FolderTree className="h-3.5 w-3.5" /> Agrupar por área
                  </button>
                </div>
              ) : (
                <p className="text-[12px] text-[#64748B]">{tabla.descripcion}</p>
              )}

              <span className="text-[12px] font-semibold text-[#47597A]">{resumenFiltroVivo}</span>
            </div>

            {/* CHIPS VISIBLES DE COLUMNAS FILTRADAS */}
            {entradasFiltrosColActivos.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-[#F8FBFF] px-3 py-2">
                <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#1D4ED8]">
                  <IconoEmbudo activo className="h-3 w-3" /> Columnas filtradas:
                </span>
                {entradasFiltrosColActivos.map(([col, est]) => {
                  const desc = mapaDescriptoresColumna.get(col);
                  if (!desc) return null;
                  const resumenTxt = resumirFiltroColumna(desc, est, filas, nombreArea);
                  return (
                    <span
                      key={col}
                      className="inline-flex items-center gap-1 rounded-full border border-[#93C5FD] bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0E245E] shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => setColFiltroAbierta((actual) => (actual === col ? null : col))}
                        className="hover:text-[#1D58D8]"
                      >
                        <span className="text-[#64748B]">{desc.etiqueta}:</span> {resumenTxt}
                      </button>
                      <button
                        type="button"
                        onClick={() => actualizarFiltroColumna(col, null)}
                        title={`Quitar filtro de ${desc.etiqueta}`}
                        className="ml-0.5 rounded-full p-0.5 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#B91C1C]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setFiltrosColumna({});
                    setColFiltroAbierta(null);
                  }}
                  className="ml-auto text-[11.5px] font-semibold text-[#1D58D8] hover:underline"
                >
                  Limpiar filtros de columnas
                </button>
              </div>
            )}

            {fallo && (
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#B91C1C]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>No se pudieron traer los datos: {fallo}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#E2EBF8] text-left text-[11px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                    <th className="w-10 py-2.5 pr-2 text-center">#</th>
                    {columnasVisibles.map((c) => {
                      const fijoIzq = slugTabla === "empleados" && c.col === "nombre_completo";
                      const tieneFiltro = esFiltroColumnaActivo(filtrosColumna[c.col]);
                      const menuAbierto = colFiltroAbierta === c.col;
                      const activaOrd = ordenCol === c.col;
                      return (
                        <th
                          key={c.col}
                          style={{ minWidth: c.anchoMin }}
                          className={`py-2 pr-3 ${
                            fijoIzq ? "sticky left-0 z-20 bg-white" : ""
                          }`}
                        >
                          <button
                            ref={(el) => {
                              botonesHeaderRef.current[c.col] = el;
                            }}
                            type="button"
                            onClick={() =>
                              setColFiltroAbierta((actual) => (actual === c.col ? null : c.col))
                            }
                            title={`Filtrar por ${c.etiqueta}`}
                            className={`group/th inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 uppercase tracking-[0.06em] transition ${
                              tieneFiltro
                                ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#93C5FD]"
                                : menuAbierto
                                ? "bg-[#F1F5F9] text-[#0E245E]"
                                : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0E245E]"
                            }`}
                          >
                            <span>{c.etiqueta}</span>
                            <IconoEmbudo
                              activo={tieneFiltro}
                              className={`h-3 w-3 shrink-0 transition ${
                                tieneFiltro
                                  ? "text-[#1D58D8]"
                                  : menuAbierto
                                  ? "text-[#0E245E]"
                                  : "text-[#94A3B8] group-hover/th:text-[#1D58D8]"
                              }`}
                            />
                            {activaOrd &&
                              (ordenAsc ? (
                                <ArrowUp className="h-2.5 w-2.5 text-[#1D58D8]" />
                              ) : (
                                <ArrowDown className="h-2.5 w-2.5 text-[#1D58D8]" />
                              ))}
                          </button>
                        </th>
                      );
                    })}
                    {mostrarColTotalSalario && (
                      <th className="min-w-[140px] py-2 pr-3 text-right">
                        <button
                          ref={(el) => {
                            botonesHeaderRef.current.__total_salario__ = el;
                          }}
                          type="button"
                          onClick={() =>
                            setColFiltroAbierta((actual) =>
                              actual === "__total_salario__" ? null : "__total_salario__",
                            )
                          }
                          title="Filtrar por Total salario"
                          className={`group/th inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 uppercase tracking-[0.06em] transition ${
                            esFiltroColumnaActivo(filtrosColumna.__total_salario__)
                              ? "bg-[#ECFDF5] text-[#047857] ring-1 ring-[#6EE7B7]"
                              : colFiltroAbierta === "__total_salario__"
                              ? "bg-[#F1F5F9] text-[#047857]"
                              : "text-[#047857] hover:bg-[#ECFDF5]/60"
                          }`}
                        >
                          <span>Total salario</span>
                          <IconoEmbudo
                            activo={esFiltroColumnaActivo(filtrosColumna.__total_salario__)}
                            className="h-3 w-3 shrink-0"
                          />
                          {ordenCol === "__total_salario__" &&
                            (ordenAsc ? (
                              <ArrowUp className="h-2.5 w-2.5" />
                            ) : (
                              <ArrowDown className="h-2.5 w-2.5" />
                            ))}
                        </button>
                      </th>
                    )}
                    <th className="w-24 py-2.5 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {cargando && (
                    <tr>
                      <td
                        colSpan={columnasVisibles.length + (mostrarColTotalSalario ? 3 : 2)}
                        className="py-10 text-center text-[#94A3B8]"
                      >
                        <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" /> Cargando…
                      </td>
                    </tr>
                  )}
                  {!cargando && visibles.length === 0 && !fallo && (
                    <tr>
                      <td
                        colSpan={columnasVisibles.length + (mostrarColTotalSalario ? 3 : 2)}
                        className="py-10 text-center text-[#94A3B8]"
                      >
                        No hay registros para este filtro.{" "}
                        {hayFiltroActivo && (
                          <button
                            type="button"
                            onClick={limpiarTodosLosFiltros}
                            className="ml-1 font-semibold text-[#1D58D8] hover:underline"
                          >
                            Quitar filtros
                          </button>
                        )}
                      </td>
                    </tr>
                  )}

                  {!cargando &&
                    (gruposPersonal
                      ? gruposPersonal.map(([nomGrupo, filasGrupo]) => {
                          const colapsada = areasColapsadas.has(nomGrupo);
                          return (
                            <React.Fragment key={nomGrupo}>
                              <tr className="border-b border-[#E2EBF8] bg-[#F8FAFF]">
                                <td
                                  colSpan={
                                    columnasVisibles.length + (mostrarColTotalSalario ? 3 : 2)
                                  }
                                  className="px-3 py-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAreasColapsadas((prev) => {
                                        const n = new Set(prev);
                                        if (n.has(nomGrupo)) n.delete(nomGrupo);
                                        else n.add(nomGrupo);
                                        return n;
                                      })
                                    }
                                    className="flex w-full items-center gap-2 text-left text-[12px] font-bold text-[#0E245E]"
                                  >
                                    {colapsada ? (
                                      <ChevronRight className="h-4 w-4 text-[#1D58D8]" />
                                    ) : (
                                      <ChevronDown className="h-4 w-4 text-[#1D58D8]" />
                                    )}
                                    <span>{nomGrupo}</span>
                                    <span className="rounded-full bg-[#EBF3FE] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                                      {filasGrupo.length}
                                    </span>
                                  </button>
                                </td>
                              </tr>
                              {!colapsada &&
                                filasGrupo.map((f, idx) => renderizarFilaTabla(f, idx))}
                            </React.Fragment>
                          );
                        })
                      : visibles.map((f, idx) => renderizarFilaTabla(f, idx)))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MENÚ DESPLEGABLE DE FILTRO POR COLUMNA */}
      {descriptorAbierto && (
        <MenuFiltroColumnaTH
          descriptor={descriptorAbierto}
          anclaEl={botonesHeaderRef.current[descriptorAbierto.col] ?? null}
          filasBase={filasBaseMenuColumna}
          todasFilas={filas}
          nombreArea={nombreArea}
          filtroActual={filtrosColumna[descriptorAbierto.col]}
          ordenActivo={
            ordenCol === descriptorAbierto.col ? (ordenAsc ? "asc" : "desc") : null
          }
          onCambiarOrden={(dir) => {
            if (!dir) {
              setOrdenCol("");
            } else {
              setOrdenCol(descriptorAbierto.col);
              setOrdenAsc(dir === "asc");
            }
          }}
          onCambiarFiltro={(nuevo) => actualizarFiltroColumna(descriptorAbierto.col, nuevo)}
          onCerrar={() => setColFiltroAbierta(null)}
        />
      )}

      {/* FICHA LATERAL DESLIZABLE */}
      {fichaFila && (
        <FichaLateralTH
          tabla={tabla}
          areas={areas}
          empleados={catalogoEmp}
          inicial={fichaFila}
          esNuevo={esNuevaFicha}
          guardando={guardandoFicha}
          posicion={idxFichaEnVisibles >= 0 ? `${idxFichaEnVisibles + 1} de ${visibles.length}` : null}
          onAnterior={
            idxFichaEnVisibles > 0 ? () => setFichaFila(visibles[idxFichaEnVisibles - 1]) : undefined
          }
          onSiguiente={
            idxFichaEnVisibles >= 0 && idxFichaEnVisibles < visibles.length - 1
              ? () => setFichaFila(visibles[idxFichaEnVisibles + 1])
              : undefined
          }
          onCerrar={() => setFichaFila(null)}
          onGuardar={guardarDesdeFicha}
        />
      )}

      {modalImportar && (
        <ModalImportarTH
          esAdmin={esAdmin}
          onCerrar={() => setModalImportar(false)}
          onImportado={async (msg) => {
            setModalImportar(false);
            mostrarAviso(msg);
            setRevision((v) => v + 1);
            await traer(false);
          }}
        />
      )}
    </div>
  );

  function renderizarFilaTabla(f: Fila, rowIdx: number) {
    const idNum = Number(f.id);
    const totalSal = (Number(f.salario) || 0) + (Number(f.auxilio_vivienda) || 0);
    const seleccionada = Boolean(fichaFila && !esNuevaFicha && Number(fichaFila.id) === idNum);

    return (
      <tr
        key={String(f.id)}
        className={`group border-b border-[#F1F5F9] transition-colors ${
          seleccionada ? "bg-[#EFF6FF]/70" : "hover:bg-[#F8FAFC]"
        }`}
      >
        <td className="py-2 pr-2 text-center text-[11.5px] font-medium tabular-nums text-[#94A3B8]">
          {rowIdx + 1}
        </td>

        {columnasVisibles.map((c) => {
          const fijoIzq = slugTabla === "empleados" && c.col === "nombre_completo";
          const cellKey = `${idNum}-${c.col}`;
          return (
            <td
              key={c.col}
              style={{ minWidth: c.anchoMin }}
              className={`py-2 pr-3 align-middle ${
                fijoIzq ? "sticky left-0 z-10 bg-white group-hover:bg-[#F8FAFC]" : ""
              } ${celdaGuardando === cellKey ? "bg-[#EFF6FF]" : ""}`}
            >
              <CeldaFluidaTH
                fila={f}
                campo={c}
                slugTabla={slugTabla}
                areas={areas}
                nombreAreaResuelto={c.col === "area_id" ? nombreArea(f.area_id) : undefined}
                editando={celdaActiva === cellKey}
                onActivar={() => setCeldaActiva(cellKey)}
                onSalir={() => setCeldaActiva((actual) => (actual === cellKey ? null : actual))}
                onAbrirFicha={() => {
                  setFichaFila(f);
                  setEsNuevaFicha(false);
                }}
                diasNoCuadran={c.col === "numero_dias" && diasDescuadrados(f)}
                onGuardar={(cambios) => guardarCambiosCelda(idNum, cambios)}
              />
            </td>
          );
        })}

        {mostrarColTotalSalario && (
          <td className="py-2 pr-3 text-right font-bold tabular-nums text-[#047857]">
            {totalSal > 0 ? fmtDinero(totalSal) : "—"}
          </td>
        )}

        <td className="whitespace-nowrap py-2 text-right">
          {slugTabla === "capacitaciones" && f.se_realizo !== true && (
            <button
              type="button"
              title="Marcar ejecutada en 1 clic"
              onClick={() =>
                void guardarCambiosCelda(idNum, {
                  se_realizo: true,
                  estado: "Ejecutada",
                  fecha_ejecutada: f.fecha_programada || new Date().toISOString().slice(0, 10),
                })
              }
              className="mr-1 inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D] hover:bg-[#DCFCE7]"
            >
              <CheckCircle2 className="h-3 w-3" /> Ejecutada
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setFichaFila(f);
              setEsNuevaFicha(false);
            }}
            title="Abrir ficha lateral"
            className="mr-0.5 rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#EEF4FD] hover:text-[#1D58D8]"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
          </button>

          {esAdmin && (
            <button
              type="button"
              onClick={() => void borrarFila(f.id)}
              title="Eliminar registro"
              className="rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </td>
      </tr>
    );
  }
}

/* =====================================================================
   MENÚ DESPLEGABLE DE FILTRO POR COLUMNA (FILTRADO REAL EN VIVO)
   ===================================================================== */

function MenuFiltroColumnaTH({
  descriptor,
  anclaEl,
  filasBase,
  todasFilas,
  nombreArea,
  filtroActual,
  ordenActivo,
  onCambiarOrden,
  onCambiarFiltro,
  onCerrar,
}: {
  descriptor: DescriptorColumnaFiltro;
  anclaEl: HTMLElement | null;
  filasBase: Fila[];
  todasFilas: Fila[];
  nombreArea: (id: unknown) => string;
  filtroActual?: FiltroColumnaEstado;
  ordenActivo: "asc" | "desc" | null;
  onCambiarOrden: (dir: "asc" | "desc" | null) => void;
  onCambiarFiltro: (nuevo: FiltroColumnaEstado | null) => void;
  onCerrar: () => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [busquedaInterna, setBusquedaInterna] = useState(filtroActual?.texto ?? "");
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 140, left: 120 });
  const [aniosExpandidos, setAniosExpandidos] = useState<Set<string>>(new Set());

  const esColFecha = descriptor.tipo === "fecha" || descriptor.tipo === "cursoFecha";

  const recalcularPosicion = useCallback(() => {
    if (!anclaEl) {
      setPos({ top: 160, left: Math.max(16, Math.round(window.innerWidth / 2 - 160)) });
      return;
    }
    const r = anclaEl.getBoundingClientRect();
    const anchoMenu = 316;
    const altoEstimado = esColFecha ? 430 : 385;
    const left = Math.min(
      Math.max(12, r.left),
      Math.max(12, window.innerWidth - anchoMenu - 16),
    );
    const cabeAbajo = r.bottom + altoEstimado < window.innerHeight || r.top < altoEstimado;
    const top = cabeAbajo ? r.bottom + 6 : Math.max(12, r.top - altoEstimado - 6);
    setPos({ top, left });
  }, [anclaEl, esColFecha]);

  useEffect(() => {
    setBusquedaInterna(filtroActual?.texto ?? "");
    recalcularPosicion();
    window.addEventListener("resize", recalcularPosicion);
    window.addEventListener("scroll", recalcularPosicion, true);
    return () => {
      window.removeEventListener("resize", recalcularPosicion);
      window.removeEventListener("scroll", recalcularPosicion, true);
    };
    // Solo al abrir o cambiar de columna
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [descriptor.col, recalcularPosicion]);

  useEffect(() => {
    const alClicFuera = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anclaEl?.contains(target)) return;
      onCerrar();
    };
    const alEscape = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onCerrar();
    };
    document.addEventListener("mousedown", alClicFuera);
    document.addEventListener("keydown", alEscape);
    return () => {
      document.removeEventListener("mousedown", alClicFuera);
      document.removeEventListener("keydown", alEscape);
    };
  }, [anclaEl, onCerrar]);

  // Valores únicos reales para columnas regulares
  const opcionesValores = useMemo(() => {
    const conteo = new Map<
      string,
      { clave: string; etiqueta: string; cantidad: number; ordenNum?: number }
    >();
    for (const f of filasBase) {
      const r = resolverValorColumna(f, descriptor, nombreArea);
      const ex = conteo.get(r.clave);
      if (ex) ex.cantidad += 1;
      else {
        conteo.set(r.clave, {
          clave: r.clave,
          etiqueta: r.etiqueta,
          cantidad: 1,
          ordenNum: r.ordenNum,
        });
      }
    }
    if (filtroActual?.claves) {
      for (const k of filtroActual.claves) {
        if (!conteo.has(k)) {
          let etq = k === "__VACIO__" ? "(Vacíos)" : k;
          for (const f of todasFilas) {
            const r = resolverValorColumna(f, descriptor, nombreArea);
            if (r.clave === k) {
              etq = r.etiqueta;
              break;
            }
          }
          conteo.set(k, { clave: k, etiqueta: etq, cantidad: 0 });
        }
      }
    }
    return Array.from(conteo.values()).sort((a, b) => {
      if (a.clave === "__VACIO__") return 1;
      if (b.clave === "__VACIO__") return -1;
      if (a.ordenNum !== undefined && b.ordenNum !== undefined) return a.ordenNum - b.ordenNum;
      return a.etiqueta.localeCompare(b.etiqueta, "es");
    });
  }, [filasBase, todasFilas, descriptor, nombreArea, filtroActual?.claves]);

  // Árbol Año -> Mes para columnas de fecha
  const datosArbolFecha = useMemo(() => {
    if (!esColFecha) return { anios: [], especiales: [] };
    const porAnio = new Map<string, Map<number, number>>();
    const especialesMap = new Map<string, { clave: string; etiqueta: string; cantidad: number }>();

    for (const f of filasBase) {
      const r = resolverValorColumna(f, descriptor, nombreArea);
      if (r.isoFecha) {
        const y = r.isoFecha.slice(0, 4);
        const m = Number(r.isoFecha.slice(5, 7));
        if (!porAnio.has(y)) porAnio.set(y, new Map());
        const mMap = porAnio.get(y)!;
        mMap.set(m, (mMap.get(m) ?? 0) + 1);
      } else {
        const ex = especialesMap.get(r.clave);
        if (ex) ex.cantidad += 1;
        else especialesMap.set(r.clave, { clave: r.clave, etiqueta: r.etiqueta, cantidad: 1 });
      }
    }

    if (filtroActual?.periodosFecha) {
      for (const p of filtroActual.periodosFecha) {
        if (/^\d{4}-\d{2}$/.test(p)) {
          const [y, ms] = p.split("-");
          const m = Number(ms);
          if (!porAnio.has(y)) porAnio.set(y, new Map());
          if (!porAnio.get(y)!.has(m)) porAnio.get(y)!.set(m, 0);
        } else if (!especialesMap.has(p)) {
          especialesMap.set(p, { clave: p, etiqueta: etiquetaPeriodoClave(p), cantidad: 0 });
        }
      }
    }

    const anios = Array.from(porAnio.entries())
      .sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([anio, mesesMap]) => {
        const meses = Array.from(mesesMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([mesNum, cantidad]) => ({
            clave: `${anio}-${String(mesNum).padStart(2, "0")}`,
            mesNum,
            etiqueta: MESES_NOMBRES[mesNum - 1] ?? String(mesNum),
            cantidad,
          }));
        const total = meses.reduce((acc, x) => acc + x.cantidad, 0);
        return { anio, total, meses };
      });

    const especiales = Array.from(especialesMap.values());
    return { anios, especiales };
  }, [esColFecha, filasBase, descriptor, nombreArea, filtroActual?.periodosFecha]);

  useEffect(() => {
    if (!esColFecha || datosArbolFecha.anios.length === 0) return;
    if (datosArbolFecha.anios.length <= 2) {
      setAniosExpandidos(new Set(datosArbolFecha.anios.map((a) => a.anio)));
    } else {
      setAniosExpandidos(new Set([datosArbolFecha.anios[0].anio]));
    }
  }, [esColFecha, descriptor.col, datosArbolFecha.anios.length]);

  const opcionesVisibles = useMemo(() => {
    if (!busquedaInterna.trim()) return opcionesValores;
    return opcionesValores.filter((o) =>
      coincidePalabras(sinAcentos(o.etiqueta), busquedaInterna),
    );
  }, [opcionesValores, busquedaInterna]);

  const aniosFechaVisibles = useMemo(() => {
    if (!busquedaInterna.trim()) return datosArbolFecha.anios;
    return datosArbolFecha.anios
      .map((a) => {
        if (coincidePalabras(a.anio, busquedaInterna)) return a;
        const mesesFilt = a.meses.filter((m) =>
          coincidePalabras(sinAcentos(`${m.etiqueta} ${a.anio}`), busquedaInterna),
        );
        if (mesesFilt.length === 0) return null;
        return {
          ...a,
          meses: mesesFilt,
          total: mesesFilt.reduce((s, x) => s + x.cantidad, 0),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [datosArbolFecha.anios, busquedaInterna]);

  const especialesFechaVisibles = useMemo(() => {
    if (!busquedaInterna.trim()) return datosArbolFecha.especiales;
    return datosArbolFecha.especiales.filter((e) =>
      coincidePalabras(sinAcentos(e.etiqueta), busquedaInterna),
    );
  }, [datosArbolFecha.especiales, busquedaInterna]);

  // 1. Escribir en el buscador FILTRA EN VIVO la tabla inmediatamente
  const manejarCambioBusqueda = (valor: string) => {
    setBusquedaInterna(valor);
    const limpio = valor.trim();
    // Si no hay casillas manuales fijadas, el texto filtra en vivo de inmediato
    const sinCasillasManuales =
      (!filtroActual?.claves || filtroActual.claves.length === 0) &&
      (!filtroActual?.periodosFecha || filtroActual.periodosFecha.length === 0);

    if (sinCasillasManuales) {
      onCambiarFiltro({
        ...filtroActual,
        texto: limpio || undefined,
      });
    }
  };

  // 2. Clic directo en valores: marca lo que SÍ quieres ver (y suma si marcas otro)
  const clavesSeleccionadas = useMemo(
    () => new Set<string>(filtroActual?.claves ?? []),
    [filtroActual?.claves],
  );

  const alternarValor = (clave: string) => {
    const nuevo = new Set(clavesSeleccionadas);
    if (nuevo.has(clave)) nuevo.delete(clave);
    else nuevo.add(clave);

    const arr = Array.from(nuevo);
    onCambiarFiltro({
      desde: filtroActual?.desde,
      hasta: filtroActual?.hasta,
      claves: arr.length > 0 ? arr : undefined,
      // Al elegir casillas concretas quitamos texto libre para que mande tu selección
      texto: undefined,
    });
  };

  // 3. Clic directo en años / meses (fechas)
  const periodosSeleccionados = useMemo(
    () => new Set<string>(filtroActual?.periodosFecha ?? []),
    [filtroActual?.periodosFecha],
  );

  const guardarPeriodos = (nuevo: Set<string>) => {
    const arr = Array.from(nuevo);
    onCambiarFiltro({
      desde: filtroActual?.desde,
      hasta: filtroActual?.hasta,
      periodosFecha: arr.length > 0 ? arr : undefined,
      texto: undefined,
    });
  };

  const alternarPeriodoFecha = (pClave: string) => {
    const nuevo = new Set(periodosSeleccionados);
    if (nuevo.has(pClave)) nuevo.delete(pClave);
    else nuevo.add(pClave);
    guardarPeriodos(nuevo);
  };

  const alternarAnioFecha = (clavesMeses: string[]) => {
    const todosMarcados =
      clavesMeses.length > 0 && clavesMeses.every((k) => periodosSeleccionados.has(k));
    const nuevo = new Set(periodosSeleccionados);
    for (const k of clavesMeses) {
      if (todosMarcados) nuevo.delete(k);
      else nuevo.add(k);
    }
    guardarPeriodos(nuevo);
  };

  // 4. Botón Aplicar / Enter: si el usuario escribió texto y no tocó casillas, fija las opciones coincidentes
  const confirmarYCerrar = () => {
    const q = busquedaInterna.trim();
    if (q) {
      if (
        !esColFecha &&
        (!filtroActual?.claves || filtroActual.claves.length === 0) &&
        opcionesVisibles.length > 0
      ) {
        onCambiarFiltro({
          ...filtroActual,
          claves: opcionesVisibles.map((o) => o.clave),
          texto: undefined,
        });
      } else if (
        esColFecha &&
        (!filtroActual?.periodosFecha || filtroActual.periodosFecha.length === 0)
      ) {
        const per = [
          ...aniosFechaVisibles.flatMap((a) => a.meses.map((m) => m.clave)),
          ...especialesFechaVisibles.map((e) => e.clave),
        ];
        if (per.length > 0) {
          onCambiarFiltro({
            ...filtroActual,
            periodosFecha: per,
            texto: undefined,
          });
        } else {
          onCambiarFiltro({ ...filtroActual, texto: q });
        }
      }
    }
    onCerrar();
  };

  const tieneFiltroEstaCol = esFiltroColumnaActivo(filtroActual);
  const mostrandoTodos = !tieneFiltroEstaCol;

  return (
    <div
      ref={panelRef}
      style={{ top: pos.top, left: pos.left }}
      className="fixed z-[70] w-[316px] rounded-xl border border-[#DCE8FA] bg-white shadow-[0_14px_38px_rgba(14,36,94,0.16)]"
    >
      {/* Cabecera */}
      <div className="flex items-center justify-between border-b border-[#EEF3FB] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <IconoEmbudo activo={tieneFiltroEstaCol} className="h-3.5 w-3.5 shrink-0 text-[#1D58D8]" />
          <span className="truncate text-[12.5px] font-bold text-[#0E245E]">
            Filtrar: {descriptor.etiqueta}
          </span>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-md p-1 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Ordenamiento opcional */}
      <div className="flex items-center gap-1.5 border-b border-[#EEF3FB] bg-[#F8FAFC] px-3 py-1.5">
        <button
          type="button"
          onClick={() => onCambiarOrden(ordenActivo === "asc" ? null : "asc")}
          className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
            ordenActivo === "asc"
              ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
              : "border-[#E2E8F0] bg-white text-[#47597A] hover:border-[#CBD5E1]"
          }`}
        >
          <ArrowUp className="h-3 w-3" />
          {descriptor.tipo === "dinero" || descriptor.tipo === "numero" ? "Menor a mayor" : "A → Z"}
        </button>
        <button
          type="button"
          onClick={() => onCambiarOrden(ordenActivo === "desc" ? null : "desc")}
          className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
            ordenActivo === "desc"
              ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
              : "border-[#E2E8F0] bg-white text-[#47597A] hover:border-[#CBD5E1]"
          }`}
        >
          <ArrowDown className="h-3 w-3" />
          {descriptor.tipo === "dinero" || descriptor.tipo === "numero" ? "Mayor a menor" : "Z → A"}
        </button>
      </div>

      {/* Rango Desde-Hasta en columnas de fecha */}
      {esColFecha && (
        <div className="grid grid-cols-2 gap-2 border-b border-[#EEF3FB] px-3 py-2.5">
          <label className="block text-[11px] font-semibold text-[#64748B]">
            Desde
            <input
              type="date"
              value={filtroActual?.desde ?? ""}
              onChange={(e) =>
                onCambiarFiltro({
                  ...filtroActual,
                  desde: e.target.value || undefined,
                })
              }
              className="mt-0.5 w-full rounded-lg border border-[#DCE8FA] px-2 py-1 text-[11.5px] font-normal text-[#0E245E] outline-none focus:border-[#1D58D8]"
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#64748B]">
            Hasta
            <input
              type="date"
              value={filtroActual?.hasta ?? ""}
              onChange={(e) =>
                onCambiarFiltro({
                  ...filtroActual,
                  hasta: e.target.value || undefined,
                })
              }
              className="mt-0.5 w-full rounded-lg border border-[#DCE8FA] px-2 py-1 text-[11.5px] font-normal text-[#0E245E] outline-none focus:border-[#1D58D8]"
            />
          </label>
        </div>
      )}

      {/* Buscador interno que filtra en vivo */}
      <div className="px-3 pt-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
          <input
            autoFocus
            value={busquedaInterna}
            onChange={(e) => manejarCambioBusqueda(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirmarYCerrar();
              }
            }}
            placeholder={
              esColFecha
                ? "Escribe año o mes (ej: oct 2026)…"
                : `Escribe para filtrar ${descriptor.etiqueta.toLowerCase()}…`
            }
            className="w-full rounded-lg border border-[#DCE8FA] py-1.5 pl-8 pr-7 text-[12px] text-[#0E245E] outline-none focus:border-[#1D58D8]"
          />
          {busquedaInterna && (
            <button
              type="button"
              onClick={() => manejarCambioBusqueda("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#47597A]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Lista de valores: clic directo marca lo que SÍ quieres filtrar */}
      <div className="px-3 py-2">
        <button
          type="button"
          onClick={() => {
            setBusquedaInterna("");
            onCambiarFiltro(null);
          }}
          className={`mb-1.5 flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[12px] font-semibold transition ${
            mostrandoTodos
              ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#47597A] hover:border-[#CBD5E1] hover:text-[#0E245E]"
          }`}
        >
          <span className="flex items-center gap-2">
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                mostrandoTodos
                  ? "border-[#1D58D8] bg-[#1D58D8] text-white"
                  : "border-[#CBD5E1] bg-white"
              }`}
            >
              {mostrandoTodos && <Check className="h-2.5 w-2.5 stroke-[3]" />}
            </span>
            <span>Mostrar todos (sin filtro)</span>
          </span>
          <span className="text-[11px] tabular-nums opacity-75">{filasBase.length}</span>
        </button>

        <div className="max-h-[210px] space-y-0.5 overflow-y-auto pr-0.5">
          {esColFecha ? (
            <>
              {aniosFechaVisibles.map((grupoAnio) => {
                const expandido =
                  Boolean(busquedaInterna.trim()) || aniosExpandidos.has(grupoAnio.anio);
                const clavesMeses = grupoAnio.meses.map((m) => m.clave);
                const marcados = clavesMeses.filter((k) => periodosSeleccionados.has(k)).length;
                const todoAnio = marcados === clavesMeses.length && clavesMeses.length > 0;
                const parcialAnio = marcados > 0 && marcados < clavesMeses.length;

                return (
                  <div key={grupoAnio.anio} className="rounded-lg">
                    <div
                      className={`flex items-center justify-between rounded-lg px-1.5 py-1 transition ${
                        todoAnio || parcialAnio ? "bg-[#EFF6FF]/70" : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setAniosExpandidos((prev) => {
                              const n = new Set(prev);
                              if (n.has(grupoAnio.anio)) n.delete(grupoAnio.anio);
                              else n.add(grupoAnio.anio);
                              return n;
                            })
                          }
                          className="rounded p-0.5 text-[#64748B] hover:bg-[#E2E8F0]"
                        >
                          {expandido ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <input
                          type="checkbox"
                          checked={todoAnio}
                          ref={(el) => {
                            if (el) el.indeterminate = parcialAnio;
                          }}
                          onChange={() => alternarAnioFecha(clavesMeses)}
                          className="h-3.5 w-3.5 cursor-pointer rounded border-[#CBD5E1] accent-[#1D58D8]"
                        />
                        <button
                          type="button"
                          onClick={() => alternarAnioFecha(clavesMeses)}
                          className="flex-1 text-left text-[12px] font-bold text-[#0E245E]"
                        >
                          {grupoAnio.anio}
                        </button>
                      </div>
                      <span className="text-[11px] tabular-nums text-[#94A3B8]">
                        {grupoAnio.total}
                      </span>
                    </div>

                    {expandido && (
                      <div className="ml-6 space-y-0.5 border-l border-[#E2EBF8] pl-2 pt-0.5">
                        {grupoAnio.meses.map((m) => {
                          const activoMes = periodosSeleccionados.has(m.clave);
                          return (
                            <label
                              key={m.clave}
                              className={`flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-[12px] transition ${
                                activoMes
                                  ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                                  : "text-[#334155] hover:bg-[#F8FAFC]"
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={activoMes}
                                  onChange={() => alternarPeriodoFecha(m.clave)}
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#1D58D8]"
                                />
                                <span className="truncate">{m.etiqueta}</span>
                              </span>
                              <span className="text-[11px] tabular-nums text-[#94A3B8]">
                                {m.cantidad}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {especialesFechaVisibles.map((esp) => {
                const activoEsp = periodosSeleccionados.has(esp.clave);
                return (
                  <label
                    key={esp.clave}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-[12px] italic transition ${
                      activoEsp
                        ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                        : "text-[#47597A] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={activoEsp}
                        onChange={() => alternarPeriodoFecha(esp.clave)}
                        className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#1D58D8]"
                      />
                      <span className="truncate">{esp.etiqueta}</span>
                    </span>
                    <span className="text-[11px] tabular-nums text-[#94A3B8]">
                      {esp.cantidad}
                    </span>
                  </label>
                );
              })}

              {aniosFechaVisibles.length === 0 && especialesFechaVisibles.length === 0 && (
                <p className="py-4 text-center text-[12px] text-[#94A3B8]">
                  Sin coincidencias para «{busquedaInterna}».
                </p>
              )}
            </>
          ) : (
            <>
              {opcionesVisibles.map((op) => {
                const marcado = clavesSeleccionadas.has(op.clave);
                const coincideTextoVivo =
                  !clavesSeleccionadas.size && Boolean(filtroActual?.texto?.trim());
                return (
                  <label
                    key={op.clave}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] transition ${
                      marcado
                        ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                        : coincideTextoVivo
                        ? "bg-[#F8FBFF] text-[#0E245E] hover:bg-[#EFF6FF]"
                        : "text-[#1E293B] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={marcado || coincideTextoVivo}
                        onChange={() => alternarValor(op.clave)}
                        className="h-3.5 w-3.5 shrink-0 rounded border-[#CBD5E1] accent-[#1D58D8]"
                      />
                      <span
                        className={`truncate ${
                          op.clave === "__VACIO__" ? "italic text-[#64748B]" : ""
                        }`}
                        title={op.etiqueta}
                      >
                        {op.etiqueta}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-[#94A3B8]">
                      {op.cantidad}
                    </span>
                  </label>
                );
              })}

              {opcionesVisibles.length === 0 && (
                <p className="py-4 text-center text-[12px] text-[#94A3B8]">
                  Sin coincidencias para «{busquedaInterna}».
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Pie del menú */}
      <div className="flex items-center justify-between rounded-b-xl border-t border-[#EEF3FB] bg-[#F8FAFC] px-3 py-2">
        <button
          type="button"
          disabled={!tieneFiltroEstaCol}
          onClick={() => {
            setBusquedaInterna("");
            onCambiarFiltro(null);
          }}
          className="text-[11.5px] font-semibold text-[#B91C1C] hover:underline disabled:cursor-not-allowed disabled:text-[#CBD5E1] disabled:no-underline"
        >
          Limpiar filtro
        </button>
        <button
          type="button"
          onClick={confirmarYCerrar}
          className="rounded-lg bg-[#0E245E] px-3.5 py-1 text-[12px] font-semibold text-white transition hover:bg-[#1A3478]"
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

/* =====================================================================
   CELDA FLUIDA: LIMPIA EN REPOSO, EDITABLE AL CLIC
   ===================================================================== */

function CeldaFluidaTH({
  fila,
  campo,
  slugTabla,
  areas,
  nombreAreaResuelto,
  editando,
  onActivar,
  onSalir,
  onAbrirFicha,
  diasNoCuadran,
  onGuardar,
}: {
  fila: Fila;
  campo: Campo;
  slugTabla: string;
  areas: Area[];
  nombreAreaResuelto?: string;
  editando: boolean;
  onActivar: () => void;
  onSalir: () => void;
  onAbrirFicha: () => void;
  diasNoCuadran: boolean;
  onGuardar: (cambios: Record<string, unknown>) => Promise<void>;
}) {
  const valorCrudo = fila[campo.col];

  const textoInicial = useMemo(() => {
    if (campo.col === "valor_plan") {
      if (valorCrudo != null && valorCrudo !== "" && Number(valorCrudo) > 0) {
        return fmtDinero(valorCrudo);
      }
      const nota = String(fila.nota_plan ?? "").trim();
      if (nota) return nota;
      if (valorCrudo === 0) return "$ 0";
      return "";
    }
    if (campo.tipo === "dinero") return fmtDinero(valorCrudo);
    if (campo.tipo === "fecha") return valorCrudo ? String(valorCrudo).slice(0, 10) : "";
    return valorCrudo == null ? "" : String(valorCrudo);
  }, [campo.col, campo.tipo, valorCrudo, fila.nota_plan]);

  const [texto, setTexto] = useState(textoInicial);
  const [modoOtro, setModoOtro] = useState(false);

  useEffect(() => {
    setTexto(textoInicial);
  }, [textoInicial]);

  if (campo.tipo === "siNo") {
    const valBool = valorCrudo === true ? true : valorCrudo === false ? false : null;
    return (
      <button
        type="button"
        onClick={() => {
          const nuevo = valBool === true ? false : true;
          const cambios: Record<string, unknown> = { [campo.col]: nuevo };
          if (slugTabla === "empleados" && campo.col === "tiene_hijos" && !nuevo) cambios.num_hijos = 0;
          if (slugTabla === "empleados" && campo.col === "plan_complementario" && !nuevo) {
            cambios.valor_plan = 0;
            cambios.nota_plan = "";
          }
          void onGuardar(cambios);
        }}
        className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold transition ${
          valBool === true
            ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
            : valBool === false
            ? "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
            : "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
        }`}
      >
        {valBool === true ? "Sí" : valBool === false ? "No" : "—"}
      </button>
    );
  }

  if (!editando) {
    if (campo.col === "nombre_completo") {
      return (
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onAbrirFicha}
            title="Abrir ficha lateral"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition hover:scale-105 ${colorAvatar(
              valorCrudo,
            )}`}
          >
            {inicialesDe(valorCrudo)}
          </button>
          <button
            type="button"
            onClick={onActivar}
            className="min-w-0 flex-1 rounded-md px-1 py-0.5 text-left font-semibold text-[#0E245E] transition hover:bg-[#EEF4FD]"
          >
            <span className="block truncate">{String(valorCrudo ?? "—")}</span>
          </button>
        </div>
      );
    }

    if (campo.tipo === "cursoFecha") {
      const metaCol = metaColDeCurso(campo.col);
      const modo = String(fila[metaCol] ?? "");
      const iso = valorCrudo ? String(valorCrudo).slice(0, 10) : "";
      const d = iso ? diasHastaHoy(iso) : null;

      let contenido: React.ReactNode;
      if (modo === "NO_APLICA") {
        contenido = (
          <span className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-medium text-[#64748B]">
            No aplica
          </span>
        );
      } else if (modo === "NO_VENCE") {
        contenido = (
          <span className="inline-flex rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0369A1]">
            No vence
          </span>
        );
      } else if (!iso) {
        contenido = (
          <span className="inline-flex rounded-full border border-dashed border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-0.5 text-[11.5px] font-medium text-[#B45309]">
            + Fecha
          </span>
        );
      } else if (d !== null && d < 0) {
        contenido = (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B91C1C]">
            {fmtFechaHumana(iso)} · vencido
          </span>
        );
      } else if (d !== null && d <= 60) {
        contenido = (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B45309]">
            {fmtFechaHumana(iso)} · {d}d
          </span>
        );
      } else {
        contenido = (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#334155]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
            {fmtFechaHumana(iso)}
          </span>
        );
      }

      return (
        <button
          type="button"
          onClick={onActivar}
          className="w-full rounded-lg px-1 py-0.5 text-left transition hover:bg-[#EEF4FD]"
        >
          {contenido}
        </button>
      );
    }

    if (campo.tipo === "area") {
      const falta = !nombreAreaResuelto;
      return (
        <button
          type="button"
          onClick={onActivar}
          className={`w-full rounded-lg px-1.5 py-0.5 text-left text-[12px] font-medium transition hover:bg-[#EEF4FD] ${
            falta ? "text-[#B91C1C] underline decoration-dotted" : "text-[#334155]"
          }`}
        >
          {nombreAreaResuelto || "Asignar área"}
        </button>
      );
    }

    if (campo.tipo === "mes") {
      const mNom = MESES_NOMBRES[Number(valorCrudo) - 1] ?? "Elegir mes";
      return (
        <button
          type="button"
          onClick={onActivar}
          className="w-full rounded-lg px-1.5 py-0.5 text-left text-[12.5px] font-medium text-[#0E245E] transition hover:bg-[#EEF4FD]"
        >
          {mNom}
        </button>
      );
    }

    if (campo.tipo === "fecha") {
      const edad = campo.col === "fecha_nacimiento" ? edadDesdeIso(valorCrudo) : null;
      const faltaIngreso =
        slugTabla === "empleados" && campo.col === "fecha_ingreso" && fila.activo !== false && !valorCrudo;
      return (
        <button
          type="button"
          onClick={onActivar}
          className={`w-full rounded-lg px-1.5 py-0.5 text-left text-[12.5px] tabular-nums transition hover:bg-[#EEF4FD] ${
            faltaIngreso
              ? "font-semibold text-[#B91C1C] underline decoration-dotted"
              : valorCrudo
              ? "text-[#334155]"
              : "text-[#94A3B8]"
          }`}
        >
          {valorCrudo ? fmtFechaHumana(valorCrudo) : "—"}
          {edad !== null && (
            <span className="ml-1.5 text-[11px] font-medium text-[#64748B]">({edad}a)</span>
          )}
        </button>
      );
    }

    const estiloPill = estiloPastillaValor(campo.col, valorCrudo);
    if (estiloPill && valorCrudo) {
      return (
        <button
          type="button"
          onClick={onActivar}
          className="w-full rounded-lg px-1 py-0.5 text-left transition hover:bg-[#EEF4FD]"
        >
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${estiloPill}`}>
            {String(valorCrudo)}
          </span>
        </button>
      );
    }

    const faltaSalario =
      slugTabla === "empleados" &&
      campo.col === "salario" &&
      fila.activo !== false &&
      (!valorCrudo || Number(valorCrudo) <= 0);

    return (
      <button
        type="button"
        onClick={onActivar}
        className={`w-full rounded-lg px-1.5 py-0.5 transition hover:bg-[#EEF4FD] ${
          campo.tipo === "dinero" ? "text-right font-semibold tabular-nums" : "text-left"
        } ${
          faltaSalario
            ? "font-semibold text-[#B91C1C] underline decoration-dotted"
            : textoInicial
            ? "text-[#1E293B]"
            : "text-[#CBD5E1]"
        }`}
      >
        <span className="block truncate">{textoInicial || "—"}</span>
        {diasNoCuadran && (
          <span className="block text-[10.5px] font-semibold text-[#B45309]">⚠ difiere de fechas</span>
        )}
      </button>
    );
  }

  // EDICIÓN EN SITIO
  const inputActivoCls =
    "w-full rounded-lg border border-[#1D58D8] bg-white px-2 py-1 text-[12.5px] text-[#0E245E] shadow-sm outline-none ring-2 ring-[#DBEAFE]";

  if (campo.tipo === "area") {
    return (
      <select
        autoFocus
        value={valorCrudo == null ? "" : String(valorCrudo)}
        onBlur={onSalir}
        onChange={(e) => {
          void onGuardar({ [campo.col]: e.target.value || null });
          onSalir();
        }}
        className={inputActivoCls}
      >
        <option value="">— Sin área —</option>
        {areas.map((a) => (
          <option key={a.id} value={String(a.id)}>
            {a.nombre}
          </option>
        ))}
      </select>
    );
  }

  if (campo.tipo === "mes") {
    return (
      <select
        autoFocus
        value={valorCrudo == null ? "" : String(valorCrudo)}
        onBlur={onSalir}
        onChange={(e) => {
          void onGuardar({ [campo.col]: Number(e.target.value) || null });
          onSalir();
        }}
        className={inputActivoCls}
      >
        <option value="">— Mes —</option>
        {MESES_NOMBRES.map((m, i) => (
          <option key={m} value={String(i + 1)}>
            {m}
          </option>
        ))}
      </select>
    );
  }

  if (campo.tipo === "cursoFecha") {
    const metaCol = metaColDeCurso(campo.col);
    const modoActual = String(fila[metaCol] ?? "");
    const fechaIso = valorCrudo ? String(valorCrudo).slice(0, 10) : "";
    return (
      <div className="flex items-center gap-1 rounded-lg border border-[#1D58D8] bg-white p-1 shadow-sm">
        <select
          value={modoActual || "FECHA"}
          onChange={(e) => {
            const sel = e.target.value;
            if (sel === "NO_APLICA" || sel === "NO_VENCE") {
              void onGuardar({ [campo.col]: null, [metaCol]: sel });
              onSalir();
            } else {
              void onGuardar({ [metaCol]: "" });
            }
          }}
          className="rounded border border-[#DCE8FA] px-1.5 py-0.5 text-[11px] font-bold text-[#0E245E]"
        >
          <option value="FECHA">Fecha</option>
          <option value="NO_APLICA">No aplica</option>
          <option value="NO_VENCE">No vence</option>
        </select>
        {!modoActual && (
          <input
            autoFocus
            type="date"
            value={fechaIso}
            onBlur={onSalir}
            onChange={(e) => {
              void onGuardar({ [campo.col]: e.target.value || null, [metaCol]: "" });
              onSalir();
            }}
            className="rounded px-1 py-0.5 text-[12px] outline-none"
          />
        )}
        <button type="button" onClick={onSalir} className="p-0.5 text-[#94A3B8] hover:text-[#334155]">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (campo.opciones && !modoOtro) {
    const valStr = valorCrudo == null ? "" : String(valorCrudo).trim();
    const listaOpciones =
      valStr && !campo.opciones.some((o) => o.toLowerCase() === valStr.toLowerCase())
        ? [valStr, ...campo.opciones]
        : campo.opciones;
    return (
      <select
        autoFocus
        value={valStr}
        onBlur={onSalir}
        onChange={(e) => {
          if (e.target.value === "__OTRO__") {
            setTexto("");
            setModoOtro(true);
            return;
          }
          void onGuardar({ [campo.col]: e.target.value || null });
          onSalir();
        }}
        className={inputActivoCls}
      >
        <option value="">— Sin definir —</option>
        {listaOpciones.map((op) => (
          <option key={op} value={op}>
            {op}
          </option>
        ))}
        <option value="__OTRO__">✎ Escribir otro…</option>
      </select>
    );
  }

  if (campo.tipo === "fecha") {
    return (
      <input
        autoFocus
        type="date"
        value={texto}
        onBlur={onSalir}
        onChange={(e) => {
          const nueva = e.target.value;
          setTexto(nueva);
          const cambios: Record<string, unknown> = { [campo.col]: nueva || null };
          if (
            (slugTabla === "ausentismos" || slugTabla === "incapacidades") &&
            (campo.col === "fecha_inicio" || campo.col === "fecha_fin")
          ) {
            const ini = campo.col === "fecha_inicio" ? nueva : fila.fecha_inicio;
            const fin = campo.col === "fecha_fin" ? nueva : fila.fecha_fin;
            const calc = calcularDiasEntre(ini, fin);
            if (calc !== null && !fila.numero_dias) cambios.numero_dias = calc;
          }
          void onGuardar(cambios);
          onSalir();
        }}
        className={inputActivoCls}
      />
    );
  }

  const confirmar = () => {
    setModoOtro(false);
    onSalir();
    if (texto === textoInicial) return;

    if (campo.col === "valor_plan") {
      const parsed = limpiarDineroTH(texto);
      if (parsed.textoExtra) void onGuardar({ valor_plan: null, nota_plan: parsed.textoExtra });
      else void onGuardar({ valor_plan: parsed.valor, nota_plan: "" });
      return;
    }
    if (campo.tipo === "dinero") {
      void onGuardar({ [campo.col]: limpiarDineroTH(texto).valor });
      return;
    }
    if (campo.tipo === "numero") {
      const limpio = texto.trim();
      const num = limpio === "" ? null : Number(limpio.replace(/[^\d-]/g, ""));
      void onGuardar({ [campo.col]: num !== null && Number.isFinite(num) ? num : null });
      return;
    }
    void onGuardar({ [campo.col]: texto.trim() || null });
  };

  return (
    <input
      autoFocus
      type={campo.tipo === "numero" ? "number" : "text"}
      value={texto}
      placeholder={campo.tipo === "dinero" ? "$ 0" : ""}
      onChange={(e) => {
        const val = e.target.value;
        setTexto(campo.tipo === "dinero" ? formatearEntradaPesos(val) : val);
      }}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") {
          setTexto(textoInicial);
          setModoOtro(false);
          onSalir();
        }
      }}
      className={`${inputActivoCls} ${campo.tipo === "dinero" ? "text-right font-semibold tabular-nums" : ""}`}
    />
  );
}

/* =====================================================================
   FICHA LATERAL DESLIZABLE A LA DERECHA
   ===================================================================== */

function FichaLateralTH({
  tabla,
  areas,
  empleados,
  inicial,
  esNuevo,
  guardando,
  posicion,
  onAnterior,
  onSiguiente,
  onCerrar,
  onGuardar,
}: {
  tabla: TablaTH;
  areas: Area[];
  empleados: EmpleadoResumenTH[];
  inicial: Fila;
  esNuevo: boolean;
  guardando: boolean;
  posicion: string | null;
  onAnterior?: () => void;
  onSiguiente?: () => void;
  onCerrar: () => void;
  onGuardar: (f: Fila) => void;
}) {
  const [datos, setDatos] = useState<Fila>(inicial);
  const [pasoEmp, setPasoEmp] = useState<VistaEmpleadosId>("cargo");
  const [buscarPersona, setBuscarPersona] = useState("");

  useEffect(() => {
    setDatos(inicial);
  }, [inicial]);

  const set = (col: string, v: unknown) =>
    setDatos((prev) => {
      const next: Fila = { ...prev, [col]: v };
      if (tabla.slug === "empleados") {
        if (col === "tiene_hijos" && v === false) next.num_hijos = 0;
        if (col === "plan_complementario" && v === false) {
          next.valor_plan = 0;
          next.nota_plan = "";
        }
      }
      if (tabla.slug === "accidentes" && col === "hubo_accidente" && v === false) {
        next.num_accidentes = 0;
        next.dias_incapacidad = 0;
      }
      if (
        (tabla.slug === "ausentismos" || tabla.slug === "incapacidades") &&
        (col === "fecha_inicio" || col === "fecha_fin")
      ) {
        const calc = calcularDiasEntre(
          col === "fecha_inicio" ? v : next.fecha_inicio,
          col === "fecha_fin" ? v : next.fecha_fin,
        );
        if (calc !== null) next.numero_dias = calc;
      }
      return next;
    });

  const coincidenciasEmp = useMemo(() => {
    const q = sinAcentos(buscarPersona);
    if (!q) return [];
    return empleados
      .filter(
        (e) =>
          coincidePalabras(sinAcentos(e.nombre_completo), buscarPersona) ||
          String(e.num_documento).includes(buscarPersona.trim()),
      )
      .slice(0, 6);
  }, [empleados, buscarPersona]);

  function elegirColaborador(e: EmpleadoResumenTH) {
    const areaNom = areas.find((a) => a.id === Number(e.area_id))?.nombre ?? "";
    setDatos((prev) => ({
      ...prev,
      nombre_completo: e.nombre_completo,
      num_documento: e.num_documento,
      ...(tabla.campos.some((c) => c.col === "cargo") ? { cargo: e.cargo ?? "" } : {}),
      ...(tabla.campos.some((c) => c.col === "tipo_contrato")
        ? { tipo_contrato: e.tipo_contrato ?? "" }
        : {}),
      ...(tabla.campos.some((c) => c.col === "area") ? { area: areaNom } : {}),
      ...(tabla.campos.some((c) => c.col === "eps") ? { eps: e.eps ?? "" } : {}),
      ...(tabla.campos.some((c) => c.col === "fondo_salud") ? { fondo_salud: e.eps ?? "" } : {}),
    }));
    setBuscarPersona("");
  }

  const camposMostrar = useMemo(() => {
    let lista = tabla.campos;
    if (tabla.slug === "empleados" && pasoEmp !== "todo") {
      lista = tabla.campos.filter((c) => c.grupo === "fijo" || c.grupo === pasoEmp);
    }
    return lista.filter((c) => {
      if (tabla.slug === "empleados" && c.col === "num_hijos" && datos.tiene_hijos === false) return false;
      if (tabla.slug === "empleados" && c.col === "valor_plan" && datos.plan_complementario === false) {
        return false;
      }
      if (
        tabla.slug === "accidentes" &&
        datos.hubo_accidente === false &&
        ["num_accidentes", "tipo_accidente", "area", "dias_incapacidad"].includes(c.col)
      ) {
        return false;
      }
      return true;
    });
  }, [tabla, pasoEmp, datos.tiene_hijos, datos.plan_complementario, datos.hubo_accidente]);

  const totalSalarioVivo =
    (Number(limpiarDineroTH(datos.salario).valor) || 0) +
    (Number(limpiarDineroTH(datos.auxilio_vivienda).valor) || 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[#DCE8FA] bg-white shadow-[-12px_0_40px_rgba(14,36,94,0.12)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#EEF3FB] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${colorAvatar(
                datos.nombre_completo || tabla.titulo,
              )}`}
            >
              {inicialesDe(datos.nombre_completo || tabla.singular)}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-[16px] font-bold text-[#0E245E]">
                {esNuevo
                  ? `Nuevo ${tabla.singular}`
                  : String(datos.nombre_completo || datos.nombre || `Editar ${tabla.singular}`)}
              </h3>
              <p className="truncate text-[12px] text-[#64748B]">
                {esNuevo
                  ? "Solo los campos con * son obligatorios"
                  : String(datos.cargo || datos.num_documento || tabla.titulo)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {posicion && (
              <div className="mr-1 flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 text-[11px] font-semibold text-[#475569]">
                <button
                  type="button"
                  disabled={!onAnterior}
                  onClick={onAnterior}
                  title="Registro anterior"
                  className="rounded p-0.5 hover:bg-white disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 tabular-nums">{posicion}</span>
                <button
                  type="button"
                  disabled={!onSiguiente}
                  onClick={onSiguiente}
                  title="Siguiente registro"
                  className="rounded p-0.5 hover:bg-white disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {tabla.usaAutocompletarEmpleado && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] p-3">
              <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold text-[#1D4ED8]">
                <UserCheck className="h-3.5 w-3.5" />
                Autocompletar desde Personal
              </label>
              <input
                value={buscarPersona}
                onChange={(e) => setBuscarPersona(e.target.value)}
                placeholder="Escribe nombre o cédula para traer sus datos…"
                className="w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-1.5 text-[12.5px] outline-none focus:border-[#1D58D8]"
              />
              {coincidenciasEmp.length > 0 && (
                <div className="mt-1.5 flex flex-col gap-1">
                  {coincidenciasEmp.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => elegirColaborador(emp)}
                      className="flex items-center justify-between rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-left text-[12px] hover:border-[#1D58D8] hover:bg-[#EFF6FF]"
                    >
                      <span className="truncate font-semibold text-[#0E245E]">
                        {emp.nombre_completo}
                      </span>
                      <span className="ml-2 shrink-0 text-[11px] text-[#64748B]">
                        {emp.num_documento}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tabla.slug === "empleados" && (
            <div className="flex flex-wrap gap-1.5">
              {VISTAS_EMPLEADOS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setPasoEmp(v.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
                    pasoEmp === v.id
                      ? "bg-[#0E245E] text-white"
                      : "border border-[#DCE8FA] bg-white text-[#47597A]"
                  }`}
                >
                  {v.etiqueta}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-3.5 sm:grid-cols-2">
            {camposMostrar.map((c) => {
              const val = datos[c.col];
              const metaCursoCol = c.tipo === "cursoFecha" ? metaColDeCurso(c.col) : null;
              const modoCurso = metaCursoCol ? String(datos[metaCursoCol] ?? "") : "";

              return (
                <div
                  key={c.col}
                  className={
                    c.tipo === "textarea" || c.col === "nombre_completo" || c.col === "direccion"
                      ? "sm:col-span-2"
                      : ""
                  }
                >
                  <label className="mb-1 block text-[11.5px] font-semibold text-[#475569]">
                    {c.etiqueta}
                    {c.obligatorio && <span className="text-[#B91C1C]"> *</span>}
                  </label>

                  {c.botonesRapidos && (
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {c.botonesRapidos.map((op) => {
                        const sel = String(val ?? "").toLowerCase() === op.toLowerCase();
                        return (
                          <button
                            key={op}
                            type="button"
                            onClick={() => set(c.col, op)}
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                              sel
                                ? "border-[#1D58D8] bg-[#1D58D8] text-white"
                                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#93C5FD]"
                            }`}
                          >
                            {op}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {c.tipo === "area" ? (
                    <select
                      value={String(val ?? "")}
                      onChange={(e) => set(c.col, e.target.value)}
                      className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                    >
                      <option value="">— Seleccionar área —</option>
                      {areas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nombre}
                        </option>
                      ))}
                    </select>
                  ) : c.tipo === "mes" ? (
                    <select
                      value={String(val ?? "")}
                      onChange={(e) => set(c.col, Number(e.target.value) || "")}
                      className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                    >
                      <option value="">— Seleccionar mes —</option>
                      {MESES_NOMBRES.map((m, i) => (
                        <option key={m} value={i + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : c.tipo === "siNo" ? (
                    <div className="flex gap-2">
                      {[
                        { k: true, l: "Sí" },
                        { k: false, l: "No" },
                      ].map((op) => (
                        <button
                          key={op.l}
                          type="button"
                          onClick={() => set(c.col, op.k)}
                          className={`flex-1 rounded-xl border py-2 text-[12.5px] font-semibold transition ${
                            val === op.k
                              ? "border-[#1D58D8] bg-[#EFF6FF] text-[#1D4ED8]"
                              : "border-[#DCE8FA] bg-white text-[#64748B]"
                          }`}
                        >
                          {op.l}
                        </button>
                      ))}
                    </div>
                  ) : c.tipo === "cursoFecha" && metaCursoCol ? (
                    <div className="space-y-1.5">
                      <div className="flex gap-1.5">
                        {[
                          { id: "", etq: "Tiene fecha" },
                          { id: "NO_APLICA", etq: "No aplica" },
                          { id: "NO_VENCE", etq: "No vence" },
                        ].map((m) => {
                          const activo = modoCurso === m.id;
                          return (
                            <button
                              key={m.etq}
                              type="button"
                              onClick={() => {
                                set(metaCursoCol, m.id);
                                if (m.id) set(c.col, null);
                              }}
                              className={`flex-1 rounded-lg border py-1.5 text-[11.5px] font-semibold ${
                                activo
                                  ? "border-[#0E245E] bg-[#0E245E] text-white"
                                  : "border-[#DCE8FA] bg-white text-[#47597A]"
                              }`}
                            >
                              {m.etq}
                            </button>
                          );
                        })}
                      </div>
                      {!modoCurso && (
                        <input
                          type="date"
                          value={val ? String(val).slice(0, 10) : ""}
                          onChange={(e) => set(c.col, e.target.value)}
                          className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                        />
                      )}
                    </div>
                  ) : c.opciones ? (
                    <>
                      <input
                        list={`dl-${c.col}`}
                        value={String(val ?? "")}
                        onChange={(e) => set(c.col, e.target.value)}
                        placeholder="Elige o escribe…"
                        className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                      />
                      <datalist id={`dl-${c.col}`}>
                        {c.opciones.map((o) => (
                          <option key={o} value={o} />
                        ))}
                      </datalist>
                    </>
                  ) : c.tipo === "textarea" ? (
                    <textarea
                      rows={2}
                      value={String(val ?? "")}
                      onChange={(e) => set(c.col, e.target.value)}
                      className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                    />
                  ) : c.tipo === "dinero" ? (
                    <input
                      type="text"
                      value={
                        val === null || val === undefined || val === ""
                          ? c.col === "valor_plan" && datos.nota_plan
                            ? String(datos.nota_plan)
                            : ""
                          : typeof val === "number"
                          ? fmtDinero(val)
                          : formatearEntradaPesos(String(val))
                      }
                      placeholder="$ 0"
                      onChange={(e) => set(c.col, formatearEntradaPesos(e.target.value))}
                      className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-right text-[13px] font-semibold tabular-nums text-[#0E245E] outline-none focus:border-[#1D58D8]"
                    />
                  ) : (
                    <input
                      type={c.tipo === "fecha" ? "date" : c.tipo === "numero" ? "number" : "text"}
                      value={
                        c.tipo === "fecha" && val
                          ? String(val).slice(0, 10)
                          : val === null || val === undefined
                          ? ""
                          : String(val)
                      }
                      onChange={(e) => set(c.col, e.target.value)}
                      className="w-full rounded-xl border border-[#DCE8FA] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                    />
                  )}
                </div>
              );
            })}

            {tabla.slug === "empleados" && (pasoEmp === "salario" || pasoEmp === "todo") && (
              <div className="flex items-center justify-between rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 sm:col-span-2">
                <span className="text-[12px] font-bold text-[#15803D]">
                  Total salario mensual (calculado)
                </span>
                <span className="text-[15px] font-extrabold tabular-nums text-[#15803D]">
                  {fmtDinero(totalSalarioVivo) || "$ 0"}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#EEF3FB] bg-[#F8FAFC] px-5 py-3.5">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-xl border border-[#DCE8FA] bg-white px-4 py-2 text-[12.5px] font-semibold text-[#47597A]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={guardando}
            onClick={() => {
              const payload: Fila = { ...datos };
              for (const c of tabla.campos) {
                if (c.tipo === "dinero" && payload[c.col] !== undefined) {
                  if (c.col === "valor_plan") {
                    const p = limpiarDineroTH(payload.valor_plan);
                    if (p.textoExtra) {
                      payload.valor_plan = null;
                      payload.nota_plan = p.textoExtra;
                    } else {
                      payload.valor_plan = p.valor;
                    }
                  } else {
                    payload[c.col] = limpiarDineroTH(payload[c.col]).valor;
                  }
                }
              }
              onGuardar(payload);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D58D8] px-5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1747B0] disabled:opacity-50"
          >
            {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Guardar cambios
          </button>
        </div>
      </div>
    </div>
  );
}
