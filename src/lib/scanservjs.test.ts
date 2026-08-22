import { describe, expect, it, vi } from "vitest";
import {
  encodeFileName,
  humanizeLabel,
  isPdfPipeline,
  ScanservjsClient,
  ScanservjsError,
} from "./scanservjs";

function fetchQueue(responses: Response[]) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const impl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const next = responses.shift();
    if (!next) throw new Error(`Unerwarteter fetch: ${String(input)}`);
    return next;
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function client(fetchImpl: typeof fetch) {
  return new ScanservjsClient({ baseUrl: "http://scanservjs:8080/", fetchImpl });
}

/** Auszug einer echten Antwort des Containers (scanservjs 3.3.0). */
const FILE_INFO = {
  fullname: "data/output/scan_2026-08-21 23.36.01.pdf",
  extension: ".pdf",
  lastModified: "2026-08-21T23:36:01.602Z",
  size: 8443,
  sizeString: "8 KB",
  isDirectory: false,
  name: "scan_2026-08-21 23.36.01.pdf",
  path: "data/output",
};

describe("ScanservjsClient — Kontext", () => {
  it("ruft /api/v1/context auf und schneidet den Basis-Schrägstrich ab", async () => {
    const { impl, calls } = fetchQueue([
      json({ version: "3.3.0", devices: [], paperSizes: [], actions: [] }),
    ]);

    const context = await client(impl).context();

    expect(context.version).toBe("3.3.0");
    expect(calls[0].url).toBe("http://scanservjs:8080/api/v1/context");
  });

  it("leert den Gerätecache per DELETE", async () => {
    const { impl, calls } = fetchQueue([json({})]);
    await client(impl).resetContext();
    expect(calls[0].init?.method).toBe("DELETE");
  });
});

describe("ScanservjsClient.scan", () => {
  it("setzt batch 'none' und index 1, wenn nichts angegeben ist", async () => {
    const { impl, calls } = fetchQueue([json({ file: FILE_INFO })]);

    const response = await client(impl).scan({ params: { deviceId: "test:0" } });

    expect(response.file?.name).toBe("scan_2026-08-21 23.36.01.pdf");
    const body = JSON.parse(String(calls[0].init?.body));
    // index beginnt bei 1 — index 0 löst in scanservjs gar keinen Scan aus.
    expect(body).toMatchObject({ batch: "none", index: 1 });
    expect(calls[0].init?.method).toBe("POST");
  });

  it("reicht Geräteparameter und Pipeline unverändert durch", async () => {
    const { impl, calls } = fetchQueue([json({ file: FILE_INFO })]);

    await client(impl).scan({
      params: { deviceId: "test:0", resolution: 300, mode: "Gray", source: "ADF" },
      pipeline: "PDF (JPG | @:pipeline.high-quality)",
      filters: ["filter.auto-level"],
    });

    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.params).toEqual({
      deviceId: "test:0",
      resolution: 300,
      mode: "Gray",
      source: "ADF",
    });
    expect(body.pipeline).toBe("PDF (JPG | @:pipeline.high-quality)");
    expect(body.filters).toEqual(["filter.auto-level"]);
  });

  it("zeigt die Meldung von scanservjs, wenn ein Parameter abgelehnt wird", async () => {
    const { impl } = fetchQueue([
      json({ message: "Invalid --mode: 'Quatsch' not in 'Gray,Color'", code: -1 }, 500),
    ]);

    await expect(
      client(impl).scan({ params: { deviceId: "test:0", mode: "Quatsch" } }),
    ).rejects.toThrow("Invalid --mode: 'Quatsch' not in 'Gray,Color'");
  });

  it("kommt auch mit einer Fehlerantwort ohne JSON zurecht", async () => {
    const { impl } = fetchQueue([new Response("Bad Gateway", { status: 502 })]);
    await expect(
      client(impl).scan({ params: { deviceId: "test:0" } }),
    ).rejects.toMatchObject({ name: "ScanservjsError", status: 502 });
  });

  it("liefert einen ScanservjsError-Typ", async () => {
    const { impl } = fetchQueue([json({ message: "Device nope:9 not found" }, 500)]);
    await expect(
      client(impl).scan({ params: { deviceId: "nope:9" } }),
    ).rejects.toBeInstanceOf(ScanservjsError);
  });
});

describe("ScanservjsClient — Dateien", () => {
  it("listet Dateien", async () => {
    const { impl } = fetchQueue([json([FILE_INFO])]);
    const files = await client(impl).files();
    expect(files).toHaveLength(1);
    expect(files[0].extension).toBe(".pdf");
  });

  it("kodiert das Leerzeichen im Dateinamen für die URL", async () => {
    const { impl, calls } = fetchQueue([
      new Response(new Blob(["pdf"]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      }),
    ]);

    const { contentType } = await client(impl).file("scan_2026-08-21 23.36.01.pdf");

    expect(contentType).toBe("application/pdf");
    expect(calls[0].url).toBe(
      "http://scanservjs:8080/api/v1/files/scan_2026-08-21%2023.36.01.pdf",
    );
  });

  it("holt das Vorschaubild unter /thumbnail", async () => {
    const { impl, calls } = fetchQueue([
      new Response(new Blob(["jpg"]), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      }),
    ]);

    await client(impl).thumbnail("scan_2026-08-21 23.36.01.pdf");
    expect(calls[0].url).toMatch(/scan_2026-08-21%2023\.36\.01\.pdf\/thumbnail$/);
  });

  it("löscht eine Datei", async () => {
    const { impl, calls } = fetchQueue([json({ ...FILE_INFO, deleted: true })]);
    await client(impl).deleteFile("scan_2026-08-21 23.36.01.pdf");
    expect(calls[0].init?.method).toBe("DELETE");
  });
});

describe("encodeFileName", () => {
  it("kodiert Leerzeichen und Schrägstriche", () => {
    expect(encodeFileName("scan_2026-08-21 23.36.01.pdf")).toBe(
      "scan_2026-08-21%2023.36.01.pdf",
    );
    expect(encodeFileName("../../etc/passwd")).not.toContain("/");
  });
});

describe("humanizeLabel", () => {
  it("ersetzt die i18n-Platzhalter durch deutsche Wörter", () => {
    expect(humanizeLabel("PDF (JPG | @:pipeline.high-quality)")).toBe(
      "PDF (JPG | hohe Qualität)",
    );
    expect(humanizeLabel("@:pipeline.ocr | @:pipeline.text-file")).toBe(
      "Texterkennung | Textdatei",
    );
    expect(humanizeLabel("A4 (@:paper-size.portrait)")).toBe("A4 (Hochformat)");
  });

  it("lässt Text ohne Platzhalter unverändert", () => {
    expect(humanizeLabel("PNG")).toBe("PNG");
  });

  it("gibt unbekannte Schlüssel wenigstens lesbar aus", () => {
    expect(humanizeLabel("@:pipeline.gibt-es-nicht")).toBe("pipeline.gibt-es-nicht");
  });
});

describe("isPdfPipeline", () => {
  it("erkennt die PDF-Pipelines", () => {
    expect(isPdfPipeline("PDF (JPG | @:pipeline.high-quality)")).toBe(true);
    expect(isPdfPipeline("PDF (TIF | @:pipeline.uncompressed)")).toBe(true);
  });

  it("erkennt Nicht-PDF-Pipelines", () => {
    expect(isPdfPipeline("JPG | @:pipeline.high-quality")).toBe(false);
    expect(isPdfPipeline("PNG")).toBe(false);
    // Die OCR-Variante beginnt nicht mit PDF und wird bewusst nicht bevorzugt.
    expect(isPdfPipeline("@:pipeline.ocr | PDF (JPG | @:pipeline.high-quality)")).toBe(
      false,
    );
  });
});
