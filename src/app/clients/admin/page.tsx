import { AdminGate } from "@/src/features/admin-auth";
import { ClientRegistry } from "@/src/features/manage-clients";

export default function ClientRegistryPage() {
  return (
    <AdminGate>
      <ClientRegistry />
    </AdminGate>
  );
}
