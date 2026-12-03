import { NextResponse } from "next/server";
import { getCurrentAppUser, getMisModulos } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import {
  calcularRankingsClima,
  type ClimaPeriodo,
  type DesempenoData,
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

export async function GET() {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });

  const admin = createServiceClient();
  const extra = await leerExtraTH(admin);
  return NextResponse.json({
    ok: true,
    climaPeriodos: extra.climaPeriodos,
    desempeno: extra.desempeno,
  });
}

export async function PUT(req: Request) {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });

  const cuerpo = (await req.json().catch(() => ({}))) as {
    climaPeriodos?: ClimaPeriodo[];
    desempeno?: DesempenoData | null;
  };

  const admin = createServiceClient();
  const actual = await leerExtraTH(admin);

  if (Array.isArray(cuerpo.climaPeriodos)) {
    actual.climaPeriodos = cuerpo.climaPeriodos.map((p) => {
      const ranks = calcularRankingsClima({ areas: p.areas, categorias: p.categorias });
      const todasNotas = p.categorias
        .flatMap((c) => c.notas)
        .filter((n) => Number.isFinite(n) && n > 0);
      const promedioCalc =
        todasNotas.length > 0
          ? Number((todasNotas.reduce((a, b) => a + b, 0) / todasNotas.length).toFixed(2))
          : 0;
      return {
        ...p,
        resultado: Number(p.resultado) > 0 ? Number(p.resultado) : promedioCalc,
        mejores: ranks.mejores,
        peores: ranks.peores,
      };
    });
  }

  if ("desempeno" in cuerpo && cuerpo.desempeno !== undefined) {
    if (cuerpo.desempeno === null) {
      actual.desempeno = null;
    } else {
      let ej = Number(cuerpo.desempeno.ejecucionGlobal) || 0;
      if (ej > 1) ej = Number((ej / 100).toFixed(4));
      actual.desempeno = {
        puntajeGlobal: Number(cuerpo.desempeno.puntajeGlobal) || 0,
        ejecucionGlobal: ej,
        areas: Array.isArray(cuerpo.desempeno.areas) ? cuerpo.desempeno.areas : [],
        niveles: Array.isArray(cuerpo.desempeno.niveles) ? cuerpo.desempeno.niveles : [],
      };
    }
  }

  await guardarExtraTH(admin, actual, me.id);
  await tocarRastroArchivoTH(admin, me.id);

  return NextResponse.json({
    ok: true,
    climaPeriodos: actual.climaPeriodos,
    desempeno: actual.desempeno,
  });
}
