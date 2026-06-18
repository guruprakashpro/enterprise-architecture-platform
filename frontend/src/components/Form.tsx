import React, { useMemo, useState } from 'react';
import type { BlockDefinition, DataSource } from '@platform/shared';
import { usePlatform } from '../context';
import { FieldInput } from './FieldInput';

interface Props {
  source: DataSource;
  config?: BlockDefinition['config'];
  /** When provided the form is in edit mode for that record. */
  initial?: Record<string, unknown>;
  onSaved?: (row: Record<string, unknown>) => void;
}

/**
 * Auto-generated create/edit form. Inputs, requiredness, enums and max-length
 * all come from field metadata. Generated/PK fields are omitted on create.
 */
export function Form({ source, config, initial, onSaved }: Props) {
  const { client } = usePlatform();
  const mode = initial ? 'update' : 'create';
  const editable = useMemo(
    () => source.fields.filter((f) => !f.isGenerated && !(mode === 'create' && f.isPrimaryKey)),
    [source, mode],
  );

  const [values, setValues] = useState<Record<string, unknown>>(() => ({ ...initial }));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState<unknown>();

  const canWrite = mode === 'create' ? source.capabilities.create : source.capabilities.update;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      const row =
        mode === 'create'
          ? await client.create(source.id, values)
          : await client.update(source.id, initial![source.primaryKey[0]] as string | number, values);
      setSavedId(row[source.primaryKey[0]]);
      onSaved?.(row);
      if (mode === 'create') setValues({});
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!canWrite) {
    return <section className="pf-card pf-muted">{source.label} is read-only.</section>;
  }

  return (
    <section className="pf-card" aria-label={`${source.label} form`}>
      <header className="pf-card-head">
        <h3>{config?.title ?? `${mode === 'create' ? 'New' : 'Edit'} ${source.label}`}</h3>
      </header>
      <form onSubmit={submit} className="pf-form">
        {editable.map((f) => (
          <div className="pf-field" key={f.name}>
            <label htmlFor={`field-${f.name}`}>
              {f.label}
              {!f.nullable && <span className="pf-req" aria-hidden> *</span>}
            </label>
            <FieldInput field={f} value={values[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} disabled={busy} />
          </div>
        ))}
        {error && <p className="pf-error" role="alert">{error}</p>}
        {savedId !== undefined && !error && <p className="pf-success" role="status">Saved (id {String(savedId)}).</p>}
        <button className="pf-btn pf-btn-primary" type="submit" disabled={busy}>
          {busy ? 'Saving…' : mode === 'create' ? 'Create' : 'Save'}
        </button>
      </form>
    </section>
  );
}
