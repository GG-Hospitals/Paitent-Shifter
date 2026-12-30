import { ErrorState, Spinner } from './components/ui/index.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { LookupProvider } from './context/LookupContext.jsx';
import Login from './pages/auth/Login.jsx';
import { AppRoutes } from './routes/AppRoutes.jsx';

export function App() {
  const { user, error, retry } = useAuth();
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (user === undefined) return <Spinner />;
  if (!user) return <Login />;
  return <LookupProvider key={user.id}><AppRoutes /></LookupProvider>;
}
