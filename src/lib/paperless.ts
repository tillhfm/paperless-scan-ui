/**
 * Client für die Paperless-ngx-REST-API.
 *
 * Alle Formen in dieser Datei sind gegen eine laufende Paperless-ngx 3.0.5
 * (x-api-version: 10) geprüft, nicht aus der Dokumentation abgeschrieben.
 * Die geprüften Eigenheiten sind an Ort und Stelle kommentiert.
 */

/** Gemeinsame Form aller Listen-Endpunkte. */
type Page<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

/** Auswahlobjekt für die Combobox/Multi-Select in der Oberfläche. */
export type NamedItem = {
  id: number;
  name: string;
};

export type Metadata = {
  tags: NamedItem[];
  documentTypes: NamedItem[];
  correspondents: NamedItem[];
};

export type UploadMetadata = {
  title?: string;
  /** ISO-Datum YYYY-MM-DD */
  created?: string;
  correspondent?: number | null;
  documentType?: number | null;
  tags?: number[];
};

/**
 * Aufgabenstatus. Paperless liefert die Werte KLEINGESCHRIEBEN
 * (documents/models.py: PaperlessTask.Status) — nicht "SUCCESS", sondern "success".
 */
export type TaskStatus = "pending" | "started" | "success" | "failure" | "revoked";

const FINAL_STATUSES: readonly TaskStatus[] = ["success", "failure", "revoked"];

/**
 * Ein Eintrag aus /api/tasks/. Es gibt kein Feld `result`; das Ergebnis steckt
 * strukturiert in `result_data`:
 *   Erfolg    → { document_id: number }
 *   Duplikat  → { duplicate_of: number, duplicate_in_trash: boolean }
 *   Sonstiges → { error_type, error_message, traceback }
 */
export type PaperlessTask = {
  id: number;
  task_id: string;
  status: TaskStatus;
  status_display?: string;
  task_type?: string;
  related_document_ids?: number[];
  result_data?: {
    document_id?: number;
    duplicate_of?: number;
    duplicate_in_trash?: boolean;
    error_type?: string;
    error_message?: string;
    traceback?: string;
  } | null;
};

/** Ausgang eines Uploads, bereits für die Anzeige aufbereitet. */
export type UploadOutcome =
  | { kind: "success"; documentId: number }
  | { kind: "duplicate"; message: string; duplicateOf?: number }
  | { kind: "failure"; message: string }
  | { kind: "timeout"; message: string };

export class PaperlessError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(message: string, status: number, body: string) {
    super(message);
    this.name = "PaperlessError";
    this.status = status;
    this.body = body;
  }
}

export type PaperlessClientOptions = {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
};

/** Paperless paginiert alles; 1000 pro Seite hält die Zahl der Runden klein. */
const PAGE_SIZE = 1000;

/** Schutz gegen eine endlos „next" liefernde Gegenstelle. */
const MAX_PAGES = 100;

export class PaperlessClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly doFetch: typeof fetch;

  constructor({ baseUrl, token, fetchImpl }: PaperlessClientOptions) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = token;
    this.doFetch = fetchImpl ?? fetch;
  }

  private headers(extra?: HeadersInit): Headers {
    const headers = new Headers(extra);
    headers.set("Authorization", `Token ${this.token}`);
    headers.set("Accept", "application/json");
    return headers;
  }

  private async request(path: string, init?: RequestInit): Promise<Response> {
    const response = await this.doFetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: this.headers(init?.headers),
      cache: "no-store",
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new PaperlessError(
        describeHttpError(response.status, body),
        response.status,
        body,
      );
    }

    return response;
  }

  /**
   * Holt eine komplette Liste. Es wird bewusst die Seitennummer hochgezählt,
   * statt dem absoluten `next`-Link zu folgen: Paperless baut den aus dem
   * Host-Header, und ein selbst gebauter Pfad bleibt unabhängig davon korrekt.
   */
  private async fetchAll<T>(resource: string): Promise<T[]> {
    const items: T[] = [];

    for (let page = 1; page <= MAX_PAGES; page++) {
      const response = await this.request(
        `/api/${resource}/?page=${page}&page_size=${PAGE_SIZE}&ordering=name`,
      );
      const body = (await response.json()) as Page<T>;
      items.push(...body.results);
      if (!body.next) return items;
    }

    throw new PaperlessError(
      `Liste '${resource}' hat nach ${MAX_PAGES} Seiten kein Ende gefunden`,
      0,
      "",
    );
  }

  async tags(): Promise<NamedItem[]> {
    return pickNamed(await this.fetchAll<NamedItem>("tags"));
  }

  async documentTypes(): Promise<NamedItem[]> {
    return pickNamed(await this.fetchAll<NamedItem>("document_types"));
  }

  async correspondents(): Promise<NamedItem[]> {
    return pickNamed(await this.fetchAll<NamedItem>("correspondents"));
  }

  /** Alle drei Listen parallel — das ist der Aufruf hinter /api/metadata. */
  async metadata(): Promise<Metadata> {
    const [tags, documentTypes, correspondents] = await Promise.all([
      this.tags(),
      this.documentTypes(),
      this.correspondents(),
    ]);
    return { tags, documentTypes, correspondents };
  }

  /**
   * Lädt ein Dokument hoch und gibt die Task-UUID zurück.
   *
   * Es wird KEIN `owner`-Feld gesendet: Paperless setzt den Besitzer aus dem
   * Token des hochladenden Benutzers (geprüft — der Task zeigt `owner_id`
   * passend zum Token, und das erzeugte Dokument hat denselben `owner`).
   *
   * Die Antwort ist HTTP 200 mit der UUID als reinem JSON-String, also
   * `"b81fe8e1-…"` samt Anführungszeichen — kein Objekt.
   */
  async uploadDocument(
    file: Blob,
    filename: string,
    metadata: UploadMetadata = {},
  ): Promise<string> {
    const form = new FormData();
    form.append("document", file, filename);

    if (metadata.title) form.append("title", metadata.title);
    if (metadata.created) form.append("created", metadata.created);
    if (metadata.correspondent != null) {
      form.append("correspondent", String(metadata.correspondent));
    }
    if (metadata.documentType != null) {
      form.append("document_type", String(metadata.documentType));
    }
    // Mehrere Tags werden als wiederholtes Feld gesendet.
    for (const tag of metadata.tags ?? []) {
      form.append("tags", String(tag));
    }

    const response = await this.request("/api/documents/post_document/", {
      method: "POST",
      body: form,
    });

    const taskId = (await response.json()) as unknown;
    if (typeof taskId !== "string" || taskId.length === 0) {
      throw new PaperlessError(
        `Unerwartete Antwort auf den Upload: ${JSON.stringify(taskId)}`,
        response.status,
        "",
      );
    }
    return taskId;
  }

  async task(taskId: string): Promise<PaperlessTask | undefined> {
    const response = await this.request(
      `/api/tasks/?task_id=${encodeURIComponent(taskId)}`,
    );
    const body = (await response.json()) as Page<PaperlessTask> | PaperlessTask[];
    // Defensiv: ältere Stände liefern hier ein nacktes Array statt einer Seite.
    const results = Array.isArray(body) ? body : body.results;
    return results[0];
  }

  /**
   * Fragt den Task ab, bis er fertig ist. Gibt nach Ablauf von `timeoutMs`
   * ein Timeout-Ergebnis zurück, statt zu werfen — der Scan ist dann noch da
   * und die Datei darf nicht gelöscht werden.
   */
  async waitForTask(
    taskId: string,
    options: {
      timeoutMs?: number;
      intervalMs?: number;
      sleep?: (ms: number) => Promise<void>;
      now?: () => number;
    } = {},
  ): Promise<UploadOutcome> {
    const timeoutMs = options.timeoutMs ?? 180_000;
    const intervalMs = options.intervalMs ?? 1_500;
    const sleep = options.sleep ?? defaultSleep;
    const now = options.now ?? (() => Date.now());

    const deadline = now() + timeoutMs;

    for (;;) {
      const task = await this.task(taskId);

      if (task && FINAL_STATUSES.includes(task.status)) {
        return describeTask(task);
      }

      if (now() >= deadline) {
        return {
          kind: "timeout",
          message:
            "Paperless hat den Import nicht innerhalb der Wartezeit abgeschlossen. " +
            "Der Scan bleibt erhalten.",
        };
      }

      await sleep(intervalMs);
    }
  }

  /** Link ins Paperless-Web-UI für ein importiertes Dokument. */
  static documentUrl(publicBaseUrl: string, documentId: number): string {
    return `${publicBaseUrl.replace(/\/+$/, "")}/documents/${documentId}/details`;
  }
}

/** Übersetzt einen abgeschlossenen Task in das, was die Oberfläche anzeigt. */
export function describeTask(task: PaperlessTask): UploadOutcome {
  const data = task.result_data ?? {};

  if (task.status === "success") {
    const documentId = data.document_id ?? task.related_document_ids?.[0];
    if (documentId == null) {
      return {
        kind: "failure",
        message: "Paperless meldet Erfolg, nennt aber kein Dokument.",
      };
    }
    return { kind: "success", documentId };
  }

  if (task.status === "revoked") {
    return { kind: "failure", message: "Der Import wurde abgebrochen." };
  }

  // Duplikat: Paperless erkennt das nur, wenn PAPERLESS_CONSUMER_DELETE_DUPLICATES
  // gesetzt ist — sonst wird dieselbe Datei ein zweites Mal importiert.
  if (data.duplicate_of != null) {
    const trashHint = data.duplicate_in_trash
      ? " Das vorhandene Dokument liegt im Papierkorb."
      : "";
    return {
      kind: "duplicate",
      message: `Dieses Dokument gibt es schon (Nr. ${data.duplicate_of}).${trashHint}`,
      duplicateOf: data.duplicate_of,
    };
  }

  return {
    kind: "failure",
    message: data.error_message?.trim() || "Der Import ist fehlgeschlagen.",
  };
}

function pickNamed(items: NamedItem[]): NamedItem[] {
  return items.map(({ id, name }) => ({ id, name }));
}

function describeHttpError(status: number, body: string): string {
  if (status === 401 || status === 403) {
    return "Paperless hat das Token abgelehnt. Stimmt der Eintrag in PAPERLESS_ACCOUNTS?";
  }
  const snippet = body.slice(0, 300).trim();
  return snippet
    ? `Paperless antwortete mit HTTP ${status}: ${snippet}`
    : `Paperless antwortete mit HTTP ${status}.`;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
