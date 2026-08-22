import { z } from "zod";

/** Ein Paperless-Konto, wie es in PAPERLESS_ACCOUNTS konfiguriert wird. */
const accountSchema = z.object({
  id: z
    .string()
    .min(1, "id darf nicht leer sein")
    .regex(/^[a-z0-9-]+$/, "id darf nur Kleinbuchstaben, Ziffern und - enthalten"),
  label: z.string().min(1, "label darf nicht leer sein"),
  token: z.string().min(1, "token darf nicht leer sein"),
});

const accountsSchema = z
  .array(accountSchema)
  .min(1, "PAPERLESS_ACCOUNTS muss mindestens ein Konto enthalten")
  .superRefine((accounts, ctx) => {
    const seen = new Set<string>();
    for (const account of accounts) {
      if (seen.has(account.id)) {
        ctx.addIssue({
          code: "custom",
          message: `Doppelte Konto-id: '${account.id}'`,
        });
      }
      seen.add(account.id);
    }
  });

export type Account = z.infer<typeof accountSchema>;

/** Konto ohne Token — nur diese Form darf an den Browser gehen. */
export type PublicAccount = Omit<Account, "token">;

export class AccountsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountsConfigError";
  }
}

/**
 * Parst den JSON-Wert aus PAPERLESS_ACCOUNTS.
 * Wirft AccountsConfigError mit einer lesbaren Meldung, damit ein Tippfehler
 * in der .env beim Start auffällt und nicht erst beim ersten Upload.
 */
export function parseAccounts(raw: string | undefined): Account[] {
  if (raw === undefined || raw.trim() === "") {
    throw new AccountsConfigError("PAPERLESS_ACCOUNTS ist nicht gesetzt");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new AccountsConfigError(
      `PAPERLESS_ACCOUNTS ist kein gültiges JSON: ${(error as Error).message}`,
    );
  }

  const result = accountsSchema.safeParse(parsed);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join("; ");
    throw new AccountsConfigError(`PAPERLESS_ACCOUNTS ist ungültig — ${details}`);
  }

  return result.data;
}

/** Entfernt die Tokens. Alles, was der Client zu sehen bekommt, läuft hier durch. */
export function toPublicAccounts(accounts: Account[]): PublicAccount[] {
  return accounts.map(({ id, label }) => ({ id, label }));
}

export function findAccount(accounts: Account[], id: string | null): Account | undefined {
  if (!id) return undefined;
  return accounts.find((account) => account.id === id);
}
