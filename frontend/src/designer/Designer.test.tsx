import React from 'react';
import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Designer } from './Designer';
import { renderWithPlatform } from '../test-utils';

describe('Designer (integration)', () => {
  it('selects a source, adds a component, and reflects it in the PageDefinition + preview', async () => {
    renderWithPlatform(<Designer />);

    // Pick the Products source from the palette.
    await userEvent.click(await screen.findByRole('button', { name: /Products table/i }));

    // Add a DataGrid block.
    await userEvent.click(screen.getByRole('button', { name: '+ DataGrid' }));

    // The exported JSON now contains the block bound to public.products.
    const json = screen.getByTestId('page-json');
    await waitFor(() => {
      expect(json.textContent).toContain('"component": "DataGrid"');
      expect(json.textContent).toContain('"sourceId": "public.products"');
    });

    // The live preview renders real product rows.
    await waitFor(() => expect(screen.getByText('Wireless Headphones')).toBeInTheDocument());
  });

  it('removes a block from the canvas', async () => {
    renderWithPlatform(<Designer />);
    await userEvent.click(await screen.findByRole('button', { name: /Products table/i }));
    await userEvent.click(screen.getByRole('button', { name: '+ KPI' }));

    const json = screen.getByTestId('page-json');
    await waitFor(() => expect(json.textContent).toContain('"component": "KPI"'));

    await userEvent.click(screen.getByRole('button', { name: 'remove' }));
    await waitFor(() => expect(json.textContent).not.toContain('"component": "KPI"'));
  });

  it('only offers components compatible with the selected source', async () => {
    renderWithPlatform(<Designer />);
    // A procedure source: ProcedureRunner yes, DataGrid no.
    await userEvent.click(await screen.findByRole('button', { name: /Recalc Customer Loyalty/i }));
    expect(screen.getByRole('button', { name: '+ ProcedureRunner' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ DataGrid' })).not.toBeInTheDocument();
  });
});
