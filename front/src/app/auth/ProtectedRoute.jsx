import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute({
  permission,
  children,
  redirectTo = '/login',
  allowWithoutPch = false,
}) {
  const { user, hasPermission, needsPchOnboarding } = useAuth();

  // Se não estiver logado, redireciona para o login
  if (!user) {
    return <Navigate to={redirectTo} replace />;
  }

  // Força preenchimento da PCH antes de acessar qualquer tela do aplicativo
  if (!allowWithoutPch && needsPchOnboarding) {
    return <Navigate to="/pch" replace />;
  }

  // Se precisa de uma permissão específica e não tem, redireciona para a home
  if (permission && !hasPermission(permission)) {
    return <Navigate to="/home" replace />;
  }

  return children;
}
