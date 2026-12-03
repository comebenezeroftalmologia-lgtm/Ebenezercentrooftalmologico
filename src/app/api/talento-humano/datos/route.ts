import { NextResponse } from "next/server";
import { getCurrentAppUser, getMisModulos } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { tablaPorSlug, type Campo } from "@/lib/talentoHumanoTablas";
import {
  limpiarDineroTH,
  limpiarFechaTH,
  mesNombreANumero,
  type ModoCursoEspecial,
  soloDigitosTH,
} from "@/lib/talentoHumanoExcel";
import {
  guardarExtraTH,
  leerExtraTH,
  tocarRastroArchivoTH,
} from "@/lib/talentoHumanoExtraServer";

export const dynamic = "force-dynamic";

async function conPermiso() {
  const me = await getCurrentAppUser();
  if (!me || !me.activo) return null;
  if (me.isAdmin) return me;
  const modulos = await getMisModulos(me.id, false);
  return modulos.has("talento_humano") ? me : null;
}

function valor(campo: Campo, bruto: unknown): unknown {
  if (bruto === undefined || bruto === null || bruto === "") return null;
  switch (campo.tipo) {
    case "numero":
    case "area": {
      const n = Number(String(bruto).replace(/[^\d-]/g, ""));
      return Number.isFinite(n) && String(bruto).trim() !== "" ? n : null;
    }
    case "dinero": {
      return limpiarDineroTH(bruto).valor;
    }
    case "mes": {
      return mesNombreANumero(bruto);
    }
    case "fecha":
    case "cursoFecha": {
      return limpiarFechaTH(bruto);
    }
    case "siNo": {
      if (bruto === true || bruto === "true" || bruto === "si" || bruto === "Si" || bruto === "Sí") {
        return true;
      }
      if (bruto === false || bruto === "false" || bruto === "no" || bruto === "No") {
        return false;
      }
      return null;
    }
    default:
      return String(bruto).trim() || null;
  }
}

function limpiar(slug: string, cuerpo: Record<string, unknown>) {
  const t = tablaPorSlug(slug);
  if (!t) return null;
  const fila: Record<string, unknown> = {};
  for (const c of t.campos) {
    if (c.col in cuerpo) fila[c.col] = valor(c, cuerpo[c.col]);
  }
  // Proteger columnas NOT NULL con valor por defecto en PostgreSQL
  if (slug === "empleados" && (fila.activo === null || fila.activo === undefined)) {
    fila.activo = true;
  }
  if (slug === "areas" && (fila.activa === null || fila.activa === undefined)) {
    fila.activa = true;
  }
  if (slug === "accidentes") {
    if (fila.hubo_accidente === null || fila.hubo_accidente === undefined) fila.hubo_accidente = false;
    if (fila.num_accidentes === null || fila.num_accidentes === undefined) fila.num_accidentes = 0;
    if (fila.dias_incapacidad === null || fila.dias_incapacidad === undefined) fila.dias_incapacidad = 0;
  }
  return { tabla: t, fila };
}

function faltantes(slug: string, fila: Record<string, unknown>): string[] {
  const t = tablaPorSlug(slug);
  if (!t) return [];
  return t.campos
    .filter((c) => c.obligatorio && (fila[c.col] === null || fila[c.col] === undefined))
    .map((c) => c.etiqueta);
}

function modoValido(v: unknown): ModoCursoEspecial | undefined {
  return v === "NO_APLICA" || v === "NO_VENCE" ? v : undefined;
}

async function actualizarMetadatosFila(
  admin: ReturnType<typeof createServiceClient>,
  slug: string,
  cuerpo: Record<string, unknown>,
  filaGuardada: Record<string, unknown>,
  userId: string,
) {
  const doc = soloDigitosTH(filaGuardada.num_documento ?? cuerpo.num_documento);
  if (!doc) return;

  if (slug === "empleados") {
    const planTextoDirecto = limpiarDineroTH(cuerpo.valor_plan).textoExtra;
    const tieneNota = "nota_plan" in cuerpo || Boolean(planTextoDirecto);
    if (!tieneNota) return;
    const extra = await leerExtraTH(admin);
    const nota = String(cuerpo.nota_plan ?? planTextoDirecto ?? "").trim();
    if (nota) extra.empleadosMeta[doc] = { notaPlan: nota };
    else delete extra.empleadosMeta[doc];
    await guardarExtraTH(admin, extra, userId);
  }

  if (slug === "cursos" && ("bls_modo" in cuerpo || "violencia_modo" in cuerpo || "poliza_modo" in cuerpo)) {
    const extra = await leerExtraTH(admin);
    const actual = extra.cursosMeta[doc] ?? {};
    const siguiente = {
      bls: "bls_modo" in cuerpo ? modoValido(cuerpo.bls_modo) : actual.bls,
      violencia: "violencia_modo" in cuerpo ? modoValido(cuerpo.violencia_modo) : actual.violencia,
      poliza: "poliza_modo" in cuerpo ? modoValido(cuerpo.poliza_modo) : actual.poliza,
    };
    if (siguiente.bls || siguiente.violencia || siguiente.poliza) {
      extra.cursosMeta[doc] = siguiente;
    } else {
      delete extra.cursosMeta[doc];
    }
    await guardarExtraTH(admin, extra, userId);
  }
}

export async function GET(req: Request) {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });

  const slug = new URL(req.url).searchParams.get("tabla") ?? "";
  const t = tablaPorSlug(slug);
  if (!t) return NextResponse.json({ ok: false, error: "tabla-desconocida" }, { status: 400 });

  const admin = createServiceClient();
  const [{ data, error }, { data: areas }, { data: resumenEmp }, extra] = await Promise.all([
    admin
      .from(t.tabla)
      .select("*")
      .order(t.orden.col, { ascending: t.orden.asc, nullsFirst: false })
      .limit(3000),
    admin.from("th_areas").select("id, nombre").order("nombre"),
    admin
      .from("th_empleados")
      .select("id, nombre_completo, num_documento, cargo, sede, tipo_contrato, eps, area_id, salario, auxilio_vivienda, fecha_nacimiento, activo")
      .order("nombre_completo"),
    slug === "empleados" || slug === "cursos" ? leerExtraTH(admin) : Promise.resolve(null),
  ]);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  let filas = (data ?? []) as Record<string, unknown>[];
  if (slug === "empleados" && extra) {
    filas = filas.map((f) => {
      const doc = soloDigitosTH(f.num_documento);
      return {
        ...f,
        nota_plan: extra.empleadosMeta[doc]?.notaPlan ?? "",
      };
    });
  } else if (slug === "cursos" && extra) {
    filas = filas.map((f) => {
      const doc = soloDigitosTH(f.num_documento);
      const m = extra.cursosMeta[doc];
      return {
        ...f,
        bls_modo: m?.bls ?? "",
        violencia_modo: m?.violencia ?? "",
        poliza_modo: m?.poliza ?? "",
      };
    });
  }

  return NextResponse.json({
    ok: true,
    filas,
    areas: areas ?? [],
    empleadosCatalogo: resumenEmp ?? [],
  });
}

export async function POST(req: Request) {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });

  const cuerpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const slug = String(cuerpo.tabla ?? "");
  const limpio = limpiar(slug, cuerpo);
  if (!limpio) return NextResponse.json({ ok: false, error: "tabla-desconocida" }, { status: 400 });

  const faltan = faltantes(slug, limpio.fila);
  if (faltan.length) {
    return NextResponse.json(
      { ok: false, error: `Falta por llenar: ${faltan.join(", ")}.` },
      { status: 400 },
    );
  }

  const admin = createServiceClient();
  const fila: Record<string, unknown> = { ...limpio.fila, actualizado_por: me.id };

  // Enlazar automáticamente empleado_id cuando la tabla depende de la cédula
  const doc = typeof fila.num_documento === "string" ? soloDigitosTH(fila.num_documento) : "";
  if (doc && ["retiros", "ausentismos", "incapacidades", "cursos"].includes(slug)) {
    const { data: emp } = await admin
      .from("th_empleados")
      .select("id")
      .eq("num_documento", doc)
      .maybeSingle();
    if (emp?.id) fila.empleado_id = emp.id;
  }

  const { data, error } = await admin.from(limpio.tabla.tabla).insert(fila).select().single();

  if (error) {
    const dup = /duplicate key|unique constraint/i.test(error.message);
    return NextResponse.json(
      {
        ok: false,
        error: dup
          ? slug === "accidentes"
            ? "Ese año y mes ya está registrado en Accidentes."
            : "Ya existe un registro con ese documento o nombre."
          : error.message,
      },
      { status: 400 },
    );
  }

  if (slug === "retiros" && doc) {
    await admin.from("th_empleados").update({ activo: false }).eq("num_documento", doc);
  }

  await actualizarMetadatosFila(admin, slug, cuerpo, data as Record<string, unknown>, me.id);
  await tocarRastroArchivoTH(admin, me.id);

  return NextResponse.json({ ok: true, fila: data });
}

export async function PATCH(req: Request) {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });

  const cuerpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const slug = String(cuerpo.tabla ?? "");
  const id = Number(cuerpo.id);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: "falta-id" }, { status: 400 });

  const t = tablaPorSlug(slug);
  if (!t) return NextResponse.json({ ok: false, error: "tabla-desconocida" }, { status: 400 });

  // Soportar tanto edición parcial de una sola celda como formulario completo
  const fila: Record<string, unknown> = {};
  for (const c of t.campos) {
    if (c.col in cuerpo) {
      const v = valor(c, cuerpo[c.col]);
      if (c.obligatorio && (v === null || v === undefined)) {
        return NextResponse.json(
          { ok: false, error: `El campo «${c.etiqueta}» no puede quedar vacío.` },
          { status: 400 },
        );
      }
      fila[c.col] = v;
    }
  }

  if (slug === "empleados" && fila.activo === null) fila.activo = true;
  if (slug === "areas" && fila.activa === null) fila.activa = true;
  if (slug === "accidentes") {
    if ("hubo_accidente" in fila && fila.hubo_accidente === null) fila.hubo_accidente = false;
    if ("num_accidentes" in fila && fila.num_accidentes === null) fila.num_accidentes = 0;
    if ("dias_incapacidad" in fila && fila.dias_incapacidad === null) fila.dias_incapacidad = 0;
  }

  const admin = createServiceClient();
  fila.actualizado_por = me.id;
  if (slug === "empleados") fila.actualizado_at = new Date().toISOString();

  const { data, error } = await admin
    .from(t.tabla)
    .update(fila)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await actualizarMetadatosFila(admin, slug, cuerpo, data as Record<string, unknown>, me.id);
  await tocarRastroArchivoTH(admin, me.id);

  const enriquecida: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  if (slug === "empleados" || slug === "cursos") {
    const extra = await leerExtraTH(admin);
    const doc = soloDigitosTH(enriquecida.num_documento);
    if (slug === "empleados") {
      enriquecida.nota_plan = extra.empleadosMeta[doc]?.notaPlan ?? "";
    } else {
      const m = extra.cursosMeta[doc];
      enriquecida.bls_modo = m?.bls ?? "";
      enriquecida.violencia_modo = m?.violencia ?? "";
      enriquecida.poliza_modo = m?.poliza ?? "";
    }
  }

  return NextResponse.json({ ok: true, fila: enriquecida });
}

export async function DELETE(req: Request) {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });
  if (!me.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Solo un administrador puede borrar registros." },
      { status: 403 },
    );
  }

  const url = new URL(req.url);
  const slug = url.searchParams.get("tabla") ?? "";
  const id = Number(url.searchParams.get("id"));
  const t = tablaPorSlug(slug);
  if (!t || !Number.isFinite(id)) {
    return NextResponse.json({ ok: false, error: "peticion-incompleta" }, { status: 400 });
  }

  const admin = createServiceClient();
  const { error } = await admin.from(t.tabla).delete().eq("id", id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await tocarRastroArchivoTH(admin, me.id);
  return NextResponse.json({ ok: true });
}
