import { requireModuloAccess } from "@/lib/auth";
import { TalentoHumanoWorkspace } from "@/components/workcenter/TalentoHumanoWorkspace";

export const dynamic = "force-dynamic";

export default async function WorkCenterTalentoHumanoPage() {
  const user = await requireModuloAccess("talento_humano");

  return <TalentoHumanoWorkspace esAdmin={user.isAdmin} />;
}
