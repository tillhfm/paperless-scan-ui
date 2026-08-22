import { describe, expect, it } from "vitest";
import {
  formatAge,
  formatSize,
  isSuggestedTitle,
  suggestTitle,
  todayIso,
} from "./format";

describe("todayIso", () => {
  it("formatiert als YYYY-MM-DD mit führenden Nullen", () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(todayIso(new Date(2026, 11, 31))).toBe("2026-12-31");
  });
});

describe("suggestTitle", () => {
  it("hängt den Dokumententyp an das Datum", () => {
    expect(suggestTitle("2026-08-22", "Rechnung")).toBe("2026-08-22 Rechnung");
  });

  it("bleibt beim Datum, wenn kein Typ gewählt ist", () => {
    expect(suggestTitle("2026-08-22", null)).toBe("2026-08-22");
    expect(suggestTitle("2026-08-22", "   ")).toBe("2026-08-22");
  });
});

describe("isSuggestedTitle", () => {
  it("erkennt den unveränderten Vorschlag", () => {
    expect(isSuggestedTitle("2026-08-22 Rechnung", "2026-08-22", "Rechnung")).toBe(true);
    expect(isSuggestedTitle("", "2026-08-22", "Rechnung")).toBe(true);
  });

  it("erkennt einen von Hand geschriebenen Titel", () => {
    expect(isSuggestedTitle("Stromrechnung Juli", "2026-08-22", "Rechnung")).toBe(false);
  });
});

describe("formatSize", () => {
  it("rechnet in sinnvolle Einheiten um", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(8443)).toBe("8,2 KB");
    expect(formatSize(5 * 1024 * 1024)).toBe("5 MB");
  });
});

describe("formatAge", () => {
  const now = new Date("2026-08-22T12:00:00Z");

  it("beschreibt den Abstand auf Deutsch", () => {
    expect(formatAge("2026-08-22T11:59:40Z", now)).toBe("gerade eben");
    expect(formatAge("2026-08-22T11:59:00Z", now)).toBe("vor 1 Minute");
    expect(formatAge("2026-08-22T11:30:00Z", now)).toBe("vor 30 Minuten");
    expect(formatAge("2026-08-22T11:00:00Z", now)).toBe("vor 1 Stunde");
    expect(formatAge("2026-08-22T09:00:00Z", now)).toBe("vor 3 Stunden");
    expect(formatAge("2026-08-21T12:00:00Z", now)).toBe("vor 1 Tag");
    expect(formatAge("2026-08-19T12:00:00Z", now)).toBe("vor 3 Tagen");
  });

  it("gibt bei unlesbarem Datum nichts aus", () => {
    expect(formatAge("keine zeit", now)).toBe("");
  });
});
