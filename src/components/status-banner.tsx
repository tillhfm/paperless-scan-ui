"use client";

import { AlertCircle, CheckCircle2, Clock, CopyX } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import type { UploadState } from "@/lib/api-client";

/** Zeigt, wo der Import gerade steht — bis „Importiert" oder ein Grund dasteht. */
export function StatusBanner({ state }: { state: UploadState | null }) {
  if (!state) return null;

  if (state.state === "pending" || state.state === "started") {
    return (
      <Alert>
        <Spinner />
        <AlertTitle>
          {state.state === "pending" ? "In der Warteschlange …" : "Paperless verarbeitet …"}
        </AlertTitle>
        <AlertDescription>
          Texterkennung kann bei mehrseitigen Dokumenten etwas dauern.
        </AlertDescription>
      </Alert>
    );
  }

  if (state.state === "success") {
    return (
      <Alert>
        <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" />
        <AlertTitle>Importiert</AlertTitle>
        <AlertDescription className="gap-1">
          <a
            href={state.documentUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-4"
          >
            Dokument Nr. {state.documentId} in Paperless öffnen
          </a>
          {state.cleanupWarning && <span>{state.cleanupWarning}</span>}
        </AlertDescription>
      </Alert>
    );
  }

  if (state.state === "duplicate") {
    return (
      <Alert variant="destructive">
        <CopyX />
        <AlertTitle>Nicht importiert — Duplikat</AlertTitle>
        <AlertDescription>
          {state.message} Der Scan bleibt unter „Offene Scans“ liegen.
        </AlertDescription>
      </Alert>
    );
  }

  if (state.state === "timeout") {
    return (
      <Alert>
        <Clock />
        <AlertTitle>Dauert länger als erwartet</AlertTitle>
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>Import fehlgeschlagen</AlertTitle>
      <AlertDescription>{state.message}</AlertDescription>
    </Alert>
  );
}
