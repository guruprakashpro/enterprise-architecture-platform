import React, { useEffect, useState } from 'react';
import type { BlockDefinition, DataSource } from '@platform/shared';
import { usePlatform } from '../context';
import { formatCell } from './format';

interface Props {
  source: DataSource;
  config?: BlockDefinition['config'];
  pk?: string | number;
}

/** Read-only record view. Picks the first row when no pk is supplied (demo). */
export function DetailView({ source, config, pk }: Props) {
  const { client } = usePlatform();
  const [row, setRow] = useState<Record<string, unknown>>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    const load = pk !== undefined ? client.findByPk(source.id, pk) : client.query(source.id, { pageSize: 1 }).then((r) => r.rows[0]);
    Promise.resolve(load)
      .then((r) => active && setRow(r))
      .catch((e) => active && setError(String(e)));
    return () => {
      active = false;
    };
  }, [client, source.id, pk]);

  if (error) return <section className="pf-card pf-error">{error}</section>;
  if (!row) return <section className="pf-card pf-muted">Loading…</section>;

  return (
    <section className="pf-card" aria-label={`${source.label} detail`}>
      <header className="pf-card-head">
        <h3>{config?.title ?? `${source.label} detail`}</h3>
      </header>
      <dl className="pf-detail">
        {source.fields.map((f) => (
          <div className="pf-detail-row" key={f.name}>
            <dt>{f.label}</dt>
            <dd>{formatCell(f, row[f.name])}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
