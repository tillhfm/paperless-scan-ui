import type { ScanDevice, ScanFeature, ScanRequest } from "./scanservjs";
import { isPdfPipeline } from "./scanservjs";

/**
 * Voreinstellungen für den Scan.
 *
 * Welche Modi, Quellen und Auflösungen es gibt, entscheidet das Gerät. Diese
 * Datei bildet die drei gewünschten Fälle auf das ab, was der jeweilige
 * Scanner tatsächlich kann — ein fehlender Wert führt nie zu einem Request,
 * den scanservjs mit "Invalid …" ablehnt.
 */

export type PresetId = "dokument" | "farbe" | "foto";

export type Preset = {
  id: PresetId;
  label: string;
  hint: string;
  /** Bevorzugte Modi, absteigend. Der erste, den das Gerät kennt, gewinnt. */
  modes: string[];
  resolution: number;
  /** true = möglichst PDF, false = möglichst JPG */
  preferPdf: boolean;
};

export const PRESETS: Preset[] = [
  {
    id: "dokument",
    label: "Dokument",
    hint: "Graustufen, 300 dpi, PDF",
    modes: ["Gray", "Grayscale", "Lineart", "Color"],
    resolution: 300,
    preferPdf: true,
  },
  {
    id: "farbe",
    label: "Dokument farbig",
    hint: "Farbe, 300 dpi, PDF",
    modes: ["Color", "Gray"],
    resolution: 300,
    preferPdf: true,
  },
  {
    id: "foto",
    label: "Foto",
    hint: "Farbe, 600 dpi, JPG",
    modes: ["Color", "Gray"],
    resolution: 600,
    preferPdf: false,
  },
];

/**
 * Auflösungsstufen, die es wert sind, angezeigt zu werden.
 *
 * Manche Backends melden auch Bruchteile (das SANE-Testgerät reicht von
 * 1.171875 bis 1200 dpi). Für ein Dokument taugt davon nichts unter 50 dpi
 * und nichts Krummes, darum wird beides ausgeblendet — sofern danach
 * überhaupt etwas übrig bleibt.
 */
export function usableResolutions(device: ScanDevice): number[] {
  const options = (device.features["--resolution"]?.options ?? [])
    .map(Number)
    .filter(Number.isFinite);
  if (options.length === 0) return [];

  const usable = options.filter((value) => Number.isInteger(value) && value >= 50);
  return (usable.length > 0 ? usable : options).sort((a, b) => a - b);
}

/** Werte, die dieses Gerät für einen Parameter zulässt. */
export function optionsOf(device: ScanDevice, feature: string): string[] {
  const options = device.features[feature]?.options ?? [];
  return options.map(String);
}

/** Der Wert, den das Gerät selbst vorschlägt. */
export function defaultOf(device: ScanDevice, feature: string): string | undefined {
  const value = device.features[feature]?.default;
  return value === undefined ? undefined : String(value);
}

/**
 * Wählt aus `preferred` den ersten Wert, den das Gerät kennt. Passt nichts,
 * gilt die Vorgabe des Geräts — und erst danach irgendein zulässiger Wert.
 */
export function pickOption(
  device: ScanDevice,
  feature: string,
  preferred: string[],
): string | undefined {
  const available = optionsOf(device, feature);
  if (available.length === 0) return undefined;

  const wanted = preferred.find((value) => available.includes(value));
  if (wanted) return wanted;

  const fallback = defaultOf(device, feature);
  return fallback && available.includes(fallback) ? fallback : available[0];
}

/**
 * Begrenzt eine Auflösung auf das, was das Gerät hergibt: erst auf die
 * angebotenen Stufen, sonst auf die Ober-/Untergrenze.
 */
export function clampResolution(device: ScanDevice, wanted: number): number {
  const feature: ScanFeature | undefined = device.features["--resolution"];
  if (!feature) return wanted;

  const options = usableResolutions(device);
  if (options.length > 0) {
    // Die höchste angebotene Stufe, die den Wunsch nicht überschreitet.
    const notAbove = options.filter((value) => value <= wanted);
    return notAbove.length > 0 ? Math.max(...notAbove) : Math.min(...options);
  }

  const limits = feature.limits;
  if (limits) return Math.min(Math.max(wanted, limits[0]), limits[1]);

  return wanted;
}

/**
 * Sucht die passende Pipeline. Die OCR-Varianten werden übergangen: Paperless
 * erkennt den Text selbst, doppelte Texterkennung kostet nur Zeit.
 */
export function pickPipeline(device: ScanDevice, preferPdf: boolean): string {
  const options = (device.settings?.pipeline?.options ?? []).map(String);
  const fallback = String(device.settings?.pipeline?.default ?? options[0] ?? "");
  const usable = options.filter((option) => !option.includes("@:pipeline.ocr"));

  if (preferPdf) {
    const pdf = usable.filter(isPdfPipeline);
    return (
      pdf.find((option) => option.includes("high-quality")) ??
      pdf.find((option) => option.includes("medium-quality")) ??
      pdf[0] ??
      fallback
    );
  }

  return (
    usable.find((option) => /^jpg/i.test(option) && option.includes("high-quality")) ??
    usable.find((option) => /^jpg/i.test(option)) ??
    fallback
  );
}

/** Baut aus einer Voreinstellung einen Request, den dieses Gerät annimmt. */
export function buildRequest(
  device: ScanDevice,
  preset: Preset,
  overrides: Partial<{
    mode: string;
    source: string;
    adfMode: string;
    resolution: number;
    pipeline: string;
  }> = {},
): ScanRequest {
  const mode = overrides.mode ?? pickOption(device, "--mode", preset.modes);
  // Für die Quelle gibt es bewusst keine Vorliebe: ein ADF-Scan schlägt fehl,
  // wenn nichts eingelegt ist. Die Wahl trifft die Oberfläche sichtbar.
  const source = overrides.source ?? pickOption(device, "--source", []);
  // Kennt das Gerät den Parameter nicht, bleibt er undefined und wird nicht gesendet.
  const adfMode = overrides.adfMode ?? pickOption(device, "--adf-mode", []);
  const resolution = clampResolution(device, overrides.resolution ?? preset.resolution);
  const pipeline = overrides.pipeline ?? pickPipeline(device, preset.preferPdf);

  return {
    params: {
      deviceId: device.id,
      resolution,
      ...(mode ? { mode } : {}),
      ...(source ? { source } : {}),
      ...(adfMode ? { adfMode } : {}),
    },
    pipeline,
    batch: "none",
    index: 1,
  };
}
