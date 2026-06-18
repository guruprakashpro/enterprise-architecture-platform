import React from 'react';
import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataGrid } from './DataGrid';
import { renderWithPlatform } from '../test-utils';
import { buildFixtureCatalog } from '../client/memory-client';

const products = buildFixtureCatalog().find((s) => s.id === 'public.products')!;

describe('DataGrid', () => {
  it('renders rows with metadata-driven formatting', async () => {
    renderWithPlatform(<DataGrid source={products} config={{ columns: ['name', 'price', 'active'] }} />);
    expect(await screen.findByText('Wireless Headphones')).toBeInTheDocument();
    // money formatting
    expect(screen.getByText('$199.99')).toBeInTheDocument();
    // boolean formatting (at least one checkmark)
    expect(screen.getAllByText('✓').length).toBeGreaterThan(0);
  });

  it('filters via the search box', async () => {
    renderWithPlatform(<DataGrid source={products} config={{ columns: ['name'] }} />);
    await screen.findByText('Wireless Headphones');
    await userEvent.type(screen.getByLabelText('search'), 'Espresso');
    await waitFor(() => {
      expect(screen.getByText('Espresso Machine')).toBeInTheDocument();
      expect(screen.queryByText('Wireless Headphones')).not.toBeInTheDocument();
    });
  });

  it('shows the configured title and column headers', async () => {
    renderWithPlatform(<DataGrid source={products} config={{ title: 'My Products', columns: ['sku', 'name'] }} />);
    expect(await screen.findByText('My Products')).toBeInTheDocument();
    expect(screen.getByText('Sku')).toBeInTheDocument();
    expect(screen.getByText('Name')).toBeInTheDocument();
  });
});
