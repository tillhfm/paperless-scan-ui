# Scan-Oberfläche für Paperless-ngx

## Ablauf

1. **Konto wählen** — die Kachel bestimmt, wem das Dokument in Paperless
   gehört. Nach fünf Minuten ohne Bedienung erscheint die Auswahl wieder.
2. **Scannen** — Voreinstellung antippen (Dokument / Dokument farbig / Foto),
   bei Bedarf die echten Geräteparameter aufklappen.
3. **Beschriften** — Titel wird als `JJJJ-MM-TT Dokumententyp` vorgeschlagen,
   Datum steht auf heute, Tags als Mehrfachauswahl.
4. **Senden** — Fortschritt bis „Importiert“ mit Link ins Paperless-Web-UI,
   oder eine konkrete Fehlermeldung.
5. Nach Erfolg wird die Scandatei gelöscht. Bei einem Fehler bleibt sie unter
   **„Offene Scans“** liegen und lässt sich dort erneut senden oder wegwerfen.

## Einrichtung

### 1. Konfiguration

```bash
cp .env.example .env
```

Ausfüllen — insbesondere `DATA_ROOT`, `SCANNER_ESCL_URL` und die
Paperless-Passwörter. `PAPERLESS_ACCOUNTS` bleibt vorerst mit Platzhaltern
stehen, die Tokens gibt es erst nach dem ersten Start.

Das `proxy`-Netz muss existieren:

```bash
docker network create proxy
```

### 2. Erster Start

```bash
docker compose up -d --build
```

Paperless ist danach unter `http://<host>:8000` erreichbar (der Port ist genau
dafür noch offen; nach dem Caddy-Setup kann er raus).

### 3. Konten und Tokens anlegen

Für jede Person, die scannen soll:

1. In Paperless als Admin anmelden → **Verwaltung → Benutzer** → Benutzer
   anlegen. Die nötigen Rechte vergeben (mindestens `add_document` sowie das
   Ansehen von Tags, Dokumententypen und Korrespondenten — am einfachsten über
   eine Gruppe).
2. Als diese Person anmelden → **Mein Profil → API-Token** → Token erzeugen.
3. Token in die `.env` eintragen:

```
PAPERLESS_ACCOUNTS=[{"id":"user1","label":"Bruno","token":"abc…"},{"id":"anna","label":"Anna","token":"def…"}]
```

Muss gültiges JSON in **einer** Zeile sein. Danach:

```bash
docker compose up -d scan-ui
```

### 4. Tags, Typen und Korrespondenten gemeinsam nutzen

> **Wichtig.** Paperless zeigt jedem Benutzer nur die Tags, Dokumententypen und
> Korrespondenten, die ihm gehören oder ausdrücklich für ihn freigegeben sind.
> Legt Bruno einen Tag an, taucht dieser bei Anna **nicht** auf — ihre
> Auswahllisten bleiben leer.

Damit alle dieselben Listen sehen, gibt es zwei Wege:

- **Ohne Besitzer anlegen** (einfachste Variante): Objekt in Paperless
  bearbeiten und den Besitzer leeren. Objekte ohne Besitzer sind für alle
  sichtbar.
- **Per Gruppe freigeben**: Besitzer behalten und der gemeinsamen Gruppe
  Ansichtsrechte geben.

Bestehende Objekte lassen sich in Paperless über die Massenbearbeitung auf
einmal umstellen (auswählen → „Berechtigungen“ → Besitzer leeren).

### 5. Caddy

Weder `scan-ui` noch `scanservjs` veröffentlichen einen Port. Die App wird über
das `proxy`-Netz erreichbar gemacht:

```
scan.example.org {
    reverse_proxy scan-ui:3000
}
```

Für Entwicklung oder Ersteinrichtung ohne Caddy:

```bash
cp docker-compose.override.yml.example docker-compose.override.yml
docker compose up -d
```

Damit liegt die App auf Port 3000 und die scanservjs-Oberfläche auf 8080.

## Entwicklung

```bash
npm install
cp .env.example .env.local   # URLs auf die laufenden Container zeigen lassen
npm run dev
```

```bash
npm test          # Vitest
npm run typecheck # tsc --noEmit
npm run lint
```

Die Tests decken die Server-Client-Module ab (Paperless, scanservjs, Konten,
Umgebung, Sitzung, Voreinstellungen, Formatierung). Sie laufen ohne Netz —
die Antworten sind Nachbauten echter Antworten der jeweiligen Container.

## Aufbau

```
src/lib/env.ts          Umgebung, zod-validiert, Abbruch beim Start
src/lib/accounts.ts     PAPERLESS_ACCOUNTS parsen; Tokens bleiben serverseitig
src/lib/paperless.ts    Listen (paginiert), Upload, Task-Auswertung
src/lib/scanservjs.ts   Kontext, Scan, Dateien, Vorschaubilder
src/lib/presets.ts      Voreinstellungen auf die Fähigkeiten des Geräts abbilden
src/lib/source-names.ts SOURCE_NAME_MAPPINGS: Anzeigenamen der Papierquellen
src/lib/session.ts      Kontowahl mit 5-Minuten-Verfall
src/app/api/…           Route Handler — nur hier werden Tokens angefasst
src/components/…        AccountGate, ScanPanel, MetadataForm, StatusBanner,
                        PendingScans, ScanApp (Ablaufsteuerung)
```

Der Browser bekommt **nie** ein Token zu sehen: er kennt nur die `id` des
Kontos, die serverseitig in das passende Token aufgelöst wird.

## Stolpersteine

Alles hier wurde gegen laufende Container geprüft
(**paperless-ngx 3.0.5**, API-Version 10, und **scanservjs 3.3.0**).

**Duplikate werden ohne `PAPERLESS_CONSUMER_DELETE_DUPLICATES` nicht
abgelehnt.** Obwohl es keinen Consume-Ordner gibt, hängt die Duplikaterkennung
an dieser Variable — sie gilt für den API-Upload genauso. Ohne sie legt
Paperless dasselbe Dokument einfach ein zweites Mal an. Die Variable steht
deshalb in der `docker-compose.yaml` und sollte dort bleiben.

**Der Besitzer ergibt sich aus dem Token.** Ein `owner`-Feld wird beim Upload
nicht mitgeschickt und wäre auch wirkungslos; Paperless setzt den Besitzer auf
den Benutzer, dem das Token gehört. Nachgeprüft: Upload mit Brunos Token →
Dokument gehört Bruno, mit Annas Token → Anna.

**`/api/profile/` liefert keine Benutzer-ID.** Wer die eigene ID braucht,
findet sie unter `/api/ui_settings/` in `user.id`.

**Task-Status ist kleingeschrieben.** `pending`, `started`, `success`,
`failure`, `revoked` — nicht `SUCCESS`. Ein Feld `result` gibt es nicht; das
Ergebnis steckt in `result_data`:

| Fall | `result_data` |
| --- | --- |
| Erfolg | `{ "document_id": 12 }` |
| Duplikat | `{ "duplicate_of": 2, "duplicate_in_trash": false }` |
| Sonstiger Fehler | `{ "error_type": …, "error_message": …, "traceback": … }` |

**Der Upload antwortet mit einem nackten String.** HTTP 200 und im Rumpf
`"b81fe8e1-…"` samt Anführungszeichen — kein Objekt.

**scanservjs zählt Durchläufe ab 1.** Die mitgelieferte Swagger-Datei zeigt
`index: 0` als Beispiel; bei 0 wird gar nicht gescannt
(`performScan = index > 0`). Bei `batch: "none"` ist der Auftrag mit dem ersten
Aufruf fertig und die Antwort enthält `file`.

**Pipelines stehen nicht im Wurzelobjekt von `/context`,** sondern je Gerät
unter `settings.pipeline.options` — ohne erkannten Scanner gibt es also auch
keine Formatliste. Ihre Bezeichnungen enthalten i18n-Platzhalter wie
`PDF (JPG | @:pipeline.high-quality)`; die App übersetzt die bekannten
Schlüssel ins Deutsche.

**Die OCR-Pipelines werden bewusst übergangen.** Paperless erkennt den Text
selbst; doppelte Texterkennung kostet nur Zeit.

**Scandateinamen enthalten ein Leerzeichen**
(`scan_2026-08-21 23.51.46.pdf`) und müssen für die scanservjs-URLs kodiert
werden.

**scanservjs meldet jeden Fehler als HTTP 500** mit `{ message, code }`. Die
Meldung ist brauchbar (`Invalid --mode: 'Quatsch' not in 'Gray,Color'`) und
wird in der App durchgereicht.

**Manche SANE-Backends melden unbrauchbare Auflösungen.** Das Testgerät bietet
Stufen ab 1.171875 dpi an; die App zeigt nur ganzzahlige Werte ab 50 dpi.

**Kein Passwortschutz.** Die App verlässt sich darauf, dass das Heimnetz
vertrauenswürdig ist. Wer scannen kann, kann jedes konfigurierte Konto wählen.
