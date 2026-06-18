import React from 'react';
import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProcedureRunner } from './ProcedureRunner';
import { renderWithPlatform } from '../test-utils';
import { buildFixtureCatalog } from '../client/memory-client';

const lowStock = buildFixtureCatalog().find((s) => s.id === 'public.get_low_stock_products')!;

describe('ProcedureRunner', () => {
  it('renders a param input from routine metadata and runs it', async () => {
    renderWithPlatform(<ProcedureRunner source={lowStock} config={{ title: 'Low stock' }} />);
    const input = screen.getByLabelText('threshold', { exact: false }) as HTMLInputElement;
    await userEvent.type(input, '10');
    await userEvent.click(screen.getByRole('button', { name: /run/i }));
    await waitFor(() => expect(screen.getByText(/3 row/i)).toBeInTheDocument());
    expect(screen.getByText('Espresso Machine')).toBeInTheDocument();
  });
});
