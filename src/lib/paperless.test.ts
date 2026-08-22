import { describe, expect, it, vi } from "vitest";
import {
  describeTask,
  PaperlessClient,
  PaperlessError,
  type PaperlessTask,
} from "./paperless";

/** Baut ein fetch, das der Reihe nach die übergebenen Antworten liefert. */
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

function page<T>(results: T[], next: string | null = null) {
  return { count: results.length, next, previous: null, results };
}

function client(fetchImpl: typeof fetch) {
  return new PaperlessClient({
    baseUrl: "http://paperless:8000",
    token: "geheim",
    fetchImpl,
  });
}

describe("PaperlessClient — Listen", () => {
  it("schickt den Token als Authorization-Header", async () => {
    const { impl, calls } = fetchQueue([json(page([{ id: 1, name: "Steuer" }]))]);
    await client(impl).tags();

    const headers = new Headers(calls[0].init?.headers);
    expect(headers.get("Authorization")).toBe("Token geheim");
  });

  it("folgt der Paginierung bis zum Ende", async () => {
    const { impl, calls } = fetchQueue([
      json(page([{ id: 1, name: "A" }], "http://egal/api/tags/?page=2")),
      json(page([{ id: 2, name: "B" }], "http://egal/api/tags/?page=3")),
      json(page([{ id: 3, name: "C" }], null)),
    ]);

    const tags = await client(impl).tags();

    expect(tags).toEqual([
      { id: 1, name: "A" },
      { id: 2, name: "B" },
      { id: 3, name: "C" },
    ]);
    expect(calls).toHaveLength(3);
    // Die Seitennummer wird selbst hochgezählt, der next-Link nicht verfolgt.
    expect(calls[1].url).toContain("page=2");
    expect(calls[1].url).toContain("paperless:8000");
  });

  it("reduziert Listeneinträge auf id und name", async () => {
    const { impl } = fetchQueue([
      json(page([{ id: 7, name: "Steuer", color: "#fff", owner: 3, slug: "steuer" }])),
    ]);
    expect(await client(impl).tags()).toEqual([{ id: 7, name: "Steuer" }]);
  });

  it("holt alle drei Listen für die Metadaten", async () => {
    const { impl } = fetchQueue([
      json(page([{ id: 1, name: "Steuer" }])),
      json(page([{ id: 2, name: "Rechnung" }])),
      json(page([{ id: 3, name: "Stadtwerke" }])),
    ]);

    const metadata = await client(impl).metadata();
    expect(metadata.tags).toHaveLength(1);
    expect(metadata.documentTypes).toHaveLength(1);
    expect(metadata.correspondents).toHaveLength(1);
  });

  it("übersetzt 401 in einen Hinweis auf das Token", async () => {
    const { impl } = fetchQueue([json({ detail: "Invalid token." }, 401)]);
    await expect(client(impl).tags()).rejects.toThrow(/Token abgelehnt/);
  });

  it("gibt den Statuscode im Fehler weiter", async () => {
    const { impl } = fetchQueue([new Response("kaputt", { status: 500 })]);
    await expect(client(impl).tags()).rejects.toMatchObject({
      name: "PaperlessError",
      status: 500,
    });
  });
});

describe("PaperlessClient — Upload", () => {
  it("baut das Multipart-Formular und gibt die Task-UUID zurück", async () => {
    const { impl, calls } = fetchQueue([json("abc-uuid")]);

    const taskId = await client(impl).uploadDocument(
      new Blob(["pdf"], { type: "application/pdf" }),
      "scan_2026-08-22 01.30.05.pdf",
      {
        title: "Stromrechnung",
        created: "2026-08-22",
        correspondent: 4,
        documentType: 2,
        tags: [1, 5],
      },
    );

    expect(taskId).toBe("abc-uuid");

    const form = calls[0].init?.body as FormData;
    expect(form.get("title")).toBe("Stromrechnung");
    expect(form.get("created")).toBe("2026-08-22");
    expect(form.get("correspondent")).toBe("4");
    expect(form.get("document_type")).toBe("2");
    // Mehrere Tags werden als wiederholtes Feld übertragen.
    expect(form.getAll("tags")).toEqual(["1", "5"]);
    expect((form.get("document") as File).name).toBe("scan_2026-08-22 01.30.05.pdf");
  });

  it("sendet kein owner-Feld — den setzt Paperless aus dem Token", async () => {
    const { impl, calls } = fetchQueue([json("abc-uuid")]);
    await client(impl).uploadDocument(new Blob(["x"]), "s.pdf", { title: "T" });

    const form = calls[0].init?.body as FormData;
    expect(form.has("owner")).toBe(false);
  });

  it("lässt leere Metadatenfelder weg", async () => {
    const { impl, calls } = fetchQueue([json("abc-uuid")]);
    await client(impl).uploadDocument(new Blob(["x"]), "s.pdf", {
      correspondent: null,
      documentType: null,
      tags: [],
    });

    const form = calls[0].init?.body as FormData;
    expect(form.has("correspondent")).toBe(false);
    expect(form.has("document_type")).toBe(false);
    expect(form.getAll("tags")).toEqual([]);
  });

  it("wirft, wenn die Antwort keine UUID ist", async () => {
    const { impl } = fetchQueue([json({ nicht: "erwartet" })]);
    await expect(
      client(impl).uploadDocument(new Blob(["x"]), "s.pdf"),
    ).rejects.toThrow(PaperlessError);
  });
});

describe("describeTask", () => {
  const base: PaperlessTask = { id: 1, task_id: "u", status: "success" };

  it("erkennt Erfolg über result_data.document_id", () => {
    expect(describeTask({ ...base, result_data: { document_id: 12 } })).toEqual({
      kind: "success",
      documentId: 12,
    });
  });

  it("fällt bei Erfolg auf related_document_ids zurück", () => {
    expect(describeTask({ ...base, related_document_ids: [9] })).toEqual({
      kind: "success",
      documentId: 9,
    });
  });

  it("erkennt ein Duplikat und nennt die vorhandene Nummer", () => {
    const outcome = describeTask({
      ...base,
      status: "failure",
      result_data: { duplicate_of: 2, duplicate_in_trash: false },
      related_document_ids: [2],
    });
    expect(outcome.kind).toBe("duplicate");
    expect(outcome).toMatchObject({ duplicateOf: 2 });
    expect(outcome.kind === "duplicate" && outcome.message).toMatch(/schon \(Nr\. 2\)/);
  });

  it("weist auf den Papierkorb hin, wenn das Original dort liegt", () => {
    const outcome = describeTask({
      ...base,
      status: "failure",
      result_data: { duplicate_of: 2, duplicate_in_trash: true },
    });
    expect(outcome.kind === "duplicate" && outcome.message).toMatch(/Papierkorb/);
  });

  it("nimmt bei sonstigen Fehlern error_message", () => {
    const outcome = describeTask({
      ...base,
      status: "failure",
      result_data: {
        error_type: "ConsumerError",
        error_message: "broken.pdf: InputFileError",
        traceback: "…",
      },
    });
    expect(outcome).toEqual({ kind: "failure", message: "broken.pdf: InputFileError" });
  });

  it("hat eine Meldung, auch wenn Paperless keine liefert", () => {
    const outcome = describeTask({ ...base, status: "failure", result_data: {} });
    expect(outcome.kind).toBe("failure");
    expect(outcome.kind === "failure" && outcome.message).toBeTruthy();
  });

  it("behandelt revoked als Abbruch", () => {
    expect(describeTask({ ...base, status: "revoked" })).toMatchObject({
      kind: "failure",
    });
  });

  it("meldet Erfolg ohne Dokument als Fehler", () => {
    expect(describeTask({ ...base, result_data: {} })).toMatchObject({
      kind: "failure",
    });
  });
});

describe("PaperlessClient.waitForTask", () => {
  const sleep = () => Promise.resolve();

  it("wartet über pending und started hinweg bis success", async () => {
    const { impl, calls } = fetchQueue([
      json(page([{ id: 1, task_id: "u", status: "pending" }])),
      json(page([{ id: 1, task_id: "u", status: "started" }])),
      json(page([{ id: 1, task_id: "u", status: "success", result_data: { document_id: 5 } }])),
    ]);

    const outcome = await client(impl).waitForTask("u", { sleep });

    expect(outcome).toEqual({ kind: "success", documentId: 5 });
    expect(calls).toHaveLength(3);
  });

  it("wartet auch, solange der Task noch gar nicht sichtbar ist", async () => {
    const { impl } = fetchQueue([
      json(page([])),
      json(page([{ id: 1, task_id: "u", status: "success", result_data: { document_id: 1 } }])),
    ]);
    expect(await client(impl).waitForTask("u", { sleep })).toMatchObject({
      kind: "success",
    });
  });

  it("gibt bei Zeitüberschreitung ein Timeout zurück, statt zu werfen", async () => {
    const { impl } = fetchQueue([
      json(page([{ id: 1, task_id: "u", status: "started" }])),
      json(page([{ id: 1, task_id: "u", status: "started" }])),
    ]);

    let clock = 0;
    const outcome = await client(impl).waitForTask("u", {
      sleep,
      timeoutMs: 1000,
      now: () => (clock += 900),
    });

    expect(outcome.kind).toBe("timeout");
    expect(outcome.kind === "timeout" && outcome.message).toMatch(/bleibt erhalten/);
  });

  it("kommt auch mit einem nackten Array als Task-Antwort zurecht", async () => {
    const { impl } = fetchQueue([
      json([{ id: 1, task_id: "u", status: "success", result_data: { document_id: 3 } }]),
    ]);
    expect(await client(impl).waitForTask("u", { sleep })).toEqual({
      kind: "success",
      documentId: 3,
    });
  });
});

describe("PaperlessClient.documentUrl", () => {
  it("baut den Link ins Web-UI", () => {
    expect(PaperlessClient.documentUrl("https://p.example.org/", 12)).toBe(
      "https://p.example.org/documents/12/details",
    );
  });
});
