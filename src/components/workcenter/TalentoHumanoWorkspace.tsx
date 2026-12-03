"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Cake,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Pencil,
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

const ORDEN_PESTANAS: { id: PestanaActiva; etiqueta: string; especial?: boolean }[] = [
  { id: "empleados", etiqueta: "Personal" },
  { id: "cumpleanos", etiqueta: "🎂 Cumpleaños", especial: true },
  { id: "retiros", etiqueta: "Retiros" },
  { id: "ausentismos", etiqueta: "Ausentismos" },
  { id: "incapacidades", etiqueta: "Incapacidades (cobro)" },
  { id: "accidentes", etiqueta: "Accidentes" },
  { id: "cursos", etiqueta: "Cursos y póliza" },
  { id: "capacitaciones", etiqueta: "Capacitaciones" },
  { id: "clima", etiqueta: "🌤️ Clima", especial: true },
  { id: "desempeno", etiqueta: "🏅 Desempeño", especial: true },
  { id: "areas", etiqueta: "Áreas" },
];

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

function edadDesdeIso(iso: unknown): number | null {
  if (!iso) return null;
  const s = String(iso).slice(0, 10);
  const d = new Date(s + "T12:00:00");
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

export function TalentoHumanoWorkspace({ esAdmin }: { esAdmin: boolean }) {
  const [pestana, setPestana] = useState<PestanaActiva>("empleados");
  const [vistaEmp, setVistaEmp] = useState<VistaEmpleadosId>("cargo");
  const [filtroEstadoEmp, setFiltroEstadoEmp] = useState<"activos" | "inactivos" | "todos">("activos");
  const [filtroAreaEmp, setFiltroAreaEmp] = useState<string>("");
  const [filtroSedeEmp, setFiltroSedeEmp] = useState<string>("");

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
  const [busqueda, setBusqueda] = useState("");

  const [editandoModal, setEditandoModal] = useState<Fila | null>(null);
  const [esNuevoModal, setEsNuevoModal] = useState(false);
  const [guardandoModal, setGuardandoModal] = useState(false);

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
    }, 3200);
  }, []);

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
    setEditandoModal(null);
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

  // Resumen superior en tiempo real desde catalogoEmp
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

  const nombreArea = useCallback(
    (id: unknown) => areas.find((a) => a.id === Number(id))?.nombre ?? "",
    [areas],
  );

  // Columnas visibles según la vista activa (descansado para los ojos)
  const columnasVisibles = useMemo(() => {
    if (slugTabla !== "empleados") {
      return tabla.campos.filter((c) => c.enLista !== false);
    }
    if (vistaEmp === "todo") return tabla.campos;
    return tabla.campos.filter((c) => c.grupo === "fijo" || c.grupo === vistaEmp);
  }, [slugTabla, tabla.campos, vistaEmp]);

  const mostrarColTotalSalario =
    slugTabla === "empleados" && (vistaEmp === "salario" || vistaEmp === "todo");

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return filas.filter((f) => {
      if (slugTabla === "empleados") {
        if (filtroEstadoEmp === "activos" && f.activo === false) return false;
        if (filtroEstadoEmp === "inactivos" && f.activo !== false) return false;
        if (filtroAreaEmp && String(f.area_id ?? "") !== filtroAreaEmp) return false;
        if (
          filtroSedeEmp &&
          String(f.sede ?? "").trim().toLowerCase() !== filtroSedeEmp.toLowerCase()
        ) {
          return false;
        }
      }
      if (!q) return true;
      const areaTxt = slugTabla === "empleados" ? nombreArea(f.area_id).toLowerCase() : "";
      if (areaTxt.includes(q)) return true;
      return Object.values(f).some((v) => v != null && String(v).toLowerCase().includes(q));
    });
  }, [filas, busqueda, slugTabla, filtroEstadoEmp, filtroAreaEmp, filtroSedeEmp, nombreArea]);

  /** Guardado silencioso en celda (sin recargar ni mover el scroll). */
  const guardarCambiosCelda = useCallback(
    async (idFila: number, cambios: Record<string, unknown>) => {
      const marca = `${idFila}-${Object.keys(cambios)[0] ?? "celda"}`;
      setCeldaGuardando(marca);
      setErrorAccion(null);

      // Actualización optimista inmediata en pantalla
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
          if (slugTabla === "empleados") {
            setCatalogoEmp((prev) =>
              prev.map((e) =>
                e.id === idFila ? { ...e, ...(j.fila as Partial<EmpleadoResumenTH>) } : e,
              ),
            );
          }
        }
        mostrarAviso("✓ Guardado");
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

  async function guardarDesdeModal(datos: Fila) {
    setGuardandoModal(true);
    setErrorAccion(null);
    try {
      const esEdicion = !esNuevoModal && datos.id != null;
      const r = await fetch("/api/talento-humano/datos", {
        method: esEdicion ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...datos, tabla: slugTabla }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setEditandoModal(null);
      mostrarAviso(esEdicion ? "✓ Cambios guardados." : `✓ Se agregó el ${tabla.singular}.`);
      setRevision((v) => v + 1);
      await traer(true);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setGuardandoModal(false);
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
      mostrarAviso(`✓ ${MESES_NOMBRES[mes - 1]} ${anio} registrado sin accidentes.`);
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
      mostrarAviso("✓ Registro eliminado.");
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

  return (
    <div className="flex h-full flex-col gap-3.5 pb-10">
      {/* Barra superior de resumen + botones Excel */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[14px] border border-[#E2EBF8] bg-white px-4 py-3 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
            Colaboradores Activos
          </p>
          <p className="mt-1 text-[23px] font-extrabold leading-none text-[#0E245E]">
            {resumenPlanta.activos}
          </p>
          <p className="mt-1.5 text-[11px] text-[#64748B]">
            {resumenPlanta.planta} planta · {resumenPlanta.fijo} fijo · {resumenPlanta.ops} OPS ·{" "}
            {resumenPlanta.aprendizPasante} apr/pas
          </p>
        </div>

        <div className="rounded-[14px] border border-[#E2EBF8] bg-white px-4 py-3 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
            Masa Salarial Activa
          </p>
          <p className="mt-1 text-[21px] font-extrabold leading-none tabular-nums text-[#047857]">
            {fmtDinero(resumenPlanta.nomina) || "$ 0"}
          </p>
          <p className="mt-1.5 text-[11px] text-[#64748B]">Salario + auxilio calculado solo</p>
        </div>

        <button
          type="button"
          onClick={() => setPestana("cumpleanos")}
          className="rounded-[14px] border border-[#E2EBF8] bg-white px-4 py-3 text-left shadow-[0_1px_6px_rgba(14,36,94,0.03)] transition hover:border-[#93C5FD] hover:bg-[#F8FBFF]"
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
            <Cake className="h-3.5 w-3.5 text-[#1D58D8]" />
            Cumpleaños de {MESES_NOMBRES[new Date().getMonth()]}
          </p>
          <p className="mt-1 text-[23px] font-extrabold leading-none text-[#1D4ED8]">
            {resumenPlanta.cumpleMes}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-[#1D58D8]">Clic para ver fechas del mes →</p>
        </button>

        <div className="flex flex-col justify-center gap-2 rounded-[14px] border border-[#E2EBF8] bg-white px-4 py-3 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
          <button
            type="button"
            onClick={() => setModalImportar(true)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0E245E] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#163585]"
          >
            <Upload className="h-3.5 w-3.5" /> Importar / Pegar Excel
          </button>
          <a
            href="/api/talento-humano/archivo?descargar=1"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DCE8FA] bg-[#F8FAFF] px-3 py-1.5 text-[12px] font-semibold text-[#0E245E] transition hover:border-[#1D58D8] hover:text-[#1D58D8]"
          >
            <Download className="h-3.5 w-3.5" /> Descargar Excel (10 hojas)
          </a>
        </div>
      </div>

      {/* Franja automática de datos por revisar */}
      <PanelRevisionTH recargar={revision} onIr={irA} />

      {/* 11 Pestañas de trabajo */}
      <div className="flex flex-wrap items-center gap-1.5">
        {ORDEN_PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPestana(p.id)}
            className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
              pestana === p.id
                ? "bg-[#0E245E] text-white shadow-sm"
                : "border border-[#DCE8FA] bg-white text-[#47597A] hover:border-[#94A3B8]"
            }`}
          >
            {p.etiqueta}
          </button>
        ))}

        {aviso && (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[11.5px] font-semibold text-[#166534]">
            <Check className="h-3.5 w-3.5" /> {aviso}
          </span>
        )}
      </div>

      {errorAccion && (
        <div className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 text-[12.5px] font-semibold text-[#B91C1C]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{errorAccion}</span>
          <button type="button" onClick={() => setErrorAccion(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Vistas especiales (Cumpleaños, Clima, Desempeño) */}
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

      {/* Tablas principales con edición directa descansada */}
      {esTablaBD && (
        <div className="rounded-[14px] border border-[#E2EBF8] bg-white p-4 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
          {/* Encabezado de la tabla activa */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold text-[#0E245E]">{tabla.titulo}</h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                {tabla.descripcion} Haz clic en cualquier casilla para editar y pasa con Tab o Enter.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {slugTabla === "accidentes" && (
                <button
                  type="button"
                  onClick={() => void registrarMesSinAccidentes()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-[12px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Mes actual sin accidentes
                </button>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar nombre, cédula, cargo…"
                  className="w-56 rounded-lg border border-[#DCE8FA] py-1.5 pl-8 pr-7 text-[12.5px] outline-none focus:border-[#1D58D8]"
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

              <button
                type="button"
                onClick={() => {
                  setEditandoModal(
                    slugTabla === "empleados"
                      ? { activo: true, tiene_hijos: false, num_hijos: 0, plan_complementario: false, valor_plan: 0 }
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
                  setEsNuevoModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D58D8] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#1747B0]"
              >
                <Plus className="h-3.5 w-3.5" /> Nuevo {tabla.singular}
              </button>
            </div>
          </div>

          {/* Barra descansada de bloques para Personal */}
          {slugTabla === "empleados" && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E6EEF8] bg-[#F8FAFF] p-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Casillas a la vista:
                </span>
                {VISTAS_EMPLEADOS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    title={v.descripcion}
                    onClick={() => setVistaEmp(v.id)}
                    className={`rounded-lg px-2.5 py-1 text-[12px] font-semibold transition ${
                      vistaEmp === v.id
                        ? "bg-[#1D58D8] text-white shadow-sm"
                        : "bg-white text-[#47597A] hover:bg-[#EFF6FF] hover:text-[#1D58D8]"
                    }`}
                  >
                    {v.etiqueta}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-[#DCE8FA] bg-white p-0.5 text-[11.5px] font-semibold">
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
                      className={`rounded-md px-2 py-1 transition ${
                        filtroEstadoEmp === k ? "bg-[#0E245E] text-white" : "text-[#64748B]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <select
                  value={filtroAreaEmp}
                  onChange={(e) => setFiltroAreaEmp(e.target.value)}
                  className="rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1 text-[12px] font-medium text-[#47597A] outline-none focus:border-[#1D58D8]"
                >
                  <option value="">Todas las áreas</option>
                  {areas.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.nombre}
                    </option>
                  ))}
                </select>

                <select
                  value={filtroSedeEmp}
                  onChange={(e) => setFiltroSedeEmp(e.target.value)}
                  className="rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1 text-[12px] font-medium text-[#47597A] outline-none focus:border-[#1D58D8]"
                >
                  <option value="">Todas las sedes</option>
                  <option value="Sede 1">Sede 1</option>
                  <option value="Sede 2">Sede 2</option>
                  <option value="Sede administrativa">Sede administrativa</option>
                  <option value="Ambas sedes">Ambas sedes</option>
                </select>
              </div>
            </div>
          )}

          {fallo && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-semibold text-[#B91C1C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>No se pudieron traer los datos: {fallo}</span>
            </div>
          )}

          {/* Cuadrícula limpia y espaciosa */}
          <div className="mt-3 overflow-x-auto rounded-xl border border-[#EEF3FB]">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-[#E2EBF8] bg-[#F8FAFF] text-left text-[11px] font-bold uppercase tracking-[0.05em] text-[#5B6B8C]">
                  <th className="w-10 px-2.5 py-2.5 text-center">#</th>
                  {columnasVisibles.map((c) => {
                    const fijoIzq = slugTabla === "empleados" && c.col === "nombre_completo";
                    return (
                      <th
                        key={c.col}
                        style={{ minWidth: c.anchoMin }}
                        className={`px-2 py-2.5 ${
                          fijoIzq ? "sticky left-0 z-20 bg-[#F8FAFF] shadow-[2px_0_4px_rgba(14,36,94,0.04)]" : ""
                        }`}
                      >
                        {c.etiqueta}
                      </th>
                    );
                  })}
                  {mostrarColTotalSalario && (
                    <th className="min-w-[140px] px-2.5 py-2.5 text-right text-[#047857]">
                      Total salario
                    </th>
                  )}
                  <th className="w-24 px-2.5 py-2.5 text-right">Ficha</th>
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
                      {busqueda || filtroAreaEmp || filtroSedeEmp
                        ? "Ningún registro coincide con el filtro actual."
                        : "Todavía no hay registros en esta pestaña."}
                    </td>
                  </tr>
                )}
                {!cargando &&
                  visibles.map((f, rowIdx) => {
                    const idNum = Number(f.id);
                    const totalSal = (Number(f.salario) || 0) + (Number(f.auxilio_vivienda) || 0);
                    return (
                      <tr
                        key={String(f.id)}
                        onDoubleClick={() => {
                          setEditandoModal(f);
                          setEsNuevoModal(false);
                        }}
                        className="border-b border-[#F1F5F9] transition hover:bg-[#F8FBFF]"
                      >
                        <td className="px-2.5 py-2 text-center text-[11.5px] font-semibold tabular-nums text-[#94A3B8]">
                          {rowIdx + 1}
                        </td>
                        {columnasVisibles.map((c) => {
                          const fijoIzq = slugTabla === "empleados" && c.col === "nombre_completo";
                          const guardandoEsta = celdaGuardando === `${idNum}-${c.col}`;
                          return (
                            <td
                              key={c.col}
                              style={{ minWidth: c.anchoMin }}
                              className={`px-1.5 py-1.5 align-middle ${
                                fijoIzq
                                  ? "sticky left-0 z-10 bg-white font-semibold shadow-[2px_0_4px_rgba(14,36,94,0.04)]"
                                  : ""
                              } ${guardandoEsta ? "bg-[#EFF6FF]" : ""}`}
                            >
                              <CeldaEditableTH
                                fila={f}
                                campo={c}
                                slugTabla={slugTabla}
                                areas={areas}
                                diasNoCuadran={c.col === "numero_dias" && diasDescuadrados(f)}
                                onGuardar={(cambios) => guardarCambiosCelda(idNum, cambios)}
                              />
                            </td>
                          );
                        })}

                        {mostrarColTotalSalario && (
                          <td className="px-2.5 py-2 text-right font-bold tabular-nums text-[#047857]">
                            {totalSal > 0 ? fmtDinero(totalSal) : "—"}
                          </td>
                        )}

                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right">
                          {slugTabla === "capacitaciones" && f.se_realizo !== true && (
                            <button
                              type="button"
                              title="Marcar ejecutada en 1 clic"
                              onClick={() =>
                                void guardarCambiosCelda(idNum, {
                                  se_realizo: true,
                                  estado: "Ejecutada",
                                  fecha_ejecutada:
                                    f.fecha_programada || new Date().toISOString().slice(0, 10),
                                })
                              }
                              className="mr-1 inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-[11px] font-bold text-[#15803D] hover:bg-[#DCFCE7]"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Ejecutada
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditandoModal(f);
                              setEsNuevoModal(false);
                            }}
                            title="Abrir ficha cómoda"
                            className="mr-1 rounded-md p-1.5 text-[#47597A] hover:bg-[#EEF4FD] hover:text-[#1D58D8]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {esAdmin && (
                            <button
                              type="button"
                              onClick={() => void borrarFila(f.id)}
                              title="Eliminar registro"
                              className="rounded-md p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>

          {!cargando && !fallo && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B]">
              <span>
                Mostrando <strong>{visibles.length}</strong> de <strong>{filas.length}</strong>{" "}
                registros
              </span>
              <span>
                Consejo: haz clic directo en cualquier casilla para editar, o doble clic en la fila para abrir su ficha completa.
              </span>
            </div>
          )}
        </div>
      )}

      {editandoModal && (
        <FormularioInteligenteTH
          tabla={tabla}
          areas={areas}
          empleados={catalogoEmp}
          inicial={editandoModal}
          esNuevo={esNuevoModal}
          guardando={guardandoModal}
          onCancelar={() => setEditandoModal(null)}
          onGuardar={guardarDesdeModal}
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
}

/* =====================================================================
   CELDA EDITABLE DIRECTA (SIN VENTANAS MOLESTAS NI RECARGAS)
   ===================================================================== */

function CeldaEditableTH({
  fila,
  campo,
  slugTabla,
  areas,
  diasNoCuadran,
  onGuardar,
}: {
  fila: Fila;
  campo: Campo;
  slugTabla: string;
  areas: Area[];
  diasNoCuadran: boolean;
  onGuardar: (cambios: Record<string, unknown>) => Promise<void>;
}) {
  const valorCrudo = fila[campo.col];

  // Mostrar texto de dinero o nota_plan en valor_plan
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
  const [escribiendoOtro, setEscribiendoOtro] = useState(false);

  useEffect(() => {
    setTexto(textoInicial);
  }, [textoInicial]);

  const baseInputCls =
    "w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-[12.5px] text-[#0E245E] outline-none transition hover:border-[#DCE8FA] hover:bg-white focus:border-[#1D58D8] focus:bg-white";

  // 1) Botón de 1 clic para Sí / No
  if (campo.tipo === "siNo") {
    const valBool = valorCrudo === true ? true : valorCrudo === false ? false : null;
    const alternar = () => {
      const nuevo = valBool === true ? false : true;
      const cambios: Record<string, unknown> = { [campo.col]: nuevo };
      if (slugTabla === "empleados" && campo.col === "tiene_hijos" && !nuevo) {
        cambios.num_hijos = 0;
      }
      if (slugTabla === "empleados" && campo.col === "plan_complementario" && !nuevo) {
        cambios.valor_plan = 0;
        cambios.nota_plan = "";
      }
      void onGuardar(cambios);
    };
    return (
      <button
        type="button"
        onClick={alternar}
        className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold transition ${
          valBool === true
            ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
            : valBool === false
            ? "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
            : "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
        }`}
      >
        {valBool === true ? "Sí" : valBool === false ? "No" : "Definir"}
      </button>
    );
  }

  // 2) Desplegable de Área
  if (campo.tipo === "area") {
    return (
      <select
        value={valorCrudo == null ? "" : String(valorCrudo)}
        onChange={(e) => void onGuardar({ [campo.col]: e.target.value || null })}
        className={`${baseInputCls} cursor-pointer ${!valorCrudo ? "border-[#FCA5A5] bg-[#FEF2F2]/60 text-[#B91C1C]" : ""}`}
      >
        <option value="">— Elegir área —</option>
        {areas.map((a) => (
          <option key={a.id} value={String(a.id)}>
            {a.nombre}
          </option>
        ))}
      </select>
    );
  }

  // 3) Desplegable de Mes (1-12 mostrado como Enero..Diciembre)
  if (campo.tipo === "mes") {
    return (
      <select
        value={valorCrudo == null ? "" : String(valorCrudo)}
        onChange={(e) => void onGuardar({ [campo.col]: Number(e.target.value) || null })}
        className={`${baseInputCls} cursor-pointer font-medium`}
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

  // 4) Celda especial de Cursos (Fecha | No aplica | No vence) con semáforo
  if (campo.tipo === "cursoFecha") {
    const metaCol = metaColDeCurso(campo.col);
    const modoActual = String(fila[metaCol] ?? "");
    const fechaIso = valorCrudo ? String(valorCrudo).slice(0, 10) : "";
    const d = fechaIso ? diasHastaHoy(fechaIso) : null;

    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1">
          <select
            value={modoActual || "FECHA"}
            onChange={(e) => {
              const sel = e.target.value;
              if (sel === "NO_APLICA" || sel === "NO_VENCE") {
                void onGuardar({ [campo.col]: null, [metaCol]: sel });
              } else {
                void onGuardar({ [metaCol]: "" });
              }
            }}
            className={`rounded border px-1.5 py-0.5 text-[11px] font-bold outline-none ${
              modoActual === "NO_APLICA"
                ? "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]"
                : modoActual === "NO_VENCE"
                ? "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]"
                : "border-[#DCE8FA] bg-white text-[#47597A]"
            }`}
          >
            <option value="FECHA">Fecha</option>
            <option value="NO_APLICA">No aplica</option>
            <option value="NO_VENCE">No vence</option>
          </select>

          {!modoActual && (
            <input
              type="date"
              value={fechaIso}
              onChange={(e) =>
                void onGuardar({ [campo.col]: e.target.value || null, [metaCol]: "" })
              }
              className={`min-w-[122px] rounded border px-1.5 py-0.5 text-[12px] outline-none focus:border-[#1D58D8] ${
                !fechaIso
                  ? "border-[#FDE68A] bg-[#FFFBEB]/60"
                  : d !== null && d < 0
                  ? "border-[#FCA5A5] bg-[#FEF2F2] font-semibold text-[#B91C1C]"
                  : d !== null && d <= 60
                  ? "border-[#FCD34D] bg-[#FFFBEB] font-semibold text-[#B45309]"
                  : "border-transparent hover:border-[#DCE8FA]"
              }`}
            />
          )}
        </div>
        {!modoActual && d !== null && d < 0 && (
          <span className="text-[10.5px] font-bold text-[#B91C1C]">Venció hace {-d} días</span>
        )}
        {!modoActual && d !== null && d >= 0 && d <= 60 && (
          <span className="text-[10.5px] font-bold text-[#B45309]">Faltan {d} días</span>
        )}
      </div>
    );
  }

  // 5) Desplegables con opciones sugeridas + opción "Escribir otro…"
  if (campo.opciones && !escribiendoOtro) {
    const valStr = valorCrudo == null ? "" : String(valorCrudo).trim();
    const listaOpciones =
      valStr && !campo.opciones.some((o) => o.toLowerCase() === valStr.toLowerCase())
        ? [valStr, ...campo.opciones]
        : campo.opciones;

    return (
      <select
        value={valStr}
        onChange={(e) => {
          if (e.target.value === "__OTRO__") {
            setTexto("");
            setEscribiendoOtro(true);
            return;
          }
          void onGuardar({ [campo.col]: e.target.value || null });
        }}
        className={`${baseInputCls} cursor-pointer`}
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

  // 6) Fecha normal (con cálculo automático de días en Ausentismo/Incapacidades y edad en Personal)
  if (campo.tipo === "fecha") {
    const edad = campo.col === "fecha_nacimiento" ? edadDesdeIso(texto) : null;
    const faltaIngreso =
      slugTabla === "empleados" && campo.col === "fecha_ingreso" && fila.activo !== false && !texto;
    return (
      <div className="flex items-center gap-1.5">
        <input
          type="date"
          value={texto}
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
          }}
          className={`${baseInputCls} ${
            faltaIngreso ? "border-[#FCA5A5] bg-[#FEF2F2]/60 text-[#B91C1C]" : ""
          }`}
        />
        {edad !== null && (
          <span className="shrink-0 text-[11px] font-semibold text-[#64748B]">{edad}a</span>
        )}
      </div>
    );
  }

  // 7) Dinero formateado en pesos ($ 1.750.905) y texto/números generales
  const confirmarTexto = () => {
    setEscribiendoOtro(false);
    if (texto === textoInicial) return;

    if (campo.col === "valor_plan") {
      const parsed = limpiarDineroTH(texto);
      if (parsed.textoExtra) {
        void onGuardar({ valor_plan: null, nota_plan: parsed.textoExtra });
      } else {
        void onGuardar({ valor_plan: parsed.valor, nota_plan: "" });
      }
      return;
    }

    if (campo.tipo === "dinero") {
      const { valor } = limpiarDineroTH(texto);
      void onGuardar({ [campo.col]: valor });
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

  const faltaSalario =
    slugTabla === "empleados" &&
    campo.col === "salario" &&
    fila.activo !== false &&
    (!valorCrudo || Number(valorCrudo) <= 0);

  return (
    <div>
      <input
        type={campo.tipo === "numero" ? "number" : "text"}
        value={texto}
        autoFocus={escribiendoOtro}
        placeholder={campo.tipo === "dinero" ? "$ 0" : "—"}
        onChange={(e) => {
          const val = e.target.value;
          setTexto(campo.tipo === "dinero" ? formatearEntradaPesos(val) : val);
        }}
        onBlur={confirmarTexto}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            setTexto(textoInicial);
            setEscribiendoOtro(false);
          }
        }}
        className={`${baseInputCls} ${
          campo.tipo === "dinero" ? "text-right font-semibold tabular-nums" : ""
        } ${faltaSalario ? "border-[#FCA5A5] bg-[#FEF2F2]/60 text-[#B91C1C]" : ""}`}
      />
      {diasNoCuadran && (
        <span className="block px-2 text-[10.5px] font-semibold text-[#B45309]">
          ⚠ difiere de fechas
        </span>
      )}
    </div>
  );
}

/* =====================================================================
   MODAL INTELIGENTE Y DESCANSADO (PASOS CORTOS + AUTOCOMPLETADO)
   ===================================================================== */

function FormularioInteligenteTH({
  tabla,
  areas,
  empleados,
  inicial,
  esNuevo,
  guardando,
  onCancelar,
  onGuardar,
}: {
  tabla: TablaTH;
  areas: Area[];
  empleados: EmpleadoResumenTH[];
  inicial: Fila;
  esNuevo: boolean;
  guardando: boolean;
  onCancelar: () => void;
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
    const q = buscarPersona.trim().toLowerCase();
    if (!q) return [];
    return empleados
      .filter(
        (e) =>
          e.nombre_completo.toLowerCase().includes(q) ||
          String(e.num_documento).includes(q),
      )
      .slice(0, 8);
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
      ...(tabla.campos.some((c) => c.col === "fondo_salud")
        ? { fondo_salud: e.eps ?? "" }
        : {}),
    }));
    setBuscarPersona("");
  }

  // En Personal mostramos bloques cortos para no cansar; ocultamos campos que no aplican
  const camposMostrar = useMemo(() => {
    let lista = tabla.campos;
    if (tabla.slug === "empleados" && pasoEmp !== "todo") {
      lista = tabla.campos.filter((c) => c.grupo === "fijo" || c.grupo === pasoEmp);
    }
    return lista.filter((c) => {
      if (tabla.slug === "empleados" && c.col === "num_hijos" && datos.tiene_hijos === false) {
        return false;
      }
      if (
        tabla.slug === "empleados" &&
        c.col === "valor_plan" &&
        datos.plan_complementario === false
      ) {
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/35 p-4 backdrop-blur-[1px]">
      <div className="mt-6 w-full max-w-3xl rounded-[18px] border border-[#D5E3F7] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[18px] font-bold text-[#0E245E]">
              {esNuevo ? `Nuevo ${tabla.singular}` : `Ficha de ${tabla.singular}`}
            </h3>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Solo los campos con <span className="font-bold text-[#B91C1C]">*</span> son obligatorios para guardar. El resto puedes llenarlo cuando lo tengas.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Autocompletado rápido de colaborador */}
        {tabla.usaAutocompletarEmpleado && (
          <div className="mt-4 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/70 p-3">
            <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold text-[#1D4ED8]">
              <UserCheck className="h-3.5 w-3.5" />
              Autocompletar desde Personal (escribe nombre o cédula y elige en 1 clic)
            </label>
            <input
              value={buscarPersona}
              onChange={(e) => setBuscarPersona(e.target.value)}
              placeholder="Ej: Kimberly, 45543028, Fabiola…"
              className="w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-1.5 text-[12.5px] outline-none focus:border-[#1D58D8]"
            />
            {coincidenciasEmp.length > 0 && (
              <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
                {coincidenciasEmp.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => elegirColaborador(emp)}
                    className="flex items-center justify-between rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-left text-[12px] hover:border-[#1D58D8] hover:bg-[#F8FBFF]"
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

        {/* Bloques cortos dentro de la ficha de Personal */}
        {tabla.slug === "empleados" && (
          <div className="mt-4 flex flex-wrap gap-1.5 border-b border-[#E2EBF8] pb-3">
            {VISTAS_EMPLEADOS.filter((v) => v.id !== "todo").map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setPasoEmp(v.id)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
                  pasoEmp === v.id
                    ? "bg-[#0E245E] text-white"
                    : "border border-[#DCE8FA] bg-[#F8FAFF] text-[#47597A]"
                }`}
              >
                {v.etiqueta}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
          {camposMostrar.map((c) => {
            const val = datos[c.col];
            const metaCursoCol = c.tipo === "cursoFecha" ? metaColDeCurso(c.col) : null;
            const modoCurso = metaCursoCol ? String(datos[metaCursoCol] ?? "") : "";

            return (
              <div key={c.col} className={c.tipo === "textarea" ? "sm:col-span-2" : ""}>
                <label className="mb-1 block text-[12px] font-semibold text-[#334155]">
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
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                            sel
                              ? "border-[#1D58D8] bg-[#1D58D8] text-white"
                              : "border-[#DCE8FA] bg-[#F8FAFF] text-[#47597A] hover:border-[#93C5FD]"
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
                    className="w-full rounded-lg border border-[#DCE8FA] px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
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
                    className="w-full rounded-lg border border-[#DCE8FA] px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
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
                        className={`flex-1 rounded-lg border py-1.5 text-[12.5px] font-bold transition ${
                          val === opt.k
                            ? opt.k
                              ? "border-[#16A34A] bg-[#F0FDF4] text-[#15803D]"
                              : "border-[#475569] bg-[#F1F5F9] text-[#334155]"
                            : "border-[#DCE8FA] bg-white text-[#64748B]"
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
                      className="rounded-lg border border-[#DCE8FA] px-2.5 py-2 text-[12.5px] font-semibold"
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
                        className="flex-1 rounded-lg border border-[#DCE8FA] px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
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
                    className="w-full rounded-lg border border-[#DCE8FA] px-3 py-2 text-[13px] font-semibold tabular-nums outline-none focus:border-[#1D58D8]"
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
                      className="w-full rounded-lg border border-[#DCE8FA] px-3 py-2 text-[13px] outline-none focus:border-[#1D58D8]"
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

        {tabla.slug === "empleados" && pasoEmp === "salario" && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5">
            <span className="text-[12.5px] font-semibold text-[#166534]">
              Total Salario Mensual (calculado solo):
            </span>
            <span className="text-[16px] font-extrabold tabular-nums text-[#15803D]">
              {fmtDinero(totalSalarioVivo) || "$ 0"}
            </span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-4">
          <button
            type="button"
            onClick={onCancelar}
            className="rounded-lg border border-[#DCE8FA] px-4 py-2 text-[12.5px] font-semibold text-[#47597A] hover:bg-[#F8FAFC]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={guardando}
            onClick={() => onGuardar(datos)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D58D8] px-5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1747B0] disabled:opacity-60"
          >
            {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
