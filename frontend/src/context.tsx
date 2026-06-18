import React, { createContext, useContext, useEffect, useState } from 'react';
import type { DataSource } from '@platform/shared';
import type { DataClient } from './client/types';

interface PlatformContextValue {
  client: DataClient;
  catalog: DataSource[];
  loading: boolean;
  error?: string;
  getSource: (id: string) => DataSource | undefined;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

/**
 * Provides the data client and loads the metadata catalog once. Every component
 * reads its source metadata from here, so dropping a component on a page needs
 * nothing but a sourceId.
 */
export function PlatformProvider({ client, children }: { client: DataClient; children: React.ReactNode }) {
  const [catalog, setCatalog] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    client
      .getCatalog()
      .then((c) => active && setCatalog(c))
      .catch((e) => active && setError(String(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [client]);

  const value: PlatformContextValue = {
    client,
    catalog,
    loading,
    error,
    getSource: (id) => catalog.find((s) => s.id === id),
  };
  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within a PlatformProvider');
  return ctx;
}
