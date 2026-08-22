"use client";

import { useMemo, useState } from "react";
import { ChevronDown, RefreshCw, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  buildRequest,
  clampResolution,
  optionsOf,
  PRESETS,
  usableResolutions,
  type PresetId,
} from "@/lib/presets";
import { humanizeLabel, type ScanContext, type ScanDevice, type ScanRequest } from "@/lib/scanservjs";
import { sourceLabel, type SourceNameMap } from "@/lib/source-names";

export type ScanPanelProps = {
  context: ScanContext;
  sourceNames: SourceNameMap;
  busy: boolean;
  onScan: (request: ScanRequest) => void;
  onReloadDevices: () => void;
};

/**
 * Voreinstellungen als große Flächen, die echten Geräteparameter darunter
 * zum Aufklappen. Angeboten wird nur, was das Gerät laut /context kann.
 */
export function ScanPanel({
  context,
  sourceNames,
  busy,
  onScan,
  onReloadDevices,
}: ScanPanelProps) {
  const [deviceId, setDeviceId] = useState(context.devices[0]?.id ?? "");
  const [presetId, setPresetId] = useState<PresetId>("dokument");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  const device: ScanDevice | undefined = useMemo(
    () => context.devices.find((entry) => entry.id === deviceId) ?? context.devices[0],
    [context.devices, deviceId],
  );

  const preset = PRESETS.find((entry) => entry.id === presetId) ?? PRESETS[0];

  // Der Request, der beim Antippen von „Scannen" wirklich rausgeht.
  const request = useMemo(() => {
    if (!device) return undefined;
    return buildRequest(device, preset, {
      ...(overrides.mode ? { mode: overrides.mode } : {}),
      ...(overrides.source ? { source: overrides.source } : {}),
      ...(overrides.resolution ? { resolution: Number(overrides.resolution) } : {}),
      ...(overrides.adfMode ? { adfMode: overrides.adfMode } : {}),
      ...(overrides.pipeline ? { pipeline: overrides.pipeline } : {}),
    });
  }, [device, preset, overrides]);

  if (!device) {
    return (
      <div className="space-y-4 rounded-xl border border-dashed p-6 text-center">
        <p className="font-medium">Kein Scanner gefunden</p>
        <p className="text-muted-foreground text-sm">
          scanservjs meldet kein Gerät. Ist der Scanner eingeschaltet und in
          <code className="mx-1 rounded bg-muted px-1">airscan.conf</code>
          eingetragen?
        </p>
        <Button variant="outline" onClick={onReloadDevices}>
          <RefreshCw /> Erneut suchen
        </Button>
      </div>
    );
  }

  const modes = optionsOf(device, "--mode");
  const sources = optionsOf(device, "--source");
  const adfModes = optionsOf(device, "--adf-mode");
  const resolutions = usableResolutions(device).map(String);
  const pipelines = (device.settings?.pipeline?.options ?? []).map(String);

  const set = (key: string, value: string) =>
    setOverrides((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-5">
      {context.devices.length > 1 && (
        <Field label="Scanner">
          <Select value={deviceId} onValueChange={(value) => setDeviceId(String(value))}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {context.devices.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entry.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Voreinstellung</legend>
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={entry.id === presetId}
              onClick={() => {
                setPresetId(entry.id);
                // Von Hand gesetzte Werte gehören zur alten Voreinstellung.
                setOverrides({});
              }}
              className="rounded-xl border p-3 text-left text-sm transition-colors aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium"
            >
              <span className="block">{entry.label}</span>
              <span className="text-muted-foreground block text-xs">{entry.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {sources.length > 1 && (
        <Field label="Papierquelle">
          <Select
            value={overrides.source ?? request?.params.source ?? sources[0]}
            onValueChange={(value) => set("source", String(value))}
          >
            <SelectTrigger className="w-full">
              {/* Nur die Anzeige wird übersetzt — der Wert bleibt der Rohwert
                  des Geräts, sonst lehnt scanservjs den Request ab. */}
              <SelectValue>
                {(value: string | null) => (value ? sourceLabel(sourceNames, value) : "")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {sources.map((value) => (
                <SelectItem key={value} value={value}>
                  {sourceLabel(sourceNames, value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleTrigger
          render={
            <Button variant="ghost" size="sm" className="w-full justify-between px-1" />
          }
        >
          Erweiterte Einstellungen
          <ChevronDown
            className={advancedOpen ? "rotate-180 transition-transform" : "transition-transform"}
          />
        </CollapsibleTrigger>

        <CollapsibleContent className="space-y-4 pt-3">
          {modes.length > 0 && (
            <Field label="Farbmodus">
              <Choices
                values={modes}
                current={overrides.mode ?? request?.params.mode}
                onSelect={(value) => set("mode", value)}
              />
            </Field>
          )}

          {adfModes.length > 0 && (
            <Field label="Einzug">
              <Choices
                values={adfModes}
                current={overrides.adfMode ?? request?.params.adfMode}
                onSelect={(value) => set("adfMode", value)}
              />
            </Field>
          )}

          {resolutions.length > 0 && (
            <Field label="Auflösung">
              <Choices
                values={resolutions}
                current={String(
                  overrides.resolution ?? clampResolution(device, preset.resolution),
                )}
                onSelect={(value) => set("resolution", value)}
                suffix=" dpi"
              />
            </Field>
          )}

          {pipelines.length > 0 && (
            <Field label="Format">
              <Select
                value={overrides.pipeline ?? request?.pipeline ?? pipelines[0]}
                onValueChange={(value) => set("pipeline", String(value))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(value: string | null) => (value ? humanizeLabel(value) : "")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {pipelines.map((value) => (
                    <SelectItem key={value} value={value}>
                      {humanizeLabel(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}

          <Button variant="ghost" size="sm" onClick={onReloadDevices} className="px-1">
            <RefreshCw /> Geräteliste neu einlesen
          </Button>
        </CollapsibleContent>
      </Collapsible>

      <Button
        size="lg"
        className="h-14 w-full text-base"
        disabled={busy || !request}
        onClick={() => request && onScan(request)}
      >
        {busy ? <Spinner /> : <ScanLine />}
        {busy ? "Scannt …" : "Scannen"}
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      {children}
    </div>
  );
}

/** Kleine Auswahlknöpfe — auf dem Telefon schneller als ein Aufklappmenü. */
function Choices({
  values,
  current,
  onSelect,
  suffix = "",
}: {
  values: string[];
  current?: string;
  onSelect: (value: string) => void;
  suffix?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {values.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === current}
          onClick={() => onSelect(value)}
          className="rounded-lg border px-3 py-2 text-sm transition-colors aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium"
        >
          {value}
          {suffix}
        </button>
      ))}
    </div>
  );
}
