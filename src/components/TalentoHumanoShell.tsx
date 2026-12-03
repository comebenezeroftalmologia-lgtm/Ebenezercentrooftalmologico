"use client";

import Link from "next/link";
import { useState } from "react";
import { RefreshCw, ExternalLink } from "lucide-react";

/* El tablero de Analytics lee directamente en vivo de la base de WorkCenter.
   Ya no pide ni ofrece subir archivos Excel aquí. */
export function TalentoHumanoShell({
  descripcionArchivo,
}: {
  esAdmin?: boolean;
  descripcionArchivo: string | null;
}) {
  const [version, setVersion] = useState(0);

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE5F2] bg-white px-5 py-2.5">
        <div className="min-w-0">
          <h1 className="text-[15px] font-semibold text-[#0E245E]">Talento Humano — Indicadores</h1>
          <p className="truncate text-[12px] text-[#5B6B8C]">
            {descripcionArchivo ?? "Conectado en vivo con la base de datos de WorkCenter"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            title="Refrescar gráficas con los últimos cambios"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#DCE8FA] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#47597A] transition hover:border-[#94A3B8] hover:text-[#0E245E]"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
            Refrescar
          </button>

          <Link
            href="/workcenter/talento-humano"
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1D58D8] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#1748B4]"
          >
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
            Ir a la base (WorkCenter)
          </Link>
        </div>
      </div>

      <iframe
        key={version}
        src="/api/talento-humano-app"
        title="Reporte de Talento Humano"
        className="w-full flex-1 border-0"
        sandbox="allow-scripts allow-same-origin allow-downloads allow-popups"
      />
    </div>
  );
}
