import { useState } from 'react';
import { useToast } from '../context/ToastContext.jsx';

/** Form state with server-side field errors. bind('name') gives value, onChange and error. */
export function useForm(initial) {
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (key, value) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors(({ [key]: _, ...rest }) => rest);
  };
  const bind = (key) => ({ value: values[key], onChange: (v) => set(key, v), error: errors[key] });
  const submit = async (work) => {
    if (busy) return;
    setBusy(true);
    try {
      await work(values);
    } catch (error) {
      setErrors(error.details ?? {});
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };
  return { values, set, setValues, bind, submit, busy };
}
