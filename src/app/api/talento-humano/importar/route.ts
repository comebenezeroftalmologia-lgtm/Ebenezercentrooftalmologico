import { NextResponse } from "next/server";
import { getCurrentAppUser, getMisModulos } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import type { DatosTHImportados } from "@/lib/talentoHumanoExcel";
import { sincronizarDatosTHEnBD } from "@/lib/talentoHumanoExtraServer";

export const dynamic = "force-dynamic";

async function conPermiso() {
  const me = await getCurrentAppUser();
  if (!me || !me.activo) return null;
  if (me.isAdmin) return me;
  const modulos = await getMisModulos(me.id, false);
  return modulos.has("talento_humano") ? me : null;
}

export async function POST(req: Request) {
  const me = await conPermiso();
  if (!me) return NextResponse.json({ ok: false, error: "sin-permiso" }, { status: 401 });

  const cuerpo = (await req.json().catch(() => ({}))) as {
    reemplazarTodo?: boolean;
    datos?: DatosTHImportados;
  };

  if (!cuerpo.datos) {
    return NextResponse.json({ ok: false, error: "No llegaron datos para importar." }, { status: 400 });
  }

  if (cuerpo.reemplazarTodo && !me.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Solo un administrador puede reemplazar por completo toda la base." },
      { status: 403 },
    );
  }

  try {
    const admin = createServiceClient();
    const resumen = await sincronizarDatosTHEnBD(
      admin,
      cuerpo.datos,
      me.id,
      Boolean(cuerpo.reemplazarTodo),
    );
    return NextResponse.json({ ok: true, resumen });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error al importar la base." },
      { status: 500 },
    );
  }
}
