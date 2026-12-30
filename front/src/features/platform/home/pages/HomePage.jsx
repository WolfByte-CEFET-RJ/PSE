import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, doc, updateDoc, arrayUnion } from "firebase/firestore";
import { db } from "../../../../app/services/firebase";
import { useAuth } from "../../../../app/auth/AuthContext";
import { formatPseEdition } from "../../../../app/services/pseService";
import { getEvaluatorEligibilityDetails } from "../../../../app/services/systemService";
import {
  formatEquipeDisplayName,
  resolveInitialTraineeCargo,
} from "../../../../app/config/pseTeams";
import { CandidateProgressCard } from "../../../../components/composed/CandidateProgressCard/CandidateProgressCard";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { Button } from "../../../../components/ui/Button/Button";
import { SegmentedFilter } from "../../../../components/ui/SegmentedFilter/SegmentedFilter";
import {
  filterItems,
  navigationItems,
} from "../../../../app/config/navigation";

// Mapeamento de etapas do PSE para steps do card
const ETAPAS_ORDER = ['inscricao', 'dinamica', 'entrevista', 'case'];
const ETAPAS_LABELS = {
  inscricao: 'Inscrição',
  dinamica: 'Dinâmica em grupo',
  entrevista: 'Entrevista',
  case: 'Case',
};

// DIDÁTICO: Rotas específicas por perfil para cada etapa do PSE:
// 1. Candidato (Trainee) abre suas próprias páginas de acompanhamento/agendamento.
const ETAPAS_TRAINEE_ROUTES = {
  inscricao: '/pse/inscricao',
  dinamica: '/dynamic',
  entrevista: '/interview',
  case: '/case',
};

// 2. Admin / Gestor abre diretamente os painéis de gestão de cada etapa (incluindo /pse/inscritos na Etapa 1).
const ETAPAS_MANAGER_ROUTES = {
  inscricao: '/pse/inscritos',
  dinamica: '/admin/dinamicas',
  entrevista: '/admin/entrevistas',
  case: '/admin/case',
};

// 3. Líder atua na Dinâmica, Entrevista (aprova e avalia) e Case da própria equipe (/admin/case).
const ETAPAS_LIDER_ROUTES = {
  inscricao: null,
  dinamica: '/admin/dinamicas',
  entrevista: '/admin/entrevistas',
  case: '/admin/case',
};

// 4. Membro apto (+6 meses) e Avaliador atuam livremente na Dinâmica e Entrevista (Case fica restrito a Líder/Gestor/Admin).
const ETAPAS_EVALUATOR_ROUTES = {
  inscricao: null,
  dinamica: '/admin/dinamicas',
  entrevista: '/admin/entrevistas',
  case: null,
};

// DIDÁTICO: Configuração do banner comemorativo exibido uma única vez quando o trainee
// avança da Dinâmica -> Entrevista ou da Entrevista -> Case.
const STAGE_CONGRATS_CONFIG = {
  entrevista: {
    emoji: "🎉",
    badge: "Nova Etapa Desbloqueada",
    previousStageLabel: "Dinâmica em Grupo",
    nextStageLabel: "Entrevista Individual",
    actionLabel: "Ir para Entrevista ➔",
    targetRoute: "/interview",
  },
  case: {
    emoji: "🚀",
    badge: "Etapa Final Desbloqueada",
    previousStageLabel: "Entrevista",
    nextStageLabel: "Case Prático",
    actionLabel: "Abrir Meu Case ➔",
    targetRoute: "/case",
  },
};

function buildStepsFromApplication(app, routesMap = ETAPAS_TRAINEE_ROUTES) {
  if (!app) return [];

  const currentIdx = ETAPAS_ORDER.indexOf(app.etapaAtual ?? 'inscricao');

  return ETAPAS_ORDER.map((etapa, i) => {
    let status = 'upcoming';
    let result = null;

    if (i < currentIdx) {
      status = 'completed';
      result = 'aprovado';
    } else if (i === currentIdx) {
      status = 'current';
      result = app.status === 'aprovado' ? 'aprovado' : 'em_avaliacao';
    }

    const route = routesMap[etapa] ?? null;
    const isRestrictedStage = routesMap !== ETAPAS_TRAINEE_ROUTES && route === null;

    return {
      id: etapa,
      title: ETAPAS_LABELS[etapa],
      description: isRestrictedStage
        ? (etapa === 'case' ? 'Avaliação exclusiva de Liderança, Gestão e Admin.' : 'Acesso informativo.')
        : status === 'completed'
          ? 'Etapa concluída.'
          : status === 'current'
            ? 'Etapa em andamento.'
            : 'Aguardando liberação.',
      status,
      route,
      result,
    };
  });
}

export function HomePage() {
  const navigate = useNavigate();
  const { user, setUser, activePse, activeSemester, isPchOutdated, isHealthFormOutdated } = useAuth();
  const [activeFilter, setActiveFilter] = useState("all");
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [latestApp, setLatestApp] = useState(null);
  const [fetchError, setFetchError] = useState(false); // Diferencia erro de conexão de "sem inscrição"
  const [interviewAlertStats, setInterviewAlertStats] = useState(null);
  const [stageCongratsBanner, setStageCongratsBanner] = useState(null);
  const recordedCongratsKeyRef = useRef(null);

  const memberEligibility = user?.role === 'membro'
    ? getEvaluatorEligibilityDetails(user?.semestreIngresso, activeSemester, user?.role)
    : null;

  // DIDÁTICO: Boas-vindas oficial exibida 1 única vez (0 leituras extras no Firestore) quando o
  // candidato é aprovado na etapa final (Case) e toma posse como Membro Efetivo no fechamento do PSE.
  useEffect(() => {
    if (!user?.id || user?.role !== 'membro' || user?.status === 'inativo') return;

    const history = Array.isArray(user.pseHistory) ? user.pseHistory : [];
    const approvedCaseEntry = [...history]
      .reverse()
      .find(
        (entry) =>
          String(entry?.status ?? '').toLowerCase() === 'aprovado' &&
          String(entry?.lastStage ?? '').toLowerCase() === 'case'
      );

    if (!approvedCaseEntry) return;

    const entryEd = formatPseEdition(approvedCaseEntry.edition);
    const activeSemFormatted = formatPseEdition(activeSemester);
    const userSemFormatted = formatPseEdition(user.semestreIngresso);

    // Garante que veteranos de semestres passados não recebam o card por engano
    const isCurrentCyclePromotion =
      (entryEd !== '---' && entryEd === activeSemFormatted) ||
      (userSemFormatted !== '---' && userSemFormatted === activeSemFormatted);
    if (!isCurrentCyclePromotion) return;

    const congratsKey = `${entryEd !== '---' ? entryEd : activeSemFormatted}_boas_vindas_membro`;
    const storageKey = `pse_seen_congrats_${user.id}_${congratsKey}`;

    let hasSeenLocal = false;
    try {
      hasSeenLocal = localStorage.getItem(storageKey) === "1";
    } catch (_e) {
      hasSeenLocal = false;
    }
    const hasSeenRemote =
      Array.isArray(user?.seenStageCongrats) &&
      user.seenStageCongrats.includes(congratsKey);

    let teamDisplay = "Ramo IEEE";
    if (approvedCaseEntry.team) {
      const resolved = resolveInitialTraineeCargo(approvedCaseEntry.team);
      teamDisplay =
        resolved.subequipe && resolved.subequipe !== "Geral"
          ? `${resolved.equipeNome} (${resolved.subequipe})`
          : resolved.equipeNome;
    } else if (Array.isArray(user.teams) && user.teams[0]) {
      teamDisplay = formatEquipeDisplayName(user.teams[0]);
    }

    const bannerPayload = {
      key: congratsKey,
      isMemberWelcome: true,
      emoji: "🏆",
      badge: `Aprovação Final • Edição ${entryEd !== '---' ? entryEd : activeSemFormatted}`,
      teamDisplay,
      actionLabel: isHealthFormOutdated ? "Preencher Ficha de Saúde ➔" : "Conhecer Meu Perfil ➔",
      targetRoute: isHealthFormOutdated ? "/perfil/saude" : "/perfil",
    };

    if (recordedCongratsKeyRef.current === congratsKey) {
      setStageCongratsBanner(bannerPayload);
      return;
    }

    if (!hasSeenRemote && !hasSeenLocal) {
      recordedCongratsKeyRef.current = congratsKey;
      setStageCongratsBanner(bannerPayload);

      try {
        localStorage.setItem(storageKey, "1");
      } catch (_e) {
        // ignora restrições de storage privado
      }

      updateDoc(doc(db, 'users', user.id), {
        seenStageCongrats: arrayUnion(congratsKey),
      }).catch(() => null);

      setUser?.((prev) =>
        prev
          ? {
              ...prev,
              seenStageCongrats: Array.from(
                new Set([...(prev.seenStageCongrats || []), congratsKey])
              ),
            }
          : prev
      );
    }
  }, [
    user?.id,
    user?.role,
    user?.status,
    user?.semestreIngresso,
    user?.pseHistory,
    user?.seenStageCongrats,
    user?.teams,
    activeSemester,
    isHealthFormOutdated,
    setUser,
  ]);

  useEffect(() => {
    const fetchLatestApp = async () => {
      try {
        // Apenas candidatos (trainees) possuem histórico de inscrições em applications
        if (user.role !== 'trainee') {
          setLoading(false);
          return;
        }

        const appsQ = query(collection(db, 'applications'), where('userId', '==', user.id));
        const appsSnap = await getDocs(appsQ);
        if (!appsSnap.empty) {
          const allApps = appsSnap.docs.map(d => d.data());
          // Ordena pela data de inscrição (mais recente primeiro)
          allApps.sort((a, b) => {
            if (a.inscritoEm && b.inscritoEm) {
              return b.inscritoEm.toMillis() - a.inscritoEm.toMillis();
            }
            return String(b.edition ?? '').localeCompare(String(a.edition ?? ''));
          });
          setLatestApp(allApps[0]);
        }
      } catch (_err) {
        // console.error('[HomePage] Erro ao buscar última inscrição:', _err);
        setFetchError(true); // Marca falha de rede/permissão para exibir aviso apropriado
      } finally {
        setLoading(false);
      }
    };

    if (!user?.id) {
      setLoading(false);
      return;
    }

    setFetchError(false);

    if (!activePse) {
      setProgressData(null);
      fetchLatestApp();
      return;
    }

    const fetchProgress = async () => {
      try {
        if (user.role === 'admin' || user.role === 'gestor') {
          // Admin/Gestor: acompanha a etapa ativa do PSE apontando para as rotas administrativas
          const steps = buildStepsFromApplication(
            {
              etapaAtual: activePse.activeStageId,
              status: 'aprovado',
            },
            ETAPAS_MANAGER_ROUTES
          );

          setProgressData({
            title: user.role === 'admin' ? 'Visão Admin: PSE Ativo' : 'Visão Gestão: PSE Ativo',
            actionLabel: 'Gerenciar etapa',
            steps,
            nextActivity: null,
          });
          setLoading(false);
          return;
        }

        if (user.role === 'lider') {
          // DIDÁTICO [ETAPA 04]: Líder avalia/aprova Dinâmica e Entrevista (abertas) + Case da sua equipe
          const steps = buildStepsFromApplication(
            {
              etapaAtual: activePse.activeStageId,
              status: 'aprovado',
            },
            ETAPAS_LIDER_ROUTES
          );

          setProgressData({
            title: 'Visão Liderança: PSE Ativo',
            actionLabel: 'Abrir painel de avaliação',
            steps,
            nextActivity: null,
          });
          setLoading(false);
          return;
        }

        if (user.role === 'avaliador' || (user.role === 'membro' && user.isEvaluatorEligible)) {
          // DIDÁTICO [ETAPA 04]: Qualquer membro com +6 meses (1 semestre efetivo) ou avaliador
          // participa da banca de Dinâmica em Grupo e Entrevista sem restrição de equipe.
          const steps = buildStepsFromApplication(
            {
              etapaAtual: activePse.activeStageId,
              status: 'aprovado',
            },
            ETAPAS_EVALUATOR_ROUTES
          );

          setProgressData({
            title: 'Visão Banca Avaliadora: PSE Ativo',
            actionLabel: 'Abrir painel de avaliação',
            steps,
            nextActivity: null,
          });
          setLoading(false);
          return;
        }

        if (user.role === 'membro') {
          // Membros em carência (< 1 semestre completo) não acessam as bancas do PSE
          setProgressData(null);
          setLoading(false);
          return;
        }

        // Buscar inscrição do trainee na edição atual
        const appsQ = query(
          collection(db, 'applications'),
          where('userId', '==', user.id),
          where('edition', '==', activePse.edition)
        );
        const appsSnap = await getDocs(appsQ);

        if (!appsSnap.empty) {
          const appDoc = appsSnap.docs[0];
          const app = appDoc.data();
          setLatestApp({ id: appDoc.id, ...app });

          // DIDÁTICO: O encerramento oficial só ocorre quando user.pseStatus foi consolidado na virada de etapa
          if (user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu') {
            setProgressData(null);
            setLoading(false);
            return;
          }

          // DIDÁTICO: Exibe o card de parabéns somente na 1ª vez que a Home carrega após o trainee
          // avançar para Entrevista ou Case, gravando imediatamente em users/{uid}.seenStageCongrats
          // (e espelho local) para não repetir nos próximos logins ou em outros dispositivos.
          if (!['reprovado', 'desistiu'].includes(app.status)) {
            const stageCfg = STAGE_CONGRATS_CONFIG[app.etapaAtual];
            if (stageCfg) {
              const normalizedEd = formatPseEdition(activePse.edition);
              const congratsKey = `${normalizedEd}_${app.etapaAtual}`;
              const storageKey = `pse_seen_congrats_${user.id}_${congratsKey}`;

              let hasSeenLocal = false;
              try {
                hasSeenLocal = localStorage.getItem(storageKey) === "1";
              } catch (_e) {
                hasSeenLocal = false;
              }
              const hasSeenRemote =
                Array.isArray(user?.seenStageCongrats) &&
                user.seenStageCongrats.includes(congratsKey);

              if (recordedCongratsKeyRef.current === congratsKey) {
                setStageCongratsBanner({ key: congratsKey, ...stageCfg });
              } else if (!hasSeenRemote && !hasSeenLocal) {
                recordedCongratsKeyRef.current = congratsKey;
                setStageCongratsBanner({ key: congratsKey, ...stageCfg });

                try {
                  localStorage.setItem(storageKey, "1");
                } catch (_e) {
                  // ignora restrições de storage privado
                }

                updateDoc(doc(db, 'users', user.id), {
                  seenStageCongrats: arrayUnion(congratsKey),
                }).catch(() => null);

                setUser?.((prev) =>
                  prev
                    ? {
                        ...prev,
                        seenStageCongrats: Array.from(
                          new Set([...(prev.seenStageCongrats || []), congratsKey])
                        ),
                      }
                    : prev
                );
              }
            }
          }

          const steps = buildStepsFromApplication(app, ETAPAS_TRAINEE_ROUTES);

          setProgressData({
            title: 'Seu Processo Seletivo',
            actionLabel: 'Abrir etapa atual',
            steps,
            nextActivity: null,
          });
        } else {
          // DIDÁTICO: Removido o banner legado de re-inscrição interna ("needsEnrollment"),
          // pois tanto o cadastro inicial quanto a re-inscrição de ex-candidatos ocorrem via /signup.
          setProgressData(null);
        }
      } catch (_err) {
        // console.error('[HomePage] Erro ao buscar progresso:', _err);
        setFetchError(true); // Marca falha de rede/permissão para exibir aviso apropriado
      } finally {
        setLoading(false);
      }
    };
    fetchProgress();
  }, [user?.id, user?.role, user?.pseStatus, user?.isEvaluatorEligible, activePse]);

  useEffect(() => {
    let active = true;
    const isStaff = user?.role === 'admin' || user?.role === 'gestor';
    if (!isStaff || !activePse?.edition || activePse.activeStageId !== 'entrevista') {
      setInterviewAlertStats(null);
      return;
    }

    const loadInterviewStats = async () => {
      try {
        const [appsSnap, slotsSnap, reschedSnap] = await Promise.all([
          getDocs(query(collection(db, 'applications'), where('edition', '==', activePse.edition))),
          getDocs(query(collection(db, 'interview_slots'), where('edition', '==', String(activePse.edition)))),
          getDocs(query(collection(db, 'reschedule_requests'), where('edition', '==', String(activePse.edition)))),
        ]);
        if (!active) return;

        const interviewCandidates = appsSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter(
            (a) =>
              a.etapaAtual === 'entrevista' &&
              !['reprovado', 'desistiu'].includes(a.status)
          );
        const bookedIds = new Set(
          slotsSnap.docs.map((d) => d.data()?.candidateId).filter(Boolean)
        );
        const agendados = interviewCandidates.filter(
          (a) => bookedIds.has(a.userId) || bookedIds.has(a.id)
        ).length;
        const naoAgendados = Math.max(0, interviewCandidates.length - agendados);
        const pedidosMudanca = reschedSnap.docs.filter((d) => {
          const r = d.data();
          return r?.stageType === 'interview' && r?.status === 'pendente';
        }).length;

        setInterviewAlertStats({ agendados, naoAgendados, pedidosMudanca });
      } catch (_err) {
        if (active) setInterviewAlertStats(null);
      }
    };

    loadInterviewStats();
    return () => {
      active = false;
    };
  }, [user?.role, activePse?.edition, activePse?.activeStageId]);

  const initials = (user?.name ?? user?.nome ?? 'U')
    .split(' ')
    .filter(Boolean)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Home" initials={initials} />

        {interviewAlertStats && (
          <div className="rounded-2xl border-2 border-error bg-error-light/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <p className="text-xs sm:text-sm font-bold text-error leading-snug">
              🚨 {interviewAlertStats.agendados} trainee(s) foram agendados, {interviewAlertStats.naoAgendados} ainda não foram e {interviewAlertStats.pedidosMudanca} pediram mudança de horário.
            </p>
            <Button
              type="button"
              variant="danger"
              className="shrink-0 !min-h-[36px] !py-1.5 !px-3.5 text-xs"
              onClick={() => navigate('/admin/entrevistas')}
            >
              Gerenciar Entrevistas ➔
            </Button>
          </div>
        )}

        {activePse && (
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between shadow-xs mt-1 mb-2">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🎓</span>
              <div>
                <h2 className="text-sm font-bold text-text-primary">{activePse.nome ?? "Processo Seletivo"}</h2>
                <span className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">
                  Edição {formatPseEdition(activePse.edition)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* DIDÁTICO: Banner comemorativo de avanço de etapa ou aprovação final como novo Membro (exibido apenas 1 única vez) */}
        {stageCongratsBanner && (user?.role === 'trainee' || stageCongratsBanner.isMemberWelcome) && (
          <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-fade-in">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="text-3xl shrink-0 leading-none mt-0.5" aria-hidden="true">
                {stageCongratsBanner.emoji}
              </span>
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-emerald-600/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                  {stageCongratsBanner.badge}
                </span>
                {stageCongratsBanner.isMemberWelcome ? (
                  <>
                    <h3 className="text-base sm:text-lg font-extrabold text-emerald-950 mt-1">
                      Parabéns{(user?.name || user?.nome) ? `, ${(user.name || user.nome).split(" ")[0]}` : ""}! Bem-vindo(a) à {stageCongratsBanner.teamDisplay} e ao Ramo IEEE!
                    </h3>
                    <p className="text-xs text-emerald-900/85 mt-0.5 leading-relaxed">
                      Você foi aprovado(a) na etapa final do <strong>Case Prático</strong> e agora já faz parte oficialmente do time como <strong>Membro Efetivo</strong>!
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-base sm:text-lg font-extrabold text-emerald-950 mt-1">
                      Parabéns{(user?.name || user?.nome) ? `, ${(user.name || user.nome).split(" ")[0]}` : ""}! Você avançou para {stageCongratsBanner.nextStageLabel === "Case Prático" ? "o Case Prático" : "a Entrevista Individual"}!
                    </h3>
                    <p className="text-xs text-emerald-900/85 mt-0.5 leading-relaxed">
                      Você foi aprovado(a) na etapa de <strong>{stageCongratsBanner.previousStageLabel}</strong>. Confira as instruções e acompanhe os próximos passos da sua nova etapa!
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <Button
                type="button"
                variant="primary"
                className="!min-h-[38px] px-4 py-2 text-xs shadow-xs"
                onClick={() => navigate(stageCongratsBanner.targetRoute)}
              >
                {stageCongratsBanner.actionLabel}
              </Button>
              <button
                type="button"
                title="Fechar mensagem"
                aria-label="Fechar mensagem de parabéns"
                onClick={() => setStageCongratsBanner(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-300 bg-white/80 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* DIDÁTICO [ETAPA 05]: Lembrete automático de preenchimento/renovação da grade semanal (PCH) */}
        {isPchOutdated && (
          <div className="rounded-2xl border border-warning/40 bg-warning-light/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <span className="text-2xl shrink-0">🗓️</span>
              <div>
                <h3 className="text-sm font-bold text-text-primary">
                  {user?.role === 'trainee'
                    ? 'Preencha sua Disponibilidade Semanal (PCH)'
                    : `Renovação de Disponibilidade Semanal (PCH ${activeSemester})`}
                </h3>
                <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                  {user?.role === 'trainee'
                    ? 'Marque seus horários livres na semana para ajudarmos a organizar sua Dinâmica em Grupo e Entrevista.'
                    : 'O semestre virou! Atualize seus horários livres para reuniões, capacitações e bancas do Ramo.'}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              className="shrink-0 min-h-[38px] px-4 py-2 text-xs shadow-xs"
              onClick={() =>
                navigate(user?.role === 'trainee' ? '/pse/inscricao' : '/perfil')
              }
            >
              {user?.role === 'trainee' ? '🗓️ Preencher Horários ➔' : '🗓️ Atualizar Meu PCH ➔'}
            </Button>
          </div>
        )}

        {/* Lembrete discreto de atualização anual do Formulário de Saúde (apenas membros) */}
        {isHealthFormOutdated && (
          <div className="rounded-xl border border-border/80 bg-surface px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-base shrink-0">🩺</span>
              <p className="text-xs text-text-secondary truncate">
                <strong className="text-text-primary">Formulário de Saúde ({new Date().getFullYear()}):</strong> atualização anual pendente.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0 !min-h-[32px] !px-3 !py-1 text-xs"
              onClick={() => navigate('/perfil/saude')}
            >
              Preencher ➔
            </Button>
          </div>
        )}

        {/* DIDÁTICO: Oculta os filtros (Todos | PSE | Agenda) caso o trainee já esteja reprovado/desistente */}
        {!(user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu') && (
          <SegmentedFilter
            items={filterItems}
            activeItem={activeFilter}
            onChange={setActiveFilter}
          />
        )}

        <section className="grid gap-6">
          {loading ? (
            <p className="text-sm text-text-secondary animate-pulse text-center py-8">Carregando seu progresso...</p>
          ) : (user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu') ? (
            <div className="rounded-2xl border border-warning/30 bg-warning-light/20 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl mt-2">
                {user?.pseStatus === 'desistiu' ? '👋' : '💪'}
              </span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">
                  {user?.pseStatus === 'desistiu'
                    ? 'Desistência Registrada'
                    : 'Não foi dessa vez!'}
                </h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  {user?.pseStatus === 'desistiu'
                    ? 'Sua desistência desta edição do Processo Seletivo foi registrada com sucesso. Esperamos contar com sua participação no próximo edital!'
                    : 'Você não avançou nesta etapa do PSE. Mas a sua jornada não acaba aqui, fique de olho no próximo edital e tente novamente!'}
                </p>
              </div>
            </div>
          ) : (user?.role === 'admin' || user?.role === 'gestor') && !activePse ? (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl mt-2">📊</span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">Painel de Gestão</h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  Não há nenhum Processo Seletivo ativo no momento. Acesse a aba Admin para gerenciar as edições e configurações.
                </p>
              </div>
            </div>
          ) : (user?.role === 'avaliador' || user?.role === 'lider') && !activePse ? (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl mt-2">📋</span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">
                  {user?.role === 'lider' ? 'Painel de Liderança' : 'Painel da Banca Avaliadora'}
                </h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  Não há nenhum Processo Seletivo ativo no momento. Quando uma nova edição iniciar, você poderá acompanhar e avaliar as etapas por aqui.
                </p>
              </div>
            </div>
          ) : user?.role === 'membro' && !progressData ? (
            <div className="rounded-2xl border border-success/30 bg-success-light/20 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl animate-bounce mt-2">🐺</span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">Olá, Membro(a)!</h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  {user?.isEvaluatorEligible
                    ? 'Bem-vindo de volta ao portal. Não há nenhum PSE em andamento no momento — fique de olho nas suas responsabilidades internas!'
                    : memberEligibility?.reason === 'in_grace_period'
                      ? `Bem-vindo ao portal! Você está em período de vivência no Ramo e poderá avaliar candidatos no PSE automaticamente a partir de ${memberEligibility.unlockSemester}.`
                      : 'Bem-vindo de volta ao portal. Como membro ativo, você não precisa se inscrever no Processo Seletivo. Fique de olho nas suas responsabilidades internas!'}
                </p>
              </div>
            </div>
          ) : progressData ? (
            <CandidateProgressCard
              title={progressData.title}
              steps={progressData.steps}
              nextActivity={progressData.nextActivity}
              actionLabel={progressData.actionLabel}
            />
          ) : latestApp ? (
            <div className="flex flex-col gap-4">
              {latestApp.status === 'aprovado' && latestApp.etapaAtual === 'case' ? (
                <div className="rounded-2xl border border-success/30 bg-success-light/20 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
                  <span className="text-5xl animate-bounce mt-2">🎉</span>
                  <div>
                    <span className="text-[10px] font-bold text-success uppercase tracking-wider">Edição {formatPseEdition(latestApp.edition)}</span>
                    <h3 className="text-2xl font-bold text-text-primary mt-1">Parabéns, você foi Aprovado(a)!</h3>
                    <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                      Foi uma jornada incrível e você mandou muito bem! Em breve, a diretoria entrará em contato com os próximos passos para a sua integração oficial como Membro.
                    </p>
                  </div>
                </div>
              ) : latestApp.status === 'reprovado' ? (
                <div className="rounded-2xl border border-border/80 bg-surface-muted p-8 text-center flex flex-col items-center gap-3 shadow-xs">
                  <span className="text-4xl opacity-80">🌱</span>
                  <div>
                    <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">Edição {formatPseEdition(latestApp.edition)}</span>
                    <h3 className="text-lg font-bold text-text-primary mt-1">Não foi dessa vez, mas continue tentando!</h3>
                    <p className="text-xs text-text-secondary mt-2 max-w-md mx-auto">
                      Infelizmente você não avançou para a próxima etapa nesta edição. O processo é concorrido, mas a sua experiência não acaba aqui. Fique de olho no próximo edital!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-border bg-white p-6 text-center">
                  <p className="text-sm font-semibold text-text-primary">O processo seletivo (Edição {formatPseEdition(latestApp.edition)}) foi encerrado.</p>
                  <p className="text-xs text-text-secondary mt-1">Sua avaliação não foi concluída antes do fechamento.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-white p-6 text-center flex flex-col items-center gap-3">
              <div>
                <p className="text-sm font-semibold text-text-primary">
                  {fetchError
                    ? "Não foi possível carregar seu progresso."
                    : activePse
                      ? "Não localizamos uma inscrição ativa sua nesta edição."
                      : "Nenhum processo seletivo ativo."}
                </p>
                <p className="text-xs text-text-secondary mt-1 max-w-md mx-auto">
                  {fetchError
                    ? "Verifique sua conexão com a internet e tente atualizar a página."
                    : activePse
                      ? "Se você acabou de se inscrever ou teve seu perfil atualizado, toque em atualizar; caso contrário, contate a gestão do Ramo."
                      : "Quando houver um PSE em andamento, seu progresso aparecerá aqui."}
                </p>
              </div>

              {/* Botão reutilizado para facilitar atualização no celular/PWA (sem depender da tecla F5) */}
              {(fetchError || activePse) && (
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-[38px] px-4 py-2 text-xs"
                  onClick={() => window.location.reload()}
                >
                  Atualizar página
                </Button>
              )}
            </div>
          )}
        </section>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
