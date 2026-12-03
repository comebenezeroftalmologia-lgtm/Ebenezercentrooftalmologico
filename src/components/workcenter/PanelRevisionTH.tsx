"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Check, RefreshCw, X } from "lucide-react";

type Detalle = { texto: string; buscar?: string; vista?: string };
type Hallazgo = {
  id: string;
  titulo: string;
  gravedad: "alta" | "media" | "baja";
  tabla: string;
  vista?: string;
  queHacer: string;
  detalles: Detalle[];
};
export type RespuestaRevisionTH = {
  ok: boolean;
  error?: string;
  total: number;
  porGravedad: { alta: number; media: number; baja: number };
  hallazgos: Hallazgo[];
};

const COLOR = {
  alta: { borde: "#FCA5A5", fondo: "#FEF2F2", texto: "#B91C1C", etiqueta: "Corregir" },
  media: { borde: "#FDE68A", fondo: "#FFFBEB", texto: "#B45309", etiqueta: "Revisar" },
  baja: { borde: "#C7D7F0", fondo: "#F8FAFF", texto: "#47597A", etiqueta: "Completar" },
} as const;

export function useDatosRevisionTH(recargar: number) {
  const [datos, setDatos] = useState<RespuestaRevisionTH | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const traer = useCallback(async () => {
    setCargando(true);
    setFallo(null);
    try {
      const r = await fetch("/api/talento-humano/revision", { cache: "no-store" });
      const j = (await r.json()) as RespuestaRevisionTH;
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setDatos(j);
    } catch (e) {
      setFallo(e instanceof Error ? e.message : "No se pudo revisar la base.");
      setDatos(null);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void traer();
  }, [traer, recargar]);

  return { datos, fallo, cargando, traer };
}

/** Panel desplegable limpio (solo se muestra cuando el usuario abre el botón compacto de arriba). */
export function PanelRevisionTH({
  datos,
  fallo,
  cargando,
  onReintentar,
  onCerrar,
  onIr,
}: {
  datos: RespuestaRevisionTH | null;
  fallo: string | null;
  cargando: boolean;
  onReintentar: () => void;
  onCerrar: () => void;
  onIr: (tabla: string, buscar?: string, vista?: string) => void;
}) {
  const [desplegado, setDesplegado] = useState<string | null>(null);

  if (fallo) {
    return (
      <div className="flex items-start gap-2.5 rounded-[14px] border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
        <div className="min-w-0 flex-1 text-[12.5px]">
          <p className="font-bold text-[#B91C1C]">No se pudo revisar la base</p>
          <p className="mt-0.5 text-[#7F1D1D]">{fallo}</p>
        </div>
        <button
          type="button"
          onClick={onReintentar}
          className="rounded-lg border border-[#FCA5A5] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#B91C1C]"
        >
          Reintentar
        </button>
        <button type="button" onClick={onCerrar} className="p-1 text-[#991B1B]">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (!datos) return null;

  if (datos.total === 0) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[12.5px] font-semibold text-[#166534]">
        <span className="flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          Todo lo que la base comprueba está al día.
        </span>
        <button type="button" onClick={onCerrar} className="p-1 text-[#166534]">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const g = datos.porGravedad;

  return (
    <div className="overflow-hidden rounded-[14px] border border-[#DCE8FA] bg-white shadow-[0_4px_16px_rgba(14,36,94,0.06)]">
      <div className="flex items-center justify-between gap-3 border-b border-[#EEF3FB] bg-[#F8FAFF] px-4 py-2.5">
        <div>
          <p className="text-[13px] font-bold text-[#0E245E]">
            Datos pendientes por revisar ({datos.total})
          </p>
          <p className="text-[11.5px] text-[#64748B]">
            {[
              g.alta ? `${g.alta} por corregir` : null,
              g.media ? `${g.media} por revisar` : null,
              g.baja ? `${g.baja} por completar` : null,
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            — haz clic en cualquier persona para ir directo a completarlo
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReintentar}
            title="Volver a calcular"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#0E245E]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onCerrar}
            title="Cerrar panel"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#0E245E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="max-h-[48vh] overflow-y-auto p-3">
        <div className="flex flex-col gap-1.5">
          {datos.hallazgos.map((h) => {
            const c = COLOR[h.gravedad];
            const ab = desplegado === h.id;
            return (
              <div
                key={h.id}
                style={{ borderColor: c.borde, backgroundColor: c.fondo }}
                className="rounded-[10px] border"
              >
                <button
                  type="button"
                  onClick={() => setDesplegado(ab ? null : h.id)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left"
                >
                  <span
                    style={{ color: c.texto, borderColor: c.borde }}
                    className="shrink-0 rounded border bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                  >
                    {c.etiqueta}
                  </span>
                  <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-[#0E245E]">
                    {h.titulo}
                  </span>
                  <span style={{ color: c.texto }} className="shrink-0 text-[12.5px] font-bold tabular-nums">
                    {h.detalles.length}
                  </span>
                  {ab ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                  )}
                </button>

                {ab && (
                  <div className="border-t px-3 py-2" style={{ borderColor: c.borde }}>
                    <p className="mb-2 text-[11.5px] leading-relaxed" style={{ color: c.texto }}>
                      {h.queHacer}
                    </p>
                    <ul className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                      {h.detalles.map((d, i) => (
                        <li key={i}>
                          <button
                            type="button"
                            onClick={() => {
                              onIr(h.tabla, d.buscar, d.vista ?? h.vista);
                              onCerrar();
                            }}
                            className="w-full rounded px-2 py-1 text-left text-[12px] text-[#334155] transition hover:bg-white hover:text-[#0E245E]"
                          >
                            {d.texto}
                            <span className="ml-1.5 text-[10.5px] font-semibold text-[#1D58D8]">
                              → ir al dato
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
