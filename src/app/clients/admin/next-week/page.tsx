import { AdminGate } from "@/src/features/admin-auth";
import { NextWeekClients } from "@/src/features/manage-clients";

export default function NextWeekClientsPage() {
  return (
    <AdminGate>
      <NextWeekClients />
    </AdminGate>
  );
}
