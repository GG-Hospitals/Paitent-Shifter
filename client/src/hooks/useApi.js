import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';

/**
 * Loads data and keeps it fresh. Pass null as the path to wait.
 * With `poll`, reloads quietly on that interval while the tab is visible.
 */
export function useApi(path, params = {}, { poll } = {}) {
  const key = path ? JSON.stringify([path, params]) : null;
  const [state, setState] = useState({ key: null, data: null, error: null });
  const controller = useRef(null);

  const load = useCallback(async () => {
    if (!key) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const [target, query] = JSON.parse(key);
    try {
      const data = await api.get(target, query, current.signal);
      if (!current.signal.aborted) setState({ key, data, error: null });
    } catch (error) {
      // Keep showing the last good data if a background refresh fails.
      if (!current.signal.aborted) setState((s) => ({ key, data: s.key === key ? s.data : null, error }));
    }
  }, [key]);

  useEffect(() => {
    load();
    const timer = poll && setInterval(() => { if (!document.hidden) load(); }, poll);
    return () => { clearInterval(timer); controller.current?.abort(); };
  }, [load, poll]);

  // While filters change, the previous result of the same screen stays visible.
  return { data: state.data, error: state.error, loading: Boolean(key) && state.key !== key, reload: load };
}
