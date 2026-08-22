import { describe, expect, it } from "vitest";
import { parseSourceNames, sourceLabel, SourceNamesConfigError } from "./source-names";

describe("parseSourceNames", () => {
  it("liefert eine leere Zuordnung, wenn die Variable fehlt", () => {
    expect(parseSourceNames(undefined)).toEqual({});
    expect(parseSourceNames("   ")).toEqual({});
  });

  it("liest eine gültige Zuordnung", () => {
    expect(parseSourceNames('{"ADF":"Dokumenteneinzug","Flatbed":"Glas"}')).toEqual({
      ADF: "Dokumenteneinzug",
      Flatbed: "Glas",
    });
  });

  it("meckert bei kaputtem JSON und nennt den Grund", () => {
    expect(() => parseSourceNames("nonsens")).toThrow(SourceNamesConfigError);
    expect(() => parseSourceNames("nonsens")).toThrow(/kein gültiges JSON/);
  });

  it("meckert bei einem JSON-Array", () => {
    expect(() => parseSourceNames('["ADF"]')).toThrow(/muss ein JSON-Objekt sein/);
  });

  it("meckert bei einem leeren Anzeigenamen", () => {
    expect(() => parseSourceNames('{"ADF":""}')).toThrow(SourceNamesConfigError);
  });
});

describe("sourceLabel", () => {
  const map = { ADF: "Dokumenteneinzug" };

  it("übersetzt einen bekannten Rohwert", () => {
    expect(sourceLabel(map, "ADF")).toBe("Dokumenteneinzug");
  });

  it("übersetzt auch bei abweichender Schreibweise", () => {
    expect(sourceLabel(map, " adf ")).toBe("Dokumenteneinzug");
  });

  it("fällt auf die Standardnamen zurück, wenn nichts konfiguriert ist", () => {
    expect(sourceLabel({}, "Flatbed")).toBe("Vorlagenglas");
    expect(sourceLabel({}, "ADF Duplex")).toBe("Dokumenteneinzug beidseitig");
  });

  it("lässt die Konfiguration vor den Standardnamen gelten", () => {
    expect(sourceLabel({ Flatbed: "Scheibe" }, "Flatbed")).toBe("Scheibe");
  });

  it("gibt unbekannte Rohwerte unverändert zurück", () => {
    expect(sourceLabel(map, "Automatic Document Feeder")).toBe(
      "Automatic Document Feeder",
    );
  });
});
