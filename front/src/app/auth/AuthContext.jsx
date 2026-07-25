import { createContext, useContext, useMemo, useState } from 'react';
import { ROLES, ROLE_PERMISSIONS, ROLE_LABELS } from './roles';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentRole, setCurrentRole] = useState(ROLES.TRAINEE);
  const [activeStageId, setActiveStageId] = useState("group-dynamic");

  const [user, setUser] = useState({
    id: '1',
    name: 'Rafael Souza',
    email: 'rafael@pse.com.br',
  });

  const permissions = useMemo(() => {
    return ROLE_PERMISSIONS[currentRole] ?? [];
  }, [currentRole]);

  const hasPermission = (permission) => {
    if (!permission) return true;
    return permissions.includes(permission);
  };

  const hasAnyPermission = (permissionArray = []) => {
    if (permissionArray.length === 0) return true;
    return permissionArray.some((perm) => permissions.includes(perm));
  };

  const switchRole = (newRole) => {
    if (ROLES[newRole.toUpperCase()] || Object.values(ROLES).includes(newRole)) {
      setCurrentRole(newRole);
      console.log(`[RBAC] Perfil alterado com sucesso para: ${newRole}`);
    } else {
      console.warn(`[RBAC] Cargo inválido tentado: ${newRole}`);
    }
  };

  const contextValue = useMemo(() => ({
    user: { ...user, role: currentRole, roleLabel: ROLE_LABELS[currentRole] },
    currentRole,
    activeStageId,
    setActiveStageId,
    permissions,
    hasPermission,
    hasAnyPermission,
    switchRole,
  }), [user, currentRole, activeStageId, permissions]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth() deve ser usado dentro de um <AuthProvider>');
  }

  return context;
}
