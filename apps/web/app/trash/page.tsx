import { TrashView } from "@/components/content/trash-view";
import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";

export default function TrashPage() {
  return (
    <AuthGuard>
      <AppShell>
        <TrashView />
      </AppShell>
    </AuthGuard>
  );
}
