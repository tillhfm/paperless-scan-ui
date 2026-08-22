import { ScanApp } from "@/components/scan-app";
import { toPublicAccounts } from "@/lib/accounts";
import { env } from "@/lib/env";

// Die Konten kommen aus der Umgebung; ein Vorab-Rendern brächte nichts.
export const dynamic = "force-dynamic";

export default function Page() {
  // Nur id und label gehen an den Browser — die Tokens bleiben hier.
  const accounts = toPublicAccounts(env().accounts);

  return <ScanApp accounts={accounts} sourceNames={env().sourceNames} />;
}
