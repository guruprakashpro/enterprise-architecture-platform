import React, { useEffect, useState } from 'react';
import type { BlockDefinition, DataSource } from '@platform/shared';
import { usePlatform } from '../context';

interface Props {
  source: DataSource;
  config?: BlockDefinition['config'];
}

/**
 * Single-number metric. For an executable source it runs the routine and counts
 * rows; for a table it counts total rows. A compact "card" tile.
 */
export function KPI({ source, config }: Props) {
  const { client } = usePlatform();
  const [value, setValue] = useState<number>();

  useEffect(() => {
    let active = true;
    const load = source.capabilities.execute
      ? client.exec(source.id, extractArgs(config)).then((r) => r.rowCount)
      : client.query(source.id, { pageSize: 1 }).then((r) => r.total);
    load.then((v) => active && setValue(v));
    return () => {
      active = false;
    };
  }, [client, source.id]);

  return (
    <section className="pf-kpi" aria-label={`${source.label} KPI`}>
      <span className="pf-kpi-value">{value ?? '…'}</span>
      <span className="pf-kpi-label">{config?.title ?? source.label}</span>
    </section>
  );
}

function extractArgs(config?: BlockDefinition['config']): Record<string, unknown> {
  if (!config) return {};
  const { title, columns, pageSize, defaultSort, confirm, ...rest } = config;
  return rest;
}
