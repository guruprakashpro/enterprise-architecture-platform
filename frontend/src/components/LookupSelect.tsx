import React, { useEffect, useState } from 'react';
import type { Field } from '@platform/shared';
import { usePlatform } from '../context';

interface Props {
  field: Field;
  value: number | string | undefined;
  onChange: (value: unknown) => void;
  disabled?: boolean;
}

/**
 * Foreign-key picker. Reads the referenced source from the catalog, queries its
 * rows, and shows the human display field — fully derived from FK metadata.
 */
export function LookupSelect({ field, value, onChange, disabled }: Props) {
  const { client } = usePlatform();
  const ref = field.references;
  const [options, setOptions] = useState<{ id: unknown; label: string }[]>([]);

  useEffect(() => {
    if (!ref) return;
    let active = true;
    client.query(ref.source, { pageSize: 100 }).then((res) => {
      if (!active) return;
      const display = ref.displayField ?? ref.field;
      setOptions(res.rows.map((r) => ({ id: r[ref.field], label: String(r[display] ?? r[ref.field]) })));
    });
    return () => {
      active = false;
    };
  }, [client, ref?.source]);

  if (!ref) return <span>—</span>;

  return (
    <select
      className="pf-input"
      aria-label={field.label}
      disabled={disabled}
      value={value === undefined || value === null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    >
      <option value="">Select…</option>
      {options.map((o) => (
        <option key={String(o.id)} value={String(o.id)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
