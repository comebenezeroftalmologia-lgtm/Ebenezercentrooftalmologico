"use client";

import { useState } from "react";
import { AlertTriangle, Check, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import {
  type DatosTHImportados,
  extraerDatosTHDeHojas,
  leerLibroXlsxBuffer,
  parsearTextoBaseTH,
} from "@/lib/talentoHumanoExcel";

export function ModalImportarTH({
  esAdmin,
  onCerrar,
  onImportado,
}: {
  esAdmin: boolean;
  onCerrar: () => void;
  onImportado: (mensaje: string) => void;
}) {
  const [modo, setModo] = useState<"archivo" | "pegar">("archivo");
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [textoPegado, setTextoPegado] = useState("");
  const [datos, setDatos] = useState<DatosTHImportados | null>(null);
  const [reemplazarTodo, setReemplazarTodo] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  async function leerArchivo(file: File) {
    setError("");
    setLeyendo(true);
    try {
      setNombreArchivo(file.name);
      let hojas: Record<string, string[][]>;
      if (/\.csv$|\.txt$/i.test(file.name)) {
        hojas = parsearTextoBaseTH(await file.text());
      } else {
        hojas = await leerLibroXlsxBuffer(await file.arrayBuffer());
      }
      const extraidos = extraerDatosTHDeHojas(hojas);
      const total =
        extraidos.empleados.length +
        extraidos.retiros.length +
        extraidos.ausentismos.length +
        extraidos.incapacidades.length +
        extraidos.accidentes.length +
        extraidos.cursos.length +
        extraidos.capacitaciones.length +
        extraidos.climaPeriodos.length +
        (extraidos.desempeno ? 1 : 0);
      if (total === 0) {
        throw new Error(
          "No se detectaron hojas conocidas (Personal, Retiros, Ausentismo, Incapacidades, Clima, Accidentes, Cursos, Capacitaciones o Desempeño).",
        );
      }
      setDatos(extraidos);
    } catch (e) {
      setDatos(null);
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    } finally {
      setLeyendo(false);
    }
  }

  function procesarPegado() {
    setError("");
    if (!textoPegado.trim()) {
      setError("Pega primero las celdas o el contenido CSV de la base.");
      return;
    }
    try {
      const hojas = parsearTextoBaseTH(textoPegado);
      const extraidos = extraerDatosTHDeHojas(hojas);
      const total =
        extraidos.empleados.length +
        extraidos.retiros.length +
        extraidos.ausentismos.length +
        extraidos.incapacidades.length +
        extraidos.accidentes.length +
        extraidos.cursos.length +
        extraidos.capacitaciones.length +
        extraidos.climaPeriodos.length +
        (extraidos.desempeno ? 1 : 0);
      if (total === 0) {
        throw new Error("No se encontraron encabezados válidos de Talento Humano en el texto pegado.");
      }
      setNombreArchivo("Base pegada directamente");
      setDatos(extraidos);
    } catch (e) {
      setDatos(null);
      setError(e instanceof Error ? e.message : "Error al analizar el texto.");
    }
  }

  async function confirmarImportacion() {
    if (!datos) return;
    setGuardando(true);
    setError("");
    try {
      const r = await fetch("/api/talento-humano/importar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reemplazarTodo, datos }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      onImportado(
        reemplazarTodo
          ? `Base reemplazada y sincronizada (${datos.empleados.length} colaboradores activos).`
          : `Base sincronizada (${datos.empleados.length} colaboradores leídos, sin duplicar registros).`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar en la base de datos.");
    } finally {
      setGuardando(false);
    }
  }

  const tarjetasResumen = datos
    ? [
        { etiqueta: "Personal activo", valor: datos.empleados.length },
        { etiqueta: "Áreas / procesos", valor: datos.areas.length },
        { etiqueta: "Retiros", valor: datos.retiros.length },
        { etiqueta: "Ausentismos", valor: datos.ausentismos.length },
        { etiqueta: "Incapacidades (cobro)", valor: datos.incapacidades.length },
        { etiqueta: "Meses accidentes", valor: datos.accidentes.length },
        { etiqueta: "Cursos y póliza", valor: datos.cursos.length },
        { etiqueta: "Capacitaciones", valor: datos.capacitaciones.length },
        { etiqueta: "Periodos de Clima", valor: datos.climaPeriodos.length },
        { etiqueta: "Áreas Desempeño", valor: datos.desempeno?.areas.length ?? 0 },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[1px]">
      <div className="mt-8 w-full max-w-2xl rounded-[18px] border border-[#D5E3F7] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[18px] font-bold text-[#0E245E]">
              Importar o actualizar base de Talento Humano
            </h3>
            <p className="mt-1 text-[12.5px] text-[#64748B]">
              Sube el libro Excel (<code>.xlsx</code>) o pega las hojas. Actualiza WorkCenter y el tablero de Analytics al mismo tiempo.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setModo("archivo")}
            className={`rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              modo === "archivo"
                ? "bg-[#0E245E] text-white"
                : "border border-[#DCE8FA] bg-white text-[#47597A]"
            }`}
          >
            Subir archivo Excel (.xlsx / .csv)
          </button>
          <button
            type="button"
            onClick={() => setModo("pegar")}
            className={`rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              modo === "pegar"
                ? "bg-[#0E245E] text-white"
                : "border border-[#DCE8FA] bg-white text-[#47597A]"
            }`}
          >
            Pegar base en texto / CSV
          </button>
        </div>

        {modo === "archivo" ? (
          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-[#BFDBFE] bg-[#F8FBFF] px-6 py-8 text-center transition hover:border-[#1D58D8] hover:bg-[#EFF6FF]">
            <input
              type="file"
              accept=".xlsx,.xlsm,.csv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void leerArchivo(f);
              }}
            />
            {leyendo ? (
              <Loader2 className="h-8 w-8 animate-spin text-[#1D58D8]" />
            ) : (
              <FileSpreadsheet className="h-8 w-8 text-[#1D58D8]" />
            )}
            <span className="mt-2 text-[13.5px] font-bold text-[#0E245E]">
              {nombreArchivo || "Haz clic aquí para elegir tu archivo Excel (.xlsx)"}
            </span>
            <span className="mt-1 text-[12px] text-[#64748B]">
              Detecta automáticamente Personal, Retiros, Ausentismo, Incapacidades, Clima, Accidentes, Cursos, Capacitaciones y Desempeño
            </span>
          </label>
        ) : (
          <div className="mt-4 space-y-2">
            <textarea
              rows={6}
              value={textoPegado}
              onChange={(e) => setTextoPegado(e.target.value)}
              placeholder="Pega aquí las filas copiadas desde Excel o el contenido CSV completo..."
              className="w-full rounded-[12px] border border-[#DCE8FA] p-3 text-[12.5px] text-[#0E245E] outline-none focus:border-[#1D58D8]"
            />
            <button
              type="button"
              onClick={procesarPegado}
              className="rounded-lg border border-[#1D58D8] bg-[#EFF6FF] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#1D58D8] hover:bg-[#DBEAFE]"
            >
              Analizar texto pegado
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-medium text-[#B91C1C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {datos && (
          <div className="mt-4 rounded-[14px] border border-[#DCE8FA] bg-[#F8FAFF] p-4">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#47597A]">
              Vista previa detectada · {nombreArchivo}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {tarjetasResumen.map((t) => (
                <div
                  key={t.etiqueta}
                  className="rounded-lg border border-[#E2EBF8] bg-white px-2.5 py-2"
                >
                  <p className="text-[10.5px] font-semibold text-[#64748B]">{t.etiqueta}</p>
                  <p className="mt-0.5 text-[16px] font-bold text-[#0E245E]">{t.valor}</p>
                </div>
              ))}
            </div>

            {esAdmin && (
              <label className="mt-3.5 flex cursor-pointer items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E]">
                <input
                  type="checkbox"
                  checked={reemplazarTodo}
                  onChange={(e) => setReemplazarTodo(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#B45309]"
                />
                <span>
                  <strong>Reemplazar toda la base actual:</strong> limpia los registros anteriores y deja exactamente los de este archivo (recomendado cuando subes la base maestra limpia).
                </span>
              </label>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-[#DCE8FA] px-4 py-2 text-[12.5px] font-semibold text-[#47597A] hover:bg-[#F8FAFC]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!datos || guardando}
            onClick={() => void confirmarImportacion()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D58D8] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1747B0] disabled:opacity-50"
          >
            {guardando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : datos ? (
              <Check className="h-4 w-4" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {guardando ? "Guardando en base…" : "Guardar y sincronizar"}
          </button>
        </div>
      </div>
    </div>
  );
}
