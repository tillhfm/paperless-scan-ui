/** Kleine Hilfen für die Oberfläche. Bewusst ohne Zeitzonen-Bibliothek. */

/** Heutiges Datum als YYYY-MM-DD in der Zeitzone des Geräts. */
export function todayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Titelvorschlag "YYYY-MM-DD Dokumententyp". Ohne gewählten Typ bleibt es
 * beim Datum — ein leerer Titel würde Paperless zum Dateinamen greifen lassen.
 */
export function suggestTitle(date: string, documentType?: string | null): string {
  const type = documentType?.trim();
  return type ? `${date} ${type}` : date;
}

/**
 * true, wenn der Titel noch der automatische Vorschlag ist. Nur dann wird er
 * nachgezogen, sobald sich Datum oder Dokumententyp ändern — von Hand
 * Eingetipptes bleibt stehen.
 */
export function isSuggestedTitle(
  title: string,
  date: string,
  documentType?: string | null,
): boolean {
  return title.trim() === "" || title === suggestTitle(date, documentType);
}

const UNITS = ["B", "KB", "MB", "GB"] as const;

export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const rounded = unit === 0 ? value : Math.round(value * 10) / 10;
  return `${rounded.toLocaleString("de-DE")} ${UNITS[unit]}`;
}

/** "vor 3 Minuten" für die Liste offener Scans. */
export function formatAge(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";

  const minutes = Math.floor((now.getTime() - then) / 60_000);
  if (minutes < 1) return "gerade eben";
  if (minutes === 1) return "vor 1 Minute";
  if (minutes < 60) return `vor ${minutes} Minuten`;

  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "vor 1 Stunde";
  if (hours < 24) return `vor ${hours} Stunden`;

  const days = Math.floor(hours / 24);
  return days === 1 ? "vor 1 Tag" : `vor ${days} Tagen`;
}
