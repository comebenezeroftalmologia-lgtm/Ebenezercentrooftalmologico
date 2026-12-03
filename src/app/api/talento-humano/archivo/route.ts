import { NextResponse } from "next/server";
import { getCurrentAppUser, getMisModulos } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { BUCKET_TH, MAX_BYTES, RUTA_TH, TIPOS_EXCEL } from "@/lib/talentoHumano";
import {
  extraerDatosTHDeHojas,
  leerLibroXlsxBuffer,
  parsearTextoBaseTH,
} from "@/lib/talentoHumanoExcel";
import {
  generarXlsxVivoDesdeBD,
  sincronizarDatosTHEnBD,
} from "@/lib/talentoHumanoExtraServer";

export const dynamic = "force-dynamic";

async function conPermiso() {
  const me = await getCurrentAppUser();
  if (!me || !me.activo) return null;
  if (me.isAdmin) return me;
  const modulos = await getMisModulos(me.id, false);
  return modulos.has("talento_humano") ? me : null;
}

export async function GET(req: Request) {
  const me = await conPermiso();
  if (!me) return new NextResponse(null, { status: 401 });

  const admin = createServiceClient();
  const descargar = new URL(req.url).searchParams.get("descargar") === "1";

  // 1) Si hay datos en la base de WorkCenter, armar el Excel en vivo desde allí
  const { bytes, totalEmpleados } = await generarXlsxVivoDesdeBD(admin);
  if (totalEmpleados > 0) {
    const fechaHoy = new Date().toISOString().slice(0, 10);
    const headers: Record<string, string> = {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Cache-Control": "no-store, max-age=0",
    };
    if (descargar) {
      headers["Content-Disposition"] =
        `attachment; filename="Talento_Humano_Ebenezer_${fechaHoy}.xlsx"`;
    }
    const ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    return new NextResponse(ab, { headers });
  }

  // 2) Respaldo: si las tablas aún están vacías, servir el archivo de Storage
  const { data, error } = await admin.storage.from(BUCKET_TH).download(RUTA_TH);
  if (error || !data) {
    return NextResponse.json({ error: "sin-archivo" }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type":
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Cache-Control": "no-store, max-age=0",
  };
  if (descargar) {
    headers["Content-Disposition"] = 'attachment; filename="Talento_Humano_Ebenezer.xlsx"';
  }
  return new NextResponse(await data.arrayBuffer(), { headers });
}

export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me || !me.activo) return NextResponse.json({ error: "sin-sesion" }, { status: 401 });
  if (!me.isAdmin) return NextResponse.json({ error: "solo-administradores" }, { status: 403 });

  const form = await req.formData();
  const crudo = form.get("archivo");
  const esArchivo =
    typeof crudo === "object" &&
    crudo !== null &&
    typeof (crudo as Blob).arrayBuffer === "function" &&
    typeof (crudo as Blob).size === "number";
  if (!esArchivo) {
    return NextResponse.json({ error: "falta el archivo" }, { status: 400 });
  }
  const archivo = crudo as Blob & { name?: string };
  if (archivo.size === 0) {
    return NextResponse.json({ error: "El archivo está vacío." }, { status: 400 });
  }
  if (archivo.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `El archivo pesa más de ${Math.round(MAX_BYTES / 1024 / 1024)} MB.` },
      { status: 400 },
    );
  }
  const nombre = archivo.name || "talento-humano.xlsx";
  const esExcel = TIPOS_EXCEL.includes(archivo.type) || /\.xlsx?$|\.xlsm$|\.csv$/i.test(nombre);
  if (!esExcel) {
    return NextResponse.json(
      { error: "Debe ser un archivo .xlsx, .xlsm, .xls o .csv." },
      { status: 400 },
    );
  }

  const admin = createServiceClient();
  const bytes = await archivo.arrayBuffer();

  const { error: errSubida } = await admin.storage
    .from(BUCKET_TH)
    .upload(RUTA_TH, bytes, {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      upsert: true,
    });
  if (errSubida) {
    return NextResponse.json(
      { error: `No se pudo guardar: ${errSubida.message}` },
      { status: 500 },
    );
  }

  // Sincronizar también las tablas de WorkCenter para que ambas vistas muestren exactamente lo mismo
  try {
    const hojas = /\.csv$/i.test(nombre)
      ? parsearTextoBaseTH(new TextDecoder("utf-8").decode(bytes))
      : await leerLibroXlsxBuffer(bytes);
    const datos = extraerDatosTHDeHojas(hojas);
    if (datos.empleados.length > 0) {
      await sincronizarDatosTHEnBD(admin, datos, me.id, true);
    }
  } catch {
    // Si es un .xls antiguo binario que solo SheetJS en navegador lee, se conserva el archivo arriba
  }

  await admin.from("talento_humano_archivo").upsert({
    id: true,
    ruta: RUTA_TH,
    nombre_original: nombre,
    bytes: archivo.size,
    subido_por: me.id,
    subido_at: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, nombre, bytes: archivo.size });
}
