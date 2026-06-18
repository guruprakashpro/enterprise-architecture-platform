import React from 'react';
import type { PageDefinition } from '@platform/shared';
import { usePlatform } from '../context';
import { COMPONENT_REGISTRY } from './registry';

/**
 * The true plug-and-play entry point: give it a PageDefinition and it mounts the
 * right components against the live catalog. This is what a developer embeds in
 * their own app.
 */
export function Renderer({ page }: { page: PageDefinition }) {
  const { getSource, loading, error } = usePlatform();

  if (loading) return <p className="pf-muted">Loading catalog…</p>;
  if (error) return <p className="pf-error">Failed to load catalog: {error}</p>;

  return (
    <div className="pf-page">
      <h2 className="pf-page-title">{page.title}</h2>
      <div className="pf-grid-layout">
        {page.blocks.map((block) => {
          const Component = COMPONENT_REGISTRY[block.component];
          const source = getSource(block.sourceId);
          if (!Component) {
            return (
              <div key={block.id} className="pf-card pf-error">
                Unknown component '{block.component}'.
              </div>
            );
          }
          if (!source) {
            return (
              <div key={block.id} className="pf-card pf-error">
                Source '{block.sourceId}' is not in the catalog (not exposed?).
              </div>
            );
          }
          return (
            <div key={block.id} className={block.component === 'KPI' ? 'pf-span-1' : 'pf-span-2'}>
              <Component source={source} config={block.config} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
