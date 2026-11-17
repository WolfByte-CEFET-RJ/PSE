// ============================================================
// AuthContext.jsx
// Contexto global de autenticação do sistema PSE.
//
// O que ele faz:
//   - "Vigia" o estado de login do Firebase 24/7 (onAuthStateChanged)
//   - Quando alguém loga → busca o perfil real no Firestore e
//     disponibiliza os dados para todo o app
//   - Quando alguém desloga → limpa os dados do usuário
//   - Mantém o sistema de RBAC (permissões por cargo)
//
// Qualquer tela pode acessar os dados do usuário logado com:
//   const { user, currentRole, hasPermission } = useAuth();
// ============================================================

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
// useEffect: executa código quando o componente é montado (iniciado)

import { onAuthStateChanged, signOut } from 'firebase/auth';
// onAuthStateChanged: "vigia" que avisa quando o estado de login muda

import { doc, getDoc } from 'firebase/firestore';
// doc: referência para um documento no Firestore
// getDoc: busca os dados de um documento no Firestore

import { auth, db } from '../services/firebase';
// auth e db: os dois serviços do Firebase configurados em firebase.js

import { getActivePse } from '../services/pseService';
import { getSystemConfig, buildFallbackSystemConfig, isEligibleForEvaluator } from '../services/systemService';
import { ROLES, ROLE_PERMISSIONS, ROLE_LABELS } from './roles';
import { PERMISSIONS } from './permissions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // ─── Estados do contexto ────────────────────────────────────

  // Dados do usuário logado (null = ninguém logado)
  const [user, setUser] = useState(null);

  // Cargo/perfil ativo (trainee, gestor, admin etc.)
  const [currentRole, setCurrentRole] = useState(ROLES.TRAINEE);

  // PSE Oficial atualmente em andamento (vem do Firestore)
  const [activePse, setActivePse] = useState(null);

  // Configuração Global do Ramo IEEE (/config/system -> semestreAtivo, pchObrigatorio, etc.)
  const [systemConfig, setSystemConfig] = useState(() => buildFallbackSystemConfig());

  // Controla se o Firebase ainda está verificando a sessão e carregando o PSE.
  const [carregando, setCarregando] = useState(true);

  // Função para recarregar manualmente o estado do PSE (útil após criar ou editar)
  const reloadPse = async () => {
    try {
      const pse = await getActivePse();
      setActivePse(pse);
    } catch (err) {
      // console.error("[AuthContext] Erro ao carregar PSE:", err);
    }
  };

  // Função para recarregar manualmente o Semestre Global (/config/system).
  // DIDÁTICO: Só consulta o Firestore se houver usuário autenticado (regra request.auth != null).
  const reloadSystemConfig = async () => {
    if (!auth.currentUser) {
      setSystemConfig(buildFallbackSystemConfig());
      return;
    }
    try {
      const cfg = await getSystemConfig();
      setSystemConfig(cfg);
    } catch (err) {
      // Mantém o fallback seguro caso haja falha transitória de rede
    }
  };

  // ─── Vigia de Sessão do Firebase ────────────────────────────
  // useEffect com [] = executa UMA VEZ quando o app abre.
  // Fica ativo em segundo plano o tempo todo (como um listener de evento).
  useEffect(() => {
    // onAuthStateChanged retorna uma função de "cancelamento" (unsubscribe).
    // Guardamos ela para cancelar o listener quando o componente for destruído.
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          // ✅ TEM alguém logado!
          // Busca o perfil completo no Firestore usando o UID do usuário.
          // doc(db, 'users', firebaseUser.uid) = "na coleção users, o documento cujo
          //   ID é o UID do usuário logado"
          const docRef = doc(db, 'users', firebaseUser.uid);
          const docSnap = await getDoc(docRef);

          if (docSnap.exists()) {
            // Perfil encontrado no banco! Pega os dados.
            let perfil = docSnap.data();

            // NOVO: A Trava de Bloqueio!
            if (perfil.pseStatus === 'bloqueado') {
              // Só deixamos passar se DUAS condições forem verdadeiras ao mesmo tempo:
              //   1. A flag 'isReenrolling' existe no sessionStorage
              //   2. O usuário está LITERALMENTE na tela de /signup (não em /login ou /home)
              const isNaTelaDeCadastro = window.location.pathname === '/signup';
              const flagAtiva = sessionStorage.getItem('isReenrolling') === 'true';

              if (!(flagAtiva && isNaTelaDeCadastro)) {
                await signOut(auth); // Desloga o usuário a força
                return; // Interrompe o resto do código
              }
            }

            // Sincroniza o e-mail: se o usuário confirmou a alteração de e-mail no Firebase Auth,
            // atualiza no Firestore para manter a consistência.
            if (firebaseUser.email && firebaseUser.email !== perfil.email) {
              const updateDoc = (await import('firebase/firestore')).updateDoc;
              await updateDoc(docRef, { email: firebaseUser.email });
              perfil.email = firebaseUser.email;
            }

            // Atualiza o estado global com os dados REAIS do usuário
            setUser({
              id: firebaseUser.uid,
              name: perfil.nome,
              pseStatus: perfil.pseStatus ?? null,
              email: perfil.email,
              matricula: perfil.matricula,
              telefone: perfil.telefone,
              teams: perfil.equipes ?? [],
              cargosAtivos: Array.isArray(perfil.cargosAtivos) ? perfil.cargosAtivos : [],
              semestreIngresso: perfil.semestreIngresso ?? null,
              semestreIngressoIndex: perfil.semestreIngressoIndex ?? null,
              genero: perfil.genero,
              pcd: perfil.pcd,
              neurodivergente: perfil.neurodivergente,
              cargo: perfil.cargo,
              status: perfil.status,
              photoURL: perfil.photoURL ?? null,
              criadoEm: perfil.criadoEm ?? null,
            });

            // Define o cargo real do usuário no sistema RBAC
            // (trainee, gestor, admin etc. → vem do banco, não é fixo!)
            setCurrentRole(perfil.cargo ?? ROLES.TRAINEE);
          } else {
            // UID existe no Auth mas não tem perfil no Firestore.
            // Aguardamos sem fazer nada — o onAuthStateChanged vai disparar
            // novamente assim que o perfil for criado.
          }
        } else {
          // 🔴 Ninguém logado (ou acabou de fazer logout)
          // Limpa todos os dados do usuário no estado global
          setUser(null);
          setCurrentRole(ROLES.TRAINEE);
        }
      } catch (err) {
        // console.error('[AuthContext] Erro na verificação de sessão:', err);
      } finally {
        // DIDÁTICO [BLINDAGEM VULN-16]: Carrega em paralelo o PSE ativo e o Semestre Global,
        // desativando o 'carregando' mesmo se houver erro transitório de rede.
        await Promise.all([reloadPse(), reloadSystemConfig()]);
        setCarregando(false);
      }
    });

    // Função de limpeza: cancela o listener quando o AuthProvider
    // for desmontado (evita vazamento de memória)
    return () => unsubscribe();
  }, []); // [] = roda só uma vez quando o app inicializa

  // ─── Sistema de Permissões (RBAC) ───────────────────────────
  // ⚠️ IMPORTANTE: Todos os hooks (useMemo) devem ficar AQUI,
  // ANTES de qualquer return antecipado (if carregando).
  // Regra do React: hooks sempre precisam rodar na mesma ordem!

  // Calcula as permissões com base no cargo atual do usuário.
  const permissions = useMemo(() => {
    const basePermissions = ROLE_PERMISSIONS[currentRole] ?? [];

    // DIDÁTICO: Trainee reprovado/desistente (oficializado na virada de fase)
    // perde o acesso às abas Agenda e Notificações. Home e Perfil continuam.
    const isEliminatedTrainee =
      currentRole === ROLES.TRAINEE &&
      (user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu');

    if (isEliminatedTrainee) {
      return basePermissions.filter(
        (perm) =>
          perm !== PERMISSIONS.VIEW_AGENDA &&
          perm !== PERMISSIONS.VIEW_NOTIFICATIONS
      );
    }

    return basePermissions;
  }, [currentRole, user?.pseStatus]);

  // Verifica se o usuário tem UMA permissão específica
  const hasPermission = (permission) => {
    if (!permission) return true;
    return permissions.includes(permission);
  };

  // Verifica se o usuário tem pelo menos UMA das permissões da lista
  const hasAnyPermission = (permissionArray = []) => {
    if (permissionArray.length === 0) return true;
    return permissionArray.some((perm) => permissions.includes(perm));
  };

  // ─── Valor do Contexto ───────────────────────────────────────
  // DIDÁTICO [BLINDAGEM VULN-03]: Removida a função 'switchRole' global.
  // O cargo do usuário agora é estritamente derivado do banco de dados (Firestore)
  // e não pode ser manipulado client-side via DevTools.
  const activeSemester = systemConfig?.semestreAtivo ?? buildFallbackSystemConfig().semestreAtivo;
  const isEvaluatorEligible = isEligibleForEvaluator(user?.semestreIngresso, activeSemester, currentRole);

  const contextValue = useMemo(() => ({
    user: user
      ? {
          ...user,
          role: currentRole,
          roleLabel: ROLE_LABELS[currentRole],
          isEvaluatorEligible,
        }
      : null,
    setUser,
    currentRole,
    activePse,
    reloadPse,
    systemConfig,
    activeSemester,
    isEvaluatorEligible,
    reloadSystemConfig,
    permissions,
    hasPermission,
    hasAnyPermission,
  }), [user, currentRole, activePse, systemConfig, activeSemester, isEvaluatorEligible, permissions]);

  // ─── Tela de Carregamento ────────────────────────────────────
  // Só AGORA (depois de todos os hooks) podemos fazer o return antecipado.
  // Enquanto o Firebase ainda verifica a sessão (~1 segundo),
  // mostramos uma tela neutra para evitar "piscar" ou redirecionar errado.
  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-text-secondary animate-pulse">Carregando...</p>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook personalizado para acessar o contexto facilmente em qualquer tela:
//   const { user } = useAuth();
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth() deve ser usado dentro de um <AuthProvider>');
  }

  return context;
}
