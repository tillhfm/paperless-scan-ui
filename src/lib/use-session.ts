"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  clearSession,
  readSession,
  STORAGE_KEY,
  writeSession,
  type StoredSession,
} from "./session";

/**
 * Die Kontowahl als externer Speicher.
 *
 * sessionStorage gibt es beim Rendern auf dem Server nicht, und der Wert kann
 * sich ohne Zutun von React ändern (Verfall, anderer Tab). Genau dafür ist
 * useSyncExternalStore da — ein useEffect, der beim Mounten setState aufruft,
 * würde eine zusätzliche Renderrunde und eine Hydrations-Abweichung erzeugen.
 */

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Ein zweiter Tab derselben Sitzung schreibt denselben Schlüssel.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Muss billig und referenziell stabil sein — darum der rohe String. */
function getSnapshot(): string | null {
  return window.sessionStorage.getItem(STORAGE_KEY);
}

function getServerSnapshot(): string | null {
  return null;
}

/** Wirft eine abgelaufene Wahl weg und benachrichtigt die Abonnenten. */
function prune(): void {
  const before = window.sessionStorage.getItem(STORAGE_KEY);
  readSession(window.sessionStorage);
  if (window.sessionStorage.getItem(STORAGE_KEY) !== before) emit();
}

export type AccountSession = {
  accountId: string | null;
  select: (accountId: string) => void;
  leave: () => void;
  /** Zeitstempel auffrischen — bei jeder Bedienung. */
  touch: () => void;
};

export function useAccountSession(): AccountSession {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const session = useMemo<StoredSession | null>(() => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as StoredSession;
      return typeof parsed?.accountId === "string" ? parsed : null;
    } catch {
      return null;
    }
  }, [raw]);

  const accountId = session?.accountId ?? null;

  const select = useCallback((id: string) => {
    writeSession(window.sessionStorage, id);
    emit();
  }, []);

  const leave = useCallback(() => {
    clearSession(window.sessionStorage);
    emit();
  }, []);

  const touch = useCallback(() => {
    const current = readSession(window.sessionStorage);
    if (current) writeSession(window.sessionStorage, current.accountId);
  }, []);

  // Verfall prüfen: beim Start, bei jeder Bedienung von außen und regelmäßig.
  useEffect(() => {
    prune();
    if (!accountId) return;

    const onVisible = () => {
      if (document.visibilityState === "visible") prune();
    };

    document.addEventListener("visibilitychange", onVisible);
    // iOS holt die Seite aus dem bfcache zurück; dabei kommt zuverlässig
    // pageshow, visibilitychange nicht immer.
    window.addEventListener("pageshow", prune);
    const timer = window.setInterval(prune, 30_000);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", prune);
      window.clearInterval(timer);
    };
  }, [accountId]);

  return { accountId, select, leave, touch };
}
