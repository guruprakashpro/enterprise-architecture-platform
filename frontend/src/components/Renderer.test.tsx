import React from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import type { PageDefinition } from '@platform/shared';
import { Renderer } from './Renderer';
import { renderWithPlatform } from '../test-utils';

const page: PageDefinition = {
  route: '/test',
  title: 'Test Page',
  blocks: [
    { id: 'k', component: 'KPI', sourceId: 'public.products', config: { title: 'Products' } },
    { id: 'g', component: 'DataGrid', sourceId: 'public.products', config: { columns: ['name'] } },
    { id: 'bad', component: 'DataGrid', sourceId: 'public.missing' },
  ],
};

describe('Renderer', () => {
  it('mounts the right components from a PageDefinition against the catalog', async () => {
    renderWithPlatform(<Renderer page={page} />);
    expect(await screen.findByText('Test Page')).toBeInTheDocument();
    // KPI + grid both reference products
    expect(await screen.findByText('Wireless Headphones')).toBeInTheDocument();
    // Unknown source is reported, not crashed
    expect(screen.getByText(/not in the catalog/i)).toBeInTheDocument();
  });
});
