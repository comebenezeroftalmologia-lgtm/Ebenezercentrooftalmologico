"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Cake, Check, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { MESES_NOMBRES } from "@/lib/talentoHumanoTablas";
import {
  calcularRankingsClima,
  type ClimaPeriodo,
  type DesempenoData,
} from "@/lib/talentoHumanoExcel";

export type EmpleadoResumenTH = {
  id: number;
  nombre_completo: string;
  num_documento: string;
  cargo?: string | null;
  sede?: string | null;
  tipo_contrato?: string | null;
  eps?: string | null;
  area_id?: number | null;
  salario?: number | null;
  auxilio_vivienda?: number | null;
  fecha_nacimiento?: string | null;
  activo?: boolean;
};

/* =====================================================================
   1. PESTAÑA AUTOMÁTICA DE CUMPLEAÑOS
   ===================================================================== */

export function VistaCumpleanosTH({
  empleados,
  areas,
  onIrAPersonal,
}: {
  empleados: EmpleadoResumenTH[];
  areas: { id: number; nombre: string }[];
  onIrAPersonal: (documento: string) => void;
}) {
  const hoy = useMemo(() => new Date(), []);
  const mesActual = hoy.getMonth() + 1;
  const diaHoy = hoy.getDate();

  const [mesFiltro, setMesFiltro] = useState<number>(mesActual);

  const areaNombre = useCallback(
    (id?: number | null) => areas.find((a) => a.id === Number(id))?.nombre ?? "—",
    [areas],
  );

  const activos = useMemo(
    () => empleados.filter((e) => e.activo !== false),
    [empleados],
  );

  const sinFecha = useMemo(
    () => activos.filter((e) => !e.fecha_nacimiento),
    [activos],
  );

  const cumpleaneros = useMemo(() => {
    return activos
      .filter((e) => Boolean(e.fecha_nacimiento))
      .map((e) => {
        const iso = String(e.fecha_nacimiento).slice(0, 10);
        const [aStr, mStr, dStr] = iso.split("-");
        const anioNac = Number(aStr);
        const mes = Number(mStr);
        const dia = Number(dStr);
        const edadQueCumple = hoy.getFullYear() - anioNac;
        return {
          ...e,
          iso,
          mes,
          dia,
          mesNombre: MESES_NOMBRES[mes - 1] ?? "",
          edadQueCumple: Number.isFinite(edadQueCumple) ? edadQueCumple : null,
          esHoy: mes === mesActual && dia === diaHoy,
        };
      })
      .filter((e) => (mesFiltro === 0 ? true : e.mes === mesFiltro))
      .sort((a, b) => (a.mes !== b.mes ? a.mes - b.mes : a.dia - b.dia));
  }, [activos, mesFiltro, hoy, mesActual, diaHoy]);

  const conteoPorMes = useMemo(() => {
    const m: Record<number, number> = {};
    activos.forEach((e) => {
      if (!e.fecha_nacimiento) return;
      const mes = Number(String(e.fecha_nacimiento).slice(5, 7));
      if (mes >= 1 && mes <= 12) m[mes] = (m[mes] || 0) + 1;
    });
    return m;
  }, [activos]);

  return (
    <div className="rounded-[14px] border border-[#E2EBF8] bg-white p-5 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#0E245E]">
            <Cake className="h-4 w-4 text-[#1D58D8]" />
            Cumpleaños del Personal Activo
          </h2>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Se actualiza sola desde la fecha de nacimiento de Personal. Nunca hay que digitarla dos veces.
          </p>
        </div>
        {sinFecha.length > 0 && (
          <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-[11.5px] font-semibold text-[#92400E]">
            {sinFecha.length} sin fecha de nacimiento
          </span>
        )}
      </div>

      {/* Selector de mes en pastillas cómodas */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setMesFiltro(0)}
          className={`rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition ${
            mesFiltro === 0
              ? "bg-[#1D58D8] text-white"
              : "border border-[#DCE8FA] bg-[#F8FAFF] text-[#47597A] hover:border-[#94A3B8]"
          }`}
        >
          Todos ({activos.length - sinFecha.length})
        </button>
        {MESES_NOMBRES.map((m, i) => {
          const num = i + 1;
          const cnt = conteoPorMes[num] || 0;
          const activo = mesFiltro === num;
          return (
            <button
              key={m}
              type="button"
              onClick={() => setMesFiltro(num)}
              className={`rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition ${
                activo
                  ? "bg-[#0E245E] text-white"
                  : num === mesActual
                  ? "border border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border border-[#DCE8FA] bg-white text-[#47597A] hover:border-[#94A3B8]"
              }`}
            >
              {m.slice(0, 3)} <span className="opacity-75">({cnt})</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#E2EBF8] text-left text-[11px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
              <th className="py-2.5 pr-3">Día</th>
              <th className="py-2.5 pr-3">Nombre completo</th>
              <th className="py-2.5 pr-3">Cargo</th>
              <th className="py-2.5 pr-3">Proceso / Área</th>
              <th className="py-2.5 pr-3">Sede</th>
              <th className="py-2.5 pr-3">Fecha nacimiento</th>
              <th className="py-2.5 text-right">Mes</th>
            </tr>
          </thead>
          <tbody>
            {cumpleaneros.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#94A3B8]">
                  No hay cumpleaños registrados en este mes.
                </td>
              </tr>
            )}
            {cumpleaneros.map((c) => (
              <tr
                key={c.id}
                className={`border-b border-[#F1F5F9] ${
                  c.esHoy ? "bg-[#F0FDF4]" : "hover:bg-[#F8FAFC]"
                }`}
              >
                <td className="py-2.5 pr-3">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold ${
                      c.esHoy
                        ? "bg-[#16A34A] text-white"
                        : "bg-[#EFF6FF] text-[#1D4ED8]"
                    }`}
                  >
                    {String(c.dia).padStart(2, "0")}
                  </span>
                </td>
                <td className="py-2.5 pr-3 font-semibold text-[#0E245E]">
                  {c.nombre_completo}
                  {c.esHoy && (
                    <span className="ml-2 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                      ¡Cumple hoy!
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-[#47597A]">{c.cargo || "—"}</td>
                <td className="py-2.5 pr-3 text-[#47597A]">{areaNombre(c.area_id)}</td>
                <td className="py-2.5 pr-3 text-[#47597A]">{c.sede || "—"}</td>
                <td className="py-2.5 pr-3 tabular-nums text-[#64748B]">
                  {c.iso.split("-").reverse().join("/")}
                  {c.edadQueCumple ? ` · ${c.edadQueCumple} años` : ""}
                </td>
                <td className="py-2.5 text-right font-semibold text-[#0E245E]">{c.mesNombre}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sinFecha.length > 0 && (
        <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3">
          <p className="text-[12px] font-bold text-[#92400E]">
            Colaboradores activos sin fecha de nacimiento (clic para completarla):
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sinFecha.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onIrAPersonal(s.num_documento)}
                className="rounded-lg border border-[#FCD34D] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
              >
                {s.nombre_completo} → completar
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   2. PESTAÑA EDITABLE DE CLIMA ORGANIZACIONAL
   ===================================================================== */

const AREAS_CLIMA_BASE = [
  "CALIDAD",
  "CALL CENTER",
  "CIRUGÍA",
  "CONSULTA EXTERNA 1",
  "CONSULTA EXTERNA 2",
  "CONTABILIDAD",
  "FARMACIA",
  "LOGISTICA",
];

const CATS_CLIMA_BASE = [
  "ORIENTACIÓN AL CLIENTE",
  "DESARROLLO Y BIENESTAR",
  "COMUNICACIÓN",
  "SATISFACCIÓN TRABAJO",
  "LIDERAZGO",
  "COORDINACIÓN ENTRE ÁREAS",
  "CONDICIONES DE TRABAJO",
  "VOZ Y CONFIANZA",
];

export function VistaClimaTH({
  onGuardado,
}: {
  onGuardado: (msg: string) => void;
}) {
  const [periodos, setPeriodos] = useState<ClimaPeriodo[]>([]);
  const [idxActivo, setIdxActivo] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [nuevaArea, setNuevaArea] = useState("");
  const [nuevaCat, setNuevaCat] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      try {
        const r = await fetch("/api/talento-humano/extra", { cache: "no-store" });
        const j = await r.json();
        if (vivo && r.ok && j.ok && Array.isArray(j.climaPeriodos)) {
          setPeriodos(j.climaPeriodos);
          setIdxActivo(Math.max(0, j.climaPeriodos.length - 1));
        }
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const actual = periodos[idxActivo] ?? null;

  const rankingsVivo = useMemo(
    () => (actual ? calcularRankingsClima(actual) : { mejores: [], peores: [] }),
    [actual],
  );

  function actualizarActual(fn: (p: ClimaPeriodo) => ClimaPeriodo) {
    setPeriodos((prev) => prev.map((p, i) => (i === idxActivo ? fn(p) : p)));
  }

  function crearPeriodo() {
    const anio = new Date().getFullYear();
    const nuevo: ClimaPeriodo = {
      id: `clima-${Date.now()}`,
      etiqueta: `Encuesta de Clima Organizacional Periodo ${anio}`,
      resultado: 0,
      participacion: "100%",
      areas: actual ? [...actual.areas] : [...AREAS_CLIMA_BASE],
      categorias: (actual ? actual.categorias.map((c) => c.nombre) : CATS_CLIMA_BASE).map(
        (nombre) => ({
          nombre,
          notas: (actual ? actual.areas : AREAS_CLIMA_BASE).map(() => 0),
        }),
      ),
      mejores: [],
      peores: [],
    };
    setPeriodos((prev) => {
      const next = [...prev, nuevo];
      setIdxActivo(next.length - 1);
      return next;
    });
  }

  function recalcularResultadoPromedio() {
    if (!actual) return;
    const vals = actual.categorias
      .flatMap((c) => c.notas)
      .filter((n) => Number.isFinite(n) && n > 0);
    if (!vals.length) return;
    const prom = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
    actualizarActual((p) => ({ ...p, resultado: prom }));
  }

  async function guardarTodo() {
    setGuardando(true);
    try {
      const r = await fetch("/api/talento-humano/extra", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ climaPeriodos: periodos }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || "No se pudo guardar Clima.");
      setPeriodos(j.climaPeriodos);
      onGuardado("Clima Organizacional guardado y sincronizado con el tablero.");
    } catch (e) {
      onGuardado(e instanceof Error ? e.message : "Error al guardar Clima.");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-[14px] border border-[#E2EBF8] bg-white p-8 text-center text-[13px] text-[#64748B]">
        <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> Cargando Clima Organizacional…
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-[14px] border border-[#E2EBF8] bg-white p-5 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-bold text-[#0E245E]">
            Encuestas de Clima Organizacional
          </h2>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Escribe las notas por categoría y sub-área (1 a 5). Los rankings de mejores y peores se calculan solos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={crearPeriodo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8FA] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#0E245E] hover:bg-[#F8FAFF]"
          >
            <Plus className="h-3.5 w-3.5" /> Nuevo periodo
          </button>
          <button
            type="button"
            disabled={guardando || periodos.length === 0}
            onClick={() => void guardarTodo()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D58D8] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#1747B0] disabled:opacity-50"
          >
            {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Guardar Clima
          </button>
        </div>
      </div>

      {periodos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] p-8 text-center">
          <p className="text-[13px] text-[#64748B]">
            Aún no hay periodos de Clima cargados. Puedes importar tu Excel o crear el primer periodo aquí.
          </p>
          <button
            type="button"
            onClick={crearPeriodo}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1D58D8] px-4 py-2 text-[12.5px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Crear primer periodo
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {periodos.map((p, i) => (
              <button
                key={p.id || i}
                type="button"
                onClick={() => setIdxActivo(i)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
                  i === idxActivo
                    ? "bg-[#0E245E] text-white"
                    : "border border-[#DCE8FA] bg-[#F8FAFF] text-[#47597A]"
                }`}
              >
                {p.etiqueta}
              </button>
            ))}
          </div>

          {actual && (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-xl border border-[#E2EBF8] bg-[#F8FAFF] p-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#64748B]">
                    Nombre del periodo
                  </label>
                  <input
                    value={actual.etiqueta}
                    onChange={(e) => actualizarActual((p) => ({ ...p, etiqueta: e.target.value }))}
                    className="w-full rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#0E245E]"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase text-[#64748B]">
                    <span>Resultado general (1–5)</span>
                    <button
                      type="button"
                      onClick={recalcularResultadoPromedio}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold normal-case text-[#1D58D8] hover:underline"
                    >
                      <Sparkles className="h-3 w-3" /> Calcular promedio
                    </button>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="5"
                    value={actual.resultado || ""}
                    onChange={(e) =>
                      actualizarActual((p) => ({
                        ...p,
                        resultado: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-[14px] font-bold text-[#0E245E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#64748B]">
                    Participación (ej. 94.29% o 100%)
                  </label>
                  <input
                    value={actual.participacion}
                    onChange={(e) =>
                      actualizarActual((p) => ({ ...p, participacion: e.target.value }))
                    }
                    placeholder="100%"
                    className="w-full rounded-lg border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-[14px] font-bold text-[#0E245E]"
                  />
                </div>
              </div>

              {/* Matriz Categorías × Sub-áreas */}
              <div className="overflow-x-auto rounded-xl border border-[#E2EBF8]">
                <table className="w-full border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-[#E2EBF8] bg-[#F8FAFF] text-[11px] font-bold uppercase text-[#47597A]">
                      <th className="sticky left-0 z-10 min-w-[210px] bg-[#F8FAFF] px-3 py-2.5 text-left">
                        Categoría
                      </th>
                      {actual.areas.map((a, ai) => (
                        <th key={ai} className="min-w-[115px] px-2 py-2.5 text-center">
                          {a}
                        </th>
                      ))}
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {actual.categorias.map((cat, ci) => (
                      <tr key={ci} className="border-b border-[#F1F5F9]">
                        <td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-semibold text-[#0E245E]">
                          <input
                            value={cat.nombre}
                            onChange={(e) =>
                              actualizarActual((p) => ({
                                ...p,
                                categorias: p.categorias.map((c, idx) =>
                                  idx === ci ? { ...c, nombre: e.target.value } : c,
                                ),
                              }))
                            }
                            className="w-full rounded border border-transparent px-1.5 py-1 font-semibold text-[#0E245E] hover:border-[#DCE8FA] focus:border-[#1D58D8] focus:outline-none"
                          />
                        </td>
                        {actual.areas.map((_, ai) => {
                          const val = cat.notas[ai] ?? 0;
                          const colorCls =
                            val >= 4.5
                              ? "bg-[#F0FDF4] text-[#15803D]"
                              : val >= 4.0
                              ? "bg-[#EFF6FF] text-[#1D4ED8]"
                              : val > 0
                              ? "bg-[#FFFBEB] text-[#B45309]"
                              : "bg-white text-[#47597A]";
                          return (
                            <td key={ai} className="px-1.5 py-1.5 text-center">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="5"
                                value={val || ""}
                                onChange={(e) => {
                                  const num = parseFloat(e.target.value) || 0;
                                  actualizarActual((p) => ({
                                    ...p,
                                    categorias: p.categorias.map((c, idx) => {
                                      if (idx !== ci) return c;
                                      const nuevas = [...c.notas];
                                      while (nuevas.length <= ai) nuevas.push(0);
                                      nuevas[ai] = num;
                                      return { ...c, notas: nuevas };
                                    }),
                                  }));
                                }}
                                className={`w-20 rounded-md border border-[#E2EBF8] px-2 py-1 text-center font-bold tabular-nums focus:border-[#1D58D8] focus:outline-none ${colorCls}`}
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 text-center">
                          <button
                            type="button"
                            title="Quitar categoría"
                            onClick={() =>
                              actualizarActual((p) => ({
                                ...p,
                                categorias: p.categorias.filter((_, idx) => idx !== ci),
                              }))
                            }
                            className="rounded p-1 text-[#94A3B8] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Agregar fila o columna rápido */}
              <div className="flex flex-wrap gap-3">
                <div className="flex items-center gap-1.5">
                  <input
                    value={nuevaCat}
                    onChange={(e) => setNuevaCat(e.target.value)}
                    placeholder="Nueva categoría…"
                    className="rounded-lg border border-[#DCE8FA] px-2.5 py-1.5 text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!nuevaCat.trim()) return;
                      actualizarActual((p) => ({
                        ...p,
                        categorias: [
                          ...p.categorias,
                          { nombre: nuevaCat.trim().toUpperCase(), notas: p.areas.map(() => 0) },
                        ],
                      }));
                      setNuevaCat("");
                    }}
                    className="rounded-lg border border-[#DCE8FA] bg-[#F8FAFF] px-2.5 py-1.5 text-[12px] font-semibold text-[#0E245E]"
                  >
                    + Categoría
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    value={nuevaArea}
                    onChange={(e) => setNuevaArea(e.target.value)}
                    placeholder="Nueva sub-área…"
                    className="rounded-lg border border-[#DCE8FA] px-2.5 py-1.5 text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!nuevaArea.trim()) return;
                      actualizarActual((p) => ({
                        ...p,
                        areas: [...p.areas, nuevaArea.trim().toUpperCase()],
                        categorias: p.categorias.map((c) => ({ ...c, notas: [...c.notas, 0] })),
                      }));
                      setNuevaArea("");
                    }}
                    className="rounded-lg border border-[#DCE8FA] bg-[#F8FAFF] px-2.5 py-1.5 text-[12px] font-semibold text-[#0E245E]"
                  >
                    + Sub-área
                  </button>
                </div>
              </div>

              {/* Rankings automáticos */}
              {rankingsVivo.mejores.length > 0 && (
                <div className="grid gap-4 pt-2 md:grid-cols-2">
                  <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3.5">
                    <p className="text-[11.5px] font-bold uppercase tracking-wide text-[#166534]">
                      Top 10 Mejores Evaluados (automático)
                    </p>
                    <ul className="mt-2 space-y-1 text-[12px]">
                      {rankingsVivo.mejores.map((m) => (
                        <li key={m.numero} className="flex justify-between gap-2 text-[#1E293B]">
                          <span>
                            <strong>{m.numero}.</strong> {m.subarea} · {m.categoria}
                          </span>
                          <span className="font-bold text-[#15803D]">{m.nota.toFixed(2)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/60 p-3.5">
                    <p className="text-[11.5px] font-bold uppercase tracking-wide text-[#92400E]">
                      Top 10 por Fortalecer (automático)
                    </p>
                    <ul className="mt-2 space-y-1 text-[12px]">
                      {rankingsVivo.peores.map((m) => (
                        <li key={m.numero} className="flex justify-between gap-2 text-[#1E293B]">
                          <span>
                            <strong>{m.numero}.</strong> {m.subarea} · {m.categoria}
                          </span>
                          <span className="font-bold text-[#B45309]">{m.nota.toFixed(2)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* =====================================================================
   3. PESTAÑA EDITABLE DE EVALUACIÓN DE DESEMPEÑO
   ===================================================================== */

export function VistaDesempenoTH({
  onGuardado,
}: {
  onGuardado: (msg: string) => void;
}) {
  const [desp, setDesp] = useState<DesempenoData>({
    puntajeGlobal: 0,
    ejecucionGlobal: 0,
    areas: [],
    niveles: [
      { nivel: "Excelente", cantidad: 0 },
      { nivel: "Bueno", cantidad: 0 },
      { nivel: "Aceptable", cantidad: 0 },
    ],
  });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      try {
        const r = await fetch("/api/talento-humano/extra", { cache: "no-store" });
        const j = await r.json();
        if (vivo && r.ok && j.ok && j.desempeno) {
          setDesp(j.desempeno);
        }
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  function calcularPromedioAreas() {
    const validas = desp.areas.filter((a) => a.area.trim() && a.nota > 0);
    if (!validas.length) return;
    const prom = Number(
      (validas.reduce((s, a) => s + a.nota, 0) / validas.length).toFixed(2),
    );
    setDesp((d) => ({ ...d, puntajeGlobal: prom }));
  }

  async function guardar() {
    setGuardando(true);
    try {
      const r = await fetch("/api/talento-humano/extra", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ desempeno: desp }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || "No se pudo guardar Desempeño.");
      if (j.desempeno) setDesp(j.desempeno);
      onGuardado("Evaluación de Desempeño guardada y sincronizada con el tablero.");
    } catch (e) {
      onGuardado(e instanceof Error ? e.message : "Error al guardar Desempeño.");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-[14px] border border-[#E2EBF8] bg-white p-8 text-center text-[13px] text-[#64748B]">
        <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> Cargando Evaluación de Desempeño…
      </div>
    );
  }

  const pctEjecucionVista = Math.round((desp.ejecucionGlobal || 0) * 10000) / 100;

  return (
    <div className="space-y-4 rounded-[14px] border border-[#E2EBF8] bg-white p-5 shadow-[0_1px_6px_rgba(14,36,94,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-bold text-[#0E245E]">
            Evaluación de Desempeño
          </h2>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Puntaje global, porcentaje de ejecución, notas por área (escala 1–5) y colaboradores por nivel.
          </p>
        </div>
        <button
          type="button"
          disabled={guardando}
          onClick={() => void guardar()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D58D8] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#1747B0] disabled:opacity-50"
        >
          {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Guardar Desempeño
        </button>
      </div>

      <div className="grid gap-3 rounded-xl border border-[#E2EBF8] bg-[#F8FAFF] p-3.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase text-[#64748B]">
            <span>Puntaje global obtenido (1–5)</span>
            <button
              type="button"
              onClick={calcularPromedioAreas}
              className="inline-flex items-center gap-1 text-[10.5px] font-semibold normal-case text-[#1D58D8] hover:underline"
            >
              <Sparkles className="h-3 w-3" /> Promediar áreas
            </button>
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            max="5"
            value={desp.puntajeGlobal || ""}
            onChange={(e) =>
              setDesp((d) => ({ ...d, puntajeGlobal: parseFloat(e.target.value) || 0 }))
            }
            className="w-full rounded-lg border border-[#DCE8FA] bg-white px-3 py-1.5 text-[15px] font-bold text-[#0E245E]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase text-[#64748B]">
            % Ejecución global (0 a 100%)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              value={pctEjecucionVista || ""}
              onChange={(e) => {
                const v = parseFloat(e.target.value) || 0;
                setDesp((d) => ({
                  ...d,
                  ejecucionGlobal: Number((v / 100).toFixed(4)),
                }));
              }}
              className="w-full rounded-lg border border-[#DCE8FA] bg-white px-3 py-1.5 text-[15px] font-bold text-[#0E245E]"
            />
            <span className="text-[14px] font-bold text-[#47597A]">%</span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        {/* Notas por área */}
        <div className="rounded-xl border border-[#E2EBF8] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-bold uppercase tracking-wide text-[#0E245E]">
              Notas por nivel organizacional (Área)
            </h3>
            <button
              type="button"
              onClick={() =>
                setDesp((d) => ({ ...d, areas: [...d.areas, { area: "", nota: 0 }] }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8FA] bg-[#F8FAFF] px-2.5 py-1 text-[12px] font-semibold text-[#1D58D8]"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar área
            </button>
          </div>
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E2EBF8] text-left text-[11px] font-bold uppercase text-[#64748B]">
                <th className="py-2 pr-2">Área</th>
                <th className="w-28 py-2 pr-2 text-center">Nota (1–5)</th>
                <th className="w-20 py-2 pr-2 text-right">%</th>
                <th className="w-10 py-2" />
              </tr>
            </thead>
            <tbody>
              {desp.areas.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[#94A3B8]">
                    Sin áreas cargadas todavía. Agrega una o importa el Excel.
                  </td>
                </tr>
              )}
              {desp.areas.map((fila, idx) => (
                <tr key={idx} className="border-b border-[#F1F5F9]">
                  <td className="py-1.5 pr-2">
                    <input
                      value={fila.area}
                      placeholder="Nombre del área…"
                      onChange={(e) =>
                        setDesp((d) => ({
                          ...d,
                          areas: d.areas.map((a, i) =>
                            i === idx ? { ...a, area: e.target.value } : a,
                          ),
                        }))
                      }
                      className="w-full rounded border border-transparent px-2 py-1 font-medium text-[#0E245E] hover:border-[#DCE8FA] focus:border-[#1D58D8] focus:outline-none"
                    />
                  </td>
                  <td className="py-1.5 pr-2 text-center">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="5"
                      value={fila.nota || ""}
                      onChange={(e) =>
                        setDesp((d) => ({
                          ...d,
                          areas: d.areas.map((a, i) =>
                            i === idx ? { ...a, nota: parseFloat(e.target.value) || 0 } : a,
                          ),
                        }))
                      }
                      className="w-24 rounded-md border border-[#DCE8FA] px-2 py-1 text-center font-bold text-[#0E245E]"
                    />
                  </td>
                  <td className="py-1.5 pr-2 text-right font-semibold tabular-nums text-[#64748B]">
                    {fila.nota > 0 ? `${((fila.nota / 5) * 100).toFixed(0)}%` : "—"}
                  </td>
                  <td className="py-1.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setDesp((d) => ({
                          ...d,
                          areas: d.areas.filter((_, i) => i !== idx),
                        }))
                      }
                      className="rounded p-1 text-[#94A3B8] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Niveles de desempeño */}
        <div className="rounded-xl border border-[#E2EBF8] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-bold uppercase tracking-wide text-[#0E245E]">
              Por nivel de desempeño
            </h3>
            <button
              type="button"
              onClick={() =>
                setDesp((d) => ({
                  ...d,
                  niveles: [...d.niveles, { nivel: "", cantidad: 0 }],
                }))
              }
              className="rounded-lg border border-[#DCE8FA] bg-[#F8FAFF] px-2 py-1 text-[11.5px] font-semibold text-[#1D58D8]"
            >
              + Nivel
            </button>
          </div>
          <div className="space-y-2">
            {desp.niveles.map((n, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  value={n.nivel}
                  placeholder="Nivel…"
                  onChange={(e) =>
                    setDesp((d) => ({
                      ...d,
                      niveles: d.niveles.map((it, i) =>
                        i === idx ? { ...it, nivel: e.target.value } : it,
                      ),
                    }))
                  }
                  className="min-w-0 flex-1 rounded-lg border border-[#DCE8FA] px-2.5 py-1.5 text-[12.5px] font-semibold text-[#0E245E]"
                />
                <input
                  type="number"
                  min="0"
                  value={n.cantidad || ""}
                  onChange={(e) =>
                    setDesp((d) => ({
                      ...d,
                      niveles: d.niveles.map((it, i) =>
                        i === idx ? { ...it, cantidad: parseInt(e.target.value, 10) || 0 } : it,
                      ),
                    }))
                  }
                  className="w-20 rounded-lg border border-[#DCE8FA] px-2 py-1.5 text-center text-[13px] font-bold text-[#0E245E]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDesp((d) => ({
                      ...d,
                      niveles: d.niveles.filter((_, i) => i !== idx),
                    }))
                  }
                  className="rounded p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
