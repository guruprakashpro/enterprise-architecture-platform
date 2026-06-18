import React, { useMemo, useState } from 'react';
import type { BlockDefinition, ComponentKey, DataSource, PageDefinition } from '@platform/shared';
import { usePlatform } from '../context';
import { Renderer } from '../components/Renderer';
import { compatibleComponents, makeBlock } from './compatibility';

/**
 * Visual page builder. Pick a data source, pick a compatible component, drop it
 * on the canvas, tweak its config, and watch the live preview. Export produces a
 * PageDefinition JSON — the exact artifact the Renderer consumes at runtime.
 */
export function Designer() {
  const { catalog } = usePlatform();
  const [selectedId, setSelectedId] = useState<string>();
  const [blocks, setBlocks] = useState<BlockDefinition[]>([]);
  const [title, setTitle] = useState('My Page');
  const [route, setRoute] = useState('/my-page');
  const [savedMsg, setSavedMsg] = useState<string>();

  const selected = catalog.find((s) => s.id === selectedId);
  const page: PageDefinition = useMemo(() => ({ route, title, blocks }), [route, title, blocks]);

  const tables = catalog.filter((s) => s.kind === 'table' || s.kind === 'view');
  const routines = catalog.filter((s) => s.kind === 'procedure' || s.kind === 'function');

  const addBlock = (component: ComponentKey) => {
    if (!selected) return;
    setBlocks((b) => [...b, makeBlock(component, selected)]);
  };
  const removeBlock = (id: string) => setBlocks((b) => b.filter((x) => x.id !== id));
  const move = (id: string, dir: -1 | 1) =>
    setBlocks((b) => {
      const i = b.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= b.length) return b;
      const copy = [...b];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  const patchConfig = (id: string, patch: Record<string, unknown>) =>
    setBlocks((b) => b.map((x) => (x.id === id ? { ...x, config: { ...x.config, ...patch } } : x)));

  return (
    <div className="pf-designer">
      <div className="pf-designer-cols">
        {/* Palette ------------------------------------------------------- */}
        <aside className="pf-card pf-palette" aria-label="source palette">
          <header className="pf-card-head"><h3>1 · Data sources</h3></header>
          <div className="pf-palette-body">
            <p className="pf-muted pf-section">Tables &amp; views</p>
            {tables.map((s) => (
              <SourceRow key={s.id} source={s} active={s.id === selectedId} onClick={() => setSelectedId(s.id)} />
            ))}
            <p className="pf-muted pf-section">Procedures &amp; functions</p>
            {routines.map((s) => (
              <SourceRow key={s.id} source={s} active={s.id === selectedId} onClick={() => setSelectedId(s.id)} />
            ))}
          </div>
        </aside>

        {/* Builder ------------------------------------------------------- */}
        <section className="pf-card pf-builder" aria-label="page builder">
          <header className="pf-card-head"><h3>2 · Build the page</h3></header>
          <div className="pf-builder-body">
            <div className="pf-form pf-page-meta">
              <div className="pf-field">
                <label htmlFor="dz-title">Page title</label>
                <input id="dz-title" className="pf-input" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="pf-field">
                <label htmlFor="dz-route">Route</label>
                <input id="dz-route" className="pf-input" value={route} onChange={(e) => setRoute(e.target.value)} />
              </div>
            </div>

            {selected ? (
              <div className="pf-add-row">
                <span className="pf-muted">Add component for <strong>{selected.label}</strong>:</span>
                {compatibleComponents(selected).map((c) => (
                  <button key={c} className="pf-btn pf-btn-primary" onClick={() => addBlock(c)}>
                    + {c}
                  </button>
                ))}
              </div>
            ) : (
              <p className="pf-muted">Select a data source on the left to add components.</p>
            )}

            <ol className="pf-block-list">
              {blocks.length === 0 && <li className="pf-muted">No blocks yet.</li>}
              {blocks.map((b, i) => (
                <li key={b.id} className="pf-block">
                  <div className="pf-block-head">
                    <strong>{b.component}</strong> <span className="pf-muted">· {b.sourceId}</span>
                    <span className="pf-block-actions">
                      <button className="pf-btn pf-btn-ghost" disabled={i === 0} onClick={() => move(b.id, -1)} aria-label="move up">↑</button>
                      <button className="pf-btn pf-btn-ghost" disabled={i === blocks.length - 1} onClick={() => move(b.id, 1)} aria-label="move down">↓</button>
                      <button className="pf-btn pf-btn-ghost" onClick={() => removeBlock(b.id)} aria-label="remove">✕</button>
                    </span>
                  </div>
                  <BlockConfig block={b} source={catalog.find((s) => s.id === b.sourceId)!} onPatch={(p) => patchConfig(b.id, p)} />
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>

      {/* Preview + export ----------------------------------------------- */}
      <section className="pf-card pf-preview" aria-label="live preview">
        <header className="pf-card-head">
          <h3>3 · Live preview &amp; export</h3>
          <span className="pf-block-actions">
            <button className="pf-btn" onClick={() => downloadJson(page)}>Download JSON</button>
            <button className="pf-btn pf-btn-primary" onClick={() => save(page, setSavedMsg)}>Save to backend</button>
          </span>
        </header>
        {savedMsg && <p className="pf-success" role="status">{savedMsg}</p>}
        <div className="pf-preview-body">
          <Renderer page={page} />
        </div>
        <details className="pf-json">
          <summary>PageDefinition JSON</summary>
          <pre data-testid="page-json">{JSON.stringify(page, null, 2)}</pre>
        </details>
      </section>
    </div>
  );
}

function SourceRow({ source, active, onClick }: { source: DataSource; active: boolean; onClick: () => void }) {
  return (
    <button className={`pf-source-row${active ? ' pf-active' : ''}`} onClick={onClick}>
      <span>{source.label}</span>
      <span className="pf-muted pf-kind">{source.kind}</span>
    </button>
  );
}

function BlockConfig({ block, source, onPatch }: { block: BlockDefinition; source: DataSource; onPatch: (p: Record<string, unknown>) => void }) {
  return (
    <div className="pf-block-config">
      <div className="pf-field">
        <label>Title</label>
        <input className="pf-input" value={String(block.config?.title ?? '')} onChange={(e) => onPatch({ title: e.target.value })} aria-label={`${block.id}-title`} />
      </div>
      {block.component === 'DataGrid' && (
        <>
          <div className="pf-field">
            <label>Page size</label>
            <input className="pf-input" type="number" value={block.config?.pageSize ?? 10} onChange={(e) => onPatch({ pageSize: Number(e.target.value) })} />
          </div>
          <fieldset className="pf-cols">
            <legend className="pf-muted">Columns</legend>
            {source.fields.map((f) => {
              const cols = (block.config?.columns as string[]) ?? [];
              const checked = cols.includes(f.name);
              return (
                <label key={f.name} className="pf-col-toggle">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onPatch({ columns: e.target.checked ? [...cols, f.name] : cols.filter((c) => c !== f.name) })}
                  />
                  {f.label}
                </label>
              );
            })}
          </fieldset>
        </>
      )}
    </div>
  );
}

function downloadJson(page: PageDefinition) {
  const blob = new Blob([JSON.stringify(page, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${page.route.replace(/\W+/g, '-').replace(/^-|-$/g, '')}.page.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function save(page: PageDefinition, setMsg: (s: string) => void) {
  try {
    const res = await fetch('http://localhost:3001/api/pages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(page),
    });
    setMsg(res.ok ? `Saved ${page.route} to backend.` : `Backend returned ${res.status}.`);
  } catch {
    setMsg('Backend not reachable — use Download JSON instead (standalone mode).');
  }
}
