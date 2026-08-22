import { z } from "zod";

/**
 * Anzeigenamen für die Papierquelle (`--source`).
 *
 * Die SANE-Backends melden englische Rohwerte — der Epson XP-7100 etwa
 * `Flatbed`, `ADF` und `ADF Duplex`. An das Gerät muss der Rohwert zurück,
 * sonst lehnt scanservjs den Request mit „Invalid …" ab; auf dem Bildschirm
 * steht dagegen der Name aus dieser Zuordnung.
 */
const sourceNamesSchema = z.record(z.string().min(1), z.string().min(1));

export type SourceNameMap = Record<string, string>;

/**
 * Greift, solange SOURCE_NAME_MAPPINGS nichts anderes sagt. Deckt den
 * Epson XP-7100 ab; andere Geräte melden meist dieselben Rohwerte.
 */
export const DEFAULT_SOURCE_NAMES: SourceNameMap = {
  Flatbed: "Vorlagenglas",
  ADF: "Dokumenteneinzug",
  "ADF Duplex": "Dokumenteneinzug beidseitig",
};

export class SourceNamesConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceNamesConfigError";
  }
}

/**
 * Parst den JSON-Wert aus SOURCE_NAME_MAPPINGS.
 *
 * Anders als bei den Konten ist die Variable optional: fehlt sie, bleibt die
 * Zuordnung leer und `sourceLabel` fällt auf DEFAULT_SOURCE_NAMES zurück.
 * Ein gesetzter, aber kaputter Wert wirft — damit ein Tippfehler beim Start
 * auffällt und nicht erst beim ersten Scan.
 */
export function parseSourceNames(raw: string | undefined): SourceNameMap {
  if (raw === undefined || raw.trim() === "") {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new SourceNamesConfigError(
      `SOURCE_NAME_MAPPINGS ist kein gültiges JSON: ${(error as Error).message}`,
    );
  }

  // Ein Array oder null käme durch das Record-Schema teilweise durch.
  if (parsed === null || Array.isArray(parsed)) {
    throw new SourceNamesConfigError("SOURCE_NAME_MAPPINGS muss ein JSON-Objekt sein");
  }

  const result = sourceNamesSchema.safeParse(parsed);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join("; ");
    throw new SourceNamesConfigError(`SOURCE_NAME_MAPPINGS ist ungültig — ${details}`);
  }

  return result.data;
}

/**
 * Der Name, der zu einem Rohwert angezeigt wird.
 *
 * Erst die konfigurierte Zuordnung, dann die Vorgaben, jeweils exakt und
 * danach ohne Rücksicht auf Groß-/Kleinschreibung und Randleerzeichen —
 * je nach Backend heißt die Quelle `ADF` oder `adf`. Passt nichts, bleibt
 * der Rohwert stehen.
 */
export function sourceLabel(map: SourceNameMap, raw: string): string {
  for (const candidate of [map, DEFAULT_SOURCE_NAMES]) {
    const exact = candidate[raw];
    if (exact !== undefined) return exact;

    const wanted = raw.trim().toLowerCase();
    for (const [key, label] of Object.entries(candidate)) {
      if (key.trim().toLowerCase() === wanted) return label;
    }
  }

  return raw;
}
