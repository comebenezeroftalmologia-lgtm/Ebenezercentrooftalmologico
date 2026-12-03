"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Cake,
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
import { PanelRevisionTH } from "@/components/workcenter/PanelRevisionTH";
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

const ORDEN_PESTANAS: { id: PestanaActiva; etiqueta: string }[] = [
  { id: "empleados", etiqueta: "Personal" },
  { id: "cumpleanos", etiqueta: "🎂 Cumpleaños" },
  { id: "retiros", etiqueta: "Retiros" },
  { id: "ausentismos", etiqueta: "Ausentismos" },
  { id: "incapacidades", etiqueta: "Incapacidades" },
  { id: "accidentes", etiqueta: "Accidentes" },
  { id: "cursos", etiqueta: "Cursos y póliza" },
  { id: "capacitaciones", etiqueta: "Capacitaciones" },
  { id: "clima", etiqueta: "🌤️ Clima" },
  { id: "desempeno", etiqueta: "🏅 Desempeño" },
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

function sinAcentos(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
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

/** Convierte una fecha ISO en todas las variantes que una persona podría escribir en el buscador. */
function tokensFechaBusqueda(isoRaw: unknown): string {
  if (!isoRaw) return "";
  const iso = String(isoRaw).slice(0, 10);
  const [y, m, d] = iso.split("-");
  const mIdx = Number(m) - 1;
  if (!y || !d || mIdx < 0 || mIdx > 11) return iso;
  const mesLargo = sinAcentos(MESES_NOMBRES[mIdx]);
  const mesCorto = MESES_CORTOS[mIdx];
  return `${iso} ${d}/${m}/${y} ${Number(d)}/${Number(m)}/${y} ${d}-${m}-${y} ${mesLargo} ${mesCorto} ${mesLargo} ${y} ${mesCorto} ${y} ${m}/${y}`;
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

/** Extrae las fechas clave (ISO YYYY-MM-DD) de una fila según la pestaña para filtrar por Año/Mes/Rango. */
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

  // Filtros universales (fecha + categorías + ordenamiento)
  const [busqueda, setBusqueda] = useState("");
  const [filtroAnio, setFiltroAnio] = useState("");
  const [filtroMes, setFiltroMes] = useState("");
  const [mostrarRango, setMostrarRango] = useState(false);
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");

  const [filtroEstadoEmp, setFiltroEstadoEmp] = useState<"activos" | "inactivos" | "todos">("activos");
  const [filtroCat1, setFiltroCat1] = useState(""); // Área (emp/aus) | Motivo (ret) | Estado (inc/cap) | Evento (acc) | Vigencia (cursos)
  const [filtroCat2, setFiltroCat2] = useState(""); // Sede (emp) | EPS (aus/inc) | Contrato (cursos) | Responsable (cap)
  const [filtroCat3, setFiltroCat3] = useState(""); // Contrato (emp) | Tipo (inc)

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

  // Ficha lateral deslizable (drawer)
  const [fichaFila, setFichaFila] = useState<Fila | null>(null);
  const [esNuevaFicha, setEsNuevaFicha] = useState(false);
  const [guardandoFicha, setGuardandoFicha] = useState(false);

  const [celdaActiva, setCeldaActiva] = useState<string | null>(null);
  const [celdaGuardando, setCeldaGuardando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [modalImportar, setModalImportar] = useState(false);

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

  // Indicadores globales compactos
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

  // Años disponibles dinámicamente en la pestaña actual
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

  // Opciones dinámicas de categorías para la pestaña actual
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

  // Filtrado completo + Ordenamiento por columna
  const visibles = useMemo(() => {
    const q = sinAcentos(busqueda);
    const qDigitos = busqueda.replace(/\D/g, "");

    const filtradas = filas.filter((f) => {
      // 1) Filtros propios de Personal
      if (slugTabla === "empleados") {
        if (filtroEstadoEmp === "activos" && f.activo === false) return false;
        if (filtroEstadoEmp === "inactivos" && f.activo !== false) return false;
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

      // 2) Filtros de Fecha (Año, Mes, Rango Desde–Hasta)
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

      // 3) Buscador inteligente (nombres, cédulas con puntos, áreas y fechas humanas)
      if (!q) return true;
      if (qDigitos.length >= 4 && String(f.num_documento ?? "").replace(/\D/g, "").includes(qDigitos)) {
        return true;
      }
      const areaTxt = slugTabla === "empleados" ? sinAcentos(nombreArea(f.area_id)) : "";
      if (areaTxt.includes(q)) return true;

      if (slugTabla === "accidentes" && f.mes) {
        const nomMes = sinAcentos(MESES_NOMBRES[Number(f.mes) - 1] ?? "");
        if (`${nomMes} ${f.anio ?? ""}`.includes(q)) return true;
      }

      const fechasTokens = fechasClaveDeFila(slugTabla, f).map(tokensFechaBusqueda).join(" ");
      if (fechasTokens.includes(q)) return true;

      return Object.values(f).some((v) => v != null && sinAcentos(v).includes(q));
    });

    // 4) Ordenamiento por columna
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
      if (typeof va === "number" || typeof vb === "number" || (/^-?\d+(\.\d+)?$/.test(String(va)) && /^-?\d+(\.\d+)?$/.test(String(vb)))) {
        if (Number.isFinite(na) && Number.isFinite(nb)) return (na - nb) * dir;
      }
      return String(va).localeCompare(String(vb), "es") * dir;
    });
  }, [
    filas,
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
    ordenCol,
    ordenAsc,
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
      (slugTabla === "empleados" && filtroEstadoEmp !== "activos"),
  );

  // Resumen vivo del corte filtrado actual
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

  function alternarOrden(col: string) {
    if (ordenCol !== col) {
      setOrdenCol(col);
      setOrdenAsc(true);
    } else if (ordenAsc) {
      setOrdenAsc(false);
    } else {
      setOrdenCol("");
    }
  }

  /** Guardado silencioso en celda (sin recargas ni saltos). */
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

  // Índice actual en visibles para navegar ↑ Anterior / ↓ Siguiente en la ficha lateral
  const idxFichaEnVisibles = useMemo(() => {
    if (!fichaFila || esNuevaFicha || fichaFila.id == null) return -1;
    return visibles.findIndex((x) => Number(x.id) === Number(fichaFila.id));
  }, [fichaFila, esNuevaFicha, visibles]);

  // Agrupación opcional por Área en Personal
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
    "h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-medium text-[#334155] outline-none transition hover:border-[#CBD5E1] focus:border-[#1D58D8]";

  return (
    <div className="flex h-full flex-col gap-3 pb-10">
      {/* 1. ENCABEZADO LIVIANO Y UNIFICADO (cero bloques pesados apilados) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6EEF8] bg-white px-5 py-3.5 shadow-[0_1px_4px_rgba(14,36,94,0.03)]">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.11em] text-[#64748B]">
              WorkCenter · Talento Humano
            </p>
            <h1 className="text-[20px] font-extrabold tracking-tight text-[#0E245E]">
              Base de Personal y Gestión
            </h1>
          </div>

          <div className="hidden h-8 w-px bg-[#E2E8F0] lg:block" />

          {/* Métricas integradas como pastillas suaves */}
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-3 py-1 font-semibold text-[#0F172A]">
              <strong className="text-[#1D4ED8]">{resumenPlanta.activos}</strong> activos
              <span className="hidden text-[11px] font-normal text-[#64748B] xl:inline">
                ({resumenPlanta.planta} planta · {resumenPlanta.fijo} fijo · {resumenPlanta.ops} OPS)
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 font-bold tabular-nums text-[#047857]">
              {fmtDinero(resumenPlanta.nomina) || "$ 0"}
              <span className="text-[11px] font-medium text-[#059669]">/ mes</span>
            </span>

            <button
              type="button"
              onClick={() => setPestana("cumpleanos")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 font-semibold text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
            >
              <Cake className="h-3.5 w-3.5" />
              {resumenPlanta.cumpleMes} en {MESES_NOMBRES[new Date().getMonth()].toLowerCase()}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {aviso && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11.5px] font-semibold text-[#15803D]">
              <Check className="h-3.5 w-3.5" /> {aviso}
            </span>
          )}

          <button
            type="button"
            onClick={() => setModalImportar(true)}
            title="Sincronizar desde un Excel o pegar hojas"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#475569] transition hover:border-[#94A3B8] hover:text-[#0E245E]"
          >
            <Upload className="h-3.5 w-3.5" /> Importar
          </button>

          <a
            href="/api/talento-humano/archivo?descargar=1"
            title="Descargar respaldo en Excel con las 10 hojas"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#475569] transition hover:border-[#94A3B8] hover:text-[#0E245E]"
          >
            <Download className="h-3.5 w-3.5" /> Exportar
          </a>

          <Link
            href="/talento-humano"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E245E] px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm transition hover:bg-[#163585]"
          >
            <BarChart3 className="h-3.5 w-3.5" /> Ver gráficas en vivo
          </Link>
        </div>
      </div>

      {/* 2. DATOS POR REVISAR */}
      <PanelRevisionTH recargar={revision} onIr={irA} />

      {/* 3. BARRA FLUIDA DE PESTAÑAS */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-[#E6EEF8] bg-[#F8FAFC] p-1">
        {ORDEN_PESTANAS.map((p) => {
          const activa = pestana === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPestana(p.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-all ${
                activa
                  ? "bg-white text-[#0E245E] shadow-[0_1px_3px_rgba(14,36,94,0.10)] ring-1 ring-[#DCE8FA]"
                  : "text-[#64748B] hover:bg-white/60 hover:text-[#0E245E]"
              }`}
            >
              {p.etiqueta}
            </button>
          );
        })}
      </div>

      {errorAccion && (
        <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 text-[12.5px] font-semibold text-[#B91C1C]">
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

      {/* 4. MESA PRINCIPAL CON FILTROS DE FECHA/CATEGORÍA Y CELDAS LIMPIAS */}
      {esTablaBD && (
        <div className="flex flex-col rounded-2xl border border-[#E6EEF8] bg-white shadow-[0_2px_10px_rgba(14,36,94,0.03)]">
          {/* Barra superior de búsqueda, fechas, filtros dinámicos y botón + Nuevo */}
          <div className="space-y-2.5 border-b border-[#EEF3FB] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Buscador inteligente */}
              <div className="relative min-w-[250px] flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar nombre, cédula, motivo o fecha (ej. octubre 2026)…"
                  className="h-9 w-full rounded-xl border border-[#DCE8FA] bg-[#F8FAFC] pl-9 pr-8 text-[12.5px] text-[#0E245E] outline-none transition focus:border-[#1D58D8] focus:bg-white"
                />
                {busqueda && (
                  <button
                    type="button"
                    onClick={() => setBusqueda("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#334155]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Filtros de fecha: Año + Mes + Rango Desde–Hasta */}
              <div className="flex flex-wrap items-center gap-1.5">
                {tieneFechasPestana && (
                  <>
                    <select
                      value={filtroAnio}
                      onChange={(e) => setFiltroAnio(e.target.value)}
                      className={selectFiltroCls}
                    >
                      <option value="">Año: Todos</option>
                      {aniosDisponibles.map((a) => (
                        <option key={a} value={a}>
                          Año {a}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filtroMes}
                      onChange={(e) => setFiltroMes(e.target.value)}
                      className={selectFiltroCls}
                    >
                      <option value="">Mes: Todos</option>
                      {MESES_NOMBRES.map((m, idx) => (
                        <option key={m} value={String(idx + 1)}>
                          {m}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setMostrarRango((v) => !v)}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-medium transition ${
                        mostrarRango || fechaDesde || fechaHasta
                          ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Rango
                    </button>
                  </>
                )}

                {/* Filtros específicos por pestaña */}
                {slugTabla === "empleados" && (
                  <>
                    <select
                      value={filtroCat1}
                      onChange={(e) => setFiltroCat1(e.target.value)}
                      className={selectFiltroCls}
                    >
                      <option value="">Área: Todas</option>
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
                      <option value="">Sede: Todas</option>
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
                      <option value="">Contrato: Todos</option>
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
                    <option value="">Motivo: Todos</option>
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
                      <option value="">Área: Todas</option>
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
                      <option value="">EPS: Todas</option>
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
                      <option value="">Estado: Todos</option>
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
                      <option value="">EPS: Todas</option>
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
                      <option value="">Tipo: Todos</option>
                      {opcionesFiltroDinamicas.cat3.map((tp) => (
                        <option key={tp} value={tp}>
                          {tp}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                {slugTabla === "accidentes" && (
                  <select
                    value={filtroCat1}
                    onChange={(e) => setFiltroCat1(e.target.value)}
                    className={selectFiltroCls}
                  >
                    <option value="">Todos los meses</option>
                    <option value="con">Con accidente</option>
                    <option value="sin">Sin accidentes</option>
                  </select>
                )}

                {slugTabla === "cursos" && (
                  <>
                    <select
                      value={filtroCat1}
                      onChange={(e) => setFiltroCat1(e.target.value)}
                      className={selectFiltroCls}
                    >
                      <option value="">Vigencia: Todas</option>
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
                      <option value="">Contrato: Todos</option>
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
                      <option value="">Estado: Todos</option>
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
                      <option value="">Responsable: Todos</option>
                      {opcionesFiltroDinamicas.cat2.map((re) => (
                        <option key={re} value={re}>
                          {re}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                {slugTabla === "accidentes" && (
                  <button
                    type="button"
                    onClick={() => void registrarMesSinAccidentes()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 text-[12px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Mes sin accidentes
                  </button>
                )}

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
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D58D8] px-3.5 text-[12px] font-semibold text-white shadow-sm transition hover:bg-[#1747B0]"
                >
                  <Plus className="h-3.5 w-3.5" /> Nuevo
                </button>
              </div>
            </div>

            {/* Rango exacto Desde–Hasta desplegable */}
            {mostrarRango && tieneFechasPestana && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DBEAFE] bg-[#F8FBFF] px-3 py-2 text-[12px]">
                <span className="font-semibold text-[#1E40AF]">Filtrar entre fechas:</span>
                <label className="flex items-center gap-1.5 text-[#475569]">
                  Desde
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => setFechaDesde(e.target.value)}
                    className="rounded-lg border border-[#BFDBFE] bg-white px-2 py-1 text-[12px] text-[#0E245E]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[#475569]">
                  Hasta
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => setFechaHasta(e.target.value)}
                    className="rounded-lg border border-[#BFDBFE] bg-white px-2 py-1 text-[12px] text-[#0E245E]"
                  />
                </label>
                {(fechaDesde || fechaHasta) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFechaDesde("");
                      setFechaHasta("");
                    }}
                    className="text-[11.5px] font-semibold text-[#1D4ED8] hover:underline"
                  >
                    Quitar rango
                  </button>
                )}
              </div>
            )}

            {/* Segunda línea ligera: Vistas por bloque en Personal + Resumen vivo del filtro */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {slugTabla === "empleados" ? (
                <div className="flex flex-wrap items-center gap-1">
                  {VISTAS_EMPLEADOS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVistaEmp(v.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                        vistaEmp === v.id
                          ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                          : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0E245E]"
                      }`}
                    >
                      {v.etiqueta}
                    </button>
                  ))}

                  <span className="mx-1 h-4 w-px bg-[#E2E8F0]" />

                  <button
                    type="button"
                    onClick={() => setAgruparPorArea((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                      agruparPorArea
                        ? "bg-[#0E245E] text-white"
                        : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0E245E]"
                    }`}
                  >
                    <FolderTree className="h-3 w-3" /> Agrupar por área
                  </button>

                  <div className="ml-1 inline-flex rounded-lg bg-[#F1F5F9] p-0.5 text-[11px] font-semibold">
                    {(
                      [
                        ["activos", `Activos (${resumenPlanta.activos})`],
                        ["inactivos", `Retirados (${resumenPlanta.inactivos})`],
                        ["todos", "Todos"],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFiltroEstadoEmp(k)}
                        className={`rounded-md px-2 py-0.5 transition ${
                          filtroEstadoEmp === k ? "bg-white text-[#0E245E] shadow-sm" : "text-[#64748B]"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[12px] text-[#64748B]">{tabla.descripcion}</p>
              )}

              <div className="flex items-center gap-2 text-[12px]">
                <span className="font-semibold text-[#334155]">{resumenFiltroVivo}</span>
                {hayFiltroActivo && (
                  <button
                    type="button"
                    onClick={limpiarTodosLosFiltros}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    <X className="h-3 w-3" /> Limpiar filtros
                  </button>
                )}
              </div>
            </div>
          </div>

          {fallo && (
            <div className="m-4 flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#B91C1C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>No se pudieron traer los datos: {fallo}</span>
            </div>
          )}

          {/* TABLA FLUIDA SIN FLECHAS CRUDAS NI ICONOS REPETIDOS */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF3FB] bg-[#FAFBFD] text-left text-[11px] font-bold uppercase tracking-[0.05em] text-[#64748B]">
                  <th className="w-10 px-3 py-2.5 text-center">#</th>
                  {columnasVisibles.map((c) => {
                    const fijoIzq = slugTabla === "empleados" && c.col === "nombre_completo";
                    const activaOrd = ordenCol === c.col;
                    return (
                      <th
                        key={c.col}
                        style={{ minWidth: c.anchoMin }}
                        className={`px-2.5 py-2.5 ${
                          fijoIzq
                            ? "sticky left-0 z-20 bg-[#FAFBFD] shadow-[2px_0_4px_rgba(14,36,94,0.03)]"
                            : ""
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => alternarOrden(c.col)}
                          className="inline-flex items-center gap-1 uppercase tracking-[0.05em] text-[#64748B] transition hover:text-[#0E245E]"
                        >
                          <span>{c.etiqueta}</span>
                          {activaOrd ? (
                            ordenAsc ? (
                              <ArrowUp className="h-3 w-3 text-[#1D58D8]" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-[#1D58D8]" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-35" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                  {mostrarColTotalSalario && (
                    <th className="min-w-[140px] px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => alternarOrden("__total_salario__")}
                        className="inline-flex items-center gap-1 uppercase tracking-[0.05em] text-[#047857]"
                      >
                        <span>Total salario</span>
                        {ordenCol === "__total_salario__" ? (
                          ordenAsc ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="w-24 px-3 py-2.5 text-right" />
                </tr>
              </thead>
              <tbody>
                {cargando && (
                  <tr>
                    <td
                      colSpan={columnasVisibles.length + (mostrarColTotalSalario ? 3 : 2)}
                      className="py-12 text-center text-[#94A3B8]"
                    >
                      <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" /> Cargando…
                    </td>
                  </tr>
                )}
                {!cargando && visibles.length === 0 && !fallo && (
                  <tr>
                    <td
                      colSpan={columnasVisibles.length + (mostrarColTotalSalario ? 3 : 2)}
                      className="py-12 text-center text-[#94A3B8]"
                    >
                      No hay registros para este filtro.{" "}
                      {hayFiltroActivo && (
                        <button
                          type="button"
                          onClick={limpiarTodosLosFiltros}
                          className="ml-1 font-semibold text-[#1D58D8] hover:underline"
                        >
                          Ver todos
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
                                colSpan={columnasVisibles.length + (mostrarColTotalSalario ? 3 : 2)}
                                className="px-3.5 py-2"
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
                              filasGrupo.map((f, idx) =>
                                renderizarFilaTabla(f, idx),
                              )}
                          </React.Fragment>
                        );
                      })
                    : visibles.map((f, idx) => renderizarFilaTabla(f, idx)))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. FICHA LATERAL DESLIZABLE A LA DERECHA (fluida, con ↑ Anterior / ↓ Siguiente) */}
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
          seleccionada ? "bg-[#EFF6FF]/70" : "hover:bg-[#F8FBFF]"
        }`}
      >
        <td className="px-3 py-2.5 text-center text-[11.5px] font-medium tabular-nums text-[#94A3B8]">
          {rowIdx + 1}
        </td>

        {columnasVisibles.map((c) => {
          const fijoIzq = slugTabla === "empleados" && c.col === "nombre_completo";
          const cellKey = `${idNum}-${c.col}`;
          return (
            <td
              key={c.col}
              style={{ minWidth: c.anchoMin }}
              className={`px-2 py-2 align-middle ${
                fijoIzq
                  ? "sticky left-0 z-10 bg-white group-hover:bg-[#F8FBFF] shadow-[2px_0_4px_rgba(14,36,94,0.03)]"
                  : ""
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
          <td className="px-3 py-2 text-right font-bold tabular-nums text-[#047857]">
            {totalSal > 0 ? fmtDinero(totalSal) : "—"}
          </td>
        )}

        <td className="whitespace-nowrap px-3 py-2 text-right">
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
            className="mr-0.5 rounded-lg p-1.5 text-[#64748B] opacity-70 transition hover:bg-[#EFF6FF] hover:text-[#1D58D8] group-hover:opacity-100"
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
          </button>

          {esAdmin && (
            <button
              type="button"
              onClick={() => void borrarFila(f.id)}
              title="Eliminar registro"
              className="rounded-lg p-1.5 text-[#94A3B8] opacity-60 transition hover:bg-[#FEF2F2] hover:text-[#B91C1C] group-hover:opacity-100"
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
   CELDA FLUIDA: LIMPIA EN REPOSO, EDITABLE AL HACER CLIC (CERO RIGIDEZ)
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

  // 1) Sí / No: pastilla suave de 1 clic siempre limpia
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

  // MODO REPOSO LIMPIO (sin flechas nativas ni iconos de calendario repetidos)
  if (!editando) {
    // Persona con avatar de iniciales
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
            className="min-w-0 flex-1 rounded-md px-1.5 py-0.5 text-left font-semibold text-[#0E245E] transition hover:bg-[#EEF4FD]"
          >
            <span className="block truncate">{String(valorCrudo ?? "—")}</span>
          </button>
        </div>
      );
    }

    // Cursos y póliza en reposo: semáforo limpio sin cajas pesadas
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
          className="w-full rounded-lg px-1.5 py-1 text-left transition hover:bg-[#EEF4FD]"
        >
          {contenido}
        </button>
      );
    }

    // Área en reposo
    if (campo.tipo === "area") {
      const falta = !nombreAreaResuelto;
      return (
        <button
          type="button"
          onClick={onActivar}
          className={`w-full rounded-lg px-2 py-1 text-left text-[12px] font-medium transition hover:bg-[#EEF4FD] ${
            falta ? "text-[#B91C1C] underline decoration-dotted" : "text-[#334155]"
          }`}
        >
          {nombreAreaResuelto || "Asignar área"}
        </button>
      );
    }

    // Mes en reposo
    if (campo.tipo === "mes") {
      const mNom = MESES_NOMBRES[Number(valorCrudo) - 1] ?? "Elegir mes";
      return (
        <button
          type="button"
          onClick={onActivar}
          className="w-full rounded-lg px-2 py-1 text-left text-[12.5px] font-medium text-[#0E245E] transition hover:bg-[#EEF4FD]"
        >
          {mNom}
        </button>
      );
    }

    // Fecha en reposo (formato suave "16 oct 2026" sin ícono de calendario fijo)
    if (campo.tipo === "fecha") {
      const edad = campo.col === "fecha_nacimiento" ? edadDesdeIso(valorCrudo) : null;
      const faltaIngreso =
        slugTabla === "empleados" && campo.col === "fecha_ingreso" && fila.activo !== false && !valorCrudo;
      return (
        <button
          type="button"
          onClick={onActivar}
          className={`w-full rounded-lg px-2 py-1 text-left text-[12.5px] tabular-nums transition hover:bg-[#EEF4FD] ${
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

    // Pastillas suaves para Contrato, Sede, Motivo, Estado
    const estiloPill = estiloPastillaValor(campo.col, valorCrudo);
    if (estiloPill && valorCrudo) {
      return (
        <button
          type="button"
          onClick={onActivar}
          className="w-full rounded-lg px-1.5 py-0.5 text-left transition hover:bg-[#EEF4FD]"
        >
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${estiloPill}`}>
            {String(valorCrudo)}
          </span>
        </button>
      );
    }

    // Dinero y texto limpio en reposo
    const faltaSalario =
      slugTabla === "empleados" &&
      campo.col === "salario" &&
      fila.activo !== false &&
      (!valorCrudo || Number(valorCrudo) <= 0);

    return (
      <button
        type="button"
        onClick={onActivar}
        className={`w-full rounded-lg px-2 py-1 transition hover:bg-[#EEF4FD] ${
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

  // ================= MODO EDICIÓN ACTIVO (SOLO EN LA CELDA CLICADA) =================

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
   FICHA LATERAL DESLIZABLE A LA DERECHA (SIN CORTAR LA PANTALLA)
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
          sinAcentos(e.nombre_completo).includes(q) ||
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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[#DCE8FA] bg-white shadow-[-12px_0_40px_rgba(14,36,94,0.12)]">
        {/* Cabecera fija con navegación Anterior / Siguiente */}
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

        {/* Contenido desplazable limpio */}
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
            <div className="flex flex-wrap gap-1 rounded-xl bg-[#F8FAFC] p-1">
              {VISTAS_EMPLEADOS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setPasoEmp(v.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                    pasoEmp === v.id
                      ? "bg-white text-[#0E245E] shadow-sm ring-1 ring-[#DCE8FA]"
                      : "text-[#64748B] hover:text-[#0E245E]"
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
                        { k: true, lbl: "Sí" },
                        { k: false, lbl: "No" },
                      ].map((opt) => (
                        <button
                          key={opt.lbl}
                          type="button"
                          onClick={() => set(c.col, opt.k)}
                          className={`flex-1 rounded-xl border py-1.5 text-[12.5px] font-bold transition ${
                            val === opt.k
                              ? opt.k
                                ? "border-[#16A34A] bg-[#F0FDF4] text-[#15803D]"
                                : "border-[#475569] bg-[#F1F5F9] text-[#334155]"
                              : "border-[#E2E8F0] bg-white text-[#64748B]"
                          }`}
                        >
                          {opt.lbl}
                        </button>
                      ))}
                    </div>
                  ) : c.tipo === "cursoFecha" && metaCursoCol ? (
                    <div className="flex items-center gap-2">
                      <select
                        value={modoCurso || "FECHA"}
                        onChange={(e) => {
                          const m = e.target.value;
                          if (m === "NO_APLICA" || m === "NO_VENCE") {
                            setDatos((prev) => ({ ...prev, [c.col]: null, [metaCursoCol]: m }));
                          } else {
                            setDatos((prev) => ({ ...prev, [metaCursoCol]: "" }));
                          }
                        }}
                        className="rounded-xl border border-[#DCE8FA] px-2.5 py-2 text-[12.5px] font-semibold"
                      >
                        <option value="FECHA">Fecha</option>
                        <option value="NO_APLICA">No aplica</option>
                        <option value="NO_VENCE">No vence</option>
                      </select>
                      {!modoCurso && (
                        <input
                          type="date"
                          value={String(val ?? "").slice(0, 10)}
                          onChange={(e) => set(c.col, e.target.value)}
                          className="flex-1 rounded-xl border border-[#DCE8FA] px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                        />
                      )}
                    </div>
                  ) : c.tipo === "dinero" ? (
                    <input
                      type="text"
                      value={
                        c.col === "valor_plan" && !val && datos.nota_plan
                          ? String(datos.nota_plan)
                          : typeof val === "number"
                          ? fmtDinero(val)
                          : formatearEntradaPesos(String(val ?? ""))
                      }
                      placeholder="$ 0"
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (
                          c.col === "valor_plan" &&
                          /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(raw) &&
                          !/\d/.test(raw)
                        ) {
                          setDatos((prev) => ({ ...prev, valor_plan: null, nota_plan: raw }));
                        } else {
                          const limpio = raw.replace(/\D/g, "");
                          setDatos((prev) => ({
                            ...prev,
                            [c.col]: limpio ? Number(limpio) : null,
                            ...(c.col === "valor_plan" ? { nota_plan: "" } : {}),
                          }));
                        }
                      }}
                      className="w-full rounded-xl border border-[#DCE8FA] px-3 py-2 text-[13px] font-semibold tabular-nums outline-none focus:border-[#1D58D8]"
                    />
                  ) : (
                    <>
                      <input
                        list={c.opciones ? `dl-${c.col}` : undefined}
                        type={c.tipo === "fecha" ? "date" : c.tipo === "numero" ? "number" : "text"}
                        value={
                          c.tipo === "fecha"
                            ? String(val ?? "").slice(0, 10)
                            : String(val ?? "")
                        }
                        onChange={(e) => set(c.col, e.target.value)}
                        className="w-full rounded-xl border border-[#DCE8FA] px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
                      />
                      {c.opciones && (
                        <datalist id={`dl-${c.col}`}>
                          {c.opciones.map((op) => (
                            <option key={op} value={op} />
                          ))}
                        </datalist>
                      )}
                    </>
                  )}

                  {c.ayuda && (
                    <p className="mt-1 text-[11px] leading-snug text-[#94A3B8]">{c.ayuda}</p>
                  )}
                </div>
              );
            })}
          </div>

          {tabla.slug === "empleados" && (pasoEmp === "salario" || pasoEmp === "todo") && (
            <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5">
              <span className="text-[12.5px] font-semibold text-[#065F46]">
                Total Salario Mensual:
              </span>
              <span className="text-[16px] font-extrabold tabular-nums text-[#047857]">
                {fmtDinero(totalSalarioVivo) || "$ 0"}
              </span>
            </div>
          )}
        </div>

        {/* Pie fijo de guardado */}
        <div className="flex items-center justify-end gap-2 border-t border-[#EEF3FB] bg-[#FAFBFD] px-5 py-3.5">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-[12.5px] font-semibold text-[#475569] hover:bg-[#F8FAFC]"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={guardando}
            onClick={() => onGuardar(datos)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D58D8] px-5 py-2 text-[12.5px] font-semibold text-white shadow-sm hover:bg-[#1747B0] disabled:opacity-60"
          >
            {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            {guardando ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </div>
    </div>
  );
}
