import { describe, expect, it } from "vitest";
import type { ScanDevice } from "./scanservjs";
import {
  buildRequest,
  clampResolution,
  defaultOf,
  pickOption,
  pickPipeline,
  PRESETS,
  usableResolutions,
} from "./presets";

/** Nachbau des echten SANE-Testgeräts aus dem Container. */
const testDevice: ScanDevice = {
  id: "test:0",
  name: "Noname frontend-tester virtual device",
  features: {
    "--mode": { options: ["Gray", "Color"], default: "Gray" },
    "--resolution": { options: [75, 150, 300, 600, 1200], default: 150 },
    "--source": { options: ["Flatbed", "ADF"], default: "Flatbed" },
  },
  settings: {
    batchMode: { options: ["none", "manual", "auto"], default: "none" },
    filters: { options: ["filter.auto-level"], default: [] },
    pipeline: {
      options: [
        "JPG | @:pipeline.high-quality",
        "JPG | @:pipeline.low-quality",
        "PNG",
        "PDF (TIF | @:pipeline.uncompressed)",
        "PDF (JPG | @:pipeline.high-quality)",
        "@:pipeline.ocr | PDF (JPG | @:pipeline.high-quality)",
      ],
      default: "JPG | @:pipeline.high-quality",
    },
  },
};

/** Gerät mit Einzug — der XP-7100 meldet zusätzlich --adf-mode. */
const adfDevice: ScanDevice = {
  ...testDevice,
  id: "airscan:e0:XP-7100",
  features: {
    ...testDevice.features,
    "--source": {
      options: ["Flatbed", "ADF", "ADF Duplex"],
      default: "Flatbed",
    },
    "--adf-mode": { options: ["Simplex", "Duplex"], default: "Simplex" },
  },
};

const dokument = PRESETS[0];
const foto = PRESETS[2];

describe("pickOption", () => {
  it("nimmt den ersten bevorzugten Wert, den das Gerät kennt", () => {
    expect(pickOption(testDevice, "--mode", ["Lineart", "Gray", "Color"])).toBe("Gray");
  });

  it("fällt auf die Gerätevorgabe zurück, wenn nichts passt", () => {
    expect(pickOption(testDevice, "--mode", ["Halftone"])).toBe("Gray");
  });

  it("nimmt ohne Vorliebe die Gerätevorgabe", () => {
    // Wichtig für die Quelle: ADF zu erzwingen scheitert bei leerem Einzug.
    expect(pickOption(testDevice, "--source", [])).toBe("Flatbed");
    expect(defaultOf(testDevice, "--source")).toBe("Flatbed");
  });

  it("gibt undefined, wenn das Gerät den Parameter gar nicht hat", () => {
    expect(pickOption(testDevice, "--adf-mode", ["Duplex"])).toBeUndefined();
  });
});

describe("usableResolutions", () => {
  it("gibt die angebotenen Stufen aufsteigend zurück", () => {
    expect(usableResolutions(testDevice)).toEqual([75, 150, 300, 600, 1200]);
  });

  it("blendet krumme und winzige Stufen aus", () => {
    // So meldet es das SANE-Testgerät wirklich.
    const device: ScanDevice = {
      ...testDevice,
      features: {
        "--resolution": {
          options: [1, 1.171875, 2.34375, 9.375, 18.75, 37.5, 75, 150, 300, 600, 1200],
          default: 150,
        },
      },
    };
    expect(usableResolutions(device)).toEqual([75, 150, 300, 600, 1200]);
  });

  it("gibt lieber krumme Werte aus als gar keine", () => {
    const device: ScanDevice = {
      ...testDevice,
      features: { "--resolution": { options: [12.5, 25], default: 25 } },
    };
    expect(usableResolutions(device)).toEqual([12.5, 25]);
  });

  it("gibt eine leere Liste, wenn das Gerät keine Stufen nennt", () => {
    const device: ScanDevice = {
      ...testDevice,
      features: { "--resolution": { limits: [50, 1200], default: 150 } },
    };
    expect(usableResolutions(device)).toEqual([]);
  });
});

describe("clampResolution", () => {
  it("nimmt eine angebotene Stufe genau", () => {
    expect(clampResolution(testDevice, 300)).toBe(300);
  });

  it("rundet auf die nächstniedrigere angebotene Stufe ab", () => {
    expect(clampResolution(testDevice, 400)).toBe(300);
  });

  it("nimmt die kleinste Stufe, wenn der Wunsch darunter liegt", () => {
    expect(clampResolution(testDevice, 50)).toBe(75);
  });

  it("hält sich an limits, wenn es keine Stufen gibt", () => {
    const device: ScanDevice = {
      ...testDevice,
      features: { "--resolution": { limits: [50, 1200], default: 150 } },
    };
    expect(clampResolution(device, 4800)).toBe(1200);
    expect(clampResolution(device, 10)).toBe(50);
    expect(clampResolution(device, 600)).toBe(600);
  });

  it("lässt den Wunsch stehen, wenn das Gerät nichts meldet", () => {
    const device: ScanDevice = { ...testDevice, features: {} };
    expect(clampResolution(device, 300)).toBe(300);
  });
});

describe("pickPipeline", () => {
  it("nimmt für Dokumente PDF in hoher Qualität", () => {
    expect(pickPipeline(testDevice, true)).toBe("PDF (JPG | @:pipeline.high-quality)");
  });

  it("nimmt für Fotos JPG in hoher Qualität", () => {
    expect(pickPipeline(testDevice, false)).toBe("JPG | @:pipeline.high-quality");
  });

  it("übergeht die OCR-Pipelines — Paperless erkennt den Text selbst", () => {
    const device: ScanDevice = {
      ...testDevice,
      settings: {
        ...testDevice.settings,
        pipeline: {
          options: [
            "@:pipeline.ocr | PDF (JPG | @:pipeline.high-quality)",
            "PDF (TIF | @:pipeline.uncompressed)",
          ],
          default: "PDF (TIF | @:pipeline.uncompressed)",
        },
      },
    };
    expect(pickPipeline(device, true)).toBe("PDF (TIF | @:pipeline.uncompressed)");
  });

  it("fällt auf die Gerätevorgabe zurück, wenn es kein PDF gibt", () => {
    const device: ScanDevice = {
      ...testDevice,
      settings: {
        ...testDevice.settings,
        pipeline: { options: ["PNG"], default: "PNG" },
      },
    };
    expect(pickPipeline(device, true)).toBe("PNG");
  });
});

describe("buildRequest", () => {
  it("baut aus der Voreinstellung 'Dokument' einen gültigen Request", () => {
    expect(buildRequest(testDevice, dokument)).toEqual({
      params: {
        deviceId: "test:0",
        resolution: 300,
        mode: "Gray",
        source: "Flatbed",
      },
      pipeline: "PDF (JPG | @:pipeline.high-quality)",
      batch: "none",
      index: 1,
    });
  });

  it("nutzt für Fotos die höhere Auflösung und JPG", () => {
    const request = buildRequest(testDevice, foto);
    expect(request.params.resolution).toBe(600);
    expect(request.pipeline).toBe("JPG | @:pipeline.high-quality");
  });

  it("lässt sich von Hand übersteuern", () => {
    const request = buildRequest(testDevice, dokument, {
      mode: "Color",
      source: "ADF",
      resolution: 1200,
      pipeline: "PNG",
    });
    expect(request.params).toMatchObject({
      mode: "Color",
      source: "ADF",
      resolution: 1200,
    });
    expect(request.pipeline).toBe("PNG");
  });

  it("sendet den übersteuerten Einzugsmodus", () => {
    const request = buildRequest(adfDevice, dokument, { adfMode: "Duplex" });
    expect(request.params.adfMode).toBe("Duplex");
  });

  it("sendet ohne Übersteuerung die Vorgabe des Geräts", () => {
    expect(buildRequest(adfDevice, dokument).params.adfMode).toBe("Simplex");
  });

  it("sendet gar keinen Einzugsmodus, wenn das Gerät ihn nicht kennt", () => {
    expect(buildRequest(testDevice, dokument).params.adfMode).toBeUndefined();
  });

  it("lässt Parameter weg, die das Gerät nicht kennt", () => {
    const device: ScanDevice = {
      ...testDevice,
      features: { "--resolution": { options: [200], default: 200 } },
    };
    const request = buildRequest(device, dokument);
    expect(request.params).toEqual({ deviceId: "test:0", resolution: 200 });
    expect("mode" in request.params).toBe(false);
    expect("source" in request.params).toBe(false);
  });

  it("setzt immer batch 'none' und index 1 — ein Auftrag, ein Dokument", () => {
    const request = buildRequest(testDevice, dokument);
    expect(request.batch).toBe("none");
    expect(request.index).toBe(1);
  });
});
