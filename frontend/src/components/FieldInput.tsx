import React from 'react';
import type { Field } from '@platform/shared';
import { LookupSelect } from './LookupSelect';

interface Props {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
}

/** Renders the right input for a field based purely on its metadata. */
export function FieldInput({ field, value, onChange, disabled }: Props) {
  const id = `field-${field.name}`;
  const common = { id, disabled, 'aria-label': field.label };

  switch (field.defaultComponent) {
    case 'switch':
      return (
        <input
          {...common}
          type="checkbox"
          className="pf-switch"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
      );
    case 'select':
      return (
        <select {...common} className="pf-input" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="" disabled>
            Select…
          </option>
          {field.enumValues?.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      );
    case 'lookup':
      return <LookupSelect field={field} value={value as number} onChange={onChange} disabled={disabled} />;
    case 'currency':
    case 'number':
      return (
        <input
          {...common}
          type="number"
          className="pf-input"
          step={field.defaultComponent === 'currency' ? '0.01' : '1'}
          value={value === null || value === undefined ? '' : Number(value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
    case 'date':
    case 'datetime':
      return (
        <input
          {...common}
          type={field.defaultComponent === 'date' ? 'date' : 'datetime-local'}
          className="pf-input"
          value={value ? String(value).slice(0, field.defaultComponent === 'date' ? 10 : 16) : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'json':
      return (
        <textarea
          {...common}
          className="pf-input pf-textarea"
          value={value ? JSON.stringify(value, null, 2) : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    default:
      return (
        <input
          {...common}
          type="text"
          className="pf-input"
          maxLength={field.maxLength}
          value={value === null || value === undefined ? '' : String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}
