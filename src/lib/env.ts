import { z } from "zod";
import { parseAccounts, type Account } from "./accounts";
import { parseSourceNames, type SourceNameMap } from "./source-names";

const urlSchema = z
  .string()
  .min(1)
  .refine((value) => /^https?:\/\//.test(value), "muss mit http:// oder https:// beginnen")
  .transform((value) => value.replace(/\/+$/, ""));

const envSchema = z.object({
  SCANSERVJS_URL: urlSchema,
  PAPERLESS_INTERNAL_URL: urlSchema,
  PAPERLESS_PUBLIC_URL: urlSchema,
  PAPERLESS_ACCOUNTS: z.string().min(1, "ist nicht gesetzt"),
  // Optional: ohne die Variable gelten die Standardnamen der Papierquellen.
  SOURCE_NAME_MAPPINGS: z.string().optional(),
});

export type Env = {
  scanservjsUrl: string;
  paperlessInternalUrl: string;
  paperlessPublicUrl: string;
  accounts: Account[];
  sourceNames: SourceNameMap;
};

export class EnvConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvConfigError";
  }
}

/**
 * Validiert die Umgebung. Bewusst ohne Defaults für die URLs: eine fehlende
 * Variable soll beim Start knallen und nicht stillschweigend auf localhost zeigen.
 */
export function readEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")} ${issue.message}`)
      .join("; ");
    throw new EnvConfigError(`Ungültige Umgebungsvariablen — ${details}`);
  }

  return {
    scanservjsUrl: result.data.SCANSERVJS_URL,
    paperlessInternalUrl: result.data.PAPERLESS_INTERNAL_URL,
    paperlessPublicUrl: result.data.PAPERLESS_PUBLIC_URL,
    accounts: parseAccounts(result.data.PAPERLESS_ACCOUNTS),
    sourceNames: parseSourceNames(result.data.SOURCE_NAME_MAPPINGS),
  };
}

let cached: Env | undefined;

/** Auf dem Server zwischengespeicherte, validierte Umgebung. */
export function env(): Env {
  if (!cached) {
    cached = readEnv(process.env);
  }
  return cached;
}
