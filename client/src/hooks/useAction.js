import { useState } from 'react';
import { useToast } from '../context/ToastContext.jsx';

/** Runs a change, blocks double clicks, and reports the outcome in a toast. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (work, success) => {
    if (busy) return false;
    setBusy(true);
    try {
      await work();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}
