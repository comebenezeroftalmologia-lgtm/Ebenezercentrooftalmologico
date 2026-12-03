import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { requireModuloAccess } from "@/lib/auth";
import { TalentoHumanoWorkspace } from "@/components/workcenter/TalentoHumanoWorkspace";

export const dynamic = "force-dynamic";

export default async function WorkCenterTalentoHumanoPage() {
  const user = await requireModuloAccess("talento_humano");

  return (
    <div className="flex h-full flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#47597A]">
            WORKCENTER · ARCHIVO DE TRABAJO
          </p>
          <h1 className="mt-1 text-[24px] font-bold leading-tight tracking-[-0.02em] text-[#0E245E]">
            Talento Humano — Base de datos
          </h1>
          <p className="mt-1 text-[13px] font-medium text-[#47597A]">
            Aquí se llenan y actualizan los datos de forma ágil. El tablero de Analytics lee en vivo de aquí.
          </p>
        </div>

        <Link
          href="/talento-humano"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8FA] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#0E245E] shadow-sm transition hover:border-[#1D58D8] hover:text-[#1D58D8]"
        >
          <BarChart3 className="h-4 w-4 text-[#1D58D8]" />
          Ver tablero de gráficas
        </Link>
      </header>

      <TalentoHumanoWorkspace esAdmin={user.isAdmin} />
    </div>
  );
}
