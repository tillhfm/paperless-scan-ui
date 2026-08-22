"use client";

import Image from "next/image";
import { Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { thumbnailUrl } from "@/lib/api-client";
import { formatAge, formatSize } from "@/lib/format";
import type { ScanFileInfo } from "@/lib/scanservjs";

/**
 * Was noch in scanservjs liegt: abgebrochene Sitzungen, fehlgeschlagene
 * Importe, Duplikate. Von hier lässt sich jede Datei nachträglich senden
 * oder wegwerfen.
 */
export function PendingScans({
  files,
  busyFile,
  onPick,
  onDelete,
}: {
  files: ScanFileInfo[];
  busyFile: string | null;
  onPick: (file: ScanFileInfo) => void;
  onDelete: (file: ScanFileInfo) => void;
}) {
  if (files.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">
        Offene Scans <span className="text-muted-foreground">({files.length})</span>
      </h2>

      <ul className="divide-y rounded-xl border">
        {files.map((file) => (
          <li key={file.name} className="flex items-center gap-3 p-3">
            <Image
              src={thumbnailUrl(file.name)}
              alt=""
              width={40}
              height={56}
              unoptimized
              className="h-14 w-10 shrink-0 rounded border bg-muted object-cover"
            />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-muted-foreground text-xs">
                {formatAge(file.lastModified)} · {formatSize(file.size)}
              </p>
            </div>

            <Button
              size="icon"
              variant="ghost"
              aria-label={`${file.name} senden`}
              disabled={busyFile === file.name}
              onClick={() => onPick(file)}
            >
              <Upload />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`${file.name} löschen`}
              disabled={busyFile === file.name}
              onClick={() => onDelete(file)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
