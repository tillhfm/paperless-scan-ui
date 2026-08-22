import { beforeEach, describe, expect, it } from "vitest";
import {
  clearSession,
  IDLE_TIMEOUT_MS,
  isExpired,
  msUntilExpiry,
  readSession,
  writeSession,
  type SessionStore,
} from "./session";

function memoryStore(initial: Record<string, string> = {}): SessionStore & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

const KEY = "paperless-scan-ui.account";

describe("writeSession / readSession", () => {
  let store: ReturnType<typeof memoryStore>;

  beforeEach(() => {
    store = memoryStore();
  });

  it("legt die Wahl mit Zeitstempel ab und liest sie zurück", () => {
    writeSession(store, "bruno", 1000);
    expect(readSession(store, 1000)).toEqual({ accountId: "bruno", lastActive: 1000 });
  });

  it("gibt null zurück, wenn nichts gespeichert ist", () => {
    expect(readSession(store)).toBeNull();
  });

  it("liefert die Wahl kurz vor Ablauf noch", () => {
    writeSession(store, "bruno", 0);
    expect(readSession(store, IDLE_TIMEOUT_MS - 1)?.accountId).toBe("bruno");
  });

  it("verwirft die Wahl nach fünf Minuten Untätigkeit", () => {
    writeSession(store, "bruno", 0);
    expect(readSession(store, IDLE_TIMEOUT_MS)).toBeNull();
    expect(store.data[KEY]).toBeUndefined();
  });

  it("verwirft kaputte Einträge", () => {
    store.setItem(KEY, "kein json");
    expect(readSession(store)).toBeNull();
    expect(store.data[KEY]).toBeUndefined();
  });

  it("verwirft Einträge mit falschen Feldern", () => {
    store.setItem(KEY, JSON.stringify({ accountId: 7 }));
    expect(readSession(store)).toBeNull();
  });

  it("verwirft einen Eintrag aus der Zukunft (Uhr verstellt)", () => {
    writeSession(store, "bruno", 10_000);
    expect(readSession(store, 5_000)).toBeNull();
  });

  it("clearSession entfernt die Wahl", () => {
    writeSession(store, "bruno", 0);
    clearSession(store);
    expect(readSession(store, 0)).toBeNull();
  });
});

describe("isExpired / msUntilExpiry", () => {
  const session = { accountId: "bruno", lastActive: 0 };

  it("rechnet die Restzeit aus", () => {
    expect(msUntilExpiry(session, 0)).toBe(IDLE_TIMEOUT_MS);
    expect(msUntilExpiry(session, 60_000)).toBe(IDLE_TIMEOUT_MS - 60_000);
  });

  it("gibt nie eine negative Restzeit", () => {
    expect(msUntilExpiry(session, IDLE_TIMEOUT_MS * 2)).toBe(0);
  });

  it("stimmt mit isExpired überein", () => {
    expect(isExpired(session, IDLE_TIMEOUT_MS - 1)).toBe(false);
    expect(isExpired(session, IDLE_TIMEOUT_MS)).toBe(true);
  });
});
