import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setSignedOutHandler } from '../api/client.js';
import { setUnitOffset } from '../utils/format.js';
import { stopBackground } from '../utils/deviceAlerts.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined while checking
  const [error, setError] = useState(null);

  const accept = useCallback((profile) => {
    if (profile) setUnitOffset(profile.utcOffsetMinutes);
    setUser(profile);
  }, []);

  const check = useCallback(() => {
    setError(null);
    api.get('/auth/me').then(accept).catch((e) => (e.status === 401 ? setUser(null) : setError(e)));
  }, [accept]);

  useEffect(() => {
    setSignedOutHandler(() => setUser(null));
    check();
  }, [check]);

  const value = useMemo(() => ({
    user, error, retry: check,
    can: (...privileges) => privileges.some((p) => user?.privileges.includes(p)),
    login: async (email, password) => accept(await api.post('/auth/login', { email, password })),
    logout: async () => { await stopBackground(); await api.post('/auth/logout').catch(() => {}); setUser(null); },
  }), [user, error, check, accept]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
