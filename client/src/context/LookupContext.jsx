import { createContext, useContext, useMemo } from 'react';
import { useApi } from '../hooks/useApi.js';

const LookupContext = createContext(null);
/** Option lists for dropdowns. Call reload() after changing any of them. */
export const useLookups = () => useContext(LookupContext);

const EMPTY = { buildings: [], floors: [], areas: [], departments: [], roles: [], equipmentTypes: [], tasks: [], reasons: [], transporters: [], shifts: [], tags: [] };

export function LookupProvider({ children }) {
  const { data, reload } = useApi('/lookups');
  const value = useMemo(() => ({ ...EMPTY, ...data, reload }), [data, reload]);
  return <LookupContext.Provider value={value}>{children}</LookupContext.Provider>;
}
