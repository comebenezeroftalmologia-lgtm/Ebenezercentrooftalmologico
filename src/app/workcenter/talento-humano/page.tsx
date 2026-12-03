import { requireModuloAccess } from "@/lib/auth";
import { TalentoHumanoWorkspace } from "@/components/workcenter/TalentoHumanoWorkspace";

export const dynamic = "force-dynamic";

export default async function WorkCenterTalentoHumanoPage() {
  const user = await requireModuloAccess("talento_humano");

  return (
    <div className="flex h-full flex-col p-4 sm:p-5">
      <TalentoHumanoWorkspace esAdmin={user.isAdmin} />
    </div>
  );
}
