import { createServiceClient } from "@/lib/supabase/server";
import { BUCKET_TH, RUTA_EXTRA_TH, RUTA_TH } from "@/lib/talentoHumano";
import {
  construirLibroXlsxTH,
  type DatosTHImportados,
  extraerDatosTHDeHojas,
  type ExtraTH,
  extraVacioTH,
  leerLibroXlsxBuffer,
  soloDigitosTH,
} from "@/lib/talentoHumanoExcel";

type AdminClient = ReturnType<typeof createServiceClient>;

function norm(s: unknown): string {
  return String(s ?? "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function asegurarBucketTH(admin: AdminClient) {
  await admin.storage.createBucket(BUCKET_TH, { public: false }).catch(() => null);
}

/** Lee Clima, Desempeño y metadatos de Cursos/Plan desde el bucket privado.
 *  Si aún no existe el JSON auxiliar pero sí existe el Excel vigente en Storage,
 *  extrae automáticamente esos bloques reales del Excel sin inventar nada. */
export async function leerExtraTH(admin: AdminClient): Promise<ExtraTH> {
  const { data, error } = await admin.storage.from(BUCKET_TH).download(RUTA_EXTRA_TH);
  if (!error && data) {
    try {
      const parsed = JSON.parse(await data.text()) as Partial<ExtraTH>;
      return {
        updatedAt: parsed.updatedAt,
        updatedBy: parsed.updatedBy ?? null,
        cursosMeta: parsed.cursosMeta ?? {},
        empleadosMeta: parsed.empleadosMeta ?? {},
        climaPeriodos: Array.isArray(parsed.climaPeriodos) ? parsed.climaPeriodos : [],
        desempeno: parsed.desempeno ?? null,
      };
    } catch {
      return extraVacioTH();
    }
  }

  // Primera lectura: recuperar Clima/Desempeño/Cursos especiales del Excel privado si existe
  const { data: xlsxData, error: xlsxErr } = await admin.storage.from(BUCKET_TH).download(RUTA_TH);
  if (!xlsxErr && xlsxData) {
    try {
      const hojas = await leerLibroXlsxBuffer(await xlsxData.arrayBuffer());
      const extraidos = extraerDatosTHDeHojas(hojas);
      const inicial: ExtraTH = {
        updatedAt: new Date().toISOString(),
        cursosMeta: extraidos.cursosMeta,
        empleadosMeta: extraidos.empleadosMeta,
        climaPeriodos: extraidos.climaPeriodos,
        desempeno: extraidos.desempeno,
      };
      await guardarExtraTH(admin, inicial, null);
      return inicial;
    } catch {
      return extraVacioTH();
    }
  }

  return extraVacioTH();
}

export async function guardarExtraTH(
  admin: AdminClient,
  extra: ExtraTH,
  userId: string | null,
): Promise<void> {
  await asegurarBucketTH(admin);
  const payload: ExtraTH = {
    ...extra,
    updatedAt: new Date().toISOString(),
    updatedBy: userId,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload, null, 2));
  await admin.storage.from(BUCKET_TH).upload(RUTA_EXTRA_TH, bytes, {
    contentType: "application/json",
    upsert: true,
  });
}

export async function generarXlsxVivoDesdeBD(
  admin: AdminClient,
): Promise<{ bytes: Uint8Array; totalEmpleados: number }> {
  const [areasRes, empRes, retRes, ausRes, incRes, accRes, curRes, capRes, extra] =
    await Promise.all([
      admin.from("th_areas").select("id, nombre").order("nombre"),
      admin.from("th_empleados").select("*").order("area_id").order("id"),
      admin.from("th_retiros").select("*").order("fecha_retiro", { ascending: true }),
      admin.from("th_ausentismos").select("*").order("fecha_inicio", { ascending: true }),
      admin.from("th_incapacidades").select("*").order("fecha_inicio", { ascending: true }),
      admin.from("th_accidentes").select("*").order("anio").order("mes"),
      admin.from("th_cursos").select("*").order("tipo_contrato").order("nombre_completo"),
      admin.from("th_capacitaciones").select("*").order("id", { ascending: true }),
      leerExtraTH(admin),
    ]);

  const empleados = empRes.data ?? [];
  const bytes = construirLibroXlsxTH({
    areas: (areasRes.data ?? []) as { id: number; nombre: string }[],
    empleados,
    retiros: retRes.data ?? [],
    ausentismos: ausRes.data ?? [],
    incapacidades: incRes.data ?? [],
    accidentes: accRes.data ?? [],
    cursos: curRes.data ?? [],
    capacitaciones: capRes.data ?? [],
    extra,
  });

  return { bytes, totalEmpleados: empleados.length };
}

export async function tocarRastroArchivoTH(
  admin: AdminClient,
  userId: string,
  nombre = "WorkCenter · Base en vivo",
  bytesLen = 0,
) {
  await admin
    .from("talento_humano_archivo")
    .upsert({
      id: true,
      ruta: RUTA_TH,
      nombre_original: nombre,
      bytes: bytesLen,
      subido_por: userId,
      subido_at: new Date().toISOString(),
    })
    .then(() => null, () => null);
}

/** Sincroniza una importación completa (desde archivo .xlsx o base pegada) hacia las 8 tablas + ExtraTH. */
export async function sincronizarDatosTHEnBD(
  admin: AdminClient,
  datos: DatosTHImportados,
  userId: string,
  reemplazarTodo: boolean,
): Promise<{
  empleados: number;
  retiros: number;
  ausentismos: number;
  incapacidades: number;
  accidentes: number;
  cursos: number;
  capacitaciones: number;
  climaPeriodos: number;
  desempenoAreas: number;
}> {
  if (reemplazarTodo) {
    await Promise.all([
      admin.from("th_retiros").delete().gte("id", 0),
      admin.from("th_ausentismos").delete().gte("id", 0),
      admin.from("th_incapacidades").delete().gte("id", 0),
      admin.from("th_accidentes").delete().gte("id", 0),
      admin.from("th_cursos").delete().gte("id", 0),
      admin.from("th_capacitaciones").delete().gte("id", 0),
    ]);
    await admin.from("th_empleados").delete().gte("id", 0);
  }

  // 1) Áreas
  const { data: areasExist } = await admin.from("th_areas").select("id, nombre");
  const areaMap = new Map<string, number>();
  (areasExist ?? []).forEach((a) => areaMap.set(norm(a.nombre), Number(a.id)));

  for (const nomArea of datos.areas) {
    const k = norm(nomArea);
    if (!k || areaMap.has(k)) continue;
    const { data: creada } = await admin
      .from("th_areas")
      .insert({ nombre: nomArea.trim(), activa: true })
      .select("id, nombre")
      .maybeSingle();
    if (creada) areaMap.set(k, Number(creada.id));
  }

  // 2) Empleados
  const ahora = new Date().toISOString();
  const docsActivosImportados = new Set<string>();
  if (datos.empleados.length > 0) {
    const loteEmp = datos.empleados.map((e) => {
      const { area_nombre, ...resto } = e;
      const areaId = area_nombre ? areaMap.get(norm(area_nombre)) ?? null : null;
      const doc = soloDigitosTH(resto.num_documento) || String(resto.num_documento ?? "").trim();
      docsActivosImportados.add(doc);
      return {
        ...resto,
        num_documento: doc,
        area_id: areaId,
        activo: resto.activo !== false,
        actualizado_at: ahora,
        actualizado_por: userId,
      };
    });

    for (let i = 0; i < loteEmp.length; i += 80) {
      const slice = loteEmp.slice(i, i + 80);
      const { error } = await admin
        .from("th_empleados")
        .upsert(slice, { onConflict: "num_documento" });
      if (error) throw new Error(`Error guardando Personal: ${error.message}`);
    }
  }

  const { data: empTodos } = await admin.from("th_empleados").select("id, num_documento");
  const empIdPorDoc = new Map<string, number>();
  (empTodos ?? []).forEach((e) => empIdPorDoc.set(soloDigitosTH(e.num_documento), Number(e.id)));

  // 3) Retiros
  if (datos.retiros.length > 0) {
    const existentes = reemplazarTodo
      ? new Set<string>()
      : new Set(
          ((await admin.from("th_retiros").select("num_documento, fecha_retiro")).data ?? []).map(
            (r) => `${soloDigitosTH(r.num_documento)}|${String(r.fecha_retiro).slice(0, 10)}`,
          ),
        );

    const nuevosRet = datos.retiros
      .filter((r) => {
        const k = `${soloDigitosTH(r.num_documento)}|${String(r.fecha_retiro ?? "").slice(0, 10)}`;
        if (existentes.has(k)) return false;
        existentes.add(k);
        return true;
      })
      .map((r) => {
        const doc = soloDigitosTH(r.num_documento);
        return {
          ...r,
          num_documento: doc,
          empleado_id: empIdPorDoc.get(doc) ?? null,
          actualizado_por: userId,
        };
      });

    for (let i = 0; i < nuevosRet.length; i += 100) {
      const { error } = await admin.from("th_retiros").insert(nuevosRet.slice(i, i + 100));
      if (error) throw new Error(`Error guardando Retiros: ${error.message}`);
    }

    // Si alguien está en retiros y no vino como activo en Personal, apagarlo
    const docsRetirados = datos.retiros
      .map((r) => soloDigitosTH(r.num_documento))
      .filter((d) => d && !docsActivosImportados.has(d));
    if (docsRetirados.length > 0) {
      await admin.from("th_empleados").update({ activo: false }).in("num_documento", docsRetirados);
    }
  }

  // 4) Ausentismos
  if (datos.ausentismos.length > 0) {
    const existentes = reemplazarTodo
      ? new Set<string>()
      : new Set(
          (
            (await admin.from("th_ausentismos").select("num_documento, fecha_inicio, motivo")).data ?? []
          ).map(
            (a) =>
              `${soloDigitosTH(a.num_documento)}|${String(a.fecha_inicio).slice(0, 10)}|${norm(a.motivo)}`,
          ),
        );

    const nuevosAus = datos.ausentismos
      .filter((a) => {
        const k = `${soloDigitosTH(a.num_documento)}|${String(a.fecha_inicio ?? "").slice(0, 10)}|${norm(a.motivo)}`;
        if (existentes.has(k)) return false;
        existentes.add(k);
        return true;
      })
      .map((a) => {
        const doc = soloDigitosTH(a.num_documento);
        return {
          ...a,
          num_documento: doc,
          empleado_id: empIdPorDoc.get(doc) ?? null,
          actualizado_por: userId,
        };
      });

    for (let i = 0; i < nuevosAus.length; i += 100) {
      const { error } = await admin.from("th_ausentismos").insert(nuevosAus.slice(i, i + 100));
      if (error) throw new Error(`Error guardando Ausentismos: ${error.message}`);
    }
  }

  // 5) Incapacidades (cobro)
  if (datos.incapacidades.length > 0) {
    const mapaExist = new Map<string, number>();
    if (!reemplazarTodo) {
      const { data: ex } = await admin
        .from("th_incapacidades")
        .select("id, num_documento, radicado, fecha_inicio");
      (ex ?? []).forEach((r) => {
        const k = `${soloDigitosTH(r.num_documento)}|${norm(r.radicado)}|${String(r.fecha_inicio ?? "").slice(0, 10)}`;
        mapaExist.set(k, Number(r.id));
      });
    }

    const paraInsertar: Record<string, unknown>[] = [];
    for (const inc of datos.incapacidades) {
      const doc = soloDigitosTH(inc.num_documento);
      const k = `${doc}|${norm(inc.radicado)}|${String(inc.fecha_inicio ?? "").slice(0, 10)}`;
      const payload = {
        ...inc,
        num_documento: doc,
        empleado_id: empIdPorDoc.get(doc) ?? null,
        actualizado_por: userId,
      };
      const idEx = mapaExist.get(k);
      if (idEx) {
        await admin.from("th_incapacidades").update(payload).eq("id", idEx);
      } else {
        mapaExist.set(k, -1);
        paraInsertar.push(payload);
      }
    }

    for (let i = 0; i < paraInsertar.length; i += 100) {
      const { error } = await admin.from("th_incapacidades").insert(paraInsertar.slice(i, i + 100));
      if (error) throw new Error(`Error guardando Incapacidades: ${error.message}`);
    }
  }

  // 6) Accidentes
  if (datos.accidentes.length > 0) {
    const loteAcc = datos.accidentes.map((a) => ({
      ...a,
      actualizado_por: userId,
    }));
    const { error } = await admin
      .from("th_accidentes")
      .upsert(loteAcc, { onConflict: "anio,mes" });
    if (error) throw new Error(`Error guardando Accidentes: ${error.message}`);
  }

  // 7) Cursos y póliza
  if (datos.cursos.length > 0) {
    const loteCur = datos.cursos.map((c) => {
      const doc = soloDigitosTH(c.num_documento);
      return {
        ...c,
        num_documento: doc,
        empleado_id: empIdPorDoc.get(doc) ?? null,
        actualizado_por: userId,
      };
    });
    for (let i = 0; i < loteCur.length; i += 100) {
      const { error } = await admin
        .from("th_cursos")
        .upsert(loteCur.slice(i, i + 100), { onConflict: "num_documento" });
      if (error) throw new Error(`Error guardando Cursos: ${error.message}`);
    }
  }

  // 8) Capacitaciones
  if (datos.capacitaciones.length > 0) {
    const mapaCap = new Map<string, number>();
    if (!reemplazarTodo) {
      const { data: exCap } = await admin
        .from("th_capacitaciones")
        .select("id, nombre, fecha_programada");
      (exCap ?? []).forEach((c) => {
        mapaCap.set(`${norm(c.nombre)}|${String(c.fecha_programada ?? "").slice(0, 10)}`, Number(c.id));
      });
    }

    const nuevasCap: Record<string, unknown>[] = [];
    for (const c of datos.capacitaciones) {
      const k = `${norm(c.nombre)}|${String(c.fecha_programada ?? "").slice(0, 10)}`;
      const payload = { ...c, actualizado_por: userId };
      const idEx = mapaCap.get(k);
      if (idEx) {
        await admin.from("th_capacitaciones").update(payload).eq("id", idEx);
      } else {
        mapaCap.set(k, -1);
        nuevasCap.push(payload);
      }
    }

    for (let i = 0; i < nuevasCap.length; i += 100) {
      const { error } = await admin.from("th_capacitaciones").insert(nuevasCap.slice(i, i + 100));
      if (error) throw new Error(`Error guardando Capacitaciones: ${error.message}`);
    }
  }

  // 9) ExtraTH (Clima, Desempeño, Cursos especiales, Nota plan)
  const actualExtra = reemplazarTodo ? extraVacioTH() : await leerExtraTH(admin);
  const nuevoExtra: ExtraTH = {
    cursosMeta: { ...actualExtra.cursosMeta, ...datos.cursosMeta },
    empleadosMeta: { ...actualExtra.empleadosMeta, ...datos.empleadosMeta },
    climaPeriodos:
      datos.climaPeriodos.length > 0 ? datos.climaPeriodos : actualExtra.climaPeriodos,
    desempeno: datos.desempeno ?? actualExtra.desempeno,
  };
  await guardarExtraTH(admin, nuevoExtra, userId);

  // 10) Actualizar también el libro .xlsx de respaldo en Storage
  const { bytes } = await generarXlsxVivoDesdeBD(admin);
  await asegurarBucketTH(admin);
  await admin.storage.from(BUCKET_TH).upload(RUTA_TH, bytes, {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    upsert: true,
  });
  await tocarRastroArchivoTH(admin, userId, "WorkCenter · Base sincronizada", bytes.byteLength);

  return {
    empleados: datos.empleados.length,
    retiros: datos.retiros.length,
    ausentismos: datos.ausentismos.length,
    incapacidades: datos.incapacidades.length,
    accidentes: datos.accidentes.length,
    cursos: datos.cursos.length,
    capacitaciones: datos.capacitaciones.length,
    climaPeriodos: nuevoExtra.climaPeriodos.length,
    desempenoAreas: nuevoExtra.desempeno?.areas.length ?? 0,
  };
}
