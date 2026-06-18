import React, { useState } from 'react';
import type { BlockDefinition, DataSource, ExecResult } from '@platform/shared';
import { usePlatform } from '../context';
import { formatCell } from './format';

interface Props {
  source: DataSource;
  config?: BlockDefinition['config'];
}

/**
 * Renders an input form from a procedure/function's parameters, runs it, and
 * shows the result set. Entirely driven by the routine's param metadata.
 */
export function ProcedureRunner({ source, config }: Props) {
  const { client } = usePlatform();
  const [args, setArgs] = useState<Record<string, unknown>>(() =>
    Object.fromEntries((config?.threshold !== undefined ? [['threshold', config.threshold]] : []) as [string, unknown][]),
  );
  const [result, setResult] = useState<ExecResult>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run() {
    if (config?.confirm && !window.confirm(`Run ${source.label}?`)) return;
    setError(undefined);
    setBusy(true);
    try {
      setResult(await client.exec(source.id, args));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const columns = result?.rows.length ? Object.keys(result.rows[0]) : [];

  return (
    <section className="pf-card" aria-label={`${source.label} runner`}>
      <header className="pf-card-head">
        <h3>{config?.title ?? source.label}</h3>
      </header>
      <div className="pf-form pf-proc-params">
        {(source.params ?? []).map((p) => (
          <div className="pf-field" key={p.name}>
            <label htmlFor={`param-${p.name}`}>
              {p.name}
              {p.required && <span className="pf-req" aria-hidden> *</span>}
            </label>
            <input
              id={`param-${p.name}`}
              className="pf-input"
              type={p.uiType === 'number' || p.uiType === 'money' ? 'number' : 'text'}
              value={args[p.name] === undefined ? '' : String(args[p.name])}
              onChange={(e) => setArgs((s) => ({ ...s, [p.name]: p.uiType === 'number' ? Number(e.target.value) : e.target.value }))}
            />
          </div>
        ))}
        <button className="pf-btn pf-btn-primary" onClick={run} disabled={busy}>
          {busy ? 'Running…' : 'Run'}
        </button>
      </div>
      {error && <p className="pf-error" role="alert">{error}</p>}
      {result && (
        <div className="pf-table-wrap">
          <p className="pf-muted">{result.rowCount} row(s)</p>
          <table className="pf-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c} className="pf-th">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c} className="pf-td">
                      {formatCell(
                        source.fields.find((f) => f.name === c),
                        r[c],
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
