import { api } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useForm } from '../../hooks/useForm.js';
import { Button, Drawer, Input } from '../ui/index.jsx';

export function ChangePassword({ onClose }) {
  const toast = useToast();
  const form = useForm({ current: '', next: '' });
  const save = () => form.submit(async (values) => { await api.post('/auth/password', values); toast.success('Password changed'); onClose(); });
  return (
    <Drawer title="Change password" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={form.busy}>Change password</Button></>}>
      <Input label="Current password" type="password" autoComplete="current-password" required {...form.bind('current')} />
      <Input label="New password" type="password" autoComplete="new-password" required hint="At least 6 characters. Other devices will be signed out" {...form.bind('next')} />
    </Drawer>
  );
}
