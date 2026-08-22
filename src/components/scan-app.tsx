"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, LogOut, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AccountGate } from "@/components/account-gate";
import { MetadataForm, type MetadataDraft } from "@/components/metadata-form";
import { PendingScans } from "@/components/pending-scans";
import { ScanPanel } from "@/components/scan-panel";
import { StatusBanner } from "@/components/status-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { PublicAccount } from "@/lib/accounts";
import type { SourceNameMap } from "@/lib/source-names";
import {
  deleteScan,
  fetchMetadata,
  fetchPendingFiles,
  fetchScannerContext,
  fetchUploadState,
  resetScannerContext,
  runScan,
  startUpload,
  thumbnailUrl,
  type UploadState,
} from "@/lib/api-client";
import { isSuggestedTitle, suggestTitle, todayIso } from "@/lib/format";
import type { Metadata } from "@/lib/paperless";
import type { ScanContext, ScanFileInfo, ScanRequest } from "@/lib/scanservjs";
import { IDLE_TIMEOUT_MS } from "@/lib/session";
import { useAccountSession } from "@/lib/use-session";

const POLL_INTERVAL_MS = 1500;

function emptyDraft(): MetadataDraft {
  const created = todayIso();
  return {
    title: suggestTitle(created, null),
    created,
    documentType: null,
    correspondent: null,
    tags: [],
  };
}

export function ScanApp({
  accounts,
  sourceNames,
}: {
  accounts: PublicAccount[];
  sourceNames: SourceNameMap;
}) {
  const { accountId, select, leave, touch } = useAccountSession();

  const [context, setContext] = useState<ScanContext | null>(null);
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [pending, setPending] = useState<ScanFileInfo[]>([]);

  const [scanning, setScanning] = useState(false);
  const [current, setCurrent] = useState<ScanFileInfo | null>(null);
  const [draft, setDraft] = useState<MetadataDraft>(emptyDraft);
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [busyFile, setBusyFile] = useState<string | null>(null);

  const account = accounts.find((entry) => entry.id === accountId) ?? null;

  // --- Sitzung: jede Bedienung frischt den Zeitstempel auf ------------------

  useEffect(() => {
    if (!accountId) return;

    const events = ["pointerdown", "keydown"] as const;
    for (const event of events) window.addEventListener(event, touch);
    return () => {
      for (const event of events) window.removeEventListener(event, touch);
    };
  }, [accountId, touch]);

  const leaveAccount = () => {
    leave();
    setCurrent(null);
    setUpload(null);
    setMetadata(null);
    setDraft(emptyDraft());
  };

  // --- Daten laden ---------------------------------------------------------

  const reloadPending = useCallback(async () => {
    try {
      setPending(await fetchPendingFiles());
    } catch (error) {
      toast.error(message(error));
    }
  }, []);

  useEffect(() => {
    if (!accountId) return;

    let cancelled = false;

    fetchScannerContext()
      .then((value) => !cancelled && setContext(value))
      .catch((error) => !cancelled && toast.error(message(error)));

    fetchMetadata(accountId)
      .then((value) => !cancelled && setMetadata(value))
      .catch((error) => !cancelled && toast.error(message(error)));

    fetchPendingFiles()
      .then((value) => !cancelled && setPending(value))
      .catch((error) => !cancelled && toast.error(message(error)));

    return () => {
      cancelled = true;
    };
  }, [accountId]);

  /**
   * Übernimmt eine Änderung am Formular und zieht dabei den Titelvorschlag
   * nach — aber nur, solange der Titel noch der Vorschlag ist. Was von Hand
   * eingetippt wurde, bleibt stehen.
   */
  const updateDraft = useCallback((patch: Partial<MetadataDraft>) => {
    setDraft((before) => {
      const next = { ...before, ...patch };

      const touchesTitle = "created" in patch || "documentType" in patch;
      const titleWasSuggested = isSuggestedTitle(
        before.title,
        before.created,
        before.documentType?.name,
      );

      if (touchesTitle && titleWasSuggested && !("title" in patch)) {
        next.title = suggestTitle(next.created, next.documentType?.name);
      }

      return next;
    });
  }, []);

  // --- Scannen -------------------------------------------------------------

  const onScan = async (request: ScanRequest) => {
    setScanning(true);
    setUpload(null);
    try {
      const file = await runScan(request);
      setCurrent(file);
      setDraft(emptyDraft());
      void reloadPending();
    } catch (error) {
      toast.error(message(error));
    } finally {
      setScanning(false);
    }
  };

  // --- Senden --------------------------------------------------------------

  const onSend = async () => {
    if (!current || !accountId) return;

    setUpload({ state: "pending" });

    try {
      const { taskId } = await startUpload(accountId, current.name, {
        title: draft.title.trim() || undefined,
        created: draft.created || undefined,
        correspondent: draft.correspondent?.id ?? null,
        documentType: draft.documentType?.id ?? null,
        tags: draft.tags.map((tag) => tag.id),
      });

      await pollUntilDone(accountId, taskId, current.name, setUpload);
    } catch (error) {
      setUpload({ state: "failure", message: message(error) });
    } finally {
      void reloadPending();
    }
  };

  const nextScan = () => {
    setCurrent(null);
    setUpload(null);
    setDraft(emptyDraft());
  };

  const onDeleteFile = async (file: ScanFileInfo) => {
    setBusyFile(file.name);
    try {
      await deleteScan(file.name);
      if (current?.name === file.name) nextScan();
      await reloadPending();
    } catch (error) {
      toast.error(message(error));
    } finally {
      setBusyFile(null);
    }
  };

  const onReloadDevices = async () => {
    try {
      await resetScannerContext();
      setContext(await fetchScannerContext());
      toast.success("Geräteliste neu eingelesen.");
    } catch (error) {
      toast.error(message(error));
    }
  };

  // --- Darstellung ---------------------------------------------------------

  const sending = upload?.state === "pending" || upload?.state === "started";
  const imported = upload?.state === "success";

  const others = useMemo(
    () => pending.filter((file) => file.name !== current?.name),
    [pending, current],
  );

  if (!account) {
    return <AccountGate accounts={accounts} onSelect={select} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs">Angemeldet als</p>
          <p className="truncate font-medium">{account.label}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={leaveAccount}>
          <LogOut /> Wechseln
        </Button>
      </header>

      {!current ? (
        <>
          {context ? (
            <ScanPanel
              context={context}
              sourceNames={sourceNames}
              busy={scanning}
              onScan={onScan}
              onReloadDevices={onReloadDevices}
            />
          ) : (
            <Skeleton className="h-56 w-full rounded-xl" />
          )}

          <PendingScans
            files={pending}
            busyFile={busyFile}
            onPick={(file) => {
              setCurrent(file);
              setUpload(null);
              setDraft(emptyDraft());
            }}
            onDelete={onDeleteFile}
          />
        </>
      ) : (
        <div className="space-y-5">
          <div className="flex gap-4">
            <Image
              src={thumbnailUrl(current.name)}
              alt="Vorschau des Scans"
              width={96}
              height={136}
              unoptimized
              className="h-34 w-24 shrink-0 rounded-lg border bg-muted object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm font-medium">{current.name}</p>
              <p className="text-muted-foreground text-xs">{current.sizeString}</p>
              {!sending && !imported && (
                <Button variant="ghost" size="sm" className="px-1" onClick={nextScan}>
                  <ArrowLeft /> Verwerfen und neu scannen
                </Button>
              )}
            </div>
          </div>

          <StatusBanner state={upload} />

          {imported ? (
            <div className="flex gap-2">
              <Button className="flex-1" onClick={nextScan}>
                Nächster Scan
              </Button>
            </div>
          ) : (
            <>
              {metadata ? (
                <MetadataForm
                  metadata={metadata}
                  draft={draft}
                  disabled={sending}
                  onChange={updateDraft}
                />
              ) : (
                <Skeleton className="h-72 w-full rounded-xl" />
              )}

              <div className="flex gap-2">
                <Button
                  size="lg"
                  className="h-14 flex-1 text-base"
                  disabled={sending || !metadata}
                  onClick={onSend}
                >
                  {sending ? <Spinner /> : <Send />}
                  {sending ? "Wird gesendet …" : "An Paperless senden"}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-14"
                  aria-label="Scan löschen"
                  disabled={sending}
                  onClick={() => onDeleteFile(current)}
                >
                  <Trash2 />
                </Button>
              </div>
            </>
          )}

          {others.length > 0 && !sending && (
            <PendingScans
              files={others}
              busyFile={busyFile}
              onPick={(file) => {
                setCurrent(file);
                setUpload(null);
                setDraft(emptyDraft());
              }}
              onDelete={onDeleteFile}
            />
          )}
        </div>
      )}

      <p className="text-muted-foreground pt-2 text-center text-xs">
        Kontowahl endet nach {IDLE_TIMEOUT_MS / 60_000} Minuten ohne Bedienung.
      </p>
    </div>
  );
}

/**
 * Fragt den Import im Takt ab. Bewusst im Browser und nicht im Route Handler:
 * ein minutenlang offener Request übersteht weder Bildschirmsperre noch
 * einen Wechsel von WLAN auf Mobilfunk.
 */
async function pollUntilDone(
  accountId: string,
  taskId: string,
  file: string,
  onState: (state: UploadState) => void,
): Promise<void> {
  for (;;) {
    const state = await fetchUploadState(accountId, taskId, file);
    onState(state);
    if (state.state !== "pending" && state.state !== "started") return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Unbekannter Fehler.";
}
