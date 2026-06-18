import React from 'react';
import { render } from '@testing-library/react';
import type { Role } from '@platform/shared';
import { PlatformProvider } from './context';
import { InMemoryDataClient } from './client/memory-client';

/** Render a tree wrapped in a PlatformProvider backed by the in-memory client. */
export function renderWithPlatform(ui: React.ReactElement, role: Role = 'editor') {
  const client = new InMemoryDataClient(role);
  const result = render(<PlatformProvider client={client}>{ui}</PlatformProvider>);
  return { ...result, client };
}
