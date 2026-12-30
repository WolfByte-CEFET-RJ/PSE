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

import { getActivePse, formatPseEdition } from '../services/pseService';
import { getSystemConfig, buildFallbackSystemConfig, isEligibleForEvaluator } from '../services/systemService';
import {
  GLOBAL_SCOPE,
  KNOWN_TEAM_ROOTS,
  NO_TEAM_SCOPE,
  resolveUserTeamScopes,
} from '../services/cargosService';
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

  // Escopo de equipe selecionado manualmente na sessão (persistido no sessionStorage para sobreviver a F5)
  const [selectedTeamScope, setSelectedTeamScope] = useState(() => {
    try {
      return sessionStorage.getItem('pse_selected_team_scope') || null;
    } catch (_err) {
      return null;
    }
  });

  const handleSetActiveTeamScope = (scope) => {
    setSelectedTeamScope(scope);
    try {
      if (scope) {
        sessionStorage.setItem('pse_selected_team_scope', scope);
      } else {
        sessionStorage.removeItem('pse_selected_team_scope');
      }
    } catch (_err) {
      // ignora restrições de storage do navegador
    }
  };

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
              ultimoPchSemestre: perfil.ultimoPchSemestre ?? null,
              pchTotalHoras: perfil.pchTotalHoras ?? 0,
              pseHistory: Array.isArray(perfil.pseHistory) ? perfil.pseHistory : [],
              ultimoFormSaudeAno: perfil.ultimoFormSaudeAno ?? null,
              saude: perfil.saude ?? {},
              genero: perfil.genero,
              pcd: perfil.pcd,
              neurodivergente: perfil.neurodivergente,
              strikes: Array.isArray(perfil.strikes) ? perfil.strikes : [],
              strikesCount: Number(
                perfil.strikesCount ?? (Array.isArray(perfil.strikes) ? perfil.strikes.length : 0)
              ),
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
          // Limpa todos os dados do usuário no estado global e a visão de equipe salva
          setUser(null);
          setCurrentRole(ROLES.TRAINEE);
          handleSetActiveTeamScope(null);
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

  // ─── Sistema de Permissões (RBAC) & Escopo de Equipe ──────
  // ⚠️ IMPORTANTE: Todos os hooks (useMemo) devem ficar AQUI,
  // ANTES de qualquer return antecipado (if carregando).
  // Regra do React: hooks sempre precisam rodar na mesma ordem!

  const activeSemester = systemConfig?.semestreAtivo ?? buildFallbackSystemConfig().semestreAtivo;
  const isEvaluatorEligible = isEligibleForEvaluator(user?.semestreIngresso, activeSemester, currentRole);

  // Calcula as permissões com base no cargo atual + elegibilidade pós-carência (+6 meses).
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

    // DIDÁTICO [ETAPA 04]: Membro efetivo que já cumpriu a carência (+6m / 1 semestre completo)
    // ganha automaticamente permissão para participar da banca de Dinâmica e Entrevista.
    if (currentRole === ROLES.MEMBRO && isEvaluatorEligible) {
      return Array.from(
        new Set([
          ...basePermissions,
          PERMISSIONS.VIEW_DYNAMIC,
          PERMISSIONS.VIEW_INTERVIEW,
          PERMISSIONS.EVALUATE_INTERVIEW,
          PERMISSIONS.EVALUATE_CANDIDATE,
        ])
      );
    }

    return basePermissions;
  }, [currentRole, user?.pseStatus, isEvaluatorEligible]);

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

  // Equipes vinculadas ao usuário para isolamento de escopo (/pse/inscritos, /admin/case, /admin/usuarios)
  const userTeamScopes = useMemo(() => {
    if (!user) return [];
    if (currentRole === ROLES.ADMIN) {
      return KNOWN_TEAM_ROOTS;
    }
    return resolveUserTeamScopes(user, currentRole);
  }, [user, currentRole]);

  // Escopo ativo calculado de forma determinística (evita estados obsoletos entre contas)
  const activeTeamScope = useMemo(() => {
    if (!user) return NO_TEAM_SCOPE;

    if (currentRole === ROLES.ADMIN) {
      const allowedAdminScopes = [GLOBAL_SCOPE, ...userTeamScopes];
      return allowedAdminScopes.includes(selectedTeamScope)
        ? selectedTeamScope
        : GLOBAL_SCOPE;
    }

    if (userTeamScopes.length === 0) {
      return NO_TEAM_SCOPE;
    }

    return userTeamScopes.includes(selectedTeamScope)
      ? selectedTeamScope
      : userTeamScopes[0];
  }, [user, currentRole, userTeamScopes, selectedTeamScope]);

  const canSwitchTeamScope = currentRole === ROLES.ADMIN || userTeamScopes.length > 1;
  const isPchCollectionOpen = Boolean(systemConfig?.pchObrigatorio);
  const isPchHomeAlertEnabled = Boolean(
    systemConfig?.pchAlertaHome !== undefined
      ? systemConfig.pchAlertaHome
      : systemConfig?.pchObrigatorio
  );

  // Helper para comparar semestres/edições ignorando prefixos (ex: "PSE 2026.1" === "2026.1")
  const normalizeSem = (val) => {
    const formatted = formatPseEdition(val);
    return formatted !== '---' ? formatted : String(val ?? '').trim();
  };

  // Força o preenchimento da PCH como primeira tela ao entrar no sistema (sem permitir pular):
  // - Trainee ativo em um PSE aberto: precisa ter preenchido o PCH da edição atual.
  // - Membro ativo (membro, lider, gestor, admin): precisa ter preenchido o PCH do semestre ativo.
  const needsPchOnboarding = useMemo(() => {
    if (!user) return false;
    if (user.status === 'inativo') return false;

    if (currentRole === ROLES.TRAINEE) {
      if (!activePse?.edition) return false;
      if (user.pseStatus === 'reprovado' || user.pseStatus === 'desistiu') return false;
      return normalizeSem(user.ultimoPchSemestre) !== normalizeSem(activePse.edition);
    }

    if (!activeSemester) return false;
    return normalizeSem(user.ultimoPchSemestre) !== normalizeSem(activeSemester);
  }, [user, currentRole, activePse?.edition, activeSemester]);

  // DIDÁTICO [ETAPA 05]: Verifica automaticamente se o card de alerta na Home deve aparecer:
  // - Trainee ativo em um PSE aberto: precisa preencher o PCH da edição atual do PSE;
  // - Membro efetivo (membro, lider, gestor, admin): exibe o card na Home quando a coleta está aberta
  //   (pchObrigatorio === true), o alerta na Home está ligado (pchAlertaHome === true) e o seu
  //   ultimoPchSemestre for diferente do Semestre Global ativo.
  const isPchOutdated = useMemo(() => {
    if (!user) return false;

    if (currentRole === ROLES.TRAINEE) {
      if (!activePse?.edition) return false;
      if (user.pseStatus === 'reprovado' || user.pseStatus === 'desistiu') return false;
      return normalizeSem(user.ultimoPchSemestre) !== normalizeSem(activePse.edition);
    }

    if (!isPchCollectionOpen || !isPchHomeAlertEnabled) return false;
    return normalizeSem(user.ultimoPchSemestre) !== normalizeSem(activeSemester);
  }, [
    user,
    currentRole,
    activePse?.edition,
    isPchCollectionOpen,
    isPchHomeAlertEnabled,
    activeSemester,
  ]);

  const currentYear = String(new Date().getFullYear());
  const isHealthFormOutdated = useMemo(() => {
    if (!user || currentRole === ROLES.TRAINEE) return false;
    return String(user.ultimoFormSaudeAno ?? '') !== currentYear;
  }, [user, currentRole, currentYear]);

  // ─── Valor do Contexto ───────────────────────────────────────
  // DIDÁTICO [BLINDAGEM VULN-03]: Removida a função 'switchRole' global.
  // O cargo do usuário agora é estritamente derivado do banco de dados (Firestore)
  // e não pode ser manipulado client-side via DevTools.
  const contextValue = useMemo(() => ({
    user: user
      ? {
          ...user,
          role: currentRole,
          roleLabel: ROLE_LABELS[currentRole],
          isEvaluatorEligible,
          isPchOutdated,
          isHealthFormOutdated,
          teamScopes: userTeamScopes,
        }
      : null,
    setUser,
    currentRole,
    activePse,
    reloadPse,
    systemConfig,
    activeSemester,
    isEvaluatorEligible,
    isPchCollectionOpen,
    isPchOutdated,
    needsPchOnboarding,
    isHealthFormOutdated,
    reloadSystemConfig,
    permissions,
    hasPermission,
    hasAnyPermission,
    userTeamScopes,
    activeTeamScope,
    setActiveTeamScope: handleSetActiveTeamScope,
    canSwitchTeamScope,
  }), [
    user,
    currentRole,
    activePse,
    systemConfig,
    activeSemester,
    isEvaluatorEligible,
    isPchCollectionOpen,
    isPchOutdated,
    needsPchOnboarding,
    isHealthFormOutdated,
    permissions,
    userTeamScopes,
    activeTeamScope,
    canSwitchTeamScope,
  ]);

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
