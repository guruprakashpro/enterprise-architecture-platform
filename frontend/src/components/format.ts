import type { Field } from '@platform/shared';

/** Format a raw value for display based on its field metadata. */
export function formatCell(field: Field | undefined, value: unknown): string {
  if (value === null || value === undefined) return '—';
  switch (field?.uiType) {
    case 'money':
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));
    case 'boolean':
      return value ? '✓' : '✗';
    case 'datetime':
      return new Date(String(value)).toLocaleString();
    case 'date':
      return new Date(String(value)).toLocaleDateString();
    case 'json':
      return JSON.stringify(value);
    default:
      return String(value);
  }
}
