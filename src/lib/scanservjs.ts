/**
 * Client für die scanservjs-API (v3).
 *
 * Die Typen stammen aus der Swagger-Datei und dem Quellcode des laufenden
 * Containers (sbs20/scanservjs, Version 3.3.0), nicht aus der Projektdoku.
 * Abweichungen zur Swagger-Beschreibung sind unten kommentiert.
 */

/** Ein einzelner Geräteparameter, so wie scanimage ihn meldet. */
export type ScanFeature = {
  /** Rohtext von scanimage, z. B. "--resolution 50..1200dpi [50]" */
  text?: string;
  name?: string;
  default?: string | number;
  parameters?: string;
  options?: Array<string | number>;
  /** [min, max] — nur bei numerischen Parametern */
  limits?: [number, number];
  interval?: number;
};

/** Die drei Einstellungen, die nicht vom Gerät, sondern von scanservjs kommen. */
export type ScanDeviceSettings = {
  batchMode: ScanFeature;
  /** Anders als bei den Geräteparametern ist die Vorgabe hier eine Liste. */
  filters: Omit<ScanFeature, "default"> & { default?: string[] };
  pipeline: ScanFeature;
};

export type ScanDevice = {
  id: string;
  name: string;
  features: Record<string, ScanFeature>;
  settings: ScanDeviceSettings;
};

export type PaperSize = {
  name: string;
  dimensions: { x: number; y: number };
};

export type ScanContext = {
  version: string;
  devices: ScanDevice[];
  paperSizes: PaperSize[];
  actions: string[];
  diagnostics?: Array<{ success: boolean; message: string }>;
};

export type ScanFileInfo = {
  name: string;
  fullname: string;
  extension: string;
  lastModified: string;
  size: number;
  sizeString: string;
  isDirectory: boolean;
  path: string;
};

/**
 * Die Parameter eines Scans. Alles außer deviceId ist optional — die Klasse
 * `Request` in scanservjs füllt Fehlendes aus `device.features[...].default`
 * und lehnt Werte ab, die das Gerät nicht kennt (HTTP 500 "Invalid …").
 */
export type ScanParams = {
  deviceId: string;
  resolution?: number;
  mode?: string;
  source?: string;
  adfMode?: string;
  top?: number;
  left?: number;
  width?: number;
  height?: number;
  pageWidth?: number;
  pageHeight?: number;
  brightness?: number;
  contrast?: number;
  dynamicLineart?: boolean;
  ald?: string;
};

export type ScanRequest = {
  params: ScanParams;
  filters?: string[];
  pipeline?: string;
  batch?: string;
  /**
   * Durchlaufzähler. Achtung: die Zählung beginnt bei 1, nicht bei 0 — die
   * Swagger-Datei zeigt irreführend `index: 0`, und index 0 löst gar keinen
   * Scan aus (scan-controller.js: `performScan = index > 0`).
   * Wird nichts gesetzt, nimmt scanservjs selbst 1 an.
   */
  index?: number;
};

/**
 * Antwort auf POST /scan.
 *
 * Bei batch "none" (unser Fall: ein Scan-Auftrag = ein Dokument) ist der
 * Auftrag mit dem ersten Aufruf fertig und die Antwort enthält `file`.
 * Nur bei mehrstufigen Batch-Modi kommt stattdessen `{ index, image? }`.
 */
export type ScanResponse = {
  file?: ScanFileInfo;
  index?: number;
  image?: string;
};

export class ScanservjsError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ScanservjsError";
    this.status = status;
  }
}

export const BATCH_NONE = "none";

export type ScanservjsClientOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
};

export class ScanservjsClient {
  private readonly baseUrl: string;
  private readonly doFetch: typeof fetch;

  constructor({ baseUrl, fetchImpl }: ScanservjsClientOptions) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.doFetch = fetchImpl ?? fetch;
  }

  private async request(path: string, init?: RequestInit): Promise<Response> {
    const response = await this.doFetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      cache: "no-store",
    });

    if (!response.ok) {
      // scanservjs antwortet auf jeden Fehler mit HTTP 500 und { message, code }.
      const body = await response.text().catch(() => "");
      throw new ScanservjsError(extractMessage(body, response.status), response.status);
    }

    return response;
  }

  async context(): Promise<ScanContext> {
    const response = await this.request("/context");
    return (await response.json()) as ScanContext;
  }

  /** Leert den Gerätecache — nötig, wenn der Scanner erst später auftaucht. */
  async resetContext(): Promise<void> {
    await this.request("/context", { method: "DELETE" });
  }

  async files(): Promise<ScanFileInfo[]> {
    const response = await this.request("/files");
    return (await response.json()) as ScanFileInfo[];
  }

  /**
   * Führt einen vollständigen Scan aus. `batch: "none"` bedeutet: einmal
   * scannen, Pipeline anwenden, Datei ablegen — genau ein Dokument.
   */
  async scan(request: ScanRequest): Promise<ScanResponse> {
    const response = await this.request("/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ batch: BATCH_NONE, index: 1, ...request }),
    });
    return (await response.json()) as ScanResponse;
  }

  /** Die fertige Scandatei als Blob — von hier geht sie an Paperless. */
  async file(name: string): Promise<{ blob: Blob; contentType: string }> {
    const response = await this.request(`/files/${encodeFileName(name)}`);
    return {
      blob: await response.blob(),
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
    };
  }

  async thumbnail(name: string): Promise<Blob> {
    const response = await this.request(`/files/${encodeFileName(name)}/thumbnail`);
    return await response.blob();
  }

  async deleteFile(name: string): Promise<void> {
    await this.request(`/files/${encodeFileName(name)}`, { method: "DELETE" });
  }
}

/**
 * Dateinamen enthalten ein Leerzeichen ("scan_2026-08-22 01.30.05.pdf") und
 * müssen deshalb kodiert werden. Die Route ist ein Regex über `[^/]+`, also
 * darf insbesondere kein "/" ungeschützt durchrutschen.
 */
export function encodeFileName(name: string): string {
  return encodeURIComponent(name);
}

/**
 * scanservjs beschriftet Pipelines und Filter mit i18n-Platzhaltern
 * ("PDF (JPG | @:pipeline.high-quality)"). Diese Tabelle setzt die
 * bekannten Schlüssel in die deutschen Wörter ein; Unbekanntes bleibt lesbar.
 */
const LABELS: Record<string, string> = {
  "pipeline.high-quality": "hohe Qualität",
  "pipeline.medium-quality": "mittlere Qualität",
  "pipeline.low-quality": "niedrige Qualität",
  "pipeline.uncompressed": "unkomprimiert",
  "pipeline.lzw-compressed": "LZW-komprimiert",
  "pipeline.ocr": "Texterkennung",
  "pipeline.text-file": "Textdatei",
  "filter.auto-level": "Tonwertkorrektur",
  "filter.auto-contrast": "Autokontrast",
  "filter.more-contrast": "mehr Kontrast",
  "filter.threshold": "Schwellenwert",
  "filter.blur": "Weichzeichnen",
  "paper-size.portrait": "Hochformat",
  "paper-size.landscape": "Querformat",
  "paper-size.letter": "Letter",
  "paper-size.legal": "Legal",
  "paper-size.tabloid": "Tabloid",
  "paper-size.ledger": "Ledger",
  "paper-size.junior-legal": "Junior Legal",
  "paper-size.half-letter": "Half Letter",
};

export function humanizeLabel(raw: string): string {
  return raw.replace(/@:([a-z0-9.-]+)/gi, (match, key: string) => LABELS[key] ?? key);
}

/** Liefert true, wenn die Pipeline eine PDF-Datei erzeugt. */
export function isPdfPipeline(pipeline: string): boolean {
  return /^pdf/i.test(pipeline.trim());
}

function extractMessage(body: string, status: number): string {
  try {
    const parsed = JSON.parse(body) as { message?: string };
    if (parsed.message) return parsed.message;
  } catch {
    // Kein JSON — dann eben der Rohtext.
  }
  const snippet = body.slice(0, 300).trim();
  return snippet
    ? `scanservjs antwortete mit HTTP ${status}: ${snippet}`
    : `scanservjs antwortete mit HTTP ${status}.`;
}
