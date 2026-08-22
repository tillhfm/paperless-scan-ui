import "server-only";
import { findAccount, type Account } from "./accounts";
import { env } from "./env";
import { PaperlessClient } from "./paperless";
import { ScanservjsClient } from "./scanservjs";

/**
 * Serverseitige Hilfen. Diese Datei ist die einzige Stelle, an der Tokens
 * berührt werden — `server-only` sorgt dafür, dass ein versehentlicher Import
 * aus einer Client-Komponente den Build abbricht.
 */

export function scanner(): ScanservjsClient {
  return new ScanservjsClient({ baseUrl: env().scanservjsUrl });
}

export function paperlessFor(account: Account): PaperlessClient {
  return new PaperlessClient({
    baseUrl: env().paperlessInternalUrl,
    token: account.token,
  });
}

export class UnknownAccountError extends Error {
  constructor(id: string | null) {
    super(
      id
        ? `Unbekanntes Konto '${id}'. Steht es in PAPERLESS_ACCOUNTS?`
        : "Es wurde kein Konto angegeben.",
    );
    this.name = "UnknownAccountError";
  }
}

/** Löst die vom Client geschickte accountId in ein Konto samt Token auf. */
export function requireAccount(id: string | null): Account {
  const account = findAccount(env().accounts, id);
  if (!account) throw new UnknownAccountError(id);
  return account;
}

/** Einheitliche Fehlerantwort für alle Route Handler. */
export function errorResponse(error: unknown): Response {
  const status = error instanceof UnknownAccountError ? 400 : 502;
  const message =
    error instanceof Error ? error.message : "Unbekannter Fehler.";

  return Response.json({ error: message }, { status });
}
