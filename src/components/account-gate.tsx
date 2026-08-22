"use client";

import type { PublicAccount } from "@/lib/accounts";
import { Card } from "@/components/ui/card";
import { ScanLine } from "lucide-react";

/** Erster Schritt: Wer scannt? Die Wahl bestimmt den Besitzer in Paperless. */
export function AccountGate({
  accounts,
  onSelect,
}: {
  accounts: PublicAccount[];
  onSelect: (accountId: string) => void;
}) {
  return (
    <div className="flex min-h-[70svh] flex-col justify-center gap-8">
      <div className="space-y-2 text-center">
        <ScanLine className="mx-auto size-10 text-muted-foreground" aria-hidden />
        <h1 className="text-2xl font-semibold tracking-tight">Wer scannt?</h1>
        <p className="text-muted-foreground text-sm">
          Das Dokument gehört anschließend diesem Konto.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3">
        {accounts.map((account) => (
          <li key={account.id}>
            <Card
              role="button"
              tabIndex={0}
              onClick={() => onSelect(account.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(account.id);
                }
              }}
              className="flex aspect-4/3 cursor-pointer items-center justify-center p-4 text-center text-lg font-medium transition-colors active:bg-accent"
            >
              {account.label}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
