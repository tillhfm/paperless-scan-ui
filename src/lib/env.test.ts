import { describe, expect, it } from "vitest";
import { EnvConfigError, readEnv } from "./env";

const base = {
  SCANSERVJS_URL: "http://scanservjs:8080",
  PAPERLESS_INTERNAL_URL: "http://paperless:8000",
  PAPERLESS_PUBLIC_URL: "https://paperless.example.org",
  PAPERLESS_ACCOUNTS: '[{"id":"bruno","label":"Bruno","token":"abc"}]',
};

describe("readEnv", () => {
  it("liest eine vollständige Umgebung", () => {
    const env = readEnv(base);
    expect(env.scanservjsUrl).toBe("http://scanservjs:8080");
    expect(env.accounts).toHaveLength(1);
  });

  it("schneidet abschließende Schrägstriche ab", () => {
    const env = readEnv({ ...base, PAPERLESS_PUBLIC_URL: "https://p.example.org///" });
    expect(env.paperlessPublicUrl).toBe("https://p.example.org");
  });

  it("meckert bei fehlender Variable", () => {
    const rest: Record<string, string | undefined> = { ...base };
    delete rest.SCANSERVJS_URL;
    expect(() => readEnv(rest)).toThrow(EnvConfigError);
  });

  it("meckert bei einer URL ohne Schema", () => {
    expect(() => readEnv({ ...base, SCANSERVJS_URL: "scanservjs:8080" })).toThrow(
      /http:\/\/ oder https:\/\//,
    );
  });

  it("reicht Fehler aus der Kontenkonfiguration durch", () => {
    expect(() => readEnv({ ...base, PAPERLESS_ACCOUNTS: "kein json" })).toThrow(
      /kein gültiges JSON/,
    );
  });
});
