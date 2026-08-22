"use client";

import type { Metadata, UploadMetadata } from "./paperless";
import type { ScanContext, ScanFileInfo, ScanRequest } from "./scanservjs";

/** Zugriff auf die eigenen Route Handler. Tokens sieht der Browser nie. */

export type UploadState =
  | { state: "pending" }
  | { state: "started" }
  | { state: "success"; documentId: number; documentUrl: string; cleanupWarning?: string }
  | { state: "duplicate"; message: string }
  | { state: "failure"; message: string }
  | { state: "timeout"; message: string };

async function call<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, { ...init, cache: "no-store" });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Der Server antwortete mit HTTP ${response.status}.`);
  }

  return (await response.json()) as T;
}

export function fetchScannerContext(): Promise<ScanContext> {
  return call<ScanContext>("/api/scanner/context");
}

export function resetScannerContext(): Promise<{ ok: true }> {
  return call<{ ok: true }>("/api/scanner/context", { method: "DELETE" });
}

export function fetchMetadata(accountId: string): Promise<Metadata> {
  return call<Metadata>(`/api/metadata?account=${encodeURIComponent(accountId)}`);
}

export function fetchPendingFiles(): Promise<ScanFileInfo[]> {
  return call<ScanFileInfo[]>("/api/files");
}

export function runScan(request: ScanRequest): Promise<ScanFileInfo> {
  return call<ScanFileInfo>("/api/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

export function deleteScan(name: string): Promise<{ ok: true }> {
  return call<{ ok: true }>(`/api/files/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
}

export function thumbnailUrl(name: string): string {
  return `/api/files/${encodeURIComponent(name)}/thumbnail`;
}

export function startUpload(
  accountId: string,
  file: string,
  metadata: UploadMetadata,
): Promise<{ taskId: string }> {
  return call<{ taskId: string }>("/api/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account: accountId, file, metadata }),
  });
}

export function fetchUploadState(
  accountId: string,
  taskId: string,
  file: string,
): Promise<UploadState> {
  const query = new URLSearchParams({ account: accountId, task: taskId, file });
  return call<UploadState>(`/api/upload/status?${query}`);
}
