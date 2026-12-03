"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Upload, RefreshCw, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react";

export function TalentoHumanoShell({
  esAdmin,
  descripcionArchivo,
}: {
  esAdmin: boolean;
  descripcionArchivo: string | null;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [version, setVersion] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function subir(archivo: File) {
    setSubiendo(true);
    setMensaje(null);
    try {
      const fd = new FormData();
      fd.append("archivo", archivo);
      const r = await fetch("/api/talento-humano/archivo", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `No se pudo subir (HTTP ${r.status}).`);
      setMensaje({ tipo: "ok", texto: `Sincronizado con WorkCenter y tablero: «${j.nombre}».` });
      setVersion((v) => v + 1);
    } catch (e) {
      setMensaje({ tipo: "error", texto: e instanceof Error ? e.message : "Falló la subida." });
    } finally {
      setSubiendo(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE5F2] bg-white px-5 py-3">
        <div className="min-w-0">
          <h1 className="text-[15px] font-semibold text-[#0E245E]">Talento Humano</h1>
          <p className="truncate text-[12px] text-[#5B6B8C]">
            {descripcionArchivo ?? "Conectado con la base de Talento Humano en WorkCenter"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mensaje ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                mensaje.tipo === "ok"
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
              }`}
            >
              {mensaje.tipo === "ok" ? (
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
              )}
              {mensaje.texto}
            </span>
          ) : null}

          <Link
            href="/workcenter/talento-humano"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#DCE8FA] bg-[#F8FAFF] px-3 py-1.5 text-[12px] font-semibold text-[#0E245E] transition hover:border-[#1D58D8] hover:text-[#1D58D8]"
          >
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
            Editar en WorkCenter
          </Link>

          {esAdmin ? (
            <>
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xlsm,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void subir(f);
                }}
              />
              <button
                type="button"
                disabled={subiendo}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1D58D8] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#1748B4] disabled:opacity-60"
              >
                {subiendo ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                ) : (
                  <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                )}
                {subiendo ? "Sincronizando…" : "Subir Excel"}
              </button>
            </>
          ) : null}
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
