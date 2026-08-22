/**
 * Kontowahl im Browser.
 *
 * Die Wahl liegt in sessionStorage und verfällt nach fünf Minuten ohne
 * Bedienung, damit nicht das zuletzt gewählte Konto stehen bleibt, wenn
 * jemand anderes zum Scanner tritt.
 */

export const STORAGE_KEY = "paperless-scan-ui.account";

export const IDLE_TIMEOUT_MS = 5 * 60 * 1000;

export type StoredSession = {
  accountId: string;
  lastActive: number;
};

/** Minimale Sicht auf sessionStorage — so bleibt das Modul testbar. */
export type SessionStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readSession(
  store: SessionStore,
  now: number = Date.now(),
): StoredSession | null {
  const raw = store.getItem(STORAGE_KEY);
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    store.removeItem(STORAGE_KEY);
    return null;
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as StoredSession).accountId !== "string" ||
    typeof (parsed as StoredSession).lastActive !== "number"
  ) {
    store.removeItem(STORAGE_KEY);
    return null;
  }

  const session = parsed as StoredSession;

  if (isExpired(session, now)) {
    store.removeItem(STORAGE_KEY);
    return null;
  }

  return session;
}

export function writeSession(
  store: SessionStore,
  accountId: string,
  now: number = Date.now(),
): StoredSession {
  const session: StoredSession = { accountId, lastActive: now };
  store.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function clearSession(store: SessionStore): void {
  store.removeItem(STORAGE_KEY);
}

export function isExpired(session: StoredSession, now: number = Date.now()): boolean {
  // Eine Uhr, die zurückgesprungen ist, darf keine ewige Sitzung erzeugen.
  const idle = now - session.lastActive;
  return idle >= IDLE_TIMEOUT_MS || idle < 0;
}

/** Millisekunden bis zum Verfall — für den Timer in der Oberfläche. */
export function msUntilExpiry(
  session: StoredSession,
  now: number = Date.now(),
): number {
  return Math.max(0, session.lastActive + IDLE_TIMEOUT_MS - now);
}
