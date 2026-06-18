import React, { useEffect, useMemo, useState } from 'react';
import type { BlockDefinition, DataSource, QueryRequest } from '@platform/shared';
import { usePlatform } from '../context';
import { formatCell } from './format';

interface Props {
  source: DataSource;
  config?: BlockDefinition['config'];
  onEdit?: (row: Record<string, unknown>) => void;
}

/**
 * Metadata-driven data table: columns, sorting, search and pagination are all
 * derived from the source. Drop it on a page with just a sourceId.
 */
export function DataGrid({ source, config, onEdit }: Props) {
  const { client } = usePlatform();
  const columns = useMemo(() => {
    const names = config?.columns ?? source.fields.map((f) => f.name);
    return names.map((n) => source.fields.find((f) => f.name === n)).filter(Boolean) as DataSource['fields'];
  }, [source, config]);

  const [page, setPage] = useState(1);
  const [pageSize] = useState(config?.pageSize ?? 25);
  const [sort, setSort] = useState(config?.defaultSort);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  // Search the first text column among those displayed, so it matches what the
  // user can actually see (falling back to any text field on the source).
  const searchField =
    columns.find((f) => f.uiType === 'text' || f.uiType === 'longtext') ??
    source.fields.find((f) => f.uiType === 'text' || f.uiType === 'longtext');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const req: QueryRequest = {
      page,
      pageSize,
      sort,
      filters: search && searchField ? [{ field: searchField.name, op: 'like', value: search }] : [],
    };
    client
      .query(source.id, req)
      .then((res) => {
        if (!active) return;
        setRows(res.rows);
        setTotal(res.total);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [client, source.id, page, pageSize, sort, search]);

  const toggleSort = (name: string) =>
    setSort((s) => (s?.field === name ? { field: name, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { field: name, dir: 'asc' }));

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="pf-card" aria-label={`${source.label} grid`}>
      <header className="pf-card-head">
        <h3>{config?.title ?? source.label}</h3>
        {searchField && (
          <input
            className="pf-input pf-search"
            placeholder={`Search ${searchField.label}…`}
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            aria-label="search"
          />
        )}
      </header>
      <div className="pf-table-wrap">
        <table className="pf-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.name} onClick={() => toggleSort(c.name)} className="pf-th" role="columnheader">
                  {c.label}
                  {sort?.field === c.name ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
              {onEdit && <th className="pf-th" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c.name} className="pf-td">
                    {formatCell(c, row[c.name])}
                  </td>
                ))}
                {onEdit && (
                  <td className="pf-td">
                    <button className="pf-btn pf-btn-ghost" onClick={() => onEdit(row)}>
                      Edit
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td className="pf-td pf-empty" colSpan={columns.length + (onEdit ? 1 : 0)}>
                  No rows
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer className="pf-card-foot">
        <span className="pf-muted">
          {total} row{total === 1 ? '' : 's'}
        </span>
        <div className="pf-pager">
          <button className="pf-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </button>
          <span className="pf-muted">
            Page {page} / {pages}
          </span>
          <button className="pf-btn" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      </footer>
    </section>
  );
}
