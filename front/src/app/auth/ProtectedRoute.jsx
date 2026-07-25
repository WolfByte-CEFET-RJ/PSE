import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ permission, children, redirectTo = '/home' }) {
  const { hasPermission } = useAuth();

  if (!hasPermission(permission)) {
    console.warn(`[RBAC] Acesso negado à rota protegida. Redirecionando para: ${redirectTo}`);
    return <Navigate to={redirectTo} replace />;
  }

  return children;
}
