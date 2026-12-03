import { NextResponse } from "next/server";
import { getCurrentAppUser, getMisModulos } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { leerExtraTH } from "@/lib/talentoHumanoExtraServer";

export const dynamic = "force-dynamic";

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

function norm(s: unknown): string {
  return String(s ?? "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function soloDigitos(s: unknown): string {
  return String(s ?? "").replace(/\D/g, "");
}

function dias(desde: unknown, hoy: Date): number | null {
  if (!desde) return null;
  const d = new Date(String(desde).slice(0, 10) + "T12:00:00");
  if (Number.isNaN(d.getTime())) return null;
  return Math.round((d.getTime() - hoy.getTime()) / 86_400_000);
}

export async function GET() {
  const me = await getCurrentAppUser();
  if (!me || !me.activo) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });
  if (!me.isAdmin) {
    const modulos = await getMisModulos(me.id, false);
    if (!modulos.has("talento_humano")) {
      return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });
    }
  }

  const hoy = new Date();
  const hoyIso = hoy.toISOString().slice(0, 10);
  const admin = createServiceClient();

  const [emp, ret, aus, inc, cur, cap, acc, extra] = await Promise.all([
    admin.from("th_empleados").select("nombre_completo, num_documento, fecha_ingreso, salario, area_id, activo"),
    admin.from("th_retiros").select("nombre_completo, num_documento, fecha_retiro"),
    admin.from("th_ausentismos").select("nombre_completo, num_documento, fecha_inicio, fecha_fin, numero_dias"),
    admin.from("th_incapacidades").select("nombre_completo, num_documento, estado, valor, fecha_pago"),
    admin.from("th_cursos").select("nombre_completo, num_documento, vence_bls, vence_violencia, vence_poliza"),
    admin.from("th_capacitaciones").select("nombre, fecha_programada, fecha_ejecutada, se_realizo"),
    admin.from("th_accidentes").select("anio, mes"),
    leerExtraTH(admin),
  ]);

  const roto = [emp, ret, aus, inc, cur, cap, acc].find((r) => r.error);
  if (roto?.error) {
    return NextResponse.json({ ok: false, error: roto.error.message }, { status: 500 });
  }

  const empleados = emp.data ?? [];
  const retiros = ret.data ?? [];
  const ausentismos = aus.data ?? [];
  const incapacidades = inc.data ?? [];
  const cursos = cur.data ?? [];
  const capacitaciones = cap.data ?? [];
  const accidentes = acc.data ?? [];

  const hallazgos: Hallazgo[] = [];
  const agregar = (h: Hallazgo) => {
    if (h.detalles.length) hallazgos.push(h);
  };

  agregar({
    id: "sin-fecha-ingreso",
    titulo: "Empleados activos sin fecha de ingreso",
    gravedad: "alta",
    tabla: "empleados",
    vista: "cargo",
    queHacer: "Sin esta fecha no se puede calcular antigüedad ni liquidación. Selecciónela en Cargo y Sede.",
    detalles: empleados
      .filter((e) => e.activo !== false && !e.fecha_ingreso)
      .map((e) => ({
        texto: `${e.nombre_completo} · ${e.num_documento}`,
        buscar: String(e.num_documento ?? ""),
      })),
  });

  agregar({
    id: "sin-salario",
    titulo: "Empleados activos sin salario",
    gravedad: "alta",
    tabla: "empleados",
    vista: "salario",
    queHacer: "La nómina mensual del tablero no los está contando. Diligéncielo en Salario y Banco.",
    detalles: empleados
      .filter((e) => e.activo !== false && (e.salario == null || Number(e.salario) <= 0))
      .map((e) => ({
        texto: `${e.nombre_completo} · ${e.num_documento}`,
        buscar: String(e.num_documento ?? ""),
      })),
  });

  agregar({
    id: "sin-area",
    titulo: "Empleados activos sin área asignada",
    gravedad: "media",
    tabla: "empleados",
    vista: "cargo",
    queHacer: "No aparecen en ningún corte por área del tablero.",
    detalles: empleados
      .filter((e) => e.activo !== false && e.area_id == null)
      .map((e) => ({
        texto: `${e.nombre_completo} · ${e.num_documento}`,
        buscar: String(e.num_documento ?? ""),
      })),
  });

  const docsPorNombre = new Map<string, Map<string, Set<string>>>();
  const anotar = (nombre: unknown, doc: unknown, donde: string) => {
    const n = norm(nombre);
    const d = soloDigitos(doc);
    if (!n || !d) return;
    if (!docsPorNombre.has(n)) docsPorNombre.set(n, new Map());
    const m = docsPorNombre.get(n)!;
    if (!m.has(d)) m.set(d, new Set());
    m.get(d)!.add(donde);
  };
  empleados.forEach((r) => anotar(r.nombre_completo, r.num_documento, "empleados"));
  retiros.forEach((r) => anotar(r.nombre_completo, r.num_documento, "retiros"));
  ausentismos.forEach((r) => anotar(r.nombre_completo, r.num_documento, "ausentismos"));
  incapacidades.forEach((r) => anotar(r.nombre_completo, r.num_documento, "incapacidades"));
  cursos.forEach((r) => anotar(r.nombre_completo, r.num_documento, "cursos"));

  const choques: Detalle[] = [];
  for (const [nombre, m] of docsPorNombre) {
    if (m.size < 2) continue;
    const partes = [...m.entries()].map(([d, dondes]) => `${d} (${[...dondes].join(", ")})`);
    const ds = [...m.keys()];
    const parecidas = ds.some((a) =>
      ds.some(
        (b) => a !== b && a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1,
      ),
    );
    choques.push({
      texto: `${nombre} aparece con ${m.size} documentos: ${partes.join(" · ")}${
        parecidas ? "  ←  se diferencian en un dígito" : ""
      }`,
      buscar: nombre.split(" ")[0],
    });
  }
  agregar({
    id: "cedulas-que-no-cuadran",
    titulo: "Un mismo nombre con dos documentos distintos",
    gravedad: "alta",
    tabla: "empleados",
    queHacer: "Una de las dos cédulas está mal digitada. Corrija la equivocada en la pestaña correspondiente.",
    detalles: choques,
  });

  const conocidos = new Set<string>();
  empleados.forEach((e) => conocidos.add(soloDigitos(e.num_documento)));
  retiros.forEach((r) => conocidos.add(soloDigitos(r.num_documento)));

  const huerfanos: Detalle[] = [];
  const revisarHuerfanos = (
    filas: { nombre_completo?: unknown; num_documento?: unknown }[],
    donde: string,
  ) => {
    for (const f of filas) {
      const d = soloDigitos(f.num_documento);
      if (!d || conocidos.has(d)) continue;
      huerfanos.push({ texto: `${donde}: ${f.nombre_completo} · ${d}`, buscar: d });
    }
  };
  revisarHuerfanos(ausentismos, "Ausentismo");
  revisarHuerfanos(incapacidades, "Incapacidad");
  revisarHuerfanos(cursos, "Curso");
  agregar({
    id: "sin-persona",
    titulo: "Registros con una cédula que no está ni en la planta ni en retiros",
    gravedad: "alta",
    tabla: "retiros",
    queHacer:
      "Si la persona se retiró, registre el retiro y esto desaparece. Si la cédula está mal, corríjala en el registro.",
    detalles: huerfanos,
  });

  // Cursos: respeta NO_APLICA y NO_VENCE para no marcar falsos pendientes
  const CURSO: { col: string; metaKey: "bls" | "violencia" | "poliza"; nombre: string }[] = [
    { col: "vence_bls", metaKey: "bls", nombre: "BLS" },
    { col: "vence_violencia", metaKey: "violencia", nombre: "Violencia sexual" },
    { col: "vence_poliza", metaKey: "poliza", nombre: "Póliza" },
  ];
  const vencidos: Detalle[] = [];
  const porVencer: Detalle[] = [];
  const sinFecha: Detalle[] = [];
  for (const c of cursos) {
    const doc = soloDigitos(c.num_documento);
    const meta = extra.cursosMeta[doc];
    for (const item of CURSO) {
      const modoEspecial = meta?.[item.metaKey];
      if (modoEspecial === "NO_APLICA" || modoEspecial === "NO_VENCE") continue;
      const v = (c as Record<string, unknown>)[item.col];
      const quien = `${c.nombre_completo} · ${item.nombre}`;
      const buscar = String(c.num_documento ?? "");
      if (!v) {
        sinFecha.push({ texto: quien, buscar });
        continue;
      }
      const d = dias(v, hoy);
      if (d === null) continue;
      if (d < 0) vencidos.push({ texto: `${quien} · venció hace ${-d} días`, buscar });
      else if (d <= 60) porVencer.push({ texto: `${quien} · faltan ${d} días`, buscar });
    }
  }
  agregar({
    id: "cursos-vencidos",
    titulo: "Cursos y pólizas ya vencidos",
    gravedad: "alta",
    tabla: "cursos",
    queHacer: "Renovar y actualizar la fecha de vencimiento.",
    detalles: vencidos,
  });
  agregar({
    id: "cursos-por-vencer",
    titulo: "Cursos y pólizas que vencen en menos de 60 días",
    gravedad: "media",
    tabla: "cursos",
    queHacer: "Programar la renovación antes de la fecha.",
    detalles: porVencer,
  });
  agregar({
    id: "cursos-sin-fecha",
    titulo: "Cursos sin fecha de vencimiento",
    gravedad: "baja",
    tabla: "cursos",
    queHacer:
      "Ingrese la fecha del certificado o marque «No aplica» / «No vence» directamente en la celda.",
    detalles: sinFecha,
  });

  const descuadrados: Detalle[] = [];
  for (const a of ausentismos) {
    const i = a.fecha_inicio ? new Date(String(a.fecha_inicio).slice(0, 10)) : null;
    const f = a.fecha_fin ? new Date(String(a.fecha_fin).slice(0, 10)) : null;
    const d = Number(a.numero_dias);
    if (!i || !f || !Number.isFinite(d)) continue;
    const calc = Math.round((f.getTime() - i.getTime()) / 86_400_000) + 1;
    if (calc !== d) {
      descuadrados.push({
        texto: `${a.nombre_completo} · dice ${d} día(s), entre las fechas hay ${calc}`,
        buscar: String(a.num_documento ?? ""),
      });
    }
  }
  agregar({
    id: "dias-descuadrados",
    titulo: "Ausentismos donde los días no cuadran con las fechas",
    gravedad: "media",
    tabla: "ausentismos",
    queHacer: "Verifique si la EPS contó distinto o ajuste la fecha/días.",
    detalles: descuadrados,
  });

  agregar({
    id: "incapacidades-sin-cerrar",
    titulo: "Incapacidades con valor pero sin fecha de pago",
    gravedad: "media",
    tabla: "incapacidades",
    queHacer: "Verificar con la EPS si ya pagó. Es cartera pendiente de cobro.",
    detalles: incapacidades
      .filter((i) => Number(i.valor) > 0 && !i.fecha_pago && norm(i.estado) !== "ANULADA")
      .map((i) => ({
        texto: `${i.nombre_completo} · $${Number(i.valor).toLocaleString("es-CO")} · ${i.estado ?? "sin estado"}`,
        buscar: String(i.num_documento ?? ""),
      })),
  });

  const anio = hoy.getFullYear();
  const registrados = new Set(
    accidentes.filter((a) => Number(a.anio) === anio).map((a) => Number(a.mes)),
  );
  const MESES = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const faltantes: Detalle[] = [];
  for (let m = 1; m <= hoy.getMonth() + 1; m++) {
    if (!registrados.has(m)) faltantes.push({ texto: `${MESES[m - 1]} de ${anio}` });
  }
  agregar({
    id: "meses-accidentes",
    titulo: "Meses de accidentalidad sin registrar",
    gravedad: "media",
    tabla: "accidentes",
    queHacer:
      "Use el botón rápido «Mes sin accidentes» si cerró en cero, o registre el evento ocurrido.",
    detalles: faltantes,
  });

  agregar({
    id: "capacitaciones-sin-cerrar",
    titulo: "Capacitaciones cuya fecha ya pasó y no se cerraron",
    gravedad: "media",
    tabla: "capacitaciones",
    queHacer: "Use «✓ Ejecutada» con un clic o actualice su reprogramación.",
    detalles: capacitaciones
      .filter(
        (c) =>
          c.fecha_programada &&
          String(c.fecha_programada).slice(0, 10) < hoyIso &&
          !c.fecha_ejecutada &&
          c.se_realizo !== true,
      )
      .map((c) => ({
        texto: `${c.nombre} · programada ${String(c.fecha_programada).slice(0, 10)}`,
        buscar: String(c.nombre ?? ""),
      })),
  });

  const orden = { alta: 0, media: 1, baja: 2 } as const;
  hallazgos.sort((a, b) => orden[a.gravedad] - orden[b.gravedad]);

  return NextResponse.json({
    ok: true,
    calculadoAt: new Date().toISOString(),
    total: hallazgos.reduce((s, h) => s + h.detalles.length, 0),
    porGravedad: {
      alta: hallazgos.filter((h) => h.gravedad === "alta").reduce((s, h) => s + h.detalles.length, 0),
      media: hallazgos.filter((h) => h.gravedad === "media").reduce((s, h) => s + h.detalles.length, 0),
      baja: hallazgos.filter((h) => h.gravedad === "baja").reduce((s, h) => s + h.detalles.length, 0),
    },
    hallazgos,
  });
}
