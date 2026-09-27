import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ permission, children, redirectTo = '/login' }) {
  const { user, hasPermission } = useAuth();

  // Se não estiver logado, redireciona para o login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Se precisa de uma permissão específica e não tem, redireciona para a home
  if (permission && !hasPermission(permission)) {
    // console.warn(`[RBAC] Acesso negado à rota protegida. Redirecionando para: /home`);
    return <Navigate to="/home" replace />;
  }

  return children;
}
