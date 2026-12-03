import { createServiceClient } from "@/lib/supabase/server";

/* ---------------------------------------------------------------------
   EL ARCHIVO Y LA BASE EN VIVO DE TALENTO HUMANO

   El tablero de Analytics (/talento-humano) se alimenta ahora en tiempo
   real desde las tablas de WorkCenter (/workcenter/talento-humano) y del
   almacenamiento privado de Supabase (para Clima y Desempeño).
   --------------------------------------------------------------------- */

export const BUCKET_TH = "talento-humano";
export const RUTA_TH = "base/talento-humano.xlsx";
export const RUTA_EXTRA_TH = "base/talento-humano-extra.json";

export const TIPOS_EXCEL = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel.sheet.macroEnabled.12",
  "application/vnd.ms-excel",
  "text/csv",
];

export const MAX_BYTES = 25 * 1024 * 1024;

export type ArchivoTH = {
  nombreOriginal: string;
  bytes: number;
  subidoAt: string;
  subidoPor: string | null;
  activosEnBase?: number;
};

export async function infoArchivoTH(): Promise<ArchivoTH | null> {
  const admin = createServiceClient();
  const [{ data }, { count }] = await Promise.all([
    admin
      .from("talento_humano_archivo")
      .select("nombre_original, bytes, subido_at, subido_por")
      .eq("id", true)
      .maybeSingle(),
    admin
      .from("th_empleados")
      .select("id", { count: "exact", head: true })
      .neq("activo", false),
  ]);

  const activos = count ?? 0;
  if (!data && activos === 0) return null;

  let subidoPor: string | null = null;
  if (data?.subido_por) {
    const { data: u } = await admin
      .from("app_users")
      .select("nombre_completo")
      .eq("id", data.subido_por)
      .maybeSingle();
    subidoPor = u?.nombre_completo ?? null;
  }

  return {
    nombreOriginal: activos > 0 ? "Conectado en vivo con WorkCenter" : data?.nombre_original ?? "Base TH",
    bytes: Number(data?.bytes) || 0,
    subidoAt: data?.subido_at ?? new Date().toISOString(),
    subidoPor,
    activosEnBase: activos,
  };
}

export function describirArchivo(a: ArchivoTH): string {
  const d = new Date(a.subidoAt);
  const fecha = d.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  if (a.activosEnBase && a.activosEnBase > 0) {
    return `Conectado en vivo con WorkCenter · ${a.activosEnBase} colaboradores activos · actualizado ${fecha}${
      a.subidoPor ? ` por ${a.subidoPor}` : ""
    }`;
  }
  const mb = a.bytes / (1024 * 1024);
  const tam =
    mb >= 1 ? `${mb.toFixed(1).replace(".", ",")} MB` : `${Math.round(a.bytes / 1024)} KB`;
  return `${a.nombreOriginal} · ${tam} · subido el ${fecha}${a.subidoPor ? ` por ${a.subidoPor}` : ""}`;
}
