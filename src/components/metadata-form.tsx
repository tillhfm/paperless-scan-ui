"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
} from "@/components/ui/combobox";
import type { NamedItem, Metadata } from "@/lib/paperless";

export type MetadataDraft = {
  title: string;
  created: string;
  documentType: NamedItem | null;
  correspondent: NamedItem | null;
  tags: NamedItem[];
};

export function MetadataForm({
  metadata,
  draft,
  onChange,
  disabled,
}: {
  metadata: Metadata;
  draft: MetadataDraft;
  onChange: (patch: Partial<MetadataDraft>) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="title">Titel</Label>
        <Input
          id="title"
          value={draft.title}
          disabled={disabled}
          onChange={(event) => onChange({ title: event.target.value })}
          // text-base verhindert, dass Safari beim Antippen hineinzoomt.
          className="text-base"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="created">Datum</Label>
        <Input
          id="created"
          type="date"
          value={draft.created}
          disabled={disabled}
          onChange={(event) => onChange({ created: event.target.value })}
          className="text-base"
        />
      </div>

      <div className="space-y-1.5">
        <Label>Dokumententyp</Label>
        <SingleCombobox
          items={metadata.documentTypes}
          value={draft.documentType}
          placeholder="Typ suchen …"
          disabled={disabled}
          onValueChange={(documentType) => onChange({ documentType })}
        />
      </div>

      <div className="space-y-1.5">
        <Label>Korrespondent</Label>
        <SingleCombobox
          items={metadata.correspondents}
          value={draft.correspondent}
          placeholder="Korrespondent suchen …"
          disabled={disabled}
          onValueChange={(correspondent) => onChange({ correspondent })}
        />
      </div>

      <div className="space-y-1.5">
        <Label>Tags</Label>
        <Combobox
          items={metadata.tags}
          multiple
          value={draft.tags}
          disabled={disabled}
          itemToStringLabel={(item: NamedItem) => item.name}
          isItemEqualToValue={(a: NamedItem, b: NamedItem) => a.id === b.id}
          onValueChange={(tags: NamedItem[]) => onChange({ tags })}
        >
          <ComboboxChips>
            <ComboboxValue>
              {(tags: NamedItem[]) =>
                tags.map((tag) => (
                  <ComboboxChip key={tag.id} aria-label={tag.name}>
                    {tag.name}
                  </ComboboxChip>
                ))
              }
            </ComboboxValue>
            <ComboboxChipsInput placeholder="Tag suchen …" className="text-base" />
          </ComboboxChips>
          <ComboboxContent>
            <ComboboxEmpty>Kein passender Tag.</ComboboxEmpty>
            <ComboboxList>
              {(tag: NamedItem) => (
                <ComboboxItem key={tag.id} value={tag}>
                  {tag.name}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </div>
  );
}

function SingleCombobox({
  items,
  value,
  placeholder,
  disabled,
  onValueChange,
}: {
  items: NamedItem[];
  value: NamedItem | null;
  placeholder: string;
  disabled?: boolean;
  onValueChange: (value: NamedItem | null) => void;
}) {
  return (
    <Combobox
      items={items}
      value={value}
      disabled={disabled}
      itemToStringLabel={(item: NamedItem) => item.name}
      isItemEqualToValue={(a: NamedItem, b: NamedItem) => a.id === b.id}
      onValueChange={(next: NamedItem | null) => onValueChange(next)}
    >
      <ComboboxInput placeholder={placeholder} showClear className="text-base" />
      <ComboboxContent>
        <ComboboxEmpty>Nichts gefunden.</ComboboxEmpty>
        <ComboboxList>
          {(item: NamedItem) => (
            <ComboboxItem key={item.id} value={item}>
              {item.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
