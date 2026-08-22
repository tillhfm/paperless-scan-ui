import { describe, expect, it } from "vitest";
import {
  AccountsConfigError,
  findAccount,
  parseAccounts,
  toPublicAccounts,
} from "./accounts";

const valid = '[{"id":"bruno","label":"Bruno","token":"abc123"}]';

describe("parseAccounts", () => {
  it("liest eine gültige Konfiguration", () => {
    expect(parseAccounts(valid)).toEqual([
      { id: "bruno", label: "Bruno", token: "abc123" },
    ]);
  });

  it("meckert bei fehlender Variable", () => {
    expect(() => parseAccounts(undefined)).toThrow(AccountsConfigError);
    expect(() => parseAccounts("   ")).toThrow(/nicht gesetzt/);
  });

  it("meckert bei kaputtem JSON und nennt den Grund", () => {
    expect(() => parseAccounts("[{id:'bruno'}]")).toThrow(/kein gültiges JSON/);
  });

  it("meckert bei einer leeren Liste", () => {
    expect(() => parseAccounts("[]")).toThrow(/mindestens ein Konto/);
  });

  it("meckert bei fehlendem Token", () => {
    expect(() => parseAccounts('[{"id":"bruno","label":"Bruno"}]')).toThrow(
      /0\.token/,
    );
  });

  it("meckert bei einer id mit Großbuchstaben oder Leerzeichen", () => {
    expect(() => parseAccounts('[{"id":"Bruno M","label":"T","token":"x"}]')).toThrow(
      /Kleinbuchstaben/,
    );
  });

  it("meckert bei doppelten ids", () => {
    const raw =
      '[{"id":"bruno","label":"A","token":"x"},{"id":"bruno","label":"B","token":"y"}]';
    expect(() => parseAccounts(raw)).toThrow(/Doppelte Konto-id/);
  });

  it("meckert, wenn ein Objekt statt einer Liste konfiguriert ist", () => {
    expect(() => parseAccounts('{"id":"bruno"}')).toThrow(AccountsConfigError);
  });
});

describe("toPublicAccounts", () => {
  it("entfernt die Tokens", () => {
    const accounts = parseAccounts(valid);
    const publicAccounts = toPublicAccounts(accounts);
    expect(publicAccounts).toEqual([{ id: "bruno", label: "Bruno" }]);
    expect(JSON.stringify(publicAccounts)).not.toContain("abc123");
  });
});

describe("findAccount", () => {
  const accounts = parseAccounts(valid);

  it("findet ein Konto über die id", () => {
    expect(findAccount(accounts, "bruno")?.token).toBe("abc123");
  });

  it("gibt undefined bei unbekannter oder fehlender id", () => {
    expect(findAccount(accounts, "anna")).toBeUndefined();
    expect(findAccount(accounts, null)).toBeUndefined();
  });
});
