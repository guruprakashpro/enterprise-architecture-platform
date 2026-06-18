import React from 'react';
import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from './Form';
import { renderWithPlatform } from '../test-utils';
import { buildFixtureCatalog } from '../client/memory-client';

const catalog = buildFixtureCatalog();
const products = catalog.find((s) => s.id === 'public.products')!;
const orders = catalog.find((s) => s.id === 'public.orders')!;
const customers = catalog.find((s) => s.id === 'public.customers')!;

describe('Form', () => {
  it('generates inputs from field metadata and omits generated/pk fields', () => {
    renderWithPlatform(<Form source={products} />);
    expect(screen.getByLabelText('Sku')).toBeInTheDocument();
    expect(screen.getByLabelText('Price')).toHaveAttribute('type', 'number');
    // id is pk + generated -> not rendered
    expect(screen.queryByLabelText('ID')).not.toBeInTheDocument();
  });

  it('renders an enum field as a select with metadata options', () => {
    renderWithPlatform(<Form source={customers} />);
    const tier = screen.getByLabelText('Tier') as HTMLSelectElement;
    const opts = Array.from(tier.options).map((o) => o.value);
    expect(opts).toEqual(expect.arrayContaining(['bronze', 'silver', 'gold']));
  });

  it('creates a record through the client', async () => {
    const { client } = renderWithPlatform(<Form source={products} />);
    await userEvent.type(screen.getByLabelText('Sku'), 'NEW-1');
    await userEvent.type(screen.getByLabelText('Name'), 'Brand New');
    await userEvent.type(screen.getByLabelText('Price'), '9.99');
    await userEvent.type(screen.getByLabelText('Stock'), '3');
    await userEvent.click(screen.getByRole('button', { name: /create/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/saved/i));
    const all = await client.query('public.products', { pageSize: 50 });
    expect(all.rows.some((r) => r.sku === 'NEW-1')).toBe(true);
  });

  it('shows read-only message when the source forbids the operation', () => {
    renderWithPlatform(<Form source={orders} />);
    expect(screen.getByText(/read-only/i)).toBeInTheDocument();
  });
});
